import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_RATE_WINDOW_MS = 60_000;
const ADMIN_MAX_FAILURES = 8;
const MAX_TRACKED_IPS = 2000;

function createEphemeralPasscodeConfig(rawPasscode) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(rawPasscode.trim(), salt, 64).toString('hex');
  return { algorithm: 'scrypt', salt, hash };
}

function createCachedJsonLoader(filePath, parser) {
  let cachedMtimeMs = -1;
  let cachedValue = null;
  let hasChecked = false;

  return () => {
    try {
      const stat = fs.statSync(filePath);
      if (hasChecked && stat.mtimeMs === cachedMtimeMs) {
        return cachedValue;
      }
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      cachedValue = parser(raw);
      cachedMtimeMs = stat.mtimeMs;
      hasChecked = true;
      return cachedValue;
    } catch {
      cachedMtimeMs = -1;
      cachedValue = null;
      hasChecked = false;
      return null;
    }
  };
}

export function createApp(options = {}) {
  const app = express();
  const baseDir = options.baseDir ?? __dirname;
  const distDir = path.join(baseDir, 'dist');
  const envPasscode =
    options.adminPasscode !== undefined
      ? options.adminPasscode
      : process.env.AA_ADMIN_PASSCODE;

  app.disable('x-powered-by');
  // Trust the first reverse proxy hop (Cloud Run / load balancer) so req.ip reflects the real client IP.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const envFirebaseConfig = (() => {
    const rawJson =
      options.firebaseConfigJson !== undefined
        ? options.firebaseConfigJson
        : process.env.FIREBASE_CONFIG_JSON;
    if (!rawJson) return null;
    try {
      return JSON.parse(rawJson);
    } catch {
      return null;
    }
  })();

  const loadFirebaseConfigFromDisk = createCachedJsonLoader(
    path.join(baseDir, 'firebase-applet-config.json'),
    (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      return {
        apiKey: raw.apiKey,
        appId: raw.appId,
        authDomain: raw.authDomain,
        messagingSenderId: raw.messagingSenderId,
        projectId: raw.projectId,
        storageBucket: raw.storageBucket,
        firestoreDatabaseId: raw.firestoreDatabaseId,
      };
    }
  );

  function loadFirebaseClientConfig() {
    if (envFirebaseConfig) return envFirebaseConfig;
    return loadFirebaseConfigFromDisk();
  }

  const fallbackAdminPasscodeConfig =
    typeof envPasscode === 'string' && envPasscode.trim()
      ? createEphemeralPasscodeConfig(envPasscode)
      : null;

  const loadAdminConfigFromDisk = createCachedJsonLoader(
    path.join(baseDir, 'admin-config.json'),
    (raw) => {
      if (
        raw &&
        raw.algorithm === 'scrypt' &&
        typeof raw.salt === 'string' &&
        raw.salt.length >= 16 &&
        typeof raw.hash === 'string' &&
        /^[0-9a-f]{128}$/i.test(raw.hash)
      ) {
        return raw;
      }
      return null;
    }
  );

  function loadAdminPasscodeConfig() {
    return loadAdminConfigFromDisk() ?? fallbackAdminPasscodeConfig;
  }

  const failedAdminAttempts = new Map();

  function pruneRateMap(now) {
    if (failedAdminAttempts.size < 200) return;
    for (const [ip, entry] of failedAdminAttempts.entries()) {
      if (now > entry.resetAt) {
        failedAdminAttempts.delete(ip);
      }
    }
    while (failedAdminAttempts.size >= MAX_TRACKED_IPS) {
      const oldestKey = failedAdminAttempts.keys().next().value;
      if (oldestKey === undefined) break;
      failedAdminAttempts.delete(oldestKey);
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'apex-aim-trainer' });
  });

  app.get('/api/firebase-config', (_req, res) => {
    const cfg = loadFirebaseClientConfig();
    if (!cfg || !cfg.apiKey || !cfg.projectId) {
      res.status(404).json({ error: 'Firebase client config not configured' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(cfg);
  });

  app.post('/api/admin/aim-assist/verify', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    pruneRateMap(now);

    const cfg = loadAdminPasscodeConfig();
    if (!cfg) {
      res.status(503).json({
        ok: false,
        error: '管理パスワードが設定されていません。',
      });
      return;
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const rec = failedAdminAttempts.get(ip);
    if (rec && now <= rec.resetAt && rec.count >= ADMIN_MAX_FAILURES) {
      res.status(429).json({
        ok: false,
        error: '試行回数が多すぎます。しばらく待ってから再度お試しください。',
      });
      return;
    }

    const rawPw = typeof req.body?.password === 'string' ? req.body.password : '';
    const candidate = rawPw.trim();
    if (!candidate || candidate.length > 64) {
      res.status(400).json({
        ok: false,
        error: 'パスワードを入力してください。',
      });
      return;
    }

    let matched = false;
    try {
      const derived = await scryptAsync(candidate, cfg.salt, 64);
      const expected = Buffer.from(cfg.hash, 'hex');
      if (Buffer.isBuffer(derived) && derived.length === expected.length) {
        matched = crypto.timingSafeEqual(derived, expected);
      }
    } catch {
      matched = false;
    }

    if (matched) {
      failedAdminAttempts.delete(ip);
      res.json({ ok: true });
      return;
    }

    if (!rec || now > rec.resetAt) {
      failedAdminAttempts.set(ip, { count: 1, resetAt: now + ADMIN_RATE_WINDOW_MS });
    } else {
      rec.count += 1;
    }

    res.status(401).json({
      ok: false,
      error: 'パスワードが正しくありません。',
    });
  });

  // Ensure unknown /api/* routes return JSON 404 instead of SPA index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(
    express.static(distDir, {
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });

  // JSON syntax error handler so malformed JSON returns clean 400 JSON
  app.use((err, _req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json({ ok: false, error: '不正なJSONリクエストです。' });
      return;
    }
    next(err);
  });

  return app;
}

const isEntryPoint =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isEntryPoint) {
  const PORT = Number(process.env.PORT) || 8080;
  const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
  const app = createApp();
  const server = app.listen(PORT, HOST, () => {
    console.log(`Apex Aim Trainer listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    // Force exit if connections stay open beyond Cloud Run grace window
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const distDir = path.join(__dirname, 'dist');

app.disable('x-powered-by');
app.use(express.json({ limit: '4kb' }));

function loadFirebaseClientConfig() {
  if (process.env.FIREBASE_CONFIG_JSON) {
    try {
      return JSON.parse(process.env.FIREBASE_CONFIG_JSON);
    } catch {
      return null;
    }
  }
  const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return {
      apiKey: raw.apiKey,
      appId: raw.appId,
      authDomain: raw.authDomain,
      messagingSenderId: raw.messagingSenderId,
      projectId: raw.projectId,
      storageBucket: raw.storageBucket,
      firestoreDatabaseId: raw.firestoreDatabaseId,
    };
  } catch {
    return null;
  }
}

function createEphemeralPasscodeConfig(rawPasscode) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(rawPasscode.trim(), salt, 64).toString('hex');
  return { algorithm: 'scrypt', salt, hash };
}

const fallbackAdminPasscodeConfig =
  process.env.AA_ADMIN_PASSCODE && process.env.AA_ADMIN_PASSCODE.trim()
    ? createEphemeralPasscodeConfig(process.env.AA_ADMIN_PASSCODE)
    : null;

function loadAdminPasscodeConfig() {
  const cfgPath = path.join(__dirname, 'admin-config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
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
    } catch {
      return null;
    }
  }
  return fallbackAdminPasscodeConfig;
}

const failedAdminAttempts = new Map();
const ADMIN_RATE_WINDOW_MS = 60_000;
const ADMIN_MAX_FAILURES = 8;

function pruneRateMap(now) {
  if (failedAdminAttempts.size < 200) return;
  for (const [ip, entry] of failedAdminAttempts.entries()) {
    if (now > entry.resetAt) {
      failedAdminAttempts.delete(ip);
    }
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

app.post('/api/admin/aim-assist/verify', (req, res) => {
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
    const derived = crypto.scryptSync(candidate, cfg.salt, 64);
    const expected = Buffer.from(cfg.hash, 'hex');
    if (derived.length === expected.length) {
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

app.listen(PORT, HOST, () => {
  console.log(`Apex Aim Trainer listening on http://localhost:${PORT}`);
});

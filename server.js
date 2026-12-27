import express from 'express';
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

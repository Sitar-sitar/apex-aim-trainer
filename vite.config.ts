import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function localFirebaseConfigPlugin(): Plugin {
  return {
    name: 'local-firebase-config',
    configureServer(server) {
      server.middlewares.use('/api/firebase-config', (_req, res) => {
        const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
        if (!fs.existsSync(cfgPath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Firebase client config not configured' }));
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(fs.readFileSync(cfgPath, 'utf8'));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localFirebaseConfigPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

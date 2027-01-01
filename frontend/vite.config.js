import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function loadDevSeedPasswords() {
  const envPath = path.resolve(__dirname, '../backend/.env');
  const examplePath = path.resolve(__dirname, '../backend/.env.example');
  const targetPath = fs.existsSync(envPath) ? envPath : examplePath;
  const result = { admin: '', operator: '', technician: '' };
  if (!fs.existsSync(targetPath)) return result;
  const lines = fs.readFileSync(targetPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*(SEED_ADMIN_PASSWORD|SEED_OPERATOR_PASSWORD|SEED_TECHNICIAN_PASSWORD)\s*=\s*(.+)\s*$/);
    if (!m) continue;
    const val = m[2].trim().replace(/^['"]|['"]$/g, '');
    if (m[1] === 'SEED_ADMIN_PASSWORD') result.admin = val;
    if (m[1] === 'SEED_OPERATOR_PASSWORD') result.operator = val;
    if (m[1] === 'SEED_TECHNICIAN_PASSWORD') result.technician = val;
  }
  return result;
}

export default defineConfig(({ command, mode }) => {
  const isDev = command === 'serve' && mode === 'development';
  const devCreds = isDev ? loadDevSeedPasswords() : null;

  return {
    plugins: [react()],
    define: {
      __DEV_QUICK_LOGIN__: JSON.stringify(devCreds),
    },
    build: {
      target: 'es2020',
      minify: 'esbuild',
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'charts-vendor': ['recharts'],
            'icons-vendor': ['lucide-react'],
          },
        },
      },
    },
    preview: {
      headers: {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        'Content-Security-Policy':
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:5000 http://localhost:5000; frame-ancestors 'none';",
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:5000',
          changeOrigin: true,
          timeout: 0,
          proxyTimeout: 0,
          configure: (proxy) => {
            proxy.on('error', (err, req, res) => {
              const safePath = (req?.url || '/api').split('?')[0];
              if (err?.code === 'ECONNRESET' || err?.code === 'ECONNREFUSED') {
                console.warn(`[vite-proxy] Transient ${err.code} on ${safePath}`);
              } else {
                console.error(`[vite-proxy] Error on ${safePath}: ${err?.message || 'unknown'}`);
              }
              if (res && !res.headersSent && typeof res.writeHead === 'function') {
                res.writeHead(502, { 'Content-Type': 'application/json' });
              }
              if (res && !res.writableEnded && typeof res.end === 'function') {
                res.end(JSON.stringify({ error: 'Backend temporarily unavailable' }));
              }
            });
          },
        },
      },
    },
  };
});

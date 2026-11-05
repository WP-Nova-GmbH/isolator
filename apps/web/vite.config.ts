import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The set-up dialog installs the isowatch version from this same commit, never whatever is
// latest on npm, because it runs as root on the server.
const isowatch = JSON.parse(
  readFileSync(new URL('../../packages/isowatch/package.json', import.meta.url), 'utf8'),
) as { name: string; version: string };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __ISOWATCH__: JSON.stringify(`${isowatch.name}@${isowatch.version}`) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Not `assets`, which is a page of the app (/assets/new). See apps/api/src/web-app.ts.
  build: { assetsDir: 'static' },
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
});

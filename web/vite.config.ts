import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root,
  publicDir: 'static/montreal',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { port: 5173, host: true, proxy: { '/api': 'http://127.0.0.1:8787', '/atlas': 'http://127.0.0.1:8787' } },
});

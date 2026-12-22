// Screenshot server for the grass agent: same as vite.config.js but no HMR / no file watching, so other
// agents' edits don't reload the page mid-shot. Restart it to pick up changes.
import { defineConfig } from 'vite';
import path from 'node:path';
export default defineConfig({
  root: path.resolve(import.meta.dirname, '../..'),
  base: './',
  cacheDir: 'node_modules/.vite-5257',
  server: { host: '127.0.0.1', hmr: false, watch: null },
});

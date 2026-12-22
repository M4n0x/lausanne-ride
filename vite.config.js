import { defineConfig } from 'vite';

// base './' so the build works under any sub-path (GitHub Pages: /<repo>/).
// VITE_CACHE_DIR lets several agents run their own dev servers without racing on the dep cache.
export default defineConfig({
  base: './',
  cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  server: {
    host: '127.0.0.1',
    // Agents write screenshots/data while others test: never live-reload on those.
    watch: { ignored: ['**/reports/**', '**/data-raw/**', '**/pipeline/**', '**/docs/**', '**/.venv/**', '**/test/**', '**/tools/**', '**/public/data/**'] },
  },
  preview: { host: '127.0.0.1' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
});

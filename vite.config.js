import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// What only the pipeline, the tools and the tests read (public/data): it stays in the project, not in the copy that goes online.
const NOT_LOADED = ['grass/mask.bin.gz', 'walls/walls.json.gz', 'terrain/doorpaths.json.gz', 'imagery/overview.json', 'roads/busstops.json', 'materials/road-ashlar/orm.webp'];
// The report tool (src/ui/report/) and its list of addresses are in `vite build --mode explore` only, never in the public build.
const REPORT_ONLY = ['buildings/addresses.json.gz'];
let data = '', out = [];
const leaveOut = {
  name: 'leave-out', apply: 'build',
  configResolved(c) { data = path.resolve(c.root, c.build.outDir, 'data'); out = c.mode === 'production' ? [...NOT_LOADED, ...REPORT_ONLY] : NOT_LOADED; },
  closeBundle() { for (const f of out) fs.rmSync(path.join(data, f), { force: true }); },
};

// base './' so the build works under any sub-path (GitHub Pages: /<repo>/).
// VITE_CACHE_DIR lets several agents run their own dev servers without racing on the dep cache.
export default defineConfig({
  base: './',
  plugins: [leaveOut],
  cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  server: {
    host: '127.0.0.1',
    // Agents write screenshots/data while others test: never live-reload on those.
    watch: { ignored: ['**/reports/**', '**/data-raw/**', '**/pipeline/**', '**/docs/**', '**/.venv/**', '**/test/**', '**/tools/**'] },
  },
  preview: { host: '127.0.0.1' },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
});

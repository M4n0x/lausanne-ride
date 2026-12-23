// Dev server for screenshots while other work edits files: no watching, so pages don't reload mid-shot.
import base from '../../vite.config.js';
import { mergeConfig } from 'vite';
export default mergeConfig(typeof base === 'function' ? base({ command: 'serve', mode: 'development' }) : base,
  { server: { hmr: false, watch: null }, cacheDir: 'node_modules/.vite-5281' });

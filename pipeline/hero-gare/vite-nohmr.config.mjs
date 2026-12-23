// Dev server for the hero-gare agent's screenshots: same as vite.config.js but without HMR / live reload, so
// other agents' edits don't reload the page in the middle of a shot run. Modules are still re-read per load.
//   VITE_CACHE_DIR=node_modules/.vite-5286 npx vite --config pipeline/hero-gare/vite-nohmr.config.mjs --port 5286 --strictPort
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import base from '../../vite.config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default { ...base, root, server: { ...base.server, hmr: false } };

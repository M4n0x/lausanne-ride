// Dev server for the hero-lakeside agent's screenshots: vite.config.js without HMR / live reload, so other agents'
// edits don't reload the page in the middle of a shot run.
//   VITE_CACHE_DIR=node_modules/.vite-5245 npx vite --config pipeline/hero-lakeside/vite-nohmr.config.mjs --port 5245 --strictPort
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import base from '../../vite.config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default { ...base, root, server: { ...base.server, hmr: false } };

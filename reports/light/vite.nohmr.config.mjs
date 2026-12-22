// Dev server without HMR / live reload (files are still watched, so each page load is fresh; open pages never reload):
//   VITE_CACHE_DIR=node_modules/.vite-5250 npx vite --config reports/light/vite.nohmr.config.mjs --port 5250 --strictPort
import base from '../../vite.config.js';
export default { ...base, root: new URL('../..', import.meta.url).pathname, server: { ...base.server, hmr: false } };

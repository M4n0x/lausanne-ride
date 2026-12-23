// Dev server for screenshot runs: no HMR, so other agents' edits don't reload the page mid-run.
import base from '../../vite.config.js';
export default { ...base, root: new URL('../..', import.meta.url).pathname, server: { ...base.server, hmr: false } };

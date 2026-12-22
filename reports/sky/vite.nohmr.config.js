// Sky agent's private dev-server config: the shared config without HMR / file watching, so other
// agents' edits don't reload the page mid-screenshot.
import base from '../../vite.config.js';
const cfg = typeof base === 'function' ? base({ command: 'serve', mode: 'development' }) : base;
export default { ...cfg, root: new URL('../../', import.meta.url).pathname, server: { ...(cfg.server || {}), hmr: { overlay: false }, watch: null } };

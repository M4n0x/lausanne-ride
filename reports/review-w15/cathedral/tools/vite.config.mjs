// Dev server without hot reload (other agents edit src while we take pictures): npx vite --config <this file>
import { fileURLToPath } from 'node:url';
export default { root: fileURLToPath(new URL('../../../../', import.meta.url)), base: '/', server: { host: '127.0.0.1', port: 4317, strictPort: true, hmr: false }, cacheDir: '/tmp/w15-cath/vite' };

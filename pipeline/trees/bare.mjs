// Where the laser of 2025 saw bare ground in a bed or under a hedge (bare.py): nothing is planted there. Used by bushes.mjs and test/greens.test.js.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';

const W = 5000, H = 6000;
export const BARE = 0.75;   // from this share of bare cells under it a plant is none
/** -> share({x0, z0, x1, z1, width}): how much of the ground under a plant the laser saw bare */
export function bareGround() {
  const bits = gunzipSync(fs.readFileSync(new URL('bare.bin.gz', import.meta.url)));
  const at = (x, z) => { const i = Math.floor((x + 1250) * 2), j = Math.floor((z + 1500) * 2); if (i < 0 || j < 0 || i >= W || j >= H) return 0; const k = j * W + i; return bits[k >> 3] >> (7 - (k & 7)) & 1; };
  return ({ x0, z0, x1, z1, width }) => {
    const l = Math.hypot(x1 - x0, z1 - z0) || 0.01, ux = (x1 - x0) / l, uz = (z1 - z0) / l, n = Math.max(2, Math.ceil(l / 0.25)), m = Math.max(2, Math.ceil(width / 0.25));
    let on = 0;
    for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const u = l * i / n, v = width * (k / m - 0.5); on += at(x0 + ux * u - uz * v, z0 + uz * u + ux * v); }
    return on / (n + 1) / (m + 1);
  };
}

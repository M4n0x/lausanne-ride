// cameras in front of shopfronts: node reports/facades/sf-cams.mjs kind[,arched] [count] [dist]
import assets from '../../src/core/assets.js';
import { parseShopfronts, SHOP_KINDS } from '../../src/world/buildings/shopfronts.js';
const d = parseShopfronts(await assets.loadBinary('buildings/shopfronts.bin.gz'));
const [kind, arched] = (process.argv[2] || 'shop').split(',');
const count = +(process.argv[3] || 3), dist = +(process.argv[4] || 9);
let k = 0;
for (let i = 0; i < d.n && k < count; i++) {
  if (kind !== 'any' && SHOP_KINDS[d.kind[i]] !== kind) continue;
  if (arched && !(d.style[i] & 1)) continue;
  const f = d.f.slice(7 * i, 7 * i + 7);
  const L = Math.hypot(f[2] - f[0], f[3] - f[1]);
  if (L < 5) continue;
  const dx = (f[2] - f[0]) / L, dz = (f[3] - f[1]) / L, nx = dz, nz = -dx;
  const mx = (f[0] + f[2]) / 2, mz = (f[1] + f[3]) / 2, y = Math.max(f[4], f[5]);
  const cx = mx + nx * dist + dx * dist * 0.3, cz = mz + nz * dist + dz * dist * 0.3;
  console.log(`${SHOP_KINDS[d.kind[i]]} ${d.building[i]} cam=${cx.toFixed(1)},${(y + 1.7).toFixed(1)},${cz.toFixed(1)},${mx.toFixed(1)},${(y + 1.5).toFixed(1)},${mz.toFixed(1)}`);
  k++;
}

// debug: details far from their building's footprint / above its top
import assets from '../../src/core/assets.js';
import { parseDetails } from '../../src/world/buildings/details.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../../src/world/buildings/colliders.js';
const [cx, cz, R] = (process.argv[2] || '300,-810,200').split(',').map(Number);
const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz'));
const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE));
const by = new Map(); for (const r of rings) { if (!by.has(r.id)) by.set(r.id, []); by.get(r.id).push(r); }
function dist(x, z, r) { let b = 1e9; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const x0 = r[2*j], z0 = r[2*j+1], x1 = r[2*i], z1 = r[2*i+1]; const dx = x1-x0, dz = z1-z0, l2 = dx*dx+dz*dz; const t = l2 ? Math.max(0, Math.min(1, ((x-x0)*dx+(z-z0)*dz)/l2)) : 0; b = Math.min(b, Math.hypot(x-x0-dx*t, z-z0-dz*t)); } return b; }
let bad = 0, n = 0;
for (let i = 0; i < d.n; i++) {
  if (Math.hypot(d.x[i] - cx, d.z[i] - cz) > R) continue; n++;
  const rs = by.get(d.building[i]) || [];
  const dd = Math.min(...rs.map((r) => dist(d.x[i], d.z[i], r.ring)));
  const top = Math.max(...rs.map((r) => r.yMax));
  if (dd > 0.6 || d.y[i] > top) { bad++; if (bad < 30) console.log(i, d.kind[i], d.building[i], d.x[i].toFixed(1), d.y[i].toFixed(1), d.z[i].toFixed(1), 'dist', dd.toFixed(2), 'top', top.toFixed(1)); }
}
console.log('near', n, 'bad', bad);

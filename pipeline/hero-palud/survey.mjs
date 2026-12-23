// Dev helper: footprints (buildings/footprints.bin.gz) touching the OSM outlines of the two hero buildings.
// node pipeline/hero-palud/survey.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { wgs84ToLocal } from '../../src/core/geo.js';
const root = new URL('../../', import.meta.url);
let fb = fs.readFileSync(new URL('public/data/buildings/footprints.bin.gz', root));
if (fb[0] === 0x1f) fb = zlib.gunzipSync(fb);
const fps = parseFootprints(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength));
const osm = JSON.parse(fs.readFileSync(new URL('data-raw/osm/osm.json', root)));
const ways = process.argv[2] ? JSON.parse(process.argv[2]) : { hdv: 44386403, rumine: 53013854 };
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
for (const [k, id] of Object.entries(ways)) {
  const w = (osm.elements || osm).find((e) => e.type === 'way' && e.id === id);
  const P = w.geometry.map((g) => { const p = wgs84ToLocal(g.lat, g.lon); return [p.x, p.z]; });
  const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]);
  console.log(k, 'osm bbox', Math.min(...xs).toFixed(1), Math.min(...zs).toFixed(1), Math.max(...xs).toFixed(1), Math.max(...zs).toFixed(1));
  console.log(' osm ring', JSON.stringify(P.map((p) => p.map((v) => +v.toFixed(1)))));
  for (const f of fps) {
    const n = f.ring.length / 2; let cx = 0, cz = 0, inside = 0;
    for (let i = 0; i < n; i++) { cx += f.ring[2 * i] / n; cz += f.ring[2 * i + 1] / n; if (inPoly(f.ring[2 * i], f.ring[2 * i + 1], P)) inside++; }
    if (inPoly(cx, cz, P) || inside > n / 2) console.log('  fp', f.id, 'y', f.yMin.toFixed(1), f.yMax.toFixed(1), 'n', n, 'c', cx.toFixed(1), cz.toFixed(1), 'in', inside, JSON.stringify(Array.from(f.ring).map((v) => +v.toFixed(1))));
  }
}

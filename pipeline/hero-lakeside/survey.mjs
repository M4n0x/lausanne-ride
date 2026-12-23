// Survey: OSM features + swissBUILDINGS3D footprints near the three landmarks. Usage: node pipeline/hero-lakeside/survey.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { wgs84ToLocal } from '../../src/core/geo.js';
const osm = JSON.parse(fs.readFileSync('data-raw/osm/osm.json'));
const re = /olymp|haldimand|anglaise|christ church|denantou/i;
for (const e of osm.elements) {
  const t = e.tags || {};
  const s = Object.values(t).join(' ');
  if (!re.test(s)) continue;
  let c = null;
  if (e.geometry) { const pts = e.geometry.map((g) => wgs84ToLocal(g.lat, g.lon)); c = [pts.reduce((a, p) => a + p.x, 0) / pts.length, pts.reduce((a, p) => a + p.z, 0) / pts.length]; }
  else if (e.lat) { const p = wgs84ToLocal(e.lat, e.lon); c = [p.x, p.z]; }
  console.log(e.type, e.id, c?.map((v) => v.toFixed(1)).join(','), JSON.stringify(t).slice(0, 300));
}
const fps = parseFootprints(zlib.gunzipSync(fs.readFileSync('public/data/buildings/footprints.bin.gz')).buffer);
for (const [name, x, z, r] of [['olympic', -60, 770, 80], ['haldimand', 560, 1000, 40], ['anglaise', -290, -10, 40]]) {
  console.log('--', name);
  const seen = new Set();
  for (const f of fps) {
    let cx = 0, cz = 0; const n = f.ring.length / 2;
    for (let i = 0; i < n; i++) { cx += f.ring[2 * i]; cz += f.ring[2 * i + 1]; }
    cx /= n; cz /= n;
    if (Math.hypot(cx - x, cz - z) < r) console.log(f.id, cx.toFixed(1), cz.toFixed(1), 'n', n, 'y', f.yMin.toFixed(1), f.yMax.toFixed(1));
  }
}

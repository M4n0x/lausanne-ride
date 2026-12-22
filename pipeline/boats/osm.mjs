// Extract harbour features (piers, breakwaters, marinas, ferry stops) from data-raw/osm/osm.json in
// local coordinates → data-raw/boats/osm_harbour.json. Run: node pipeline/boats/osm.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { wgs84ToLocal } from '../../src/core/geo.js';
const ROOT = new URL('../../', import.meta.url).pathname;
const d = JSON.parse(readFileSync(`${ROOT}data-raw/osm/osm.json`));
const nodes = new Map();
for (const e of d.elements) if (e.type === 'node') nodes.set(e.id, e);
const pt = (n) => { const p = wgs84ToLocal(n.lat, n.lon); return [+p.x.toFixed(2), +p.z.toFixed(2)]; };
const geom = (w) => (w.geometry ? w.geometry.map(pt) : (w.nodes || []).map((id) => nodes.get(id)).filter(Boolean).map(pt));
const out = { piers: [], breakwaters: [], ferry: [] };
for (const e of d.elements) {
  const t = e.tags || {};
  if (e.type === 'way' && (t.man_made === 'pier' || t.man_made === 'pontoon')) out.piers.push({ id: e.id, ref: t.ref, name: t.name, area: t.area === 'yes', pts: geom(e) });
  if (e.type === 'way' && t.man_made === 'breakwater') out.breakwaters.push({ id: e.id, pts: geom(e) });
  if (e.type === 'node' && t.amenity === 'ferry_terminal') out.ferry.push({ id: e.id, name: t.name, ref: t.local_ref, p: pt(e) });
}
mkdirSync(`${ROOT}data-raw/boats`, { recursive: true });
writeFileSync(`${ROOT}data-raw/boats/osm_harbour.json`, JSON.stringify(out));
console.log(out.piers.length, 'piers', out.breakwaters.length, 'breakwaters', out.ferry.length, 'ferry stops');

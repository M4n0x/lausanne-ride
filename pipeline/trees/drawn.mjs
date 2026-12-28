// What the game draws of trees, bushes and hedges, as JSON for audit.py: node pipeline/trees/drawn.mjs out.json
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseTrees } from '../../src/world/trees/format.js';
import * as grass from '../../src/world/grass/format.js';
import { inRing, parseCover } from '../../src/world/terrain/cover.js';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { pieces } from '../../src/world/roads/edges.js';

const root = new URL('../../public/data/', import.meta.url);
const gz = (p) => gunzipSync(fs.readFileSync(new URL(p, root))), ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const q = (v) => Math.round(v * 100) / 100;
const plant = (s) => [s.x0, s.z0, s.x1, s.z1, s.height, s.width, s.kind ?? 0].map(q);
const optional = (p, parse) => (fs.existsSync(new URL(p, root)) ? parse(gz(p)) : []);
const hedges = optional('grass/hedges.bin.gz', grass.parseHedges), gardens = optional('grass/gardens.bin.gz', grass.parsePlants), bushes = optional('grass/bushes.bin.gz', grass.parseBushes);
// the shrubs of the beds as the game sets them (src/world/grass/index.js, plantBeds): none on bare ground or a way, none in or close beside what is measured or planted by hand
const bare = new Set(optional('grass/bushes.bin.gz', grass.parseBare)), grid = new Map(), cell = (v) => Math.floor(v / 8);
for (const [list, r] of [[hedges, 0.35], [gardens, 0.8], [bushes, 0.4]]) for (const s of list) {
  const far = s.width / 2 + r;
  for (let i = cell(Math.min(s.x0, s.x1) - far); i <= cell(Math.max(s.x0, s.x1) + far); i++) for (let j = cell(Math.min(s.z0, s.z1) - far); j <= cell(Math.max(s.z0, s.z1) + far); j++) {
    const k = `${i},${j}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([s, far]);
  }
}
const taken = (x, z) => bare.has(grass.shrubKey(x, z)) || (grid.get(`${cell(x)},${cell(z)}`) ?? []).some(([s, far]) => {
  const ex = s.x1 - s.x0, ez = s.z1 - s.z0, f = Math.max(0, Math.min(1, ((x - s.x0) * ex + (z - s.z0) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - s.x0 - f * ex, z - s.z0 - f * ez) < far;
});
const shrubs = [...parseCover(gz('terrain/cover.bin.gz')).tiles.values()].flatMap((t) => grass.shrubsOf(t, inRing, taken));
const ways = JSON.parse(fs.readFileSync(new URL('roads/roads.json', root))).ways.filter((w) => !w.tunnel && !w.indoor);
fs.writeFileSync(process.argv[2], JSON.stringify({
  trees: parseTrees(ab(gz('trees/trees.bin.gz'))).map((t) => [t.x, t.z, t.height, t.radius, t.type, t.low].map(q)),
  hedges: hedges.map(plant), gardens: gardens.map(plant), bushes: bushes.map(plant), shrubs: shrubs.map(plant),
  houses: parseFootprints(ab(gz('buildings/footprints.bin.gz'))).map((f) => [...f.ring].flat().map(q)),
  ways: ways.map((w) => ({ kind: w.kind, name: w.name, area: w.area ? w.pts : null, p: w.area ? [] : pieces(w).map((p) => [p.x0, p.z0, p.x1, p.z1, p.half].map(q)) })),
}));

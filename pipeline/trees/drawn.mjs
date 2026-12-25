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
const shrubs = [...parseCover(gz('terrain/cover.bin.gz')).tiles.values()].flatMap((t) => grass.shrubsOf(t, inRing));
const optional = (p, parse) => (fs.existsSync(new URL(p, root)) ? parse(gz(p)).map(plant) : []);
const ways = JSON.parse(fs.readFileSync(new URL('roads/roads.json', root))).ways.filter((w) => !w.tunnel && !w.indoor);
fs.writeFileSync(process.argv[2], JSON.stringify({
  trees: parseTrees(ab(gz('trees/trees.bin.gz'))).map((t) => [t.x, t.z, t.height, t.radius, t.type, t.lift].map(q)),
  hedges: optional('grass/hedges.bin.gz', grass.parseHedges), gardens: optional('grass/gardens.bin.gz', grass.parsePlants),
  bushes: grass.parseBushes ? optional('grass/bushes.bin.gz', grass.parseBushes) : [], shrubs: shrubs.map(plant),
  houses: parseFootprints(ab(gz('buildings/footprints.bin.gz'))).map((f) => [...f.ring].flat().map(q)),
  ways: ways.map((w) => ({ kind: w.kind, name: w.name, area: w.area ? w.pts : null, p: w.area ? [] : pieces(w).map((p) => [p.x0, p.z0, p.x1, p.z1, p.half].map(q)) })),
}));

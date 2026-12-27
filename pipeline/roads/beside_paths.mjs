// What the game draws beside a path and what it would draw under it: for yard_paths.py (by hand).
//   node pipeline/roads/beside_paths.mjs < {"way id": [step, half width + margin]} > {"way id": ["under", "right", "left", "own"]}
// One letter per station: a carriageway, s pavement, p pavers, l slabs, . nothing of the streets there (what lies there is the ground's cover). The paths
// asked about are left out of the streets first. own: 1 where the path shows a strip of its own today.
import { readFileSync } from 'node:fs';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { buildRoads, decodeAreas } from '../../src/world/roads/build.js';
import { SurfaceGrid } from '../../src/world/roads/surface.js';

const ask = JSON.parse(readFileSync(0, 'utf8'));
const [roads, render, bridges, packed, hf, area] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'),
  assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed));
const LETTER = { asphalt: 'a', sidewalk: 's', pavers: 'p', slabs: 'l' };
const look = async (ways) => {
  const grid = new SurfaceGrid((await buildRoads({ roads: { ...roads, ways }, render, bridges, areaData: decodeAreas(area), hf, markings })).geos, Object.keys(LETTER));
  await grid.build(async () => {});
  return (x, z) => { const q = { y: -Infinity, group: null }; grid.top(x, z, q, hf.getHeight(x, z) + 0.4); return q; };
};
const without = await look(roads.ways.filter((w) => !ask[w.id])), all = await look(roads.ways);
const at = (x, z) => LETTER[without(x, z).group] || '.';
const out = {};
for (const w of roads.ways) {
  if (!ask[w.id]) continue;
  const o = ['', '', '', ''], p = ask[w.id];           // [x, z, ux, uz, half width + margin] per station, flat
  for (let i = 0; i < p.length; i += 5) {
    [0, p[i + 4], -p[i + 4]].forEach((t, k) => { o[k] += at(p[i] - p[i + 3] * t, p[i + 1] + p[i + 2] * t); });
    const a = all(p[i], p[i + 1]), b = without(p[i], p[i + 1]);
    o[3] += a.y > -Infinity && (a.group !== b.group || a.y - b.y > 0.0004) ? 1 : 0;
  }
  out[w.id] = o;
}
process.stdout.write(JSON.stringify(out));

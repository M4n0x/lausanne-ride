// Prints how much of the Barre tunnel and its approaches the roads layer draws, one way at a time.
//   node reports/integration-w12/barre-ribbons.mjs
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { buildRoads } from '../../src/world/roads/build.js';
const roads = await assets.loadJSON('roads/roads.json');
const render = await assets.loadJSON('roads/render.json');
const hf = await Heightfield.load();
for (const ids of [[23405137], [27336568], [544983837], [23405137, 27336568, 544983837]]) {
  const ways = roads.ways.filter((w) => ids.includes(w.id));
  const { geos } = await buildRoads({ roads: { ways }, render, bridges: { structures: [], decks: [] }, areaData: null, hf });
  const P = geos.asphalt.arrays().position;
  let x0 = 1e9, x1 = -1e9;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); }
  console.log(ids.join('+'), ways.map((w) => `${w.name} ${w.kind} pts ${w.pts.length / 2} ys ${w.ys?.length ?? '-'}`).join(' | '), 'verts', P.length / 3, 'x', x0.toFixed(1), x1.toFixed(1));
}

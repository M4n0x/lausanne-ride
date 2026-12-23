// node reports/review-w15/roads/drape.mjs [repo root]: road area under / over the ground, build time, triangles
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(process.argv[2] || '.');
process.chdir(root);
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const assets = (await imp('src/core/assets.js')).default;
const { Heightfield } = await imp('src/core/heightfield.js');
const { buildRoads, decodeAreas, mouthField } = await imp('src/world/roads/build.js');
const [roads, render, bridges, ab, busStops, mb] = await Promise.all(['roads.json', 'render.json', 'bridges.json', 'areas.bin.gz', 'busstops.json', 'markings.json.gz']
  .map((f) => f.endsWith('.gz') ? assets.loadBinary(`roads/${f}`) : assets.loadJSON(`roads/${f}`)));
const markings = JSON.parse(new TextDecoder().decode(mb));
const hf = await Heightfield.load();
let best = Infinity, r;
for (let i = 0; i < 4; i++) { const t = performance.now(); r = await buildRoads({ roads, render, bridges, areaData: decodeAreas(ab), hf, busStops, markings }); best = Math.min(best, performance.now() - t); }
const { geos, stats } = r;
const H = mouthField(hf, render.mouths);
const T = [0.025, 0.04, 0.08, 0.15];
const res = {}, why = {};
const W = (k, a) => { why[k] = (why[k] || 0) + a; }, nn = { x: 0, y: 1, z: 0 };
for (const g of ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'wood']) {
  const { position: P, index: I } = geos[g].arrays();
  const under = [0, 0, 0, 0], over = [0, 0, 0, 0]; let tot = 0; const cell = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ar = Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) / 2;
    tot += ar; const n = Math.max(1, Math.ceil(Math.sqrt(ar / 0.25))), N = n * (n + 1) / 2;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      const u = (i + 1 / 3) / n, w = (j + 1 / 3) / n;
      const at = (k) => P[a + k] + u * (P[b + k] - P[a + k]) + w * (P[c + k] - P[a + k]);
      const x = at(0), y = at(1), z = at(2), d = Math.min(H.getHeight(x, z), hf.getHeight(x, z)) - y;   // (the raised grade at tunnel mouths is not ground)
      if (d > -0.6 && d < 0.6) T.forEach((q, k) => { if (d > q) under[k] += ar / N; if (d < -q - 0.012) over[k] += ar / N; });
      if (d > 0.08 && d < 0.6) {
        const ci = Math.floor((x - hf.x0) / 2), cj = Math.floor((z - hf.z0) / 2), cut = hf.cutIndex[cj * hf.cols + ci];
        hf.faceNormal(ci, cj, (x - hf.x0) / 2 - ci, (z - hf.z0) / 2 - cj, nn);
        const lv = geos[g].lvl[I[t]];
        W(`${g} ${lv % 1 === 0.25 ? 'disc' : lv === 1 && g === 'pavers' || lv === 2.5 || lv === 2.6 ? 'area' : lv === 4.5 ? 'ramp' : geos[g].nrm[I[t] * 3 + 1] === 1 && geos[g].nrm[I[t + 1] * 3 + 1] === 1 ? 'deck' : 'ribbon'} ${cut > 1 ? 'cut' : cut ? 'nextcut' : 'plain'} ${nn.y < 0.82 ? 'steep' : 'flat'}`, ar / N);
      }
      if (d > 0.04 && d < 0.6) { const K = `${Math.round(x / 15) * 15},${Math.round(z / 15) * 15}`; cell.set(K, (cell.get(K) || 0) + ar / N); }
    }
  }
  res[g] = { total: Math.round(tot), under: under.map(Math.round), over: over.map(Math.round), top: [...cell].sort((p, q) => q[1] - p[1]).slice(0, 8).map(([k, v]) => `${k}:${v.toFixed(0)}`).join(' ') };
}
console.log('thresholds', T.join(' '), ' build', best.toFixed(0), 'ms  triangles', stats.triangles.total, JSON.stringify(stats.triangles));
for (const [g, v] of Object.entries(res)) console.log(g.padEnd(9), 'total', v.total, 'under', v.under.join(' '), 'over', v.over.join(' '), '|', v.top);
if (process.argv.includes('--why')) console.log(Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${k}: ${v.toFixed(0)}`).join('\n'));

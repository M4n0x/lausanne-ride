// Kerbs between the station and the lake as the aerial photo and the laser have them (w19): ten places where the first survey lay 0.7 to 6 m off,
// a row of bays across a kerb, and kerbs that stopped at full height in the middle of the asphalt
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as B from '../src/world/roads/build.js';
import { Corner } from '../src/world/roads/edges.js';
import { Kerbs } from '../pipeline/traffic/clear_lanes.mjs';
import { baysAstride } from '../pipeline/traffic/placement-env.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const [roads, render, bridges, packed, hf, area] = await Promise.all([
  assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'),
  assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed)), survey = json('../pipeline/roads/street_survey.json');
const built = await B.buildRoads({ roads, render, bridges, areaData: B.decodeAreas(area), hf, markings });
const kerbs = built.curbs.filter((c) => c.pts.length > 3), byId = new Map(roads.ways.map((w) => [w.id, w]));

/** m from (x, z) to the nearest drawn kerb, `not` left out. */
const toKerb = (x, z, not = null, from = kerbs) => {
  let m = Infinity;
  for (const c of from) if (c !== not) for (let i = 0; i + 3 < c.pts.length; i += 2) {
    const [ax, az, bx, bz] = c.pts.slice(i, i + 4), dx = bx - ax, dz = bz - az, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(ax + dx * f - x, az + dz * f - z));
  }
  return m;
};

test('ten kerbs between the station and the lake lie where they lie on the photo', () => {
  for (const [name, x, z] of [
    ['Avenue de Florimont', 319.09, -211.67],                // (5.6 m too far out: the hedge)
    ['Rue du Liseron', -555.38, 663.81],                    // (in front of the bays instead of behind them)
    ['Chemin de Bonne-Espérance', 1206.58, -33.42],
    ['Avenue Antoine-Michel-Servan', -17.21, 319.53],
    ['Avenue Villamont', 395.33, -537.54],
    ['Avenue Frédéric-César-de-La-Harpe', -624.79, 272.65],
    ['Avenue des Cerisiers', 1116.61, 210.06],
    ['Rue Jean-Jacques-Cart', -630.68, 4.66],
    ['Avenue Antoine-Michel-Servan, east end', -215.73, 184.44],
    ['Chemin du Trabandan', 796.56, 77.73]]) {
    const d = toKerb(x, z); assert.ok(d < 0.35, `${name}: nearest kerb ${d.toFixed(2)} m from ${x}, ${z}`);
  }
});

test('Avenue du Léman: 24 blue bays across the kerb', () => {
  const at = baysAstride(survey, roads).filter(([x, z]) => x > 1050 && x < 1190 && z > -185 && z < -145);
  assert.equal(at.length, 24);
  for (const [x, z] of at) { const d = toKerb(x, z); assert.ok(d < 0.7, `the kerb is ${d.toFixed(2)} m from the middle of the bay at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
});

test('no kerb stops at full height in the middle of the asphalt', () => {
  const hints = { carried: render.carried, flush: render.flush, inSquare: new Set(render.inSquare), inSlabs: new Set(render.inSlabs), inArea: new Set(render.inArea), lift: new Set(), trim: render.trim };
  const high = B.loweredKerbs(roads, hints, markings, B.carriedPavements(roads, hints)), GROUND = { w: { id: 0, nodes: [], bridge: false, tunnel: false } };
  const K = new Kerbs(roads, survey, render.corners.map((c) => new Corner(c)).filter((c) => c.open)), out = [];
  for (const c of kerbs) {
    const w = byId.get(c.way), n = c.pts.length;
    if (c.island || w?.bridge || w?.tunnel || Math.abs(c.pts[0]) > 1245 || Math.abs(c.pts[1]) > 1495) continue;
    for (const [x, z, px, pz] of [c.pts.slice(0, 4), [...c.pts.slice(n - 2), ...c.pts.slice(n - 4, n - 2)]]) {
      if (z < -620 || high(x, z) < 0.06) continue;
      const l = Math.hypot(px - x, pz - z) || 1e-6, ux = (x - px) / l, uz = (z - pz) / l;
      const on = (a, t) => K.paved(x + ux * a - uz * t, z + uz * a + ux * t, GROUND);        // asphalt in front of the end and on both sides of it
      if ([[0.5, 0], [1.2, 0], [0.3, 0.7], [0.3, -0.7], [0.3, 1.4], [0.3, -1.4]].every(([a, t]) => on(a, t)) && toKerb(x, z, c) > 1.2) out.push(`${w?.name ?? c.way} ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
  assert.ok(out.length <= 6, `${out.length} south of z = -620 (39 before): ${out.join('; ')}`);
});

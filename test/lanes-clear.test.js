// Cars keep to the street (w20): their lanes lead aside where it gets narrower, round the islands and past whatever stands there. Before, a lane lay at one
// distance from its street's line from end to end: at 188 places cars had a wheel on the pavement or an island, and at 33 they drove through a pier, a wall or a trunk.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { parseNetwork } from '../src/world/traffic/format.js';
import { buildLanes, elPoint } from '../src/world/traffic/sim.js';
import { Corner } from '../src/world/roads/edges.js';
import { Kerbs, CAR, seat, gentle, knots, roll, solid } from '../pipeline/traffic/clear_lanes.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('lanes give way together: none closer to the next than the gap, none beyond the kerb, as little as it takes', () => {
  assert.deepEqual(seat([-2, 2], [1.9], [-9, -9], [9, 9]), [-2, 2]);
  assert.deepEqual(seat([-2, 2], [1.9], [-9, -9], [9, 0.5]), [-2, 0.5]);
  assert.deepEqual(seat([-2, 2], [1.9], [-9, -9], [9, -1]), [-2.9, -1]);
  assert.equal(seat([-2, 2], [1.9], [-1, -9], [9, 0]), null);
});

test('a lane leads aside in a gentle curve, far enough at the place itself', () => {
  const ask = Array.from({ length: 120 }, (_, i) => (i > 50 && i < 56 ? -1 : 0)), d = gentle(ask);
  ask.forEach((v, i) => assert.ok(d[i] <= v + 1e-9, `${i}: ${d[i]}`));
  for (let i = 1; i < d.length; i++) assert.ok(Math.abs(d[i] - d[i - 1]) <= 0.0601, `${i}: ${d[i] - d[i - 1]} m within half a metre`);
  assert.ok(Math.abs(d[0]) < 0.01 && Math.abs(d.at(-1)) < 0.01);
  const k = knots(d); assert.ok(k.length <= 24 && k[0] === 0 && k.at(-2) === 595, JSON.stringify(k));
  assert.equal(knots([0, 0.05, 0]), 0);
});

test('the simulation drives the curve: to the right of the lane, in the direction of travel', () => {
  const net = parseNetwork({ version: 1, kinds: ['residential'], junctions: [0, 0, 100, 0], links: [[0, 1, 0, 7, 1, 1, 50, 0, [0, 0, 100, 0], 0, [0, 0], [[1.5], [1.5]], [[[0, 0, 400, 0, 500, 80, 600, 0, 1000, 0]], [0]]]] }), { lanes } = buildLanes(net), p = {};
  const z = (dir, x) => { const el = lanes.find((l) => l.dir === dir); let b = null; for (let s = 0; s <= el.len; s += 0.1) { elPoint(el, s, p); if (!b || Math.abs(p.x - x) < Math.abs(b[0] - x)) b = [p.x, p.z]; } return b[1]; };
  assert.ok(Math.abs(z(1, 50) - 2.3) < 0.02 && Math.abs(z(1, 30) - 1.5) < 0.02 && Math.abs(z(1, 45) - 1.9) < 0.03, `${z(1, 50)}`);
  assert.ok(Math.abs(z(-1, 50) + 1.5) < 0.02);
});

const { world, heightfield: hf, roads } = await loadWorld(), raw = json('public/data/traffic/network.json');
const kerbs = new Kerbs(roads, json('pipeline/roads/street_survey.json'), json('public/data/roads/render.json').corners.map((c) => new Corner(c)).filter((c) => c.open));
const inMap = (p) => Math.abs(p.x) < 1235 && Math.abs(p.z) < 1485;

/** Stretches where cars have a wheel more than `m` over a kerb or on an island, as the simulation drives: [[m over it, 'x, z street', length]] */
function astray(net, m) {
  const p = {}, under = net.links.map((l) => kerbs.under(l.pts, !!l.ys)), out = [];
  for (const el of buildLanes(net).lanes) {
    const way = under[el.link]; let run = null; if (!way) continue;
    for (let s = 0; s <= el.len; s += 0.5) {
      elPoint(el, s, p); if (!inMap(p)) continue;
      const [a, b] = kerbs.room(way, p.x, p.z, p.dx, p.dz), over = Math.max(a + CAR, CAR - b, ...kerbs.across(p.x, p.z, p.dx, p.dz).map(([u, v]) => Math.min(v + CAR, CAR - u)).filter((v) => v < 3));
      if (over < m) continue;
      if (!run || s - run.to > 3) out.push(run = { over: 0, from: s });
      run.to = s; if (over > run.over) Object.assign(run, { over, at: `${p.x.toFixed(1)}, ${p.z.toFixed(1)} ${way.w.name ?? el.kind}` });
    }
  }
  return out.sort((a, b) => b.over - a.over).map((r) => [+r.over.toFixed(2), r.at, r.to - r.from]);
}

test('no car drives with a wheel on the pavement or over an island (after a full rebuild)', () => {
  const bad = astray(parseNetwork(raw), 0.35), straight = parseNetwork(raw); for (const l of straight.links) l.bend = null;
  // left: two refuges in the bend of the Avenue César-de-La-Harpe, where two lanes have no room; kerb corners at the ends of streets; the drive at the Chemin de Carvalho
  assert.ok(bad.length <= 14 && bad.filter((v) => v[0] > 0.6).length <= 5, `${bad.length}: ${JSON.stringify(bad.slice(0, 8))}`);
  assert.ok(astray(straight, 0.35).length > 120, 'the curves are what keeps them off');
});

test('no car drives through a pier, a wall, a trunk or a post (after a full rebuild)', () => {
  const p = {}, bad = [];
  for (const el of buildLanes(parseNetwork(raw)).lanes) {
    const way = []; for (let s = 0; s <= el.len; s += 0.5) { elPoint(el, s, p); if (inMap(p)) way.push([p.x, p.z, Number.isFinite(p.y) ? p.y + 0.6 : null]); }
    const y = roll(world, hf, way); let most = [0];
    way.forEach(([x, z], i) => { const m = solid(world, x, z, y[i]); if (m > most[0]) most = [+m.toFixed(2), `${x.toFixed(1)}, ${z.toFixed(1)} ${el.kind}`]; });
    if (most[0] > 0.25) bad.push(most);
  }
  // left: the drive of the Chemin de la Métairie between its two pillars, and the ramp of the car park under the Riponne beside its wall
  assert.ok(bad.length <= 5, `${bad.length}: ${JSON.stringify(bad.sort((a, b) => b[0] - a[0]).slice(0, 8))}`);
});

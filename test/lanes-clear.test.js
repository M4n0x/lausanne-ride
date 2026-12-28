// Cars keep to the street (w20): their lanes lead aside where it gets narrower, round the islands and past whatever stands there. Before, a lane lay at one
// distance from its street's line from end to end: at 188 places cars had a wheel on the pavement or an island, and at 33 they drove through a pier, a wall or a trunk.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { parseNetwork, segRectDistance } from '../src/world/traffic/format.js';
import { buildLanes, elPoint } from '../src/world/traffic/sim.js';
import { Corner } from '../src/world/roads/edges.js';
import { Kerbs, CAR, BAY_LEAST, seat, gentle, string, knots, roll, solid } from '../pipeline/traffic/clear_lanes.mjs';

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

test('lanes past parked cars, now left, now right, are drawn tight like a string (w20)', () => {
  const n = 201, x = [-1.5, 1.5], free = [[1.9], [-9, -9], [9, 9]], limits = Array.from({ length: n }, (_, j) => (j > 60 && j < 80 ? [[1.9], [-9, -9], [9, 0.7]] : j > 120 && j < 140 ? [[1.9], [-0.6, -0.6], [9, 9]] : free)), driven = limits.map(() => true);
  const d = string(x, x.map(() => limits.map(() => 0)), limits, driven);
  limits.forEach(([[g], lo, hi], j) => { for (const i of [0, 1]) assert.ok(x[i] + d[i][j] > lo[i] - 0.06 && x[i] + d[i][j] < hi[i] + 0.06, `lane ${i} at ${j}: ${d[i][j]}`); assert.ok(x[1] + d[1][j] - x[0] - d[0][j] > g - 0.06, `${j}`); });
  for (const v of d) for (let j = 1; j < n; j++) assert.ok(Math.abs(v[j] - v[j - 1]) < 0.06, `${j}: ${v[j] - v[j - 1]} m aside within half a metre`);
  // the end where the street goes on in the next link lies where that one begins
  const e = string(x, x.map(() => limits.map(() => 0)), limits, driven, [null, [0.5, 0.4]]);
  assert.ok(Math.abs(e[0].at(-1) - 0.5) < 0.1 && Math.abs(e[1].at(-1) - 0.4) < 0.1, `${e[0].at(-1)} ${e[1].at(-1)}`);
});

test('the simulation drives the curve: to the right of the lane, in the direction of travel', () => {
  const net = parseNetwork({ version: 1, kinds: ['residential'], junctions: [0, 0, 100, 0], links: [[0, 1, 0, 7, 1, 1, 50, 0, [0, 0, 100, 0], 0, [0, 0], [[1.5], [1.5]], [[[0, 0, 400, 0, 500, 80, 600, 0, 1000, 0]], [0]]]] }), { lanes } = buildLanes(net), p = {};
  const z = (dir, x) => { const el = lanes.find((l) => l.dir === dir); let b = null; for (let s = 0; s <= el.len; s += 0.1) { elPoint(el, s, p); if (!b || Math.abs(p.x - x) < Math.abs(b[0] - x)) b = [p.x, p.z]; } return b[1]; };
  assert.ok(Math.abs(z(1, 50) - 2.3) < 0.02 && Math.abs(z(1, 30) - 1.5) < 0.02 && Math.abs(z(1, 45) - 1.9) < 0.03, `${z(1, 50)}`);
  assert.ok(Math.abs(z(-1, 50) + 1.5) < 0.02);
});

const { world, heightfield: hf, roads } = await loadWorld(), raw = json('public/data/traffic/network.json');
const kerbs = new Kerbs(roads, json('pipeline/roads/street_survey.json'), json('public/data/roads/render.json').corners.map((c) => new Corner(c)).filter((c) => c.open), json('pipeline/traffic/data/moto_rows.json').rows);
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

// (w20) the lanes lay as if the painted bays beside them were empty, and so they had to be: a lane led through 450 of them
test('cars drive past the painted bays, not through them (after a full rebuild)', () => {
  const survey = json('pipeline/roads/street_survey.json').stalls, cells = new Map(), key = (x, z) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`, bad = [];
  for (const el of buildLanes(parseNetwork(raw)).lanes) for (let i = 0; i + 3 < el.pts.length; i += 2) {
    const s = el.pts.slice(i, i + 4); for (const k of new Set([key(s[0], s[1]), key(s[2], s[3]), key((s[0] + s[2]) / 2, (s[1] + s[3]) / 2)])) (cells.get(k) ?? cells.set(k, []).get(k)).push(s);
  }
  let n = 0;
  for (const [, , L, W, ...q] of survey) for (let i = 0; i < q.length; i += 3) {
    const [x, z, h] = [q[i], q[i + 1], (q[i + 2] * Math.PI) / 180]; if (!inMap({ x, z })) continue; n++;
    let d = 9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cells.get(key(x + 16 * a, z + 16 * b)) ?? []) d = Math.min(d, segRectDistance(...s, x, z, h, L / 2, W / 2));
    if (d < CAR) bad.push(`${x}, ${z}`);
  }
  assert.ok(bad.length < 0.03 * n, `${bad.length} of ${n}: ${bad.slice(0, 6).join(' | ')}`);
});

test('where cars drive in one direction at a time two would not get past each other (after a full rebuild)', () => {
  const net = parseNetwork(raw), wide = [], seen = new Set();
  for (const el of buildLanes(net).lanes) {
    if (!el.against || seen.has(el.link) || [el, ...el.against].some((o) => o.len < 14)) continue; seen.add(el.link);          // (a shorter one belongs to the narrow street behind it)
    const l = net.links[el.link], own = kerbs.under(l.pts, !!l.ys), p = {}; if (!own) continue;
    const at = [], need = 2 * ((el.bus ? 1.28 : CAR) + BAY_LEAST) + (el.bus ? 2.25 : 1.9) + 1;     // (with a metre for lanes that curve, or lie as they are painted)
    for (let s = 0; s <= el.len; s += 0.5) { elPoint(el, s, p); const [a, b] = kerbs.room(own, p.x, p.z, p.dx, p.dz); at.push([a, b, kerbs.across(p.x, p.z, p.dx, p.dz, kerbs.bays).filter(([u, v]) => v > a + 0.3 && u < b - 0.3)]); }
    const free = Math.min(...at.map(([a, b], j) => { let lo = a, hi = b; for (const [c, d, bays] of at.slice(Math.max(0, j - 5), j + 6)) for (const [u, v] of bays) if (u - c < d - v) lo = Math.max(lo, v); else hi = Math.min(hi, u); return hi - lo; }));
    if (free > need) wide.push([+free.toFixed(1), own.w.name, el.link]);
  }
  // left: the upper end of the Rue du Grand-Chêne, whose lanes lie 1.6 m apart as they are painted in the survey
  assert.ok(seen.size > 20 && wide.length <= 2, JSON.stringify(wide));
});

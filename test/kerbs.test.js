// Kerbs, paint and lanes that lay wrong (w19): stones twice or with gaps between them, paint up a wall or on the pavement, bare patches in the paving, lanes that jump aside
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as B from '../src/world/roads/build.js';
import { SurfaceGrid } from '../src/world/roads/surface.js';
import * as M from '../src/world/roads/markings.js';
import { paintOverKerbs, trackStrokes } from '../pipeline/roads/paint_ends.mjs';
import { parseNetwork } from '../src/world/traffic/format.js';
import { buildLanes, connector, elPoint } from '../src/world/traffic/sim.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const [roads, render, bridges, packed, hf, area] = await Promise.all([
  assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'),
  assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed)), survey = json('../pipeline/roads/street_survey.json');
const built = await B.buildRoads({ roads, render, bridges, areaData: B.decodeAreas(area), hf, markings });
const grid = new SurfaceGrid(built.geos, ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'wood']);
await grid.build(async () => {});
const q = {}, ground = (x, z) => { grid.top(x, z, q, hf.getHeight(x, z) + 0.5); return q.y > -Infinity ? q.group : null; };
const byId = new Map(roads.ways.map((w) => [w.id, w])), inMap = (x, z) => Math.abs(x) < 1245 && Math.abs(z) < 1495;
const kerbs = built.curbs.filter((c) => !c.island && c.pts.length > 3 && !byId.get(c.way)?.bridge && inMap(c.pts[0], c.pts[1]));
const place = (x, z) => `${x.toFixed(0)}, ${z.toFixed(0)}`;

test('a kerb that goes on within 3 m is one kerb', () => {
  const hints = { carried: render.carried, flush: render.flush, inSquare: new Set(render.inSquare), inSlabs: new Set(render.inSlabs), inArea: new Set(render.inArea), lift: new Set(), trim: render.trim };
  const high = B.loweredKerbs(roads, hints, markings, B.carriedPavements(roads, hints)), ends = [];
  for (const c of kerbs) for (const p of [c.pts, [...c.pts.slice(-2), ...c.pts.slice(-4, -2)]]) {
    const l = Math.hypot(p[0] - p[2], p[1] - p[3]) || 1;
    ends.push({ c, x: p[0], z: p[1], ux: (p[0] - p[2]) / l, uz: (p[1] - p[3]) / l });
  }
  const next = new Map(ends.map((e) => [e, ends.reduce((m, o) => { const d = o.c === e.c ? Infinity : Math.hypot(o.x - e.x, o.z - e.z); return d < m.d ? { o, d } : m; }, { d: Infinity })]));
  const gaps = ends.filter((e, i) => { const { o, d } = next.get(e); return d > 0.3 && d < 3 && next.get(o).o === e && i < ends.indexOf(o) && e.ux * o.ux + e.uz * o.uz < -0.5 && high((e.x + o.x) / 2, (e.z + o.z) / 2) > 0.06; });
  assert.ok(ends.length > 3000, `${ends.length} ends`);
  assert.ok(gaps.length < 40, `${gaps.length} gaps (188 before): ${gaps.slice(0, 5).map((e) => place(e.x, e.z)).join('; ')}`);
});

test('no kerb runs a second time 0.3 to 2 m beside itself', () => {
  const cells = new Map(), all = [];
  for (const c of kerbs) for (let i = 0; i + 3 < c.pts.length; i += 2) {
    const [ax, az, bx, bz] = c.pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l * 2)), side = c.side || 1;
    if (l > 1e-3) for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, p = { c, x: ax + (bx - ax) * f, z: az + (bz - az) * f, ux: side * (bx - ax) / l, uz: side * (bz - az) / l, l: l / n }, key = `${Math.floor(p.x / 3)},${Math.floor(p.z / 3)}`;
      all.push(p); cells.get(key)?.push(p) ?? cells.set(key, [p]);
    }
  }
  const twice = all.filter((p) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => (cells.get(`${Math.floor(p.x / 3) + i},${Math.floor(p.z / 3) + j}`) ?? []).some((o) => {
    const dx = o.x - p.x, dz = o.z - p.z, t = Math.abs(dz * p.ux - dx * p.uz);
    return o.c !== p.c && Math.abs(dx * p.ux + dz * p.uz) < 0.3 && t > 0.3 && t < 2 && p.ux * o.ux + p.uz * o.uz > 0.8;
  }))));
  const m = twice.reduce((s, p) => s + p.l, 0);
  assert.ok(m < 30, `${m.toFixed(0)} m (150 before): ${twice.slice(0, 5).map((p) => place(p.x, p.z)).join('; ')}`);
});

test('a short kerb that begins and ends free lies flush with the road', () => {
  const at = { x: 0, z: 0, tx: 1, tz: 0, ox: 0, oz: 1, y: 0 }, run = (x, l) => ({ side: 1, samples: [0, 1, 2, 3, 4].map((k) => ({ ...at, x: x + (k * l) / 4, t: x + (k * l) / 4 })) });
  const plan = { way: { id: 1 }, runs: [run(0, 5), run(40, 30)], strips: { 1: [[-10, 100]], '-1': [] } };
  B.tidyKerbs(new Map([[1, plan]]), [], () => true);
  assert.deepEqual(plan.runs.map((r) => !!r.low), [true, false]);
});

test('no paint climbs a wall', () => {
  const { position: P, index: I } = built.geos.markings.arrays(), up = [];
  for (let k = 0; k < I.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const u = 3 * I[k + a], v = 3 * I[k + b], dy = Math.abs(P[u + 1] - P[v + 1]);
    if (dy > 0.5 && dy > Math.hypot(P[u] - P[v], P[u + 2] - P[v + 2]) && inMap(P[u], P[u + 2])) { up.push([P[u], P[u + 2]]); break; }
  }
  const spots = new Set(up.map(([x, z]) => `${Math.round(x / 5) * 5}, ${Math.round(z / 5) * 5}`));
  assert.ok(spots.size <= 6, `${spots.size} places: ${[...spots].slice(0, 8).join('; ')}`);
});

test('a painted line that crosses a kerb ends there (pipeline/roads/paint_ends.mjs)', () => {
  const left = paintOverKerbs(roads.ways, built.curbs, markings.lines, trackStrokes(survey)).map(([n]) => markings.lines[n]);
  assert.ok(left.length <= 3, `${left.length} lines run up onto a pavement: ${left.slice(0, 5).map((l) => place(l[5], l[6])).join(' | ')}`);
});

test('give-way teeth lie on the road', () => {
  let n = 0, on = 0;
  for (const g of markings.glyphs) if (g[0] === 'tooth' || g[0] === 'triangle') { n++; if (ground(g[1], g[2]) === 'sidewalk') on++; }
  assert.ok(n > 1000, `${n} teeth`);
  assert.ok(on < 0.03 * n, `${on} of ${n} on a pavement`);
});

test('the stroke of a bay ends at the kerb, one that lies further on the pavement is meant', () => {
  const walk = (x) => x > 5;
  assert.ok(Math.abs(M.offKerb([0, 0, 5.4, 0], walk)[2] - 5) < 0.11);
  assert.ok(Math.abs(M.offKerb([5.4, 0, 0, 0], walk)[0] - 5) < 0.11);
  assert.equal(M.offKerb([0, 0, 7, 0], walk)[2], 7);
});

test('bare patches in the middle of the paving are paved', () => {
  const { rings } = json('../pipeline/roads/scraps.json');
  const bare = rings.filter((r) => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return !ground((2 * x) / r.length, (2 * z) / r.length); });
  assert.ok(rings.length > 200 && bare.length < 0.1 * rings.length, `${bare.length} of ${rings.length} bare, e.g. ${bare.slice(0, 4).map((r) => place(r[0], r[1])).join('; ')}`);
});

test('where a street goes on, its lanes lead over without a jump to the side', async () => {
  const net = parseNetwork(await assets.loadJSON('traffic/network.json')), { lanes, junctions } = buildLanes(net), bad = [], p = {};
  const at = (el, s) => { elPoint(el, s, p); return { ...p }; }, turn = (a, b) => Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), dir = (o) => Math.atan2(o.dx, -o.dz);
  let n = 0;
  for (const A of lanes) for (const id of junctions[A.to].outLanes) {
    const L = lanes[id];
    if (L.link === A.link || (A.nl !== L.nl ? A.k !== Math.min(L.k, A.nl - 1) : A.k !== L.k)) continue;
    const from = dir(at(A, Math.max(0, A.len - 6))), to = dir(at(L, Math.min(L.len, 6))), a = at(A, A.len), b = at(L, 0);
    if (turn(from, to) > 0.3 || !inMap(a.x, a.z)) continue;
    n++;
    const c = connector(net, A, L).pts;
    let worst = 0;
    for (let i = 2; i < c.length; i += 2) if (Math.hypot(c[i] - c[i - 2], c[i + 1] - c[i - 1]) > 1e-3) worst = Math.max(worst, turn(from, Math.atan2(c[i] - c[i - 2], -(c[i + 1] - c[i - 1]))));
    if (worst > 0.45 && Math.abs((b.x - a.x) * a.dz - (b.z - a.z) * a.dx) > 0.3) bad.push(place(a.x, a.z));
  }
  assert.ok(n > 1200, `${n} joins`);
  assert.ok(bad.length < 0.08 * n, `${bad.length} of ${n}: ${bad.slice(0, 6).join('; ')}`);
});

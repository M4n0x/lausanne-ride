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
import { Kerbs } from '../pipeline/traffic/clear_lanes.mjs';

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

test('no lane arrow and no painted word lies across a kerb or on a pavement (w20x: Avenue de la Tour Haldimand, its kerb was 1.2 m off)', () => {
  const signs = [...survey.arrows.map(([, x, z]) => ['arrow', x, z]), ...survey.words.map(([text, x, z]) => [text, x, z]), ...survey.zones.map(([text, x, z]) => [text, x, z])], cells = new Map();
  for (const { pts: P } of kerbs) for (let i = 0; i + 3 < P.length; i += 2) for (const k of new Set([[0, 1], [2, 3]].map(([a, b]) => `${Math.floor(P[i + a] / 10)},${Math.floor(P[i + b] / 10)}`))) cells.get(k)?.push(P.slice(i, i + 4)) ?? cells.set(k, [P.slice(i, i + 4)]);
  const nearest = (x, z) => Math.min(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(`${Math.floor(x / 10) + i},${Math.floor(z / 10) + j}`) ?? [])).map(([ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * u - x, az + dz * u - z);
  }));
  assert.ok(signs.length > 600, `${signs.length} signs`);
  assert.deepEqual(signs.filter(([, x, z]) => inMap(x, z) && (nearest(x, z) < 0.3 || ['sidewalk', 'slabs'].includes(ground(x, z)))), []);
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

test('a kerb that stops in the open road is let down at that end, one that stops at a pavement is not', () => {
  const at = { z: 0, tx: 1, tz: 0, ox: 0, oz: 1, y: 0 }, samples = [...Array(16)].map((_, k) => ({ ...at, x: 2 * k, t: 2 * k })), plan = { way: { id: 1 }, runs: [{ side: 1, samples }], strips: { 1: [[-10, 100]], '-1': [] } };
  B.tidyKerbs(Object.assign(new Map([[1, plan]]), { road: (x) => x > 20 }), [], () => true);
  const [r] = plan.runs, h = B.runHeight(r, () => B.CURB_H);
  assert.deepEqual(r.tips, [{ x: 30, z: 0 }]);
  assert.ok(h(30, 0) < 0.04 && h(29.5, 0) < 0.04, `${h(30, 0)} m at the end`);
  assert.equal(h(28, 0), B.CURB_H); assert.equal(h(0, 0), B.CURB_H);
});

/** Ends of drawn kerbs with no other kerb within 1.2 m and carriageway beyond and on both sides: [{ x, z, way, high: m the stone stands up there }] */
function freeEnds() {
  const K = new Kerbs(roads, survey, render.corners), W = { w: { id: 0, nodes: [], bridge: false, tunnel: false } }, cells = new Map(), out = [], key = (x, z) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
  const all = built.curbs.filter((c) => c.pts.length > 3), put = (map, x, z, v) => { const k = key(x, z); map.get(k)?.push(v) ?? map.set(k, [v]); }, round = (map, x, z) => [-2, 0, 2].flatMap((i) => [-2, 0, 2].flatMap((j) => map.get(key(x + i, z + j)) ?? []));
  for (const c of all) for (let i = 2; i < c.pts.length; i += 2) {
    const [ax, az, bx, bz] = c.pts.slice(i - 2, i + 2), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
    for (let k = 0; k <= n; k++) put(cells, ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, c]);
  }
  const { position: P } = built.geos.curb.arrays(), stone = new Map();
  for (let i = 0; i < P.length; i += 3) put(stone, P[i], P[i + 2], [P[i], P[i + 2], P[i + 1]]);
  for (const c of kerbs) {
    const p = c.pts, n = p.length;
    for (const [x, z, bx, bz] of [[p[0], p[1], p[2], p[3]], [p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]) {
      if (round(cells, x, z).some(([a, b, o]) => o !== c && Math.hypot(a - x, b - z) < 1.2)) continue;
      const l = Math.hypot(x - bx, z - bz) || 1, ux = (x - bx) / l, uz = (z - bz) / l;
      if (![[0.5, 0], [1.2, 0], [0.3, 0.7], [0.3, -0.7], [0.3, 1.4], [0.3, -1.4]].every(([a, t]) => K.paved(x + ux * a - uz * t, z + uz * a + ux * t, W))) continue;
      out.push({ x, z, way: c.way, high: Math.max(0, ...round(stone, x, z).filter(([a, b]) => Math.hypot(a - x, b - z) < 0.3).map(([a, b, y]) => y - hf.getHeight(a, b))) });
    }
  }
  return out;
}

test('kerbs that end in the open road go down to it (w20: 47 of 128 stood up square, 13 of 41 north of the Rue Caroline)', () => {
  const ends = freeEnds(), north = ends.filter((e) => e.z < -620), blunt = ends.filter((e) => e.high > 0.09), tell = (l) => l.slice(0, 8).map((e) => `${place(e.x, e.z)} (${e.way}, ${e.high.toFixed(2)} m)`).join('; ');
  assert.ok(north.length <= 28, `${north.length} ends north of z = -620 (41 before): ${tell(north)}`);
  // (the rest go down to the road, but for seven the rule does not catch: the number may only fall)
  assert.ok(blunt.length <= 7 && blunt.filter((e) => e.z < -620).length <= 3, `${blunt.length} stand up square: ${tell(blunt)}`);
});

test('ten places of the north where the kerb lay up to 4 m off or a pavement was missing (w20)', () => {
  for (const [name, road, walk] of [['Rue de Genève, tram', [-899.7, -1020.7], [-899.5, -1021.8]], ['Rue de Genève, Flon', [-501.3, -887.7], [-500.9, -888.7]],
    ['Avenue de Béthusy', [918.6, -798.3], [918.1, -799.3]], ['Avenue Pierre-Decker', [629.5, -1396.5], [629.6, -1397.5]], ['Place de la Riponne', [-113.7, -1027.1], [-114.7, -1027.5]],
    ['Chemin des Rosiers', [-851.0, -1258.4], [-850.1, -1257.7]], ['Chemin de Verdonnet', [887.1, -1289.9], [888.2, -1289.0]], ['Chemin de Mont-Paisible', [796.6, -1313.3], [796.5, -1314.4]],
    ['Avenue de Beaumont', [874.2, -1207.5], [873.1, -1207.3]], ['Rue Louis-Auguste-Curtat', [148.4, -851.7], [147.4, -852.1]]]) {
    assert.equal(ground(...road), 'asphalt', `${name}: roadway at ${road}`);
    assert.ok(['sidewalk', 'slabs'].includes(ground(...walk)), `${name}: pavement at ${walk}, not ${ground(...walk)}`);
  }
});

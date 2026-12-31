// Stairs in the open (w19): every flight lies in its own opening of the ground, with as many treads as its height asks for, and leads from
// ground to ground; no retaining wall stands in one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';
import { Pits, without } from '../src/world/stairs/pits.js';
import { treads, sides, runs, rails, handrails, across, sill, openAt, wayIn, stepped, buildStairs, HAND, GAP } from '../src/world/stairs/mesh.js';
import { registerColliders } from '../src/world/stairs/colliders.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Geo } from '../src/world/roads/build.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(fs.readFileSync(data('stairs/stairs.json')));
const hf = await Heightfield.load(), F = hf.pits.flights, by = new Map(F.map((f) => [f.id, f]));
const Q = {}, at = (f, s, t = 0) => { f.at(s, t, Q); return hf.getHeight(Q.x, Q.z); };

/** A level field of 40 x 40 m at 100 m with a terrace at 103 m from z = 20 on. */
function terrace(flights) {
  const N = 21, d = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = j * 2 >= 20 ? 103 : 100;
  const h = new Heightfield({ x0: 0, z0: 0, cols: N, rows: N, res: 2, scale: 0.01, offset: 0 }, d);
  return h.openStairs({ flights, wells: [] });
}

test('stairs: polygon without a hole keeps its area', () => {
  const area = (P) => { let s = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s) / 2; };
  const cell = [[0, 0], [2, 0], [2, 2], [0, 2]], hole = [[0.5, -1], [1.5, -1], [1.5, 1.5], [0.5, 1.5]];
  assert.ok(Math.abs(without(cell, hole).reduce((s, p) => s + area(p), 0) - (4 - 1.5)) < 1e-9);
  assert.deepEqual(without(cell, [[5, 5], [6, 5], [6, 6], [5, 6]]), [cell]);
});

test('stairs: a flight in a cut runs straight, the terrace beside it stays level', () => {
  // cut into the terrace: foot at z 18 (100 m), head at z 25 (103 m), 18 steps
  const h = terrace([{ id: 1, p: [21, 18, 21, 25], w: 2, y: [0, 100, 7, 103], n: [18], l: [103, 103, 103, 103], r: [103, 103, 103, 103], m: 0, h: 3 }]);
  const f = h.pits.flights[0];
  for (let s = 0; s <= 7; s += 0.25) assert.ok(Math.abs(h.getHeight(21, 18 + s) - (100 + 3 / 7 * s)) < 0.02, `tread line at ${s} m: ${h.getHeight(21, 18 + s)}`);
  for (const x of [19.4, 22.6]) for (const z of [21.5, 23, 24.5]) assert.ok(Math.abs(h.getHeight(x, z) - 103) < 0.02, `terrace at (${x}, ${z}): ${h.getHeight(x, z)}`);
  const T = treads(f), level = T.filter((t) => typeof t[2] === 'number');
  assert.equal(level.length, 19); // 17 treads and the half ones at both ends
  for (const side of [-1, 1]) for (const o of sides(f, side, h)) if (o.s > 2.5 && o.s < 6.5) assert.ok(o.top > 103 - 0.01, 'the side reaches the terrace');
  // the ground left beside it: nothing drawn in the opening
  for (const [k] of h.pits.cells) h.pits.faces(k, (poly) => {
    const i = k % h.cols, j = (k - i) / h.cols, x = poly.reduce((s, p) => s + p[0], 0) / poly.length, z = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    assert.ok(!h.pits.inside((i + x) * 2, (j + z) * 2), 'ground over the treads');
  });
});

test('stairs: the file holds the open flights, steps as high as steps are', () => {
  assert.ok(F.length > 400, `${F.length} flights`);
  assert.ok(fs.statSync(data('stairs/stairs.json')).size < 150_000);
  const odd = [];
  for (const f of json.flights) for (let k = 0; 2 * k + 3 < f.y.length; k++) {
    if (f.seats) continue;      // rows of seats, 0.8 m high: no steps (checked by themselves below)
    const n = f.n[k], d = Math.abs(f.y[2 * k + 3] - f.y[2 * k + 1]);
    if (n ? d / n < 0.07 || d / n > 0.24 : d > 0.45) odd.push(`${f.id}: ${d.toFixed(2)} m in ${n} steps`);
  }
  assert.ok(odd.length <= F.length * 0.03, `${odd.length}: ${odd.slice(0, 12).join('; ')}`);
});

test('stairs: no step in the way up, both ends on the ground they lead to', () => {
  const bad = [], ends = [];
  for (const f of F) {
    for (let s = 0.1; s < f.L; s += 0.2) { const d = Math.abs(at(f, s) - at(f, s - 0.1)); if (d > 0.18) bad.push(`${f.id} at ${s.toFixed(1)} m: ${d.toFixed(2)}`); }
    if (f.fixed) continue;
    for (const e of [0, 1]) if (!(f.shut & (e + 1)) && Math.abs(at(f, e ? f.L + 0.05 : -0.05) - f.height(e ? f.L : 0)) > 0.03) ends.push(f.id);
  }
  assert.deepEqual(bad, []);
  assert.ok(ends.length < F.length * 2 * 0.3, `${ends.length} of ${F.length * 2} ends more than 3 cm off the ground before them`);
});

test('stairs: no retaining wall in an opening', () => {
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))))), bad = [];
  for (const w of walls) if (w.kind !== 'portal' && w.kind !== 'barrel') for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      for (const f of F) { if (f.fixed || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue; f.locate(x, z, Q); if (Q.over < 1e-6 && Q.d < f.half - 0.1 && Q.s > 0.1 && Q.s < f.L - 0.1) bad.push(`${f.id} (${x.toFixed(1)}, ${z.toFixed(1)})`); }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('stairs: the places players reported', () => {
  // the round well at Port-Franc: level paving round it, floor 5.4 m lower, the flight along its wall
  assert.ok(Math.abs(hf.getHeight(-385.2, -768.7) - 479.4) < 0.15); assert.ok(Math.abs(hf.getHeight(-390.4, -768.7) - 474.0) < 0.05);
  const w = by.get(1380921254); assert.equal(w.n.reduce((a, b) => a + b), 33);
  // in front of the school: up to a landing and down again
  assert.ok(Math.abs(hf.getHeight(109, -842.9) - 516.1) < 0.02); assert.ok(hf.getHeight(109, -840.5) < 514.2);
  // cut into the terrace: treads well under the ground beside them
  for (const [id, deep] of [[338958733, 1.5], [333350263, 2.5], [435635576, 2.5]]) {
    const f = by.get(id); assert.ok(f, `flight ${id}`);
    const d = Math.max(...[-1, 1].flatMap((side) => sides(f, side, hf).map((o) => o.g - o.y))); assert.ok(d > deep, `${id}: ${d.toFixed(2)} m below the terrace`);
  }
  // down to a passage under the street: an opening as high as a person, as wide as the flight
  for (const id of [435635576, 333350263]) { const f = by.get(id), d = across(f, hf).find((o) => o.door); assert.ok(d && d.door - d.y0 > 2 && d.open >= 0.7, `way out at the foot of ${id}`); }
});

test("stairs: the outside stair at the south-east corner of the children's hospital is as wide as the laser has it, its way on at the top without a hole (by_hand.json) (w19)", () => {
  // surveyed 2.2 m wide, 3.3 to 4.4 m in the laser of 2025; at its bend the side was once read 6 m down, behind the wall: a hole of 2.3 m in the path along it
  const f = by.get(1375862251); assert.ok(f.half > 1.55 && f.half < 2.05, `half as wide: ${f.half}`); assert.equal(f.n.reduce((a, b) => a + b), 40);
  const q = {}; for (const [x, y] of [[721.5, 576.0], [726.3, 577.6], [731.3, 579.22], [736.6, 580.86], [741.9, 582.53]]) for (const c of [-1.5, 0, 1.5]) { f.at(x - 721.3, c, q); assert.ok(Math.abs(hf.getHeight(q.x, q.z) - y) < 0.25, `(${q.x.toFixed(1)}, ${q.z.toFixed(1)}): ${hf.getHeight(q.x, q.z).toFixed(2)}, laser ${y}`); }
  for (const [x, z] of [[745.3, -1288], [746, -1288]]) assert.ok(Math.abs(hf.getHeight(x, z) - 582.4) < 0.4, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}`);
});

test('stairs: a level end has no stone edge beside ground on its own level (w20: 935 m of it, 11 cm high, ran over streets, yards and lawns)', () => {
  let edge = 0;
  for (const f of F) {
    const [a, b] = stepped(f);
    for (const side of [-1, 1]) {
      const P = sides(f, side, hf);
      for (let k = 1; k < P.length; k++) {
        const [p, q] = [P[k - 1], P[k]], s = (p.s + q.s) / 2;
        if ((s < a - 0.5 || s > b + 0.5) && Math.abs(p.g + q.g - p.y - q.y) < 0.36 && !openAt(f, side, s, P)) edge += q.s - p.s;
      }
    }
  }
  assert.ok(edge < 40, `${edge.toFixed(0)} m`);
});

test('stairs: a flight ends where the street begins, not at its middle line (w20: strips of slabs across the lanes at 53 ends)', () => {
  const q = {};
  for (const [id, x, z] of [[44962560, 1020.5, 50.5], [44860526, -1118.2, -989.6], [329712958, 433.8, -946.9], [1223205786, 996.1, -282.9], [614200357, 1213.5, -803.8], [61716966, 189.4, -1291.6], [45269833, 141, -1141.4]]) {
    const f = by.get(id); let d = Infinity;
    for (let s = 0; s <= f.L; s += 0.25) { f.at(s, 0, q); d = Math.min(d, Math.hypot(q.x - x, q.z - z)); }
    assert.ok(d > 1 && d < 12, `${id} ends ${d.toFixed(1)} m from the middle of the street`);
  }
});

test('stairs: where the ground beside a flight ends at a wall its cheek ends upright, not in a ramp twisted up the steps (w19, report 21)', () => {
  const f = by.get(338958733), W = sides(f, -1, hf), up = W.slice(1).filter((o, k) => o.s - W[k].s < 0.15 && o.top - W[k].top > 2);
  assert.equal(up.length, 1); assert.ok(up[0].s > 4.4 && up[0].s < 5.4, `the tip of the terrace stands at ${up[0].s.toFixed(2)} m`);
  const bad = [];
  for (const g of F) for (const side of [-1, 1]) {
    const P = sides(g, side, hf);
    for (let k = 1; k < P.length; k++) {
      const a = P[k - 1], b = P[k], d = Math.abs((b.top - b.y) - (a.top - a.y));
      if (b.s - a.s < 0.15 || b.s - a.s > 0.75 || d < 1.5) continue;
      // sharp: within a tenth of that stretch the ground beside it does most of the way
      const q = {}, G = Array.from({ length: 11 }, (_, i) => { g.at(a.s + ((b.s - a.s) * i) / 10, side * (g.half + 0.27), q); return hf.getHeight(q.x, q.z); });
      if (Math.max(...G.slice(1).map((v, i) => Math.abs(v - G[i]))) > 0.75 * Math.abs(G[10] - G[0]) && Math.abs(G[10] - G[0]) > 1.5) bad.push(`${g.id} side ${side} at ${a.s.toFixed(1)} m: ${d.toFixed(1)} m up in ${(b.s - a.s).toFixed(2)} m`);
    }
  }
  assert.deepEqual(bad, []);
});

/** The top of a side, wall or edge stone: how often it bends (against the level and against the steps; the upright end of a wall is no bend, nor is what lies at a way in), and how deep
 *  it dips between two higher places at most 5 m apart, up to 1 m. */
function topline(P, way = () => false) {
  let bends = 0, dip = 0;
  const g = (a, b, f) => (f(b) - f(a)) / Math.max(0.02, b.s - a.s), T = (o) => o.top, O = (o) => o.top - o.y, near = (a, b) => b.s - a.s < 0.13;
  for (let k = 1; k + 1 < P.length; k++) if (!way(P[k]) && !near(P[k - 1], P[k]) && !near(P[k], P[k + 1]) && [T, O].every((f) => Math.abs(g(P[k - 1], P[k], f) - g(P[k], P[k + 1], f)) > 0.08)) bends++;
  for (let a = 0; a < P.length; a++) for (let b = a + 2, lo = Infinity; b < P.length && P[b].s - P[a].s <= 5 && !way(P[b - 1]); b++) { lo = Math.min(lo, P[b - 1].top); const d = Math.min(P[a].top, P[b].top) - lo; if (d <= 1) dip = Math.max(dip, d); }
  return { bends, dip };
}

test('stairs: the wall beside a flight is built in straight lines, not over every hump of the ground behind it (w28, report 155)', () => {
  // the same cut into the terrace as above; the survey sees its edge between 102.7 and 103.1 m, and at the head of the steps the ground 40 cm lower than there
  const edge = [103, 102.75, 103.1, 102.8, 103.05, 102.7, 102.95, 102.6], h = terrace([{ id: 1, p: [21, 18, 21, 25], w: 2, y: [0, 100, 7, 103], n: [18], l: edge, r: [103, 103, 103, 103], m: 0, h: 3 }]);
  const f = h.pits.flights[0], P = sides(f, -1, h), { bends, dip } = topline(P);
  assert.ok(bends <= 1 && dip < 0.03, `the top bends ${bends} times and dips by ${dip.toFixed(2)} m: ${P.map((o) => o.top.toFixed(2)).join(' ')}`);
  for (const o of P) { f.at(Math.min(6.95, Math.max(0.05, o.s)), -(f.half + 0.25), Q); const g = h.getHeight(Q.x, Q.z); assert.ok(o.top > Math.max(g, o.y) && o.top < 103.5, `at ${o.s.toFixed(1)} m: ${o.top.toFixed(2)} beside ground at ${g.toFixed(2)}`); }
  // all over the city: 3,477 bends and 198 sides with a dip before
  let bends2 = 0, wavy = 0;
  for (const q of F) if (!q.own && !q.steel) for (const side of [-1, 1]) if (!q.row?.includes(side)) { const S = sides(q, side, hf), t = topline(S, (o) => openAt(q, side, o.s, S)); bends2 += t.bends; if (t.dip > 0.06) wavy++; }
  assert.ok(bends2 < 740 && wavy < 55, `${bends2} bends, ${wavy} sides with a dip`);
});

test('stairs: a wall ends upright, and the railing on it ends there with a post: it does not plunge to the steps (w28, report 155)', () => {
  const steep = [];
  for (const f of F) if (!f.own && !f.steel) for (const side of [-1, 1]) if (!f.row?.includes(side)) {
    const P = sides(f, side, hf);
    for (const r of runs(f, side, P)) if (r.kind === 'guard') for (const L of rails(P, r)) for (let k = 1; k < L.length; k++) { const a = L[k - 1], b = L[k], d = Math.abs(b.top - a.top); if (d > 0.5 && d > 1.1 * (b.s - a.s)) steep.push(`${f.id} side ${side} at ${a.s.toFixed(1)} m: ${d.toFixed(1)} m in ${(b.s - a.s).toFixed(2)} m`); }
  }
  assert.deepEqual(steep, []);
});

/** Every side of a flight that this layer draws, with its stations. */
function* everySide() { for (const f of F) if (!f.own && !f.steel) for (const side of [-1, 1]) if (!f.row?.includes(side)) yield [f, side, sides(f, side, hf)]; }

test('stairs: no railing of a step or two, that is a ladder on a wall: it goes on along its wall, or there is none (w28, report 155)', () => {
  const short = []; let n = 0;
  for (const [f, side, P] of everySide()) for (const r of runs(f, side, P)) if (r.kind === 'guard') for (const L of rails(P, r)) { n++; const d = L.at(-1).s - L[0].s; if (d < 0.9) short.push(`${f.id} side ${side} at ${L[0].s.toFixed(1)} m: ${d.toFixed(2)} m`); }
  assert.deepEqual(short.slice(0, 8), [], `${short.length} of ${n}`);      // 151 of 673 before
});

test('stairs: a handrail is held by the wall as long as that is higher than it, from there on it stands on posts (w28, report 155)', () => {
  // a level wall 2.2 m over the lowest tread, the steps climb 2 m beside it: the rail comes out of it 1 m under its top
  const st = (s, y, top) => ({ s, y, top, g: top, lo: top, x: s, z: 0, ox: s, oz: 0.24 }), L = handrails([st(0, 0, 2.2), st(4, 2, 2.2)], { a: 0, b: 1 }, []);
  assert.equal(L.map((l) => (l.high ? 'wall' : 'posts')).join(), 'wall,posts'); assert.ok(Math.abs(L[0].line.at(-1).o.s - 2.4) < 0.01 && L[1].line[0].o.s === L[0].line.at(-1).o.s, `it changes at ${L[0].line.at(-1).o.s} m`);
  const loose = [];
  for (const [f, side, P] of everySide()) { const R = runs(f, side, P), G = R.filter((r) => r.kind === 'guard');
    for (const r of R) if (r.kind === 'hand') for (const { high, line } of handrails(P, r, G)) if (high) for (const { o } of line) if (o.top - o.y < HAND) loose.push(`${f.id} side ${side} at ${o.s.toFixed(1)} m: ${(HAND - o.top + o.y).toFixed(2)} m over the wall`); }
  assert.deepEqual(loose.slice(0, 8), [], `${loose.length} places`);
});

test('stairs: where a side is open the ground beside it says, not the few stations its wall needs (w28: a gap in the low wall round a landing)', () => {
  const off = []; let sum = 0;
  for (const [f, side, P] of everySide()) {
    const S = []; for (let s = 0.1; s < f.L - 0.1; s += 0.1) S.push(s);
    const g = S.map((s) => Math.abs(Math.max(...[0.27, 0.46].map((d) => { f.at(s, side * (f.half + d), Q); return hf.getHeight(Q.x, Q.z); })) - f.height(s))), lim = S.map((s) => wayIn(f, side, s)), want = g.map((v, k) => v <= lim[k]);
    for (let a = 0, b; a < S.length; a = b) { b = a + 1; while (b < S.length && want[b] === want[a]) b++; if (want[a] && a && b < S.length && (b - a) / 10 < GAP) want.fill(null, a, b); }      // (a gap of a step's width: the wall goes on, or not)
    const bad = S.filter((s, k) => want[k] !== null && openAt(f, side, s, P) !== want[k] && Math.abs(g[k] - lim[k]) > 0.04), m = bad.length / 10; sum += m;
    if (m > 0.75) off.push(`${f.id} side ${side} from ${bad[0].toFixed(1)} m: ${m.toFixed(1)} m`);
  }
  assert.deepEqual(off.slice(0, 8), [], `${off.length} sides, ${sum.toFixed(0)} m in all`);
});

test('stairs: the terrace beside the Escalier de Bel-Air carries people, a rider on the steps passes between the walls', async () => {
  const world = new CollisionWorld(hf); await registerColliders(world, { heightfield: hf });
  assert.ok(world.decks.some((d) => Math.abs(d.y0 - 493.8) < 0.01 && Math.hypot(d.x0 + 375, d.z0 + 858) < 5), 'a deck level with Place Bel-Air');
  const f = by.get(949415049);
  for (let s = 0.5; s < f.L; s += 0.5) { f.at(s, 0, Q); const c = world.collide(Q.x, Q.z, 0.45, hf.getHeight(Q.x, Q.z)); assert.ok(!c.hit, `blocked at ${s} m`); }
  // no crater round the light shaft beside the stairs of the car park Bellefontaine
  for (const [x, z] of [[360, -284], [360, -282], [361, -283]]) assert.ok(hf.getHeight(x, z) > 481.4, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(1)}`);
});

test('stairs: nothing stands in the middle of a flight, nor across a bridge or a path over its edge', async () => {
  const world = new CollisionWorld(hf); await registerColliders(world, { heightfield: hf });
  const bad = [];
  for (const f of F) for (let s = 0.4; s < f.L - 0.4; s += 0.4) { f.at(s, 0, Q); const y = hf.getHeight(Q.x, Q.z); if (Math.abs(y - f.height(s)) < 0.3 && world.collide(Q.x, Q.z, 0.3, y).hit) { bad.push(`${f.id} at ${s.toFixed(1)} m`); break; } }
  assert.deepEqual(bad, []);
  // the footbridge way/344984078 spans the flight way/344984084
  const W = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways.find((w) => w.id === 344984078).pts, f = by.get(344984084), n = 30;
  for (let i = 0; i <= n; i++) { const x = W[0] + (W[2] - W[0]) * i / n, z = W[1] + (W[3] - W[1]) * i / n; f.locate(x, z, Q); if (Q.over < 1) assert.ok(!world.collide(x, z, 0.3, 400).hit, `railing across the bridge at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('stairs: a flight goes one way, its line has no hook', () => {
  for (const f of json.flights) {
    if (f.fixed || f.id < 1000 || json.flights.find((q) => q.id === f.id).with) continue;
    for (let i = 2; i < f.p.length - 2; i += 2) { const a = [f.p[i] - f.p[i - 2], f.p[i + 1] - f.p[i - 1]], b = [f.p[i + 2] - f.p[i], f.p[i + 3] - f.p[i + 1]]; assert.ok(a[0] * b[0] + a[1] * b[1] > -0.5 * Math.hypot(...a) * Math.hypot(...b), `${f.id} turns back at point ${i / 2}`); }
  }
});

test('stairs: where a path comes in from the side the flight is open on that side', () => {
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways, shut = []; let n = 0;
  for (const f of F) {
    if (f.fixed || f.own) continue;
    const mine = new Set([f.id, ...(f.with ?? [])]);
    for (const w of ways) {
      if (mine.has(w.id) || w.bridge || w.tunnel || ['elevator', 'corridor', 'platform'].includes(w.kind)) continue;
      const m = w.pts.length / 2, p = Array.from({ length: m }, (_, k) => [w.pts[2 * k], w.pts[2 * k + 1]]);
      for (const P of [p, [...p].reverse()]) {
        const [x, z] = P[0];
        if (x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
        f.locate(x, z, Q);
        if (Q.over > 0 || Q.d > f.half || Q.s < 1 || Q.s > f.L - 1) continue;    // its end lies in the flight: where does it leave it?
        let out = null;
        for (let k = 0; k + 1 < m && !out && k < 6; k++) {
          const [a, b] = [P[k], P[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let t = 0; t < L && !out; t += 0.1) { f.locate(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L, Q); if (Q.d > f.half + 0.12) out = Q.over > 0 ? 'end' : { side: Q.t < 0 ? -1 : 1, s: Q.s }; }
        }
        if (!out || out === 'end') continue;
        n++;
        if (!(f.open ?? []).some(([d, a, b]) => d === out.side && out.s >= a - 0.1 && out.s <= b + 0.1)) shut.push(`${w.id} into ${f.id} at ${out.s.toFixed(1)} m`);
      }
    }
  }
  assert.ok(n >= 12, `${n} paths from the side`);
  assert.deepEqual(shut, []);
});

test('stairs: a side is open only where the ground lies at the level of the treads: nobody looks or falls under them (w19)', () => {
  // (the map ends the flight 44388842 where it goes on down to the yard: 3.2 m of its side stood open over the yard, the sky under its steps)
  let open = 0, shut = 0; const bad = [];
  for (const f of F) if (!f.own) for (const side of [-1, 1]) {
    const P = sides(f, side, hf);
    for (const [d, a, b] of f.open ?? []) if (d === side) for (let s = a + 0.05; s < Math.min(b, f.L); s += 0.1) {
      const c = Math.min(f.L - 0.05, Math.max(0.05, s)), o = openAt(f, side, s, P);
      const g = Math.max(at(f, c, side * (f.half + 0.27)), at(f, c, side * (f.half + 0.46)));      // (behind the edge stone; a slot of a hand's width counts for nothing)
      if (o) open++; else shut++;
      if (o && f.height(s) - g > 0.9) bad.push(`${f.id} at ${s.toFixed(1)} m, ${(f.height(s) - g).toFixed(1)} m over the ground`);
    }
  }
  const f = by.get(44388842), P = sides(f, 1, hf);
  assert.ok(!openAt(f, 1, 3.5, P) && !openAt(f, 1, 4.4, P), 'the landing over the yard is closed');
  assert.ok(open > 8 * shut, `${open} places open, ${shut} closed`);
  assert.ok(bad.length < 4, `${bad.length}: ${bad.slice(0, 6).join('; ')}`);
});

test('stairs: no heap or hollow in a street beside a short flight (w19)', () => {
  // Avenue Marc-Dufour, two metres of steps down from the pavement: the even slope of the paths round them had thrown up the street by 2 m and dug it as deep
  const bad = [];
  for (let x = -1158; x <= -1149; x++) for (let z = -309; z <= -305; z++) { const h = hf.getHeight(x, z); if (Math.abs(h - 424.65) > 0.5) bad.push(`(${x}, ${z}) ${h.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});

test('stairs: a path mapped past a flight leaves no hump or hollow in level ground (w19)', () => {
  // x, z, laser points of 2025; the slope laid along such paths had these corners 1.2 to 2 m off
  for (const [x, z, y] of [[387, -625, 510.0], [-919, -1147, 496.3], [225, -1101, 517.3], [407, -903, 533.3], [-1103, -607, 460.9], [-1153, -309, 424.7], [953, -159, 486.3], [-771, 41, 440.2], [-183, 539, 403.7]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.7, `ground at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, surveyed ${y}`);
});

// (w19) the ground is cut square at the outer corner of a bend, asked there it said it was whole: a hole to look through beside the landing
test('stairs: the outer corner of a bend belongs to the opening, for whoever asks', () => {
  let corners = 0; const out = [];
  for (const f of F) for (let k = 1; k + 1 < f.P.length; k++) for (const side of [-1, 1]) {
    const p = f.P[k], m = Math.hypot(p.mx, p.mz), h = f.half + 0.1;
    if (m < 1.02) continue;                    // (hardly a bend)
    corners++;
    if (!hf.pits.inside(p.x + p.mx * h * side, p.z + p.mz * h * side)) out.push(`${f.id} at (${p.x}, ${p.z})`);
  }
  assert.ok(corners > 20, `${corners} corners`);
  assert.deepEqual(out, []);
});

test('stairs: no retaining wall stands in front of the cheek of a stair built by hand (w19, report 7)', () => {
  // the double flight in front of a school at the Rue Pierre-Viret: the laser saw its cheek, and the search for walls had put an ivy wall before it
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))))), Q = {}, bad = [];
  const made = F.filter((f) => f.fixed);
  assert.ok(made.length >= 3, `${made.length} stairs by hand`);
  for (const w of walls) {
    if (w.kind === 'barrel' || w.kind === 'portal' || w.hero) continue;
    for (const f of made) {
      let m = 0;
      for (let k = 0; k + 1 < w.pts.length; k++) {
        const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = 0; t < L; t += 0.25) {
          const x = a.x + (b.x - a.x) * t / L, z = a.z + (b.z - a.z) * t / L;
          if (x < f.box[0] - 1 || x > f.box[2] + 1 || z < f.box[1] - 1 || z > f.box[3] + 1) continue;
          f.locate(x, z, Q);
          if (Q.over <= 0 && Q.s > 0.3 && Q.s < f.L - 0.3 && Q.d < f.half + 0.55) m += 0.25;
        }
      }
      if (m > 1.5) bad.push(`${w.id} ${m.toFixed(1)} m along ${f.id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('stairs: no gap under the edge of a street that lies over the first or the last step (w19)', () => {
  const top = (t, e) => typeof t[2] === 'number' ? t[2] : t[2][e], bad = [], q = {}; let closed = 0;
  for (const f of hf.pits.flights) for (const end of [0, 1]) {
    if (f.shut & (end + 1)) continue;
    const T = treads(f), y = end ? top(T[T.length - 1], 1) : top(T[0], 0), S = sill(f, end, y, hf), H = [];
    for (let u = 0.05; u < 1; u += 0.1) { f.at(end ? f.L + 0.03 : -0.03, (2 * u - 1) * f.half * 0.995, q); H.push([u, hf.getHeight(q.x, q.z)]); }
    if (H.every(([, h]) => h - y > 1.1)) continue;                       // (a wall across the end)
    closed += S.length > 0;
    for (const [u, h] of H) {
      if (h < y + 0.03) continue;
      const p = S.find(([a, b]) => u >= a.u && u <= b.u), to = p ? p[2] + ((p[3] - p[2]) * (u - p[0].u)) / (p[1].u - p[0].u) : y;
      if (h - to > 0.08) bad.push(`${f.id} end ${end}: ${(h - to).toFixed(2)} m open`);
    }
  }
  assert.ok(closed > 300, `${closed} ends closed`);
  assert.ok(new Set(bad.map((b) => b.split(':')[0])).size <= 6, `${bad.length}: ${bad.slice(0, 6).join('; ')}`);
});

test('stairs: more than five steps and an open side: a handrail, unless OSM says there is none (w19, stairs2)', () => {
  const F = new Map(JSON.parse(fs.readFileSync(data('stairs/stairs.json'))).flights.map((f) => [f.id, f]));
  for (const id of [164587269, 344986262, 647224130, 1202852490, 46834953]) assert.ok(F.get(id).h, `${id}: OSM says nothing, its side is open`);
  for (const id of [329712958, 45193555, 240822325]) assert.ok(!F.get(id).h, `${id}: handrail=no`);
});

test('stairs: no cheek folded into a slot: no single station of the ground beside a flight stands out from both its neighbours (w19)', () => {
  const byHand = new Set(Object.keys(JSON.parse(fs.readFileSync(new URL('../pipeline/stairs/by_hand.json', import.meta.url))).flights).map(Number)), folds = [];
  for (const f of json.flights) if (!byHand.has(f.id) && !f.own && !(f.id > 1200 && f.id < 1300)) for (const k of ['l', 'r']) for (let i = 1; i < (f[k]?.length ?? 0) - 1; i++) {
    // (where a path comes in from that side the ground lies on the treads: build.py ways_in)
    const step = f.y[f.y.length - 2] / (f[k].length - 1), side = k === 'r' ? 1 : -1;
    if (f.open?.some(([o, from, to]) => o === side && (i + 1) * step > from - 0.1 && (i - 1) * step < to + 0.1)) continue;
    const a = f[k][i - 1] - f[k][i], b = f[k][i + 1] - f[k][i];
    if (Math.min(Math.abs(a), Math.abs(b)) > 0.8 && a * b > 0) folds.push(`${f.id} ${k}${i}`);
  }
  assert.deepEqual(folds, []);
});

test('stairs: the rows of concrete seats round the red court at Vidy (w19: a bank of sand)', () => {
  // along the middle of the long bank, from the running track down to the court: 395.86, then every 0.8 m a row 0.8 m lower (laser of 2025)
  const f = F.find((q) => q.id === 141);
  assert.ok(f && f.w > 60 && Math.abs(f.height(0) - 395.86) < 0.05 && Math.abs(f.height(f.L) - 393.07) < 0.05);
  assert.deepEqual(json.flights.filter((q) => q.seats).map((q) => q.id), [141, 142, 143], 'no stair passes for seats');
  assert.deepEqual(treads(f).map((t) => +t[2].toFixed(1)), [395.9, 395.1, 394.3, 393.5, 393.1]);
});

test('a shut end has a wall on both sides: without its height the ground behind it would be NaN, a hole (w19)', () => {
  assert.deepEqual(json.flights.filter((f) => f.shut && !(f.l && f.r)).map((f) => f.id), []);
});

test('stairs: the railing of a side begins where the drop does, also where it grows evenly (the long steps to the station: 4 m without one over 3.6 m)', () => {
  const bare = [];
  for (const f of F) for (const side of [-1, 1]) {
    if (f.isFree(side) || f[side > 0 ? 'pr' : 'pl']) continue;
    const P = sides(f, side, hf), R = runs(f, side, P).filter((r) => r.kind === 'guard');
    for (let k = 1; k < P.length; k++) {      // of two stations beside each other the drop between them is even: from which height on is it more than 1.3 m ...
      const a = P[k - 1], b = P[k], da = a.y - a.lo, db = b.y - b.lo; if (Math.max(da, db) < 1.3 || openAt(f, side, (a.s + b.s) / 2, P) || [a, b].some((o) => (f.gap || []).some(([d, u, v]) => d === side && o.s > u - 0.6 && o.s < v + 0.6))) continue;
      const cut = da < 1.3 ? a.s + (b.s - a.s) * (1.3 - da) / (db - da) : db < 1.3 ? a.s + (b.s - a.s) * (da - 1.3) / (da - db) : null, [s0, s1] = cut === null ? [a.s, b.s] : da < 1.3 ? [cut, b.s] : [a.s, cut];
      const seen = R.reduce((m, r) => m + Math.max(0, Math.min(s1, P[r.b].s) - Math.max(s0, P[r.a].s)), 0); if (s1 - s0 - seen > 0.9) bare.push([f.id, side, +(s1 - s0 - seen).toFixed(1)]);      // ... and no railing
    }
  }
  assert.deepEqual(bare.slice(0, 12), [], `${bare.length} places`);
});

test('stairs: a path that comes aslant to the foot does not lift the ground beside the steps (w19, Rue de la Grotte: shards of asphalt up to 1.7 m high)', () => {
  const f = by.get(338117867);
  assert.ok(Math.abs(f.y.at(-1) - 469.92) < 0.05, `the last steps down to the pavement are there: foot at ${f.y.at(-1)}`);
  const far = [[5, -411, 469.55], [6.5, -410.6, 469.5], [8, -410.6, 469.5], [9, -410.2, 469.5], [10, -409.8, 469.4], [12, -409, 469.4], [14, -408.6, 469.35]]      // [x, z, the laser of 2025]
    .map(([x, z, y]) => [x, z, +(hf.getHeight(x, z) - y).toFixed(2)]).filter((q) => Math.abs(q[2]) > 0.25);
  assert.deepEqual(far, []);
  // one steps in from the side over the last two steps at most: a path that shares its last node with the flight, as in the map
  const long = F.filter((q) => q.id !== f.id).filter((q) => (q.open || []).some(([side, a, b]) => side && b < 1.2 && Math.abs(q.at(b, 0, {}).y - q.at(0, 0, {}).y) > 0.45)).map((q) => q.id);
  assert.deepEqual(long, []);
});

test('ground: a light shaft under gratings is no trench (w20, Rue de la Grotte: the laser looked through the bars, the street had a parapet and a pit 2 m wide)', () => {
  for (const [x, z, y] of [[5.4, -406, 468.85], [5.8, -400, 468.1], [6.4, -394, 467.35]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.3, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, not ${y}`);
  for (const [x, z] of [[8, -404], [8.6, -394]]) assert.ok(hf.getHeight(x, z) > 469, `the garden over it, ${x}, ${z}`);
});

test('stairs: edges set by hand refer to a line that stays (else the flight and its path moved on with every build, w19)', () => {
  const src = (f) => JSON.parse(fs.readFileSync(new URL(`../pipeline/stairs/${f}`, import.meta.url))), survey = src('survey.json'), hand = src('by_hand.json');
  const ids = [...Object.keys(src('widths.json')), ...Object.entries(hand.ends).filter(([, e]) => e.edge).map(([id]) => id)];
  assert.ok(ids.length > 40, `${ids.length} flights`);
  assert.deepEqual(ids.filter((id) => !(hand.flights[id]?.p ?? survey[id]?.p)), []);
});

test('stairs: up to the garden of "Les Jardins" one climbs an open steel stair, not five steps and a bank (w20, report 144)', () => {
  const f = by.get(342163964);
  assert.equal(f.steel, 1); assert.deepEqual(f.n, [0, 12, 0]);
  assert.ok(Math.abs(at(f, 0.2) - 514.3) < 0.2 && Math.abs(at(f, f.L - 0.2) - 516.5) < 0.1, 'from the pavement to the level of the garden');
  f.at(f.L + 0.8, 0, Q); assert.ok(Math.abs(hf.getHeight(Q.x, Q.z) - 516.5) < 0.3, `the garden behind the last step: ${hf.getHeight(Q.x, Q.z)}`);
  for (const side of [-1, 1]) {
    const P = sides(f, side, hf), R = runs(f, side, P), [a, b] = stepped(f);
    assert.deepEqual(R.map((r) => r.kind), ['guard'], `side ${side}: one railing, no wall`);
    assert.ok(P[R[0].a].s <= a + 0.1 && P[R[0].b].s >= b - 0.1, `side ${side}: along all its steps`);
  }
});

test("under the metro viaduct at the Avenue Edouard-Dapples stands a leaning wall, 5 m high, between two upright ones (laser of 2025; w20: a heap of rock and ivy lay there)", async () => {
  const o = json.solids.find((s) => s.id === 'dapples-metro-talus'); assert.ok(o, 'the leaning wall');
  const geos = { concrete: new Geo(true), rails: new Geo(true) }; await buildStairs(geos, { pits: { flights: [], wells: [], solids: [o] } });
  const { position: P, normal: N, index: I } = geos.concrete.arrays(), face = Array.from({ length: I.length / 3 }, (_, k) => [0, 1, 2].map((j) => I[3 * k + j])).filter(([a]) => N[3 * a + 1] > 0.1 && N[3 * a + 1] < 0.9);
  assert.ok(face.length >= 2 && face.every(([a]) => N[3 * a + 2] < -0.8 && N[3 * a + 1] > 0.36 && N[3 * a + 1] < 0.45), 'it looks at the street and leans back by some 24 degrees');
  const y = face.flat().map((i) => P[3 * i + 1]); assert.ok(Math.min(...y) < 416.5 && Math.abs(Math.max(...y) - 421.35) < 0.1, `${Math.min(...y)} to ${Math.max(...y)}`);
  // [x, z, height of the slope there] in the laser
  for (const [x, z, h] of [[-415, 0.5, 418.9], [-413.5, 0.5, 418.2], [-412.5, 1, 418.85], [-411.5, 1.5, 419.3], [-410.5, 1.5, 418.5], [-409.5, 2, 418.75], [-408.5, 2.5, 419.6]]) {
    const w = hf.getHeight(x, z), best = Math.min(...face.map(([a, b, c]) => { const n = [N[3 * a], N[3 * a + 1], N[3 * a + 2]], q = P[3 * a + 1] - ((x - P[3 * a]) * n[0] + (z - P[3 * a + 2]) * n[2]) / n[1]; return Math.abs(q - h); }));
    assert.ok(best < 0.5, `the slope at ${x}, ${z}: ${best.toFixed(2)} m off`); assert.ok(w < h - 0.3, `the ground comes through at ${x}, ${z}: ${w.toFixed(2)}`);
  }
  for (const [x, z] of [[-416, -1.3], [-413, -0.5], [-410, 0.4], [-407.5, 1.1]]) assert.ok(Math.abs(hf.getHeight(x, z) - 416.4) < 0.3, `the pavement before it at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))));
  for (const [x, z] of [[-417.9, 4], [-418.45, 6], [-405.1, 4.6]]) {
    const near = walls.some((w) => w.pts.slice(1).some((q, k) => { const p = w.pts[k], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x + dx * t - x, p.z + dz * t - z) < 0.4 && p.yb < 417.8 && p.yt > 420.8; }));
    assert.ok(near, `an upright wall at ${x}, ${z}`);
  }
});

test('across the street stands its twin, 6 m high, and beside it up to the house a leaning wall of squared stone, 4 m (laser of 2025, photo of 2016; w20y: a heap of rock and ivy)', async () => {
  const by = (id) => { const o = json.solids.find((s) => s.id === id); assert.ok(o, id); return o; };
  const face = async (o, geo) => {
    const geos = { concrete: new Geo(true), ashlar: new Geo(true), rails: new Geo(true) }; await buildStairs(geos, { pits: { flights: [], wells: [], solids: [o] } });
    const { position: P, normal: N, index: I } = geos[geo].arrays(), f = Array.from({ length: I.length / 3 }, (_, k) => [0, 1, 2].map((j) => I[3 * k + j])).filter(([a]) => N[3 * a + 1] > 0.1 && N[3 * a + 1] < 0.9);
    assert.ok(f.length >= 2 && f.every(([a]) => N[3 * a + 2] > 0.8 && N[3 * a + 1] > 0.18 && N[3 * a + 1] < 0.28), `${o.id}: it looks at the street and leans back by some 13 degrees`);
    const Y = f.flat().map((i) => P[3 * i + 1]), [a] = f[0], n = [N[3 * a], N[3 * a + 1], N[3 * a + 2]];
    return { lo: Math.min(...Y), hi: Math.max(...Y), z: (x, y) => P[3 * a + 2] - ((x - P[3 * a]) * n[0] + (y - P[3 * a + 1]) * n[1]) / n[2] };      // where the face is at x, y m high
  };
  const metro = await face(by('dapples-metro-talus-n'), 'concrete'), stone = await face(by('dapples-talus-stein'), 'ashlar');
  assert.ok(metro.lo < 416.5 && Math.abs(metro.hi - 422.3) < 0.15 && stone.lo < 416.7 && Math.abs(stone.hi - 420.5) < 0.15, `${metro.lo} to ${metro.hi}, ${stone.lo} to ${stone.hi}`);
  // points of the laser on the face: [x, height, z]
  for (const [x, y, z] of [[-411.15, 418.5, -15.7], [-409.5, 417.5, -15.05], [-409.5, 420.5, -15.55], [-407.6, 417.5, -14.45], [-407.65, 420.5, -15.2], [-405.65, 417.5, -13.95], [-405.55, 421.5, -14.95], [-403.4, 418.5, -13.45], [-403.5, 420.5, -13.95]])
    assert.ok(Math.abs(metro.z(x, y) - z) < 0.3, `${x}, ${y} m high: the face at ${metro.z(x, y).toFixed(2)}, the laser at ${z}`);
  // no ground before or through the faces, the pavement runs level up to their foot
  for (const [f, xs] of [[metro, [-412, -410.5, -409, -407.5, -406, -404.5, -403]], [stone, [-401.8, -400.9, -400]]]) for (const x of xs) {
    for (let y = f.lo + 0.9; y < f.hi - 0.4; y += 0.5) { const z = f.z(x, y), g = hf.getHeight(x, z + 0.05); assert.ok(g < y, `the ground comes through at ${x}, ${z.toFixed(1)}: ${g.toFixed(2)} over ${y.toFixed(2)}`); }
    const z = f.z(x, f.lo) + 0.6, g = hf.getHeight(x, z); assert.ok(Math.abs(g - 416.4) < 0.3, `the pavement before it at ${x}, ${z.toFixed(1)}: ${g.toFixed(2)}`);
  }
  // no upright wall comes out of a leaning one (a full build had one there again: the rule reads the ground of the last one)
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))))).filter((w) => !w.g && !w.hidden), inside = [];
  for (const id of ['dapples-metro-talus', 'dapples-metro-talus-n', 'dapples-talus-stein']) { const { p, h } = by(id), at = (k, m, t) => p[k] + (p[m] - p[k]) * t;
    for (const s of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const t of [0.2, 0.5, 0.8]) { const x = at(0, 2, s) + (at(6, 4, s) - at(0, 2, s)) * t, z = at(1, 3, s) + (at(7, 5, s) - at(1, 3, s)) * t;
      for (const w of walls) for (let k = 0; k + 1 < w.pts.length; k++) { const a = w.pts[k], b = w.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(a.x + dx * u - x, a.z + dz * u - z) < 0.25 && a.yt + (b.yt - a.yt) * u > h[0] + (h[2] - h[0]) * t + 0.7) inside.push(`${w.id} in ${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`); } } }
  assert.deepEqual([...new Set(inside)], []);
});

test('the pavement under the metro ends at the foot of the leaning walls (w20: it ran on up to 0.8 m behind them, up the bank there, and stuck out of the wall as a spike)', () => {
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways, bad = []; let looks = 0;
  for (const [id, side, name] of [[1209093169, -1, 'dapples-metro-talus'], [1209093169, 1, 'dapples-metro-talus-n'], [1209093169, 1, 'dapples-talus-stein'], [1356306651, 1, 'dapples-talus-stein']]) {
    const { pts, e } = ways.find((w) => w.id === id), { p } = json.solids.find((s) => s.id === name), [ax, az, bx, bz] = p, L = Math.hypot(bx - ax, bz - az); let s0 = 0;
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const dx = pts[k + 2] - pts[k], dz = pts[k + 3] - pts[k + 1], l = Math.hypot(dx, dz);
      for (let s = 0; s < l; s += 0.25) {
        const d = (s0 + s) * 10; let r = 0; while (r + 9 < e.length && e[r + 5] <= d) r += 5;
        const q = r + 5 < e.length ? r + 5 : r, f = q === r ? 0 : (d - e[r]) / (e[q] - e[r]), at = (c) => e[r + c] + (e[q + c] - e[r + c]) * f, t = side * (at(side > 0 ? 2 : 1) + at(side > 0 ? 4 : 3)) / 100;      // outer edge of the pavement
        const x = pts[k] + (dx * s - dz * t) / l, z = pts[k + 1] + (dz * s + dx * t) / l, u = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, off = -side * ((x - ax) * (bz - az) - (z - az) * (bx - ax)) / L;
        if (u < 0.1 || u > L - 0.1) continue;
        looks++; if (off > 0.1 || off < -0.15) bad.push(`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${off.toFixed(2)} m`);
      }
      s0 += l;
    }
  }
  assert.ok(looks > 80, `${looks} looks`); assert.deepEqual(bad, []);
});

test('the path over a landing that stands free of the ground is not drawn on the ground under it (w20x: Escaliers des Grandes-Roches, a scrap of gravel 4 m below the first landing)', () => {
  const { ways } = JSON.parse(fs.readFileSync(data('roads/roads.json'))), own = new Set(json.flights.flatMap((f) => [f.id, ...(f.with ?? [])])), by = new Map(ways.map((w) => [w.id, w])), at = new Map(), bad = [];
  for (const f of json.flights) {
    const w = by.get(f.id); if (!w) continue;
    for (const e of [0, -1]) {           // the level of the flight at the nodes of its ends
      const n = w.nodes.at(e), x = w.pts.at(e ? -2 : 0), z = w.pts.at(e ? -1 : 1), first = Math.hypot(f.p[0] - x, f.p[1] - z) < Math.hypot(f.p.at(-2) - x, f.p.at(-1) - z);
      if (!at.has(n)) at.set(n, []); at.get(n).push(first ? f.y[1] : f.y.at(-1));
    }
  }
  for (const w of ways) {
    if (own.has(w.id) || w.steps || w.bridge || w.tunnel || w.area || w.ys || w.indoor || !at.has(w.nodes[0]) || !at.has(w.nodes.at(-1))) continue;
    const x = (w.pts[0] + w.pts.at(-2)) / 2, z = (w.pts[1] + w.pts.at(-1)) / 2, y = Math.min(...at.get(w.nodes[0]), ...at.get(w.nodes.at(-1)));
    if (Math.hypot(w.pts[0] - w.pts.at(-2), w.pts[1] - w.pts.at(-1)) < 12 && y - hf.getHeight(x, z) > 1.5) bad.push(`${w.id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${(y - hf.getHeight(x, z)).toFixed(1)} m`);
  }
  assert.deepEqual(bad, []);
});

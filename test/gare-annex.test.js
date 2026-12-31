// The building between the avenue and platform 1, west of the passenger building of the station (w30): two floors under a tall tiled roof with seventeen dormers, a tower at its
// south-western corner, a round turret with a bell roof and a spire beside the square, a low wing with a gravel roof that follows the bend of the avenue.
// Heights and places: laser survey of 2025; windows, doors, mouldings: photos of 1998, 2006, 2012, 2016 and 2026 (looked at only).
// Station axes: u to the east, v to the south, heights in m above sea level. N(s, e): along the front on the avenue, out from its gutter; A(a, b): along the wall on the platform, towards the tracks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { annexTasks } from '../src/world/hero-gare/annex.js';
import { flicker } from './flicker.js';
import { turned } from './turned.js';
import { look } from './rays.js';
import { rider } from './riding.js';
import { loadWorld } from '../src/robot/load-world.js';
import { makeFrame } from '../src/world/hero-gare/layout.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)));
const N = (s, e) => [-34.5 + 0.9478 * s - 0.3189 * e, 1.03 - 0.3189 * s - 0.9478 * e], A = (a, b) => [0.9934 * a - 0.1147 * b, 0.1147 * a + 0.9934 * b];
const TO = { n: [0.3189, 0, 0.9478], s: [0.1147, 0, -0.9934], w: [0.9934, 0, 0.1147], e: [-1, 0, 0] };                        // (looking square at a front from outside)
/** Street front of the low wing: the edge of its roof from the corner beside the main front to its western end, and a place t metres along it, d metres inside. */
const EDGE = [[-34.98, -2.78], [-36.6, -2.43], [-38.4, -1.67], [-40.4, -0.9], [-42.1, -0.42], [-44.1, 0.4], [-46.1, 1.05], [-48.2, 1.85], [-50.3, 2.75], [-52.4, 3.95], [-54.2, 5.15], [-56.1, 6.6], [-58.1, 8.4], [-59.8, 10.2], [-61, 11.6], [-61.6, 13.5]];
const bend = (t) => { for (let i = 0; i + 1 < EDGE.length; i++) { const [a, b] = [EDGE[i], EDGE[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (t <= l || i + 2 === EDGE.length) return { p: [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l], n: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l].map((x) => -x) }; t -= l; } };
/** Metres from the edge of the low wing towards the avenue. */
const beyond = (u, v) => { let best = [1e9, 0]; for (let i = 0; i + 1 < EDGE.length; i++) { const [a, b] = [EDGE[i], EDGE[i + 1]], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y), k = Math.max(0, Math.min(1, ((u - a[0]) * x + (v - a[1]) * y) / l / l)), d = Math.hypot(u - a[0] - x * k, v - a[1] - y * k), side = ((v - a[1]) * x - (u - a[0]) * y) / l; if (d < best[0]) best = [d, side]; } return Math.sign(best[1]) * best[0]; };
/** The ground there: the pavement of the avenue rises from 441.5 m to 447.2 m, the platform lies at 447.55 m. */
const ground = (u, v) => { const s = 0.9478 * (u + 34.5) - 0.3189 * (v - 1.03), e = -0.3189 * (u + 34.5) - 0.9478 * (v - 1.03); return (s < 0.75 ? beyond(u, v) > -0.8 : e > 2.6 && s < 26) ? 444.6 + 0.1 * s - (s < 0 ? 0.002 * s * s : 0) : v > 13 ? 447.55 : 447.42; };
const model = (lod) => { const B = new Builder(), ms = []; for (const t of annexTasks(B, D, { ground }, lod)) { const t0 = performance.now(); t(); ms.push(performance.now() - t0); } return { B, ms, L: Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign([...k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]])], { part, col: [...p.col.subarray(k[0], k[0] + 3)] }); })) }; };
const near = model('near'), far = model('far'), both = [['near', near], ['far', far]];
const top = (m, u, v) => { const h = look(m.L, [u, 490, v], [0, -1, 0], 60); return h ? 490 - h.t : NaN; }, see = (m, [u, v], y, d, reach = 40) => look(m.L, [u, y, v], d, reach);
const wood = (c) => c[0] > 1.5 * c[1] && c[1] > 1.2 * c[2], grey = (c) => c[0] < 1.35 * c[2];

/** Roofs in the survey: [u, v, height] of 133 places where they are plain. */
const SURVEY = [
  [-59, 11.5, 453.06], [-55.5, 9.5, 453.08], [-52, 4.5, 453.05], [-51.5, 11, 453.14], [-48, 8.5, 453.14], [-47, 4, 453.1], [-42.5, 11.5, 453.11], [-42, 1, 453.08], [-41.5, 7, 453.15], [-38.5, -1, 453.06], [-38.5, 12.5, 453.1],
  [-37, 6, 453.13], [-34.5, 0, 453.06], [-34.5, 13.5, 464.35], [-33.5, 4, 460.94], [-33.5, 10, 461.4], [-33, 6.5, 461.51], [-32.5, 0.5, 457.23], [-32, 9, 462.44], [-31.5, 11.5, 463.05], [-31.5, 15, 464.45], [-31.5, 17.5, 460.75],
  [-31, 3, 461.21], [-30.5, 5, 462.79], [-30.5, 8, 463.48], [-29.5, 1, 458.92], [-29.5, 10.5, 464.5], [-29.5, 14, 462.12], [-29.5, 17, 460.85], [-28.5, 7, 464.72], [-28.5, 9, 465.15], [-28, 2.5, 461.59], [-28, 4.5, 462.98],
  [-27.5, 11.5, 464.14], [-27, 15.5, 461.2], [-26.5, 5.5, 464.09], [-26.5, 13, 463.06], [-26, 1, 460.97], [-26, 8, 466.08], [-26, 10, 465.47], [-25.5, -1.5, 457.47], [-25, 3, 463.15], [-25, 11.5, 464.35], [-24.5, 15.5, 461.43],
  [-24.5, 17.5, 460.98], [-24, 1, 461.47], [-24, 5.5, 464.75], [-24, 7.5, 466.11], [-24, 9.5, 466.05], [-24, 13.5, 463.43], [-23, -2.5, 457.35], [-23, 2.5, 462.86], [-22.5, 8.5, 466.2], [-22.5, 11.5, 464.57], [-22.5, 18.5, 457.34],
  [-22, 13.5, 463.07], [-21.5, 0, 461.38], [-21.5, 5, 464.92], [-21.5, 15.5, 461.6], [-21, 2.5, 463.4], [-21, 9.5, 466.09], [-20.5, 7, 466.17], [-20, -1, 461.03], [-20, 17, 460.76], [-19.5, 5.5, 466], [-19.5, 12, 464.41],
  [-19, 0.5, 462.47], [-19, 3.5, 464.56], [-19, 8.5, 466.25], [-19, 15, 462.2], [-18, -4.5, 457.1], [-18, 2, 463.65], [-18, 7, 466.26], [-18, 10, 466.07], [-17.5, 17.5, 461.03], [-17, -2, 461.07], [-17, 0.5, 462.83],
  [-17, 5.5, 466.12], [-17, 14, 463.55], [-16.5, 3.5, 465.19], [-16.5, 16, 461.64], [-16, 7, 466.35], [-16, 12, 464.73], [-15.5, -1, 462.13], [-15.5, 9, 466.23], [-15, 13.5, 463.63], [-14.5, 1, 463.85], [-14.5, 15.5, 462.16],
  [-14.5, 18, 460.22], [-14, -2.5, 461.43], [-14, 5, 466.11], [-14, 8, 466.17], [-14, 10.5, 466.06], [-13.5, 2.5, 464.65], [-13.5, 12.5, 464.56], [-13, -6, 457.26], [-13, -0.5, 462.72], [-13, 6.5, 466.01], [-12, -4, 460.98],
  [-12, -2, 461.48], [-12, 9, 465.16], [-12, 16, 462.01], [-12, 18.5, 458.87], [-11.5, 11.5, 464.77], [-11.5, 14, 463.52], [-11, 3.5, 464.21], [-11, 5.5, 464.43], [-11, 7.5, 464.48], [-10.5, -6.5, 460.44], [-10.5, 1, 462.58],
  [-10, 10.5, 463.62], [-10, 16, 462.15], [-9.5, 6.5, 463.31], [-9, 9, 463.18], [-9, 13.5, 462.83], [-9, 17.5, 461.93], [-8, 4, 462.16], [-8, 15.5, 462.1], [-7.5, -6.5, 460.72], [-7.5, 8, 461.75], [-7.5, 12, 461.73],
  [-7, 1.5, 461.41], [-7, 6, 461.4], [-7, 14, 461.39], [-7, 17.5, 461.47], [-6.5, 9.5, 461], [-6, -2, 462.54], [-5.5, -5, 460.77], [-4, 0.5, 457.25], [-4, 2.5, 457.24], [-4, 6, 457.22], [-4, 11.5, 457.19], [-4, 15, 457.26],
];
test('the roofs lie where the survey of 2025 has them: main roof with its copper top, tower, turret, flat roof of the low wing', () => {
  for (const [name, m, mid, most, worst] of [['near', near, 0.07, 0.2, 0.45], ['far', far, 0.1, 0.3, 0.7]]) {
    const E = SURVEY.map(([u, v, y]) => [Math.abs(top(m, u, v) - y), u, v, y]).sort((p, q) => p[0] - q[0]), n = E.length, say = (e) => `${e[0].toFixed(2)} at ${e.slice(1)}`;
    assert.ok(E.every((e) => Number.isFinite(e[0])), `${name}: no roof at ${E.filter((e) => !Number.isFinite(e[0])).map((e) => e.slice(1)).join('; ')}`);
    assert.ok(E[n >> 1][0] < mid, `${name}: half of them off by ${say(E[n >> 1])}`); assert.ok(E[Math.floor(n * 0.92)][0] < most, `${name}: ${say(E[Math.floor(n * 0.92)])}`); assert.ok(E[n - 1][0] < worst, `${name}: ${E.slice(-6).map(say).join('; ')}`);
  }
});

/** The dormers: a place on the gutter line before each, the direction into the house. */
const IN = { n: [0.3189, 0.9478], s: [0.1147, -0.9934], w: [0.9934, 0.1147], e: [-1, 0], bay: [-0.9934, -0.1147] };
const DORMERS = [...[2.35, 6.76, 11.14, 15.63, 20.09].map((s) => ['n', N(s, 0)]), ...[-25.92, -22.34, -18.71, -15.1, -11.49, -6.36].map((a) => ['s', A(a, 21.43)]), ...[8.94, 12.85].map((b) => ['w', A(-35.4, b)]), ...[3.83, 8.14, 13.09].map((v) => ['e', [-3.75, v]]), ['bay', A(-2.03, 17.35)]];
/** The eaves of the tower lie over the near side of the two dormers beside it. */
const underTower = (side, u, v, x) => (side === 's' && u < -28 && x < 0) || (side === 'w' && v > 8 && x > 0);
test('seventeen dormers on the steep foot of the roof: ridge, sides and finial as surveyed, a window under each', () => {
  assert.equal(DORMERS.length, 17);
  for (const [name, m] of both) for (const [side, [u, v]] of DORMERS) {
    const [du, dv] = IN[side], P = (d, x) => [u + du * d - dv * x, v + dv * d + du * x], what = `${name}, ${side} at ${u.toFixed(1)}, ${v.toFixed(1)}`;
    const ridge = top(m, ...P(1.8, 0)); assert.ok(Math.abs(ridge - 461.29) < (m === near ? 0.12 : 0.2), `${what}: ridge ${ridge.toFixed(2)}`);
    for (const x of [-1.05, 1.05]) { if (underTower(side, u, v, x)) continue; const y = top(m, ...P(1.45, x)); assert.ok(Math.abs(y - 459.7) < (m === near ? 0.16 : 0.35), `${what}: side ${y.toFixed(2)}`); }
    const h = see(m, P(-4, 0.12), 458.5, [du, 0, dv]); assert.ok(h && h.part === 'glass' && h.t > 4.7 && h.t < 6, `${what}: window ${h?.part} ${h?.t.toFixed(2)}`);
    for (const x of [-1.6, 1.6]) { const q = see(m, P(-4, x), 458.6, [du, 0, dv]); assert.ok(q && q.part !== 'glass' && q.t > 5, `${what}: beside the window ${q?.part} ${q?.t.toFixed(2)}`); }
  }
  for (const [side, [u, v]] of DORMERS) { const [du, dv] = IN[side]; let y = 0; for (const x of [-0.02, 0, 0.02]) for (const d of [1.3, 1.33, 1.36]) y = Math.max(y, top(near, u + du * d - dv * x, v + dv * d + du * x)); assert.ok(y > 462.1 && y < 462.6, `finial ${side} ${u.toFixed(1)}: ${y.toFixed(2)}`); }
});

test('five windows on both floors towards the avenue, on the axes of the dormers; pale wall with grooves below, grey render above, stone between', () => {
  const X = [2.38, 6.83, 11.28, 15.73, 20.18];
  for (const [name, m] of both) for (const s of X) {
    for (const [y, lo, hi, what] of [[450, 7.0, 8.1, 'ground floor'], [454.2, 7.1, 8.1, 'first floor'], [455.6, 7.1, 8.1, 'lunette']]) { const h = see(m, N(s + 0.3, 6), y, TO.n); assert.ok(h && h.part === 'glass' && h.t > lo && h.t < hi, `${name}, ${what} at ${s}: ${h?.part} ${h?.t.toFixed(2)}`); }
    const w = see(m, N(s + 2.2, 6), 454.3, TO.n); assert.ok(w.part === 'stone' && Math.abs(w.t - 7.2) < 0.12 && grey(w.col), `${name}: render beside ${s}: ${w.part} ${w.t.toFixed(2)} ${w.col}`);
    const g = see(m, N(s + 2.2, 6), 450.4, TO.n); assert.ok(g.part === 'stone' && Math.abs(g.t - 7.08) < 0.12, `${name}: wall below ${s}: ${g.t.toFixed(2)}`);
  }
  const out = (s, y) => 6 - see(near, N(s, 6), y, TO.n).t; assert.ok(out(9, 452.9) > -0.98, 'string course'); assert.ok(out(9, 457.1) > -1.05, 'frieze'); assert.ok(out(2.38, 452.4) > -0.95, 'keystone of the ground floor'); assert.ok(out(2.38, 456.6) > -1.1, 'keystone of the first floor');
});

test('towards platform 1: five arched windows and a wide one upstairs, three doors of red-brown wood, a window and a wide one below; at the west side two windows', () => {
  for (const [name, m] of both) {
    for (const a of [-25.92, -22.34, -18.71, -15.1, -11.49]) { for (const y of [454.3, 455.5]) { const h = see(m, A(a + 0.25, 26), y, TO.s); assert.ok(h && h.part === 'glass' && h.t > (m === near ? 5.95 : 5.75) && h.t < 6.5, `${name}, ${a} at ${y}: ${h?.part} ${h?.t.toFixed(2)}`); } const q = see(m, A(a + 0.25, 26), 456.35, TO.s); assert.equal(q.part, 'stone', `${name}: over the arch ${a}`); }
    const h = see(m, A(-7.2, 26), 455, TO.s); assert.ok(h.part === 'glass' && h.t < 6.5, `${name}: window of the corner bay ${h.part} ${h.t.toFixed(2)}`);
    for (const a of [-30.95, -22.3, -18.75]) { const p = see(m, A(a + 0.35, 24), 448.1, TO.s); assert.ok(p.t > 3.8 && p.t < 4.5 && wood(p.col), `${name}, door ${a}: ${p.t.toFixed(2)} ${p.col.map((x) => x.toFixed(3))}`); const g = see(m, A(a + 0.35, 24), 449.6, TO.s); assert.equal(g.part, 'glass', `${name}: glass of the door ${a}`); }
    for (const [a, y] of [[-25.6, 449.8], [-6, 450]]) assert.equal(see(m, A(a, 24), y, TO.s).part, 'glass', `${name}: ground floor ${a}`);
    for (const b of [9.05, 12.9]) for (const y of [454.3, 455.5]) { const w = see(m, A(-40, b + 0.25), y, TO.w); assert.ok(w && w.part === 'glass' && w.t > (m === near ? 5.75 : 5.65) && w.t < 6.3, `${name}, west ${b}: ${w?.part} ${w?.t.toFixed(2)}`); }
    const wall = see(m, A(-16.9, 26), 454.4, TO.s); assert.ok(Math.abs(wall.t - 5.85) < 0.08 && wall.part === 'stone', `${name}: south wall ${wall.t.toFixed(2)}`);
  }
});

test('the tower: a rectangle that stands out a hand over the wall on the platform, wide windows of four lights in two floors to the south and west, a roof in two steps with an urn', () => {
  for (const [name, m] of both) {
    for (const [p, d, lo, hi] of [[A(-31, 26), TO.s, 5.55, 6.2], [A(-40, 17.5), TO.w, 5.7, 6.3]]) for (const y of [458.2, 455.3]) { const h = see(m, p, y, d); assert.ok(h && h.part === 'glass' && h.t > lo && h.t < hi, `${name}: ${h?.part} ${h?.t.toFixed(2)} at ${y}`); }
    for (const [p, d, want] of [[A(-33.4, 26), TO.s, 5.6], [A(-40, 15.2), TO.w, 5.75], [A(-23, 16.5), [-0.9934, 0, -0.1147], 4.95], [A(-31, 9), [-0.1147, 0, 0.9934], 5.9]]) { const h = see(m, p, 459.2, d); assert.ok(h && Math.abs(h.t - want) < 0.2, `${name}: wall ${h?.t.toFixed(2)} for ${want}`); }
  }
  let y = 0; for (const a of [-0.04, 0, 0.04]) for (const b of [-0.04, 0, 0.04]) y = Math.max(y, top(near, ...A(-31.12 + a, 17.62 + b))); assert.ok(y > 466.9 && y < 467.4, `urn ${y.toFixed(2)}`);
  for (const [a, b, d] of [[-31.05, 26, TO.s], [-40, 17.6, TO.w]]) { const h = see(near, A(a, b), 461.7, d); assert.equal(h.part, 'glass', 'low window under a brow of tiles'); }
  for (const [a, b, h] of [[-34.4, 17, 462.05], [-34.4, 17.8, 462.06], [-34.2, 17.8, 462.23], [-34, 17.4, 462.41], [-34.4, 16.2, 461.61], [-31.2, 20.4, 462.17], [-31.2, 20.2, 462.37], [-30.4, 20.4, 461.98], [-32.4, 20.4, 461.69]]) { const t = top(near, ...A(a, b)); assert.ok(Math.abs(t - h) < 0.16, `brow at ${a}, ${b}: ${t.toFixed(2)} for ${h}`); }       // (laser)
});

test('the turret at the square: round, three bays with a window on every floor and an oval one over them, a six-sided bell of tiles, an open lantern on six posts, a spire up to 477 m', () => {
  const C = [-8.61, -2.63], dir = (q) => [Math.sin(q * Math.PI / 180), -Math.cos(q * Math.PI / 180)], from = (q, y, r = 12, m = near, off = 0) => { const [x, z] = dir(q); return look(m.L, [C[0] + x * r - z * off, y, C[1] + z * r + x * off], [-x, 0, -z], 30); };
  for (const [name, m] of both) for (const q of [-23.9, 36.1, 96.1]) for (const [y, R] of [[450.2, 3.7], [454.6, 3.6], [457.95, 3.6]]) { const h = from(q, y, 12, m, 0.2); assert.ok(h && h.part === 'glass' && 12 - h.t > R - 0.6 && 12 - h.t < R + 0.06, `${name}, ${q} at ${y}: ${h?.part} ${h ? (12 - h.t).toFixed(2) : ''}`); }
  for (const [name, m] of both) for (const [q, y, r, tol] of [[6, 450.3, 3.7, 0.12], [66, 454.5, 3.6, 0.12], [6, 460.45, 4.33, 0.15], [36.1, 462.6, 2.44, 0.12], [36.1, 464.5, 1.99, 0.12], [66.1, 464.5, 2.3, 0.14], [36.1, 465.8, 1.86, 0.12]]) { const h = from(q, y, 12, m); assert.ok(h && Math.abs(12 - h.t - r) < tol, `${name}: radius ${h ? (12 - h.t).toFixed(2) : 'none'} for ${r} at ${q}, ${y}`); }
  const through = Array.from({ length: 60 }, (_, k) => !from(k * 6, 467.7, 6, near)).filter(Boolean).length; assert.ok(through > 24 && through < 56, `one looks through the lantern in ${through} of 60 directions`);
  for (const [name, m] of both) { let y = 0; for (const a of [-0.03, 0, 0.03]) for (const b of [-0.03, 0, 0.03]) y = Math.max(y, top(m, C[0] + a, C[1] + b)); assert.ok(Math.abs(y - 477.07) < 0.12, `${name}: tip ${y.toFixed(2)}`); }
});

test('the low wing follows the bend of the avenue: six tall windows between grooved piers over a foot of rough boulders that goes down to the pavement', () => {
  const from = (t, y, m = near) => { const { p: [u, v], n: [nu, nv] } = bend(t); return look(m.L, [u + nu * 5, y, v + nv * 5], [-nu, 0, -nv], 20); };
  for (const [name, m] of both) {
    for (let k = 0; k < 6; k++) { const h = from(3.75 + 4.77 * k + 0.3, 449.9, m); assert.ok(h && h.part === 'glass' && h.t > 6 && h.t < 6.75, `${name}, window ${k}: ${h?.part} ${h?.t.toFixed(2)}`); }
    for (let k = 0; k < 6; k++) { const h = from(1.3 + 4.77 * k, 450.4, m); assert.ok(h && h.part === 'stone' && h.t > 5.6 && h.t < 6.4, `${name}, pier ${k}: ${h?.part} ${h?.t.toFixed(2)}`); }
    for (const t of [2, 9, 16, 23, 30]) { const h = from(t, 452.8, m); assert.ok(h && h.t < 5.25, `${name}: edge of the roof at ${t}: ${h?.t.toFixed(2)}`); }
    for (const t of [2, 9, 16, 23, 30]) for (const y of [446.6, 444.9]) { const h = from(t, y, m); assert.ok(h && h.part === 'stone' && h.t > 5 && h.t < 6.4, `${name}: boulders at ${t}, ${y}: ${h?.part} ${h?.t.toFixed(2)}`); }
  }
  const R = Array.from({ length: 60 }, (_, k) => from(8 + 0.11 * k, 446.3).t), m = R.reduce((a, b) => a + b, 0) / 60, sd = Math.sqrt(R.reduce((a, b) => a + (b - m) ** 2, 0) / 60); assert.ok(sd > 0.03 && sd < 0.15, `relief of the boulders ${sd.toFixed(3)}`);
  for (const [name, q] of both) for (const a of [-55.55, -50.72, -45.88, -41.05]) { const h = see(q, A(a + 0.3, 24), 449.9, TO.s); assert.ok(h.part === 'glass' && h.t > (q === near ? 3.95 : 3.75) && h.t < 4.5, `${name}: window on the platform ${a}: ${h.part} ${h.t.toFixed(2)}`); }
});

test('three pale pipes lie on small feet along the edge of the low roof and on at the foot of the upper floor', () => {
  for (const a of [-55.3, -44.1, -30, -20.4, -12.1]) for (const [b, y] of [[20.75, 453.29], [21.12, 453.3], [21.55, 453.2]]) { const t = top(near, ...A(a, b)); const h = look(near.L, [...[A(a, b)[0]], 455.5, A(a, b)[1]], [0, -1, 0], 4); assert.ok(h && Math.abs(455.5 - h.t - y) < 0.07, `${a}, ${b}: ${h ? (455.5 - h.t).toFixed(2) : 'none'} for ${y} (${t.toFixed(1)})`); }
});

test('one does not look into the building anywhere, nor out of it', () => {
  const bad = [], n = 900; for (const [name, m] of both) for (const p of [[-20, 449.6, 9], [-20, 454.6, 9], [-20, 460, 9], [-8.61, 452, -2.63], [-8.61, 458, -2.63], [-8.61, 463, -2.63], [...A(-31.1, 17.6)].flatMap((x, i) => (i ? [458.5, x] : [x])), [-46, 449.8, 9], [-56, 449.8, 12], [-7, 455, 18]]) for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), f = i * 2.399963, d = [r * Math.cos(f), y, r * Math.sin(f)], h = look(m.L, p, d, 80); if (h) continue; const g = (447 - p[1]) / y; if (y < 0 && g > 0) continue; bad.push(`${name} ${p.map((x) => x.toFixed(1))} towards ${d.map((x) => x.toFixed(2))}`);
  }
  assert.deepEqual(bad.slice(0, 8), []);
});

test('what is drawn stands in the way of who rides there, the walls, the two cabinets and the pipes that come up from the platform; the passage to the platform is free', async () => {
  const { world, heightfield } = await loadWorld(), fr = makeFrame(D.frame), bad = [], O = fr.toWorld(0, 0);
  /** Metres to what is drawn and to what stands in the way, for somebody who looks along d (station axes) a metre over the ground. */
  const both = (name, [u, v], [du, dv], far) => {
    const [x, z] = fr.toWorld(u, v), [dx, dz] = fr.toWorld(du, dv).map((q, i) => q - O[i]), y = world.groundAt(x, z, heightfield.getHeight(x, z) + 0.3, {}).y, r = world.raycast(x, z, dx, dz, far, y), h = look(near.L, [u, y + 1, v], [du, 0, dv], far);
    if (r && !/hero-gare:(annex|station)/.test(r.id)) return; const a = h ? h.t : far, b = r ? r.dist : far; if (b - a > 0.25 || a - b > 0.42) bad.push(`${name}: drawn at ${a.toFixed(2)} m, in the way at ${b.toFixed(2)} m (${r?.id})`);
  };
  for (let a = -58.75; a < -3.2; a += 0.35) both(`platform, a ${a.toFixed(2)}`, A(a, 23.1), [TO.s[0], TO.s[2]], 4);
  for (let t = 0.6; t < 31.5; t += 0.7) { const { p: [u, v], n: [nu, nv] } = bend(t); both(`avenue, t ${t.toFixed(1)}`, [u + nu * 2.6, v + nv * 2.6], [-nu, -nv], 5.5); }
  for (let q = -40; q <= 105; q += 8) { const d = [Math.sin((q * Math.PI) / 180), -Math.cos((q * Math.PI) / 180)]; both(`turret, ${q} degrees`, [-8.61 + 6.2 * d[0], -2.63 + 6.2 * d[1]], [-d[0], -d[1]], 5); }
  for (let v = 2.2; v < 17.5; v += 0.8) both(`passage, v ${v.toFixed(1)}`, [-2.2, v], [-1, 0], 5);
  const ride = rider(world, fr), P = [[-20, 24.4], [-6, 23.4], [-2.6, 20.6], [-2.4, 10], [-2.4, -3], [1.5, -8]].map(([u, v]) => { const [x, z] = fr.toWorld(u, v); return [x, z, world.groundAt(x, z, 448, {}).y]; });
  for (const K of [P, [...P].reverse()]) { const r = ride(K); if (!r.ok) bad.push(`through the passage: ${r.why}`); }
  assert.deepEqual(bad, []);
});

test('every face looks the way its corners run; none lies in another; the model stays within its budget', () => {
  for (const [name, m] of both) for (const [k, p] of Object.entries(m.B.parts)) if (p.ni) { const t = turned({ position: p.pos.subarray(0, 3 * p.n), normal: p.nrm.subarray(0, 3 * p.n), index: p.idx.subarray(0, p.ni) }, 3); assert.match(t, /^0 of/, `${name} ${k}: ${t}`); }
  for (const [name, m] of both) assert.deepEqual(flicker(m.B.parts, { ground: 441 }).slice(0, 6).map((f) => `${name} ${f.area.toFixed(2)} m2 ${f.parts.join('/')} at ${f.at.map((x) => x.toFixed(2)).join(' ')}`), []);
  assert.ok(near.B.triangles > 9000 && near.B.triangles < 48000, `near ${near.B.triangles}`); assert.ok(far.B.triangles > 400 && far.B.triangles < 3600, `far ${far.B.triangles}`);
  for (const [name, m] of both) assert.ok(Math.max(...m.ms) < 200, `${name}: a step of ${Math.max(...m.ms).toFixed(0)} ms`);
  for (const p of Object.values(near.B.parts)) for (let i = 0; i < 3 * p.n; i++) if (!Number.isFinite(p.pos[i]) || !Number.isFinite(p.nrm[i])) assert.fail('a corner without a place');
});

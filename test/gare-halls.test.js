// The great hall of the Gare de Lausanne and the hall of its eastern pavilion inside (w29): one rides in through the arch, through the hall and out to platform 1; walls, windows, clock,
// shops and ceiling where six photos show them (src/world/hero-gare/hall-plan.js). Station axes: u to the east, v to the south, heights in m above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { HALL, HALL_C, ARCH, EXITS, SHOP_BAYS, THINGS, ROOMS } from '../src/world/hero-gare/hall-plan.js';
import { lightAt, GREAT_LIGHT } from '../src/world/hero-gare/hall-light.js';
import { roomLight } from '../src/world/sky/rooms.js';
import { C_LIGHT } from '../src/world/hero-gare/hall-c.js';
import layer from '../src/world/hero-gare/index.js';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as THREE from 'three';
import { hallTasks } from '../src/world/hero-gare/hall.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { look } from './rays.js';
import { scene } from '../pipeline/trees/pits.mjs';
import { parsePeople } from '../src/world/people/crowd.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../public/data/' + p, import.meta.url))), D = read('hero-gare/gare.json'), fr = makeFrame(D.frame), p1 = platformAt(D, '1'), G = 447.45;
const env = { ground: () => G, south: (u) => p1(u)?.[2] ?? G }, B = new Builder(), out = {}; for (const t of stationTasks(B, D, env, 'near', out)) t();
/** Triangles near the two halls: nine numbers each, with their material and the colour of the first corner. */
const L = Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, col: [...p.col.slice(k[0], k[0] + 3)] }); }));
const inBox = (P, [a, b, c, d]) => Math.max(P[0], P[3], P[6]) > a && Math.min(P[0], P[3], P[6]) < b && Math.max(P[2], P[5], P[8]) > c && Math.min(P[2], P[5], P[8]) < d;
const A = L.filter((P) => inBox(P, [86, 128, -14, 26])), C = L.filter((P) => inBox(P, [174, 198, -14, 26]));
/** Colour of what somebody sees; skip = materials one looks through. */
const see = (T, p, d, far = 80) => look(T.filter((t) => t.part !== 'glazing'), p, d, far), to = (T, p, q) => { const d = q.map((x, i) => x - p[i]), l = Math.hypot(...d), h = see(T, p, d.map((x) => x / l)); return h && { ...h, at: p.map((x, i) => x + (d[i] / l) * h.t) }; };

const W = new CollisionWorld(); for (const [a, b, c, d, lo, hi] of D.colliders.walls) W.addWall(a, b, c, d, { yMin: lo, yMax: hi, kind: 'building', id: 's' });
const hit = (u, v, r = 0.35) => { const [x, z] = fr.toWorld(u, v); return !!W.collide(x, z, r, G + 0.05, {}).hit; };
const ride = (P) => { const bad = []; for (let k = 0; k + 1 < P.length; k++) { const [a, b] = [P[k], P[k + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let i = 0; i <= n; i++) { const q = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; if (hit(...q)) bad.push(q.map((x) => x.toFixed(1)).join(', ')); } } return bad; };
const ways = read('roads/roads.json').ways, way = (id) => { const w = ways.find((q) => q.id === id), P = []; for (let i = 0; i < w.pts.length; i += 2) P.push(fr.toLocal(w.pts[i], w.pts[i + 1])); return P; };

test('one rides from the square through the great hall to platform 1, and through pavilion c', () => {
  assert.deepEqual(ride([[107.2, -8], [107.2, 12.6], [113.2, 13], [113.2, 22.4]]), []);
  assert.deepEqual(ride([[107.2, 9], [101.4, 14], [101.4, 22.4]]), [], 'the western door');
  assert.deepEqual(ride([[183, -8], [183, 5], [184.9, 9.6], [189.4, 10.2], [189.4, 22.4]]), []); assert.deepEqual(ride([[189.5, -8], [189.6, 5], [189.4, 22.4]]), [], 'pavilion c beside the lifts and past the stair to the underpass (gare-centre.test.js)');
  assert.deepEqual(ride([[99.5, -3], [103.4, -2.3], [110.6, -2.3], [115, -3]]), [], 'behind the round piers from arch to arch');
});

const beside = (q) => { const [u, v] = (typeof q === 'string' ? q.split(',') : q).map(Number), [a, b] = HALL_C.lifts[0]; return !(u > a - 0.45 && u < b + 0.45 && v > THINGS.tickets[2] - 0.45 && v < HALL_C.lifts[0][3] + 0.6); };
test('the mapped ways through both halls stay free', () => {
  // (one is drawn through the corner of the lift of pavilion c, which two photos of 2020 show where it stands here: one passes beside it)
  assert.deepEqual(ride([[184.5, -8], [184.5, 3], [182.7, 4.9]]), []);
  for (const [id, box] of [[345762368, [91, 123, -5, 22]], [1006309926, [91, 123, -5, 22]], [345760462, [91, 184, -5, 22]], [345760468, [180, 192, -3, 22]], [1006309927, [180, 192, -3, 22]]]) {
    const P = way(id).filter(([u, v]) => u > box[0] - 4 && u < box[1] + 4 && v > box[2] - 4 && v < box[3] + 4); assert.ok(P.length > 1, `way ${id}`); assert.deepEqual(ride(P).filter(beside), [], `way ${id}`);
  }
});

test('the floor is free from shop to shop, what stands on it is solid', () => {
  const things = Object.values(THINGS).flatMap((t) => (Array.isArray(t[0]) ? t : [t])), near = (u, v, m) => things.some(([a, b, c, d]) => u > a - m && u < b + m && v > c - m && v < d + m);
  const busy = []; for (let u = 99.1; u < 115; u += 0.4) for (let v = 0.6; v < 19; v += 0.4) if (!near(u, v, 0.5) && hit(u, v)) busy.push(`${u.toFixed(1)}, ${v.toFixed(1)}`); assert.deepEqual(busy, []);
  for (let v = 0.6; v < 7; v += 0.4) if (!near(118, v, 0.6)) assert.ok(!hit(118, v), `corner in the north-east, ${v.toFixed(1)}`);
  assert.ok(!hit(96, 18) && !hit(93.6, 18.4), 'corner in the south-west');
  for (const v of [2, 7, 12, 15]) assert.ok(hit(98.4, v), `shops in the west at ${v}`); for (const v of [9, 13, 18]) assert.ok(hit(115.6, v), `shops in the east at ${v}`);
  for (const [u, v] of [[107, 19.6], [99.4, 19.6], [104.5, 17], [107, 16], [112.6, 7.8], [113.1, 10.4], [103.5, -0.6], [111.4, -0.6], [96, 15.9], [118.5, 7.6], [185.2, 0]]) assert.ok(hit(u, v), `solid at ${u}, ${v}`);
});

test('ten bright windows with stone between them in the north and in the south, seen from the floor (photos of 2011 and 2020)', () => {
  const m = HALL.mid; for (const [v, want, from] of [[0, HALL.glass.n, 6], [20, HALL.glass.s, 11]]) {      // (from: beside the chains of the lamp)
    for (const d of [0.98, 2.95, 4.8, 6.85, 8.68]) for (const s of [-1, 1]) { const h = to(A, [m + s * d, 461.5, from], [m + s * d, 461.5, v]); assert.ok(h.part === 'lit' && Math.abs(h.at[2] - want) < 0.2, `window at ${(m + s * d).toFixed(1)}: ${h.part} at ${h.at[2].toFixed(2)}`); assert.ok(h.col[2] > 0.4 && h.col[2] > 4 * lightAt(GREAT_LIGHT, [m + s * d, 461.5, v ? 19.5 : -3], [0, 0, v ? -1 : 1])[2], 'it shines'); }
    for (const d of [0, 1.95, 3.88, 5.85, 7.77, 9.9]) for (const s of [-1, 1]) { const h = to(A, [m + s * d, 461.5, from], [m + s * d, 461.5, v]); assert.equal(h.part, 'stone', `pier at ${(m + s * d).toFixed(1)}`); }
  }
});

test('walls, clock, shop fronts and ceiling stand where the photos have them', () => {
  const at = (p, q, axis, want, tol, what, part) => { const h = to(A, p, q); assert.ok(h && Math.abs(h.at[axis] - want) < tol, `${what}: ${h?.at.map((x) => x.toFixed(2)).join(', ')} (${h?.part}), ${want} expected`); if (part) assert.equal(h.part, part, what); };
  at([107, 455, 8], [92, 462, 8], 0, 92.9, 0.2, 'west wall'); at([107, 455, 8], [122, 462, 8], 0, 121.2, 0.2, 'east wall');
  for (const [u, v] of [[100, 3], [107, 1.5], [115, 17], [95, 17]]) at([u, 455, v], [u, 470, v], 1, HALL.ceiling, 0.2, 'ceiling', 'stone');
  for (const v of SHOP_BAYS.west.mid) at([105, 449.6, v], [98, 449.6, v], 0, 98.2, 0.3, `shop window in the west at ${v}`, 'lit'); for (const v of SHOP_BAYS.east.mid) at([112, 449.6, v], [116, 449.6, v], 0, 115.8, 0.3, `shop window in the east at ${v}`, 'lit');
  for (const k of [0, 3, 6]) at([105, 452, 2.3 + 1.91 * k], [98, 452, 2.3 + 1.91 * k], 0, 98.55, 0.2, 'pilaster of the shops', 'stone');
  at([107, 456, 8], [107, 456.6, 20], 2, 19.5, 0.25, 'dial of the clock'); at([105.4, 455, 8], [105.4, 455.6, 20], 2, 19.2, 0.35, 'western figure'); at([108.7, 455, 8], [108.7, 455.6, 20], 2, 19.2, 0.35, 'eastern figure'); at([107, 456, 8], [107, 457.54, 20], 2, 19.04, 0.1, 'canopy over the clock');
  at([112.7, 451, 8], [112.7, 452.2, 20], 2, 19.8, 0.4, 'relief over the door'); at([107, 455, 8], [107.08, 456.6, 0], 2, 0.4, 0.45, 'middle vase over the arch');
  for (const [u, y] of [[100.7, 453.2], [113.4, 453.2], [107, 455]]) at([u, y - 1, 9], [u, y, 0], 2, 0.05, 0.35, 'wall round the arch', 'stone');
  at([107.2, 452, 12], [107.2, 458, 8.3], 2, 8.8, 0.7, 'middle lamp of the chandelier');
  at([107, 449, 12], [107, 449, 16], 2, 16, 0.4, 'kiosk before the clock wall');
});

test('nobody looks out of the hall but through the arch and the doors', () => {
  const T = A.filter((t) => t.part !== 'glazing'), bad = [], [a, b, c, d] = [HALL.high.w - 0.35, HALL.high.e + 0.35, -4.75, 20.75], n = 700, cross = (p, q, v) => { const t = (v - p[2]) / q[2]; return t > 0 ? [p[0] + q[0] * t, p[1] + q[1] * t] : null; }, side = (p, q, u) => { const t = (u - p[0]) / q[0]; return t > 0 ? [p[2] + q[2] * t, p[1] + q[1] * t] : null; };
  for (const p of [[107, 449.1, 11], [101, 449.3, 4], [112, 452, 15]]) for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), f = i * 2.399963, q = [r * Math.cos(f), y, r * Math.sin(f)], h = look(T, p, q, 80), e = h && p.map((x, k) => x + q[k] * h.t); if (e && e[0] > a && e[0] < b && e[2] > c && e[2] < d && e[1] > 447.2 && e[1] < 469.9) continue;
    const N = cross(p, q, 0), S = cross(p, q, HALL.low.s), U = side(p, q, HALL.high.w), O = side(p, q, HALL.high.e); if (N && N[0] > ARCH.s0 - 0.2 && N[0] < ARCH.s1 + 0.2 && N[1] < ARCH.top + 0.1) continue; if (S && EXITS.south.some(([s0, s1, top]) => S[0] > s0 - 0.1 && S[0] < s1 + 0.1 && S[1] < top + 0.1)) continue;
    if ((U && U[0] > EXITS.west[0] - 0.1 && U[1] < EXITS.west[2] + 0.1) || (O && O[0] > EXITS.east[0] - 0.1 && O[0] < EXITS.east[1] + 0.1 && O[1] < EXITS.east[2] + 0.1)) continue;
    bad.push(`${p} → ${q.map((x) => x.toFixed(2))}: ${e?.map((x) => x.toFixed(1)) ?? 'nothing'} ${h?.part ?? ''}`);
  }
  assert.deepEqual(bad, []);
});

test('nothing hangs or stands in the way of a rider on the mapped ways, and the floor lies on the ground', () => {
  for (const [id, T, box] of [[345762368, A, [92, 122, -6, 22]], [1006309926, A, [92, 122, -6, 22]], [345760462, A, [92, 122, -6, 22]], [345760468, C, [180.8, 191, -4, 22]], [1006309927, C, [180.8, 191, -4, 22]]]) {
    const P = way(id), bad = [], S = T.filter((t) => Math.min(t[1], t[4], t[7]) < 449.4 && Math.max(t[1], t[4], t[7]) > 447.8);
    for (let k = 0; k + 1 < P.length; k++) { const [a, b] = [P[k], P[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.2) continue; const d = [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l];
      for (const s of [-0.35, 0, 0.35]) for (const y of [447.9, 448.6, 449.3]) for (let q = 0; q < l; q += 1) { const p = [a[0] + d[0] * q - d[2] * s, y, a[1] + d[2] * q + d[0] * s]; if (p[0] < box[0] || p[0] > box[1] || p[2] < box[2] || p[2] > box[3] || !beside([p[0], p[2]])) continue; const h = look(S, p, d, Math.min(1, l - q)); if (h) bad.push(`${p.map((x) => x.toFixed(1))}: ${h.part}`); } }
    assert.deepEqual(bad, [], `way ${id}`);
  }
  for (const [T, u, v] of [[A, 107, 10], [A, 100, 3], [A, 118, 4], [A, 95, 18], [A, 113, 18]]) { const h = see(T, [u, 449, v], [0, -1, 0]); assert.ok(h.part === 'stone' && Math.abs(449 - h.t - G) < 0.05, `floor at ${u}, ${v}: ${(449 - h.t).toFixed(2)}`); }
  for (const [u, v] of [[183, 6], [189, 15]]) { const h = see(C, [u, 449, v], [0, -1, 0]); assert.ok(!h || h.t > 1.7, `the hall of pavilion c has the asphalt of the square for a floor, nothing lies on it: ${h?.part} at ${u}, ${v}`); }
});

test('no strip of the streets lies on the stone floor of the halls (the mapped ways ran out of the doors as patches of asphalt)', async () => {
  const S = await scene(), bad = {}; for (const [name, u0, u1, v0, v1] of [['great hall', 90.9, 123.1, -1, 22], ['pavilion c', HALL_C.w, HALL_C.e, -3, 22]]) for (let u = u0 + 0.25; u < u1; u += 0.5) for (let v = v0 + 0.25; v < v1; v += 0.5) { const g = S.surface(...fr.toWorld(u, v)).group; if (g && g !== 'ground') (bad[`${name}: ${g}`] ??= []).push(`${u.toFixed(1)}, ${v.toFixed(1)}`); }
  assert.deepEqual(Object.entries(bad).map(([k, l]) => `${k} at ${l.length} places, as ${l[0]}`), []);
});

test('the porch is one: nothing between the three arches but two round piers; the hall of pavilion c is open to the platform', () => {
  const h = see(A, [98, 449.6, -2], [1, 0, 0]); assert.ok(98 + h.t > 116.5, `from the western arch one sees to ${(98 + h.t).toFixed(1)}`);
  const e = see(C, [182.3, 449.6, -6], [0, 0, 1]); assert.ok(!e || e.t > 27.5, `through pavilion c one sees ${e?.t.toFixed(1)} m far`); assert.ok(see(C, [183.5, 449, 10], [0, 1, 0]).t > 5, 'a high hall');
  const w = see(C, [186, 455, 12], [0, 0, 1]); assert.ok(w.part === 'lit', `its big window over the platform doors: ${w.part}`); assert.ok(Math.abs(186 - see(C, [186, 453.5, 12], [-1, 0, 0]).t - HALL_C.w) < 0.3, 'west wall');
});

test('the halls keep to their share of triangles, build in small steps and tell the camera how high they are', () => {
  const H = new Builder(), o = {}; let worst = 0; for (const t of hallTasks({ B: H, D, env, near: true, G: 447.4 }, o)) { const a = performance.now(); t(); worst = Math.max(worst, performance.now() - a); }
  assert.ok(H.triangles > 15e3 && H.triangles <= 42e3, `${H.triangles} triangles`); assert.ok(worst < 200, `slowest step ${worst.toFixed(0)} ms`);
  for (const p of Object.values(H.parts)) for (let i = 0; i < p.n * 3; i++) assert.ok(Number.isFinite(p.pos[i]) && Number.isFinite(p.nrm[i]) && p.col[i] >= 0 && p.col[i] < 6);
  const top = (u, v) => out.ceilings.find((c) => u > c.u0 && u < c.u1 && v > c.v0 && v < c.v1)?.y; assert.ok(top(107, 10) > 454 && top(107, 10) < 457); assert.ok(top(112.7, 20.8) < 450.9 && top(122, 5) < 450.5); assert.ok(top(186, 12) > 454);
});

test('somebody in the halls gets as much light as the walls round them (else rider and people are black figures before a bright wall)', async () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], off = [], six = { up: [0, 1, 0], down: [0, -1, 0], n: [0, 0, -1], s: [0, 0, 1], w: [-1, 0, 0], e: [1, 0, 0] };
  for (const [name, S, P] of [['great hall', GREAT_LIGHT, [[107, 12], [103, 4], [111, 14]]], ['pavilion c', C_LIGHT, [[184, 12], [189, 3], [186, 18]]]]) for (const [u, v] of P) {
    let game = 0, hall = 0; for (const [k, n] of Object.entries(six)) if (k !== 'down') { const g = ROOMS[name === 'pavilion c' ? 1 : 0].light * lum(roomLight(n)), h = lum(lightAt(S, [u, 448.8, v], n)); game += g / 5; hall += h / 5; if (g < h / 1.5 || g > 1.7 * h) off.push(`${name} ${u}, ${v}, ${k}: ${g.toFixed(3)} against ${h.toFixed(3)} of the hall`); }
    if (game < 0.8 * hall || game > 1.3 * hall) off.push(`${name} ${u}, ${v}: ${game.toFixed(3)} against ${hall.toFixed(3)} on the whole`);
  }
  assert.deepEqual(off, []);
  // the rooms lie well inside the building: its outer walls look 2.4 m away from it, and the light map has cells of 2 m
  for (const [r, w, e, n, s] of [[ROOMS[0], 91.05, 123, -5.25, 21.72], [ROOMS[1], 176.4, 195.2, -3.1, 21.99]]) assert.ok(r.u0 > w + 0.6 && r.u1 < e - 0.6 && r.v0 > n + 0.6 && r.v1 < s - 0.6 && r.u1 - r.u0 > 10 && r.v1 - r.v0 > 19);
  const quiet = console.warn; console.warn = () => {}; let I; try { I = await layer.load({ THREE, scene: new THREE.Scene(), assets, heightfield: await Heightfield.load(), quality: {}, camera: new THREE.PerspectiveCamera(), state: 'loading' }); } finally { console.warn = quiet; }
  assert.equal(I.rooms.length, ROOMS.length); for (const [k, [u, v]] of [[0, [107, 10]], [1, [186, 10]]]) { const [x, z] = fr.toWorld(u, v), R = I.rooms[k].ring; let inside = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) inside = !inside; assert.ok(inside, 'the layer names its rooms in the game\'s axes'); assert.equal(I.rooms[k].light, ROOMS[k].light); }
});

test('people go through the great hall from the square to platform 1, stand before the board and the bakery, and into nothing', () => {
  const { nodes: N, edges: E, anchors: Q } = parsePeople(gunzipSync(fs.readFileSync(new URL('../public/data/people/people.bin.gz', import.meta.url)))), at = (i) => fr.toLocal(N.x[i], N.z[i]), hall = ([u, v]) => u > 91 && u < 123 && v > -8 && v < 26, next = new Map(), bad = []; let people = 0;
  for (let i = 0; i < E.n; i++) {
    const [a, b] = [at(E.a[i]), at(E.b[i])], inside = [a, b].some(([u, v]) => (u > 91 && u < 123 && v > -1 && v < 20) || (u > HALL_C.w && u < HALL_C.e && v > -2 && v < 21)); if (hall(a) && hall(b)) for (const [p, q] of [[E.a[i], E.b[i]], [E.b[i], E.a[i]]]) (next.get(p) ?? next.set(p, []).get(p)).push(q); if (!inside) continue; people += E.ppl[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; for (let t = 0; t <= l; t += 0.25) for (const s of [-1, 0, 1]) { const p = [a[0] + ((b[0] - a[0]) * t) / l + n[0] * s * E.hw[i], a[1] + ((b[1] - a[1]) * t) / l + n[1] * s * E.hw[i]]; if (beside(p) && hit(...p, 0.2)) bad.push(`walks into something at ${p.map((x) => x.toFixed(1)).join(', ')}`); }
  }
  assert.ok(people > 2.5, `${people.toFixed(1)} people on the way`); const near = (u, v, r) => [...next.keys()].filter((i) => Math.hypot(at(i)[0] - u, at(i)[1] - v) < r), seen = new Set(near(107.6, -6.7, 1)), todo = [...seen]; while (todo.length) for (const q of next.get(todo.pop())) if (!seen.has(q)) { seen.add(q); todo.push(q); }
  for (const [u, v] of [[113.4, 24.5], [101.4, 24], [107.5, 12.8]]) assert.ok(near(u, v, 1.6).some((i) => seen.has(i)), `from the square to ${u}, ${v}`);
  const S = []; for (let i = 0; i < Q.n; i++) { const p = fr.toLocal(Q.x[i], Q.z[i]); if (p[0] > 93 && p[0] < 121 && p[1] > 0 && p[1] < 19.8) { S.push([...p, Q.type[i], Q.occ[i]]); if (Q.type[i] === 3 && hit(...p, 0.2)) bad.push(`stands in something at ${p.map((x) => x.toFixed(1)).join(', ')}`); } }
  assert.deepEqual([...new Set(bad)], []); const by = (f) => S.filter(f).length; assert.ok(by(([u, v]) => u > 108 && u < 113.5 && v > 1 && v < 7) >= 4, 'before the board of the departures'); assert.ok(by(([u, v]) => u > 104 && u < 110 && v > 13.5 && v < 15.9) >= 3, 'at the bakery'); assert.equal(by(([, , t]) => t === 0), 2, 'on the bench'); assert.ok(S.reduce((t, q) => t + q[3], 0) > 6);
});

// The passage through the western wing of the Gare de Lausanne (w30): from the square to platform 1, a stair and a ramp down to the western underpass, a corridor along the ramp to the great hall.
// Its ways, what of them are steps or a ramp: OpenStreetMap; its openings, the board over the way in, the corner with the shop windows: photos of 2013, 28 February 2020 and 2026 (looked at only).
// Station axes: u to the east, v to the south, heights in m above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { MeshBuilder } from '../src/world/metro/structures.js';
import { meshWell, wellFrame } from '../src/world/metro/entrances.js';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { ROOMS } from '../src/world/hero-gare/hall-plan.js';
import { lightAt } from '../src/world/hero-gare/hall-light.js';
import { hallWTasks, W_LIGHT } from '../src/world/hero-gare/hall-w.js';
import { roomLight } from '../src/world/sky/rooms.js';
import { parseSubways } from '../src/world/subways/layout.js';
import { parseCover, classAt } from '../src/world/terrain/cover.js';
import { parsePeople } from '../src/world/people/crowd.js';
import { scene } from '../pipeline/trees/pits.mjs';
import { pictures } from './pictures.js';
import { turned } from './turned.js';
import { rider } from './riding.js';
import { look } from './rays.js';

const url = (p) => new URL('../public/data/' + p, import.meta.url), read = (p) => JSON.parse(fs.readFileSync(url(p))), D = read('hero-gare/gare.json'), fr = makeFrame(D.frame), p1 = platformAt(D, '1');
const { world, heightfield: hf } = await loadWorld(), ride = rider(world, fr), W = (u, v) => fr.toWorld(u, v), H = (u, v) => hf.getHeight(...W(u, v)), G = 447.5;
const model = (lod) => { const B = new Builder(), out = {}, env = { ground: H, south: (u) => p1(u)?.[2] ?? H(u, 25) }; for (const t of stationTasks(B, D, env, lod, out)) t(); return { B, out, L: Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, col: [...p.col.slice(k[0], k[0] + 3)] }); })).filter((P) => Math.max(P[0], P[3], P[6]) > 38 && Math.min(P[0], P[3], P[6]) < 96) }; };
const near = model('near'), far = model('far'), T = near.L.filter((t) => t.part !== 'glazing'), see = (p, d, reach = 60) => look(T, p, d, reach), hit = (u, v, r = 0.35) => !!world.collide(...W(u, v), r, world.groundAt(...W(u, v), 448.2, {}).y + 0.02, {}).hit;
const WELLS = Object.fromEntries((read('metro/metro.json').platformStairs ?? []).filter((w) => w.hall).map((w) => [w.hall, w])), WEST = parseSubways(read('subways/subways.json')).find((s) => s.id === 'gare-ouest');
/** Floor of the passage, of the strip before the shop windows, of the corridor, beside the ramp, at its head, of the way into the great hall: [u, u, v, v]. */
const FLOORS = [[47.3, 54.5, 0.6, 21.2], [54.35, 62, 18.7, 21.2], [54.35, 87.5, 12.5, 15.5], [62, 83.5, 12.5, 16.8], [83.4, 87.5, 12.5, 21.2], [87.4, 90.9, 17, 21.2], [90.8, 92.9, 17, 19.8]], on = (u, v, m) => FLOORS.some(([a, b, c, d]) => u > a + m && u < b - m && v > c + m && v < d - m);
const down = (u, v, m = 0) => (u > 47 - m && u < 49.7 + m && v > 1.3 - m && v < 6.6 + m) || (u > 61.6 - m && u < 83.3 + m && v > 16.8 - m && v < 20.1 + m);      // (the two cuts with their walls)

test('from the square one looks through the western wing onto platform 1: a bay open over its whole width', () => {
  for (const u of [50.4, 51.6, 53, 54.1]) { const h = see([u, 449, -6], [0, 0, 1]); assert.ok(!h || h.t > 27.5, `at ${u} something stands ${h?.t.toFixed(1)} m away`); }
  for (const u of [47.7, 49, 55.4]) assert.ok((see([u, 449.6, -6], [0, 0, 1])?.t ?? 60) > 6.4, `no opening at ${u}`);
  const h = look(far.L, [51.5, 448.8, -6], [0, 0, 1], 60); assert.ok(h && h.part === 'glass' && h.t < 7.5, 'from afar a lit hall is painted in the opening');
  const s = look(far.L, [51.5, 448.8, 30], [0, 0, -1], 60); assert.ok(s && s.part === 'glass' && 30 - s.t > 20.5, 'and in that to the platform');
});
test('a dark blue board runs across the way in: to platforms 1 and 70 on the left, down to 3 to 9 on the right', () => {
  const P = pictures(near.B).filter((q) => q.n[2] === -1 && q.at[0] > 47 && q.at[0] < 56 && q.at[2] > -1 && q.at[2] < 0.8 && q.at[1] > 450 && q.at[1] < 451.1), keys = [...new Set(P.sort((a, b) => b.at[0] - a.at[0]).map((q) => q.key))];
  assert.deepEqual(keys, ['up70', 'n1', 'down9']); assert.ok(P.every((q) => q.ok), 'a picture stands on its head or reads from right to left');
  for (const u of [48, 51.5, 55]) { const h = see([u, 450.6, -3], [0, 0, 1]); assert.ok(h.t > 2.7 && h.t < 3.8 && (h.part === 'sign' || h.col[2] > 1.8 * h.col[0]), `at ${u}: ${h.part}, ${h.col}`); }
});
test('its walls: a foot of granite, sandstone, white paint over it; the corner with the shop windows and the pillar before them where a photo of 2020 has them', () => {
  const at = (p, d, axis, want, tol, what, part) => { const h = see(p, d); assert.ok(h, what); const q = p[axis] + d[axis] * h.t; assert.ok(Math.abs(q - want) < tol, `${what}: ${q.toFixed(2)} for ${want} (${h.part})`); if (part) assert.equal(h.part, part, what); return h; }, W_ = [-1, 0, 0], E = [1, 0, 0], N = [0, 0, -1];
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], [foot, stone, white] = [448.6, 450.3, 451.4].map((y) => lum(at([51, y, 11.6], W_, 0, 47.3, 0.06, `west wall at ${y}`, 'stone').col)); assert.ok(foot < 0.55 * stone && white > 1.1 * stone, `${foot.toFixed(3)}, ${stone.toFixed(3)}, ${white.toFixed(3)}`);
  at([52, 450, 18.5], E, 0, 54.35, 0.05, 'the corner from the west', 'stone'); at([54.75, 450, 20.5], N, 2, 18.7, 0.05, 'the corner from the south', 'stone'); at([52, 449.8, 17], E, 0, 54.45, 0.12, 'shop window on its west side', 'lit');
  for (const u of [55.9, 57.2, 60.6]) at([u, 449.7, 20.5], N, 2, 18.15, 0.12, `shop window at ${u}`, 'lit'); at([58.2, 448.6, 20.5], N, 2, 18.7, 0.05, 'the pillar before the windows', 'stone'); at([57, 450.55, 20.5], N, 2, 18.25, 0.2, 'the white panel over them');
  for (const [u, v, y] of [[50.5, 10, 452], [58, 20, 452], [58, 14, 451.4], [75, 14, 451.4], [75, 18.4, 451.4], [86, 19, 451.4], [89, 18.4, 451.4]]) assert.ok(Math.abs(see([u, 449, v], [0, 1, 0]).t - (y - 449)) < 0.12, `ceiling at ${u}, ${v}`);
});
test('pictures and signs in the passage read the right way round; a green cross hangs before the pillar and at the front', () => {
  const P = pictures(near.B).filter((q) => q.at[0] > 47 && q.at[0] < 91 && q.at[2] > -1 && q.at[2] < 21.3); assert.ok(P.length > 40); assert.deepEqual(P.filter((q) => !q.ok).map((q) => `${q.key} at ${q.at}`), []);
  assert.ok(P.some((q) => q.key === 'cross' && q.n[2] === 1 && q.at[0] > 59 && q.at[0] < 60.4 && Math.abs(q.at[2] - 19) < 0.3 && q.at[1] > 450.2 && q.at[1] < 450.9), 'the cross in the passage'); assert.ok(P.some((q) => q.key === 'cross' && Math.abs(q.n[0]) === 1 && q.at[2] < 0 && q.at[0] > 55.8 && q.at[0] < 57.2), 'the cross at the front');
});
test('nobody looks out of the passage but through its ways out', () => {
  const bad = [], n = 600; for (const p of [[51.5, 449.1, 10], [52.5, 449.3, 2.5], [58, 449.1, 20], [58, 449.1, 14], [74, 449.1, 14.5], [85.6, 449.1, 15], [86.5, 449.2, 19]]) for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), f = i * 2.399963, d = [r * Math.cos(f), y, r * Math.sin(f)], h = see(p, d, 80), floor = y < 0 ? (G - p[1]) / y : Infinity, e = p.map((x, k) => x + d[k] * Math.min(h?.t ?? 80, floor)), out = (a, b, k, w, top) => { const t = (w - p[k]) / d[k], q = p.map((x, j) => x + d[j] * t); return t > 0 && q[2 - k] > a && q[2 - k] < b && q[1] < top; };
    if (h || floor < 80) if (e[0] > 46.9 && e[0] < 91.2 && e[2] > 0 && e[2] < 21.75 && e[1] > 447 && e[1] < 452.3) continue;
    if (out(47.1, 55.9, 2, 0.5, 451.05) || out(47.9, 55.3, 2, 21.3, 450.9) || out(85.2, 88.5, 2, 21.3, 450.9) || out(16.9, 19.9, 0, 90.9, 450.5)) continue; bad.push(`${p} → ${d.map((x) => x.toFixed(2))}: ${e.map((x) => x.toFixed(1))} ${h?.part ?? ''}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} rays`);
});
test('its floor is free from wall to wall, its walls and the parapets of the two cuts are solid, and nobody gets behind them', () => {
  const things = near.out.west ?? [], thing = (u, v, m) => things.some(([a, b, c, d]) => u > a - m && u < b + m && v > c - m && v < d + m), busy = [];
  for (let u = 47; u < 93; u += 0.4) for (let v = 0.8; v < 21; v += 0.4) if (on(u, v, 0.5) && !down(u, v, 0.45) && !thing(u, v, 0.45) && hit(u, v)) busy.push(`${u.toFixed(1)}, ${v.toFixed(1)}`); assert.deepEqual(busy.slice(0, 5), [], `${busy.length} places`);
  for (let v = 1.7; v < 6; v += 0.6) assert.ok(hit(49.6, v), `parapet of the stair at ${v.toFixed(1)}`); for (let u = 63; u < 83; u += 1) assert.ok(hit(u, 16.9), `parapet of the ramp at ${u}`); assert.ok(hit(48.3, 6.5), 'end of the cut of the stair'); for (const [u, v] of [[60, 15.6], [59, 18.7], [55, 18.7], [70, 12.4], [54.6, 8], [47, 12], [87.6, 14]]) assert.ok(hit(u, v), `wall at ${u}, ${v}`);
  const S = 0.25, todo = [[Math.round(52 / S), Math.round(9 / S)]], been = new Set([todo[0].join()]), wild = []; while (todo.length) { const [i, j] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = [i + a, j + b], u = q[0] * S, v = q[1] * S, k = q.join(); if (been.has(k) || u < 40 || u > 92 || v < 0.7 || v > 21) continue; been.add(k); if (down(u, v, -0.35) || hit(u, v, 0.3)) continue; if (!on(u, v, -0.45)) wild.push(`${u}, ${v}`); else todo.push(q); } }
  assert.deepEqual(wild.slice(0, 5), [], `${wild.length} places outside`); assert.ok(been.size > 4000, 'it does not get far');
});
test('the stair of 16 steps begins at the square and runs south along the western wall, the ramp climbs behind the shop windows from the underpass to the door of the great hall', () => {
  const { escalier: A, rampe: R } = WELLS, L = (p) => fr.toLocal(...p), near_ = (p, u, v, m, what) => { const [a, b] = L(p); assert.ok(Math.abs(a - u) < m && Math.abs(b - v) < m, `${what}: ${a.toFixed(1)}, ${b.toFixed(1)}`); }; assert.ok(A && R, 'two ways down');
  near_(A.a, 48.4, 1.3, 0.4, 'head of the stair'); assert.deepEqual(A.steps, [16]); const [q0, q1] = A.prof, slope = (A.prof.at(-1)[1] - q1[1]) / (A.prof.at(-1)[0] - q1[0]); assert.ok(Math.abs((q0[1] - q1[1]) / 16 - 0.17) < 0.01 && Math.abs((q1[0] - q0[0]) / 16 - 0.3) < 0.02, 'steps of 17 by 30 cm'); assert.ok(slope < -0.05 && slope > -0.12, `behind its foot the floor slopes on: ${slope.toFixed(3)}`);
  near_(R.a, 83.3, 18.4, 0.3, 'head of the ramp'); assert.ok(!R.steps); const run = R.prof.at(-1)[0], fall = R.prof[0][1] - R.prof.at(-1)[1]; near_([0, 1].map((k) => R.a[k] + ((R.b[k] - R.a[k]) * run) / Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1])), 54.3, 18.4, 0.3, 'foot of the ramp'); assert.ok(fall / run > 0.12 && fall / run < 0.135, 'as steep as those of the islands');
  for (const [w, sd] of [[A, -1], [R, 1]]) { // a parapet and its rail on the free side only; along the other one stands the wall of the building
    const F = wellFrame(w), M = new MeshBuilder(), K = new MeshBuilder(); meshWell(M, K, w, (x, z) => hf.getHeight(x, z), null); const P = Array.from({ length: M.pos.length / 3 }, (_, i) => [M.pos[3 * i], M.pos[3 * i + 1], M.pos[3 * i + 2]]), O = F.at(0, 0), X = F.at(1, 0), Y = F.at(0, 1), of = (p, q) => (p[0] - O[0]) * (q[0] - O[0]) + (p[2] - O[1]) * (q[1] - O[1]), at = (u, s) => P.filter((p) => Math.abs(of(p, X) - u) < 1 && s * of(p, Y) > F.inner - 0.02).map((p) => p[1] - w.y);         // (from the inner face outwards: the handrail on the wall is not meant)
    for (const u of [F.cover * 0.35, F.cover * 0.7]) { const g = (s) => hf.getHeight(...F.at(u, s * F.hw)) - w.y, free = Math.max(...at(u, sd)) - g(sd), wall = Math.max(...at(u, -sd), -9) - g(-sd); assert.ok(Math.abs(free - 1.08) < 0.03, `rail at ${free.toFixed(2)}`); assert.ok(wall < 0.02, `something stands ${wall.toFixed(2)} m high before the wall`); }
    assert.ok(F.inner * 2 >= 2.05 && Math.abs(w.y - H(...L(w.a))) < 0.03, `${w.hall}: begins at ${w.y}, the floor lies at ${H(...L(w.a)).toFixed(2)}`); for (let u = F.cover + 0.2; u < F.L; u += 0.3) { const [x, z] = F.at(u, 0), y = F.floor(u); assert.ok(world.ceilingAt(x, z, y + 0.3) - y > 2.1, 'one walks upright'); }
  }
});
test('one rides from the square to platform 1, along the corridor to the great hall and out by the second door, and down both ways into the underpass, up again too', () => {
  const y = (v) => WEST.lines[1].height(WEST.lines[1].locate(...W(51.4, v), {}).s), P = (...L) => L.map(([u, v, h]) => [...W(u, v), h ?? H(u, v)]), bad = [], R = WELLS.rampe, A = WELLS.escalier, end = [51.4, 31, y(31)], fa = A.prof.at(-1)[1], fr_ = R.prof.at(-1)[1];
  const routes = {
    'square to platform 1': P([51.8, -8], [51.8, 3], [51.8, 12], [51.8, 20], [51.8, 25.6, p1(51.8)[2]]),
    'along the corridor': P([51.8, 4], [51.9, 11.5], [53.5, 13.9], [60, 14], [78, 14], [84.6, 14.6], [86, 17], [88.5, 18.4], [96.5, 18.4]), 'second door': P([70, 14], [84, 14.2], [86.6, 16.6], [86.8, 20], [86.8, 25.6, p1(86.8)[2]]),
    stair: P([54, -6], [49.6, -3], [48.4, -0.6], [48.35, 1.3], [48.35, 12.4, fa], [48.9, 13.4, fa], [50.4, 13.8, y(13.8)], [51.5, 15.4, y(15.4)], [51.3, 22, y(22)], end), ramp: P([94, 18.4], [88, 18.45], [83.3, 18.45], [54.3, 18.45, fr_], [52.8, 18.8, fr_], [51.5, 20.4, y(20.4)], end),
  };
  for (const [name, Q] of Object.entries(routes)) for (const [dir, K] of [['', Q], [', back', [...Q].reverse()]]) { const r = ride(K); if (!r.ok) bad.push(`${name}${dir}: ${r.why}`); }
  assert.deepEqual(bad, []);
});
test('asphalt lies on its floor, before it and along the wall of the platform, and no strip of a street on it', async () => {
  const C = parseCover(gunzipSync(fs.readFileSync(url('terrain/cover.bin.gz')))), S = await scene(), soft = [], strips = [];
  for (let u = 44; u < 91; u += 0.7) for (let v = -6.5; v < 24; v += 0.7) { const [x, z] = W(u, v), k = classAt(C, x, z); if (k !== 5 && k !== 6 && (v < 0 ? S.surface(x, z).group === 'ground' : true)) soft.push(`${k} at ${u.toFixed(1)}, ${v.toFixed(1)}`); }
  for (const u of [5, 25, 40, 95, 125, 140, 155, 170, 183, 188, 200, 212]) for (const v of [20.5, 21.5, 22.4]) { const k = classAt(C, ...W(u, v)); if (k !== 5 && k !== 6) soft.push(`${k} at ${u}, ${v}`); }
  assert.deepEqual(soft.slice(0, 6), [], `${soft.length} places`); for (let u = 47.4; u < 91; u += 0.4) for (let v = 0.8; v < 21.2; v += 0.4) if (on(u, v, 0.05)) { const g = S.surface(...W(u, v)).group; if (g && g !== 'ground') strips.push(`${g} at ${u.toFixed(1)}, ${v.toFixed(1)}`); } assert.deepEqual(strips.slice(0, 5), [], `${strips.length} places`);
});
test('it is as light as the walls round it for whoever comes in, near its doors as inside', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], six = { up: [0, 1, 0], n: [0, 0, -1], s: [0, 0, 1], w: [-1, 0, 0], e: [1, 0, 0] }, off = [], dark = [];
  for (const [u, v] of [[51, 6], [51, 14], [58, 20], [64, 14], [78, 14.4], [86, 16]]) { let game = 0, hall = 0; for (const n of Object.values(six)) { game += lum(roomLight(n)) / 5; hall += lum(lightAt(W_LIGHT, [u, 448.8, v], n)) / 5; } if (game < 0.75 * hall || game > 1.35 * hall) off.push(`${u}, ${v}: ${game.toFixed(3)} against ${hall.toFixed(3)}`); } assert.deepEqual(off, []);
  for (let u = 47.8; u < 91; u += 0.5) for (let v = 2; v < 19.8; v += 0.5) if (on(u, v, 0.4) && !ROOMS.some((r) => u > r.u0 + 0.5 && u < r.u1 - 0.5 && v > r.v0 + 0.5 && v < r.v1 - 0.5 && r.light === 1)) dark.push(`${u.toFixed(1)}, ${v.toFixed(1)}`); assert.deepEqual(dark.slice(0, 5), [], `${dark.length} dark places`);
  for (const r of ROOMS) assert.ok(r.v0 > (r.u0 > 90 ? -4.7 : 0.6) && r.v1 < 21.5, 'a room lights the outer wall too');
});
test('people walk through it, none into a wall or over a parapet', () => {
  const { nodes: N, edges: E } = parsePeople(gunzipSync(fs.readFileSync(url('people/people.bin.gz')))), at = (i) => fr.toLocal(N.x[i], N.z[i]), bad = []; let through = 0, along = 0;
  for (let i = 0; i < E.n; i++) { const [a, b] = [at(E.a[i]), at(E.b[i])]; if (![a, b].some(([u, v]) => u > 47 && u < 90.9 && v > 0.7 && v < 21.2)) continue; if (Math.abs(a[1] - b[1]) > Math.abs(a[0] - b[0])) through += E.ppl[i]; else along += E.ppl[i]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let t = 0; t <= l; t += 0.25) { const p = [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]; if (p[1] > 0.7 && p[1] < 21.2 && p[0] < 90 && (hit(...p, 0.2) || down(...p))) bad.push(p.map((x) => x.toFixed(1)).join(', ')); } }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`); assert.ok(through > 1 && along > 1, `${through.toFixed(1)} through it, ${along.toFixed(1)} along the corridor`);
});
test('it is built in small steps of few triangles, wound as their normals say; the camera knows its ceilings', () => {
  const B = new Builder(); let worst = 0; for (const t of hallWTasks({ B, D, env: { ground: H, south: (u) => p1(u)[2] }, near: true, G: 447.4 })) { const a = performance.now(); t(); worst = Math.max(worst, performance.now() - a); } assert.ok(B.triangles > 800 && B.triangles < 4500 && worst < 120, `${B.triangles} triangles, ${worst.toFixed(0)} ms`);
  for (const [part, p] of Object.entries(B.parts)) assert.match(turned({ position: p.pos.slice(0, 3 * p.n), normal: p.nrm, index: p.idx.slice(0, p.ni) }), /^0 of/, part);
  const top = (u, v) => near.out.ceilings.find((c) => u > c.u0 && u < c.u1 && v > c.v0 && v < c.v1)?.y; for (const [u, v, y] of [[51, 10, 452], [51, 21.6, 450.85], [58, 14, 451.4], [86.8, 21.6, 450.85], [89, 18.4, 451.4], [51, 0.3, 451]]) assert.ok(top(u, v) <= y && top(u, v) > y - 0.25, `${u}, ${v}: ${top(u, v)}`);
});

// The hall of the eastern pavilion of the Gare de Lausanne with its stair and its two escalators down to the central underpass (w30).
// Stair, escalators, the lifts, where one passes below: OpenStreetMap; the opening in the floor with its railing of glass, the three shops in the eastern wall, the one wide way out to platform 1: a photo of 10 March 2022;
// the floor, the arch in the western wall and what stands beside it: two photos from the square of 28 February 2020 (all looked at only).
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
import { SOLID, ROOMS } from '../src/world/hero-gare/hall-plan.js';
import { hallCTasks } from '../src/world/hero-gare/hall-c.js';
import { parseSubways } from '../src/world/subways/layout.js';
import { buildSubway } from '../src/world/subways/mesh.js';
import { parseCover, classAt } from '../src/world/terrain/cover.js';
import { parsePeople } from '../src/world/people/crowd.js';
import { scene } from '../pipeline/trees/pits.mjs';
import { pictures } from './pictures.js';
import { turned } from './turned.js';
import { rider } from './riding.js';
import { look } from './rays.js';

const url = (p) => new URL('../public/data/' + p, import.meta.url), read = (p) => JSON.parse(fs.readFileSync(url(p))), D = read('hero-gare/gare.json'), fr = makeFrame(D.frame), p1 = platformAt(D, '1'), L = (p) => fr.toLocal(p[0], p[1]);
const { world, heightfield: hf } = await loadWorld(), ride = rider(world, fr), W = (u, v) => fr.toWorld(u, v), H = (u, v) => hf.getHeight(...W(u, v)), G = 447.48, METRO = read('metro/metro.json');
const model = () => { const B = new Builder(), out = {}, env = { ground: H, south: (u) => p1(u)?.[2] ?? H(u, 25) }; for (const t of stationTasks(B, D, env, 'near', out)) t(); return { B, out, T: Object.entries(B.parts).filter(([part]) => part !== 'glazing').flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, col: [...p.col.slice(k[0], k[0] + 3)] }); })).filter((P) => Math.max(P[0], P[3], P[6]) > 172 && Math.min(P[0], P[3], P[6]) < 200) }; };
const near = model(), see = (p, d, reach = 60) => look(near.T, p, d, reach), hit = (u, v, r = 0.35, y = 448.2) => !!world.collide(...W(u, v), r, world.groundAt(...W(u, v), y, {}).y + 0.02, {}).hit, floorAt = (u, v, y) => world.groundAt(...W(u, v), y, {}).y;
const HALL = [180.6, 191.3, -1.8, 21.4], OPEN = [181.25, 187.55, 11.4, 20.05], inside = ([a, b, c, d], u, v, m = 0) => u > a - m && u < b + m && v > c - m && v < d + m, thing = (u, v, m) => SOLID.some((t) => inside(t, u, v, m));
const WELL = (METRO.platformStairs ?? []).find((w) => w.hall === 'centre'), PASSAGE = parseSubways(read('subways/subways.json')).find((s) => s.id === 'gare');
/** Shops in the eastern wall: middles of three equal flat arches 4.26 m wide; their curve: [m from the middle, height]. The arch of the western wall is as wide. */
const SHOPS = [4.73, 11.72, 18.7], WEST = 3.25, CURVE = [[0, 451.15], [0.72, 451.04], [1.29, 450.82], [1.73, 450.54], [1.96, 450.22]];

test('from the square one looks through the hall onto platform 1; the way out is as wide as the hall, no pier stands in it', () => {
  for (const u of [182.2, 183.4, 184.4, 189, 190]) { const h = see([u, 450.3, -6], [0, 0, 1]); assert.ok(!h || h.t > 27.5, `at ${u} something stands ${h?.t.toFixed(1)} m away: ${h?.part}`); }
  for (let u = 180.8; u < 191.2; u += 0.3) for (const y of [450.2, 450.77]) { const h = see([u, y, 19], [0, 0, 1]); assert.ok(!h || h.t > 3, `a pier in the way out at ${u.toFixed(1)}, ${y}`); }      // (over what stands on the floor; between the two heights hangs a small lit box)
  for (const u of [180.2, 191.8]) assert.ok((see([u, 450.6, 26], [0, 0, -1])?.t ?? 60) < 5, `the outer pier at ${u}`);
});
test('a stair of 26 steps and beside it, to the east, two escalators go down to the south, from the middle of the hall to the central underpass', () => {
  assert.ok(WELL, 'no stair'); const [a, b] = [L(WELL.a), L(WELL.b)], F = wellFrame(WELL), foot = WELL.prof.at(-1)[1]; assert.ok(Math.abs(a[0] - 184.4) < 0.1 && Math.abs(a[1] - 11.4) < 0.3, `head at ${a}`); assert.ok(Math.abs(b[0] - a[0]) < 0.05 && b[1] > 21 && b[1] < 21.8, `foot at ${b}`);
  assert.deepEqual(WELL.steps, [26]); assert.equal(WELL.esc.length, 2); const [s0, s1] = [WELL.rails[0], F.inner], mid = a[0] - (s0 + s1) / 2; assert.ok(Math.abs(mid - 182.65) < 0.2 && s1 - s0 > 2 && WELL.lane > s0 + 0.5 && WELL.lane < s1 - 0.5, `the stair lies at ${mid.toFixed(2)}, ${(s1 - s0).toFixed(1)} m wide`);
  for (const [e0, e1] of WELL.esc) assert.ok(e0 >= -F.inner && e1 <= s0 + 0.01 && e1 - e0 > 1.4 && e1 - e0 < 1.9, 'an escalator'); const [p, q] = WELL.prof.slice(-2), step = [(q[0] - p[0]) / 26, (p[1] - q[1]) / 26]; assert.ok(step[0] > 0.27 && step[0] < 0.33 && step[1] > 0.13 && step[1] < 0.18, `steps of ${step}`);
  assert.ok(Math.abs(foot - floorAt(183, 23.4, 444.6)) < 0.02, `foot at ${foot.toFixed(2)}, the passage at ${floorAt(183, 23.4, 444.6).toFixed(2)}`); for (const u of [182, 184.4, 187]) assert.ok(Math.abs(WELL.y - H(u, 11)) < 0.04, 'it begins beside the floor');
  for (let v = 11.5; v < 25; v += 0.4) { const y = floorAt(182.65, v, v < 13 ? G : Math.max(foot, G - (v - 12) * 0.45)); assert.ok(world.ceilingAt(...W(182.65, v), y + 0.3) - y > 2.1, `one cannot walk upright at ${v.toFixed(1)}`); }
});
test('the floor is open over them and nowhere else', () => {
  const R = METRO.platformHoles.find((h) => h.name === WELL?.name); assert.ok(R, 'the ground is not cut away'); const [a, b] = [L(R.a), L(R.b)]; assert.ok(Math.abs(a[1] - OPEN[2]) < 0.1 && Math.abs(b[1] - OPEN[3]) < 0.1 && Math.abs(a[0] - R.w / 2 - OPEN[0]) < 0.2 && Math.abs(a[0] + R.w / 2 - OPEN[1]) < 0.2, `${a}, ${b}, ${R.w}`); assert.ok(R.top > 447.6 && R.top - R.h < 443.8, `${R.top}, ${R.h}`);
  for (let u = 181; u < 191; u += 0.5) for (let v = -1; v < 21; v += 0.5) { const y = floorAt(u, v, 447.7); if (!inside(OPEN, u, v, 0.1)) assert.ok(Math.abs(y - H(u, v)) < 0.05, `floor at ${u}, ${v}: ${y.toFixed(2)}`); else if (inside(OPEN, u, v, -0.35) && v > 13.2 && v < 16.6) assert.ok(y < G - 0.3, `still a floor over the stair at ${u}, ${v}: ${y.toFixed(2)}`); }
});
test('a railing of glass as high as a hip runs round the opening on three sides; one enters from the north', () => {
  const M = new MeshBuilder(), K = new MeshBuilder(); meshWell(M, K, WELL, (x, z) => hf.getHeight(x, z), null); const of = (B) => Array.from({ length: B.pos.length / 3 }, (_, i) => { const [u, v] = fr.toLocal(B.pos[3 * i], B.pos[3 * i + 2]); return [u, v, B.pos[3 * i + 1]]; }), glass = of(K), rest = of(M);
  for (const [name, on, lo, hi, k] of [['west', (p) => Math.abs(p[0] - 181.35) < 0.12, 11.9, 19.9, 1], ['east', (p) => Math.abs(p[0] - 187.45) < 0.12, 11.9, 19.9, 1], ['south', (p) => Math.abs(p[1] - 20.05) < 0.15, 181.5, 187.3, 0]]) {
    const P = glass.filter(on), Q = rest.filter((p) => on(p) && p[2] > G + 0.3), y = P.map((p) => p[2]); assert.ok(P.length > 8, `no glass in the ${name}`); assert.ok(Math.min(...P.map((p) => p[k])) < lo && Math.max(...P.map((p) => p[k])) > hi, `glass in the ${name} from ${Math.min(...P.map((p) => p[k])).toFixed(1)} to ${Math.max(...P.map((p) => p[k])).toFixed(1)}`);
    assert.ok(Math.min(...y) - G > 0.05 && Math.min(...y) - G < 0.25 && Math.max(...y) - G > 0.9 && Math.max(...y) - G < 1.05, `${name}: glass from ${(Math.min(...y) - G).toFixed(2)} to ${(Math.max(...y) - G).toFixed(2)}`); const top = Math.max(...Q.map((p) => p[2])) - G; assert.ok(top > 1.02 && top < 1.13, `handrail in the ${name} at ${top.toFixed(2)}`);
    for (let s = lo; s < hi; s += 0.2) assert.ok(Q.some((p) => Math.abs(p[k] - s) < 1.05 && p[2] - G < 0.98 && p[2] - G > 0.3) || Q.some((p) => Math.abs(p[k] - s) < 1.05), `no post near ${s.toFixed(1)} in the ${name}`);
  }
  assert.equal(glass.filter((p) => p[0] > 181.6 && p[0] < 187.2 && p[1] < 19.8).length, 0, 'glass across the stair');
  for (let v = 12.2; v < 20; v += 0.5) for (const u of [181.3, 187.5]) assert.ok(hit(u, v), `one falls into the stair at ${u}, ${v.toFixed(1)}`); for (let u = 182; u < 187; u += 0.5) assert.ok(hit(u, 20.05), `and at ${u}, 20`); for (const u of [182.6, 184.7, 186.3]) assert.ok(!hit(u, 11.2), `the way in is closed at ${u}`);
});
test('one rides from the square and from the great hall to platform 1, and down the stair and through the underpass, back again too', () => {
  const y = (v) => floorAt(189.6, v, 444.6), P = (...Q) => Q.map(([u, v, h]) => [...W(u, v), h ?? H(u, v)]), foot = WELL.prof.at(-1)[1], bad = [], top = p1(189.4)[2];
  const routes = {
    'square to platform 1': P([183.3, -8], [183.3, 3], [184.2, 8.6], [187.2, 10], [189.4, 12], [189.4, 19], [189.4, 25.6, top]), 'east of the lifts': P([188.8, -8], [189.2, 0], [189.6, 8], [189.4, 19], [189.4, 25.6, top]),
    'from the great hall': P([160, 5], [173, 5], [178.6, 4], [182.6, 3.6], [184.4, 8.8], [187.4, 10.1], [189.4, 12.2], [189.4, 25.6, top]), 'from the square to the great hall': P([183.3, -8], [183.2, -1], [182.2, 2.6], [178.6, 3.6], [173, 5], [150, 5]),
    'down the stair': P([183.3, -8], [183.2, 4], [182.7, 9], [182.65, 11.4], [182.65, 19.8, foot], [182.65, 23, foot], [183.4, 27, y(27)], [183, 34, y(34)]), 'from the great hall down': P([160, 5], [178.4, 4.1], [181.9, 5.1], [182.65, 9.4], [182.65, 11.4], [182.65, 19.8, foot], [182.65, 23, foot], [182.6, 30, y(30)]),
    'past it below': P([185.8, -34, floorAt(185.8, -34, 444.6)], [186.4, -4, y(-4)], [189.5, 3, y(3)], [189.6, 23, y(23)], [188.4, 30, y(30)], [188.4, 40, y(40)]),
  };
  for (const [name, Q] of Object.entries(routes)) for (const [dir, K] of [['', Q], [', back', [...Q].reverse()]]) { const r = ride(K); if (!r.ok) bad.push(`${name}${dir}: ${r.why}`); } assert.deepEqual(bad, []);
});
test('below, stair and escalators come out of a block that fills the passage as far as a way of 3 m along its eastern wall', () => {
  const solid = (u, v, r = 0.3) => !!world.collide(...W(u, v), r, floorAt(Math.max(u, 188.6), v, 444.6) + 0.02, {}).hit; for (let v = 6.6; v < 21; v += 0.6) assert.ok(solid(188.15, v), `no wall at 188, ${v.toFixed(1)}`); for (let u = 181; u < 188; u += 0.5) assert.ok(solid(u, 5.95), `no wall at ${u}, 6`); for (const u of [180.9, 187.75]) assert.ok(solid(u, 21.5), `no wall at ${u}, 21.4`);
  for (let v = 2; v < 26; v += 0.4) assert.ok(!solid(189.6, v, 1), `the way beside it is barred at ${v.toFixed(1)}`); for (let v = 19.9; v < 24; v += 0.3) assert.ok(!world.collide(...W(182.65, v), 0.5, WELL.prof.at(-1)[1] + 0.02, {}).hit, `the foot of the stair is barred at ${v.toFixed(1)}`);
  const { pos: P, idx: I } = buildSubway(PASSAGE, hf).inside, bad = []; for (let i = 0; i < I.length; i += 3) { const c = [0, 1, 2].map((k) => (P[3 * I[i] + k] + P[3 * I[i + 1] + k] + P[3 * I[i + 2] + k]) / 3), [u, v] = fr.toLocal(c[0], c[2]); if (inside([180.8, 187.9, 6.3, 21], u, v)) bad.push(`${u.toFixed(1)}, ${v.toFixed(1)}, ${c[1].toFixed(1)}`); } assert.deepEqual(bad.slice(0, 4), [], `${bad.length} faces of the passage in the shaft of the stair`);
});
test('three equal flat arches with shops in the eastern wall, one as wide in the western wall, where photos have them', () => {
  const E = (v, y, u = 189.6) => { const h = see([u, y, v], [1, 0, 0]); return h ? u + h.t : 999; }, X = (v, y, u = 183) => { const h = see([u, y, v], [-1, 0, 0]); return h ? u - h.t : -999; };
  for (const c of SHOPS) { for (const k of [-1.1, -0.4, 0.4]) { const u = E(c + k, 449.75); assert.ok(u > 191.75 && u < 192.2, `shop front of the arch at ${c}: ${u.toFixed(2)}`); } for (const [d, y] of CURVE) for (const s of [-1, 1]) { assert.ok(E(c + s * d, y - 0.12) > 191.7, `the arch at ${c} is lower than ${(y - 0.12).toFixed(2)}, ${s * d} m from its middle`); assert.ok(Math.abs(E(c + s * d, y + 0.12) - HALL[1]) < 0.06, `the arch at ${c} is higher than ${(y + 0.12).toFixed(2)}, ${s * d} m from its middle: ${E(c + s * d, y + 0.12).toFixed(2)}`); } }
  for (const v of [1.8, 7.4, 14.4, 16.2]) assert.ok(Math.abs(E(v, 450) - HALL[1]) < 0.06, `eastern wall at ${v}`); for (const [d, y] of CURVE) for (const s of [-1, 1]) { assert.ok(X(WEST + s * d, y - 0.12) < 180, `the western arch is lower than ${(y - 0.12).toFixed(2)}, ${s * d} m from its middle`); assert.ok(Math.abs(X(WEST + s * d, y + 0.12) - HALL[0]) < 0.06, `the western arch is higher than ${(y + 0.12).toFixed(2)}, ${s * d} m from its middle: ${X(WEST + s * d, y + 0.12).toFixed(2)}`); }
  assert.ok(!hit(180.2, 1.9) && !hit(180.2, 4.8), 'one gets through it over its whole width'); for (const v of [0.5, 8, 12, 18.6]) assert.ok(Math.abs(X(v, 450.3) - HALL[0]) < 0.12, `western wall at ${v}`);
});
test('over the shops and in the arch at the square hang their boards, everything that is written reads the right way round', () => {
  const P = pictures(near.B).filter((q) => inside([174, 192.3, -3.2, 21.6], q.at[0], q.at[2]) && q.at[1] < 453); assert.ok(P.length > 15); assert.deepEqual(P.filter((q) => !q.ok).map((q) => `${q.key} at ${q.at}`), []);
  const board = (key, n, k, plane, [a0, a1], [y0, y1]) => { const Q = P.filter((q) => q.key === key && q.n.every((x, i) => x === n[i])).flatMap((q) => q.corners).filter((p) => Math.abs(p[k] - plane) < 0.3), m = Q.map((p) => p[2 - k]), y = Q.map((p) => p[1]), is = [Math.min(...m), Math.max(...m), Math.min(...y), Math.max(...y)]; assert.ok([a0, a1, y0, y1].every((x, i) => Math.abs(x - is[i]) < 0.09), `${key}: ${is.map((x) => x.toFixed(2))}, on the photos ${[a0, a1, y0, y1]}`); };
  board('coffee', [-1, 0, 0], 0, 191.9, [2.73, 6.72], [450.03, 450.34]); board('kiosk', [-1, 0, 0], 0, 191.9, [9.97, 11.58], [450, 450.33]); board('sandwichs', [-1, 0, 0], 0, 191.9, [16.62, 20.78], [450.1, 450.5]);
  board('track', [0, 0, -1], 2, -2.62, [187.5, 190.12], [450.82, 451.27]); board('services', [0, 0, -1], 2, -2.62, [181.73, 184.04], [450.82, 451.27]); board('townE', [0, 0, 1], 2, -2.52, [187.5, 190.12], [450.82, 451.27]); board('townW', [0, 0, 1], 2, -2.52, [181.73, 184.04], [450.82, 451.27]); board('onward', [0, 0, -1], 2, 6.43, [175.3, 177], [449.84, 450.13]);
});
test('what stands on its floor is solid: machines, a display before the railing, the bins beside the arch; the rest is free', () => {
  for (const [u, v, what] of [[181, 20.6, 'drinks machine'], [183.8, 20.4, 'display'], [181.1, -0.8, 'bins'], [191.15, 21.2, 'stamper'], [181, 6.1, 'ticket machine beside the western arch'], [181, 9.2, 'another one'], [180.8, 8.3, 'letter box'], [186, -1.9, 'ticket machines'], [186, 0.9, 'first lift'], [187, 6.1, 'second lift'], [190.9, 13.4, 'snack machine']]) assert.ok(hit(u, v, 0.45), `${what} at ${u}, ${v}`);
  const busy = []; for (let u = 181; u < 191; u += 0.4) for (let v = -1.4; v < 21; v += 0.4) if (inside(HALL, u, v, -0.45) && !inside(OPEN, u, v, 0.45) && !thing(u, v, 0.45) && hit(u, v)) busy.push(`${u.toFixed(1)}, ${v.toFixed(1)}`); assert.deepEqual(busy.slice(0, 5), [], `${busy.length} places`);
});
test('nobody looks out of the hall but through its ways out, and none of its walls is missing', () => {
  const bad = [], n = 700, open = [[2, -2.2, 181.4, 190.4, 453.1], [2, 21.5, 180.5, 191.4, 450.95], [0, 180.2, 1, 5.5, 451.25]]; for (const p of [[184, 449.1, 4], [189.6, 449.2, 10], [183, 449.1, 9.5], [189, 449.3, 19.5], [186, 455, 12]]) for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), f = i * 2.399963, d = [r * Math.cos(f), y, r * Math.sin(f)], h = see(p, d, 90), t = Math.min(h?.t ?? 90, y < 0 ? (G - p[1]) / y : 90), e = p.map((x, k) => x + d[k] * t); if (e[0] > 180.4 && e[0] < 192.25 && e[2] > -2.75 && e[2] < 21.75 && e[1] > 447.3 && e[1] < 460.4) continue; if (e[0] > 179.7 && e[2] > 1.05 && e[2] < 5.45 && e[1] < 451.2) continue;      // (or in the depth of the western arch)
    if (open.some(([k, w, a, b, top]) => { const s = (w - p[k]) / d[k], q = p.map((x, j) => x + d[j] * s); return s > 0 && q[2 - k] > a && q[2 - k] < b && q[1] < top; })) continue; bad.push(`${p} → ${d.map((x) => x.toFixed(2))}: ${e.map((x) => x.toFixed(1))} ${h?.part ?? ''}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} rays`);
});
test('the asphalt of the square runs through it to the platform: no slabs of stone on it, no strip of a street', async () => {
  const C = parseCover(gunzipSync(fs.readFileSync(url('terrain/cover.bin.gz')))), S = await scene(), soft = [], stone = [], strips = [];
  for (let u = 180.8; u < 191.2; u += 0.6) for (let v = -5; v < 22; v += 0.6) { if (inside(OPEN, u, v, 0.1)) continue; const [x, z] = W(u, v), k = classAt(C, x, z), g = S.surface(x, z).group; if (k !== 5) soft.push(`${k} at ${u.toFixed(1)}, ${v.toFixed(1)}`); if (v > -1.6 && v < 21.2) { if (g && g !== 'ground') strips.push(`${g} at ${u.toFixed(1)}, ${v.toFixed(1)}`); const h = see([u, 448, v], [0, -1, 0], 1); if (h && !thing(u, v, 0.1)) stone.push(`${h.part} at ${u.toFixed(1)}, ${v.toFixed(1)}`); } }
  assert.deepEqual(soft.slice(0, 5), [], `${soft.length} places without asphalt`); assert.deepEqual(strips.slice(0, 5), [], `${strips.length} places in a strip`); assert.deepEqual(stone.slice(0, 5), [], `${stone.length} places with something on the ground`);
});
test('from its western arch to the great hall one stays in the light of a room', () => {
  const dark = []; for (let u = 123.5; u < 184; u += 0.5) for (const v of [4, 5, 6]) if (!ROOMS.some((r) => r.light === 1 && r.top > 450 && u > r.u0 + 0.5 && u < r.u1 - 0.5 && v > r.v0 + 0.5 && v < r.v1 - 0.5)) dark.push(`${u}, ${v}`); assert.deepEqual(dark.slice(0, 4), [], `${dark.length} places`);
  for (const [u, v] of [[177, 2], [179, 1.7], [180.2, 2]]) assert.ok(ROOMS.some((r) => u > r.u0 + 0.5 && u < r.u1 - 0.5 && v > r.v0 + 0.5 && v < r.v1 - 0.5), `the lobby at ${u}, ${v}`);
});
test('people walk through it and stand in it, none in the opening or in what stands there', () => {
  const { nodes: N, edges: E, anchors: A } = parsePeople(gunzipSync(fs.readFileSync(url('people/people.bin.gz')))), at = (i) => fr.toLocal(N.x[i], N.z[i]), bad = []; let n = 0, still = 0; const wrong = (u, v) => inside(OPEN, u, v) || (inside(HALL, u, v, 0.1) && hit(u, v, 0.2));
  for (let i = 0; i < E.n; i++) { const [a, b] = [at(E.a[i]), at(E.b[i])]; if (![a, b].some(([u, v]) => inside(HALL, u, v))) continue; n += E.ppl[i]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let t = 0; t <= l; t += 0.25) { const p = [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]; if (wrong(...p)) bad.push(p.map((x) => x.toFixed(1)).join(', ')); } }
  for (let i = 0; i < A.n; i++) { const [u, v] = fr.toLocal(A.x[i], A.z[i]); if (!inside(HALL, u, v)) continue; still++; if (wrong(u, v)) bad.push(`somebody stands at ${u.toFixed(1)}, ${v.toFixed(1)}`); } assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`); assert.ok(n > 1 && still >= 3, `${n.toFixed(1)} on their way, ${still} standing`);
});
test('it is built in small steps of few triangles, wound as their normals say; the camera knows how high it is', () => {
  const B = new Builder(); let worst = 0; for (const t of hallCTasks({ B, D, env: { ground: H, south: (u) => p1(u)[2] }, near: true, G: 447.4 })) { const a = performance.now(); t(); worst = Math.max(worst, performance.now() - a); } assert.ok(B.triangles > 2000 && B.triangles < 6000 && worst < 120, `${B.triangles} triangles, ${worst.toFixed(0)} ms`);
  for (const [part, p] of Object.entries(B.parts)) assert.match(turned({ position: p.pos.slice(0, 3 * p.n), normal: p.nrm, index: p.idx.slice(0, p.ni) }), /^0 of/, part);
  const top = (u, v) => near.out.ceilings.find((c) => u > c.u0 && u < c.u1 && v > c.v0 && v < c.v1)?.y; for (const [u, v, lo, hi] of [[186, 12, 455, 460], [184, 21.7, 450.6, 450.85], [189, 21.7, 450.6, 450.85], [180.2, 3.2, 450, 451.1], [178, 4, 450, 451.4]]) assert.ok(top(u, v) > lo && top(u, v) <= hi, `${u}, ${v}: ${top(u, v)}`);
});

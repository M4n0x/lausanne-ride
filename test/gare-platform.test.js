// Platform 1 of the Gare de Lausanne (w29): one rides out of the halls onto its asphalt and never onto the tracks. Station axes: u to the east, v to the south, heights in m above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { decodeRail } from '../src/world/rail/format.js';
import { buildStructures } from '../src/world/rail/structures.js';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { EXITS, HALL_C, HALL_W, mouths } from '../src/world/hero-gare/hall-plan.js';
import { slopes, slopeAt } from '../src/world/hero-gare/platform-plan.js';
import { look } from './rays.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../public/data/' + p, import.meta.url))), D = read('hero-gare/gare.json'), fr = makeFrame(D.frame), p1 = platformAt(D, '1');
const { world, heightfield: hf } = await loadWorld(), H = (u, v) => hf.getHeight(...fr.toWorld(u, v));
const RAIL = decodeRail(JSON.parse(gunzipSync(fs.readFileSync(new URL('../public/data/rail/rail.json.gz', import.meta.url)))));
/** The platforms as the rail layer draws them, in station axes; only what lies near platform 1. */
const slab = (() => { const a = buildStructures(RAIL, (x, z) => hf.getHeight(x, z)).arrays, L = []; for (let i = 0; i < a.index.length; i += 3) { const P = [0, 1, 2].flatMap((k) => { const j = 3 * a.index[i + k], [u, v] = fr.toLocal(a.position[j], a.position[j + 2]); return [u, a.position[j + 1], v]; }); if (Math.max(P[2], P[5], P[8]) > 12 && Math.min(P[2], P[5], P[8]) < 31 && Math.max(P[0], P[3], P[6]) > -70 && Math.min(P[0], P[3], P[6]) < 290 && P[1] < 449) L.push(Object.assign(P, { part: 'rail', col: [0, 0, 0] })); } return L; })();
const station = (lod) => { const B = new Builder(), env = { ground: H, south: (u) => p1(u)?.[2] ?? H(u, 25) }; for (const t of stationTasks(B, D, env, lod, {})) t(); return Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, col: [...p.col.slice(k[0], k[0] + 3)] }); })).filter((P) => Math.max(P[2], P[5], P[8]) > 19 && Math.min(P[1], P[4], P[7]) < 449); };
/** Height of what one sees looking down from 0.9 m over the platform at (u, v). */
const seen = (T, u, v) => { const y = p1(u)[2] + 0.9, h = look(T, [u, y, v], [0, -1, 0], 3); return h ? y - h.t : -Infinity; };
const hit = (u, v, r = 0.35) => world.collide(...fr.toWorld(u, v), r, world.groundAt(...fr.toWorld(u, v), 448.2, {}).y, {}).hit;
/** Is that the open stair from the western underpass, or its wall? (gare-stairs.test.js looks at it) */
const stair = (u, v) => D.platforms.find((p) => p.name === '1').open.some(([a, y0, b, , half]) => u > Math.min(a, b) - 0.05 && u < Math.max(a, b) + 0.2 && Math.abs(v - y0) < half + 0.2);
const OUT = mouths(D).south, DOORS = [...[...EXITS.south, ...HALL_W.out].map(([a, b]) => (a + b) / 2), 189.4];       // (in the ways out the floor rises to the platform; pavilion c has one wide way out with the stair to the underpass in its middle: one walks past it in the east)

test('the wheels stand on the asphalt of platform 1, from the wall to its edge', () => {
  const bad = []; for (let u = 1.5; u < 214; u += 4.1) for (const v of [22.3, 22.6, 23.4, 25.5, 28]) { const out = slopes(D).find((s) => u > s.u0 && u < s.u1 && v < s.to), top = out ? slopeAt(out, v, H((out.u0 + out.u1) / 2, out.from)) : p1(u)[2], y = world.groundAt(...fr.toWorld(u, v), 448.2, {}).y; if (v < p1(u)[0] + p1(u)[1] / 2 && !stair(u, v) && Math.abs(y - top) > 0.03) bad.push(`u ${u.toFixed(1)} v ${v}: ${(y - top).toFixed(2)}`); }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`);
});
test('no strip of weeds between the wall and the platform: the asphalt reaches the building, near and far', () => {
  for (const lod of ['near', 'far']) { const T = [...station(lod), ...slab], bad = []; for (let u = 1.5; u < 214; u += 2.3) for (let v = 22.08; v < 24.5; v += 0.11) { if (stair(u, v)) continue; const y = seen(T, u, v) - p1(u)[2]; if (y > 0.03 || y < (OUT.some(([a, b]) => u > a && u < b) ? -0.12 : -0.03)) bad.push(`u ${u.toFixed(1)} v ${v.toFixed(2)}: ${y.toFixed(2)}`); } assert.deepEqual(bad.slice(0, 5), [], `${lod}: ${bad.length} places`); }
});
test('every door of the halls and both passages lead out onto platform 1, for a rider in the whole game (the fence of the tracks stood behind two of them)', () => {
  for (const u of [...DOORS, 49, 54.2, 87.4]) for (let v = 19.8; v < 27; v += 0.1) assert.ok(!hit(u, v), `u ${u} v ${v.toFixed(1)}`);
});
test('from the floor of the halls to the platform the wheels meet no step', () => {
  for (const u of DOORS) for (let v = 19, last = world.groundAt(...fr.toWorld(u, 18.95), 448.2, {}).y; v < 24; v += 0.05) { const y = world.groundAt(...fr.toWorld(u, v), 448.2, {}).y; assert.ok(Math.abs(y - last) < 0.02, `u ${u} v ${v.toFixed(2)}: ${(y - last).toFixed(3)} m`); last = y; }
});
test('from platform 1 nobody gets onto the tracks', () => {
  const E = D.platforms.find((p) => p.name === '1').pts.map((q) => q[0]), [west, east] = [E[0], E.at(-1)], S = 0.25, key = (i, j) => i * 4096 + j, u0 = -80, v0 = 8, todo = [[Math.round((107 - u0) / S), Math.round((25 - v0) / S)]], been = new Set([key(...todo[0])]); let over = null, places = 0;
  while (todo.length && !over) { const [i, j] = todo.pop(); places++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + a, q = j + b, u = u0 + p * S, v = v0 + q * S, k = key(p, q); if (been.has(k) || u < west - 20 || u > east + 20 || v < 21) continue; been.add(k); if (hit(u, v, 0.3)) continue; const e = p1(Math.min(east, Math.max(west, u))); if (v > e[0] + e[1] / 2 + 0.3) { over = `u ${u} v ${v}`; break; } todo.push([p, q]); } }
  assert.equal(over, null, 'beyond the edge'); assert.ok(places > 12000, `only ${places} places on the platform`);
});

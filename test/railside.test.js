// Plateforme 10, the fence along the railway (w30): flat upright bars painted beige, 1.5 m high, a stouter post every two metres, on a low kerb. It runs from the corner of the art museum along the gravel, turns
// round the buffer stops of the two sidings and goes on beside the path along the mudac. Line and height: laser survey of April 2025 (about 260 points on it, within 10 cm of a straight line); look: free
// photographs of September 2024 and April 2026 (looked at only). Before, the wire mesh stood there that the railway layer puts round all its tracks, west of the gravel up to 10 m beside the real line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { triangles, look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';

const { buildRailside } = await import('../src/world/hero-palud/arcades.js'), { world, heightfield: hf } = await loadWorld();
const all = (lod) => triangles(buildRailside && { build: buildRailside }, lod), near = all('near'), bars = near.filter((P) => P.part === 'bars');
// a along the tracks (19 degrees), b to the south, from the south-west corner of the art museum
const [C, S] = [Math.cos((19 * Math.PI) / 180), Math.sin((19 * Math.PI) / 180)], M = (a, b) => [-744.5 + a * C - b * S, -437.5 + a * S + b * C];
/** Places on it as the laser saw them: [a, b], the side one comes from (towards the museums), where the next piece runs. */
const SEEN = [[-3, -0.03], [-13, -0.02], [-25, -0.02], [-37, 0.03], [-49, -0.01]].map((p) => [...p, 0, -1]).concat([[-52.62, -3], [-52.6, -6], [-52.68, -9], [-52.7, -11.5]].map((p) => [...p, 1, 0]), [[-55, -12.75], [-65, -12.74], [-75, -12.69], [-95, -12.66], [-115, -12.66], [-125, -12.77], [-135, -12.79]].map((p) => [...p, 0, -1]));
const across = (L, [a, b, da, db], y, from = 2) => { const [x, z] = M(a + da * from, b + db * from), [u, w] = M(a, b), d = [(u - x) / from, 0, (w - z) / from]; return look(L, [x, y, z], d, 2 * from); };

test('Plateforme 10, the fence along the railway stands where the laser saw it, 1.5 m high, eight flat bars to the metre', () => {
  for (const p of SEEN) { const q = across(bars, p, 447.9); assert.ok(q && Math.abs(q.t - 2) < 0.12, `bars at ${p.slice(0, 2)}: ${q ? (q.t - 2).toFixed(2) + ' m beside it' : 'none'}`); assert.ok(across(near, p, 448.53, 2) && !across(near, p, 448.62, 2), `its top at ${p.slice(0, 2)}`); }
  const B = new Builder(); buildRailside?.(B, { lod: 'near' }); const { uv, pat, pos } = B.parts.bars; assert.ok(pat.every((v) => Math.abs(v - 1 - 0.12) < 0.03), 'bars an eighth as broad as their distance');
  for (let i = 0; i < uv.length / 2; i += 3) { const l = Math.hypot(pos[3 * i] - pos[3 * i + 3], pos[3 * i + 2] - pos[3 * i + 5]), u = Math.abs(uv[2 * i] - uv[2 * i + 2]); if (l > 1) assert.ok(Math.abs(u / l - 8) < 0.25, `${(u / l).toFixed(2)} bars to the metre`); }
});

test('Plateforme 10, the same fence: a post every two metres, a kerb under it that lies on the ground', () => {
  const posts = near.filter((P) => P.part === 'paint' && Math.abs(P[1] - P[4]) + Math.abs(P[1] - P[7]) > 1.2), at = new Set(posts.map((P) => `${Math.round(((P[0] + P[3] + P[6]) / 3) * 2)},${Math.round(((P[2] + P[5] + P[8]) / 3) * 2)}`)); assert.ok(at.size > 60, `${at.size} posts`);
  for (const [a, b, da, db] of SEEN) { const [x, z] = M(a + da * 0.02, b + db * 0.02), q = look(near.filter((P) => P.part === 'stone'), [x, 449, z], [0, -1, 0], 4), g = hf.getHeight(...M(a + da * 0.8, b + db * 0.8)); assert.ok(q && 449 - q.t - g > 0.02 && 449 - q.t - g < 0.2, `kerb at ${a}, ${b}: ${q && (449 - q.t - g).toFixed(2)} m over the ground`); }
});

test('Plateforme 10, the fence along the railway stops everybody, and nothing of it stands in the way before it', () => {
  for (const [a, b, da, db] of SEEN) { const [x, z] = M(a + da * 0.3, b + db * 0.3), y = hf.getHeight(x, z), [u, w] = M(a + da * 0.95, b + db * 0.95); assert.ok(world.collide(x, z, 0.4, y, {}).hit, `one rides through it at ${a}, ${b}`); if (a > -45 || a < -56) assert.notEqual(world.collide(u, w, 0.4, hf.getHeight(u, w), {}).id, 'railside', `stopped before it at ${a}, ${b}`); }
});

test('Plateforme 10: no wire mesh of the railway behind the real fence or in place of it', () => {
  const { fences } = JSON.parse(gunzipSync(readFileSync(new URL('../public/data/rail/rail.json.gz', import.meta.url)))), left = fences.map(([x0, z0, , x1, z1]) => { const x = (x0 + x1) / 2 + 744.5, z = (z0 + z1) / 2 + 437.5; return [x * C + z * S, z * C - x * S]; }).filter(([a, b]) => a > -145 && a < 1 && b > -14 && b < 1);
  assert.deepEqual(left.map((p) => p.map((v) => v.toFixed(1)).join(', ')), []); assert.ok(fences.length > 700, 'all the others are still there');
});

test('Plateforme 10, the fence along the railway: light, no face turned over, none that flicker', () => {
  const far = all('far'); assert.ok(near.length > 300 && near.length < 1700 && far.length > 5 && far.length < 90, `${near.length} and ${far.length} triangles`); assert.ok(far.every((P) => P.part === 'stone'), 'from far off only its kerb');
  for (const lod of ['near', 'far']) { const B = new Builder(); buildRailside?.(B, { lod }); for (const [k, { pos: position, nrm: normal }] of Object.entries(B.parts)) assert.match(turned({ position, normal }), /^0 of /, `${lod}: ${k}`); const P = Object.fromEntries(Object.entries(B.parts).filter(([k, p]) => p.pos.length && k !== 'bars').map(([k, p]) => [k, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }])); assert.deepEqual(flicker(P, { ground: 446.9 }).map((e) => `${e.area.toFixed(3)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 4), [], lod); }
});

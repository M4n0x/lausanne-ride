// Plateforme 10, north side of the museums' square (w30): the wall of smooth concrete under the avenue with its seven arches, the opening into the hill, the broad stairs up to the street with the
// front under them (doors, letter boxes, lift), the lift tower, and east of them the old rubble wall of the goods yard with fourteen glazed arches and two low houses on it.
// Two models draw all of it (src/world/hero-palud/arcades.js, numbers: arcades-plan.js); a rough wall under ivy without any opening stood there, and a stair of 2.9 m.
// Heights and faces: laser survey of April 2025, medians. Doors, frames, railings: free photographs of 2022 to 2026 whose cameras were fitted to the laser; number of the old arches: site plan of the museums.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseProps } from '../src/world/props/format.js';
import { across } from '../src/world/stairs/mesh.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { triangles, look } from './rays.js';
import { turned } from './turned.js';
import { flicker } from './flicker.js';
import { rider } from './riding.js';
import { buildChunkArrays, CELLS } from '../src/world/terrain/geometry.js';
import { hiddenParts } from '../src/world/hero-palud/index.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { inRing } from '../src/world/buildings/hide.js';
import { lowsPlants } from '../src/world/hero-palud/arcades-plan.js';

const file = (f) => readFileSync(new URL(`../public/data/${f}`, import.meta.url)), json = (f) => JSON.parse(f.endsWith('.gz') ? gunzipSync(file(f)) : file(f));
const { buildArcades, buildVaults } = await import('../src/world/hero-palud/arcades.js').catch(() => ({}));   // (no model: nothing stands there, every test says what is missing)
const PARTS = [['arcades', buildArcades], ['vaults', buildVaults]], made = Object.fromEntries(PARTS.map(([k, build]) => [k, Object.fromEntries(['near', 'far'].map((lod) => { const B = new Builder(); build?.(B, { lod }); return [lod, B]; }))]));
const all = (k, lod) => triangles(PARTS.find(([n]) => n === k)[1] && { build: PARTS.find(([n]) => n === k)[1] }, lod);
const open = (L) => L.filter((P) => P.part !== 'bars' && P.part !== 'pane');            // (one looks between the bars)
const near = open(all('arcades', 'near')), far = all('arcades', 'far'), old = open(all('vaults', 'near')), oldFar = all('vaults', 'far'), bars = all('arcades', 'near').filter((P) => P.part === 'bars'), { world, heightfield: hf } = await loadWorld();

// Axes: [along, out of the wall, height]. W the wall with the seven arches, from its west end. U: u up the stairs, v to the south. R the front under the stairs, from its foot. V the old wall: it bends out a little after its sixth arch.
const frame = ([ox, oz], [tx, tz], bend = () => 0) => (s, d, y) => { const e = d + bend(s); return [ox + s * tx - e * tz, y, oz + s * tz + e * tx]; };
const W = frame([-744.17, -512.04], [0.7623, 0.6472]), U = frame([-706.44, -477.28], [0.9426, 0.3338]), R = frame([-706.44, -477.28], [0.9203, 0.3912]), V = frame([-681.3, -466.8], [0.93094, 0.36516], (s) => Math.max(0, 0.0093 * (s - 33.7)));
/** What somebody meets who looks from one place to another: metres on the way, material, colour. */
const see = (p, q, L = near) => { const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), h = look(L, p, d.map((v) => v / l), l); return { t: h ? h.t : Infinity, part: h?.part, col: h?.col ?? [0, 0, 0], tone: h?.tone ?? [0, 0, 0] }; };
/** How far out of the wall the first thing lies that somebody meets who walks towards it at right angles, `from` metres before it. */
const out = (F, s, y, L = near, from = 6, to = -8) => from - see(F(s, from, y), F(s, to, y), L).t, seen = (F, s, y, L = near, from = 6, to = -8) => see(F(s, from, y), F(s, to, y), L);
const under = (p, L = near, reach = 14) => { const h = look(L, p, [0, -1, 0], reach); return h ? { y: p[1] - h.t, col: h.col, tone: h.tone } : { y: -Infinity, col: [0, 0, 0], tone: [0, 0, 0] }; };
const fits = (rows, tol, what) => assert.deepEqual(rows.filter(([, got, want]) => !(Math.abs(got - want) <= tol)).map(([at, got, want]) => `${at}: ${Number(got).toFixed(2)}, not ${want.toFixed(2)}`), [], what);
const light = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, red = (c) => c[0] > 4 * c[1] && c[0] > 4 * c[2], range = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + ((b - a) * i) / Math.round((b - a) / by)), at2 = ([x, , z]) => [x, z];

// the stairs: where each flight begins, the level at its foot; nine steps of 0.311 x 0.166 m each
const KNOT = [0.35, 4.295, 8.24, 12.185, 16.13], FOOT = [447.17, 448.664, 450.158, 451.652, 453.146], RUN = 2.8 / 9, RISE = 1.494 / 9, HEAD = 454.64;
/** Height of the line through the middle of the treads. */
const line = (u) => { let y = FOOT[0]; for (let i = 0; i < 5; i++) y = u > KNOT[i] ? FOOT[i] + Math.min(1, (u - KNOT[i]) / 2.8) * 1.494 : y; return y; }, south = (u) => 0.0617 * u;

test('Plateforme 10, stairs to the avenue: forty-five steps in five flights over the whole width between wall and front, four landings, the strip beside the last flight and the place at their head', () => {
  const off = []; for (let f = 0; f < 5; f++) for (let k = 1; k < 9; k++) for (const v of f < 4 ? [-4.55, -3, -1.5, south(KNOT[f]) - 0.12] : [-4.55, -3, -1.3]) { const u = KNOT[f] + k * RUN, y = FOOT[f] + k * RISE, h = under(U(u, v, y + 1.1)).y; if (!(Math.abs(h - y) < 0.02)) off.push(`flight ${f + 1}, tread ${k} at ${v.toFixed(1)}: ${(h - y).toFixed(2)}`); }
  assert.deepEqual(off.slice(0, 8), [], `${off.length} places of treads`);
  fits([1, 2, 3, 4].flatMap((i) => [-4.5, -2.5, -0.2].map((v) => [`landing ${i} at ${v}`, under(U(KNOT[i] - 0.57, v, FOOT[i] + 1)).y, FOOT[i]])), 0.02, 'landings');
  fits([[16.5, -0.8], [18, 0.6], [21, -0.4], [24, 1], [26, -0.8]].map(([u, v]) => [`strip (${u}, ${v})`, under(U(u, v, 454.1)).y, FOOT[4]]), 0.02, 'the strip');
  fits([[19.4, -4.4], [19.4, -1.4], [21.5, -3], [26.2, -2], [26.2, -4.4]].map(([u, v]) => [`head (${u}, ${v})`, under(U(u, v, 456)).y, HEAD]), 0.03, 'the place at the head');
  const tread = under(U(6, -2, 451)).tone; assert.ok(tread[0] / tread[2] > 1.25 && light(tread) > 0.22 && light(tread) < 0.42, `pale beige steps: ${tread.map((v) => v.toFixed(2))}`);
});

test('Plateforme 10, wall under the avenue: smooth grey concrete up to the pavement, bent beside the opening, with a level joint at 451.63 m', () => {
  fits([[1, 448], [3.2, 450.5], [8.9, 448], [14.1, 449], [19.6, 452.5], [25, 447.6], [30.5, 453.6], [35.7, 448.4], [41, 448], [43, 453]].map(([s, y]) => [`(${s}, ${y})`, out(W, s, y), 0]), 0.03, 'the part with the arches');
  fits([[-5.8, 453], [-3, 452.4], [2, 449.6], [5, 452], [9, 453.5], [14, 453.6], [17, 454.2]].map(([u, y]) => [`(${u}, ${y})`, out(U, u, y, near, 3.5) + 4.7, 0]), 0.03, 'the part along the stairs');
  for (const s of [1, 12, 22, 33, 42]) { const y = under(W(s, -0.2, 456)).y; assert.ok(y > 454.28 && y < 454.45, `its top at ${s}: ${y.toFixed(2)}`); }
  for (const [u, want] of [[-4, 454.4], [5, 454.5], [12, 454.6], [17, 454.65]]) { const y = under(U(u, -4.92, 456)).y; assert.ok(Math.abs(y - want) < 0.08, `its top at u ${u}: ${y.toFixed(2)}`); }
  for (const [F, s, d] of [[W, 9, 0], [W, 30, 0], [U, 6, -4.7]]) { const [j, a] = [451.63, 451.9].map((y) => light(seen(F, s, y, near, d + 4, d - 1).tone)); assert.ok(j < 0.8 * a, `no joint at ${s}: ${j.toFixed(3)} beside ${a.toFixed(3)}`); }
  const c = seen(W, 14.1, 449).tone; assert.ok(light(c) > 0.36 && light(c) < 0.47 && c[0] / c[2] < 1.2 && c[0] / c[2] > 0.95, `concrete: ${c.map((v) => v.toFixed(2))}`);
});

const RIGHT = [0, 1, 2, 3, 4, 5, 6].map((k) => 7.91 + 5.392 * k), MID = RIGHT.map((s) => s - 1.825);
test('Plateforme 10, seven arches 5.39 m apart and 3.65 m wide, round, their crown at 451.19 m, fronts and dark metal 0.8 m back', () => {
  const off = []; for (const [k, m] of MID.entries()) for (const a of range(k ? 0 : 1.6, 3.14, 0.262)) for (const [r, inside] of [[1.825 - 0.07, true], [1.825 + 0.07, false]]) { const s = m + r * Math.cos(a), y = 449.37 + r * Math.sin(a), d = out(W, s, y); if (k || y > 450.4) if (inside ? !(d < -0.3) : !(Math.abs(d) < 0.03)) off.push(`arch ${k + 1} at ${(a * 57.3).toFixed(0)} degrees, ${inside ? 'inside' : 'outside'}: ${d.toFixed(2)}`); }
  assert.deepEqual(off.slice(0, 8), [], `${off.length} places round the arches`);
  for (const [k, m] of MID.entries()) if (k) {
    for (const e of [-1.76, 1.76]) for (const y of [447.6, 448.9]) { assert.ok(out(W, m + e, y) < -0.3, `arch ${k + 1}: its jamb stands too far in at ${e}`); assert.ok(Math.abs(out(W, m + 1.9 * Math.sign(e), y)) < 0.03, `arch ${k + 1}: wall missing beside it`); }
    const d = out(W, m + 0.2, 450.2); assert.ok(d > -0.95 && d < -0.7, `arch ${k + 1}: metal over the doors at ${d.toFixed(2)}`); const c = light(seen(W, m + 0.2, 450.2).tone); assert.ok(c < 0.09 && c > 0.02, `arch ${k + 1}: dark metal over the doors: ${c.toFixed(3)}`);
    const beam = range(449.2, 449.6, 0.02).filter((y) => out(W, m - 1.2, y) > -0.74 && out(W, m - 1.2, y) < -0.4); assert.ok(beam.length >= 6, `arch ${k + 1}: no beam over the doors`);
  }
});

test('Plateforme 10, seven arches: red doors in the second and third, dark glass in the fourth and fifth, pale green in the last two', () => {
  const c = (k, e, y = 448.4) => seen(W, MID[k - 1] + e, y).tone;
  for (const [k, at] of [[2, [-0.3, 0, 0.3, 0.86]], [3, [-0.72, -0.1, 0.2, 0.5]]]) for (const e of at) assert.ok(red(c(k, e)), `arch ${k} at ${e}: ${c(k, e).map((v) => v.toFixed(2))}`);
  for (const [k, at] of [[2, [-1.1, 1.3]], [3, [-1.15, 1.2]]]) for (const e of at) { const t = c(k, e), low = c(k, e, 447.5); assert.ok(t[2] > 1.2 * t[0] && t[1] > 1.2 * t[0] && light(t) > 0.1 && light(t) < 0.25, `arch ${k}: teal pane at ${e}: ${t.map((v) => v.toFixed(2))}`); assert.ok(light(low) < 0.08, `arch ${k}: a dark foot under the pane at ${e}`); }
  for (const k of [4, 5]) for (const e of [-1.2, 0]) assert.ok(light(c(k, e)) < 0.08 && !red(c(k, e)), `arch ${k} at ${e} is dark`);
  for (const k of [6, 7]) for (const e of [-1.3, -0.1, 1.4]) { const t = c(k, e); assert.ok(t[1] > t[0] && light(t) > 0.25, `arch ${k} at ${e}: pale green, not ${t.map((v) => v.toFixed(2))}`); }
  for (const k of [2, 3, 4, 5, 6, 7]) { let posts = 0, was = false; for (let e = -1.7; e < 1.7; e += 0.02) { const on = out(W, MID[k - 1] + e, 448.7) > -0.77; if (on && !was) posts++; was = on; } assert.ok(posts >= 2 && posts <= 5, `arch ${k}: ${posts} posts`); }
});

test('Plateforme 10, first arch: a red porch stands out of it by 1.7 m, one side askew, 3 m high, an opening in its front', () => {
  fits([[5, 448.5], [5.8, 449.9], [7.6, 448.5], [6.7, 449.9]].map(([s, y]) => [`front at (${s}, ${y})`, out(W, s, y), 1.7]), 0.06, 'its front'); fits([[3.9, 0.68], [4.2, 1.16]].map(([s, d]) => [`side at ${s}`, out(W, s, 448.5), d]), 0.12, 'its side');
  fits([[5, 1.2], [7.6, 0.6], [6.5, 1]].map(([s, d]) => [`top at (${s}, ${d})`, under(W(s, d, 452)).y, 450.15]), 0.05, 'its top'); for (const s of [6.4, 6.9]) assert.ok(out(W, s, 448.6) < 0.9 && !red(seen(W, s, 448.6).tone), `the opening at ${s}`);
  for (const p of [W(5, 6, 448.5), W(7.6, 6, 448.5)]) { const t = see(p, [p[0] + 0.6472 * 8, p[1], p[2] - 0.7623 * 8]).tone; assert.ok(red(t) && t[0] > 0.2 && t[0] < 0.6, `red: ${t.map((v) => v.toFixed(2))}`); }
});

test('Plateforme 10, opening into the hill beside the foot of the stairs: 6.4 m wide, 4.4 m high, dark inside, a railing across', () => {
  const deep = (u, y) => -4.7 - (3.5 - see(U(u, 3.5, y), U(u, -14, y)).t);
  for (const [u, y] of [[-5.6, 448.6], [-3, 449], [-1, 450.8], [0, 451.3]]) assert.ok(deep(u, y) > 3, `at (${u}, ${y}) only ${deep(u, y).toFixed(2)} m deep`); for (const [u, y] of [[-3, 451.8], [0.2, 451.8], [0.6, 449.5], [-6.2, 451.8]]) assert.ok(Math.abs(deep(u, y)) < 0.03, `wall at (${u}, ${y}): ${deep(u, y).toFixed(2)}`);
  for (const u of [-4, -2, -0.5]) { const m = see(U(u, 3.5, 449.4), U(u, -14, 449.4)); assert.ok(light(m.tone) < 0.12, `dark inside at ${u}: ${light(m.tone).toFixed(2)}`); }
  for (const u of [-5, -3, -2]) { const f = under(U(u, -6, 449)); assert.ok(Math.abs(f.y - 447.2) < 0.06, `its floor at ${u}: ${f.y.toFixed(2)}`); }
  assert.deepEqual(range(-5.8, 0.2, 0.4).filter((u) => !world.collide(...at2(U(u, -4.75, 0)), 0.3, 447.2, {}).hit).map((u) => u.toFixed(1)), [], 'the railing stops people');
});

test('Plateforme 10, front under the stairs: concrete that climbs with the steps; grey louvred doors, letter boxes, a black recess with the lift', () => {
  fits([[3, 447.8], [6, 448.4], [8.8, 449.2], [12, 450.5], [15.5, 451.5], [20, 449.5], [22.4, 452], [25.2, 449.6], [26.4, 451]].map(([s, y]) => [`(${s}, ${y})`, out(R, s, y), 0]), 0.03, 'its face');
  for (const s of [1.5, 3.4, 6, 10, 13.5]) { const u = s * Math.cos(0.0616), y = line(u); assert.ok(Math.abs(out(R, s, y - 0.32)) < 0.03, `front missing at ${s}`); assert.ok(out(R, s, y + 0.35) < -1, `something over the steps at ${s}: ${out(R, s, y + 0.35).toFixed(2)}`); } for (const s of [18, 22, 26]) { assert.ok(Math.abs(out(R, s, 452.85)) < 0.03, `front missing at ${s}`); assert.ok(out(R, s, 453.3) < -0.9, `something over the strip at ${s}`); }
  const tone = (s, y) => light(seen(R, s, y).tone); for (const s of [9.8, 11, 13, 15, 16.2, 18.5]) for (const y of [447.5, 448.8]) assert.ok(tone(s, y) < 0.2 && tone(s, y) > 0.06, `louvres at (${s}, ${y}): ${tone(s, y).toFixed(2)}`); for (const [s, y] of [[9.3, 448.4], [19.3, 448.8], [14, 449.35]]) assert.ok(tone(s, y) > 0.3, `concrete round the louvres at (${s}, ${y})`);
  fits([20, 20.8, 21.5].map((s) => [`letter boxes at ${s}`, out(R, s, 448), 0.47]), 0.06, 'the boxes stand out'); assert.ok(out(R, 20.6, 447.4) < 0.1, 'open under them'); assert.ok(Math.abs(out(R, 21.6, 447.4) - 0.47) < 0.06, 'the block beside them reaches the ground'); assert.ok(Math.abs(under(R(20.6, 0.25, 449)).y - 448.5) < 0.04, 'their top');
  for (const [s, y] of [[23.5, 448], [24.4, 449]]) assert.ok(tone(s, y) < 0.02 && out(R, s, y) < -0.2, `black recess at (${s}, ${y}): ${tone(s, y).toFixed(3)}, ${out(R, s, y).toFixed(2)}`); for (const [s, y] of [[23.1, 448], [24.85, 448], [24, 449.4]]) assert.ok(Math.abs(out(R, s, y)) < 0.03 && tone(s, y) > 0.3, `concrete round it at (${s}, ${y})`);
  const roof = under(R(22, 0.2, 451)).y; assert.ok(roof > 449.8 && roof < 450.5, `canopy over the boxes and the lift: ${roof.toFixed(2)}`);
});

test('Plateforme 10, lift tower on the place at the head: 2.8 by 3.4 m, 4 m over the street, a lower head on the side of the street', () => {
  const side = (p, q) => { const a = see(p, q).t, L = Math.hypot(q[0] - p[0], q[2] - p[2]); return a / L; };
  for (const y of [455.2, 456.4, 458.4]) { fits([[`west at ${y}`, 19 + side(U(19, -3, y), U(29, -3, y)) * 10, 22.4], [`east at ${y}`, 29 - side(U(29, -3, y), U(19, -3, y)) * 10, 25.24], [`south at ${y}`, 2 - side(U(23.8, 2, y), U(23.8, -10, y)) * 12, -1.5]], 0.04, 'its sides'); }
  fits([['north, high', -10 + side(U(23.8, -10, 458), U(23.8, 2, 458)) * 12, -4.9], ['north, low', -10 + side(U(23.8, -10, 456.6), U(23.8, 2, 456.6)) * 12, -5.6]], 0.05, 'the side of the street');
  fits([['parapet', under(U(22.5, -3, 460)).y, 458.7], ['roof', under(U(23.8, -3.2, 460)).y, 458.33], ['lower head', under(U(23.8, -5.3, 460)).y, 456.9]], 0.05, 'heights');
});

/** The sheets of bars along a line: [{ s0, s1, y0, y1, n bars, share }], y0 and y1 at s0. */
test('Plateforme 10, railings of flat upright bars 12 cm apart: on the wall along the avenue, up the front of the stairs, along the strip and round the place at their head', () => {
  const p = made.arcades.near.parts.bars, sheet = (F, s, d, y) => see(F(s, d + 0.8, y), F(s, d - 0.8, y), bars).t - 0.8, top = (F, s, d) => { let best = -Infinity; for (let y = 446; y < 457; y += 0.02) if (Math.abs(sheet(F, s, d, y)) < 0.25) best = y; return best; };
  assert.ok(p?.pos.length, 'no bars'); let L = 0, n = 0; for (let i = 0; i < p.pos.length / 9; i += 2) { const q = 9 * i, xs = [0, 1, 2].map((k) => p.uv[6 * i + 2 * k]), P = [0, 1, 2].map((k) => p.pos.slice(q + 3 * k, q + 3 * k + 3)); const a = xs.indexOf(Math.min(...xs)), b = xs.indexOf(Math.max(...xs)); L += Math.hypot(P[a][0] - P[b][0], P[a][2] - P[b][2]); n += xs[b] - xs[a]; assert.ok(p.pat[3 * i] > 1.05 && p.pat[3 * i] < 1.3, `bars of ${p.pat[3 * i]}`); }
  assert.ok(L > 105 && L < 150, `${L.toFixed(0)} m of railings`); assert.ok(L / n > 0.11 && L / n < 0.13, `a bar every ${(L / n).toFixed(3)} m`);
  for (const s of [1, 10, 25, 42]) assert.ok(Math.abs(top(W, s, -0.1) - 455.45) < 0.07, `on the wall at ${s}: up to ${top(W, s, -0.1).toFixed(2)}`); for (const u of [-5, 3, 12, 18]) { const y = top(U, u, -4.8); assert.ok(y > 455.4 && y < 455.85, `on the wall over the stairs at ${u}: up to ${y.toFixed(2)}`); }
  for (const s of [2, 5, 7.6, 11, 14]) { const y = top(R, s, 0.02), want = line(s * Math.cos(0.0616)) + 0.97; assert.ok(Math.abs(y - want) < 0.08, `beside the steps at ${s}: up to ${y.toFixed(2)}, not ${want.toFixed(2)}`); } for (const s of [17, 21, 26]) assert.ok(Math.abs(top(R, s, 0.02) - 454.11) < 0.06, `along the strip at ${s}: ${top(R, s, 0.02).toFixed(2)}`);
  for (const u of [19.6, 21.6, 26]) { const y = top(U, u, -1.12); assert.ok(Math.abs(y - 455.75) < 0.08, `before the lift tower at ${u}: ${y.toFixed(2)}`); }
  // the handrail along the wall
  for (const u of [1.8, 3.7, 6, 9.6, 14, 17.5]) { let rail = -1; for (let y = line(u) + 0.6; y < line(u) + 1.2; y += 0.01) if (see(U(u, -3.8, y), U(u, -4.68, y)).t < 0.88) rail = y; assert.ok(Math.abs(rail - line(u) - 0.88) < 0.06, `handrail at ${u}: ${(rail - line(u)).toFixed(2)} over the steps`); }
});

const EAST = Array.from({ length: 14 }, (_, k) => 6.6 + 5.3 * k), face = (y) => 0.2925 - 0.064 * (y - 450);
/** Half the width of an old arch at a height: jambs up to 449.36 m, over them part of a circle with its crown at 450.95 m. */
const half = (y) => (y < 449.36 ? 2.075 : Math.sqrt(Math.max(0, 2.149 ** 2 - (y - 448.801) ** 2)));
test('Plateforme 10, old wall of the goods yard: fourteen arches 5.3 m apart and 4.15 m wide in a rubble wall that leans back', () => {
  const off = []; for (const [k, e] of EAST.entries()) for (const y of [447.4, 448.3, 449.2, 449.9, 450.5]) for (const side of [-1, 1]) for (const [r, inside] of [[half(y) - 0.12, true], [half(y) + 0.14, false]]) { const s = e - 2.075 + side * r, d = out(V, s, y, old, 3, -1); if (inside ? !(d < 0.13 && d > -0.13) : !(Math.abs(d - face(y)) < 0.09)) off.push(`arch ${k + 1}, ${inside ? 'inside' : 'outside'} at (${s.toFixed(1)}, ${y}): ${d.toFixed(2)}`); }
  assert.deepEqual(off.slice(0, 8), [], `${off.length} places round the arches`);
  for (const [k, e] of EAST.entries()) { assert.ok(out(V, e - 2.075, 450.8, old, 3, -1) < 0.13, `arch ${k + 1} is too low`); assert.ok(out(V, e - 2.075, 451.1, old, 3, -1) > face(451.1) - 0.05, `arch ${k + 1} is too high`); }
  for (const s of [0.4, 17.9, 39, 60, 77]) fits([447.4, 448.4, 451.4, 452.7].map((y) => [`face at (${s}, ${y})`, out(V, s, y, old, 3, -1), face(y)]), 0.07, 'the wall leans back');
  for (const s of [4, 20, 36, 52, 70]) { const lip = Math.max(...range(452.08, 452.26, 0.03).map((y) => out(V, s, y, old, 3, -1))); assert.ok(lip > face(452.2) + 0.07 && lip < face(452.2) + 0.22, `ledge at ${s}: ${(lip - face(452.2)).toFixed(2)}`); }
  fits([10, 30, 50, 70].map((s) => [`pipe under the ledge at ${s}`, out(V, s, 451.58, old, 3, -1) - face(451.58), 0.1]), 0.04, 'a pipe along the wall');
  fits([[3, 453.05], [20, 453.3], [35, 453.1], [47, 452.75], [62, 453.4]].map(([s, y]) => [`at ${s}`, under(V(s, -0.02, 455), old).y, y]), 0.12, 'its top');
  const stone = EAST.map((s) => seen(V, s + 0.55, 447.9, old, 3, -1).tone), mean = [0, 1, 2].map((k) => stone.reduce((t, c) => t + c[k], 0) / stone.length); assert.ok(light(mean) > 0.18 && light(mean) < 0.34 && mean[0] / mean[2] > 1.15 && mean[0] / mean[2] < 1.6, `brown-grey rubble: ${mean.map((v) => v.toFixed(2))}`);
});

test('Plateforme 10, old arches: glazed fronts in steel frames, two posts at the thirds, a door between them under a beam; dressed blocks at the springing', () => {
  for (const [k, e] of EAST.entries()) {
    const m = e - 2.075, at = (x, y) => seen(V, m + x, y, old, 3, -1); for (const [x, y] of [[-1.3, 448.3], [0, 448.2], [1.3, 448.3], [0, 450], [-1.1, 449.8], [1.1, 449.8]]) assert.equal(at(x, y).part, 'glass', `arch ${k + 1} at (${x}, ${y})`);
    for (const x of [-0.67, 0.67]) for (const y of [447.9, 450]) assert.ok(range(-0.06, 0.06, 0.02).some((v) => at(x + v, y).part === 'paint'), `arch ${k + 1}: no post at ${x}, ${y}`); for (const x of [-0.3, 0.3]) assert.equal(at(x, 449.24).part, 'paint', `arch ${k + 1}: no beam over the door`);
    const b = [449.0, 449.25].map((y) => out(V, e + 0.3, y, old, 3, -1)); assert.ok(b.every((d) => d > face(449.1) + 0.015 && d < face(449.1) + 0.12), `arch ${k + 1}: no block beside it: ${b.map((d) => (d - face(449.1)).toFixed(2))}`);
  }
});

// Laser of 2025: edges and level of the two roofs, floor and beam of the court; aerial of 2023: the broad edge round each roof terrace, the wall that divides the court; photograph of March 2025, taken from the
// east along the wall: openings (half a metre more or less), colours.
test('Plateforme 10, two low houses on the old wall over its last arches: grey-green render, flat roofs at 457.5 m with a pale edge, glazed from the wall to the lintel, an open court between them', () => {
  const S = frame([-681.3, -466.8], [0.93094, 0.36516]), top = (s, d, L = old) => under(S(s, d, 460), L).y, at = (s, y, L = old) => seen(S, s, y, L, 6, -5);
  fits([[56, 0.2], [58.6, 0], [61.7, -2], [55.7, -3.5], [66.5, -2], [70, 0.2], [73.8, -2.5], [58.5, -2.8], [68, -4.6]].map(([s, d]) => [`(${s}, ${d})`, top(s, d), 457.5]), 0.08, 'roofs');
  for (const [a, b] of [[55.2, 62.18], [66.02, 74.19]]) assert.deepEqual([a - 0.12, a + 0.12, b - 0.12, b + 0.12].map((s) => top(s, 0) > 457.3), [false, true, true, false], `a roof from ${a} to ${b}`);
  fits([[55.6, 0.42], [58, 0.42], [62, 0.42], [66.2, 0.45], [70, 0.45], [71.9, 0.45]].map(([s, d]) => [`edge at ${s}`, out(S, s, 457.35, old, 6, -5), d]), 0.05, 'edge of the roofs'); for (const s of [58, 70]) { const r = light(at(s, 457.35).tone) / light(at(s, 456.75).tone); assert.ok(r > 1.3 && r < 1.8, `the edge is of grey metal, a little lighter than the render (photo of April 2026, west side: 1.4 times): ${r.toFixed(2)}`); }
  const glazed = [57.3, 58.6, 60.4, 61.5, 67.2, 68.4, 69.9, 70.9]; assert.deepEqual(glazed.map((s) => at(s, 455.1).part), glazed.map(() => 'glass'), 'glazed from pier to pier'); for (const s of glazed) assert.ok(out(S, s, 455.1, old, 6, -5) < out(S, s, 456.75, old, 6, -5) - 0.3, `the panes at ${s} lie behind the lintel`);
  const walls = [[56.1, 455], [58, 456.7], [61, 456.7], [68, 456.7], [72.6, 455], [73.5, 454.2], [73.5, 456.8]].map(([s, y]) => at(s, y)); assert.deepEqual(walls.map((h) => h.part), walls.map(() => 'stone')); for (const { tone: c } of walls) assert.ok(light(c) > 0.09 && light(c) < 0.2 && c[1] >= c[0] && c[0] > c[2], `render: ${c.map((v) => v.toFixed(2))}`);
  fits([[63, -1.4], [65.2, -1.4], [63, -4], [65.2, -4]].map(([s, d]) => [`court (${s}, ${d})`, under(S(s, d, 456), old).y, 453.2]), 0.06, 'floor of the court'); fits([['the wall that divides it', see(S(62.6, -1.2, 454.4), S(65.8, -1.2, 454.4), old).t, 1.45], ['the beam before the glass roof', out(S, 63, 456.9, old, 2, -5), -2.55]], 0.1, 'court');
  // the rear half of the court lies under glass (the laser sees roof and floor), half of that under a cream awning; behind it the wall of the large house goes on down to the floor
  const glass = all('vaults', 'near').filter((T) => T.part === 'pane'); fits([[63, -4], [65.2, -4.6]].map(([s, d]) => [`(${s}, ${d})`, under(S(s, d, 458), glass).y, 456.97]), 0.06, 'glass roof'); assert.ok(Math.abs(under(S(65.2, -3.2, 458), old).y - 457) < 0.08, 'awning'); { const both = [...old, ...open(triangles(KNOWN.ruchonnet15, 'near'))], wall = (s) => (s < 60.16 ? -5.546 - 0.0098 * (s - 55.08) : -5.651 + 0.0059 * (s - 60.16)); fits([[63, 454], [65, 456.5], [63, 457.4], [59.5, 457.65], [57, 457.65], [70, 457.65]].map(([s, y]) => [`(${s}, ${y})`, out(S, s, y, both, -3, -7), wall(s)]), 0.13, 'the wall of the large house behind terraces and court'); fits([57, 59.5, 63, 65, 70, 73.3].map((s) => { const court = s > 62 && s < 66; return [`(${s})`, under(S(s, wall(s) + 0.12, 458.2), court ? glass : both).y, court ? 456.97 : 457.48]; }), 0.12, 'roofs and glass reach up to it'); } assert.ok(top(63, 0.1) < 453.5 && top(63, 0.1) > 453.3, 'the old wall is its parapet');
  fits([['railing', out(S, 69, 458.1, old, 3, -5), -0.6]], 0.08, 'on the eastern roof'); fits([[56, 0.2], [61.7, -2], [70, 0.2]].map(([s, d]) => [`(${s}, ${d})`, top(s, d, oldFar), 457.5]), 0.15, 'from far off'); assert.ok(light(at(59, 455, oldFar).tone) < 0.05, 'dark panes from far off');
  for (const p of lowsPlants()) for (const [x, z, y] of [[p.x0, p.z0, p.base[0]], [p.x1, p.z1, p.base[1]]]) assert.ok(Math.abs(under([x, 460, z], old).y - y - 0.02) < 0.05, `a shrub at ${x.toFixed(1)}, ${z.toFixed(1)} stands on a roof`);
  // the surveyed block, which had its walls there down to the square in front of the arches, is hidden as far as they reach; what stood behind them goes too, for the large house has a model of its own (known.js): nothing is left between the two, nothing goes beside them
  const { block } = json('hero-palud/palud.json').vaults ?? {}, rings = hiddenParts(json('hero-palud/palud.json')).filter((r) => r.id === block && block != null).map((r) => r.ring), gone = ([s, d]) => { const [x, , z] = S(s, d, 0); return rings.some((r) => inRing(x, z, r)); };
  assert.deepEqual([[55.3, -3], [58.6, 0.45], [62.05, -1.2], [64, -2.3], [66.3, -1], [70, -2], [73.3, -3], [57.9, -5.5], [64, -4.2], ...range(55.5, 73.5, 1.5).flatMap((s) => [-4.7, -5, -5.3, -5.7, -6.2, -8].map((d) => [s, d]))].filter((p) => !gone(p)), [], 'hidden'); assert.deepEqual([[53, -3], [77, -3]].filter(gone), [], 'beside them nothing goes');
});

// Two photographs with solved cameras: December 2019 (posts and top of the parapet, the pipe, the creeper over half of the wall), April 2026 (by then it covers nearly all of it; no open parasol on either roof, a closed one on the eastern).
test('Plateforme 10, western low house: a parapet of grey cloth between thin posts round its roof terrace, a creeper on its west wall, a white rainwater pipe at the corner', () => {
  const S = frame([-681.3, -466.8], [0.93094, 0.36516]), L = all('vaults', 'near'), west = (c, y) => { const h = see(S(52, c, y), S(60, c, y), L); return { ...h, s: 52 + h.t }; }, front = (s, y) => seen(S, s, y, L, 3, -5), tint = (c) => c[2] > 1.15 * c[0] && c[2] < 1.6 * c[0], grey = (c) => light(c) > 0.075 && light(c) < 0.12 && tint(c), pale = (c) => light(c) > 0.14 && light(c) < 0.21 && tint(c);   // blue-grey mesh: against the yellow wall 0.37 from the west, seen at an angle, on the side to the square, 1.8 times as light (April 2026)
  for (const y of [457.7, 458.1, 458.4]) { for (const c of [-1.4, -2.6, -3.7, -4.8]) { const h = west(c, y); assert.ok(Math.abs(h.s - 56.25) < 0.04 && grey(h.tone), `cloth to the west at ${c}, ${y}: ${h.part} at ${h.s.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`); } for (const s of [56.8, 58, 59.2, 60.3, 61.4]) { const h = front(s, y); assert.ok(Math.abs(3 - h.t + 0.9) < 0.04 && pale(h.tone), `cloth to the square at ${s}, ${y}: ${h.part} at ${(3 - h.t).toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`); } }
  assert.ok(west(-2.6, 458.6).s > 57 && 3 - front(59.2, 458.6).t < -1.2, 'it is too high'); for (const c of [-2.02, -3.15, -4.28]) { const h = west(c, 458); assert.ok(h.s < 56.24 && light(h.tone) < 0.065, `post at ${c}: ${h.s.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`); } for (const s of [57.42, 58.6, 59.76, 60.9]) { const h = front(s, 458); assert.ok(3 - h.t > -0.89 && light(h.tone) < 0.065, `post at ${s}: ${(3 - h.t).toFixed(2)}`); }
  for (const c of [-0.9, -2, -3, -4]) for (const y of [453.2, 454.5, 456, 456.8]) { const h = west(c, y); assert.ok(h.part === 'leaves' && h.s > 55.1 && h.s < 55.54 && h.tone[1] > h.tone[0] && h.tone[0] > 2 * h.tone[2], `creeper at ${c}, ${y}: ${h.part} at ${h.s.toFixed(2)}, ${h.tone.map((v) => v.toFixed(2))}`); }
  assert.equal(west(-5.1, 455).part, 'stone', 'the wall beside the annex is bare'); for (const y of [453, 455, 456.6]) { const h = west(-0.42, y); assert.ok(h.part === 'paint' && Math.min(...h.tone) > 0.3 && h.s > 55.38 && h.s < 55.54, `pipe at ${y}: ${h.part} at ${h.s.toFixed(2)}`); }
  // from far off the same: a green wall, over it the grey parapet
  { const far = (c, y) => { const h = see(S(52, c, y), S(60, c, y), oldFar); return { ...h, s: 52 + h.t }; }, g = far(-2.5, 455), p = far(-2.5, 458.1); assert.ok(g.s > 55.1 && g.s < 55.56 && g.tone[1] > g.tone[0] && g.tone[0] > 2 * g.tone[2], `far, creeper: ${g.tone.map((v) => v.toFixed(2))}`); assert.ok(Math.abs(p.s - 56.25) < 0.04 && grey(p.tone), `far, parapet: ${p.tone.map((v) => v.toFixed(2))}`); }
  // parasols: a closed one, lime green, behind the railing of the eastern roof
  const roofs = open(L); for (const [s, d] of [[69.1, -2.3], [68, -3], [70.4, -3.2], [58.8, -4.1], [58.2, -3.6]]) assert.ok(under(S(s, d, 462), roofs).y < 457.6, `an open parasol at ${s}, ${d}`); { const h = under(S(69.9, -0.98, 462), roofs), side = seen(S, 69.9, 459.4, L, 3, -3); assert.ok(Math.abs(h.y - 460.3) < 0.06, `closed parasol: ${h.y.toFixed(2)}`); assert.ok(side.tone[1] > 1.3 * side.tone[0] && side.tone[0] > 1.8 * side.tone[2] && Math.abs(3 - side.t + 0.98) < 0.25, `closed parasol: ${side.tone.map((v) => v.toFixed(2))}`); }
});

test('Plateforme 10: the ground lies up to the walls and nowhere before them, in the arches, on the stairs or on the strip', () => {
  // (the first two metres of the wall stand beside the lowest steps of the other stairs, west of it)
  const earth = groundOf(hf, [-746, -514], [-608, -436]), arc = [...near, ...earth], vau = [...old, ...earth], off = {}, bad = (where, at, m) => { (off[where] ??= []).push(`${at.map((v) => v.toFixed(1)).join('/')}: ${m.toFixed(2)}`); }, earthy = (p, q, L) => { const m = see(p, q, L); return m.part === 'ground' ? m.t : null; };
  assert.ok(earth.length > 500, 'the ground is there');
  for (const u of range(0.6, 26.4, 0.4)) for (const v of [-4.5, -3.5, -2.4, -1.4, ...(u < 15 ? [-0.6, south(u) - 0.15] : [-0.9, 0.3, south(u) - 0.15])]) { const t = earthy(U(u, v, 458.2), U(u, v, 446), arc); if (t) bad('over the stairs', [u, v], 458.2 - t); }
  for (const s of range(2.1, 43.3, 0.5)) for (let y = 447.35; y < 454.2; y += 0.5) { const t = earthy(W(s, 3, y), W(s, -0.7, y), arc); if (t) bad('before the wall with the arches', [s, y], 3 - t); }
  for (const u of range(-6.3, 18.6, 0.5)) for (let y = Math.max(447.35, line(u) + 0.15); y < 454.3; y += 0.5) { const t = earthy(U(u, -3.4, y), U(u, -7, y), arc); if (t) bad('before the wall along the stairs', [u, y], t); }
  for (const s of range(0.4, 26.6, 0.4)) for (let y = 447.3; y < Math.min(452.9, line(s) - 0.3); y += 0.4) { const t = earthy(R(s, 2.5, y), R(s, -0.3, y), arc); if (t) bad('before the front', [s, y], 2.5 - t); }
  for (const s of range(0.3, 77.2, 0.6)) for (let y = 447.3; y < 452.6; y += 0.45) { const t = earthy(V(s, 2.5, y), V(s, -0.4, y), vau); if (t) bad('before the old wall', [s, y], 2.5 - t); }
  // it reaches the foot of every wall: nobody looks into a slit under it
  for (const [F, s0, s1, d] of [[W, 2.1, 43, 0.12], [R, 2, 26.6, 0.12], [V, 0.5, 77, 0.62]]) for (const s of range(s0, s1, 0.9)) { const p = F(s, d, 449.6), h = look(earth, p, [0, -1, 0], 4); if (!h || Math.abs(449.6 - h.t - 447.05) > 0.22) bad('at the foot of the walls', [s], h ? 449.6 - h.t : NaN); }
  assert.deepEqual(Object.fromEntries(Object.entries(off).map(([k, L]) => [k, `${L.length} places, ${L.slice(0, 5).join(', ')}`])), {});
});

test('Plateforme 10: one rides up the stairs to the avenue, over the landing to the strip and down again; nobody rides through walls, railings or into the arches', () => {
  const ride = rider(world, { toLocal: (x, z) => { const X = x + 706.44, Z = z + 477.28; return [X * 0.9426 + Z * 0.3338, -X * 0.3338 + Z * 0.9426]; } }), P = (u, v, y) => { const [x, , z] = U(u, v, 0); return [x, z, y]; };
  const up = [P(-4, -1.8, 447.15), P(0.3, -2.9, 447.17), P(18.9, -2.9, HEAD), P(20.8, -4, HEAD), P(21, -7, 454.6)], strip = [P(-4, -1.6, 447.15), P(0.3, -2, 447.17), P(11.5, -2, FOOT[3]), P(15.6, -0.7, FOOT[4]), P(17, 0, FOOT[4]), P(25.5, 0.2, FOOT[4])];
  for (const [name, L] of [['up to the avenue', up], ['down from it', [...up].reverse()], ['to the end of the strip', strip]]) { const r = ride(L); assert.ok(r.ok, `${name}: ${r.why}`); }
  const stops = [...range(0.5, 43, 0.6).map((s) => [`wall with the arches at ${s.toFixed(1)}`, W(s, 0.1, 0), 447.13]), ...range(-0.2, 26.4, 0.7).map((s) => [`front at ${s.toFixed(1)}`, R(s, 0.05, 0), 447.05]).slice(2), ...range(1.5, 14.5, 0.8).map((s) => [`railing of the stairs at ${s.toFixed(1)}`, R(s, -0.1, 0), line(s)]), ...range(15.5, 26.3, 0.8).map((s) => [`railing of the strip at ${s.toFixed(1)}`, R(s, -0.1, 0), FOOT[4]]),
    ...range(19.2, 26.5, 0.7).map((u) => [`railing over the strip at ${u.toFixed(1)}`, U(u, -1.15, 0), HEAD]), ...range(1, 18.2, 0.8).map((u) => [`wall along the stairs at ${u.toFixed(1)}`, U(u, -4.65, 0), line(u)]), ...range(1, 42.5, 0.8).map((s) => [`railing of the avenue at ${s.toFixed(1)}`, W(s, -0.1, 0), 454.33]), ...range(-5, 18.2, 0.8).map((u) => [`railing over the stairs at ${u.toFixed(1)}`, U(u, -4.8, 0), 454.5]),
    ...range(0.3, 77, 0.6).map((s) => [`old wall at ${s.toFixed(1)}`, V(s, 0.35, 0), 447.05]), ['lift tower', U(22.3, -3, 0), HEAD], ['letter boxes', R(20.6, 0.5, 0), 447.05], ['red porch', W(6, 1.75, 0), 447.13], ['beside the steps, over the strip', U(17.4, -1.12, 0), FOOT[4]]];
  assert.deepEqual(stops.filter(([, p, y]) => !world.collide(...at2(p), 0.25, y, {}).hit).map(([n]) => n), []);
  const free = [...KNOT.slice(1).map((k, i) => [U(k - 0.5, -2.9, 0), FOOT[i + 1]]), [U(2, -4.1, 0), line(2)], [U(2, -0.6, 0), line(2)], [U(20.5, -3, 0), HEAD], [U(26, -3.2, 0), HEAD], [R(12, 1, 0), 447.05], [R(5, 1, 0), 447.05], [W(20, 0.6, 0), 447.13], [V(30, 1, 0), 447.05]];
  assert.deepEqual(free.filter(([p, y]) => world.collide(...at2(p), 0.25, y, {}).hit).map(([p, y]) => `${at2(p).map((v) => v.toFixed(1))} at ${y}: ${world.collide(...at2(p), 0.25, y, {}).id}`), [], 'free places');
  for (const [p, y] of free) { const g = world.groundAt(...at2(p), y + 0.4, {}).y; assert.ok(Math.abs(g - y) < 0.12, `height at ${at2(p).map((v) => v.toFixed(1))}: ${g.toFixed(2)}, not ${y.toFixed(2)}`); }
});

test('Plateforme 10: nothing of the other layers in the walls of the models: no rubble, no railing, no steps, no hedge of ivy', () => {
  const loc = (o, t) => (x, z) => { const X = x - o[0], Z = z - o[1]; return [X * t[0] + Z * t[1], -X * t[1] + Z * t[0]]; }, w = loc([-744.17, -512.04], [0.7623, 0.6472]), u = loc([-706.44, -477.28], [0.9426, 0.3338]), v = loc([-681.3, -466.8], [0.93094, 0.36516]);
  const inside = (x, z) => { const [a, b] = w(x, z), [c, d] = u(x, z), [e, f] = v(x, z); return (a > 0.6 && a < 43.5 && Math.abs(b) < 0.6) || (c > -6.4 && c < 26.5 && d > -5.2 && d < 0.0617 * c + 0.4) || (e > 0.3 && e < 77 && f > -0.7 && f < 0.9); };
  const steps = (P) => P.slice(1).flatMap((p, i) => Array.from({ length: 13 }, (_, k) => P[i].map((q, j) => q + ((p[j] - q) * k) / 12)));
  assert.deepEqual(parseWalls(json('walls/walls.json.gz')).filter((x) => !x.hero && steps(x.pts.map((p) => [p.x, p.z])).some(([a, b]) => inside(a, b))).map((x) => x.id), [], 'walls'); assert.deepEqual(parseProps(json('props/props.json')).fences.filter((f) => steps(f.pts.map((p) => [p[0], p[1]])).some(([a, b]) => { const [e] = v(a, b); return inside(a, b) && !(e > 0.3 && e < 77); })).map((f) => f.pts[0].map((q) => q.toFixed(1)).join()), [], 'railings');
  const F = hf.pits.flights.filter((f) => f.id === 1083132614); assert.equal(F.length, 1); assert.ok(F[0].own && F[0].bare && !across(F[0], hf).length, 'the stairs layer draws nothing of it');
});

test('Plateforme 10: the wire fence on the old wall ends at the first of the low houses and goes on behind the second', () => {
  const at = (x, z) => [(x + 681.3) * 0.93094 + (z + 466.8) * 0.36516, (z + 466.8) * 0.93094 - (x + 681.3) * 0.36516];
  const on = parseProps(json('props/props.json')).fences.flatMap(({ pts: P }) => P.slice(1).flatMap((p, i) => range(0, 1, 0.05).map((k) => at(...[0, 1].map((j) => P[i][j] + (p[j] - P[i][j]) * k))))).filter(([, c]) => Math.abs(c) < 3);
  assert.deepEqual([...new Set(on.filter(([s]) => s > 55.15 && s < 74.25).map(([s]) => Math.round(s)))], [], 'metres of the wall with a fence through a house');
  for (const s of [20, 40, 54.2, 75.2, 76.8]) assert.ok(on.some(([q]) => Math.abs(q - s) < 0.6), `a fence at ${s}`);
});

test('Plateforme 10: light versions from far off with the same outline, all within their budget, no face turned over, none that flicker', () => {
  const n = (k, lod) => made[k][lod].triangles; assert.ok(n('arcades', 'near') > 4 * n('arcades', 'far') && n('arcades', 'near') <= 9000, `${n('arcades', 'near')} near`); assert.ok(n('arcades', 'far') > 120 && n('arcades', 'far') <= 700, `${n('arcades', 'far')} far`); assert.ok(n('vaults', 'near') > 4 * n('vaults', 'far') && n('vaults', 'near') <= 11000, `${n('vaults', 'near')} near`); assert.ok(n('vaults', 'far') > 120 && n('vaults', 'far') <= 800, `${n('vaults', 'far')} far`);
  for (const k of ['arcades', 'vaults']) assert.deepEqual(Object.keys(made[k].far.parts).filter((m) => made[k].far.parts[m].pos.length && !['stone', 'paint', 'glass', 'roof'].includes(m)), [], `${k}: from far off only what the pool of far models draws`);
  const far2 = open(far), old2 = open(oldFar); fits([[1, 449], [14.1, 449], [30.5, 452], [41, 448]].map(([s, y]) => [`wall at ${s}`, out(W, s, y, far2), 0]), 0.05, 'far'); fits([[3, 447.7], [12, 450], [22, 452]].map(([s, y]) => [`front at ${s}`, out(R, s, y, far2), 0]), 0.05, 'far'); fits([[2, 448.05], [9.6, 450.9], [21, 454.64], [23.8, 458.6]].map(([u, y]) => [`from above at ${u}`, under(U(u, -2.8, 461), far2).y, y]), 0.3, 'far'); fits([[0.4, 448.4], [39, 451.6], [77, 450]].map(([s, y]) => [`old wall at ${s}`, out(V, s, y, old2, 3, -1), face(y)]), 0.15, 'far');
  for (const m of MID) assert.ok(light(seen(W, m, 450.2, far2).tone) < 0.12, `the arch at ${m.toFixed(1)} is dark from far off`); for (const e of EAST) assert.ok(light(seen(V, e - 2.075, 448.5, old2, 3, -1).tone) < 0.12, `the old arch at ${e.toFixed(1)} is dark from far off`);
  for (const k of ['arcades', 'vaults']) for (const lod of ['near', 'far']) { const B = made[k][lod]; for (const [m, p] of Object.entries(B.parts)) { if (!p.pos.length) continue; assert.ok(p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite) && p.uv.every(Number.isFinite), `${k} ${lod} ${m}`); assert.match(turned({ position: p.pos, normal: p.nrm }), /^0 of/, `${k}, ${lod}, ${m}`); } }
  for (const k of ['arcades', 'vaults']) { const P = Object.fromEntries(Object.entries(made[k].near.parts).filter(([m, p]) => p.pos.length && m !== 'bars').map(([m, p]) => [m, { pos: p.pos, col: p.col, idx: Array.from({ length: p.pos.length / 3 }, (_, i) => i), ni: p.pos.length / 3, jt: p.pat }])); assert.deepEqual(flicker(P, { ground: 447.1 }).map((e) => `${e.area.toFixed(2)} m2 at ${e.at.map((v) => v.toFixed(1))} (${e.parts})`).slice(0, 6), [], `${k}: faces in one plane`); }
});

/** The ground as it is drawn, cut along the walls and the stairs: its triangles between two corners of the map, with the part 'ground'. */
function groundOf(hf, [x0, z0], [x1, z1]) {
  const L = [], s = hf.res * CELLS;
  for (let cx = Math.floor((x0 - hf.x0) / s); cx <= Math.floor((x1 - hf.x0) / s); cx++) for (let cz = Math.floor((z0 - hf.z0) / s); cz <= Math.floor((z1 - hf.z0) / s); cz++) {
    const { positions: P, indices: I } = buildChunkArrays(hf, cx, cz, 1, { skirts: false });
    for (let k = 0; k < I.length; k += 3) { const t = [0, 1, 2].flatMap((n) => [...P.subarray(3 * I[k + n], 3 * I[k + n] + 3)]); if (Math.max(t[0], t[3], t[6]) > x0 && Math.min(t[0], t[3], t[6]) < x1 && Math.max(t[2], t[5], t[8]) > z0 && Math.min(t[2], t[5], t[8]) < z1) L.push(Object.assign(t, { part: 'ground', col: [0, 0, 0] })); }
  }
  return L;
}

// The Pont Charles-Bessières and the Escaliers des Grandes-Roches at its foot (w20, reports 154 and 155), where the laser of 2025 has them. The bridge stood 1.7 m too far
// south and 1 m too far east, the walls of the street beyond it 0.75 m too far in; of the stairs the lower flights were missing: a hump of ground lay in their place.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { sectionOf } from '../src/world/roads/edges.js';
import { loadWorld } from '../src/robot/load-world.js';
import { bridgeLayout, buildNamedBridge } from '../src/world/roads/bridges.js';
import { Geo, railRuns, stationChain, TARGET } from '../src/world/roads/build.js';
import { SLATS } from '../src/world/roads/bessieres-top.js';
import { PAINTED } from '../src/world/roads/bessieres-pier.js';
import { asMeasured, parseWalls } from '../src/world/walls/format.js';
import { look } from './rays.js';
import { buildStatic, planStructures } from '../src/world/metro/structures.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const { world, heightfield: hf, roads } = await loadWorld(), H = (x, z) => hf.getHeight(x, z);
/** s = m along the street from the south end of the bridge, u = m to the right (east) of its middle */
const at = (s, u) => [227 - 0.6771 * s + 0.7359 * u, -738.7 - 0.7359 * s - 0.6771 * u];
const struct = json('roads/bridges.json').structures.find((s) => s.id === 'outline/1265082474'), lay = bridgeLayout(struct, stationChain(struct.stations), hf);

test('the four obelisks stand where they are, and the deck ends at the joint beside the northern ones', () => {
  for (const [s, u] of [[1.2, -7.9], [1.2, 8.33], [85.67, -8.1], [85.7, 8.13]]) {
    const [x, z] = at(s, u), d = Math.min(...lay.posts.map((p) => Math.hypot(p.x - x, p.z - z)));
    assert.ok(d < 0.35, `obelisk at ${s}, ${u}: ${d.toFixed(2)} m off`);
  }
  const w = roads.ways.find((q) => q.id === 1576963663), [x, z] = at(85.6, 0);
  assert.ok(Math.hypot(w.pts.at(-2) - x, w.pts.at(-1) - z) < 0.3, `the bridge ends at ${w.pts.slice(-2)}`);
});

// What is drawn on the deck (w28: photos of 2017 taken from the street, laser of 2025). The railing had been closed sheets that leaned out over the valley, the obelisks plain needles.
const DRAWN = (() => {
  const G = Object.fromEntries(['ashlar', 'concrete', 'steel', 'iron', 'structure'].map((k) => [k, new Geo(true)])), chain = stationChain(struct.stations);
  buildNamedBridge(G, hf, struct, railRuns(struct, chain.L));
  return Object.entries(G).flatMap(([part, g]) => {
    const { position: P, index: I, info, color } = g.arrays();
    return Array.from({ length: I.length / 3 }, (_, i) => Object.assign([0, 1, 2].flatMap((k) => [...P.subarray(3 * I[3 * i + k], 3 * I[3 * i + k] + 3)]), { part, pattern: info[4 * I[3 * i] + 3], col: [...color.subarray(3 * I[3 * i], 3 * I[3 * i] + 3)] }));
  });
})();
/** The real middle of the bridge: m to the right of at(s, 0) (both railings and all four obelisks stand 0.02 to 0.2 m further to the right than the street's line has them) */
const middle = (s) => 0.215 - 0.00231 * (s - 1.2);
/** Height of the pavement there; what somebody meets who looks from the pavement across the railing: m from the middle of the bridge, and what of it */
const pave = (s, side) => { const [x, z] = at(s, middle(s) + side * 7); return world.groundAt(x, z, 517.5, {}).y; };
const across = (s, side, h, from = 6.3, far = 6) => {
  const [x, z] = at(s, middle(s) + side * from), q = look(DRAWN, [x, pave(s, side) + h, z], [0.7359 * side, 0, -0.6771 * side], far);
  return q && { v: from + q.t, part: q.part };
};
/** The same for a thin tube or rail: the pavement lies up to 1 cm (on the deck) or 8 cm (beyond it) otherwise than the straight pieces of the railing */
const thin = (s, side, h, v, slack, from) => { let best = null; for (let d = -slack; d <= slack; d += 0.01) { const q = across(s, side, h + d, from); if (q && Math.abs(q.v - v) < Math.abs((best?.v ?? 99) - v)) best = q; } return best; };
/** The posts stand every 3 m from the block beside one obelisk to that beside the other; the places a quarter of the way to the next one */
const POSTS = Array.from({ length: 28 }, (_, k) => 2.9 + 3 * k), BESIDE = [2, 7, 13, 19, 25].map((k) => POSTS[k] + 0.75);

test('the railing leans in over the pavement: slats, rail and both tubes where the laser of 2025 has them', () => {
  for (const s of BESIDE) for (const side of [-1, 1]) {
    for (const [h, v] of [[0.3, 7.91], [0.6, 7.83], [0.9, 7.75], [1.1, 7.70], [1.19, 7.70], [1.37, 7.57], [1.56, 7.34]]) {
      const q = thin(s, side, h, v, 0.02); assert.ok(q && Math.abs(q.v - v) < 0.05, `${s} m, ${side < 0 ? 'left' : 'right'}, ${h} m up: ${q?.v.toFixed(2)} m from the middle, the laser ${v}`);
    }
    for (const h of [1.27, 1.46, 1.7]) assert.equal(across(s, side, h), null, `${s} m: open ${h} m up, between rail and tubes and over them`);
  }
});

test('one looks through it into the valley: between the posts only slats, on one surface with gaps, behind them nothing', () => {
  for (const s of BESIDE) for (const side of [-1, 1]) for (const h of [0.3, 0.6, 0.9]) {
    const q = across(s, side, h); assert.equal(q?.part, 'iron', `${s} m, ${h} m up: ${q?.part}`);
    assert.equal(across(s, side, h, q.v + 0.02), null, `${s} m, ${h} m up: something closed behind the slats`);
  }
  assert.ok(DRAWN.some((t) => t.part === 'iron' && t.pattern === SLATS));
});

test('its posts stand every 3 m, 23 cm deep at the foot, from the block beside one obelisk to that beside the other', () => {
  for (const side of [-1, 1]) {
    const S = [], dir = [-0.6771, 0, -0.7359];
    for (let s = 3.4 - 3; s < 86;) {
      const [x, z] = at(s, middle(s) + side * 7.8), q = look(DRAWN, [x, pave(Math.max(s, 2), side) + 0.36, z], dir, 4); if (!q) { s += 3.9; continue; }
      if (q.part !== 'concrete' && q.part !== 'ashlar') S.push(s + q.t); s += q.t + 0.4;
    }
    assert.deepEqual(S.map((s) => Math.abs(Math.round((s - 2.9) / 3))), POSTS.map((_, k) => k), `${side < 0 ? 'left' : 'right'}: posts at ${S.map((s) => s.toFixed(1))}`);
    for (const s of S) assert.ok(Math.abs((s - 2.9) / 3 - Math.round((s - 2.9) / 3)) < 0.05, `a post at ${s.toFixed(2)}`);
    for (const s of POSTS.slice(1, -1)) { const q = across(s, side, 0.4); assert.ok(q && Math.abs(q.v - 7.71) < 0.04, `the front of the post at ${s}: ${q?.v.toFixed(2)}`); }
  }
});

const OBELISKS = [[1.2, -8.115], [1.2, 8.115], [85.69, -8.115], [85.69, 8.115]];
test('the obelisks have their block, their grooved band, their panelled shaft and the cap with a ball in a niche: as wide at every height as measured', () => {
  for (const [s, v] of OBELISKS) {
    const [cx, cz] = at(s, middle(s) + v), y = pave(s, Math.sign(v)), T = [-0.6771, -0.7359], N = [0.7359, -0.6771];
    // (from 3 m away towards the middle, `off` m beside it: half as wide along the bridge, half as deep across)
    const half = (h, off, D, W) => [1, -1].map((g) => 3 - (look(DRAWN, [cx + 3 * g * D[0] + off * W[0], y + h, cz + 3 * g * D[1] + off * W[1]], [-g * D[0], 0, -g * D[1]], 3)?.t ?? 3));
    for (const [h, along, deep] of [[1.75, 0.80, 0.87], [2.15, 0.70, 0.75], [3.6, 0.70, 0.735], [4.7, 0.80, 0.84], [5.5, 0.56, 0.60], [7.5, 0.49, 0.53], [9.4, 0.42, 0.45], [9.83, 0.45, 0.48], [10.1, 0.39, 0.42]]) {
      for (const [what, want, got] of [['along', along, half(h, 0.3, T, N)], ['across', deep, half(h, 0.3, N, T)]]) for (const w of got) assert.ok(Math.abs(w - want) < 0.05, `obelisk ${s}, ${v}: ${h} m up ${what} ${w.toFixed(2)}, measured ${want}`);
    }
    for (const w of [...half(2.68, 0.62, T, N), ...half(2.68, 0.62, N, T)]) assert.ok(Math.abs(w - 0.82) < 0.05, `the balls at its waist: ${w.toFixed(2)}`);
    for (const w of half(10.31, 0, N, T)) assert.ok(w > 0.4 && w < 0.52, `the ball in the niche: ${w.toFixed(2)}`);
    const shade = (off) => look(DRAWN, [cx + 3 * N[0] + off * T[0], y + 10.31, cz + 3 * N[1] + off * T[1]], [-N[0], 0, -N[1]], 3).col[0]; assert.ok(shade(0.21) < 0.6 * shade(0) && shade(0.32) > 0.9 * shade(0), 'the niche is dark round the ball');
    const top = look(DRAWN, [cx, y + 14, cz], [0, -1, 0], 14); assert.ok(top && Math.abs(14 - top.t - 10.93) < 0.05, `its top ${14 - top?.t}`);
    for (const g of [-1, 1]) {      // white plates that throw the light of a lamp down on the pavement
      const q = look(DRAWN, [cx + g * 1.3 * T[0], y + 6, cz + g * 1.3 * T[1]], [0, -1, 0], 3); assert.ok(q && Math.abs(6 - q.t - 4.26) < 0.06, `lamp plate: ${6 - q?.t}`);
    }
  }
});

test('beside each obelisk stands a block of stone on either side: one goes round it on the pavement', () => {
  for (const [s, v] of OBELISKS) for (const g of [-1, 1]) {
    const side = Math.sign(v), sb = s + g * 1.28, y = pave(s, side), down = look(DRAWN, [...at(sb, middle(s) + side * 7.7)].flatMap((q, k) => (k ? [y + 3, q] : [q])), [0, -1, 0], 3);
    assert.ok(down && Math.abs(3 - down.t - 1.32) < 0.05, `block beside ${s}, ${v}: ${3 - down?.t}`);
    assert.ok(world.collide(...at(sb, middle(s) + side * 7.5), 0.3, y, {}).hit, `one rides through the block beside ${s}, ${v}`);
    assert.ok(!world.collide(...at(sb, middle(s) + side * 6.6), 0.3, y, {}).hit, `no way past the block beside ${s}, ${v}`);
  }
});

test('the railing holds a rider back where it stands, not at the edge of the deck behind it', () => {
  for (const s of [...BESIDE, 5, 44, 82]) for (const side of [-1, 1]) {
    const [x, z] = at(s, middle(s) + side * 5.5), q = world.raycast(x, z, 0.7359 * side, -0.6771 * side, 4, pave(s, side) + 0.6);
    assert.ok(q && Math.abs(5.5 + q.dist - 7.6) < 0.12, `${s} m, ${side < 0 ? 'left' : 'right'}: ${q && (5.5 + q.dist).toFixed(2)} m from the middle`);
  }
});

test('behind its north abutment the street keeps its level, though the terrace of the stairs on the other side of the edge lies 9 m lower', () => {
  // (corners of the grid that pipeline/terrain/terraces.py gave to a wall beyond the edge of the street; the third stands beside the Avenue André-Schnetzler)
  for (const [x, z, y] of [[159, -801, 515.66], [161, -799, 515.66], [-773, -683, 479.88]]) assert.ok(Math.abs(H(x, z) - y) < 0.12, `${x}, ${z}: ${H(x, z).toFixed(2)} instead of ${y}`);
});

test('the same railing goes on along the pavement: 29 m in the north-west to the gate pillar of the school, 5 m in the south-west; no parapet of stone there', () => {
  const walls = asMeasured(parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.pack.json.gz', import.meta.url))))));
  for (const s of [-1.3, -2.9, 88.2, 91.3, 97.3, 103.3, 109.3, 115.1]) {
    for (const [h, v] of [[0.4, 7.88], [0.8, 7.78], [1.19, 7.70], [1.56, 7.34]]) { const q = thin(s, -1, h, v, h > 1 ? 0.09 : 0, 6); assert.ok(q && Math.abs(q.v - v) < 0.06, `${s} m, ${h} m up: ${q?.v.toFixed(2)} m from the middle, the laser ${v}`); }
    const [x, z] = at(s, middle(s) - 5.5), r = world.raycast(x, z, -0.7359, 0.6771, 4, pave(s, -1) + 0.6); assert.ok(r && Math.abs(5.5 + r.dist - 7.6) < 0.12, `${s} m: held back at ${r && (5.5 + r.dist).toFixed(2)}`);
    for (const w of walls) for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1], [px, pz] = at(s, -8.1), L = Math.hypot(b.x - a.x, b.z - a.z), f = ((px - a.x) * (b.x - a.x) + (pz - a.z) * (b.z - a.z)) / L / L;
      if (f > 0 && f < 1 && Math.abs((px - a.x) * (b.z - a.z) - (pz - a.z) * (b.x - a.x)) / L < 0.6) assert.ok(a.yt + (b.yt - a.yt) * f < pave(s, -1) + 0.12, `${s} m: ${w.id} is ${(a.yt + (b.yt - a.yt) * f - pave(s, -1)).toFixed(2)} m high`);
    }
  }
  const [x, z] = at(117.65, middle(117.65) - 6), y = pave(117.65, -1), q = look(DRAWN, [x, y + 1.2, z], [-0.7359, 0, 0.6771], 4); assert.ok(q && Math.abs(6 + q.t - 7.35) < 0.12, `the pillar: ${q && 6 + q.t}`);
  assert.ok(world.collide(...at(117.65, middle(117.65) - 7.4), 0.3, y, {}).hit, 'one rides through the pillar');
});

test('the pavement reaches the sill of the railing all along it, up to the pillar: no ground shows between them', () => {
  const ways = roads.ways.filter((w) => w.e && /Bessières|Pierre-Viret/.test(w.name ?? '')), bare = [];
  const paved = (x, z) => ways.some((w) => {
    const sec = sectionOf(w);
    for (let i = 0, l = 0; i + 3 < w.pts.length; i += 2) {
      const [a, b, c, d] = w.pts.slice(i, i + 4), L = Math.hypot(c - a, d - b), t = ((x - a) * (c - a) + (z - b) * (d - b)) / L, u = ((c - a) * (z - b) - (d - b) * (x - a)) / L;
      if (t >= -0.01 && t <= L + 0.01 && Math.abs(u) <= sec.kerb(l + t, Math.sign(u)) + sec.pavement(l + t, Math.sign(u))) return true;
      l += L;
    }
    return false;
  });
  for (let s = 4; s < 116.8; s += 0.4) for (const side of [-1, 1]) for (const v of [7.2, 7.4, 7.5, 7.6, 7.7]) {
    if ((side > 0 && s > 83) || Math.abs(s - 85.69) < 2) continue;                     // (beyond the bridge the railing is in the north-west only; the obelisk stands in the pavement)
    const [x, z] = at(s, middle(s) + side * v); if (!paved(x, z) && !/concrete|steel/.test(look(DRAWN, [x, pave(s, side) + 0.5, z], [0, -1, 0], 0.7)?.part)) bare.push(`${side < 0 ? 'west' : 'east'} ${s.toFixed(1)}, ${v}`);
  }
  assert.deepEqual(bare, []);
});

test('the lines people walk along lie on the pavements, half a metre and more from the kerb and a metre from the railing', () => {
  for (const [id, side] of [[1086374543, -1], [919950549, 1]]) {
    const P = roads.ways.find((w) => w.id === id).pts, off = [];
    for (let i = 0; i < P.length; i += 2) {
      const dx = P[i] - 227, dz = P[i + 1] + 738.7, s = -(dx * 0.6771 + dz * 0.7359), v = side * (dx * 0.7359 - dz * 0.6771 - middle(s));
      if (v < 5.05 || v > 6.6) off.push(`${s.toFixed(1)} m: ${v.toFixed(2)} m from the middle`);
    }
    assert.deepEqual(off, [], `${id}`);
  }
});

test('the piers face the valley 81 m apart, the northern one widens towards its foot; the walls of the street go on from it', () => {
  const hit = ([x0, z0], [x1, z1], y) => { const L = Math.hypot(x1 - x0, z1 - z0), h = world.raycast(x0, z0, (x1 - x0) / L, (z1 - z0) / L, L, y); return h ? h.dist ?? h.t ?? h.d : null; };
  for (const u of [-7, 7]) {
    assert.ok(Math.abs(hit(at(60, u), at(90, u), 509) - 24.04) < 0.3, `north pier at ${u}: ${hit(at(60, u), at(90, u), 509)}`);
    assert.ok(Math.abs(hit(at(30, u), at(-3, u), 509) - 27.16) < 0.3, `south pier at ${u}: ${hit(at(30, u), at(-3, u), 509)}`);
  }
  assert.ok(Math.abs(hit(at(70, -7), at(90, -7), 494) - 11.6) < 0.6, `its foot: ${hit(at(70, -7), at(90, -7), 494)}`);
  for (const s of [100, 104, 110]) assert.ok(Math.abs(hit(at(s, -14), at(s, -4), 514) - 5.9) < 0.3, `wall of the street at ${s} m: ${hit(at(s, -14), at(s, -4), 514)}`);   // (from beside the terrace of the school)
});

test('before the north pier the m2 comes out over level ground (a slope that had only been laid through the gap under the deck stood in its way); beside its portal the terrace ends at a wall', () => {
  const high = [];
  for (let s = 72; s <= 80; s += 1) for (const u of [-6, -3, 0, 3]) { const [x, z] = at(s, u), y = H(x, z); if (y > 493.2) high.push(`${s} m, ${u}: ${y.toFixed(1)}`); }
  assert.deepEqual(high, []);
  for (const [x, z, y] of [[172, -799, 492.25], [174, -800, 492.25], [177.2, -799.5, 492.4], [179.5, -801, 492.9], [177.5, -804.5, 505.5], [179, -806, 505.6]]) {
    const g = world.groundAt(x, z, y + 1.5, {}).y; assert.ok(Math.abs(g - y) < 0.4, `${x}, ${z}: ${g.toFixed(2)}, the laser ${y}`);
  }
  for (const u of [5.5, 7, 9]) {
    const [ax, az] = at(77.5, u), [bx, bz] = at(83, u), h = world.raycast(ax, az, (bx - ax) / 5.5, (bz - az) / 5.5, 5.5, 502.5);
    assert.ok(h && Math.abs(h.dist - 2.8) < 0.35, `the wall of the terrace at ${u}: ${h?.dist}`);
  }
});

const M2 = planStructures(json('metro/metro.json'), hf), PORTALS = M2.portals.filter((p) => p.pier);
test('nothing of the piers stands in the way of the m2: from the tunnel one looks through both portals out over the bridge', () => {
  assert.equal(PORTALS.length, 2);
  for (const p of PORTALS) for (const a of [-2.9, -1.3, 0, 1.3, 2.9]) for (const h of [0.4, 2, 3.6]) {
    const f = [Math.sin(p.heading), 0, -Math.cos(p.heading)], q = look(DRAWN, [p.x - f[2] * a + f[0] * 12, p.y + h, p.z + f[0] * a + f[2] * 12], [-f[0], 0, -f[2]], 14);
    assert.equal(q, null, `portal at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}: ${q?.part} stands ${(12 - q?.t).toFixed(1)} m behind its face, ${a} m beside the middle, ${h} m over the rails`);
  }
});

test('the portals are closed for whoever looks in from the valley: dark walls all round, nowhere past the tunnel into the hill', () => {
  const tile = () => [0, 0, 1, 1]; tile.wide = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
  const { position: P, index: I } = buildStatic(M2, hf, { entrances: [], stairwells: [], tile }).opaque, open = [];
  for (const [k, lp] of lay.piers.entries()) {
    const p = PORTALS.find((q) => Math.hypot(q.x - lay.ext.at(lp.s).x, q.z - lay.ext.at(lp.s).z) < 12), north = lp.s > 40, X = lay.ext.at(north ? lp.s - lp.t / 2 : lp.s + lp.t / 2), out = north ? -1 : 1, near = [];
    for (let i = 0; i < I.length; i += 3) { const t = [0, 1, 2].flatMap((c) => [...P.slice(3 * I[i + c], 3 * I[i + c] + 3)]); if (Math.hypot(t[0] - p.x, t[2] - p.z) < 25) near.push(t); }
    const L = [...DRAWN.filter((t) => Math.hypot(t[0] - p.x, t[2] - p.z) < 25), ...near], [w0, w1, top] = north ? [-3.1, 3.0, 4] : [-4.8, 4.4, 4.5];
    for (let u = w0; u <= w1 + 1e-9; u += (w1 - w0) / 12) for (let h = -0.4; h <= top; h += 0.35) for (const [side, up] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.15], [0.35, 0.15], [-0.35, 0.15], [0, -0.1]]) {
      const l = Math.hypot(1, side, up), d = [(-X.tx * out + X.nx * side) / l, up / l, (-X.tz * out + X.nz * side) / l], e = [X.x + X.nx * u + X.tx * out * 0.2, lp.m2 + h, X.z + X.nz * u + X.tz * out * 0.2];
      if (!look(L, e, d, 16)) open.push(`${north ? 'north' : 'south'}: ${u.toFixed(1)} m beside the axis, ${h.toFixed(1)} m over the rails, ${side}/${up}`);
    }
  }
  assert.deepEqual(open.slice(0, 6), [], `${open.length} looks past it`);
});

// the flights from below: foot, head (middle of the treads), their levels
const FLIGHTS = [[[169.35, -778.63, 492.13], [166.24, -786.65, 496.17], 3.2], [[165.1, -788.31, 496.17], [163.78, -791.87, 497.95], 2.2], [[163.33, -792.96, 497.95], [162.3, -795.7, 499.27], 2.3],
  [[161.12, -796.08, 499.27], [154.58, -794.93, 502.6], 2.35], [[153.38, -794.7, 502.6], [146.84, -793.47, 505.82], 2.4]];

test('Escaliers des Grandes-Roches: five flights and four landings on the levels of the laser', () => {
  for (const [a, b, w] of FLIGHTS) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const t of [-0.35 * w, 0, 0.35 * w]) {
      const x = a[0] + (b[0] - a[0]) * f + nx * t, z = a[1] + (b[1] - a[1]) * f + nz * t, y = a[2] + (b[2] - a[2]) * f, g = world.groundAt(x, z, y + 0.5, {}).y;
      assert.ok(Math.abs(g - y) < 0.16, `${x.toFixed(1)}, ${z.toFixed(1)}: ${g.toFixed(2)}, the laser ${y.toFixed(2)}`);
    }
  }
  for (const [x, z, y] of [[166.0, -787.3, 496.17], [166.6, -788.2, 496.17], [163.6, -792.4, 497.95], [164.4, -792.6, 497.95], [161.8, -796.8, 499.27], [154.0, -794.9, 502.6], [145.8, -793.9, 505.83]]) {
    const g = world.groundAt(x, z, y + 0.4, {}).y; assert.ok(Math.abs(g - y) < 0.12, `landing at ${x}, ${z}: ${g.toFixed(2)}, the laser ${y}`);
  }
});

test('Escaliers des Grandes-Roches: beside them lies the ground of the laser: the passage along the house, the car park, the lane above, no hump and no bank under the bridge', () => {
  const bad = [];
  for (const [x, z, y] of [[161.5, -788.5, 492.6], [161.5, -787, 492.6], [162, -785, 492.5], [163, -783, 492.45], [164.5, -780.5, 492.38], [165.5, -779, 492.32],
    [170.5, -786.5, 492.2], [170, -789, 492.25], [169, -790.5, 492.25], [171.5, -784, 492.2], [171.8, -781.5, 492.2], [173, -791, 492.22], [174, -793, 492.22],
    [150, -791, 497.92], [155, -791, 497.92], [160.5, -792.3, 497.87], [161.5, -793.2, 497.83]]) {
    const g = world.groundAt(x, z, y + 1.5, {}).y; if (Math.abs(g - y) > 0.3) bad.push(`${x}, ${z}: ${g.toFixed(2)}, the laser ${y}`);
  }
  assert.deepEqual(bad, []);
});

test('Escaliers des Grandes-Roches: at the foot of the landings the yard goes on level, with one plinth of concrete beside the second flight', () => {
  // (w20x: the ground rose to the end of a flight although a block of masonry stands there: two heaps of ivy leaned on its wall, up to 3 m high)
  const bad = [[167.6, -788.6], [168.1, -788], [168.5, -787.4], [168.2, -787.6], [167.5, -789.7], [167.4, -790.4], [167, -791.2]].filter(([x, z]) => Math.abs(H(x, z) - 492.25) > 0.25).map(([x, z]) => `${x}, ${z}: ${H(x, z).toFixed(2)}`);
  assert.deepEqual(bad, []);
  for (const [x, z] of [[166.4, -790], [166.2, -791], [165.9, -792]]) { const g = world.groundAt(x, z, 494.1, {}).y; assert.ok(Math.abs(g - 493.75) < 0.1, `the plinth at ${x}, ${z}: ${g.toFixed(2)}`); }
});

test('Escaliers des Grandes-Roches: one walks from the car park up to the terrace and down again, no ledge, nothing in the way', () => {
  const P = [[169.6, -777.6], ...FLIGHTS.flatMap(([a, b]) => [a.slice(0, 2), b.slice(0, 2)]), [145.9, -793.6]];
  for (const way of [P, [...P].reverse()]) {
    let y = null;
    for (let i = 0; i + 1 < way.length; i++) {
      const [a, b] = [way[i], way[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
      for (let k = 0; k < n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, g = world.groundAt(x, z, y ?? H(x, z), {}).y, p = `${x.toFixed(1)}, ${z.toFixed(1)}`;
        if (y !== null) assert.ok(Math.abs(g - y) < 0.25, `${p}: from ${y.toFixed(2)} to ${g.toFixed(2)}`);
        const h = world.collide(x, z, 0.3, g, {}); assert.ok(!h.hit, `${p}: ${h.id ?? h.kind} stands in the way`);
        y = g;
      }
    }
  }
});

test('Escaliers des Grandes-Roches: solid parapets at the lower flights and the landing between them, where it goes down 4 m beside them', () => {
  const across = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0); return world.raycast(x0, z0, (x1 - x0) / L, (z1 - z0) / L, L, y); };
  for (const [[ax, az, ay], [bx, bz, by], w] of FLIGHTS.slice(0, 2)) for (const side of [-1, 1]) {
    const L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L * side, nz = (bx - ax) / L * side, x = (ax + bx) / 2, z = (az + bz) / 2, y = (ay + by) / 2;
    for (const up of [0.3, 0.7]) assert.ok(across(x, z, x + nx * (w / 2 + 0.6), z + nz * (w / 2 + 0.6), y + up), `open at ${x.toFixed(1)}, ${z.toFixed(1)} to the ${side < 0 ? 'left' : 'right'}, ${up} m up`);
  }
  for (const [x, z] of [[163.6, -786.8], [168.4, -788.4]]) assert.ok(across(165.9, -787.6, x, z, 496.7), `the landing is open towards ${x}, ${z}`);
});

// ---- The north pier beside the Escaliers des Grandes-Roches (report 155). Laser of 2025: planes through 77 points of its face to the valley (4 cm scatter) and through its side; plates, cap and stone: photographs of 2020.
/** a up along the lower flights, b to their right, as in test/grandes-roches.test.js */
const beside = (a, b, y) => [169.35 - 0.3556 * a + 0.9346 * b, y, -778.63 - 0.9346 * a - 0.3556 * b];
const FACE = (b, y) => 15.836 + 0.137 * (y - 500) + 0.303 * (b - 2.5), SIDE = (a, y) => 0.162 + 0.025 * (y - 503) - 0.438 * (a - 19);
const fromValley = (b, y) => { const q = look(DRAWN, beside(8, b, y), [-0.3556, 0, -0.9346], 16); return q && { ...q, a: 8 + q.t }; }, fromStairs = (a, y) => { const q = look(DRAWN, beside(a, -2, y), [0.9346, 0, -0.3556], 9); return q && { ...q, b: q.t - 2 }; };
const rough = (q) => q.part === 'ashlar' && DRAWN.some((t) => t.part === 'ashlar' && t.pattern === 3 && t.col.every((v, i) => v === q.col[i]));

test('the north pier leans back as the laser has it, on the side of the valley and on that of the stairs, in big stones with rough faces', () => {
  const off = [];
  for (const b of [2.2, 3.5, 4.7, 5.2]) for (const y of [494, 496, 498, 500.5, 502.7, 504, 505.3].filter((h) => b < 5 || h < 503)) { const q = fromValley(b, y); if (!q || Math.abs(q.a - FACE(b, y)) > 0.1) off.push(`to the valley at ${b}, ${y}: ${q?.a.toFixed(2)}, not ${FACE(b, y).toFixed(2)}`); else if (y > 497 && !rough(q)) off.push(`smooth at ${b}, ${y}`); }
  for (const a of [17.5, 18.5, 19.5, 20.4]) for (const y of [500.9, 502.2, 503.4, 504.6, 505.3]) { const q = fromStairs(a, y); if (!q || Math.abs(q.b - SIDE(a, y)) > 0.08) off.push(`to the stairs at ${a}, ${y}: ${q?.b.toFixed(2)}, not ${SIDE(a, y).toFixed(2)}`); else if (!rough(q)) off.push(`smooth at ${a}, ${y}`); }
  assert.deepEqual(off, []);
});

test('the foot of the north pier is painted, white plates of its anchors stand on both faces, a cap and smooth stone over them', () => {
  for (const b of [2.2, 3.5, 5]) for (const y of [493.5, 495, 496.3]) { const q = fromValley(b, y); assert.ok(q && !rough(q) && q.part === 'concrete', `bare stone at the foot, ${b}, ${y}`); }
  // (the plates stand one over the other in the plane of the bridge: on the face that leans back their columns move to the left going up)
  for (const b0 of [2.74, 3.96]) for (const y of [504.5, 503.35, 502.2, 501.07, 499.92, 498.72]) { const b = b0 + 0.065 * (504.5 - y), q = fromValley(b, y); assert.ok(q && FACE(b, y) - q.a > 0.03 && FACE(b, y) - q.a < 0.14 && !rough(q), `no plate at ${b.toFixed(2)}, ${y}: ${q && (FACE(b, y) - q.a).toFixed(3)}`); }
  for (const a of [17.2, 18.15, 19, 19.87]) for (const y of [504.03, 502.77, 501.64, 500.46]) { const q = fromStairs(a, y), out = SIDE(a, y) - q?.b; assert.ok(q && out > 0.02 && out < 0.09 && !rough(q), `no plate at ${a}, ${y}: ${out.toFixed(3)}`); }
  for (const b of [1.5, 2, 2.3]) { const q = fromValley(b, 506.2), up = fromValley(b, 507.3); assert.ok(q && FACE(b, 505.6) - q.a > 0.1 && FACE(b, 505.6) - q.a < 0.32, `no cap at ${b}: ${q && (FACE(b, 505.6) - q.a).toFixed(2)}`); assert.ok(up && !rough(up) && Math.abs(up.a - (16.77 + 0.303 * (b - 1.6))) < 0.25, `the slope over it at ${b}: ${up?.a.toFixed(2)}`); }
  assert.ok(rough(fromValley(4.5, 507)), 'beside them the rough stone goes on up');
});

test('the paint at the foot of the north pier is flat: neither the boards nor the rain streaks of bare concrete', () => {
  for (const [b, y] of [[2.2, 494], [3.5, 495.8], [5, 493.6]]) { const q = fromValley(b, y), same = DRAWN.filter((t) => t.part === q.part && t.col.every((v, i) => v === q.col[i])); assert.ok(same.length && same.every((t) => t.pattern === PAINTED), `bare concrete at ${b}, ${y}`); }
  const bare = DRAWN.filter((q) => q.part === 'concrete' && q.pattern === PAINTED && Math.min(...q.col) < 1.5); assert.equal(bare.length, 0, 'other concrete is drawn as paint');
});

test('stone, plates and paint of the north pier have the colours of the photographs: rough stone three quarters as light as the paint at its foot and hardly warmer, the plates whiter than that', () => {
  // linear light in the sun of May 2020 on one and the same face, against the paint, which is taken for 0.65
  const seen = (q) => q.col.map((v, i) => (rough(q) ? v : v * TARGET[q.part === 'ashlar' ? 6 : 7][i])), paint = seen(fromValley(3.5, 495)), off = [];
  assert.ok(paint[1] > 0.6 && paint[1] < 0.7 && Math.abs(paint[0] / paint[2] - 0.98) < 0.05, `paint ${paint.map((v) => v.toFixed(2))}`);
  for (const [what, q, want, tol] of [['rough stone', fromValley(3.4, 501.6), [0.78, 0.76, 0.7], 0.05], ['plate', fromValley(2.74, 504.5), [1.14, 1.12, 1.07], 0.06], ['cap', fromValley(2, 506.2), [0.82, 0.8, 0.79], 0.08], ['smooth stone over it', fromValley(2, 507.3), [0.83, 0.82, 0.78], 0.08]])
    seen(q).forEach((v, i) => { const s = v / paint[i]; if (!(Math.abs(s - want[i]) < tol)) off.push(`${what}: ${s.toFixed(2)} of the paint in ${['red', 'green', 'blue'][i]}, not ${want[i]}`); });
  assert.deepEqual(off, []);
});

// ---- The steel arch over the Rue Saint-Martin and the underside of the deck (report 155): two photographs of May 2020 (Wikimedia Commons), their cameras fitted to the posts of the
// railing, an obelisk and the stairs (3 cm at 45 m). The ribs had been twice as deep, their feet 3.5 m too low, with crosses in every field; under the pavements lay a flat slab.
/** d = m from the middle of the arch (north > 0), v = m from the middle of the bridge (east > 0). The underside of the ribs and the street over it; what one meets looking up, and looking in from the west */
const MID = 43.44, UNDER = (d) => 515.48 - 0.00441 * d * d, DECK = (d) => lay.ext.at(MID + d).y, DEEP = 0.62;
const up = (d, v, from = 500) => { const [x, z] = at(MID + d, middle(MID + d) + v), q = look(DRAWN, [x, from, z], [0, 1, 0], 30); return q && { ...q, y: from + q.t }; };
const fromWest = (d, y) => { const [x, z] = at(MID + d, middle(MID + d) - 14), q = look(DRAWN, [x, y, z], [0.7359, 0, -0.6771], 30); return q && { ...q, v: q.t - 14 }; };
const OUTER = (q) => q && q.v > -6.4 && q.v < -5.5;

test('the steel arch: five ribs 3 m apart and 62 cm deep, their underside at 508.4 m over the hinges and at 515.5 m in the middle', () => {
  for (const v of [-6, -3, 0, 3, 6]) for (const d of [-38, -29, -20.7, -9, 1, 13, 25, 34.5]) { const q = up(d, v); assert.ok(q && q.part === 'steel' && Math.abs(q.y - UNDER(d)) < 0.06, `rib ${v}, ${d} m from the middle: ${q?.part} at ${q?.y.toFixed(2)}, not ${UNDER(d).toFixed(2)}`); }
  for (const d of [-35.2, -31.2, -27.2, 27.2, 31.2, 35.2]) {
    assert.ok(OUTER(fromWest(d, UNDER(d) + 0.3)), `no rib at ${d}`); const q = fromWest(d, UNDER(d) + DEEP + 0.3); assert.ok(!q || q.v > -5.5, `the rib at ${d} is deeper than ${DEEP} m: ${q?.v.toFixed(2)}`);
  }
});

test('posts every 4 m from the hinges on, one diagonal in each field from the head of the outer post to the foot of the inner; where the ribs reach the deck their web is closed', () => {
  const foot = (d) => UNDER(d) + DEEP, head = (d) => DECK(d) - 1;
  for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
    const a = side * (40 - 4 * k), b = side * (36 - 4 * k), on = (f) => [a + (b - a) * f, head(a) + (foot(b) - head(a)) * f];
    assert.ok(OUTER(fromWest(a - side * 0.02, (foot(a) + head(a)) / 2)), `no post at ${a}`);
    for (const f of [0.3, 0.5, 0.7]) assert.ok(OUTER(fromWest(...on(f))), `no diagonal between ${a} and ${b}, ${f}`);
    if (head(b) - foot(b) > 1.4) { const d = a + (b - a) * 0.75, q = fromWest(d, foot(d) + (head(d) - foot(d)) * 0.75); assert.ok(!OUTER(q), `a second diagonal between ${a} and ${b}`); }
  }
  for (const d of [-14.6, -7.3, 0.4, 5, 14.9]) for (const f of [0.15, 0.5, 0.85]) { const lo = UNDER(d), hi = DECK(d) - 0.45, q = fromWest(d, lo + (hi - lo) * f); assert.ok(OUTER(q) && q.part === 'steel', `open at ${d}, ${f}: ${q?.v.toFixed(2)}`); }
});

test('the girder is painted olive; no light falls through between its outer ribs and the deck', () => {
  // Two photographs of May 2020 from under the bridge (Wikimedia Commons), against the bare concrete of the metro's bridge in the same light: red 0.87 to 0.94 of its green, blue well under a half. (A third one,
  // taken in the shade under a blue sky, makes it look grey.)
  const q = fromWest(5, UNDER(5) + 0.3), [r, g, b] = q.col; assert.ok(r / g > 0.8 && r / g < 0.95 && b / g > 0.3 && b / g < 0.5, `red ${(r / g).toFixed(2)}, blue ${(b / g).toFixed(2)} of its green`);
  for (const d of [-33, -21, -6, 9, 22.5, 37]) for (const side of [-1, 1]) for (const v of [5.6, 5.7, 5.8, 5.9, 6.1, 6.2]) { const y = DECK(d) - 1.2, [x, z] = at(MID + d, middle(MID + d) + side * v), h = look(DRAWN, [x, y, z], [0, 1, 0], 6); assert.ok(h && y + h.t < DECK(d) + 0.02, `a slit at ${d}, ${side * v}`); }
});

test('two gangways for the painters follow the arch between its outer ribs, olive plates on the struts', () => {
  for (const side of [-1, 1]) {
    let on = 0, n = 0, beside = 0; for (let d = -37; d <= 37; d += 0.7) for (const v of [4.15, 4.5, 4.85]) { const q = up(d, side * v, UNDER(d) - 1), h = q && q.y - UNDER(d); n++; if (h > 0.02 && h < 0.4) { on++; assert.ok(q.part === 'steel' && q.col[0] / q.col[1] > 0.8 && q.col[2] / q.col[1] < 0.5, `${q.part} ${q.col}`); } }
    assert.ok(on / n > 0.97, `${on} of ${n} places over which they lie`); n = 0;
    for (let d = -37; d <= 37; d += 0.7) for (const v of [3.7, 5.35]) { const q = up(d, side * v, UNDER(d) - 1); n++; if (q && q.y - UNDER(d) > 0.02 && q.y - UNDER(d) < 0.4) beside++; } assert.ok(beside / n < 0.15, `as wide as the gap: ${beside} of ${n} places beside them`);
  }
});

test('under the pavements thin plates of a light ochre between ribs every 2.2 m, sloping down to the outer girder, along the edge a dark band: no teeth of stone', () => {
  for (const d of [-30.3, -11.9, 9.4, 27.7]) for (const side of [-1, 1]) {
    const plate = up(d, side * 6.9, 512), slope = up(d, side * 6.36, 512), beam = up(d, side * 7.6, 512);
    assert.ok(plate && Math.abs(plate.y - DECK(d) + 0.06) < 0.1, `plate at ${d}, ${side}: ${(plate?.y - DECK(d)).toFixed(2)}`); assert.ok(plate.y - slope.y > 0.05 && plate.y - slope.y < 0.35, `no slope at ${d}, ${side}: ${(plate.y - slope.y).toFixed(2)}`);
    assert.ok(plate.y - beam.y > 0.03, `no beam along the edge at ${d}, ${side}`);
    const [r, g, b] = plate.col.map((v, i) => v * TARGET[7][i]); assert.ok(r / g > 1.1 && r / g < 1.3 && b / g > 0.5 && b / g < 0.72 && g > 0.22 && g < 0.34, `not a light ochre: ${[r, g, b].map((v) => v.toFixed(2))}`);
  }
  let ribs = 0, was = false; for (let d = -20; d <= 20; d += 0.05) { const q = up(d, -6.9, 512), rib = q.y < DECK(d) - 0.085 && q.y > DECK(d) - 0.3; if (rib && !was) ribs++; was = rib; }
  assert.ok(ribs >= 17 && ribs <= 19, `${ribs} ribs on 40 m`);
  for (const d of [-33, -18.1, 0, 12.3, 30]) {
    const q = fromWest(d, DECK(d)); assert.ok(q && Math.abs(q.v + 8.09) < 0.1 && q.col[2] > q.col[0] && q.col[1] < 0.3, `the edge at ${d}: ${q?.v.toFixed(2)}, ${q?.col}`);
    const p = fromWest(d, DECK(d) - 0.35); assert.ok(!p || p.v > -6.5, `the edge hangs lower at ${d}: ${p?.v.toFixed(2)}`);
    for (let h = -0.7; h < 0.12; h += 0.04) assert.notEqual(fromWest(d, DECK(d) + h)?.part, 'ashlar', `stone along the edge at ${d}, ${h.toFixed(2)}`);
  }
});

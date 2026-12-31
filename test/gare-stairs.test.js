// The ways from the two underpasses up to the platforms of the Gare de Lausanne (w30): stairs and ramps under open cuts in the platforms, the lifts, the wide central passage.
// Station axes: u to the east, v to the south, heights in m above sea level. Places: OpenStreetMap; how long the cuts are, their walls and the slope of the flights: photos of 2006 to 2021.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { pointInRing } from '../src/robot/graph.js';
import { rider } from './riding.js';
import { decodeRail } from '../src/world/rail/format.js';
import { buildStructures } from '../src/world/rail/structures.js';
import { buildBallast } from '../src/world/rail/track.js';
import { MeshBuilder } from '../src/world/metro/structures.js';
import { meshWell, wellFrame } from '../src/world/metro/entrances.js';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { buildQuays } from '../src/world/hero-gare/quays.js';
import { canopyColumns, makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { parseSubways, wallsOf } from '../src/world/subways/layout.js';
import { fittingsOf } from '../src/world/subways/station.js';
import { buildSubway, FLOOR } from '../src/world/subways/mesh.js';
import { loadGroundHoles, holesIn, HOLE_SLOTS } from '../src/world/terrain/ground-shader.js';
import assets from '../src/core/assets.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL('../public/data/' + p, import.meta.url))), D = read('hero-gare/gare.json'), fr = makeFrame(D.frame);
const { world, heightfield: hf } = await loadWorld(), ride = rider(world, fr), METRO = read('metro/metro.json'), STAIRS = (METRO.platformStairs ?? []).filter((w) => w.platform), SUB = parseSubways(read('subways/subways.json'));
const at = (name) => platformAt(D, name), W = (u, v) => fr.toWorld(u, v), L = (p) => fr.toLocal(p[0], p[1]);
/** [u at the top, u where the cut closes, u of the foot, v at the top, steps (0: a ramp)] */
const WAYS = {
  1: [[34.5, 43.9, 43.9, 23.225, 24]],
  '3-4': [[36.2, 45.8, 45.7, 44.9, 28], [85, 64.5, 54.3, 45.15, 0], [170.5, 179.2, 180, 45.1, 28], [203.9, 195.3, 194.4, 45, 28]],
  '5-6': [[37.6, 47.1, 47.1, 60.1, 28], [85.1, 64.5, 54.3, 60.4, 0], [170.8, 180.3, 180.3, 60.45, 28], [201.6, 192.6, 192.1, 60.3, 28]],
  '7-8': [[37.6, 46, 47.1, 74.3, 28], [85.1, 64.5, 54.3, 75.65, 0], [170.9, 179.2, 180.4, 74, 28], [203.7, 195.3, 194.2, 74.1, 28]],
};
const NAMES = Object.keys(WAYS), of = (name) => STAIRS.filter((w) => w.platform === name);
/** The stair or ramp of a platform whose top lies nearest to u. */
const way = (name, u) => of(name).map((w) => ({ w, d: Math.abs(L(w.a)[0] - u) })).sort((a, b) => a.d - b.d)[0]?.w;
const each = function* () { for (const name of NAMES) for (const row of WAYS[name]) { const w = way(name, row[0]); assert.ok(w, `platform ${name}: nothing at ${row[0]}`); yield { name, row, w, F: wellFrame(w), id: `platform ${name}, u ${row[0]}` }; } };
const foot = (w) => w.prof.at(-1);
/** Corners of a cut in the platform, `grow` m wider, from its open end to where it closes; as [u along, v right] of the well. */
const cut = (F, grow = 0) => [-grow, F.cover + grow, F.hw + grow];

test('thirteen ways up: a stair to platform 1, two and a ramp and a third stair to each island, where the map has them; 28 steps, in the photos 9.5 m long', () => {
  assert.equal(STAIRS.length, 13);
  for (const { name, row: [top, end, low, v, steps], w, F, id } of each()) {
    const [ua, va] = L(w.a), s = Math.sign(low - top), p = at(name)(ua);
    assert.ok(Math.abs(ua - top) < 0.35 && Math.abs(va - v) < 0.3, `${id}: begins at ${ua.toFixed(1)}, ${va.toFixed(1)}`); assert.ok(Math.abs(w.y - p[2]) < 0.02, `${id}: ${w.y}, the platform ${p[2].toFixed(2)}`);
    assert.ok(Math.abs(ua + s * F.cover - end) < 0.45, `${id}: closes at ${(ua + s * F.cover).toFixed(1)}`); assert.ok(Math.abs(ua + s * foot(w)[0] - low) < 0.45, `${id}: foot at ${(ua + s * foot(w)[0]).toFixed(1)}`);
    if (steps) assert.equal(w.steps?.[0], steps, `${id}: steps`); else assert.ok((w.y - foot(w)[1]) / foot(w)[0] < 0.14, `${id}: too steep for a ramp`);
    assert.equal(w.guard, 'wall'); assert.ok(F.inner * 2 >= (name === '1' ? 2.3 : 2.65), `${id}: ${F.inner * 2} m wide`);
    for (const u of [0, F.cover]) { const [uu, vv] = L(F.at(u, 0)), q = at(name)(uu); assert.ok((name === '1' ? Math.abs(vv - F.hw - 21.99) < 0.3 : vv - F.hw > q[0] - q[1] / 2 + (name === '7-8' ? 0.25 : 0.8)) && vv + F.hw < q[0] + q[1] / 2 - 1.3, `${id}: too near the edge at ${uu.toFixed(1)}`); }
  }
});
test('the foot of every stair and ramp lies level with the floor of its underpass, and one walks upright under the platform', () => {
  for (const { w, F, id } of each()) {
    for (let u = Math.max(foot(w)[0], F.L - 0.3); u < F.L + 1.6; u += 0.2) { const [x, z] = F.at(u, 0), g = world.groundAt(x, z, foot(w)[1] + 0.3, {}); assert.ok(Math.abs(g.y - foot(w)[1]) < 0.06, `${id}: floor at ${g.y.toFixed(2)} for ${foot(w)[1]}, ${(u - F.L).toFixed(1)} m past its end`); }
    for (let u = F.cover + 0.15; u < F.L; u += 0.3) { const [x, z] = F.at(u, 0), y = F.floor(u), c = world.ceilingAt(x, z, y + 0.3) - y; assert.ok(c > 2.1, `${id}: ${c.toFixed(2)} m high at ${u.toFixed(1)}`); }
  }
});

const RAIL = decodeRail(JSON.parse(gunzipSync(fs.readFileSync(new URL('../public/data/rail/rail.json.gz', import.meta.url)))));
/** Triangles of what is drawn, in station axes [u, y, v]: the platforms and platform 1's asphalt; the stairs. */
const tris = (pos, idx, local = false) => Array.from({ length: idx.length / 3 }, (_, i) => [0, 1, 2].map((k) => { const j = 3 * idx[3 * i + k], [u, v] = local ? [pos[j], pos[j + 2]] : fr.toLocal(pos[j], pos[j + 2]); return [u, pos[j + 1], v]; }));
const slab = (() => { const a = buildStructures(RAIL, (x, z) => hf.getHeight(x, z)).arrays, B = new Builder(), env = { ground: (u, v) => hf.getHeight(...W(u, v)), south: (u) => at('1')(u)?.[2] ?? hf.getHeight(...W(u, 25)) }; for (const t of stationTasks(B, D, env, 'near', {})) t();
  const own = Object.values(B.parts).flatMap((p) => tris(p.pos, p.idx.subarray ? p.idx.subarray(0, p.ni) : p.idx.slice(0, p.ni), true)); return [...tris(a.position, a.index), ...own].filter((T) => T.some((P) => P[1] < 449) && T.some((P) => P[2] > 21.5 && P[2] < 81 && P[0] > 20 && P[0] < 215)); })();
const steps = (() => { const B = new MeshBuilder(), G = new MeshBuilder(); for (const w of STAIRS) meshWell(B, G, w, (x, z) => hf.getHeight(x, z), null); return { T: tris(B.pos, B.idx), glass: G.idx.length }; })();
/** The highest face of T at (u, v) below `from`. */
function top(T, u, v, from) {
  let best = -Infinity; for (const [a, b, c] of T) {
    if (Math.min(a[0], b[0], c[0]) > u || Math.max(a[0], b[0], c[0]) < u || Math.min(a[2], b[2], c[2]) > v || Math.max(a[2], b[2], c[2]) < v) continue;
    const e = (p, q) => (p[0] - u) * (q[2] - v) - (q[0] - u) * (p[2] - v), x = e(b, c), y = e(c, a), z = e(a, b), s = x + y + z; if (Math.abs(s) < 1e-9 || !((x >= 0 && y >= 0 && z >= 0) || (x <= 0 && y <= 0 && z <= 0))) continue;
    const h = (x * a[1] + y * b[1] + z * c[1]) / s; if (h < from && h > best) best = h;
  } return best;
}
test('the platforms are open over the stairs and ramps, and closed everywhere round them', () => {
  const bad = []; for (const { name, w, F, id } of each()) {
    for (let u = 0.2; u < F.cover - 0.1; u += 0.55) for (const v of [-F.inner + 0.15, 0, F.inner - 0.15]) { const [p, q] = L(F.at(u, v)), y = top(slab, p, q, w.y + 0.5), s = top(steps.T, p, q, w.y + 0.5); if (y > F.floor(u) + 0.05) bad.push(`${id}: the platform lies over it at ${u.toFixed(1)}, ${v.toFixed(1)}`); if (Math.abs(s - F.floor(u)) > 0.2) bad.push(`${id}: stair at ${s.toFixed(2)} for ${F.floor(u).toFixed(2)}, ${u.toFixed(1)} m along`); }
    const [u0, u1, h] = cut(F, 0.08); for (const [u, v] of [...Array.from({ length: 14 }, (_, k) => u0 + ((u1 + 0.25 - u0) * k) / 13).flatMap((u) => [[u, -h], [u, h]]), ...[-0.9, 0, 0.9].flatMap((v) => [[u0, v], [u1 + 0.25, v]])]) { const [p, q] = L(F.at(u, v)), y = top(slab, p, q, w.y + 0.5); if (name === '1' && q < 22.05) continue; if (Math.abs(y - w.y) > 0.05) bad.push(`${id}: a gap in the platform beside it at ${u.toFixed(1)}, ${v.toFixed(2)} (${y.toFixed(2)})`); }
  }
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} places`);
});
test('the ground is cut away in the open stairs, with few holes: they lie side by side in one square of the ground', async () => {
  const slots = () => Array.from({ length: HOLE_SLOTS }, () => ({ x: 0, y: 0, z: 0, w: 0, set(x, y, z, w) { Object.assign(this, { x, y, z, w }); } })), U = { uHoleA: { value: slots() }, uHoleB: { value: slots() }, uHoleC: { value: slots() }, uHoleN: { value: 0 } }; await loadGroundHoles(assets, U);
  const n = (k) => U[k].value, bad = []; for (const { F, w, id } of each()) for (let u = 0.3; u < F.cover - 0.1; u += 0.5) for (const v of [-F.inner + 0.05, 0, F.inner - 0.05]) {
    const [x, z] = F.at(u, v), y = hf.getHeight(x, z); if (y < F.floor(u) - 0.02) continue;       // (it lies under the first steps)
    let open = false; for (let k = 0; k < U.uHoleN.value && !open; k++) { const a = n('uHoleA')[k], b = n('uHoleB')[k], l = Math.hypot(a.z - a.x, a.w - a.y), dx = (a.z - a.x) / l, dz = (a.w - a.y) / l, t = (x - a.x) * dx + (z - a.y) * dz, s = (z - a.y) * dx - (x - a.x) * dz; open = t >= 0 && t <= l && Math.abs(s) < b.x && y < b.y; }
    if (!open) bad.push(`${id}: ground at ${u.toFixed(1)}, ${v.toFixed(1)}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`); for (const [x0, z0] of [[-499, -499], [-499, -249]]) assert.ok(holesIn(U, [{ x0, x1: x0 + 250, z0, z1: z0 + 250 }]).uHoleN.value <= 16, 'too many holes in one square');
});
test('round every cut stands a wall of concrete 0.88 m high with a steel rail on it at 1.08 m, open where one goes down', () => {
  for (const { w, F, id } of each()) {
    const near = (u, v, r) => { const [p, q] = L(F.at(u, v)); return steps.T.flat().filter((P) => Math.hypot(P[0] - p, P[2] - q) < r).map((P) => P[1] - w.y); };
    for (const u of [F.cover * 0.3, F.cover * 0.7]) for (const s of w.platform === '1' ? [1] : [-1, 1]) { const H = near(u, s * (F.hw - 0.1), 1.3), hi = Math.max(...H); assert.ok(Math.abs(hi - 1.08) < 0.03, `${id}: rail at ${hi.toFixed(2)}`); assert.ok(H.some((h) => Math.abs(h - 0.88) < 0.02), `${id}: no wall`); }
    assert.ok(near(F.cover + 0.1, 0, 1.6).some((h) => Math.abs(h - 1.08) < 0.03), `${id}: no rail across its closed end`); assert.ok(!near(0, 0, F.inner - 0.2).some((h) => h > 0.06), `${id}: something stands in its mouth`);
  }
  assert.equal(steps.glass, 0, 'no glass on them');
});
test('no column of a roof stands in a stair', () => {
  for (const { F, w, id } of each()) for (const c of canopyColumns(D)) { const [x, z] = W(c.u, c.v), u = (x - w.a[0]) * F.tx + (z - w.a[1]) * F.tz, v = (x - w.a[0]) * F.rx + (z - w.a[1]) * F.rz; assert.ok(!(u > -0.8 && u < F.cover - 0.2 && Math.abs(v) < F.inner), `${id}: ${c.kind} at ${c.u}, ${c.v.toFixed(2)}`); }
});
test('the portals of the hall stand in the walls of the two ramps', () => {
  for (const name of ['3-4', '7-8']) { const F = wellFrame(way(name, 85)), P = canopyColumns(D).filter((c) => c.kind === 'portal' && c.row === name); assert.equal(P.length, 2); for (const c of P) { const [x, z] = W(c.u, c.v), v = (x - way(name, 85).a[0]) * F.rx + (z - way(name, 85).a[1]) * F.rz; assert.ok(Math.abs(Math.abs(v) - (F.hw - F.wall / 2)) < 0.06, `${name}: ${v.toFixed(2)}`); } }
});

// ---- on the bicycle
test('from the street down into an underpass and up to every platform, by each stair and each ramp, and back again', () => {
  const WEST = SUB.find((s) => s.id === 'gare-ouest').lines[1], bad = [], floorAt = (x, z, y) => world.groundAt(x, z, y, {}).y;
  for (const { name, row, w, F, id } of each()) {
    const west = row[2] < 100, y0 = foot(w)[1], [u1, v1] = L(F.at(F.L, 0)), P = [], turn = 2.4;
    if (west) for (let k = 1; k < 60; k++) { const p = WEST.at((WEST.L * k) / 60, 0, {}); if (L([p.x, p.z])[1] < v1 - turn) P.push([p.x, p.z, WEST.height((WEST.L * k) / 60)]); }
    else for (let v = -36; v < v1 - turn; v += 2) { const [x, z] = W(v > 0 && v < 25 ? 189.6 : row[2] > 185 ? 188.4 : 182.9, v); if (v < 0 || v > 4 && v < 23 || v > 28) P.push([x, z, floorAt(x, z, 444.6)]); }        // (past the stair from the hall over it)
    const u0 = L(P.at(-1))[0], r = Math.min(turn, Math.abs(u1 - u0)) * Math.sign(u1 - u0); for (let a = 0; a <= 90; a += 15) { const t = (a * Math.PI) / 180; P.push([...W(u0 + r * (1 - Math.cos(t)), v1 - turn * (1 - Math.sin(t))), y0]); }       // (a quarter turn into the stair)
    const s = Math.sign(row[2] - row[0]); P.push([...F.at(foot(w)[0], 0), y0], [...F.at(0, 0), w.y], [...W(row[0] - s * 1.3, L(w.a)[1]), w.y]);
    for (const [dir, Q] of [['up', P], ['down', [...P].reverse()]]) { const r = ride(Q); if (!r.ok) bad.push(`${id} ${dir}: ${r.why}`); }
  }
  assert.deepEqual(bad, []);
});
test('on the islands one gets everywhere along the platform, and nowhere onto the tracks nor over the wall of a stair', () => {
  for (const name of ['3-4', '5-6', '7-8']) {
    const p = at(name), pts = D.platforms.find((q) => q.name === name).pts, [west, east] = [pts[0][0], pts.at(-1)[0]], P = RAIL.platforms.find((q) => q.name === name), side = (A) => Array.from({ length: A.length / 3 }, (_, i) => fr.toLocal(A[3 * i], A[3 * i + 1])), ring = [...side(P.L), ...side(P.R).reverse()].flat(), S = 0.25, u0 = west - 12, v0 = 30, key = (i, j) => i * 4096 + j, W0 = way(name, WAYS[name][1][0]), [us, vs] = L(W0.a), todo = [[Math.round((us + 1.3 - u0) / S), Math.round((vs - v0) / S)]], been = new Set([key(...todo[0])]), F = of(name).map((w) => [w, wellFrame(w)]);
    let over = null, lo = Infinity, hi = -Infinity; const y = (u) => p(Math.min(east, Math.max(west, u)))[2];
    while (todo.length && !over) {
      const [i, j] = todo.pop(), u = u0 + i * S, v = v0 + j * S; lo = Math.min(lo, u); hi = Math.max(hi, u); if (!pointInRing(u, v, ring)) { over = `u ${u.toFixed(1)} v ${v.toFixed(1)}`; break; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = [i + a, j + b], k = key(...q); if (been.has(k)) continue; been.add(k); const uu = u0 + q[0] * S, vv = v0 + q[1] * S, [x, z] = W(uu, vv); if (world.collide(x, z, 0.3, y(uu), {}).hit) continue;
        // (into a stair only through its mouth: there the walk stops, the rides above go on)
        if (F.some(([w, f]) => { const s = (x - w.a[0]) * f.tx + (z - w.a[1]) * f.tz, t = (x - w.a[0]) * f.rx + (z - w.a[1]) * f.rz; if (!(s > 0.4 && s < f.cover - 0.1 && Math.abs(t) < f.inner)) return false; if (s > 1) over = `through the wall of a stair at u ${uu.toFixed(1)} v ${vv.toFixed(1)}`; return true; })) continue; todo.push(q); }
    }
    assert.equal(over, null, `${name}: beyond the edge`); assert.ok(lo < west + 3 && hi > east - 3, `${name}: from ${lo.toFixed(0)} to ${hi.toFixed(0)} of ${west} to ${east}`);
  }
});
test('the wheels stand on the asphalt of the islands', () => {
  const bad = []; for (const name of ['3-4', '5-6', '7-8']) { const p = at(name), pts = D.platforms.find((q) => q.name === name).pts, F = of(name).map((w) => [w, wellFrame(w)]); for (const u of [pts[0][0] + 0.7, ...Array.from({ length: Math.floor((pts.at(-1)[0] - pts[0][0] - 1.4) / 2.3) }, (_, k) => pts[0][0] + 3 + 2.3 * k), pts.at(-1)[0] - 0.7]) for (const f of [-0.4, -0.2, 0, 0.2, 0.4]) { const [m, w, y] = p(u), v = m + f * w, [x, z] = W(u, v); if (F.some(([q, k]) => { const s = (x - q.a[0]) * k.tx + (z - q.a[1]) * k.tz, t = (x - q.a[0]) * k.rx + (z - q.a[1]) * k.rz; return s > -0.7 && s < k.cover + 0.4 && Math.abs(t) < k.hw + 0.05; })) continue; const g = world.groundAt(x, z, y + 0.4, {}).y; if (Math.abs(g - y) > 0.03) bad.push(`${name} u ${u.toFixed(1)} v ${v.toFixed(1)}: ${(g - y).toFixed(2)}`); } }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`);
});

// ---- the central passage and its lifts
// (the map has the first two up to 1.5 m farther south; in photos of 2011 and 2019 they stand in line with the stairs: glass towers 2 m by 2.2 m over shafts of 2 m by 2.65 m)
const LIFTS = { '3-4': [185.3, 45.1], '5-6': [185.3, 60.25], '7-8': [187.5, 74.6] };
test('the central passage is a hall 10.6 m wide from the square to the far side of the tracks; where the stair comes down in it a way of 3 m stays along its eastern wall', () => {
  for (let v = -40; v < 78; v += 0.5) for (const u of [181.2, 182.4, 190.3]) { if (u < 188 && v > 5.6 && v < 21.9) continue; const [x, z] = W(u, v), g = world.groundAt(x, z, 444.5, {}); assert.ok(g.y > 443.4 && g.y < 444.4, `floor at ${g.y.toFixed(2)}, ${u}, ${v}`); assert.ok(!world.collide(x, z, 0.35, g.y + 0.02, {}).hit, `against ${world.collide(x, z, 0.35, g.y + 0.02, {}).id} at ${u}, ${v}`); }
});
test('three lifts stand in it and come up on the islands: solid below and above, room to pass on both sides', () => {
  const S = SUB.find((s) => s.id === 'gare').lifts; assert.equal(S.length, 3); for (const p of Object.values(LIFTS)) assert.ok(S.some((s) => Math.hypot(...L(s).map((c, k) => c - p[k])) < 0.03 && s[5] === 2 && s[6] === 2.65), `no shaft in the passage under ${p}`);
  for (const [name, [u, v]] of Object.entries(LIFTS)) { const y = at(name)(u); for (const g of [y[2], 443.75]) for (const [a, b] of [[-1.3, 0], [1.3, 0], [0, -1.4], [0, 1.4]]) { const [x, z] = W(u + a, v + b); assert.ok(world.collide(x, z, 0.4, g, {}).hit, `${name}: nothing at ${a}, ${b}, height ${g}`); }
    for (const s of [-1, 1]) assert.ok(!world.collide(...W(u, y[0] + s * (y[1] / 2 - 0.76)), 0.3, y[2], {}).hit, `${name}: no way past the lift`); }
});

test('the glass towers over them: 2 m by 2.2 m, the door to the east with nothing before it, bars at the height of the knees along the south and the west side', () => {
  const B = new Builder(); buildQuays(B, D, 'near'); const P = Object.values(B.parts).flatMap((p) => Array.from({ length: p.n }, (_, i) => [p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]]));
  for (const [name, [u, v]] of Object.entries(LIFTS)) {
    const y = at(name)(u)[2], own = P.filter(([a, h, b]) => Math.abs(a - u) < 1.4 && Math.abs(b - v) < 1.6), high = own.filter((p) => Math.abs(p[1] - 452.2) < 0.01), low = own.filter((p) => p[1] > y + 0.25 && p[1] < y + 0.75);
    for (const [k, w] of [[0, 1], [2, 1.1]]) for (const s of [-1, 1]) assert.ok(Math.abs(Math.max(...high.map((p) => s * (p[k] - [u, 0, v][k]))) - w) < 0.03, `${name}: the tower is not ${2 * w} m ${k ? 'long' : 'wide'}`);
    assert.equal(low.filter(([a, , b]) => a > u + 1.04 || b < v - 1.14).length, 0, `${name}: something before the door`); for (const [side, f] of [['south', ([, , b]) => b > v + 1.14], ['west', ([a]) => a < u - 1.04]]) assert.ok(low.filter(f).length > 20, `${name}: no bars to the ${side}`);
  }
});

// ---- what the passages are fitted out with (photo of 2020: red panels with lit pictures 2.7 x 1.3 m, "5 | 6" on the wall of the arm, a board with the next trains under the ceiling)
const off = ([x, z], { a, b }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
const PASSAGES = SUB.filter((s) => ['gare', 'gare-ouest'].includes(s.id));
test('every arm says which platform it leads to, on both of its walls', () => {
  let n = 0;
  for (const s of PASSAGES) for (const l of s.lines) { if (l.to) n++; }
  assert.equal(n, 13);
  for (const { name, row, w, id } of each()) {
    const p = [w.b[0], w.b[1]], s = PASSAGES.find((q) => q.lines.some((l) => l.to && Math.hypot(l.P[0].x - p[0], l.P[0].z - p[1]) < 0.7)); assert.ok(s, `${id}: no arm at the foot, ${row[2]}`);
    const i = s.lines.findIndex((l) => l.to && Math.hypot(l.P[0].x - p[0], l.P[0].z - p[1]) < 0.7), l = s.lines[i], S = fittingsOf(s).signs.filter((q) => q.arm === i), walls = wallsOf(s), Q = {}; assert.equal(l.to, name, id);
    const spot = (q, m) => s.lines[q.line].at(m, q.side * s.lines[q.line].half, {}), beside = (q) => { const c = spot(q, (q.s0 + q.s1) / 2); l.locate(c.x, c.z, Q); assert.ok(Math.abs(Q.t) > l.half - 0.02 && Math.abs(Q.t) < l.half + 0.8 && Q.over < 0.1, `${id}: a sign far from its arm`); return Math.sign(Q.t); };
    assert.deepEqual(S.map(beside).sort(), [-1, 1], `${id}: ${S.length} signs`);
    for (const q of S) for (const m of [q.s0, q.s1]) { const c = spot(q, m); assert.equal(q.to, name); assert.ok(m > 0.1 && Math.min(...walls.map((e) => off([c.x, c.z], e))) < 0.03, `${id}: a sign without a wall at ${m.toFixed(2)}`); assert.ok(q.y0 > 1.7 && q.y1 < s.h - 0.1); }
  }
});
test('red panels and lit pictures hang on walls, clear of the arms, and three doors open into the shafts of the lifts, a fourth into the lift from the hall over it', () => {
  const s = SUB.find((q) => q.id === 'gare'), { panels, boxes, doors, boards } = fittingsOf(s), walls = wallsOf(s); assert.ok(panels.length >= 4 && boxes.length >= 8);
  for (const p of [...panels, ...boxes]) for (let m = p.s0 - 0.6; m <= p.s1 + 0.6; m += 0.2) { const l = s.lines[p.line ?? 0], c = l.at(m, p.side * l.half, {}); assert.ok(Math.min(...walls.map((e) => off([c.x, c.z], e))) < 0.03, `no wall behind a panel at ${m.toFixed(1)}, side ${p.side} of line ${p.line ?? 0}`); }
  for (const p of panels) { const B = boxes.filter((b) => !b.line && b.side === p.side && b.s1 > p.s0 && b.s0 < p.s1).sort((a, b) => a.s0 - b.s0); assert.ok(B.length >= 2); B.forEach((b, k) => { assert.ok(b.s0 > p.s0 + 0.3 && b.s1 < p.s1 - 0.3, 'a picture over the edge of its panel'); if (k) assert.ok(b.s0 > B[k - 1].s1 + 0.2, 'two pictures in one place'); }); }
  assert.equal(doors.length, 4); const [ex, ez] = [0, 1].map((k) => (doors[3].a[k] + doors[3].b[k]) / 2), [eu, ev] = L([ex, ez]); assert.ok(eu > 186.6 && eu < 187.6 && Math.abs(ev - 6.05) < 0.1 && Math.min(...walls.map((e) => off([ex, ez], e))) < 0.03 && !world.collide(ex + doors[3].nx * 0.9, ez + doors[3].nz * 0.9, 0.5, doors[3].y + 0.02, {}).hit, `the fourth door at ${eu.toFixed(1)}, ${ev.toFixed(1)}`); for (const d of doors.slice(0, 3)) { const x = (d.a[0] + d.b[0]) / 2, z = (d.a[1] + d.b[1]) / 2; assert.ok(Math.min(...walls.filter((e) => e.lift === 2).map((e) => off([x, z], e))) < 0.05, 'a door beside its shaft'); assert.ok(!world.collide(x + d.nx * 0.9, z + d.nz * 0.9, 0.5, d.y + 0.02, {}).hit, 'the way to a lift is barred'); }
  for (const b of boards) assert.ok(b.y0 > 2 && b.y1 <= s.h + 0.01, 'a board at the height of the heads');
});
test('the floor of the hall is drawn in strips narrow enough for the light of its lamps', () => {
  const { pos: P, mat: M, idx: I } = buildSubway(SUB.find((q) => q.id === 'gare'), hf).inside; let worst = 0, n = 0;
  for (let i = 0; i < I.length; i += 3) { const T = [0, 1, 2].map((k) => I[i + k]); if (M[3 * T[0]] !== FLOOR && M[3 * T[0]] !== 7) continue; n++; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) worst = Math.max(worst, Math.hypot(P[3 * T[a]] - P[3 * T[b]], P[3 * T[a] + 2] - P[3 * T[b] + 2])); }
  assert.ok(n > 1000 && worst < 2, `${n} triangles, the longest side ${worst.toFixed(1)} m`);
});
test('no ballast of the tracks beside it reaches into a stair', () => {
  const { position: P, index: I } = buildBallast(RAIL.tracks, (x, z) => hf.getHeight(x, z), RAIL.platforms.flatMap((p) => p.open)), bad = [];
  for (const { w, F, id } of each()) {
    const [x0, z0] = w.a, T = [], r = F.L + 6;
    for (let k = 0; k < I.length; k += 3) { const Q = [0, 1, 2].map((e) => [P[3 * I[k + e]], P[3 * I[k + e] + 2]]); if (Q.some(([x, z]) => Math.hypot(x - x0, z - z0) < r)) T.push(Q); }
    assert.ok(T.length > 50, `${id}: no track beside it`);
    for (let u = 0.1; u < F.cover; u += 0.4) for (const v of [-F.inner + 0.03, -0.5, 0.5, F.inner - 0.03]) { const p = F.at(u, v), hit = T.some((Q) => { const s = [0, 1, 2].map((k) => { const a = Q[k], b = Q[(k + 1) % 3]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }); return s.every((e) => e > 0) || s.every((e) => e < 0); }); if (hit) bad.push(`${id}: at ${u.toFixed(1)}, ${v.toFixed(2)}`); }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} places`);
});
test('the arms leave their passage along the stair', () => {
  for (const { w, id } of each()) { const m = PASSAGES.flatMap((s) => s.mouths).map((q) => ({ q, d: Math.hypot(q.x - w.b[0], q.z - w.b[1]) })).sort((a, b) => a.d - b.d)[0].q, l = Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]); assert.ok((m.ux * (w.a[0] - w.b[0]) + m.uz * (w.a[1] - w.b[1])) / l > 0.99, `${id}: ${m.ux}, ${m.uz}`); }
});

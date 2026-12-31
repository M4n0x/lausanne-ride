// What stands on the museums' square west of the station (w30): fourteen round slabs, as if cut out of the ground and laid down askew, to sit on, six of them planted over; the green engine;
// ten slim lamps, seven more of them on the avenue over the arches. Slabs: laser survey of 2025 (places, tilt), aerial photo of 2023 (size, planks), photos of 2019 to 2026 for the look, for
// the two beside the turntable and for what is planted. Engine: three photos of December 2019 and the laser. Lamps: laser, aerial photo, photo of 2025. The photos were looked at only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { parseCover, classAt, KIND } from '../src/world/terrain/cover.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { parseProps } from '../src/world/props/format.js';
import { placements } from '../src/world/props/index.js';
import { buildModel } from '../src/world/props/geometry.js';
import { PARK } from '../src/world/props/parks.js';
import { look } from './rays.js';
import { turned } from './turned.js';

const { SQUARE = {}, slabPlants = () => [], bedPlants = () => [] } = await import('../src/world/props/museum-square.js').catch(() => ({}));
const data = parseProps(JSON.parse(fs.readFileSync(new URL('../public/data/props/props.json', import.meta.url)))), { world, heightfield: hf } = await loadWorld();
const ground = (x, z) => hf.getHeight(x, z), RAD = Math.PI / 180, items = placements(data, ground).filter(([k]) => SQUARE[k]);
/** The thing that stands within `far` m of (x, z), as triangles in the world with colour and layer. */
const model = new Map();
function thing(x, z, far = 0.35) {
  const it = items.find((q) => Math.hypot(q[1] - x, q[3] - z) < far); if (!it) return null;
  const [kind, X, Y, Z, h] = it, c = Math.cos(h), s = Math.sin(h);
  if (!model.has(kind)) model.set(kind, buildModel(kind, true));
  const g = model.get(kind), P = g.attributes.position.array, C = g.attributes.color.array, S = g.attributes.surf.array, T = [];
  for (let i = 0; i < P.length / 9; i++) { const t = []; for (let k = 0; k < 3; k++) { const [u, v, w] = [0, 1, 2].map((j) => P[9 * i + 3 * k + j]); t.push(X + u * c - w * s, Y + v, Z + u * s + w * c); } T.push(Object.assign(t, { part: S[12 * i + 2], col: [...C.slice(9 * i, 9 * i + 3)] })); }
  return { kind, X, Y, Z, h, T };
}
const down = (T, x, z) => { const q = look(T, [x, 460, z], [0, -1, 0], 14); return q && { ...q, y: 460 - q.t }; };
const to = (h) => [Math.sin(h * RAD), -Math.cos(h * RAD)];      // the way a compass heading points, in x and z
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], plank = (q) => Boolean(q) && lum(q.col) > 0.15 && q.col[0] > 1.25 * q.col[2];      // (weathered wood: red over blue 1.4 of the concrete's beside it)

/** x, z, radius; top of the concrete over the ground in the middle, m of rise per m, where it rises to; on five of them planks: the side they lie on, how far they reach over the middle (share of the
 *  radius); six are planted (the laser saw the top of the plants; their concrete from photos of 2022, bare still, and of 2025 and 2026). */
const SLABS = [[-689.1, -459.7, 1.45, 0.48, 0.09, 320, 'green'], [-684.4, -460.3, 2.35, 0.47, 0.048, 57, 212, 0.14], [-680.4, -456.7, 1.7, 0.53, 0.172, 61, 199, 0.24], [-664.9, -449.5, 1.45, 0.5, 0.054, 174, 'green'],
  [-659.7, -445.1, 2.9, 0.58, 0.107, 331, 187, -0.38], [-633.4, -439.3, 3.05, 0.72, 0.119, 1, 'green'], [-638.5, -436.3, 1.45, 0.47, 0.126, 241, 'green'], [-603.1, -429.1, 1.45, 0.46, 0.109, 35, 'green'], [-582.1, -418.2, 1.7, 0.45, 0.073, 332],
  [-576.5, -417.3, 2.35, 0.48, 0.121, 82, 222, 0.29], [-516.0, -385.5, 1.74, 0.52, 0.165, 270, 40, 0.3], [-511.4, -381.3, 3.0, 0.4, 0.112, 132], [-741.5, -487.25, 2.35, 0.48, 0.028, 262], [-758.1, -458.6, 2.4, 0.5, 0.129, 130, 'green']];

test('fourteen round slabs lie on the square, each as large, as high and as askew as it was measured', () => {
  for (const [x, z, r, top, slope, rise, side] of SLABS) {
    const o = thing(x, z), green = side === 'green'; assert.ok(o, `no slab at ${x}, ${z}`);
    const [a, b] = to(rise), g = ground(x, z), y = (u, v) => Math.max(...[[0, 0], [0.015, 0], [-0.015, 0], [0, 0.015], [0, -0.015]].map(([e, f]) => down(o.T, x + a * (u + e) - b * (v + f), z + b * (u + e) + a * (v + f))?.y ?? -1)), mid = y(0.02, 0.01);      // (the highest of five points: one of them may lie in a slit between two planks)
    if (green) assert.ok(mid - g - top > 0.1 && mid - g - top < 0.3, `${x}, ${z}: plants ${(mid - g - top).toFixed(2)} m high`);
    else assert.ok(Math.abs(mid - g - top) < 0.05, `${x}, ${z}: top ${(mid - g).toFixed(2)} m over the ground, measured ${top}`);
    const k = (y(0.8 * r, 0) - y(-0.8 * r, 0)) / (1.6 * r), q = (y(0, 0.8 * r) - y(0, -0.8 * r)) / (1.6 * r);
    assert.ok(Math.abs(k - slope) < (green ? 0.05 : 0.012) && Math.abs(q) < (green ? 0.05 : 0.012), `${x}, ${z}: rises by ${k.toFixed(3)} there, ${q.toFixed(3)} across it; measured ${slope}`);
    for (let d = 7; d < 360; d += 30) { const [c, s] = to(d), at = (R) => down(o.T, x + c * R, z + s * R)?.y ?? -1; assert.ok(at(r - 0.07) > g && at(r + (green ? 0.25 : 0.07)) < g + 0.02, `${x}, ${z}: not ${r} m wide at ${d} degrees`); }
  }
  assert.equal(items.filter(([k]) => /^seatSlab/.test(k)).length, SLABS.length);
});

test('they look like lumps of the ground: smooth concrete on top, an upright rim that ends ragged, brown earth with stones under it that lies on the asphalt', () => {
  for (const [x, z, r, top, slope, rise, side] of SLABS) {
    const o = thing(x, z), g = ground(x, z), edge = [], back = [], hang = side === 'green' ? 0.2 : 0.09; let earth = 0, n = 0, all = 0, bare = 0;      // (plants hang over the edge by a hand)
    for (let d = 4; d < 360; d += 8) {
      const [c, s] = to(d), rim = top + slope * r * Math.cos((d - rise) * RAD), from = (y) => look(o.T, [x + c * (r + 2), g + y, z + s * (r + 2)], [-c, 0, -s], 2 * r + 4), pale = (q) => q && lum(q.col) > 0.3;
      if (rim > hang + 0.03) { const q = from(rim - 0.09); assert.ok(q && q.t < 2.05 && q.t > 1.85, `${x}, ${z}: no rim at ${d} degrees`); all++; if (pale(from(rim - hang))) bare++; }
      let low = rim - hang; while (low > 0.01 && pale(from(low))) low -= 0.02;
      if (low > 0.03) { edge.push(rim - low); const q = from(low - 0.02); n++; if (q && q.t < 2 + r) { earth++; back.push(q.t - 2); } }
    }
    assert.ok(bare >= (side === 'green' ? 0.6 : 0.95) * all, `${x}, ${z}: the concrete shows at ${bare} of ${all} places`);
    if (n < 12) continue;      // (a low one, whose rim reaches the ground nearly all round)
    const mean = edge.reduce((a, b) => a + b, 0) / n, spread = Math.sqrt(edge.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    assert.ok(mean > 0.2 && mean < 0.45 && spread > 0.035 && Math.min(...edge) > 0.09, `${x}, ${z}: rim ${mean.toFixed(2)} m deep, varying by ${spread.toFixed(3)}`);
    assert.ok(earth > 0.9 * n && Math.max(...back) < 0.75 * r, `${x}, ${z}: earth under the rim at ${earth} of ${n} places, up to ${Math.max(...back).toFixed(2)} m behind it`);
    // it lies on the ground: somewhere under the middle it reaches it, all round at half its radius one cannot look through
    for (let d = 0; d < 360; d += 45) { const [c, s] = to(d), q = look(o.T, [x + c * (r + 1), g + 0.05, z + s * (r + 1)], [-c, 0, -s], 2 * r + 2); assert.ok(q && q.t < 1 + 0.75 * r, `${x}, ${z}: one looks through under it at ${d} degrees`); }
  }
});

test('on five of them planks cover a part of the top, laid side by side along its straight edge', () => {
  for (const [x, z, r, , , , side, reach] of SLABS) {
    const o = thing(x, z), wood = (u, v) => plank(down(o.T, x + u, z + v));
    if (side === undefined || side === 'green') { for (let k = 0; k < 40; k++) { const a = k * 2.4, q = r * 0.95 * Math.sqrt((k + 0.5) / 40); assert.ok(!wood(q * Math.cos(a), q * Math.sin(a)), `${x}, ${z}: planks on a slab of plain concrete`); } continue; }
    const [a, b] = to(side); let planks = 0, dark = 0;
    for (const t of [-0.6, -0.2, 0.3, 0.6]) for (const [e, is] of [[0.1, true], [-0.1, false]]) { const d = -reach * r + e, u = a * d - b * t * r, v = b * d + a * t * r; if (Math.hypot(d, t * r) < 0.95 * r) assert.equal(wood(u, v), is, `${x}, ${z}: ${is ? 'no plank' : 'a plank'} ${e} m beside the straight edge`); }
    for (let d = -reach * r + 0.02; d < 0.93 * r; d += 0.004) { const q = down(o.T, x + a * d, z + b * d); if (plank(q)) planks++; else dark++; }
    assert.ok(dark > 0.02 * planks && dark < 0.2 * planks, `${x}, ${z}: gaps between the planks ${(dark / planks).toFixed(3)}`);
  }
});

test('six of them are planted: a thick mat of low green that hangs over the edge, tufts of pale grass in it; nothing grows on the others', () => {
  const all = slabPlants(ground), of = new Map(SLABS.map((s) => [s, []]));
  for (const p of all) { const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, s = SLABS.find((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.15); assert.ok(s, `a plant beside the slabs at ${x.toFixed(1)}, ${z.toFixed(1)}`); of.get(s).push(p); }
  for (const [s, own] of of) {
    const [x, z, r, top, slope, rise, side] = s, g = ground(x, z), [a, b] = to(rise), plane = (u, v) => g + top + slope * (u * a + v * b);
    if (side !== 'green') { assert.equal(own.length, 0, `plants on the bare slab at ${x}, ${z}`); continue; }
    for (const p of own) for (const [u, v, y] of [[p.x0, p.z0, p.base[0]], [p.x1, p.z1, p.base[1]]]) assert.ok(y - plane(u - x, v - z) < 0.06 && y - plane(u - x, v - z) > -0.22, `a plant ${(y - plane(u - x, v - z)).toFixed(2)} m off its slab at ${x}, ${z}`);
    let n = 0, over = 0; for (let u = -r; u <= r; u += 0.1) for (let v = -r; v <= r; v += 0.1) if (Math.hypot(u, v) < r) { n++; if (own.some((p) => { const ex = p.x1 - p.x0, ez = p.z1 - p.z0, t = Math.max(0, Math.min(1, ((x + u - p.x0) * ex + (z + v - p.z0) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x + u - p.x0 - t * ex, z + v - p.z0 - t * ez) < p.width / 2; })) over++; }
    assert.ok(over > 0.95 * n, `${x}, ${z}: ${(100 * over / n).toFixed(0)} % of it green`);
    assert.ok(own.some((p) => p.kind === 7) && own.filter((p) => p.kind === 3).length > 5 * own.filter((p) => p.kind === 7).length && Math.max(...own.map((p) => p.height)) < 1, 'low green, some tufts of grass');
    const q = down(thing(x, z).T, x + 0.3, z + 0.2); assert.ok(q.col[1] > 1.1 * q.col[0] && q.col[1] > 1.5 * q.col[2] && lum(q.col) < 0.08, `under the leaves dark green, not concrete: ${q.col.map((v) => v.toFixed(3))}`);
  }
  assert.ok(all.length < 420, `${all.length} plants`);
  assert.match(fs.readFileSync(new URL('../src/world/grass/index.js', import.meta.url), 'utf8'), /\.\.\.slabPlants\(/, 'the layer of the greens draws them');
});

// Aerial photo of 2023 (squares with earth at their corners, the shadows of the posts), photos of 2024 and April 2026 for what grows there; the map has the seven trees within 0.4 m and bollards for 30 bicycles.
const ALONG = [Math.cos(19 * RAD), Math.sin(19 * RAD)], beside = ([x, z], a, b) => [x + a * ALONG[0] - b * ALONG[1], z + a * ALONG[1] + b * ALONG[0]];      // a along the tracks to the east, b towards them
const BEDS = [[-787.12, -457.52], [-781.83, -460.03], [-779.67, -455.05], [-774.13, -457.54], [-772.15, -452.58], [-766.86, -455.05], [-764.43, -450.03]];
test('the seven young trees on the gravel over the railway stand in the middle of square planted beds, 1.6 m wide, their sides along the tracks', () => {
  const file = (n) => gunzipSync(fs.readFileSync(new URL(`../public/data/${n}`, import.meta.url))), raw = file(TREES_FILE), trees = parseTrees(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), cover = parseCover(file('terrain/cover.bin.gz')), all = bedPlants(ground); let n = 0;
  for (const at of BEDS) {
    const near = trees.filter((t) => Math.hypot(t.x - at[0], t.z - at[1]) < 2), own = all.filter((p) => Math.hypot(p.x0 - at[0], p.z0 - at[1]) < 1.3); n += own.length;
    assert.equal(near.length, 1, `trees at ${at}`); assert.ok(Math.hypot(near[0].x - at[0], near[0].z - at[1]) < 0.12 && near[0].type === 9 && near[0].height < 7.5, `a young tree in its middle: ${JSON.stringify(near[0])}`);
    for (const [a, b] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7], [0, 0.75], [0.75, 0]]) assert.equal(classAt(cover, ...beside(at, a, b)), KIND.bed, `earth at ${at}, ${a} / ${b}`);
    for (const [a, b] of [[0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95], [0.9, 0.9]]) assert.equal(classAt(cover, ...beside(at, a, b)), KIND.loose, `gravel round it at ${at}, ${a} / ${b}`);
    assert.ok(own.length >= 5 && own.every((p) => p.kind === 3), `${own.length} plants, all of them dark green (photos of September 2024 and April 2026)`);
    { const o = thing(...at, 0.05), g = ground(...at); assert.equal(o?.kind, 'treeBed', `edging at ${at}`); for (const [a, b] of [[0.8, 0], [-0.8, 0.3], [0.2, 0.8], [0, -0.8]]) { const y = down(o.T, ...beside(at, a, b))?.y; assert.ok(y > g + 0.03 && y < g + 0.14, `a low edging at ${at}, ${a} / ${b}: ${(y - g).toFixed(2)} m`); } assert.ok(!down(o.T, ...beside(at, 0.3, 0.3)), 'open in the middle'); }
    for (const p of own) { const [x, z] = [(p.x0 + p.x1) / 2 - at[0], (p.z0 + p.z1) / 2 - at[1]], a = x * ALONG[0] + z * ALONG[1], b = z * ALONG[0] - x * ALONG[1]; assert.ok(Math.max(Math.abs(a), Math.abs(b)) < 0.7 && Math.hypot(a, b) > 0.3, `beside the trunk, in the bed: ${a.toFixed(2)} / ${b.toFixed(2)}`); assert.ok(p.height > 0.15 && p.height < 0.65 && Math.abs(p.base[0] - ground(p.x0, p.z0)) < 0.05, `low: ${p.height}`); }
  }
  { const tall = BEDS.map((at) => Math.max(...all.filter((p) => Math.hypot(p.x0 - at[0], p.z0 - at[1]) < 1.3).map((p) => p.height))); assert.ok(tall[1] > 0.5 || Math.max(...tall) > 0.5, 'one bed with bushes'); assert.ok(tall.filter((h) => h < 0.42).length >= 4, `most of them low: ${tall.map((h) => h.toFixed(2))}`); }
  assert.equal(n, all.length, 'none anywhere else'); assert.match(fs.readFileSync(new URL('../src/world/grass/index.js', import.meta.url), 'utf8'), /\.\.\.bedPlants\(/, 'the layer of the greens draws them');
});
test('along the railway two rows of fifteen posts for bicycles stand on the gravel, a metre apart; between the rows one rides through', () => {
  const M = (a, b) => beside([-744.5, -437.5], a, b), at = [-45.275, -25.975].flatMap((a) => Array.from({ length: 15 }, (_, k) => M(a + 1.0054 * k, -1.25))), posts = data.bollards.filter((p) => { const [x, z] = [p.x + 744.5, p.z + 437.5], a = x * ALONG[0] + z * ALONG[1], b = z * ALONG[0] - x * ALONG[1]; return a > -50 && a < 2 && b > -14 && b < 1; });
  assert.equal(posts.length, 30); for (const [x, z] of at) assert.ok(posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.08), `a post at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  const [x, z] = at[7], [gx, gz] = M(-28.6, -1.25), y = ground(x, z); assert.ok(world.collide(x + 0.2, z, 0.3, y, {}).hit, 'a post stops one'); assert.ok(!world.collide(gx, gz, 0.6, ground(gx, gz), {}).hit, 'the way between the rows is free');
});

/** The engine: half its length, and at (u along, y up) the face one sees from the side, m from its middle plane. */
test('the green engine stands before the museum: two low noses, a cab in the middle, eight drums a side, as three photos and the laser give it', () => {
  const o = thing(-580.7, -403.51, 0.15); assert.ok(o && o.kind === 'greenEngine', 'the engine');
  const turn = ((o.h / RAD) % 180 + 180) % 180; assert.ok(Math.abs(turn - 27.5) < 1, `along ${turn.toFixed(1)} degrees`);
  const c = Math.cos(o.h), s = Math.sin(o.h), at = (u, w) => [o.X + u * c - w * s, o.Z + u * s + w * c], g = o.Y;
  const roof = (u, w = 0) => { const q = down(o.T, ...at(u, w)); return q ? q.y - g : 0; }, face = (u, y, k = 1) => { const p = at(u, 3 * k), q = look(o.T, [p[0], g + y, p[1]], [k * s, 0, -k * c], 3); return q ? 3 - q.t : 0; };
  for (const k of [-1, 1]) {
    for (const [u, y] of [[0, 3.31], [2.95, 3.31], [3.06, 3.23], [3.25, 2.764], [6.9, 2.764], [7.6, 2.655], [8.25, 2.54]]) assert.ok(Math.abs(roof(k * u) - y) < 0.03, `top at ${k * u}: ${roof(k * u).toFixed(2)}, measured ${y}`);
    assert.ok(roof(k * 8.55) === 0 && roof(k * 8.43) > 1, 'its length');
    for (const m of [-1, 1]) {
      for (const [u, y, w] of [[1, 2.2, 1.292], [2.9, 2.9, 1.292], [4.6, 2, 1.015], [7.9, 1.8, 1.015], [4.6, 1.1, 0.863], [2.3, 1.1, 0.863], [4.6, 0.3, 0.45], [2.3, 0.3, 0.45], [1.443, 0.7, 0.961], [3.143, 0.7, 0.961], [6.059, 0.7, 0.961], [7.784, 0.7, 0.961]])
        assert.ok(Math.abs(face(k * u, y, m) - w) < 0.02, `side at ${k * u}, ${y} m up: ${face(k * u, y, m).toFixed(3)}, measured ${w}`);
      let drums = 0, on = false; for (let u = -8.6; u < 8.6; u += 0.05) { const is = face(u, 0.12, m) > 0.9; if (is && !on) drums++; on = is; } assert.equal(drums, 8, 'drums on that side');
    }
  }
  const [x, z] = at(4.6, 1.015 + 0.3); assert.ok(world.collide(x, z, 0.45, ground(x, z), {}).hit, 'one rides into it');
  const green = down(o.T, ...at(0, 0)).col; assert.ok(green[1] > 1.6 * green[0] && green[1] > green[2] && lum(green) < 0.07 && lum(green) > 0.03, `dark green: ${green.map((v) => v.toFixed(3))}`);
});

const LAMPS = [[-552.7, -410.5], [-573.2, -418.7], [-593.7, -426.9], [-614.2, -435.1], [-634.7, -443.3], [-655.2, -451.5], [-675.7, -459.7], [-696.2, -467.9], [-717.8, -477.5], [-738.4, -485.8],
  // on the kerb of the avenue over the arches, every 12 m (aerial photo of 2023, laser, photo of 2026)
  [-746.1, -517.4], [-736.3, -510.5], [-725.7, -504.4], [-715.9, -497.75], [-705.7, -491.2], [-695.9, -485.4], [-685.5, -479.2]];
test('ten slim lamps stand in a row along the drive, seven more on the avenue over the arches: slate-grey columns, 6 m high, the light in their top', () => {
  for (const [x, z] of LAMPS) {
    const o = thing(x, z, 0.3); assert.ok(o && o.kind === 'squareLamp', `no lamp at ${x}, ${z}`);
    const top = Math.max(...o.T.flatMap((t) => [t[1], t[4], t[7]])) - o.Y, wide = Math.max(...o.T.filter((t) => t[1] - o.Y > 0.3).flatMap((t) => [Math.hypot(t[0] - o.X, t[2] - o.Z)]));
    assert.ok(Math.abs(top - 6) < 0.1 && wide > 0.09 && wide < 0.12, `${top.toFixed(2)} m high, ${(2 * wide).toFixed(2)} m thick`);
    for (const d of [22, 112, 202, 292]) {      // (glass all round, over it a cap)
      const [a, b] = to(d), at = (y) => lum(look(o.T, [x + 3 * a, o.Y + y, z + 3 * b], [-a, 0, -b], 4).col); assert.ok(at(5.5) > 0.5 && at(5.93) < 0.09 && at(5.1) < 0.09 && at(3) < 0.09 && at(3) > 0.03, `its light, seen from ${d} degrees`);
    }
    assert.ok(world.collide(x + 0.3, z, 0.45, ground(x, z), {}).hit, `one rides through the lamp at ${x}, ${z}`);
  }
  assert.equal(items.filter(([k]) => k === 'squareLamp').length, LAMPS.length);
});

/** What the laser of April 2025 saw of the serpent: x, z from (-770.43, -457.07), height over the ground. */
const COIL = [[-0.67, -1.21, 0.57], [-0.51, -1.42, 0.56], [-0.06, -2.01, 0.57], [0.48, -1.86, 0.59], [0.93, -1.61, 0.57], [1.23, -1.54, 0.56], [1.47, -1.17, 0.57], [1.5, -0.73, 0.56], [1.54, -0.44, 0.56], [1.41, -0.13, 0.59], [1.1, 0.1, 0.56], [-0.59, -0.62, 0.58], [-0.38, -1.72, 0.55]];
const TAIL = [[0.46, 0.26, 0.7], [0.03, 0.52, 0.79], [0.05, 0.72, 0.75], [0.23, 0.63, 0.7], [-0.13, 1.01, 0.69]];
const NECK = [[-1.03, 0.22, 1.03], [-1.65, 0.41, 1.55], [-1.82, 0.54, 1.78], [-1.92, 0.84, 1.86], [-1.7, 0.95, 2.08], [-1.54, 1.02, 2.18], [-1.45, 1.34, 2.23], [-1.06, 1.28, 2.35], [-0.78, 1.51, 2.34], [-0.59, 1.32, 2.38], [-0.7, 1.19, 2.35]];
const HEAD = [[-0.26, 0.93, 2.32], [-0.08, 1.08, 2.35], [0.12, 0.88, 2.23], [0.29, 0.6, 2.18], [0.48, 0.61, 2.13], [0.51, 0.94, 2.08], [0.45, 0.3, 2.09]];
test('the serpent of mosaics as the laser has it: a round seat, the tail on it, a neck that rises in the south-west and comes back overhead with a broad head', () => {
  const o = thing(-770.55, -457.32, 0.6); assert.ok(o && o.kind === 'mosaicSnake', 'the serpent'); const at = (u, v) => [-770.43 + u, -457.07 + v], off = [];
  for (const [n, L, tol] of [['coil', COIL, 0.1], ['tail', TAIL, 0.12], ['neck', NECK, 0.18], ['head', HEAD, 0.14]]) for (const [u, v, h] of L) { const [x, z] = at(u, v), q = look(o.T, [x, o.Y + (h < 1 ? 1.35 : 4), z], [0, -1, 0], 5), y = q ? (h < 1 ? 1.35 : 4) - q.t : NaN;      // (the tail lies under the head)
    if (!(Math.abs(y - h) < tol)) off.push(`${n} ${u}, ${v}: ${y?.toFixed(2)}, not ${h}`); }
  assert.deepEqual(off, []);
  assert.ok(!(down(o.T, ...at(0.42, -0.92))?.y - o.Y > 0.1), 'the ring is open in its middle'); for (const [u, v] of [[2.1, -0.9], [0.45, -2.6], [-1.2, -1.2], [-2.5, 0.8], [1.2, 0.9]]) assert.ok(!down(o.T, ...at(u, v)), `nothing at ${u}, ${v}`);
  const up = look(o.T, [...at(0.15, 0.85).slice(0, 1), o.Y + 0.95, at(0.15, 0.85)[1]], [0, 1, 0], 4); assert.ok(up && 0.95 + up.t > 1.5 && 0.95 + up.t < 1.85, `one stoops under its head: ${up && (0.95 + up.t).toFixed(2)} m`);
});
test('the serpent wears small tiles in dark red, olive, brown and grey, the top of its head yellow-green: none of the bright colours of a playground (photo of September 2024)', () => {
  const o = thing(-770.55, -457.32, 0.6), at = (u, v) => [-770.43 + u, -457.07 + v], mean = (L) => [0, 1, 2].map((k) => L.reduce((s, q) => s + q.col[k], 0) / L.length); assert.ok(o);
  const from = (h) => Array.from({ length: 9 }, (_, i) => { const [x, z] = at(-0.5 + 0.24 * i, -4); return look(o.T, [x, o.Y + h, z], [0, 0, 1], 5); }).filter(Boolean), belly = mean(from(0.4)), foot = mean(from(0.1)), head = mean([[0.1, 0.8], [0.3, 0.7], [0.2, 0.95], [0.45, 0.6], [0, 0.9]].map(([u, v]) => down(o.T, ...at(u, v))));
  assert.ok(belly[0] > 2.2 * belly[1] && belly[0] < 0.3, `the seat dark red on the side of the square: ${belly.map((v) => v.toFixed(2))}`); assert.ok(lum(foot) < 0.75 * lum(belly) + 0.01 && foot[0] < 2.6 * foot[1], `darker at its foot: ${foot.map((v) => v.toFixed(2))}`);
  assert.ok(head[1] > head[0] && head[1] > 2 * head[2] && lum(head) > 0.12, `its head yellow-green: ${head.map((v) => v.toFixed(2))}`);
  assert.ok(o.T.every((t) => Math.max(...t.col) < 0.5), 'no bright tile'); assert.ok(new Set(o.T.map((t) => t.col.map((v) => v.toFixed(3)).join())).size >= 7, 'tiles of many colours');
  const long = o.T.map((t) => Math.max(...[[0, 3], [3, 6], [6, 0]].map(([a, b]) => Math.hypot(t[a] - t[b], t[a + 1] - t[b + 1], t[a + 2] - t[b + 2])))).sort((a, b) => a - b); assert.ok(long[Math.floor(long.length * 0.9)] < 0.26, `small tiles: ${long[Math.floor(long.length * 0.9)].toFixed(2)} m`);
  const y = o.Y; assert.ok(world.collide(...at(0.45, -2.35), 0.3, y, {}).hit && world.collide(...at(-1.75, 1.0), 0.3, y, {}).hit, 'one rides neither over the seat nor through the neck'); assert.ok(!world.collide(...at(0.45, -3.1), 0.4, y, {}).hit, 'free before it');
});

test('the serpent of mosaics at the west end is a sculpture and a seat in one: no bench of the usual kind beside it', () => {
  const s = data.park.find((p) => p.kind === 'mosaicSnake'); assert.ok(s);
  assert.deepEqual(data.benches.filter((b) => Math.hypot(b.x - s.x, b.z - s.z) < 6), []);
});

test('the slabs stop a rider; the drive between the bands and the way before the museum stay free', () => {
  for (const [x, z, r] of SLABS) for (let d = 0; d < 360; d += 60) { const [c, s] = to(d), hit = (R) => world.collide(x + c * R, z + s * R, 0.4, ground(x + c * R, z + s * R), {}).hit; assert.ok(hit(r + 0.2), `one rides into the slab at ${x}, ${z}`); }
  for (let t = 0; t <= 1; t += 0.01) for (const [[x0, z0], [x1, z1]] of [[[-705, -451.3], [-590, -413.4]], [[-705, -466.6], [-693, -461.9]], [[-570, -412.5], [-495, -383]]]) { const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, q = world.collide(x, z, 0.4, ground(x, z), {}); assert.ok(!q.hit, `stopped by ${q.kind} ${q.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('every face looks the way it is lit; light enough near and far', () => {
  let near = 0, far = 0; assert.ok(Object.keys(SQUARE).length >= 16);
  for (const k of Object.keys(SQUARE)) {
    const [hi, lo] = [true, false].map((q) => { const g = buildModel(k, q); assert.match(turned({ position: g.attributes.position.array, normal: g.attributes.normal.array }), /^0 of /, `${k}, ${q ? 'near' : 'far'}`); return g.attributes.position.count / 3; }), of = data.park.filter((p) => p.kind === k).length;
    const [a, b] = k === 'greenEngine' || k === 'mosaicSnake' ? [2700, 520] : k === 'squareLamp' ? [220, 60] : [1000, 170]; assert.ok(hi <= a && lo <= b && hi > 1.5 * lo, `${k}: ${hi} triangles near, ${lo} far`); near += hi * of; far += lo * of;
    assert.ok(PARK[k] === SQUARE[k], k);
  }
  assert.ok(near < 15000 && far < 3000, `${near} near, ${far} far`);
});

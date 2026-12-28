// The tram as built (w19): its bed, the stops Port-Franc and EPSIC, what is painted on the slab. Sources of the numbers: src/world/metro/stops-plan.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { buildSchedule } from '../src/world/metro/sim.js';
import { carLayout, TYPES } from '../src/world/metro/vehicles.js';
import { planStructures, buildStatic, MeshBuilder } from '../src/world/metro/structures.js';
import { planStops, solids, strips, GAP, KERB, RAIL, CLEAR } from '../src/world/metro/stops-plan.js';
import { meshStop } from '../src/world/metro/stops.js';
import { sections, tramBed, BARS, HALF } from '../src/world/metro/bed.js';
import { TILES } from '../src/world/metro/stops-atlas.js';
import { parseProps } from '../src/world/props/format.js';
import { streets } from '../pipeline/trees/streets.mjs';
import { loadWorld } from '../src/robot/load-world.js';
import { placeOn } from '../src/robot/mission.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const data = read('metro/metro.json'), line = data.lines.find((l) => l.id === 't5'), hf = await Heightfield.load();
const H = (x, z) => hf.getHeight(x, z), stops = planStops(data, H), S = sections(line.bed);
const NO = ['footway', 'path', 'steps', 'pedestrian', 'platform', 'cycleway'];
const street = () => streets(read('roads/roads.json').ways.filter((w) => !NO.includes(w.kind) && !w.bridge));
const world = loadWorld();
/** m from the middle of the nearer track, both tracks together */
const fromTracks = (() => { const P = line.tracks.map((t) => Array.from({ length: t.flags.length }, (_, i) => [t.pts[3 * i], t.pts[3 * i + 1]]).filter(([x]) => x > -1260)); return (x, z) => { let d = Infinity; for (const p of P) for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], ux = p[i + 1][0] - ax, uz = p[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return d; }; })();

test('tram stops: two platforms each, as long as measured, 0.25 to 0.31 m over their rails, 1.42 m from the middle of the track', () => {
  assert.deepEqual(stops.map((s) => s.name), ['Port-Franc', 'EPSIC']);
  const want = { 'Port-Franc': [[-530.5, -893.8], [-571.5, -908.9], 43.8], EPSIC: [[-984.2, -1028.2], [-1021.8, -1036.2], 38.4] };
  for (const s of stops) for (const q of s.sides) {
    const [east, west, long] = want[s.name];
    assert.ok(Math.abs(q.flat[1] - q.flat[0] - long) < 0.1, `${s.name} ${q.quay}: length`);
    for (const [a, p] of [[q.flat[0], east], [q.flat[1], west]]) assert.ok(Math.hypot(...s.at(a, 0).map((v, i) => v - p[i])) < 1, `${s.name} ${q.quay}: end at ${s.at(a, 0)}`);
    const up = [], free = s.name === 'EPSIC' ? 0.3 : 0.06;     // (at EPSIC the ground still has the bumps of the building site)
    for (let a = q.flat[0]; a <= q.flat[1]; a += 0.5) {
      assert.ok(Math.abs(fromTracks(...s.at(a, q.kerb(a))) - GAP) < 0.03, 'kerb');
      for (const o of [-0.7175, 0.7175]) up.push(q.top(a, 0.2) - s.ground(a, s.track(q.k, a) + o) - RAIL);
    }
    up.sort((p, r) => p - r); const m = up[up.length >> 1], off = up.filter((v) => Math.abs(v - m) > free).length;
    assert.ok(m > 0.25 && m < 0.31, `${s.name} ${q.quay}: ${m.toFixed(2)} m over the rails`); assert.ok(off <= up.length * 0.05, `${s.name} ${q.quay}: ${off} of ${up.length} places at another height`);
    // no step between one strip and the next, the slopes end on the ground
    const L = strips(q); for (let i = 1; i < L.length; i++) if (L[i].a0 < q.flat[1] - 0.01) assert.ok(Math.abs(q.top(L[i].a0 - 0.5, 1) - q.top(L[i].a0 + 0.5, 1)) < 0.13, `${s.name} ${q.quay}: step at ${L[i].a0}`);
    // the slope behind a platform comes down to the pavement: it does not reach over the stair to the Flon
    if (q.fall) for (let a = q.start; a <= q.flat[1]; a += 0.5) { const u = q.deep + q.fall, up = q.top(a, u) - s.ground(a, q.b(a, u)); assert.ok(up > 0.03 && up < 0.45, `${s.name} ${q.quay}: ${up.toFixed(2)} m over the ground behind it at ${a}`); }
    if (q.ramp[0]) assert.ok(q.top(q.start, 1.5) - s.ground(q.start, q.b(q.start, 1.5)) < 0.25, `${s.name} ${q.quay}: the slope ends in the air`);
  }
});

test('the shafts and trenches of the building site beside the tracks, open when the laser flew in 2025, are closed', () => {
  for (const [x, z, y] of [[-569, -897, 479.6], [-567, -897, 479.6], [-565, -897, 479.6], [-397, -851, 479.4], [-395, -851, 479.4], [-681, -963, 478.95], [-651, -951, 479.05], [-289, -763, 479.75], [-293, -757, 479.65]]) assert.ok(Math.abs(H(x, z) - y) < 0.25, `${H(x, z).toFixed(2)} at ${x}, ${z}, not ${y}`);
});

test('tram stops: every tram stands with all its doors at the level part of its platform', () => {
  const sc = buildSchedule(line), cars = carLayout('tram'), T = TYPES.tram; let seen = 0;
  for (const p of sc.phases) {
    const s = p.dwell && stops.find((q) => q.name === p.stop); if (!s) continue; seen++;
    const q = s.sides[p.k], tr = sc.tracks[p.k];
    T.cars.forEach((c, i) => { // (doors in material.js: in the middle of a module, 1.3 m behind it in the one of a cab)
      const at = cars[i].off + (c.cab === 'front' ? 1.3 : c.cab === 'rear' ? -1.3 : 0), o = tr.at(p.sA - at, {}), [a, b] = s.off(o.x, o.z);
      assert.ok(a - 0.65 > q.flat[0] && a + 0.65 < q.flat[1], `${s.name} ${q.quay}: door ${i} at ${a.toFixed(1)}, platform ${q.flat}`);
      assert.ok(Math.abs(Math.abs(b - q.kerb(a)) - GAP) < 0.05, 'beside the kerb');
    });
  }
  assert.equal(seen, 4);
});

test('tram: nothing in the way of the trams, no platform in a lane', async () => {
  const bad = [], lane = street();
  for (const s of stops) for (const q of s.sides) {
    const { box, post } = solids(q);
    for (const c of box) for (const a of [c.a0, (c.a0 + c.a1) / 2, c.a1]) for (const u of [c.u0, c.u1]) { const [x, z] = s.at(a, q.b(a, u)); if (fromTracks(x, z) < CLEAR) bad.push(`${s.name} ${c.kind}`); if (['way', 'corner'].includes(lane(x, z, 0.1))) bad.push(`${s.name} ${q.quay} ${c.kind} in a lane, a ${a.toFixed(1)}`); }
    for (const c of post) { const [x, z] = s.at(c.a, q.b(c.a, c.u)); if (fromTracks(x, z) < CLEAR + c.r) bad.push(`${s.name} ${c.kind}`); if (['way', 'corner'].includes(lane(x, z, c.r))) bad.push(`${s.name} ${q.quay} ${c.kind} in a lane, a ${c.a}`); }
  }
  const P = parseProps(read('props/props.json'));
  for (const [kind, list] of Object.entries(P)) if (Array.isArray(list)) for (const e of list) if (Number.isFinite(e?.x) && Number.isFinite(e?.z) && e.x > -1249 && e.x < -292 && fromTracks(e.x, e.z) < CLEAR) bad.push(`${kind} at ${e.x.toFixed(1)}, ${e.z.toFixed(1)}`);
  assert.deepEqual(bad, []);
  const { world: w } = await world; let hit = 0;
  for (const c of w.circles) if (c.x > -1249 && c.x < -292 && c.yMin < H(c.x, c.z) + 2.5 && c.yMax > H(c.x, c.z) + 0.5 && fromTracks(c.x, c.z) < 1.33 + c.r) hit++;
  assert.equal(hit, 0, 'posts and trunks in the tram');
});

/** Rides from [x, z] to each point in turn at a walking pace; true when it gets there */
function ride(w, from, to, seconds = 30) {
  const s = createBikeState({ x: from[0], z: from[1], heading: Math.atan2(to[0][0] - from[0], -(to[0][1] - from[1])) }, w);
  placeOn(s, w, hf, from[0], from[1], s.heading, from[2] ?? NaN);
  let i = 0;
  for (let t = 0; t < seconds; t += STEP) {
    const [x, z] = to[i]; if (Math.hypot(x - s.x, z - s.z) < 0.8 && ++i === to.length) return true;
    const h = Math.atan2(to[i][0] - s.x, -(to[i][1] - s.z)), e = Math.atan2(Math.sin(h - s.heading), Math.cos(h - s.heading));
    stepBike(s, { throttle: s.speed < 2.5 ? 0.7 : 0, brake: s.speed > 3.5 ? 0.4 : 0, steer: Math.max(-1, Math.min(1, e * 2)), boost: true }, STEP, w);
  }
  return `stuck at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
}

test('tram: one crosses the tracks at every crossing, rides along each platform and off it at both ends', async () => {
  const { world: w } = await world, bad = [];
  assert.ok(line.cross.length >= 4, `${line.cross.length} painted crossings`);
  for (const at of line.cross) {
    const p = S.find((q) => q.s >= at), side = (o) => [p.x + p.nx * o, p.z + p.nz * o];
    for (const m of [-1, 1]) { const r = ride(w, side(4.5 * m), [side(0), side(-4.5 * m)]); if (r !== true) bad.push(`crossing at ${p.x.toFixed(0)}, ${p.z.toFixed(0)} from ${m < 0 ? 'north' : 'south'}: ${r}`); }
  }
  for (const s of stops) for (const q of s.sides) {
    const lane = (a) => s.at(a, q.b(a, 0.65)), mid = (q.flat[0] + q.flat[1]) / 2;
    for (const [end, d] of [[q.start, -1], [q.end, 1]]) {
      const path = []; for (let a = mid; d * (end - a) > 2; a += 2 * d) path.push(lane(a)); path.push(lane(end), lane(end + d * 1.5));
      const [x, z] = lane(mid), r = ride(w, [x, z, q.level(mid)], path.slice(1), 40); if (r !== true) bad.push(`${s.name} ${q.quay} toward ${d < 0 ? 'east' : 'west'}: ${r}`);
      const back = ride(w, path.at(-1), [...path].reverse().slice(1), 40); if (back !== true) bad.push(`${s.name} ${q.quay} from ${d < 0 ? 'east' : 'west'}: ${back}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('tram: a slab under both tracks except where asphalt crosses, on the ground; the marks keep off the rails', () => {
  assert.ok(S.length > 900);
  const asphalt = S.filter((p) => p.kind === 2).length, concrete = S.filter((p) => p.kind === 1);
  assert.ok(asphalt > 20 && asphalt < 90, `${asphalt} m of asphalt`);
  assert.ok(concrete.length > 280 && concrete.every((p) => p.x > -576 && p.x < -280), 'concrete from kerb to kerb: the Rue de Genève east of Port-Franc');
  for (const p of S) if (p.kind !== 2 && p.x < -300) assert.ok(p.sides.every((q) => q.slab > 2.9 && q.slab < 5.6), `slab at ${p.x}: ${p.sides.map((q) => q.slab)}`);
  assert.ok(S.filter((p) => p.sides.some((q) => q.gravel > HALF + 1)).length > 80, 'gravel beside it');
  const B = new MeshBuilder(); tramBed(B, line.bed, H, line.cross, stops);
  let off = 0; for (let i = 0; i < B.pos.length; i += 3) { const up = B.pos[i + 1] - H(B.pos[i], B.pos[i + 2]); if (up < 0.02 || up > 0.1) off++; assert.equal(B.nor[i + 1], 1); }
  assert.equal(off, 0, `${off} points off the ground`);
  for (let i = 0; i < B.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => 3 * B.idx[i + k]), P = B.pos, y = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]); assert.ok(y > -1e-6, 'seen from above'); }
  for (const [o, w] of BARS) for (const t of [-1.77, 1.77]) for (const r of [-0.7175, 0.7175]) assert.ok(Math.abs(o - t - r) > w / 2 + 0.05, `bar ${o} on a rail`);
});

test('tram: the bed ends at the kerbs of the platforms and leaves no gap before them', () => {
  const B = new MeshBuilder(); tramBed(B, line.bed, H, [], stops);
  const T = []; for (let i = 0; i < B.idx.length; i += 3) T.push([0, 1, 2].map((k) => [B.pos[3 * B.idx[i + k]], B.pos[3 * B.idx[i + k] + 2]]));
  const covered = (P, x, z) => P.some((t) => { const c = t.map(([a, b], i) => { const [e, f] = t[(i + 1) % 3]; return (e - a) * (z - b) - (f - b) * (x - a); }); return c.every((v) => v >= -1e-9) || c.every((v) => v <= 1e-9); });
  const under = [], open = [];
  for (const s of stops) {
    const P = T.filter((t) => { const [a, b] = s.off(...t[0]); return Math.abs(a) < 45 && Math.abs(b) < 15; });
    for (const q of s.sides) for (let a = q.start + 0.2; a < q.end - 0.1; a += 0.5) {
      for (const u of [0.15, 0.8, 1.6, 2.4]) if (covered(P, ...s.at(a, q.b(a, u)))) under.push(`${s.name} ${q.quay} ${a.toFixed(1)} ${u}`);
      if (!covered(P, ...s.at(a, q.b(a, -0.12)))) open.push(`${s.name} ${q.quay} ${a.toFixed(1)}`);
    }
  }
  assert.deepEqual([under, open], [[], []]);
});

test('tram stops: tops face up, pictures the right way round, fewer than 16,000 triangles near and 1,500 far', () => {
  let near = 0, far = 0;
  for (const s of stops) for (const full of [true, false]) {
    const B = meshStop(s, full), n = B.idx.length / 3; if (full) near += n; else far += n;
    for (const v of B.pos) assert.ok(Number.isFinite(v));
    let down = 0;
    for (let i = 0; i < B.n; i++) { const [a, b] = s.off(B.pos[3 * i], B.pos[3 * i + 2]), q = s.sides[b > 0 ? 1 : 0]; if (Math.abs(B.nor[3 * i + 1]) > 0.9 && a > q.flat[0] && a < q.flat[1] && Math.abs(B.pos[3 * i + 1] - q.level(a)) < 0.03 && B.nor[3 * i + 1] < 0) down++; }
    assert.equal(down, 0, `${s.name}: ${down} corners of the platforms face down`);
    // a picture is mirrored when its u and v turn the other way round than its corners do, seen from its front
    for (let i = 0; i < B.idx.length; i += 3) {
      const k = [0, 1, 2].map((j) => B.idx[i + j]); if (k.some((j) => B.uv[2 * j] < 0) || Math.abs(B.nor[3 * k[0] + 1]) > 0.5) continue;
      const [p, q, r] = k.map((j) => [B.uv[2 * j], B.uv[2 * j + 1]]); assert.ok((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0, `${s.name}: mirrored picture`);
      const at = [0, 1, 2].map((c) => k.reduce((t, j) => t + B.pos[3 * j + c] / 3, 0)), [u] = p, [e, f] = s.off(at[0], at[2]), col = solids(s.sides[f > 0 ? 1 : 0]).box.find((c) => c.kind === 'column');
      if (u < 640 / 1024 && p[1] > 0.38) assert.ok((e - (col.a0 + col.a1) / 2) * (B.nor[3 * k[0]] * s.d[0] + B.nor[3 * k[0] + 2] * s.d[1]) > 0, `${s.name}: the lettering of the column is seen from behind`);
    }
  }
  assert.ok(near > 3000 && near < 16000 && far > 200 && far < 1500, `${near} near, ${far} far`);
  for (const [n, [x, y, w, h]] of Object.entries(TILES)) for (const [m, [u, v, i, j]] of Object.entries(TILES)) if (n < m) assert.ok(x + w <= u || u + i <= x || y + h <= v || v + j <= y, `${n} and ${m} overlap`);
});

test('tram: the masts of the open line leave the stops to those photographed there', () => {
  const plan = planStructures(data, hf), t5 = plan.poles.filter((p) => p.line === 't5');
  assert.equal(t5.filter((p) => stops.some((s) => { const [a, b] = s.off(p.x, p.z); return a > s.reach[0] && a < s.reach[1] && Math.abs(b) < 10; })).length, 0);
  assert.equal(stops.flatMap((s) => s.sides.flatMap((q) => q.masts)).length, 9);
  assert.ok(buildStatic(plan, hf).track.triangles < 90000);
});

test('tram: the ground under the tracks is even, as a track is (w20: the laser saw the trenches of the building site, the rails bent by up to 47 cm over 16 m)', () => {
  const t = line.tracks;
  for (const { pts } of t) {
    const h = [];
    for (let i = 3, rest = 0; i < pts.length; i += 3) {
      const dx = pts[i] - pts[i - 3], dz = pts[i + 1] - pts[i - 2], l = Math.hypot(dx, dz);
      for (; rest < l; rest += 1) { const x = pts[i - 3] + dx / l * rest, z = pts[i - 2] + dz / l * rest; if (Math.abs(x) < 1240 && Math.abs(z) < 1490) h.push([x, z, hf.getHeight(x, z)]); }
      rest -= l;
    }
    assert.ok(h.length > 1000, `${h.length} m of track on the map`);
    for (let k = 8; k < h.length - 8; k++) if (Math.hypot(h[k + 8][0] - h[k - 8][0], h[k + 8][1] - h[k - 8][1]) < 17) {
      const bend = Math.abs(h[k][2] - (h[k - 8][2] + h[k + 8][2]) / 2);
      assert.ok(bend < 0.1, `the track bends by ${Math.round(100 * bend)} cm at ${h[k].slice(0, 2).map(Math.round)}`);
    }
  }
});

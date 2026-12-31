// Rail layer: data decoding, timetable, geometry builders, colliders (Node only, no three.js / DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodePoly, makePath, decodeRail } from '../src/world/rail/format.js';
import { buildTimetable, activeAt, consistLayout, motionProfile, CONSISTS, CYCLE, GAP, ACC } from '../src/world/rail/schedule.js';
import { buildBallast, buildRails, buildSleepers, sleeperGeometry, densify } from '../src/world/rail/track.js';
import { STONES, stoneTile } from '../src/world/rail/stones.js';
import { buildStructures } from '../src/world/rail/structures.js';
import { buildWires } from '../src/world/rail/wires.js';
import { buildCar, TYPES, TYPE_KEYS, CW_HEIGHT } from '../src/world/rail/cars.js';
import { TYPE_DECALS } from '../src/world/rail/livery.js';
import { registerColliders, COLLIDERS_FILE } from '../src/world/rail/colliders.js';
import { platformTops } from '../src/world/rail/platforms.js';
import { streets } from '../pipeline/trees/streets.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { turned } from './turned.js';

const RAIL = decodeRail(JSON.parse(zlib.gunzipSync(fs.readFileSync('public/data/rail/rail.json.gz'))));
const finite = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
const indexOk = (idx, nv) => { for (let i = 0; i < idx.length; i++) if (idx[i] >= nv) return false; return idx.length % 3 === 0; };

test('decodePoly / makePath: delta-cm polyline, arc length, extrapolation', () => {
  const P = decodePoly([100, 0, 45000, 1000, 0, 0, 0, 1000, 100]);
  assert.deepEqual([...P], [1, 0, 450, 11, 0, 450, 11, 10, 451]);
  const p = makePath(P), o = {};
  assert.ok(Math.abs(p.length - 20) < 1e-4);
  p.at(15, o); assert.ok(Math.abs(o.x - 11) < 1e-4 && Math.abs(o.z - 5) < 1e-4 && Math.abs(o.y - 450.5) < 1e-4);
  p.at(25, o); assert.ok(Math.abs(o.z - 15) < 1e-4); // straight beyond the end
});

test('no mast and no leg of a portal stands in a street, a service way or a path (w19)', () => {
  const street = streets(JSON.parse(fs.readFileSync('public/data/roads/roads.json')).ways.filter((w) => !w.bridge));
  const feet = [...RAIL.masts.map((m) => [m[0], m[1]]), ...RAIL.portals.flatMap((p) => [[p[0], p[1]], [p[3], p[4]]])];
  assert.ok(feet.length > 180, `${feet.length} masts and legs`);
  assert.deepEqual(feet.filter(([x, z]) => street(x, z, 0.15) === 'way').map((p) => p.map(Math.round)), []);
});

test('rail.json decodes into the core area with sane content', () => {
  assert.ok(RAIL.tracks.length > 100 && RAIL.platforms.length >= 4 && RAIL.routes.length >= 10);
  for (const t of RAIL.tracks) {
    assert.ok(finite(t.P));
    for (let i = 0; i < t.P.length; i += 3) {
      assert.ok(Math.abs(t.P[i]) <= 1250 && Math.abs(t.P[i + 1]) <= 1500, 'track inside the core');
      assert.ok(t.P[i + 2] > 370 && t.P[i + 2] < 700, 'plausible altitude');
    }
  }
  assert.ok(Array.isArray(RAIL.signals) && RAIL.signals.length > 0, 'signals decoded');
  assert.ok(Array.isArray(RAIL.fences) && RAIL.fences.length > 0, 'visual fences decoded');
});

test('timetable: every movement placed, no two trains share a platform track, accel ≤ 0.5 m/s²', () => {
  const routes = RAIL.routes.map((r) => ({ ref: r.ref, east: r.east, stop: r.stop, length: makePath(r.P).length }));
  const trips = buildTimetable(routes);
  assert.ok(trips.length >= 20, `trips ${trips.length}`);
  // platform occupation windows (arrival → departure) are disjoint with GAP clearance, cycle-wrapped
  const by = new Map();
  for (const tr of trips) { if (!by.has(tr.plat)) by.set(tr.plat, []); by.get(tr.plat).push([tr.t0 + tr.prof.tArr, tr.t0 + tr.prof.tDep]); }
  for (const [ref, w] of by) for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) {
    for (const k of [0, -CYCLE, CYCLE]) assert.ok(!(w[i][0] < w[j][1] + k + GAP && w[j][0] + k < w[i][1] + GAP), `overlap on track ${ref}`);
  }
  // acceleration from the motion profile (finite differences)
  for (const tr of trips.slice(0, 8)) {
    let v0 = null;
    for (let u = 0; u < tr.prof.tEnd; u += 0.5) {
      const v = tr.prof.at(u).v;
      if (v0 !== null) assert.ok(Math.abs(v - v0) / 0.5 <= ACC + 1e-3, `accel ${(v - v0) / 0.5}`);
      v0 = v;
    }
  }
  // some trains stand in the station at any time of the hour, never too many
  let max = 0, sum = 0;
  for (let t = 0; t < CYCLE; t += 30) { const n = activeAt(trips, t).length; max = Math.max(max, n); sum += n; }
  assert.ok(sum > 0 && max <= 8, `active max ${max}`);
});

test('consists and motion profile', () => {
  for (const k of Object.keys(CONSISTS)) { const l = consistLayout(k); assert.ok(l.length > 50 && l.length < 420, `${k} ${l.length}`); }
  const p = motionProfile(500, 1500, 60);
  assert.equal(p.at(p.tArr + 1).v, 0);
  assert.ok(Math.abs(p.at(p.tArr + 1).d - 500) < 1e-6);
});

test('track builders: finite arrays, valid indices; draping lifts ballast over the terrain', () => {
  const tracks = RAIL.tracks.slice(0, 20);
  const b = buildBallast(tracks);
  assert.ok(finite(b.position) && indexOk(b.index, b.position.length / 3));
  const flat = buildBallast(tracks, () => -1e9), high = buildBallast(tracks, () => 1e9);
  assert.equal(flat.position.length, high.position.length);
  let lifted = 0;
  for (let i = 1; i < high.position.length; i += 3) if (high.position[i] > flat.position[i] + 1e-3) lifted++;
  assert.ok(lifted > 0, 'some vertices lifted');
  for (let i = 1; i < high.position.length; i += 3) assert.ok(high.position[i] - flat.position[i] <= 0.551, 'lift capped');
  const d = densify(new Float32Array([0, 0, 0, 10, 0, 1]), 2.5);
  assert.equal(d.length / 3, 5);
  const r = buildRails(tracks);
  assert.ok(finite(r.position) && indexOk(r.index, r.position.length / 3));
  const s = buildSleepers(tracks, 32);
  assert.ok(s.count > 1000 && s.cells.size > 0);
  const g = sleeperGeometry();
  assert.ok(indexOk(g.index, g.position.length / 3));
});

test('beds side by side: the shoulder that the ground lifts stays off the bed of the next track, and is lit as it lies (w20)', async () => {
  // two level tracks 4.2 m apart, the ground 2 cm under the middle of their beds, 8 cm above them beside it: the shoulders come up with it
  const line = (z) => ({ id: z, kind: 0, P: new Float32Array([0, z, 100, 40, z, 100]) });
  const ground = (x, z) => (Math.min(Math.abs(z), Math.abs(z - 4.2)) < 1.5 ? 99.93 : 100.08);
  const b = buildBallast([line(0), line(4.2)], ground), W = b.position.length / 3 / 2;
  let lifted = 0;
  for (let v = 0; v < 2 * W; v++) {
    const z = b.position[3 * v + 2], y = b.position[3 * v + 1], own = v < W ? 0 : 4.2, other = 4.2 - own, d = Math.abs(z - other);
    if (d < Math.abs(z - own) - 0.3 && d < 1.5) assert.ok(y < 99.96, `at ${z.toFixed(2)} the shoulder of ${own} lies on the other bed (${y.toFixed(2)})`);
    if (Math.abs(z - own) > 2 && Math.abs(z - own) < 4 && d > 4.4) { lifted++; assert.ok(y > 100.05 && b.normal[3 * v + 1] > 0.97, `level ground, but the normal stands at ${b.normal[3 * v + 1].toFixed(2)}`); }
  }
  assert.ok(lifted > 20, `${lifted}`);
  // the real line: 5,574 corners lay on the bed of a nearer neighbour, up to 0.4 m high: dark dents between all the tracks
  const hf = await Heightfield.load(), at = (x, z) => hf.getHeight(x, z), real = buildBallast(RAIL.tracks, at), polys = RAIL.tracks.map((t) => densify(t.P, 2.5));
  const cells = new Map(), key = (x, z) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  polys.forEach((P, t) => { for (let i = 0; i < P.length; i += 3) { const k = key(P[i], P[i + 1]); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([t, P[i], P[i + 1], P[i + 2]]); } });
  let v = 0, on = 0;
  polys.forEach((P, t) => { for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 12; j++, v++) {
    const x = real.position[3 * v], y = real.position[3 * v + 1], z = real.position[3 * v + 2], o = Math.abs(real.track[3 * v + 1]);
    if (o < 2 || o > 4) continue;
    let best = 1.4, bed = 0; // the middle of another bed: its sleepers lie here
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const [u, px, pz, py] of cells.get(key(x + 3 * a, z + 3 * c)) ?? []) { const d = Math.hypot(px - x, pz - z); if (u !== t && d < best && Math.abs(py - P[i + 2]) < 0.05) { best = d; bed = py; } }
    if (best < 1.4 && y > bed + 0.03) on++;
  } });
  assert.ok(on <= 20, `${on} corners of a shoulder lie on the sleepers of the next track`);
});

test('on a bridge the ballast stays between the parapets', () => {
  const on = RAIL.tracks.filter((t) => t.bridge), b = buildBallast(on);
  assert.ok(on.length > 5);
  let far = 0;
  for (let i = 1; i < b.track.length; i += 3) far = Math.max(far, Math.abs(b.track[i]));
  assert.ok(far < 3.25 && far > 3, `${far}`);
  assert.ok(Math.max(...buildBallast(RAIL.tracks.filter((t) => !t.bridge)).track.filter((_, i) => i % 3 === 1).slice(0, 5000)) > 4);
});

test('platforms: the ground looks out of none of them, and platform 1 lies where the laser of 2025 has it (w29)', async () => {
  const hf = await Heightfield.load(), H = (x, z) => hf.getHeight(x, z), out = [];
  for (const pl of RAIL.platforms) {
    const { L, R } = pl, y = platformTops(pl, RAIL, H), n = y.length, P = (A, i, t) => A[3 * i + t], cut = (i, f) => [0, 1].map((t) => P(L, i, t) + (P(R, i, t) - P(L, i, t)) * f);
    for (let i = 0; i + 1 < n; i++) for (let s = 0; s < 1; s += 0.2) for (let f = 0.06; f < 0.98; f += 0.04) { const a = cut(i, f), b = cut(i + 1, f), up = H(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s) - (y[i] + (y[i + 1] - y[i]) * s); if (up > -0.01) out.push(`${pl.name}, cut ${i}, ${f.toFixed(2)} across: ${up.toFixed(2)}`); }
    if (pl.name === '1') for (const [x, z, h] of [[-416.6, -308.8, 447.64], [-377.9, -299.4, 447.61], [-330.1, -289, 447.58], [-293, -280.8, 447.55]]) { let i = 0; while (i + 1 < n && L[3 * i + 3] < x) i++; void z; assert.ok(Math.abs(y[i] - h) < 0.06, `x ${x}: ${y[i].toFixed(2)}, laser ${h} at the edge`); }
  }
  assert.deepEqual(out.slice(0, 5), [], `${out.length} places`);
});

// What the laser of 2025 has in the yard of the station, in the frame of the building (u along it to the east, v to the south): heights over 440 m of the platforms in their middle, where
// they end, and of the bed of each track (m under its rails: 0.17 + the 0.06 the sleepers' tops lie over the survey; it was 0.13 while the bumps in the ground lifted them)
const YARD = {
  tops: { 1: [[-52, 7.51], [10, 7.55], [60, 7.64], [130, 7.59], [188, 7.55], [218, 7.53], [320, 7.47], [344, 7.45], [366, 7.43]], '3-4': [[-80, 7.65], [-62, 7.64], [-44, 7.73], [-12, 7.75], [192, 7.73], [212, 7.67], [235, 7.65], [262, 7.63], [274, 7.47], [294, 7.48], [312, 7.5]],
    '5-6': [[-88, 7.51], [-40, 7.52], [-18, 7.57], [0, 7.74], [228, 7.67], [257, 7.72], [272, 7.52], [286, 7.53]], '7-8': [[-42, 7.71], [-12, 7.71], [0, 7.7], [204, 7.73], [230, 7.65], [264, 7.52], [276, 7.41], [285, 7.38]] },
  ends: { 1: [-61, 376], '3-4': [-86, 326], '5-6': [-97, 295], '7-8': [-51, 290] },
  beds: { 1: [[-20, 6.93], [60, 6.94], [140, 6.88], [198, 6.85], [240, 6.82]], 2: [[-20, 6.91], [60, 6.9], [140, 6.9], [198, 6.9], [240, 6.89]], 3: [[-20, 7], [2, 6.99], [198, 6.9], [240, 6.91]], 4: [[-20, 6.96], [2, 6.97], [198, 6.94], [240, 6.94]],
    5: [[-20, 6.98], [2, 7.01], [198, 6.99], [240, 7]], 6: [[-20, 6.9], [-6, 6.9], [198, 6.96], [240, 7]], 7: [[-20, 6.96], [2, 6.98], [198, 6.98], [240, 6.98]], 8: [[-20, 6.88], [2, 6.85], [60, 6.86], [140, 6.87], [198, 6.88], [240, 6.85]] },
};
const inYard = (x, z) => { const a = x + 470.4, b = z + 349.578; return [a * 0.97638 + b * 0.21607, b * 0.97638 - a * 0.21607]; };
const along = (T, u) => { let i = 0; while (i + 2 < T.length && T[i + 1][0] < u) i++; const [a, b] = [T[i], T[i + 1]]; return a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); };

test('yard of the station: tracks and platforms lie level through under the big roof as at both its ends, and the platforms are as long and as high as they are (w30)', async () => {
  const hf = await Heightfield.load(), H = (x, z) => hf.getHeight(x, z), out = [];
  for (const [ref, T] of Object.entries(YARD.beds)) for (const t of RAIL.tracks.filter((q) => q.ref === ref)) {
    const p = makePath(t.P), o = {};
    for (let d = 1; d < p.length; d += 4) { p.at(d, o); const [u] = inYard(o.x, o.z); if (u < T[0][0] || u > T.at(-1)[0]) continue; const e = o.y - 0.06 - 440 - along(T, u); if (Math.abs(e) > 0.13) out.push(`track ${ref} at u ${u.toFixed(0)}: ${e.toFixed(2)}`); }
  }
  assert.deepEqual(out.slice(0, 6), [], `${out.length} places of the tracks off the survey`);
  for (const pl of RAIL.platforms) {
    const y = platformTops(pl, RAIL, H), n = y.length, C = y.map((h, i) => [inYard((pl.L[3 * i] + pl.R[3 * i]) / 2, (pl.L[3 * i + 1] + pl.R[3 * i + 1]) / 2)[0], h - 440]), [w, e] = YARD.ends[pl.name];
    if (Math.abs(C[0][0] - w) > 3.5 || Math.abs(C[n - 1][0] - e) > 3.5) out.push(`platform ${pl.name} from ${C[0][0].toFixed(0)} to ${C[n - 1][0].toFixed(0)}, really ${w} to ${e}`);
    for (const [u, h] of YARD.tops[pl.name]) { const d = along(C, u) - h; if (Math.abs(d) > 0.06) out.push(`platform ${pl.name} at u ${u}: ${d.toFixed(2)}`); }
  }
  assert.deepEqual(out, []);
});

test('sleepers: dark wood in the station and along most of the line, pale concrete where the aerial photo of 2023 shows it (w30)', () => {
  const C = RAIL.tracks.filter((t) => t.concrete), s = buildSleepers(RAIL.tracks), at = (f) => [...s.x.keys()].filter((i) => f(...inYard(s.x[i], s.z[i]), s.x[i], s.z[i])), wood = (I) => I.reduce((n, i) => n + s.wood[i], 0) / I.length;
  assert.ok(C.length > 20 && C.length < 40, `${C.length} tracks with sleepers of concrete`);
  const station = at((u, v) => u > -60 && u < 240 && v > 28 && v < 85), west = at((u, v, x, z) => x > -1020 && x < -960 && z < -478 && z > -496); assert.ok(station.length > 2500 && west.length > 150, `${station.length}, ${west.length}`);
  assert.equal(wood(station), 1); assert.ok(wood(west) < 0.3, `${wood(west).toFixed(2)} of wood at the bridge in the west`);
});

test('the sides of the platforms: 0.28 m of pale concrete, under it a course of brown stone that stands out, clear of the trains (w30; photos of 2010 to 2019)', async () => {
  const hf = await Heightfield.load(), only = { ...RAIL, bridges: [], buffers: [], masts: [], cants: [], portals: [], anchors: [], signals: [], fences: [], switches: [] }, { position: P, index: I, color: C } = buildStructures(only, (x, z) => hf.getHeight(x, z)).arrays, out = [];
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (const pl of RAIL.platforms) for (const [A, B, side] of [[pl.L, pl.R, 'left'], [pl.R, pl.L, 'right']]) {
    if (pl.name === '1' && side === 'right') continue;                             // (the building stands there)
    const T = pl.T; for (let i = 2; i + 2 < T.length; i += 7) {
      const e = [A[3 * i], A[3 * i + 1]], w = Math.hypot(B[3 * i] - e[0], B[3 * i + 1] - e[1]), d = [(B[3 * i] - e[0]) / w, (B[3 * i + 1] - e[1]) / w], o = [e[0] - 1.68 * d[0], e[1] - 1.68 * d[1]];      // from the axis of the track across
      const n = [A[3 * i + 3] - A[3 * i], A[3 * i + 4] - A[3 * i + 1]], m = [e[0] + n[0] * 0.4, e[1] + n[1] * 0.4], from = [o[0] + n[0] * 0.4, o[1] + n[1] * 0.4], top = T[i] + (T[i + 1] - T[i]) * 0.4; void m;
      const see = (h) => { let best = null; for (let k = 0; k < I.length; k += 3) { const V = [0, 1, 2].map((q) => { const a = 3 * I[k + q]; return [(P[a] - from[0]) * d[0] + (P[a + 2] - from[1]) * d[1], P[a + 1] - h, (P[a + 2] - from[1]) * d[0] - (P[a] - from[0]) * d[1]]; });
        if (V.every((q) => q[1] > 0) || V.every((q) => q[1] < 0) || V.every((q) => q[2] > 0) || V.every((q) => q[2] < 0)) continue;
        const [a, b, c] = V, D = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); if (Math.abs(D) < 1e-9) continue; const s = (-a[1] * (c[2] - a[2]) + a[2] * (c[1] - a[1])) / D, t = (-(b[1] - a[1]) * a[2] + (b[2] - a[2]) * a[1]) / D; if (s < 0 || t < 0 || s + t > 1) continue;
        const x = a[0] + s * (b[0] - a[0]) + t * (c[0] - a[0]); if (x > 0 && (!best || x < best.x)) best = { x, c: [0, 1, 2].map((q) => C[3 * I[k] + q]) }; } return best; };
      const cap = see(top - 0.14), low = see(top - 0.42), id = `${pl.name} ${side}, cut ${i}`;
      if (!cap || Math.abs(cap.x - 1.68) > 0.12 || lum(cap.c) < 0.3) out.push(`${id}: coping ${cap && cap.x.toFixed(2)}, ${cap && lum(cap.c).toFixed(2)}`);
      if (!low || cap && (cap.x - low.x < 0.1 || cap.x - low.x > 0.2) || low.c[0] < 1.3 * low.c[2] || lum(low.c) > 0.15) out.push(`${id}: course ${low && low.x.toFixed(2)}, ${low && low.c.map((v) => v.toFixed(2))}`);
      for (let h = 0.2; h < 0.8; h += 0.1) { const q = see(top - h); if (q && q.x < 1.48) out.push(`${id}: ${q.x.toFixed(2)} m from the middle of the track, ${h.toFixed(1)} under the top`); }
    }
  }
  assert.deepEqual(out.slice(0, 5), [], `${out.length} places`);
});

test('structures and wires build from the real data', () => {
  const st = buildStructures(RAIL, () => 440);
  const a = st.arrays;
  assert.ok(a.position.length > 3000 && finite(a.position) && finite(a.normal) && indexOk(a.index, a.position.length / 3));
  const w = buildWires(RAIL);
  assert.ok(w.stats.spans > 100 && finite(w.arrays.position) && indexOk(w.arrays.index, w.arrays.position.length / 3));
  // ribbon triangles face the camera: first quad's winding is (a, a+2, a+1)
  assert.deepEqual([...w.arrays.index.slice(0, 3)].map((v) => v - w.arrays.index[0]), [0, 2, 1]);
});

test('catenary keeps clear of road bridge decks (masts, portals, cantilevers)', () => {
  // public/data/roads/bridges.json structures: stations [x, z, yTop, uL, uR], deck slab `thick` m
  const decks = JSON.parse(fs.readFileSync('public/data/roads/bridges.json', 'utf8')).structures.map((s) => ({ name: s.name || s.id, S: s.stations, thick: s.thick ?? 1 }));
  const over = (x, z, y0, y1) => {
    for (const d of decks) {
      const S = d.S, n = S.length / 5;
      for (let i = 0; i < n - 1; i++) {
        const ax = S[5 * i], az = S[5 * i + 1], bx = S[5 * i + 5], bz = S[5 * i + 6];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = ((x - ax) * dx + (z - az) * dz) / L2;
        if (t < 0 || t > 1) continue;
        const hw = Math.max(Math.abs(S[5 * i + 3]), Math.abs(S[5 * i + 4])) + 0.3;
        if (Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(L2) > hw) continue;
        const top = S[5 * i + 2] + (S[5 * i + 7] - S[5 * i + 2]) * t;
        if (top - d.thick < y1 && top > y0) return d.name;
      }
    }
    return null;
  };
  const bad = [];
  for (const [x, z, y, , h] of RAIL.masts) { const r = over(x, z, y, y + h); if (r) bad.push(['mast', r, x, z]); }
  for (const [xa, za, ya, xb, zb, yb, yt] of RAIL.portals) {
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, r = over(xa + (xb - xa) * t, za + (zb - za) * t, (k % 10 ? yt - 1.2 : Math.min(ya, yb)), yt + 0.3);
      if (r) { bad.push(['portal', r, xa, za]); break; }
    }
  }
  for (const [mx, mz, tx, tz, yr] of RAIL.cants) {
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, r = over(mx + (tx - mx) * t, mz + (tz - mz) * t, yr + RAIL.cwH - 0.2, yr + RAIL.cwH + RAIL.sysH + 0.5);
      if (r) { bad.push(['cantilever', r, mx, mz]); break; }
    }
  }
  assert.deepEqual(bad, []);
  // supports at a bridge deck edge (flag 3) carry the reduced system height
  assert.ok(RAIL.wires.some((w) => w.m.includes(3)) && RAIL.sysLo < RAIL.sysH);
});

test('car bodies: every type builds, real dimensions, pantograph head at the contact wire', () => {
  for (const key of TYPE_KEYS) {
    const c = buildCar(key, TYPE_DECALS[key] || []);
    assert.ok(finite(c.position) && finite(c.uv) && indexOk(c.index, c.position.length / 3), key);
    let zMin = 1e9, zMax = -1e9, yMax = -1e9;
    for (let i = 0; i < c.position.length; i += 3) { zMin = Math.min(zMin, c.position[i + 2]); zMax = Math.max(zMax, c.position[i + 2]); yMax = Math.max(yMax, c.position[i + 1]); }
    const t = TYPES[key];
    assert.ok(zMax - zMin >= t.L - 0.01 && zMax - zMin <= t.L + 1.5, `${key} length`);
    if (t.panto) assert.ok(Math.abs(yMax - CW_HEIGHT) < 0.06, `${key} pantograph ${yMax}`);
    else assert.ok(yMax < t.H + 0.4, `${key} height`);
  }
});

test('colliders register fence walls from the data file (Node-safe)', async () => {
  const doc = JSON.parse(fs.readFileSync('public/data/' + COLLIDERS_FILE, 'utf8'));
  const walls = [];
  const world = { addWall: (x0, z0, x1, z1, o) => walls.push({ x0, z0, x1, z1, ...o }) };
  const res = await registerColliders(world, { assets: { loadJSON: async () => doc } });
  assert.equal(res.fences, doc.fences.length);
  assert.ok(walls.length > 100 && walls.every((w) => w.yMax > w.yMin && Number.isFinite(w.x0 + w.z1)));
  const none = await registerColliders(world, { assets: { loadJSON: async () => { throw new Error('404'); } } });
  assert.equal(none.fences, 0);
});

test('the ballast is a heap of broken stones, 3 to 7 cm large, in one tile that fits itself on all sides (w30)', () => {
  const { size: n, tile, deep } = STONES, T = stoneTile(), at = (x, y, c = 0) => T[4 * (((y + n) % n) * n + ((x + n) % n)) + c]; assert.equal(T.length, 4 * n * n);
  let bare = 0, level = 0; for (let i = 0; i < T.length; i += 4) { if (T[i] < 8) bare++; const a = T[i + 1] / 127.5 - 1, b = T[i + 2] / 127.5 - 1; if (a * a + b * b < 0.19) level++; }
  assert.ok(bare / n / n < 0.02, `${(100 * bare / n / n).toFixed(1)} % without a stone`); assert.ok(level / n / n > 0.12 && level / n / n < 0.6, `${(100 * level / n / n).toFixed(0)} % level faces`);
  // where a row of pixels crosses a stone, it stays on it for some centimetres
  const runs = []; for (let y = 5; y < n; y += 13) { let l = 1; for (let x = 1; x < n; x++) if (at(x, y, 3) === at(x - 1, y, 3)) l++; else { if (l > 1) runs.push(l * tile / n); l = 1; } } runs.sort((a, b) => a - b);
  const mid = runs[runs.length >> 1], big = runs[Math.floor(runs.length * 0.98)]; assert.ok(mid > 0.012 && mid < 0.04 && big > 0.035 && big < 0.075, `${(100 * mid).toFixed(1)} cm, the largest ${(100 * big).toFixed(1)} cm`);
  // no seam: across the edge of the tile the height changes as much as anywhere
  const step = (x) => { let s = 0; for (let y = 0; y < n; y++) s += Math.abs(at(x, y) - at(x - 1, y)) + Math.abs(at(y, x) - at(y, x - 1)); return s / n; }; let mean = 0; for (let k = 1; k <= 40; k++) mean += step(k * 23) / 40; assert.ok(step(0) < 1.3 * mean && step(0) > 0.7 * mean, `at the edge ${step(0).toFixed(1)}, elsewhere ${mean.toFixed(1)}`);
  // the faces stand as the heights say
  const off = []; for (let y = 3; y < n; y += 7) for (let x = 3; x < n; x += 7) { if ([[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => at(x + a, y + b, 3) !== at(x, y, 3))) continue;
    const a = at(x, y, 1) / 127.5 - 1, b = at(x, y, 2) / 127.5 - 1, up = Math.sqrt(Math.max(0.01, 1 - a * a - b * b)), k = (deep / 255) / (2 * tile / n); off.push(Math.hypot(-a / up - k * (at(x + 1, y) - at(x - 1, y)), -b / up - k * (at(x, y + 1) - at(x, y - 1)))); }
  off.sort((a, b) => a - b); assert.ok(off[off.length >> 1] < 0.12, `median ${off[off.length >> 1].toFixed(2)}`);
});

test('the stones reach nearly to the top of the sleepers; the rail is bright on a narrow band, dark under its head (w30; photos of 2011 and of a low sun)', () => {
  const tr = [{ P: new Float32Array([0, 0, 100, 60, 0, 100]), kind: 0, w: 4.4 }], b = buildBallast(tr, null), r = buildRails(tr);
  for (let v = 0; v < b.position.length / 3; v++) if (Math.abs(b.position[3 * v + 2]) < 1.3) { const y = b.position[3 * v + 1] - 100; assert.ok(y > -0.04 && y < -0.02, `${(100 * -y).toFixed(1)} cm under the sleeper's top`); }
  let wide = 0, foot = -1, neck = 1; for (let v = 0; v < r.shine.length; v++) { const o = Math.abs(Math.abs(r.position[3 * v + 2]) - 0.7535), y = r.position[3 * v + 1] - 100; if (r.shine[v] > 0.5) wide = Math.max(wide, o); if (y > 0.1 && y < 0.125) neck = Math.min(neck, r.shine[v]); if (y < 0.013) foot = Math.max(foot, r.shine[v]); }
  assert.ok(wide > 0.018 && wide < 0.026, `bright ${(200 * wide).toFixed(1)} cm`); assert.ok(neck < -0.5 && Math.abs(foot) < 0.05, `under the head ${neck}, at the foot ${foot}`);
});

test('no face is drawn inside out: rails, bed, sleepers, platforms and masts, cars (w30)', () => {
  const M = { rails: buildRails(RAIL.tracks), bed: buildBallast(RAIL.tracks, null), sleeper: sleeperGeometry(), structures: buildStructures(RAIL, () => 440).arrays }; for (const k of TYPE_KEYS) { const g = buildCar(k); M[k] = { position: g.position ?? g.pos, normal: g.normal ?? g.nor, index: g.index ?? g.idx }; }
  assert.deepEqual(Object.entries(M).map(([k, g]) => `${k}: ${turned(g)}`).filter((t) => !/: 0 of/.test(t)), []);
});

test('no ground comes up through the beds of the tracks (w30: on 2.8 km it did, grey asphalt between the sleepers)', async () => {
  const hf = await Heightfield.load(), out = []; let all = 0, under = 0;      // under: below another level, the car park over the east end of the yard
  for (const t of RAIL.tracks) {
    if (t.bridge) continue; const p = makePath(t.P), o = {};
    for (let d = 1; d < p.length; d += 2) {
      p.at(d, o); all += 2; let m = -9;
      for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) m = Math.max(m, hf.getHeight(o.x - o.dz * a, o.z + o.dx * a) - (o.y - 0.03) - (Math.abs(a) < 0.8 ? 0.02 : 0.07));   // (the stones end 3 cm under the sleepers' top; track.js lifts them by as much as this)
      if (m > 1.5) under += 2; else if (m > 0) out.push([m, `${(100 * m).toFixed(0)} cm on ${t.id} at (${o.x.toFixed(0)}, ${o.z.toFixed(0)})`]);
    }
  }
  out.sort((a, b) => b[0] - a[0]); assert.ok(out.length * 2 < 0.01 * all, `${out.length * 2} of ${all} m: ${out.filter((_, i) => i % Math.ceil(out.length / 12) === 0).map((q) => q[1]).join('; ')}`);
  assert.ok(under < 200, `${under} m under another level`);
});

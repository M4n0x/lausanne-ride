// Rail layer: data decoding, timetable, geometry builders, colliders (Node only, no three.js / DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodePoly, makePath, decodeRail } from '../src/world/rail/format.js';
import { buildTimetable, activeAt, consistLayout, motionProfile, CONSISTS, CYCLE, GAP, ACC } from '../src/world/rail/schedule.js';
import { buildBallast, buildRails, buildSleepers, sleeperGeometry, densify } from '../src/world/rail/track.js';
import { buildStructures } from '../src/world/rail/structures.js';
import { buildWires } from '../src/world/rail/wires.js';
import { buildCar, TYPES, TYPE_KEYS, CW_HEIGHT } from '../src/world/rail/cars.js';
import { TYPE_DECALS } from '../src/world/rail/livery.js';
import { registerColliders, COLLIDERS_FILE } from '../src/world/rail/colliders.js';
import { streets } from '../pipeline/trees/streets.mjs';
import { Heightfield } from '../src/core/heightfield.js';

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

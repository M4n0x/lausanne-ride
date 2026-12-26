// Escaliers des Grandes-Roches, the bar of Les Jardins, Passage de l'Hôtel de Ville, public lift at the Pont Bessières (w19, reports 93, 94, 99, 101).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseVenues, THING_SIZE } from '../src/world/venues/format.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { frameOf, meshEntrance } from '../src/world/metro/entrances.js';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { risers } from '../src/world/walls/cut.js';
import { MeshBuilder } from '../src/world/metro/structures.js';
import { parseShopfronts } from '../src/world/buildings/shopfronts.js';
import { portalGeometry } from '../src/world/buildings/portals.js';
import { Builder, makeFrame } from '../src/world/hero-palud/geom.js';
import { buildHdv } from '../src/world/hero-palud/hdv.js';
import { buildVault, VAULT, vaultAt } from '../src/world/hero-palud/hdv-passage.js';

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)), json = (p) => JSON.parse(read(p));
const { world, heightfield: hf } = await loadWorld();
const unzip = (p) => { const b = zlib.gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const buf = unzip(FOOTPRINTS_FILE);
const houses = parseFootprints(buf);

/** Rides from (x, z) through the points of a line, t seconds at the most; → the states on the way */
function ride(line, t, throttle = 0.6, y) {
  const [[x, z], ...to] = line, dir = [to[0][0] - x, to[0][1] - z];
  const s = createBikeState({ x, z, y: y ?? world.groundAt(x, z, 1e4).y, heading: Math.atan2(dir[0], -dir[1]) }, world), out = [];
  if (y !== undefined) s.y = y;
  let k = 0;
  for (let i = 0; i < t * 120 && k < to.length; i++) {
    const [ax, az] = to[k], want = Math.atan2(ax - s.x, -(az - s.z)), d = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
    stepBike(s, { throttle: (s.speed ?? 0) > 4 ? 0 : throttle, steer: Math.max(-1, Math.min(1, d * 2)), brake: 0, boost: false }, 1 / 120, world);
    if (i % 12 === 0) out.push({ x: s.x, y: s.y, z: s.z });
    if (Math.hypot(ax - s.x, az - s.z) < 0.9) k++;
  }
  return { out, there: k === to.length };
}

test('report 93: Escaliers des Grandes-Roches: 26 steps, a landing, 18 steps, from wall to wall, on the levels of the laser', () => {
  const f = hf.pits.flights.find((q) => q.id === 990979022);
  assert.deepEqual(f.n, [26, 0, 18]); assert.ok(f.w >= 2.2 && f.w <= 2.6, `${f.w} m wide`);
  assert.ok(!hf.pits.flights.some((q) => q.id === 1054564186), 'the upper flight is drawn twice');
  // laser 2025, medians of the ground points on the line: z, height
  const line = (z) => (z < -812.6 ? 141.7 + ((138.1 - 141.7) * (z + 812.6)) / (-820.2 + 812.6) : 145.04 + ((141.73 - 145.04) * (z + 796.95)) / (-812.55 + 796.95));
  for (const [z, y] of [[-797.7, 506.3], [-800, 507.5], [-802.5, 508.75], [-805.6, 510.03], [-808.4, 510.95], [-811, 512.2], [-814.5, 513.1], [-817.5, 513.5], [-820.5, 513.85]])
    for (const t of [-0.8, 0, 0.8]) { const h = hf.getHeight(line(z) + t, z); assert.ok(Math.abs(h - y) < 0.3, `${h.toFixed(2)} instead of ${y} at z ${z}, ${t} m beside the line`); }
  // the level place beside its head, and the garden 3.6 m under the landing
  for (const [x, z] of [[144.5, -813], [146, -813], [147.5, -812.7], [148.5, -812], [146, -811.2]]) { const { y } = world.groundAt(x, z, 514); assert.ok(Math.abs(y - 513.1) < 0.2, `place ${y} at ${x}, ${z}`); }
  for (const [x, z] of [[147, -804], [147.5, -801]]) assert.ok(Math.abs(hf.getHeight(x, z) - 506.3) < 0.4, `garden ${hf.getHeight(x, z)}`);
});

test('report 93: down and up the Escaliers des Grandes-Roches by bicycle', () => {
  const top = [140.6, -816], bottom = [145.3, -795.4], line = [[141.7, -812.7], [143.3, -805.1], [145.05, -796.9]];
  const down = ride([top, ...line, bottom], 30);
  assert.ok(down.there, `stops at ${JSON.stringify(down.out.at(-1))}`); assert.ok(down.out.at(-1).y < 506.4);
  const up = ride([bottom, ...line.slice().reverse(), top], 60, 1);
  assert.ok(up.there, `stops at ${JSON.stringify(up.out.at(-1))}`); assert.ok(up.out.at(-1).y > 512.9);
});

test('report 94: the bar of Les Jardins stands at the end wall of Rue Pierre-Viret 6, on the level of the garden', () => {
  const hut = parseVenues(json('venues/venues.json')).things.filter((t) => t.kind === 'hut');
  assert.equal(hut.length, 1);
  const [b] = hut, F = { r: [Math.cos(b.h), Math.sin(b.h)], f: [Math.sin(b.h), -Math.cos(b.h)] }, at = (a, d) => [b.x + F.r[0] * a + F.f[0] * d, b.z + F.r[1] * a + F.f[1] * d];
  const away = ([x, z]) => Math.min(...houses.filter((h) => h.id === 744).flatMap(({ ring: r }) => Array.from({ length: r.length / 2 }, (_, i) => {
    const j = (2 * i + 2) % r.length, dx = r[j] - r[2 * i], dz = r[j + 1] - r[2 * i + 1], t = Math.max(0, Math.min(1, ((x - r[2 * i]) * dx + (z - r[2 * i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - r[2 * i] - dx * t, z - r[2 * i + 1] - dz * t);
  })));
  const [w, d] = THING_SIZE.hut;
  for (const a of [-w + 0.3, 0, w - 0.4]) assert.ok(away(at(a, -d)) < 0.3, `its back is ${away(at(a, -d)).toFixed(2)} m from the house`);
  for (const a of [-w, 0, w]) for (const o of [-0.4, d, d + 1, d + 2]) { const y = hf.getHeight(...at(a, o)); assert.ok(Math.abs(y - 516.55) < 0.2, `ground ${y.toFixed(2)} at ${at(a, o)}`); }
});

test("report 99: Passage de l'Hôtel de Ville: the arch on the Louve, a closed vault, the first bay of the arcade", async () => {
  const o = json('buildings/openings.json'), all = Array.isArray(o) ? o : o.openings, P = all.filter((q) => q.way === 44386781);
  assert.equal(P.length, 1); assert.ok(Math.abs(P[0].a - 1.3) < 0.01 && P[0].own, 'its arch is 2.6 m wide, the model draws the rest'); assert.equal(P[0].m.length, 2, 'its two ends');
  assert.ok(!all.some((q) => q.b === 814 && q.way === 337140170), 'a second bay beside the arch at the Louve');
  const { a, b } = VAULT, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]], off = (x, z) => (x - a[0]) * n[0] + (z - a[1]) * n[1];
  const way = json('roads/roads.json').ways.find((w) => w.id === 44386781);
  for (let i = 0; i < way.pts.length; i += 2) assert.ok(Math.abs(off(way.pts[i], way.pts[i + 1])) < 0.2, 'the paving runs beside the passage');
  // no frame of the general kind at either end: one stood beside the arch, one inside the arcade
  const ends = parseShopfronts(unzip('buildings/shopfronts.bin.gz')).mouths.filter((m) => m.building === 814 && Math.abs(off((m.x0 + m.x1) / 2, (m.z0 + m.z1) / 2)) < 2);
  assert.equal(ends.length, 2); assert.equal(portalGeometry(ends).position.length, 0, 'a frame beside the model\'s own');
  for (const s of [0.12, 0.3, 0.5, 0.7]) {          // walls on either side all the way
    const [x, z] = vaultAt(s * L), y = world.groundAt(x, z, 495).y;
    for (const k of [-1, 1]) assert.ok(ride([[x, z], [x + n[0] * 3.5 * k, z + n[1] * 3.5 * k]], 3, 0.5, y).out.every((p) => Math.abs(off(p.x, p.z)) < 1.6), `open at the side, ${Math.round(s * L)} m from the Louve`);
  }
  const { byId, chunks, decode } = await loadBuildings();     // nothing hangs under its crown
  for (const [ci, s0, m] of byId.get(814)) {
    const { pos, idx, o: c, s } = decode(chunks[ci]);
    for (let q = s0; q < s0 + m; q++) {
      const [A, B, C] = [0, 1, 2].map((k) => { const v = 4 * idx[3 * q + k]; return [0, 1, 2].map((e) => c[e] + pos[v + e] * s); }), d = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
      if (Math.abs(d) > 1e-6) for (let u = 0.5; u < 28; u += 1.5) {
        const [x, z] = vaultAt(u), v = ((z - A[2]) * (C[0] - A[0]) - (x - A[0]) * (C[2] - A[2])) / d, w = ((B[2] - A[2]) * (x - A[0]) - (B[0] - A[0]) * (z - A[2])) / d;
        const y = A[1] + v * (B[1] - A[1]) + w * (C[1] - A[1]) - hf.getHeight(x, z);
        if (v >= 0 && w >= 0 && v + w <= 1) assert.ok(y < 0.3 || y > 3.4, `a ceiling ${y.toFixed(1)} m over the ground, ${Math.round(u)} m from the Louve`);
      }
    }
  }
  assert.ok(ride([[-104.6, -831], [-98, -835.5], [-76.8, -849.8], [-69, -853.8]], 40, 1).there, 'nobody gets through');
  // the model: whoever stands inside sees its walls and its vault on all sides (one looked into the hollow house) and out at both ends
  const hdv = json('hero-palud/palud.json').hdv, H = makeFrame(hdv.frame.o, hdv.frame.t, hdv.frame.n), hits = (B) => {
    const T = Object.values(B.parts).map((p) => p.pos);
    return (o, d, far) => T.some((p) => { for (let i = 0; i < p.length; i += 9) {
      const e = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], f = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], k = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
      if (Math.abs(k) < 1e-9) continue;
      const g = [o[0] - p[i], o[1] - p[i + 1], o[2] - p[i + 2]], u = (g[0] * h[0] + g[1] * h[1] + g[2] * h[2]) / k, q = [g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / k, r = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / k;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && r > 0.02 && r < far) return true;
    } return false; });
  };
  const V = new Builder(); buildVault(V, hdv.vault, H); const seen = hits(V);
  for (let s = 0.7; s < 28; s += 0.45) for (let w = 0; w <= 12; w++) {
    const [x, z] = vaultAt(s), c = Math.cos((Math.PI * w) / 12), u = Math.sin((Math.PI * w) / 12);
    assert.ok(seen([x, hf.getHeight(x, z) + 1.6, z], [n[0] * c, u, n[1] * c], 3.6), `a gap in the lining, ${s.toFixed(1)} m from the Louve, ${w * 15}° up from the right`);
  }
  const [x, z] = vaultAt(15), y = hf.getHeight(x, z) + 1.5;
  for (const k of [-1, 1]) for (const q of [-0.7, 0, 0.7]) assert.ok(!seen([x + n[0] * q, y, z + n[1] * q], [t[0] * k, k * 0.09, t[1] * k], 40), 'something stands across it');
  // the arcade is open to the square: no low wall across its bays
  const A = new Builder(); buildHdv(A, H, hdv, { lod: 'near', deep: true }); const met = hits(A);
  for (let i = 0; i < 7; i++) { const u = ((i + 0.5) * hdv.frame.len) / 7, p = H(u, hf.getHeight(...((q) => [q[0], q[2]])(H(u, 0, 0.3))) + 0.3, 0.9); assert.ok(!met(p, H.dir(0, 0, -1), 2.5), `a wall before bay ${i + 1}`); }
});

test('report 101: the public lift beside the obelisk of the Pont Bessières, doors on the bridge and in the Rue Saint-Martin, no hole beside it', () => {
  const L = json('metro/metro.json').entrances.filter((e) => e.style === 'tower');
  assert.equal(L.length, 1);
  const [e] = L, F = frameOf(e), H = (x, z) => hf.getHeight(x, z);
  assert.ok(Math.abs(e.y - 515.5) < 0.2, `upper door at ${e.y}`); assert.ok(Math.abs(H(...F.at(0, 2.6)) - e.y) < 0.15);
  assert.ok(Math.abs(H(...F.at(0, -3)) - e.foot) < 0.4, `street ${H(...F.at(0, -3))} at the lower door`);
  const B = new MeshBuilder(), G = new MeshBuilder(); meshEntrance(B, G, e, (x, z) => H(x, z), null);
  const ys = B.pos.filter((_, i) => i % 3 === 1); assert.ok(Math.max(...ys) > 519.5 && Math.min(...ys) < e.foot);
  // the pavement is level up to the railing, the glass and the lift
  for (const [x, z] of [[236.5, -741.5], [238.4, -740.9], [237.7, -742.9], [239.2, -743.9], [240.4, -745], [241.5, -746.2]]) assert.ok(Math.abs(H(x, z) - 515.5) < 0.2, `${H(x, z).toFixed(2)} at ${x}, ${z}`);
  // and nobody falls into the pit
  for (const [x, z, tx, tz] of [[237, -739.5, 234.4, -743.6], [239, -741, 236.2, -744], [240.5, -742.5, 237.9, -746.5]]) {
    const { out } = ride([[x, z], [tx, tz], [tx * 2 - x, tz * 2 - z]], 5, 0.8);
    assert.ok(out.every((p) => p.y > 515), `over the edge at ${JSON.stringify(out.find((p) => p.y <= 515))}`);
  }
});

test('report 116: one can walk round the lift at the head of the Pont Bessières and along the hotel, behind a railing, 17 m over the yard', () => {
  const A = [222.6, -725.3], d = [-0.7274, 0.6862], n = [-0.6862, -0.7274], at = (t, o) => [A[0] + d[0] * t + n[0] * o, A[1] + d[1] * t + n[1] * o];      // along the front of the hotel, out from it
  for (const [t, o] of [[-4.6, 0.4], [-4, 1.2], [-2, 0.3], [-1, 1.5], [2, 1], [7, 1], [12, 1.2], [15, 0.8]]) {
    const [x, z] = at(t, o), y = world.groundAt(x, z, 516.5).y; assert.ok(Math.abs(y - 515.46) < 0.08, `${y.toFixed(2)} on the gallery at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  for (const [x, z, h] of [[226.8, -729.2, 515.4], [225.4, -727.2, 515.45], [224.2, -725.8, 515.4], [226, -723.4, 515.3], [229.2, -720.2, 515.1], [232.6, -720, 514.87]]) { const y = world.groundAt(x, z, 516.5).y; assert.ok(Math.abs(y - h) < 0.25, `${y.toFixed(2)} for ${h} beside the lift at ${x}, ${z}`); }
  const on = ride([[227.4, -729.9], at(-4.3, 1), at(2, 0.95), at(13, 0.95)], 25, 0.5, 515.6);
  assert.ok(on.there, 'nobody gets along it'); assert.ok(on.out.every((p) => p.y > 515.2), 'down through the gallery');
  for (const t of [-3, 1, 5, 9, 13]) assert.ok(ride([at(t, 0.8), at(t, 5)], 3, 0.6, 515.5).out.every((p) => p.y > 515.2), `no railing ${t} m along the front`);
  // the yard below: open under the gallery up to the wall, and its path goes through
  for (const [t, o] of [[-3, 1], [0, 1.2], [4, 1], [10, 1]]) { const [x, z] = at(t, o), y = world.groundAt(x, z, 500).y; assert.ok(y < 498.9, `the yard is filled up to ${y.toFixed(1)} at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
  assert.ok(ride([[213, -717.6], [219.5, -724.7], [221.8, -728.4]], 12, 0.5, 498.6).there, 'the path in the yard is closed');
});

// (levels and places: laser points of 2025. u = metres into the hill from the south pier, v = metres east of the bridge's axis)
test('report 101: stairs lead from the Rue Saint-Martin up to the door of the metro under the head of the Pont Bessières, and down again', () => {
  const at = (u, v) => [227.1 + u * 0.677 + v * 0.735, -738.7 + u * 0.735 - v * 0.677];
  for (const [u, h] of [[-6, 492.55], [-3, 493.45], [-1.5, 494.25], [0.5, 495.13], [2.2, 495.8], [3, 496.35], [4.5, 496.45], [5.6, 496.45]]) for (const v of [9.3, 10, 10.6]) {
    const y = world.groundAt(...at(u, v), h + 0.5).y; assert.ok(Math.abs(y - h) < 0.15, `${y.toFixed(2)} for ${h}, ${u} m in, ${v} m out`);
  }
  const up = ride([at(-12, 10), at(-5.5, 10), at(0.5, 10), at(5.2, 10)], 25, 0.7, 492.6); assert.ok(up.there, `ends at ${JSON.stringify(up.out.at(-1))}`);
  const down = ride([at(5.2, 10), at(0.5, 10), at(-5.5, 10), at(-12, 10)], 25, 0.5, 496.45); assert.ok(down.there && down.out.at(-1).y < 493, 'nobody gets down again');
  // the ground draws no face across the hall, under the edge of the pavement
  const across = [];
  for (let i = 741; i < 745; i++) for (let j = 376; j < 380; j++) {
    const n = hf.cuts.index[j * 1250 + i]; if (n < 2) continue;
    const R = risers(hf.cuts.cell(n - 2));
    for (let q = 0; q < R.length; q += 10) for (const t of [0.1, 0.5, 0.9]) {
      const x = -1249 + 2 * (i + R[q] + (R[q + 4] - R[q]) * t) - 227.1, z = -1499 + 2 * (j + R[q + 1] + (R[q + 5] - R[q + 1]) * t) + 738.7, v = x * 0.735 - z * 0.677;
      if (v > 8.8 && v < 11.2 && R[q + 3] - R[q + 2] > 10) across.push(v.toFixed(1));
    }
  }
  assert.deepEqual(across, []);
  // closed: the door, the walls of the hall, the pier; the pavement over it is whole
  for (const to of [[9, 10], [4.5, 14], [4.5, 6]]) for (const p of ride([at(4.2, 10), at(...to)], 3, 0.5, 496.45).out) assert.ok(Math.abs(p.y - 496.45) < 0.3 || p.y < 496.45, `out of the hall at ${p.y}`);
  for (const [u, v] of [[4.2, 9], [4.2, 10.5], [5, 10], [6, 9.5], [2.5, 7], [1.5, 6.5]]) { const y = world.groundAt(...at(u, v), 516.5).y; assert.ok(Math.abs(y - 515.5) < 0.2, `a hole in the pavement, ${y.toFixed(1)} at ${u}, ${v}`); }
});

test('report 101: the pier of the Pont Bessières stands on its plinth, nobody looks or walks into the station below the tracks', () => {
  const at = (u, v) => [227.1 + u * 0.677 + v * 0.735, -738.7 + u * 0.735 - v * 0.677];
  for (let v = -4.5; v < 8; v += 1) {      // (west of it the yard climbs to the upper door)
    const { out } = ride([at(-9, v), at(-3, v), at(2, v)], 5, 0.6, 492.6);
    assert.ok(out.every((p) => (p.x - 227.1) * 0.677 + (p.z + 738.7) * 0.735 < -5), `into the hill ${v} m from the axis`);
  }
  for (let v = -5; v < 8; v += 1) { const y = world.groundAt(...at(-5.5, v), 494).y; assert.ok(y < 493, `a bank of ${y.toFixed(1)} before the plinth, ${v} m from the axis`); }
  // the lift stands where the laser has its roof (u 0.5 to 4.0, v 11.0 to 14.0)
  const e = json('metro/metro.json').entrances.find((q) => q.style === 'tower'), u = (e.x - 227.1) * 0.677 + (e.z + 738.7) * 0.735, v = (e.x - 227.1) * 0.735 - (e.z + 738.7) * 0.677;
  assert.ok(Math.abs(u - 2.25) < 0.3 && Math.abs(v - 12.5) < 0.5, `lift at ${u.toFixed(2)}, ${v.toFixed(2)}`);
});

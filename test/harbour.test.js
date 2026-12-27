// The harbours of Vidy and Ouchy as measured (w19): straight edges with their paving level up to the stone, three moles, the boats in their berths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadWorld } from '../src/robot/load-world.js';
import { STEP_UP } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { quayEdges, moles, stones, within } from '../src/world/shore/layout.js';
import { buildAll } from '../src/world/shore/geometry.js';
import { createQuayWalls } from '../src/world/water/quays.js';
import { decodeMoored, footprint } from '../src/world/boats/format.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const data = read('shore/shore.json'), LAKE = data.lake;
const { world, heightfield: hf } = await loadWorld();
const edges = quayEdges(data), M = moles(data), W = M.find((m) => m.id === 'west'), O = M.find((m) => m.id === 'ouchy');
const seg = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a.x - t * dx, z - a.z - t * dz); };
const far = (P, x, z) => { let d = Infinity; for (let i = 0; i + 1 < P.length; i++) d = Math.min(d, seg(x, z, P[i], P[i + 1])); return d; };
/** Calls fn(x, z, nx, nz (inland), y of the edge, edge) every `step` metres along every measured edge, `clear` m from its ends and corners. */
function along(step, clear, fn) {
  for (const e of edges) {
    const P = e.pts, at = [0], turn = (i) => { const u = (k) => Math.atan2(P[k + 1].z - P[k].z, P[k + 1].x - P[k].x), d = u(i) - u(i - 1); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
    for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const corners = at.filter((_, i) => i === 0 || i === P.length - 1 || turn(i) > 0.35);
    for (let i = 0; i + 1 < P.length; i++) {
      const p = P[i], q = P[i + 1], L = at[i + 1] - at[i], nx = -(q.z - p.z) / L, nz = (q.x - p.x) / L;
      for (let s = Math.ceil(at[i] / step) * step; s < at[i + 1]; s += step) {
        if (corners.some((c) => Math.abs(c - s) < clear)) continue;
        const t = (s - at[i]) / L;
        fn(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t, nx, nz, p.y + (q.y - p.y) * t, e);
      }
    }
  }
}

// outermost points of the paving in the laser survey of 2025, read off within a metre along the edge: x, z, height of the paving over the lake
const LASER = [[-1041.15, 675.23, 0.93], [-1075.1, 644.62, 0.9], [-1110.27, 612.38, 0.9], [-1145.38, 598.54, 1.38], [-1216.95, 576.07, 1.36], [-958.33, 766.19, 0.88], [-847.81, 726.64, 0.87],
  [-871.38, 735.17, 0.87], [-895, 743.54, 0.86], [-660.54, 858.42, 0.9], [-687.2, 834.02, 0.9], [-713.82, 809.58, 0.91], [-740.58, 785.29, 0.89], [-767.09, 760.74, 0.86], [-793.71, 736.31, 0.89],
  [-651.88, 975.58, 0.88], [-644.98, 949.71, 0.89], [-638.28, 923.8, 0.9], [-447.78, 949.93, 0.88], [-431.18, 964.89, 0.87], [-1232.62, 704.88, 1.21], [-1210.4, 744.74, 1.19], [-1183.66, 770, 1.21],
  [-1156.1, 794.38, 1.24], [-1127.74, 817.83, 1.28], [-1098.65, 840.35, 1.29], [-1068.98, 862.12, 1.36], [-936.19, 865.93, 1.04], [-907.67, 892.43, 1.04], [-873.85, 911.75, 1.06], [-836.54, 922.78, 1.09],
  [-795.65, 925.46, 1.07], [-758.8, 928.22, 1.07]];

test('the drawn edge of the quays and moles lies where the laser has it, within 0.25 m, and so does its height within 6 cm', () => {
  const g = createQuayWalls(THREE, new ArrayBuffer(0), { lake: LAKE, edges }).mesh.geometry, p = g.attributes.position, n = g.attributes.normal, ix = g.index.array;
  const faces = [];
  for (let i = 0; i < ix.length; i += 3) {
    const v = [ix[i], ix[i + 1], ix[i + 2]].map((k) => ({ x: p.getX(k), y: p.getY(k), z: p.getZ(k) }));
    if (Math.abs(n.getY(ix[i])) < 0.01 && Math.min(...v.map((q) => q.y)) < LAKE - 2) faces.push(v);     // (goes down to the bed: the face towards the water)
  }
  const bad = [];
  for (const [x, z, y] of LASER) {
    let d = Infinity, top = 0;
    for (const v of faces) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const e = seg(x, z, v[a], v[b]); if (e < d - 1e-6) { d = e; top = Math.max(...v.map((q) => q.y)); } }
    if (d > 0.25 || Math.abs(top - LAKE - y) > 0.06) bad.push(`${x}, ${z}: ${d.toFixed(2)} m off, ${(top - LAKE - y).toFixed(2)} m over`);
  }
  assert.deepEqual(bad, []);
});

test('the paving reaches the edge stone without a step: under 3 cm, or the kerb the laser shows', () => {
  let n = 0; const bad = [];
  along(1, 1.5, (x, z, nx, nz, y, e) => {
    const d = e.stone + 0.1, step = y - e.up - hf.getHeight(x + nx * d, z + nz * d), walk = M.find((m) => m.id === e.id);
    n++;
    if (walk && within(walk.walk, x + nx * d, z + nz * d)) { const g = world.groundAt(x + nx * d, z + nz * d, y + 0.2).y; if (Math.abs(g - y) > 0.03) bad.push(`${e.id} ${x.toFixed(1)}, ${z.toFixed(1)}: walk ${(y - g).toFixed(3)}`); }
    else if (Math.abs(step) > 0.03) bad.push(`${e.id} ${x.toFixed(1)}, ${z.toFixed(1)}: ${step.toFixed(3)}`);
  });
  assert.ok(n > 1100, `${n} places`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${n}`);
});

test('no notch behind an edge and nothing of the ground before it (every 0.5 m through the cut ground)', () => {
  let n = 0; const holes = [], out = [], over = (x, z, y) => (M.some((m) => within(m.walk, x, z)) ? world.groundAt(x, z, y + 0.2).y : hf.getHeight(x, z));
  along(0.5, 0.5, (x, z, nx, nz, y, e) => {
    if (x < hf.meta.x0) return;                                              // (the ground ends there)
    n++;
    const tongue = [e.pts[0], e.pts.at(-1)].some((p) => Math.hypot(p.x - x, p.z - z) < 5);     // the ends of two quays are narrower than 2.5 m, with water behind them (laser)
    for (const d of tongue ? [0.05, 0.3, 0.6] : [0.05, 0.3, 0.6, 1, 1.5, 2, 2.5]) { const h = over(x + nx * d, z + nz * d, y); if (h < y - e.up - 0.2) { holes.push(`${e.id} ${(x + nx * d).toFixed(1)}, ${(z + nz * d).toFixed(1)}: ${(h - y).toFixed(2)}`); break; } }
    for (const d of [0.1, 0.4, 0.8, 1.3]) { const h = hf.getHeight(x - nx * d, z - nz * d); if (h > y - 0.02) { out.push(`${e.id} ${(x - nx * d).toFixed(1)}, ${(z - nz * d).toFixed(1)}: ${(h - LAKE).toFixed(2)}`); break; } }
  });
  assert.ok(n > 2200, `${n} places`);
  assert.deepEqual(holes.slice(0, 12), [], `${holes.length} notches`);
  assert.deepEqual(out.slice(0, 12), [], `${out.length} places where ground stands over the edge`);
});

test('the moles: a level concrete walk as wide as measured, a low wall and stones on the whole lake side and round the head', () => {
  const S = stones(data, (x, z) => hf.getHeight(x, z));
  for (const [m, wide, from] of [[W, 3.6, [-1207, 748]], [O, 2.7, [-950, 848]]]) {
    const e = edges.find((q) => q.id === m.id).pts, i0 = e.findIndex((p) => Math.hypot(p.x - from[0], p.z - from[1]) < 2.5), gaps = [];
    assert.ok(i0 >= 0, `${m.id}: starts at ${from}`);
    const w = e.slice(i0, -3).map((p) => far(m.back, p.x, p.z));
    assert.ok(w.every((v) => Math.abs(v - wide) < 0.35), `${m.id}: ${Math.min(...w).toFixed(2)} to ${Math.max(...w).toFixed(2)} m wide`);
    let k = 0;
    for (let i = 0; i + 1 < m.back.length; i++) {
      const a = m.back[i], b = m.back[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / L, nz = -(b.x - a.x) / L;
      for (let s = 0.5; s < L; s += 1) { const x = a.x + ((b.x - a.x) * s) / L + nx * 1.7, z = a.z + ((b.z - a.z) * s) / L + nz * 1.7; k++; if (S.filter((q) => Math.hypot(q.x - x, q.z - z) < 1.7).length < 3) gaps.push(`${x.toFixed(0)}, ${z.toFixed(0)}`); }
    }
    assert.ok(k > 240, `${m.id}: ${k} m of wall`);
    assert.ok(gaps.length <= k * 0.02, `${m.id}: no stones at ${gaps.slice(0, 10).join('; ')} (${gaps.length} of ${k})`);
  }
  const names = [...buildAll(data, (x, z) => hf.getHeight(x, z))].filter(Boolean).map((g) => g.name);
  assert.ok(names.includes('mole-west') && names.includes('mole-ouchy'));
  // the spur past the fountain is solid to its end
  for (let t = 0; t <= 1; t += 0.05) { const h = hf.getHeight(-645.6 + 13.8 * t, 1049.3 + 17.7 * t) - LAKE; assert.ok(h > 1.1 && h < 2.1, `spur at ${t.toFixed(2)}: ${h.toFixed(2)}`); }
});

/** Rides through the points; → what happened, the lowest point against the ground there and how much of the way lay on water. */
function ride(P, seconds = 240) {
  const st = createBikeState({ x: P[0][0], z: P[0][1], heading: Math.atan2(P[1][0] - P[0][0], -(P[1][1] - P[0][1])) }, world);
  let k = 1, event = null, low = Infinity, wet = 0, sunk = 0;
  for (let i = 0; i < seconds / STEP && k < P.length; i++) {
    const dx = P[k][0] - st.x, dz = P[k][1] - st.z;
    if (Math.hypot(dx, dz) < 1) { k++; continue; }
    let e = Math.atan2(dx, -dz) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    const v = Math.hypot(st.vx ?? 0, st.vz ?? 0) || Math.abs(st.speed ?? 0);
    event = stepBike(st, { throttle: v < 4 ? 0.7 : 0, brake: v > 5 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)) }, STEP, world) || event;
    low = Math.min(low, st.y - LAKE);
    const g = world.groundAt(st.x, st.z, st.y + STEP_UP);
    if (g.kind === 'water') wet++;
    if (st.y < hf.getHeight(st.x, st.z) - 0.05) sunk++;
  }
  return { reached: k === P.length, event, low, wet, sunk, at: [st.x.toFixed(1), st.z.toFixed(1)] };
}

test('one rides on to each mole, along it to the head and back, never through the ground or on the water', () => {
  const middle = (m, from) => { const e = edges.find((q) => q.id === m.id).pts, i0 = e.findIndex((p) => Math.hypot(p.x - from[0], p.z - from[1]) < 2.5); return e.slice(i0, -3).map((p) => { const w = (far(m.back, p.x, p.z) - m.wall) / 2; return [p.x + p.nx * w, p.z + p.nz * w]; }); };
  for (const [name, P] of [['west', [[-1243.5, 711], [-1241, 716], [-1238.3, 719.6], [-1233.5, 724.2], [-1221, 736.8], ...middle(W, [-1207, 748]), [-1040.5, 882.5]]], ['ouchy', [[-960.5, 830.5], [-958.5, 836], ...middle(O, [-950, 848]), [-728, 940]]]]) for (const way of [P, [...P].reverse()]) {
    const r = ride(way);
    assert.ok(r.reached && !r.event && !r.wet && !r.sunk && r.low > 0.9, `${name}: ${JSON.stringify(r)}`);
  }
});

test('boats: at least 800, none in a quay, a mole or another boat', () => {
  const boats = decodeMoored(read('boats/boats.json').moored), hit = [];
  assert.ok(boats.length >= 800, `${boats.length} boats`);
  for (const b of boats) {
    const hx = Math.sin(b.h), hz = -Math.cos(b.h), f = footprint(b), w = b.beam / 2;
    for (const [l, t] of [[f.fore, 0], [f.fore * 0.6, 0.8], [f.fore * 0.6, -0.8], [0, 1], [0, -1], [-f.aft, 0.8], [-f.aft, -0.8]]) {
      const x = b.x + hx * l - hz * w * t, z = b.z + hz * l + hx * w * t;
      if (M.some((m) => within(m.walk, x, z)) || edges.some((e) => e.pts.some((p, i) => { const q = e.pts[i + 1]; if (!q) return false; const L = Math.hypot(q.x - p.x, q.z - p.z), u = ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / L, v = (-(x - p.x) * (q.z - p.z) + (z - p.z) * (q.x - p.x)) / L; return u > 0 && u < L && v > 0 && v < 3; }))) { hit.push(`${b.x}, ${b.z}`); break; }
    }
  }
  assert.deepEqual(hit, []);
});

test('boats: none lies over a jetty', () => {
  const j = read('boats/boats.json'), hit = [];
  for (const b of decodeMoored(j.moored)) {
    const hx = Math.sin(b.h), hz = -Math.cos(b.h), f = footprint(b);
    for (const P of j.pontoons) for (let i = 0; i + 1 < P.length; i++) for (let l = -f.aft; l <= f.fore; l += 0.5) {
      if (seg(b.x + hx * l, b.z + hz * l, { x: P[i][0], z: P[i][1] }, { x: P[i + 1][0], z: P[i + 1][1] }) < 1.15) { hit.push(`${b.x}, ${b.z}`); l = 99; }
    }
  }
  assert.deepEqual([...new Set(hit)], []);
});

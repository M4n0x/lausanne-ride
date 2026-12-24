// Roofs (src/world/buildings/roofs.js, pipeline/buildings/roofs.py): one look per building, chimneys, dormers, edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import assets from '../src/core/assets.js';
import { Events } from '../src/core/events.js';
import { CONFIG } from '../src/core/config.js';
import buildingsLayer from '../src/world/buildings/index.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { undouble } from '../pipeline/buildings/undouble.mjs';
import { parseRoofs, dressRoofs, roofEdges, ROOF, PART, ROOF_FILE, ORIGIN } from '../src/world/buildings/roofs.js';

const file = new URL(`../public/data/${ROOF_FILE}`, import.meta.url);
const load = async () => parseRoofs(await assets.loadBinary(ROOF_FILE));

test('roofs: every building has a material and a plausible colour, parts have plausible sizes', async () => {
  assert.ok(fs.statSync(file).size < 350e3, 'download budget');
  const { looks, count } = await load();
  assert.ok(looks.size > 2500 && count > 10000 && count < 25000, `${looks.size} buildings, ${count} parts`);
  let tiled = 0;
  const kinds = [0, 0, 0, 0];
  for (const l of looks.values()) {
    for (const [code, ...rgb] of [l.pitched, l.flat]) {
      assert.ok(code >= ROOF.TILE && code <= ROOF.GREEN);
      const m = Math.max(...rgb);
      assert.ok(m > 30 && m < 245, `building ${l.id}: ${rgb}`);
    }
    if (l.pitched[0] === ROOF.TILE) { tiled++; assert.ok(l.pitched[1] > l.pitched[3] * 1.2, `tile is red-brown: ${l.id} ${l.pitched}`); }
    for (const p of l.parts) {
      kinds[p.kind]++;
      if (p.kind === PART.CHIMNEY) assert.ok(p.w >= 0.5 && p.w <= 3.5 && p.d <= 3.5 && Math.min(p.w, p.d) <= 1.7 && p.h > 0.8 && p.h < 3.5);
      if (p.kind === PART.DORMER) assert.ok(p.w >= 0.8 && p.w <= 9.1 && p.slope > 0.28 && p.h < 2.4);
    }
  }
  assert.ok(tiled / looks.size > 0.8, 'Lausanne is a town of tiled roofs');
  assert.ok(kinds.every((n) => n > 100), `${kinds}`);
});

test('roofs: dressRoofs colours slopes and flat parts apart and appends closed runs of parts', () => {
  // one building: a slope (0,1,2) and a flat part (1,3,2) sharing an edge
  const c = { cx: 0, cz: 0, origin: [0, 400, 0], scale: 0.01, verts: 4, tris: 2, bld: [[7, 0, 2]] };
  const pos = Uint16Array.from([0, 0, 0, 0, 1000, 500, 0, 0, 1000, 500, 1000, 0, 2000, 500, 0, 0]);
  const col = new Uint8Array(16).fill(9);
  for (let v = 0; v < 4; v++) col[4 * v + 3] = 5;
  const ext = new Uint16Array(16);
  const look = { id: 7, pitched: [ROOF.TILE, 150, 90, 70], flat: [ROOF.GRAVEL, 120, 120, 120], parts: [
    { kind: PART.CHIMNEY, x: 5, y: 402.5, z: 4, heading: 0, w: 1, d: 0.6, h: 1.5, slope: 0.5 },
    { kind: PART.DORMER, x: 4, y: 402, z: 3, heading: -Math.PI / 2, w: 1.6, d: 2, h: 1.4, slope: 0.5 }] };
  const out = dressRoofs({ c, pos, col, ext, idx: Uint16Array.from([0, 1, 2, 1, 3, 2]) }, new Map([[7, look]]));
  const codeAt = (t, k) => out.ext[4 * out.idx[3 * t + k] + 2];
  for (let k = 0; k < 3; k++) { assert.equal(codeAt(0, k), ROOF.TILE); assert.equal(codeAt(1, k), ROOF.GRAVEL); }
  assert.deepEqual(out.c.bld[0], [7, 0, 2]);
  assert.deepEqual(out.c.bld[1], [7, 2, out.c.tris - 2]);
  assert.equal(out.idx.length, out.c.tris * 3);
  assert.equal(out.sizes[1].length, out.c.tris - 2);
  assert.ok(Math.max(...out.idx) < out.c.verts);
  // a building without a look stays as it is
  const p = { c, pos, col, ext, idx: Uint16Array.from([0, 1, 2]) };
  assert.equal(dressRoofs(p, new Map()), p);
});

test('roofs: eaves and ridges of a gable roof', () => {
  // ridge along x at y 5 (z 0), eaves at y 2 (z = -4 and 4), length 10
  const A = [0, 2, -4], B = [10, 2, -4], C = [10, 5, 0], D = [0, 5, 0], E = [10, 2, 4], F = [0, 2, 4];
  const e = roofEdges([...A, ...D, ...C, ...A, ...C, ...B, ...D, ...F, ...E, ...D, ...E, ...C]);
  assert.equal(e.filter((q) => q[0] === 0).length, 2, 'two eaves, no gutter on the gables or the diagonals');
  assert.equal(e.filter((q) => q[0] === 1).length, 1, 'one ridge');
});

test('roofs: the city layer stays within its triangle budget and every roof has a code', async () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 20000);
  camera.position.set(0, 600, 0);
  camera.updateMatrixWorld(true);
  const ctx = { THREE, assets, scene: new THREE.Scene(), camera, config: CONFIG, quality: { shadows: true }, events: new Events(), state: 'loading', progress() {} };
  const L = await buildingsLayer.load(ctx);
  let bare = 0, roofs = 0;
  for (const g of L.groups) {
    const C = g.full.attributes.aCol.array, X = g.full.attributes.aExt.array;
    for (let v = 0; v < C.length; v += 4) {
      if (C[v + 3] >> 6 !== 0 || X[v + 1] & 2048) continue;
      roofs++;
      if (X[v + 2] === 0) bare++;
    }
  }
  assert.ok(bare / roofs < 0.01, `${bare} of ${roofs} roof vertices without a material`);
  assert.ok(L.stats.triangles < 580417 + 220000, `${L.stats.triangles}`);
  L.dispose();
});

// (w17) The shader knows the direction of a slope to 3 parts in 10,000. With the middle of the map as origin, neighbouring pixels of a
// roof out at Ouchy fell on tiles 40 cm apart: grain. So a roof brings a corner of its own as origin, the same for a whole triangle.
test('roofs: tiles are measured from a corner of the same roof', async () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 20000);
  const ctx = { THREE, assets, scene: new THREE.Scene(), camera, config: CONFIG, quality: { shadows: true }, events: new Events(), state: 'loading', progress() {} };
  const L = await buildingsLayer.load(ctx), p = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), e = new THREE.Vector3();
  let slopes = 0, split = 0, far = 0, worst = 0;
  for (const g of L.groups) {
    const { position: P, aCol: C, aExt: X, aU: U } = g.full.attributes, I = g.full.index.array, m = g.mesh?.matrixWorld ?? new THREE.Matrix4();
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]];
      if (C.array[4 * v[0] + 3] >> 6 !== 0 || X.getY(v[0]) & 2048 || !(X.getZ(v[0]) >= 1) || X.getX(v[0]) >= 5000) continue;   // a wall, a shed, no material, own coordinates
      v.forEach((i, k) => p[k].fromBufferAttribute(P, i).applyMatrix4(m));
      n.crossVectors(e.subVectors(p[1], p[0]), new THREE.Vector3().subVectors(p[2], p[0]));
      if (n.length() < 0.02 || Math.abs(n.y) > 0.9976 * n.length()) continue;   // flat: always laid the same way
      slopes++;
      if (v.some((i) => U.getX(i) !== U.getX(v[0]) || X.getX(i) !== X.getX(v[0]))) split++;
      const d = Math.max(...p.map((q) => Math.hypot(U.getX(v[0]) - ORIGIN - q.x, X.getX(v[0]) - ORIGIN - q.z)));
      if (d > 60) far++;
      worst = Math.max(worst, d);
    }
  }
  assert.ok(slopes > 100_000, `${slopes}`);
  assert.equal(split, 0, `${split} of ${slopes} roof triangles with two origins`);
  assert.ok(worst < 150 && far / slopes < 0.01, `${far} of ${slopes} roof triangles more than 60 m from their origin, the worst ${worst.toFixed(0)} m`);
  L.dispose();
});

// ---- roofs and walls that LOD2 leaves out (pipeline/buildings/build.py, wave 17)
/** Per building id: its drawn triangles as [ax, ay, az, bx, by, bz, cx, cy, cz, class] (class 0 = roof), without the roof parts. */
async function drawn() {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 20000);
  const ctx = { THREE, assets, scene: new THREE.Scene(), camera, config: CONFIG, quality: { shadows: true }, events: new Events(), state: 'loading', progress() {} };
  const L = await buildingsLayer.load(ctx), out = new Map();
  for (const g of L.groups) {
    const { position: P, aCol } = g.full.attributes, I = g.src.idx, m = g.mesh?.matrixWorld ?? new THREE.Matrix4(), v = new THREE.Vector3();
    for (let r = 0; r < g.bld.length; r += 3) {
      const id = g.bld[r], n = g.bld[r + 2];
      if (!out.has(id)) out.set(id, []);
      for (let t = g.bld[r + 1]; t < g.bld[r + 1] + n; t++) {
        const T = [];
        for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, I[3 * t + k]).applyMatrix4(m); T.push(v.x, v.y, v.z); }
        T.push(aCol.array[4 * I[3 * t] + 3] >> 6);
        out.get(id).push(T);
      }
    }
  }
  L.dispose();
  return out;
}
const planArea = (T) => ((T[3] - T[0]) * (T[8] - T[2]) - (T[6] - T[0]) * (T[5] - T[2])) / 2;
const wallArea = (T) => Math.hypot((T[4] - T[1]) * (T[8] - T[2]) - (T[5] - T[2]) * (T[7] - T[1]), (T[3] - T[0]) * (T[7] - T[1]) - (T[4] - T[1]) * (T[6] - T[0])) / 2;
/** Calls f(cell x, cell z) for the cells (S m) whose centre lies in the triangle or ring P = [[x, z], ...]. */
function cells(P, S, f) {
  const zs = P.map((p) => p[1] / S);
  for (let r = Math.ceil(Math.min(...zs) - 0.5); r + 0.5 <= Math.max(...zs); r++) {
    const X = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if ((zs[i] > r + 0.5) !== (zs[j] > r + 0.5)) X.push(P[i][0] / S + (r + 0.5 - zs[i]) / (zs[j] - zs[i]) * (P[j][0] - P[i][0]) / S);
    }
    X.sort((a, b) => a - b);
    for (let k = 0; k + 1 < X.length; k += 2) for (let c = Math.ceil(X[k] - 0.5); c + 0.5 <= X[k + 1]; c++) f(c, r);
  }
}

test('roofs: no building stands open to the sky (LOD2 left 183 roofs out)', async () => {
  const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)), T = await drawn(), S = 1, N = 4096, H = N / 2;
  const covered = new Uint8Array(N * N), base = new Map();
  for (const L of T.values()) for (const t of L) if (t[9] === 0) cells([[t[0], t[2]], [t[3], t[5]], [t[6], t[8]]], S, (c, r) => { covered[(r + H) * N + c + H] = 1; });
  for (const { id, ring } of rings) {
    const b = base.get(id) || base.set(id, { n: 0, open: 0, length: 0 }).get(id), P = Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]);
    cells(P, S, (c, r) => { b.n++; if (!covered[(r + H) * N + c + H]) b.open++; });
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; b.length += Math.hypot(p[0] - q[0], p[1] - q[1]); });
  }
  const open = [];
  for (const [id, b] of base) {
    // (car parks under a square have no walls to look over: their roof is the ground, which is not drawn)
    const wall = (T.get(id) || []).reduce((s, t) => s + (t[9] ? wallArea(t) : 0), 0);
    if (b.open > 20 && b.open > 0.3 * b.n && wall > 3 * b.length) open.push(`${id}: ${b.open} of ${b.n} m2`);
  }
  // (left in w17: 711 at Chauderon and the car parks 909 and 973, where the ground lies over the slab, and a corner of 1179)
  assert.ok(open.length <= 5, `${open.length} buildings without a roof: ${open.slice(0, 10).join(', ')}`);
});

test('roofs: dormers end in the roof behind them, not past its ridge', async () => {
  const { looks } = await load(), T = await drawn();
  const bad = [];
  let n = 0;
  for (const l of looks.values()) {
    const R = (T.get(l.id) || []).filter((t) => t[9] === 0);
    for (const p of l.parts) {
      if (p.kind !== PART.DORMER) continue;
      n++;
      const back = p.h / (p.slope - Math.min(0.3 * p.slope, 0.35)), x = p.x - Math.sin(p.heading) * back, z = p.z + Math.cos(p.heading) * back;
      let y = -Infinity;
      for (const t of R) {
        const A = planArea(t);
        if (Math.abs(A) < 1e-4) continue;
        const u = ((t[3] - x) * (t[8] - z) - (t[6] - x) * (t[5] - z)) / 2 / A, w = ((t[6] - x) * (t[2] - z) - (t[0] - x) * (t[8] - z)) / 2 / A;
        if (u >= -0.02 && w >= -0.02 && u + w <= 1.02) y = Math.max(y, u * t[1] + w * t[4] + (1 - u - w) * t[7]);
      }
      if (y < p.y + p.h - 0.9) bad.push(`${l.id} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
  }
  assert.ok(bad.length < 0.02 * n, `${bad.length} of ${n}: ${bad.slice(0, 10).join(' ')}`);
});

// ---- walls that lie in the same place (pipeline/buildings/undouble.mjs, wave 17)
test('undouble: the wall with windows stays, the plain one behind it is cut off along its edge', () => {
  // seen from the south (+z): a windowed wall 10 m wide, a plain one 14 m wide in the same place, a third one 10 cm further back
  const wall = (x0, x1, z, info, flags) => ({ pos: [x0, 0, z, 0, x1, 0, z, x1 - x0, x1, 8, z, x1 - x0, x0, 8, z, 0], col: [0, 1, 2, 3].flatMap(() => [200, 200, 200, info]), ext: [0, 0, 800, 800].flatMap((v) => [10000 + v, flags, 160, 0]) });
  const W = [wall(0, 14, 0, 2 << 6, 0), wall(2, 12, 0, 1 << 6, 4096 | 300), wall(0, 14, -0.1, 2 << 6, 0)];
  const c = { pos: Float32Array.from(W.flatMap((w) => w.pos)), col: Uint8Array.from(W.flatMap((w) => w.col)), ext: Uint16Array.from(W.flatMap((w) => w.ext)), idx: Uint32Array.from([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11]), bld: [[5, 0, 6]] };
  const out = undouble(c), m2 = [0, 0, 0];
  for (let t = 0; t < out.idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => 4 * out.idx[t + k]), [ax, ay] = [out.pos[v[1]] - out.pos[v[0]], out.pos[v[1] + 1] - out.pos[v[0] + 1]], [bx, by] = [out.pos[v[2]] - out.pos[v[0]], out.pos[v[2] + 1] - out.pos[v[0] + 1]];
    assert.ok(ax * by - ay * bx > 0, 'still faces south');
    m2[out.pos[v[0] + 2] < -0.05 ? 2 : out.col[v[0] + 3] >> 6 === 1 ? 1 : 0] += (ax * by - ay * bx) / 2;
    for (const o of v) { assert.ok(Math.abs(out.pos[o + 3] - (out.pos[o] - (out.col[o + 3] >> 6 === 1 ? 2 : 0))) < 1e-4, 'metres along the wall'); assert.ok(Math.abs(out.ext[o] - 10000 - out.pos[o + 1] * 100) <= 1, 'metres above the street'); }
  }
  assert.ok(Math.abs(m2[1] - 80) < 1e-3 && Math.abs(m2[2] - 112) < 1e-3, `${m2}`);
  assert.ok(m2[0] > 32 && m2[0] < 32.5, `plain wall ${m2[0]} m² beside the windows`);
  assert.deepEqual(out.bld, [[5, 0, out.idx.length / 3]]);
  // the same wall twice: one of them
  const twice = undouble({ ...c, idx: Uint32Array.from([0, 1, 2, 0, 2, 3, 1, 2, 3, 1, 3, 0]), bld: [[5, 0, 4]] });
  assert.equal(twice.idx.length, 6);
});

test('walls: no wall lies over another one of the same building', async () => {
  const S = 1.5, TOL = 0.02, seen = new Map();
  let all = 0, twice = 0;
  for (const [id, tris] of await drawn()) {
    seen.clear();
    tris.forEach((T, t) => {
      if (T[9] === 0) return;
      const ux = T[3] - T[0], uy = T[4] - T[1], uz = T[5] - T[2], vx = T[6] - T[0], vy = T[7] - T[1], vz = T[8] - T[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (l < 0.004 || Math.abs(ny) > 0.05 * l) return;
      const ax = Math.abs(nx) > Math.abs(nz), A = ax ? 2 : 0, C = ax ? 0 : 2, side = (ax ? 2 : 0) + ((ax ? nx : nz) > 0 ? 1 : 0);
      cells([[T[A], T[1]], [T[3 + A], T[4]], [T[6 + A], T[7]]], S, (i, j) => {
        const a = (i + 0.5) * S - T[A], y = (j + 0.5) * S - T[1], ua = T[3 + A] - T[A], va = T[6 + A] - T[A], det = ua * vy - va * uy;
        if (Math.abs(det) < 1e-6) return;
        const u = (a * vy - va * y) / det, w = (ua * y - a * uy) / det, c = T[C] + u * (T[3 + C] - T[C]) + w * (T[6 + C] - T[C]), k = ((i + 5000) * 4000 + j) * 4 + side, L = seen.get(k);
        all++;
        if (!L) seen.set(k, [c]); else { if (L.some((o) => Math.abs(o - c) < TOL)) twice++; L.push(c); }
      });
    });
  }
  assert.ok(all * S * S > 3e6, `${all * S * S} m² of walls`);
  // was 0.39 %; what is left stands 1 to 2 cm apart at a slight angle and looks alike
  assert.ok(twice / all < 0.0015, `${(twice * S * S).toFixed(0)} of ${(all * S * S).toFixed(0)} m² of walls lie over another one`);
});

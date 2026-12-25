// Terrain mesh contract tests (owner: terrain agent). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Heightfield } from '../src/core/heightfield.js';
import { chunkOf } from '../src/core/geo.js';
import {
  buildChunkArrays, chunkVertexRange, chunkCounts, sampleIndices, lakeFlagsFromMask, displayHeight, chunkExtents,
  LOD_STEPS, LAKE_EPS, LAKE_DROP, CELLS,
} from '../src/world/terrain/geometry.js';
import { loadBinary, loadJSON } from '../src/core/assets.js';
import { loadWaterMask } from '../src/world/water/mask.js';
import { WALLS_FILE, parseWalls } from '../src/world/walls/format.js';

const hf = await Heightfield.load();
const mask = await loadWaterMask({ loadBinary, loadJSON });
const walls = parseWalls(await loadJSON(WALLS_FILE));
const lakeFlags = lakeFlagsFromMask(hf, mask);

// Deterministic PRNG so failures are reproducible.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Interpolate the mesh at (x, z) by scanning the ACTUAL index buffer triangles of the cell. */
function meshHeight(g, x, z, i0, j0) {
  const res = hf.res;
  const c = Math.min(Math.floor((x - (hf.x0 + i0 * res)) / res), g.nx - 2);
  const r = Math.min(Math.floor((z - (hf.z0 + j0 * res)) / res), g.nz - 2);
  const P = g.positions;
  const cell = r * (g.nx - 1) + c, [more, n] = g.cutCells?.get(cell) ?? [0, 0]; // a cut cell's other triangles
  for (let t = 0; t < 2 + n; t++) {
    const tri = t < 2 ? cell * 2 + t : more + t - 2;
    const [a, b, d] = [g.indices[tri * 3], g.indices[tri * 3 + 1], g.indices[tri * 3 + 2]];
    const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], dx = P[d * 3], dz = P[d * 3 + 2];
    const det = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz);
    const wa = ((bz - dz) * (x - dx) + (dx - bx) * (z - dz)) / det;
    const wb = ((dz - az) * (x - dx) + (ax - dx) * (z - dz)) / det;
    const wd = 1 - wa - wb;
    if (wa >= -1e-9 && wb >= -1e-9 && wd >= -1e-9) return wa * P[a * 3 + 1] + wb * P[b * 3 + 1] + wd * P[d * 3 + 1];
  }
  return NaN;
}

/** (w19) A stair lies in an opening: its treads are the floor there (test/stairs.test.js), the ground has none. */
const inOpening = (x, z) => hf.pits !== null && hf.pits.inside(x, z);

test('terrain: chunk grid covers the heightfield and shares edges', () => {
  const { cols, rows } = chunkCounts(hf);
  assert.equal(cols, 10);
  assert.equal(rows, 12);
  assert.deepEqual(chunkVertexRange(hf, 0, 0), { i0: 0, j0: 0, i1: 125, j1: 125 });
  assert.deepEqual(chunkVertexRange(hf, 9, 11), { i0: 1125, j0: 1375, i1: 1249, j1: 1499 });
  assert.equal(chunkVertexRange(hf, 3, 4).i1, chunkVertexRange(hf, 4, 4).i0);
  assert.deepEqual(sampleIndices(0, 125, 16), [0, 16, 32, 48, 64, 80, 96, 112, 125]);
  assert.deepEqual(sampleIndices(1125, 1249, 2).at(-1), 1249);
  // imagery chunk picked by mesh centre equals the geo chunk
  for (const [cx, cz] of [[0, 0], [9, 11], [4, 7]]) {
    const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
    assert.deepEqual(chunkOf(hf.x0 + (i0 + i1), hf.z0 + (j0 + j1)), { cx, cz });
  }
});

test('terrain: full-res mesh matches heightfield.getHeight on land (>= 500 points)', () => {
  const rand = rng(12345);
  const cache = new Map();
  let checked = 0, maxErr = 0, tries = 0;
  const lake = hf.lakeLevel + LAKE_EPS;
  while (checked < 800 && tries < 100000) {
    tries++;
    const x = hf.x0 + rand() * (hf.x1 - hf.x0);
    const z = hf.z0 + rand() * (hf.z1 - hf.z0);
    const i = Math.min(Math.floor((x - hf.x0) / hf.res), hf.cols - 2);
    const j = Math.min(Math.floor((z - hf.z0) / hf.res), hf.rows - 2);
    // "on land": none of the cell's 4 vertices is depressed as lake
    if (hf.heightAt(i, j) <= lake || hf.heightAt(i + 1, j) <= lake
      || hf.heightAt(i, j + 1) <= lake || hf.heightAt(i + 1, j + 1) <= lake) continue;
    const cx = Math.min(Math.floor(i / CELLS), 9);
    const cz = Math.min(Math.floor(j / CELLS), 11);
    const key = `${cx}_${cz}`;
    if (!cache.has(key)) cache.set(key, buildChunkArrays(hf, cx, cz, 1));
    const g = cache.get(key);
    const { i0, j0 } = chunkVertexRange(hf, cx, cz);
    const ym = meshHeight(g, x, z, i0, j0);
    const yh = hf.getHeight(x, z);
    if (inOpening(x, z)) { assert.ok(!Number.isFinite(ym), `ground in the opening of a stair at ${x},${z}`); continue; }
    const err = Math.abs(ym - yh);
    assert.ok(Number.isFinite(ym), `no triangle at ${x},${z}`);
    assert.ok(err < 0.02, `mesh ${ym} vs heightfield ${yh} at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    if (err > maxErr) maxErr = err;
    checked++;
  }
  assert.ok(checked >= 500, `only ${checked} land points`);
  console.log(`# terrain: ${checked} land points, max |mesh - heightfield| = ${maxErr.toExponential(2)} m`);
});

test('terrain: cells cut by a retaining wall: mesh = getHeight on both sides, no gap, no triangle across the face', () => {
  const rand = rng(77), cache = new Map(), { cuts } = hf;
  assert.ok(cuts.count > 10000, `${cuts.count} cut cells`);
  let checked = 0;
  for (let q = 0; q < cuts.count; q += 7) {
    const { k, L } = cuts.cell(q), i = k % hf.cols, j = (k - i) / hf.cols;
    const cx = Math.min(Math.floor(i / CELLS), 9), cz = Math.min(Math.floor(j / CELLS), 11), key = `${cx}_${cz}`;
    if (!cache.has(key)) cache.set(key, buildChunkArrays(hf, cx, cz, 1, { lake: new Uint8Array(hf.cols * hf.rows) }));
    const g = cache.get(key), { i0, j0 } = chunkVertexRange(hf, cx, cz);
    for (let n = 0; n < 6; n++) {
      const fx = 0.01 + 0.98 * rand(), fz = 0.01 + 0.98 * rand();
      const x = hf.x0 + (i + fx) * hf.res, z = hf.z0 + (j + fz) * hf.res;
      if (L.some((_, l) => l % 3 === 0 && Math.abs(L[l] * fx + L[l + 1] * fz + L[l + 2]) < 2e-3)) continue; // on the step
      const ym = meshHeight(g, x, z, i0, j0), yh = hf.getHeight(x, z);
      if (inOpening(x, z)) { assert.ok(!Number.isFinite(ym), `ground in the opening of a stair at (${x.toFixed(2)}, ${z.toFixed(2)})`); continue; }
      assert.ok(Math.abs(ym - yh) < 0.02, `mesh ${ym} vs ground ${yh} at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      checked++;
    }
  }
  assert.ok(checked > 10000, `${checked} points`);
});

// (w17) neighbouring cells beside a wall carry the ground on at slightly different heights; steps under 2 cm got no face, and from the
// low side a white line of sky stood in the paving (1.8 m of it below the Palais de Rumine)
test('terrain: no slit between the pieces of the ground beside the walls (old town)', () => {
  let slits = 0, seen = 0;
  /** Does a wall stand in it, from under the ground to over it? Then there is nothing to see. */
  const walled = (x, y, z) => walls.some((w) => w.pts.some((a, k) => {
    const b = w.pts[k + 1];
    if (!b || Math.min(a.x, b.x) > x + 0.1 || Math.max(a.x, b.x) < x - 0.1 || Math.min(a.z, b.z) > z + 0.1 || Math.max(a.z, b.z) < z - 0.1) return false;
    const dx = b.x - a.x, dz = b.z - a.z, u = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
    return Math.hypot(a.x + dx * u - x, a.z + dz * u - z) < 0.08 && a.yb + (b.yb - a.yb) * u < y - 0.05 && a.yt + (b.yt - a.yt) * u > y + 0.02;
  }));
  for (let cz = 1; cz <= 4; cz++) for (let cx = 3; cx <= 6; cx++) {
    const { positions: P, indices: I } = buildChunkArrays(hf, cx, cz, 1, { skirts: false, lake: new Uint8Array(hf.cols * hf.rows) }), open = new Map(), near = new Map();
    const key = (v) => [0, 1, 2].map((k) => Math.round(P[v * 3 + k] * 2000)).join();
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { // edges that no other triangle shares
      const a = I[t + e], b = I[t + ((e + 1) % 3)], ka = key(a), kb = key(b);
      if (ka !== kb && !open.delete(`${kb}|${ka}`)) open.set(`${ka}|${kb}`, [...P.slice(a * 3, a * 3 + 3), ...P.slice(b * 3, b * 3 + 3)]);
    }
    for (const s of open.values()) {
      for (let x = Math.floor(Math.min(s[0], s[3])); x <= Math.max(s[0], s[3]); x++) for (let z = Math.floor(Math.min(s[2], s[5])); z <= Math.max(s[2], s[5]); z++) {
        const k = `${x},${z}`; if (!near.has(k)) near.set(k, []); near.get(k).push(s);
      }
    }
    // (w19: beside a stair a step between two pieces is closed by faces that need not end where the pieces do: upright, they fill it from one to the other)
    const upright = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const T = [0, 1, 2].map((q) => [0, 1, 2].map((k) => P[I[t + q] * 3 + k])), [a, b, c] = T;
      if (Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) > 1e-6) continue;
      const X = T.map((v) => v[0]), Z = T.map((v) => v[2]);
      for (let x = Math.floor(Math.min(...X)); x <= Math.max(...X); x++) for (let z = Math.floor(Math.min(...Z)); z <= Math.max(...Z); z++) { const k = `${x},${z}`; if (!upright.has(k)) upright.set(k, []); upright.get(k).push(T); }
    }
    /** The part of the plumb line at (x, z) that upright faces cover: is all from y0 to y1 closed? */
    const closed = (x, z, y0, y1) => {
      const parts = [];
      for (const T of upright.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
        const at = [];
        for (let q = 0; q < 3; q++) {
          const a = T[q], b = T[(q + 1) % 3], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
          if (l < 1e-6) { if (Math.hypot(a[0] - x, a[2] - z) < 0.002) at.push(a[1], b[1]); continue; }
          const u = ((x - a[0]) * dx + (z - a[2]) * dz) / (l * l);
          if (u >= 0 && u <= 1 && Math.hypot(a[0] + dx * u - x, a[2] + dz * u - z) < 0.002) at.push(a[1] + (b[1] - a[1]) * u);
        }
        if (at.length > 1) parts.push([Math.min(...at), Math.max(...at)]);
      }
      let y = y0 + 0.0015;
      for (const [a, b] of parts.sort((p, q) => p[0] - q[0])) if (a <= y) y = Math.max(y, b + 0.0005);
      return y >= y1 - 0.0015;
    };
    for (const s of open.values()) {
      const dx = s[3] - s[0], dz = s[5] - s[2], L = Math.hypot(dx, dz);
      if (L < 0.02) continue;
      for (const t of [0.1, 0.5, 0.9]) {
        const x = s[0] + dx * t, z = s[2] + dz * t, y = s[1] + (s[4] - s[1]) * t;
        let gap = Infinity, to = 0;
        for (const q of near.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
          const qx = q[3] - q[0], qz = q[5] - q[2], l = Math.hypot(qx, qz);
          if (q === s || l < 1e-3 || Math.abs(dx * qz - dz * qx) > 0.02 * L * l) continue;
          const u = ((x - q[0]) * qx + (z - q[2]) * qz) / (l * l);
          if (u >= 0 && u <= 1 && Math.hypot(q[0] + qx * u - x, q[2] + qz * u - z) < 0.002) { const h = q[1] + (q[4] - q[1]) * u; if (Math.abs(h - y) < gap) { gap = Math.abs(h - y); to = h; } }
        }
        seen++;
        if (gap > 0.0015 && gap < 0.02 && !walled(x, y, z) && !closed(x, z, Math.min(y, to), Math.max(y, to))) slits++;
      }
    }
  }
  assert.ok(seen > 40_000, `${seen} places`);
  assert.ok(slits < 6, `${slits} slits in ${seen} places`);
});

test('terrain: triangles face up, lake depressed, no NaN in any chunk at any LOD', () => {
  const { cols, rows } = chunkCounts(hf);
  for (let cz = 0; cz < rows; cz++) for (let cx = 0; cx < cols; cx++) {
    for (const s of LOD_STEPS) {
      const g = buildChunkArrays(hf, cx, cz, s);
      for (const arr of [g.positions, g.normals, g.uvs]) {
        for (let k = 0; k < arr.length; k++) if (!Number.isFinite(arr[k])) assert.fail(`NaN in chunk ${cx},${cz} lod ${s}`);
      }
      const n = g.positions.length / 3;
      for (let k = 0; k < g.indices.length; k++) if (g.indices[k] >= n) assert.fail('index out of range');
      if (s === 1 || s === 16) {
        // grid triangles must have +y normals
        const P = g.positions;
        for (let t = 0; t < g.gridTriangleCount; t++) {
          const a = g.indices[t * 3], b = g.indices[t * 3 + 1], c = g.indices[t * 3 + 2];
          const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2];
          const vx = P[c * 3] - P[a * 3], vz = P[c * 3 + 2] - P[a * 3 + 2];
          const ny = uz * vx - ux * vz;
          // (where a wall's end just touches the grid the cut leaves a sliver without area)
          if (!(ny > -1e-6)) assert.fail(`downward triangle ${t} in chunk ${cx},${cz} lod ${s}`);
        }
      }
    }
  }
  // lake bed is drawn below the water surface (with and without the water mask)
  for (const lake of [null, lakeFlags]) {
    const g = buildChunkArrays(hf, 5, 11, 1, { lake });
    const { i0, j0 } = chunkVertexRange(hf, 5, 11);
    const y = meshHeight(g, hf.x0 + (i0 + 60) * 2 + 0.5, hf.z0 + (j0 + 100) * 2 + 0.5, i0, j0);
    assert.ok(Math.abs(y - (hf.lakeLevel - LAKE_DROP)) < 1e-3, `lake bed at ${y} (mask: ${!!lake})`);
  }
});

test('terrain: only real lake (water mask) is lowered; inland hollows keep their height', () => {
  const lim = hf.lakeLevel + LAKE_EPS;
  let low = 0, lowered = 0, kept = 0, keptNearOuchy = 0;
  for (let j = 0; j < hf.rows; j++) for (let i = 0; i < hf.cols; i++) {
    const k = j * hf.cols + i;
    const h = hf.data[k];
    if (h > lim) { assert.equal(lakeFlags[k], 0); continue; }
    low++;
    const x = hf.x0 + i * hf.res, z = hf.z0 + j * hf.res;
    const water = mask.isWater(x, z);
    assert.equal(lakeFlags[k] === 1, water, `flag vs mask at (${x}, ${z})`);
    if (water) {
      lowered++;
      assert.equal(displayHeight(hf, i, j, lakeFlags), hf.lakeLevel - LAKE_DROP);
    } else {
      kept++;
      assert.equal(displayHeight(hf, i, j, lakeFlags), h);
      assert.equal(displayHeight(hf, i, j, null), hf.lakeLevel - LAKE_DROP, 'fallback lowers every low vertex');
      if (Math.hypot(x + 505, z - 818) < 40) keptNearOuchy++;
    }
  }
  assert.ok(lowered > 300000, `lowered ${lowered}`);
  assert.ok(kept > 50 && kept < low * 0.01, `kept ${kept} of ${low}`);
  assert.ok(keptNearOuchy > 20, `Ouchy château hollow: ${keptNearOuchy} vertices kept`);
  // the mesh agrees: a full-res chunk over the Ouchy hollow draws it at its true height
  const cx = Math.floor((-505 - hf.x0) / hf.res / CELLS), cz = Math.floor((818 - hf.z0) / hf.res / CELLS);
  const { i0, j0 } = chunkVertexRange(hf, cx, cz);
  const g = buildChunkArrays(hf, cx, cz, 1, { lake: lakeFlags });
  let n = 0;
  for (let r = 0; r < g.nz; r++) for (let c = 0; c < g.nx; c++) {
    const i = i0 + c, j = j0 + r, k = j * hf.cols + i;
    if (hf.data[k] <= lim && !lakeFlags[k]) {
      assert.ok(Math.abs(g.positions[(r * g.nx + c) * 3 + 1] - hf.data[k]) < 1e-4);
      n++;
    }
  }
  assert.ok(n > 20, `hollow vertices in chunk ${cx},${cz}: ${n}`);
  const e = chunkExtents(hf, cx, cz, lakeFlags);
  assert.ok(Number.isFinite(e.yMin) && e.yMin <= e.yMax); // hollow floor (≈ 367 m) may sit below the lake bed
});

test('terrain: skirts cover the worst LOD edge error', () => {
  for (const [cx, cz] of [[4, 3], [5, 4], [2, 8]]) {
    const g1 = buildChunkArrays(hf, cx, cz, 1);
    const g16 = buildChunkArrays(hf, cx, cz, 16);
    assert.equal(g1.skirtDepth, g16.skirtDepth);
    assert.ok(g1.skirtDepth >= 1);
  }
});

test('terrain: no skirt stands over the ground where a wall crosses the edge of a chunk (w16)', () => {
  // the step from the high to the low side was drawn as a grey triangle in front of the wall (Place Chauderon)
  const { cols, rows } = chunkCounts(hf);
  let edges = 0;
  for (let cz = 0; cz < rows; cz++) for (let cx = 0; cx < cols; cx++) {
    const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
    let walls = 0;
    for (let i = i0; i < i1; i++) walls += (hf.cutIndex[j0 * hf.cols + i] > 1) + (hf.cutIndex[(j1 - 1) * hf.cols + i] > 1);
    for (let j = j0; j < j1; j++) walls += (hf.cutIndex[j * hf.cols + i0] > 1) + (hf.cutIndex[j * hf.cols + i1 - 1] > 1);
    if (!walls) continue;
    const g = buildChunkArrays(hf, cx, cz, 1), P = g.positions, first = g.gridTriangleCount * 3, base = g.gridVertexCount;
    for (let q = first; q < first + 2 * 2 * ((g.nx - 1) + (g.nz - 1)) * 3; q += 3) {
      const t = [g.indices[q], g.indices[q + 1], g.indices[q + 2]], top = t.filter((v) => v < base);
      if (new Set(t).size < 3 || top.length !== 1) continue; // one top corner: its slope runs down to the other vertex's skirt foot
      const far = t.filter((v) => v >= base).sort((u, v) => P[3 * v + 1] - P[3 * u + 1] || 0);
      for (const v of far) for (const f of [0.25, 0.5, 0.75]) {
        const [x, y, z] = [0, 1, 2].map((k) => P[3 * top[0] + k] + (P[3 * v + k] - P[3 * top[0] + k]) * f);
        const e = 0.02, ground = Math.max(...[[e, e], [e, -e], [-e, e], [-e, -e]].map(([ex, ez]) => hf.getHeight(x + ex, z + ez)));
        assert.ok(y < ground + 0.05, `skirt ${(y - ground).toFixed(2)} m over the ground at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
      edges++;
    }
    for (let q = first; q < first + 2 * 2 * ((g.nx - 1) + (g.nz - 1)) * 3; q += 3) { // two top corners: the plain skirt under a straight edge
      const top = [g.indices[q], g.indices[q + 1], g.indices[q + 2]].filter((v) => v < base);
      if (top.length !== 2 || top[0] === top[1]) continue;
      const [x, y, z] = [0, 1, 2].map((k) => (P[3 * top[0] + k] + P[3 * top[1] + k]) / 2), e = 0.02;
      const ground = Math.max(...[[e, e], [e, -e], [-e, e], [-e, -e]].map(([ex, ez]) => hf.getHeight(x + ex, z + ez)));
      if (y > hf.lakeLevel) assert.ok(y < ground + 0.35, `skirt ${(y - ground).toFixed(2)} m over the ground at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
  assert.ok(edges > 1000, `${edges} skirt triangles looked at`);
});

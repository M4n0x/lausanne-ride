// Terrain chunk geometry builder. Pure JS (no three.js, no DOM) — runs in Node tests and could
// run in a Worker. Owner: terrain agent.
//
// Chunks live on the heightfield VERTEX grid: chunk (cx, cz) uses vertex columns
// i ∈ [CELLS·cx, CELLS·cx + CELLS] and rows j ∈ [CELLS·cz, CELLS·cz + CELLS] (clamped), so
// neighbouring chunks share their edge vertices exactly.
//
// LOD `step` s ∈ {1, 2, 4, 8, 16}: sample every s-th vertex (plus the chunk's last row/column,
// so edges always line up). Every (coarse) cell is split NE–SW like ARCHITECTURE §4:
//   A=(i,j) NW, B=(i+1,j) NE, C=(i,j+1) SW, D=(i+1,j+1) SE -> triangles (A, C, B), (B, C, D)
// At s = 1 the mesh equals Heightfield.getHeight exactly (except the render-only lake depression).
//
// Lake depression: vertices with h <= lakeLevel + LAKE_EPS that are real lake (water agent's mask,
// see lakeFlagsFromMask) are drawn at lakeLevel - LAKE_DROP so a water surface at lakeLevel never
// z-fights the lake bed (physics keeps using the heightfield). Inland dry hollows (e.g. by the
// château d'Ouchy) keep their true height. Without a mask every low vertex is lowered (old rule).
//
// Skirts: every chunk gets a vertical skirt hanging below its 4 edges (depth = worst edge
// error of any LOD of this chunk + margin) so LOD neighbours never show cracks.

import { WATER_EDGE } from '../water/mask.js';

export const CELLS = 125; // cells per chunk side (250 m at 2 m)
export const LOD_STEPS = [1, 2, 4, 8, 16];
export const LAKE_EPS = 0.05;
export const LAKE_DROP = 2.5;

/** Vertex index range of chunk (cx, cz) on the heightfield grid. */
export function chunkVertexRange(hf, cx, cz) {
  const i0 = Math.min(CELLS * cx, hf.cols - 1);
  const j0 = Math.min(CELLS * cz, hf.rows - 1);
  const i1 = Math.min(CELLS * cx + CELLS, hf.cols - 1);
  const j1 = Math.min(CELLS * cz + CELLS, hf.rows - 1);
  return { i0, j0, i1, j1 };
}

/** Number of chunks along x / z covering the grid. */
export function chunkCounts(hf) {
  return { cols: Math.ceil((hf.cols - 1) / CELLS), rows: Math.ceil((hf.rows - 1) / CELLS) };
}

/** Sample indices a0, a0+s, ... , a1 (a1 always included, no duplicates). */
export function sampleIndices(a0, a1, s) {
  const out = [];
  for (let a = a0; a < a1; a += s) out.push(a);
  out.push(a1);
  return out;
}

/**
 * Per-vertex lake flags (Uint8Array cols × rows, 1 = real lake) from the water mask
 * (src/world/water/mask.js). The mask must be on the heightfield grid (same x0/z0/res/cols/rows);
 * otherwise it is sampled with mask.isWater(x, z). Returns null when no mask is given.
 */
export function lakeFlagsFromMask(hf, mask) {
  if (!mask) return null;
  const { cols, rows, res, x0, z0, data } = hf;
  const flags = new Uint8Array(cols * rows);
  const lim = hf.lakeLevel + LAKE_EPS;
  const sameGrid = mask.cols === cols && mask.rows === rows && mask.res === res && mask.x0 === x0 && mask.z0 === z0
    && mask.data && mask.meta?.encoding;
  // mask.isWater(x, z) at a vertex == signedDistance > WATER_EDGE; on the same grid that is a raw
  // byte compare: (v - offset) / scale > edge  <=>  v > offset + edge * scale
  const edge = WATER_EDGE;
  const vMin = sameGrid ? mask.meta.encoding.offset + edge * mask.meta.encoding.scale : 0;
  for (let k = 0; k < flags.length; k++) {
    if (data[k] > lim) continue;
    if (sameGrid) flags[k] = mask.data[k] > vMin ? 1 : 0;
    else flags[k] = mask.isWater(x0 + (k % cols) * res, z0 + Math.floor(k / cols) * res) ? 1 : 0;
  }
  return flags;
}

/** true if grid vertex (i, j) is drawn as lake bed. `lake` = lakeFlagsFromMask(...) or null. */
export function isLakeVertex(hf, i, j, lake = null) {
  const k = j * hf.cols + i;
  return lake ? lake[k] === 1 : hf.data[k] <= hf.lakeLevel + LAKE_EPS;
}

/** Render height of grid vertex (lake depressed). */
export function displayHeight(hf, i, j, lake = null) {
  return isLakeVertex(hf, i, j, lake) ? hf.lakeLevel - LAKE_DROP : hf.heightAt(i, j);
}

/** World-space AABB of the chunk's display surface (cheap scan of the full-res vertices). */
export function chunkExtents(hf, cx, cz, lake = null) {
  const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
  let yMin = Infinity, yMax = -Infinity;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const y = displayHeight(hf, i, j, lake);
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  return {
    x0: hf.x0 + i0 * hf.res, x1: hf.x0 + i1 * hf.res,
    z0: hf.z0 + j0 * hf.res, z1: hf.z0 + j1 * hf.res,
    yMin, yMax,
  };
}

/**
 * Worst vertical deviation, along the chunk's 4 edges, between any coarse LOD edge and the
 * full-resolution edge. Used as skirt depth (same for every LOD of the chunk).
 */
export function chunkEdgeError(hf, cx, cz, steps = LOD_STEPS, lake = null) {
  const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
  let err = 0;
  const edge = (fixed, a0, a1, alongI) => {
    const H = alongI ? (a) => displayHeight(hf, a, fixed, lake) : (a) => displayHeight(hf, fixed, a, lake);
    for (const s of steps) {
      if (s === 1) continue;
      const smp = sampleIndices(a0, a1, s);
      for (let k = 0; k < smp.length - 1; k++) {
        const p = smp[k], q = smp[k + 1];
        const hp = H(p), hq = H(q);
        for (let a = p + 1; a < q; a++) {
          const t = (a - p) / (q - p);
          const d = Math.abs(hp + (hq - hp) * t - H(a));
          if (d > err) err = d;
        }
      }
    }
  };
  edge(j0, i0, i1, true);
  edge(j1, i0, i1, true);
  edge(i0, j0, j1, false);
  edge(i1, j0, j1, false);
  return err;
}

/**
 * Build chunk arrays.
 * @param hf      Heightfield
 * @param cx, cz  chunk indices
 * @param step    LOD step (1 = full 2 m resolution)
 * @param opts    { rect: {x0,z0,x1,z1} for UVs (imagery rect), skirtDepth (m, default from edge error),
 *                  skirts: true, lake: lakeFlagsFromMask(...) | null }
 * @returns { positions: Float32Array, normals: Float32Array, uvs: Float32Array,
 *            indices: Uint16Array|Uint32Array, nx, nz, gridVertexCount, gridTriangleCount, bounds }
 */
export function buildChunkArrays(hf, cx, cz, step = 1, opts = {}) {
  const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
  const is = sampleIndices(i0, i1, step);
  const js = sampleIndices(j0, j1, step);
  const nx = is.length, nz = js.length;
  const skirts = opts.skirts !== false;
  const res = hf.res;
  const rect = opts.rect || {
    x0: hf.x0 + i0 * res, z0: hf.z0 + j0 * res, x1: hf.x0 + i1 * res, z1: hf.z0 + j1 * res,
  };
  const rw = rect.x1 - rect.x0, rh = rect.z1 - rect.z0;
  const lakeFlags = opts.lake || null;
  const depth = skirts ? (opts.skirtDepth ?? chunkEdgeError(hf, cx, cz, LOD_STEPS, lakeFlags) + 1) : 0;

  const gridV = nx * nz;
  const skirtV = skirts ? 2 * (nx + nz) : 0;
  const vCount = gridV + skirtV;
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);

  const lake = hf.lakeLevel;
  const e = Math.max(1, step >> 1); // normal sampling half-width (in grid cells)
  const cols = hf.cols, rows = hf.rows, d = hf.data;
  let yMin = Infinity, yMax = -Infinity;

  for (let r = 0; r < nz; r++) {
    const j = js[r];
    const z = hf.z0 + j * res;
    const ju = j - e < 0 ? 0 : j - e;
    const jd = j + e > rows - 1 ? rows - 1 : j + e;
    for (let c = 0; c < nx; c++) {
      const i = is[c];
      const x = hf.x0 + i * res;
      const k = r * nx + c;
      const h = d[j * cols + i];
      const lakeV = lakeFlags ? lakeFlags[j * cols + i] === 1 : h <= lake + LAKE_EPS;
      const y = lakeV ? lake - LAKE_DROP : h;
      positions[k * 3] = x; positions[k * 3 + 1] = y; positions[k * 3 + 2] = z;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
      if (lakeV) {
        normals[k * 3] = 0; normals[k * 3 + 1] = 1; normals[k * 3 + 2] = 0;
      } else {
        const il = i - e < 0 ? 0 : i - e;
        const ir = i + e > cols - 1 ? cols - 1 : i + e;
        const dhdx = (d[j * cols + ir] - d[j * cols + il]) / ((ir - il) * res);
        const dhdz = (d[jd * cols + i] - d[ju * cols + i]) / ((jd - ju) * res);
        const inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
        normals[k * 3] = -dhdx * inv; normals[k * 3 + 1] = inv; normals[k * 3 + 2] = -dhdz * inv;
      }
      uvs[k * 2] = (x - rect.x0) / rw;
      uvs[k * 2 + 1] = 1 - (z - rect.z0) / rh;
    }
  }

  const cellTris = (nx - 1) * (nz - 1) * 2;
  const skirtTris = skirts ? 2 * 2 * ((nx - 1) + (nz - 1)) : 0;
  const triCount = cellTris + skirtTris;
  const indices = vCount < 65536 ? new Uint16Array(triCount * 3) : new Uint32Array(triCount * 3);
  let p = 0;
  for (let r = 0; r < nz - 1; r++) {
    for (let c = 0; c < nx - 1; c++) {
      const A = r * nx + c, B = A + 1, C = A + nx, D = C + 1;
      indices[p++] = A; indices[p++] = C; indices[p++] = B;
      indices[p++] = B; indices[p++] = C; indices[p++] = D;
    }
  }

  if (skirts) {
    let v = gridV;
    // edge: list of top vertex indices in increasing x / z; outwardFlip picks winding so the
    // skirt faces away from the chunk (north/east: as-is, south/west: flipped).
    const addSkirt = (tops, flip) => {
      const base = v;
      for (const t of tops) {
        positions[v * 3] = positions[t * 3];
        positions[v * 3 + 1] = positions[t * 3 + 1] - depth;
        positions[v * 3 + 2] = positions[t * 3 + 2];
        normals[v * 3] = normals[t * 3]; normals[v * 3 + 1] = normals[t * 3 + 1]; normals[v * 3 + 2] = normals[t * 3 + 2];
        uvs[v * 2] = uvs[t * 2]; uvs[v * 2 + 1] = uvs[t * 2 + 1];
        v++;
      }
      for (let k = 0; k < tops.length - 1; k++) {
        const t0 = tops[k], t1 = tops[k + 1], b0 = base + k, b1 = base + k + 1;
        if (!flip) {
          indices[p++] = t0; indices[p++] = t1; indices[p++] = b0;
          indices[p++] = t1; indices[p++] = b1; indices[p++] = b0;
        } else {
          indices[p++] = t0; indices[p++] = b0; indices[p++] = t1;
          indices[p++] = t1; indices[p++] = b0; indices[p++] = b1;
        }
      }
    };
    const north = [], south = [], west = [], east = [];
    for (let c = 0; c < nx; c++) { north.push(c); south.push((nz - 1) * nx + c); }
    for (let r = 0; r < nz; r++) { west.push(r * nx); east.push(r * nx + nx - 1); }
    addSkirt(north, false); // faces -z
    addSkirt(south, true); // faces +z
    addSkirt(west, true); // faces -x
    addSkirt(east, false); // faces +x
  }

  return {
    positions, normals, uvs, indices, nx, nz,
    gridVertexCount: gridV, gridTriangleCount: cellTris,
    skirtDepth: depth,
    bounds: {
      x0: hf.x0 + i0 * res, x1: hf.x0 + i1 * res, z0: hf.z0 + j0 * res, z1: hf.z0 + j1 * res,
      yMin: yMin - depth, yMax,
    },
  };
}

/** Recompute UVs in place for a new imagery rect (grid + skirt vertices). */
export function rewriteUVs(positions, uvs, rect) {
  const rw = rect.x1 - rect.x0, rh = rect.z1 - rect.z0;
  for (let k = 0, n = uvs.length / 2; k < n; k++) {
    uvs[k * 2] = (positions[k * 3] - rect.x0) / rw;
    uvs[k * 2 + 1] = 1 - (positions[k * 3 + 2] - rect.z0) / rh;
  }
}

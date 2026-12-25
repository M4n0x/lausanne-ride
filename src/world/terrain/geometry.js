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
// Cells crossed by a retaining wall (hf.cuts, src/world/walls/cut.js) are drawn in pieces at s = 1: each side of
// the wall has its own heights, so no triangle crosses the wall's face. The coarser LODs ignore the cuts.
//
// Skirts: every chunk gets a vertical skirt hanging below its 4 edges (depth = worst edge
// error of any LOD of this chunk + margin) so LOD neighbours never show cracks. Where a wall crosses the edge the skirt
// hangs from the lower side only: straight from the high ground to the low one it stood in front of the wall (w16).

import { WATER_EDGE } from '../water/mask.js';
import { eachFace, edgeCuts, maskOf, planeHeight, risers } from '../walls/cut.js';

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

const STEEP = 0.75; // normal y under which a triangle beside a wall is a face of its own
const SLIT = 1e-3; // m: a step from here on gets a face (w17; it was 2 cm, and lines of sky stood in the paving)
const SLIVER = 4e-5; // cells²: thinner than 0.1 mm, single precision may turn it over (w19)
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 1]]; // A, B, C, D (fx, fz)
// grid edges of a cell: corner, corner, neighbour cell (di, dj)
const EDGES = [[0, 1, 0, -1], [0, 2, -1, 0], [2, 3, 0, 1], [1, 3, 1, 0]];

/**
 * The pieces of a chunk's cut cells (cell units, relative to the chunk's first vertex):
 * faces: per cut cell the triangles that replace its two (vertices with their own normals), then the
 * vertical closing faces where a cut stops at an uncut cell or runs past the wall's end.
 * → { V: [x, y, z, nx, ny, nz]*, cells: Map(cell → triangles), tris: [a, b, c]*, fill: [a, b, c]* }
 */
function cutPieces(hf, i0, j0, i1, j1) {
  const { cols, rows, res, data, pits } = hf, cuts = hf.cuts ?? { index: new Uint8Array(cols * rows) };
  const V = [], cells = new Map(), fill = [], nrm = { x: 0, y: 1, z: 0 };
  let nv = 0;
  const vertex = (x, y, z, nx, ny, nz) => { V.push(x, y, z, nx, ny, nz); return nv++; };
  /** Vertical face between (x0, z0) and (x1, z1), from the low to the high profile, seen from (nx, nz). */
  const wall = (x0, z0, l0, h0, x1, z1, l1, h1, nx, nz) => {
    // (w19) none stands across the opening of a stair
    const mark = pits && (x0 !== x1 || z0 !== z1) ? (t) => pits.inside(hf.x0 + (i0 + x0 + (x1 - x0) * t) * res, hf.z0 + (j0 + z0 + (z1 - z0) * t) * res) : null;
    if (mark) {
      const N = 16, T = Array.from({ length: N }, (_, k) => !mark((k + 0.5) / N));
      if (T.includes(false)) {
        for (let a = 0; a < N; a++) {
          if (!T[a]) continue;
          let b = a; while (b + 1 < N && T[b + 1]) b++;
          const p = a / N, q = (b + 1) / N, m = (u, v, t) => u + (v - u) * t;
          face(m(x0, x1, p), m(z0, z1, p), m(l0, l1, p), m(h0, h1, p), m(x0, x1, q), m(z0, z1, q), m(l0, l1, q), m(h0, h1, q), nx, nz);
          a = b;
        }
        return;
      }
    }
    face(x0, z0, l0, h0, x1, z1, l1, h1, nx, nz);
  };
  const face = (x0, z0, l0, h0, x1, z1, l1, h1, nx, nz) => {
    if ((x1 - x0) * nz - (z1 - z0) * nx < 0) { [x0, z0, l0, h0, x1, z1, l1, h1] = [x1, z1, l1, h1, x0, z0, l0, h0]; }
    const ny = Math.max(h0 - l0, h1 - l1) < 0.05 ? 1 : 0; // a low step looks like the ground it is in, not like a bank
    if (ny) nx = nz = 0;
    const a = vertex(x0, l0, z0, nx, ny, nz), b = vertex(x1, l1, z1, nx, ny, nz);
    const c = vertex(x1, h1, z1, nx, ny, nz), d = vertex(x0, h0, z0, nx, ny, nz);
    if (h1 - l1 > SLIT) fill.push(a, b, c);
    if (h0 - l0 > SLIT) fill.push(a, c, d);
  };
  /** One convex piece of a cell, on its half's own plane (the diagonal belongs to both), with its own normal. */
  const piece = (poly, h, o, half, ci, cj, tris) => {
    const nx = half ? h[o + 2] - h[o + 3] : h[o] - h[o + 1], nz = half ? h[o + 1] - h[o + 3] : h[o] - h[o + 2], l = Math.hypot(nx, res, nz);
    const ids = poly.map((p) => {
      const y = half ? h[o + 3] + (h[o + 2] - h[o + 3]) * (1 - p[0]) + (h[o + 1] - h[o + 3]) * (1 - p[1])
        : h[o] + (h[o + 1] - h[o]) * p[0] + (h[o + 2] - h[o]) * p[1];
      return vertex(ci + p[0], y, cj + p[1], nx / l, res / l, nz / l);
    });
    for (let q = 1; q + 1 < ids.length; q++) {
      const [a, b, c] = [poly[0], poly[q], poly[q + 1]], A = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
      if (A > SLIVER) tris.push(ids[0], ids[q], ids[q + 1]); else if (A < -SLIVER) tris.push(ids[0], ids[q + 1], ids[q]);
    }
  };
  /** What is left of a cell beside a stair: convex pieces, each with the corner heights of its side. */
  const kept = new Map(), pieces = (k) => {
    if (!kept.has(k)) { const P = []; pits.faces(k, (poly, h, half) => P.push({ poly, h, half })); kept.set(k, P); }
    return kept.get(k);
  };
  /** The stretches [from t, to t, corner heights] of the edge p–r on which pieces of the cell (di, dj) further lie. */
  const shared = (p, r, P, di, dj) => {
    const out = [], x = r[0] - p[0], z = r[1] - p[1], l = Math.hypot(x, z); if (l < 1e-6) return out;
    for (const { poly, h } of P) for (let q = 0; q < poly.length; q++) {
      const a = poly[q], b = poly[(q + 1) % poly.length], at = (v) => [((v[0] + di - p[0]) * x + (v[1] + dj - p[1]) * z) / (l * l), ((v[1] + dj - p[1]) * x - (v[0] + di - p[0]) * z) / l];
      const [s, m] = at(a), [t, n] = at(b); if (Math.abs(m) > 1e-4 || Math.abs(n) > 1e-4 || t > s) continue;   // (runs the other way round)
      const u = Math.max(0, t), v = Math.min(1, s); if ((v - u) * l > 1e-3) out.push([u, v, h]);
    }
    return out;
  };
  /** Height of cell k's surface on the edge p–r at t, on the piece the edge has at tm. */
  const onEdge = (cell, k, p, r, t, tm) => {
    const fx = p[0] + (r[0] - p[0]) * t, fz = p[1] + (r[1] - p[1]) * t;
    if (!cell && pits?.cells.has(k)) { // beside a stair: on the level of its side
      const mx = p[0] + (r[0] - p[0]) * tm, mz = p[1] + (r[1] - p[1]) * tm, i = k % cols, j = (k - i) / cols;
      return planeHeight(pits.corners(k, pits.cells.get(k), hf.x0 + (i + mx + (0.5 - mx) * 0.02) * res, hf.z0 + (j + mz + (0.5 - mz) * 0.02) * res), 0, fx, fz);
    }
    if (!cell) return planeHeight([data[k], data[k + 1], data[k + cols], data[k + cols + 1]], 0, fx, fz);
    const o = cell.H[maskOf(cell.L, cell.n, p[0] + (r[0] - p[0]) * tm, p[1] + (r[1] - p[1]) * tm)];
    return planeHeight(cell.h, Math.max(o, 0), fx, fz);
  };
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const k = j * cols + i, pit = pits?.cells.get(k);
    if (pit && cuts.index[k] < 2) { // beside a stair: what is left of the cell, on its own side's level
      const tris = [], P = pieces(k);
      for (const { poly, h, half } of P) {
        piece(poly, h, 0, half, i - i0, j - j0, tris);
        // a step to the piece of ground on the other side of an edge is closed
        for (let q = 0; q < poly.length; q++) {
          const p = poly[q], r = poly[(q + 1) % poly.length], e = p[0] === 0 && r[0] === 0 ? 1 : p[0] === 1 && r[0] === 1 ? 3 : p[1] === 0 && r[1] === 0 ? 0 : p[1] === 1 && r[1] === 1 ? 2 : -1;
          const di = e < 0 ? 0 : EDGES[e][2], dj = e < 0 ? 0 : EDGES[e][3], nk = k + dj * cols + di;
          if (i + di < 0 || j + dj < 0 || i + di >= cols - 1 || j + dj >= rows - 1 || cuts.index[nk] > 1) continue;
          const plain = !pits.cells.has(nk), over = plain ? [[0, 1, [data[nk], data[nk + 1], data[nk + cols], data[nk + cols + 1]]]] : shared(p, r, pieces(nk), di, dj);
          let nx = di, nz = dj;
          if (e < 0) { const l = Math.hypot(r[0] - p[0], r[1] - p[1]); if (l < 1e-6) continue; nx = (r[1] - p[1]) / l; nz = -(r[0] - p[0]) / l; if (nx * (poly[0][0] + poly[1][0] + poly[2][0] - 3 * p[0]) + nz * (poly[0][1] + poly[1][1] + poly[2][1] - 3 * p[1]) > 0) { nx = -nx; nz = -nz; } }
          for (const [t0, t1, g] of over) {
            const X = (t) => p[0] + (r[0] - p[0]) * t, Z = (t) => p[1] + (r[1] - p[1]) * t, own = (t) => planeHeight(h, 0, X(t), Z(t)), other = (t) => planeHeight(g, 0, X(t) - di, Z(t) - dj);
            const A = own(t0), B = own(t1), C = other(t0), D = other(t1), d0 = A - C, d1 = B - D;
            if (Math.max(Math.abs(d0), Math.abs(d1)) < SLIT) continue;
            const part = (ta, ya, za, tb, yb, zb) => { // this piece's profile y, the other's z; of two beside a stair the higher one draws it
              const s = ya + yb > za + zb ? 1 : -1;
              if (s > 0 || plain) wall(i - i0 + X(ta), j - j0 + Z(ta), Math.min(ya, za), Math.max(ya, za), i - i0 + X(tb), j - j0 + Z(tb), Math.min(yb, zb), Math.max(yb, zb), nx * s, nz * s);
            };
            if (d0 * d1 < -1e-6) { const f = d0 / (d0 - d1), t = t0 + (t1 - t0) * f, y = A + (B - A) * f; part(t0, A, C, t, y, y); part(t, y, y, t1, B, D); } else part(t0, A, C, t1, B, D);
          }
        }
      }
      cells.set((j - j0) * (i1 - i0) + i - i0, tris);
      continue;
    }
    if (cuts.index[k] === 0) continue;
    if (cuts.index[k] === 1) { // a steep plain cell beside a cut: its own normals, so its neighbours stay flat
      const steep = [0.2, 0.8].map((f) => { hf.faceNormal(i, j, f, f, nrm); return nrm.y < STEEP ? { ...nrm } : null; });
      if (!steep[0] && !steep[1]) continue;
      const h = [data[k], data[k + 1], data[k + cols], data[k + cols + 1]], tris = [];
      for (let t = 0; t < 2; t++) {
        hf.faceNormal(i, j, t ? 0.8 : 0.2, t ? 0.8 : 0.2, nrm);
        for (const c of t ? [1, 2, 3] : [0, 2, 1]) tris.push(vertex(i - i0 + CORNERS[c][0], h[c], j - j0 + CORNERS[c][1], nrm.x, nrm.y, nrm.z));
      }
      cells.set((j - j0) * (i1 - i0) + i - i0, tris);
      continue;
    }
    const cell = cuts.cell(cuts.index[k] - 2), ci = i - i0, cj = j - j0, tris = [];
    if (pit) {
      const own = [];
      eachFace(cell, (p, h, o, half) => own.push({ p, h: h.slice(o, o + 4), half }));
      pits.faces(k, (poly, h, half) => piece(poly, h, 0, half, ci, cj, tris), own);
    } else eachFace(cell, (poly, h, o, half) => piece(poly, h, o, half, ci, cj, tris));
    cells.set(cj * (i1 - i0) + ci, tris);
    const R = risers(cell);
    for (let q = 0; q < R.length; q += 10) wall(ci + R[q], cj + R[q + 1], R[q + 2], R[q + 3], ci + R[q + 4], cj + R[q + 5], R[q + 6], R[q + 7], R[q + 8], R[q + 9]);
    for (let e = 0; e < 4; e++) {
      const [c0, c1, di, dj] = EDGES[e], ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols - 1 || nj >= rows - 1) continue;
      const nk = k + dj * cols + di, other = cuts.index[nk] > 1 ? cuts.cell(cuts.index[nk] - 2) : null;
      if (other && e > 1) continue; // that cell closes the shared edge
      const p = CORNERS[c0], r = CORNERS[c1], q0 = [p[0] - di, p[1] - dj], q1 = [r[0] - di, r[1] - dj];
      const ts = edgeCuts(cell, p, r, [0, 1]);
      const beside = !other && pits?.cells.has(nk) ? [...shared(p, r, pieces(nk), di, dj), ...shared(r, p, pieces(nk), di, dj).map(([u, v, h]) => [1 - v, 1 - u, h])] : [];
      if (other) edgeCuts(other, q0, q1, ts);
      else for (const [u, v] of beside) ts.push(u, v);
      ts.sort((a, b) => a - b);
      for (let n = 0; n + 1 < ts.length; n++) {
        const t0 = ts[n], t1 = ts[n + 1], tm = (t0 + t1) / 2;
        if (t1 - t0 < 1e-3) continue;
        const a0 = onEdge(cell, k, p, r, t0, tm), a1 = onEdge(cell, k, p, r, t1, tm);
        const g = beside.find(([u, v]) => u <= tm && v >= tm)?.[2];   // (the very piece that lies there beside a stair)
        const [b0, b1] = [t0, t1].map((t) => (g ? planeHeight(g, 0, q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t) : onEdge(other, nk, q0, q1, t, tm)));
        const d0 = a0 - b0, d1 = a1 - b1;
        if (Math.max(Math.abs(d0), Math.abs(d1)) < SLIT) continue;
        const X = (t) => ci + p[0] + (r[0] - p[0]) * t, Z = (t) => cj + p[1] + (r[1] - p[1]) * t;
        const part = (ta, ya, za, tb, yb, zb) => { // this cell's profile y, the neighbour's z
          const s = ya + yb > za + zb ? 1 : -1; // seen from the lower cell
          wall(X(ta), Z(ta), Math.min(ya, za), Math.max(ya, za), X(tb), Z(tb), Math.min(yb, zb), Math.max(yb, zb), di * s, dj * s);
        };
        if (d0 * d1 < -1e-6) { // the profiles cross
          const f = d0 / (d0 - d1), tc = t0 + (t1 - t0) * f, yc = a0 + (a1 - a0) * f;
          part(t0, a0, b0, tc, yc, yc); part(tc, yc, yc, t1, a1, b1);
        } else part(t0, a0, b0, t1, a1, b1);
      }
    }
  }
  return { V, nv, cells, fill, res };
}

/** Normal of grid vertex (i, j) beside a cut: the mean of the triangles that really meet there. False (use the
 *  plain rule) where a steep plain cell further off shares the vertex. */
function cutVertexNormal(hf, i, j, out) {
  const n = { x: 0, y: 1, z: 0 };
  let x = 0, y = 0, z = 0;
  // the six triangles round a vertex: cell (di, dj), a point just inside the triangle next to the vertex
  for (const [di, dj, fx, fz] of VERTEX_TRIS) {
    const ci = i + di, cj = j + dj;
    if (ci < 0 || cj < 0 || ci >= hf.cols - 1 || cj >= hf.rows - 1) continue;
    hf.faceNormal(ci, cj, fx, fz, n);
    if (n.y < STEEP) { // beside a cut it is drawn with its own normals
      if (hf.cutIndex[cj * hf.cols + ci] === 0) return false;
      continue;
    }
    x += n.x; y += n.y; z += n.z;
  }
  if (y === 0) { hf.faceNormal(Math.min(i, hf.cols - 2), Math.min(j, hf.rows - 2), E0, E0, out); return true; }
  const len = Math.hypot(x, y, z);
  out.x = x / len; out.y = y / len; out.z = z / len;
  return true;
}
const E0 = 0.004, E1 = 1 - 0.004;
const VERTEX_TRIS = [[0, 0, E0, E0], [-1, -1, E1, E1], [-1, 0, E1 - E0, E0 / 2], [-1, 0, E1, E0 * 2], [0, -1, E0 / 2, E1 - E0], [0, -1, E0 * 2, E1]];

/**
 * Build chunk arrays.
 * @param hf      Heightfield
 * @param cx, cz  chunk indices
 * @param step    LOD step (1 = full 2 m resolution)
 * @param opts    { rect: {x0,z0,x1,z1} for UVs (imagery rect), skirtDepth (m, default from edge error),
 *                  skirts: true, lake: lakeFlagsFromMask(...) | null }
 * @returns { positions: Float32Array, normals: Float32Array, uvs: Float32Array,
 *            indices: Uint16Array|Uint32Array, nx, nz, gridVertexCount, gridTriangleCount, bounds,
 *            cutCells: Map(cell → [first extra triangle, count]) (s = 1), cutTriangles }
 * Every cell keeps its two index slots; a cut cell's other triangles follow the grid and skirt triangles.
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
  const cut = step === 1 && (hf.cuts || hf.pits) && opts.cuts !== false ? cutPieces(hf, i0, j0, i1, j1) : null;
  const vCount = gridV + skirtV + (cut ? cut.nv : 0);
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);

  const lake = hf.lakeLevel;
  const e = Math.max(1, step >> 1); // normal sampling half-width (in grid cells)
  const cols = hf.cols, rows = hf.rows, d = hf.data;
  const nrm = { x: 0, y: 1, z: 0 };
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
        if (cut && hf.cutIndex && (hf.cutIndex[j * cols + i] || (i && hf.cutIndex[j * cols + i - 1]) || (j && hf.cutIndex[(j - 1) * cols + i]))
          && cutVertexNormal(hf, i, j, nrm)) {
          normals[k * 3] = nrm.x; normals[k * 3 + 1] = nrm.y; normals[k * 3 + 2] = nrm.z;
          uvs[k * 2] = (x - rect.x0) / rw;
          uvs[k * 2 + 1] = 1 - (z - rect.z0) / rh;
          continue;
        }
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
  let cutTris = 0;
  if (cut) { for (const t of cut.cells.values()) cutTris += Math.max(0, t.length / 3 - 2); cutTris += cut.fill.length / 3; }
  const triCount = cellTris + skirtTris + cutTris;
  const indices = vCount < 65536 ? new Uint16Array(triCount * 3) : new Uint32Array(triCount * 3);
  const cutBase = gridV + skirtV, cutCells = new Map();
  let p = 0;
  for (let r = 0; r < nz - 1; r++) {
    for (let c = 0; c < nx - 1; c++) {
      if (cut) {
        const t = cut.cells.get(r * (nx - 1) + c);
        if (t && (t.length >= 6 || hf.pits?.cells.has((j0 + r) * cols + i0 + c))) { // (a stair may leave less than two: triangles of no area)
          for (let q = 0; q < 6; q++) indices[p++] = q < t.length ? cutBase + t[q] : 0;
          continue;
        }
      }
      const A = r * nx + c, B = A + 1, C = A + nx, D = C + 1;
      indices[p++] = A; indices[p++] = C; indices[p++] = B;
      indices[p++] = B; indices[p++] = C; indices[p++] = D;
    }
  }

  if (skirts) {
    let v = gridV;
    // edge: list of top vertex indices in increasing x / z; outwardFlip picks winding so the
    // skirt faces away from the chunk (north/east: as-is, south/west: flipped).
    // stepped(k): a wall or a stair's opening (w19) crosses the edge between tops k and k + 1
    const addSkirt = (tops, flip, i, j, di, dj) => {
      const base = v;
      const stepped = (k) => {
        if (!hf.cutIndex) return false;
        const q = (j + k * dj) * cols + i + k * di, o = di ? (j ? q - cols : q) : (i ? q - 1 : q), pits = hf.pits?.cells;
        if (!(hf.cutIndex[q] > 1 || hf.cutIndex[o] > 1 || pits?.has(q) || pits?.has(o))) return false;
        const a = d[q], b = d[q + (di ? 1 : cols)];
        if (Math.abs(a - b) > 0.3) return true;
        return cut && [0.25, 0.5, 0.75].some((f) => { // (w19) ... or the ground between two corners of one level is a pit
          const x = hf.x0 + (i + (k + f) * di) * res, z = hf.z0 + (j + (k + f) * dj) * res, y = a + (b - a) * f - 0.1;
          return hf.getHeight(x - 0.02 * dj, z - 0.02 * di) < y || hf.getHeight(x + 0.02 * dj, z + 0.02 * di) < y;
        }) && 'pit';
      };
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
        const step = cut && stepped(k);
        if (step) {
          const [low, far] = positions[t0 * 3 + 1] < positions[t1 * 3 + 1] ? [t0, b1] : [t1, b0], Y = positions[low * 3 + 1];
          const fits = step !== 'pit' && positions[far * 3 + 1] <= Y; // (else nothing: six indices of no area)
          indices[p++] = low; indices[p++] = fits ? (flip ? b0 : b1) : low; indices[p++] = fits ? (flip ? b1 : b0) : low;
          indices[p++] = low; indices[p++] = low; indices[p++] = low;
        } else if (!flip) {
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
    addSkirt(north, false, i0, j0, 1, 0); // faces -z
    addSkirt(south, true, i0, j1, 1, 0); // faces +z
    addSkirt(west, true, i0, j0, 0, 1); // faces -x
    addSkirt(east, false, i1, j0, 0, 1); // faces +x
  }

  if (cut) {
    const V = cut.V, xa = hf.x0 + i0 * res, za = hf.z0 + j0 * res;
    for (let q = 0, v = cutBase; q < V.length; q += 6, v++) {
      const x = xa + V[q] * res, z = za + V[q + 2] * res;
      // (w17) at the foot of a wall that stands in the lake: as deep as the bed beside it
      if (V[q + 1] <= lake + LAKE_EPS) {
        const a = Math.floor(V[q] + 1e-6), b = Math.ceil(V[q] - 1e-6), c = Math.floor(V[q + 2] + 1e-6), d = Math.ceil(V[q + 2] - 1e-6);
        if ([[a, c], [b, c], [a, d], [b, d]].some(([i, j]) => isLakeVertex(hf, i0 + i, j0 + j, lakeFlags))) V[q + 1] = lake - LAKE_DROP;
      }
      positions[v * 3] = x; positions[v * 3 + 1] = V[q + 1]; positions[v * 3 + 2] = z;
      normals[v * 3] = V[q + 3]; normals[v * 3 + 1] = V[q + 4]; normals[v * 3 + 2] = V[q + 5];
      uvs[v * 2] = (x - rect.x0) / rw; uvs[v * 2 + 1] = 1 - (z - rect.z0) / rh;
      if (V[q + 1] < yMin) yMin = V[q + 1];
      if (V[q + 1] > yMax) yMax = V[q + 1];
    }
    for (const [k, t] of cut.cells) {
      if (t.length < 6) continue;
      cutCells.set(k, [p / 3, t.length / 3 - 2]);
      for (let q = 6; q < t.length; q++) indices[p++] = cutBase + t[q];
    }
    for (const q of cut.fill) indices[p++] = cutBase + q;
  }

  return {
    positions, normals, uvs, indices, nx, nz,
    gridVertexCount: gridV, gridTriangleCount: cellTris, cutCells, cutTriangles: cutTris,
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

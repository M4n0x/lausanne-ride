// The buildings of a chunk in order on the map, so that a picture or a shadow map takes only the squares it meets (core/cells.js). Owner: perf.
import { morton } from '../../core/cells.js';

const SQUARE = 48;   // m

/**
 * Puts the runs of buildings of each chunk in order by the squares they stand in; a building stays in one piece.
 * m: { pos (u16 x 4), idx, ranges: [[first index, count] per chunk] } (changed), areas per triangle (changed), bld: [id, first triangle, count] x n (changed: in the new order).
 * → cells [{ t0, t1, lo, hi }]: triangles t0 .. t1 and their box in units of `pos`; null when a chunk has triangles that belong to no building
 */
export function orderBuildings({ pos, idx, ranges }, areas, bld, scale) {
  const runs = [], size = SQUARE / scale, cells = [];
  for (let r = 0; r < bld.length; r += 3) {
    const [t0, n] = [bld[r + 1], bld[r + 2]], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    if (!n) continue;
    for (let i = 3 * t0; i < 3 * (t0 + n); i++) for (let k = 0; k < 3; k++) { const v = pos[4 * idx[i] + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    runs.push({ r, t0, n, lo, hi, key: morton(Math.floor((lo[0] + hi[0]) / 2 / size), Math.floor((lo[2] + hi[2]) / 2 / size)) });
  }
  const per = ranges.map(([a, n]) => runs.filter(({ t0 }) => t0 >= a / 3 && t0 < (a + n) / 3).sort((p, q) => p.key - q.key || p.t0 - q.t0));
  if (per.some((list, k) => list.reduce((s, { n }) => s + n, 0) * 3 !== ranges[k][1])) return null;
  const oldIdx = idx.slice(), oldAreas = areas.slice(), now = [], none = [];
  for (let r = 0; r < bld.length; r += 3) if (!bld[r + 2]) none.push(bld[r], areas.length, 0);
  per.forEach((list, k) => {
    let at = ranges[k][0] / 3, cell = null;
    for (const { r, t0, n, lo, hi, key } of list) {
      idx.set(oldIdx.subarray(3 * t0, 3 * (t0 + n)), 3 * at); areas.set(oldAreas.subarray(t0, t0 + n), at);
      now.push(bld[r], at, n);
      if (cell?.key !== key) cells.push((cell = { key, t0: at, t1: at, lo: [...lo], hi: [...hi] }));
      for (let a = 0; a < 3; a++) { cell.lo[a] = Math.min(cell.lo[a], lo[a]); cell.hi[a] = Math.max(cell.hi[a], hi[a]); }
      cell.t1 = at += n;
    }
  });
  now.push(...none); now.forEach((v, i) => { bld[i] = v; });
  return cells;
}

/** The cells of an index that holds only the triangles t with has(t), in the same order: for geometry.userData.cells */
export function cellsWith(cells, index, has = null) {
  let start = 0;
  const list = [];
  for (const { t0, t1, lo, hi } of cells) {
    let n = 0;
    if (has) for (let t = t0; t < t1; t++) n += has(t) ? 3 : 0; else n = 3 * (t1 - t0);
    if (n) list.push({ start, count: n, lo, hi });
    start += n;
  }
  return { index, list };
}

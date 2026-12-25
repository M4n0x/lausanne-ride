// The ground right in front of houses (w19). Pure JS, Node-safe. Owner: walls. Data: pipeline/terrain/fronts.py -> walls/fronts.json.gz.
//
// The ground is a 2 m grid: a triangle with one corner inside a house and one before it crosses the front as a slope, a tooth of ground over a door
// or a trench at the foot of the wall. The bake puts the hidden corner on the level of the street. Where it has to serve two levels (garages with
// a garden 4 m higher right behind them), the cells of one side get heights of their own for it here. The steps between such cells lie inside
// the house. Where a thin house parts a cell, that one is cut along a line inside the house, each side with its own heights.
// A cell that a wall runs through is cut.js's alone.
//
//   fronts.json.gz = { base, cells: [cell − the one before, flags, (a, b, c)·500 if flags & 256, heights …, next cell …] }
//   flags: bit c: corner c (A, B, C, D) of the first side has a height of its own, bit 4 + c: of the second side (behind the line); the others keep
//   the grid's. Heights in cm, each as the difference to the one before, the first to `base`.

export const FRONTS_FILE = 'walls/fronts.json.gz';
const WHOLE = [0, 0, 1];     // "a line" with all of the cell on one side
const unit = (a, b, c) => { const l = Math.hypot(a, b); return [a / l, b / l, c / 500]; };    // (exactly 1 long, or the faces of the step miss its edges by 2 mm)

/** → [{ k: cell, L: [a, b, c] (> 0 = first side), sides: [[A, B, C, D]] (NaN: the grid's own) }] */
export function parseFronts(json) {
  const out = [], d = json?.cells ?? [];
  let k = 0, y = json?.base ?? 0, q = 0;
  while (q < d.length) {
    k += d[q++];
    const flags = d[q++], two = (flags & 256) !== 0, L = two ? unit(d[q++], d[q++], d[q++]) : WHOLE;
    const sides = (two ? [0, 4] : [0]).map((s) => [0, 1, 2, 3].map((c) => (flags >> (s + c)) & 1 ? (y += d[q++]) / 100 : NaN));
    out.push({ k, L, sides });
  }
  return out;
}

const DI = [0, 1, 0, 1], DJ = [0, 0, 1, 1];

/** The cut cell (see cut.js) of front cell f on the grid as it is. */
export function frontCell(f, data, cols) {
  const cell = { k: f.k, n: 1, L: f.L, H: new Int8Array([-1, -1]), h: [], R: null, ls: [{ a: f.L[0], b: f.L[1], c: f.L[2], cover: [] }] };
  f.sides.forEach((s, q) => {
    cell.H[1 - q] = cell.h.length;
    for (let c = 0; c < 4; c++) cell.h.push(Number.isNaN(s[c]) ? data[f.k + DI[c] + DJ[c] * cols] : s[c]);
  });
  return cell;
}

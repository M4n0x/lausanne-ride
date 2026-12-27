// The ground under the blades of grass (w20): a window of the heightfield round the camera, as one small texture. Pure JS, Node-safe. Owner: grass agent.
//
// The shader used to read the whole 2 m grid (7.5 MB of texture, four reads per blade). In a cell that a garden wall cuts (src/world/walls/cut.js) the
// grid alone gives a slope from the upper ground down to the lower one, and blades stood in the wall and out of its face. Here one read is enough for
// a plain cell, and a cut one has the same lines and levels as Heightfield.getHeight():
//   texel (i, j), i and j < CELLS:  the cell's corner heights A, B, C, D (NW, NE, SW, SE)
//                                   or, with a record: −(number of its first texel), number of lines, number of walls that reach in, 0
//   record (cutRecord in cut.js):   per line a, b, c, 1 if a wall stands on it (a·fx + b·fz + c > 0: bit set); then A, B, C, D of each piece, by its bits;
//                                   then a, b, c, 1 of every wall whose line runs in the next cell, but whose body reaches into this one
import { FAR_R, TILE } from './format.js';
import { cutRecord } from '../walls/cut.js';

export const CELLS = 96;                    // of the window, each way
const ROWS = 192;                           // of the texture: the cells, then the records
const WALL = [0.55, 0.04];                  // m behind and before the line of a cut: its wall and the coping, no blade grows there

/**
 * A wall stands up to half a metre behind its line, so often in the next cell too, where blades grew through its coping: over.get(cell of the window) =
 * [a, b, c, …] of such lines, in that cell's own units. Not where the wall ends: a strip of lawn would lie bare past it.
 */
function reachOut(hf, q, k, i, j, over) {
  const { cuts, cutIndex, cols, res } = hf, N = 12;
  for (const { a, b, c, s } of cuts.cell(q).ls) {
    if (!s) continue;
    for (let n = 0; n < 9; n++) {
      const di = (n % 3) - 1, dj = Math.floor(n / 3) - 1, to = k + dj * cols + di, c2 = c + a * di + b * dj;
      if (n === 4 || i + di < 0 || j + dj < 0 || i + di >= CELLS || j + dj >= CELLS) continue;
      if ((c2 + Math.min(a, 0) + Math.min(b, 0)) * res > -0.05 || (c2 + Math.max(a, 0) + Math.max(b, 0)) * res < 0.05 - WALL[0]) continue;
      if (cutIndex[to] > 1 && cuts.cell(cutIndex[to] - 2).ls.some((l) => l.s === s)) continue;    // (it has the line itself)
      let strip = 0, full = 0;
      for (let p = 0; p < N * N; p++) {
        const fx = ((p % N) + 0.5) / N, fz = (Math.floor(p / N) + 0.5) / N, m = (a * fx + b * fz + c2) * res;
        if (m <= -WALL[0] || m >= WALL[1]) continue;
        const u = ((hf.x0 + ((k % cols) + di + fx) * res - s.ax) * s.dx + (hf.z0 + (Math.floor(k / cols) + dj + fz) * res - s.az) * s.dz) / s.L;
        strip++; if (u > -0.25 && u < s.L + 0.25) full++;
      }
      if (full === 0 || full < 0.6 * strip) continue;
      const o = (j + dj) * CELLS + i + di;
      if (over.has(o)) over.get(o).push(a, b, c2); else over.set(o, [a, b, c2]);
    }
  }
}

/** A window that follows the camera: { data (RGBA float), width, height, x0, z0, res, follow(x, z) → was it laid anew?, left: cut cells without room }. */
export function groundWindow(hf) {
  const { cols, rows, res } = hf, data = new Float32Array(CELLS * ROWS * 4);
  const half = CELLS * res / 2, stray = half - res - FAR_R - TILE / 2;                            // m: so far from its middle it still reaches all blades
  const win = { data, width: CELLS, height: ROWS, x0: 0, z0: 0, res, left: 0 };
  let mx = Infinity, mz = Infinity;
  const within = (v, most) => (v < 0 ? 0 : v > most ? most : v);
  win.follow = (x, z) => {
    if (Math.abs(x - mx) <= stray && Math.abs(z - mz) <= stray) return false;
    const i0 = Math.round((x - hf.x0) / res) - CELLS / 2, j0 = Math.round((z - hf.z0) / res) - CELLS / 2, h = hf.data, index = hf.cutIndex;
    win.x0 = hf.x0 + i0 * res; win.z0 = hf.z0 + j0 * res; win.left = 0;
    mx = win.x0 + half; mz = win.z0 + half;
    const over = new Map();
    if (index !== null) for (let j = 0; j < CELLS; j++) if (j0 + j >= 1 && j0 + j < rows - 2) for (let i = 0; i < CELLS; i++) {
      const k = (j0 + j) * cols + i0 + i;
      if (i0 + i >= 1 && i0 + i < cols - 2 && index[k] > 1) reachOut(hf, index[k] - 2, k, i, j, over);
    }
    let next = CELLS * CELLS;
    for (let j = 0, o = 0; j < CELLS; j++) {
      const row = within(j0 + j, rows - 2) * cols;
      for (let i = 0; i < CELLS; i++, o += 4) {
        const k = row + within(i0 + i, cols - 2), first = next, more = over.size ? over.get(o >> 2) : undefined;
        if (index !== null && index[k] > 1) {
          const n = cutRecord(hf.cuts, index[k] - 2, data, next * 4);
          if (n === 0) { win.left++; data[o] = data[o + 2] = 0; data[o + 1] = data[o + 3] = 1e4; continue; }     // as steep as a wall: no blades
          data[o] = -next; data[o + 1] = n; data[o + 2] = data[o + 3] = 0; next += n + (1 << n);
        } else {
          data[o] = h[k]; data[o + 1] = h[k + 1]; data[o + 2] = h[k + cols]; data[o + 3] = h[k + cols + 1];
        }
        if (more === undefined || (next + 1) * 4 + more.length / 3 * 4 > data.length) continue;
        if (next === first) { data.copyWithin(next * 4, o, o + 4); data[o] = -next; data[o + 1] = data[o + 3] = 0; next++; }
        data[o + 2] = more.length / 3;
        for (let l = 0; l < more.length; l += 3) data.set([more[l], more[l + 1], more[l + 2], 1], next++ * 4);
      }
    }
    win.used = next - CELLS * CELLS;
    return true;
  };
  return win;
}

/** grassHeight(p, ny) of the shader. */
export const GROUND_GLSL = /* glsl */ `
uniform highp sampler2D uGround;   // the ground round the camera (ground.js)
uniform vec3 uGroundWin;           // its x0, z0 and the size of a cell
vec4 groundTexel(int n) { return texelFetch(uGround, ivec2(n % ${CELLS}, n / ${CELLS}), 0); }
float grassHeight(vec2 p, out float ny) {
  vec2 g = clamp((p - uGroundWin.xy) / uGroundWin.z, vec2(0.0), vec2(${CELLS}.0 - 0.001));
  ivec2 i = ivec2(floor(g)); vec2 fr = g - vec2(i);
  vec4 h = texelFetch(uGround, i, 0);
  float free = 1.0;
  if (h.x < 0.0) {
    int at = int(-h.x), n = int(h.y), piece = 0;
    for (int l = 0; l < n; l++) {
      vec4 L = groundTexel(at + l);
      float v = L.x * fr.x + L.y * fr.y + L.z, m = v * uGroundWin.z;
      if (v > 0.0) piece |= 1 << l;
      if (L.w > 0.5 && m > -${WALL[0]} && m < ${WALL[1]}) free = 0.0;
    }
    int more = at + n + (1 << n);
    for (int l = more; l < more + int(h.z); l++) {
      vec4 L = groundTexel(l);
      float m = (L.x * fr.x + L.y * fr.y + L.z) * uGroundWin.z;
      if (m > -${WALL[0]} && m < ${WALL[1]}) free = 0.0;
    }
    h = groundTexel(at + n + piece);
  }
  // up component of the ground's normal (cell average): no grass on steep banks, nor in a wall
  float sx = (h.y - h.x + h.w - h.z) * 0.5, sz = (h.z - h.x + h.w - h.y) * 0.5;
  ny = free * uGroundWin.z / sqrt(uGroundWin.z * uGroundWin.z + sx * sx + sz * sz);
  return fr.x + fr.y <= 1.0 ? h.x + (h.y - h.x) * fr.x + (h.z - h.x) * fr.y
                            : h.w + (h.z - h.w) * (1.0 - fr.x) + (h.y - h.w) * (1.0 - fr.y);
}
`;

/** The same in JS, for the tests: { y, ny } (ny 0: no blade there). */
export function bladeGround(win, x, z) {
  const d = win.data, inside = (v) => Math.max(0, Math.min(CELLS - 0.001, v)), texel = (n) => d.subarray(n * 4, n * 4 + 4);
  const gx = inside((x - win.x0) / win.res), gz = inside((z - win.z0) / win.res), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  let h = texel(j * CELLS + i), free = 1;
  if (h[0] < 0) {
    const at = -h[0], n = h[1];
    let piece = 0;
    for (let l = 0; l < n; l++) {
      const L = texel(at + l), v = L[0] * fx + L[1] * fz + L[2], m = v * win.res;
      if (v > 0) piece |= 1 << l;
      if (L[3] > 0.5 && m > -WALL[0] && m < WALL[1]) free = 0;
    }
    for (let l = 0, more = at + n + (1 << n); l < h[2]; l++) {
      const L = texel(more + l), m = (L[0] * fx + L[1] * fz + L[2]) * win.res;
      if (m > -WALL[0] && m < WALL[1]) free = 0;
    }
    h = texel(at + n + piece);
  }
  const [A, B, C, D] = h, sx = (B - A + D - C) / 2, sz = (C - A + D - B) / 2;
  return { y: fx + fz <= 1 ? A + (B - A) * fx + (C - A) * fz : D + (C - D) * (1 - fx) + (B - D) * (1 - fz), ny: free * win.res / Math.hypot(win.res, sx, sz) };
}

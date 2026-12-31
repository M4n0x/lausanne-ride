// Trees and ground cover round the map: file format and layout. Node-safe (pipeline/horizon/belt.mjs writes it, belt.js draws it).
// belt-trees.bin: 'CMB1' | u32 count | then one column after the other, trees in order of their 128 m squares:
//   u16 square (difference to the one before) | u8 x, u8 z in the square (0.5 m; in order of 16 m squares) | i16 y (0.2 m, difference to the one before) | u8 height (0.25 m) |
//   u8 crown radius (0.1 m) | u8 kind + 16 x mirrored | crown colour in the photo in steps of 6: u8 green, i8 red - green, i8 blue - green
export const BELT = { trees: 'belt-trees.bin.gz', cover: 'belt-cover.webp' };
export const CORE = { x0: -1250, x1: 1250, z0: -1500, z1: 1500 };   // the map: nothing of the belt stands in it
const SQ = 128, N = 128, HALF = SQ * N / 2, MAGIC = 0x31424d43;
/** Metres outside the map (0 inside). */
export const outside = (x, z) => Math.hypot(Math.max(CORE.x0 - x, x - CORE.x1, 0), Math.max(CORE.z0 - z, z - CORE.z1, 0));

// The class picture, 1 m a pixel (red street, green lawn, blue paving, red + green water): three strips side by side,
// the west and the east one upright, the north one lying (its rows run east).
export const COVER = { x0: -2048, x1: 2048, z0: -2300, z1: 1200, in: 1240, inN: -1490, w: 2 * 808 + 810, h: 3500, fade: [620, 780] };

// squares of 16 m along a line that folds: one tree's neighbours in the file are its neighbours on the ground
const near = (x, z) => { const i = (x & 255) >> 5, j = (z & 255) >> 5; return j * 8 + (j & 1 ? 7 - i : i); };

const colour = ([r, g, b]) => { const q = [r, g, b].map((v) => Math.min(42, Math.round(v / 6))); return [q[1], (q[0] - q[1]) & 255, (q[2] - q[1]) & 255]; }, s8 = (v) => (v << 24) >> 24;
/** trees: [{ x, z, y, height, radius, type, flip, rgb }] */
export function encodeBelt(trees) {
  const q = trees.map((t) => {
    const x = Math.round((t.x + HALF) * 2), z = Math.round((t.z + HALF) * 2);
    return { t, m: near(x, z), sq: (z >> 8) * N + (x >> 8), x: x & 255, z: z & 255, y: Math.round((t.y ?? 0) * 5) };
  }).sort((a, b) => a.sq - b.sq || a.m - b.m || a.z - b.z);
  const n = q.length, out = new Uint8Array(8 + 12 * n), dv = new DataView(out.buffer), col = (k) => 8 + k * n;
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, n, true);
  let sq = 0, y = 0;
  q.forEach((r, i) => {
    const d = r.sq - sq, e = (r.y - y) & 65535, { t } = r; sq = r.sq; y = r.y;
    // (low and high bytes apart: they pack better)
    [d & 255, d >> 8, r.x, r.z, e & 255, e >> 8, Math.min(255, Math.round(t.height * 4)), Math.min(255, Math.round(t.radius * 10)), t.type | (t.flip ? 16 : 0), ...colour(t.rgb)]
      .forEach((v, k) => { out[col(k) + i] = v; });
  });
  return out;
}

export function decodeBelt(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('belt: bad magic');
  const n = dv.getUint32(4, true), c = (k, i) => b[8 + k * n + i], out = new Array(n);
  let sq = 0, y = 0;
  for (let i = 0; i < n; i++) {
    sq += c(0, i) | (c(1, i) << 8); y = ((y + (c(4, i) | (c(5, i) << 8))) << 16) >> 16;
    out[i] = { x: (sq % N) * SQ + c(2, i) / 2 - HALF, z: Math.floor(sq / N) * SQ + c(3, i) / 2 - HALF, y: y / 5, height: c(6, i) / 4, radius: c(7, i) / 10, type: c(8, i) & 15, flip: c(8, i) >> 4, rgb: [c(9, i) + s8(c(10, i)), c(9, i), c(9, i) + s8(c(11, i))].map((v) => Math.max(0, Math.min(255, v * 6))) };
  }
  return out;
}

// Outlines drawn by hand over the measured ground cover, where a garden has more in it than the classes of the photo show (theatre.json).
// Every outline is cut at the 125 m squares and put behind the measured pieces of its square: the last piece on a spot wins
// (painter and pieceAt in src/world/terrain/cover.js, rows() in install.mjs).
import { KIND, TILE_M } from '../../src/world/terrain/cover.js';

const X0 = -1250, Z0 = -1500, COLS = 20;

/** The part of ring [[x, z] …] inside the box (Sutherland-Hodgman). */
export function clip(ring, x0, z0, x1, z1) {
  for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const out = [];
    ring.forEach((b, i) => {
      const a = ring.at(i - 1), da = s * (a[k] - v), db = s * (b[k] - v);
      if (da >= 0 !== db >= 0) { const u = da / (da - db); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
      if (db >= 0) out.push(b);
    });
    ring = out;
    if (!ring.length) return ring;
  }
  return ring;
}

/** cover.bin (inflated), pieces [{ k, rgb, p: [[x, z] …] }] -> cover.bin with them on top */
export function drawOver(buf, pieces) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = [4, 8, 12, 16, 20].map((o) => dv.getUint32(o, true)), [P, R, F, A, D] = n;
  let o = 24;
  const two = (c) => { const a = Array.from({ length: c }, (_, i) => buf[o + i] | (buf[o + c + i] << 8)); o += 2 * c; return a; };
  const one = (c) => Array.from(buf.subarray(o, (o += c)));
  // tile | kind, r, g, b | rings per piece, arcs per ring, start x, start z, arcs, steps per arc, dx, dz
  const cols = [two(P), one(P), one(P), one(P), one(P), two(P), two(R), two(R), two(R), two(F), two(A), two(D), two(D)];
  const zig = (v) => (v < 0 ? -2 * v - 1 : 2 * v);
  for (const { k, rgb, p } of pieces) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), cell = (v, v0) => Math.floor((v - v0) / TILE_M);
    for (let j = cell(Math.min(...zs), Z0); j <= cell(Math.max(...zs), Z0); j++) for (let i = cell(Math.min(...xs), X0); i <= cell(Math.max(...xs), X0); i++) {
      const x0 = X0 + i * TILE_M, z0 = Z0 + j * TILE_M;
      const ring = clip(p, x0, z0, x0 + TILE_M, z0 + TILE_M).map(([x, z]) => [Math.round((x - x0) * 10), Math.round((z - z0) * 10)])
        .filter((q, m, a) => q[0] !== a.at(m - 1)[0] || q[1] !== a.at(m - 1)[1]);
      if (ring.length < 3) continue;
      const step = ring.map((q, m) => { const b = ring[(m + 1) % ring.length]; return [zig(b[0] - q[0]), zig(b[1] - q[1])]; });
      const row = [j * COLS + i, KIND[k], ...rgb, 1, 1, ring[0][0], ring[0][1], 0, ring.length];
      row.forEach((v, c) => cols[c].push(v));
      for (const [dx, dz] of step) { cols[11].push(dx); cols[12].push(dz); }
    }
  }
  const head = Buffer.alloc(24);
  head.write('CVR3', 0, 'latin1');
  [cols[0].length, cols[6].length, cols[9].length, cols[10].length, cols[11].length].forEach((v, i) => head.writeUInt32LE(v, 4 + 4 * i));
  return Buffer.concat([head, ...cols.map((a, c) => (c >= 1 && c <= 4 ? Buffer.from(a) : Buffer.concat([Buffer.from(a.map((v) => v & 255)), Buffer.from(a.map((v) => v >> 8))])))]);
}

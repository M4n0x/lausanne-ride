// The drawn wall in front of a point: rays against the walls of public/data/buildings/buildings.bin.gz. Used to put shop
// windows, street doors and awnings on the wall the street sees (shopfronts.mjs).
import { loadBuildings } from '../signs/floorlines.mjs';

const CELL = 12, OUT = 3.2;

/** -> front(x, y, z, nx, nz): signed distance (m, along the outward normal, -3.2..3.2) of the frontmost wall, or null. */
export async function wallProbe() {
  const { chunks, decode } = await loadBuildings();
  const tri = [], grid = new Map();
  for (const ch of chunks) {
    const { pos, idx, o, s } = decode(ch);
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const p = new Float64Array(9);
      for (let k = 0; k < 9; k++) p[k] = o[k % 3] + pos[4 * idx[t + (k / 3 | 0)] + (k % 3)] * s;
      const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2], wx = p[6] - p[0], wy = p[7] - p[1], wz = p[8] - p[2];
      const ny = uz * wx - ux * wz, l = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx);
      if (l < 1e-4 || Math.abs(ny) > 0.3 * l) continue;       // walls only
      const i = tri.push(p) - 1;
      for (let a = Math.floor(Math.min(p[0], p[3], p[6]) / CELL); a <= Math.floor(Math.max(p[0], p[3], p[6]) / CELL); a++) {
        for (let b = Math.floor(Math.min(p[2], p[5], p[8]) / CELL); b <= Math.floor(Math.max(p[2], p[5], p[8]) / CELL); b++) {
          const k = `${a},${b}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(i);
        }
      }
    }
  }
  return (x, y, z, nx, nz) => {
    const near = new Set();
    for (const d of [-OUT, 0, OUT]) for (const i of grid.get(`${Math.floor((x + nx * d) / CELL)},${Math.floor((z + nz * d) / CELL)}`) ?? []) near.add(i);
    let best = null;
    for (const i of near) {                                   // Moeller-Trumbore, ray inwards from OUT in front of the point
      const p = tri[i], ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
      const qx = nz * by, qy = nx * bz - nz * bx, qz = -nx * by, det = ax * qx + ay * qy + az * qz;
      if (Math.abs(det) < 1e-7) continue;
      const tx = x + nx * OUT - p[0], ty = y - p[1], tz = z + nz * OUT - p[2];
      const u = (tx * qx + ty * qy + tz * qz) / det;
      if (u < -1e-4 || u > 1.0001) continue;
      const rx = ty * az - tz * ay, ry = tz * ax - tx * az, rz = tx * ay - ty * ax, v = -(nx * rx + nz * rz) / det;
      if (v < -1e-4 || u + v > 1.0001) continue;
      const t = (bx * rx + by * ry + bz * rz) / det;
      if (t >= 0 && t <= 2 * OUT && (best === null || OUT - t > best)) best = OUT - t;
    }
    return best;
  };
}

/**
 * The part of a panel [x0, z0, x1, z1] (outward = (dz, -dx)) that one wall backs from the pavement to head height, moved
 * onto that wall: { seg, ceil } with ceil = underside of an upper floor standing in front of it (Infinity: none).
 * null: no wall for at least `min` metres.
 */
export function onWall(front, [x0, z0, x1, z1], ground, min = 1.9) {
  const L = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = tz, nz = -tx;
  const n = Math.max(2, Math.ceil(L / 0.25)), off = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.min(Math.max((L * i) / n, 0.06), L - 0.06), x = x0 + tx * s, z = z0 + tz * s;
    const h = [0.6, 1.3, 2.0].map((d) => front(x, ground + d, z, nx, nz));
    off.push({ s, d: h.includes(null) || Math.max(...h) - Math.min(...h) > 0.12 ? null : h[1] });
  }
  let best = null, a = null;
  for (let i = 0; i <= n + 1; i++) {                           // runs without a step
    const go = i <= n && off[i].d !== null;
    if (a !== null && (!go || Math.abs(off[i].d - off[i - 1].d) > 0.1)) {
      const len = off[i - 1].s - off[a].s;
      if (!best || len > best.len) best = { len, a, b: i - 1 };
      a = null;
    }
    if (go && a === null) a = i;
  }
  if (!best || best.len < min - 0.12) return null;
  const end = (i, whole, lim) => {                             // 0.1 m clear of a corner; the full length where there is none
    const s = whole ? lim : off[i].s, d = Math.abs(off[i].d) < 0.03 ? 0 : off[i].d;
    return [x0 + tx * s + nx * d, z0 + tz * s + nz * d];
  };
  const seg = [...end(best.a, best.a === 0, 0), ...end(best.b, best.b === n, L)];
  let ceil = Infinity;
  for (const i of [best.a, (best.a + best.b) >> 1, best.b]) {
    const { s, d } = off[i];
    for (let y = ground + 2.0; y < Math.min(ceil, ground + 5.2); y += 0.1) {
      const o = front(x0 + tx * s, y, z0 + tz * s, nx, nz);
      if (o !== null && o > d + 0.15) { ceil = y - 0.1; break; }
    }
  }
  return { seg, ceil, moved: Math.max(Math.abs(off[best.a].d), Math.abs(off[best.b].d)) > 0.03 || best.len < L - 0.4 };
}

// Floating marina pontoons (concrete, ~2.4 m wide, deck 0.45 m above the lake) along the OSM pier
// lines of the Port d'Ouchy, Vieux-Port, Bellerive and Port de Vidy, with power/water pedestals.
// Node-safe geometry in world coordinates (x, z; y relative to the lake). Owner: boats agent.
import { createBuilder, PART } from './builder.js';
import { BITS } from './format.js';

export const PONTOON = Object.freeze({ width: 2.4, deck: 0.45, base: -0.35 });

export function buildPontoons(lines) {
  const b = createBuilder();
  const H = BITS.HULL;
  const w = PONTOON.width / 2, yT = PONTOON.deck, yB = PONTOON.base;
  for (const pts of lines) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
      // extend each segment by half a width so the joints overlap
      const e = i + 2 < pts.length ? w : 0, s = i > 0 ? w : 0;
      const x0 = ax - tx * s, z0 = az - tz * s, x1 = bx + tx * e, z1 = bz + tz * e;
      const c = (x, z, u, y) => [x + nx * u, y, z + nz * u];
      b.fan([c(x0, z0, -w, yT), c(x1, z1, -w, yT), c(x1, z1, w, yT), c(x0, z0, w, yT)], [0, 1, 0], PART.CONCRETE, H);
      for (const sd of [-1, 1]) {
        b.fan([c(x0, z0, sd * w, yT), c(x1, z1, sd * w, yT), c(x1, z1, sd * w, yB), c(x0, z0, sd * w, yB)], [nx * sd, 0, nz * sd], PART.PONTOON_SIDE, H);
        // timber rubbing strake
        b.fan([c(x0, z0, sd * (w + 0.06), yT - 0.05), c(x1, z1, sd * (w + 0.06), yT - 0.05), c(x1, z1, sd * (w + 0.06), yT - 0.22), c(x0, z0, sd * (w + 0.06), yT - 0.22)], [nx * sd, 0, nz * sd], PART.TEAK, H);
        b.fan([c(x0, z0, sd * w, yT - 0.05), c(x1, z1, sd * w, yT - 0.05), c(x1, z1, sd * (w + 0.06), yT - 0.05), c(x0, z0, sd * (w + 0.06), yT - 0.05)], [0, 1, 0], PART.TEAK, H);
      }
      // service pedestals every ~14 m on the centreline
      for (let d = 7; d < L - 3; d += 14) {
        const px = ax + tx * d, pz = az + tz * d;
        b.box([px, yT + 0.45, pz], [0.14, 0.45, 0.14], PART.SUPER, H);
        b.box([px, yT + 0.93, pz], [0.17, 0.04, 0.17], PART.BLACK, H);
      }
    }
    // closing end faces
    for (const [p, q] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]]) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const tx = (p[0] - q[0]) / L, tz = (p[1] - q[1]) / L, nx = -tz, nz = tx;
      b.fan([[p[0] - nx * w, yT, p[1] - nz * w], [p[0] + nx * w, yT, p[1] + nz * w], [p[0] + nx * w, yB, p[1] + nz * w], [p[0] - nx * w, yB, p[1] - nz * w]], [tx, 0, tz], PART.PONTOON_SIDE, H);
    }
  }
  return b.finish();
}

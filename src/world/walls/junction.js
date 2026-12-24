// Where two tunnels are one room: a slip road that leaves a tunnel underground (barrel `into`, w15 Tunnel de Chauderon). The side
// walls of each are open along the other. Pure JS, Node-safe. Owner: walls.

/** The barrels that share a room with barrel w. */
export const neighbours = (w, walls) => walls.filter((o) => o !== w && o.kind === 'barrel' && (o.into === w.id || (w.into && w.into === o.id)));

/** For each straight piece of these barrels: [from, to] of the line a → b (0..1) that lies in it. */
function within(ax, az, bx, bz, barrels) {
  const out = [];
  for (const { pts, open } of barrels) for (let k = 0; k + 1 < pts.length; k++) {
    const p = pts[k], L = Math.hypot(pts[k + 1].x - p.x, pts[k + 1].z - p.z), ux = (pts[k + 1].x - p.x) / L, uz = (pts[k + 1].z - p.z) / L;
    const h = open[0] / 2, along = (x, z) => (x - p.x) * ux + (z - p.z) * uz, beside = (x, z) => (z - p.z) * ux - (x - p.x) * uz;
    let t0 = 0, t1 = 1;
    for (const [u, v, lo, hi] of [[along(ax, az), along(bx, bz), -0.05, L + 0.05], [beside(ax, az), beside(bx, bz), -h, h]]) {
      const d = v - u;
      if (Math.abs(d) < 1e-9) { if (u <= lo || u >= hi) t1 = -1; continue; }
      const a = (lo - u) / d, b = (hi - u) / d;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t1 > t0) out.push([t0, t1]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** The parts [[from, to], …] (0..1) of the line a → b (plan) that lie in none of these barrels. */
export function outside(ax, az, bx, bz, barrels) {
  if (!barrels.length) return [[0, 1]];
  const out = [];
  let t = 0;
  for (const [a, b] of within(ax, az, bx, bz, barrels)) { if (a > t + 1e-6) out.push([t, a]); t = Math.max(t, b); }
  if (t < 1 - 1e-6) out.push([t, 1]);
  return out;
}

/** Is the point (plan) in one of these barrels? */
export const inside = (x, z, barrels) => within(x, z, x, z, barrels).length > 0;

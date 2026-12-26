// The street at a point: the nearest way with s and t, and a spot to put the bicycle. Pure JS.
import { sectionOf } from '../../world/roads/edges.js';

export const NO_RIDE = new Set(['elevator', 'platform', 'corridor', 'bus_stop', 'proposed', 'construction', 'steps']);
const PATH = new Set(['footway', 'path', 'cycleway', 'track', 'bridleway']);

/** Every stretch of a way passed to fn(way, i, s, t, x, z): s, t of (x, z) on it, and the point on its line. */
function scan(ways, x, z, radius, fn) {
  for (const w of ways) {
    const p = w.pts;
    let s0 = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz);
      if (l > 0 && x > Math.min(ax, p[i + 2]) - radius && x < Math.max(ax, p[i + 2]) + radius && z > Math.min(az, p[i + 3]) - radius && z < Math.max(az, p[i + 3]) + radius) {
        const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), px = ax + dx * f, pz = az + dz * f;
        const d = Math.hypot(x - px, z - pz);
        if (d <= radius) fn(w, i, s0 + f * l, ((z - az) * dx - (x - ax) * dz) / l, d, px, pz, dx / l, dz / l, f);
      }
      s0 += l;
    }
  }
}

/** Height of a bridge way there, else null. */
const deckY = (w, i, f) => (w.bridge && w.ys ? w.ys[i / 2] + (w.ys[i / 2 + 1] - w.ys[i / 2]) * f : null);

/**
 * The way a point lies on, or the nearest one: { way, kind, s, t, street, off } (off: m beyond its kerb, 0 on it). y: height of the point;
 * groundY: of the ground there. A bridge counts from above and at its edge, a tunnel from inside.
 */
export function wayAt(ways, x, y, z, groundY = y, radius = 30) {
  let best = null, named = null;
  scan(ways, x, z, radius, (w, i, s, t, d, px, pz, tx, tz, f) => {
    if (w.area) return;
    const deck = deckY(w, i, f);
    if (deck !== null && y < deck - 4) return;
    if (deck === null && !w.tunnel && y > groundY + 4 && d < 12) d += 4; // on a deck above it
    if (w.tunnel && y > groundY - 1.5) return;
    const half = sectionOf(w).kerb(s, t >= 0 ? 1 : -1), off = Math.max(0, d - half), score = off + (PATH.has(w.kind) || w.steps ? 0.5 : 0) + (off ? 0 : d * 0.01);
    if (!best || score < best.score) best = { score, off, way: w.id, kind: w.kind, s, t, street: w.name || '' };
    if (w.name && (!named || off < named.off)) named = { off, name: w.name };
  });
  if (!best) return null;
  const { score, ...r } = best;
  if (!r.street && named) r.street = named.name;
  if (!r.street) delete r.street;
  return r;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Where the bicycle can stand near (x, z), looking about where `yaw` looks: { x, z, heading, street }. blocked(x, z): something solid is there. */
export function rideSpot(ways, x, z, yaw = 0, { blocked = () => false, bounds = null } = {}) {
  for (const radius of [40, 150, 600, 3000]) {
    const found = [];
    scan(ways, x, z, radius, (w, i, s, t, d, px, pz, tx, tz) => {
      if (w.area || w.tunnel || w.indoor || NO_RIDE.has(w.kind) || w.steps) return;
      if (bounds && (px < bounds.xMin + 12 || px > bounds.xMax - 12 || pz < bounds.zMin + 12 || pz > bounds.zMax - 12)) return;
      found.push({ score: d + (PATH.has(w.kind) ? 12 : 0), w, s, px, pz, tx, tz });
    });
    found.sort((a, b) => a.score - b.score);
    for (const { w, s, px, pz, tx, tz } of found.slice(0, 40)) {
      const along = Math.atan2(tx, -tz), back = Math.abs(wrap(yaw - along)) > Math.PI / 2, heading = back ? wrap(along + Math.PI) : along;
      const half = sectionOf(w).kerb(s, back ? -1 : 1), t = (back ? -1 : 1) * (half > 2 ? Math.min(half - 0.9, half * 0.6) : 0); // on the right of the road
      for (const q of [t, 0]) if (!blocked(px - tz * q, pz + tx * q)) return { x: px - tz * q, z: pz + tx * q, heading, street: w.name || '' };
    }
  }
  return null;
}

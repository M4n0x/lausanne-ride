// Building replacement helpers (ARCHITECTURE §5.6): whole buildings (ctx.hiddenBuildings, Set of footprint ids)
// and parts of merged blocks (ctx.hiddenBuildingParts, [{ id, ring: [x0, z0, x1, z1, ...] }]).

/** Even-odd point in a flat [x0, z0, x1, z1, ...] ring. */
export function inRing(x, z, ring) {
  let inside = false;
  const n = ring.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], zi = ring[2 * i + 1], xj = ring[2 * j], zj = ring[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = true !== inside;
  }
  return inside;
}

/** Map footprint id -> [ring, ...] of ctx.hiddenBuildingParts (null when there are none). `shops`: without the parts that keep their real shops and signs (keepShops).
 * Parts marked `details` take only balconies, awnings and doors, no wall and no roof: they count when `details` is asked for; with `noShops` they take the shops and signs too. */
export function partsById(parts, shops = false, details = false) {
  if (!parts || !parts.length) return null;
  const m = new Map();
  for (const p of parts) {
    if (!p || !p.ring || p.ring.length < 6 || (shops && p.keepShops) || (p.details && !details && !(shops && p.noShops))) continue;
    const id = Number(p.id);
    if (!m.has(id)) m.set(id, []);
    m.get(id).push(p.ring);
  }
  return m.size ? m : null;
}

/** Is the point (x, z) of building `id` hidden (whole building or inside one of its hidden part rings)? */
export function isHiddenAt(id, x, z, hidden, parts) {
  if (hidden && hidden.size && hidden.has(id)) return true;
  const rs = parts && parts.get(id);
  if (rs) for (const r of rs) if (inRing(x, z, r)) return true;
  return false;
}

const BEHIND = 0.2; // m
/**
 * Does the triangle a, b, c (x, y, z each, outward winding) belong to one of the rings? Its centre lies in one, or it is a wall and the
 * house behind it does: a ring drawn along the walls of a house leaves the centre of half of them a few centimetres outside, and these
 * stood through the new front (606 m2 at the Hôtel d'Angleterre). A wall of the neighbour that looks into the ring stays.
 */
export function triangleInRings(ax, ay, az, bx, by, bz, cx, cy, cz, rings) {
  const x = (ax + bx + cx) / 3, z = (az + bz + cz) / 3;
  for (const r of rings) if (inRing(x, z, r)) return true;
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, h = Math.hypot(nx, nz);
  if (h < 1e-9 || Math.abs(ny) > 0.3 * h) return false;
  for (const r of rings) if (inRing(x - (nx / h) * BEHIND, z - (nz / h) * BEHIND, r)) return true;
  return false;
}

/** Change stamp of the hide state (cheap per-frame check). */
export function hideStamp(c) {
  const p = c.hiddenBuildingParts;
  let s = `${c.hiddenBuildings ? c.hiddenBuildings.size : 0}|${p ? p.length : 0}`;
  if (p) for (const q of p) s += `|${q?.id}:${q?.ring?.length}`;
  return s;
}

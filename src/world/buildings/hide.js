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

/** Map footprint id -> [ring, ...] of ctx.hiddenBuildingParts (null when there are none). */
export function partsById(parts) {
  if (!parts || !parts.length) return null;
  const m = new Map();
  for (const p of parts) {
    if (!p || !p.ring || p.ring.length < 6) continue;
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

/** Change stamp of the hide state (cheap per-frame check). */
export function hideStamp(c) {
  const p = c.hiddenBuildingParts;
  let s = `${c.hiddenBuildings ? c.hiddenBuildings.size : 0}|${p ? p.length : 0}`;
  if (p) for (const q of p) s += `|${q?.id}:${q?.ring?.length}`;
  return s;
}

// Terrace parapet polylines shared by the builder and the colliders.
/** Polyline of a parapet: [{x, y (terrace ground), z, low (ground below)}], lightly smoothed in plan. */
export function parapetPoints(p) {
  const raw = [];
  for (let i = 0; i < p.pts.length; i += 4) raw.push({ x: p.pts[i], y: p.pts[i + 1], z: p.pts[i + 2], low: p.pts[i + 3] });
  return raw.map((q, i) => {
    if (i === 0 || i === raw.length - 1) return q;
    const a = raw[i - 1], b = raw[i + 1];
    return { x: (a.x + 2 * q.x + b.x) / 4, z: (a.z + 2 * q.z + b.z) / 4, y: Math.max(a.y, q.y, b.y), low: Math.min(a.low, q.low, b.low) };
  });
}
export const PARAPET_H = 0.95;
/** Half thickness of the drawn parapet with its coping overhang (builders.js parapet(): 0.22 + 0.05). */
export const PARAPET_HALF = 0.27;

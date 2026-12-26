// Is anything of the city between the camera and a point? Ground, houses and walls, sampled along the line, and the crowns of the trees. Pure.
//   const sees = createSight({ heightfield, collision }, { x, z, reach }); sees(cam, { x, y, z }, open)
// x, z, reach: only trees round here are looked at. open: m before the point that belong to the thing itself.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createSight({ heightfield, collision }, { x: tx, z: tz, reach, step = 1.5 }) {
  let trees = [], known = -1;
  const crowns = () => {
    const all = collision.circles ?? [];
    if (known !== all.length) { known = all.length; trees = all.filter((c) => c.kind === 'tree' && c.crownR > 0 && Math.hypot(c.x - tx, c.z - tz) < reach); }
    return trees;
  };
  return (cam, p, open = 9) => {
    const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z, d = Math.hypot(dx, dz), n = Math.ceil(d / step);
    if (!(d > 0)) return true;
    for (let i = 1; i < n; i++) {
      const k = i / n, x = cam.x + dx * k, z = cam.z + dz * k, y = cam.y + dy * k;
      if (d * (1 - k) < open) break;
      if (heightfield.getHeight(x, z) > y) return false;
      const hit = collision.insideSolid(x, z, y - 0.5);
      if (hit && (hit.kind === 'building' || hit.kind === 'wall')) return false;
    }
    for (const c of crowns()) { // an egg round the middle of the crown; its rim is thin
      const r = c.crownR * 0.85, h = Math.max(0.5, (c.top - c.crownBase) / 2), m = (c.top + c.crownBase) / 2;
      const ax = (c.x - cam.x) / r, ay = (m - cam.y) / h, az = (c.z - cam.z) / r, bx = dx / r, by = dy / h, bz = dz / r;
      const k = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1);
      if ((ax - bx * k) ** 2 + (ay - by * k) ** 2 + (az - bz * k) ** 2 < 1) return false;
    }
    return true;
  };
}

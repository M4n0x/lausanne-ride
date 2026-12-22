window.camAt = (lx, ly, lz, tx = 0, ty = 0.9, tz = 0) => {
  const p = __game.ctx.player, s = p.renderState, h = s.heading;
  const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const w = (a, b, c) => [s.x + rx * a - fx * c, s.y + b, s.z + rz * a - fz * c];
  __game.setCamera(...w(lx, ly, lz), ...w(tx, ty, tz));
};
window.wallSpot = () => {
  const c = __game.ctx.collision, hf = __game.ctx.heightfield;
  for (const [x0, z0] of [[-60, -840], [-150, -700], [-230, -560], [0, -1000], [-300, -300]]) {
    for (let r = 0; r < 40; r += 3) for (let k = 0; k < 16; k++) {
      const x = x0 + r * Math.cos(k), z = z0 + r * Math.sin(k);
      const g = c.groundAt(x, z, Infinity, {});
      if (g.kind === 'water' || c.insideSolid(x, z, g.y)) continue;
      for (let a = 0; a < 16; a++) {
        const dx = Math.sin(a / 16 * 6.283), dz = -Math.cos(a / 16 * 6.283);
        const hit = c.raycast(x, z, dx, dz, 6, g.y);
        const fwd = c.raycast(x, z, -dx, -dz, 15, g.y);
        if (hit && hit.kind === 'building' && hit.dist > 2 && hit.dist < 3.5 && !fwd) {
          const heading = Math.atan2(-dx, dz); // facing away from the wall
          return [x, z, heading, hit.dist];
        }
      }
    }
  }
  return null;
};

// Where the surveyed streets are: carriageways between their kerbs, rounded corners, and the pavements behind them. Used by bushes.mjs and test/greens.test.js.
import { Corner, edgeGap, pieces, sectionOf } from '../../src/world/roads/edges.js';

const CELL = 16;
/** ways of roads.json, corners of render.json -> (x, z, room) => 'way' | 'corner' | 'pavement' | null; room: m to keep from the edge of a way */
export function streets(ways, corners = []) {
  const grid = new Map();
  const put = (x0, z0, x1, z1, r, v) => {
    for (let i = Math.floor((Math.min(x0, x1) - r) / CELL); i <= Math.floor((Math.max(x0, x1) + r) / CELL); i++)
      for (let j = Math.floor((Math.min(z0, z1) - r) / CELL); j <= Math.floor((Math.max(z0, z1) + r) / CELL); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  };
  for (const w of ways) {
    if (w.tunnel || w.indoor || w.area) continue;
    for (const p of pieces(w)) put(p.x0, p.z0, p.x1, p.z1, p.half + 1.5, { p });
    if (!w.e) continue;
    const c = sectionOf(w), widest = Math.max(...w.e.filter((_, i) => i % 5 === 3), ...w.e.filter((_, i) => i % 5 === 4)) / 100;
    if (!(widest > 0.3)) continue;
    for (let i = 0, s = 0; i + 3 < w.pts.length; i += 2) {
      const [ax, az, bx, bz] = w.pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az);
      if (l > 0) put(ax, az, bx, bz, c.widest + widest, { c, ax, az, ux: (bx - ax) / l, uz: (bz - az) / l, l, s });
      s += l;
    }
  }
  for (const r of corners) { const c = new Corner(r); if (c.open) put(c.x - c.T, c.z - c.T, c.x + c.T, c.z + c.T, 2, { corner: c }); }
  return (x, z, room = 0) => {
    let on = null;
    for (const v of grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []) {
      if (v.p) { if (edgeGap(v.p, x, z) < room) return 'way'; } else if (v.corner) {
        if (v.corner.drives(x, z)) return 'corner';
        if (v.corner.paves(x, z)) on = 'pavement';
      } else if (!on) {
        const u = (x - v.ax) * v.ux + (z - v.az) * v.uz;
        if (u < 0 || u > v.l) continue;
        const t = (z - v.az) * v.ux - (x - v.ax) * v.uz, side = t > 0 ? 1 : -1, p = v.c.pavement(v.s + u, side);
        if (p > 0.3 && Math.abs(t) < v.c.kerb(v.s + u, side) + p && Math.abs(t) > v.c.kerb(v.s + u, side)) on = 'pavement';
      }
    }
    return on;
  };
}

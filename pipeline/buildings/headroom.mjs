// Room under the shop awnings (w19): how far the lowest edge of an awning hangs over the stairs and ways below it.
export const HEADROOM = 2.4;         // m, so that nobody on a stair, on foot or on a bike touches it
const DROP = 0.8;                    // m from the top of an awning to the edge of its valance (src/world/buildings/details.js), 1.42 m out
const CELL = 8;

/** (x, y, z) -> heights of the stairs and ways there: treads of the flights (stairs.json), and ways of roads.json on the ground `street`. */
export function waySurfaces(ways, flights, street) {
  const grid = new Map();
  const add = (p, half, h) => {
    let s = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x0, z0, x1, z1] = p.slice(i, i + 4), l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1e-6) continue;
      const g = { x0, z0, ux: (x1 - x0) / l, uz: (z1 - z0) / l, l, s, half, h };
      for (let a = Math.floor((Math.min(x0, x1) - half) / CELL); a <= Math.floor((Math.max(x0, x1) + half) / CELL); a++)
        for (let b = Math.floor((Math.min(z0, z1) - half) / CELL); b <= Math.floor((Math.max(z0, z1) + half) / CELL); b++) {
          const k = `${a},${b}`;
          if (grid.has(k)) grid.get(k).push(g); else grid.set(k, [g]);
        }
      s += l;
    }
  };
  for (const f of flights) add(f.p, f.w / 2, (s) => {
    const y = f.y;
    let i = 0;
    while (i + 4 < y.length && y[i + 2] < s) i += 2;
    return y[i + 1] + (y[i + 3] - y[i + 1]) * Math.max(0, Math.min(1, (s - y[i]) / (y[i + 2] - y[i] || 1)));
  });
  for (const w of ways) if (!w.tunnel) add(w.pts, (w.width || 2) / 2, null);
  return (x, y, z) => {
    const out = [];
    for (const g of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const t = (x - g.x0) * g.ux + (z - g.z0) * g.uz;
      if (t < -0.1 || t > g.l + 0.1 || Math.abs((x - g.x0) * g.uz - (z - g.z0) * g.ux) > g.half) continue;
      const h = g.h ? g.h(g.s + t) : street(x, y, z);
      if (h < y + 1) out.push(h);     // (a stair that is over it altogether is another storey's)
    }
    return out;
  };
}

/** The least room between the edge of the awning at (x, y, z), heading a, width w, and what one walks on below it; Infinity: no way there. */
export function awningRoom(surfaces, x, y, z, a, w) {
  const nx = Math.sin(a), nz = -Math.cos(a);
  let room = Infinity;
  for (const out of [0.5, 0.95, 1.4]) for (const u of [-0.48, -0.24, 0, 0.24, 0.48]) {
    for (const h of surfaces(x + nx * out - nz * u * w, y, z + nz * out + nx * u * w)) room = Math.min(room, y - DROP - h);
  }
  return room;
}

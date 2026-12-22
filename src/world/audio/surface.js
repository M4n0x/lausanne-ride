// Lazy spatial hash over roads.json: what is under the wheels? (cosmetic only)
import { wayRoughness, clamp } from './mapping.js';

const CELL = 24;

export function createSurfaceProbe(roads) {
  const cells = new Map();
  const add = (x0, z0, x1, z1, item) => {
    for (let i = Math.floor((Math.min(x0, x1) - 6) / CELL); i <= Math.floor((Math.max(x0, x1) + 6) / CELL); i++) {
      for (let j = Math.floor((Math.min(z0, z1) - 6) / CELL); j <= Math.floor((Math.max(z0, z1) + 6) / CELL); j++) {
        const k = `${i},${j}`;
        let list = cells.get(k);
        if (!list) cells.set(k, (list = []));
        list.push(item);
      }
    }
  };
  // Smooth ways are indexed too, so an asphalt street crossing a paved square stays smooth.
  for (const w of roads?.ways ?? []) {
    const p = w.pts;
    if (!p || p.length < 4 || w.tunnel || w.indoor) continue;
    const rough = wayRoughness(w);
    if (w.area) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let k = 0; k < p.length; k += 2) {
        x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 1]); z1 = Math.max(z1, p[k + 1]);
      }
      add(x0, z0, x1, z1, { ring: p, rough });
    } else {
      const half = clamp((w.width || 3) / 2, 1, 8);
      for (let k = 0; k + 3 < p.length; k += 2) add(p[k], p[k + 1], p[k + 2], p[k + 3], { s: p.slice(k, k + 4), half, rough });
    }
  }
  return function roughness(x, z) {
    let best = Infinity, line = -1, area = 0;
    for (const it of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      if (it.ring) {
        const r = it.ring;
        let inside = false;
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
        }
        if (inside) area = Math.max(area, it.rough);
      } else {
        const [ax, az, bx, bz] = it.s;
        const dx = bx - ax, dz = bz - az;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz) / it.half;
        if (d < 1.15 && d < best) { best = d; line = it.rough; }
      }
    }
    return line >= 0 ? line : area;
  };
}

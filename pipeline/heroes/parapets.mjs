// Terrace parapets (pipeline helper): find the unguarded brinks of the old-town terraces in the heightfield —
// the cathedral terrace and the Esplanade du Château — and return them as polylines along the top edge.
//
// A grid point is a brink when the ground drops ≥ 0.4 m within 0.5 m on one side (and ≥ 1.2 m within 1.5 m)
// while the other side is a walkable terrace (≤ 0.3 m rise over 1 m). Brinks are chained into polylines,
// cut where a road or path crosses (≤ 1.4 m from its centreline), inside LOD2 buildings, or on mapped walls
// (barrier=wall, drawn by the props layer), and kept when ≥ 4 m long.
import { topAt } from './lod2.mjs';

export const PARAPET_ZONES = [
  { name: 'cathedral terrace', x0: 30, x1: 175, z0: -975, z1: -855 },
  { name: 'Esplanade du Château', x0: 40, x1: 175, z0: -1205, z1: -1095 },
];

/**
 * Mapped terrace walls the props layer leaves out (it skips walls hugging a path): OSM barrier=wall /
 * retaining_wall ways in the zones, kept in 0.5 m pieces where the ground differs by ≥ 0.8 m across the line
 * (a real terrace edge), no props wall is within 0.8 m, and no path crosses (≤ 1.0 m from its centreline at a
 * steep angle). Returns polylines [{ pts: [{x, z, y (upper ground)}] }].
 */
export function osmParapets(hf, { osmWalls, propsWalls, roads }) {
  const H = (x, z) => hf.getHeight(x, z);
  const inZone = (x, z) => PARAPET_ZONES.some((Z) => x >= Z.x0 && x <= Z.x1 && z >= Z.z0 && z <= Z.z1);
  // nearest road segment: distance and direction
  const nearest = (P, x, z) => {
    let best = Infinity, dir = null;
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) { best = d; dir = [dx / (Math.sqrt(l2) || 1), dz / (Math.sqrt(l2) || 1)]; }
    }
    return [best, dir];
  };
  const dist = (P, x, z) => nearest(P, x, z)[0];
  const lines = [];
  for (const W of osmWalls) {
    let cur = [];
    const flush = () => { if (cur.length >= 6) lines.push({ zone: 'osm', pts: cur }); cur = []; };
    for (let i = 0; i + 3 < W.length; i += 2) {
      const ax = W[i], az = W[i + 1], bx = W[i + 2], bz = W[i + 3], L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(L / 0.5)), nx = -(bz - az) / (L || 1), nz = (bx - ax) / (L || 1);
      for (let k = i ? 1 : 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        const h1 = H(x + nx * 1.5, z + nz * 1.5), h2 = H(x - nx * 1.5, z - nz * 1.5);
        // a path crossing the line (> 35° to it) leaves a gap; paths along the wall top (the promenades are
        // mapped on the wall) stay, the parapet moves 0.35 m out to the low side of the line
        const tx = (bx - ax) / (L || 1), tz = (bz - az) / (L || 1);
        const crossed = roads.some((P) => { const [d, dir] = nearest(P, x, z); return d < 1.2 && Math.abs(dir[0] * tx + dir[1] * tz) < Math.cos((35 * Math.PI) / 180); });
        const keep = inZone(x, z) && Math.abs(h1 - h2) >= 0.8 && !propsWalls.some((P) => dist(P, x, z) < 0.8) && !crossed;
        if (!keep) { flush(); continue; }
        const out = h1 < h2 ? 1 : -1;
        const px = x + nx * 0.35 * out, pz = z + nz * 0.35 * out;
        cur.push({ x: +px.toFixed(2), z: +pz.toFixed(2), y: +Math.max(h1, h2, H(x, z)).toFixed(2), low: +Math.min(h1, h2).toFixed(2) });
      }
    }
    flush();
  }
  return lines;
}

export function findParapets(hf, { roads, walls, tris }) {
  const H = (x, z) => hf.getHeight(x, z);
  const STEP = 0.5, DIRS = 16;
  const pts = [];
  for (const Z of PARAPET_ZONES) {
    for (let x = Z.x0; x <= Z.x1; x += STEP) for (let z = Z.z0; z <= Z.z1; z += STEP) {
      const h0 = H(x, z);
      let best = null;
      for (let k = 0; k < DIRS; k++) {
        const t = (k / DIRS) * Math.PI * 2, dx = Math.cos(t), dz = Math.sin(t);
        const d05 = h0 - H(x + dx * 0.5, z + dz * 0.5), d15 = h0 - H(x + dx * 1.5, z + dz * 1.5);
        if (d05 < 0.4 || d15 < 1.2) continue;
        const back = H(x - dx, z - dz) - h0, back2 = H(x - dx * 2.5, z - dz * 2.5) - h0;
        if (Math.abs(back) > 0.3 || Math.abs(back2) > 0.8) continue;
        if (!best || d15 > best.d) best = { d: d15, dx, dz };
      }
      if (best) pts.push({ x, z, y: h0, dx: best.dx, dz: best.dz, zone: Z.name });
    }
  }
  // cuts: roads / paths crossing, buildings, mapped walls
  const near = (P, x, z, r) => {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < r * r) return true;
    }
    return false;
  };
  const ok = pts.filter((p) => !roads.some((w) => near(w, p.x, p.z, 1.4)) && !walls.some((w) => near(w, p.x, p.z, 1.0))
    && topAt(tris, p.x, p.z) === null && topAt(tris, p.x - p.dx * 0.8, p.z - p.dz * 0.8) === null);
  // chain into polylines (neighbours ≤ 0.75 m), greedy walk from an end
  const used = new Set(), lines = [];
  const key = (p) => `${p.x},${p.z}`;
  const byCell = new Map();
  for (const p of ok) byCell.set(key(p), p);
  const nbrs = (p) => {
    const out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue;
      const q = byCell.get(`${p.x + i * STEP},${p.z + j * STEP}`);
      if (q) out.push(q);
    }
    return out;
  };
  for (const s of ok) {
    if (used.has(s)) continue;
    // flood the component
    const comp = [], stack = [s];
    used.add(s);
    while (stack.length) { const p = stack.pop(); comp.push(p); for (const q of nbrs(p)) if (!used.has(q)) { used.add(q); stack.push(q); } }
    if (comp.length < 6) continue;
    // order along the component's main axis (PCA), then average into 0.5 m stations
    let mx = 0, mz = 0;
    for (const p of comp) { mx += p.x; mz += p.z; }
    mx /= comp.length; mz /= comp.length;
    let sxx = 0, sxz = 0, szz = 0;
    for (const p of comp) { sxx += (p.x - mx) ** 2; sxz += (p.x - mx) * (p.z - mz); szz += (p.z - mz) ** 2; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ax = Math.cos(ang), az = Math.sin(ang);
    const bins = new Map();
    for (const p of comp) {
      const s2 = Math.round(((p.x - mx) * ax + (p.z - mz) * az) / 0.75);
      if (!bins.has(s2)) bins.set(s2, []);
      bins.get(s2).push(p);
    }
    const line = [...bins.keys()].sort((a, b) => a - b).map((s2) => {
      const b = bins.get(s2);
      // the outermost brink point of the bin (nearest the drop)
      let best = b[0], bd = -Infinity;
      for (const p of b) { const d = p.x * p.dx + p.z * p.dz; if (d > bd) { bd = d; best = p; } }
      return best;
    });
    // split where consecutive stations jump (> 1.6 m): curved brinks that fold back are cut, not bridged
    let cur = [];
    const flush = () => {
      let L = 0;
      for (let i = 1; i < cur.length; i++) L += Math.hypot(cur[i].x - cur[i - 1].x, cur[i].z - cur[i - 1].z);
      if (L >= 4) lines.push({ zone: cur[0].zone, pts: cur.map((p) => ({ x: p.x, z: p.z, y: p.y, dx: p.dx, dz: p.dz })) });
      cur = [];
    };
    for (const p of line) {
      if (cur.length && Math.hypot(p.x - cur[cur.length - 1].x, p.z - cur[cur.length - 1].z) > 1.6) flush();
      cur.push(p);
    }
    flush();
  }
  return lines;
}

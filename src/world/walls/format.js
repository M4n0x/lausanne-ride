// Retaining walls data (pipeline/walls/build.py → public/data/walls/walls.json.gz). Node-safe. Owner: walls.
//   { walls: [{ k: 'osm'|'bank'|'drop'|'portal', s: ±1 (low side right of the point order = +1),
//               p: [x, z, yBottom, yTop, ...], m: 0 stone ashlar | 1 concrete, open?: [width, height] (portals),
//               b?: [backfill depth per point (m)], d?: tunnel box depth, y0?: road level at the mouth,
//               thru?: 1 (portal of a through-barrel), nt?: 1 (guard round an open stairwell),
//               g?: 1 (w15: the ground's step behind a building's façade: cuts the ground, blocks, is not drawn) }] }
//   k: 'barrel' (w12): a short tunnel drawn mouth to mouth; p = [x, z, floor, ceiling, ...], open = [width, height].
//   Render-only: no collider, no terrain dig (the ground shader discards terrain inside it).

export const WALLS_FILE = 'walls/walls.json.gz';
/** Wall body thickness (m) and coping height (m). */
export const THICK = 0.5, COPING = 0.12;

/** → [{ kind, side, pts: [{x, z, yb, yt, nx, nz}], open }] — n = unit normal towards the low side. */
export function parseWalls(json) {
  const out = [];
  for (const w of json?.walls ?? []) {
    const p = w.p, n = p.length / 4;
    const pts = [];
    for (let k = 0; k < n; k++) {
      const q = { x: p[k * 4], z: p[k * 4 + 1], yb: p[k * 4 + 2], yt: p[k * 4 + 3], nx: 0, nz: 0, back: Array.isArray(w.b) ? (w.b[k] ?? 0) : (w.b || 0) };
      const l = pts[pts.length - 1];
      if (!l || Math.hypot(q.x - l.x, q.z - l.z) > 0.05) pts.push(q); // drop repeated points
    }
    if (pts.length < 2) continue;
    for (let k = 0; k < pts.length; k++) {
      let a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)];
      if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-3) [a, b] = k > 0 ? [pts[k - 1], pts[k]] : [pts[k], pts[k + 1]]; // doubles back
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      pts[k].nx = (-dz / L) * w.s; pts[k].nz = (dx / L) * w.s; // right of the direction × side
    }
    out.push({ id: w.id ?? null, kind: w.k, side: w.s, pts, open: w.open || null, mat: w.m ?? (w.k === 'portal' ? 1 : 0), depth: w.d || 0, y0: w.y0 ?? null, thru: !!w.thru, guard: !!w.nt, hidden: !!w.g });
  }
  return out;
}

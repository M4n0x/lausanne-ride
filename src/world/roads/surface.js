// Roads — top-surface sampler over the built ground geometry (ribbons, junction discs, squares).
// Owner: roads agent.
//
// The ribbons are draped on the 2 m heightfield only at their own vertices (2–3 across, simplified along),
// so between vertices they sit up to a few cm above or below the terrain, and so above or below anything
// else draped there (paint, a square next to the street). Paint that samples the heightfield shreds
// where the asphalt bulges over it (QA w9 flon-16, gare-12: 'garbled ZONE 30', 'shredded lines').
// `SurfaceGrid` indexes the triangles of the ground groups and answers "what is the top surface here,
// and which group is it", so markings lie on what is actually drawn and zebras stay on the carriageway.

const CELL = 4;   // m

export class SurfaceGrid {
  /** geos: { group: Geo }, groups: names to index (ground surfaces only). */
  constructor(geos, groups) {
    this.sets = [];
    this.cells = new Map();
    for (const g of groups) {
      const geo = geos[g];
      if (!geo || !geo.ni) continue;
      const gi = this.sets.length;
      this.sets.push({ name: g, pos: geo.pos, idx: geo.idx, n: geo.ni / 3 });
    }
  }

  /** Index triangles; async with `tick` (main thread: keep frames short). */
  async build(tick = null) {
    for (let gi = 0; gi < this.sets.length; gi++) {
      const { pos, idx, n } = this.sets[gi];
      for (let t = 0; t < n; t++) {
        const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
        const x0 = Math.min(pos[a], pos[b], pos[c]), x1 = Math.max(pos[a], pos[b], pos[c]);
        const z0 = Math.min(pos[a + 2], pos[b + 2], pos[c + 2]), z1 = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]);
        if (x1 - x0 > 60 || z1 - z0 > 60) continue;   // vertical / degenerate structure pieces
        const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(z0 / CELL), j1 = Math.floor(z1 / CELL);
        const code = gi * 16777216 + t;
        for (let i = i0; i <= i1; i++) {
          for (let j = j0; j <= j1; j++) {
            const k = i * 65536 + j;
            let l = this.cells.get(k);
            if (!l) { l = []; this.cells.set(k, l); }
            l.push(code);
          }
        }
        if (tick && (t & 16383) === 16383) await tick();
      }
    }
  }

  /** Top surface at (x, z) below `ceil`: { y, group } (y = -Infinity when nothing is drawn there; decks
   *  passing overhead are skipped by the ceiling). `out` is reused. */
  top(x, z, out = { y: -Infinity, group: null }, ceil = Infinity) {
    out.y = -Infinity; out.group = null;
    const l = this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
    if (!l) return out;
    for (const code of l) {
      const gi = Math.floor(code / 16777216), t = code - gi * 16777216;
      const { pos, idx } = this.sets[gi];
      const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
      const ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const w0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const w1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const y = w0 * pos[a + 1] + w1 * pos[b + 1] + w2 * pos[c + 1];
      if (y > out.y && y < ceil) { out.y = y; out.group = this.sets[gi].name; }
    }
    return out;
  }
}

/**
 * Heightfield stand-in for the paint: never below `drop` under the drawn top surface. Paint is laid at
 * getHeight + paintOff (build.js OFF + 6 LV + PAINT_UP), so with drop = paintOff − 6 mm every paint
 * vertex is ≥ 6 mm over whatever surface is drawn there (+ the level bias of the material). Also `onCarriageway(x, z)`: the top surface
 * is asphalt (zebras and stop lines are clipped to it).
 */
export function paintField(hf, grid, paintOff) {
  const q = { y: -Infinity, group: null };
  const drop = paintOff - 0.006;
  return {
    getHeight(x, z) {
      const h = hf.getHeight(x, z);
      grid.top(x, z, q, h + 0.5);
      return q.y - drop > h ? q.y - drop : h;
    },
    getNormal(x, z, out) { return hf.getNormal(x, z, out); },
    onCarriageway(x, z) { grid.top(x, z, q, hf.getHeight(x, z) + 0.5); return q.group === 'asphalt'; },
  };
}

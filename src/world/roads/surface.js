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
const KERB = 0.3; // m: zebra bars stay this far from a kerb line

export class SurfaceGrid {
  /** geos: { group: Geo }, groups: names to index (ground surfaces only). */
  constructor(geos, groups) {
    this.sets = [];
    for (const g of groups) {
      const geo = geos[g];
      if (geo && geo.ni) this.sets.push({ name: g, pos: geo.pos, idx: geo.idx, n: geo.ni / 3 });
    }
  }

  /** Index triangles; async with `tick` (main thread: keep frames short). */
  async build(tick = null) {
    // one flat list of triangles per cell: count, then fill (`start[k]` … `start[k + 1]`)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, total = 0;
    for (const { pos, idx, n } of this.sets) {
      total += n;
      for (let i = 0; i < 3 * n; i++) {
        const x = pos[3 * idx[i]], z = pos[3 * idx[i] + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
    }
    if (tick) await tick();
    this.i0 = Math.floor(x0 / CELL); this.j0 = Math.floor(z0 / CELL);
    this.ni = total ? Math.floor(x1 / CELL) - this.i0 + 1 : 0; this.nj = total ? Math.floor(z1 / CELL) - this.j0 + 1 : 0;
    const start = this.start = new Uint32Array(this.ni * this.nj + 1);
    const box = new Int16Array(total * 4);
    let q = 0;
    for (const { pos, idx, n } of this.sets) {
      for (let t = 0; t < n; t++, q += 4) {
        const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
        const xa = Math.min(pos[a], pos[b], pos[c]), xb = Math.max(pos[a], pos[b], pos[c]);
        const za = Math.min(pos[a + 2], pos[b + 2], pos[c + 2]), zb = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]);
        if (xb - xa > 60 || zb - za > 60) { box[q + 1] = -1; continue; }   // vertical / degenerate structure pieces
        const i0 = box[q] = Math.floor(xa / CELL) - this.i0, i1 = box[q + 1] = Math.floor(xb / CELL) - this.i0;
        const j0 = box[q + 2] = Math.floor(za / CELL) - this.j0, j1 = box[q + 3] = Math.floor(zb / CELL) - this.j0;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) start[i * this.nj + j]++;
      }
      if (tick) await tick();
    }
    let sum = 0;
    for (let k = 0; k < start.length; k++) { sum += start[k]; start[k] = sum; }
    const list = this.list = new Uint32Array(sum);
    // backwards, so every cell keeps the order of the groups and their triangles
    for (let g = this.sets.length - 1; g >= 0; g--) {
      for (let t = this.sets[g].n - 1; t >= 0; t--) {
        q -= 4;
        for (let i = box[q]; i <= box[q + 1]; i++) for (let j = box[q + 2]; j <= box[q + 3]; j++) list[--start[i * this.nj + j]] = g * 16777216 + t;
      }
      if (tick) await tick();
    }
  }

  /** Top surface at (x, z) below `ceil`: { y, group } (y = -Infinity when nothing is drawn there; decks
   *  passing overhead are skipped by the ceiling). `out` is reused. */
  top(x, z, out = { y: -Infinity, group: null }, ceil = Infinity) {
    out.y = -Infinity; out.group = null;
    const ci = Math.floor(x / CELL) - this.i0, cj = Math.floor(z / CELL) - this.j0;
    if (!(ci >= 0 && cj >= 0 && ci < this.ni && cj < this.nj)) return out;
    const { start, list } = this;
    for (let l = start[ci * this.nj + cj], end = start[ci * this.nj + cj + 1]; l < end; l++) {
      const gi = list[l] >>> 24, t = list[l] & 0xffffff;
      const { pos, idx } = this.sets[gi];
      const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
      const ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const w0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      if (w0 < -1e-6 || w0 > 1.000001) continue;
      const w1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const w2 = 1 - w0 - w1;
      if (w1 < -1e-6 || w2 < -1e-6) continue;
      const y = w0 * pos[a + 1] + w1 * pos[b + 1] + w2 * pos[c + 1];
      if (y > out.y && y < ceil) { out.y = y; out.group = this.sets[gi].name; }
    }
    return out;
  }
}

/**
 * Heightfield stand-in for the paint: never below `drop` under the drawn top surface. Paint is laid at
 * getHeight + paintOff (build.js OFF + 6 LV + PAINT_UP), so with drop = paintOff − 6 mm every paint
 * vertex is ≥ 6 mm over whatever surface is drawn there (+ the level bias of the material). Also `bar(x, z, tx, tz, hw)`:
 * the parts [u0, u1] of a zebra bar, across the crossing line at (x, z), that lie on asphalt and clear of the kerbs
 * (`curbs`: [{ pts }], ctx.roads.curbs): no bars over kerbs and pavements
 * (w13 oldtown-30). The surveyed islands stand clear of the bars; their paving is no asphalt.
 */
export function paintField(hf, grid, paintOff, curbs = []) {
  const segs = new Map(), key = (i, j) => i * 100003 + j;
  for (const { pts, island } of curbs) for (let i = 0; !island && i + 3 < pts.length; i += 2) {
    const s = pts.slice(i, i + 4);
    for (let a = Math.floor((Math.min(s[0], s[2]) - KERB) / CELL); a <= Math.floor((Math.max(s[0], s[2]) + KERB) / CELL); a++) {
      for (let b = Math.floor((Math.min(s[1], s[3]) - KERB) / CELL); b <= Math.floor((Math.max(s[1], s[3]) + KERB) / CELL); b++) {
        const l = segs.get(key(a, b));
        if (l) l.push(s); else segs.set(key(a, b), [s]);
      }
    }
  }
  const onCurb = (x, z) => {
    for (const s of segs.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) < KERB) return true;
    }
    return false;
  };
  const q = { y: -Infinity, group: null };
  const drop = paintOff - 0.006;
  const parts = (x, z, tx, tz, hw, ground) => {
    const free = (u) => { const px = x - tz * u, pz = z + tx * u; grid.top(px, pz, q, hf.getHeight(px, pz) + 0.5); return ground.includes(q.group) && !onCurb(px, pz); };
    const n = Math.max(2, Math.round(hw / 0.25)), out = [];
    let from = null;
    for (let k = 0; k <= n; k++) {
      const u = -hw + (2 * hw * k) / n, ok = free(u);
      if (ok && from === null) from = k ? u - hw / n : u;
      if (from !== null && (!ok || k === n)) { const to = ok ? u : u - hw / n; if (to - from > 0.6) out.push([from, to]); from = null; }
    }
    return out;
  };
  const over = (base) => ({
    /** Was there nothing drawn under the last height asked for, only the ground itself (a yard, a car park)? */
    bare: false,
    getHeight(x, z) {
      const h = base.getHeight(x, z);
      grid.top(x, z, q, h + 0.5);
      this.bare = base === hf && q.group === null;
      return this.bare ? h - drop : q.y - drop > h ? q.y - drop : h;
    },
    getNormal(x, z, out) { return base.getNormal(x, z, out); },
  });
  return {
    ...over(hf),
    /** Does a pavement lie there, on top? */
    walk: (x, z) => grid.top(x, z, q, hf.getHeight(x, z) + 0.5).group === 'sidewalk',
    /** The same over another ground: a bridge deck. */
    over,
    bar: (x, z, tx, tz, hw) => parts(x, z, tx, tz, hw, ['asphalt']),
    /** The same in a car park, which is bare ground between its aisles. */
    lotBar: (x, z, tx, tz, hw) => parts(x, z, tx, tz, hw, ['asphalt', null]),
  };
}

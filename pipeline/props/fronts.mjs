// Fences along house fronts (w20, report 143): the map draws the edge of a plot right round it, so a fence ran along the wall of the house that closes the plot, a hand's breadth in front of
// it, with level ground on both sides. Nobody builds such a fence: it ends at the corner of the house. Taken out here (guards.mjs calls it, on the finished ground).
// It stays where it guards something: a drop between fence and wall or behind it (light well, ramp, the roof of a lower house).
import { HUNG, CHAINLINK, ONWALL } from '../../src/world/props/format.js';

const STEP = 0.25, NEAR = 0.9, IN = 0.6, LEVEL = 0.45, LEAST = 1.5, SCRAP = 1, ACROSS = 0.35, OUT = 1;
const HOUSE = new Set(['building', 'hero']);

/** Does a house wall run along (ux, uz) within `near` m of (x, z) (or up to IN m before it: the line lies in the wall), with level ground from OUT m outside up to it? The look goes over the fence. */
export function hugs(W, x, z, ux, uz, high, near = NEAR) {
  const ground = W.heightfield, h = ground.getHeight(x, z);
  for (const s of [1, -1]) {
    const nx = -uz * s, nz = ux * s, r = W.world.raycast(x - nx * IN, z - nz * IN, nx, nz, IN + near, h + Math.max(1.5, high + 0.3));
    if (!r || !HOUSE.has(r.kind) || Math.abs(r.nx * ux + r.nz * uz) > ACROSS) continue;
    let lo = h, hi = h;
    for (let d = -OUT; d < r.dist - IN; d += 0.1) { const g = ground.getHeight(x + nx * d, z + nz * d); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    if (hi - lo < LEVEL) return true;
  }
  return false;
}

/** fences: lists [type, x dm, z dm, ...] of props.json. Returns { fences, m: metres taken out, at: [[x, z, m]...] }. */
export function offFronts(fences, W, near = NEAR) {
  const out = [], at = [];
  let m = 0;
  for (const f of fences) {
    const type = f[0];
    if (type >= HUNG && type < ONWALL) { out.push(f); continue; }                 // (it stands on the top of a wall; balusters: placed by hand)
    const high = (type % CHAINLINK) / 10, p = [];
    for (let i = 1; i + 1 < f.length; i += 2) p.push([f[i] / 10, f[i + 1] / 10]);
    const steps = [];                                           // { x, z, k: segment, on }
    for (let k = 0; k + 1 < p.length; k++) {
      const [a, b] = [p[k], p[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / STEP)), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      if (l) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; steps.push({ k, a: i / n, b: (i + 1) / n, l: l / n, x, z, on: hugs(W, x, z, u[0], u[1], high, near) }); }
    }
    const runs = [];
    for (const s of steps) { const r = runs.at(-1); if (r && r.on === s.on) { r.s.push(s); r.l += s.l; } else runs.push({ on: s.on, l: s.l, s: [s] }); }
    if (!runs.some((r) => r.on && r.l >= LEAST)) { out.push(f); continue; }
    const kept = [];                                            // (short changes in between go with their neighbours)
    for (const r of runs) { const cut = r.on ? r.l >= LEAST : false, l = kept.at(-1); if (l && l.cut === cut) { l.s.push(...r.s); l.l += r.l; } else kept.push({ cut, l: r.l, s: [...r.s] }); }
    for (const r of kept) {
      if (r.cut || r.l < SCRAP) { m += r.l; const q = r.s[r.s.length >> 1]; if (r.cut) at.push([Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10, Math.round(r.l * 10) / 10]); continue; }
      const pt = (s, t) => [p[s.k][0] + (p[s.k + 1][0] - p[s.k][0]) * t, p[s.k][1] + (p[s.k + 1][1] - p[s.k][1]) * t], line = [pt(r.s[0], r.s[0].a)];
      r.s.forEach((s, i) => { const next = r.s[i + 1]; if (!next || next.k !== s.k) line.push(pt(s, s.b)); });
      out.push([type, ...line.flat().map((v) => Math.round(v * 10))]);
    }
  }
  return { fences: out, m, at };
}

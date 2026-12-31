// The low wing of the building west of the passenger building (annex-plan.js): its front follows the bend of the avenue, six windows between piers with thin upright mouldings over a foot of rough boulders;
// flat roof of gravel; towards the platform the same windows; the strip between the wall and the platform roof with its three pipes. Node-safe.
import { hash, jitter } from './geom.js';
import { makeFace, polyDir, fbox, rect } from './facade.js';
import { relief } from './fronts.js';
import { WING, WING_END, WING_CUTS, PIPES, SIDES, N, A, bend, meet, faceOf } from './annex-plan.js';
import { AC, PLAIN, BOARDS, RIBS, ROUGH, front, member } from './annex-kit.js';

const flat = (B, F, s0, s1, y0, y1, d, col, jt = 0) => { B.use('stone'); B.jt = jt; rect(B, F, s0, s1, y0, y1, d, col); B.jt = 0; };
/** The flat pieces of the front, from the corner beside the main front to the west: { F, L, bay } with s from 0 to L. */
const PIECES = (() => { const T = WING_CUTS, W = WING; return T.slice(1).map((t, i) => { const p = bend(T[i], W.out).p, q = bend(t, W.out).p, L = Math.hypot(q[0] - p[0], q[1] - p[1]), x = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = x[0] > 0 ? [x[1], -x[0]] : [-x[1], x[0]], s = n[1] < 0 || (Math.abs(n[1]) < 0.4 && n[0] < 0) ? 1 : -1; return { F: makeFace(p[0], p[1], x[0], x[1], n[0] * s, n[1] * s), L, bay: i % 2 === 1, t: T[i] }; }); })();

/** A window with pale upright strips at both sides in a field of roughcast, 3.4 m wide round s = c, up to y1. */
function bay(ctx, F, c, y1, frieze) {
  const { B, near } = ctx, W = WING, [w, y0, head, bar] = W.window, h = Math.min(head, y1), top = frieze ? 451.95 : y1, box = (a, b, y, z, d0, d1, f, col = AC.light) => { B.use('stone'); fbox(B, F, c + a, c + b, y, z, d0, d1, col, f); };
  front(ctx, F, c - W.half, c + W.half, W.parapet, top, [{ kind: 'wood', s0: c - w, s1: c + w, y0, y1: h, bar, depth: 0.29 }], { col: AC.bay, jt: ROUGH });
  if (frieze) flat(B, F, c - W.half, c + W.half, top, y1, 0.05, AC.light); if (!near) { flat(B, F, c - W.half, c + W.half, W.parapet, y0, 0.02, AC.light); return; }
  if (frieze) { B.use('stone'); polyDir(B, [F.P(c - W.half, top, 0), F.P(c + W.half, top, 0), F.P(c + W.half, top, 0.05), F.P(c - W.half, top, 0.05)], AC.light, [0, -1, 0]); box(-W.half, W.half, 452.5, 452.56, 0.05, 0.09, 'fdu'); }
  box(-W.half, W.half, W.parapet, y0 - 0.01, 0, 0.035, 'fu'); for (const k of [-1, 1]) box(k > 0 ? w : -w - W.jamb, k > 0 ? w + W.jamb : -w, y0 - 0.01, top, 0, 0.05, 'flr');
}
/** A pier from s0 to s1: pale wall, a shaft in the middle (c), two thin upright mouldings at each side. */
function pier(ctx, F, s0, s1, c, y1) {
  const { B, near } = ctx; flat(B, F, s0, s1, WING.parapet, y1, 0, AC.trim); if (c === null) return; B.use('stone'); fbox(B, F, c - 0.28, c + 0.28, WING.parapet, y1, 0, 0.2, AC.trim, near ? 'flr' : 'f');
  if (near) for (const k of [-1, 1]) for (const [a, b] of [[0.34, 0.41], [0.48, 0.55]]) { const p = c + k * a, q = c + k * b; if (Math.min(p, q) > s0 && Math.max(p, q) < s1) fbox(B, F, Math.min(p, q), Math.max(p, q), WING.parapet, y1, 0, 0.1, AC.light, 'flr'); }
}

export function wingStreet(ctx) {
  const { B, near } = ctx, W = WING, y1 = 452.74;
  for (const { F, L, bay: b, t } of PIECES) {
    B.use('stone'); if (near) { fbox(B, F, 0, L, W.foot, W.parapet, 0, 0.08, AC.light, 'flru'); fbox(B, F, 0, L, W.sunk, W.foot, 0, 0.14, AC.deep, 'flrud'); } else flat(B, F, 0, L, W.sunk, W.parapet, 0.05, AC.light);
    if (b) { bay(ctx, F, L / 2, y1, true); continue; } const c = t === 0 ? 1.3 : t > 25 ? 1.33 : L / 2; pier(ctx, F, 0, L, c, y1);
  }
  // the end at the terrace: a plain wall back to the main front
  const p = bend(0, W.out).p, G = makeFace(p[0], p[1], 0.3189, 0.9478, 0.9478, -0.3189); pier(ctx, G, 0, 3.9, near ? 0.55 : null, y1); flat(B, G, 0, 3.9, 446.8, W.parapet, 0.06, AC.light); B.use('stone'); B.jt = 0;
}

/** Foot of the front: courses of rough boulders from the pavement up, every one with its own bulge. */
export function wingFoot(ctx) {
  const { B, near, env } = ctx, W = WING, H = 0.62; let id = 0;
  for (const { F, L } of PIECES) {
    const g = Math.min(...[0, L].map((s) => { const p = F.P(s, 0, 0.6); return env.ground(p[0], p[2]); })) - 0.4; flat(B, F, 0, L, g, W.sunk, near ? 0 : 0.1, near ? AC.joint : AC.boulder); if (!near) continue;
    for (let j = 0, y = W.sunk; y > g + 0.3; j++, y -= H) {
      const y0 = Math.max(g, y - H), n = Math.max(1, Math.round(L / (0.8 + 0.5 * hash(j, Math.round(F.ox * 3), 5)))), cuts = [0, ...Array.from({ length: n - 1 }, (_, k) => ((k + 1 + 0.5 * (hash(k, j, Math.round(F.oz * 5)) - 0.5)) * L) / n), L];
      for (let k = 0; k < n; k++) { const q = ++id, out = 0.09 + 0.13 * hash(q, 3), lean = hash(q, 5) - 0.5, up = hash(q, 7) - 0.5, tone = 0.78 + 0.4 * hash(q, 11); relief(ctx, F, cuts[k] + 0.022, cuts[k + 1] - 0.022, y0 + 0.02, y - 0.022, 3, 3, (s, h) => out * (1 + 0.55 * lean * Math.sign(s) + 0.5 * up * Math.sign(h)), { d: 0.02, col: jitter(AC.boulder.map((x) => x * tone), q, 0.03) }); }
    }
  }
}

export function wingRoof(ctx) {
  const { B, near } = ctx, W = WING, E = W.edge, rim = (d, y) => { const L = []; let t = 0; E.forEach((p, i) => { if (i) t += Math.hypot(p[0] - E[i - 1][0], p[1] - E[i - 1][1]); const q = d ? bend(t, d).p : p; L.push([q[0], y, q[1]]); }); return L; };
  // gutter along the edge, the shaded soffit back to the wall
  const rows = near ? [[W.out - 0.02, 452.72, 'metal', AC.board, BOARDS], [0.12, 452.76, 'metal', AC.fascia, PLAIN], [0.02, 452.77, 'metal', AC.gutter, PLAIN], [0, 452.8, 'metal', AC.gutter, PLAIN], [0, 452.9, 'metal', AC.gutter, PLAIN], [0.1, 452.92, 'metal', AC.lead, PLAIN], [0.16, W.roof]] : [[W.out - 0.02, 452.72, 'metal', AC.board, PLAIN], [0, 452.77, 'metal', AC.gutter, PLAIN], [0, 452.92, 'metal', AC.lead, PLAIN], [0.16, W.roof]];
  for (let k = 0; k + 1 < rows.length; k++) { const [d, y, mat, col, jt] = rows[k], [e, z] = rows[k + 1], p = rim(d, y), q = rim(e, z); B.use(mat); B.jt = jt; for (let i = 0; i + 1 < p.length; i++) { const n = bend(E.slice(1, i + 1).reduce((s, x, j) => s + Math.hypot(x[0] - E[j][0], x[1] - E[j][1]), 0) + 0.5).n; polyDir(B, [p[i], p[i + 1], q[i + 1], q[i]], col, [n[0] * (z - y), -(d - e), n[1] * (z - y)], [[i * 2, d], [i * 2 + 2, d], [i * 2 + 2, e], [i * 2, e]]); } }
  // its end at the terrace
  { const a = rim(0, 452.77)[0], b = rim(0, 452.92)[0], k = (p, s) => [p[0] + 0.3189 * s, p[1], p[2] + 0.9478 * s], l = 5.05; B.use('metal'); B.jt = PLAIN; polyDir(B, [a, k(a, l), k([b[0], W.roof, b[2]], l), [b[0], W.roof, b[2]]], AC.gutter, [0.9478, 0, -0.3189]); polyDir(B, [a, k(a, l), [k(a, l)[0] - 0.95 * 0.5, 452.72, k(a, l)[2] + 0.32 * 0.5], [a[0] - 0.95 * 0.5, 452.72, a[2] + 0.32 * 0.5]], AC.board, [0, -1, 0]); }
  // the gravel: a band between the edge and the walls behind it
  const S = (k) => SIDES[k].wall, nw = meet('w', S('w'), 'n', S('n')), I = [N(0.62, -1.21), nw, A(-34.25, 20.3), ...[-40, -46, -52, -57].map((a) => A(a, 20.3))].map(([u, v]) => [u, W.roof, v]), O = rim(0.16, W.roof); B.use('stone'); B.jt = ROUGH;
  for (let i = 0, j = 0; i + 1 < O.length || j + 1 < I.length;) { const a = O[i + 1], b = I[j + 1]; if (!b || (a && a[0] > b[0])) { polyDir(B, [O[i], a, I[j]], AC.gravel, [0, 1, 0]); i++; } else { polyDir(B, [O[i], b, I[j]], AC.gravel, [0, 1, 0]); j++; } } B.jt = 0;
}

/** Towards the platform: windows in the same rhythm, the edge of the flat roof over them; then along the whole building the sheet that falls from the wall to the platform roof, and the pipes over it. */
export function wingSouth(ctx) {
  const { B, near } = ctx, W = WING, F = faceOf('s'), [ya, yb, bo] = PIPES.sheet, [bl, yl] = PIPES.lip, c = bend(WING_END, W.out).p, a0 = 0.9934 * c[0] + 0.1147 * c[1], a1 = -38.3, low = 447.2, top = 452.74, d = bo - W.b, e = -3, w = -34.3, f = bl - W.b; let a = a0;
  for (const m of W.south) { pier(ctx, F, a, m - W.half, (a + m - W.half) / 2 > a0 + 1.2 ? (a + m - W.half) / 2 : null, top); bay(ctx, F, m, top, false); a = m + W.half; } pier(ctx, F, a, a1, (a + a1) / 2, top);
  if (near) { B.use('stone'); fbox(B, F, a0, a1, low, W.parapet, 0, 0.08, AC.plinth, 'flru'); } else flat(B, F, a0, a1, low, W.parapet, 0.04, AC.plinth);
  flat(B, F, a0, a1, top, W.roof, 0, AC.trim);
  // edge of the flat roof, as far as the tower
  const g = W.edge[W.edge.length - 1], s0 = 0.9934 * g[0] + 0.1147 * g[1]; B.use('metal'); B.jt = PLAIN;
  polyDir(B, [F.P(s0, yl, f), F.P(w, yl, f), F.P(w, W.roof - 0.03, f), F.P(s0, W.roof - 0.03, f)], AC.gutter, F.N); polyDir(B, [F.P(s0, W.roof - 0.03, f), F.P(w, W.roof - 0.03, f), F.P(w, W.roof, 0.14), F.P(s0 + 0.15, W.roof, 0.14)], AC.lead, [0, 1, 0]); polyDir(B, [F.P(s0, yl, 0), F.P(w, yl, 0), F.P(w, yl, f), F.P(s0, yl, f)], AC.board, [0, -1, 0]); polyDir(B, [F.P(w, yl, 0), F.P(w, yl, f), F.P(w, W.roof - 0.03, f), F.P(w, W.roof, 0)], AC.gutter, [F.t[0], 0, F.t[1]]);
  // the sheet, its underside, its edge
  const P = (s, k, t = 0) => F.P(s, ya + (yb - ya) * k - t, d * k), up = [F.N[0] * (ya - yb), d, F.N[2] * (ya - yb)], uv = (q) => [(q[0] - F.ox) * F.t[0] + (q[2] - F.oz) * F.t[1], (q[0] - F.ox) * F.N[0] + (q[2] - F.oz) * F.N[2]];
  B.jt = near ? RIBS : PLAIN; B.uvFn = uv; polyDir(B, [P(a0, 0), P(e, 0), P(e, 1), P(a0, 1)], AC.rust, up); B.uvFn = null; B.jt = PLAIN; polyDir(B, [P(a0, 0, 0.05), P(e, 0, 0.05), P(e, 1, 0.05), P(a0, 1, 0.05)], AC.dark, up.map((x) => -x)); polyDir(B, [P(a0, 1, 0.05), P(e, 1, 0.05), P(e, 1), P(a0, 1)], AC.rust, F.N);
  for (const [s, k] of [[a0, -1], [e, 1]]) polyDir(B, [P(s, 0, 0.05), P(s, 1, 0.05), P(s, 1), P(s, 0)], AC.rust, [F.t[0] * k, 0, F.t[1] * k]); B.jt = 0;
  tubes(ctx, F);
}
/** Pipe from point to point, n-sided. */
function tube(B, p, q, r, col, n) { const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...t), x = t.map((k) => k / l), up = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a = [x[1] * up[2] - x[2] * up[1], x[2] * up[0] - x[0] * up[2], x[0] * up[1] - x[1] * up[0]], m = Math.hypot(...a), s = a.map((k) => k / m), z = [s[1] * x[2] - s[2] * x[1], s[2] * x[0] - s[0] * x[2], s[0] * x[1] - s[1] * x[0]], V = (o, k) => { const g = (2 * Math.PI * k) / n; return [0, 1, 2].map((i) => o[i] + r * (s[i] * Math.cos(g) + z[i] * Math.sin(g))); };
  B.use('metal'); B.jt = PLAIN; for (let k = 0; k < n; k++) { const g = (2 * Math.PI * (k + 0.5)) / n; polyDir(B, [V(p, k), V(p, k + 1), V(q, k + 1), V(q, k)], col, [0, 1, 2].map((i) => s[i] * Math.cos(g) + z[i] * Math.sin(g))); } B.jt = 0; }
function tubes({ B, near }, F) {
  const Q = PIPES, b = WING.b, n = near ? 10 : 4, r = Q.r, [ya, yb, bo] = Q.sheet, floor = (d) => ya + ((yb - ya) * d) / (bo - b);
  for (const [i, [at, top]] of Q.at.entries()) {
    const y = top - r, d = at - b, a0 = Q.from + 0.1 * i, a1 = Q.to + 0.55 * i; if (!near && i === 1) continue; tube(B, F.P(a0, y, d), F.P(a1, y, d), r, AC.pipe, n); if (!near) continue;
    if (i === 2) member(B, F, a0 - 0.04, a0, y - r * 0.8, y + r * 0.8, d - r * 0.8, d + r * 0.8, AC.pipe, 'fblrud'); else tube(B, F.P(a1, y, d), F.P(a1 + 0.5, y - 0.12, 1.85), r, AC.pipe, 8);
  }
  // one goes on along the edge of the platform roof and over the passage to the passenger building
  tube(B, F.P(Q.to + 0.3, 452.88, 1.9), [-0.3, 452.88, 22.08], 0.2, AC.pipe, near ? 10 : 4);
  // at the western end two come up from the ground
  for (const [i, a] of Q.up.entries()) { const at = Q.at[1 - i], y = at[1] - r, e = 453.62 - 0.3 * i; tube(B, F.P(a, 447.4, 0.6), F.P(a, e, 0.6), 0.2, AC.pipe, n); if (near) { tube(B, F.P(a, e - 0.06, 0.6), F.P(a + 0.32, e + 0.1, at[0] - b), 0.2, AC.pipe, 10); tube(B, F.P(a + 0.32, e + 0.1, at[0] - b), F.P(Q.from + 0.1 * (1 - i) + 0.05, y, at[0] - b), 0.2, AC.pipe, 10); } }
  if (!near) return;
  for (let a = Q.from + 1.2; a < Q.to; a += 2.5) { for (const d of [0.42, 0.79, 1.21, 1.6]) member(B, F, a - 0.025, a + 0.025, floor(d) - 0.02, d === 0.79 || d === 1.21 ? 453.2 : 452.94, d - 0.025, d + 0.025, AC.white, 'fblr'); member(B, F, a - 0.03, a + 0.03, 452.86, 452.92, 0.35, 1.68, AC.white, 'fblrud'); }
}

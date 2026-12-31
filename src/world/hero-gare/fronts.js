// Walls of the passenger building (w29): the three fronts with tall leaded windows, the wings with their pairs of windows and wooden shopfronts, round bays, open porches, the
// two ends (the platform side is in south.js). Every place and height after the photos and the survey (station-plan.js). Carved stone: strips and friezes are rows of small cushions, panels are fine
// grids that stand out of the wall. Node-safe.
import { rgb } from './geom.js';
import { faceNorth, faceSouth, faceWest, faceEast, makeFace, wall, rect, fbox, polyDir, paneUV, archPts, picture } from './facade.js';
import { WALLS, PAIRS, SHOPS, BAYS, PORCHES, G0, HALL_BEAMS } from './station-plan.js';
import { ARCH, HALL_C, HALL_W } from './hall-plan.js';
import { LIT, lit } from './hall-pictures.js';
import { BLUE } from './quay-pictures.js';

export const FC = {
  stone: rgb('#b8a788'), light: rgb('#c2b396'), dark: rgb('#a59578'), reveal: rgb('#a08f72'), plinth: rgb('#a9a497'), low: rgb('#8f897d'), render: rgb('#e4e2da'), wood: rgb('#7d5537'), door: rgb('#4a2f20'),
  deep: rgb('#8a7b61'), hollow: rgb('#a08f74'), navy: rgb('#2a3170'), steel: rgb('#8b9397'), iron: rgb('#33373a'), pipe: rgb('#453a31'), plate: rgb('#5f7068'), lead: rgb('#76818a'), shutter: rgb('#d3d2cc'), poster: rgb('#d9d5c8'), blue: rgb('#23386b'), yellow: rgb('#d9b32c'), white: [1, 1, 1], board: rgb('#c9ccca'), asphalt: [0.15, 0.15, 0.146],
};
const CO = { wall: FC.stone, reveal: FC.reveal, sill: FC.light, frame: FC.light };
const PLINTH = 449.05, ROW = 4.14;          // top of the grey plinth; height of the picture of the leaded glass (eight rows)

/** Piece of wall with openings: real holes near, panes lying on the wall far away. */
export function plane(ctx, F, s0, s1, y0, y1, ops = [], { jt = 1, col = FC.stone, reveal = FC.reveal } = {}) {
  const { B } = ctx;
  if (ctx.near) {
    wall(B, F, s0, s1, y0, y1, ops.map((o) => (o.tile ? { ...o, through: true } : o)), { ...CO, wall: col, reveal }, { jt }); B.jt = 0;
    for (const o of ops) if (o.tile) pane(B, F, o, -(o.depth ?? 0.25)); return;             // (a picture that repeats)
  }
  B.use('stone'); B.jt = jt; rect(B, F, s0, s1, y0, y1, 0, col); B.jt = 0;
  for (const o of ops) {
    const a = Math.max(s0, o.s0), b = Math.min(s1, o.s1), c = Math.max(y0, o.y0), d = Math.min(y1, o.y1); if (o.cut || b - a < 0.05 || d - c < 0.05) continue;
    if (o.through) { B.use('stone'); const A = o.arch ? archPts(o, 8).reverse().filter((p) => p[1] >= c) : [[b, d], [a, d]]; polyDir(B, [F.P(a, c, 0.03), F.P(b, c, 0.03), ...A.map((p) => F.P(p[0], p[1], 0.03))], FC.iron, F.N); continue; }
    pane(B, F, { ...o, s0: a, s1: b, y0: c, y1: d }, 0.03);
  }
}
/** Glass of an opening at depth d: its picture once, or every `tile` metres up. */
export function pane(B, F, o, d) {
  const prev = B.use(o.paneMat ?? 'glass'); B.jt = 0;
  for (let y = o.y0; y < o.y1 - 1e-3; y += o.tile ?? 1e9) { const top = o.tile ? y + o.tile : o.y1; if (o.pane) B.uvFn = paneUV(F, o.s0, o.s1, y, top, o.pane); rect(B, F, o.s0, o.s1, y, Math.min(top, o.y1), d, o.infillCol ?? FC.white); }
  B.uvFn = null; B.use(prev);
}
export const win = (s0, s1, y0, y1, o = {}) => ({ s0, s1, y0, y1, depth: 0.32, pane: 'casement', ...o });

/** Neighbouring pieces of a front that stand at different depths: [[s0, s1, d], …] from y0 to y1, with the narrow faces between them; `foot` = the plane under them (its ledges are closed). */
export function zones(ctx, F, list, y0, y1, { jt = 1, col = FC.stone, foot = null } = {}) {
  const { B } = ctx; B.use('stone');
  list.forEach(([s0, s1, d], i) => {
    B.jt = jt; rect(B, F, s0, s1, y0, y1, d, col); B.jt = 0;
    const nx = list[i + 1]; if (nx && Math.abs(nx[2] - d) > 1e-4) polyDir(B, [F.P(s1, y0, d), F.P(s1, y1, d), F.P(s1, y1, nx[2]), F.P(s1, y0, nx[2])], col, [F.t[0] * (d > nx[2] ? 1 : -1), 0, F.t[1] * (d > nx[2] ? 1 : -1)]);
    if (foot !== null && Math.abs(foot - d) > 1e-4) polyDir(B, [F.P(s0, y0, d), F.P(s1, y0, d), F.P(s1, y0, foot), F.P(s0, y0, foot)], FC.light, [0, foot > d ? 1 : -1, 0]);
  });
}
/** Straight moulding: profile [[out, y], …] from its foot on the wall up to its top on the wall. */
export function mould(ctx, F, s0, s1, prof, col = FC.light, { jt = 0, ends = true, uv = null } = {}) {
  const { B } = ctx; B.use('stone'); B.jt = jt;
  for (let k = 0; k + 1 < prof.length; k++) { const [d0, h0] = prof[k], [d1, h1] = prof[k + 1]; polyDir(B, [F.P(s0, h0, d0), F.P(s1, h0, d0), F.P(s1, h1, d1), F.P(s0, h1, d1)], col, [F.N[0] * (h1 - h0), -(d1 - d0), F.N[2] * (h1 - h0)]); }
  if (ends && ctx.near) for (const [s, q] of [[s0, -1], [s1, 1]]) for (let k = 1; k + 1 < prof.length; k++) polyDir(B, [F.P(s, prof[0][1], prof[0][0]), F.P(s, prof[k][1], prof[k][0]), F.P(s, prof[k + 1][1], prof[k + 1][0])], col, [F.t[0] * q, 0, F.t[1] * q]);
  B.jt = 0; void uv;
}
/** Cushions of stone in a row: lying ones up a strip (dir 'y': beads), upright ones along a frieze (dir 's': leaves), each `step` metres. */
export function cushions(ctx, F, s0, s1, y0, y1, dir, step, out, d, col) {
  const { B } = ctx, up = dir === 'y', L = up ? y1 - y0 : s1 - s0, n = Math.max(1, Math.round(L / step)), m = L / n; B.use('stone'); B.jt = 0;
  for (let k = 0; k < n; k++) {
    const [a, b, c, e] = up ? [s0, s1, y0 + (k + 0.08) * m, y0 + (k + 0.9) * m] : [s0 + (k + 0.08) * m, s0 + (k + 0.92) * m, y0, y1], i = up ? Math.min(0.05, (b - a) * 0.22) : (b - a) * 0.3, lo = up ? (e - c) * 0.42 : (e - c) * 0.45, hi = up ? (e - c) * 0.16 : (e - c) * 0.14;
    const P = (q, y, r) => F.P(q, y, d + r), A = [P(a, c, 0), P(b, c, 0), P(b, e, 0), P(a, e, 0)], T = [P(a + i, c + lo, out), P(b - i, c + lo, out), P(b - i, e - hi, out), P(a + i, e - hi, out)], N = F.N, t = [F.t[0], 0, F.t[1]];
    polyDir(B, T, col, N); polyDir(B, [A[0], A[1], T[1], T[0]], col, [N[0], -1, N[2]]); polyDir(B, [A[3], A[2], T[2], T[3]], col, [N[0], 1, N[2]]); polyDir(B, [A[0], A[3], T[3], T[0]], col, [N[0] - t[0], 0, N[2] - t[2]]); polyDir(B, [A[1], A[2], T[2], T[1]], col, [N[0] + t[0], 0, N[2] + t[2]]);
  }
}
/** Carved strip on the wall: 'beads' one over the other, 'pearls' = rows of three between thin rolls, 'garland' = leaves and buds, 'leaves' along a frieze, 'flutes' upright. */
export function strip(ctx, F, s0, s1, y0, y1, style, { d = 0, out = 0.045, col = FC.light } = {}) {
  const { B } = ctx, r = style === 'leaves' ? 0.02 : 0.012, h = y1 - y0;
  if (style === 'garland') { const n = Math.max(8, Math.round(h / 0.047)); relief(ctx, F, s0, s1, y0, y1, 8, n, (x, q) => { const t = (((q + 1) / 2) * h) / 0.235, k = t - Math.floor(t); return 0.015 + out * Math.max(bump(x, k, -0.45, 0.38, 0.5, 0.42), bump(x, k, 0.45, 0.38, 0.5, 0.42), 1.15 * bump(x, k, 0, 0.86, 0.34, 0.2), 1.15 * bump(x, k, 0, -0.14, 0.34, 0.2)); }, { d, col }); return; }
  B.use('stone'); B.jt = 0; fbox(B, F, s0, s1, y0, y1, d, d + r, FC.hollow, 'flrdu');
  if (style === 'beads') cushions(ctx, F, s0 + 0.015, s1 - 0.015, y0, y1, 'y', 0.205, out, d + r, col);
  else if (style === 'pearls') { const n = Math.max(1, Math.round(h / 0.325)), m = h / n, c = (s0 + s1) / 2, bar = (y, t) => fbox(B, F, s0 + 0.015, s1 - 0.015, y, y + t, d + r, d + r + out, col, 'fdu'); for (let k = 0; k < n; k++) { const y = y0 + k * m; bar(y + 0.03, 0.022); bar(y + 0.115, 0.022); bar(y + 0.2, 0.09); for (const x of [-0.085, 0, 0.085]) fbox(B, F, c + x - 0.026, c + x + 0.026, y + 0.058, y + 0.108, d + r, d + r + out, col, 'flrdu'); } }
  else if (style === 'leaves') { cushions(ctx, F, s0, s1, y0 + 0.03, y1 - 0.06, 's', 0.14, out, d + r, col); fbox(B, F, s0, s1, y1 - 0.045, y1, d, d + r + 0.05, col, 'flrd'); fbox(B, F, s0, s1, y0 - 0.02, y0 + 0.02, d, d + r + 0.03, col, 'flrdu'); }
  else { const n = Math.max(2, Math.round((s1 - s0) / 0.13)), w = (s1 - s0) / n; for (let k = 0; k < n; k++) fbox(B, F, s0 + k * w + 0.02, s0 + (k + 1) * w - 0.02, y0 + 0.05, y1 - 0.05, d + r, d + r + out, col, 'flru'); }
}
/** Letters cut into a panel, drawn as strokes in the tone of their shadow: capitals `h` high in the middle of s, only those of a Roman number. */
function numerals(ctx, F, text, s, y, h, d, col = FC.deep) {
  if (!ctx.near) return; const { B } = ctx, W = { M: 0.95, D: 0.72, C: 0.72, X: 0.78, V: 0.78, I: 0.24 }, t = 0.13, gap = 0.2, arc = (c, r, a0, a1) => Array.from({ length: 7 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / 6; return [c + r * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]; });
  const L = { M: [[[0, 0], [0.08, 1], [0.475, 0.15], [0.87, 1], [0.95, 0]]], D: [[[0.06, 0], [0.06, 1]], arc(0.08, 0.58, Math.PI / 2, -Math.PI / 2)], C: [arc(0.44, 0.38, 0.75, 2 * Math.PI - 0.75)], X: [[[0, 0], [0.78, 1]], [[0, 1], [0.78, 0]]], V: [[[0, 1], [0.39, 0], [0.78, 1]]], I: [[[0.12, 0], [0.12, 1]]] };
  let x = s * F.t[0] + ([...text].reduce((q, c) => q + W[c] + gap, -gap) / 2) * h, dir = -1; if (F.t[0] * F.n[1] > 0) { x = s - ([...text].reduce((q, c) => q + W[c] + gap, -gap) / 2) * h; dir = 1; }                                    // (read from outside)
  B.use('stone'); B.jt = 0; for (const c of text) { for (const q of L[c]) for (let k = 0; k + 1 < q.length; k++) { const [a, b] = [q[k], q[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(-(b[1] - a[1]) / l) * (t / 2), ((b[0] - a[0]) / l) * (t / 2)]; polyDir(B, [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]].map(([p, o]) => F.P(x + dir * p * h, y + o * h, d)), col, F.N); } x += dir * (W[c] + gap) * h; }
}
/** A piece of wall that stands out by h(s, y) metres: grid of m × n with soft shading (s, y from -1 to 1 over the piece). */
export function relief(ctx, F, s0, s1, y0, y1, m, n, h, { d = 0, col = FC.stone } = {}) {
  const { B } = ctx; if (!ctx.near) return; B.use('stone'); B.jt = 0; B.p.grow((m + 1) * (n + 1), m * n * 6);
  const P = B.p, base = P.n, ws = (s1 - s0) / 2, wy = (y1 - y0) / 2, Z = new Float32Array((m + 1) * (n + 1)); for (let j = 1; j < n; j++) for (let i = 1; i < m; i++) Z[j * (m + 1) + i] = h(-1 + (2 * i) / m, -1 + (2 * j) / n);
  const H = (i, j) => (i <= 0 || j <= 0 || i >= m || j >= n ? 0 : Z[j * (m + 1) + i]), ri = Math.max(1, Math.round((0.09 * m) / (2 * ws))), rj = Math.max(1, Math.round((0.09 * n) / (2 * wy))), up = Math.sign(F.t[0] * F.n[1] - F.t[1] * F.n[0]) || 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
    const s = s0 + ((s1 - s0) * i) / m, y = y0 + ((y1 - y0) * j) / n, dx = (H(i + 1, j) - H(i - 1, j)) / ((4 * ws) / m), dy = (H(i, j + 1) - H(i, j - 1)) / ((4 * wy) / n), l = Math.hypot(1, dx, dy);
    let low = 0; for (const [a, b] of [[ri, 0], [-ri, 0], [0, rj], [0, -rj], [ri, rj], [-ri, -rj], [ri, -rj], [-ri, rj]]) low += H(i + a, j + b); low = low / 8 - H(i, j); const k = low > 0 ? 1 - Math.min(0.5, low * 14) : 1 + Math.min(0.1, -low * 3);
    B.v(F.P(s, y, d + 0.004 + H(i, j)), [(F.N[0] - F.t[0] * dx) / l, -dy / l, (F.N[2] - F.t[1] * dx) / l], [col[0] * k, col[1] * k, col[2] * k], [s, y]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = base + j * (m + 1) + i, b = a + 1, c = b + m + 1, e = a + m + 1; for (const x of up > 0 ? [a, b, c, a, c, e] : [a, e, c, a, c, b]) P.idx[P.ni++] = x; }
}
/** Front half of a turned post on the wall: rows [r, y]. */
export function turned(ctx, F, s, rows, { n = 8, d = 0, col = FC.light, flat = 1 } = {}) {
  const { B } = ctx; B.use('stone'); B.jt = 0;
  const P = (r, y, k) => { const a = Math.PI * (k / n); return F.P(s - r * Math.cos(a), y, d + r * flat * Math.sin(a)); };
  for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < n; k++) {
    const [r, y] = rows[j], [q, z] = rows[j + 1], a = Math.PI * ((k + 0.5) / n), o = [-Math.cos(a) * F.t[0] + Math.sin(a) * F.N[0], (r - q) / Math.max(0.02, z - y), -Math.cos(a) * F.t[1] + Math.sin(a) * F.N[2]];
    const pts = [P(r, y, k), P(r, y, k + 1), P(q, z, k + 1), P(q, z, k)]; if (r < 1e-4) pts.splice(1, 1); else if (q < 1e-4) pts.splice(2, 1); polyDir(B, pts, col, o);
  }
}
export const bump = (x, y, cx, cy, rx, ry) => { const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; return q < 1 ? Math.sqrt(1 - q) : 0; };
/** Rain pipe: from point to point. */
export function pipe(ctx, pts, w = 0.12) { if (!ctx.near) return; const { B } = ctx; B.use('metal'); B.jt = 2; for (let k = 0; k + 1 < pts.length; k++) B.beam(pts[k], pts[k + 1], w, w, FC.pipe, [0.01, 1, 0.02], true); B.jt = 0; }

/** Arched way through a wall: ring of arch stones on its face, then the two sides and the vault from depth a to b (negative = in). from = depth at which the left and right side begin (null: open, on a round pier). */
function archway(ctx, F, o, a, b, { ring = 0.85, from = [a, a], jt = 1 } = {}) {
  const { B, near } = ctx, n = near ? 18 : 8, A = archPts(o, n), cs = (o.s0 + o.s1) / 2, w = (o.s1 - o.s0) / 2, R = (w * w + o.arch * o.arch) / (2 * o.arch), cy = o.y1 - R, spring = o.y1 - o.arch;
  B.use('stone'); let l = 0;
  for (let k = 0; k < n; k++) {
    const [p, q] = [A[k], A[k + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (near && ring) {
      const out = ([s, y]) => { const x = s - cs, z = y - cy, r = Math.hypot(x, z); return [s + (x / r) * ring, y + (z / r) * ring]; }, [pe, qe] = [out(p), out(q)], l0 = l;
      B.jt = 4; polyDir(B, [F.P(...p, 0.02), F.P(...q, 0.02), F.P(...qe, 0.02), F.P(...pe, 0.02)], FC.stone, F.N, [[0, l0], [0, l0 + L], [ring, l0 + L], [ring, l0]]); B.jt = 0;
      polyDir(B, [F.P(...p, 0.02), F.P(...q, 0.02), F.P(...q, 0), F.P(...p, 0)], FC.stone, [0, -1, 0]);
    }
    B.jt = near ? 4 : 0; polyDir(B, [F.P(...p, a), F.P(...q, a), F.P(...q, b), F.P(...p, b)], FC.reveal, [F.t[0] * (cs - p[0]) * 0.5, -1, F.t[1] * (cs - p[0]) * 0.5], [[a, l], [a, l + L], [b, l + L], [b, l]]); l += L;
  }
  B.jt = jt; for (const [s, q, d] of [[o.s0, 1, from[0]], [o.s1, -1, from[1]]]) if (d !== null) polyDir(B, [F.P(s, o.y0, d), F.P(s, spring, d), F.P(s, spring, b), F.P(s, o.y0, b)], FC.reveal, [F.t[0] * q, 0, F.t[1] * q]);
  B.jt = 0; return A;
}
/** The arch-shaped back wall of a porch at depth d, with openings that are left free ([s0, s1, top]). */
function backWall(ctx, F, o, d, holes = [], { jt = 1, col = FC.stone } = {}) {
  const { B } = ctx, spring = o.y1 - o.arch, top = Math.max(o.y0, ...holes.map((h) => h[2])), A = archPts(o, ctx.near ? 18 : 8), Fd = makeFace(F.ox + F.n[0] * d, F.oz + F.n[1] * d, F.t[0], F.t[1], F.n[0], F.n[1]);
  wall(B, Fd, o.s0, o.s1, o.y0, Math.max(top, spring), holes.map(([a, b, y]) => ({ s0: a, s1: b, y0: o.y0, y1: y, cut: true })), { ...CO, wall: col }, { jt });
  B.use('stone'); B.jt = jt; const above = A.filter((p) => p[1] > Math.max(top, spring) + 1e-3), y = Math.max(top, spring), cs = (o.s0 + o.s1) / 2, R = ((o.s1 - o.s0) ** 2 / 4 + o.arch ** 2) / (2 * o.arch), half = Math.sqrt(Math.max(0, R * R - (y - o.y1 + R) ** 2));
  polyDir(B, [[cs - half, y], ...above, [cs + half, y]].map((p) => Fd.P(p[0], p[1], 0)), col, F.N); B.jt = 0; return Fd;
}

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ wings

const FRAME = [[4.35, 454.4, 0.1], [4.1, 454.2, 0.1], [3.95, 454.0, 0.12]];
/** Four windows over a shopfront, in a frame that steps back three times. */
function mezzanine(ctx, F, c, y0) {
  let d = 0;
  FRAME.forEach(([w, y1, t], i) => { const q = FRAME[i + 1], Fi = makeFace(F.ox - F.n[0] * (d + t), F.oz - F.n[1] * (d + t), F.t[0], F.t[1], F.n[0], F.n[1]); d += t;
    plane(ctx, Fi, c - w, c + w, y0, y1, q ? [{ s0: c - q[0], s1: c + q[0], y0: y0 - 1, y1: q[1], depth: q[2], through: true, noBottom: true }] : [-3.2, -1.07, 1.07, 3.2].map((k) => win(c + k - 0.69, c + k + 0.69, 452.5, 453.6, { depth: 0.2, sill: false })), { col: FC.stone }); });
}
/** Wooden shopfront: window, double doors, window, small panes over a beam; the ways that go in stay open. */
function shopfront(ctx, F, c, w, y0, y1, open = []) {
  const { B, near } = ctx, free = (a, b) => !open.some(([p, q]) => a < q - 0.05 && b > p + 0.05), t = y1 - 0.82, bays = [[-w, -1.55], [-1.55, 1.55], [1.55, w]];
  for (const [a, b] of bays) {
    if (open.length) { const n = Math.max(1, Math.round((b - a) / 0.5)); for (let k = 0; k < n; k++) { const p = c + a + ((b - a) * k) / n, q = c + a + ((b - a) * (k + 1)) / n; if (free(p, q)) pane(B, F, { s0: p, s1: q, y0, y1, pane: 'shop' }, 0); else pane(B, F, { s0: p, s1: q, y0: t, y1, pane: 'latticeTop' }, 0); } } else pane(B, F, { s0: c + a, s1: c + b, y0, y1, pane: 'shop' }, 0);
  }
  if (!near) return;
  B.use('metal'); B.jt = 2; const f = (a, b, p, q, d = 0.09) => { if (p > t - 0.05 || free(a, b)) fbox(B, F, a, b, p, q, 0, d, FC.door, 'flrdu'); };
  for (const s of [-w, w - 0.16, -1.63, 1.47]) f(c + s, c + s + 0.16, y0 - 0.3, y1, 0.12);
  f(c - w, c + w, t - 0.08, t + 0.1, 0.14); f(c - w, c + w, y1 - 0.12, y1, 0.12);
  const name = { 64.2: 'pharmacy', 77.5: 'cafe', 137.15: 'flowers', 150.8: 'cafe', 164.4: 'bakery' }[c]; if (name) { f(c - 1.18, c + 1.18, t + 0.14, t + 0.56, 0.2); const at = [c - 1.14, c + 1.14, t + 0.17, t + 0.53, 0.205, name]; if (name in LIT) lit(B, F, ...at, [0.24, 0.25, 0.24]); else picture(B, F, ...at); B.use('metal'); B.jt = 2; }
  for (const s of [-2.95, 2.87]) f(c + s, c + s + 0.08, y0 - 0.3, y1);
  for (const [a, b] of [[-w + 0.16, -1.63], [1.63, w - 0.16]]) f(c + a, c + b, y0 - 0.3, y0 + 0.5, 0.07);
  for (const s of [-1.47, 0.03]) { f(c + s, c + s + 1.44, y0 - 0.3, y0 + 0.75, 0.06); for (const q of [0, 1.33]) f(c + s + q, c + s + q + 0.11, y0 + 0.75, t - 0.08, 0.06); }
}
/** Round boss on a wall: eight-sided, from radius r at depth d0 to half of it at d1. */
export function knob(B, F, s, y, r, d0, d1, col) {
  const P = (q, d, k) => F.P(s + q * Math.cos((Math.PI * k) / 4), y + q * Math.sin((Math.PI * k) / 4), d); polyDir(B, Array.from({ length: 8 }, (_, k) => P(r * 0.55, d1, k)), col, F.N);
  for (let k = 0; k < 8; k++) { const t = (Math.PI * (k + 0.5)) / 4; polyDir(B, [P(r, d0, k), P(r, d0, k + 1), P(r * 0.55, d1, k + 1), P(r * 0.55, d1, k)], col, [F.N[0] * 0.6 + F.t[0] * Math.cos(t), Math.sin(t), F.N[2] * 0.6 + F.t[1] * Math.cos(t)]); }
}
/** Cast plate for the end of a rod: frame, a boss in every corner and a big one in the middle. */
export function ironPlate(B, F, s, y, w, h, d0) {
  B.use('metal'); B.jt = 2; const c = FC.plate.map((x) => x * 1.25); fbox(B, F, s - w, s + w, y - h, y + h, d0, d0 + 0.06, FC.plate.map((x) => x * 0.72), 'flrdu');
  for (const [a, b, e, f] of [[-w, w, h - 0.05, h], [-w, w, -h, 0.05 - h], [-w, 0.05 - w, 0.05 - h, h - 0.05], [w - 0.05, w, 0.05 - h, h - 0.05]]) fbox(B, F, s + a, s + b, y + e, y + f, d0 + 0.06, d0 + 0.09, c, 'flrdu');
  for (const i of [-1, 1]) for (const j of [-1, 1]) knob(B, F, s + i * (w - 0.13), y + j * (h - 0.13), 0.075, d0 + 0.06, d0 + 0.1, c); knob(B, F, s, y, Math.min(w, h) * 0.62, d0 + 0.06, d0 + 0.2, c); knob(B, F, s, y, 0.08, d0 + 0.2, d0 + 0.3, c);
}
/** Iron plate on the wall and the rod that holds the glass roof; `at` = [v, y] of its other end. */
export function tieRod(ctx, F, s, y, [d1, y1], d0 = 0) {
  if (!ctx.near) return; const { B } = ctx; ironPlate(B, F, s, y, 0.28, 0.33, d0);
  B.beam(F.P(s, y, d0 + 0.2), F.P(s, y1, d1), 0.07, 0.07, FC.plate, [0.01, 1, 0], true); B.jt = 0;
}

/** The way through the western wing (hall-w.js) is open from pier to pier; a dark blue board runs across it: straight on to platforms 70 and 1, down the stair on the right to the others. A pharmacy's cross beside it. From afar: a lit hall. */
function wayThrough({ B, near, G }) {
  const { u: [a, b], top, board: [y0, y1] } = HALL_W.bay, n = 3, w = (b - a) / n; if (!near) { for (let k = 0; k < n; k++) pane(B, faceNorth(WALLS.wing.n - 0.04), { s0: a + k * w, s1: a + (k + 1) * w, y0: G, y1: top, pane: 'door' }, 0); return; }
  const F = faceNorth(WALLS.wing.n + 0.16), h = (y1 - y0 - 0.04) / 2, blue = rgb(BLUE); B.use('metal'); B.jt = 2; fbox(B, F, a, b, y0, y1, -0.14, 0, blue, 'fbdu'); fbox(B, F, a, b, y1, top, -0.12, -0.06, FC.door, 'fb');
  for (const [u, half, key] of [[b - 0.32 - h * 1.83, h * 1.83, 'up70'], [b - 0.52 - h * 4.66, h, 'n1'], [a + 0.3 + h * 2.12, h * 2.12, 'down9']]) picture(B, F, u - half, u + half, y0 + 0.02, y1 - 0.02, 0.004, key);
  { const u = b + 0.76, v0 = WALLS.wing.n - 0.72, v1 = WALLS.wing.n - 0.1, y = 449.98, e = [0.32, 0.34, 0.32]; B.use('metal'); B.jt = 2; fbox(B, faceEast(u + 0.05), v0, v1, y, y + 0.62, -0.1, 0, FC.light, 'fblrdu'); for (const z of [y + 0.12, y + 0.5]) B.beam([u, z, v1], [u, z, WALLS.wing.n], 0.03, 0.03, FC.door, [0, 1, 0.01]); B.jt = 0; for (const f of [faceEast(u + 0.05), faceWest(u - 0.05)]) lit(B, f, v0 + 0.02, v1 - 0.02, y + 0.02, y + 0.6, 0.003, 'cross', e); }
}

function wingNorth(ctx, a, b) {
  const { B, G, near } = ctx, W = WALLS.wing, F = faceNorth(W.n), base = G - 1.2, top = 458.52, P = PAIRS.north.filter((c) => c > a && c < b), S = SHOPS.filter((c) => c > a && c < b), under = ctx.mouths.north;
  plane(ctx, F, a, b, 456.4, top, P.flatMap((c) => [-1, 1].map((k) => win(c + k * 0.78 - 0.575, c + k * 0.78 + 0.575, 456.7, 458.05, { depth: 0.34, sill: near }))));
  mould(ctx, F, a, b, [[0, 455.55], [0.03, 455.62], [0.05, 455.85], [0.11, 456.02], [0.14, 456.12], [0.14, 456.2], [0.18, 456.22], [0.18, 456.35], [0.08, 456.41], [0, 456.42]], FC.light, { ends: false });
  const small = b < 50 && a > 40 ? [win(42.4, 43.15, 453.05, 454.55), win(43.75, 44.5, 453.05, 454.55)] : [];
  plane(ctx, F, a, b, 451.5, 455.56, [...S.map((c) => ({ s0: c - FRAME[0][0], s1: c + FRAME[0][0], y0: 450, y1: FRAME[0][1], depth: FRAME[0][2], through: true, noBottom: true })), ...small]);
  for (const c of S) mezzanine(ctx, F, c, 451.4);
  // ground floor
  const ops = S.map((c) => ({ s0: c - 4.3, s1: c + 4.3, y0: G - 0.6, y1: 451, depth: 0.42, through: true, noBottom: true }));
  if (near) { wall(B, F, a, b, PLINTH, 451.5, ops, CO, { jt: 1 }); const Fp = faceNorth(W.n - 0.05); wall(B, Fp, a, b, base, PLINTH, ops.map((o) => ({ ...o, cut: true })), { ...CO, wall: FC.plinth }, { jt: 3 }); B.jt = 0;
    const cuts = [a, ...ops.flatMap((o) => [o.s0, o.s1]), b]; for (let k = 0; k < cuts.length; k += 2) if (cuts[k + 1] - cuts[k] > 0.05) { B.use('stone'); fbox(B, F, cuts[k], cuts[k + 1], base, PLINTH, 0, 0.05, FC.plinth, 'ulr'); } }
  else { plane(ctx, F, a, b, PLINTH, 451.5); plane(ctx, F, a, b, base, PLINTH, [], { col: FC.plinth, jt: 0 }); }
  for (const c of S) {
    if (c === HALL_W.bay.mid) wayThrough(ctx); else shopfront(ctx, faceNorth(W.n + (near ? 0.42 : -0.04)), c, 4.3, G, 451, under);
    if (near) for (const k of [-1, 1]) strip(ctx, F, c + k * 4.62 - 0.26, c + k * 4.62 + 0.26, PLINTH + 0.02, 450.98, 'flutes', { out: 0.03, col: FC.stone });
  }
  if (!near) return;
  const near2 = (c) => P.some((q) => Math.abs(q - c) < 1.7);
  for (const c of P) for (const k of [-1, 1]) { const s = c + k * 1.5; if (s < a + 0.15 || s > b - 0.15) continue; if (near2(s + k * 0.3)) { if (P.some((q) => q !== c && Math.abs(q - s) < 1.45)) continue; } strip(ctx, F, s - 0.1, s + 0.1, 456.42, 458.3, 'beads'); fbox(B, F, s - 0.14, s + 0.14, 458.3, 458.5, 0, 0.1, FC.light, 'flrdu'); }
}

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ tall windows

/** Openings of the hall's ten windows on the front with axis m: tall ones, over those named in `over` ([from, to] beside the axis) small ones in pairs; → [openings, [[from, to], …] of the pairs]. */
export function tenWindows({ near }, m, over = HALF) {
  const high = over.map(([a, b]) => [m + a, m + b]), up = high.flatMap(([a, b]) => (near ? [win(a, b, 465.8, 468.1, { through: true, depth: 0.32 })] : [win(a, (a + b) / 2 - 0.12, 465.8, 468.1, { pane: 'latticeTop' }), win((a + b) / 2 + 0.12, b, 465.8, 468.1, { pane: 'latticeTop' })]));
  return [[...HALF.map(([a, b]) => win(m + a, m + b, 459, over.some(([p]) => p === a) ? 465.18 : 464.98, { pane: 'lattice', tile: 2.07, depth: 0.32 })), ...up], high];
}
/** Glass of the small windows, the round post in the middle of each pair, the course under it. */
export function pairsOver({ B }, F, high) {
  for (const [a, b] of high) { const c = (a + b) / 2, o = F.P(c, 0, -0.16), t = F.n[1] < 0 ? Math.PI : 0; for (const [p, q] of [[a, c], [c, b]]) pane(B, F, { s0: p, s1: q, y0: 465.8, y1: 468.1, pane: 'latticeTop' }, -0.32); B.use('stone'); B.jt = 0; B.cyl(o[0], o[2], 0.125, 465.8, 468.1, FC.light, { a0: t, a1: t + Math.PI, seg: 8 }); fbox(B, F, a, b, 465.62, 465.8, 0, 0.06, FC.light, 'fdu'); }
}
/** Field of tall windows: wall between them set back, piers before it with an angular shaft in the middle and beads along their edges.
 *  W = [[from, to], …] over the axis; rows = [{ y0, y1, … }] of openings one above the other; piers go from y0 to y1; beads = [y0, y1]. */
export function field(ctx, F, c, W, y0, y1, ops, { d = 0.1, beads = null, shaft = 0.1, edges, cap = y1 } = {}) {
  const { B, near } = ctx;
  plane(ctx, F, c + edges[0], c + edges[1], y0, y1, ops);
  const cuts = [edges[0], ...W.flat(), edges[1]];
  for (let k = 0; k < cuts.length; k += 2) {
    const a = c + cuts[k], b = c + cuts[k + 1], first = k === 0, last = k + 2 === cuts.length; if (b - a < 0.05) continue;
    B.use('stone'); B.jt = near ? 1 : 0; rect(B, F, a, b, y0, y1, d, FC.stone); B.jt = 0;
    if (near) fbox(B, F, a, b, y0, y1, 0, d, FC.stone, first ? 'r' : last ? 'l' : 'lr');
    if (near && !first && !last && shaft) { const m = (a + b) / 2, w = Math.min(0.2, (b - a) / 2 - 0.13), q = w * 0.5; for (const [p, r, dp, dr] of [[m - w, m - q, d, d + shaft], [m - q, m + q, d + shaft, d + shaft], [m + q, m + w, d + shaft, d]]) { B.jt = 1; polyDir(B, [F.P(p, y0, dp), F.P(r, y0, dr), F.P(r, cap - 0.18, dr), F.P(p, cap - 0.18, dp)], FC.light, F.N); } B.jt = 0; const foot = [[m - w, d], [m - q, d + shaft], [m + q, d + shaft], [m + w, d]].map(([s, o]) => F.P(s, cap - 0.18, o)); for (let i = 0; i < 3; i++) polyDir(B, [F.P(m, cap, d), foot[i], foot[i + 1]], FC.light, [F.N[0], 1, F.N[2]]); }
    if (near && beads) for (const [on, s, q] of [[!first, a, 1], [!last, b, -1]]) if (on) { strip(ctx, F, Math.min(s, s + q * 0.13), Math.max(s, s + q * 0.13), beads[0], beads[1], 'beads', { d, out: 0.03 }); fbox(B, F, Math.min(s, s + q * 0.13), Math.max(s, s + q * 0.13), beads[0] - 0.07, beads[0], d, d + 0.07, FC.light, 'flrdu'); }
  }
}
const dentils = (ctx, F, s0, s1, y0, y1, d = 0) => { if (!ctx.near) return; const { B } = ctx, n = Math.round((s1 - s0) / 0.175); B.use('stone'); B.jt = 0; rect(B, F, s0, s1, y0, y1, d + 0.004, FC.deep); for (let k = 0; k < n; k++) { const s = s0 + ((s1 - s0) * (k + 0.5)) / n; fbox(B, F, s - 0.055, s + 0.055, y0, y1, d, d + 0.08, FC.light, 'flrd'); } mould(ctx, F, s0, s1, [[d, y1], [d + 0.12, y1 + 0.02], [d + 0.12, y1 + 0.08], [d, y1 + 0.1]]); };

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ the hall

const HW = [[8.07, 9.29], [6.22, 7.47], [4.16, 5.43], [2.31, 3.59], [0.35, 1.6]];
export const HALF = [...HW.map(([a, b]) => [-b, -a]), ...HW.slice().reverse()];
/** Depths of the northern front beside the window field: [from the axis, to, plane]. */
const STEPS = [[10, 10.55, -4.95], [10.55, 11, -5.08], [11, 11.35, -5.2], [11.35, 14.45, -5.33], [14.45, 14.75, -5.24], [14.75, 16, -5.15]];
const mirror = (list, c, v0, u0, u1) => [...list.slice().reverse().map(([a, b, v]) => [c - b, c - a, v0 - v]), [c - list[0][0], c + list[0][0], 0], ...list.map(([a, b, v]) => [c + a, c + b, v0 - v])].map(([a, b, d], i, l) => [i ? a : u0, i === l.length - 1 ? u1 : b, d]);
/** Closed path of the hollow moulding under the eaves of the hall and of pavilion c. */
export const PATHS = (() => {
  const H = WALLS.hall, C = WALLS.c, m = H.mid, k = C.mid, step = (c, s) => s.map(([a, v]) => [c + a, v]);
  return {
    hall: [[H.w, -5.15], ...step(m, [[-14.6, -5.15], [-14.6, -5.33], [-11.35, -5.33], [-11.35, -5.05], [-10.3, -5.05], [-10.3, -4.82], [10.3, -4.82], [10.3, -5.05], [11.35, -5.05], [11.35, -5.33], [14.6, -5.33], [14.6, -5.15]]), [H.e, -5.15], [H.e, H.s], [117, H.s], [117, 21.2], [97, 21.2], [97, H.s], [H.w, H.s]],
    c: [[C.w, C.n], ...step(k, [[-8.5, C.n], [-8.5, -3.2], [-6.0, -3.2], [-6.0, -3.0], [-5.2, -3.0], [-5.2, -2.85], [5.2, -2.85], [5.2, -3.0], [6.0, -3.0], [6.0, -3.2], [8.5, -3.2], [8.5, C.n]]), [C.e, C.n], [C.e, C.s], [C.w, C.s]],
  };
})();

/** Carved fields beside the windows of the hall: arms between two stout posts, and five niches one under the other. */
function hallRelief(ctx, F, c) {
  const { B, near } = ctx; if (!near) { B.use('stone'); fbox(B, F, c - 1.3, c + 1.3, 457.9, 468.7, 0, 0.05, FC.light, 'flrdu'); return; }
  for (const k of [-1, 1]) {
    const s = c + k * 1.12, post = [[0.2, 466.12], [0.3, 466.2], [0.31, 466.42], [0.25, 466.5]]; for (let j = 0; j < 7; j++) { const y = 466.52 + j * 0.29; post.push([0.24, y], [0.31 - 0.004 * j, y + 0.07], [0.32 - 0.004 * j, y + 0.17], [0.25, y + 0.25]); } post.push([0.3, 468.56], [0.26, 468.68], [0.0, 468.7]); turned(ctx, F, s, post, { flat: 0.7 });
    for (let j = 0; j < 5; j++) { const y = 464.05 - j * 1.53; strip(ctx, F, s - 0.14, s + 0.14, y - 0.1, y + 0.95, 'beads', { out: 0.09 }); fbox(B, F, s - 0.2, s + 0.2, y + 0.98, y + 1.2, 0, 0.06, FC.light, 'flrdu'); }
    relief(ctx, F, s - 0.32, s + 0.32, 465.45, 466.12, 12, 12, (x, y) => 0.18 * bump(x, y, 0, 0.1, 0.9, 0.85) - 0.07 * bump(x, y, 0, 0.1, 0.4, 0.4));
  }
  relief(ctx, F, c - 0.8, c + 0.8, 466.25, 468.45, 20, 26, (x, y) => { const q = Math.hypot(x / 0.55, (y + 0.02) / 0.52), e = Math.max(Math.abs(x), Math.abs(y)); return 0.03 + (e > 0.86 ? 0.05 : 0) + (q < 1 ? 0.05 + 0.05 * Math.sqrt(1 - q * q) + 0.02 * Math.cos(x * 16) : 0) + 0.05 * Math.exp(-(((q - 1.08) / 0.1) ** 2)); });
  relief(ctx, F, c - 0.85, c + 0.85, 468.42, 468.82, 22, 8, (x, y) => 0.12 * Math.max(bump(x, y, 0, 0, 0.2, 0.95), bump(x, y, -0.42, -0.1, 0.2, 0.7), bump(x, y, 0.42, -0.1, 0.2, 0.7), bump(x, y, -0.8, -0.2, 0.17, 0.6), bump(x, y, 0.8, -0.2, 0.17, 0.6)));
  relief(ctx, F, c - 0.85, c + 0.85, 465.75, 466.22, 22, 10, (x, y) => 0.13 * Math.max(bump(x, y, 0, 0, 0.22, 0.95), bump(x, y, -0.45, 0, 0.2, 0.8), bump(x, y, 0.45, 0, 0.2, 0.8)) + 0.03);
  B.use('stone'); fbox(B, F, c - 1.5, c + 1.5, 465.28, 465.46, 0, 0.12, FC.light, 'flrdu');
  for (let j = 0; j < 5; j++) {
    const y = 464.05 - j * 1.53;
    relief(ctx, F, c - 0.68, c + 0.68, y - 0.05, y + 0.98, 26, 20, (x, z) => {
      const a = Math.abs(x), post = a > 0.72 ? 0.09 * Math.sqrt(Math.max(0, 1 - ((a - 0.86) / 0.14) ** 2)) * (0.72 + 0.28 * Math.abs(Math.sin(z * 11))) : 0;
      const top = z > 0.45 ? 0.13 * Math.max(...[-0.72, -0.36, 0, 0.36, 0.72].map((q) => bump(x, z, q, 0.7 + 0.08 * (1 - q * q), 0.21, 0.24))) : 0, fringe = z < -0.62 ? 0.06 * Math.abs(Math.sin(x * 11)) * Math.min(1, (z + 1) * 6) : 0;
      return 0.02 + Math.max(post, top, fringe, 0.12 * bump(x, z, 0, 0.12, 0.2, 0.32), 0.09 * bump(x, z, -0.34, -0.05, 0.2, 0.42), 0.09 * bump(x, z, 0.34, -0.05, 0.2, 0.42), 0.07 * bump(x, z, 0, -0.38, 0.3, 0.26));
    });
    mould(ctx, F, c - 0.9, c + 0.9, [[0, y - 0.18], [0.05, y - 0.15], [0.05, y - 0.08], [0, y - 0.05]]);
  }
}

/** Console under a beam of the glass roof: three stages that widen upwards, carved. */
function corbel(ctx, F, s) {
  const { B } = ctx; if (!ctx.near) return; B.use('stone'); B.jt = 0; const col = FC.light;
  for (const [w, y0, d] of [[1.1, 453.66, 0.1], [0.6, 453.64, 0.32], [0.37, 453.62, 0.64]]) fbox(B, F, s - w, s + w, y0, 454.012, 0, d, col, 'flrdu');
  // the carved block under them: bevelled, narrower towards its foot
  const row = (y, w, v, d, e) => [[-v, 0], [-v, e], [-w, d], [w, d], [v, e], [v, 0]].map(([x, o]) => F.P(s + x, y, o)), A = [row(452.82, 0.2, 0.24, 0.3, 0.16), row(453.12, 0.27, 0.39, 0.5, 0.26), row(453.64, 0.28, 0.4, 0.54, 0.3)];
  for (let j = 0; j < 2; j++) for (let k = 0; k < 5; k++) { const m = [-1, -0.7, 0, 0.7, 1][k], o = [F.N[0] * (1 - Math.abs(m) * 0.6) + F.t[0] * m, j ? 0 : -0.5, F.N[2] * (1 - Math.abs(m) * 0.6) + F.t[1] * m]; polyDir(B, [A[j][k], A[j][k + 1], A[j + 1][k + 1], A[j + 1][k]], col, o); }
  polyDir(B, A[0], col, [0, -1, 0]); fbox(B, F, s - 0.25, s + 0.25, 452.7, 452.82, 0, 0.4, col, 'flrdu');
  for (const x of [-0.17, -0.055, 0.055, 0.17]) fbox(B, F, s + x - 0.042, s + x + 0.042, 453.1, 453.44, 0.5, 0.56, col, 'flrdu');
  for (const [x, y, r] of [[-0.2, 453.54, 0.1], [0, 453.52, 0.12], [0.2, 453.54, 0.1]]) knob(B, F, s + x, y, r, 0.52, 0.62, col);
  for (const k of [-1, 1]) { const x = s + k * 0.5; fbox(B, F, x - 0.085, x + 0.085, 453.02, 453.64, 0, 0.14, col, 'flrd'); cushions(ctx, F, x - 0.08, x + 0.08, 453.1, 453.62, 'y', 0.17, 0.06, 0.14, col); knob(B, F, x, 453.0, 0.12, 0.05, 0.26, col); }
}

function hallNorth(ctx) {
  const { B, G, near } = ctx, W = WALLS.hall, m = W.mid, F = faceNorth(W.n), base = G - 1.2, arch = PORCHES.slice(0, 3).map(([a, b], k) => ({ s0: a, s1: b, y0: G - 0.6, y1: k === 1 ? 453.1 : 453, arch: 2.58, through: true, noBottom: true, cut: near })), spring = 450.45, piers = [[102.6, 104.25], [109.86, 111.4]];
  const low = [win(120.1, 121.6, 449.12, 451.1), win(92.4, 93.9, 449.12, 451.1)], sideWin = [...low, win(120.1, 121.6, 452.07, 454.05)];
  const pierCut = piers.map(([a, b]) => ({ s0: a - 0.01, s1: b + 0.01, y0: G - 2, y1: spring, cut: true, through: true }));
  plane(ctx, F, W.w, W.e, PLINTH, 454, [...arch, ...sideWin, ...(near ? pierCut : [])]);
  if (near) for (const o of arch) { const A = archPts(o, 18), h = 9; B.use('stone'); B.jt = 1; for (let k = 0; k < 18; k++) polyDir(B, [F.P(k < h ? o.s0 : o.s1, o.y1, 0), F.P(...A[k], 0), F.P(...A[k + 1], 0)], FC.stone, F.N); B.jt = 0; }
  const Fp = faceNorth(W.n - 0.05), pl = [...arch.map((o) => ({ ...o, cut: true })), ...(near ? pierCut : [])];
  if (near) { wall(B, Fp, W.w, W.e, base, PLINTH, pl, { ...CO, wall: FC.plinth }, { jt: 3 }); B.jt = 0; for (const [a, b] of [[W.w, 96.45], [117.55, W.e]]) fbox(B, F, a, b, base, PLINTH, 0, 0.05, FC.plinth, 'ulr'); } else plane(ctx, F, W.w, W.e, base, PLINTH, arch, { col: FC.plinth, jt: 0 });
  plane(ctx, F, W.w, W.e, 454, 457.95);
  // above: the window field, stepped pilasters, the carved fields, the corners
  const Fw = faceNorth(-4.72), list = mirror(STEPS, m, W.n, W.w, W.e), mid = STEPS.length;
  zones(ctx, F, list.slice(0, mid), 457.95, 469.3, { foot: 0 }); zones(ctx, F, list.slice(mid + 1), 457.95, 469.3, { foot: 0 });
  const plane0 = W.n + 4.72 + 0.1; B.use('stone'); for (const [s, q] of [[m - 10, 1], [m + 10, -1]]) polyDir(B, [F.P(s, 458, W.n + 4.95), F.P(s, 469.3, W.n + 4.95), F.P(s, 469.3, plane0 - 0.0), F.P(s, 458, plane0)].map((p) => p), FC.stone, [q, 0, 0]);
  B.jt = 0; polyDir(B, [F.P(m - 10, 457.95, 0), F.P(m + 10, 457.95, 0), F.P(m + 10, 458.62, 0), F.P(m - 10, 458.62, 0)], FC.light, F.N); polyDir(B, [F.P(m - 10, 458.62, 0), F.P(m + 10, 458.62, 0), F.P(m + 10, 459, W.n + 4.6), F.P(m - 10, 459, W.n + 4.6)], FC.light, [0, 1, -0.4]);
  for (const [s, q] of [[m - 10, -1], [m + 10, 1]]) polyDir(B, [F.P(s, 457.95, 0), F.P(s, 458.62, 0), F.P(s, 459, W.n + 4.6), F.P(s, 457.95, W.n + 4.6)], FC.light, [q, 0, 0]);
  const [ops, high] = tenWindows(ctx, m, HALF.filter(([a, b]) => Math.abs(a + b) > 2.5)); field(ctx, Fw, m, HALF, 459, 469.3, ops, { edges: [-10, 10], beads: [463.6, 468.15], cap: 468.42 });
  if (near) pairsOver(ctx, Fw, high);
  // a frieze of leaves along all of it, over the clock too
  if (near) { const all = [...list.slice(0, mid), [m - 10, m + 10, W.n + 4.82], ...list.slice(mid + 1)]; for (const [a, b, d] of all) strip(ctx, F, a, b, 469.04, 469.29, 'leaves', { d, out: 0.05 }); }
  hallRelief(ctx, faceNorth(-5.33), m - 12.9); hallRelief(ctx, faceNorth(-5.33), m + 12.9);
  // the clock on its square stone
  const Fc = faceNorth(-4.98); B.use('stone'); fbox(B, Fc, m - 1.95, m + 1.95, 465.5, 468.72, -0.3, 0, FC.light, 'flrdu');
  if (near) {
    mould(ctx, Fc, m - 2.1, m + 2.1, [[-0.2, 465.12], [0.05, 465.18], [0.12, 465.3], [0.2, 465.34], [0.2, 465.44], [0, 465.52]]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) relief(ctx, Fc, m + x * 1.6 - 0.32, m + x * 1.6 + 0.32, 467.15 + y * 1.25 - 0.3, 467.15 + y * 1.25 + 0.3, 10, 10, (a, b) => 0.07 * Math.max(bump(a, b, 0, 0, 0.5, 0.5), bump(a, b, 0.6 * x, 0.6 * y, 0.38, 0.38), bump(a, b, 0.6 * x, -0.45 * y, 0.3, 0.3), bump(a, b, -0.45 * x, 0.6 * y, 0.3, 0.3)));
    const g = 28, E = (k, r, d) => Fc.P(m + r * Math.cos((2 * Math.PI * k) / g), 467.2 + r * Math.sin((2 * Math.PI * k) / g), d); B.use('metal'); B.jt = 2;
    for (let k = 0; k < g; k++) { const a = (2 * Math.PI * (k + 0.5)) / g, o = [Math.cos(a), Math.sin(a), 0]; polyDir(B, [E(k, 1.4, 0), E(k + 1, 1.4, 0), E(k + 1, 1.4, 0.13), E(k, 1.4, 0.13)], FC.board, o); polyDir(B, [E(k, 1.4, 0.13), E(k + 1, 1.4, 0.13), E(k + 1, 1.31, 0.13), E(k, 1.31, 0.13)], FC.board, Fc.N); } B.jt = 0;
    for (const s of HALL_BEAMS) corbel(ctx, F, m + s);
  }
  ctx.hallSigns = { uc: m, clockY: 467.2, letterY: 456.82, face: F, clock: faceNorth(near ? -5.09 : -5.0), G };
  porches(ctx, F, arch, piers, spring);
}

/** What lies behind the three arches: one open porch under three vaults on two round piers. Its back wall has display cases at both ends; between them the wide arch of the hall (hall.js). */
function porches(ctx, F, arch, piers, spring) {
  const { B, G, near } = ctx; if (!near) return;
  const n = WALLS.hall.n, back = -1, d = F.n[1] * (back - n), r = (piers[0][1] - piers[0][0]) / 2, W = [ARCH.s0, ARCH.s1];
  arch.forEach((o, k) => archway(ctx, F, o, 0, d, { from: [k ? null : 0, k < 2 ? null : 0] }));
  // round piers between them, on a grey foot; the level strip of ceiling over each
  for (const [a, b] of piers) { const c = (a + b) / 2, cv = n + r; B.use('stone'); B.jt = 1; B.cyl(c, cv, r, 449, spring, FC.stone, { seg: 24 }); B.jt = 3; B.cyl(c, cv, r + 0.05, G - 1.2, 449, FC.plinth, { seg: 24, top: true }); B.jt = 0; polyDir(B, [[a, spring, n], [b, spring, n], [b, spring, back], [a, spring, back]], FC.reveal, [0, -1, 0]); }
  // back wall beside the wide arch: display cases, a door
  for (const k of [0, 2]) {
    const o = arch[k], [a0, b0] = k ? [W[1], o.s1] : [o.s0, W[0]], Fb = faceNorth(back), A = archPts(o, 24).filter(([s]) => s > a0 && s < b0), top = (s) => { const w = (o.s1 - o.s0) / 2, R = (w * w + o.arch * o.arch) / (2 * o.arch), x = s - (o.s0 + o.s1) / 2; return o.y1 - R + Math.sqrt(R * R - x * x); };
    B.use('stone'); B.jt = 1; const E = [[a0, top(a0 + 1e-6)], ...A, [b0, top(b0 - 1e-6)]]; for (let q = 0; q + 1 < E.length; q++) polyDir(B, [Fb.P(E[q][0], 448.2, 0), Fb.P(E[q + 1][0], 448.2, 0), Fb.P(...E[q + 1], 0), Fb.P(...E[q], 0)], FC.stone, Fb.N); B.jt = 3; rect(B, Fb, a0, b0, G - 1.2, 448.2, 0.03, FC.plinth); B.jt = 0;
    const cased = (a, b, y0, y1, t, pic, frame = FC.iron) => { B.use('metal'); B.jt = 2; fbox(B, Fb, a, b, y0, y1, 0, t, frame, 'flrdu'); B.jt = 0; if (pic) picture(B, Fb, a + 0.05, b - 0.05, y0 + 0.05, y1 - 0.05, t + 0.005, pic); else { B.use('stone'); rect(B, Fb, a + 0.04, b - 0.04, y0 + 0.04, y1 - 0.04, t + 0.005, FC.poster); } };
    const door = (a, b) => { B.use('metal'); B.jt = 2; fbox(B, Fb, a - 0.06, b + 0.06, G - 0.4, 449.68, 0, 0.05, FC.door, 'flru'); pane(B, Fb, { s0: a, s1: b, y0: G + 0.05, y1: 449.6, pane: 'door' }, 0.06); };
    if (k) { cased(113.93, 115.04, 449.9, 450.27, 0.12); cased(113.93, 115.04, 448.47, 449.86, 0.12, 'lake'); cased(112.66, 113.71, 449.9, 450.25, 0.12); cased(112.66, 113.71, 448.47, 449.86, 0.12, 'map'); door(115.85, 116.75); cased(115.64, 116.8, 449.78, 450.2, 0.14); }
    else { cased(100.5, 101.48, 449.8, 450.14, 0.12); cased(100.5, 101.48, 448.32, 449.76, 0.12, 'alps'); cased(99.25, 100.23, 449.8, 450.14, 0.12); cased(99.25, 100.23, 448.32, 449.76, 0.12, 'lake'); door(97.38, 98.2); cased(97.3, 98.5, 449.72, 450.1, 0.14, 'visitor', FC.board); }
  }
}

/** Side walls of the hall over the roofs of the wings. */
function hallSides(ctx) {
  const { B, near } = ctx, W = WALLS.hall, n = -5.15;
  for (const [u, F, q] of [[W.w, faceWest(W.w), 1], [W.e, faceEast(W.e), -1]]) {
    plane(ctx, F, n, W.s, 458.4, 469.3, near ? [{ s0: -2.7, s1: 0.35, y0: 450, y1: 468.2, depth: 0.12, through: true, noBottom: true }] : []); plane(ctx, F, n, 0.12, 447, 458.4);
    if (!near) continue;
    const F1 = q > 0 ? faceWest(u + 0.12) : faceEast(u - 0.12), F2 = q > 0 ? faceWest(u + 0.24) : faceEast(u - 0.24);
    plane(ctx, F1, -2.7, 0.35, 457.4, 468.2, [{ s0: -2.4, s1: 0, y0: 450, y1: 467.5, depth: 0.12, through: true, noBottom: true }]); plane(ctx, F2, -2.4, 0, 457.4, 467.5);
    mould(ctx, F, n, W.s, [[0, 469.02], [0.05, 469.05], [0.05, 469.24], [0.02, 469.28], [0, 469.3]]);
    B.use('stone'); rect(B, F, 8.3, 9.3, 466, 466.4, 0.01, FC.iron);
    pipe(ctx, [F.P(2.4, 469.6, 0.75), F.P(2.4, 468.7, 0.12), F.P(2.4, 462.4, 0.1)]);
  }
}

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ pavilions

/** Pavilion c: six windows in two rows over a wide arch, carved strips and scrolls beside them. */
function pavilionC(ctx) {
  const { B, G, near } = ctx, W = WALLS.c, m = W.mid, F = faceNorth(W.n), base = G - 1.2, P = PORCHES[3], o = { s0: P[0], s1: P[1], y0: G - 0.6, y1: 453, arch: 1.8, through: true, noBottom: true, cut: near };
  plane(ctx, F, W.w, W.e, PLINTH, 453.55, [o]);
  if (near) { const A = archPts(o, 18); B.use('stone'); B.jt = 1; for (let k = 0; k < 18; k++) polyDir(B, [F.P(k < 9 ? o.s0 : o.s1, o.y1, 0), F.P(...A[k], 0), F.P(...A[k + 1], 0)], FC.stone, F.N); const Fp = faceNorth(W.n - 0.05); wall(B, Fp, W.w, W.e, base, 449.15, [{ ...o, cut: true }], { ...CO, wall: FC.plinth }, { jt: 3 }); B.jt = 0; for (const [a, b] of [[W.w, o.s0], [o.s1, W.e]]) fbox(B, F, a, b, base, 449.15, 0, 0.05, FC.plinth, 'ulr'); } else plane(ctx, F, W.w, W.e, base, PLINTH, [o], { col: FC.plinth, jt: 0 });
  const steps = [[5.05, 5.45, -2.98], [5.45, 5.95, -3.05], [5.95, 8.55, -3.1], [8.55, 9.4, -3.1]], list = mirror(steps, m, W.n, W.w, W.e), k = steps.length, y0 = 453.55, y1 = 461.2;
  for (const part of [list.slice(0, k), list.slice(k + 1)]) { zones(ctx, F, part.filter((z) => z[1] - z[0] < 2 || !near), y0, y1, { foot: 0 }); if (near) for (const [a, b] of part.filter((z) => z[1] - z[0] >= 2)) { const c = (a + b) / 2; plane(ctx, F, a, b, y0, y1, [win(c - 0.32, c + 0.32, 453.9, 455.02)]); } }
  const six = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((q) => [q * 1.655 - 0.575, q * 1.655 + 0.575]), Fw = faceNorth(-2.78);
  field(ctx, Fw, m, six, y0, y1, six.flatMap(([a, b]) => [win(m + a, m + b, 453.6, 458.35, { pane: 'lattice', tile: 2.07 }), win(m + a, m + b, 458.9, 460.3, { pane: 'latticeTop' })]), { edges: [-5.05, 5.05], d: 0.12, beads: [453.7, 460.3], shaft: 0.08, cap: 460.52 });
  B.use('stone'); for (const s of [m - 5.05, m + 5.05]) polyDir(B, [F.P(s, y0, -0.12), F.P(s, y1, -0.12), F.P(s, y1, -0.2), F.P(s, y0, -0.2)], FC.stone, [s < m ? 1 : -1, 0, 0]);
  if (!near) return;
  for (const [a, b] of six) mould(ctx, Fw, m + a, m + b, [[0, 458.72], [0.08, 458.76], [0.08, 458.86], [0, 458.9]]);
  dentils(ctx, Fw, m - 5.05, m + 5.05, 460.9, 461.1, 0.12);
  for (const q of [-1, 1]) {
    const c = m + q * 7.25; strip(ctx, F, m + q * 9.05 - 0.15, m + q * 9.05 + 0.15, 453.7, 461.1, 'pearls', { out: 0.02, col: FC.stone });
    relief(ctx, F, c - 1.25, c + 1.25, 460.06, 461.0, 76, 30, (x, y) => {        // two scrolls, a garland of leaves between them, a shell in the middle
      const X = x * 1.25, Y = y * 0.47, k = Math.sign(X) || 1, a = Math.abs(X) - 0.87, b = Y - 0.06, r = Math.hypot(a, b), t = Math.atan2(b, a), roll = r < 0.36 ? (r < 0.075 ? 0.17 : 0.095 + 0.045 * Math.cos((2 * Math.PI * r) / 0.115 - t * 1) - (r > 0.31 ? (r - 0.31) * 1.6 : 0)) : 0;
      const yc = 0.02 + 0.13 * Math.cos((X * Math.PI) / 0.78), q = (Y - yc) / 0.17, leaf = Math.abs(X) < 0.74 && Math.abs(q) < 1 ? 0.115 * Math.sqrt(1 - q * q) * (0.62 + 0.38 * Math.abs(Math.sin(X * 15 + k * q * 1.4))) : 0;
      const u = X, w = Y - 0.02, z = Math.hypot(u, w * 0.9), shell = z < 0.27 && w > -0.16 ? 0.16 * Math.sqrt(1 - (z / 0.27) ** 2) * (0.7 + 0.3 * Math.cos(Math.atan2(u, w + 0.17) * 13)) : 0;
      return Math.max(roll, leaf, shell);
    });
    fbox(B, F, c - 0.95, c + 0.95, 459.05, 460.02, 0, 0.05, FC.stone, 'flrdu'); fbox(B, F, c - 0.64, c + 0.64, 459.12, 459.98, 0.05, 0.075, FC.stone, 'flrdu'); numerals(ctx, F, 'MDCCCCXVI', c, 459.62, 0.2, 0.082); mould(ctx, F, c - 1.15, c + 1.15, [[0, 458.82], [0.05, 458.86], [0.1, 458.94], [0.1, 459.02], [0, 459.05]]);
    for (const s of [-1, 1]) { strip(ctx, F, c + s * 0.82 - 0.14, c + s * 0.82 + 0.14, 456.0, 458.8, 'garland', { out: 0.07, col: FC.stone }); strip(ctx, F, c + s * 0.8 - 0.13, c + s * 0.8 + 0.13, 459.05, 460.0, 'garland', { out: 0.08, col: FC.stone }); }
  }
  // the arch is as deep as the wall; behind it lies the hall (hall-c.js)
  archway(ctx, F, o, 0, F.n[1] * (HALL_C.n - W.n), { ring: 0.62 }); eastEntrance(ctx);
}

/** A lift of dark glass between steel posts: box [u0, u1, v0, v1], its top. */
export function liftBox({ B, G }, [a, b, v0, v1], top) {
  const dark = [0.32, 0.36, 0.4], metal = (F, ...q) => { B.use('metal'); B.jt = 2; fbox(B, F, ...q); B.jt = 0; };
  for (const [F, s0, s1] of [[faceNorth(v0), a, b], [faceSouth(v1), a, b], [faceWest(a), v0, v1], [faceEast(b), v0, v1]]) {
    const m = (s0 + s1) / 2; for (const [p, q] of [[s0, m], [m, s1]]) for (const [y0, y1] of [[G - 0.2, 449.75], [449.75, top - 0.15]]) pane(B, F, { s0: p, s1: q, y0, y1, pane: 'skylight', infillCol: dark }, 0);
    for (const s of [s0, m - 0.03, s1 - 0.09]) metal(F, s, s + (s === m - 0.03 ? 0.06 : 0.09), G - 0.3, top, 0, 0.03, FC.steel, 'flr'); for (const y of [G - 0.3, 449.7, top - 0.18]) metal(F, s0, s1, y, y + 0.14, 0, 0.035, FC.steel, 'fdu');
  }
  B.use('metal'); B.jt = 2; polyDir(B, [[a, top, v0], [b, top, v0], [b, top, v1], [a, top, v1]], FC.steel, [0, 1, 0]); B.jt = 0;
}

/** What stands and hangs in the arch of pavilion c (two photos of 2020): signs, a clock, two ticket machines before the lift (hall-c.js), three notice boards beside the arch. The solid ones are walls in gare.json. */
function eastEntrance(ctx) {
  const { B, G } = ctx, metal = (F, ...q) => { B.use('metal'); B.jt = 2; fbox(B, F, ...q); B.jt = 0; }, rod = (s, y0, y1, v) => { B.use('metal'); B.jt = 2; B.beam([s, y0, v], [s, y1, v], 0.035, 0.035, FC.iron, [1, 0, 0]); B.jt = 0; };
  const [p0, p1] = PORCHES[3], half = (p1 - p0) / 2, r0 = (half * half + 1.8 * 1.8) / 3.6, vault = (u) => 453 - r0 + Math.sqrt(r0 * r0 - (u - (p0 + p1) / 2) ** 2);
  for (const [a, b, pic, rods] of [[187.5, 190.12, 'track', [187.9, 189.65]], [181.73, 184.04, 'services', [182.1, 183.65]]]) { const v = -2.62, F = faceNorth(v); metal(F, a, b, 450.83, 451.27, -0.1, 0, FC.navy, 'blrdu'); picture(B, F, a, b, 450.83, 451.27, 0, pic); for (const u of rods) rod(u, 451.27, vault(u) + 0.02, v + 0.05); }      // (their backs: hall-c.js)
  { const c = 186.02, y = 451.2, r = 0.33, Fc = faceNorth(-1.52), g = 20, P = (k, q, d) => Fc.P(c + q * Math.cos((2 * Math.PI * k) / g), y + q * Math.sin((2 * Math.PI * k) / g), d); picture(B, Fc, c - r, c + r, y - r, y + r, 0.012, 'clock'); B.use('metal'); B.jt = 2; for (let k = 0; k < g; k++) { const t = (2 * Math.PI * (k + 0.5)) / g; polyDir(B, [P(k, r + 0.03, 0.02), P(k + 1, r + 0.03, 0.02), P(k + 1, r + 0.03, -0.14), P(k, r + 0.03, -0.14)], FC.iron, [Math.cos(t), Math.sin(t), 0]); polyDir(B, [P(k, r + 0.03, 0.02), P(k + 1, r + 0.03, 0.02), P(k + 1, r - 0.01, 0.02), P(k, r - 0.01, 0.02)], FC.iron, Fc.N); } polyDir(B, Array.from({ length: g }, (_, k) => P(k, r + 0.03, -0.14)), FC.iron, [0, 0, 1]); B.jt = 0; rod(c, y + r, 452.7, -1.45); }
  // ticket machines
  for (const a of [185.2, 186.15]) { const F = faceNorth(-2), b = a + 0.72; metal(F, a, b, G - 0.3, 449.66, -0.62, 0, FC.navy, 'lrub'); picture(B, F, a, b, G + 0.02, 449.66, 0.004, 'ticket'); }
  // notice boards beside the arch, on posts before the wall
  const Fn = faceNorth(-3.68); for (const [c, pic] of [[177.12, 'map'], [178.22, 'alps'], [179.32, 'departures']]) {
    metal(Fn, c - 0.52, c + 0.52, G + 0.3, 450.46, -0.09, 0, FC.board, 'blrdu'); metal(Fn, c - 0.52, c + 0.52, G + 0.3, G + 0.98, -0.01, 0.004, FC.board, 'f'); picture(B, Fn, c - 0.5, c + 0.5, 450.08, 450.45, 0.006, 'info'); picture(B, Fn, c - 0.5, c + 0.5, 448.4, 450.05, 0.006, pic); for (const k of [-0.42, 0.36]) metal(Fn, c + k, c + k + 0.06, G - 0.4, G + 0.3, -0.07, -0.02, FC.steel, 'fblr');
  }
}

/** Pavilions a and b from the square: five windows from the marquee to the frieze: small ones, carved panels, tall ones with an iron grid. */
function pavilionAB(ctx, key) {
  const { B, G, near } = ctx, W = WALLS[key], m = W.mid, F = faceNorth(W.n), y1 = 461.18, five = [-2, -1, 0, 1, 2].map((k) => [k * 1.55 - 0.55, k * 1.55 + 0.55]), e = [-3.95, 3.95], Fw = faceNorth(W.n + 0.22);
  const y0 = 452.4, ops = five.flatMap(([a, b]) => [win(m + a, m + b, 456.2, 460.7, { pane: 'grid', tile: 2.25, depth: 0.25 }), win(m + a, m + b, 453, 454.5, { depth: 0.2 })]);
  field(ctx, Fw, m, five, y0, y1, ops, { edges: e, d: 0.12, shaft: 0.06, beads: [456.3, 460.65] });
  const wide = [[W.w, m + e[0], 0], [m + e[1], W.e, 0]];
  for (const [a, b, d] of wide) {
    zones(ctx, F, [[a, b, d]], y0, y1);
    const s = a < m ? b : a; B.use('stone'); polyDir(B, [F.P(s, y0, 0), F.P(s, y1, 0), F.P(s, y1, -0.12), F.P(s, y0, -0.12)], FC.stone, [a < m ? 1 : -1, 0, 0]);
  }
  if (near) {
    for (const [a, b] of five) relief(ctx, Fw, m + a + 0.02, m + b - 0.02, 454.68, 455.95, 18, 20, (x, y) => { const q = Math.max(Math.abs(x), Math.abs(y)); return q > 0.95 ? 0 : q > 0.58 ? 0.05 + 0.035 * Math.abs(Math.sin((Math.abs(x) > Math.abs(y) ? y : x) * 9)) : q > 0.5 ? 0.015 : 0.04; });
    dentils(ctx, Fw, m + e[0], m + e[1], 460.95, 461.12, 0.12);
  }
  // ground floor: stone, a wide wooden door under the arch, a small window on each side
  const door = { s0: m - 2.4, s1: m + 2.4, y0: G - 0.6, y1: 450.9, depth: 0.5, through: true, noBottom: true }, w2 = [-4.6, 4.6].map((k) => win(m + k - 0.45, m + k + 0.45, 449.3, 450.9));
  plane(ctx, F, W.w, W.e, PLINTH, y0, [door, ...w2]); plane(ctx, faceNorth(W.n - (near ? 0.05 : 0)), W.w, W.e, G - 1.2, PLINTH, [{ ...door, cut: true }], { col: FC.plinth, jt: near ? 3 : 0 }); if (near) { B.use('stone'); for (const [a, b] of [[W.w, door.s0], [door.s1, W.e]]) fbox(B, F, a, b, G - 1.2, PLINTH, 0, 0.05, FC.plinth, 'ulr'); }
  shopfront(ctx, faceNorth(W.n + (near ? 0.5 : -0.04)), m, 2.4, G, 450.9);
}

/** What of a, b and c stands over the roof of the wing. */
function pavilionSides(ctx) {
  for (const k of ['a', 'b', 'c']) { const W = WALLS[k]; for (const F of [faceWest(W.w), faceEast(W.e)]) { plane(ctx, F, W.n, W.s, 458.4, 461.2); if (k === 'c') plane(ctx, F, W.n, 0.12, 446.3, 458.4); } }
}

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ round bays

function bay(ctx, b) {
  const { B, G, near } = ctx, { u, v, r, a0, a1, win: aw, two } = b, seg = near ? (r > 3 ? 26 : 18) : 8, col = FC.stone, P = (q, a, y) => [u + q * Math.cos(a), y, v + q * Math.sin(a)];
  const half = two ? 0.775 : 0.47, [w0, w1] = two ? [452.9, 454.53] : [453.2, 454.72], da = Math.asin(half / r), arc = (q, y0, y1, c, jt, from = a0, to = a1) => { B.use('stone'); B.jt = jt; B.cyl(u, v, q, y0, y1, c, { a0: from, a1: to, seg: Math.max(2, Math.round((seg * (to - from)) / (a1 - a0))) }); B.jt = 0; };
  arc(r + 0.05, G - 1.2, PLINTH, FC.plinth, near ? 3 : 0); arc(r, PLINTH, near ? w0 : 455.6, col, 1);
  if (near) { arc(r, w0, w1, col, 1, a0, aw - da); arc(r, w0, w1, col, 1, aw + da, a1); arc(r, w1, 455.6, col, 1); }
  // window: a flat stone frame in the round wall
  const F = makeFace(u + Math.cos(aw) * r, v + Math.sin(aw) * r, -Math.sin(aw), Math.cos(aw), Math.cos(aw), Math.sin(aw)), d = near ? -0.22 : 0.03, lights = two ? [[-0.62, -0.07], [0.07, 0.62]] : [[-0.4, 0.4]];
  if (near) {
    B.use('stone'); for (const [s, q] of [[-half, 1], [half, -1]]) { const e = P(r, aw + (s < 0 ? -da : da), 0); polyDir(B, [[e[0], w0, e[2]], [e[0], w1, e[2]], F.P(s, w1, d), F.P(s, w0, d)], FC.reveal, [F.t[0] * q, 0, F.t[1] * q]); }
    for (const [y, q] of [[w0, 1], [w1, -1]]) { const pts = [F.P(-half, y, d), F.P(half, y, d)]; for (let k = 4; k >= 0; k--) { const e = P(r, aw - da + (2 * da * k) / 4, y); pts.push(e); } polyDir(B, pts, FC.reveal, [0, q, 0]); }
    plane(ctx, makeFace(F.ox + F.n[0] * d, F.oz + F.n[1] * d, F.t[0], F.t[1], F.n[0], F.n[1]), -half, half, w0, w1, lights.map(([a, c]) => win(a, c, w0 + 0.07, w1 - 0.1, { depth: 0.12 })), { jt: 0 });
  } else for (const [a, c] of lights) pane(B, F, { s0: a, s1: c, y0: w0 + 0.07, y1: w1 - 0.1, pane: 'casement' }, d);
  // moulded band with a lead ledge, a low drum on it, a cap of lead
  const path = Array.from({ length: seg + 1 }, (_, k) => { const a = a1 + ((a0 - a1) * k) / seg; return [u + r * Math.cos(a), v + r * Math.sin(a)]; }), sw = (y, prof, c, mat = 'stone', jt = 0) => { B.use(mat); B.jt = jt; B.sweep(path, y, prof, c, { side: 1 }); B.jt = 0; };
  sw(455.6, near ? [[0, 0], [0.04, 0.05], [0.06, 0.25], [0.12, 0.42], [0.14, 0.58], [0, 0.58]] : [[0, 0], [0.12, 0.45], [0.12, 0.58], [0, 0.58]], FC.light); sw(456.18, [[0.02, 0], [0.26, 0.02], [0.26, 0.09]], FC.light); sw(456.27, [[0.27, 0], [-0.1, 0.15]], FC.lead, 'metal', 2);
  arc(r - 0.08, 456.3, 457.62, col, near ? 1 : 0); sw(457.58, [[-0.08, 0], [0.05, 0.02]], FC.lead, 'metal', 2);
  B.use('metal'); B.jt = 2; const rr = near ? [r + 0.05, r + 0.04, r - 0.05, r - 0.2, r - 0.5, 0] : [r + 0.05, r - 0.15, 0], yy = near ? [457.6, 457.74, 457.92, 458.02, 458.06, 458.08] : [457.6, 458, 458.08];          // (three photos: the drum is four courses high)
  for (let j = 0; j + 1 < rr.length; j++) for (let k = 0; k < seg; k++) { const a = a0 + ((a1 - a0) * k) / seg, c = a0 + ((a1 - a0) * (k + 1)) / seg, m = (a + c) / 2, pts = [P(rr[j], a, yy[j]), P(rr[j], c, yy[j]), P(rr[j + 1], c, yy[j + 1])]; if (rr[j + 1] > 0) pts.push(P(rr[j + 1], a, yy[j + 1])); const o = (yy[j + 1] - yy[j]) / (rr[j] - rr[j + 1]); polyDir(B, pts, FC.lead, [Math.cos(m) * o, 1, Math.sin(m) * o]); }
  B.jt = 2; const side = Math.cos(a0) < 0 ? a0 : a1; for (let j = 0; j + 1 < rr.length; j++) { const [p, q] = [P(rr[j], side, yy[j]), P(rr[j + 1], side, yy[j + 1])]; if (Math.max(p[2], q[2]) < 0.12) polyDir(B, [p, q, [q[0], q[1], 0.12], [p[0], p[1], 0.12]], FC.lead, [0, 1, 0]); }
  if (near) for (let k = 1; k < seg; k += 2) { const a = a0 + ((a1 - a0) * k) / seg; for (let j = 0; j + 2 < rr.length; j++) B.beam(P(rr[j], a, yy[j]), P(rr[j + 1], a, yy[j + 1]), 0.035, 0.03, FC.lead, [0.01, 1, 0.02]); } B.jt = 0;
}

/** The two ends of the wing: ashlar, pairs of windows, the course of the front carried on. */
function ends(ctx) {
  const { G, B, near } = ctx, W = WALLS.wing;
  for (const [u, F, pairs, low] of [[W.w, faceWest(W.w), [18.85], [[17.8, 18.8, 448.9, 450.6]]], [W.e, faceEast(W.e), [4, 8.7, 13.5, 18.3], [[4, 5.2, 449.3, 451.2], [9.2, 10.4, 449.3, 451.2], [14.6, 15.8, 449.3, 451.2]]]]) {
    const g = G - 1.2, mz = pairs.flatMap((c) => [win(c - 1.2, c - 0.4, 453.2, 454.4), win(c + 0.4, c + 1.2, 453.2, 454.4)]);
    plane(ctx, F, W.n, W.s, 456.4, 458.52, pairs.flatMap((c) => [-1, 1].map((k) => win(c + k * 0.72 - 0.5, c + k * 0.72 + 0.5, 456.65, 457.98)))); mould(ctx, F, W.n - 0.18, W.s + 0.13, [[0, 455.55], [0.03, 455.62], [0.05, 455.85], [0.14, 456.12], [0.18, 456.22], [0.18, 456.35], [0, 456.42]]);
    plane(ctx, F, W.n, W.s, PLINTH, 455.56, [...mz, ...low.map(([a, b, c, d]) => win(a, b, c, d))]); plane(ctx, F, W.n, W.s, g, PLINTH, [], { col: FC.plinth, jt: near ? 3 : 0 });
    pipe(ctx, [F.P(21.3, 458.9, 0.7), F.P(21.3, 458.3, 0.12), F.P(21.3, 447.3, 0.1)]); void B;
  }
}

/** Build steps of all walls, in order; ctx = { B, near, G, env, mouths }. */
export function frontTasks(ctx) {
  const W = WALLS, T = [];
  T.push(() => { wingNorth(ctx, W.wing.w, W.a.w); wingNorth(ctx, W.a.e, W.b.w); wingNorth(ctx, W.b.e, 91); });
  T.push(() => { wingNorth(ctx, W.hall.e, 176.4); wingNorth(ctx, W.c.e, W.wing.e); });
  T.push(() => { pavilionAB(ctx, 'a'); pavilionAB(ctx, 'b'); });
  T.push(() => hallNorth(ctx)); T.push(() => { hallSides(ctx); pavilionSides(ctx); ends(ctx); });
  T.push(() => pavilionC(ctx)); T.push(() => BAYS.forEach((b) => bay(ctx, b)));
  T.push(() => { // iron plates and rods of the glass roofs of the wings, rain pipes of the front
    const F = faceNorth(W.wing.n), e = (v, y) => [W.wing.n - v, y];
    for (const s of [38.7, 45.5, 57.5, 71, 84.1]) tieRod(ctx, s === 38.7 ? faceNorth(W.b.n) : F, s, 455.32, e(-5.7, 452.4)); for (const s of [130.3, 144, 157.65, 171.2]) tieRod(ctx, F, s, 455.32, e(-5.85, 452.4)); for (const s of [2.2, 14.9, 24]) tieRod(ctx, F, s, 455.32, e(-5.7, 452.4)); for (const s of [200.4, 209]) tieRod(ctx, F, s, 455.32, e(-5.85, 452.4));
    for (const s of [194.2, 191.6, 180.0, 177.4]) tieRod(ctx, faceNorth(W.c.n), s, 455.4, [W.c.n + 9.2, 452.5], 0.02);
    for (const s of [45.5, 55.4, 71, 87, 144.1, 157.75, 171.3]) pipe(ctx, [F.P(s, 458.9, 0.75), F.P(s, 458.35, 0.13), F.P(s, 452, 0.12)]);
  });
  void G0; return T;
}

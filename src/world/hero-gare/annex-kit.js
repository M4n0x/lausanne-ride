// Pieces of the building west of the passenger building (annex-plan.js) that several of its parts use: the skin of eaves and roofs round the block, windows and doors, hood mouldings, keystones, turned
// ornaments. Near: real holes, bars and mouldings; far: panes on flat walls. Node-safe.
import { rgb, hash } from './geom.js';
import { wall, rect, fbox, polyDir, archPts } from './facade.js';
import { SIDES, ends, on } from './annex-plan.js';

export const AC = {
  render: rgb('#7d766d'), bay: rgb('#857d71'), pale: rgb('#a29e95'), panel: rgb('#aaa7a2'), stone: rgb('#a2977f'), south: rgb('#a79c87'), light: rgb('#b9ad93'), trim: rgb('#b0a48a'), reveal: rgb('#948a74'), deep: rgb('#6f6555'), plinth: rgb('#9a978f'), boulder: rgb('#7c7567'), joint: rgb('#4f4a42'), gravel: rgb('#8b867b'),
  board: rgb('#7b7567'), fascia: rgb('#53575a'), gutter: rgb('#43484b'), lead: rgb('#575b5f'), dark: rgb('#33302f'), tile: rgb('#695e59'), hip: rgb('#75655c'), under: rgb('#2a2625'), notch: rgb('#7d6f63'),
  copper: rgb('#7d9b8f'), patina: rgb('#7b8071'), roll: rgb('#97ad9c'), red: rgb('#4f3a34'), rust: rgb('#5d4a40'), wood: rgb('#7c4a2f'), door: rgb('#6a3b26'), white: rgb('#d6d3c9'), blind: rgb('#7a6a5a'), iron: rgb('#2c3032'), steel: rgb('#85898a'), pipe: rgb('#b9b6ab'), swan: rgb('#3b3733'), yellow: rgb('#c99a1e'), grey: rgb('#8b8d8c'), stripe: rgb('#a8483a'),
};
export const PLAIN = 2, BOARDS = 4, RIBS = 6, BANDS = 8, ROUGH = 9;

/** Skin round the main block from row to row, traced like the outline of a cornice and its roof: from the wall out, up, and in again. A row is { w: metres before the wall, y } or { g: metres inside the
 *  gutter, y }; strips[k] = [material, colour, style] between the rows k and k + 1 (null: open). cuts[side] = places where the strips are divided, skip(side, place, k): leave this piece out. */
export function skin(ctx, rows, strips, { sides = 'wnebs', cuts = {}, skip = null } = {}) {
  const { B } = ctx, off = (r) => (k) => ('w' in r ? SIDES[k].wall - r.w : r.g);
  for (const side of sides) {
    const S = SIDES[side], br = cuts[side] ?? []; let l = 0;
    for (let k = 0; k + 1 < rows.length; k++) {
      const p = rows[k], q = rows[k + 1], dp = off(p)(side), dq = off(q)(side), out = dp - dq, h = q.y - p.y, l0 = l; l += Math.hypot(out, h);
      if (!strips[k]) continue;
      const [mat, col, jt = 0] = strips[k], ep = ends(side, off(p)), eq = ends(side, off(q)); B.use(mat); B.jt = jt;
      for (let i = 0; i <= br.length; i++) {
        const a = i ? br[i - 1] : null, b = i < br.length ? br[i] : null, x = [a ?? ep[0], b ?? ep[1], b ?? eq[1], a ?? eq[0]]; if (skip?.(side, (x[0] + x[1]) / 2, k)) continue;
        polyDir(B, [on(side, x[0], dp, p.y), on(side, x[1], dp, p.y), on(side, x[2], dq, q.y), on(side, x[3], dq, q.y)], col, [S.n[0] * h, -out, S.n[1] * h], [[x[0], l0], [x[1], l0], [x[2], l], [x[3], l]]);
      }
    }
  }
  B.jt = 0;
}

/** Parts of the glazing atlas (textures.js, 1024 x 1024 from the top left): two white leaves of 2 x 3 panes, with a blind behind the upper ones or without it; brown leaves with curtains, the lights over
 *  them; dark glass; the white cross of a round window. */
const SHEETS = { leaves: [512, 253, 768, 512], row: [512, 253, 768, 388], blind: [512, 128, 768, 512], wood: [512, 862, 768, 1022], woodTop: [512, 770, 768, 862], dark: [652, 264, 694, 378], cross: [256, 512, 512, 768] };
export function sheet(B, F, s0, s1, y0, y1, d, key, pts = null) {
  const [x0, t, x1, b] = SHEETS[key], prev = B.use('glass'); B.jt = 0;
  B.uvFn = (p) => [(x0 + ((x1 - x0) * ((p[0] - F.ox) * F.t[0] + (p[2] - F.oz) * F.t[1] - s0)) / (s1 - s0)) / 1024, 1 - (b - ((b - t) * (p[1] - y0)) / (y1 - y0)) / 1024];
  polyDir(B, (pts ?? [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]).map(([s, y]) => F.P(s, y, d)), [1, 1, 1], F.N); B.uvFn = null; B.use(prev);
}
/** Two white leaves; every third window has its blind down a little. */
export function leaves(B, F, s0, s1, y0, y1, d) {
  if (hash(Math.round(F.P(s0, y0)[0] * 7), Math.round(F.P(s0, y0)[2] * 7), Math.round(y0)) < 0.34) return sheet(B, F, s0, s1, y0, y1, d, 'blind');
  const m = y1 - (y1 - y0) * 0.345; sheet(B, F, s0, s1, y0, m, d, 'leaves'); sheet(B, F, s0, s1, m, y1, d, 'row');
}
export const member = (B, F, s0, s1, y0, y1, d0, d1, col, faces = 'flrdu') => { B.use('metal'); B.jt = PLAIN; fbox(B, F, s0, s1, y0, y1, d0, d1, col, faces); B.jt = 0; };
/** Iron grille at the foot of a window: two rails, bars between them. */
export function grille(B, F, s0, s1, y0, y1, d) {
  B.use('metal'); B.jt = PLAIN; const n = Math.round((s1 - s0) / 0.15), w = (s1 - s0) / n; for (const y of [y0, y1 - 0.025]) rect(B, F, s0, s1, y, y + 0.025, d, AC.iron); for (let k = 1; k < n; k++) rect(B, F, s0 + k * w - 0.01, s0 + k * w + 0.01, y0 + 0.025, y1 - 0.025, d, AC.iron); B.jt = 0;
}

/** What stands in an opening o at depth d: 'arch' white leaves under a half round light, 'white' n lights side by side, 'wood' brown ones with lights over them, 'door' two leaves of wood and glass, 'gate' sheet steel. */
export function glaze({ B, near }, F, o, d) {
  const { s0, s1, y0, y1, bar } = o, c = (s0 + s1) / 2, touch = (a, b) => Math.abs(a - b) < 1e-6,
    m = (a, b, p, q, t = 0.05, col = AC.white) => near && member(B, F, a, b, p, q, d + 0.003, d + t, col, `f${touch(a, s0) ? '' : 'l'}${touch(b, s1) ? '' : 'r'}${touch(p, y0) ? '' : 'd'}${touch(q, y1) ? '' : 'u'}`);       // (no face where a bar touches the stone)
  if (o.kind === 'arch') {
    const y = bar ?? y1 - o.arch, A = archPts({ ...o }, near ? o.seg ?? 12 : 6).filter((p) => p[1] > y + 1e-3).reverse(); leaves(B, F, s0, s1, y0, y, d); sheet(B, F, s0, s1, y, y1, d, 'dark', [[s0, y], [s1, y], ...A]);
    m(s0, s1, y - 0.05, y + (o.box ?? 0.05), 0.07); m(c - 0.045, c + 0.045, y0, y - 0.05);
    if (near) { const r = o.arch, up = (x) => y + (y1 - o.arch - y) + Math.sqrt(Math.max(0, r * r - x * x)); for (const x of [-0.5 * r, 0, 0.5 * r]) member(B, F, c + x - 0.013, c + x + 0.013, y, up(x), 0, d + 0.012, AC.white, 'f'); const h = y1 - o.arch + 0.42 * r, w = Math.sqrt(r * r - (0.42 * r) ** 2); member(B, F, c - w, c + w, h - 0.013, h + 0.013, 0, d + 0.013, AC.white, 'f'); }
    if (o.grille) near && grille(B, F, s0, s1, y0 + 0.06, y0 + 0.46, Math.min(-0.04, d + 0.2));
  } else if (o.kind === 'white') {
    const n = o.lights ?? 4, w = (s1 - s0) / n, top = bar ?? y1; for (let k = 0; k < n; k += 2) leaves(B, F, s0 + k * w, s0 + (k + 2) * w, y0, top, d);
    if (bar) { if (o.shade) sheet(B, F, s0, s1, bar, y1, d, 'dark'); else for (let k = 0; k < n; k += 2) sheet(B, F, s0 + k * w, s0 + (k + 2) * w, bar, y1, d, 'row'); if (o.shade && near) member(B, F, s0 + 0.04, s1 - 0.04, bar + 0.05, y1 - 0.03, d + 0.002, d + 0.012, AC.blind, 'f'); m(s0, s1, bar - 0.04, bar + 0.04, 0.06); }
    for (let k = 1; k < n; k++) m(s0 + k * w - 0.05, s0 + k * w + 0.05, y0, top - (bar ? 0.04 : 0)); if (o.grille) near && grille(B, F, s0, s1, y0 + 0.05, y0 + 0.45, Math.min(-0.04, d + 0.2));
  } else if (o.kind === 'wood') {
    const n = o.lights ?? 2, w = (s1 - s0) / n, top = bar ?? y1; for (let k = 0; k < n; k += 2) { sheet(B, F, s0 + k * w, s0 + (k + 2) * w, y0, top, d, 'wood'); if (bar) sheet(B, F, s0 + k * w, s0 + (k + 2) * w, bar, y1, d, 'woodTop'); }
    if (bar) m(s0, s1, bar - 0.075, bar + 0.075, 0.09, AC.wood); for (let k = 1; k < n; k++) m(s0 + k * w - 0.055, s0 + k * w + 0.055, y0, top - (bar ? 0.075 : 0), 0.06, AC.wood); for (const s of [s0, s1 - 0.07]) m(s, s + 0.07, y0, y1, 0.05, AC.wood);
  } else if (o.kind === 'door') {
    const y = y0 + 0.95, t = bar ?? y1, col = AC.door, q = near ? d + 0.05 : d + 0.01, P = (a, b, p, r, f = 'flrdu') => { B.use('metal'); B.jt = PLAIN; fbox(B, F, a, b, p, r, d, q, col, near ? f : 'f'); };
    sheet(B, F, s0, s1, y, t, d, 'dark'); if (bar) sheet(B, F, s0, s1, t, y1, d, 'dark'); P(s0, s1, y0, y, 'flru'); if (near) { for (const [a, b] of [[s0, s0 + 0.12], [c - 0.1, c + 0.1], [s1 - 0.12, s1]]) P(a, b, y, y1); if (bar) member(B, F, s0, s1, t - 0.1, t + 0.1, d, d + 0.09, col); for (const s of [(s0 + c) / 2, (c + s1) / 2]) P(s - 0.015, s + 0.015, y, t - 0.1); for (const k of [1, 2]) P(s0, s1, y + ((t - y) * k) / 3 - 0.015, y + ((t - y) * k) / 3 + 0.015); }
    B.jt = 0;
  } else { member(B, F, s0, s1, y0, y1, d, near ? d + 0.02 : d + 0.001, o.col ?? AC.gutter, 'f'); if (near) for (let k = 1; k < (o.lights ?? 1); k++) { const s = s0 + ((s1 - s0) * k) / o.lights; member(B, F, s - 0.02, s + 0.02, y0, y1, d + 0.02, d + 0.035, AC.iron); } }
}
/** Piece of wall with its windows: holes near, panes 3 cm before the wall from afar. */
export function front(ctx, F, s0, s1, y0, y1, ops, { col = AC.south, jt = 0, reveal = AC.reveal, uv = null } = {}) {
  const { B, near } = ctx; B.uvFn = uv;
  if (near) wall(B, F, s0, s1, y0, y1, ops.map((o) => ({ ...o, through: true })), { wall: col, reveal }, { jt }); else { B.use('stone'); B.jt = jt; rect(B, F, s0, s1, y0, y1, 0, col); }
  B.uvFn = null; B.jt = 0; for (const o of ops) if (o.kind) glaze(ctx, F, o, near ? -(o.depth ?? 0.32) : 0.03);
}
/** Wall of long courses with open joints `step` metres apart, one of them at the height y. */
export const courses = (F, y, step) => (p) => [(p[0] - F.ox) * F.t[0] + (p[2] - F.oz) * F.t[1], (p[1] - y) / step];

/** Moulding round the head of a window: profile [[radius, out], …] from its inner to its outer edge, over an arc round (c, y). */
export function hood(ctx, F, c, y, prof, col, { n = 12, a0 = -Math.PI / 2, a1 = Math.PI / 2, d = 0 } = {}) {
  const { B } = ctx, P = ([r, o], a) => F.P(c + r * Math.sin(a), y + r * Math.cos(a), d + o); B.use('stone'); B.jt = 0;
  for (let k = 0; k < n; k++) {
    const a = a0 + ((a1 - a0) * k) / n, b = a0 + ((a1 - a0) * (k + 1)) / n, m = (a + b) / 2;
    for (let q = 0; q + 1 < prof.length; q++) { const [r, o] = prof[q], [s, e] = prof[q + 1], x = (o - e) * Math.sin(m); polyDir(B, [P(prof[q], a), P(prof[q], b), P(prof[q + 1], b), P(prof[q + 1], a)], col, [F.t[0] * x + F.N[0] * (s - r), (o - e) * Math.cos(m), F.t[1] * x + F.N[2] * (s - r)]); }
  }
}
/** Keystone like a console: half width and depth at its foot (w0, d0) and at its head (w1, d1), where a cornice covers it. */
export function keystone({ B }, F, c, y0, y1, w0, w1, d0, d1, col = AC.light) {
  const T = [F.t[0], 0, F.t[1]], P = F.P; B.use('stone'); B.jt = 0;
  polyDir(B, [P(c - w0, y0, d0), P(c + w0, y0, d0), P(c + w1, y1, d1), P(c - w1, y1, d1)], col, F.N); polyDir(B, [P(c - w0, y0, 0), P(c + w0, y0, 0), P(c + w0, y0, d0), P(c - w0, y0, d0)], col, [0, -1, 0]);
  for (const k of [-1, 1]) polyDir(B, [P(c + k * w0, y0, 0), P(c + k * w0, y0, d0), P(c + k * w1, y1, d1), P(c + k * w1, y1, 0)], col, [T[0] * k, 0, T[2] * k]);
}
/** Something turned that stands upright at [u, v]: rows [radius, height] from its foot up, n sides. */
export function spindle(B, [u, v], rows, n, col, { mat = 'metal', jt = PLAIN, turn = 0 } = {}) {
  B.use(mat); B.jt = jt; const P = (r, y, k) => { const a = turn + (2 * Math.PI * k) / n; return [u + r * Math.cos(a), y, v + r * Math.sin(a)]; };
  for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < n; k++) {
    const [r, y] = rows[j], [q, z] = rows[j + 1], a = turn + (2 * Math.PI * (k + 0.5)) / n, pts = [P(r, y, k), P(r, y, k + 1), P(q, z, k + 1), P(q, z, k)]; if (r < 1e-4) pts.splice(1, 1); else if (q < 1e-4) pts.splice(2, 1);
    polyDir(B, pts, col, [Math.cos(a) * (z - y), r - q, Math.sin(a) * (z - y)]);
  }
  B.jt = 0;
}
/** Row of half round tiles over a hip or a ridge, point after point, 3 cm over the roof. */
export function hip(B, pts, { w = 0.22, h = 0.13, up = 0.03, col = AC.hip, mat = 'roof', jt = 0 } = {}) {
  B.use(mat); B.jt = jt; for (let k = 0; k + 1 < pts.length; k++) { const [a, b] = [pts[k], pts[k + 1]].map((p) => [p[0], p[1] + up, p[2]]); B.beam(a, b, w, h, col, [0.001, 1, 0.002], true); } B.jt = 0;
}

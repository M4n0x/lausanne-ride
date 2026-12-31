// Walls with windows, tiled roofs and railings for the public buildings of the centre (w19). Owner: hero-palud. Used by casino.js, ale.js, eveche.js, parlement.js …
// Everything takes ctx = { B, near }: near draws reveals, frames and glazing bars, far flat planes. ctx.plain: pattern of trims and bands (-1 = clean stone, no grain). Frames as in geom.js (u along the wall, c outward).
import { subFrame, box, archOutline, rectOutline, wallWithHoles, bandAlong, planeFan, mix, hash, rgb } from './geom.js';

export const GLASS = rgb('#1d262b'), DARK = rgb('#17181a');
const span = (h) => [Math.min(...h.map((p) => p[0])), Math.max(...h.map((p) => p[0])), Math.min(...h.map((p) => p[1])), Math.max(...h.map((p) => p[1]))];
export const outlineOf = (o, near) => (o.arch ? archOutline(o.u - o.w / 2, o.u + o.w / 2, o.y0, o.y1 - (o.rise ?? o.w / 2), near ? o.seg ?? 9 : 4, o.rise ?? null) : rectOutline(o.u - o.w / 2, o.u + o.w / 2, o.y0, o.y1));

/** Fills an opening at depth c: glass with bars (`cols` x `rows` panes), a leaf (`door`), darkness, or nothing (`open`: a niche, its back is another wall). */
function fill({ B, near }, F, o, h, c) {
  if (o.kind === 'open') return;
  const pat = B.pat, m = B.use('glass'); B.pat = 0;
  if (o.kind === 'dark') { B.use('paint'); planeFan(B, F, h, c, DARK); }
  else if (o.kind === 'door') { B.use('paint'); planeFan(B, F, h, c, o.leaf); }
  else { B.pat = o.drape ?? (B.home ? 1 : 0); planeFan(B, F, h, c, mix(GLASS, DARK, hash(Math.round(o.u * 9), Math.round(o.y0 * 3)) * 0.5)); } // (glass.js: room and curtains)
  const [u0, u1, y0, y1] = span(h);
  if (near && o.kind !== 'dark') {
    B.use('paint');
    const f = o.bar, w = o.barW ?? 0.028, cols = o.cols ?? 2, rows = o.rows ?? 2, r = (u1 - u0) / 2, rise = o.arch ? o.rise ?? r : 0, um = (u0 + u1) / 2;
    const top = (u) => (o.arch ? y1 - rise + rise * Math.sqrt(Math.max(0, 1 - ((u - um) / r) ** 2)) : y1);
    if (o.kind === 'door') {
      box(B, F, um - 0.015, um + 0.015, y0, top(um), c, c + 0.02, DARK, 'f');
      const glazed = o.panes ?? 0, ym = y0 + (Math.min(y1 - rise, y1) - y0) * (glazed ? 0.35 : 0.5);
      for (const s of [-1, 1]) for (const [a, b, g] of [[y0 + 0.15, ym - 0.08, false], [ym + 0.08, y1 - rise - 0.12, !!glazed]]) if (b > a) { B.use(g ? 'glass' : 'paint'); box(B, F, um + s * r * 0.52 - r * 0.34, um + s * r * 0.52 + r * 0.34, a, b, c, c + 0.03, g ? GLASS : mix(o.leaf, [1, 1, 1], 0.08), 'f'); }
    } else {
      for (let i = 1; i < cols; i++) { const u = u0 + ((u1 - u0) * i) / cols, e = i * 2 === cols ? o.mid ?? w * 1.5 : w; box(B, F, u - e, u + e, y0, top(u), c, c + 0.05, f, 'f'); }
      const ys = o.arch ? y1 - rise : y1; for (let i = 1; i < rows + (o.arch ? 1 : 0); i++) { const y = y0 + ((ys - y0) * i) / rows; box(B, F, u0, u1, y - w, y + w, c, c + 0.045, f, 'f'); }
      const e = o.edge ?? 0.06; for (const s of [u0, u1 - e]) box(B, F, s, s + e, y0, ys, c, c + 0.06, f, 'f'); box(B, F, u0, u1, y0, y0 + 0.07, c, c + 0.06, f, 'f'); if (o.head && !o.arch) box(B, F, u0, u1, y1 - e, y1, c, c + 0.06, f, 'f');
    }
  }
  B.use(m); B.pat = pat;
}

/**
 * Wall [u0,u1] x [y0,y1] (or `outline`) with openings `ops`: { u, w, y0, y1, arch, rise, kind: 'glass' | 'door' | 'dark', leaf, cols, rows, barW, trimSeg, depth, trim, sill, hood }.
 * s: { pat, col, trim (colour), bar (colour of the frames), reveal, c }.
 */
export function wall(ctx, F, u0, u1, y0, y1, s, ops = [], outline = null) {
  const { B, near } = ctx, c = s.c ?? 0, O = ops.map((o) => ({ bar: s.bar ?? rgb('#d9d6cc'), leaf: rgb('#5b4030'), ...o })), H = O.map((o) => outlineOf(o, near));
  B.F = F; B.use('stone'); B.pat = near || s.pat < 0 || s.pat > 13.5 ? s.pat ?? 0 : 0;
  wallWithHoles(B, F, u0, u1, y0, y1, c, near ? H : [], s.col, { depth: 0, outline });
  if (near) for (const [i, o] of O.entries()) { B.pat = ctx.plain ?? 0; const d = o.depth ?? 0.22, h = H[i], g = s.reveal ?? s.trim ?? s.col; h.forEach((p, k) => { const q = h[(k + 1) % h.length]; if (k === 0 && o.y0 <= y0 + 1e-6 && !outline) return; B.quad(F(p[0], p[1], c), F(q[0], q[1], c), F(q[0], q[1], c - d), F(p[0], p[1], c - d), g); }); fill(ctx, F, o, h, c - d); }
  else for (const [i, o] of O.entries()) fill(ctx, F, o, H[i], c + 0.03);
  B.use('stone'); B.pat = ctx.plain ?? 0;
  if (near) for (const o of O) {
    const r = o.w / 2, t = s.trim, w = o.trimW ?? 0.17;
    if (o.trim !== false && t) {
      const rise = o.rise ?? r, arc = o.arch ? Array.from({ length: (o.trimSeg ?? 10) + 1 }, (_, k) => { const a = Math.PI - (Math.PI * k) / (o.trimSeg ?? 10); return [o.u + r * Math.cos(a), o.y1 - rise + rise * Math.sin(a)]; }) : [[o.u - r, o.y1], [o.u + r, o.y1]];
      bandAlong(B, F, [[o.u - r, o.y0], ...arc, [o.u + r, o.y0]], w, 0.06, t, { c });
    }
    if (o.sill !== false && t && o.kind !== 'door') box(B, F, o.u - r - w - 0.05, o.u + r + w + 0.05, o.y0 - 0.16, o.y0, c, c + 0.16, t, 'fblrtd');
    if (o.hood) box(B, F, o.u - r - w - 0.12, o.u + r + w + 0.12, o.y1 + w, o.y1 + w + 0.16, c, c + 0.26, t, 'fblrtd');
  }
}

/** A band (string course, cornice) along the wall. */
export const band = ({ B, plain = 0 }, F, u0, u1, y0, y1, d, col, c = 0) => { B.F = F; B.use('stone'); B.pat = plain; box(B, F, u0, u1, y0, y1, c, c + d, col, 'flrtd'); };

/**
 * Hipped roof over the eaves rectangle: s = { u0, u1, c0, c1, y, slope, over, col, under, brackets, hips: [at u0, at u1] }. The ridge runs along the longer side.
 * `y` is the height of the tiles at the eaves, `over` how far they stand out from the wall. hips false: a gable, or another roof, stands there.
 */
export function hipRoof(ctx, F, s) {
  const { B, near } = ctx, { u0, u1, c0, c1, y } = s, L = u1 - u0, D = c1 - c0, along = s.along ?? (L >= D ? 'u' : 'c'), h = (along === 'u' ? D : L) / 2, top = s.top ?? y + h * s.slope, k = s.end ?? h;
  const [a, b] = s.hips ?? [true, true], P = (p, q, v) => (along === 'u' ? F(p, v, q) : F(q, v, p)), [p0, p1, q0, q1] = along === 'u' ? [u0, u1, c0, c1] : [c0, c1, u0, u1], qm = (q0 + q1) / 2, r0 = a ? p0 + k : p0, r1 = b ? p1 - k : p1, up = [0, 1, 0];
  B.F = F; B.use('roof'); B.pat = 0;
  for (const q of [q0, q1]) B.oquad(P(p0, q, y), P(p1, q, y), P(r1, qm, top), P(r0, qm, top), s.col, up);
  if (a) B.otri(P(p0, q0, y), P(p0, q1, y), P(r0, qm, top), s.col, up);
  if (b) B.otri(P(p1, q0, y), P(p1, q1, y), P(r1, qm, top), s.col, up);
  if (near) { // ridge and hip tiles
    const line = (m, n) => { const w = 0.13, d = [n[0] - m[0], n[2] - m[2]], l = Math.hypot(...d) || 1, x = (-d[1] / l) * w, z = (d[0] / l) * w, u = (v, e, f) => [v[0] + e * x, v[1] + f, v[2] + e * z]; for (const e of [-1, 1]) B.oquad(u(m, 0, 0.1), u(n, 0, 0.1), u(n, e, -0.03), u(m, e, -0.03), s.ridge ?? s.col, up); };
    line(P(r0, qm, top), P(r1, qm, top)); if (a) for (const q of [q0, q1]) line(P(p0, q, y), P(r0, qm, top)); if (b) for (const q of [q0, q1]) line(P(p1, q, y), P(r1, qm, top));
  }
  eaves(ctx, F, s);
}

/** Gutter board and boarded underside of an eaves rectangle, with rafter ends `brackets` m apart. */
export function eaves({ B, near }, F, { u0, u1, c0, c1, y, over = 0.9, under = rgb('#6a4c39'), brackets = 0, gutter = null, drop = 0.16 }) {
  B.F = F; B.use('paint'); B.pat = 0; const g = gutter ?? under;
  box(B, F, u0, u1, y - drop, y + 0.01, c0, c1, g, 'fblrd');
  if (!near || !brackets) return;
  const y1 = y - drop, y0 = y1 - 0.24, n = (l) => Math.max(1, Math.round(l / brackets));
  for (let i = 0, m = n(u1 - u0); i <= m; i++) { const u = u0 + 0.12 + ((u1 - u0 - 0.24) * i) / m; box(B, F, u - 0.07, u + 0.07, y0, y1, c1 - over, c1 - 0.15, under, 'flrd'); box(B, F, u - 0.07, u + 0.07, y0, y1, c0 + 0.15, c0 + over, under, 'blrd'); }
  for (let i = 0, m = n(c1 - c0); i <= m; i++) { const c = c0 + 0.12 + ((c1 - c0 - 0.24) * i) / m; box(B, F, u0 + 0.15, u0 + over, y0, y1, c - 0.07, c + 0.07, under, 'fbld'); box(B, F, u1 - over, u1 - 0.15, y0, y1, c - 0.07, c + 0.07, under, 'fbrd'); }
}

/** Iron railing along frame points [[u, c], …] at height y (or [u, c, y] each), h high. */
export function railing({ B, near }, F, pts, y, h, col, step = 0.3) {
  B.F = F; const m = B.use('paint'); B.pat = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, dy) => F(a[0] + (b[0] - a[0]) * t, (a[2] ?? y) + ((b[2] ?? y) - (a[2] ?? y)) * t + dy, a[1] + (b[1] - a[1]) * t), n = F.dir(-(b[1] - a[1]), 0, b[0] - a[0]);
    const strip = (t0, t1, y0, y1) => B.oquad(at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1), col, n);
    strip(0, 1, h - 0.06, h); strip(0, 1, 0.08, 0.12);
    if (!near) { strip(0, 1, 0.5, 0.56); continue; }
    B.oquad(at(0, h), at(1, h), F(...((p) => [p[0], (b[2] ?? y) + h, p[1] + 0.05])([b[0], b[1]])), F(a[0], (a[2] ?? y) + h, a[1] + 0.05), col, [0, 1, 0]);
    const k = Math.max(1, Math.round(L / step)); for (let j = 0; j <= k; j++) { const t = j / k, e = (j % 6 ? 0.011 : 0.028) / L; strip(Math.max(0, t - e), Math.min(1, t + e), 0, h); }
  }
  B.use(m);
}

/** The four walls of a rectangle [u0, u1, c0, c1]: frame seen from outside and length; 0 front (+c), 1 right, 2 back, 3 left. */
export const four = (F, [u0, u1, c0, c1]) => [[subFrame(F, u0, c1, 1, 0), u1 - u0], [subFrame(F, u1, c1, 0, -1), c1 - c0], [subFrame(F, u1, c0, -1, 0), u1 - u0], [subFrame(F, u0, c0, 0, 1), c1 - c0]];
export const inset = ([a, b, c, d], e) => [a + e, b - e, c + e, d - e];
/** n equal openings along a wall of length L, the first and the last m from its ends. */
export const row = (n, L, o, m = 1.9) => Array.from({ length: n }, (_, i) => ({ ...o, u: n < 2 ? L / 2 : m + ((L - 2 * m) * i) / (n - 1) }));

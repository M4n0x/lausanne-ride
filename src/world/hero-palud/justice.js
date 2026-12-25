// Palais de justice de Montbenon (w19, report 57). Owner: hero-palud.
// Measured in the 2025 laser survey (walls, cornices, roofs, landing, stairs); windows, columns, sculpture and colours from photos.
// Frame: u along the front (right = east when facing it), y up, c outward to the esplanade; u = 0 on the middle axis, c = 0 the wings' wall.
// - middle part: two storeys of columns, three doors, balcony with three arched windows, inscription, sculptures, slate dome on a square plan
// - wings with an attic behind dormers, corner pavilions under steep slate roofs, at the back a part with a pediment
// - in front: landing 493.5 m, stairs over the whole middle part between two lions, Guillaume Tell on his pedestal
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, planeFan, subFrame, makeFrame, inscription, rgb } from './geom.js';
import { zone, portalDoor } from './rumine.js';

export const PJ = {
  frame: { o: [-547.545, -700.117], n: [-0.309, 0.95106], t: [0.95106, 0.309] },
  base: 489.8, ground: 491.55, landing: 493.5, first: 503.4, cornice: 508.0,
  mid: { half: 7.8, c: 2.6, cols: [-7.2, -6.2, -2.25, 2.25, 6.2, 7.2], colC: 3.55, floor: 494.0, low: 502.3, high: 510.6, top: 512.1, attic: 513.3, back: -25.5, eave: 512.1, ridge: 515.1 },
  dome: { half: 7.3, c0: -10.0, c1: 1.6, top: 520.4, crest: 522.0, pole: 527.5 },
  wing: { c: 0, back: -22.85, attic: 510.9, roof: 511.0, ridge: 512.2 },
  pav: { u0: 21.0, u1: 28.1, c: 0.35, back: -26.0, top: 514.9, ridge: 515.6 },
  chimneys: { u: 7.95, c: -16.5, half: 0.85, top: 520.1 },
  stairs: { half: 5.9, wide: 7.6, c0: 5.9, c1: 10.9, n: 12, cheek: [5.95, 7.5], cheekC: 9.0, cheekY: 493.75 },
  tell: { u: 0, c: 27, y: 491.2, plinth: 495.0, top: 498.4 },
};
export const pjFrame = () => makeFrame(PJ.frame.o, PJ.frame.t, PJ.frame.n);

const ASHLAR = 1, RUSTIC = 2;
const K = {
  stone: rgb('#8b8c75'), light: rgb('#a3a28c'), column: rgb('#bdb8a4'), dark: rgb('#6d6f5e'), base: rgb('#85877a'), step: rgb('#a5a297'), figure: rgb('#a9a595'), marble: rgb('#dcdad2'),
  slate: rgb('#4b4247'), slateLight: rgb('#5a5056'), metal: rgb('#8e9297'), metalDark: rgb('#74787d'), iron: rgb('#26282a'), interior: rgb('#191a1b'), glass: rgb('#1d262b'), oak: rgb('#5b3526'),
};
const win = (uc, w, y0, ys, extra = {}) => ({ uc, w, y0, ys, depth: 0.28, back: 'window', ...extra });
const AXES = [9.9, 13.9, 17.8], PAIR = 24.55;

/** A long wall of three storeys: basement, ground floor, first floor, each with its string course; floors of windows at the axes `at`. */
function storeys(ctx, Fs, len, at, { pairs = [], base = PJ.base } = {}) {
  const { B, near } = ctx, J = PJ;
  B.F = Fs;
  zone(ctx, Fs, 0, len, base, 494.6, RUSTIC, K.base, at.concat(pairs).map((u) => win(u, 1.1, 492.7, 493.7)));
  zone(ctx, Fs, 0, len, 494.6, 502.6, near ? ASHLAR : 0, K.stone, at.concat(pairs).map((u) => win(u, 1.95, 496.2, 500.4, { frame: true })));
  zone(ctx, Fs, 0, len, 502.6, J.cornice, near ? ASHLAR : 0, K.stone, [...at.map((u) => win(u, 1.3, 503.95, 506.35, { frame: true, sill: true })), ...pairs.flatMap((u) => [-0.85, 0.85].map((d) => win(u + d, 1.05, 503.95, 506.35, { frame: true, sill: true })))]);
  B.use('stone'); B.pat = 0;
  if (!near) { box(B, Fs, -0.4, len + 0.4, J.cornice - 0.5, J.cornice, 0, 0.6, K.light, 'ftd'); box(B, Fs, 0, len, 502.7, J.first, 0, 0.25, K.light, 'ft'); return; }
  moulding(B, Fs, -0.12, len + 0.12, [[0, 494.45], [0.12, 494.5], [0.12, 494.68], [0, 494.72]], K.light);
  moulding(B, Fs, -0.3, len + 0.3, [[0, 502.35], [0.06, 502.4], [0.06, 502.85], [0.24, 503.05], [0.32, 503.2], [0.32, J.first]], K.light);
  moulding(B, Fs, -0.62, len + 0.62, [[0, 506.95], [0.07, 507.0], [0.07, 507.35], [0.25, 507.5], [0.62, 507.72], [0.62, J.cornice]], K.light);
  for (let u = 0.3; u < len; u += 0.62) box(B, Fs, u, u + 0.26, 507.38, 507.62, 0.07, 0.42, K.light, 'flrd');
  for (const u of at.concat(pairs)) {
    box(B, Fs, u - 1.3, u + 1.3, 500.95, 501.15, 0, 0.26, K.light, 'fblrtd'); box(B, Fs, u - 0.95, u + 0.95, 500.6, 500.95, 0, 0.08, K.light, 'flr');
    box(B, Fs, u - 0.95, u + 0.95, 495.1, 495.95, 0, 0.06, K.light, 'flr'); box(B, Fs, u - 1.15, u + 1.15, 495.98, 496.2, 0, 0.18, K.light, 'fblrtd');
  }
}

/** Round medallion between two windows of the first floor. */
const medallion = (B, Fs, u) => { const pts = (r) => Array.from({ length: 12 }, (_, k) => [u + r * Math.cos((k * Math.PI) / 6), 505.2 + r * 1.15 * Math.sin((k * Math.PI) / 6)]); bandAlong(B, Fs, pts(0.42).reverse(), 0.14, 0.12, K.light, { closed: true }); planeFan(B, Fs, pts(0.34), 0.08, K.dark); };

/** Dormer on the attic: stone front with a flat hood (or a little gable), at depth c. */
function dormer(B, F, uc, c, near, gable = false) {
  const w = 0.98, y0 = PJ.cornice, y1 = 510.35;
  B.use('stone'); B.pat = 0; B.F = F;
  if (near) { wallWithHoles(B, F, uc - w, uc + w, y0, y1, c, [rectOutline(uc - 0.6, uc + 0.6, y0 + 0.35, y1 - 0.4)], K.light, { depth: 0.22, revealCol: K.stone }); box(B, F, uc - w, uc + w, y0, y1, c - 1.7, c, K.light, 'lr'); } else box(B, F, uc - w, uc + w, y0, y1, c - 1.7, c, K.light, 'flr');
  B.use('glass'); box(B, F, uc - 0.6, uc + 0.6, y0 + 0.35, y1 - 0.4, c - 0.3, near ? c - 0.2 : c + 0.03, K.glass, 'f');
  if (near) { B.use('paint'); box(B, F, uc - 0.03, uc + 0.03, y0 + 0.35, y1 - 0.4, c - 0.2, c - 0.14, K.marble, 'flr'); box(B, F, uc - 0.6, uc + 0.6, y1 - 1.05, y1 - 0.99, c - 0.2, c - 0.15, K.marble, 'ftd'); }
  B.use('stone'); box(B, F, uc - w - 0.14, uc + w + 0.14, y1, y1 + 0.18, c - 1.9, c + 0.16, K.light, near ? 'flrtd' : 'flrt');
  if (gable) for (const [dc, col] of [[0.1, K.light]]) { B.otri(F(uc - w - 0.1, y1 + 0.18, c + dc), F(uc + w + 0.1, y1 + 0.18, c + dc), F(uc, y1 + 0.95, c + dc), col, F.dir(0, 0, 1)); for (const s of [-1, 1]) B.oquad(F(uc + s * (w + 0.1), y1 + 0.18, c + dc), F(uc, y1 + 0.95, c + dc), F(uc, y1 + 0.95, c - 2.1), F(uc + s * (w + 0.1), y1 + 0.18, c - 2.1), K.metal, [0, 1, 0]); }
}

function wings(B, F, near) {
  const J = PJ, W = J.wing, V = J.pav, M = J.mid, ctx = { B, near }, up = [0, 1, 0];
  for (const s of [-1, 1]) {
    const L = V.u0 - M.half, pw = V.u1 - V.u0;
    // front and back of the wing, front and back and outer side of the pavilion
    const front = s > 0 ? subFrame(F, M.half, W.c, 1, 0) : subFrame(F, -V.u0, W.c, 1, 0), at = AXES.map((u) => (s > 0 ? u - M.half : V.u0 - u));
    storeys(ctx, front, L, at);
    const rear = s > 0 ? subFrame(F, V.u0, W.back, -1, 0) : subFrame(F, -M.half, W.back, -1, 0); storeys(ctx, rear, L, at.map((u) => L - u));
    if (near) for (const Fs of [front, rear]) { B.use('stone'); B.pat = 0; for (const u of [11.9, 15.85, 19.7]) medallion(B, Fs, (Fs === front) === (s > 0) ? u - M.half : V.u0 - u); }
    const mid = pw / 2, pf = subFrame(F, s > 0 ? V.u0 : -V.u1, V.c, 1, 0), pb = subFrame(F, s > 0 ? V.u1 : -V.u0, V.back, -1, 0), D = V.c - V.back;
    storeys(ctx, pf, pw, [], { pairs: [mid] }); storeys(ctx, pb, pw, [], { pairs: [mid] });
    const ps = s > 0 ? subFrame(F, V.u1, V.c, 0, -1) : subFrame(F, -V.u1, V.back, 0, 1), bays = [0, 1, 2, 3, 4].map((k) => 3.9 + (k * (D - 7.8)) / 4);
    storeys(ctx, ps, D, bays);
    for (const [Fi, len] of [[s > 0 ? subFrame(F, V.u0, W.c, 0, 1) : subFrame(F, -V.u0, V.c, 0, -1), V.c - W.c], [s > 0 ? subFrame(F, V.u0, V.back, 0, 1) : subFrame(F, -V.u0, W.back, 0, -1), W.back - V.back]]) { B.F = Fi; B.use('stone'); B.pat = near ? ASHLAR : 0; box(B, Fi, 0, len, J.base, J.cornice, -0.1, 0, K.stone, 'f'); B.pat = 0; }
    // rusticated corners of the pavilions
    if (near) for (const [Fs, len] of [[pf, pw], [pb, pw], [ps, D]]) { B.F = Fs; B.use('stone'); B.pat = RUSTIC; for (const [a, b] of [[0, 1.0], [len - 1.0, len]]) { box(B, Fs, a, b, 494.75, 502.35, 0, 0.09, K.stone, 'flr'); } B.pat = 0; }
    // attic of the wing: slate slope with dormers, then the shallow metal roof
    B.F = F;
    const a = s * M.half, b = s * V.u0, q = (c0, y0, c1, y1, mat, col) => { B.use('paint'); B.oquad(F(a, y0, c0), F(b, y0, c0), F(b, y1, c1), F(a, y1, c1), col, up); };
    q(W.c - 0.45, J.cornice, W.c - 1.55, W.attic, 0, K.slate); q(W.back + 0.45, J.cornice, W.back + 1.55, W.attic, 0, K.slate);
    q(W.c + 0.6, J.cornice, W.c - 0.5, J.cornice + 0.02, 0, K.metalDark); q(W.back - 0.6, J.cornice, W.back + 0.5, J.cornice + 0.02, 0, K.metalDark);
    q(W.c - 1.5, W.roof, -12.4, W.ridge, 0, K.metal); q(W.back + 1.5, W.roof, -12.4, W.ridge, 0, K.metal);
    B.use('stone'); for (const u of AXES) dormer(B, F, s * u, W.c - 0.12, near);
    const Fr = subFrame(F, 0, W.back + 0.12, -1, 0); for (const u of AXES) dormer(B, Fr, -s * u, 0, near);
    if (near) { B.F = F; for (const u of [11.9, 15.85]) { const [x, , z] = F(s * u, 0, W.c + 0.05); B.use('stone'); revolve(B, x, z, [[0.2, 508.0], [0.12, 508.3], [0.3, 508.75], [0.26, 509.05], [0.05, 509.35]], 8, K.light, { cap: false }); } }
    // pavilion roof: steep slate, light hips, shallow top
    const o = 0.35, u0 = V.u0 - 0.25, R = [[u0, V.back - 0.1], [V.u1 + 0.1, V.c + 0.1]], T = [[V.u0 + 0.35, V.back + 2.0], [V.u1 - 2.15, V.c - 2.55]];
    const c4 = ([[p, r], [v, w]]) => [[s * p, w], [s * v, w], [s * v, r], [s * p, r]], lo = c4(R), hi = c4(T), ym = 511.2;
    B.F = F; B.use('paint');
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4, m = (i, t, d = 0) => { const g = t * t * (3 - 2 * t) * 0.35 + t * 0.65; return [lo[i][0] + (hi[i][0] - lo[i][0]) * g, J.cornice + 0.02 + (V.top - J.cornice) * t, lo[i][1] + (hi[i][1] - lo[i][1]) * g]; };
      const want = F.dir((lo[k][0] + lo[j][0]) / 2 - s * 24.6, 0.2, (lo[k][1] + lo[j][1]) / 2 + 12.8), n = near ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const [p, r, v, w] = [m(k, i / n), m(j, i / n), m(j, (i + 1) / n), m(k, (i + 1) / n)];
        B.oquad(F(...p), F(...r), F(...v), F(...w), K.slate, want);
        if (near) { const e = 0.16, dx = Math.sign(p[0] - s * 24.6) * 0.03, dz = Math.sign(p[2] + 12.8) * 0.03; for (const [hu, hc] of [[-e * Math.sign(p[0] - s * 24.6), 0], [0, -e * Math.sign(p[2] + 12.8)]]) B.oquad(F(p[0] + dx, p[1], p[2] + dz), F(p[0] + dx + hu, p[1], p[2] + dz + hc), F(w[0] + dx + hu, w[1], w[2] + dz + hc), F(w[0] + dx, w[1], w[2] + dz), K.metal, F.dir(p[0] - s * 24.6, 0.2, p[2] + 12.8)); }
      }
    }
    const [h0, h1, h2, h3] = hi, um = (h0[0] + h1[0]) / 2, Pt = (p, y = V.top) => F(p[0], y, p[1]), ca = [um, h0[1] - 2.4], cb = [um, h2[1] + 2.4];
    B.oquad(Pt(h1), Pt(h2), Pt(cb, V.ridge), Pt(ca, V.ridge), K.metal, up); B.oquad(Pt(h0), Pt(h3), Pt(cb, V.ridge), Pt(ca, V.ridge), K.metal, up); B.otri(Pt(h0), Pt(h1), Pt(ca, V.ridge), K.metal, up); B.otri(Pt(h2), Pt(h3), Pt(cb, V.ridge), K.metal, up);
    box(B, F, s > 0 ? V.u0 - 0.6 : -V.u1 - 0.62, s > 0 ? V.u1 + 0.62 : -V.u0 + 0.6, J.cornice - 0.02, J.cornice + 0.03, V.back - 0.62, V.c + 0.62, K.metalDark, 't');
    dormer(B, F, s * PAIR, V.c - 0.1, near, true); dormer(B, subFrame(F, 0, V.back + 0.1, -1, 0), -s * PAIR, 0, near, true);
    for (const u of bays) { const Fd = subFrame(ps, 0, -0.1, 1, 0); dormer(B, Fd, u, 0, near, true); }
  }
  // two tall chimneys on either side of the back part
  const C = J.chimneys;
  for (const s of [-1, 1]) {
    B.F = F; B.use('stone'); B.pat = near ? ASHLAR : 0; box(B, F, s * C.u - C.half, s * C.u + C.half, 510.5, C.top - 0.6, C.c - C.half, C.c + C.half, K.light, 'fblr'); B.pat = 0;
    box(B, F, s * C.u - C.half - 0.2, s * C.u + C.half + 0.2, 515.2, 515.5, C.c - C.half - 0.2, C.c + C.half + 0.2, K.stone, 'fblrtd');
    box(B, F, s * C.u - C.half - 0.22, s * C.u + C.half + 0.22, C.top - 0.6, C.top - 0.25, C.c - C.half - 0.22, C.c + C.half + 0.22, K.stone, 'fblrtd'); box(B, F, s * C.u - 0.6, s * C.u + 0.6, C.top - 0.25, C.top, C.c - 0.6, C.c + 0.6, K.dark, 'fblrt');
  }
}

/** Entablature round the front and the two sides of the middle part at the front plane c. */
function around(B, F, half, c, cb, prof, col) {
  const out = Math.max(...prof.map((p) => p[0]));
  moulding(B, F, -half - out, half + out, prof, col, { c });
  moulding(B, subFrame(F, half, c, 0, -1), 0, c - cb, prof, col); moulding(B, subFrame(F, -half, cb, 0, 1), 0, c - cb, prof, col);
}

function column(B, F, u, c, r, y0, y1, col, near, rich) {
  const [x, , z] = F(u, 0, c), h = y1 - y0, seg = near ? 14 : 6;
  box(B, F, u - r * 1.35, u + r * 1.35, y0, y0 + 0.22, c - r * 1.35, c + r * 1.35, col, 'fblrt');
  revolve(B, x, z, near ? [[r * 1.25, y0 + 0.22], [r * 1.28, y0 + 0.3], [r * 1.05, y0 + 0.42], [r, y0 + 0.5], [r, y0 + h * 0.35], [r * 0.86, y1 - (rich ? 0.85 : 0.5)], ...(rich ? [[r * 0.95, y1 - 0.8], [r * 0.92, y1 - 0.6], [r * 1.15, y1 - 0.5], [r * 1.0, y1 - 0.4], [r * 1.4, y1 - 0.2]] : [[r * 0.98, y1 - 0.44], [r * 0.92, y1 - 0.38], [r * 1.25, y1 - 0.2]])] : [[r, y0 + 0.2], [r * 0.88, y1 - 0.2]], seg, col, { cap: false });
  box(B, F, u - r * 1.35, u + r * 1.35, y1 - 0.2, y1, c - r * 1.35, c + r * 1.35, col, 'fblrd');
}

/** Standing or seated figure: a rough body of revolution with head and shoulders (seen from 20 m and more). */
function figure(B, F, u, c, y, h, near, seated = false) {
  const [x, , z] = F(u, 0, c), k = h / 3, w = seated ? 1.35 : 1;
  revolve(B, x, z, [[0.5 * k * w, y], [0.44 * k * w, y + h * 0.3], [0.32 * k * w, y + h * 0.52], [0.42 * k, y + h * 0.7], [0.36 * k, y + h * 0.8], [0.12 * k, y + h * 0.84], [0.2 * k, y + h * 0.9], [0.17 * k, y + h * 0.97], [0.03, y + h]], near ? 9 : 5, K.figure, { cap: false });
  if (near) for (const s of [-1, 1]) box(B, F, u + s * 0.45 * k - 0.1 * k, u + s * 0.45 * k + 0.1 * k, y + h * (seated ? 0.35 : 0.45), y + h * 0.76, c - 0.12 * k, c + 0.22 * k, K.figure, 'fblrt');
}

function middle(B, F, near) {
  const J = PJ, M = J.mid, H = M.half, ctx = { B, near }, up = [0, 1, 0], c = M.c, D = c - J.wing.c;
  const Fw = subFrame(F, -H, c, 1, 0), sh = (o) => ({ ...o, uc: o.uc + H });
  B.F = Fw;
  // the wall behind the columns: door and two latticed windows below, three arches above
  const door = 2.8, lat = [-4.4, 4.4];
  zone(ctx, Fw, 0, 2 * H, J.landing - 0.6, M.low + 0.9, near ? ASHLAR : 0, K.stone, [{ uc: 0, w: door, y0: J.landing, ys: 501.6, depth: 0.6, back: 'dark' }, ...lat.map((uc) => ({ uc, w: 2.4, y0: 496.2, ys: 501.4, depth: 0.45, back: 'dark', frame: true, sill: true }))].map(sh));
  zone(ctx, Fw, 0, 2 * H, M.low + 0.9, M.high + 0.3, near ? ASHLAR : 0, K.light, [-4.4, 0, 4.4].map((uc) => sh(win(uc, 2.05, 504.2, 507.3, { arch: true, depth: 0.4, frame: true, keystone: true }))));
  B.F = F; B.use('stone'); B.pat = 0;
  if (near) {
    B.use('paint');
    for (const u of lat) { const z = c - 0.2; for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) { const w = 0.03, x0 = u + i * 0.48, pts = []; let a = [x0 - s * 2.6, 496.2], b = [x0 + s * 2.6, 501.4]; const cl = (p, r, lim) => { const t = (lim - p[0]) / (r[0] - p[0]); return [lim, p[1] + (r[1] - p[1]) * t]; }; for (const lim of [u - 1.2, u + 1.2]) { const side = lim < u ? -1 : 1; if ((a[0] - lim) * side > 0 && (b[0] - lim) * side > 0) { a = null; break; } if ((a[0] - lim) * side > 0) a = cl(a, b, lim); else if ((b[0] - lim) * side > 0) b = cl(b, a, lim); } if (a) { pts.push([a[0] - w, a[1]], [b[0] - w, b[1]], [b[0] + w, b[1]], [a[0] + w, a[1]]); planeFan(B, F, pts, z, K.metalDark); } } }
    for (let i = -3; i <= 3; i++) box(B, F, i * 0.4 - 0.02, i * 0.4 + 0.02, 499.6, 501.6, c - 0.4, c - 0.36, K.metalDark, 'flr');
    B.use('stone'); box(B, F, -1.4, 1.4, 498.9, 499.6, c - 0.6, c - 0.25, K.stone, 'ftd'); portalDoor2(B, F, c - 0.55);
    bandAlong(B, F, [[-1.42, J.landing], [-1.42, 501.62], [1.42, 501.62], [1.42, J.landing]], 0.32, 0.1, K.light, { c });
  }
  // sides, up to the attic
  for (const s of [-1, 1]) {
    const Fs = s > 0 ? subFrame(F, H, c, 0, -1) : subFrame(F, -H, J.wing.c, 0, 1); B.F = Fs; B.use('stone'); B.pat = near ? ASHLAR : 0;
    box(B, Fs, 0, D, J.base, M.top, -0.1, 0, K.stone, 'f'); B.pat = 0;
    // above the wings' roof the block goes back to the dome's rear edge
    const Ft = s > 0 ? subFrame(F, H, J.wing.c, 0, -1) : subFrame(F, -H, J.dome.c0, 0, 1); B.F = Ft; box(B, Ft, 0, J.wing.c - J.dome.c0, J.cornice, M.top, -0.1, 0, K.light, 'f');
  }
  B.F = F;
  // landing and foot of the columns
  const p0 = J.landing, pt = 494.95;
  box(B, F, -H - 0.1, H + 0.1, J.base, M.floor, c - 0.2, c + 0.15, K.base, 'f');
  for (const g of [[-7.7, -5.7], [-2.85, -1.75], [1.75, 2.85], [5.7, 7.7]]) { B.pat = 0; box(B, F, g[0], g[1], p0 - 0.6, pt - 0.15, c, M.colC + 0.62, K.stone, 'flr'); box(B, F, g[0] - 0.08, g[1] + 0.08, pt - 0.15, pt, c, M.colC + 0.7, K.light, 'flrtd'); }
  for (const u of M.cols) { column(B, F, u, M.colC, 0.42, pt, M.low, K.stone, near, false); column(B, F, u, M.colC, 0.37, J.first + 0.35, M.high, K.column, near, true); if (near) box(B, F, u - 0.52, u + 0.52, J.first, J.first + 0.35, M.colC - 0.52, M.colC + 0.52, K.light, 'flrt'); }
  // entablatures; the balcony on the lower one
  const cf = M.colC + 0.45;
  box(B, F, -H, H, M.low, J.first - 0.1, c - 0.1, cf, K.light, 'flrtd');
  around(B, F, H, cf, c, [[0.02, 502.75], [0.1, 502.8], [0.1, 502.95], [0.4, 503.15], [0.55, 503.25], [0.55, J.first]], K.light);
  box(B, F, -H - 0.55, H + 0.55, J.first - 0.03, J.first, c - 0.1, cf + 0.55, K.light, 't');
  for (const [a, b] of [[-5.65, -2.7], [-1.8, 1.8], [2.7, 5.65]]) {
    const r = M.colC + 0.1; box(B, F, a, b, J.first, J.first + 0.16, r - 0.12, r + 0.12, K.marble, 'fbt'); box(B, F, a, b, J.first + 0.9, J.first + 1.06, r - 0.14, r + 0.14, K.marble, 'fbtd');
    if (near) for (let u = a + 0.2; u < b; u += 0.28) { const [x, , z] = F(u, 0, r); revolve(B, x, z, [[0.05, J.first + 0.16], [0.09, J.first + 0.38], [0.04, J.first + 0.7], [0.07, J.first + 0.9]], 5, K.marble, { cap: false }); } else box(B, F, a, b, J.first + 0.16, J.first + 0.9, r - 0.04, r, K.marble, 'fb');
  }
  // upper entablature: over the pairs of columns in front, set back between them, in front again over the three doors
  const ent = [[0.02, 511.45], [0.09, 511.5], [0.09, 511.62], [0.35, 511.82], [0.5, 511.92], [0.5, M.top]];
  box(B, F, -H, H, M.high, M.top, c - 0.1, c + 0.35, K.light, 'fd'); moulding(B, F, -H, H, ent, K.light, { c: c + 0.35 });
  for (const [a, b] of [[-H, -5.6], [-2.85, 2.85], [5.6, H]]) { box(B, F, a, b, M.high, M.top - 0.6, c, cf, K.light, 'flrd'); moulding(B, F, a - 0.45, b + 0.45, ent, K.light, { c: cf }); box(B, F, a - 0.45, b + 0.45, 511.9, M.top, c, cf, K.light, 'lr'); box(B, F, a, b, M.top, M.attic - 0.25, c - 1.2, cf - 0.1, K.stone, 'fblrt'); box(B, F, a - 0.12, b + 0.12, M.attic - 0.25, M.attic, c - 1.2, cf + 0.02, K.light, 'fblrtd'); }
  for (const s of [-1, 1]) { const Fs = s > 0 ? subFrame(F, H, cf, 0, -1) : subFrame(F, -H, J.dome.c0, 0, 1); moulding(B, Fs, 0, cf - J.dome.c0, ent, K.light); }
  if (near) inscription(B, F, 'PALAIS DE JUSTICE', 0, 510.92, 0.42, cf + 0.03, K.interior);
  box(B, F, -H, H, M.top, M.attic, c - 0.6, c - 0.1, K.stone, 'ft');
  // sculptures: seated Justice between two figures in the middle, pairs at the corners
  figure(B, F, 0, c + 0.45, M.attic, 3.9, near, true); figure(B, F, -1.35, c + 0.5, M.attic, 2.3, near, true); figure(B, F, 1.35, c + 0.5, M.attic, 2.3, near, true);
  if (near) { B.use('paint'); box(B, F, -0.92, -0.87, M.attic + 0.4, M.attic + 4.3, c + 0.7, c + 0.75, K.metalDark, 'fblrt'); B.use('stone'); }
  for (const s of [-1, 1]) for (const d of [-0.4, 0.4]) figure(B, F, s * 6.7 + d, c + 0.55, M.attic, 2.5, near);
  dome(B, F, near);

  // the part at the back: three tall arched windows under a pediment
  const Fb = subFrame(F, H, M.back, -1, 0), hi = near ? ASHLAR : 0, bc = [H - 4.6, H, H + 4.6]; B.F = Fb;
  zone(ctx, Fb, 0, 2 * H, J.base, 494.6, RUSTIC, K.base, []);
  zone(ctx, Fb, 0, 2 * H, 494.6, 502.6, hi, K.stone, bc.map((u) => win(u, 2.0, 496.2, 500.4, { frame: true })));
  zone(ctx, Fb, 0, 2 * H, 502.6, M.eave - 0.9, hi, K.light, bc.map((u) => win(u, 2.1, 504.2, 508.6, { arch: true, depth: 0.4, frame: true, keystone: true })));
  B.use('stone'); B.pat = 0;
  moulding(B, Fb, -0.3, 2 * H + 0.3, [[0, 502.35], [0.06, 502.4], [0.06, 502.85], [0.24, 503.05], [0.32, 503.2], [0.32, J.first]], K.light);
  moulding(B, Fb, -0.6, 2 * H + 0.6, [[0, 510.7], [0.08, 510.75], [0.08, 511.35], [0.3, 511.6], [0.6, 511.85], [0.6, M.eave]], K.light);
  B.pat = hi; B.otri(Fb(0, M.eave - 0.02, 0), Fb(2 * H, M.eave - 0.02, 0), Fb(H, M.ridge - 0.25, 0), K.light, Fb.dir(0, 0, 1)); B.pat = 0;
  for (const s of [-1, 1]) {
    const e = H + s * (H + 0.6); B.oquad(Fb(e, M.eave, 0.6), Fb(H, M.ridge, 0.6), Fb(H, M.ridge - 0.45, 0.6), Fb(e - s * 1.1, M.eave, 0.6), K.light, Fb.dir(0, 0, 1)); B.oquad(Fb(e - s * 1.1, M.eave, 0.6), Fb(H, M.ridge - 0.45, 0.6), Fb(H, M.ridge - 0.45, 0), Fb(e - s * 1.1, M.eave, 0), K.dark, [0, -1, 0]);
    const Fs = s > 0 ? subFrame(F, H, J.wing.back, 0, -1) : subFrame(F, -H, M.back, 0, 1); B.F = Fs; B.pat = hi; box(B, Fs, 0, J.wing.back - M.back, J.base, M.eave, -0.1, 0, K.stone, 'f'); B.pat = 0;
    const Fu = s > 0 ? subFrame(F, H, J.dome.c0, 0, -1) : subFrame(F, -H, M.back, 0, 1); B.F = Fu; const L = J.dome.c0 - M.back; box(B, Fu, 0, L, J.cornice, M.eave - 0.4, -0.1, 0, K.light, 'f'); moulding(B, Fu, 0, L, [[0, 511.5], [0.3, 511.7], [0.5, 511.9], [0.5, M.eave]], K.light);
    B.F = F; B.use('paint'); B.oquad(F(0, M.ridge, J.dome.c0), F(s * (H + 0.6), M.eave, J.dome.c0), F(s * (H + 0.6), M.eave, M.back - 0.6), F(0, M.ridge, M.back - 0.6), K.metal, up);
    if (near) for (let k = J.dome.c0 - 0.6; k > M.back; k -= 0.9) B.oquad(F(0, M.ridge + 0.03, k), F(s * (H + 0.6), M.eave + 0.03, k), F(s * (H + 0.6), M.eave + 0.03, k - 0.04), F(0, M.ridge + 0.03, k - 0.04), K.metalDark, up);
    B.use('stone'); if (near) figure(B, F, s * (H - 0.4), M.back - 0.2, M.eave, 1.7, near);
  }
  if (near) figure(B, F, 0, M.back - 0.2, M.ridge, 1.6, near);
}

/** Two leaves with round bosses, below the transom. */
function portalDoor2(B, F, c) {
  B.use('paint');
  for (const s of [-1, 1]) {
    const a = s < 0 ? -1.4 : 0.02, b = s < 0 ? -0.02 : 1.4; box(B, F, a, b, PJ.landing, 498.9, c, c + 0.08, K.oak, 'flr');
    for (const [y0, y1] of [[493.7, 494.9], [495.1, 496.4], [496.6, 498.6]]) { box(B, F, a + 0.18, b - 0.18, y0, y1, c + 0.08, c + 0.12, rgb('#6f4433'), 'flrtd'); if (y1 < 497) planeFan(B, F, Array.from({ length: 10 }, (_, k) => [(a + b) / 2 + 0.26 * Math.cos((k * Math.PI) / 5), (y0 + y1) / 2 + 0.26 * Math.sin((k * Math.PI) / 5)]), c + 0.14, K.interior); else { B.use('glass'); box(B, F, a + 0.3, b - 0.3, y0 + 0.15, y1 - 0.15, c + 0.12, c + 0.14, K.glass, 'f'); B.use('paint'); } }
  }
  B.use('stone');
}

/** Dome over a rectangle: slate, its four corners marked by light metal, iron crest and flag pole on the flat top. */
export const DOME_CURVE = [[0, 513.3], [0.05, 514.6], [0.2, 515.8], [0.55, 517.0], [1.1, 518.0], [2.0, 519.05], [3.0, 519.85], [3.7, 520.4]];
function dome(B, F, near) {
  const D = PJ.dome, cm = (D.c0 + D.c1) / 2, hc = (D.c1 - D.c0) / 2, hu = D.half, k = hc - 2.1, ku = hu - 3.6;
  const curve = near ? DOME_CURVE : DOME_CURVE.filter((_, i) => i % 2 === 0 || i === DOME_CURVE.length - 1), dm = 3.7;
  const at = ([d, y]) => ({ u: hu - (d / dm) * ku, c: hc - (d / dm) * k, y });
  B.F = F; B.use('paint');
  for (let i = 0; i + 1 < curve.length; i++) {
    const p = at(curve[i]), q = at(curve[i + 1]), col = K.slate;
    for (const s of [-1, 1]) {
      B.oquad(F(-p.u, p.y, cm + s * p.c), F(p.u, p.y, cm + s * p.c), F(q.u, q.y, cm + s * q.c), F(-q.u, q.y, cm + s * q.c), col, F.dir(0, 0.3, s));
      B.oquad(F(s * p.u, p.y, cm - p.c), F(s * p.u, p.y, cm + p.c), F(s * q.u, q.y, cm + q.c), F(s * q.u, q.y, cm - q.c), col, F.dir(s, 0.3, 0));
      for (const r of [-1, 1]) { const e = near ? 0.34 : 0.4, w = 0.05, a = (v, x, z) => F(s * (v.u + w) - s * x, v.y + 0.02, cm + r * (v.c + w) - r * z); B.oquad(a(p, 0, 0), a(p, e, 0), a(q, e, 0), a(q, 0, 0), K.metal, F.dir(0, 0.3, r)); B.oquad(a(p, 0, 0), a(p, 0, e), a(q, 0, e), a(q, 0, 0), K.metal, F.dir(s, 0.3, 0)); }
    }
  }
  const t = at(curve[curve.length - 1]);
  box(B, F, -t.u - 0.15, t.u + 0.15, t.y - 0.1, t.y + 0.25, cm - t.c - 0.15, cm + t.c + 0.15, K.metal, 'fblrt');
  // crest: rail with rosettes
  for (const [Fs, len] of [[subFrame(F, -t.u, cm + t.c, 1, 0), 2 * t.u], [subFrame(F, t.u, cm - t.c, -1, 0), 2 * t.u], [subFrame(F, t.u, cm + t.c, 0, -1), 2 * t.c], [subFrame(F, -t.u, cm - t.c, 0, 1), 2 * t.c]]) {
    B.F = Fs; box(B, Fs, 0, len, t.y + 0.95, t.y + 1.05, -0.05, 0.05, K.metal, 'fbtd');
    if (!near) { box(B, Fs, 0, len, t.y + 0.25, t.y + 1.3, -0.02, 0.02, K.metalDark, 'f'); continue; }
    const n = Math.round(len / 0.8); for (let i = 0; i < n; i++) { const u = ((i + 0.5) * len) / n; bandAlong(B, Fs, Array.from({ length: 8 }, (_, j) => [u + 0.2 * Math.cos((j * Math.PI) / 4), t.y + 0.6 + 0.24 * Math.sin((j * Math.PI) / 4)]).reverse(), 0.1, 0.04, K.metal, { closed: true }); planeFan(B, Fs, [[u - 0.22, t.y + 1.05], [u + 0.22, t.y + 1.05], [u + 0.12, t.y + 1.45], [u, D.crest], [u - 0.12, t.y + 1.45]], 0, K.metal); }
  }
  const [x, , z] = F(0, 0, cm); B.F = F; revolve(B, x, z, [[0.07, t.y], [0.05, D.pole]], 6, K.metal, { cap: false }); B.use('stone');
}

function forecourt(B, F, near) {
  const J = PJ, S = J.stairs, M = J.mid; B.F = F; B.use('stone'); B.pat = 0;
  box(B, F, -M.half - 0.1, M.half + 0.1, J.base, J.landing, M.c, S.c0, K.step, 'flrt');
  const rise = (J.landing - J.ground) / S.n, run = (S.c1 - S.c0) / (S.n - 1);
  for (let i = 1; i < S.n; i++) { const y = J.landing - i * rise, c = S.c0 + i * run, w = c > S.cheekC ? S.wide : S.half; box(B, F, -w, w, J.base, y, c - run, c, K.step, w === S.wide ? 'ftlr' : 'ft'); }
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? S.cheek : [-S.cheek[1], -S.cheek[0]], um = (a + b) / 2;
    B.pat = ASHLAR; box(B, F, a, b, J.base, S.cheekY, S.c0, S.cheekC, K.step, 'fblr'); B.pat = 0; box(B, F, a - 0.08, b + 0.08, S.cheekY, S.cheekY + 0.18, S.c0, S.cheekC + 0.08, K.light, 'fblrtd');
    lion(B, F, um, 7.35, S.cheekY + 0.18, near);
    lamp(B, F, s * 9.3, 9.6, J.ground - 0.05, near);
  }
  // Guillaume Tell: tall pedestal on two steps, the archer with his hat and crossbow
  const T = J.tell, w = 1.0;
  box(B, F, T.u - 1.9, T.u + 1.9, T.y - 0.6, T.y + 0.3, T.c - 1.9, T.c + 1.9, K.step, 'fblrt'); box(B, F, T.u - 1.5, T.u + 1.5, T.y + 0.3, T.y + 0.65, T.c - 1.5, T.c + 1.5, K.marble, 'fblrt');
  box(B, F, T.u - w, T.u + w, T.y + 0.65, T.plinth - 0.35, T.c - w, T.c + w, K.marble, 'fblr'); box(B, F, T.u - w - 0.2, T.u + w + 0.2, T.plinth - 0.35, T.plinth, T.c - w - 0.2, T.c + w + 0.2, K.marble, 'fblrtd');
  const [x, , z] = F(T.u, 0, T.c), n = near ? 10 : 5, y = T.plinth, h = T.top - y;
  for (const s of [-1, 1]) { const p = F(T.u + s * 0.22, 0, T.c + s * 0.12); revolve(B, p[0], p[2], [[0.17, y], [0.13, y + 0.1 * h], [0.17, y + 0.3 * h], [0.24, y + 0.5 * h]], n, K.marble, { cap: false }); }
  revolve(B, x, z, [[0.5, y + 0.4 * h], [0.36, y + 0.56 * h], [0.46, y + 0.74 * h], [0.4, y + 0.8 * h], [0.13, y + 0.83 * h], [0.2, y + 0.9 * h], [0.18, y + 0.94 * h], [0.32, y + 0.945 * h], [0.17, y + 0.97 * h], [0.05, y + h]], n, K.marble, { cap: false });
  box(B, F, T.u + 0.4, T.u + 0.62, y + 0.42 * h, y + 0.76 * h, T.c - 0.1, T.c + 0.2, K.marble, 'fblrt'); box(B, F, T.u - 0.75, T.u - 0.38, y + 0.55 * h, y + 0.72 * h, T.c - 0.1, T.c + 0.45, K.marble, 'fblrtd'); box(B, F, T.u - 0.8, T.u - 0.7, y + 0.2 * h, y + 0.95 * h, T.c + 0.3, T.c + 0.42, K.marble, 'fblrt');
  B.F = null;
}

/** A seated lion facing the esplanade. */
function lion(B, F, u, c, y, near) {
  const f = near ? 'fblrt' : 'fblrt', m = K.marble;
  box(B, F, u - 0.42, u + 0.42, y, y + 0.55, c - 1.1, c + 0.2, m, f); box(B, F, u - 0.36, u + 0.36, y + 0.5, y + 1.05, c - 0.55, c + 0.35, m, f);
  for (const s of [-1, 1]) box(B, F, u + s * 0.27 - 0.12, u + s * 0.27 + 0.12, y, y + 0.7, c + 0.2, c + 0.55, m, f);
  const [x, , z] = F(u, 0, c + 0.25); revolve(B, x, z, [[0.3, y + 0.85], [0.5, y + 1.05], [0.5, y + 1.35], [0.3, y + 1.6], [0.04, y + 1.68]], near ? 10 : 6, m, { cap: false });
  box(B, F, u - 0.17, u + 0.17, y + 1.0, y + 1.28, c + 0.5, c + 0.85, m, f);
}

/** Cast-iron lamp with a crown of white globes. */
function lamp(B, F, u, c, y, near) {
  const [x, , z] = F(u, 0, c); B.use('paint');
  revolve(B, x, z, [[0.26, y], [0.2, y + 0.5], [0.08, y + 0.7], [0.06, y + 3.6]], near ? 8 : 5, K.iron, { cap: false });
  const g = [[0, 0, 4.05], ...(near ? [0, 1, 2, 3].map((k) => [0.55 * Math.cos((k * Math.PI) / 2), 0.55 * Math.sin((k * Math.PI) / 2), 3.5]) : [])];
  for (const [du, dc, h] of g) { const p = F(u + du, 0, c + dc); revolve(B, p[0], p[2], [[0.02, y + h - 0.2], [0.17, y + h - 0.1], [0.2, y + h], [0.14, y + h + 0.14], [0.02, y + h + 0.2]], near ? 8 : 5, K.marble, { cap: false }); if (du || dc) box(B, F, Math.min(u, u + du) - 0.02, Math.max(u, u + du) + 0.02, y + h - 0.28, y + h - 0.22, Math.min(c, c + dc) - 0.02, Math.max(c, c + dc) + 0.02, K.iron, 'fblrtd'); }
  B.use('stone');
}

export function buildJustice(B, { lod = 'near' } = {}) {
  const near = lod === 'near', F = pjFrame();
  middle(B, F, near); wings(B, F, near); forecourt(B, F, near);
  B.F = null;
  return B;
}

/** What carries and stops the bicycle: { decks, circles, solids } in world metres. */
export function pjColliders() {
  const F = pjFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; };
  const J = PJ, S = J.stairs, M = J.mid, T = J.tell, rect = (a, b, c, d) => [xz(a, c), xz(b, c), xz(b, d), xz(a, d)];
  return {
    decks: [{ pts: [at(0, S.c1, J.ground), at(0, S.c0, J.landing), at(0, M.c, J.landing)], width: 2 * S.half + 0.1 }, { pts: [at(-M.half, 4.3, J.landing), at(M.half, 4.3, J.landing)], width: 3.3 }],
    circles: [{ p: xz(T.u, T.c), r: 1.9, y0: T.y - 1, y1: T.top }, ...[-1, 1].map((s) => ({ p: xz(s * 9.3, 9.6), r: 0.3, y0: 490, y1: 495 }))],
    solids: [
      ...[-1, 1].map((s) => ({ ring: rect(s * S.cheek[0], s * S.cheek[1], S.c0, S.cheekC), y0: J.base, y1: S.cheekY + 1.8 })),
      ...[[-7.7, -5.7], [-2.85, -1.75], [1.75, 2.85], [5.7, 7.7]].map(([a, b]) => ({ ring: rect(a, b, M.c, M.colC + 0.62), y0: J.base, y1: M.low })),
      { ring: rect(-M.half, M.half, J.wing.c, M.c), y0: J.base, y1: M.top },
    ],
  };
}

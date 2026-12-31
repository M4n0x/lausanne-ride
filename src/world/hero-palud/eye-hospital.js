// Eye hospital Jules-Gonin, the new wing along the Avenue de France (w28). Owner: hero-palud. Numbers and sources: eye-hospital-plan.js.
// A white box over a grey-green base. Before its two upper floors hangs a skin of glass, 67 cm before the wall with the windows, held by glass fins; a walkway of grating runs between the floors.
// Between box and base a ribbon of dark glass, set back; a white eye round the corner. Behind the wing a glazed link to the old hospital, which stays as surveyed.
import { box, rgb, hash, wallWithHoles, rectOutline } from './geom.js';
import { face, windows, deck, WIN, LOUVRE, SMOOTH, PLANTED } from './facade.js';
import { write, textWidth } from './capitole-text.js';
import { EH, ehFrame, ehWest, ehEast } from './eye-hospital-plan.js';

const K = {
  plaster: rgb('#d6d5d2'), under: rgb('#a5a6a5'), base: rgb('#8a8d82'), white: rgb('#f0f0ee'), coping: rgb('#d9d8d5'), slat: rgb('#e2e1de'), inner: rgb('#cfd4d5'), frame: rgb('#e9ecec'), blind: rgb('#eceeed'), tube: rgb('#c6d0d4'),
  skin: rgb('#7cc6f2'), fin: rgb('#80bfe4'), seam: rgb('#5d8b9e'), grate: rgb('#a9b8c0'), glass: rgb('#1d262b'), dark: rgb('#23292d'), bar: rgb('#30373b'), steel: rgb('#a3a3a8'), panel: rgb('#b5a89c'), rim: rgb('#c4b9b2'),
  door: rgb('#8b9193'), low: rgb('#5f6460'), high: rgb('#6c6356'), far: rgb('#a5cde0'), light: rgb('#39464d'), vent: rgb('#9a9c9b'),
};
const { skin: SK, ribbon: R, roof: RF } = EH, joint = (k) => SK.joint + SK.step * k;
// blinds of the first windows as in the photograph (share pulled down), the others by lot
const SEEN = [[0, 0, 0, 0, 1, 1, 1, 1, 1, 1], [0, 1, 0.78, 0.86, 1, 0.52, 0.5, 0.48, 1, 1]], blind = (row, k) => SEEN[row][k] ?? (hash(k, row, 5) < 0.42 ? 1 : hash(k, row, 5) < 0.62 ? 0.35 + 0.4 * hash(k, row, 9) : 0);

const paint = ({ B }, F, a, b, y0, y1, c, col) => { B.F = F; B.use('paint'); B.pat = 0; B.quad(F(a, y0, c), F(b, y0, c), F(b, y1, c), F(a, y1, c), col); };
const pane = ({ B }, F, a, b, y0, y1, c, kind = 0) => { B.F = F; B.use('glass'); B.pat = kind; B.quad(F(a, y0, c), F(b, y0, c), F(b, y1, c), F(a, y1, c), K.glass); B.pat = 0; };
const shape = ({ B }, F, P, c, col) => { B.F = F; B.use('paint'); B.pat = 0; wallWithHoles(B, F, 0, 0, 0, 0, c, [], col, { depth: 0, outline: P }); };
const flat = ({ B }, F, s0, s1, c0, c1, y, col, up = 1) => { B.F = F; B.use('paint'); B.pat = 0; B.oquad(F(s0, y, c0), F(s1, y, c0), F(s1, y, c1), F(s0, y, c1), col, [0, up, 0]); };
/** Frame round an opening, w wide. */
const rim = (ctx, F, [a, b, y0, y1], w, c, col) => { paint(ctx, F, a, a + w, y0, y1, c, col); paint(ctx, F, b - w, b, y0, y1, c, col); paint(ctx, F, a + w, b - w, y0, y0 + w, c, col); paint(ctx, F, a + w, b - w, y1 - w, y1, c, col); };

/** Behind the glass: the wall with its two rows of white windows, blinds before many of them, and the walkway. */
function gallery(ctx, F) {
  const { B } = ctx, c = SK.wall, [s0, s1] = SK.s, [y0, y1] = SK.y; face(ctx, F, s0, s1, y0, y1, c, K.inner, SMOOTH);
  for (const [s, d] of [[s0, 1], [s1, -1]]) { B.F = F; B.use('stone'); B.pat = SMOOTH; B.oquad(F(s, y0, c), F(s, y0, 0), F(s, y1, 0), F(s, y1, c), K.plaster, F.dir(d, 0, 0)); B.pat = 0; }
  flat(ctx, F, s0, s1, c, -0.02, y0, K.slat); flat(ctx, F, s0, s1, c, -0.02, y1, K.under, -1);
  B.F = F; B.use('paint'); box(B, F, s0, s1, SK.floor[0], SK.floor[1], c, -0.07, K.grate, 'ftd');
  EH.window.rows.forEach(([w0, w1], row) => { for (let k = 0; k < SK.n; k++) {
    const m = joint(k) + SK.step / 2, a = m - EH.window.w / 2, b = m + EH.window.w / 2, down = blind(row, k), e = w1 - (w1 - w0) * down;
    if (down < 1) { paint(ctx, F, a, b, w0, w1, c + 0.03, K.frame); pane(ctx, F, a + 0.11, b - 0.11, w0 + 0.1, w1 - 0.11, c + 0.045); }
    if (down > 0) paint(ctx, F, a - 0.01, b + 0.01, e - (down < 1 ? 0 : 0.03), w1 + 0.02, c + 0.09, K.blind);
    B.F = F; B.use('paint'); box(B, F, a - 0.05, b + 0.05, w1 + 0.03, w1 + 0.12, c, c + 0.12, K.tube, 'flrd');
  } });
}
/** The skin: panes with open joints on round fittings, a fin behind every joint, louvres over and under it. */
function skin(ctx, F) {
  const { B } = ctx, [s0, s1] = SK.s, [y0, y1] = SK.y, cuts = [s0, ...Array.from({ length: SK.n }, (_, k) => joint(k)), s1]; B.F = F;
  for (let i = 0; i + 1 < cuts.length; i++) { B.use('pane'); B.pat = -1; const t = 0.94 + 0.12 * hash(i, 3); B.quad(F(cuts[i], y0, -0.02), F(cuts[i + 1], y0, -0.02), F(cuts[i + 1], y1, -0.02), F(cuts[i], y1, -0.02), K.skin.map((v) => v * t)); B.pat = 0; }
  for (let k = 0; k < SK.n; k++) {
    const s = joint(k); B.use('pane'); B.pat = -1; B.quad(F(s, y0, -0.02 - SK.fin), F(s, y0, -0.03), F(s, y1, -0.03), F(s, y1, -0.02 - SK.fin), K.fin); B.pat = 0; paint(ctx, F, s - 0.009, s + 0.009, y0, y1, -0.012, K.seam);
    for (const y of [510.53, 508.79, 507.02, 506.76, 505.04, 503.24]) for (const d of [-0.11, 0.11]) paint(ctx, F, s + d - 0.035, s + d + 0.035, y - 0.035, y + 0.035, -0.005, K.white);
  }
  for (const [a, b] of [[SK.louvre[0], y0], [y1, SK.louvre[1]]]) face(ctx, F, s0, s1, a, b, -0.015, K.slat, LOUVRE, (u, y) => [((u - SK.joint) / SK.step) * 1.5, (y - a) * 3.6]);
}
/** The ribbon between box and base, set back; at both ends a white piece, and open round the corner. */
function ribbon(ctx, F) {
  const { near } = ctx, [y0, y1] = R.y, c = R.c, L = EH.long, cuts = [R.s[0], ...Array.from({ length: SK.n + 1 }, (_, k) => joint(k)).filter((s) => s < R.s[1] - 0.3), R.s[1]];
  if (near) for (let i = 0; i + 1 < cuts.length; i++) { pane(ctx, F, cuts[i], cuts[i + 1], y0, y1, c); paint(ctx, F, cuts[i] - 0.025, cuts[i] + 0.025, y0, y1, c + 0.025, K.bar); } else pane(ctx, F, R.s[0], R.s[1], y0, y1, c);
  for (const [a, b] of [[0, R.s[0]], [R.s[1], L]]) paint(ctx, F, a, b, y0, y1, c, K.white);
  for (const [s, d] of [[0, -1], [L, 1]]) { ctx.B.F = F; ctx.B.use('paint'); ctx.B.oquad(F(s, y0, c - 0.1), F(s, y0, c), F(s, y1, c), F(s, y1, c - 0.1), K.white, F.dir(d, 0, 0)); }
  flat(ctx, F, 0, L, c, 0, y0, K.coping); flat(ctx, F, 0, L, c, 0, y1, K.under, -1); paint(ctx, F, 0, L, y0 - 0.05, y0, 0.012, K.coping);
}
/** The base along the avenue with the garage door and the louvres of the cellar. */
function base(ctx, F) {
  const { B, near } = ctx, [a, b, y0, y1] = EH.garage, V = EH.vents; B.F = F; B.use('stone'); B.pat = SMOOTH;
  wallWithHoles(B, F, 0, EH.long, EH.foot, R.y[0], 0, [rectOutline(a, b, EH.foot, y1)], K.base, { depth: 0, outline: [[0, EH.foot], [a, EH.foot], [a, y1], [b, y1], [b, EH.foot], [EH.long, EH.foot], [EH.long, R.y[0]], [0, R.y[0]]] }); B.pat = 0;
  const d = 0.3; B.use('stone'); B.pat = SMOOTH; for (const [p, q, n] of [[[a, y0], [a, y1], [1, 0]], [[b, y0], [b, y1], [-1, 0]], [[a, y1], [b, y1], [0, -1]]]) B.oquad(F(...p, 0), F(...q, 0), F(...q, -d), F(...p, -d), K.base, F.dir(n[0], n[1], 0)); B.pat = 0;
  paint(ctx, F, a, b, y0, y1, -d, K.door); if (near) for (let i = 1; i < 5; i++) paint(ctx, F, a, b, 496.3 + i * 0.52 - 0.01, 496.3 + i * 0.52 + 0.01, -d + 0.008, K.bar);
  if (near) for (const s of V.s) face(ctx, F, s - V.w / 2, s + V.w / 2, V.y[0], V.y[1], 0.012, K.slat, LOUVRE, (u, y) => [0.4, (y - V.y[0]) * 4.2]);
}
/** One end of the wing: base, box, its windows, the half of the eye that belongs to it (`flip`: the corner lies at the right end). */
function end(ctx, F, W, flip, foot) {
  const { B, near } = ctx, L = EH.deep, u = (c) => (flip ? L + c : -c), holes = W.map((w) => rectOutline(u(w.c) - w.w / 2, u(w.c) + w.w / 2, w.y[0], w.y[1])), k = -R.c + 0.1; B.F = F;
  const [a, b] = flip ? [0, L - k] : [k, L]; B.use('stone'); B.pat = SMOOTH;
  B.quad(F(a, foot, 0), F(b, foot, 0), F(b, EH.box, 0), F(a, EH.box, 0), K.base); const [p, q] = flip ? [L - k, L] : [0, k]; B.quad(F(p, foot, 0), F(q, foot, 0), F(q, R.y[0], 0), F(p, R.y[0], 0), K.base);
  wallWithHoles(B, F, 0, L, EH.box, EH.coping, 0, near ? holes : [], K.plaster, { depth: 0.14, revealCol: K.plaster }); B.pat = 0;
  for (const w of W) { const r = [u(w.c) - w.w / 2, u(w.c) + w.w / 2, ...w.y], c = near ? -0.1 : 0.02; if (w.shut) { paint(ctx, F, ...r, c, K.panel); if (near) paint(ctx, F, r[0] + 0.06, r[1] - 0.06, r[3] - 0.5, r[3] - 0.42, c + 0.03, K.rim); } else pane(ctx, F, ...r, c - (near ? 0.04 : 0)); if (near) rim(ctx, F, r, 0.07, c + 0.02, K.rim); }
  if (near) paint(ctx, F, 0, L, EH.box - 0.025, EH.box, 0.004, K.dark);
}
/** One end of the glazed link: panes between posts and bars that stand out, coping. */
function link(ctx, F, L, { y: y0, bars }) {
  const { B, near } = ctx, y1 = 510.96, rows = [y0, ...bars.map((b) => b[0]), y1], n = Math.max(1, Math.round(L / EH.link.step)), w = L / n;
  if (!near) pane(ctx, F, 0, L, y0, y1, 0);
  else {
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) pane(ctx, F, i * w, (i + 1) * w, rows[j], rows[j + 1], 0);
    for (let i = 0; i <= n; i++) paint(ctx, F, Math.max(0, i * w - 0.035), Math.min(L, i * w + 0.035), y0, y1, 0.04, K.steel);
    for (const [y, d] of bars) { B.F = F; B.use('paint'); box(B, F, 0, L, y - 0.08, y + 0.02, 0, d, K.steel, 'ftd'); }
  }
  B.F = F; B.use('paint'); box(B, F, 0, L, y1, EH.top, -0.5, 0.12, K.coping, 'fd');
}
/** Roofs on two levels between white parapets, planted; skylights along the old hospital, two shafts. */
function roofs(ctx, F) {
  const { B, near } = ctx, L = EH.long, D = EH.deep, t = EH.top, { west: W, east: E } = EH.link, [p0, p1] = EH.link.parapet; B.F = F; B.use('paint'); B.pat = 0;
  const plate = (s0, s1, c0, c1) => flat(ctx, F, s0, s1, c0, c1, t, K.coping), drop = (P, y) => { for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]]; B.F = F; B.use('paint'); B.quad(F(a[0], y, a[1]), F(b[0], y, b[1]), F(b[0], t, b[1]), F(a[0], t, a[1]), K.coping); } };
  // parapets of the wing: front, both ends; curb and back wall of the lower roof; parapets of the link
  plate(-0.03, RF.step[0], RF.front, 0.03); plate(RF.step[0], L + 0.03, RF.highFront, 0.03); plate(-0.03, RF.west, -D, RF.front); plate(RF.east, L + 0.03, -D, RF.highFront);
  plate(RF.step[0], RF.step[1], RF.back, RF.highFront); plate(RF.west, RF.step[1], RF.link, RF.back);
  const a = W.s - 0.12 + p0, b = E.s - p1; plate(W.s - 0.12, a, W.c, -D); plate(b, E.s + 0.1, E.c, -D);
  const G = (P, y, col) => deck(ctx, F, P, y, col, PLANTED); G([[RF.west, RF.back], [RF.step[0], RF.back], [RF.step[0], RF.front], [RF.west, RF.front]], RF.low, K.low);
  drop([[RF.west, RF.front], [RF.west, RF.back], [RF.step[0], RF.back], [RF.step[0], RF.front], [RF.west, RF.front]], RF.low);
  G([[RF.step[1], RF.highFront], [RF.step[1], RF.link], [RF.west, RF.link], [RF.west, -D], [a, -D], [a, W.c], [26.7, W.c], [26.7, E.c], [b, E.c], [b, -D], [RF.east, -D], [RF.east, RF.highFront]], RF.high, K.high);
  drop([[RF.east, RF.highFront], [RF.step[1], RF.highFront], [RF.step[1], RF.link], [RF.west, RF.link], [RF.west, -D], [a, -D], [a, W.c]], RF.high); drop([[b, E.c], [b, -D], [RF.east, -D], [RF.east, RF.highFront]], RF.high);
  // coping: a white edge that stands out over the walls
  for (const [f, l] of [[F, L], [ehWest(), D], [ehEast(), D]]) { B.F = f; B.use('paint'); box(B, f, f === F ? -0.03 : 0, f === F ? l + 0.03 : l, EH.coping, t, -0.05, 0.03, K.coping, near ? 'fd' : 'f'); }
  const S = EH.lights, [s0, s1, c0, c1] = S.strip, n = near ? 30 : 1, tilt = (c) => S.tilt[0] + ((c1 - c) / (c1 - c0)) * (S.tilt[1] - S.tilt[0]); B.F = F;
  for (let i = 0; i < n; i++) { const p = s0 + ((s1 - s0) * i) / n, q = s0 + ((s1 - s0) * (i + 1)) / n, g = near ? 0.06 : 0; B.use('paint'); B.oquad(F(p, tilt(c0), c0), F(q, tilt(c0), c0), F(q, tilt(c1), c1), F(p, tilt(c1), c1), K.coping, [0, 1, 0]); B.oquad(F(p + g, tilt(c0 + 0.1) + 0.012, c0 + 0.1), F(q - g, tilt(c0 + 0.1) + 0.012, c0 + 0.1), F(q - g, tilt(c1 - 0.1) + 0.012, c1 - 0.1), F(p + g, tilt(c1 - 0.1) + 0.012, c1 - 0.1), K.light, [0, 1, 0]); }
  B.use('paint'); box(B, F, s0, s1, RF.high, tilt(c1), c1 - 0.02, c1, K.coping, 'f'); for (const [s, d] of [[s0, -1], [s1, 1]]) B.oquad(F(s, RF.high, c0), F(s, RF.high, c1), F(s, tilt(c1), c1), F(s, tilt(c0), c0), K.coping, F.dir(d, 0, 0));
  { const [x0, x1, z0, z1] = S.box; box(B, F, x0, x1, RF.high, S.y, z0, z1, K.coping, 'fblrt'); flat(ctx, F, x0 + 0.25, x1 - 0.25, z0 + 0.25, z1 - 0.25, S.y + 0.015, K.light); const [d0, d1, e0, e1] = S.duct; box(B, F, d0, d1, RF.high, S.y, e0, e1, K.vent, 'fblrt'); }
  for (const [x0, x1, z0, z1, y] of EH.vents2) { B.F = F; B.use('paint'); box(B, F, x0, x1, RF.high, y, z0, z1, K.vent, 'fblrt'); }
}

export function buildEyeHospital(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = ehFrame(), W = ehWest(), E = ehEast(), [s0, s1] = SK.s, [l0, l1] = SK.louvre;
  // the box along the avenue: a frame round the glass
  B.F = F; B.use('stone'); B.pat = SMOOTH; const q = (a, b, y0, y1) => B.quad(F(a, y0, 0), F(b, y0, 0), F(b, y1, 0), F(a, y1, 0), K.plaster); q(0, s0, EH.box, EH.coping); q(s1, EH.long, EH.box, EH.coping); q(s0, s1, EH.box, l0); B.pat = 0;
  if (near) { gallery(ctx, F); skin(ctx, F); }
  else { face(ctx, F, s0, s1, l0, l1, 0, K.far, SMOOTH); for (const [y0, y1] of EH.window.rows) windows(ctx, F, s0 + 0.5, s1, y0, y1, 0.03, SK.n, K.far, WIN); }
  ribbon(ctx, F); base(ctx, F); end(ctx, W, EH.west, true, EH.foot); end(ctx, E, EH.east, false, 498.4);
  for (const P of Object.values(EH.eye)) { shape(ctx, F, P, 0.015, K.white); shape(ctx, W, P.map(([d, y]) => [EH.deep - d, y]), 0.015, K.white); }
  if (near) for (const [text, y, w] of EH.text.lines) { const u0 = EH.text.s, k = w / textWidth(text, EH.text.h), G = Object.assign((u, h, c) => F(u0 + (u - u0) * k, h, c), { dir: F.dir, inv: F.inv, t: F.t, n: F.n, o: F.o }); B.F = F; B.use('paint'); B.pat = 0; write(B, G, text, u0, y, EH.text.h, 0.03, K.white, 0.034); }
  const { west, east } = EH.link; B.F = F; B.use('stone'); B.pat = SMOOTH; // the wing turns its corner beside the link, which stands half a metre back
  for (const [a, b, y] of [[0, west.s, EH.foot], [east.s, EH.long, 498.4]]) B.oquad(F(a, y, -EH.deep), F(b, y, -EH.deep), F(b, EH.coping, -EH.deep), F(a, EH.coping, -EH.deep), K.plaster, F.dir(0, 0, -1)); B.pat = 0;
  link(ctx, ehWest(west.s, west.c), -EH.deep - west.c, west); link(ctx, ehEast(east.s, -EH.deep), -EH.deep - east.c, east);
  roofs(ctx, F);
}

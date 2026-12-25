// The middle of the Palais de Rumine towards the Riponne, as photos show it (w19, report 69; heights checked against the laser: ledge of the base
// 515.9, plinth of the arcade 516.95, glass from 519.25, eaves 531.0-531.9, gable of the portal 514.5): rusticated base with the carved portal, arms and
// tablets, three arched windows between coupled columns, corner strips of long blocks, inscription, wooden eaves; the two granite columns
// with their bronze collars and beasts, the arches that tie them to the pavilion.
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, planeFan, subFrame, inscription, rgb, mix, hash } from './geom.js';
import { limb, blob, griffin, smallFigure } from './sculpt.js';

export const FC = {
  stone: rgb('#c2b395'), light: rgb('#cbbfa4'), dressed: rgb('#bcae92'), rustic: rgb('#b6ad99'), low: rgb('#97907f'), groove: rgb('#6b6354'), stained: rgb('#625c51'),
  white: rgb('#cfcac0'), reveal: rgb('#a89a7c'), granite: rgb('#b3a59b'), green: rgb('#4f7565'), pink: rgb('#a87b76'), wood: rgb('#6e5140'), woodDark: rgb('#4c382d'),
  bronze: rgb('#58917e'), bronzeDark: rgb('#35604f'), glass: rgb('#39434a'), frame: rgb('#2d2722'), oak: rgb('#5e3424'), oakDark: rgb('#3a2018'), banner: rgb('#8c2a31'), letters: rgb('#5d4f38'), tile: rgb('#8a4a36'),
};
/** Heights of the front, absolute. */
export const FY = { terrace: 503.8, door: 504.9, ledge: 509.5, base: 515.1, belt: 515.9, plinth: 516.95, sill: 519.25, spring: 523.4, impost: 523.0, impostTop: 523.8, string: 528.1, frieze: 528.45, friezeTop: 529.7, dentils: 530.0, eaves: 531.0, top: 531.9 };
const ROW = 0.56;                              // course of the masonry pattern 2 (index.js), counted from 0

/** Courses of rusticated blocks standing `d` proud of the wall, a groove between them; pieces(y) → [[ua, ub], …]. */
export function courses(B, F, y0, y1, d, col, pieces, { c = 0, tone = 0.12 } = {}) {
  const pat = B.pat; B.use('stone');
  for (let k = Math.round(y0 / ROW); (k + 1) * ROW <= y1 + 0.3; k++) {
    const a = Math.max(y0, k * ROW) + 0.03, b = Math.min(y1, (k + 1) * ROW) - 0.03; if (b - a < 0.15) continue;
    for (const [ua, ub] of pieces((a + b) / 2)) {
      const cl = mix(col, FC.groove, tone * hash(k, Math.round(ua * 3)));
      B.pat = 2; moulding(B, F, ua, ub, [[d - 0.06, a], [d, a + 0.07], [d, b - 0.07], [d - 0.06, b]], cl, { caps: false, c });
      B.pat = 0; box(B, F, ua, ub, a, b, c, c + d - 0.03, cl, 'lr');
      if (a > FY.terrace + 1.5) B.quad(F(ua, a - 0.06, c + 0.01), F(ub, a - 0.06, c + 0.01), F(ub, a, c + d - 0.06), F(ua, a, c + d - 0.06), FC.groove);
      else B.quad(F(ua, b, c + d - 0.06), F(ub, b, c + d - 0.06), F(ub, b, c), F(ua, b, c), FC.groove);
    }
  }
  B.pat = pat;
}

const arc = (uc, y, r, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI - (Math.PI * i) / n; return [uc + r * Math.cos(t), y + r * Math.sin(t)]; });
/** Opening with straight jambs from y0 to the springing ys and a round head. */
const opening = (uc, r, y0, ys, n = 16) => archOutline(uc - r, uc + r, y0, ys, n);
function jambs(B, F, h, c, depth, col) {
  for (let i = 1; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length]; B.quad(F(p[0], p[1], c), F(q[0], q[1], c), F(q[0], q[1], c - depth), F(p[0], p[1], c - depth), col); }
}
const relief = (F, u, y, c, s, depth = 1) => (x, yy, z) => F(u + x * s, y + yy * s, c + z * s * depth);

/** Oval shield in a frame of scrolls; `rich`: with the eagle above and the garlands of fruit on both sides. */
function cartouche(B, F, u, y, c, h, face, rich) {
  const M = relief(F, u, y, c, h, 0.8), stone = rich ? FC.white : FC.light, S = rich ? 9 : 6;
  blob(B, M, [0, 0.5, 0.02], rich ? [0.11, 0.21, 0.06] : [0.17, 0.27, 0.08], face, rich ? 14 : 9, rich ? 6 : 4);
  const r = rich ? [0.14, 0.24] : [0.21, 0.32], ring = Array.from({ length: S * 2 + 1 }, (_, i) => { const t = (Math.PI * i) / S; return [r[0] * Math.sin(t) * (1 + 0.12 * Math.cos(t)), 0.5 + r[1] * Math.cos(t), 0.05, 0.028, 0.03]; });
  limb(B, M, ring, 4, stone);
  for (const s of [-1, 1]) {
    limb(B, M, [[s * r[0] * 0.7, 0.5 + r[1], 0.05, 0.03], [s * r[0] * 1.35, 0.52 + r[1] * 0.9, 0.08, 0.045], [s * r[0] * 1.5, 0.5 + r[1] * 0.45, 0.06, 0.03], [s * r[0] * 1.15, 0.5 + r[1] * 0.3, 0.05, 0.02]], 5, stone);
    limb(B, M, [[s * r[0] * 0.4, 0.5 - r[1] * 1.25, 0.05, 0.03], [s * r[0] * 1.1, 0.5 - r[1] * 0.95, 0.08, 0.045], [s * r[0] * 1.3, 0.5 - r[1] * 0.4, 0.05, 0.02]], 5, stone);
    if (rich) for (let k = 0; k < 13; k++) {     // garland: leaves and fruit hanging from the scroll, thickest in the middle
      const t = k / 12, w = 0.055 * Math.sin(Math.PI * (0.15 + 0.8 * t)) + 0.02, x = 0.24 + 0.09 * Math.sin(Math.PI * t) + (hash(k, s + 3) - 0.5) * 0.13;
      blob(B, M, [s * x, 0.86 - 0.62 * t, 0.04 + 0.04 * hash(k, 5)], [w, w * (0.9 + 0.5 * hash(k, 8)), 0.055], mix(stone, FC.stained, 0.45 * hash(k, 12 + s)), 6, 4);
    }
  }
  if (rich) {
    limb(B, M, [[0, 0.78, 0.03, 0.05], [0, 0.88, 0.08, 0.065], [0, 0.96, 0.1, 0.05], [0.03, 0.99, 0.14, 0.02]], 6, stone);                  // the eagle between its wings
    for (const s of [-1, 1]) limb(B, M, [[s * 0.03, 0.86, 0.05, 0.03, 0.05], [s * 0.15, 0.95, 0.05, 0.02, 0.055], [s * 0.21, 0.9, 0.04, 0.01, 0.03]], 5, stone);
    limb(B, M, [[0, 0.27, 0.05, 0.05], [0, 0.18, 0.06, 0.075, 0.05], [0, 0.07, 0.05, 0.05], [0, 0.0, 0.03, 0.01]], 6, stone);
  } else limb(B, M, [[-0.12, 0.93, 0.04, 0.02], [0, 0.99, 0.07, 0.045], [0.12, 0.93, 0.04, 0.02]], 5, stone);
}

/** Tablet of green marble in a moulded frame between two standing figures (founders' inscriptions). */
function tablet(B, F, u, near) {
  B.use('stone'); B.pat = 0;
  box(B, F, u - 2.85, u + 2.85, 507.0, 507.45, 0, 0.42, FC.white, 'fblrtd'); box(B, F, u - 2.5, u + 2.5, 507.45, 509.5, 0, 0.2, FC.white, 'fblrt');
  bandAlong(B, F, [[u - 2.2, 507.7], [u - 2.2, 509.2], [u + 2.2, 509.2], [u + 2.2, 507.7]], 0.14, 0.3, FC.white, { closed: true });
  box(B, F, u - 2.6, u + 2.6, 509.5, 509.72, 0, 0.34, FC.white, 'fblrtd');
  B.use('paint'); box(B, F, u - 2.18, u + 2.18, 507.72, 509.18, 0.2, 0.23, FC.green, 'f');
  if (near) for (let k = 0; k < 6; k++) { const w = 1.5 + 0.4 * hash(k, 77), y = 508.95 - k * 0.21; box(B, F, u - w, u + w, y, y + 0.05, 0.23, 0.232, mix(FC.green, FC.white, 0.35), 'f'); }   // the lines of the inscription, not to be read from below
  B.use('stone');
  for (const s of [-1, 1]) smallFigure(B, relief(F, u + s * 2.95, 507.0, 0.42, 1, 0.9), 2.45, FC.white, { arm: -s });
  cartouche(B, F, u, 509.55, 0.25, 0.75, FC.white, false);
}

function portal(B, F, mid) {
  const D = FY.door, S = FC.dressed;
  B.use('stone'); B.pat = 0;
  // outer arch, wall behind it with lunette and door
  const out = opening(mid, 2.05, 503.6, 510.15); jambs(B, F, out, 0.1, 0.55, FC.reveal);
  box(B, F, mid - 2.35, mid + 2.35, 503.6, 511.75, 0, 0.1, S, 'lr');
  wallWithHoles(B, F, mid - 2.35, mid + 2.35, 503.6, 512.3, 0.1, [out.map(([u, y]) => [u, Math.max(y, 503.61)])], S, { depth: 0 });
  bandAlong(B, F, arc(mid, 510.15, 1.62), 0.42, 0.12, FC.light, { c: 0.1 });
  const lun = opening(mid, 1.55, 510.1, 510.12), door = rectOutline(mid - 1.22, mid + 1.22, D - 0.02, 509.0);
  wallWithHoles(B, F, mid - 2.05, mid + 2.05, 503.6, 512.25, -0.45, [lun, door], S, { depth: 0.3, revealCol: FC.reveal });
  bandAlong(B, F, [[mid - 1.22, D], [mid - 1.22, 509.0], [mid + 1.22, 509.0], [mid + 1.22, D]], 0.24, 0.1, FC.light, { c: -0.45 });
  box(B, F, mid - 1.7, mid + 1.7, 509.55, 509.9, -0.45, -0.12, FC.light, 'fblrtd');
  box(B, F, mid - 2.05, mid + 2.05, 503.6, D, -0.8, 0.12, S, 't');
  B.use('paint');
  planeFan(B, F, lun, -0.75, rgb('#4a1f18'));
  for (let k = -5; k <= 5; k++) { const h = Math.sqrt(1.5 ** 2 - (k * 0.27) ** 2); box(B, F, mid + k * 0.27 - 0.015, mid + k * 0.27 + 0.015, 510.12, 510.12 + h, -0.74, -0.7, FC.frame, 'flr'); }   // iron grille
  for (const r of [0.5, 1.0]) bandAlong(B, F, arc(mid, 510.12, r, 12), 0.035, 0.04, FC.frame, { c: -0.74 });
  for (const s of [-1, 1]) {
    const a = s < 0 ? mid - 1.22 : mid + 0.01, b = s < 0 ? mid - 0.01 : mid + 1.22;
    box(B, F, a, b, D, 509.0, -0.74, -0.7, FC.oak, 'flr');
    for (const [ya, yb] of [[D + 0.25, D + 1.1], [D + 1.3, D + 3.0], [D + 3.2, D + 3.9]]) { box(B, F, a + 0.18, b - 0.18, ya, yb, -0.7, -0.69, FC.oakDark, 'f'); box(B, F, a + 0.24, b - 0.24, ya + 0.06, yb - 0.06, -0.69, -0.65, FC.oak, 'flrtd'); }
  }
  B.use('stone');
  // white marble columns on carved drums and pedestals
  for (const s of [-1, 1]) {
    const u = mid + s * PORTAL.u, p = F(u, 0, PORTAL.c), w = PORTAL.half;
    box(B, F, u - w, u + w, 503.6, 504.7, PORTAL.c - w, PORTAL.c + w, FC.white, 'fblrt'); box(B, F, u - w + 0.12, u + w - 0.12, 504.7, 505.85, PORTAL.c - w + 0.12, PORTAL.c + w - 0.12, FC.white, 'fblrt');
    revolve(B, p[0], p[2], [[0.52, 505.85], [0.54, 505.95], [0.42, 506.1], [0.4, 506.25], [0.42, 507.3], [0.52, 507.45], [0.55, 507.6], [0.44, 507.7], [0.41, 507.8], [0.36, 507.95], [0.32, 510.9], [0.36, 510.98], [0.33, 511.05], [0.44, 511.45]], 18, FC.white, { cap: false });
    box(B, F, u - 0.5, u + 0.5, 511.45, 511.7, PORTAL.c - 0.5, PORTAL.c + 0.5, FC.light, 'fblrtd');
    const M = relief(F, u, 506.2, PORTAL.c, 1);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI; blob(B, M, [0.44 * Math.cos(a), 0.62 + 0.12 * Math.sin(a * 3), 0.42 * Math.sin(a)], k === 2 ? [0.17, 0.25, 0.14] : [0.13, 0.13, 0.09], k === 2 ? FC.low : FC.white, 7, 5); }   // lion's head and garland
    box(B, F, u - 0.42, u + 0.42, 503.6, 511.7, 0, 0.32, S, 'flr');                                      // pilaster behind
    box(B, F, u - 0.5, u + 0.5, 511.35, 511.7, 0, 0.4, FC.light, 'flrd');
  }
  // entablature over the columns, gable
  const w = 3.2, c1 = 1.95;
  box(B, F, mid - w, mid + w, 511.7, 512.55, 0, c1 - 0.12, S, 'flrd');
  moulding(B, F, mid - w - 0.05, mid + w + 0.05, [[c1 - 0.12, 512.5], [c1 + 0.05, 512.65], [c1 + 0.2, 512.72], [c1 + 0.2, 512.9]], FC.light);
  for (let u = mid - w + 0.12; u < mid + w; u += 0.31) box(B, F, u, u + 0.16, 512.36, 512.52, c1 - 0.12, c1, FC.light, 'flrd');
  planeFan(B, F, [[mid - w, 512.9], [mid + w, 512.9], [mid, 514.2]], c1 - 0.45, S);
  for (const s of [-1, 1]) {
    const e = [mid + s * (w + 0.35), 512.9], a = [mid, 514.3], N = F.dir(0, 1, 0.2), up = 0.27;
    const P = (q, dy, c) => F(q[0], q[1] + dy, c);
    B.oquad(P(e, 0, c1 + 0.2), P(a, 0, c1 + 0.2), P(a, up, c1 + 0.25), P(e, up, c1 + 0.25), FC.light, F.dir(0, 0, 1));
    B.oquad(P(e, up, c1 + 0.25), P(a, up, c1 + 0.25), P(a, up, 0), P(e, up, 0), FC.stained, N);
    B.oquad(P(e, 0, c1 + 0.2), P(a, 0, c1 + 0.2), P(a, 0, c1 - 0.45), P(e, 0, c1 - 0.45), S, F.dir(0, -1, 0));
    B.oquad(P(e, 0, 0), P(e, up, 0), P(e, up, c1 + 0.25), P(e, 0, c1 + 0.2), FC.light, F.dir(s, 0, 0));
    limb(B, relief(F, mid, 510.4, 0.35, 1), [[s * 1.3, 1.55, 0, 0.16], [s * 1.75, 1.05, 0, 0.13], [s * 1.9, 0.4, 0, 0.09], [s * 1.95, -0.3, 0, 0.04]], 6, FC.dressed);     // snakes in the spandrels
  }
  cartouche(B, F, mid, 512.75, c1 - 0.3, 1.5, FC.light, false);
}
/** Pedestals of the portal's columns, from the middle of the front and from its wall (m). */
export const PORTAL = { u: 2.65, c: 1.35, half: 0.68 };

function arcade(B, F, mid) {
  const ys = 523.77, wins = [-1, 0, 1].map((k) => mid + k * 6.1);
  B.use('stone'); B.pat = 1;
  wallWithHoles(B, F, 2.95, 2 * mid - 2.95, FY.plinth, FY.string, 0, wins.map((u) => opening(u, 2.02, FY.sill, ys)), FC.stone, { depth: 0 });
  B.pat = 0;
  for (const u of wins) {
    const o = opening(u, 2.02, FY.sill, ys), h = opening(u, 1.615, FY.sill + 0.02, FY.spring);
    jambs(B, F, o, 0, 0.45, FC.reveal);
    wallWithHoles(B, F, u - 2.02, u + 2.02, FY.sill, ys + 2.02, -0.45, [h], FC.stone, { depth: 0, outline: o }); jambs(B, F, h, -0.45, 0.4, FC.reveal);
    bandAlong(B, F, arc(u, FY.spring, 1.63), 0.3, 0.08, FC.light, { c: -0.45 });
    bandAlong(B, F, arc(u, ys, 2.03), 0.5, 0.16, FC.light); bandAlong(B, F, arc(u, ys, 2.5), 0.4, 0.3, FC.dressed);
    for (let i = 1; i < 18; i++) { const t = (Math.PI * i) / 18, x = u + 2.55 * Math.cos(t), y = ys + 2.55 * Math.sin(t); box(B, F, x - 0.06, x + 0.06, y - 0.06, y + 0.06, 0.16, 0.24, FC.reveal, 'f'); }
    B.use('glass'); planeFan(B, F, h, -0.85, FC.glass); B.use('paint');
    const bar = (a, b, y0, y1) => box(B, F, u + a, u + b, y0, y1, -0.85, -0.76, FC.frame, 'flrtd');
    for (const s of [-1, 1]) bar(s * 1.07 - 0.05, s * 1.07 + 0.05, FY.sill, FY.spring + 1.2);
    bar(-1.615, 1.615, FY.spring - 0.1, FY.spring + 0.02); bar(-1.615, 1.615, FY.sill, FY.sill + 0.12); for (const s of [-1, 1]) bar(s * 1.56 - 0.05, s * 1.56 + 0.05, FY.sill, FY.spring);
    bandAlong(B, F, arc(u, FY.spring, 1.5), 0.115, 0.09, FC.frame, { c: -0.85 });
    B.use('stone');
    moulding(B, F, u - 2.3, u + 2.3, [[0, FY.sill - 0.35], [0.2, FY.sill - 0.25], [0.28, FY.sill - 0.2], [0.28, FY.sill]], FC.dressed);
    bandAlong(B, F, [[u - 1.75, 517.35], [u - 1.75, 518.6], [u + 1.75, 518.6], [u + 1.75, 517.35]], 0.1, 0.08, FC.dressed, { closed: true });
    // keystone: a carved mask under a small slab
    box(B, F, u - 0.34, u + 0.34, 526.15, 527.1, 0, 0.42, FC.dressed, 'fblrd'); box(B, F, u - 0.46, u + 0.46, 527.1, 527.35, 0, 0.55, FC.light, 'fblrtd');
    blob(B, relief(F, u, 526.6, 0.42, 1), [0, 0, 0], [0.26, 0.36, 0.2], FC.light, 8, 5);
  }
  const shaft = (u) => {
    const p = F(u, 0, 0.42);
    revolve(B, p[0], p[2], [[0.44, FY.plinth], [0.46, 517.08], [0.37, 517.25], [0.36, 518.55], [0.42, 518.66], [0.34, 518.88], [0.29, 522.45], [0.34, 522.52], [0.31, 522.6], [0.42, 522.85], [0.44, 523.0]], 10, FC.stone, { cap: false });
  };
  const block = (a, b) => {
    box(B, F, a, b, FY.impost, 523.45, 0, 0.82, FC.dressed, 'flrd');
    moulding(B, F, a - 0.02, b + 0.02, [[0.82, 523.42], [0.95, 523.55], [1.02, 523.6], [1.02, FY.impostTop]], FC.light);
    box(B, F, a, b, FY.plinth, 517.02, 0, 0.92, FC.dressed, 'flrt');
  };
  for (const s of [-1, 1]) {
    for (const d of [-0.5, 0.5]) shaft(mid + s * 3.05 + d);
    block(mid + s * 3.05 - 1.02, mid + s * 3.05 + 1.02);
    const e = mid + s * 8.75, a = mid + s * 9.25, b = mid + s * 10.42;
    shaft(e); box(B, F, Math.min(a, b), Math.max(a, b), FY.plinth, FY.impost, 0, 0.5, FC.light, 'flr'); block(Math.min(e - s * 0.5, b + s * 0.05), Math.max(e - s * 0.5, b + s * 0.05));
    cartouche(B, F, mid + s * 3.05, 525.55, 0.05, 2.0, FC.light, false); cartouche(B, F, mid + s * 9.2, 525.6, 0.05, 2.0, FC.light, false);
  }
  // three flagstaffs over the middle window's parapet
  B.use('paint');
  for (const [x, l] of [[-2.0, 0.9], [0, 1.6], [2.0, 0.9]]) limb(B, relief(F, mid, 517.9, 0.3, 1), [[0, 0, 0, 0.05], [x * 0.5, 1.3, l * 0.5, 0.04], [x, 2.6, l, 0.03]], 5, FC.woodDark);
  B.use('stone');
}

/** Wooden eaves on pairs of brackets, under the tiled edge. */
export function eaves(B, F, u0, u1, a, b, out = 2.15) {
  B.use('paint');
  const y0 = FY.eaves, y1 = FY.top;
  box(B, F, u0, u1, y1 - 0.28, y1 - 0.22, 0, out, FC.wood, 'd'); box(B, F, u0, u1, y1 - 0.42, y1 - 0.06, out - 0.12, out, FC.wood, 'fb');
  box(B, F, a, b, y0 + 0.3, y1 - 0.28, 0, 0.3, FC.woodDark, 'fd');
  const n = Math.max(1, Math.round((b - a) / 2.12)), p = (b - a) / n;
  for (let i = 0; i <= n; i++) {
    const u = a + i * p;
    for (const [w, y, l] of [[0.15, y1 - 0.5, out - 0.2], [0.13, y1 - 0.74, 1.25]]) box(B, F, u - w, u + w, y, y + 0.24, 0, l, FC.wood, 'fblrd');
    box(B, F, u - 0.17, u + 0.17, y0 - 0.1, y0 + 0.4, 0, 0.42, FC.wood, 'fblrd');
    if (i < n) for (let k = 1; k < 4; k++) box(B, F, u + (k * p) / 4 - 0.05, u + (k * p) / 4 + 0.05, y1 - 0.4, y1 - 0.28, 0.2, out - 0.15, FC.woodDark, 'dlr');
  }
  B.use('roof'); B.uvp = (q) => { const r = F.inv(q); return [r[0], r[2] * 1.05]; };
  B.quad(F(u0, y1 + 0.24, 0), F(u0, y1 - 0.02, out + 0.1), F(u1, y1 - 0.02, out + 0.1), F(u1, y1 + 0.24, 0), FC.tile); B.uvp = null; B.use('stone');
}

/** Wall of the pavilion over the base: string, frieze, teeth under the eaves (front and sides). */
function upperBands(B, F, a, b) {
  moulding(B, F, a, b, [[0, FY.string - 0.05], [0.16, FY.string + 0.05], [0.16, FY.string + 0.22]], FC.dressed);
  moulding(B, F, a, b, [[0, 529.8], [0.14, 529.9], [0.14, FY.dentils + 0.1]], FC.light);
  for (let u = a + 0.1; u < b - 0.2; u += 0.46) box(B, F, u, u + 0.24, FY.dentils + 0.1, FY.dentils + 0.38, 0, 0.22, FC.light, 'fd');
  moulding(B, F, a, b, [[0.0, FY.dentils + 0.38], [0.3, FY.dentils + 0.5], [0.34, FY.dentils + 0.7], [0.34, FY.eaves + 0.1]], FC.dressed);
}
function baseBands(B, F, a, b) {
  B.use('stone'); B.pat = 0;
  moulding(B, F, a, b, [[0.2, FY.ledge], [0.3, FY.ledge + 0.1], [0.3, FY.ledge + 0.32], [0.16, FY.ledge + 0.42]], FC.dressed);
  moulding(B, F, a, b, [[0, FY.base - 0.08], [0.14, FY.base], [0.14, FY.base + 0.3], [0.34, FY.base + 0.5], [0.46, FY.base + 0.56], [0.46, FY.belt]], FC.dressed);
  box(B, F, a, b, FY.belt, FY.plinth - 0.12, 0, 0.12, FC.light, 'flrt'); box(B, F, a, b, FY.plinth - 0.12, FY.plinth, 0, 0.18, FC.dressed, 'flrtd');
}

export function pavilionFront({ B, near }, F, len) {
  const mid = len / 2;
  B.F = F; B.use('stone'); B.pat = 2;
  if (!near) {
    box(B, F, 0, len, 502.4, FY.base, -0.01, 0.1, FC.rustic, 'f'); B.pat = 0; box(B, F, 0, len, FY.base, FY.belt, 0, 0.4, FC.dressed, 'ftd'); box(B, F, 0, len, FY.belt, FY.top - 0.5, -0.01, 0, FC.stone, 'f');
    box(B, F, mid - 3.3, mid + 3.3, 511.7, 513.6, 0, 2, FC.dressed, 'flrtd'); box(B, F, -2.1, len + 2.1, FY.top - 0.45, FY.top, 0, 2.15, FC.wood, 'fd');
    for (const s of [-1, 1]) box(B, F, mid + s * 2.65 - 0.35, mid + s * 2.65 + 0.35, 503.6, 511.7, 1, 1.7, FC.white, 'flr');
    for (const k of [-1, 0, 1]) planeFan(B, F, opening(mid + k * 6.1, 1.65, FY.sill, FY.spring, 6), 0.03, FC.glass);
    planeFan(B, F, opening(mid, 1.5, FY.door, 510.1, 6), 0.03, FC.oakDark);
    return;
  }
  // base: wall behind, courses proud of it
  B.pat = 0; wallWithHoles(B, F, 0, len, 501.8, FY.base, 0, [opening(mid, 2.05, 503.0, 510.15)], FC.groove, { depth: 0 });
  const both = (g) => [[-0.1, mid - g], [mid + g, len + 0.1]];
  courses(B, F, 503.4, 504.2, 0.22, FC.white, () => both(3.1), { tone: 0 }); courses(B, F, 504.2, FY.ledge, 0.16, FC.low, () => both(3.1), { tone: 0.5 });
  courses(B, F, FY.ledge + 0.42, FY.base - 0.08, 0.13, FC.rustic, (y) => (y < 512.9 ? both(2.35) : y < 514.5 ? both(3.4 * (514.5 - y) / 1.6 + 0.2) : [[-0.1, len + 0.1]]));
  for (const [a, b] of both(3.05)) moulding(B, F, a, b, [[0.2, FY.ledge], [0.3, FY.ledge + 0.1], [0.3, FY.ledge + 0.32], [0.16, FY.ledge + 0.42]], FC.dressed);
  moulding(B, F, -0.3, len + 0.3, [[0, FY.base - 0.08], [0.14, FY.base], [0.14, FY.base + 0.3], [0.34, FY.base + 0.5], [0.46, FY.base + 0.56], [0.46, FY.belt]], FC.dressed);
  box(B, F, -0.12, len + 0.12, FY.belt, FY.plinth - 0.12, 0, 0.12, FC.light, 'flrt'); box(B, F, -0.18, len + 0.18, FY.plinth - 0.12, FY.plinth, 0, 0.18, FC.dressed, 'flrtd');
  portal(B, F, mid);
  for (const s of [-1, 1]) { cartouche(B, F, mid + s * 9.0, 510.7, 0.16, 4.35, FC.pink, true); tablet(B, F, mid + s * 7.0, near); }
  arcade(B, F, mid);
  // corner strips, wall round the inscription
  courses(B, F, FY.plinth, FY.friezeTop, 0.1, FC.stone, () => [[-0.1, 2.95], [len - 2.95, len + 0.1]], { tone: 0.06 });
  B.pat = 0; for (const [a, b] of [[0, 2.95], [len - 2.95, len]]) box(B, F, a, b, FY.plinth, FY.friezeTop + 0.3, -0.02, 0, FC.reveal, 'f');
  box(B, F, 2.95, len - 2.95, FY.string, FY.top, -0.02, 0, FC.stone, 'f'); box(B, F, 0, 2.95, FY.friezeTop, FY.top, -0.02, 0, FC.stone, 'f'); box(B, F, len - 2.95, len, FY.friezeTop, FY.top, -0.02, 0, FC.stone, 'f');
  moulding(B, F, 2.95, len - 2.95, [[0, FY.string - 0.05], [0.16, FY.string + 0.05], [0.16, FY.string + 0.22]], FC.dressed);
  bandAlong(B, F, [[mid - 8.5, FY.frieze + 0.08], [mid - 8.5, FY.friezeTop - 0.08], [mid + 8.5, FY.friezeTop - 0.08], [mid + 8.5, FY.frieze + 0.08]], 0.12, 0.1, FC.light, { closed: true });
  for (const s of [-1, 1]) griffin(B, (x, y, z) => F(mid + s * (10.15 + x * 0.55), 528.35 + y * 0.42, 0.12 + z * 0.35), FC.light, FC.dressed, { seg: 4, fine: 1, feathers: 4 });
  upperBands(B, F, -0.1, len + 0.1);
  B.use('paint'); inscription(B, F, '· VNIVERSITE · MVSEES · BIBLIOTHEQVE ·', mid, 528.76, 0.6, 0.02, FC.letters); B.use('stone');
  eaves(B, F, -2.15, len + 2.15, 0.3, len - 0.3);
  banner(B, F, 1.15);
}

/** The long red banner at the northern corner, hung across the front (street photos of January 2026). */
function banner(B, F, u) {
  const y0 = 510.4, y1 = 527.2, c0 = 0.35, c1 = 1.6;
  B.use('paint');
  box(B, F, u - 0.02, u + 0.02, y0, y1, c0, c1, FC.banner, 'fblr');
  for (const y of [y0, y1]) box(B, F, u - 0.035, u + 0.035, y - 0.035, y + 0.035, 0, c1 + 0.12, FC.frame, 'fblrtd');
  // letters run upwards: u of the text = height, y of the text = towards the wall on one side, away from it on the other
  for (const s of [-1, 1]) {
    const G = (a, b, c) => F(u + s * (0.02 + c), a, (c0 + c1) / 2 - s * b);
    const side = { quad: (...q) => B.oquad(...q, F.dir(s, 0, 0)) };
    inscription(side, G, 'PALAIS DE RUMINE', 519.4, -0.27, 0.56, 0.012, FC.white);
  }
  B.use('stone');
}

export function pavilionSide({ B, near, T }, F, len, side) {
  B.F = F; B.use('stone'); B.pat = 0;
  const q = side > 0 ? [0, 2.95] : [len - 2.95, len], uc = side > 0 ? len - 4.6 : 4.6;
  box(B, F, 0, len, T - 3, FY.base, -0.02, 0, near ? FC.groove : FC.rustic, 'f');
  box(B, F, 0, len, FY.base, FY.top, -0.02, 0, FC.stone, 'f');
  if (near) {
    courses(B, F, 503.4, FY.ledge, 0.16, FC.low, () => [[0, len]], { tone: 0.5 }); courses(B, F, FY.ledge + 0.42, FY.base - 0.08, 0.13, FC.rustic, () => [[0, len]]);
    baseBands(B, F, 0, len); courses(B, F, FY.plinth, FY.friezeTop, 0.1, FC.stone, () => [q], { tone: 0.06 }); upperBands(B, F, 0, len);
    // blind window under a gable, shield above it
    box(B, F, uc - 1.55, uc + 1.55, FY.plinth, 517.4, 0, 0.4, FC.dressed, 'flrt');
    for (const s of [-1, 1]) box(B, F, uc + s * 1.3 - 0.24, uc + s * 1.3 + 0.24, 517.4, 523.6, 0, 0.26, FC.light, 'flr');
    B.pat = 1; planeFan(B, F, opening(uc, 0.85, 518.4, 521.6, 10), 0.02, FC.reveal); B.pat = 0; bandAlong(B, F, arc(uc, 521.6, 0.86, 10), 0.18, 0.1, FC.light);
    box(B, F, uc - 1.75, uc + 1.75, 523.6, 524.05, 0, 0.42, FC.dressed, 'flrtd');
    planeFan(B, F, [[uc - 1.95, 524.05], [uc + 1.95, 524.05], [uc, 525.1]], 0.3, FC.stone); bandAlong(B, F, [[uc - 2.0, 524.05], [uc, 525.12], [uc + 2.0, 524.05]], 0.2, 0.5, FC.light);
    cartouche(B, F, uc, 525.75, 0.05, 2.0, FC.light, false);
  }
  const l = side > 0 ? [-2.15, len + 0.2] : [-0.2, len + 2.15];
  if (near) eaves(B, F, l[0], l[1], 0.3, len - 0.3); else box(B, F, l[0], l[1], FY.top - 0.45, FY.top, 0, 2.15, FC.wood, 'fd');
}

// the columns: outside the landings beside the pavilion (w19: laser and aerial photo); `R` radius of the plinth's circle
export const SPHINX_U = [34.4, 73.2], SPHINX_C = 12.5;
export const LINK = { c0: 11.7, c1: 12.7, y1: 513.05, top: 513.9, r: 1.6 };       // arches from the columns to the pavilion
/** Piers of these arches as [u0, u1, c0, c1]: beside the column, beside the pavilion. */
export const linkPiers = (pav = [40.4, 67.2]) => [[35.45, 36.1, LINK.c0, LINK.c1], [39.35, pav[0], LINK.c0, LINK.c1], [pav[1], 68.3, LINK.c0, LINK.c1], [71.5, 72.15, LINK.c0, LINK.c1]];

export function columns({ B, near, T }, F) {
  B.F = F;
  SPHINX_U.forEach((u, i) => {
    const s = i ? 1 : -1, c = SPHINX_C, p = F(u, 0, c), seg = near ? 22 : 8, T1 = 521.15;
    B.use('stone'); B.pat = 2; box(B, F, u - 1.35, u + 1.35, T - 5.5, T + 0.35, c - 1.35, c + 1.35, FC.stained, 'fblrt', FC.low); B.pat = 0;
    box(B, F, u - 1.25, u + 1.25, T + 0.35, T + 0.75, c - 1.25, c + 1.25, FC.light, 'fblrt');
    revolve(B, p[0], p[2], [[1.2, T + 0.75], [1.26, T + 0.87], [1.2, T + 0.99], [1.08, T + 1.05], [1.05, T + 1.13], [1.12, T + 1.21], [1.06, T + 1.3]], seg, FC.light, { cap: true });
    const R = (y) => 0.97 - 0.14 * Math.max(0, (y - 508.5) / (T1 - 508.5)) ** 1.3, drums = near ? [T + 1.3, 508.7, 511.2, 513.7, 515.9, 517.7, 519.4, T1 - 0.25] : [T + 1.3, T1 - 0.25];
    drums.slice(0, -1).forEach((y, k) => { const g = mix(FC.granite, k % 2 ? FC.white : FC.low, 0.12), b = drums[k + 1]; revolve(B, p[0], p[2], [[R(y) - 0.012, y], [R(y), y + 0.02], [R(b), b]], seg, g, { cap: false }); });
    revolve(B, p[0], p[2], [[0.84, T1 - 0.25], [0.93, T1 - 0.18], [0.93, T1 - 0.06], [0.84, T1]], seg, FC.light, { cap: false });
    // capital: bell, two rows of leaves, four volutes under the slab
    revolve(B, p[0], p[2], [[0.82, T1], [0.84, 522.2], [1.05, 522.9], [1.25, 523.2]], near ? 16 : 6, FC.reveal, { cap: false });
    const M = (x, y, z) => F(u + x, y, c + z);
    if (near) {
      for (let k = 0; k < 8; k++) for (const [y0, h, o] of [[T1, 0.8, 0], [T1 + 0.45, 0.95, 0.5]]) {
        const a = ((k + o) * Math.PI) / 4, q = (r, y, w, t) => [r * Math.cos(a), y, r * Math.sin(a), w, t];
        limb(B, M, [q(0.86, y0, 0.26, 0.05), q(0.93, y0 + h * 0.6, 0.27, 0.07), q(1.06, y0 + h * 0.95, 0.2, 0.08), q(1.2, y0 + h * 0.93, 0.1, 0.06), q(1.22, y0 + h * 0.8, 0.04, 0.03)], 5, k % 2 ? FC.light : FC.dressed, { side: [-Math.sin(a), 0, Math.cos(a)] });
      }
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.cos(a), z = Math.sin(a);
        limb(B, M, [[0.9 * x, 522.3, 0.9 * z, 0.08], [1.25 * x, 522.95, 1.25 * z, 0.12], [1.62 * x, 523.1, 1.62 * z, 0.14], [1.75 * x, 522.82, 1.75 * z, 0.13], [1.52 * x, 522.66, 1.52 * z, 0.11], [1.45 * x, 522.85, 1.45 * z, 0.05]], 6, FC.light);
        blob(B, M, [1.2 * Math.cos(a + Math.PI / 4), 523.1, 1.2 * Math.sin(a + Math.PI / 4)], [0.2, 0.22, 0.2], FC.light, 6, 4);
      }
    }
    box(B, F, u - 1.38, u + 1.38, 523.2, 523.36, c - 1.38, c + 1.38, FC.dressed, 'fblrd'); box(B, F, u - 1.46, u + 1.46, 523.36, 523.6, c - 1.46, c + 1.46, FC.light, 'fblrtd');
    B.use(near ? 'paint' : 'stone');
    if (near) {
      revolve(B, p[0], p[2], [[0.96, 511.55], [1.05, 511.6], [1.02, 511.7], [1.02, 512.0], [1.06, 512.1], [0.96, 512.16]], seg, FC.bronze, { cap: false });
      // mask and laurel on the collar, towards the square
      const D = (x, y, z) => F(u + x, 511.6 + y, c + 0.95 + z), a = FC.bronze, b = FC.bronzeDark;
      blob(B, D, [0, -0.25, 0.22], [0.27, 0.36, 0.24], a, 9, 6); blob(B, D, [0, -0.42, 0.42], [0.13, 0.13, 0.12], b, 6, 4); limb(B, D, [[0, -0.55, 0.2, 0.17], [0, -0.85, 0.15, 0.13], [0, -1.1, 0.08, 0.02]], 6, b);
      for (const e of [-1, 1]) { limb(B, D, [[e * 0.25, 0.2, 0.16, 0.1], [e * 0.6, 0.12, 0.05, 0.13], [e * 0.92, 0.3, -0.2, 0.09], [e * 1.0, 0.05, -0.4, 0.03]], 6, a); limb(B, D, [[e * 0.1, 0.35, 0.14, 0.05], [e * 0.3, 1.0, 0.12, 0.04], [e * 0.18, 1.75, 0.08, 0.02]], 5, b); }
      for (let k = 0; k < 13; k++) { const t = k / 12, x = (hash(k, 3) - 0.5) * (1.05 - 0.6 * t), y = 0.25 + 1.55 * t; limb(B, D, [[x * 0.5, y - 0.12, 0.13, 0.02], [x, y, 0.2, 0.09, 0.04], [x * 1.35, y + 0.16, 0.22, 0.01]], 5, k % 3 ? a : b); }
      griffin(B, (x, y, z) => F(u + s * x * 0.98, 523.6 + y * 1.03, c + z), a, b, { seg: 7, fine: 1 });
    } else { box(B, F, u - 1.0, u + 1.0, 523.6, 525.4, c - 0.3, c + 0.3, FC.bronze, 'fblrt'); B.use('stone'); }
    // the arch to the pavilion
    const [uA, uB] = i ? [67.2, 72.3] : [35.3, 40.4], um = i ? 69.9 : 37.7, sp = 512.05 - LINK.r, G = subFrame(F, uA, LINK.c1, 1, 0), K = subFrame(F, uB, LINK.c0, -1, 0), L = uB - uA;
    B.use('stone');
    for (const [H, m] of [[G, um - uA], [K, uB - um]]) {
      B.F = H; B.pat = 1;
      wallWithHoles(B, H, 0, L, T - 0.1, LINK.y1, 0, [opening(m, LINK.r, T - 0.09, sp, near ? 12 : 5)], FC.stone, { depth: 0 }); B.pat = 0;
      if (!near) { box(B, H, 0, L, LINK.y1, LINK.top, 0, 0.2, FC.dressed, 'ftd'); continue; }
      jambs(B, H, opening(m, LINK.r, T - 0.09, sp, 12), 0, 0.5, FC.reveal); bandAlong(B, H, arc(m, sp, LINK.r + 0.01, 12), 0.36, 0.08, FC.light);
      for (const e of [-1, 1]) { box(B, H, m + e * (LINK.r + 0.18) - 0.2, m + e * (LINK.r + 0.18) + 0.2, sp - 0.25, sp, 0, 0.14, FC.light, 'flrtd'); blob(B, relief(H, m + e * 1.65, 512.25, 0, 1), [0, 0, 0], [0.24, 0.24, 0.12], FC.light, 8, 5); }
      box(B, H, m - 0.2, m + 0.2, 511.95, LINK.y1, 0, 0.26, FC.light, 'flrd');
      moulding(B, H, 0, L, [[0, LINK.y1 - 0.1], [0.12, LINK.y1], [0.12, LINK.y1 + 0.42], [0.32, LINK.y1 + 0.6], [0.36, LINK.top]], FC.dressed);
    }
    B.F = F; box(B, F, uA, uB, LINK.y1, LINK.top, LINK.c0, LINK.c1, FC.stained, 't');
  });
}

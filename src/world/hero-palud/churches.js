// Towers and fronts of the churches that keep their surveyed volume (w19): what stands on it and in it, measured in the 2019 laser scan and
// compared with free photos. The windows of the naves come from the facade shader (pipeline/buildings/churches.py).
//   croixouchy   Croix-d'Ouchy: the bell tower, slimmer than the volume of the survey (3.3 m, not 5.2 m), with its double arches and wide flat roof
//   valentin     Methodist chapel on the Rue du Valentin: gable front with its three lancets, tower with portal, windows and slate roof
//   villamont    the bell gable on the front, 5.5 m that the survey lacks
//   saintpaul, terreaux, chamblandes   louvred openings in the bell storey, just under the eaves (`belfries` in palud.json: the ring there)
//   apostolique, redempteur            the cross on the gable
// Each: buildChurch(B, key, data, { lod }).
import { rgb, makeFrame, box, wallWithHoles, archOutline, rectOutline, planeFan, frustum } from './geom.js';

const norm = ([x, z]) => { const l = Math.hypot(x, z); return [x / l, z / l]; };
const frame = (o, n) => { n = norm(n); return makeFrame(o, [n[1], -n[0]], n); };   // u to the right when you look at the front
/** The four sides of a square tower: the same frame turned about its centre. */
const sides = (F) => [0, 1, 2, 3].map((k) => { let n = F.n; for (let i = 0; i < k; i++) n = [-n[1], n[0]]; return makeFrame(F.o, [n[1], -n[0]], n); });

export const CH = {
  croixouchy: {
    o: [-347.25, 320.65], n: [-0.9026, -0.4305],
    stages: [[423.0, 425.7, 2.05], [425.7, 429.5, 1.9], [429.5, 430.95, 1.75], [430.95, 434.95, 1.65]],      // y0, y1, half width
    ledges: [[425.55, 425.8, 2.2], [429.45, 429.8, 2.2], [430.8, 431.0, 1.9], [434.5, 434.72, 1.8]],
    arches: { y0: 431.1, ys: 433.1, w: 0.62, u: 0.42 }, roof: { y: 435.0, half: 2.75, top: 436.35 }, cross: 438.6,
    attic: { u0: -5.42, u1: 4.95, c0: -2.6, c1: 2.65, y0: 421.7, y1: 424.8 },     // the block over the entrance front it rises from
  },
  valentin: {
    o: [-129.5, -1079.5], n: [0.8669, 0.4985], ground: 503.6,
    gable: { u0: -17.35, u1: -4.3, c: 3.95, eave: 518.4, apex: [-10.85, 525.8] },
    tower: { u0: -4.3, u1: 4.7, c: 3.4, eave: 523.2 }, roof: { u: 5.15, c: 3.75, y: 523.05, kink: 524.5, top: 531.9 }, back: 2.6,
  },
  villamont: { o: [380.5, -491.3], n: [-0.84, -0.55], uc: -0.2, half: 1.1, c0: -0.95, c1: 0.4, y0: 506.5, y1: 511.2, roof: 1.95, top: 513.25, cross: 514.7 },
  saintpaul: { ledge: 530.2, y0: 530.2, open: { w: 0.85, y0: 530.75, ys: 532.0 }, cross: { p: [-1122.7, -1462.65], n: [-0.7, 0.7], y0: 546.8, y1: 550.8 } },
  terreaux: { ledge: 512.35, y0: 512.35, open: { w: 0.72, y0: 512.95, ys: 514.45, pointed: true }, cross: { p: [-458.85, -966.95], n: [-0.4, 0.917], y0: 521.6, y1: 524.5 } },
  chamblandes: { ledge: 425.45, y0: 425.45, open: { w: 0.62, y0: 425.75, ys: 426.6 } },
  apostolique: { cross: { p: [345.1, -1069.3], n: [-0.97, 0.25], y0: 536.0, y1: 539.2 } },
  redempteur: { cross: { p: [682.45, -258.2], n: [-0.51, 0.86], y0: 505.2, y1: 508.5 } },
};
export const chFrame = (key) => frame(CH[key].o, CH[key].n);

const RUBBLE = 3, SMOOTH = 0;
const K = {
  sand: rgb('#b3a88f'), sandLight: rgb('#c4bba4'), rubble: rgb('#99917f'), trim: rgb('#b6ae9b'), plaster: rgb('#d9d2c2'), stone: rgb('#bdb8a8'), white: rgb('#dcdad2'),
  slate: rgb('#474b52'), slateEdge: rgb('#5a5e64'), zinc: rgb('#7d8386'), wood: rgb('#5b3a2c'), leaf: rgb('#6d4a35'), iron: rgb('#3a3d3f'), verdigris: rgb('#5f7566'),
  dark: rgb('#15171a'), louvre: rgb('#5d5f5e'), glass: rgb('#232c33'), tile: rgb('#8a5a45'),
};

/** Pointed arch: straight up to ys, then two arcs as wide as the opening. */
export function lancet(u0, u1, y0, ys, seg = 5) {
  const w = u1 - u0, out = [[u0, y0], [u1, y0], [u1, ys]];
  for (let i = 1; i <= seg; i++) { const a = (Math.PI / 3) * (i / seg); out.push([u0 + w * Math.cos(a), ys + w * Math.sin(a)]); }
  for (let i = seg - 1; i >= 1; i--) { const a = (Math.PI / 3) * (i / seg); out.push([u1 - w * Math.cos(a), ys + w * Math.sin(a)]); }
  return [...out, [u0, ys]];
}
const circle = (u, y, r, n = 12) => Array.from({ length: n }, (_, k) => [u + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);
const spanOf = (h) => [Math.min(...h.map((p) => p[0])), Math.max(...h.map((p) => p[0])), Math.min(...h.map((p) => p[1])), Math.max(...h.map((p) => p[1]))];

/** What stands in an opening: a dark back, with louvres (bell storey) or a leaded window with its frame. */
function filling(F, kind, near) {
  return (B, h, c) => {
    const [u0, u1, y0, y1] = spanOf(h), pat = B.pat, m = B.use(kind === 'glass' ? 'glass' : 'paint'); B.pat = SMOOTH;
    planeFan(B, F, h, c, kind === 'glass' ? K.glass : kind === 'door' ? K.wood : K.dark);
    B.use('paint');
    const at = (y) => { const x = []; h.forEach((p, i) => { const q = h[(i + 1) % h.length]; if ((p[1] > y) !== (q[1] > y)) x.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])); }); return x.length < 2 ? null : [Math.min(...x), Math.max(...x)]; };
    if (near && kind === 'louvre') for (let y = y0 + 0.12; y < y1 - 0.1; y += 0.24) {
      const s = at(y + 0.05); if (!s || s[1] - s[0] < 0.1) continue;
      B.oquad(F(s[0], y, c + 0.14), F(s[1], y, c + 0.14), F(s[1], y + 0.16, c + 0.02), F(s[0], y + 0.16, c + 0.02), K.louvre, F.dir(0, 0.6, 0.8));
    }
    if (near && kind === 'glass') {
      const um = (u0 + u1) / 2, top = y1 - (u1 - u0) * 0.12;
      if (u1 - u0 > 0.7) box(B, F, um - 0.03, um + 0.03, y0, top, c, c + 0.05, K.wood, 'flr');
      for (let y = y0 + 0.75; y < y1 - 0.4; y += 0.75) { const s = at(y); if (s) box(B, F, s[0], s[1], y, y + 0.04, c, c + 0.04, K.wood, 'ft'); }
      for (const s of [u0, u1 - 0.06]) box(B, F, s, s + 0.06, y0, y0 + (y1 - y0) * 0.72, c, c + 0.07, K.wood, 'flr');
    }
    if (near && kind === 'door') { box(B, F, (u0 + u1) / 2 - 0.02, (u0 + u1) / 2 + 0.02, y0, y1 - 0.1, c, c + 0.03, K.iron, 'flr'); for (const s of [-1, 1]) for (const [a, b] of [[0.3, 1.0], [1.2, 2.3]]) { const um = (u0 + u1) / 2 + (s * (u1 - u0)) / 4, w = (u1 - u0) / 4 - 0.14; box(B, F, um - w, um + w, y0 + a, y0 + b, c, c + 0.04, K.leaf); } }
    B.use(m); B.pat = pat;
  };
}

/** A raised frame round an opening: the same outline, `w` wider (its foot stays). */
function surround(B, F, h, c, w, d, col) {
  const [u0, u1, y0, y1] = spanOf(h), um = (u0 + u1) / 2, ym = (y0 + y1) / 2, sx = 1 + w / ((u1 - u0) / 2), sy = 1 + w / ((y1 - y0) / 2);
  const o = h.map(([u, y]) => [um + (u - um) * sx, y <= y0 + 1e-6 ? y0 : ym + (y - ym) * sy]), pat = B.pat; B.pat = SMOOTH;
  h.forEach((p, i) => {
    const j = (i + 1) % h.length, q = h[j]; if (p[1] <= y0 + 1e-6 && q[1] <= y0 + 1e-6) return;
    B.oquad(F(p[0], p[1], c + d), F(q[0], q[1], c + d), F(o[j][0], o[j][1], c + d), F(o[i][0], o[i][1], c + d), col, F.dir(0, 0, 1));
    const v = [(p[0] + q[0]) / 2 - um, (p[1] + q[1]) / 2 - ym];
    B.oquad(F(o[i][0], o[i][1], c), F(o[j][0], o[j][1], c), F(o[j][0], o[j][1], c + d), F(o[i][0], o[i][1], c + d), col, F.dir(v[0], v[1], 0));
  });
  B.pat = pat;
}

function cross(B, F, y0, y1, uc = 0, c = 0, col = K.verdigris) {
  const h = y1 - y0, arm = Math.min(0.6, h * 0.24), ya = y0 + h * 0.68; B.use('paint'); B.pat = SMOOTH;
  box(B, F, uc - 0.06, uc + 0.06, y0, y1, c - 0.06, c + 0.06, col); box(B, F, uc - arm, uc + arm, ya, ya + 0.12, c - 0.05, c + 0.05, col, 'fblrtd');
}

/** Square ledge round a tower. */
const ledge = (B, F, y0, y1, half, col) => { B.use('stone'); B.pat = SMOOTH; box(B, F, -half, half, y0, y1, -half, half, col, 'fblrtd'); };

function croixOuchy(B, near) {
  const P = CH.croixouchy, F = chFrame('croixouchy'), A = P.arches; B.F = F;
  for (const [k, S] of sides(F).entries()) {
    B.use('stone');
    P.stages.forEach(([y0, y1, w], i) => {
      B.pat = i < 2 && near ? 1 : SMOOTH;
      const holes = [], fill = filling(S, 'dark', near);
      if (i === 3) for (const s of [-1, 1]) holes.push(archOutline(s * A.u - A.w / 2, s * A.u + A.w / 2, A.y0, A.ys, near ? 8 : 4));
      if (i === 3 && near) holes.push(circle(0, A.ys + 0.78, 0.26));
      if (i === 1 && k % 2 && near) for (const u of [-0.55, 0, 0.55]) holes.push(rectOutline(u - 0.13, u + 0.13, 426.6, 428.7));
      wallWithHoles(B, S, -w, w, y0, y1, w, holes, K.sand, { depth: i === 3 ? 0.35 : 0.2, revealCol: K.sandLight, back: fill });
      if (i === 1 && near && !(k % 2)) { B.pat = SMOOTH; for (const [a, b, c, d] of [[-1.1, 1.1, 428.75, 428.9], [-1.1, 1.1, 426.4, 426.5], [-1.1, -0.98, 426.5, 428.75], [0.98, 1.1, 426.5, 428.75]]) box(B, S, a, b, c, d, w, w + 0.06, K.sandLight); }
      if (i === 3) { B.pat = SMOOTH; for (const s of [-1, 1]) box(B, S, s * 1.38 - 0.27, s * 1.38 + 0.27, y0, 434.5, w, w + 0.07, K.sandLight); }        // corner pilasters
      if (i === 3 && near) { box(B, S, -0.1, 0.1, A.y0, A.ys, w - 0.3, w + 0.05, K.sandLight); box(B, S, -0.18, 0.18, A.ys - 0.12, A.ys + 0.05, w - 0.3, w + 0.1, K.sandLight); }
    });
  }
  const T = P.attic; B.use('stone'); B.pat = near ? 1 : SMOOTH; box(B, F, T.u0, T.u1, T.y0, T.y1, T.c0, T.c1, K.sand, 'fblrt', K.zinc); B.pat = SMOOTH;
  for (const [a, b, d] of [[T.y1 - 0.28, T.y1, 0.22], [T.y0, T.y0 + 0.3, 0.12]]) box(B, F, T.u0 - d, T.u1 + d, a, b, T.c0, T.c1 + d, K.sandLight, 'flrtd', K.zinc);
  if (near) for (const [a, b] of [[T.u0, T.u0 + 1.5], [T.u1 - 1.5, T.u1], [-2.0, -1.6], [1.6, 2.0]]) box(B, F, a, b, T.y0 + 0.3, T.y1 - 0.28, T.c1, T.c1 + 0.12, K.sandLight);
  for (const [y0, y1, w] of P.ledges) ledge(B, F, y0, y1, w, K.sandLight);
  const R = P.roof; B.use('paint'); box(B, F, -R.half, R.half, R.y - 0.14, R.y, -R.half, R.half, K.leaf, 'fblrd');
  if (near) for (const S of sides(F)) for (let u = -2.4; u <= 2.41; u += 0.6) box(B, S, u - 0.05, u + 0.05, R.y - 0.3, R.y - 0.14, 1.65, R.half - 0.15, K.wood, 'flrd');
  B.use('roof'); frustum(B, F, -R.half, R.half, -R.half, R.half, R.y, R.top, R.half - 0.05, K.tile);
  cross(B, F, R.top - 0.1, P.cross);
}

/** Corner stones, long and short in turn, on the front at u (dir: which way they reach). */
function quoins(B, F, u, dir, y0, y1, c) {
  B.use('stone'); B.pat = SMOOTH;
  for (let y = y0, i = 0; y < y1 - 0.2; y += 0.48, i++) { const w = i % 2 ? 0.42 : 0.72; box(B, F, Math.min(u, u + dir * w), Math.max(u, u + dir * w), y, Math.min(y1, y + 0.45), c, c + 0.05, K.trim); }
}

function valentin(B, near) {
  const P = CH.valentin, F = chFrame('valentin'), G = P.gable, T = P.tower, g = P.ground, L = (u, w, y0, y1) => lancet(u - w / 2, u + w / 2, y0, y1 - w * 0.866, near ? 5 : 2), r = (u, w, y0, y1) => rectOutline(u - w / 2, u + w / 2, y0, y1);
  B.F = F; B.use('stone'); B.pat = near ? RUBBLE : SMOOTH;
  const wall = (list, u0, u1, y1, c, outline) => {
    B.use('stone'); B.pat = near ? RUBBLE : SMOOTH;
    wallWithHoles(B, F, u0, u1, g, y1, c, list.map((q) => q.h), K.rubble, { depth: 0.28, revealCol: K.trim, outline, back: (b, h, cb) => filling(F, list.find((q) => q.h === h).kind ?? 'glass', near)(b, h, cb) });
    B.use('stone'); if (near) for (const q of list) { surround(B, F, q.h, c, q.w ?? 0.2, 0.05, K.trim); const [a, b, y] = spanOf(q.h); B.pat = SMOOTH; if (q.kind !== 'door') box(B, F, a - 0.25, b + 0.25, y - 0.18, y, c, c + 0.1, K.trim, 'flrtd'); }
  };
  const [ax, ay] = G.apex;
  wall([
    { h: circle(ax, 522.5, 0.55, near ? 14 : 6), w: 0.3 }, { h: L(ax, 0.95, 515.6, 520.3) }, { h: L(ax - 1.65, 0.8, 515.6, 519.0) }, { h: L(ax + 1.65, 0.8, 515.6, 519.0) },
    ...[-4.3, 0, 4.3].map((d) => ({ h: L(ax + d, 0.95, 510.7, 513.7) })), ...[-4.75, -3.45, -0.65, 0.65, 3.45, 4.75].map((d) => ({ h: L(ax + d, 0.8, 505.6, 508.6) })),
  ], G.u0, G.u1, ay, G.c, [[G.u0, g], [G.u1, g], [G.u1, G.eave], [ax, ay], [G.u0, G.eave]]);
  const tc = (T.u0 + T.u1) / 2;
  wall([
    ...[-2, 2].flatMap((d) => [{ h: r(tc + d, 0.95, 521.1, 522.6) }, { h: r(tc + d, 0.95, 518.4, 520.2) }]), { h: r(tc, 0.3, 521.2, 522.6), w: 0.14 }, { h: r(tc, 0.3, 518.5, 520.1), w: 0.14 },
    ...[-2.2, -1.1, 0, 1.1, 2.2].map((d) => ({ h: r(tc + d, 0.36, 515.4, 517.5), w: 0.14 })), ...[-2.3, 0, 2.3].map((d) => ({ h: r(tc + d, 0.7, 511.3, 513.4) })),
    { h: L(tc, 1.9, 504.9, 509.0), kind: 'door', w: 0.45 }, ...[-2.9, 2.9].map((d) => ({ h: L(tc + d, 0.7, 505.8, 508.4) })),
  ], T.u0, T.u1, T.eave, T.c);
  // the sides of both fronts back to the walls of the survey, string courses, corner stones, step
  B.use('stone'); B.pat = near ? RUBBLE : SMOOTH;
  box(B, F, G.u0, G.u1, g, G.eave, P.back, G.c, K.rubble, 'lr'); box(B, F, T.u0, T.u1, g, T.eave, P.back, T.c, K.rubble, 'r'); B.pat = SMOOTH;
  for (const y of [510.1, 514.7]) { box(B, F, G.u0, G.u1, y, y + 0.16, G.c, G.c + 0.08, K.trim, 'flrtd'); box(B, F, T.u0, T.u1, y, y + 0.16, T.c, T.c + 0.08, K.trim, 'flrtd'); }
  if (near) { quoins(B, F, G.u0, 1, g, G.eave, G.c); quoins(B, F, G.u1, -1, g, G.eave - 0.6, G.c); quoins(B, F, T.u1, -1, g, T.eave - 0.1, T.c); quoins(B, F, T.u0, 1, G.eave + 1, T.eave - 0.1, T.c); box(B, F, tc - 1.7, tc + 1.7, g, 504.9, T.c, T.c + 0.9, K.trim); }
  // verge of the gable: a dark edge along both slopes
  B.use('roof');
  for (const s of [G.u0 - 0.45, G.u1 + 0.45]) {
    const ys = G.eave - 0.5, d = F.dir(Math.sign(s - ax) * 0.75, 0.66, 0), a = [s, ys + 0.22], b = [ax, ay + 0.3];
    B.oquad(F(a[0], a[1], P.back), F(a[0], a[1], G.c + 0.25), F(b[0], b[1], G.c + 0.25), F(b[0], b[1], P.back), K.slate, d);
    B.oquad(F(a[0], a[1] - 0.22, G.c + 0.25), F(a[0], a[1], G.c + 0.25), F(b[0], b[1], G.c + 0.25), F(b[0], b[1] - 0.26, G.c + 0.25), K.slateEdge, F.dir(0, 0, 1));
    B.oquad(F(a[0], a[1] - 0.22, G.c), F(a[0], a[1] - 0.22, G.c + 0.25), F(b[0], b[1] - 0.26, G.c + 0.25), F(b[0], b[1] - 0.26, G.c), K.slateEdge, d.map((v) => -v));
  }
  // the tower's roof: steep slate, flatter at its foot, iron along the top; a dormer in front and one on the side to the gable
  const R = P.roof; B.use('stone'); box(B, F, -R.u + 0.1, R.u - 0.1, R.y - 0.35, R.y, -R.c + 0.1, R.c - 0.1, K.trim, 'fblrd');
  B.use('roof'); frustum(B, F, -R.u, R.u, -R.c, R.c, R.y, R.kink, 0.75, K.slate, { top: false, insetC: 0.6 }); frustum(B, F, 0.75 - R.u, R.u - 0.75, 0.6 - R.c, R.c - 0.6, R.kink, R.top, 3.2, K.slate, { insetC: 2.7 });
  B.use('paint'); if (near) { for (let u = -1.1; u <= 1.11; u += 0.44) box(B, F, u - 0.03, u + 0.03, R.top, R.top + 0.45, -0.03, 0.03, K.iron); for (const u of [-1.15, 1.15]) box(B, F, u - 0.05, u + 0.05, R.top, R.top + 0.75, -0.05, 0.05, K.iron); box(B, F, -1.15, 1.15, R.top + 0.25, R.top + 0.3, -0.03, 0.03, K.iron, 'fbtd'); }
  for (const [S, uc, c1] of [[F, 0.1, 3.0], [sides(F)[1], 0, 4.4]]) {
    const y0 = 524.3, y1 = 526.2, w = 0.62; B.use('paint'); box(B, S, uc - w, uc + w, y0, y1, c1 - 1.7, c1, K.white, 'flr'); B.otri(S(uc - w, y1, c1), S(uc + w, y1, c1), S(uc, y1 + 1.15, c1), K.white, S.dir(0, 0, 1));
    if (near) { B.use('glass'); planeFan(B, S, lancet(uc - 0.36, uc + 0.36, y0 + 0.25, y1 - 0.35), c1 + 0.02, K.glass); }
    B.use('roof'); for (const s of [-1, 1]) B.oquad(S(uc + s * (w + 0.15), y1 - 0.2, c1 + 0.12), S(uc, y1 + 1.25, c1 + 0.12), S(uc, y1 + 1.25, c1 - 2.3), S(uc + s * (w + 0.15), y1 - 0.2, c1 - 2.3), K.slate, S.dir(s, 0.6, 0));
  }
}

function villamont(B, near) {
  const P = CH.villamont, F = chFrame('villamont'), { uc, half: w } = P; B.F = F; B.use('stone'); B.pat = near ? 1 : SMOOTH;
  const back = makeFrame([F(uc, 0, 0)[0], F(uc, 0, 0)[2]], F.t.map((v) => -v), F.n.map((v) => -v)), S = makeFrame([F(uc, 0, 0)[0], F(uc, 0, 0)[2]], F.t, F.n);
  for (const [f, c] of [[S, P.c1], [back, -P.c0]]) wallWithHoles(B, f, -w, w, P.y0, P.y1, c, [archOutline(-0.45, 0.45, 509.2, 510.2, near ? 8 : 4)], K.stone, { depth: 0.5, back: filling(f, 'dark', near), outline: [[-w, P.y0], [w, P.y0], [w, P.y1], [0, P.top - 0.3], [-w, P.y1]] });
  box(B, S, -w, w, P.y0, P.y1, P.c0, P.c1, K.stone, 'lr'); B.pat = SMOOTH; box(B, S, -w - 0.12, w + 0.12, 508.75, 508.95, P.c0 - 0.1, P.c1 + 0.12, K.trim, 'fblrtd');
  B.use('roof'); const e = P.y1 - 0.05, c0 = P.c0 - 0.3, c1 = P.c1 + 0.3;
  for (const s of [-1, 1]) { B.oquad(S(s * P.roof, e, c0), S(s * P.roof, e, c1), S(0, P.top, c1), S(0, P.top, c0), K.zinc, S.dir(s, 1, 0)); B.oquad(S(s * P.roof, e - 0.12, c0), S(s * P.roof, e - 0.12, c1), S(0, P.top - 0.14, c1), S(0, P.top - 0.14, c0), K.zinc, S.dir(-s, -1, 0)); for (const [c, d] of [[c1, 1], [c0, -1]]) B.oquad(S(s * P.roof, e, c), S(s * P.roof, e - 0.12, c), S(0, P.top - 0.14, c), S(0, P.top, c), K.zinc, S.dir(0, 0, d)); }
  cross(B, F, P.top - 0.05, P.cross, uc, (P.c0 + P.c1) / 2, K.iron);
}

/** Bell storey: every side of the ring gets a wall just before the surveyed one, with as many louvred openings as it has room for. */
function belfry(B, near, P, { ring, y1, wall, plaster }) {
  const n = ring.length, area = ring.reduce((s, [x, z], i) => { const q = ring[(i + 1) % n]; return s + x * q[1] - q[0] * z; }, 0), pts = area > 0 ? ring : [...ring].reverse(), O = P.open, col = rgb(wall, plaster ? 1 : 0.86);
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1.1) return;
    const nn = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], F = makeFrame([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [nn[1], -nn[0]], nn), k = L > 2 * O.w + 1.2 ? 2 : 1, h = L / 2 + 0.03, make = O.pointed ? lancet : archOutline; B.F = F;
    const holes = Array.from({ length: k }, (_, j) => { const u = (j - (k - 1) / 2) * (O.w + 0.42); return make(u - O.w / 2, u + O.w / 2, O.y0, O.ys, near ? 6 : 3); });
    B.use('stone'); B.pat = near && !plaster ? 1 : SMOOTH; wallWithHoles(B, F, -h, h, P.y0, y1, 0.2, holes, col, { depth: 0.18, back: filling(F, 'louvre', near) });
    B.pat = SMOOTH; if (near) for (const q of holes) surround(B, F, q, 0.2, 0.13, 0.04, col);
    box(B, F, -h - 0.12, h + 0.12, P.ledge - 0.18, P.ledge, -0.1, 0.34, col, 'flrtd'); box(B, F, -h, h, P.ledge, y1, -0.1, 0.2, col, 'lr'); box(B, F, -h - 0.05, h + 0.05, y1 - 0.2, y1, 0, 0.28, col, 'flrtd');
  });
}

export function buildChurch(B, key, data, { lod = 'near' } = {}) {
  const near = lod === 'near', P = CH[key]; B.pat = SMOOTH;
  if (key === 'croixouchy') return croixOuchy(B, near);
  if (key === 'valentin') return valentin(B, near);
  if (key === 'villamont') return villamont(B, near);
  if (P.open && data?.ring) belfry(B, near, P, data);
  if (P.cross) { const F = frame(P.cross.p, P.cross.n); B.F = F; cross(B, F, P.cross.y0, P.cross.y1, 0, 0, K.iron); }
}

/** The part of the survey's volume that goes: Croix-d'Ouchy's tower, which is too wide, with the block it stands on. Flat ring [x, z, …]. */
export function towerRing() { const F = chFrame('croixouchy'), T = CH.croixouchy.attic, d = 0.08; return [[T.u0 - d, T.c0 - d], [T.u1 + d, T.c0 - d], [T.u1 + d, T.c1 + d], [T.u0 - d, T.c1 + d]].flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }); }

/** The front of the Valentin chapel stands up to a metre before the footprint. */
export function chColliders() {
  const P = CH.valentin, F = chFrame('valentin'), rect = (u0, u1, c) => [[u0, P.back], [u1, P.back], [u1, c], [u0, c]].map(([u, v]) => { const p = F(u, 0, v); return [p[0], p[2]]; });
  return { decks: [], solids: [{ ring: rect(P.gable.u0, P.gable.u1, P.gable.c), y0: P.ground - 1, y1: 520 }, { ring: rect(P.tower.u0, P.tower.u1, P.tower.c), y0: P.ground - 1, y1: 523 }] };
}

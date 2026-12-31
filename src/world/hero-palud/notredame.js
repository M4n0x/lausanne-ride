// Basilique Notre-Dame du Valentin with its forecourt (w19, reports 40 and 41). Owner: hero-palud.
// Measured in the 2025 laser survey: every number below is a wall, an edge or a level seen there; windows, mouldings and colours from the
// photos in the Commons category of the church. Frame: u along the front (right = north-east when facing it), y up, c outward to the
// stairs; u = 0 on the ridge, c = 0 at the tip of the pediment's cornice.
// - church: portico of four columns, stone front with a round window and a pediment, plastered nave, two aisles under green copper, apse;
//   the white tower on the left with three storeys of three openings each side
// - forecourt: the shop under the terrace, its canopy and awnings, railings, bookcase, parasols. The wide flight itself is cut into the
//   ground by the stairs layer (pipeline/stairs/by_hand.json), the levels by the wall 'valentin-devanture' (pipeline/walls/build.py)
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, planeFan, subFrame, makeFrame, inscription, rgb } from './geom.js';
import { zone, portalDoor } from './rumine.js';

export const ND = {
  frame: { o: [-213.8, -1038.8], n: [0.76038, 0.64947], t: [0.64947, -0.76038] },
  terrace: 511.15, floor: 512.1, square: 504.85,
  portico: { half: 5.45, wall: -3.7, cols: [-4.87, -1.62, 1.62, 4.87], colC: -1.05, soffit: 519.5, top: 521.1, stepC: [-0.1, -1.9], steps: 6, right: 9.7 },
  front: { half: 5.35, c: -0.8, eave: 527.3, apex: 529.9, rose: 523.65, roseR: 1.15 },
  nave: { half: 5.35, eaveU: 6.0, back: -46.2 },
  aisle: { wall: 10.2, eaveU: 10.95, top: 521.0, high: 523.4, front: -3.7, back: -45.5, hip: 3.2 },
  tower: { u0: -10.4, u1: -4.4, c0: -10.5, c1: -3.8, strings: [536.1, 538.55, 540.8], top: 542.7, cornice: 543.6, cap: 543.95, cross: 547.0 },
  shop: { u: -5.9, back: -5.2, c0: 0.4, c1: 11.2, top: 508.3, canopy: [5.4, 8.7] },
  // what is hidden of the merged block 569: the church and the terrace in front of it, not the shops along the Rue Pré-du-Marché nor the annex
  // beside its front (hipped roof at 522), which this model does not draw
  hide: [[-10.75, -10.9], [-10.75, -3.2], [-7.2, -3.2], [-7.2, 20.5], [2.6, 20.5], [15.2, 14.5], [17.6, 4.9], [11.6, 1.3], [11.6, -47], [6.8, -53.5], [-7, -53.5], [-10.75, -46.5]],
  bookcase: [-10.7, 0.7], parasols: [[-12.4, 0.8], [-14.6, 3.5], [-12.3, 4.7]],
};
export const ndFrame = () => makeFrame(ND.frame.o, ND.frame.t, ND.frame.n);
/** Middle of the wide flight at c (between its foot at 18.75 and its head at 5.1), and half its width: as in by_hand.json. */
export const flightU = (c) => -0.65 - 0.77 * (c - 5.1) / 13.65;
export const FLIGHT_HALF = 4.05;
/** Railings [[u, c, y], [u, c, y]] on the terrace: over the shop, along the upper terrace beside the flight, beside the portico. */
export const RAILS = [
  [[-5.15, 0.2, 511.15], [-5.05, 5.0, 511.15]],
  [[flightU(5.1) + FLIGHT_HALF + 0.42, 5.1, 511.2], [flightU(18.3) + FLIGHT_HALF + 0.42, 18.3, 511.2]],
  [[-5.3, -3.6, 512.1], [-5.3, -1.9, 512.1]],
];

const RENDER = -1;    // smooth plaster (index.js, stone shader)
const K = {
  stone: rgb('#a39d89'), stoneLight: rgb('#b1ab98'), stoneDark: rgb('#827d6c'), plinth: rgb('#83857f'), step: rgb('#a9a597'),
  white: rgb('#e6e4dc'), cream: rgb('#cdc7ac'), roof: rgb('#8f9196'), copper: rgb('#8a9e92'), copperDark: rgb('#788c80'), cap: rgb('#858784'),
  dark: rgb('#191a1b'), iron: rgb('#26282a'), glass: rgb('#1b2226'), lead: rgb('#3d4346'), awning: rgb('#e2c24a'), frame: rgb('#3b3a37'), canvas: rgb('#dcdcd6'), wood: rgb('#7d5c3d'),
};
const disc = (uc, yc, r, n) => Array.from({ length: n }, (_, k) => [uc + r * Math.cos((2 * Math.PI * k) / n), yc + r * Math.sin((2 * Math.PI * k) / n)]);

/** An entablature round three sides of a block [u0, u1] x [.., c]: profile [[out, y], ...], sides f(ront) l(eft) r(ight), side pieces back to cb. */
function cornice(B, F, u0, u1, c, cb, prof, col, sides = 'flr') {
  const out = Math.max(...prof.map((p) => p[0]));
  if (sides.includes('f')) moulding(B, F, u0 - (sides.includes('l') ? out : 0), u1 + (sides.includes('r') ? out : 0), prof, col, { c });
  if (sides.includes('r')) moulding(B, subFrame(F, u1, c, 0, -1), 0, c - cb, prof, col);
  if (sides.includes('l')) moulding(B, subFrame(F, u0, cb, 0, 1), 0, c - cb, prof, col);
}

function tower(B, F, near) {
  const T = ND.tower, ctx = { B, near };
  const sides = [subFrame(F, T.u0, T.c1, 1, 0), subFrame(F, T.u1, T.c1, 0, -1), subFrame(F, T.u1, T.c0, -1, 0), subFrame(F, T.u0, T.c0, 0, 1)];
  sides.forEach((Fs, k) => {
    B.F = Fs;
    const len = k % 2 ? T.c1 - T.c0 : T.u1 - T.u0, at = (y) => [0.5 * len - 1.45, 0.5 * len, 0.5 * len + 1.45].map((uc) => ({ uc, w: 0.86, y0: y + 0.42, ys: y + 1.42, arch: true, depth: 0.5, back: 'dark' }));
    // the base up to the aisles' cornice is cream, the shaft white
    const low = k === 0 || k === 3;
    if (low) zone(ctx, Fs, 0, len, 503.6, ND.aisle.top - 0.9, RENDER, K.cream, k === 0 ? [{ uc: 2.9, w: 0.75, y0: 513.6, ys: 515.5, depth: 0.25, back: 'window', frame: true, sill: true }] : []);
    zone(ctx, Fs, 0, len, low ? ND.aisle.top - 0.9 : ND.aisle.high - 1.5, T.strings[0], RENDER, K.white, []);
    const ops = T.strings.map(at);
    zone(ctx, Fs, 0, len, T.strings[0], T.top + 0.4, RENDER, K.white, ops.flat());
    if (near) {
      B.use('stone'); B.pat = 0;
      for (const y of T.strings) moulding(B, Fs, -0.16, len + 0.16, [[0, y - 0.12], [0.16, y - 0.04], [0.16, y + 0.1], [0, y + 0.14]], K.stone);
      moulding(B, Fs, -0.12, len + 0.12, [[0, T.top - 0.35], [0.1, T.top - 0.3], [0.1, T.top - 0.16]], K.stone);
      moulding(B, Fs, -0.52, len + 0.52, [[0, T.top + 0.1], [0.12, T.top + 0.2], [0.12, T.top + 0.38], [0.4, T.top + 0.6], [0.52, T.top + 0.74], [0.52, T.cornice]], K.stone);
      ops.forEach((row, tier) => row.forEach((o) => {
        const r = o.w / 2;
        B.use('stone');
        bandAlong(B, Fs, archOutline(o.uc - r, o.uc + r, o.y0, o.ys, 8).slice(1).concat([[o.uc - r, o.y0]]).reverse(), 0.1, 0.03, K.stoneLight);
        if (tier) {           // a lattice of stone in the two upper storeys, an iron rail in the bell storey
          const rows = 3, h = (o.ys + 0.25 - o.y0) / rows, w = 0.05, c = -0.16;
          for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
            const a = [o.uc - s * r, o.y0 + i * h], b = [o.uc + s * r, o.y0 + (i + 1) * h];
            planeFan(B, Fs, [[a[0], a[1] - w], [b[0], b[1] - w], [b[0], b[1] + w], [a[0], a[1] + w]], c, K.stoneLight);
          }
          box(B, Fs, o.uc - 0.04, o.uc + 0.04, o.y0, o.ys + r, c - 0.03, c, K.stoneLight, 'flr');
        } else {
          B.use('paint');
          box(B, Fs, o.uc - r, o.uc + r, o.y0 + 0.72, o.y0 + 0.77, -0.14, -0.1, K.iron, 'fbt');
          for (let i = 1; i < 6; i++) box(B, Fs, o.uc - r + (i * o.w) / 6 - 0.012, o.uc - r + (i * o.w) / 6 + 0.012, o.y0, o.y0 + 0.72, -0.13, -0.11, K.iron, 'flr');
        }
      }));
    } else { B.use('stone'); box(B, Fs, -0.4, len + 0.4, T.top + 0.4, T.cornice, 0, 0.45, K.stone, 'fd'); }
  });
  B.F = F; B.use('paint');
  const [a, b, c, d] = [T.u0 - 0.52, T.u1 + 0.52, T.c0 - 0.52, T.c1 + 0.52], um = (a + b) / 2, cm = (c + d) / 2, up = [0, 1, 0];
  const Q = [F(a, T.cornice, d), F(b, T.cornice, d), F(b, T.cornice, c), F(a, T.cornice, c)], top = F(um, T.cap, cm);
  for (let k = 0; k < 4; k++) B.otri(Q[k], Q[(k + 1) % 4], top, K.cap, up);
  cross(B, F, um, cm, T.cap, T.cross, 1.0, K.canvas);
}

function cross(B, F, u, c, y0, y1, half, col) {
  B.use('paint'); const w = 0.05 + (y1 - y0) * 0.018, ya = y0 + (y1 - y0) * 0.66;
  box(B, F, u - w, u + w, y0 - 0.1, y1, c - w, c + w, col, 'fblrt');
  box(B, F, u - half * 0.55, u + half * 0.55, ya - w, ya + w, c - w, c + w, col, 'fblrtd');
}

function front(B, F, near) {
  const P = ND.portico, G = ND.front, y0 = P.top, H = G.half, ctx = { B, near };
  B.F = F; B.use('stone');
  // the front above the portico: ashlar, corner pilasters, the round window
  B.pat = 1;
  const hole = disc(0, G.rose, G.roseR, near ? 28 : 12).reverse();
  if (near) wallWithHoles(B, F, -H, H, y0 - 0.1, G.eave - 0.2, G.c, [hole], K.stone, { depth: 0.45, revealCol: K.stoneLight });
  else box(B, F, -H, H, y0 - 0.1, G.eave - 0.2, G.c - 0.1, G.c, K.stone, 'f');
  B.pat = 0;
  B.use('glass'); planeFan(B, F, disc(0, G.rose, G.roseR, near ? 28 : 12), near ? G.c - 0.4 : G.c + 0.03, K.glass);
  B.use('stone');
  if (near) {
    bandAlong(B, F, hole.slice().reverse(), 0.5, 0.0, K.stoneLight, { closed: true, c: G.c + 0.12 });
    bandAlong(B, F, disc(0, G.rose, G.roseR, 28), -0.14, 0.17, K.stoneLight, { closed: true, c: G.c });
    bandAlong(B, F, disc(0, G.rose, G.roseR, 28), -0.46, 0.12, K.stoneLight, { closed: true, c: G.c });
    B.use('paint');
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4, s = Math.sin(a), co = Math.cos(a), w = 0.025, r = G.roseR; planeFan(B, F, [[-r * co - w * s, G.rose - r * s + w * co], [r * co - w * s, G.rose + r * s + w * co], [r * co + w * s, G.rose + r * s - w * co], [-r * co + w * s, G.rose - r * s - w * co]], G.c - 0.36, K.lead); }
    for (const r of [0.42, 0.82]) bandAlong(B, F, disc(0, G.rose, r, 20), 0.045, 0.02, K.lead, { closed: true, c: G.c - 0.37 });
    B.use('stone');
    for (const s of [-1, 1]) {
      const a = s < 0 ? -H - 0.02 : H - 0.95, b = a + 0.97;
      box(B, F, a, b, y0, 525.75, G.c, G.c + 0.12, K.stone, 'flr');
      box(B, F, a - 0.06, b + 0.06, 525.75, 525.95, G.c, G.c + 0.2, K.stoneLight, 'flrtd');
      box(B, F, a - 0.03, b + 0.03, 525.95, 526.1, G.c, G.c + 0.14, K.stoneLight, 'flrt');
    }
  }
  // the entablature under the pediment, its sloping cornices and the field between them
  cornice(B, F, -H, H, G.c, G.c - 0.6, [[0.02, 526.15], [0.08, 526.2], [0.08, 526.75], [0.3, 526.95], [0.62, 527.1], [0.62, 527.3]], K.stoneLight);
  const e = ND.nave.eaveU, k = (G.apex - G.eave) / e, up = [0, 1, 0], out = F.dir(0, 0, 1);
  B.pat = 1; B.otri(F(-H, G.eave - 0.02, G.c - 0.05), F(H, G.eave - 0.02, G.c - 0.05), F(0, G.apex - 0.3, G.c - 0.05), K.stone, out); B.pat = 0;
  for (const s of [-1, 1]) for (const [d, h0, h1] of [[-0.18, 0, 0.2], [-0.35, 0.2, 0.42]]) {       // two steps of the sloping cornice, under the roof's edge
    const a = [s * e, G.eave], b = [0, G.apex], c1 = d - 0.02 + 0.0;
    const pa = [a[0] - s * h0 / k * 0, a[1] - h0], pb = [b[0], b[1] - h0], pc = [b[0], b[1] - h1], pd = [a[0] - s * h1 / k, a[1]];
    B.oquad(F(pa[0], pa[1] + (h0 ? h0 * 0 : 0), c1), F(pb[0], pb[1], c1), F(pc[0], pc[1], c1), F(pd[0], pd[1], c1), K.stoneLight, out);
    B.oquad(F(pd[0], pd[1], c1), F(pc[0], pc[1], c1), F(pc[0], pc[1], G.c - 0.05), F(pd[0], pd[1], G.c - 0.05), K.stoneDark, F.dir(0, -1, 0));
  }
  cross(B, F, 0, -0.75, G.apex, 531.3, 0.85, K.stoneLight);

  // the portico: floor and steps, plinths, columns, entablature with its ceiling
  B.use('stone'); B.pat = 0; B.F = F;
  const lo = ND.terrace - 0.5, n = P.steps, rise = (ND.floor - ND.terrace) / n, run = (P.stepC[0] - P.stepC[1]) / (n - 1), uL = -P.half, uR = P.right;
  box(B, F, uL, uR - 1.2, lo, ND.floor, P.wall, P.stepC[1], K.step, 'ftlr');
  for (let i = 1; i < n; i++) box(B, F, uL, uR - 1.2 + i * 0.24, lo, ND.floor - i * rise, P.wall, P.stepC[1] + i * run, K.step, 'ftr');
  for (const u of P.cols) {
    box(B, F, u - 0.62, u + 0.62, lo, 512.45, P.colC - 0.62, P.colC + 0.62, K.plinth, 'fblrt');
    const [x, , z] = F(u, 0, P.colC), seg = near ? 20 : 8;
    revolve(B, x, z, near ? [[0.6, 512.45], [0.62, 512.55], [0.56, 512.68], [0.5, 512.74], [0.5, 514.6], [0.47, 517], [0.43, 519.0], [0.46, 519.04], [0.44, 519.1], [0.56, 519.28]] : [[0.5, 512.45], [0.45, 519.28]], seg, K.stone, { cap: false });
    box(B, F, u - 0.58, u + 0.58, 519.28, P.soffit, P.colC - 0.58, P.colC + 0.58, K.stoneLight, 'fblrd');
  }
  const cf = P.colC + 0.47;
  B.pat = 1;
  box(B, F, uL + 0.02, -uL - 0.02, P.soffit, P.top - 0.5, P.wall, cf, K.stone, 'flr');
  B.pat = 0;
  box(B, F, uL + 0.02, -uL - 0.02, P.soffit, P.soffit + 0.05, P.wall, cf, K.stoneDark, 'd');
  cornice(B, F, uL, -uL, cf, P.wall, [[0.02, P.top - 0.62], [0.1, P.top - 0.55], [0.1, P.top - 0.42], [0.42, P.top - 0.22], [0.55, P.top - 0.14], [0.55, P.top]], K.stoneLight);
  B.use('paint'); box(B, F, uL - 0.55, -uL + 0.55, P.top, P.top + 0.04, G.c, cf + 0.55, K.copper, 'ft'); box(B, F, uL - 0.55, -uL + 0.55, P.top, P.top + 0.04, P.wall, G.c, K.copper, 't');
  // the wall behind it: door in a stone frame, a window on either side, a niche with the Virgin over the door
  B.use('stone');
  const ops = [{ uc: 0, w: 2.1, y0: ND.floor, ys: ND.floor + 3.1, depth: 0.45, back: 'dark' }, { uc: 0, w: 1.2, y0: 516.9, ys: 518.1, arch: true, depth: 0.4, back: 'none' },
    ...[-3.35, 3.35].map((uc) => ({ uc, w: 0.75, y0: 513.75, ys: 515.65, depth: 0.25, back: 'window', frame: true, sill: true }))];
  const Fw = subFrame(F, -H, P.wall, 1, 0), shift = (o) => ({ ...o, uc: o.uc + H });
  zone(ctx, Fw, 0, 2 * H, ND.floor - 0.6, P.soffit + 0.1, 1, K.stone, ops.map(shift));
  B.F = F; B.use('stone');
  if (near) {
    planeFan(B, F, archOutline(-0.6, 0.6, 516.9, 518.1, 10), P.wall - 0.4, K.stoneDark);
    const [x, , z] = F(0, 0, P.wall - 0.16); revolve(B, x, z, [[0.24, 516.95], [0.2, 517.6], [0.23, 518.0], [0.1, 518.16], [0.13, 518.3], [0.02, 518.48]], 10, K.stoneLight, { cap: false });
    B.use('paint'); doors(B, F, 0, 1.03, ND.floor, ND.floor + 3.05, P.wall - 0.4); B.use('stone');
    bandAlong(B, F, [[-1.06, ND.floor], [-1.06, ND.floor + 3.12], [1.06, ND.floor + 3.12], [1.06, ND.floor]], 0.42, 0.14, K.stoneLight, { c: P.wall });
    moulding(B, F, -1.7, 1.7, [[0, 515.75], [0.12, 515.8], [0.3, 515.95], [0.3, 516.08]], K.stoneLight, { c: P.wall });
    for (const u of [-3.35, 3.35]) moulding(B, F, u - 0.72, u + 0.72, [[0, 515.95], [0.1, 516.0], [0.2, 516.1], [0.2, 516.2]], K.stoneLight, { c: P.wall });
  }
  // the drop beside the portico, down to the placette
  B.pat = RENDER; box(B, F, uL - 0.02, uL + 0.2, 504, ND.floor, P.wall, P.colC + 0.62, K.cream, 'fl'); B.pat = 0;
}

/** Two bronze leaves with a pattern of nested frames */
function doors(B, F, uc, half, y0, y1, c) {
  const col = rgb('#37312a'), hi = rgb('#6a5d49');
  for (const s of [-1, 1]) {
    const a = s < 0 ? uc - half : uc + 0.02, b = s < 0 ? uc - 0.02 : uc + half;
    box(B, F, a, b, y0, y1, c, c + 0.08, col, 'flr');
    const m = 5, h = (y1 - y0 - 0.2) / m;
    for (let i = 0; i < m; i++) for (const [d, w] of [[0.1, 0.035], [0.24, 0.03]]) {
      const u0 = a + d, u1 = b - d, v0 = y0 + 0.1 + i * h + d * 0.55, v1 = y0 + 0.1 + (i + 1) * h - d * 0.55;
      if (v1 - v0 < 0.1) continue;
      for (const [p, q, r, t] of [[u0, u1, v0, v0 + w], [u0, u1, v1 - w, v1], [u0, u0 + w, v0, v1], [u1 - w, u1, v0, v1]]) box(B, F, p, q, r, t, c + 0.08, c + 0.11, hi, 'f');
    }
  }
}

function body(B, F, near) {
  const N = ND.nave, A = ND.aisle, ctx = { B, near }, up = [0, 1, 0], G = ND.front, T = ND.tower;
  // five metres from bay to bay
  const bays = (c0, c1) => { const out = []; for (let c = -14; c > c1 + 2; c -= 4.9) if (c < c0 - 1.5) out.push(c); return out; };
  // right aisle: front with the side door, long wall with two small round-headed windows, then tall ones
  let Fs = subFrame(F, ND.portico.half - 0.1, A.front, 1, 0); B.F = Fs;
  const wF = A.wall - ND.portico.half + 0.1, ud = 8.0 - ND.portico.half + 0.1;
  zone(ctx, Fs, 0, wF, ND.terrace - 0.6, A.top - 1.3, RENDER, K.cream, [{ uc: ud, w: 1.6, y0: ND.floor, ys: ND.floor + 3.3, depth: 0.45, back: 'dark' }]);
  B.use('stone'); B.pat = 0;
  box(B, Fs, -0.1, wF, ND.terrace - 0.6, ND.floor + 0.15, 0, 0.05, K.plinth, near ? 'ft' : 'f');
  if (near) {
    bandAlong(B, Fs, [[ud - 0.82, ND.floor], [ud - 0.82, ND.floor + 3.32], [ud + 0.82, ND.floor + 3.32], [ud + 0.82, ND.floor]], 0.38, 0.12, K.stoneLight);
    moulding(B, Fs, ud - 1.45, ud + 1.45, [[0, 515.9], [0.12, 515.95], [0.28, 516.1], [0.28, 516.22]], K.stoneLight);
    B.use('glass'); box(B, Fs, ud - 0.78, ud + 0.78, ND.floor, ND.floor + 3.25, -0.42, -0.4, K.glass, 'f'); B.use('paint'); box(B, Fs, ud - 0.03, ud + 0.03, ND.floor, ND.floor + 3.25, -0.4, -0.36, K.iron, 'flr');
  }
  const ent = [[0, A.top - 1.32], [0.08, A.top - 1.28], [0.08, A.top - 0.75], [0.28, A.top - 0.5], [0.7, A.top - 0.22], [0.7, A.top]];
  B.use('stone'); B.F = F;
  cornice(B, F, ND.portico.half - 0.1, A.wall, A.front, A.back, ent, K.stoneLight, 'fr');
  B.pat = RENDER; box(B, F, ND.portico.half - 0.1, A.wall, A.top - 1.35, A.top, A.front - 0.3, A.front, K.cream, 'f'); B.pat = 0;
  const LR = A.front - A.back, g = near ? 1 : 0;
  Fs = subFrame(F, A.wall, A.front, 0, -1); B.F = Fs;
  zone(ctx, Fs, 0, LR, 508.0, A.top - 0.6, RENDER, K.white, [...[2.6, 5.2].map((uc) => ({ uc, w: 1.35, y0: 517.0, ys: 517.35, arch: true, depth: 0.3, back: 'window', frame: true, sill: true })),
    { uc: 1.3, w: 0.9, y0: ND.terrace, ys: ND.terrace + 2.1, depth: 0.2, back: 'dark', frame: true },
    ...bays(A.front, A.back).map((c) => ({ uc: A.front - c, w: 1.5, y0: 513.9, ys: 517.9, arch: true, depth: 0.32, back: 'window', frame: true, sill: true }))]);
  if (g) { B.use('stone'); box(B, Fs, 0, LR, 508.0, 512.0, 0, 0.05, K.plinth, 'ft'); }
  // left aisle above the shops, from the tower back
  Fs = subFrame(F, -A.wall, A.back, 0, 1); B.F = Fs;
  const LL = T.c0 - A.back;
  zone(ctx, Fs, 0, LL, 504.0, A.top - 0.6, RENDER, K.white, bays(T.c0, A.back).map((c) => ({ uc: c - A.back, w: 1.5, y0: 516.2, ys: 517.9, arch: true, depth: 0.32, back: 'window', frame: true, sill: true })));
  B.use('stone'); moulding(B, Fs, 0, LL, ent, K.stoneLight);
  // the tower's base carries the aisles' cornice on
  cornice(B, F, T.u0, -ND.portico.half - 0.1, T.c1, T.c0, ent, K.stoneLight, 'fl');
  if (near) moulding(B, F, T.u0 - 0.06, -ND.portico.half, [[0, 511.5], [0.08, 511.55], [0.08, 511.72], [0, 511.76]], K.stoneLight, { c: T.c1 });
  // backs of the aisles
  for (const [a, b] of [[-A.wall, -N.half], [N.half, A.wall]]) {
    Fs = subFrame(F, b, A.back, -1, 0); B.F = Fs; zone(ctx, Fs, 0, b - a, 506.0, A.top, RENDER, K.white, []);
    const hi = a < 0 ? 0 : b - a; B.pat = RENDER; B.otri(Fs(0, A.top - 0.01, 0), Fs(b - a, A.top - 0.01, 0), Fs(hi, A.high, 0), K.white, Fs.dir(0, 0, 1)); B.pat = 0;
  }
  // clerestory
  for (const s of [1, -1]) {
    const c0 = s > 0 ? G.c : T.c0 + 0.02;
    Fs = s > 0 ? subFrame(F, N.half, c0, 0, -1) : subFrame(F, -N.half, N.back, 0, 1); B.F = Fs;
    const len = c0 - N.back;
    zone(ctx, Fs, 0, len, 520.8, G.eave + 0.1, RENDER, K.white, bays(c0, A.back).concat(s > 0 ? [-9.1] : []).map((c) => ({ uc: s > 0 ? c0 - c : c - N.back, w: 1.5, y0: 524.0, ys: 525.0, arch: true, depth: 0.3, back: 'window', frame: true, sill: true })));
    B.use('stone');
    if (near) { moulding(B, Fs, 0, len, [[0, 526.5], [0.1, 526.6], [0.1, 526.85], [0.4, 527.05], [0.6, 527.2]], K.stoneLight); for (let u = 0.5; u < len; u += 0.55) box(B, Fs, u, u + 0.22, 526.62, 526.82, 0.1, 0.24, K.stoneLight, 'flrd'); }
  }
  // apse
  const [ax, , az] = F(0, 0, N.back), R = N.half, seg = near ? 24 : 10, base = Math.atan2(-F.n[1], -F.n[0]);
  const P = (r, y, k) => { const a = base - Math.PI / 2 + (Math.PI * k) / seg; return [ax + r * Math.cos(a), y, az + r * Math.sin(a)]; };
  B.F = null; B.use('stone');
  for (let k = 0; k < seg; k++) {
    const o = [Math.cos(base - Math.PI / 2 + (Math.PI * (k + 0.5)) / seg), 0, Math.sin(base - Math.PI / 2 + (Math.PI * (k + 0.5)) / seg)];
    B.pat = RENDER; B.oquad(P(R, 506, k), P(R, 506, k + 1), P(R, G.eave, k + 1), P(R, G.eave, k), K.white, o); B.pat = 0;
    B.oquad(P(R + 0.6, G.eave - 0.02, k), P(R + 0.6, G.eave - 0.02, k + 1), P(R, G.eave - 0.45, k + 1), P(R, G.eave - 0.45, k), K.stoneLight, [o[0], -1, o[2]]);
  }
  for (const d of [-60, -20, 20, 60]) {
    const a = base + (d * Math.PI) / 180, Ft = makeFrame([ax + R * Math.cos(a), az + R * Math.sin(a)], [Math.sin(a), -Math.cos(a)], [Math.cos(a), Math.sin(a)]);
    B.F = Ft; B.use('glass'); planeFan(B, Ft, archOutline(-0.6, 0.6, 522.4, 524.4, 8), 0.03, K.glass); B.use('stone');
    if (near) bandAlong(B, Ft, archOutline(-0.6, 0.6, 522.4, 524.4, 8).slice(1).concat([[-0.6, 522.4]]).reverse(), 0.16, 0.08, K.stoneLight);
  }
  // roofs: light grey over the nave, copper over the aisles; they are 6 cm thick at the eaves
  B.use('paint'); B.F = F;
  const e = N.eaveU, ov = ND.front.apex;
  for (const s of [-1, 1]) {
    B.oquad(F(0, ov, 0), F(s * e, G.eave, 0), F(s * e, G.eave, N.back), F(0, ov, N.back), K.roof, up);
    B.oquad(F(s * e, G.eave, 0), F(s * e, G.eave - 0.1, 0), F(s * e, G.eave - 0.1, N.back), F(s * e, G.eave, N.back), K.lead, F.dir(s, 0, 0));
    B.oquad(F(s * e, G.eave, 0), F(0, ov, 0), F(0, ov - 0.1, 0), F(s * e, G.eave - 0.1, 0), K.lead, F.dir(0, 0, 1));
    if (near) for (let c = -0.6; c > N.back; c -= 1.1) B.oquad(F(0, ov + 0.03, c), F(s * e, G.eave + 0.03, c), F(s * e, G.eave + 0.03, c - 0.04), F(0, ov + 0.03, c - 0.04), K.lead, up);   // seams
  }
  for (let k = 0; k < seg; k++) B.otri(P(e, G.eave, k), P(e, G.eave, k + 1), [ax, ov, az], K.roof, up);
  const ea = A.eaveU, back = A.back - 0.6, fr = A.front + 0.7;
  B.oquad(F(N.half, A.high, fr - A.hip), F(ea, A.top, fr), F(ea, A.top, back), F(N.half, A.high, back), K.copper, up);
  B.otri(F(N.half, A.top, fr), F(ea, A.top, fr), F(N.half, A.high, fr - A.hip), K.copper, up);
  B.oquad(F(-N.half, A.high, T.c0), F(-ea, A.top, T.c0), F(-ea, A.top, back), F(-N.half, A.high, back), K.copper, up);
  if (near) for (const s of [-1, 1]) for (let c = (s > 0 ? fr - A.hip : T.c0) - 0.5; c > back; c -= 0.62) B.oquad(F(s * N.half, A.high + 0.035, c), F(s * ea, A.top + 0.035, c), F(s * ea, A.top + 0.035, c - 0.035), F(s * N.half, A.high + 0.035, c - 0.035), K.copperDark, up);
  B.pat = RENDER; box(B, F, 3.1, 4.2, 527.5, 529.0, -4.1, -2.9, K.white, 'fblrt'); B.pat = 0;                 // chimney
  B.F = null;
}

function forecourt(B, F, near) {
  const S = ND.shop, up = [0, 1, 0], y0 = ND.square - 0.6;
  // the shop: glazed front, flat roof back to the terrace wall, a canopy over the entrance, two yellow awnings
  const len = S.c1 - S.c0, Fs = subFrame(F, S.u, S.c0, 0, 1);                       // u from left (church) to right (street) seen from the placette
  B.F = Fs;
  const n = 5, bay = (len - 0.4) / n, holes = Array.from({ length: n }, (_, k) => rectOutline(0.2 + k * bay + 0.14, 0.2 + (k + 1) * bay - 0.14, k === 2 ? ND.square + 0.02 : ND.square + 0.5, 507.35));
  B.use('stone'); B.pat = 0;
  B.pat = RENDER; if (near) wallWithHoles(B, Fs, 0, len, y0, S.top, 0, holes, K.cream, { depth: 0.16, revealCol: K.stoneDark }); else box(B, Fs, 0, len, y0, S.top, -0.1, 0, K.cream, 'f'); B.pat = 0;
  B.use('glass'); for (const h of holes) planeFan(B, Fs, h, near ? -0.15 : 0.02, K.glass);
  if (near) {
    B.use('paint');
    for (const h of holes) {
      const [a, b] = [h[0][0], h[1][0]], [p, q] = [h[0][1], h[2][1]];
      for (const u of [a + 0.03, (a + b) / 2, b - 0.03]) box(B, Fs, u - 0.03, u + 0.03, p, q, -0.15, -0.09, K.frame, 'flr');
      for (const y of [p + 0.03, q - 0.55, q - 0.03]) box(B, Fs, a, b, y - 0.03, y + 0.03, -0.15, -0.1, K.frame, 'ftd');
    }
    inscription(B, Fs, 'LIBRAIRIE LE VALENTIN', len / 2, 507.62, 0.34, 0.02, K.frame);
  }
  B.use('stone'); B.F = F;
  box(B, F, S.u - 0.12, S.back, S.top - 0.02, S.top + 0.14, S.c0 - 0.05, S.c1 + 0.05, K.stoneLight, 'fblrtd');
  B.pat = RENDER; box(B, F, S.u, S.back, y0, S.top, S.c0, S.c1, K.cream, 'fb'); B.pat = 0;
  box(B, F, S.u - 0.8, S.u, S.top + 0.02, S.top + 0.17, S.canopy[0], S.canopy[1], K.stoneLight, 'fblrtd');
  B.pat = RENDER; box(B, F, -5.35, S.back + 0.05, S.top, ND.terrace + 0.12, ND.portico.colC + 0.5, 5.2, K.cream, 'fbl'); box(B, F, -5.42, -4.95, ND.terrace + 0.1, ND.terrace + 0.2, ND.portico.colC + 0.6, 5.1, K.stoneLight, 'fblrt'); B.pat = 0;   // the terrace's own wall over it, with its coping
  B.use('paint');
  for (const [a, b] of [[S.c0 + 0.6, 4.7], [5.6, 9.9]]) {
    const inner = S.u - 0.02, outer = S.u - 2.1, yi = 507.55, yo = 507.0;
    B.oquad(F(inner, yi, a), F(inner, yi, b), F(outer, yo, b), F(outer, yo, a), K.awning, up);
    B.oquad(F(outer, yo, a), F(outer, yo, b), F(outer, yo - 0.2, b), F(outer, yo - 0.2, a), K.awning, F.dir(-1, 0, 0));
    if (near) for (const c of [a + 0.15, b - 0.15]) box(B, F, outer + 0.1, inner, yo - 0.12, yo - 0.08, c - 0.02, c + 0.02, K.frame, 'fbd');
  }
  // railings
  for (const [a, b] of RAILS) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), Fr = subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), y = a[2];
    B.F = Fr;
    box(B, Fr, 0, L, y + 0.98, y + 1.03, -0.025, 0.025, K.iron, 'fbtd');
    if (!near) continue;
    box(B, Fr, 0, L, y + 0.1, y + 0.13, -0.012, 0.012, K.iron, 'fbt');
    const m = Math.round(L / 1.6); for (let k = 0; k <= m; k++) box(B, Fr, (k * L) / m - 0.022, (k * L) / m + 0.022, y - 0.05, y + 0.98, -0.022, 0.022, K.iron, 'fblr');
    const q = Math.round(L / 0.14); for (let k = 1; k < q; k++) box(B, Fr, (k * L) / q - 0.007, (k * L) / q + 0.007, y + 0.12, y + 0.98, -0.007, 0.007, K.iron, 'fl');
  }
  B.F = F;
  // public bookcase (OSM 4828205869) and the parasols of the terrace
  const [bu, bc] = ND.bookcase, g = ND.square - 0.03;
  box(B, F, bu - 0.5, bu + 0.5, g, g + 2.0, bc - 0.22, bc + 0.22, K.wood, 'fblrt');
  box(B, F, bu - 0.56, bu + 0.56, g + 2.0, g + 2.07, bc - 0.3, bc + 0.32, K.lead, 'fblrtd');
  if (near) {
    for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { const u = bu - 0.41 + i * 0.092, h = 0.24 + 0.07 * ((i * 7 + k * 3) % 5) / 5; box(B, F, u, u + 0.08, g + 0.25 + k * 0.42, g + 0.25 + k * 0.42 + h, bc + 0.22, bc + 0.235, rgb(['#8c3b2e', '#2f4d6b', '#c9b98d', '#3e5c40', '#6b5a7a', '#b0793a', '#ded8c8'][(i * 3 + k * 5) % 7]), 'ft'); }
    B.use('glass'); for (const s of [-1, 1]) box(B, F, bu + (s < 0 ? -0.45 : 0.02), bu + (s < 0 ? -0.02 : 0.45), g + 0.18, g + 0.2, bc + 0.22, bc + 0.24, K.glass, 'f');
    B.use('paint');
  }
  for (const [u, c] of ND.parasols) {
    const [x, , z] = F(u, 0, c);
    revolve(B, x, z, [[0.025, g], [0.025, g + 2.7]], 6, K.frame, { cap: false });
    revolve(B, x, z, [[1.75, g + 2.25], [0.02, g + 2.85]], near ? 8 : 6, K.canvas, { cap: false });
    if (near) { revolve(B, x, z, [[0.3, g], [0.3, g + 0.06], [0.04, g + 0.1]], 10, K.lead, { cap: false }); revolve(B, x, z, [[0.42, g + 0.7], [0.42, g + 0.74]], 14, K.canvas); }
  }
  B.F = null;
}

export function buildNotreDame(B, { lod = 'near' } = {}) {
  const near = lod === 'near', F = ndFrame();
  tower(B, F, near); front(B, F, near); body(B, F, near); forecourt(B, F, near);
  B.F = null;
  return B;
}

/** What stops the bicycle: { decks, circles, walls, solids } in world metres. */
export function ndColliders() {
  const F = ndFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, P = ND.portico, S = ND.shop;
  const at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; }, um = (P.right - P.half) / 2;
  return {
    decks: [{ pts: [at(um, 0.3, ND.terrace), at(um, P.stepC[1], ND.floor), at(um, P.wall, ND.floor)], width: P.half + P.right }],
    circles: [...P.cols.map((u) => ({ p: xz(u, P.colC), r: 0.66, y0: ND.terrace - 0.5, y1: P.soffit })), ...ND.parasols.map(([u, c]) => ({ p: xz(u, c), r: 0.35, y0: ND.square - 0.5, y1: ND.square + 2.2 })), { p: xz(...ND.bookcase), r: 0.5, y0: ND.square - 0.5, y1: ND.square + 2 }],
    solids: [{ ring: [xz(-P.half, P.wall), xz(ND.aisle.wall, P.wall), xz(ND.aisle.wall, P.wall - 1), xz(-P.half, P.wall - 1)], y0: 503, y1: 530 },
      { ring: [xz(S.u, S.c0), xz(S.u, S.c1), xz(S.back, S.c1), xz(S.back, S.c0)], y0: 503, y1: S.top },
      { ring: [xz(-P.half - 0.05, P.wall), xz(-P.half - 0.05, S.c0), xz(S.back, S.c0), xz(S.back, P.wall)], y0: 503, y1: ND.terrace - 0.3 }],
    rails: RAILS.map(([a, b]) => ({ a: xz(a[0], a[1]), b: xz(b[0], b[1]), y0: a[2] - 0.4, y1: a[2] + 1.03 })),
  };
}

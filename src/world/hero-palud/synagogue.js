// Synagogue de Lausanne, Avenue Juste-Olivier (w19, report 53). Owner: hero-palud.
// Measured in the 2025 laser survey (walls, eaves, ridges, domes, terrace); rose, arcades, tablets and colours from photos of the front.
// Frame: u along the front (right = south-west when facing it), y up, c outward to the street; u = 0 on the ridge of the nave.
// - front block: straight white wall with a round gable over the rose window, a square tower with a copper dome on either side, copper barrel
//   roof between them, the tables of the law on top; three doors under round arches onto the round terrace
// - behind it: nave with a row of small windows over two aisles, half-round apse, two low annexes
import { box, archOutline, wallWithHoles, moulding, bandAlong, revolve, planeFan, subFrame, makeFrame, rgb } from './geom.js';
import { zone } from './rumine.js';

export const SY = {
  frame: { o: [280.34, -230.89], n: [-0.5736, -0.8192], t: [-0.8192, 0.5736] },
  street: 474.2, terrace: 477.85, base: 473.4,
  front: { half: 8.45, c: 1.3, back: -3.1, corner: 490.3, rough: 481.0 },
  gable: { r: 4.75, y: 491.7, top: 496.45, tablets: 499.4 },
  dome: { u: 6.25, c: -0.7, r: 2.04, y: 491.2, mid: 491.86, top: 493.9 },
  barrel: { r: 3.46, top: 495.75 },
  rose: { y: 490.7, r: 2.45 },
  nave: { half: 5.1, eaveU: 5.55, eave: 491.4, ridge: 494.5, back: -24.5, parapet: 495.1 },
  aisle: { wall: 8.05, eaveU: 8.6, eave: 487.6, high: 489.25 },
  apse: { r: 4.6, eave: 487.6, top: 491.7 },
  annex: { u0: 4.4, u1: 8.0, back: -26.5, top: 482.2 },
  chimneys: [-4.6, -9.1],
  round: { c: 3.0, r: 4.4, rail: 1.0 },          // the terrace: a disc, and a strip along the front to the right
  strip: [[8.8, 3.45], [11, 1.4]],                // ... with a bevelled corner
  stair: { u0: -8.2, u1: -4.3, c0: 2.7, c1: 4.4, low: 476.0 },                  // up from the garden on the left
  side: { u0: 8.55, u1: 10.85, c0: 0.8, c1: -3.9, low: 475.0 },                  // down along the side wall on the right
  doors: [-2.95, 0, 2.95],
};
export const syFrame = () => makeFrame(SY.frame.o, SY.frame.t, SY.frame.n);

const RENDER = -1, ROUGH = 4;
const K = {
  white: rgb('#e4e3de'), stone: rgb('#a8a69d'), carved: rgb('#97968e'), light: rgb('#b9b7ad'), rough: rgb('#aba695'), dark: rgb('#191a1b'), glass: rgb('#1d262b'),
  copper: rgb('#5c6a60'), copperDark: rgb('#434b45'), tile: rgb('#817b6a'), wood: rgb('#4a3526'), iron: rgb('#26282a'), floor: rgb('#8f8c83'),
};
const disc = (uc, yc, r, n, a0 = 0) => Array.from({ length: n }, (_, k) => [uc + r * Math.cos(a0 + (2 * Math.PI * k) / n), yc + r * Math.sin(a0 + (2 * Math.PI * k) / n)]);
const arc = (uc, yc, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [uc + r * Math.cos(a), yc + r * Math.sin(a)]; });

/** Top edge of a tower wall between u0 and u1: a flat arch, 1 m high. */
const scallop = (u0, u1, n) => { const h = 1.0, w = (u1 - u0) / 2, R = (w * w + h * h) / (2 * h), a = Math.asin(w / R); return arc((u0 + u1) / 2, SY.front.corner + h - R, R, Math.PI / 2 + a, Math.PI / 2 - a, n); };

function front(B, F, near) {
  const P = SY.front, G = SY.gable, H = P.half, n = near ? 24 : 10, m = near ? 8 : 4;
  B.F = F;
  // the wall, from the terrace up: its top edge is arch – big arch – arch
  const top = [...scallop(-H, -G.r, m), ...arc(0, G.y, G.r, Math.PI, 0, n), ...scallop(G.r, H, m)];
  const door = SY.doors.map((uc) => archOutline(uc - 1, uc + 1, SY.terrace, 481.15, near ? 12 : 6));
  const small = Array.from({ length: 8 }, (_, k) => archOutline(-3.4 + k * 0.971 - 0.3, -3.4 + k * 0.971 + 0.3, 484.0, 485.0, near ? 8 : 4));
  const slit = [-1, 1].map((s) => archOutline(s * 6.35 - 0.28, s * 6.35 + 0.28, 485.2, 489.35, near ? 8 : 4));
  const rose = disc(0, SY.rose.y, SY.rose.r, near ? 36 : 14), side = [-1, 1].flatMap((s) => [-0.36, 0.36].map((d) => [[s * 6.35 + d - 0.27, 480.55], [s * 6.35 + d + 0.27, 480.55], [s * 6.35 + d + 0.27, 481.85], [s * 6.35 + d - 0.27, 481.85]]));
  const outline = [[-H, SY.terrace - 0.6], [H, SY.terrace - 0.6], ...top.slice().reverse()];
  const holes = [...door, ...small, ...slit, rose, ...side];
  B.use('stone'); B.pat = RENDER;
  wallWithHoles(B, F, 0, 0, 0, 0, P.c, near ? holes : [], K.white, { outline, depth: near ? 0.5 : 0, revealCol: K.light });
  // its thickness above the roofs behind it
  for (let i = 0; i + 1 < top.length; i++) { const [a, b] = [top[i], top[i + 1]]; B.oquad(F(a[0], a[1], P.c), F(b[0], b[1], P.c), F(b[0], b[1], P.c - 0.55), F(a[0], a[1], P.c - 0.55), K.stone, F.dir(a[1] - b[1], b[0] - a[0], 0)); }
  B.pat = RENDER; planeFan(B, subFrame(F, 0, P.c - 0.55, -1, 0), arc(0, G.y, G.r, 0, Math.PI, n), 0, K.white); B.pat = 0;
  B.use('glass');
  for (const h of [...small, ...slit, rose, ...side]) planeFan(B, F, h, near ? P.c - 0.42 : P.c + 0.03, K.glass);
  B.use('paint'); for (const h of door) planeFan(B, F, h, near ? P.c - 0.48 : P.c + 0.03, K.wood);
  // rough stone below: beside the doors, round the corners, down to the street
  B.use('stone'); B.pat = ROUGH;
  for (const s of [-1, 1]) {
    const a = s < 0 ? -H - 0.06 : 4.35, b = s < 0 ? -4.35 : H + 0.06;
    if (near) wallWithHoles(B, F, a, b, SY.terrace - 0.6, 480.45, P.c + 0.08, [], K.rough); else box(B, F, a, b, SY.terrace - 0.6, 480.45, P.c, P.c + 0.08, K.rough, 'f');
    if (near) for (const [p, q] of [[a, s * 6.35 - 0.72], [s * 6.35 + 0.72, b]]) box(B, F, p, q, 480.45, P.rough + 0.8, P.c, P.c + 0.08, K.rough, 'flrt');
  }
  box(B, F, -H - 0.06, H + 0.06, SY.base, SY.terrace - 0.6, P.c - 0.1, P.c + 0.08, K.rough, 'fl');
  B.pat = 0;
  if (!near) {
    for (const h of door) bandAlong(B, F, h.slice(2).reverse(), 0.4, 0.06, K.stone, { c: P.c });
    bandAlong(B, F, arc(0, G.y, G.r - 0.75, Math.PI, 0, 10), 0.7, 0.06, K.carved, { c: P.c });
    return tablets(B, F, near);
  }
  // doors: carved archivolts on short piers, two leaves with a glazed upper part
  for (const [i, uc] of SY.doors.entries()) {
    const ring = arc(uc, 481.15, 1.02, Math.PI, 0, 14);
    bandAlong(B, F, ring, 0.24, 0.1, K.light, { c: P.c }); bandAlong(B, F, arc(uc, 481.15, 1.26, Math.PI * 0.97, Math.PI * 0.03, 14), 0.2, 0.17, K.carved, { c: P.c });
    for (const s of i === 0 ? [-1, 1] : [1]) { box(B, F, uc + s * 1.475 - 0.42, uc + s * 1.475 + 0.42, 480.85, 481.15, P.c, P.c + 0.16, K.stone, 'fblrtd'); box(B, F, uc + s * 1.475 - 0.28, uc + s * 1.475 + 0.28, SY.terrace, 480.85, P.c, P.c + 0.07, K.stone, 'flr'); }
    B.use('paint');
    box(B, F, uc - 0.03, uc + 0.03, SY.terrace, 481.0, P.c - 0.48, P.c - 0.42, K.dark, 'flr'); box(B, F, uc - 1, uc + 1, 480.95, 481.1, P.c - 0.48, P.c - 0.38, K.dark, 'ftd');
    B.use('glass'); for (const s of [-1, 1]) box(B, F, uc + s * 0.5 - 0.3, uc + s * 0.5 + 0.3, 479.2, 480.7, P.c - 0.47, P.c - 0.45, K.glass, 'f');
    B.use('stone');
  }
  // row of eight small windows on short columns
  for (const h of small) bandAlong(B, F, h.slice(2).reverse(), 0.17, 0.09, K.stone, { c: P.c });
  for (let k = 0; k <= 8; k++) { const u = -3.4 + (k - 0.5) * 0.971; box(B, F, u - 0.12, u + 0.12, 484.0, 484.85, P.c, P.c + 0.06, K.light, 'flr'); box(B, F, u - 0.18, u + 0.18, 484.85, 485.02, P.c, P.c + 0.12, K.stone, 'fblrtd'); }
  box(B, F, -4.1, 4.1, 483.82, 484.0, P.c, P.c + 0.14, K.stone, 'fblrtd');
  // slits of the towers, coupled windows below them
  for (const s of [-1, 1]) {
    const u = s * 6.35;
    bandAlong(B, F, arc(u, 489.35, 0.3, Math.PI, 0, 8), 0.26, 0.1, K.carved, { c: P.c });
    box(B, F, u - 0.5, u + 0.5, 485.0, 485.2, P.c, P.c + 0.22, K.stone, 'fblrtd');
    box(B, F, u - 0.85, u + 0.85, 481.95, 482.12, P.c, P.c + 0.24, K.stone, 'fblrtd'); box(B, F, u - 0.8, u + 0.8, 480.38, 480.55, P.c, P.c + 0.16, K.stone, 'fblrtd');
    box(B, F, u - 0.09, u + 0.09, 480.55, 481.95, P.c - 0.2, P.c + 0.1, K.light, 'flr');
    // corbels: under the big arch, and the capital of the corner pier
    for (let i = 0; i < 3; i++) box(B, F, s * G.r - 0.34 - i * 0.07, s * G.r + 0.34 + i * 0.07, 489.25 + i * 0.36, 489.61 + i * 0.36, P.c, P.c + 0.1 + i * 0.05, K.carved, 'fblrtd');
    bandAlong(B, F, (s < 0 ? scallop(-H, -G.r, 8) : scallop(G.r, H, 8)).map(([a, y]) => [a, y - 0.44]), 0.42, 0.16, K.carved, { c: P.c });
  }
  // the big arch: carved band between two mouldings, following the gable down to its corbels
  const run = (r) => [[-r, 490.3], ...arc(0, G.y, r, Math.PI, 0, 28), [r, 490.3]];
  bandAlong(B, F, run(G.r - 0.95), 0.16, 0.16, K.light, { c: P.c }); bandAlong(B, F, run(G.r - 0.79), 0.56, 0.08, K.carved, { c: P.c }); bandAlong(B, F, run(G.r - 0.23), 0.27, 0.24, K.light, { c: P.c });
  for (let k = 1; k < 26; k++) { const a = (Math.PI * k) / 26, r = G.r - 0.51; planeFan(B, F, disc(r * Math.cos(a), G.y + r * Math.sin(a), 0.17, 6, a), P.c + 0.11, K.light); }     // carved flowers
  roseWindow(B, F);
  tablets(B, F, near);
}

function roseWindow(B, F) {
  const { y, r } = SY.rose, c = SY.front.c;
  B.use('stone'); B.pat = 0;
  bandAlong(B, F, disc(0, y, r, 36).reverse(), 0.3, 0.12, K.stone, { closed: true, c }); bandAlong(B, F, disc(0, y, r + 0.3, 36).reverse(), 0.14, 0.2, K.light, { closed: true, c });
  // twelve petals and the hub with the star, cut out of one slab
  const petal = (k) => { const a = (Math.PI * 2 * (k + 0.5)) / 12, ro = 1.86, w = 0.36, pts = [[0.98, -0.1], [ro, -w], ...[1, 2, 3, 4, 5].map((i) => { const b = -Math.PI / 2 + (Math.PI * i) / 6; return [ro + w * Math.cos(b), w * Math.sin(b)]; }), [ro, w], [0.98, 0.1]]; return pts.map(([p, q]) => [p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]); };
  wallWithHoles(B, F, 0, 0, 0, 0, c - 0.14, [disc(0, y, 0.74, 18), ...Array.from({ length: 12 }, (_, k) => petal(k))], K.light, { outline: disc(0, y, r, 36), depth: 0.2, revealCol: K.stone });
  bandAlong(B, F, disc(0, y, 0.76, 18).reverse(), 0.1, 0.07, K.stone, { closed: true, c: c - 0.14 });
  for (const s of [0, 1]) bandAlong(B, F, disc(0, y, 0.72, 3, Math.PI / 2 + s * Math.PI), 0.09, 0.08 + s * 0.01, K.light, { closed: true, c: c - 0.24 });
}

/** The two tables of the law on their pedestal over the gable. */
function tablets(B, F, near) {
  const c = SY.front.c, y = SY.gable.top;
  B.use('stone'); B.pat = 0;
  box(B, F, -1.25, 1.25, y - 0.45, y + 0.25, c - 0.75, c + 0.22, K.stone, 'fblrt'); box(B, F, -0.95, 0.95, y + 0.25, y + 1.05, c - 0.65, c + 0.12, K.light, 'fblrt');
  if (near) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(B, F, s * (1.1 - i * 0.11) - 0.16, s * (1.1 - i * 0.11) + 0.16, y + 0.25 + i * 0.27, y + 0.52 + i * 0.27, c - 0.6, c + 0.08, K.stone, 'fblrt');
  for (const s of [-1, 1]) {
    const o = archOutline(s * 0.42 - 0.38, s * 0.42 + 0.38, y + 1.05, SY.gable.tablets - 0.38, near ? 8 : 4);
    planeFan(B, F, o, c, K.light); planeFan(B, subFrame(F, 0, c - 0.45, -1, 0), o.map(([u, v]) => [-u, v]), 0, K.light);
    for (let i = 1; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; B.oquad(F(p[0], p[1], c), F(q[0], q[1], c), F(q[0], q[1], c - 0.45), F(p[0], p[1], c - 0.45), K.stone, F.dir(q[1] - p[1], p[0] - q[0], 0)); }
    if (near) for (let i = 0; i < 5; i++) box(B, F, s * 0.42 - 0.22, s * 0.42 + 0.22, y + 1.3 + i * 0.28, y + 1.36 + i * 0.28, c, c + 0.015, K.carved, 'f');
  }
}

function towers(B, F, near) {
  const P = SY.front, H = P.half, D = SY.dome, G = SY.gable, L = P.c - P.back, m = near ? 8 : 4;
  for (const s of [-1, 1]) {
    // outer side: the same arch and slit as in front, rough stone below
    const Fs = s > 0 ? subFrame(F, H, P.c, 0, -1) : subFrame(F, -H, P.back, 0, 1), top = scallop(0, L, m), mid = L / 2; B.F = Fs;
    const slit = archOutline(mid - 0.28, mid + 0.28, 485.2, 489.35, near ? 8 : 4), low = [[mid - 0.5, 480.55], [mid + 0.5, 480.55], [mid + 0.5, 481.85], [mid - 0.5, 481.85]];
    B.use('stone'); B.pat = RENDER;
    wallWithHoles(B, Fs, 0, 0, 0, 0, 0, near ? [slit, low] : [], K.white, { outline: [[0, P.rough - 0.7], [L, P.rough - 0.7], ...top.slice().reverse()], depth: near ? 0.45 : 0, revealCol: K.light });
    B.pat = ROUGH; box(B, Fs, 0, L, SY.base, 480.45, 0, 0.08, K.rough, near ? 'flrt' : 'f'); B.pat = 0;
    B.use('glass'); for (const h of [slit, low]) planeFan(B, Fs, h, near ? -0.4 : 0.03, K.glass);
    B.use('stone');
    if (near) {
      bandAlong(B, Fs, arc(mid, 489.35, 0.3, Math.PI, 0, 8), 0.26, 0.1, K.carved); bandAlong(B, Fs, top.map(([a, y]) => [a, y - 0.44]), 0.42, 0.16, K.carved);
      box(B, Fs, mid - 0.5, mid + 0.5, 485.0, 485.2, 0, 0.22, K.stone, 'fblrtd');
    }
    // back and inner walls, a flat roof under the dome
    B.F = F; B.pat = RENDER;
    const a = s < 0 ? -H : G.r, b = s < 0 ? -G.r : H;
    box(B, F, a, b, 486.8, P.corner + 0.6, P.back, P.back + 0.3, K.white, 'b'); B.pat = 0;
    B.use('paint'); box(B, F, a + 0.05, b - 0.05, P.corner, P.corner + 0.62, P.back + 0.05, P.c - 0.3, K.copperDark, 'fblrt');
    // corner piers with their capitals
    if (near) { B.use('stone'); for (const c of [P.c, P.back + 0.5]) for (let i = 0; i < 3; i++) { const e = 0.08 + i * 0.07, u = s * H; box(B, F, Math.min(u - s * 0.55, u + s * e), Math.max(u - s * 0.55, u + s * e), 489.25 + i * 0.36, 489.61 + i * 0.36, c - 0.55, c + (c > 0 ? e : 0), K.carved, 'fblrtd'); } }
    // the dome: copper in stepped rings
    const [x, , z] = F(s * D.u, 0, D.c), prof = [[D.r + 0.1, D.y], [D.r + 0.1, D.y + 0.2], [D.r, D.y + 0.24]], n = near ? 7 : 4, h0 = D.mid;
    for (let k = 0; k <= n; k++) { const t = (Math.PI / 2) * (k / n), r = D.r * Math.cos(t), y = h0 + (D.top - 0.12 - h0) * Math.sin(t); if (k === n) { prof.push([0.22, D.top - 0.14], [0.2, D.top]); break; } if (near && k) prof.push([r + 0.075, y - 0.035]); prof.push([r, y]); }
    B.use('paint'); revolve(B, x, z, prof, near ? 24 : 10, K.copper, { colFn: near ? (i) => (i > 3 && i % 2 ? K.copperDark : K.copper) : null });
  }
  // barrel roof between the towers
  const R = SY.barrel, n = near ? 20 : 8, yc = R.top - R.r;
  B.F = F; B.use('paint');
  const ring = arc(0, yc, R.r, Math.PI, 0, n), c0 = P.back + 0.35, c1 = P.c - 0.5;
  for (let i = 0; i < n; i++) { const [p, q] = [ring[i], ring[i + 1]]; B.oquad(F(p[0], p[1], c0), F(q[0], q[1], c0), F(q[0], q[1], c1), F(p[0], p[1], c1), K.copper, F.dir((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - yc, 0)); }
  if (near) for (let c = c0 + 0.6; c < c1; c += 0.62) for (let i = 0; i < n; i++) { const g = 1 + 0.035 / R.r, w = (p) => [p[0] * g, yc + (p[1] - yc) * g], [p, q] = [w(ring[i]), w(ring[i + 1])]; B.oquad(F(p[0], p[1], c - 0.025), F(q[0], q[1], c - 0.025), F(q[0], q[1], c + 0.025), F(p[0], p[1], c + 0.025), K.copperDark, F.dir((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - yc, 0)); }
  B.use('stone'); B.pat = RENDER; planeFan(B, subFrame(F, 0, c0, -1, 0), [...ring.map(([u, y]) => [-u, y])], 0, K.white); box(B, F, -SY.gable.r, SY.gable.r, 487, 491.4, c0 - 0.02, c0, K.white, 'b'); B.pat = 0;
  B.use('paint'); for (const s of [-1, 1]) { const a = s < 0 ? -SY.gable.r - 0.05 : R.r - 0.05, b = s < 0 ? -R.r + 0.05 : SY.gable.r + 0.05; box(B, F, a, b, 489, 491.4, c0 - 0.02, c1, K.copperDark, 't'); box(B, F, s * R.r - 0.02, s * R.r + 0.02, 491.3, yc + 0.05, c0, c1, K.copper, 'lr'); }
}

function nave(B, F, near) {
  const N = SY.nave, A = SY.aisle, P = SY.front, ctx = { B, near }, up = [0, 1, 0], L = P.back - N.back;
  for (const s of [-1, 1]) {
    // aisle wall with four pairs of round-headed windows
    let Fs = s > 0 ? subFrame(F, A.wall, P.back, 0, -1) : subFrame(F, -A.wall, N.back, 0, 1); B.F = Fs;
    const pairs = [0, 1, 2, 3].map((k) => 4.2 + k * 4.6).map((u) => (s > 0 ? u : L - u));
    B.use('stone'); B.pat = ROUGH; box(B, Fs, 0, L, SY.base, 480.4, 0, 0.06, K.rough, near ? 'ft' : 'f');
    zone(ctx, Fs, 0, L, 480.3, A.eave, RENDER, K.white, pairs.flatMap((u) => [-0.55, 0.55].map((d) => ({ uc: u + d, w: 0.78, y0: 483.4, ys: 485.75, arch: true, depth: 0.35, back: 'window' })))
      .concat(pairs.map((u) => ({ uc: u, w: 1.5, y0: 480.7, ys: 481.7, depth: 0.25, back: 'window' }))));
    B.use('stone');
    if (near) {
      for (const u of pairs) { box(B, Fs, u - 1.15, u + 1.15, 483.24, 483.4, 0, 0.13, K.stone, 'fblrtd'); box(B, Fs, u - 0.14, u + 0.14, 485.55, 485.75, 0, 0.08, K.stone, 'fblrtd'); for (const d of [-0.55, 0.55]) bandAlong(B, Fs, arc(u + d, 485.75, 0.4, Math.PI, 0, 8), 0.14, 0.06, K.stone); }
      moulding(B, Fs, 0, L, [[0, 486.95], [0.1, 487.02], [0.1, 487.16], [0.32, 487.36], [0.38, 487.5]], K.light);
      for (let u = 0.4; u < L; u += 0.62) box(B, Fs, u, u + 0.24, 486.7, 486.97, 0, 0.16, K.light, 'flrd');
    }
    // clerestory with small coupled windows
    Fs = s > 0 ? subFrame(F, N.half, P.back, 0, -1) : subFrame(F, -N.half, N.back, 0, 1); B.F = Fs;
    zone(ctx, Fs, 0, L, A.high - 0.3, N.eave, RENDER, K.white, pairs.flatMap((u) => [-0.95, 0, 0.95].map((d) => ({ uc: u + d, w: 0.66, y0: 489.75, ys: 490.55, arch: true, depth: 0.25, back: 'window' }))));
    // roofs
    B.F = F; B.use('roof');
    B.oquad(F(s * N.half, A.high, P.back), F(s * A.eaveU, A.eave, P.back), F(s * A.eaveU, A.eave, N.back), F(s * N.half, A.high, N.back), K.tile, up);
    B.oquad(F(0, N.ridge, P.back), F(s * N.eaveU, N.eave, P.back), F(s * N.eaveU, N.eave, N.back), F(0, N.ridge, N.back), K.tile, up);
    B.use('paint');
    for (const [u, y] of [[A.eaveU, A.eave], [N.eaveU, N.eave]]) box(B, F, s * u - 0.09, s * u + 0.09, y - 0.17, y + 0.01, N.back, P.back, K.copperDark, 'lrd');
    B.use('stone'); B.pat = RENDER;
    // the back wall: gable a little higher than the roof, aisles with their slope
    const Fb = subFrame(F, 0, N.back, -1, 0); B.F = Fb;
    planeFan(B, Fb, [[0, SY.base], [-s * A.wall, SY.base], [-s * A.wall, A.eave], [-s * N.half, A.high], [0, A.high]], 0, K.white);
    planeFan(B, Fb, [[0, A.high], [-s * N.half, A.high], [-s * N.half, N.eave + 0.35], [0, N.parapet]], 0, K.white);
    B.F = F; B.oquad(F(0, N.parapet, N.back), F(s * N.eaveU, N.eave + 0.35, N.back), F(s * N.eaveU, N.eave + 0.35, N.back + 0.35), F(0, N.parapet, N.back + 0.35), K.stone, up);
    B.oquad(F(0, N.parapet, N.back + 0.35), F(s * N.eaveU, N.eave + 0.35, N.back + 0.35), F(s * N.eaveU, N.eave - 0.2, N.back + 0.35), F(0, N.ridge - 0.2, N.back + 0.35), K.white, F.dir(0, 0, 1));
    // annexes beside the apse
    const X = SY.annex, a = s < 0 ? -X.u1 : X.u0, b = s < 0 ? -X.u0 : X.u1;
    box(B, F, a, b, SY.base, X.top, X.back, N.back, K.white, 'blr'); B.pat = 0; box(B, F, a - 0.1, b + 0.1, X.top, X.top + 0.15, X.back - 0.15, N.back, K.stone, 'blrtd');
  }
  // two chimneys on the right: broad slabs with a round top
  for (const c of SY.chimneys) {
    const Fs = subFrame(F, 7.75, c + 0.3, 1, 0), o = archOutline(-0.65, 0.65, A.eave - 0.4, 491.55, near ? 8 : 4); B.F = Fs; B.use('stone'); B.pat = RENDER;
    planeFan(B, Fs, o, 0, K.white); planeFan(B, subFrame(Fs, 0, -0.6, -1, 0), o.map(([u, v]) => [-u, v]), 0, K.white);
    for (let i = 1; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length]; B.oquad(Fs(p[0], p[1], 0), Fs(q[0], q[1], 0), Fs(q[0], q[1], -0.6), Fs(p[0], p[1], -0.6), K.white, Fs.dir(q[1] - p[1], p[0] - q[0], 0)); }
    B.pat = 0;
  }
  // apse under a half dome
  const E = SY.apse, [x, , z] = F(0, 0, N.back), base = Math.atan2(-F.n[1], -F.n[0]), seg = near ? 20 : 8, rows = near ? 6 : 3, q = (r, y, k) => { const a = base - Math.PI / 2 + (Math.PI * k) / seg; return [x + r * Math.cos(a), y, z + r * Math.sin(a)]; };
  B.F = null; B.use('stone');
  for (let k = 0; k < seg; k++) {
    const mid = q(1, 0, k + 0.5), o = [mid[0] - x, 0, mid[2] - z];
    B.pat = RENDER; B.oquad(q(E.r, SY.base, k), q(E.r, SY.base, k + 1), q(E.r, E.eave, k + 1), q(E.r, E.eave, k), K.white, o); B.pat = 0;
    B.oquad(q(E.r, E.eave - 0.35, k), q(E.r, E.eave - 0.35, k + 1), q(E.r + 0.3, E.eave, k + 1), q(E.r + 0.3, E.eave, k), K.light, o);
    B.use('paint');
    for (let i = 0; i < rows; i++) { const v = (j) => { const t = (Math.PI / 2) * (j / rows); return [(E.r + 0.3) * Math.cos(t), E.eave + (E.top - E.eave) * Math.sin(t)]; }, [r0, y0] = v(i), [r1, y1] = v(i + 1); if (i === rows - 1) B.otri(q(r0, y0, k), q(r0, y0, k + 1), [x, y1, z], K.copper, [o[0], 2, o[2]]); else B.oquad(q(r0, y0, k), q(r0, y0, k + 1), q(r1, y1, k + 1), q(r1, y1, k), K.copper, [o[0], 1, o[2]]); }
    B.use('stone');
  }
  B.F = null;
}

/** Edge of the terrace [[u, c], ...] from the head of the stairs round the front to the right-hand end. */
export function terraceEdge(n = 16) {
  const { c, r } = SY.round, a0 = Math.PI - Math.asin((SY.stair.c1 - c) / r), a1 = Math.asin((SY.strip[0][1] - c) / r), out = [];
  for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; out.push([r * Math.cos(a), c + r * Math.sin(a)]); }
  return [...out, ...SY.strip];
}

function terrace(B, F, near) {
  const T = SY.terrace, S = SY.stair, edge = terraceEdge(near ? 18 : 8), up = [0, 1, 0], c0 = SY.front.c;
  B.F = F; B.use('stone'); B.pat = 0;
  const D = SY.side, poly = [[-4.3, c0], ...edge, [11, D.c0], [D.u0 - 0.1, D.c0], [D.u0 - 0.1, c0]], hub = F(0, T, c0 + 0.01);
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; B.otri(hub, F(p[0], T, p[1]), F(q[0], T, q[1]), K.floor, up); }
  // wall in rough stone with its coping, balustrade above
  let run = 0;
  for (let i = 0; i + 1 < edge.length; i++) {
    const [p, q] = [edge[i], edge[i + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), Fr = subFrame(F, p[0], p[1], p[0] - q[0], p[1] - q[1]);
    // u of this frame runs from p away from q, so its outward side is the street side
    B.F = Fr; const a = -L - 0.02, b = 0.02;
    B.pat = ROUGH; box(B, Fr, a, b, SY.base, T - 0.1, -0.35, 0, K.rough, 'f'); B.pat = 0;
    box(B, Fr, a, b, T - 0.12, T + 0.12, -0.3, 0.12, K.light, near ? 'fbtd' : 'ft');
    box(B, Fr, a, b, T + 0.8, T + SY.round.rail, -0.3, 0.06, K.light, near ? 'fbtd' : 'fbt');
    if (!near) box(B, Fr, a, b, T + 0.1, T + 0.8, -0.16, -0.12, K.stone, 'fb');
    else for (let u = 0.17 - (run % 0.34); u < L; u += 0.34) if (u > 0) { const [x, , z] = Fr(-u, 0, -0.12); revolve(B, x, z, [[0.06, T + 0.12], [0.1, T + 0.34], [0.05, T + 0.62], [0.08, T + 0.8]], 6, K.light, { cap: false }); }
    run += L;
  }
  B.F = F;
  for (const [u, c] of [edge[0], edge[edge.length - 2], edge[edge.length - 1]]) box(B, F, u - 0.22, u + 0.22, T - 0.1, T + 1.12, c - 0.22, c + 0.22, K.stone, 'fblrt');
  // the flight on the right, between the side wall and a parapet that comes down with it
  const m = Math.round((T - D.low) / 0.17), e = (D.c0 - D.c1) / m, yAt = (c) => D.low + ((T - D.low) * (c - D.c1)) / (D.c0 - D.c1);
  for (let i = 0; i < m; i++) box(B, F, D.u0, D.u1, SY.base + 0.6, D.low + ((i + 1) * (T - D.low)) / m, D.c1 + i * e, D.c0 + 0.05, K.floor, 'bt');
  for (let i = -1; i < 6; i++) {
    const a = i < 0 ? D.c0 : D.c0 + ((D.c1 - D.c0) * i) / 6, b = i < 0 ? 1.4 : D.c0 + ((D.c1 - D.c0) * (i + 1)) / 6, y = yAt(Math.min(D.c0, (a + b) / 2)) + 0.95, [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    B.pat = ROUGH; box(B, F, D.u1, 11.15, SY.base, y - 0.14, lo, hi, K.rough, 'lrb'); B.pat = 0; box(B, F, D.u1 - 0.06, 11.22, y - 0.14, y, lo, hi, K.light, 'lrtbf');
  }
  // two barred windows in the round wall
  for (const a of [Math.PI * 0.62, Math.PI * 0.38]) {
    const r = SY.round.r, Fw = subFrame(F, r * Math.cos(a), SY.round.c + r * Math.sin(a), Math.sin(a), -Math.cos(a)); B.F = Fw;
    B.use('glass'); box(B, Fw, -0.45, 0.45, 475.6, 476.75, 0, 0.05, K.dark, 'f'); if (near) { B.use('paint'); for (let k = -3; k <= 3; k++) box(B, Fw, k * 0.13 - 0.012, k * 0.13 + 0.012, 475.6, 476.75, 0.06, 0.09, K.iron, 'flr'); }
    B.use('stone'); box(B, Fw, -0.6, 0.6, 476.75, 477.0, 0, 0.1, K.light, 'flrd');
  }
  // the stairs on the left, along the front
  B.F = F; const n = Math.round((T - S.low) / 0.16), d = (S.u1 - S.u0) / n;
  for (let i = 0; i < n; i++) box(B, F, S.u0 + i * d, S.u1 + 0.05, SY.base + 1, S.low + ((i + 1) * (T - S.low)) / n, S.c0, S.c1, K.floor, 'fblt');
  B.pat = ROUGH; box(B, F, S.u0, S.u1, SY.base + 1, T + 0.5, c0, S.c0, K.rough, 'flt'); B.pat = 0;
  B.F = null;
}

export function buildSynagogue(B, { lod = 'near' } = {}) {
  const near = lod === 'near', F = syFrame();
  front(B, F, near); towers(B, F, near); nave(B, F, near); terrace(B, F, near);
  B.F = null;
  return B;
}

/** What carries and stops the bicycle: { decks, rails } in world metres. */
export function syColliders() {
  const F = syFrame(), xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, at = (u, c, y) => { const [x, z] = xz(u, c); return { x, z, y }; };
  const T = SY.terrace, S = SY.stair, R = SY.round, E = terraceEdge(8), c0 = SY.front.c, cm = (S.c0 + S.c1) / 2;
  const slab = (u0, u1, a, b) => ({ pts: [at(u0, (a + b) / 2, T), at(u1, (a + b) / 2, T)], width: b - a });
  const w = (c) => Math.sqrt(Math.max(0, R.r * R.r - (c - R.c) ** 2)), decks = [], D = SY.side, um = (D.u0 + D.u1) / 2, [[u2, c2], [u3, c3]] = SY.strip;
  for (let c = c2; c < R.c + R.r - 0.3; c += 0.5) decks.push(slab(-w(c + 0.25), w(c + 0.25), c - 0.05, c + 0.5));       // the disc in strips
  for (let c = c3; c < c2 - 0.1; c += 0.5) { const f = (c + 0.25 - c3) / (c2 - c3); decks.push(slab(-4.3, u3 + (u2 - u3) * f, c - 0.05, c + 0.5)); }
  return {
    decks: [{ pts: [at(S.u0 - 0.4, cm, S.low), at(S.u1, cm, T), at(S.u1 + 1, cm, T)], width: S.c1 - S.c0 },
      slab(-4.3, u3, D.c0 - 0.05, c3), { pts: [at(um, D.c0 + 0.1, T), at(um, D.c1, D.low), at(um, D.c1 - 0.3, D.low)], width: D.u1 - D.u0 }, ...decks],
    solids: [{ ring: [xz(S.u0, c0), xz(S.u1, c0), xz(S.u1, S.c0), xz(S.u0, S.c0)], y0: SY.base, y1: T + 0.5 }],
    rails: [...E.slice(1).map((q, i) => ({ a: xz(...E[i]), b: xz(...q), y0: SY.base, y1: T + R.rail })), { a: xz(11, c3), b: xz(11, D.c1), y0: SY.base, y1: T + 0.9 }],
  };
}

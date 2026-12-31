// The roofs over the platforms of the station (Node-safe). Where they lie and what carries them: yard-plan.js (laser of 2025, photos of 2011 to 2021).
//   - the big hall over platforms 3–8: fourteen lattice arches between two rows of riveted columns (over the two ramps a portal), arms out to the eaves, lattice girders along, white trapezoidal sheet below. Its roof
//     bends with the tracks in the west; grey sheet, white ridge, a strip of glass on either side of the raised ridge, nine slim masts of the overhead line. Both ends are open
//   - platform 1: west of the station building two slopes to a gutter on round posts; along the building one slope on green girders that lie on the wall; in the east a gable on a row of posts
//   - the gables of the three islands east of the hall: cream boards on joists, two beams along, cross-beams and downpipes at the posts, tubes of light.
import { rgb, hash, sub, add, scale, norm, cross, faceNormal } from './geom.js';
import { polyDir } from './facade.js';
import { litAt } from './hall-pictures.js';
import { hallAt, hallRoofY } from './layout.js';
import { canopyColumns, hallColumn, hallLow, gableAt, westAt, leanAt, leanY, HALL, PORTAL, WEST, LEAN, GABLES, UNDER } from './yard-plan.js';

export const CC = {
  // the hall: steel and the sheet from below; from above the picture on the sheet (textures.metalTile) takes 38 % of the light away: #5c5b5c and #787877 are seen
  steel: rgb('#5d635f'), steelDark: rgb('#434946'), ceil: rgb('#a9a599'), edge: rgb('#8d9a9c'), eave: rgb('#7d8483'), column: rgb('#6f726b'), lamp: rgb('#2c2f2f'),
  north: rgb('#737273'), south: rgb('#969695'), trim: rgb('#e4e4e2'), glassN: rgb('#6f8391'), glassS: rgb('#c3d0dc'), barN: rgb('#777f87'), barS: rgb('#c8cdd2'), mast: rgb('#8c8f8b'),
  // platform 1 and the islands
  sheet1: rgb('#6e6561'), sheet: rgb('#696669'), sheetW: rgb('#6e5d57'), board: rgb('#aba493'), joist: rgb('#b5af9f'), batten: rgb('#cbd3da'), beam: rgb('#4a4942'), post: rgb('#737773'), green: rgb('#4e5b54'), green1: rgb('#4c5c52'), gutter: rgb('#4a372e'), pipe: rgb('#828580'), tray: rgb('#83888a'), rim: rgb('#9aa0a1'), edge1: rgb('#9c948f'), lip1: rgb('#b5ada6'), end1: rgb('#d9dccf'), panes: rgb('#a9b4bf'),
};
const UP = [0, 1, 0], DOWN = [0, -1, 0], ALONG = [1, 0, 0], ACROSS = [0, 0, 1], PLAIN = 2, BOARDS = 4, RIVETS = 5, RIBS = 6;      // (styles of the metal: materials.js)

export function buildCanopies(B, D, lod = 'near') {
  const near = lod === 'near', cols = canopyColumns(D);
  B.uvFn = null;
  hall(B, D, near); west(B, near); lean(B, near); for (const R of GABLES) gable(B, R, near);
  for (const c of cols) if (c.kind !== 'portal') (c.kind === 'hall' ? hallPost : c.round ? roundPost : post)(B, D, c, near);
  for (const [row, k] of [['3-4', -1], ['7-8', 1]]) portal(B, D, cols.filter((c) => c.kind === 'portal' && c.row === row), hallColumn(D.hallRoof, PORTAL.u, k), near);
  B.use('metal'); B.jt = 0;
  return { columns: cols };
}

// ---- kit -------------------------------------------------------------------------------------------------------------
/** A strip w wide along the points of P; a: direction of its width. Its picture runs in metres along and from its middle line. */
export function tape(B, P, w, a, col, dir) {
  const o = scale(a, w / 2); let L = 0;
  for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], l = Math.hypot(...sub(q, p)); polyDir(B, [sub(p, o), add(p, o), add(q, o), sub(q, o)], col, dir, [[L, -w / 2], [L, w / 2], [L + l, w / 2], [L + l, -w / 2]]); L += l; }
}
/** Faces between two lines of points. */
export const sheet = (B, P, Q, col, dir) => { for (let i = 0; i + 1 < P.length; i++) polyDir(B, [P[i], P[i + 1], Q[i + 1], Q[i]], col, dir); };
/** An angle iron from p to q: one leg in the plane whose normal is n, the other standing on it. */
export function iron(B, p, q, w, col, n) {
  const s = scale(norm(cross(sub(q, p), n)), w / 2), k = scale(n, w * 0.8);
  B.quad(sub(p, s), add(p, s), add(q, s), sub(q, s), col); B.quad(add(p, s), add(add(p, s), k), add(add(q, s), k), add(q, s), col);
}
/** A beam of I section from p to q, h high from its lower edge, both flanges w wide: web, lower flange with its edges, upper flange. */
export function rolled(B, p, q, h, w, col, a, { top = true, web = PLAIN } = {}) {
  const y = (P, d) => [P[0], P[1] + d, P[2]], t = 0.022, o = scale(a, w / 2);
  tape(B, [p, q], w, a, col, DOWN); for (const k of [-1, 1]) { const e = scale(o, k); polyDir(B, [add(p, e), add(q, e), y(add(q, e), t), y(add(p, e), t)], col, scale(a, k)); }
  B.jt = web; tape(B, [y(p, h / 2), y(q, h / 2)], h, UP, col, a); B.jt = PLAIN; if (top) tape(B, [y(p, h), y(q, h)], w, a, col, DOWN);
}
/** The side of something that hangs close under a roof: the sun never comes there, but the map of its shadows is too coarse to know (bright teeth along the edges). So its corners look down. */
function under(B, P, col, dir) { const n = faceNormal(P); B.poly(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0 ? P.slice().reverse() : P, col, null, DOWN); }
/** A round pipe along P, n sides; r: its radius, or one for each point. */
export function pipe(B, P, r, col, n = 5) {
  for (let i = 0; i + 1 < P.length; i++) {
    const d = norm(sub(P[i + 1], P[i])), s = norm(cross(d, Math.abs(d[1]) > 0.9 ? ALONG : UP)), t = cross(s, d), R = Array.from({ length: n }, (_, k) => { const a = (2 * Math.PI * k) / n; return add(scale(s, Math.cos(a)), scale(t, Math.sin(a))); });
    B.p.grow(2 * n, 6 * n); const base = B.p.n, I = B.p; for (const j of [i, i + 1]) for (const c of R) B.v(add(P[j], scale(c, r[j] ?? r)), c, col, [0, P[j][1]]);
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; for (const q of [k, n + j, j, k, n + k, n + j]) I.idx[I.ni++] = base + q; }
  }
}
/** A tube of light under (u, y, v), along the platform or across it: its case and the cover that shines on three sides. */
export function lamp(B, u, y, v, len, col, bright = [1, 0.985, 0.94], turned = false) {
  const [a, b, w] = [-len / 2, len / 2, 0.075], P = (s, h, t) => (turned ? [u + t, h, v + s] : [u + s, h, v + t]); B.jt = PLAIN; if (turned) B.box(u - w, u + w, y - 0.05, y, v + a, v + b, col, 'xXzZY'); else B.box(u + a, u + b, y - 0.05, y, v - w, v + w, col, 'xXzZY');
  const uv = Array(4).fill(litAt('white', 0.5, 0.5)); B.use('lit'); B.jt = 0;
  polyDir(B, [P(a, y - 0.11, -0.05), P(b, y - 0.11, -0.05), P(b, y - 0.11, 0.05), P(a, y - 0.11, 0.05)], bright, DOWN, uv);
  for (const k of [-1, 1]) polyDir(B, [P(a, y - 0.05, k * w), P(b, y - 0.05, k * w), P(b, y - 0.11, k * 0.05), P(a, y - 0.11, k * 0.05)], scale(bright, 0.88), turned ? [k, -0.5, 0] : [0, -0.5, k], uv);
  B.use('metal'); B.jt = PLAIN;
}
const cut = (a, b, step, more = []) => { const n = Math.max(1, Math.round((b - a) / step)); return [...Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n), ...more.filter((u) => u > a + 0.05 && u < b - 0.05)].sort((p, q) => p - q); };
export const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// ---- the big hall ------------------------------------------------------------------------------------------------------
/** The hall's roof across, from north to south: [[v, height, what begins here], ...]. `top`: with the glass and the ridge raised on it. */
function across(H, u, top) {
  const [n, r, s] = hallAt(H, u), T = H.top, y = (v, up = 0) => hallRoofY(H, u, v) + up, at = (d, up = 0) => [r + d, y(r + d, up)];
  if (!top) return [[n, H.eaveN, 'north'], [r, H.ridge, 'south'], [s, H.eaveS]];
  return [[n, H.eaveN, 'north'], [...at(T.north[0]), 'up'], [...at(T.north[0], T.north[2]), 'glassN'], [...at(T.north[1], T.north[2]), 'up'], [...at(T.cap[0], T.cap[2]), 'north'], [r, H.ridge + T.cap[2], 'south'],
    [...at(T.cap[1], T.cap[2]), 'down'], [...at(T.south[0], T.south[2]), 'glassS'], [...at(T.south[1], T.south[2]), 'down'], [...at(T.south[1]), 'south'], [s, H.eaveS]];
}
function hall(B, D, near) {
  const H = D.hallRoof, T = H.top, { u0, u1 } = H, bends = H.bend.map((q) => q[0]).filter((u) => u > u0 && u < u1);
  const face = (A, C, k, a, b, col, dy = 0, dir = UP) => polyDir(B, [[a, A[k][1] + dy, A[k][0]], [b, C[k][1] + dy, C[k][0]], [b, C[k + 1][1] + dy, C[k + 1][0]], [a, A[k + 1][1] + dy, A[k + 1][0]]], col, dir);
  B.jt = 0;
  // the roof, in sheets of 3 m, each its own shade; from below white sheet with its ribs down the slope
  for (const [a0, a1, top] of [[u0, T.u0, false], [T.u0, T.u1, true], [T.u1, u1, false]]) {
    const us = near ? cut(a0, a1, 3) : cut(a0, a1, 200, bends);
    for (let i = 0; i + 1 < us.length; i++) {
      const [a, b] = [us[i], us[i + 1]], A = across(H, a, top), C = across(H, b, top);
      for (let k = 0; k + 1 < A.length; k++) {
        const kind = A[k][2], glass = kind.startsWith('glass'), f = near ? 0.9 + 0.2 * hash(Math.round(a), k, 7) : 1;
        B.use(glass ? 'glazing' : 'metal');
        if (kind === 'up' || kind === 'down') face(A, C, k, a, b, CC.steelDark, 0, [0, 0, kind === 'up' ? -1 : 1]);
        else face(A, C, k, a, b, glass ? CC[kind] : shade(CC[kind], f));
      }
    }
    const vs = near ? cut(a0, a1, 12, bends) : us;                       // (short pieces: a long one twists through the sheets above it)
    B.use('metal'); B.jt = RIBS;
    for (let i = 0; i + 1 < vs.length; i++) {
      const [a, b] = [vs[i], vs[i + 1]], A = across(H, a, top), C = across(H, b, top);
      A.forEach(([, , kind], k) => { if (kind === 'north' || kind === 'south') face(A, C, k, a, b, CC.ceil, -0.08, DOWN); });
    }
    B.jt = 0;
  }
  // ends of what is raised
  B.use('metal'); B.jt = PLAIN;
  for (const [u, dir] of [[T.u0, -1], [T.u1, 1]]) {
    const r = hallAt(H, u)[1], y = (d, up) => [u, hallRoofY(H, u, r + d) + up, r + d];
    for (const [a, b, up] of [T.north, [T.cap[0], 0, T.cap[2]], [0, T.cap[1], T.cap[2]], T.south]) polyDir(B, [y(a, 0), y(b, 0), y(b, up), y(a, up)], CC.edge, [dir, 0, 0]);
  }
  // white caps along the ridge and both gables; eaves: a beam, before it the light gutter, on its hangers at every rafter
  const long = cut(u0, u1, 200, [...bends, T.u0, T.u1]);
  for (let i = 0; i + 1 < long.length; i++) {
    const [a, b] = [long[i], long[i + 1]], A = hallAt(H, a), C = hallAt(H, b), up = a >= T.u0 - 1e-6 && b <= T.u1 + 1e-6 ? T.cap[2] : 0;
    B.beam([a, H.ridge + up - 0.02, A[1]], [b, H.ridge + up - 0.02, C[1]], 0.34, 0.08, CC.trim);
    for (const [k, dir, eave] of [[0, -1, H.eaveN], [2, 1, H.eaveS]]) {
      const P = (d, y) => [[a, eave + y, A[k] - dir * d], [b, eave + y, C[k] - dir * d]], S = (p, q, col, n) => sheet(B, P(...p), P(...q), col, n);
      S([0, -0.14], [0, 0.1], CC.edge, [0, 0, dir]); S([0, 0.1], [0.2, 0.1], CC.trim, UP); S([0, -0.14], [0.17, -0.14], CC.edge, DOWN);       // gutter
      S([0.17, -0.62], [0.17, -0.14], CC.eave, [0, 0, dir]); S([0.17, -0.62], [0.37, -0.62], CC.steelDark, DOWN); S([0.37, -0.62], [0.37, 0.02], CC.steelDark, [0, 0, -dir]);       // beam
    }
  }
  const F = HALL.frames, rafters = F.slice(1).flatMap((b, i) => [1, 2].map((q) => F[i] + ((b - F[i]) * q) / 3));
  for (const [u, dir] of [[u0, -1], [u1, 1]]) {
    const [n, r, s] = hallAt(H, u), Y = (v) => hallRoofY(H, u, v), e = (v, y) => [u, Y(v) + y, v];
    for (const [a, b] of [[n, r], [r, s]]) {
      polyDir(B, [e(a, -0.47), e(b, -0.47), e(b, 0.08), e(a, 0.08)], CC.edge, [dir, 0, 0]); polyDir(B, [e(a, -0.47), e(b, -0.47), e(b, 0.08), e(a, 0.08)].map(([x, y, v]) => [x - dir * 0.05, y, v]), CC.steelDark, [-dir, 0, 0]);
      polyDir(B, [[u, Y(a) - 0.47, a], [u, Y(b) - 0.47, b], [u - dir * 0.16, Y(b) - 0.47, b], [u - dir * 0.16, Y(a) - 0.47, a]], CC.edge, DOWN); B.beam([u - dir * 0.06, Y(a) + 0.09, a], [u - dir * 0.06, Y(b) + 0.09, b], 0.2, 0.06, CC.trim);
    }
    if (near) for (const [v, w, h, q] of [[r, 0.24, 0.8, 0.24], ...[HALL.edges[0], HALL.edges[1]].map((d) => [r + d, 0.17, 0.62, 0.16]), ...[-1, 1].map((k) => [hallColumn(H, u, k), 0.17, 0.62, 0.16])]) B.box(u + (dir < 0 ? -0.12 : -0.2), u + (dir < 0 ? 0.2 : 0.12), Y(v) - h, Y(v) + q, v - w, v + w, CC.edge, 'xXyYzZ');       // ends of the girders along
  }
  for (const u of F) frame(B, H, u, near);
  // along: a girder over either row of columns with an arched low edge, two straight ones under the edges of the glass, the ridge
  for (let i = 0; i + 1 < F.length; i++) {
    const [a, b] = [F[i], F[i + 1]];
    for (const k of [-1, 1]) lattice(B, a, b, (u) => hallColumn(H, u, k), (u, v) => hallRoofY(H, u, v) - 0.4, (u) => { const d = Math.min(u - a, b - u), L = HALL.long; let j = 0; while (j + 2 < L.length && L[j + 1][0] < d) j++; const t = Math.min(1, (d - L[j][0]) / (L[j + 1][0] - L[j][0])); return L[j][1] + (L[j + 1][1] - L[j][1]) * t; }, near, near ? [0.4, 1.6, 3.6] : [1.6]);
    for (const d of HALL.edges) lattice(B, a, b, (u) => hallAt(H, u)[1] + d, (u, v) => hallRoofY(H, u, v) - 0.36, (u, v) => hallRoofY(H, u, v) - 0.36 - HALL.deep, near, []);
    const m = (u) => hallAt(H, u)[1]; rolled(B, [a, H.ridge - 0.62, m(a)], [b, H.ridge - 0.62, m(b)], 0.45, 0.22, CC.steel, ACROSS);
  }
  if (near) {
    // rafters, two between two frames, from the ridge to either eave; between them a tie and two struts under the raised ridge
    for (const u of rafters) { const [n, r, s] = hallAt(H, u), y = (v) => hallRoofY(H, u, v) - 0.5; for (const [p, q] of [[n + 0.3, r], [r, s - 0.3]]) rolled(B, [u, y(p), p], [u, y(q), q], 0.3, 0.17, CC.steel, ALONG, { top: false });
      iron(B, [u, y(r - 2.6), r - 2.6], [u, y(r + 2.6), r + 2.6], 0.12, CC.steel, ALONG); for (const k of [-1, 1]) iron(B, [u, y(r + k * 1.3) - 0.42, r + k * 1.3], [u, H.ridge - 0.35, r], 0.09, CC.steel, ALONG); }
    // purlins and thin rods against the wind
    const runs = [u0 + 0.1, 16, 40, 75, u1 - 0.1];
    for (const d of [-20.1, -17.5, -12.3, -9.7, -5.6, -4.1, 4.1, 5.6, 9.7, 12.3, 17.5, 20.1]) for (let i = 0; i + 1 < runs.length; i++) { const p = (u) => { const [n, r, s] = hallAt(H, u), v = r + d * (d < 0 ? (r - n) / 22.54 : (s - r) / 22.48); return [u, hallRoofY(H, u, v) - 0.17, v]; }; iron(B, p(runs[i]), p(runs[i + 1]), 0.15, CC.steelDark, ACROSS); }
    for (let i = 0; i + 1 < F.length; i++) for (const k of [-1, 1]) { const w = (F[i + 1] - F[i]) / 3, p = (u, d) => { const v = hallAt(H, u)[1] + k * d; return [u, hallRoofY(H, u, v) - 0.3, v]; }; for (const [a, b] of [[F[i], F[i] + w], [F[i + 1], F[i + 1] - w]]) { iron(B, p(a, 7.2), p(b, 12.3), 0.07, CC.steelDark, UP); iron(B, p(b, 12.3), p(a, 14.8), 0.07, CC.steelDark, UP); } }
    for (const u of [...F, ...rafters]) for (const [k, dir, eave] of [[0, -1, H.eaveN], [2, 1, H.eaveS]]) { const v = hallAt(H, u)[k]; for (const d of F.includes(u) ? [-0.16, 0.16] : [0]) B.box(u + d - 0.05, u + d + 0.05, eave - 0.6, eave + 0.2, Math.min(v, v + dir * 0.06), Math.max(v, v + dir * 0.06), CC.edge, dir < 0 ? 'xXyYz' : 'xXyYZ'); }
  }
  // masts of the overhead line: slim pyramids of angle irons over some of the columns
  for (const [u, v, y] of H.masts) {
    const f = hallRoofY(H, u, v) - 0.1, w = (h) => 0.34 - 0.27 * ((h - f) / (y - f)), c = (h, i) => [u + (i & 1 ? 1 : -1) * w(h), h, v + (i & 2 ? 1 : -1) * w(h)];
    if (!near) { B.box(u - 0.14, u + 0.14, f, y, v - 0.14, v + 0.14, CC.mast, 'xXzZ'); continue; }
    for (let i = 0; i < 4; i++) iron(B, c(f, i), c(y, i), 0.09, CC.mast, ALONG);
    for (let q = 0; q <= 6; q++) { const h = f + 0.15 + ((y - f - 0.2) * q) / 6; for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]]) iron(B, c(h, a), c(h, b), 0.05, CC.mast, UP); }
  }
  if (!near) return;
  // bars of the glass: one a metre, white on the south side, and two along
  for (const [side, col] of [[T.north, CC.barN], [T.south, CC.barS]]) {
    const at = (u, d) => { const v = hallAt(H, u)[1] + d; return [u, hallRoofY(H, u, v) + side[2] + 0.03, v]; }, n = Math.round((T.u1 - T.u0) / 0.95);
    for (let k = 0; k <= n; k++) { const u = T.u0 + ((T.u1 - T.u0) * k) / n, a = at(u, side[0]), b = at(u, side[1]); tape(B, [a, b], k % 2 ? 0.07 : 0.14, ALONG, col, UP); }
    for (let q = 0; q <= 3; q++) for (let i = 0; i + 1 < long.length; i++) { const [a, b] = [long[i], long[i + 1]], d = side[0] + ((side[1] - side[0]) * q) / 3; if (a < T.u0 - 1e-6 || b > T.u1 + 1e-6) continue; tape(B, [at(a, d), at(b, d)], 0.1, ACROSS, col, UP); }
  }
  B.jt = 0;
}

/** One frame: the arch between the columns, nine fields to either side of the ridge, and the arms out to the eaves. */
function frame(B, H, u, near) {
  const [n, r, s] = hallAt(H, u), a = hallColumn(H, u, -1), b = hallColumn(H, u, 1), hi = (v) => [u, hallRoofY(H, u, v) - 0.42, v], lo = (v) => [u, hallLow(H, u, v), v], up = (p, d) => [p[0], p[1] + d, p[2]], N = near ? HALL.panels : 5;
  const arch = [...Array.from({ length: N }, (_, k) => a + ((r - a) * k) / N), ...Array.from({ length: N + 1 }, (_, k) => r + ((b - r) * k) / N)], arms = [[a, -1, n], [b, 1, s]].map(([c, k, e]) => ({ k, e, V: HALL.arm.map(([d]) => c + k * d) }));
  const off = (p, d) => [p[0] + d, p[1], p[2]], bar = (p, q, w) => iron(B, off(p, 0.012), off(q, 0.012), w, CC.steel, ALONG); B.use('metal');
  const chord = (P, w, h, col) => { B.jt = near ? RIVETS : PLAIN; tape(B, P, w, ALONG, col, DOWN); tape(B, P.map((p) => up(p, h / 2)), h, UP, col, ALONG); B.jt = PLAIN; };
  chord(arch.map(lo), 0.34, 0.3, CC.steel); chord([hi(n + 0.2), hi(r), hi(s - 0.2)].map((p) => up(p, -0.12)), 0.3, 0.26, CC.steel);
  for (const { k, e, V } of arms) chord([...V, e - k * 0.25].map((v, i) => (i < V.length ? lo(v) : [u, H.eaveN - 0.42, v])), 0.3, 0.24, CC.steel);
  // gusset plates at the knots, posts and slanting bars between them
  const plate = (p, q, z, w) => { const d = norm(sub(q, p)); polyDir(B, [add(p, scale(d, -w)), add(p, scale(d, w)), up(add(p, scale(d, w * 0.45)), z), up(add(p, scale(d, -w * 0.45)), z)].map((x) => off(x, -0.012)), CC.steel, ALONG); };
  const field = (v0, v1) => { bar(up(lo(v1), 0.2), up(hi(v1), -0.2), near ? 0.13 : 0.2); bar(up(lo(v0), 0.25), up(hi(v1), -0.25), near ? 0.12 : 0.2); };
  for (let k = 0; k + 1 < arch.length; k++) { const [p, q] = [arch[k], arch[k + 1]]; if (k < N) field(q, p); else field(p, q); if (k === N) bar(up(lo(r), 0.2), up(hi(r), -0.2), near ? 0.16 : 0.2); }
  for (const { V } of arms) for (let k = 0; k + 1 < V.length; k++) { const [p, q] = [V[k], V[k + 1]]; if (hi(q)[1] - lo(q)[1] > 0.7) bar(up(lo(q), 0.15), up(hi(q), -0.15), near ? 0.11 : 0.18); if (near && hi(p)[1] - lo(q)[1] > 0.6) bar(up(hi(p), -0.2), up(lo(q), 0.2), 0.1); }
  if (!near) return;
  for (let k = 0; k + 1 < arch.length; k++) { const [p, q] = [arch[k], arch[k + 1]]; if (k) plate(up(lo(p), 0.28), up(lo(q), 0.28), 0.26, 0.42); if (k && hi(p)[1] - lo(p)[1] > 1.4) plate(up(hi(p), -0.22), up(hi(q), -0.22), -0.26, 0.42); }
}

/** A lattice girder along from frame to frame: V-shaped bars, a post at every lower knot. mid(u) = v; high, low (u, v) = heights of the chords; more: where the low chord bends (metres from the frames). */
function lattice(B, a, b, mid, high, low, near, more) {
  const n = Math.max(2, Math.round((b - a) / (near ? 2.2 : 5.1))), P = (u, f) => { const v = mid(u); return [u, f(u, v), v]; }, us = [...new Set([a, ...more.map((d) => a + d), ...more.map((d) => b - d), (a + b) / 2, b])].sort((p, q) => p - q), L = us.map((u) => P(u, low)), T = [P(a, high), P(b, high)], up = (p, d) => [p[0], p[1] + d, p[2]];
  B.jt = PLAIN; tape(B, L, 0.24, ACROSS, CC.steel, DOWN); tape(B, L.map((p) => up(p, 0.09)), 0.18, UP, CC.steel, ACROSS); tape(B, T, 0.22, ACROSS, CC.steel, DOWN); tape(B, T.map((p) => up(p, -0.09)), 0.18, UP, CC.steel, ACROSS);
  for (let k = 0; k < n; k++) {
    const [p, m, q] = [0, 0.5, 1].map((t) => a + ((b - a) * (k + t)) / n), c = up(P(m, high), -0.1);
    iron(B, up(P(p, low), 0.12), c, near ? 0.09 : 0.16, CC.steel, ACROSS); iron(B, c, up(P(q, low), 0.12), near ? 0.09 : 0.16, CC.steel, ACROSS); if (near && k) iron(B, up(P(p, low), 0.05), up(P(p, high), -0.1), 0.12, CC.steel, ACROSS);
  }
}

/** A column of the hall: two channels with a slot between them, its foot curved out, a broad head; over it the shaft goes on to the roof. Four floodlights under the head. stub: only what stands on the beam of a portal. */
function hallPost(B, D, c, near, stub = false) {
  const { u, v, y0, y1 } = c, H = D.hallRoof, top = hallRoofY(H, u, v) - 0.45; B.use('metal'); B.jt = PLAIN;
  if (!near) { B.box(u - 0.19, u + 0.19, y0, top, v - 0.19, v + 0.19, CC.column, 'xXzZ'); return; }
  const out = v < 60 ? -1 : 1; B.jt = RIVETS;
  for (const k of [-1, 1]) { const w = v + k * 0.17; for (const [p, q] of [[y0, y1 - 0.16], [y1 + 0.1, top]]) { tape(B, [[u, p, w + k * 0.02], [u, q, w + k * 0.02]], 0.4, ALONG, CC.column, [0, 0, k]); B.jt = PLAIN; tape(B, [[u, p, w - k * 0.01], [u, q, w - k * 0.01]], 0.4, ALONG, CC.column, [0, 0, -k]); for (const e of [-1, 1]) tape(B, [[u + e * 0.2, p, w + k * 0.005], [u + e * 0.2, q, w + k * 0.005]], 0.03, ACROSS, CC.column, [e, 0, 0]); B.jt = RIVETS; } }
  B.jt = PLAIN; for (const e of [-1, 1]) tape(B, [[u + e * 0.12, y0, v], [u + e * 0.12, top, v]], 0.32, ACROSS, CC.steelDark, [e, 0, 0]);
  B.box(u - 0.26, u + 0.26, y1 - 0.16, y1 - 0.08, v - 0.26, v + 0.26, CC.column); B.box(u - 0.31, u + 0.31, y1 - 0.08, y1 + 0.1, v - 0.31, v + 0.31, CC.column);
  if (stub) return;
  // the foot: a plate that swings out towards the edge of the platform
  const foot = [[0.62, 0], [0.45, 0.1], [0.33, 0.28], [0.25, 0.55], [0.2, 0.95]].map(([d, h]) => [d, y0 + h]); for (const e of [-1, 1]) { const P = foot.map(([d, y]) => [u + e * 0.13, y, v + out * d]); for (let i = 0; i + 1 < P.length; i++) polyDir(B, [P[i], P[i + 1], [u + e * 0.13, P[i + 1][1], v + out * 0.19], [u + e * 0.13, P[i][1], v + out * 0.19]], CC.column, [e, 0, 0]); }
  tape(B, foot.map(([d, y]) => [u, y, v + out * d]), 0.26, ALONG, CC.column, [0, 0.3, out]); B.box(u - 0.27, u + 0.27, y0, y0 + 0.05, v - 0.27, v + 0.27, CC.steelDark, 'xXzZY');
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [x, z, y] = [u + a * 0.24, v + b * 0.62, y1 - 0.5]; B.box(x - 0.17, x + 0.17, y - 0.1, y + 0.12, z - 0.17, z + 0.17, CC.lamp); } B.beam([u, y1 - 0.34, v - 0.72], [u, y1 - 0.34, v + 0.72], 0.06, 0.06, CC.steelDark);
}

/** The portal over a ramp, P: its two posts. Square posts and a box beam, mitred at the corners; in the middle of the beam the stub of a column under the arch (v); lower the flat bar for the signs. */
function portal(B, D, P, v, near) {
  const [a, b] = P.map((c) => c.v), u = PORTAL.u, w = PORTAL.w / 2, [y0, y1] = PORTAL.y, [b0, b1] = PORTAL.bar, floor = P[0].y0; B.use('metal'); B.jt = PLAIN;
  hallPost(B, D, { u, v, y0: y1, y1: HALL.head }, near, true);
  if (!near) { for (const z of [a, b]) B.box(u - w, u + w, floor, y1, z - w, z + w, CC.column, 'xXzZ'); B.box(u - w, u + w, y0, y1, a + w, b - w, CC.column, 'xXyY'); B.box(u - 0.04, u + 0.04, b0, b1, a + w, b - w, CC.column, 'xXyY'); return; }
  const cut = 0.16;                                                                       // (the outer corners are cut off)
  for (const [z, k] of [[a, 1], [b, -1]]) {
    const o = z - k * w, i = z + k * w; for (const e of [-1, 1]) polyDir(B, [[u + e * w, floor, o], [u + e * w, floor, i], [u + e * w, y0, i], [u + e * w, y1, o + k * cut], [u + e * w, y1 - cut, o]], CC.column, [e, 0, 0]);
    sheet(B, [[u - w, floor, o], [u - w, y1 - cut, o], [u - w, y1, o + k * cut]], [[u + w, floor, o], [u + w, y1 - cut, o], [u + w, y1, o + k * cut]], CC.column, [0, 0.3, -k]); polyDir(B, [[u - w, floor, i], [u + w, floor, i], [u + w, y0, i], [u - w, y0, i]], CC.column, [0, 0, k]);
    B.box(u - 0.19, u + 0.19, floor, floor + 0.03, z - 0.19, z + 0.19, CC.steelDark, 'xXzZY');
  }
  for (const e of [-1, 1]) polyDir(B, [[u + e * w, y0, a + w], [u + e * w, y0, b - w], [u + e * w, y1, b + w - cut], [u + e * w, y1, a - w + cut]], CC.column, [e, 0, 0]);
  for (const [y, z, dir] of [[y0, 0, DOWN], [y1, 2 * w - cut, UP]]) polyDir(B, [[u - w, y, a + w - z], [u + w, y, a + w - z], [u + w, y, b - w + z], [u - w, y, b - w + z]], CC.column, dir);
  for (const e of [-1, 1]) for (const d of [-0.22, 0.22]) B.box(u + e * (w + 0.012) - 0.012, u + e * (w + 0.012) + 0.012, y0 + 0.02, y1 - 0.02, v + d - 0.012, v + d + 0.012, CC.steel, e < 0 ? 'xzZ' : 'XzZ');       // stiffeners under the stub
  B.box(u - 0.04, u + 0.04, b0, b1, a + w, b - w, CC.column, 'xXyY');
}

// ---- gables on one row of posts: platform 1 in the east, the islands ------------------------------------------------------
function gable(B, R, near) {
  const first = R.rows[0][0], last = R.rows[R.rows.length - 1][0], us = near ? cut(first, last, 3) : R.rows.map((q) => q[0]), one = R.row === '1', col = one ? CC.sheet1 : CC.sheet, W = CC.board, t = UNDER.board, dark = one ? CC.green1 : CC.beam;
  // the lines of the roof at u, d lower: north edge, ridge, south edge; the last ones are the slanting end
  const L = [...us.map((u) => { const g = gableAt(R, u); return [[u, g.e, g.n], [u, g.y, g.r], [u, g.e, g.s]]; }), R.end.map(([u, v], k) => [u, k === 1 ? gableAt(R, u).y : gableAt(R, u).e, v])], line = (k, d = 0) => L.map((q) => [q[k][0], q[k][1] - d, q[k][2]]);
  B.use('metal');
  for (let i = 0; i + 1 < L.length; i++) for (const k of [0, 1]) { B.jt = 0; const f = near ? 0.92 + 0.16 * hash(i, k + (one ? 3 : 0), 11) : 1; polyDir(B, [L[i][k], L[i + 1][k], L[i + 1][k + 1], L[i][k + 1]], shade(col, f), UP); }
  B.jt = near ? BOARDS : PLAIN; for (const k of [0, 1]) sheet(B, line(k, t), line(k + 1, t), W, DOWN); B.jt = PLAIN;
  // edges: a thin board, the half-round gutter; ends: a board
  for (const [k, z] of [[0, -1], [2, 1]]) {
    const P = line(k), o = (d, y) => P.map(([a, b, c]) => [a, b + y, c + z * d]); sheet(B, o(0, 0.02), o(0, -0.09), CC.gutter, [0, 0, z]);
    if (!near) continue; sheet(B, o(0.13, -0.015), o(0.105, -0.1), CC.gutter, [0, 0, z]); sheet(B, o(0.105, -0.1), o(0.03, -0.125), CC.gutter, [0, -1, 0.4 * z]); sheet(B, o(0.13, -0.015), o(0.01, -0.07), CC.gutter, UP);
  }
  for (const [E, x] of [[L[0], -1], [L[L.length - 1], 1]]) for (const k of [0, 1]) polyDir(B, [E[k], E[k + 1], [E[k + 1][0], E[k + 1][1] - 0.22, E[k + 1][2]], [E[k][0], E[k][1] - 0.22, E[k][2]]], near ? W : CC.gutter, [x, 0, 0]);
  // two beams along
  const g = (u) => gableAt(R, u), yb = (u) => g(u).y - 0.36, ends = [first + 0.25, ...R.rows.slice(1, -1).map((q) => q[0]), last + (R.end[1][0] - last) * 0.6].filter((u, i, A) => !i || u > A[i - 1] + 0.3);
  for (const d of [-UNDER.beam, UNDER.beam]) for (let i = 0; i + 1 < ends.length; i++) { const [p, q] = [ends[i], ends[i + 1]].map((u) => [u, yb(u) - 0.26, g(u).r + d]); if (near) rolled(B, p, q, 0.26, 0.19, dark, ACROSS); else B.beam([p[0], p[1] + 0.13, p[2]], [q[0], q[1] + 0.13, q[2]], 0.14, 0.26, dark); }
  for (const u of [...(R.hung ?? []), ...(R.pair ?? []).slice(0, 1)]) crossBeam(B, R, u, near);
  if (!near) return;
  // joists under the boards, from the ridge to either edge
  const n = Math.round((last - first) / UNDER.joist); for (let k = 0; k <= n; k++) {
    const u = first + 0.12 + ((last - first - 0.12) * k) / n, G = g(u), w = 0.045; for (const [v, z] of [[G.n + 0.03, -1], [G.s - 0.03, 1]]) {
      const p = [G.r, G.y - t], q = [v, G.e + ((G.y - G.e) * Math.abs(v - (z < 0 ? G.n : G.s))) / Math.abs(G.r - (z < 0 ? G.n : G.s)) - t], b = UNDER.deep;
      for (const e of [-1, 1]) under(B, [[u + e * w, p[1], p[0]], [u + e * w, q[1], q[0]], [u + e * w, q[1] - b * 0.8, q[0]], [u + e * w, p[1] - b, p[0]]], shade(CC.joist, e < 0 ? 0.74 : 0.6), [e, 0, 0]);
      polyDir(B, [[u - w, p[1] - b, p[0]], [u + w, p[1] - b, p[0]], [u + w, q[1] - b * 0.8, q[0]], [u - w, q[1] - b * 0.8, q[0]]], CC.joist, DOWN); polyDir(B, [[u - w, q[1], q[0]], [u + w, q[1], q[0]], [u + w, q[1] - b * 0.8, q[0]], [u - w, q[1] - b * 0.8, q[0]]], CC.joist, [0, 0, z]);
    }
  }
  // tubes of light under both beams, a quarter and three quarters between two posts
  for (let u = R.posts[0] - (R.hung || R.pair ? 1.5 : -0.5) * UNDER.lamp; u < last - 0.5; u += UNDER.lamp) for (const d of [-UNDER.beam, UNDER.beam]) lamp(B, u, yb(u) - 0.262, g(u).r + d, UNDER.tube, CC.tray);
}
/** The beam across a gable at u, under the two along; deeper in the middle. */
function crossBeam(B, R, u, near) {
  const { r: v, y: top } = gableAt(R, u), y = top - 0.62, a = UNDER.arm, col = R.row === '1' ? CC.green1 : CC.beam; if (!near) { B.box(u - 0.09, u + 0.09, y - 0.13, y, v - a, v + a, col, 'xXyzZ'); return; }
  const T = [[-a, y - 0.12], [-0.42, y - 0.24], [0.42, y - 0.24], [a, y - 0.12]]; for (const e of [-1, 1]) for (let i = 0; i < 3; i++) under(B, [[u + e * 0.02, T[i][1], v + T[i][0]], [u + e * 0.02, T[i + 1][1], v + T[i + 1][0]], [u + e * 0.02, y, v + T[i + 1][0]], [u + e * 0.02, y, v + T[i][0]]], shade(col, 0.75), [e, 0, 0]);
  tape(B, T.map(([d, q]) => [u, q, v + d]), 0.2, ALONG, col, DOWN); tape(B, [[u, y - 0.001, v - a], [u, y - 0.001, v + a]], 0.2, ALONG, col, DOWN); for (const k of [-1, 1]) B.quad([u - 0.1, T[0][1], v + k * a], [u + 0.1, T[0][1], v + k * a], [u + 0.1, y, v + k * a], [u - 0.1, y, v + k * a], col);
}
/** A post of the gables: a steel beam of H section, flanges to north and south, spread below the cross-beam; a stub goes on to the ridge. The gutters of both edges drain along the cross-beam into
 *  one fat pipe in its eastern slot. One of a pair (side) is slimmer, ends under the cross-beam and takes the water of its own side. */
function post(B, D, c, near) {
  const { u, v, y0, roof: R } = c, G = gableAt(R, u), one = R.row === '1', col = one ? CC.green1 : CC.post, dk = one ? CC.green1 : CC.beam, side = c.side, y = G.y - 0.62, [w, h] = side ? [0.105, 0.105] : [0.16, 0.15];
  B.use('metal'); B.jt = PLAIN;
  if (!near) { B.box(u - w, u + w, y0, side ? c.y1 : G.y - 0.1, v - h, v + h, col, 'xXzZ'); if (!side) crossBeam(B, R, u, false); return; }
  const flanges = (F, r, x) => { for (const k of [-1, 1]) { const P = (o) => F.map(([q, d]) => [u, q, v + k * (d + o)]), e = (q, x2) => q.map((p) => [u + x2, p[1], p[2]]); tape(B, P(0), 2 * r, ALONG, x, [0, -0.1, k]); tape(B, P(-0.024), 2 * r, ALONG, x, [0, 0.1, -k]); for (const z of [-r, r]) sheet(B, e(P(0), z), e(P(-0.024), z), x, [z, 0, 0]); } sheet(B, F.map(([q, d]) => [u, q, v - d + 0.024]), F.map(([q, d]) => [u, q, v + d - 0.024]), x, ALONG); };
  if (side) flanges([[y0, h], [c.y1, h]], w, col); else { flanges([[y0, h], [y - 0.56, h], [y - 0.23, h + 0.24]], w, col); flanges([[y, 0.26], [y + 0.12, 0.13], [G.y - 0.2, 0.13]], 0.12, dk); crossBeam(B, R, u, true); }
  // the pipes; a band of orange paint on the pair and in the east of platform 1
  const x = u + w - 0.072, band = (a, b) => B.box(u - w - 0.004, u + w + 0.004, a, b, v - h - 0.004, v + h + 0.004, rgb('#b8562a'), 'xXzZ');
  if (side) { const e = side < 0 ? G.n : G.s, r = 0.057, X = x + 0.09; pipe(B, [[X, G.e - 0.1, e + side * 0.08], [X, G.e - 0.24, e + side * 0.05], [X, G.e - 0.35, e - side * 0.12], [X, y - 0.2, v + side * 0.16], [x + 0.03, y - 0.3, v + side * 0.03], [x, y - 0.42, v], [x, y0, v]], r, CC.pipe, 7); band(450.17, 450.4); return; }
  for (const [k, e] of [[-1, G.n], [1, G.s]]) pipe(B, [[x + 0.09, G.e - 0.1, e + k * 0.08], [x + 0.09, G.e - 0.24, e + k * 0.05], [x + 0.09, G.e - 0.35, e - k * 0.12], [x + 0.09, y - 0.27, v + k * 0.46], [x + 0.01, y - 0.55, v + k * 0.12], [x, y - 0.72, v + k * 0.05]], 0.057, CC.pipe);
  pipe(B, [[x, y - 0.66, v], [x, y - 0.72, v], [x, y - 0.94, v], [x, y0, v]], [0.1, 0.1, 0.068, 0.068], CC.pipe, 7);
  if (one && u > 240) band(449.6, 449.8);
}

// ---- platform 1 along the building: one slope on green girders -------------------------------------------------------------
function lean(B, near) {
  const { u0, u1, wall, gutter: Q, hump: M } = LEAN, us = near ? cut(u0, u1, 3, [Q.u1, M.u0, M.u1]) : [...new Set([u0, ...LEAN.rows.map((r) => r[0]), Q.u1, M.u0, M.u1, u1])].sort((a, b) => a - b);
  const edge = (u, d = 0) => { const { s, y } = leanAt(u); return [u, y - d, s]; }, on = (u, v, d = 0) => [u, leanY(u, v) - d, v];
  B.use('metal');
  for (let i = 0; i + 1 < us.length; i++) {
    const [a, b] = [us[i], us[i + 1]], m = (a + b) / 2, S = (P, Q2, k = 0) => { B.jt = 0; polyDir(B, [P(a), P(b), Q2(b), Q2(a)], shade(CC.sheet1, near ? 0.92 + 0.16 * hash(i, k, 13) : 1), UP); }, flat = (v, y) => (u) => [u, y, v];
    if (m < Q.u1) { S(edge, (u) => on(u, Q.v[3])); B.jt = PLAIN; polyDir(B, [on(a, Q.v[3]), on(b, Q.v[3]), [b, Q.y[2], Q.v[2]], [a, Q.y[2], Q.v[2]]], CC.rim, UP); polyDir(B, [[a, Q.y[2], Q.v[2]], [b, Q.y[2], Q.v[2]], [b, Q.y[1], Q.v[1]], [a, Q.y[1], Q.v[1]]], CC.rim, [0, 0.3, 1]); S(flat(Q.v[1], Q.y[1]), flat(Q.v[0], Q.y[0]), 1); S(flat(Q.v[0], Q.y[0]), flat(wall, Q.y[0] + 0.02), 2); }
    else if (m > M.u0 && m < M.u1) { S(edge, (u) => on(u, M.v[2])); B.jt = PLAIN; polyDir(B, [on(a, M.v[2]), on(b, M.v[2]), [b, M.y[1], M.v[1]], [a, M.y[1], M.v[1]]], CC.rim, [0, 0.2, 1]); S(flat(M.v[1], M.y[1]), flat(M.v[0], M.y[0]), 1); S(flat(M.v[0], M.y[0]), flat(wall, M.y[0] + 0.02), 2); }
    else S(edge, (u) => on(u, wall));
  }
  B.jt = PLAIN; for (const [u, v0, y0, v1, y1, x] of [[M.u0, M.v[1], M.y[1], M.v[0], M.y[0], -1], [M.u1, M.v[1], M.y[1], M.v[0], M.y[0], 1], [Q.u1, Q.v[2], Q.y[2], Q.v[1], Q.y[1], 1], [Q.u1, Q.v[1], Q.y[1], wall, Q.y[0], 1]]) polyDir(B, [[u, y0, v0], [u, y1, v1], on(u, v1), on(u, v0)], CC.rim, [x, 0, 0]);       // sides of what is raised
  // boards below; at the free edge weathered sheet that stands up over the roof, a bright lip, a dark beam under it (the water runs to the wall: no gutter here)
  const vs = near ? cut(u0, u1, 8) : us, line = (f, d) => vs.map((u) => f(u, d)); B.jt = near ? BOARDS : PLAIN; sheet(B, line(edge, 0.06), line((u, d) => on(u, wall, d), 0.06), CC.batten, DOWN); B.jt = PLAIN;
  const E = us.map((u) => edge(u)), o = (d, y) => E.map(([a, b, c]) => [a, b + y, c + d]); sheet(B, o(0, 0.15), o(0, -0.05), CC.edge1, ACROSS); sheet(B, o(-0.03, -0.05), o(-0.03, -0.27), shade(CC.green, 0.6), ACROSS); if (near) { sheet(B, o(0, 0.15), o(-0.04, 0.15), CC.edge1, UP); sheet(B, o(-0.04, 0.15), o(-0.04, 0), CC.edge1, [0, 0, -1]); sheet(B, o(0.03, -0.065), o(0.03, -0.115), CC.lip1, ACROSS); sheet(B, o(0.03, -0.065), o(-0.03, -0.05), CC.lip1, UP); sheet(B, o(0.03, -0.115), o(-0.03, -0.115), CC.green, DOWN); sheet(B, o(-0.03, -0.27), o(-0.09, -0.27), CC.green, DOWN); sheet(B, o(-0.09, -0.27), o(-0.09, -0.05), CC.green, [0, 0, -1]); }
  // girders from the wall to the edge, shallower outside; the plate girder along the wall they lie on
  const F = LEAN.girders; for (const u of F) {
    const s = leanAt(u).s - 0.06, P = [[wall, 0.62], [26.3, 0.6], [s, 0.4]].map(([v, d]) => on(u, v, d)), T = [wall, 26.3, s].map((v) => on(u, v, 0.16));
    if (!near) { sheet(B, P, T, CC.green, ALONG); tape(B, P, 0.24, ALONG, CC.green, DOWN); continue; }
    B.jt = RIVETS; tape(B, P, 0.25, ALONG, CC.green, DOWN); B.jt = PLAIN; for (const k of [-1, 1]) sheet(B, P.map((p) => [p[0] + k * 0.125, p[1], p[2]]), P.map((p) => [p[0] + k * 0.125, p[1] + 0.022, p[2]]), CC.green, [k, 0, 0]); tape(B, P.map((p) => [p[0], p[1] + 0.022, p[2]]), 0.25, ALONG, CC.green, UP);
    for (const k of [-1, 1]) { const at = (Q, x, y) => Q.map((p) => [p[0] + k * x, p[1] + y, p[2]]), side = (A, C, n) => { for (let i = 0; i + 1 < A.length; i++) under(B, [A[i], A[i + 1], C[i + 1], C[i]], shade(CC.green, 0.62), n); }; side(at(P, 0.012, 0.02), at(T, 0.012, 0), [k, 0, 0]); } tape(B, T, 0.2, ALONG, CC.green, DOWN);
    if (u > 1) { const [a, b] = [on(u, s, 0.44), on(u, s, 0.26)]; for (const d of [0.02, -0.02]) polyDir(B, [[u - 0.1, a[1], s + d], [u + 0.1, a[1], s + d], [u + 0.1, b[1], s + d], [u - 0.1, b[1], s + d]], CC.end1, [0, 0, d]); }
  }
  for (let i = 0; i + 1 < vs.length; i++) { const [a, b] = [vs[i], vs[i + 1]], p = (u, d) => on(u, wall + 0.16, d); if (near) { under(B, [p(a, 0.66), p(b, 0.66), p(b, 0.18), p(a, 0.18)], shade(CC.green, 0.6), ACROSS); tape(B, [p(a, 0.66), p(b, 0.66)], 0.3, ACROSS, CC.green, DOWN); } else B.beam(p(a, 0.42), p(b, 0.42), 0.2, 0.48, CC.green); }
  if (!near) return;
  const G = [u0 - 0.2, ...F, u1 + 0.2];
  for (let k = 0; k + 1 < G.length; k++) {
    const g0 = G[k], bay = G[k + 1] - g0, a = Math.max(u0 + 0.1, g0 + 0.13), b = Math.min(u1 - 0.1, g0 + bay - 0.13); if (b - a < 0.4) continue;
    // white battens over the girders, one about every 0.92 m; three beams along; a tray with a tube (two in the widest fields) near the wall and near the edge
    for (let q = 1, n = Math.round(bay / 0.924); q < n; q++) { const u = g0 + (bay * q) / n; if (u < u0 + 0.1 || u > u1 - 0.1) continue; const e = leanAt(u).s - 0.05, w = 0.04, p = on(u, wall, 0.06), r = on(u, e, 0.06); for (const x of [-1, 1]) under(B, [[u + x * w, p[1], p[2]], [u + x * w, r[1], r[2]], [u + x * w, r[1] - 0.1, r[2]], [u + x * w, p[1] - 0.1, p[2]]], shade(CC.batten, x < 0 ? 0.74 : 0.6), [x, 0, 0]); polyDir(B, [[u - w, p[1] - 0.1, p[2]], [u + w, p[1] - 0.1, p[2]], [u + w, r[1] - 0.1, r[2]], [u - w, r[1] - 0.1, r[2]]], CC.batten, DOWN); }
    for (const v of [23.95, 25.9, 27.85]) { const s = leanAt((a + b) / 2).s; if (v > s - 0.6) continue; rolled(B, on(a, v, 0.34), on(b, v, 0.34), 0.18, 0.13, CC.green, ACROSS, { top: false }); }
    for (const [v, x] of [[23.3, 0.3], [leanAt((a + b) / 2).s - 1.15, 0.62]]) { const y = leanY((a + b) / 2, v) - 0.41; B.box(a, b, y - 0.05, y, v - 0.09, v + 0.09, CC.tray, 'xXyzZ'); for (let q = 0, n = Math.max(1, Math.round(bay / 4.62)); q < n; q++) { const u = a + ((b - a) * (q + x)) / n; if (u > a + 0.75 && u < b - 0.75) lamp(B, u, y - 0.052, v, UNDER.tube, CC.tray); } }
  }
}

// ---- platform 1 west of the station building: two slopes to a gutter, round posts under it ------------------------------------------
function west(B, near) {
  const { rows, y: [yw, ym, ys] } = WEST, first = rows[0][0], last = rows[rows.length - 1][0], us = near ? cut(first, last, 3) : rows.map((r) => r[0]), P = (k, d = 0) => us.map((u) => { const g = westAt(u); return [u, [yw, ym, ys][k] - d, [g.w, g.m, g.s][k]]; }), W = P(0), M = P(1), S = P(2);
  // the slope at the house is glass between light bars, the other sheet over cream boards
  B.use('glazing'); B.jt = 1; sheet(B, W, M, CC.panes, UP); B.use('metal');
  B.jt = 0; for (let i = 0; i + 1 < us.length; i++) polyDir(B, [M[i], M[i + 1], S[i + 1], S[i]], shade(CC.sheetW, near ? 0.92 + 0.16 * hash(i, 5, 11) : 1), UP);
  B.jt = near ? BOARDS : PLAIN; sheet(B, P(1, 0.06), P(2, 0.06), CC.board, DOWN); B.jt = PLAIN;
  const o = (d, y) => S.map(([a, b, c]) => [a, b + y, c + d]); sheet(B, o(0, 0.04), o(0, -0.31), CC.rim, ACROSS); if (near) { sheet(B, o(0, -0.31), o(-0.14, -0.31), CC.steelDark, DOWN); sheet(B, o(-0.14, -0.31), o(-0.14, -0.05), CC.steelDark, [0, 0, -1]); }
  for (const [i, x] of [[0, -1], [us.length - 1, 1]]) for (const [A, C] of [[W, M], [M, S]]) polyDir(B, [A[i], C[i], [C[i][0], C[i][1] - 0.2, C[i][2]], [A[i][0], A[i][1] - 0.2, A[i][2]]], CC.rim, [x, 0, 0]);
  // the box girder under the gutter, brackets to both sides, deeper at the girder
  const top = ym - 0.05, low = top - 0.65, G = [first + 0.3, ...rows.slice(3, -1).map((r) => r[0]), last - 0.05];
  for (let i = 0; i + 1 < G.length; i++) { const [p, q] = [G[i], G[i + 1]].map((u) => [u, (top + low) / 2, westAt(u).m]); B.beam(p, q, 0.3, top - low, CC.green, UP, true); }
  for (const u of WEST.girders) {
    const g = westAt(Math.max(first + 0.35, Math.min(last - 0.06, u))), x = Math.max(first + 0.35, Math.min(last - 0.06, u)); for (const [v, y, k] of [[g.w, yw, -1], [g.s, ys, 1]]) {
      const m = g.m + k * 0.15, e = v - k * 0.05, Q = [[m, top], [e, y - 0.12], [e, y - 0.3], [m + k * 0.5, low + 0.22], [m, low + 0.06]].map(([a, b]) => [x, b, a]); polyDir(B, [Q[0], Q[1], Q[2], Q[3]], CC.green, ALONG); polyDir(B, [Q[0], Q[3], Q[4]], CC.green, ALONG); if (near) tape(B, [Q[4], Q[3], Q[2]], 0.16, ALONG, CC.green, DOWN);
    }
  }
  if (!near) return;
  for (const f of [0.25, 0.5, 0.75]) tape(B, us.map((u) => { const g = westAt(u); return [u, yw + (ym - yw) * f + 0.02, g.w + (g.m - g.w) * f]; }), 0.07, ACROSS, CC.rim, UP);
  for (let u = first + 0.4; u < last; u += 0.8) { const g = westAt(u); tape(B, [[u, yw + 0.022, g.w], [u, ym + 0.022, g.m]], 0.06, ALONG, CC.rim, UP); }
  // joists of the free side, a tube in every field
  for (let u = first + 0.5; u < last - 0.1; u += 0.83) { const g = westAt(u), w = 0.04, p = [g.m + 0.15, ym + (ys - ym) * 0.15 / (g.s - g.m) - 0.06], q = [g.s - 0.14, ys - 0.09]; for (const e of [-1, 1]) under(B, [[u + e * w, p[1], p[0]], [u + e * w, q[1], q[0]], [u + e * w, q[1] - 0.12, q[0]], [u + e * w, p[1] - 0.12, p[0]]], shade(CC.joist, e < 0 ? 0.74 : 0.6), [e, 0, 0]); polyDir(B, [[u - w, p[1] - 0.12, p[0]], [u + w, p[1] - 0.12, p[0]], [u + w, q[1] - 0.12, q[0]], [u - w, q[1] - 0.12, q[0]]], CC.joist, DOWN); }
  for (let k = 0; k + 1 < WEST.girders.length; k++) { const u = (WEST.girders[k] + WEST.girders[k + 1]) / 2, g = westAt(u), f = 0.55; lamp(B, u, ym + (ys - ym) * f - 0.22, g.m + (g.s - g.m) * f, UNDER.tube, CC.tray); }
}
/** Round posts of the west: a pipe, a cone for a head. */
function roundPost(B, D, c, near) {
  const { u, v, y0, y1 } = c; B.use('metal'); B.jt = PLAIN; B.cyl(u, v, 0.105, y0, y1 - 0.3, CC.green1, { seg: near ? 12 : 5 }); if (!near) { B.cyl(u, v, 0.13, y1 - 0.3, y1 + 0.06, CC.green1, { seg: 5 }); return; }
  const n = 12, R = (r, y) => Array.from({ length: n + 1 }, (_, k) => { const a = (2 * Math.PI * k) / n; return [u + r * Math.cos(a), y, v + r * Math.sin(a)]; }), A = R(0.105, y1 - 0.3), C = R(0.21, y1 - 0.02); for (let k = 0; k < n; k++) { const a = (2 * Math.PI * (k + 0.5)) / n; polyDir(B, [A[k], A[k + 1], C[k + 1], C[k]], CC.green1, [Math.cos(a), -0.3, Math.sin(a)]); }
  B.cyl(u, v, 0.22, y1 - 0.02, y1 + 0.05, CC.green1, { seg: 12 }); B.cyl(u, v, 0.15, y0, y0 + 0.12, CC.green1, { seg: 12, top: true }); void D;
}

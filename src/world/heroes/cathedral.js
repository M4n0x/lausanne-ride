// Notre-Dame de Lausanne, modelled whole (it replaces swissBUILDINGS3D building 722; Node-safe, no three).
//
// Plan and heights: the surveyed LOD2 shape (walls and ridges within ~0.3 m, so the building's colliders stay right)
// completed with the measured drawings published by the Canton of Vaud (roof plan, cross-section, belfry section,
// south elevation; see pipeline/heroes/README.md). Coordinates: cath-kit.js (u east along the nave, v south, metres).
// Every part is drawn by one function and in two details: K.near = true (windows with stepped recesses, columns,
// mouldings, carving) and false (same massing and openings, a tenth of the triangles).
import earcut from 'earcut';
import { Kit, archPts, rise } from './cath-kit.js';

export const CATHEDRAL_ID = 722;           // footprint id in buildings/footprints.bin.gz
const B0 = 522.5;                          // walls start below the ground (terrain 524 … 526.6)
const GS = 525.0, GN = 526.2, GW = 525.7;  // ground at the south, north and west sides

// Real albedo (sRGB). Molasse is a grey-green to brown sandstone; it only looks yellow in low sun.
const C = {
  stone: '#969182', green: '#8d8a7e', brown: '#908672', old: '#837d70', repair: '#a8a498', cap: '#605e55', capD: '#4c4b45',
  carved: '#b2ada1', carvedD: '#99958a', string: '#a29d93', plinth: '#a19c8f', lead: '#7f8486', dark: '#2c2a26', door: '#4a3423',
  glass: '#242c31', glassB: '#232a33', louvre: '#3f3a31', gold: '#a98a45', bronze: '#4c6156',
  tileNave: '#865a45', tileOld: '#6a4c42', tileDark: '#4f3d36', tileRed: '#8d5b45', tileBelfry: '#75463b', spire: '#54484d', rib: '#8f9190',
  pRed: '#7d3d30', pBlue: '#43546b', pGreen: '#566049', pOchre: '#94774a', pCream: '#b5ab94', pSkin: '#a98a72',
};
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const square = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
const DIR = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };
/** Frame on a wall: south faces at v, east faces at u, … with a = u, −u, −v or v (see A()). */
const on = (K, d, pos) => { const n = DIR[d]; return K.face(Math.abs(n[0]) * pos, Math.abs(n[1]) * pos, n[0], n[1]); };
/** Position along the wall (u or v) → a in that frame. */
const A = (d, p) => (d === 'S' || d === 'W' ? p : -p);
const span = (d, p, q) => { const x = A(d, p), y = A(d, q); return x < y ? [x, y] : [y, x]; };

// ------------------------------------------------------------------------------------------------ shared pieces

const CORNICE = [[0, -0.42], [0.1, -0.36], [0.12, -0.2], [0.34, -0.08], [0.38, 0.06], [0, 0.16]];
const STRING = [[0, -0.12], [0.14, -0.04], [0.16, 0.04], [0, 0.16]];
const PLINTH = [[0.22, -3.2], [0.22, 0], [0.04, 0.2], [0, 0.2]];

/**
 * Window cut into a wall in stepped orders. h = { a, b, w, hs, k, seg }, st = [[grow, depth], …] from the wall face in
 * (the last grow is 0 = the light itself), glass at `glass` behind the last step. The wall must have the hole
 * { …h, g: st[0][0] }. Colonnettes stand in the steps, a hood mould runs over the arch.
 */
function recess(K, h, st, { depth, glass = C.glass, hood = 0.13, cols = true, colour = C.stone, bars = true, open = false } = {}) {
  const [g0] = st[0];
  if (!K.near) {
    K.color(colour, 0.92); K.reveal(h, -depth * 0.8, 0, { g: g0 });
    if (!open) { K.use('glass'); K.color(glass); K.pane(h, -depth * 0.8, g0); K.use('stone'); }
    return;
  }
  let c = 0;
  for (let i = 0; i < st.length; i++) {
    const [g] = st[i], next = st[i + 1];
    K.color(colour, i % 2 ? 0.97 : 1.03);
    const to = next ? -next[1] : -depth;
    K.reveal(h, to, c, { g, sill: i === 0 || !next });
    if (next) {
      K.archBand(h, next[0], g, to);
      if (i === 0) K.quad(h.a - h.w / 2 - g, h.b, 0, h.a + h.w / 2 + g, h.b, 0, h.a + h.w / 2 + g, h.b + 0.12, to, h.a - h.w / 2 - g, h.b + 0.12, to);
      if (cols && g - next[0] > 0.17) {
        const r = Math.min(0.085, (g - next[0]) * 0.32), x = h.w / 2 + next[0] + (g - next[0]) * 0.55;
        K.color(C.string);
        for (const s of [-1, 1]) K.col(h.a + s * x, to + r * 1.7, h.b, h.hs + 0.1, r, { seg: 5 });
        K.archMould(h, next[0] + (g - next[0]) * 0.3, next[0] + (g - next[0]) * 0.8, to, to + r * 1.6); // roll over the columns
      }
    }
    c = to;
  }
  if (hood) {
    K.color(C.string); K.archMould(h, g0, g0 + hood, 0, 0.12);
    for (const s of [-1, 1]) { const x = h.a + s * (h.w / 2 + g0 + hood / 2); K.box(x - hood * 0.7, x + hood * 0.7, h.hs - 0.16, h.hs + 0.02, 0, 0.16, 'frlb'); }
  }
  if (!open) {
    K.use('glass'); K.color(glass); K.pane(h, -depth, 0); K.use('stone');
    if (bars) { // iron saddle bars and the central stanchion
      K.color('#5a5b54'); const n = Math.max(2, Math.round((h.hs - h.b) / 0.8)), w = h.w / 2;
      for (let i = 1; i <= n; i++) { const y = h.b + ((h.hs - h.b) * i) / n; K.quad(h.a - w, y - 0.022, -depth + 0.04, h.a + w, y - 0.022, -depth + 0.04, h.a + w, y + 0.022, -depth + 0.04, h.a - w, y + 0.022, -depth + 0.04); }
      if (h.w > 0.9) K.quad(h.a - 0.022, h.b, -depth + 0.04, h.a + 0.022, h.b, -depth + 0.04, h.a + 0.022, h.hs + rise(h.w, h.k), -depth + 0.04, h.a - 0.022, h.hs + rise(h.w, h.k), -depth + 0.04);
    }
  }
}
const SEG = (K, n = 5) => (K.near ? n : n > 4 ? 2 : 1);
const hole = (h, st) => ({ ...h, g: st[0][0] });

/** Carved band (heroes-carved: four 1/4-tile rows: 0 vine, 1 leaves, 2 figures in niches, 3 fleurons) around an arch. */
function carvedBand(K, h, g0, g1, c, row, { jamb = false, from = h.b } = {}) {
  if (!K.near) return;
  const P = archPts(h.w, h.k, h.seg, g0), Q = archPts(h.w, h.k, h.seg, g1), k = 1 / (4 * Math.abs(g1 - g0)), t0 = row / 4 + 0.004, t1 = (row + 1) / 4 - 0.004;
  K.use('carved');
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const p = P[i - 1], q = P[i], o = Q[i - 1], r = Q[i], d = k * Math.hypot(q[0] + r[0] - p[0] - o[0], q[1] + r[1] - p[1] - o[1]) / 2;
    K.quadUv(h.a + p[0], h.hs + p[1], c, h.a + o[0], h.hs + o[1], c, h.a + r[0], h.hs + r[1], c, h.a + q[0], h.hs + q[1], c, [s, t0, s, t1, s + d, t1, s + d, t0]); s += d;
  }
  if (jamb) for (const e of [-1, 1]) carvedPost(K, h.a + e * (h.w / 2 + g0), h.a + e * (h.w / 2 + g1), from, h.hs, c, row);
  K.use('stone');
}
/** The same upright (a0 = the edge where the motif stands) and level. */
function carvedPost(K, a0, a1, b0, b1, c, row) {
  if (!K.near) return;
  const m = K.use('carved'), l = (b1 - b0) / (4 * Math.abs(a1 - a0)), t0 = row / 4 + 0.004, t1 = (row + 1) / 4 - 0.004;
  if (a0 < a1) K.quadUv(a0, b0, c, a1, b0, c, a1, b1, c, a0, b1, c, [0, t0, 0, t1, l, t1, l, t0]); else K.quadUv(a1, b0, c, a0, b0, c, a0, b1, c, a1, b1, c, [0, t1, 0, t0, l, t0, l, t1]);
  K.use(m);
}
function carvedStrip(K, a0, a1, b0, b1, c, row) {
  if (!K.near) return;
  const m = K.use('carved'), l = (a1 - a0) / (4 * (b1 - b0)), t0 = row / 4 + 0.004, t1 = (row + 1) / 4 - 0.004;
  K.quadUv(a0, b0, c, a1, b0, c, a1, b1, c, a0, b1, c, [0, t0, l, t0, l, t1, 0, t1]); K.use(m);
}

/** Band of carved diamonds under a cornice (nave and aisles). */
function frieze(K, a0, a1, b0, b1, c) {
  if (!K.near) return;
  K.color(C.stone, 0.72); K.quad(a0, b0, c + 0.015, a1, b0, c + 0.015, a1, b1, c + 0.015, a0, b1, c + 0.015);
  K.color(C.string);
  const n = Math.max(1, Math.round((a1 - a0) / 0.52)), w = (a1 - a0) / n, m = (b0 + b1) / 2, r = (b1 - b0) / 2;
  for (let i = 0; i < n; i++) { const x = a0 + w * (i + 0.5); K.quad(x, b0, c + 0.05, x + w * 0.42, m, c + 0.05, x, b1, c + 0.05, x - w * 0.42, m, c + 0.05); K.tri(x + w * 0.14, m, c + 0.09, x, m + r * 0.45, c + 0.09, x - w * 0.14, m, c + 0.09); }
}
/** Corbel table: small blocks under a cornice. */
function corbels(K, a0, a1, b, c, step = 0.6) {
  if (!K.near) return;
  const n = Math.max(1, Math.round((a1 - a0) / step));
  for (let i = 0; i <= n; i++) { const x = a0 + ((a1 - a0) * i) / n; K.quad(x - 0.11, b, c, x + 0.11, b, c, x + 0.11, b + 0.3, c + 0.26, x - 0.11, b + 0.3, c + 0.26); K.tri(x + 0.11, b, c, x + 0.11, b + 0.3, c, x + 0.11, b + 0.3, c + 0.26); K.tri(x - 0.11, b, c, x - 0.11, b + 0.3, c + 0.26, x - 0.11, b + 0.3, c); }
}
/** Stepped buttress on the current face: steps = [[top, projection], …] from the ground up; sloped weatherings. */
function buttress(K, a0, a1, steps, { col = C.stone, gable = 0, plinth = GS + 0.6, c0 = 0, end = 0 } = {}) { // end: rise of the last slope, where a turret stands behind it
  let y = B0;
  if (K.near && plinth) { K.color(C.plinth, 0.94 + 0.1 * hash(a0)); K.box(a0 - 0.12, a1 + 0.12, B0, plinth, c0, steps[0][1] + 0.12); }
  steps.forEach(([top, d], i) => {
    const next = steps[i + 1] ? steps[i + 1][1] : c0;
    K.color(col, 0.97 + 0.07 * hash(i * 7 + a0));
    K.box(a0, a1, y, top, c0, d, 'frl');
    K.color(i % 2 ? C.cap : C.capD);
    if (gable && i === steps.length - 1) { K.color(col); K.gablet(a0, a1, top, gable, c0, d); } else K.weather(a0, a1, top, end && i === steps.length - 1 ? end : Math.max(0.25, (d - next) * 0.85), next, d);
    y = top;
  });
}
/** Row of columns carrying pointed or round arches: open arcade between a0 and a1, wall band above up to `top`. */
function arcade(K, a0, a1, n, b, cap, top, { k = 0.72, c0 = -0.4, r = 0.14, base = 0, wcol = 0.36, ends = true, soffit = true, seg = 4, hood = false, col = C.stone, back = true } = {}) {
  const bay = (a1 - a0) / n, w = bay - wcol, sg = SEG(K, seg), holes = [];
  for (let i = 0; i < n; i++) holes.push({ a: a0 + bay * (i + 0.5), b: cap, w, hs: cap, k, seg: sg, g: 0 });
  K.color(col);
  K.wall(a0, a1, cap, top, holes);
  if (back && K.near) K.wall(a0, a1, cap, top, holes, c0, true);
  for (const h of holes) { if (soffit && K.near) K.reveal(h, c0, 0, { sill: false }); if (hood && K.near) { K.color(C.string); K.archMould(h, 0.02, 0.16, 0, 0.09); K.color(col); } }
  const cm = c0 / 2;
  for (let i = ends ? 0 : 1; i <= (ends === true ? n : n - 1); i++) { // ends = 1: the first only (rings of arches)
    const x = a0 + bay * i;
    if (base && K.near) { K.color(C.string); K.box(x - r * 1.7, x + r * 1.7, b, b + base, cm - r * 1.7, cm + r * 1.7, 'frlkt'); }
    K.color(C.string, 0.95 + 0.1 * hash(i + a0 * 3)); K.col(x, cm, K.near ? b + base : b, cap, r, { seg: r > 0.15 ? 8 : 6 });
    if (K.near) K.box(x - wcol / 2 - 0.02, x + wcol / 2 + 0.02, cap - 0.07, cap + 0.04, c0 - 0.03, 0.03, 'frlbk');
  }
}
/** Standing figure: robe with folds, mantle, head (saints and apostles of the portals). */
function statue(K, a, b, c, h, robe, mantle, skin) {
  if (!K.near) return;
  if (h < 1.1) { K.color(robe); K.lathe(a, c, [[h * 0.15, b], [h * 0.12, b + h * 0.45]], 5); K.color(mantle); K.lathe(a, c, [[h * 0.15, b + h * 0.4], [h * 0.15, b + h * 0.7], [h * 0.05, b + h * 0.86]], 5); K.color(skin); K.lathe(a, c, [[h * 0.08, b + h * 0.86], [0, b + h]], 5); return; }
  K.color(robe); K.lathe(a, c, [[h * 0.15, b], [h * 0.12, b + h * 0.35], [h * 0.115, b + h * 0.6]], 7, { flat: true, rot: hash(a * 9) });
  K.color(mantle); K.lathe(a, c, [[h * 0.145, b + h * 0.3], [h * 0.15, b + h * 0.62], [h * 0.13, b + h * 0.8], [h * 0.05, b + h * 0.86]], 7);
  K.color(skin); K.lathe(a, c, [[h * 0.045, b + h * 0.85], [h * 0.068, b + h * 0.92], [h * 0.05, b + h * 0.985], [0, b + h]], 6);
  K.color(mantle, 0.85); K.box(a - h * 0.09, a + h * 0.05, b + h * 0.58, b + h * 0.68, c + h * 0.1, c + h * 0.17, 'frltb');
}
/** Roof slope with a slightly projecting eave edge so it does not look paper-thin from below. */
function gableRoof(K, u0, u1, vN, vS, eave, ridgeV, ridge, col) {
  K.use('tiles'); K.color(col);
  K.roof([u0, eave, vS], [u1, eave, vS], [u1, ridge, ridgeV], [u0, ridge, ridgeV]);
  K.roof([u1, eave, vN], [u0, eave, vN], [u0, ridge, ridgeV], [u1, ridge, ridgeV]);
  if (K.near) { K.color(C.tileDark); K.face(0, ridgeV, 0, 1); K.box(u0, u1, ridge - 0.12, ridge + 0.12, -0.16, 0.16, 'fkt'); }
  K.use('stone');
}
/** Pyramid roof on a square, bent out at the eaves, with a finial post. */
function pyramid(K, sq, eave, apex, col, { over = 0.35, bend = 0.1, post = 1.6 } = {}) {
  const [[u0, v0], , [u1, v1]] = sq, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const at = (t, o) => [[u0 - o, v0 - o], [u1 + o, v0 - o], [u1 + o, v1 + o], [u0 - o, v1 + o]].map(([u, v]) => [u + (um - u) * t, v + (vm - v) * t]);
  const lo = at(0, over), mi = at(0.16, 0.0), y1 = eave + (apex - eave) * bend;
  K.use('tiles'); K.color(col);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    K.roof([lo[j][0], eave, lo[j][1]], [lo[i][0], eave, lo[i][1]], [mi[i][0], y1, mi[i][1]], [mi[j][0], y1, mi[j][1]]);
    K.roof([mi[j][0], y1, mi[j][1]], [mi[i][0], y1, mi[i][1]], [um, apex, vm]);
  }
  K.use('stone'); K.face(um, vm, 0, 1); K.color(C.lead);
  if (post) K.lathe(0, 0, K.near ? [[0.16, apex - 0.4], [0.07, apex + 0.3], [0.05, apex + post * 0.75], [0.15, apex + post * 0.82], [0, apex + post]] : [[0.12, apex - 0.4], [0, apex + post]], K.near ? 6 : 3);
}

// ------------------------------------------------------------------------------------------------ nave and aisles

const AISLE = { S: 11.88, N: 11.44 }, NAVE = { S: 6.65, N: 6.75 }; // wall planes |v|
export const AXES = [-11.6, -17.7, -23.45, -29.35, -35.3];        // buttress axes (drawing: axes 11 … 7)
const EAVE_A = 535.25, TOP_A = 538.55, EAVE_N = 545.65, RIDGE = 553.35;

function nave(K) {
  for (const d of ['S', 'N']) {
    const S = d === 'S', G = S ? GS : GN, vA = S ? AISLE.S : -AISLE.N, vN = S ? NAVE.S : -NAVE.N, east = S ? -5.7 : -6.7; // into the transepts' walls
    const ed = [east, ...AXES, -38.9];
    // aisle wall: one window per bay
    on(K, d, vA);
    const st = [[0.82, 0], [0.54, 0.24], [0.26, 0.48], [0, 0.7]], wins = [];
    for (let i = 0; i + 1 < ed.length; i++) {
      if (S && i === 2) continue; // the painted portal
      const narrow = i === ed.length - 2;
      wins.push({ a: A(d, (ed[i] + ed[i + 1]) / 2), b: S ? 528.35 : 528.9, w: narrow ? 0.9 : 1.22, hs: 531.0, k: 0.62, seg: SEG(K) });
    }
    wins.sort((p, q) => p.a - q.a);
    const [a0, a1] = span(d, -38.9, east), pa = A(d, -20.55);
    const door = { a: pa, b: B0, w: 4.4, hs: 529.6, k: 0.6, seg: SEG(K, 7), g: 0 };
    const holes = wins.map((h) => hole(h, st));
    if (S) { holes.push(door); holes.sort((p, q) => p.a - q.a); }
    K.color(C.stone); K.wall(a0, a1, B0, EAVE_A, holes);
    for (const h of wins) recess(K, h, st, { depth: 0.95 });
    if (K.near) {
      const segs = []; let x = a0;
      if (S) { segs.push([x, pa - 4.1]); x = pa + 4.1; } segs.push([x, a1]);
      for (const [p, q] of segs) {
        K.color(C.string); K.mould(p, q, S ? 528.1 : 528.65, STRING, false);
        K.color(C.old); K.mould(p, q, G + 0.7, PLINTH, false);
      }
      K.color(C.string);
      for (let i = 0; i + 1 < wins.length; i++) { const p = wins[i].a + wins[i].w / 2 + 0.95, q = wins[i + 1].a - wins[i + 1].w / 2 - 0.95; if (q - p < 5) K.mould(p, q, 531.0, [[0, -0.08], [0.11, -0.04], [0.11, 0.06], [0, 0.12]], false); }
      frieze(K, a0, a1, 534.12, 534.5, 0);
    }
    K.color(C.string); K.mould(a0, a1, 535.1, CORNICE, false);
    // buttresses with their gabled heads, the piers above and the flying arches to the nave wall
    for (const ax of AXES) {
      const a = A(d, ax), porch = S && (ax === -17.7 || ax === -23.45);
      on(K, d, vA);
      if (!porch) {
        buttress(K, a - 0.64, a + 0.64, [[530.1, 1.62], [533.55, 1.48]], { gable: 1.75, plinth: G + 0.55, col: hash(ax) > 0.5 ? C.green : C.stone });
        K.color(C.carvedD); K.fleuron(a, 1.4, 535.3, 0.5);
      }
      const P0 = -1.05, P1 = porch ? 0.55 : 0.95, w = 0.33; // upper pier, over the aisle wall
      K.color(C.green, 1.02 + 0.06 * hash(ax * 3)); K.box(a - w, a + w, 533.6, 539.0, P0, P1 + 0.16, 'frlk');
      K.color(C.cap); K.weather(a - w, a + w, 539.0, 0.3, P1, P1 + 0.16, 0.04);
      K.color(C.green, 1.05); K.box(a - w, a + w, 539.0, 541.75, P0, P1, 'frlk');
      K.color(C.stone); K.gablet(a - w, a + w, 541.75, 0.95, P0, P1, 0.1);
      K.color(C.carved); K.fleuron(a, P1 - 0.35, 542.75, 0.95);
      // flying arch: quarter ellipse under, straight weathered coping above
      const cN = -(vA - vN) * (S ? 1 : -1), R = P0 - cN, y0 = 538.7, H = 4.7, n = K.near ? 7 : 2, wf = 0.29;
      const under = (t) => [cN + R * Math.sin(t * Math.PI / 2), y0 + H * Math.cos(t * Math.PI / 2)];
      const over = (c) => 544.75 - ((c - cN) / R) * 3.0;
      for (let i = 0; i < n; i++) {
        const [c0, b0] = under(i / n), [c1, b1] = under((i + 1) / n);
        K.color(C.green, 1.04);
        K.quad(a + wf, b1, c1, a + wf, b0, c0, a + wf, over(c0), c0, a + wf, over(c1), c1);
        K.quad(a - wf, b0, c0, a - wf, b1, c1, a - wf, over(c1), c1, a - wf, over(c0), c0);
        K.color(C.stone, 0.95); K.quad(a - wf, b1, c1, a - wf, b0, c0, a + wf, b0, c0, a + wf, b1, c1);
      }
      const o = K.near ? 0.09 : 0; K.color(C.cap);
      K.quad(a - wf - o, over(P0) + 0.12, P0, a + wf + o, over(P0) + 0.12, P0, a + wf + o, over(cN) + 0.12, cN, a - wf - o, over(cN) + 0.12, cN);
      if (o) { K.quad(a + wf + o, over(P0) - 0.03, P0, a + wf + o, over(cN) - 0.03, cN, a + wf + o, over(cN) + 0.12, cN, a + wf + o, over(P0) + 0.12, P0); K.quad(a - wf - o, over(cN) - 0.03, cN, a - wf - o, over(P0) - 0.03, P0, a - wf - o, over(P0) + 0.12, P0, a - wf - o, over(cN) + 0.12, cN); }
      if (K.near) { on(K, d, vN); K.color(C.stone); K.box(a - 0.42, a + 0.42, 537, 544.9, 0, 0.28, 'frl'); } // pilaster on the clerestory
    }
    // clerestory
    on(K, d, vN);
    const sc = [[0.52, 0], [0.27, 0.22], [0, 0.45]], cl = [];
    const ce = [-6.0, ...AXES, -40.8, -46.6, -52.3];
    for (let i = 0; i + 1 < ce.length; i++) if (i !== 5) cl.push({ a: A(d, (ce[i] + ce[i + 1]) / 2), b: 540.0, w: 0.82, hs: 542.45, k: 0.62, seg: SEG(K) });
    cl.push({ a: A(d, -37.6), b: 540.0, w: 0.82, hs: 542.45, k: 0.62, seg: SEG(K) });
    cl.sort((p, q) => p.a - q.a);
    const [n0, n1] = span(d, S ? -53.1 : -52.4, -5.6); // the belfry's wall is at −53.05
    K.color(C.stone, 1.02); K.wall(n0, n1, 536.5, EAVE_N, cl.map((h) => hole(h, sc)));
    for (const h of cl) recess(K, h, sc, { depth: 0.7 });
    if (K.near) {
      K.color(C.string); K.mould(n0, n1, 539.65, STRING, false);
      for (let i = 0; i + 1 < cl.length; i++) K.mould(cl[i].a + 1.05, cl[i + 1].a - 1.05, 542.45, [[0, -0.08], [0.1, -0.04], [0.1, 0.06], [0, 0.12]], false);
      frieze(K, n0, n1, 544.62, 544.98, 0);
    }
    K.color(C.string); K.mould(n0, n1, 545.45, CORNICE, false);
    // aisle roof (lean-to) and its little vents
    const sg = S ? 1 : -1, e = vA + sg * 0.42;
    K.use('tiles'); K.color(C.tileOld, 1.08);
    const rq = (u0, u1) => (S ? K.roof([u0, EAVE_A, e], [u1, EAVE_A, e], [u1, TOP_A, vN], [u0, TOP_A, vN]) : K.roof([u1, EAVE_A, e], [u0, EAVE_A, e], [u0, TOP_A, vN], [u1, TOP_A, vN]));
    rq(-38.9, east); rq(-52.3, -42.7);
    K.use('stone');
    // Grande Travée (the old street passage): taller pointed window in a plain wall
    on(K, d, vA);
    const gt = { a: A(d, S ? -46.4 : -47.2), b: S ? 527.6 : 528.2, w: 1.7, hs: 531.3, k: 0.95, seg: SEG(K) }, sg2 = [[0.5, 0], [0.25, 0.3], [0, 0.6]];
    const [g0, g1] = span(d, -53.2, -42.7);
    K.color(C.old); K.wall(g0, g1, B0, EAVE_A, [hole(gt, sg2)]); recess(K, gt, sg2, { depth: 0.9 });
    if (K.near) { K.color(C.cap); K.mould(g0, g1, 527.2, STRING, false); K.mould(g0, g1, G + 0.5, PLINTH, false); }
    K.color(C.string); K.mould(g0, g1, 535.1, CORNICE, false);
  }
  gableRoof(K, -53.1, -5.8, -NAVE.N - 0.42, NAVE.S + 0.42, EAVE_N, -0.05, RIDGE, C.tileNave);
  if (K.near) { // roof vents: three staggered rows of small hoods
    K.use('tiles');
    for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
      const u = -48 + i * 4.7 + (r % 2) * 2.3, f = 0.16 + r * 0.27, v = s * (7.07 - f * 7.05), y = EAVE_N + f * (RIDGE - EAVE_N);
      K.face(u, v, 0, s); K.color(C.dark); K.tri(-0.2, y + 0.02, 0.06, 0.2, y + 0.02, 0.06, 0, y + 0.24, 0.05);
      K.color(C.tileNave, 0.9); K.tri(0.24, y, 0.1, 0, y + 0.5, -0.24, 0, y + 0.28, 0.1); K.tri(-0.24, y, 0.1, 0, y + 0.28, 0.1, 0, y + 0.5, -0.24);
    }
    K.use('stone');
  }
}

/** Stair turret of the Grande Travée: square shaft, open arcaded stage, bent stone spire with gablets. */
function turret(K, s) {
  const u0 = -42.72, u1 = -38.95, vi = s * 10.9, vo = s > 0 ? 14.78 : -14.95, um = (u0 + u1) / 2, vm = (vi + vo) / 2, G = s > 0 ? GS : GN;
  const sq = square(u0, u1, Math.min(vi, vo), Math.max(vi, vo));
  K.color(C.brown); K.prism(sq, B0, 539.7);
  K.color(C.stone); K.prism(square(u0 + 0.35, u1 - 0.35, Math.min(vm, s * 6.6), Math.max(vm, s * 6.6)), 535, 543.4, true); // bridge to the nave
  if (K.near) { K.color(C.old); K.ringMould(sq, [[0.2, B0], [0.2, G + 0.9], [0, G + 1.15]]); }
  K.color(C.cap); K.ringMould(sq, [[0, 539.3], [0.22, 539.6], [0.26, 539.85], [-0.4, 540.05]]);
  for (const d of [s > 0 ? 'S' : 'N', 'W']) {
    on(K, d, d === 'W' ? u0 : vo);
    const m = A(d, d === 'W' ? vm : um);
    for (const y of [528.6, 532.2, 536.0]) { // small deep stair windows
      const h = { a: m + (y === 536 ? 0.5 : 0), b: y, w: 0.42, hs: y + 1.0, k: 0.5, seg: SEG(K, 3), g: 0 };
      K.use('glass'); K.color(C.glass); K.pane(h, 0.03); K.use('stone'); K.color(C.string); K.archMould(h, 0, 0.16, 0, 0.1, { jamb: true });
    }
  }
  const o = 0.28; // arcaded lantern
  const S0 = square(um - 1.9 + o, um + 1.9 - o, vm - 1.9 + o, vm + 1.9 - o);
  if (!K.near) { K.color(C.carvedD, 0.8); K.prism(S0, 539.9, 543.2); }
  else K.color(C.stone, 0.8), K.prism(square(um - 0.95, um + 0.95, vm - 0.95, vm + 0.95), 539.9, 543);
  if (K.near) for (let i = 0; i < 4; i++) {
    const [p, q] = [S0[i], S0[(i + 1) % 4]], N = [q[1] - p[1], -(q[0] - p[0])], L = Math.hypot(...N);
    K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
    arcade(K, -L / 2 + 0.12, L / 2 - 0.12, 3, 540.0, 541.75, 543.1, { k: 0.75, c0: -0.3, r: 0.1, base: 0.18, wcol: 0.26, col: C.carvedD, back: false });
  }
  K.color(C.string); K.ringMould(S0, [[0, 542.95], [0.24, 543.15], [0.28, 543.35], [0, 543.45]]);
  // stone spire: square foot going over to an octagon
  const lvl = (y, r, cut) => { const c = r * cut; return [y, [[-r, -c], [-c, -r], [c, -r], [r, -c], [r, c], [c, r], [-c, r], [-r, c]].map(([u, v]) => [um + u, vm + v])]; };
  const L = [lvl(543.4, 1.86, 0.86), lvl(545.0, 1.55, 0.6), lvl(547.0, 0.95, 0.45), lvl(549.9, 0.16, 0.42)];
  K.color(C.repair, K.near ? 0.98 : 0.78);
  for (let i = 1; i < L.length; i++) for (let j = 0; j < 8; j++) { const k = (j + 1) % 8, [y0, P] = L[i - 1], [y1, Q] = L[i]; K.roof([P[k][0], y0, P[k][1]], [P[j][0], y0, P[j][1]], [Q[j][0], y1, Q[j][1]], [Q[k][0], y1, Q[k][1]]); }
  if (K.near) for (const [nu, nv] of Object.values(DIR)) { K.face(um + nu * 1.3, vm + nv * 1.3, nu, nv); K.color(C.stone, 0.9); K.gablet(-0.42, 0.42, 543.9, 0.95, -0.8, 0.42, 0.09); K.box(-0.42, 0.42, 543.3, 543.9, -0.5, 0.42); K.use('glass'); K.color(C.dark); K.pane({ a: 0, b: 543.5, w: 0.4, hs: 543.9, k: 0.7, seg: 2 }, 0.44); K.use('stone'); }
  K.face(um, vm, 0, 1); K.color(C.carvedD); K.fleuron(0, 0, 549.8, 1.5);
}

// ------------------------------------------------------------------------------------------------ west massif

function massif(K) {
  // north-west tower stump: rough old masonry, hipped roof, deep corner buttresses
  const N0 = -17.55, W0 = -65.35, E0 = -52.15;
  K.color(C.old);
  on(K, 'N', N0); const wn = { a: A('N', -58.6), b: 532.5, w: 1.5, hs: 536.0, k: 0.8, seg: SEG(K) }, sn = [[0.45, 0], [0, 0.4]];
  K.color(C.brown); K.wall(...span('N', W0, E0), B0, 546.2, [hole(wn, sn)]); recess(K, wn, sn, { depth: 0.8, colour: C.brown });
  on(K, 'W', W0); const ww = { ...wn, a: A('W', -11.6), b: 534.2, hs: 538.2, w: 1.1 };
  K.color(C.old); K.wall(...span('W', N0, -7.2), B0, 546.2, [hole(ww, sn)]); recess(K, ww, sn, { depth: 0.7, colour: C.old });
  on(K, 'E', E0); const we = { ...wn, a: A('E', -13.4), b: 532.0, hs: 535.6 };
  K.color(C.brown); K.wall(...span('E', N0, -6.5), B0, 546.2, [hole(we, sn)]); recess(K, we, sn, { depth: 0.8, colour: C.brown });
  const B = [[531.5, 4.2], [541.2, 3.75], [542.6, 3.3]];
  on(K, 'W', W0); buttress(K, A('W', -16.95), A('W', -15.3), B, { col: C.old, plinth: GN + 0.5 });
  on(K, 'N', N0); buttress(K, A('N', -63.55), A('N', -65.1), B.map(([y, c]) => [y, c - 0.5]), { col: C.brown, plinth: GN + 0.5 });
  buttress(K, A('N', -52.45), A('N', -54.3), [[532, 1.7], [543.4, 1.35]], { col: C.old, plinth: GN + 0.5 });
  on(K, 'E', E0); buttress(K, A('E', -14.95), A('E', -16.6), [[532, 2.05], [543.4, 1.6]], { col: C.old, plinth: GN + 0.5 });
  K.color(C.cap); K.ringMould(square(W0, E0, N0, -5), [[0, 545.8], [0.3, 546.05], [0.34, 546.25], [0, 546.3]]);
  // its roof: hipped to the north and west, running into the higher roof of the centre bay
  const o = 0.45, yE = 546.2, yR = 551.4, uR = -58.8, vR = -11.4;
  K.use('tiles'); K.color(C.tileDark, 1.1);
  K.roof([E0 + o, yE, N0 - o], [W0 - o, yE, N0 - o], [uR, yR, vR]);
  K.roof([W0 - o, yE, N0 - o], [W0 - o, yE, -5.5], [uR, yR, -5.5], [uR, yR, vR]);
  K.roof([E0 + o, yE, -5.5], [E0 + o, yE, N0 - o], [uR, yR, vR], [uR, yR, -5.5]);
  // centre bay: high saddle roof, hipped to the west
  const yC = 550.3, yT = 554.1, x0 = -67.3, x1 = -51.6, vN = -7.7, vS = 4.6;
  K.color(C.tileDark, 1.2);
  K.roof([x0, yC, vS], [x1, yC, vS], [x1, yT, -0.7], [-63.8, yT, -0.7]);
  K.roof([x1, yC, vN], [x0, yC, vN], [-63.8, yT, -0.7], [x1, yT, -0.7]);
  K.roof([x0, yC, vN], [x0, yC, vS], [-63.8, yT, -0.7]);
  K.use('stone');
  K.color(C.brown); on(K, 'N', -7.3); K.wall(...span('N', -66.7, -51.9), 544, yC);
  on(K, 'E', -51.9); K.wall(...span('E', -7.3, 4.6), 545, [[A('E', 4.6), yC], [A('E', -0.7), yT], [A('E', -7.3), yC]]);
  K.color(C.cap); on(K, 'N', -7.3); K.mould(...span('N', -66.7, -51.9), yC - 0.15, CORNICE);
  westFront(K, yC);
}

const PU = -71.55;                       // front of the porch buttresses
export const PORTAL = { v: -0.05, half: 4.25, pier: 2.5, face: -66.7, front: PU };
/** Portail Montfalcon (1515–36): a deep pointed arch between two massive buttresses, bands of carved figures under
 *  canopies, the four-light flamboyant window over the doors, a carved frieze and a terrace on top. */
function westFront(K, yC) {
  const v0 = PORTAL.v, F = PORTAL.face, H = PORTAL.half;
  on(K, 'W', F);
  const up = { a: v0, b: 543.2, w: 2.6, hs: 546.2, k: 0.9, seg: SEG(K, 6) }, su = [[0.6, 0], [0.3, 0.3], [0, 0.55]];
  K.color(C.stone); K.wall(-7.4, 7.0, 541.0, yC, [hole(up, su)]); recess(K, up, su, { depth: 0.85 });
  tracery(K, up, -0.8, 2);
  K.color(C.string); K.mould(-7.4, 7.0, yC - 0.1, CORNICE);
  K.color(C.stone); K.box(-7.4, -H - PORTAL.pier + v0, B0, 541.2, -0.5, 0, 'f'); K.box(H + PORTAL.pier + v0, 7.0, B0, 541.2, -0.5, 0, 'f');
  // the step back to the north-west tower's wall, 1.35 m behind: open, it showed the square on the far side of the church
  K.box(-7.4, -7.0, B0, 544.05, -1.45, 0, 'lt');
  // the two buttresses
  const D = F - PU;
  for (const s of [-1, 1]) {
    const p = v0 + s * H, q = v0 + s * (H + PORTAL.pier), a0 = Math.min(p, q), a1 = Math.max(p, q);
    buttress(K, a0, a1, [[532.4, D], [541.6, D - 0.35], [547.4, D - 1.5]], { col: s < 0 ? C.old : C.stone, plinth: GW + 0.7 });
  }
  // the arch: frame wall between the buttresses, 1.1 m behind their fronts
  const f = D - 1.1, arch = { a: v0, b: GW + 0.1, w: 4.6, hs: 533.6, k: 0.86, seg: SEG(K, 9), g: 0 }, G = 1.62, top = 541.4;
  K.shift(0, f);
  K.color(C.carved); K.wall(v0 - H, v0 + H, GW, top, [{ ...arch, g: G }]);
  // splayed orders, alternating plain rolls and bands of figures under canopies
  const n = K.near ? 6 : 2, dp = 3.0;
  for (let i = 0; i < n; i++) {
    const g = G * (1 - i / n), g1 = G * (1 - (i + 1) / n), c = -(dp * i) / n, c1 = -(dp * (i + 1)) / n;
    K.color(i % 2 ? C.carvedD : C.carved, 0.97); K.reveal(arch, c1, c, { g, sill: false }); K.archBand(arch, g1, g, c1);
    if (!K.near) continue;
    K.color(C.carved);
    if (i % 2 === 0) { // roll moulding on shafts
      K.archMould(arch, g - 0.16, g - 0.02, c1, c1 + 0.12);
      for (const s of [-1, 1]) K.col(v0 + s * (2.3 + g - 0.09), c1 + 0.08, GW + 0.9, arch.hs, 0.07, { seg: 6 });
      carvedBand(K, arch, g1, g - 0.16, c1 + 0.012, i === 2 ? 1 : 0, { jamb: true, from: 527.2 });
    } else { // figures up the arch and on the jambs
      carvedBand(K, arch, g1, g, c1 + 0.012, 2);
      const P = archPts(arch.w, arch.k, 13, (g + g1) / 2 + 0.05);
      for (let j = 1; j < P.length - 1; j++) figure(K, v0 + P[j][0], arch.hs + P[j][1] - 0.22, c1 + 0.13, 0.5, j);
      for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
        const a = v0 + s * (2.3 + (g + g1) / 2 + 0.04), b = 528.0 + j * 2.75;
        K.color(C.carvedD); K.lathe(a, c1 + 0.16, [[0.06, b - 0.5], [0.24, b - 0.12], [0.24, b]], 6);
        statue(K, a, b, c1 + 0.17, 1.62, C.carved, C.carved, C.carved); canopy(K, a, b + 1.72, c1 + 0.17, 0.24, 0.75);
      }
    }
  }
  if (K.near) { // rope and leaf bands round the arch, panelled strips and the ogee's crockets beside it
    K.color(C.carved); carvedBand(K, arch, G + 0.2, G + 0.52, 0.012, 1);
    for (const s of [-1, 1]) { carvedPost(K, v0 + s * (H - 0.32), v0 + s * H, GW + 1.4, 539.8, 0.012, 2); carvedPost(K, v0 + s * (2.3 + G + 0.04), v0 + s * (H - 0.34), 535.2 - 8.0, 533.4, 0.012, 1); }
    carvedStrip(K, v0 - H, v0 + H, 540.18, 541.0, 0.012, 2);
  }
  if (K.near) { K.color(C.carved); K.archMould(arch, G, G + 0.2, 0, 0.16); K.color(C.carvedD); const P = archPts(arch.w, arch.k, 11, G + 0.26); for (let j = 1; j < P.length - 1; j++) figure(K, v0 + P[j][0], arch.hs + P[j][1] - 0.1, 0.12, 0.34, j); }
  // back wall: the great window over the doors
  K.shift(0, -dp);
  const y0 = GW + 0.25, win = { a: v0, b: 531.0, w: 4.6, hs: 533.6, k: 0.86, seg: arch.seg };
  K.use('glass'); K.color(C.glassB); K.pane(win, -0.25, 0); K.use('stone');
  K.color(C.carved); K.reveal(win, -0.25, 0, { sill: false }); if (K.near) K.archMould(win, -0.14, 0, -0.25, 0.02, { jamb: true });
  tracery(K, win, -0.2, 4);
  K.color(C.carved); K.box(v0 - 2.3, v0 + 2.3, 530.35, 531.0, -0.3, 0.12, 'frltb'); // transom gallery
  if (K.near) for (let i = 0; i < 12; i++) { K.color(C.carvedD); K.box(v0 - 2.2 + i * 0.4, v0 - 2.02 + i * 0.4, 530.45, 530.88, 0.12, 0.18, 'frlt'); }
  K.color(C.carvedD); K.quad(v0 - 2.7, B0, -0.1, v0 + 2.7, B0, -0.1, v0 + 2.7, 530.4, -0.1, v0 - 2.7, 530.4, -0.1);
  if (K.near) for (const s of [-1, 1]) { // twin oak doors under low arches, trumeau with the Virgin
    const h = { a: v0 + s * 1.08, b: y0, w: 1.6, hs: 529.2, k: 0.62, seg: 4 };
    K.use('paint'); K.color(C.door); K.pane(h, -0.06, 0); K.color(C.dark); for (let i = 1; i < 5; i++) K.box(h.a - 0.8 + i * 0.32 - 0.012, h.a - 0.8 + i * 0.32 + 0.012, y0, 529.3, -0.06, -0.04, 'f'); K.use('stone');
    K.color(C.carved); K.archMould(h, 0, 0.14, -0.1, 0.14, { jamb: true }); K.archMould(h, 0.14, 0.26, -0.1, 0.04, { jamb: true });
  }
  K.color(C.carved); K.box(v0 - 0.16, v0 + 0.16, y0, 527.4, -0.1, 0.36); statue(K, v0, 527.4, 0.24, 1.7, C.carved, C.carved, C.carved); canopy(K, v0, 529.2, 0.24, 0.24, 0.8);
  // paved floor, one step
  K.color(C.cap, 1.25); K.quad(v0 - 4.2, y0, 0, v0 - 4.2, y0, -0.1, v0 + 4.2, y0, -0.1, v0 + 4.2, y0, 0); K.box(v0 - 2.4, v0 + 2.4, B0, y0, 0, 0.8, 'ft');
  // the frieze of arms and figures, terrace
  K.shift(0, dp);
  K.color(C.carved); K.mould(v0 - H, v0 + H, 540.0, STRING, false); K.mould(v0 - H, v0 + H, 541.2, CORNICE, false);
  K.color(C.cap); K.quad(v0 - H, top, 0, v0 + H, top, 0, v0 + H, top + 0.3, -f, v0 - H, top + 0.3, -f);
}
/** Seated or standing little figure in a canopy, for archivolts and friezes. */
function figure(K, a, b, c, h, i) {
  K.color(i % 3 ? C.carved : C.carvedD, 0.94 + 0.1 * hash(i));
  K.lathe(a, c, [[h * 0.26, b], [h * 0.24, b + h * 0.4], [h * 0.12, b + h * 0.66], [h * 0.15, b + h * 0.82], [0, b + h]], 5, { rot: hash(i * 5) });
}
function canopy(K, a, b, c, r, h) {
  if (!K.near) return;
  K.color(C.carved); K.lathe(a, c, [[r * 0.8, b], [r, b + h * 0.12], [r, b + h * 0.35], [r * 0.45, b + h * 0.42], [r * 0.3, b + h * 0.7], [0, b + h]], 6, { flat: true });
}
/** Bar tracery: n lights with pointed heads, circles above. */
function tracery(K, h, c, n) {
  if (!K.near) return;
  const w = h.w / n, t = 0.055;
  K.color(C.carved);
  for (let i = 1; i < n; i++) K.box(h.a - h.w / 2 + w * i - t, h.a - h.w / 2 + w * i + t, h.b, h.hs + (i === n / 2 ? rise(h.w, h.k) * 0.55 : 0.1), c - 0.12, c + 0.06, 'frl');
  for (let i = 0; i < n; i++) K.archMould({ a: h.a - h.w / 2 + w * (i + 0.5), b: h.b, w: w - 0.1, hs: h.hs - 0.1, k: 0.85, seg: 4 }, 0, 0.08, c - 0.1, c + 0.06);
  const R = rise(h.w, h.k);
  const rings = n > 2 ? [[-w, 0.36 * R + 0.1, w * 0.42], [w, 0.36 * R + 0.1, w * 0.42], [0, 0.66 * R, w * 0.44], [-w * 0.5, 0.42 * R + 0.35, w * 0.22], [w * 0.5, 0.42 * R + 0.35, w * 0.22]] : [[0, 0.55 * R, w * 0.4]];
  for (const [x, y, r] of rings) { ringBar(K, h.a + x, h.hs + y, r, 0.07, c - 0.1, c + 0.06, 12); for (let q = 0; q < 3; q++) { const z = q * 2.094 + 0.52; ringBar(K, h.a + x + Math.cos(z) * r * 0.48, h.hs + y + Math.sin(z) * r * 0.48, r * 0.42, 0.04, c - 0.1, c + 0.03, 7, false); } }
}
/** Stone ring standing in front of glass: face plus inner and outer edge. */
function ringBar(K, a, b, r, t, c0, c1, seg, outer = true, from = 0, to = 2 * Math.PI) {
  for (let i = 0; i < seg; i++) {
    const p = from + ((to - from) * i) / seg, q = from + ((to - from) * (i + 1)) / seg, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q), R = r + t;
    K.quad(a + r * cp, b + r * sp, c1, a + R * cp, b + R * sp, c1, a + R * cq, b + R * sq, c1, a + r * cq, b + r * sq, c1);
    K.quad(a + r * cq, b + r * sq, c1, a + r * cq, b + r * sq, c0, a + r * cp, b + r * sp, c0, a + r * cp, b + r * sp, c1);
    if (outer) K.quad(a + R * cp, b + R * sp, c1, a + R * cp, b + R * sp, c0, a + R * cq, b + R * sq, c0, a + R * cq, b + R * sq, c1);
  }
}

// ------------------------------------------------------------------------------------------------ belfry

const BF = { u0: -65.1, u1: -53.05, v0: 4.25, v1: 16.0 }; // body
/** The lower gallery behind the open arcades: outer faces (u, v), floor, half the length of an arcade (four openings between its columns). For Noélie's place (world/noelie/tower.js). */
export const GALLERY = { ...BF, floor: 556.22, half: (side) => (side === 'S' || side === 'N' ? BF.u1 - BF.u0 : BF.v1 - BF.v0) / 2 - 1.35 };
const TUR = [[-65.1, 5.1, 0], [-53.35, 5.0, 0], [-53.4, 15.4, 1], [-65.15, 15.1, 1]]; // corner turrets, 1 = diagonal pier

function belfry(K) {
  const { u0, u1, v0, v1 } = BF, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, sq = square(u0, u1, v0, v1);
  // shaft
  K.color(C.stone); K.prism(sq, B0, 555.9);
  K.color(C.cap); K.ringMould(sq, [[0, 555.45], [0.3, 555.75], [0.34, 556.0], [-0.6, 556.25]]);
  if (K.near) {
    K.color(C.string); K.ringMould(sq, [[0, 543.0], [0.14, 543.1], [0.14, 543.25], [0, 543.45]]);
    K.color(C.old); K.ringMould(sq, [[0.25, B0], [0.25, GW + 0.9], [0, GW + 1.2]]);
    for (const [d, p, y] of [['S', -56.4, 545.5], ['S', -57.2, 536.2], ['W', 10.2, 546.2], ['W', 10.2, 536.8]]) { // slits
      on(K, d, d === 'S' ? v1 : u0); const h = { a: A(d, p), b: y, w: 0.45, hs: y + 1.9, k: 0.5, seg: 3 };
      K.use('glass'); K.color(C.dark); K.pane(h, 0.03, 0); K.use('stone'); K.color(C.string); K.archMould(h, 0, 0.18, 0, 0.12, { jamb: true });
    }
  }
  // corner buttresses: [top, projection] of every step as in the laser scan; they carry the piers up to the gallery floor at 556 m
  on(K, 'S', v1);
  buttress(K, A('S', -65.5), A('S', -62.9), [[530.6, 5.0], [548.4, 4.7], [554.8, 4.2], [556.2, 2.8]], { plinth: GW + 0.8, end: 0.3 });
  buttress(K, A('S', -55.0), A('S', -52.5), [[555.3, 2.8], [556.2, 2.0]], { plinth: GS + 1.0, end: 0.3 });
  on(K, 'W', u0);
  buttress(K, A('W', 14.1), A('W', 16.75), [[530.6, 5.6], [548.3, 5.2], [554.8, 4.7], [556.2, 3.0]], { plinth: GW + 0.8, end: 0.3 });
  buttress(K, A('W', 4.4), A('W', 6.75), [[550.8, 4.9], [557.0, 4.1], [558.4, 2.6]], { plinth: 0, end: 0.3 }); // behind the pier of the west portal
  on(K, 'E', u1); buttress(K, A('E', 16.4), A('E', 14.0), [[555.5, 2.9], [556.2, 2.4]], { plinth: GS + 1.0, end: 0.3 });
  // floors of the two galleries and the octagonal bell chamber, pierced on all sides so the sky shows through
  const Y = [[556.2, 560.85, 564.15], [564.3, 568.3, 571.05]], R = 4.75, ap = R / Math.cos(Math.PI / 8);
  const oct = (r) => Array.from({ length: 8 }, (_, i) => { const t = ((i + 0.5) / 8) * 2 * Math.PI; return [um + r * Math.cos(t), vm + r * Math.sin(t)]; });
  for (const [y0, , y1] of Y) {
    K.face(0, 0, 0, 1); K.color(C.cap, 1.2); K.quad(u0, y0 + 0.02, v1, u1, y0 + 0.02, v1, u1, y0 + 0.02, v0, u0, y0 + 0.02, v0);
    K.color(C.stone, 0.42); K.quad(u0, y1 - 0.25, v0, u1, y1 - 0.25, v0, u1, y1 - 0.25, v1, u0, y1 - 0.25, v1);
  }
  for (let f = 0; f < 2; f++) {
    const [y0, , y1] = Y[f], P = oct(ap), Q = oct(ap - 1.0);
    for (let i = 0; i < 8; i++) {
      const p = P[i], q = P[(i + 1) % 8], N = [q[1] - p[1], -(q[0] - p[0])], L = Math.hypot(...N);
      const h = { a: 0, b: y0 + (f ? 0.9 : 0.6), w: 1.45, hs: y0 + 3.7, k: 0.9, seg: SEG(K, 5), g: K.near ? 0.36 : 0 };
      K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
      K.color(C.old, K.near ? 0.55 : 0.42); K.wall(-L / 2, L / 2, y0, y1 - 0.2, [h]); // the gallery behind the arcade gets little sky
      if (K.near) { K.reveal(h, -0.4, 0); K.archBand(h, 0, 0.36, -0.4); K.reveal(h, -1.0, -0.4, { g: 0 }); K.color(C.string); for (const s of [-1, 1]) K.col(s * 0.9, -0.24, h.b, h.hs, 0.1, { seg: 6 }); } else K.reveal(h, -1.0, 0);
      if (!K.near) continue;
      const li = Math.hypot(Q[(i + 1) % 8][0] - Q[i][0], Q[(i + 1) % 8][1] - Q[i][1]);
      K.color(C.old, 0.32); K.wall(-li / 2, li / 2, y0, y1 - 0.2, [{ ...h, g: 0 }], -1.0, true);
    }
    if (K.near) { // oak bell frame and bells
      K.use('paint'); K.face(um, vm, 0, 1); K.color(C.louvre);
      for (const s of [-1, 1]) { K.box(s * 1.5 - 0.12, s * 1.5 + 0.12, y0, y0 + 4.2, -2.6, -2.36, 'frlk'); K.box(s * 1.5 - 0.12, s * 1.5 + 0.12, y0, y0 + 4.2, 2.36, 2.6, 'frlk'); K.box(s * 1.5 - 0.1, s * 1.5 + 0.1, y0 + 3.4, y0 + 3.65, -2.6, 2.6, 'rltb'); K.box(-2.6, 2.6, y0 + 3.0, y0 + 3.25, s * 1.5 - 0.1, s * 1.5 + 0.1, 'fktb'); }
      K.color(C.bronze); for (const [x, z, r] of [[-0.9, 0.7, 0.85], [1.0, -0.8, 0.65]]) K.lathe(x, z, [[r, y0 + 1.5], [r * 0.72, y0 + 1.9], [r * 0.55, y0 + 2.6], [r * 0.4, y0 + 2.95], [0, y0 + 3.05]], 9);
      K.use('stone');
    }
  }
  // the outer arcades: four open pointed arches on slender columns between the corner turrets
  for (let i = 0; i < 4; i++) {
    const p = sq[i], q = sq[(i + 1) % 4], N = [q[1] - p[1], -(q[0] - p[0])], L = Math.hypot(...N);
    for (const [y0, cap, y1] of Y) {
      K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
      const e = L / 2 - 1.35;
      arcade(K, -e, e, 4, y0, cap, y1, { k: 0.78, c0: -0.62, r: 0.17, base: 1.05, wcol: 0.42, seg: 5, hood: true });
      K.color(C.stone); K.wall(-L / 2, -e, y0, y1, [], 0); K.wall(e, L / 2, y0, y1, [], 0);
      if (K.near) { K.color(C.lead); K.box(-e, e, y0 + 1.0, y0 + 1.04, -0.36, -0.32, 'ftkb'); for (let j = 1; j < 12; j++) K.box(-e + (2 * e * j) / 12 - 0.012, -e + (2 * e * j) / 12 + 0.012, y0, y0 + 1.0, -0.35, -0.33, 'fk'); }
    }
    // pierced balustrade of quatrefoils
    K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
    const e = L / 2 - 1.3, n = 13, w = (2 * e) / n;
    K.color(C.string); K.box(-e, e, 571.2, 571.36, -0.3, 0, 'fkt'); K.box(-e, e, 572.12, 572.34, -0.34, 0.04, 'fktb');
    if (K.near) for (let j = 0; j < n; j++) { const x = -e + w * (j + 0.5); ringBar(K, x, 571.74, w * 0.36, 0.1, -0.24, -0.04, 7, false); K.box(x + w / 2 - 0.05, x + w / 2 + 0.05, 571.36, 572.12, -0.22, -0.06, 'fk'); } else for (let j = 0; j <= n; j += 2) K.box(-e + w * j - 0.14, -e + w * j + 0.14, 571.36, 572.12, -0.2, -0.05, 'fk');
  }
  // corner turrets: round with stair slits to the north, open diagonal piers to the south; octagonal pinnacles above
  for (const [tu, tv, diag] of TUR) {
    const du = Math.sign(tu - um), dv = Math.sign(tv - vm);
    K.face(tu, tv, du, dv);
    if (!diag) {
      K.color(C.stone, 1.02); K.lathe(0, 0, [[1.55, 548], [1.55, 571.1]], K.near ? 16 : 8);
      if (K.near) { K.use('glass'); K.color(C.dark); for (const [y0] of Y) for (let j = 0; j < 7; j++) for (const y of [y0 + 1.4, y0 + 4.6]) { const t = (j / 10 - 0.05) * 2 * Math.PI * 0.8, r = 1.565, w = 0.075, c = Math.cos(t), s = Math.sin(t); K.quad(r * c + w * s, y, r * s - w * c, r * c + w * s, y + (y > y0 + 4 ? 1.4 : 2.2), r * s - w * c, r * c - w * s, y + (y > y0 + 4 ? 1.4 : 2.2), r * s + w * c, r * c - w * s, y, r * s + w * c); } K.use('stone'); }
    } else {
      // square pier set diagonally: solid shaft on the buttresses, open stages with corner columns above
      const w = 1.5, S0 = [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, c]) => [tu + (a * dv + c * du) * Math.SQRT1_2, tv + (-a * du + c * dv) * Math.SQRT1_2]);
      K.color(C.stone); K.prism(S0, 549.5, 556.1);
      for (const [y0, cap, y1] of Y) for (let j = 0; j < 4; j++) {
        const p = S0[j], q = S0[(j + 1) % 4], N = [q[1] - p[1], -(q[0] - p[0])], L = Math.hypot(...N), h = { a: 0, b: y0 + 0.25, w: 1.35, hs: cap, k: 0.8, seg: SEG(K, 5), g: 0.12 };
        K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
        K.color(C.stone, 1.02); K.wall(-L / 2, L / 2, y0, y1, [h]); K.reveal(h, -0.45, 0);
        if (K.near) { K.color(C.string); for (const s of [-1, 1]) K.col(s * 0.72, -0.14, h.b, cap, 0.09, { seg: 6 }); K.archMould(h, 0.12, 0.26, 0, 0.09); }
      }
      K.color(C.cap); K.ringMould(S0, [[0, 563.9], [0.26, 564.15], [0.3, 564.4], [0, 564.5]]); K.ringMould(S0, [[0, 570.8], [0.26, 571.05], [0.3, 571.3], [0, 571.45]]);
      K.prism(S0, 571.2, 571.44, true); K.face(tu, tv, du, dv);
    }
    if (!diag) { K.color(C.cap); for (const y of [564.1, 571.0]) K.lathe(0, 0, [[1.55, y - 0.25], [1.82, y], [1.86, y + 0.25], [1.5, y + 0.36]], K.near ? 16 : 8); K.lathe(0, 0, [[1.5, 571.36], [0, 571.4]], 8); }
    pinnacle(K);
  }
  K.color(C.cap); K.ringMould(sq, [[0, 563.9], [0.26, 564.15], [0.3, 564.4], [0, 564.5]]); K.ringMould(sq, [[0, 570.8], [0.28, 571.05], [0.32, 571.3], [0, 571.4]]);
  // spire: red tiles with pale hips, bent at the foot, lead onion, needle and vane
  K.face(um, vm, 0, 1);
  K.color(C.stone); K.lathe(0, 0, [[ap - 0.3, 571.3], [ap - 0.3, 572.75]], 8, { flat: true, rot: 1 / 16 });
  const sp = [[ap + 0.35, 572.7], [ap - 1.7, 574.9], [0.42, 584.0]];
  spireSkin(K, sp, C.tileBelfry, 1 / 16);
  K.color(C.lead); K.lathe(0, 0, K.near ? [[0.5, 583.7], [0.5, 584.2], [0.85, 584.5], [0.9, 584.95], [0.5, 585.3], [0.55, 585.5], [1.15, 586.0], [1.2, 586.6], [0.75, 587.3], [0.3, 587.7], [0.24, 588.6], [0.12, 590.0], [0.34, 590.2], [0.34, 590.4], [0.06, 590.6], [0.03, 594.2]] : [[0.5, 583.7], [0.9, 584.8], [0.5, 585.4], [1.2, 586.4], [0.28, 587.7], [0.05, 594]], K.near ? 10 : 6);
}
/** Tiled octagonal spire with raised lead hips. */
function spireSkin(K, prof, col, rot) {
  K.use('tiles'); K.color(col); K.lathe(0, 0, prof, 8, { flat: true, rot }); K.use('stone');
  if (!K.near && prof.length < 5) return;
  K.color(C.rib);
  for (let i = 0; i < 8; i++) {
    const t = (i / 8 + rot) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), w = K.near ? 0.09 : 0.13, o = 0.07;
    for (let j = 1; j < prof.length; j++) { const [r0, y0] = prof[j - 1], [r1, y1] = prof[j]; const q = (r, y, k) => [r * c - k * s, y, r * s + k * c]; K.quad(...q(r0 + o, y0, w), ...q(r0 + o, y0, -w), ...q(r1 + o, y1, -w * 0.8), ...q(r1 + o, y1, w * 0.8)); }
  }
}
/** Octagonal corner pinnacle of the belfry: colonnettes, a crown of gablets with finials, tall crocketed spirelet. */
function pinnacle(K) {
  const y = 571.4;
  if (!K.near) { K.color(C.carvedD, 0.8); K.lathe(0, 0, [[1.12, y], [1.12, y + 4.6], [0.98, y + 4.7], [0.12, y + 10.2], [0, y + 11.1]], 6, { flat: true }); return; }
  K.color(C.carvedD); K.lathe(0, 0, [[1.35, y], [1.35, y + 0.3], [1.0, y + 0.45], [1.0, y + 4.3]], 8, { flat: true, rot: 1 / 16 });
  const F = [K.fu, K.fv, K.nu, K.nv];
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), nu = c * F[3] + s * F[2], nv = -c * F[2] + s * F[3];
    K.face(F[0] + nu * 0.93, F[1] + nv * 0.93, nu, nv);
    K.use('glass'); K.color(C.dark); K.pane({ a: 0, b: y + 1.1, w: 0.22, hs: y + 2.8, k: 0.8, seg: 2 }, 0.02, 0); K.use('stone');
    K.color(C.carved); K.gablet(-0.4, 0.4, y + 3.55, 1.0, -0.2, 0.24, 0.05); K.box(-0.4, 0.4, y + 3.3, y + 3.55, -0.1, 0.2, 'frlb');
    K.col(0.42, 0.12, y + 0.4, y + 3.35, 0.07, { seg: 5 }); K.fleuron(0.42, 0.1, y + 3.9, 1.2);
  }
  K.face(...F); K.color(C.carvedD, 0.95); K.lathe(0, 0, [[0.98, y + 4.2], [0.14, y + 9.9]], 8, { flat: true, rot: 1 / 16 });
  K.color(C.carved); K.lathe(0, 0, [[0.14, y + 9.7], [0.3, y + 9.85], [0.12, y + 10.0]], 6); K.fleuron(0, 0, y + 9.9, 1.4);
}

// ------------------------------------------------------------------------------------------------ lantern tower

function lantern(K) {
  const w = 6.5, sq = square(-w, w, -w, w), st = [[0.85, 0], [0.55, 0.22], [0.27, 0.45], [0, 0.65]];
  for (const d of ['S', 'N', 'E', 'W']) {
    on(K, d, d === 'S' || d === 'E' ? w : -w);
    const hs = [-2.75, 2.75].map((a) => ({ a, b: 551.6, w: 1.6, hs: 554.7, k: 0.72, seg: SEG(K, 6) }));
    K.color(C.stone, 1.04); K.wall(-w, w, 544, 558.2, hs.map((h) => hole(h, st)));
    for (const h of hs) recess(K, h, st, { depth: 0.85 });
    corbels(K, -w + 1.6, w - 1.6, 557.5, 0, 0.55);
    if (K.near) { K.color(C.string); K.mould(-0.9, 0.9, 554.7, STRING, false); K.mould(-w, w, 551.2, STRING, false); }
  }
  K.color(C.string); K.ringMould(sq, [[0, 557.75], [0.3, 557.95], [0.36, 558.25], [-1.6, 558.4]]);
  // corner turrets and their lead-ribbed cones
  for (const [su, sv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    K.face(su * 5.92, sv * 5.92, su, sv);
    K.color(C.stone, 1.02); K.lathe(0, 0, [[1.38, 546], [1.38, 558.2]], 8, { flat: true, rot: 1 / 16 });
    K.color(C.string); K.lathe(0, 0, [[1.38, 557.75], [1.68, 557.95], [1.74, 558.25], [1.3, 558.4]], 8, { flat: true, rot: 1 / 16 });
    if (K.near) {
      K.color(C.stone, 0.75); K.lathe(0, 0, [[0.8, 558.3], [0.8, 562.2]], 8, { flat: true });
      const F = [K.fu, K.fv, K.nu, K.nv];
      for (let i = 0; i < 8; i++) { const t = ((i + 0.5) / 8) * 2 * Math.PI, nu = Math.cos(t) * F[3] + Math.sin(t) * F[2], nv = -Math.cos(t) * F[2] + Math.sin(t) * F[3]; K.face(F[0] + nu * 1.24, F[1] + nv * 1.24, nu, nv); arcade(K, -0.51, 0.51, 1, 558.4, 561.0, 562.1, { k: 0.8, c0: -0.26, r: 0.085, base: 0.2, wcol: 0.24, ends: 1, seg: 3, col: C.carved, back: false }); }
      K.face(...F);
    } else { K.color(C.carvedD); K.lathe(0, 0, [[1.2, 558.3], [1.2, 562.1]], 8, { flat: true, rot: 1 / 16 }); }
    K.color(C.string); K.lathe(0, 0, [[1.3, 561.95], [1.6, 562.15], [1.62, 562.4]], 8, { flat: true, rot: 1 / 16 });
    spireSkin(K, [[1.62, 562.35], [1.12, 563.6], [0.08, 569.4]], C.spire, 1 / 16);
    K.color(C.lead); K.lathe(0, 0, [[0.1, 569.2], [0.2, 569.6], [0.05, 569.9], [0, 570.9]], 5);
  }
  // open gallery round the foot of the spire; a tall gabled arch in the middle of each side
  for (const d of ['S', 'N', 'E', 'W']) {
    on(K, d, (d === 'S' || d === 'E' ? 1 : -1) * (w - 0.15));
    for (const s of [-1, 1]) { // three arches on each side of the gable
      const [a0, a1] = s < 0 ? [-4.75, -2.05] : [2.05, 4.75];
      arcade(K, a0, a1, 3, 558.4, 560.95, 562.2, { k: 0.78, c0: -0.42, r: 0.11, base: 0.25, wcol: 0.28, col: C.carved });
      K.color(C.string); K.mould(a0, a1, 562.2, [[0, -0.1], [0.16, 0], [0.18, 0.16], [-0.42, 0.2]]);
      if (K.near) { const x = s * 3.4; K.color(C.carved); K.box(x - 0.14, x + 0.14, 562.35, 563.2, -0.3, -0.02, 'frlk'); K.fleuron(x, -0.16, 563.1, 1.0); }
    }
    const h = [{ a: -1.42, b: 558.4, w: 0.72, hs: 561.6, k: 0.85, seg: SEG(K, 4), g: 0 }, { a: 0, b: 558.4, w: 1.25, hs: 562.3, k: 0.85, seg: SEG(K, 5), g: 0 }, { a: 1.42, b: 558.4, w: 0.72, hs: 561.6, k: 0.85, seg: SEG(K, 4), g: 0 }];
    const top = [[-2.2, 562.0], [0, 566.2], [2.2, 562.0]];
    K.color(C.carved); K.wall(-2.2, 2.2, 558.4, top, h, 0.12); if (K.near) K.wall(-2.2, 2.2, 558.4, top, h, -0.42, true);
    for (const q of h) K.reveal(q, -0.42, 0.12, { sill: false });
    if (K.near) {
      for (const q of h) { K.color(C.string); K.archMould(q, 0.02, 0.13, 0.12, 0.2); for (const s of [-1, 1]) K.col(q.a + s * (q.w / 2 + 0.06), 0.2, 558.4, q.hs, 0.07, { seg: 6 }); }
      for (let q = 0; q < 3; q++) { const t = Math.PI / 2 + q * 2.094; K.use('glass'); K.color(C.dark); disc(K, Math.cos(t) * 0.2, 564.55 + Math.sin(t) * 0.2, 0.2, 0.135, 7); K.use('stone'); K.color(C.carved); ringBar(K, Math.cos(t) * 0.2, 564.55 + Math.sin(t) * 0.2, 0.2, 0.06, 0.12, 0.19, 8); }
    }
    K.color(C.string); // rakes with their leafy finial
    for (const s of [-1, 1]) { const p = (x, y, c) => [s * x, y, c], q = [p(2.42, 561.75, 0.24), p(2.42, 561.75, -0.5), p(0, 566.5, -0.5), p(0, 566.5, 0.24)]; if (s < 0) q.reverse(); K.quad(...q[0], ...q[1], ...q[2], ...q[3]); const e = [p(2.42, 561.55, 0.24), p(2.42, 561.75, 0.24), p(0, 566.5, 0.24), p(0, 566.25, 0.24)]; if (s < 0) e.reverse(); K.quad(...e[0], ...e[1], ...e[2], ...e[3]); }
    if (K.near) for (const s of [-1, 1]) for (let i = 1; i < 5; i++) { K.color(C.carvedD); const x = s * 2.42 * (1 - i / 5), y = 561.75 + 4.75 * (i / 5); K.box(x - 0.09, x + 0.09, y, y + 0.24, 0.0, 0.2, 'frltk'); }
    K.color(C.carved); K.fleuron(0, -0.12, 566.4, 1.3);
    // little saddle roof from the gable back to the spire
    K.use('tiles'); K.color(C.spire, 0.95);
    K.quad(2.2, 562.0, -0.4, 2.2, 562.0, -2.9, 0, 565.9, -2.9, 0, 566.2, -0.4); K.quad(-2.2, 562.0, -2.9, -2.2, 562.0, -0.4, 0, 566.2, -0.4, 0, 565.9, -2.9);
    K.use('stone');
  }
  K.color(C.stone, 0.62); K.face(0, 0, 0, 1); K.lathe(0, 0, [[5.35, 558.3], [5.35, 562.2]], 8, { flat: true, rot: 1 / 16 }); // drum behind the arcade
  // the great spire (Viollet-le-Duc, 1874–76): bent foot, eight lead hips, ball and weathercock at 79.6 m
  spireSkin(K, [[5.95, 562.1], [4.85, 563.9], [3.42, 569.5], [2.62, 574.3], [1.92, 579.6], [1.27, 584.8], [0.56, 591.2], [0.17, 597.2]], C.spire, 0);
  K.color(C.lead); K.lathe(0, 0, [[0.24, 596.4], [0.2, 598.2], [0.42, 598.5], [0.2, 598.8], [0.05, 599.0], [0.03, 604.4]], K.near ? 8 : 4);
  if (K.near) { K.color(C.gold); K.box(-0.55, 0.45, 600.3, 600.75, -0.03, 0.03, 'frltbk'); K.box(-0.75, -0.45, 600.5, 601.15, -0.03, 0.03, 'frltbk'); K.box(0.3, 0.75, 600.5, 601.2, -0.03, 0.03, 'frltbk'); }
}
function disc(K, a, b, r, c, seg) { for (let i = 0; i < seg; i++) { const p = (i / seg) * 2 * Math.PI, q = ((i + 1) / seg) * 2 * Math.PI; K.tri(a, b, c, a + r * Math.cos(p), b + r * Math.sin(p), c, a + r * Math.cos(q), b + r * Math.sin(q), c); } }

// ------------------------------------------------------------------------------------------------ transepts

function transeptSouth(K) {
  const vF = 17.2, uW = -5.72, uE = 4.88, um = (uW + uE) / 2;
  // west wall above the aisle roof and beside it
  on(K, 'W', uW); const w1 = { a: 14.6, b: 539.6, w: 1.1, hs: 542.6, k: 0.6, seg: SEG(K) }, s1 = [[0.55, 0], [0.28, 0.25], [0, 0.5]], w0 = { ...w1, b: 529.2, hs: 532.4 };
  K.color(C.stone); K.wall(11.8, vF, B0, 535.4, [hole(w0, s1)]); K.wall(6.6, vF, 535.4, 546.4, [hole(w1, s1)]);
  for (const h of [w0, w1]) recess(K, h, s1, { depth: 0.8 });
  if (K.near) { K.color(C.string); K.mould(11.9, vF, 535.4, STRING, false); }
  K.color(C.string); K.mould(6.6, vF, 546.2, CORNICE);
  on(K, 'E', uE); K.color(C.stone); K.wall(-vF, -6.6, 535, 549);
  // the rose front
  on(K, 'S', vF);
  const ry = 540.25, R = 4.0, F = 0.62, tri = [-3.1, 0, 3.1].map((x) => ({ a: um + x, b: 530.0, w: 1.55, hs: 532.95, k: 0.52, seg: SEG(K, 6) })), st = [[0.72, 0], [0.48, 0.24], [0.24, 0.48], [0, 0.72]];
  K.color(C.stone); K.wall(uW, uE, B0, 535.4, tri.map((h) => hole(h, st)));
  for (const h of tri) recess(K, h, st, { depth: 0.95, glass: C.glassB });
  if (K.near) { K.color(C.string); K.mould(uW, uE, 529.6, STRING, false); K.color(C.repair); K.mould(uW, uE, GS + 0.5, [[0.42, -3], [0.42, -0.1], [0.2, 0.1], [0.2, 0.9], [0, 1.1]], false); }
  // wall round the circular opening
  const n = K.near ? 40 : 16, Ro = R + F;
  K.color(C.stone, 1.03);
  const edge = (t) => { const c = Math.cos(t), s = Math.sin(t), kx = (c > 0 ? uE - um : um - uW) / Math.abs(c || 1e-9), ky = (s > 0 ? 545.35 - ry : ry - 535.4) / Math.abs(s || 1e-9), k = Math.min(kx, ky); return [um + c * k, ry + s * k]; };
  const cor = [Math.atan2(545.35 - ry, uE - um), Math.PI - Math.atan2(545.35 - ry, um - uW), Math.PI + Math.atan2(ry - 535.4, um - uW), 2 * Math.PI - Math.atan2(ry - 535.4, uE - um)];
  const ts = [...Array.from({ length: n }, (_, i) => (i / n) * 2 * Math.PI), ...cor].sort((p, q) => p - q); ts.push(ts[0] + 2 * Math.PI);
  for (let i = 0; i + 1 < ts.length; i++) { const p = edge(ts[i]), q = edge(ts[i + 1]), c0 = Math.cos(ts[i]) * Ro, s0 = Math.sin(ts[i]) * Ro, c1 = Math.cos(ts[i + 1]) * Ro, s1b = Math.sin(ts[i + 1]) * Ro; K.quad(um + c0, ry + s0, 0, p[0], p[1], 0, q[0], q[1], 0, um + c1, ry + s1b, 0); }
  rose(K, um, ry, R, F, n);
  // gallery of round arches over the rose, gable with its stepped niche
  K.color(C.string); K.mould(uW, uE, 545.3, STRING);
  K.color(C.stone, 0.7); K.quad(uW, 545.3, -0.55, uE, 545.3, -0.55, uE, 547.9, -0.55, uW, 547.9, -0.55); K.color(C.cap); K.quad(uW, 545.45, 0, uE, 545.45, 0, uE, 545.45, -0.55, uW, 545.45, -0.55);
  arcade(K, uW + 0.25, uE - 0.25, 9, 545.45, 546.95, 547.9, { k: 0.5, c0: -0.4, r: 0.1, base: 0.15, wcol: 0.27, back: false, col: C.stone });
  K.color(C.string); K.mould(uW, uE, 548.0, CORNICE, false);
  const gb = [[uW, 548.1], [uW + 0.8, 548.1], [um, 554.4], [uE - 0.0, 548.4]], nh = [-1.15, 0, 1.15].map((x) => ({ a: um + x, b: 548.7, w: x ? 0.62 : 0.95, hs: x ? 549.7 : 550.8, k: 0.75, seg: SEG(K, 4), g: 0 }));
  K.color(C.stone, 1.04); K.wall(uW, uE, 548.1, gb, nh);
  for (const h of nh) { K.color(C.stone, 0.9); K.reveal(h, -0.5, 0); K.color(C.dark, 1.6); K.pane(h, -0.5, 0); if (K.near) { K.color(C.string); K.archMould(h, 0, 0.13, 0, 0.09); } }
  K.color(C.cap); for (const [x0, y0, x1, y1] of [[um, 554.4, uW + 0.55, 547.9], [uE + 0.1, 548.2, um, 554.4]]) { K.quad(x0, y0 + 0.24, 0.16, x0, y0 + 0.24, -0.45, x1, y1 + 0.24, -0.45, x1, y1 + 0.24, 0.16); K.quad(x1, y1, 0.16, x0, y0, 0.16, x0, y0 + 0.24, 0.16, x1, y1 + 0.24, 0.16); }
  K.color(C.carvedD); K.fleuron(um, -0.15, 554.5, 1.7);
  // south-west corner buttresses with their pinnacle
  buttress(K, uW - 0.35, uW + 1.0, [[531.0, 2.1], [538.0, 1.7], [545.0, 1.25], [548.6, 0.8]], { gable: 1.5, plinth: GS + 0.7 });
  K.color(C.carved); K.fleuron(uW + 0.32, 0.45, 550.1, 1.0);
  on(K, 'W', uW); buttress(K, vF - 1.35, vF + 0.1, [[531.0, 2.0], [538.0, 1.6], [546.0, 1.1]], { gable: 1.5, plinth: GS + 0.7 });
  // roof
  K.use('tiles'); K.color(C.tileOld, 1.05);
  K.roof([uW - 0.45, 546.35, 6], [uW - 0.45, 546.35, vF - 0.2], [um, 553.3, vF - 0.2], [um, 553.3, 6]); K.roof([uE + 0.4, 547.0, vF - 0.2], [uE + 0.4, 547.0, 6], [um, 553.3, 6], [um, 553.3, vF - 0.2]);
  K.use('stone');
}

/** The great south rose (c. 1210): a square set in a circle, four half-circles on its sides, everything filled with
 *  round medallions; here as stone rings and bars standing 0.35 m in front of the stained glass. */
function rose(K, um, y, R, F, n) {
  const P = (r, i) => { const t = (i / n) * 2 * Math.PI; return [um + r * Math.cos(t), y + r * Math.sin(t)]; };
  const steps = K.near ? [[R + F, 0], [R + F * 0.66, -0.3], [R + F * 0.33, -0.58], [R, -0.85]] : [[R + F, 0], [R, -0.8]];
  for (let s = 1; s < steps.length; s++) for (let i = 0; i < n; i++) {
    const [r0, c0] = steps[s - 1], [r1, c1] = steps[s], p = P(r0, i), q = P(r0, i + 1), a = P(r1, i), b = P(r1, i + 1);
    K.color(C.stone, 1.0); K.quad(q[0], q[1], c0, q[0], q[1], c1, p[0], p[1], c1, p[0], p[1], c0);
    K.color(s % 2 ? C.string : C.stone); K.quad(a[0], a[1], c1, p[0], p[1], c1, q[0], q[1], c1, b[0], b[1], c1);
  }
  if (K.near) { K.color(C.string); ringBar(K, um, y, R + F, 0.2, 0, 0.16, n); K.color(C.carvedD); for (let i = 0; i < n; i++) { const p = P(R + F * 0.5, i + 0.5); K.box(p[0] - 0.07, p[0] + 0.07, p[1] - 0.07, p[1] + 0.07, -0.58, -0.5, 'f'); } }
  const g = -1.15, pal = ['#232c3f', '#33242a', '#232c3f', '#26302a', '#272c38', '#3a3022'], c1 = g + 0.4;
  K.use('glass');
  for (let i = 0; K.near && i < n; i++) { K.color(pal[Math.floor((i / n) * 24) % 6]); const p = P(R, i), q = P(R, i + 1); K.tri(um, y, g, p[0], p[1], g, q[0], q[1], g); }
  K.use('stone');
  // plate tracery, read off photographs: a square standing on its corner with five lights, a medallion on each of its
  // sides, four round medallions on the axes, the corners of the great square, eight trefoils in the rim
  const holes = [], add = (x, z, r0, k = 10, rot = 0, r = r0 * 1.05) => holes.push(Array.from({ length: k }, (_, i) => { const t = (i / k + rot) * 2 * Math.PI; return [um + (x + r * Math.cos(t)) * R, y + (z + r * Math.sin(t)) * R]; }));
  add(0, 0, 0.088);
  for (let q = 0; q < 4; q++) {
    const T = (t, d, o = 0) => { const a = (q / 4 + t) * 2 * Math.PI; return [Math.cos(a) * d - Math.sin(a) * o, Math.sin(a) * d + Math.cos(a) * o]; }, D = 0.35;
    add(...T(0, 0.19), 0.07); add(...T(0.125, 0.182), 0.038, 6);
    add(...T(0.125, D + 0.02), 0.078); add(...T(0.125, D + 0.17), 0.06, 8); add(...T(0.125, D, 0.158), 0.064, 9); add(...T(0.125, D, -0.158), 0.064, 9);
    if (K.near) for (const o of [-1, 1]) add(...T(0.125, D + 0.135, o * 0.125), 0.028, 4, q / 4 + 0.125);
    add(...T(0, 0.645), 0.074); for (let i = 0; i < 4; i++) { const e = (i / 4) * 2 * Math.PI, f = e + Math.PI / 4; add(...T(0, 0.645 + 0.143 * Math.cos(e), 0.143 * Math.sin(e)), 0.06, 9); if (K.near) add(...T(0, 0.645 + 0.158 * Math.cos(f), 0.158 * Math.sin(f)), 0.028, 4); }
    add(...T(0, 0.525, 0.525), 0.07); add(...T(0, 0.542, 0.352), 0.05, 8); add(...T(0, 0.352, 0.542), 0.05, 8);
    for (const e of [0.0625, -0.0625]) { // trefoils: three lobes on one outline
      const [x, z] = T(e, 0.825), a = (q / 4 + e) * 2 * Math.PI, h = [];
      if (!K.near) { add(x, z, 0.06, 4); continue; }
      for (let l = 0; l < 3; l++) { const t = a + (l / 3) * 2 * Math.PI; for (let i = -2; i <= 2; i++) { const w = t + i * 0.62; h.push([um + (x + Math.cos(t) * 0.042 + Math.cos(w) * 0.036) * R, y + (z + Math.sin(t) * 0.042 + Math.sin(w) * 0.036) * R]); } }
      holes.push(h);
    }
  }
  K.color(C.carved);
  if (!K.near) { // far: the plate with dark lights on it
    for (let i = 0; i < n; i++) { const p = P(R, i), q = P(R, i + 1); K.tri(um, y, c1, p[0], p[1], c1, q[0], q[1], c1); }
    K.color(C.glass); for (const h of holes) { const m = h.length / 4, a = (i) => h[Math.floor(i * m)]; K.quad(...a(0), c1 + 0.05, ...a(1), c1 + 0.05, ...a(2), c1 + 0.05, ...a(3), c1 + 0.05); }
    return;
  }
  const flat = [], starts = [], ring = Array.from({ length: n }, (_, i) => P(R, i));
  for (const r of [ring, ...holes]) { if (r !== ring) starts.push(flat.length / 2); for (const v of r) flat.push(v[0], v[1]); }
  const T = earcut(flat, starts, 2), at = (i) => [flat[2 * i], flat[2 * i + 1]];
  for (let i = 0; i < T.length; i += 3) { const a = at(T[i]); let b = at(T[i + 1]), d = at(T[i + 2]); if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0) [b, d] = [d, b]; K.tri(a[0], a[1], c1, b[0], b[1], c1, d[0], d[1], c1); }
  K.color(C.carvedD); for (const h of holes) for (let i = 0; i < h.length; i++) { const p = h[i], q = h[(i + 1) % h.length]; K.quad(q[0], q[1], c1, q[0], q[1], g, p[0], p[1], g, p[0], p[1], c1); }
  // raised mouldings of the medallions and squares
  K.color(C.string);
  const bar = (x0, z0, x1, z1, t) => { const l = Math.hypot(x1 - x0, z1 - z0), nx = (-(z1 - z0) / l) * t, ny = ((x1 - x0) / l) * t, a = [um + x0 * R - nx, y + z0 * R - ny], b = [um + x1 * R - nx, y + z1 * R - ny], d = [um + x1 * R + nx, y + z1 * R + ny], e = [um + x0 * R + nx, y + z0 * R + ny], c = c1 + 0.1; K.quad(...a, c, ...b, c, ...d, c, ...e, c); K.quad(...a, c1, ...b, c1, ...b, c, ...a, c); K.quad(...d, c1, ...e, c1, ...e, c, ...d, c); };
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * 2 * Math.PI, ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), W = (d, o) => [ca * d - sa * o, sa * d + ca * o], w = a + Math.PI / 4;
    bar(...W(0.375, 0), ...W(0, 0.375), 0.085);
    bar(...W(0.62, 0.235), ...W(0.62, 0.62), 0.07); bar(...W(0.62, 0.62), ...W(0.235, 0.62), 0.07);
    const [mx, mz] = W(0.645, 0); ringBar(K, um + mx * R, y + mz * R, 0.222 * R, 0.1, c1, c1 + 0.12, 18);
    ringBar(K, um + Math.cos(w) * 0.35 * R, y + Math.sin(w) * 0.35 * R, 0.245 * R, 0.1, c1, c1 + 0.12, 18, true, w - 1.94, w + 1.94);
  }
}

function transeptNorth(K) {
  const vF = -17.95, uW = -6.75, uE = 4.8, um = (uW + uE) / 2, st = [[0.5, 0], [0.25, 0.25], [0, 0.5]];
  on(K, 'W', uW); const a = { a: -14.7, b: 539.4, w: 1.1, hs: 541.8, k: 0.6, seg: SEG(K) }, b = { ...a, b: 529.6, hs: 532.6 };
  K.color(C.brown); K.wall(vF, -11.44, B0, 535.4, [hole(b, st)]); K.wall(vF, -6.75, 535.4, 544.3, [hole(a, st)]); for (const h of [a, b]) recess(K, h, st, { depth: 0.75, colour: C.brown });
  on(K, 'N', vF);
  const lo = [-3, 0, 3].map((x) => ({ a: A('N', um) + x, b: 529.4, w: 1.25, hs: 532.4, k: 0.6, seg: SEG(K) })), hi = [-1.7, 1.7].map((x) => ({ a: A('N', um) + x, b: 538.2, w: 1.3, hs: 540.9, k: 0.6, seg: SEG(K) }));
  const [x0, x1] = span('N', uW, uE);
  K.color(C.stone, 0.96); K.wall(x0, x1, B0, 536.2, lo.map((h) => hole(h, st))); K.wall(x0, x1, 536.2, 544.3, hi.map((h) => hole(h, st)));
  for (const h of [...lo, ...hi]) recess(K, h, st, { depth: 0.75 });
  if (K.near) { K.color(C.string); K.mould(x0, x1, 536.2, STRING); K.mould(x0, x1, 529.0, STRING); K.color(C.old); K.mould(x0, x1, GN + 0.6, PLINTH, false); }
  buttress(K, A('N', uW) - 1.3, A('N', uW) + 0.1, [[531.5, 1.9], [539, 1.5], [543.2, 1.0]], { gable: 1.4, plinth: GN + 0.6, col: C.brown });
  on(K, 'W', uW); buttress(K, vF - 0.1, vF + 1.3, [[531.5, 1.7], [539, 1.3], [543.2, 0.9]], { gable: 1.4, plinth: GN + 0.6, col: C.brown });
  K.color(C.cap); K.ringMould([[uE, -6], [uE, vF], [uW, vF], [uW, -6]].reverse(), [[0, 543.9], [0.3, 544.15], [0.34, 544.35], [0, 544.4]], false);
  on(K, 'E', uE); K.color(C.stone); K.wall(6.6, 17.95, 535, 549);
  // hipped roof and the small gabled stair turret on its west side
  const o = 0.5, e = 544.25, r = 553.2, vR = -12.2; K.use('tiles'); K.color(C.tileRed, 0.95);
  K.roof([uW - o, e, vF - o], [uW - o, e, -6], [um, r, -6], [um, r, vR]); K.roof([uE + o, e, -6], [uE + o, e, vF - o], [um, r, vR], [um, r, -6]); K.roof([uE + o, e, vF - o], [uW - o, e, vF - o], [um, r, vR]);
  K.use('stone'); K.face(um, vR, 0, 1); K.color(C.lead); K.lathe(0, 0, [[0.14, r - 0.3], [0.05, r + 0.5], [0, r + 2.2]], 5);
  on(K, 'W', uW); K.color(C.brown); K.box(-11.6, -9.4, 535, 545.6, -1.2, 0.5, 'frl'); K.color(C.stone); K.gablet(-11.6, -9.4, 545.6, 1.7, -3.4, 0.5, 0.14);
}

/** Square towers in the angles of the transepts and the choir (Tour Charlemagne to the south): stepped corner
 *  buttresses, a storey of open round arches, twin windows, red pyramid roof. */
function angleTower(K, s) {
  const u0 = 4.84, u1 = 12.82, vi = s > 0 ? 10.4 : -10.7, vo = s > 0 ? 18.3 : -18.68, G = s > 0 ? 524.6 : GN - 0.4, top = 549.5, col = s > 0 ? C.stone : C.green;
  const sq = square(u0, u1, Math.min(vi, vo), Math.max(vi, vo)), st = [[0.4, 0], [0.2, 0.25], [0, 0.45]];
  for (const d of [s > 0 ? 'S' : 'N', 'E', 'W', s > 0 ? 'N' : 'S']) {
    const uDir = d === 'E' || d === 'W';
    on(K, d, d === 'E' ? u1 : d === 'W' ? u0 : (d === 'S') === (s > 0) ? vo : vi);
    const [a0, a1] = uDir ? span(d, vi, vo) : span(d, u0, u1), m = (a0 + a1) / 2, inner = d === 'W' || (!uDir && (d === 'S') !== (s > 0));
    K.color(col);
    if (inner) { K.wall(a0, a1, d === 'W' ? B0 : 534, top); continue; }
    const w1 = [{ a: m, b: 530.2, w: 1.3, hs: 533.0, k: 0.6, seg: SEG(K) }], w2 = [-1.05, 1.05].map((x) => ({ a: m + x, b: 538.2, w: 1.15, hs: 540.5, k: 0.55, seg: SEG(K) }));
    K.wall(a0, a1, B0, 536.4, w1.map((h) => hole(h, st))); K.wall(a0, a1, 536.4, 543.4, w2.map((h) => hole(h, st)));
    for (const h of [...w1, ...w2]) recess(K, h, st, { depth: 0.75, colour: col, hood: h.w > 1.2 ? 0.13 : 0 });
    // belfry-like upper storey: open arcade with a passage behind it
    const e = 2.1; K.color(col); K.wall(a0, m - e, 543.4, top); K.wall(m + e, a1, 543.4, top); K.wall(m - e, m + e, 543.4, 544.3);
    arcade(K, m - e, m + e, 3, 544.3, 546.5, top, { k: 0.52, c0: -0.7, r: 0.13, base: 0.2, wcol: 0.34, col, ends: true, back: false });
    K.color(C.dark, 1.5); K.quad(m - e, 544.3, -0.7, m + e, 544.3, -0.7, m + e, 548.2, -0.7, m - e, 548.2, -0.7);
    K.quad(m - e, 544.3, 0, m - e, 544.3, -0.7, m - e, 548.2, -0.7, m - e, 548.2, 0); K.quad(m + e, 544.3, -0.7, m + e, 544.3, 0, m + e, 548.2, 0, m + e, 548.2, -0.7);
    K.color(C.cap); K.quad(m - e, 544.3, 0, m + e, 544.3, 0, m + e, 544.3, -0.7, m - e, 544.3, -0.7);
    if (K.near) { K.color(C.string); K.mould(a0, a1, 536.4, STRING); K.mould(a0, a1, 543.4, STRING); K.color(C.old); K.mould(a0, a1, G + 0.7, PLINTH, false); }
    // corner buttresses
    const D = uDir ? [[530.6, 1.9], [537.5, 1.5], [543.6, 1.1], [547.6, 0.7]] : s > 0 ? [[531.2, 2.6], [538.4, 2.0], [543.6, 1.4], [547.6, 0.8]] : [[530.6, 2.0], [537.5, 1.6], [543.6, 1.1], [547.6, 0.7]];
    for (const [x, y] of [[a0, a0 + 1.45], [a1 - 1.45, a1]]) { if (uDir && (Math.abs(x + (d === 'E' ? 1 : -1) * vi) < 1.6 || Math.abs(y + (d === 'E' ? 1 : -1) * vi) < 1.6)) continue; buttress(K, x, y, D, { col, plinth: G + 0.7 }); }
  }
  K.color(C.string); K.ringMould(sq, [[0, 548.95], [0.32, 549.25], [0.38, 549.5], [0, 549.6]]);
  pyramid(K, sq, 549.5, 560.6, s > 0 ? C.tileNave : C.tileRed);
}

// ------------------------------------------------------------------------------------------------ choir

const CH = [[11.9, 6.6], [15.4, 5.9], [18.2, 4.05], [19.95, 1.5], [19.95, -1.6], [18.2, -4.2], [15.4, -6.1], [11.9, -6.85]]; // high apse
const AM = [[12.82, 12.6], [15.0, 12.35], [18.7, 9.95], [22.6, 6.45], [24.6, 2.35], [24.5, -3.3], [21.6, -8.3], [16.2, -11.6], [12.9, -12.1]]; // ambulatory wall
function choir(K) {
  // ambulatory: outer wall with a window and a pair of colonnettes per side, lean-to roof, buttresses
  const st = [[0.42, 0], [0.2, 0.25], [0, 0.45]], yA = 534.9, yT = 538.2;
  for (let i = 0; i + 1 < AM.length; i++) {
    const p = AM[i], q = AM[i + 1], N = [p[1] - q[1], -(p[0] - q[0])], L = Math.hypot(...N); // (runs from south round to north)
    K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
    const h = L > 3 && i !== 4 ? [{ a: 0, b: 528.6, w: 1.2, hs: 531.6, k: 0.6, seg: SEG(K) }] : [];
    K.color(i % 2 ? C.stone : C.green); K.wall(-L / 2, L / 2, B0, yA, h.map((x) => hole(x, st))); for (const x of h) recess(K, x, st, { depth: 0.8 });
    if (K.near) { K.color(C.string); K.mould(-L / 2, L / 2, 528.2, STRING, false); K.color(C.old); K.mould(-L / 2, L / 2, 525.6, PLINTH, false); corbels(K, -L / 2 + 0.3, L / 2 - 0.3, yA - 0.65, 0, 0.5); }
    K.color(C.string); K.mould(-L / 2, L / 2, yA, CORNICE, false);
  }
  const mid = (P, i) => P[Math.min(P.length - 1, Math.max(0, i))];
  const hi = [[12.4, 7.0], ...CH, [12.4, -7.2]];
  K.use('tiles'); K.color(C.tileOld);
  const top = [mid(hi, 0), hi[1], hi[2], hi[3], hi[4], hi[5], hi[6], hi[7], hi[8]];
  const out = AM.map(([u, v]) => { const l = Math.hypot(u - 13, v) || 1; return [u + ((u - 13) / l) * 0.4, v + (v / l) * 0.4]; });
  for (let i = 0; i + 1 < AM.length; i++) K.roof([out[i][0], yA + 0.1, out[i][1]], [out[i + 1][0], yA + 0.1, out[i + 1][1]], [top[i + 1][0], yT, top[i + 1][1]], [top[i][0], yT, top[i][1]]);
  // … and over the bay beside the high wall, between the ambulatory, the transept and the angle tower (laser 2025: 537 m)
  K.roof([4.7, 537.0, 10.6], [13.0, 537.0, 10.6], [12.4, yT, 6.55], [4.7, yT, 6.55]); K.roof([13.0, 537.0, -10.9], [4.7, 537.0, -10.9], [4.7, yT, -6.8], [12.4, yT, -6.8]);
  K.use('stone');
  // axial apsidiole
  K.face(24.4, -0.65, 1, 0); K.color(C.stone); K.lathe(0, 0, [[2.15, B0], [2.15, 533.6]], K.near ? 14 : 8, { from: 0, to: 0.5 }); K.color(C.string); K.lathe(0, 0, [[2.15, 533.3], [2.45, 533.55], [2.5, 533.75]], K.near ? 14 : 8, { from: 0, to: 0.5 });
  K.use('tiles'); K.color(C.tileOld); K.lathe(0, 0, [[2.5, 533.7], [0, 535.2]], K.near ? 14 : 8, { from: 0, to: 0.5 }); K.use('stone');
  if (K.near) for (const t of [-0.9, 0, 0.9]) { K.face(24.4 + Math.cos(t) * 2.17, -0.65 + Math.sin(t) * 2.17, Math.cos(t), Math.sin(t)); const h = { a: 0, b: 528.7, w: 0.6, hs: 530.6, k: 0.5, seg: 3 }; K.use('glass'); K.color(C.glass); K.pane(h, 0.03, 0); K.use('stone'); K.color(C.string); K.archMould(h, 0, 0.16, -0.05, 0.12, { jamb: true }); }
  // high choir
  const s2 = [[0.5, 0], [0.24, 0.3], [0, 0.6]];
  for (let i = 0; i + 1 < CH.length; i++) {
    const p = CH[i], q = CH[i + 1], N = [p[1] - q[1], -(p[0] - q[0])], L = Math.hypot(...N);
    K.face((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, N[0], N[1]);
    const h = { a: 0, b: 539.6, w: 1.15, hs: 542.2, k: 0.7, seg: SEG(K) };
    K.color(C.stone, 1.02); K.wall(-L / 2, L / 2, 537.5, 544.7, [hole(h, s2)]); recess(K, h, s2, { depth: 0.9 });
    K.color(C.string); if (K.near) K.mould(-L / 2, L / 2, 539.3, STRING, false); corbels(K, -L / 2 + 0.3, L / 2 - 0.3, 543.95, 0, 0.45); K.color(C.string); K.mould(-L / 2, L / 2, 544.6, CORNICE, false);
  }
  for (const s of [1, -1]) { const d = s > 0 ? 'S' : 'N'; on(K, d, s > 0 ? 6.6 : -6.85); const [a0, a1] = span(d, 4.7, 11.9); const h = { a: A(d, 9.1), b: 539.6, w: 1.0, hs: 542.2, k: 0.7, seg: SEG(K) }; K.color(C.stone); K.wall(a0, a1, 535, 544.7, [hole(h, s2)]); recess(K, h, s2, { depth: 0.9 }); K.color(C.string); K.mould(a0, a1, 544.6, CORNICE, false); }
  // buttresses at the corners of the ambulatory, one flying arch each to the high wall
  const link = [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7]];
  for (const [ia, ih] of link) {
    const p = AM[ia], h = CH[ih - 1];
    const du = p[0] - h[0], dv = p[1] - h[1], L = Math.hypot(du, dv);
    K.face(p[0], p[1], du, dv);
    buttress(K, -0.55, 0.55, [[530.5, 1.5], [535.0, 1.1]], { plinth: 525.6, col: ia % 2 ? C.green : C.stone });
    K.color(C.green); K.box(-0.36, 0.36, 533.5, 538.6, -0.9, 0.75, 'frlk'); K.color(C.stone); K.gablet(-0.36, 0.36, 538.6, 0.95, -0.9, 0.75, 0.1); K.color(C.carvedD); K.fleuron(0, 0.45, 539.6, 0.7);
    const c0 = -L + 0.1, R = -0.9 - c0, n = K.near ? 6 : 3, H = 4.6, y0 = 537.0, over = (c) => 542.9 - ((c - c0) / R) * 3.6, un = (t) => [c0 + R * Math.sin(t * Math.PI / 2), y0 + H * Math.cos(t * Math.PI / 2) * 0.98];
    for (let i = 0; i < n; i++) { const [a, b] = un(i / n), [c, d] = un((i + 1) / n), yb = Math.min(b, over(a) - 0.5), yd = Math.min(d, over(c) - 0.5); K.color(C.stone); K.quad(0.27, yd, c, 0.27, yb, a, 0.27, over(a), a, 0.27, over(c), c); K.quad(-0.27, yb, a, -0.27, yd, c, -0.27, over(c), c, -0.27, over(a), a); K.color(C.stone, 0.9); K.quad(-0.27, yd, c, -0.27, yb, a, 0.27, yb, a, 0.27, yd, c); }
    K.color(C.cap); K.quad(-0.35, over(-0.9) + 0.1, -0.9, 0.35, over(-0.9) + 0.1, -0.9, 0.35, over(c0) + 0.1, c0, -0.35, over(c0) + 0.1, c0);
  }
  // roof: saddle to the tower, half cone over the apse
  const e = 544.65, r = 552.7, u0 = 6.0, uc = 12.2, OUT = CH.map(([u, v]) => { const l = Math.hypot(u - 11.5, v); return [u + ((u - 11.5) / l) * 0.42, v + (v / l) * 0.42]; });
  K.use('tiles'); K.color(C.tileOld, 1.12);
  K.roof([u0, e, OUT[0][1]], [OUT[0][0], e, OUT[0][1]], [uc, r, -0.1], [u0, r, -0.1]); K.roof([OUT[7][0], e, OUT[7][1]], [u0, e, OUT[7][1]], [u0, r, -0.1], [uc, r, -0.1]);
  for (let i = 0; i + 1 < OUT.length; i++) K.roof([OUT[i][0], e, OUT[i][1]], [OUT[i + 1][0], e, OUT[i + 1][1]], [uc, r, -0.1]);
  K.use('stone');
}

// ------------------------------------------------------------------------------------------------ painted portal

export const PORCH = { u0: -24.35, u1: -16.4, v0: 11.88, v1: 18.4, floor: 526.25, wall: 0.9, pier: 1.45 };
/** Portail peint: a square porch open on three sides in tall pointed arches (glazed today), clusters of shafts under
 *  pinnacles at the two outer corners, crossed saddle roofs, a tiled needle; the painted sculpture inside. */
function porch(K) {
  const { u0, u1, v0, v1, floor: f } = PORCH, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, eave = 533.3, ap = 537.3;
  K.face(0, 0, 0, 1); K.color(C.cap, 1.25); K.quad(u0, f, v1, u1, f, v1, u1, f, v0, u0, f, v0);
  for (const [d, m, L] of [['S', um, u1 - u0], ['W', vm, v1 - v0], ['E', vm, v1 - v0]]) {
    on(K, d, d === 'S' ? v1 : d === 'W' ? u0 : u1);
    const side = d !== 'S', a = A(d, side ? (v0 + v1) / 2 : m), h = { a, b: side ? f + 1.15 : f, w: side ? 3.7 : 3.6, hs: 530.35, k: 0.72, seg: SEG(K, 8) }, st = [[0.62, 0], [0.4, 0.2], [0.2, 0.4], [0, 0.55]];
    const g0 = a - L / 2, g1 = a + L / 2, top = [[g0, eave], [a, ap], [g1, eave]];
    K.color(C.repair); K.wall(g0, g1, B0, top, [hole(h, st)]);
    recess(K, h, st, { depth: 0.7, open: true, colour: C.repair, bars: false, hood: 0.16 });
    K.color(C.carvedD); K.wall(g0 + 0.6, g1 - 0.6, f, [[g0 + 0.6, eave], [a, ap - 0.5], [g1 - 0.6, eave]], [{ ...h, g: 0 }], -0.7, true);
    // glazing set back in the arch, with its bolted joints
    K.use('porch'); K.color('#2a3136'); K.pane(h, -0.62, K.near ? 0 : st[0][0]); K.use('stone'); // (far: no stepped jambs, the glass fills the arch)
    if (K.near) {
      K.color(C.lead); for (let i = 1; i < 6; i++) { const y = h.b + ((h.hs + 1.6 - h.b) * i) / 6; if (y < h.hs + 0.5) K.quad(a - h.w / 2, y - 0.012, -0.6, a + h.w / 2, y - 0.012, -0.6, a + h.w / 2, y + 0.012, -0.6, a - h.w / 2, y + 0.012, -0.6); }
      for (const x of side ? [-0.62, 0.62] : [-0.6, 0.6]) K.quad(a + x - 0.02, h.b, -0.6, a + x + 0.02, h.b, -0.6, a + x + 0.02, h.hs + 1.4, -0.6, a + x - 0.02, h.hs + 1.4, -0.6);
      // trefoil in the gable
      for (let q = 0; q < 3; q++) { const t = Math.PI / 2 + q * 2.094, x = a + Math.cos(t) * 0.27, y = 534.95 + Math.sin(t) * 0.27; K.color(C.dark); disc(K, x, y, 0.27, 0.015, 9); K.color(C.string); ringBar(K, x, y, 0.27, 0.07, 0, 0.1, 10); }
      if (side) { K.color(C.string); K.mould(g0, g1, f + 1.0, STRING, false); }
      K.color(C.old); K.mould(g0, g1, f + 0.1, PLINTH, false);
    }
    K.color(C.string); // coping of the gable
    for (const s of [-1, 1]) { const E = L / 2 + 0.15, y0 = eave - 0.12, q = [[a + s * E, y0 + 0.26, 0.2], [a + s * E, y0 + 0.26, -0.35], [a, ap + 0.26, -0.35], [a, ap + 0.26, 0.2]], e = [[a + s * E, y0, 0.2], [a + s * E, y0 + 0.26, 0.2], [a, ap + 0.26, 0.2], [a, ap, 0.2]]; if (s < 0) { q.reverse(); e.reverse(); } K.quad(...q[0], ...q[1], ...q[2], ...q[3]); K.quad(...e[0], ...e[1], ...e[2], ...e[3]); }
    K.fleuron(a, 0.0, ap + 0.2, 0.9);
  }
  // crossed roofs and the needle
  K.use('tiles'); K.color(C.tileRed); const e = eave + 0.05, r = ap + 0.02;
  const cm = vm;
  for (const s of [-1, 1]) { // south gable's two slopes down to the valleys, side gables' slopes likewise
    const U = s < 0 ? u0 : u1; const t1 = [[U, e, v1], [um, r, v1], [um, r, cm]]; if (s < 0) K.roof(t1[0], t1[1], t1[2]); else K.roof(t1[0], t1[2], t1[1]);
    const t2 = [[U, e, v1], [um, r, cm], [U, r, cm]]; if (s < 0) K.roof(t2[0], t2[1], t2[2]); else K.roof(t2[0], t2[2], t2[1]);
    const t3 = [[U, e, v0], [U, r, cm], [um, r, cm]]; if (s < 0) K.roof(t3[0], t3[1], t3[2]); else K.roof(t3[0], t3[2], t3[1]);
    const t4 = [[U, e, v0], [um, r, cm], [um, r, v0]]; if (s < 0) K.roof(t4[0], t4[1], t4[2]); else K.roof(t4[0], t4[2], t4[1]);
  }
  K.use('stone'); K.face(um, cm, 0, 1); K.color(C.repair); K.lathe(0, 0, [[1.3, 536], [1.3, 537.6]], 8, { flat: true, rot: 1 / 16 });
  spireSkin(K, [[1.95, 537.35], [1.5, 538.3], [0.42, 545.2]], C.tileRed, 1 / 16);
  K.color(C.lead); K.lathe(0, 0, [[0.46, 545.0], [0.2, 547.4], [0.1, 548.5], [0.27, 548.75], [0.1, 549.0], [0.03, 549.2], [0.02, 551.6]], K.near ? 8 : 4);
  // steps to the south door
  on(K, 'S', v1); const ns = K.near ? 6 : 2;
  for (let i = 0; i < ns; i++) { K.color(C.cap, 1.2 + 0.08 * (i % 2)); const y1 = f - (i * 1.35) / ns, c1 = 0.42 + i * (K.near ? 0.32 : 0.9); K.box(um - 2.1 - (i > 2 ? 0.5 : 0), um + 2.1 + (i > 2 ? 0.5 : 0), B0, y1, 0, c1, 'frlt'); }
  // shaft clusters on tall plinths, each under a group of pinnacles
  for (const s of [-1, 1]) for (const d of ['S', s < 0 ? 'W' : 'E']) {
    const S = d === 'S'; on(K, d, S ? v1 : s < 0 ? u0 : u1);
    const m = S ? um + s * (u1 - um - 0.62) : A(d, v1 - 0.62), w = 0.68, D = 1.42;
    K.color(C.repair, 0.9); K.box(m - w, m + w, B0, f + 0.35, 0, D); K.color(C.carved); K.mould(m - w, m + w, f + 0.35, [[D, 0], [D - 0.12, 0.14], [0, 0.2]]);
    K.color(C.carvedD); K.box(m - w + 0.3, m + w - 0.3, f + 0.4, 530.4, 0, D - 0.42);
    K.color(C.carved);
    const pos = [[-w + 0.16, D - 0.2], [0, D - 0.16], [w - 0.16, D - 0.2], [-w + 0.14, 0.62], [w - 0.14, 0.62], [-w + 0.14, 0.16], [w - 0.14, 0.16]];
    for (const [x, c] of pos) { K.col(m + x, c, f + 0.5, 530.35, 0.105, { seg: 7 }); if (K.near) K.lathe(m + x, c, [[0.105, 528.3], [0.16, 528.38], [0.105, 528.46]], 7); }
    K.color(C.string); K.box(m - w - 0.08, m + w + 0.08, 530.35, 530.72, 0, D + 0.08, 'frltb');
    K.color(C.carved); // pinnacle group
    if (K.near) { K.lathe(m, D * 0.5, [[0.42, 530.7], [0.42, 531.7], [0.5, 531.75], [0.36, 531.95], [0.09, 533.5], [0, 533.6]], 8, { flat: true, rot: 1 / 16 }); K.fleuron(m, D * 0.5, 533.4, 0.6); for (const [x, c] of [[-w + 0.17, D - 0.16], [w - 0.17, D - 0.16], [-w + 0.17, 0.2], [w - 0.17, 0.2]]) { K.lathe(m + x, c, [[0.14, 530.7], [0.14, 531.3], [0.2, 531.34], [0.04, 532.25]], 6, { flat: true }); K.fleuron(m + x, c, 532.15, 0.35); } } else K.lathe(m, D * 0.5, [[0.6, 530.7], [0.5, 531.8], [0, 533.9]], 4, { flat: true });
  }
  if (K.near) paintedPortal(K, um, v0, f);
}

/** The sculpture (c. 1225–35) on the church wall: prophets and apostles on tall shafts, archivolts, Christ in glory. */
function paintedPortal(K, um, v0, f) {
  K.face(um, v0, 0, 1); K.use('paint');
  const h = { a: 0, b: f, w: 2.9, hs: 529.6, k: 0.66, seg: 9 }, R = [C.pRed, C.pBlue, C.pGreen, C.pOchre, C.pCream];
  K.color(C.pCream, 0.55); K.quad(-3.1, f, 0, 3.1, f, 0, 3.1, 533.2, 0, -3.1, 533.2, 0);
  K.color(C.pBlue, 0.75); K.pane(h, 0.05, 0); K.color(C.door, 0.9); K.quad(-1.45, f, 0.08, 1.45, f, 0.08, 1.45, 528.9, 0.08, -1.45, 528.9, 0.08);
  K.color(C.pCream, 0.9); K.box(-1.55, 1.55, 528.9, 529.75, 0.05, 0.28);
  for (let i = 0; i < 9; i++) statueP(K, -1.3 + i * 0.325, 528.98, 0.32, 0.62, R[i % 5], R[(i * 3 + 1) % 5]);
  statueP(K, 0, 529.85, 0.2, 1.35, C.pCream, C.pRed); for (const s of [-1, 1]) { statueP(K, s * 0.62, 529.85, 0.18, 1.0, R[s + 2], C.pOchre); statueP(K, s * 1.05, 529.85, 0.18, 0.75, C.pGreen, C.pCream); }
  for (let o = 0; o < 3; o++) { K.color(R[o], 0.8); K.archMould(h, 0.03 + o * 0.3, 0.29 + o * 0.3, 0, 0.55 - o * 0.12); const P = archPts(h.w, h.k, 7, 0.16 + o * 0.3); for (let j = 0; j < P.length; j++) { K.color(R[(j + o) % 5]); K.lathe(P[j][0], 0.6 - o * 0.12, [[0.1, h.hs + P[j][1] - 0.18], [0.11, h.hs + P[j][1]], [0.05, h.hs + P[j][1] + 0.12], [0, h.hs + P[j][1] + 0.2]], 5); } }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = s * (1.75 + i * 0.5), c = 0.75 + i * 0.62; K.color(C.pCream, 0.8); K.col(a, c, f, 527.75, 0.1, { seg: 7 }); statueP(K, a, 527.75, c + 0.05, 1.78, R[(i + (s > 0 ? 2 : 0)) % 5], R[(i * 2 + 3) % 5]); K.color(C.pCream, 0.85); K.box(a - 0.22, a + 0.22, 529.6, 529.95, c - 0.2, c + 0.24, 'frltb');
  }
  statueP(K, 0, 527.2, 0.3, 1.6, C.pBlue, C.pRed); K.use('stone');
}
const statueP = (K, a, b, c, h, r, m) => statue(K, a, b, c, h, r, m, C.pSkin);

/** All parts in drawing order (index.js builds them in small steps between frames). */
export const PARTS = [nave, (K) => { turret(K, 1); turret(K, -1); }, massif, belfry, lantern, transeptSouth, transeptNorth, (K) => { angleTower(K, 1); angleTower(K, -1); }, choir, porch];

export function buildCathedral({ near = true, parts = PARTS } = {}) {
  const K = new Kit(near);
  for (const f of parts) f(K);
  return K;
}

/** Solid parts that stand outside the surveyed footprint, as polygons in (u, v) with their top height. */
export function cathedralSolids() {
  const out = [], box = (u0, u1, v0, v1, top) => out.push({ ring: square(Math.min(u0, u1), Math.max(u0, u1), Math.min(v0, v1), Math.max(v0, v1)), top });
  for (const a of AXES) { // aisle buttresses
    if (a !== -17.7 && a !== -23.45) box(a - 0.76, a + 0.76, AISLE.S - 0.3, AISLE.S + 1.74, 535);
    box(a - 0.76, a + 0.76, -AISLE.N + 0.3, -AISLE.N - 1.74, 535);
  }
  for (const s of [-1, 1]) box(PORTAL.front - 0.12, PORTAL.face + 0.3, PORTAL.v + s * PORTAL.half, PORTAL.v + s * (PORTAL.half + PORTAL.pier), 547); // Montfalcon
  { // the splayed sides of its arch, the doors behind
    const f = PORTAL.front + 1.1;
    for (const s of [-1, 1]) out.push({ ring: [[f, PORTAL.v + s * 3.92], [f + 3.0, PORTAL.v + s * 2.3], [f + 3.0, PORTAL.v + s * PORTAL.half], [f, PORTAL.v + s * PORTAL.half]], top: 541 });
    box(f + 3.0, PORTAL.face + 0.3, PORTAL.v - PORTAL.half, PORTAL.v + PORTAL.half, 541);
  }
  box(-65.62, -62.78, BF.v1 - 0.3, BF.v1 + 5.12, 556); box(-55.12, -52.38, BF.v1 - 0.3, BF.v1 + 2.92, 556); // belfry
  box(BF.u0 + 0.3, BF.u0 - 5.72, 13.98, 16.87, 556); box(BF.u1 - 0.3, BF.u1 + 3.02, 13.88, 16.52, 556);
  box(-6.2, -4.6, 17, 19.42, 548); box(-5.5, -7.84, 15.73, 17.42, 548); // south transept corner
  box(-6.97, -5.33, -17.7, -19.97, 544); box(-6.5, -8.57, -16.53, -18.17, 544); // north transept corner
  for (const u of [4.84, 11.37]) { box(u - 0.12, u + 1.57, 18.0, 21.02, 547); box(u - 0.12, u + 1.57, -18.4, -20.8, 547); }
  box(12.5, 14.84, 16.73, 18.42, 547); box(12.5, 14.84, -17.1, -18.8, 547);
  for (const i of [2, 3, 4, 5, 6, 7]) { const p = AM[i], h = CH[i - 1], l = Math.hypot(p[0] - h[0], p[1] - h[1]), n = [(p[0] - h[0]) / l, (p[1] - h[1]) / l], q = (a, c) => [p[0] + a * n[1] + c * n[0], p[1] - a * n[0] + c * n[1]]; out.push({ ring: [q(-0.67, -0.4), q(0.67, -0.4), q(0.67, 1.62), q(-0.67, 1.62)], top: 535 }); }
  // porch: the shaft clusters (the porch box itself is in the survey footprint)
  const P = PORCH, um = (P.u0 + P.u1) / 2;
  for (const s of [-1, 1]) { const m = um + s * (P.u1 - um - 0.62), e = s < 0 ? P.u0 : P.u1; box(m - 0.72, m + 0.72, P.v1 - 0.3, P.v1 + 1.46, 532); box(e - s * 0.3, e + s * 1.46, P.v1 - 1.34, P.v1 + 0.1, 532); }
  for (let i = 0; i < 6; i++) box(um - 2.1 - (i > 2 ? 0.5 : 0), um + 2.1 + (i > 2 ? 0.5 : 0), P.v1 - 0.2, P.v1 + 0.42 + i * 0.32, P.floor - i * 0.225); // steps: the low ones roll
  return out;
}

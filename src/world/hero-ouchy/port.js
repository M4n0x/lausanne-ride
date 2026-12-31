// The row at the Place du Port, west of the Hôtel d'Angleterre, house by house (w19). The survey lumps it into two blocks
// (the corner block and the west of the hotel's block) whose shells run across the real houses, so this file draws the
// row itself: plan from the footprints, eaves, ridges and dormers from the laser of 2025, floors and colours from photos.
//   avenue side, north to south: ochre house (green shutters), rose house (orange), yellow house (blue), the olive corner
//   house with the outside stair; quay side, west to east: the same corner house, the cream house with the mansard, the Café du
//   Vieil Ouchy (white, grey quoins, red and white chevron shutters), the passage, the Hôtel du Port (three upper floors,
//   rose shutters, hipped half roof against a bare white wall), the Restaurant du Port (two boarded gables), the Crêperie.
// Node-safe. Signs: pipeline/signs (styles.py, venues.json). Plan points are [x, z]; walls run with the house on their left
// seen from above (south fronts west to east), so u grows to the right for someone who looks at the wall.
import { clay, rgb, subtractRects } from './geom.js';
import { strokes, strokeQuad } from '../../core/letters.js';

const K = {
  olive: rgb('#8a8271'), cream: rgb('#c0b99f'), cafe: rgb('#cbc9c2'), hotel: rgb('#c4c2c3'), resto: rgb('#c5bfa4'), crepe: rgb('#b9bec3'),
  ochre: rgb('#b0a588'), rose: rgb('#b8aa9d'), yellow: rgb('#b7ab86'), rough: rgb('#b5b2aa'), white: rgb('#d3d2ce'),
  trim: rgb('#a3a39d'), trimBlue: rgb('#a2a6ad'), trimWarm: rgb('#a69f8f'), plinth: rgb('#8f8b82'), quoin: rgb('#8f918d'),
  green: rgb('#3f7364'), greenDark: rgb('#365f53'), blue: rgb('#8290a3'), orange: rgb('#b8936f'), teal: rgb('#5c8385'), pink: rgb('#b3786d'), pale: rgb('#b9bcbf'), sky: rgb('#7d97aa'),
  red: rgb('#80403a'), board: rgb('#d5d4cf'), frame: rgb('#dcdad3'), dark: rgb('#35302c'), brown: rgb('#4a3a30'), iron: rgb('#26282a'), gutter: rgb('#54463c'), slab: rgb('#9a9890'),
  tile: clay('#8a6c5c'), tileOld: clay('#4e4140'), tileRed: clay('#8f6a56'), tilePort: clay('#967460'), flat: rgb('#736f6c'), glass: rgb('#20262b', 0.55), lines: rgb('#9b9c98'),
  awnWhite: rgb('#cfccc4'), awnCream: rgb('#b9ad8c'), awnRed: rgb('#8a2a28'), awnGrey: rgb('#6c6b68'), marquee: rgb('#8fa9a4'),
};

// ---- plan (metres, footprints) and heights (m a.s.l., laser 2025)
const g = 374.0;                             // walls go down to here: under the pavement everywhere (it lies at 374.3 to 375.7)
export const PLAN = {
  avenue: [[-505, 756.98], [-500.39, 769.58]], corner: [[-500.75, 770.24], [-498.9, 778.43]],
  a: [[-498.9, 778.43], [-493.6, 777.8]], b: [[-493.58, 778.25], [-489.11, 777.83]], c: [[-489, 778.13], [-484.49, 777.66]],
  back: [[-484.49, 777.66], [-485.25, 772.29], [-486.19, 768.16], [-487.83, 764.08], [-490.69, 758.44], [-493.15, 755.18]],
  hotel: [[-481.61, 779.28], [-474.55, 777.3]], hotelW: [[-484.8, 768.2], [-481.61, 779.28]], hotelN: [[-487.2, 759.35], [-484.66, 768.18]],
  resto: [[-474.45, 777.87], [-464.45, 774.55]], crepe: [[-464.45, 774.2], [-458.86, 773.73]],
  veranda: [[-474.1, 780.35], [-463.0, 779.95], [-458.3, 778.6]],
};
/** The outside stair on the avenue side of the corner house (report 92), metres along that wall: landing u0..u1 before the door, steps down to u2, a stone
 *  post at the foot. Laser of 2025: the boards' top is level at 378.05, then falls to the post; street photo of 2023 (Panoramax): boards, coping, door. */
export const STAIR = { u0: 4.0, u1: 5.5, u2: 7.55, u3: 7.8, w: 1.0, land: 377.15, foot: 375.15, rail: 0.9, risers: 11 };
/** Boards on that wall [u0, u1, y0, y1]: none lies over a window, a shutter or the door (test/hero-ouchy.test.js). */
export const BOARDS = [[5.02, 6.98, 379.4, 380.2], [7.02, 8.2, 378.95, 381.2]];
/** Solid outlines outside the footprints: the glass veranda and the outside stair of the corner house. */
export function portColliders() {
  const V = PLAN.veranda, S = STAIR, w = wallOf(...PLAN.corner), q = (u, o) => [w.P(u, 0, o)[0], w.P(u, 0, o)[2]];
  const flat = (r) => r.flat().map((v) => Math.round(v * 100) / 100);
  return [{ ring: flat([PLAN.resto[0], V[0], V[1], V[2], PLAN.crepe[1], PLAN.crepe[0], PLAN.resto[1]]), yMax: 377.8 },
    { ring: flat([q(S.u0, -0.1), q(S.u3, -0.1), q(S.u3, S.w + 0.1), q(S.u0, S.w + 0.1)]), yMax: 378.05 }];
}

/** Frame of a wall from a to b: P(u, y, out). */
export function wallOf(a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx;
  return { L, tx, tz, nx, nz, d: 0, P: (u, y, o = 0) => [a[0] + tx * u + nx * o, y, a[1] + tz * u + nz * o], N: [nx, 0, nz], T: [tx, 0, tz] };
}

/** Generator: the whole row. lib: { STONE, ROOF, PAT, windows } of build.js. */
export function* port(B, b, near, { STONE, ROOF, PAT, windows }) {
  const at = (p, y) => [p[0], y, p[1]];
  const stone = (c, k = STONE.trim) => B.set('stone', c, k), paint = (c) => B.set('paint', c, 0);
  const bar = (w, u0, u1, y0, y1, o0, o1, skip = ['c0']) => B.box(w.P, u0, u1, y0, y1, o0, o1, skip);

  // ------------------------------------------------------------------ walls, windows, shutters
  /** Plain wall between u0 and u1 under a line of tops [[u, y], …]; holes [u0, u1, y0, y1] cut out. */
  function wall(w, tops, col, holes = [], y0 = g) {
    stone(col, STONE.plaster);
    B.uvf = (p) => [p[0] * w.tx + p[2] * w.tz, p[1]];
    for (let i = 0; i + 1 < tops.length; i++) {
      const [ua, ya] = tops[i], [ub, yb] = tops[i + 1];
      if (ub - ua < 1e-3) continue;
      for (const pc of subtractRects([[ua, y0], [ub, y0], [ub, yb], [ua, ya]], near ? holes : [])) B.poly(pc.map(([u, y]) => w.P(u, y, 0)), w.N);
    }
    B.uvf = null;
  }
  const hole = (q) => [q.u - q.w / 2, q.u + q.w / 2, q.y, q.y + q.h];
  /** Windows of one house: { u, w, y, h, sh (colour | 'chev'), shut, arch (segmental head), door }. */
  function* openings(w, list, S) {
    const style = { trim: S.trim, frame: S.frame ?? K.frame, wall: S.wall, depth: 0.2, surround: S.surround ?? 0.14 };
    const fake = { key: 'port', facets: [{ r: '' }], windows: list.filter((q) => !(q.shut && !near)).map((q) => [0, q.u, q.y, q.w, q.h, 'plain', 0]) };
    yield* windows(B, fake, { S: style, frames: [w], wallOff: () => 0 }, near);
    for (const q of list) {
      const hw = q.w / 2, sw = style.surround;
      if (near && q.arch) { // segmental head over the lintel
        stone(S.trim);
        const m = 5, y = q.y + q.h + sw, top = (t) => y + 0.13 * (1 - (2 * t - 1) ** 2);
        for (let i = 0; i < m; i++) {
          const ta = i / m, tb = (i + 1) / m, ua = q.u - hw - sw + (q.w + 2 * sw) * ta, ub = q.u - hw - sw + (q.w + 2 * sw) * tb;
          B.quad(w.P(ua, y - 0.01, 0.05), w.P(ub, y - 0.01, 0.05), w.P(ub, top(tb), 0.05), w.P(ua, top(ta), 0.05), w.N);
          B.quad(w.P(ua, top(ta), 0), w.P(ub, top(tb), 0), w.P(ub, top(tb), 0.05), w.P(ua, top(ta), 0.05), [0, 1, 0]);
        }
      }
      if (!q.sh) continue;
      const lw = q.lw ?? hw, y0 = q.y + 0.02, y1 = q.y + q.h - 0.02;
      const leaves = q.shut ? [[q.u - hw + 0.01, q.u - 0.01, 0.03], [q.u + 0.01, q.u + hw - 0.01, 0.03]] : [[q.u - hw - sw * 0.6 - lw, q.u - hw - sw * 0.6, 0.06], [q.u + hw + sw * 0.6, q.u + hw + sw * 0.6 + lw, 0.06]];
      leaves.forEach(([ua, ub, o], k) => {
        const chev = q.sh === 'chev';
        paint(chev ? K.board : q.sh);
        if (!near) { B.quad(w.P(ua, y0, o), w.P(ub, y0, o), w.P(ub, y1, o), w.P(ua, y1, o), w.N); if (!chev) return; } else bar(w, ua, ub, y0, y1, o - 0.04, o);
        if (chev) { // red stripes that climb away from the window
          paint(K.red);
          const W = ub - ua, st = near ? 0.2 : 0.4;
          for (let y = y0 - W; y < y1; y += st * 2) {
            const f = (u) => (k ? u - ua : ub - u); // height gained at u
            const pc = subtractHalf([[ua, y + f(ua)], [ub, y + f(ub)], [ub, y + f(ub) + st], [ua, y + f(ua) + st]], y0, y1);
            if (pc.length > 2) B.poly(pc.map(([u, v]) => w.P(u, v, o + 0.006)), w.N);
          }
        } else if (near) { // ledges and the strap hinges
          for (const v of [y0 + 0.22, y1 - 0.26]) bar(w, ua + 0.02, ub - 0.02, v, v + 0.07, o, o + 0.018);
        }
      });
    }
  }
  const row = (us, y, h, o) => us.map((u) => ({ u, y, h, ...o }));
  /** Shop front: recess with a stall riser, dark frame and panes. */
  function shop(w, u0, u1, y0, y1, { frame = K.dark, n = 3, riser = 0.45, door = -1, glass = K.glass } = {}) {
    const d = near ? 0.22 : -0.03;
    B.set('glass', glass, 0);
    B.quad(w.P(u0, y0, -d), w.P(u1, y0, -d), w.P(u1, y1, -d), w.P(u0, y1, -d), w.N);
    if (!near) return;
    paint(frame);
    for (const [ua, ub] of [[u0, u0 + 0.1], [u1 - 0.1, u1]]) bar(w, ua, ub, y0, y1, -d - 0.02, 0.02);
    bar(w, u0, u1, y1 - 0.3, y1, -d - 0.02, 0.04);
    for (let i = 1; i < n; i++) { const u = u0 + ((u1 - u0) * i) / n; bar(w, u - 0.035, u + 0.035, y0, y1 - 0.3, -d - 0.02, -d + 0.06); }
    for (let i = 0; i < n; i++) if (i !== door) bar(w, u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n, y0, y0 + riser, -d - 0.02, -d + 0.05);
    stone(K.slab);
    B.quad(w.P(u0, y0 + 0.01, 0), w.P(u1, y0 + 0.01, 0), w.P(u1, y0 + 0.01, -d), w.P(u0, y0 + 0.01, -d), [0, 1, 0]);
  }
  /** Cloth awning on arms: from the wall at y down to y - drop at `out`, with a valance. */
  function awning(w, u0, u1, y, out, drop, col, stripe = null) {
    const n = stripe ? Math.round((u1 - u0) / (near ? 0.22 : 0.6)) : 1, val = 0.24;
    for (let i = 0; i < n; i++) {
      const a = u0 + ((u1 - u0) * i) / n, c = u0 + ((u1 - u0) * (i + 1)) / n;
      paint(stripe && i % 2 ? stripe : col);
      B.quad(w.P(a, y, 0.04), w.P(c, y, 0.04), w.P(c, y - drop, out), w.P(a, y - drop, out), [w.N[0] * drop, out, w.N[2] * drop]);
      B.quad(w.P(a, y - drop - val, out), w.P(c, y - drop - val, out), w.P(c, y - drop, out), w.P(a, y - drop, out), w.N);
    }
    if (near) { paint(K.board); bar(w, u0, u1, y - 0.06, y + 0.08, 0, 0.14); for (const u of [u0 + 0.3, u1 - 0.3]) bar(w, u - 0.02, u + 0.02, y - drop - 0.05, y - drop, 0, out); }
  }
  const quoins = (w, side, y0, y1, col = K.quoin) => { // alternating long and short stones at an end of the wall
    if (!near) return;
    stone(col);
    let k = 0;
    for (let y = y0; y < y1 - 0.2; y += 0.42, k++) { const l = k % 2 ? 0.34 : 0.56; bar(w, side < 0 ? 0 : w.L - l, side < 0 ? l : w.L, y + 0.01, Math.min(y1, y + 0.41), 0, 0.035); }
  };
  const band = (w, y, h, o, col, u0 = 0, u1 = w.L) => { stone(col); bar(w, u0, u1, y, y + h, 0, o); };
  const plinth = (w, y, col = K.plinth) => { stone(col); bar(w, 0, w.L, g, y, 0, 0.05); };

  // ------------------------------------------------------------------ roofs
  /** Planar roof polygon of 3D points; tiles run along the eave. */
  let clayNow = K.tile;                        // of the house in work
  function roof(pts, col = clayNow, kind = ROOF.tile, pat = PAT.terracotta) {
    let n = null;
    for (let i = 2; i < pts.length && !n; i++) {
      const u = pts[1].map((v, k) => v - pts[0][k]), v = pts[i].map((q, k) => q - pts[0][k]);
      const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c);
      if (l > 0.05) n = c.map((q) => (q / l) * Math.sign(c[1] || 1));
    }
    if (!n) return;
    B.set('roof', col, kind, kind !== ROOF.tile ? 0 : pat);
    const h = Math.hypot(n[0], n[2]);
    if (h > 0.05) B.uvf = (p) => [(p[0] * -n[2] + p[2] * n[0]) / h, (p[1] - 380) / h];
    B.poly(pts, n[1] > 0.02 ? [n[0], n[1], n[2]] : n);
    B.uvf = null;
  }
  /** Open eave along a wall: boarded underside, fascia and gutter; the roof's edge lies at out = ov, y = y. */
  function eave(w, u0, u1, y, ov, col = K.brown) {
    paint(col);
    B.quad(w.P(u0, y - 0.1, 0), w.P(u1, y - 0.1, 0), w.P(u1, y - 0.1, ov), w.P(u0, y - 0.1, ov), [0, -1, 0]);
    B.quad(w.P(u0, y - 0.14, ov), w.P(u1, y - 0.14, ov), w.P(u1, y + 0.02, ov), w.P(u0, y + 0.02, ov), w.N);
    if (near) { paint(K.gutter); bar(w, u0, u1, y - 0.1, y + 0.01, ov, ov + 0.12, []); }
  }
  /** Board along a sloping roof edge from p to q (3D), facing N. */
  function verge(p, q, N, h = 0.2, col = K.brown) {
    paint(col);
    const o = 0.06, s = (v, dy, k) => [v[0] + N[0] * k, v[1] + dy, v[2] + N[2] * k];
    B.quad(s(p, -h, o), s(q, -h, o), s(q, 0.03, o), s(p, 0.03, o), N);
    B.quad(s(p, 0.03, o), s(q, 0.03, o), s(q, 0.03, -0.12), s(p, 0.03, -0.12), [0, 1, 0]);
    B.quad(s(p, -h, o), s(q, -h, o), s(q, -h, -0.05), s(p, -h, -0.05), [0, -1, 0]);
  }
  /**
   * Gabled dormer on a slope that rises from (out 0, y0) by `tan` per metre: front `s` m behind the wall, half width hw,
   * eaves ye, ridge ya; col of the front, cheeks and roof; wins = windows in it.
   */
  function* gable(w, { u, hw, s, y0, tan, ye, ya, front, cheek = front, roofCol = clayNow, kind = ROOF.tile, wins = [], ov = 0.25, boards = false, S = { trim: front, wall: front, surround: 0.06 }, base = null }) {
    const f = { ...w, P: (a, y, o = 0) => w.P(a, y, o - s) }, yb = base ?? y0 + s * tan - 0.05, reach = (y) => Math.max(0.05, (y - y0) / tan - s);
    paint(front);
    for (const pc of subtractRects([[u - hw, yb], [u + hw, yb], [u + hw, ye], [u, ya], [u - hw, ye]], near ? wins.map(hole) : [])) B.poly(pc.map(([a, y]) => f.P(a, y)), w.N);
    if (near && boards) { paint(K.lines); for (let y = yb + 0.24; y < ya - 0.2; y += 0.24) { const h = y > ye ? hw * (ya - y) / (ya - ye) : hw; for (const [p, q] of gaps(u - h, u + h, wins.filter((v) => y > v.y - 0.06 && y < v.y + v.h + 0.08).map((v) => [v.u - v.w / 2 - 0.05, v.u + v.w / 2 + 0.05]))) B.quad(f.P(p, y, 0.006), f.P(q, y, 0.006), f.P(q, y + 0.025, 0.006), f.P(p, y + 0.025, 0.006), w.N); } }
    paint(cheek);
    for (const k of [-1, 1]) B.tri(f.P(u + k * hw, yb), f.P(u + k * hw, ye), f.P(u + k * hw, ye, -reach(ye)), [w.T[0] * k, 0, w.T[2] * k]);
    const e = ov * (ya - ye) / hw;
    for (const k of [-1, 1]) {
      const a = u + k * (hw + ov), ey = ye - e;
      roof([f.P(a, ey, ov), f.P(u, ya, ov), f.P(u, ya, -reach(ya)), f.P(a, ey, -reach(ey))], roofCol, kind);
      if (near) verge(f.P(a, ey, ov), f.P(u, ya, ov), w.N, 0.17); else { paint(K.brown); B.quad(f.P(a, ey - 0.15, ov), f.P(u, ya - 0.15, ov), f.P(u, ya, ov), f.P(a, ey, ov), w.N); }
    }
    if (wins.length) yield* openings(f, wins, S);
  }
  const chimney = (x, z, top, y0, wd = 0.8, dp = 0.55, w = wA) => {
    const f = { P: (a, y, o) => [x + w.tx * a + w.nx * o, y, z + w.tz * a + w.nz * o] };
    stone(K.trimWarm); B.box(f.P, -wd / 2, wd / 2, y0, top - 0.2, -dp / 2, dp / 2, ['b0']);
    B.box(f.P, -wd / 2 - 0.07, wd / 2 + 0.07, top - 0.2, top - 0.08, -dp / 2 - 0.07, dp / 2 + 0.07);
    if (near) { paint(K.dark); B.box(f.P, -wd / 2 + 0.08, wd / 2 - 0.08, top - 0.08, top, -dp / 2 + 0.08, dp / 2 - 0.08, ['b0']); }
  };
  const pipe = (w, u, y0, y1, o = 0.09) => { if (!near) return; paint(K.gutter); const p = w.P(u, 0, o); B.cyl(p[0], p[2], y0, y1, 0.05, 0.05, 6); };
  const skylight = (p, q, r, t) => { if (!near) return; B.set('glass', K.glass, 0); B.quad(p, q, r, t, [0, 1, 0]); };

  const wA = wallOf(...PLAN.a), wB = wallOf(...PLAN.b), wC = wallOf(...PLAN.c), wV = wallOf(...PLAN.avenue), wK = wallOf(...PLAN.corner);

  // ================================================================== the three houses on the avenue (one long roof)
  const third = wV.L / 3, S1 = [[K.ochre, K.green, K.trimWarm], [K.rose, K.orange, K.trimWarm], [K.yellow, K.blue, K.trim]];
  for (let k = 0; k < 3; k++) {
    const u0 = k * third, [col, sh, trim] = S1[k], us = [u0 + 1.3, u0 + 3.2];
    const list = [...row(us, 378.15, 1.3, { w: 0.85, sh, lw: 0.42 }), ...row(us, 380.65, 1.35, { w: 0.85, sh, lw: 0.42 })];
    wall(wV, [[u0, 383.05], [u0 + third, 383.05]], col, [...list.map(hole), [u0 + 0.35, u0 + third - 0.35, 375.45, 377.45]]);
    yield* openings(wV, list, { trim, wall: col, surround: 0.12 });
    shop(wV, u0 + 0.35, u0 + third - 0.35, 375.45, 377.45, { n: 3, door: k === 1 ? 2 : 0 });
    awning(wV, u0 + 0.3, u0 + third - 0.3, 377.75, k === 2 ? 0.5 : 1.35, k === 2 ? 0.25 : 0.4, [K.awnCream, K.awnGrey, K.dark][k]);
    if (k) pipe(wV, u0, 375.5, 382.8);
  }
  // ridge and eaves of the laser: 386.2 at the north gable, 386.6 in the middle, 386.4 at the corner house
  const R0 = [-500.2, 386.2, 755.75], R1 = [-498.4, 386.6, 760.4], R2 = [-496, 386.45, 768.4], ev = (u) => wV.P(u, 382.72, 0.5);
  roof([ev(-0.2), ev(5.2), R1, R0]); roof([ev(5.2), ev(wV.L + 0.1), R2, R1]);
  eave(wV, -0.2, wV.L + 0.1, 382.72, 0.5);
  const E0 = [-492.9, 383.55, 754.7], E1 = [-490.35, 383.05, 758.2], E2 = [-487.5, 382.75, 763.9], E3 = [-486.0, 382.5, 767.9], E4 = [-489.6, 384.15, 769.3];
  roof([E0, R0, R1, E1], K.tile); roof([E1, R1, R2, E2]); roof([E2, R2, E4, E3]);
  const wN = wallOf(PLAN.back[5], PLAN.avenue[0]);
  wall(wN, [[0, 383.5], [wN.L * 0.6, 386.1], [wN.L, 383.0]], K.ochre);
  verge([PLAN.avenue[0][0] - 0.5, 382.72, PLAN.avenue[0][1] - 0.1], R0, wN.N); verge(R0, E0, wN.N);
  // the passage side: plain plaster with a few windows
  for (let i = 0; i + 1 < PLAN.back.length; i++) {
    const w = wallOf(PLAN.back[i], PLAN.back[i + 1]), top = [382.55, 382.55, 382.6, 382.9, 383.2, 383.4], top0 = i === 0;
    const list = w.L > 4 ? row(top0 ? [3.8] : [w.L * 0.3, w.L * 0.72], 380.1, 1.15, { w: 0.75 }) : [];
    wall(w, top0 ? [[0, 382.1], [w.L, 385.0]] : i === 1 ? [[0, 385.0], [w.L, 382.6]] : [[0, top[i]], [w.L, top[i + 1]]], i < 2 ? K.rough : K.ochre, list.map(hole));
    if (list.length) yield* openings(w, list, { trim: K.trimWarm, wall: K.ochre, surround: 0.1 });
  }
  yield* gable(wV, { u: 2.4, hw: 1.15, s: 0.9, y0: 383.05, tan: 0.66, ye: 385.0, ya: 385.75, front: K.brown, kind: ROOF.zinc, roofCol: K.dark, wins: [{ u: 2.4, w: 1.15, y: 383.85, h: 1.0 }] });
  yield* gable(wV, { u: 11.3, hw: 1.15, s: 0.9, y0: 383.05, tan: 0.66, ye: 385.1, ya: 385.95, front: K.brown, kind: ROOF.zinc, roofCol: K.dark, wins: [{ u: 11.3, w: 1.15, y: 383.85, h: 1.05 }] });
  chimney(-496.6, 760.8, 387.7, 385.4, 0.7, 0.55, wV);

  // ================================================================== the corner house: olive, red mansard, outside stair
  {
    const us = [1.2, 2.95], list = [...row(us, 378.05, 1.2, { w: 0.85, sh: K.green, lw: 0.42 }), ...row(us, 380.5, 1.45, { w: 0.85, sh: K.green, lw: 0.42 }),
      { u: 5.75, y: 380.5, h: 1.45, w: 0.85, sh: K.green, lw: 0.45 }, { u: 4.75, y: STAIR.land, h: 1.95, w: 0.9, sh: K.greenDark, shut: true }];
    wall(wK, [[0, 383.05], [wK.L, 383.05]], K.olive, [...list.map(hole), [0.35, 3.85, 375.35, 377.35]]);
    yield* openings(wK, list, { trim: K.trimWarm, wall: K.olive, surround: 0.12 });
    shop(wK, 0.35, 3.85, 375.35, 377.35, { n: 3, door: 2 });
    awning(wK, 0.25, 3.95, 377.6, 1.1, 0.3, K.awnGrey);
    paint(K.awnCream); bar(wK, 0.6, 3.6, 379.72, 380.02, 0, 0.05);                        // the painted band between the floors
    // the boards of the Commune libre, beside the door and under the window; crest, two notices, the picture under the landing
    paint(K.board); for (const [u0, u1, y0, y1] of BOARDS) bar(wK, u0, u1, y0, y1, 0, 0.04);
    if (near) {
      const flat = (pts, o) => B.poly(pts.map(([u, y]) => wK.P(u, y, o)), wK.N), write = (t, u, y, h, c) => { paint(c); for (const q of strokes(t, h)) flat(strokeQuad(q, h * 0.17).map(([a, b]) => [u + a, y + b]), 0.045); };
      write('COMMUNE LIBRE', 6.0, 379.88, 0.165, K.red); write("D'OUCHY", 6.0, 379.5, 0.22, K.red);
      for (const [u, c, d] of [[7.3, K.greenDark, K.dark], [7.88, K.orange, K.red]]) {      // a man with a hat and a woman in a long skirt
        const f = (q, o = 0.045) => flat(q.map(([a, b]) => [u + a, 379.15 + b]), o), disc = (x, y, r, o) => f(Array.from({ length: 10 }, (_, k) => [x + r * Math.cos(k * 0.628), y + r * 1.15 * Math.sin(k * 0.628)]), o);
        paint(c); if (c === K.orange) f([[-0.24, 0], [0.24, 0], [0.09, 0.78], [-0.09, 0.78]]); else { f([[-0.13, 0.05], [-0.02, 0.05], [0.0, 0.75], [-0.13, 0.75]]); f([[0.03, 0.05], [0.15, 0.05], [0.12, 0.75], [0.0, 0.75]]); }
        paint(d); f([[-0.13, 0.72], [0.13, 0.72], [0.17, 1.24], [-0.17, 1.24]], 0.047); f([[0.12, 1.2], [0.27, 0.82], [0.21, 0.79], [0.08, 1.1]], 0.048); f([[-0.12, 1.2], [-0.27, 0.82], [-0.21, 0.79], [-0.08, 1.1]], 0.048);
        paint(K.awnCream); disc(0, 1.38, 0.085, 0.047); paint(d); f([[-0.17, 1.44], [0.17, 1.44], [0.09, 1.58], [-0.09, 1.58]], 0.05);
      }
      paint(K.awnCream); flat(Array.from({ length: 12 }, (_, k) => [6.0 + 0.2 * Math.cos(k * 0.5236), 378.95 + 0.24 * Math.sin(k * 0.5236)]), 0.03); paint(K.blue); flat([[5.89, 379.05], [5.89, 378.92], [6.0, 378.8], [6.11, 378.92], [6.11, 379.05]], 0.035);
      paint(K.board); bar(wK, 7.95, 8.25, 378.2, 378.55, 0, 0.03); paint(K.awnCream); bar(wK, 7.95, 8.25, 377.75, 378.1, 0, 0.03);
      const pic = STAIR.w + 0.03; paint(K.trimWarm); bar(wK, 4.75, 5.4, 375.95, 376.75, STAIR.w, pic); paint(K.blue); bar(wK, 4.81, 5.34, 376.01, 376.69, pic - 0.01, pic + 0.01);
      paint(K.iron); bar(wK, 4.12, 4.16, 379.62, 379.66, 0, 0.3); bar(wK, 4.04, 4.24, 379.3, 379.62, 0.2, 0.4); B.set('glass', K.glass, 0); bar(wK, 4.03, 4.25, 379.35, 379.56, 0.19, 0.41); // the lantern by the door
    }
    pipe(wK, 4.07, STAIR.land, 382.8);
    // the outside stair: landing at the door's sill, steps down to the south, plaster under them, brown boards with a stone coping along the outer side
    const { u0, u1, u2, u3, w: w0, land, foot, rail, risers } = STAIR, n = near ? risers : 4, h = (land - foot) / n, run = (u2 - u1) / (n - 1), skirt = 0.14;
    stone(K.slab); B.box(wK.P, u0, u1, g, land, 0, w0 - 0.02, ['b0', 'c0', 'c1']);
    for (let i = 1; i < n; i++) B.box(wK.P, u1 + run * (i - 1), u1 + run * i, g, land - h * i, 0, w0 - 0.02, ['b0', 'c0', 'c1', 'a0']);
    const base = [[u0, g], [u2, g], [u2, foot], [u1, land], [u0, land]];
    stone(K.olive, STONE.plaster); B.uvf = (p) => [p[0] * wK.tx + p[2] * wK.tz, p[1]];
    B.poly(base.map(([u, y]) => wK.P(u, y, w0)), wK.N); B.poly([[g, 0], [land, 0], [land, w0], [g, w0]].map(([y, o]) => wK.P(u0, y, o)), wK.T.map((v) => -v)); B.uvf = null;
    const top = [[u0, land + rail], [u1, land + rail], [u2, foot + rail + 0.25]], low = [[u0, land - skirt], [u1, land - skirt], [u2, foot + 0.05]];
    for (let i = 0; i < 2; i++) for (const [o, N] of [[w0 + 0.05, wK.N], [w0, wK.N.map((v) => -v)]]) { paint(K.brown); B.quad(wK.P(...low[i], o), wK.P(...low[i + 1], o), wK.P(...top[i + 1], o), wK.P(...top[i], o), N); }
    paint(K.brown); bar(wK, u0 - 0.05, u0, land - skirt, land + rail, 0, w0 + 0.05);                                     // across the end of the landing
    stone(K.trimWarm);
    const cope = (a, b, o0, o1) => { const T = 0.07, q = (e, o, d) => wK.P(e[0], e[1] + d, o); B.quad(q(a, o0, T), q(b, o0, T), q(b, o1, T), q(a, o1, T), [0, 1, 0]); B.quad(q(a, o1, 0), q(b, o1, 0), q(b, o1, T), q(a, o1, T), wK.N); B.quad(q(a, o0, 0), q(b, o0, 0), q(b, o0, T), q(a, o0, T), wK.N.map((v) => -v)); };
    cope(top[0], top[1], w0 - 0.07, w0 + 0.1); cope(top[1], top[2], w0 - 0.07, w0 + 0.1); bar(wK, u0 - 0.1, u0 + 0.05, land + rail, land + rail + 0.07, 0, w0 + 0.1);
    bar(wK, u2, u3, g, foot + 1.15, w0 - 0.16, w0 + 0.1); bar(wK, u2 - 0.03, u3 + 0.03, foot + 1.15, foot + 1.25, w0 - 0.19, w0 + 0.13); // the post
    if (near) { paint(K.iron); { const a = u1, b = u2, q = (e, o, d) => wK.P(e[0], e[1] + d, o), A = [a, land + rail - 0.05], C = [b, foot + rail - 0.05]; B.quad(q(A, w0 - 0.09, 0), q(C, w0 - 0.09, 0), q(C, w0 - 0.09, 0.045), q(A, w0 - 0.09, 0.045), wK.N.map((v) => -v)); } }
  }
  // quay side of the corner house
  {
    const us = [1.55, 3.6], list = [...row(us, 377.95, 1.3, { w: 0.85, sh: K.pale, lw: 0.42 }), ...row(us, 380.35, 1.4, { w: 0.85, sh: K.green, lw: 0.42 }), ...row(us, 382.75, 1.35, { w: 0.8, sh: K.greenDark, lw: 0.4 })];
    wall(wA, [[0, 383.05], [0.75, 384.6], [wA.L, 384.75]], K.olive, [...list.map(hole), [0.5, wA.L - 0.35, 375.05, 377.2]]);
    yield* openings(wA, list, { trim: K.trimWarm, wall: K.olive, surround: 0.12 });
    shop(wA, 0.5, wA.L - 0.35, 375.05, 377.2, { n: 4, door: 1 });
    awning(wA, 0.35, wA.L - 0.1, 377.5, 1.5, 0.45, K.awnCream);
  }
  // mansard: steep slope over the avenue, flat slope behind it, small hip to the quay
  {
    const a = wK.P(-0.15, 382.72, 0.5), c = wK.P(wK.L + 0.5, 382.72, 0.5), a1 = wK.P(-0.15, 384.75, -0.75), c1 = wK.P(wK.L + 0.5, 384.75, -0.75);
    const t0 = [-496.1, 386.4, 768.2], t1 = [-494.4, 386.5, 775.2], h1 = wA.P(wA.L, 384.8, 0.5);
    roof([a, c, c1, a1], K.tileRed); roof([a1, c1, t1, t0], K.tile); roof([c1, h1, wA.P(wA.L, 385.2, -0.6), t1], K.tile);
    eave(wK, -0.15, wK.L + 0.5, 382.72, 0.5); eave(wA, 0.75, wA.L, 384.8, 0.5);
    verge(c, c1, wA.N, 0.18);
    // the wall between the mansard and the lower roof beside it
    const w = wallOf([R2[0], R2[2]], [wK.P(-0.15, 0, 0.3)[0], wK.P(-0.15, 0, 0.3)[2]]);
    paint(K.brown); B.poly([a, a1, t0, R2, ev(wV.L)].map((p) => p), w.N);
    for (const u of [2.3, 5.3]) yield* gable(wK, { u, hw: 0.62, s: 0.02, y0: 383.2, tan: 1.7, ye: 384.65, ya: 384.95, front: K.brown, kind: ROOF.zinc, roofCol: K.dark, ov: 0.12, wins: [{ u, w: 0.75, y: 383.6, h: 1.0 }] });
  }

  // ================================================================== the cream house with the mansard, a storey higher
  {
    const us = [1.2, 3.25], sh = K.blue, list = [...row(us, 377.7, 1.35, { w: 0.9, sh, lw: 0.46, arch: 1 }), ...row(us, 380.25, 1.4, { w: 0.9, sh, lw: 0.46, arch: 1 }), ...row(us, 382.85, 1.4, { w: 0.85, sh: K.pale, lw: 0.44 })];
    wall(wB, [[0, 385.15], [wB.L, 385.15]], K.cream, [...list.map(hole), [0.3, wB.L - 0.3, 374.95, 377.05]]);
    yield* openings(wB, list, { trim: K.trimWarm, wall: K.cream, surround: 0.13 });
    shop(wB, 0.3, wB.L - 0.3, 374.95, 377.05, { n: 3, door: 1 });
    awning(wB, 0.05, wB.L - 0.05, 377.35, 1.5, 0.45, K.awnCream);
    // side walls: party walls that rise over the neighbours' roofs, rough plaster; ridge 390.1
    const eW = wallOf([-494.15, 764.3], [-493.58, 778.25]), eE = wallOf([-489.11, 777.83], [-490.2, 763.95]), LW = eW.L, LE = eE.L;
    const prof = (L, rev) => { const q = [[0, 386.35], [3.9, 387.75], [L - 5.2, 390.0], [L - 0.75, 387.35], [L, 385.2]]; return rev ? q.map(([u, y]) => [L - u, y]).reverse() : q; };
    wall(eW, prof(LW, false), K.rough, [], 376);
    const slit = [{ u: 4.3, y: 387.6, h: 0.75, w: 0.4 }, { u: 2.6, y: 385.4, h: 0.75, w: 0.4 }];
    wall(eE, prof(LE, true), K.rough, slit.map(hole), 376);
    yield* openings(eE, slit, { trim: K.rough, wall: K.rough, surround: 0.04 });
    wall(wallOf([-490.2, 763.95], [-494.15, 764.3]), [[0, 386.4], [4, 386.4]], K.rough, [], 381);
    const e0 = wB.P(-0.2, 385.1, 0.55), e1 = wB.P(wB.L + 0.2, 385.1, 0.55), m0 = wB.P(-0.2, 387.4, -0.75), m1 = wB.P(wB.L + 0.2, 387.4, -0.75);
    const r0 = eW.P(LW - 5.2, 390.05, 0.2), r1 = eE.P(5.2, 390.05, 0.2), k0 = eW.P(3.9, 387.8, 0.2), k1 = eE.P(LE - 3.9, 387.8, 0.2), n0 = eW.P(-0.2, 386.35, 0.2), n1 = eE.P(LE + 0.2, 386.35, 0.2);
    roof([e0, e1, m1, m0], K.tileRed); roof([m0, m1, r1, r0]); roof([k1, k0, r0, r1]); roof([n1, n0, k0, k1]);
    eave(wB, -0.2, wB.L + 0.2, 385.1, 0.55);
    for (const [p, q, N] of [[e0, m0, eW.N], [m0, r0, eW.N], [r0, k0, eW.N], [k0, n0, eW.N], [e1, m1, eE.N], [m1, r1, eE.N], [r1, k1, eE.N], [k1, n1, eE.N]]) verge(p, q, N);
    for (const u of us) yield* gable(wB, { u: u + 0.05, hw: 0.58, s: 0.02, y0: 385.55, tan: 2.0, ye: 386.95, ya: 387.25, front: K.dark, kind: ROOF.zinc, roofCol: K.dark, ov: 0.1, wins: [{ u: u + 0.05, w: 0.7, y: 385.8, h: 1.05 }] });
    const s = (u, d) => wB.P(u, 387.4 + (d - 0.75) * 0.63 + 0.04, -d);
    skylight(s(2.7, 2.2), s(3.2, 2.2), s(3.2, 2.9), s(2.7, 2.9));
    chimney(-493.5, 771.5, 390.85, 388.4, 0.95, 0.6, eW);
    // the step where the cream front stands before its neighbour
    wall(wallOf(PLAN.a[1], PLAN.b[0]), [[0, 385.1], [0.46, 385.1]], K.cream);
    pipe(wB, wB.L - 0.08, 374.9, 385);
  }

  // ================================================================== Café du Vieil Ouchy
  {
    const us = [1.5, 3.15], list = [...row(us, 377.65, 1.1, { w: 0.72, sh: 'chev', lw: 0.44, arch: 1 }), ...row(us, 379.95, 1.2, { w: 0.72, sh: 'chev', lw: 0.44, arch: 1 })];
    wall(wC, [[0, 381.95], [wC.L, 381.95]], K.cafe, [...list.map(hole), [0.45, 1.45, 374.95, 377.05], [1.9, 3.9, 375.7, 376.95]]);
    yield* openings(wC, list, { trim: K.quoin, wall: K.cafe, surround: 0.13 });
    shop(wC, 0.45, 1.45, 374.95, 377.05, { n: 1, door: 0 }); shop(wC, 1.9, 3.9, 375.7, 376.95, { n: 3, riser: 0.08 });
    quoins(wC, 1, 375, 381.85); quoins(wC, -1, 377.4, 381.85); plinth(wC, 375.45);
    awning(wC, 0, wC.L, 377.35, 2.4, 0.45, K.awnWhite, K.awnRed);
    const e0 = wC.P(-0.1, 381.7, 0.6), e1 = wC.P(wC.L + 0.35, 381.7, 0.6), r0 = [-489.4, 385.2, 772.5], r1 = [-484.75, 385.2, 772.1];
    roof([e0, e1, r1, r0], K.tileOld); roof([r0, r1, [-485.75, 382.45, 767.7], E4], K.tileOld);
    eave(wC, -0.1, wC.L + 0.35, 381.7, 0.6);
    verge(e1, r1, wallOf(PLAN.back[0], PLAN.back[1]).N); verge(r1, [-485.75, 382.45, 767.7], wallOf(PLAN.back[1], PLAN.back[2]).N);
    const s = (u, d) => wC.P(u, 381.7 + (d + 0.6) * 0.54 + 0.05, -d);
    skylight(s(2.5, 1.9), s(3.35, 1.9), s(3.35, 2.8), s(2.5, 2.8));
    wall(wallOf(PLAN.b[1], PLAN.c[0]), [[0, 381.95], [0.32, 381.95]], K.cafe);
  }
  yield;

  // ================================================================== Hôtel du Port
  const wH = wallOf(...PLAN.hotel), wW = wallOf(...PLAN.hotelW), wL = wallOf(...PLAN.hotelN);
  const P1 = [-476.1, 773.3], P0 = [-478.3, 766.0], wE1 = wallOf(PLAN.hotel[1], P1), wE0 = wallOf(P1, P0);
  {
    const us = [1.85, 3.7, 5.62], S = { trim: K.trimBlue, wall: K.hotel, surround: 0.15 }, sh = K.pink, o = { w: 0.95, sh, lw: 0.54 };
    const list = [{ ...o, u: us[0], y: 378.55, h: 1.9 }, { u: us[1], y: 377.75, h: 2.7, w: 0.95 }, { ...o, u: us[2], y: 378.55, h: 1.9 },
      ...us.map((u, i) => ({ ...o, u, y: 381.85, h: 1.85, shut: i === 1 })), ...us.map((u, i) => ({ ...o, u, y: 385.05, h: 1.45, shut: i === 1 }))];
    wall(wH, [[0, 387], [wH.L, 387]], K.hotel, [...list.map(hole), [0.55, 1.75, 374.6, 377.0], [2.3, wH.L - 0.4, 374.6, 377.0]]);
    yield* openings(wH, list, S);
    shop(wH, 0.55, 1.75, 374.65, 377.0, { n: 2, door: 1, frame: K.brown }); shop(wH, 2.3, wH.L - 0.4, 374.65, 377.0, { n: 5, door: 2 });
    // side to the passage: two bays of the same windows
    const side = [3.4, 7.6].flatMap((u) => [{ ...o, u, y: 378.55, h: 1.7 }, { ...o, u, y: 381.85, h: 1.7 }, { ...o, u, y: 385.05, h: 1.4 }]);
    wall(wW, [[0, 387], [wW.L, 387]], K.hotel, side.map(hole));
    yield* openings(wW, side, S);
    for (const w of [wH, wW]) {
      band(w, 377.45, 0.18, 0.1, K.trimBlue); band(w, 380.98, 0.12, 0.07, K.trimBlue); band(w, 381.14, 0.1, 0.12, K.trimBlue); band(w, 384.15, 0.12, 0.07, K.trimBlue); band(w, 384.31, 0.1, 0.12, K.trimBlue);
      stone(K.trimBlue); for (const u of w === wH ? [0, w.L - 0.42] : [w.L - 0.42]) for (const [y0, y1] of [[377.63, 380.98], [381.24, 384.15], [384.41, 386.75]]) bar(w, u, u + 0.42, y0, y1, 0, 0.05);
      band(w, 386.7, 0.14, 0.1, K.trimBlue); band(w, 386.84, 0.42, 0.05, K.hotel); band(w, 387.2, 0.18, 0.2, K.trimBlue); band(w, 387.38, 0.35, 0.45, K.trimBlue);
      if (near) { stone(K.trimBlue); for (let u = 0.12; u < w.L - 0.1; u += 0.28) bar(w, u, u + 0.14, 387.06, 387.2, 0.05, 0.16); } // dentils
    }
    // balcony over the ground floor, awning under it
    stone(K.slab); bar(wH, 0.05, wH.L - 0.35, 377.5, 377.68, 0, 1.1);
    paint(K.iron);
    bar(wH, 0.05, wH.L - 0.35, 378.62, 378.67, 1.0, 1.06, []); for (const u of [0.05, wH.L - 0.4]) bar(wH, u, u + 0.05, 377.68, 378.65, 0, 1.06);
    if (near) {
      bar(wH, 0.05, wH.L - 0.35, 377.78, 377.81, 1.01, 1.04, []);
      for (let u = 0.17; u < wH.L - 0.4; u += 0.12) B.quad(wH.P(u, 377.68, 1.03), wH.P(u + 0.02, 377.68, 1.03), wH.P(u + 0.02, 378.62, 1.03), wH.P(u, 378.62, 1.03), wH.N);
      for (let u = 0.35; u < wH.L - 0.6; u += 0.48) { bar(wH, u, u + 0.24, 378.3, 378.32, 1.015, 1.035, []); bar(wH, u + 0.03, u + 0.21, 378.08, 378.1, 1.015, 1.035, []); }
      for (let u = 0.6; u < wH.L - 0.4; u += 1.5) { stone(K.trimBlue); bar(wH, u, u + 0.16, 377.2, 377.5, 0, 0.7); }
    } else for (const y of [377.85, 378.1, 378.35]) bar(wH, 0.05, wH.L - 0.35, y, y + 0.05, 1.0, 1.04, []);
    awning(wH, 0, wH.L - 0.3, 377.38, 1.75, 0.35, K.awnWhite);
    // half hipped roof that leans on the bare white wall
    const yE = 387.77, a = wW.P(-0.1, yE, 0.5), c = [wW.P(wW.L, 0, 0.5), wH.P(0, 0, 0.5)], cor = [c[0][0] + c[1][0] - wH.P(0, 0, 0)[0], yE, c[0][2] + c[1][2] - wH.P(0, 0, 0)[2]];
    const e = wH.P(wH.L, yE, 0.5), T1 = at(P1, 391.85), T0 = at(P0, 391.85);
    roof([a, cor, T1, T0], K.tileOld); roof([cor, e, T1], K.tileOld);
    if (near) { paint(K.gutter); bar(wW, -0.1, wW.L + 0.5, yE - 0.1, yE + 0.02, 0.45, 0.57, []); bar(wH, -0.5, wH.L, yE - 0.1, yE + 0.02, 0.45, 0.57, []); }
    wall(wE1, [[0, 387], [0.02, 388], [wE1.L, 392]], K.white, [], 380); wall(wE0, [[0, 392], [wE0.L, 392]], K.white, [], 380);
    paint(K.slab); B.quad(at(P1, 392.01), at(P0, 392.01), wE0.P(wE0.L, 392.01, -0.25), wE0.P(0, 392.01, -0.25), [0, 1, 0]); B.quad(wE1.P(0, 388.01, 0), wE1.P(wE1.L, 392.01, 0), wE1.P(wE1.L, 392.01, -0.2), wE1.P(0, 388.01, -0.2), [0, 1, 0]);
    const wT = wallOf(P0, PLAN.hotelW[0]); wall(wT, [[0, 391.85], [wT.L, yE + 0.1]], K.hotel, [], 380);
    if (near) { const s = (u, d) => wH.P(u, yE + (d + 0.5) * 0.9 + 0.05, -d); skylight(s(4.3, 0.9), s(4.8, 0.9), s(4.8, 1.4), s(4.3, 1.4)); }
    pipe(wH, wH.L - 0.1, 377.7, 387);
    // lower wing behind it, up to the next house: eaves 387.8, ridge 389.5
    const N0 = [-480.4, 757.85], D0 = [-484.2, 389.25, 758.6], D1 = [-481.8, 389.25, 767.2], wing = [2.2, 6.4].flatMap((u) => [378.5, 381.7, 384.6].map((y) => ({ u, y, h: 1.5, w: 0.9, sh: K.pink, lw: 0.45 })));
    wall(wL, [[0, 387.6], [wL.L, 387.6]], K.hotel, wing.map(hole)); yield* openings(wL, wing, S);
    const l0 = wL.P(0, 387.42, 0.35), l1 = wL.P(wL.L, 387.42, 0.35);
    roof([l0, l1, D1, D0], K.tileOld); roof([D0, D1, [-478.45, 387.4, 766.2], at(N0, 387.2)], K.tileOld); eave(wL, 0, wL.L, 387.42, 0.35);
    const wNn = wallOf(N0, PLAN.hotelN[0]); wall(wNn, [[0, 387.2], [wNn.L * 0.55, 389.25], [wNn.L, 387.6]], K.hotel);
    wall(wallOf(P0, N0), [[0, 387.6], [Math.hypot(P0[0] - N0[0], P0[1] - N0[1]), 387.4]], K.white, [], 380);
  }
  yield;

  // ================================================================== Restaurant du Port and Crêperie d'Ouchy
  clayNow = K.tilePort;
  const wR = wallOf(...PLAN.resto), wO = wallOf(...PLAN.crepe);
  {
    const us = [1.0, 2.55, 4.1, 6.15, 7.7, 9.3], o = { w: 0.8, sh: K.teal, lw: 0.4 };
    const list = [...row(us, 378.45, 1.55, o), ...row(us, 381.45, 1.5, { ...o, arch: 1 })];
    wall(wR, [[0, 384.25], [wR.L, 384.25]], K.resto, list.map(hole));
    yield* openings(wR, list, { trim: K.trim, wall: K.resto, surround: 0.13 });
    band(wR, 380.62, 0.14, 0.06, K.trim); band(wR, 380.8, 0.08, 0.1, K.trim); pipe(wR, 5.12, 377.8, 384);
    const tan = 0.488, e = (u) => wR.P(u, 383.98, 0.55), r0 = [-476.7, 387.5, 771.8], r1 = [-466.3, 387.5, 768.2];
    roof([e(-0.1), e(wR.L + 0.1), r1, r0]); eave(wR, -0.1, wR.L + 0.1, 383.98, 0.55);
    for (const k of [0, 1]) {
      const u = 2.62 + k * 4.92, wins = [u - 0.72, u + 0.88].map((v) => ({ u: v, w: 0.72, y: 384.75, h: 1.2, sh: K.board, lw: 0.38 }));
      yield* gable(wR, { u, hw: 2.38, s: 0.75, y0: 384.25, tan, ye: 385.75, ya: 387.15, front: K.board, boards: true, wins, S: { trim: K.board, wall: K.board, surround: 0.07 }, ov: 0.3 });
    }
    // the crêperie: two bays, pale blue
    const uo = [1.5, 3.95], bl = [...row(uo, 378.45, 1.6, { w: 0.95, sh: K.sky, lw: 0.5 }), ...row(uo, 381.55, 1.4, { w: 0.95, sh: K.sky, lw: 0.5 })];
    wall(wO, [[0, 383.75], [wO.L, 383.75]], K.crepe, bl.map(hole)); yield* openings(wO, bl, { trim: K.trimBlue, wall: K.crepe, surround: 0.14 });
    const f = (u) => wO.P(u, 383.45, 0.5), q0 = [-466.2, 387.05, 768.5], q1 = [-460.55, 387.05, 768.0];
    roof([f(-0.1), f(wO.L), q1, q0]); eave(wO, -0.1, wO.L, 383.45, 0.5); pipe(wO, 0.1, 377.8, 383.8);
    yield* gable(wO, { u: 2.75, hw: 1.0, s: 0.8, y0: 383.75, tan: 0.62, ye: 385.75, ya: 386.55, front: K.brown, wins: [{ u: 2.75, w: 1.1, y: 384.7, h: 1.05 }] });
    wall(wallOf(PLAN.resto[1], PLAN.crepe[0]), [[0, 384.2], [0.35, 384.2]], K.resto);
    // behind the ridge: roof terrace at 386.3 with its rim, slopes to the garden with three gables
    const t0 = [-478.85, 386.3, 763.5], t1 = [-468.4, 386.3, 760.2], up = (p, y) => [p[0], y, p[2]], wing = [-461.3, 386.3, 764.8];
    roof([up(r0, 386.3), up(r1, 386.3), t1, t0], K.flat, ROOF.zinc); roof([up(r1, 386.3), up(q1, 386.3), wing, t1], K.flat, ROOF.zinc);
    stone(K.trim);
    for (const [p, q, y, N] of [[r0, r1, 387.5, [0.3, 0, -1]], [r1, q1, 387.15, [0, 0, -1]], [t0, t1, 387.2, [0.3, 0, 1]], [t1, wing, 387.2, [0, 0, 1]]]) B.quad(up(p, 386.2), up(q, 386.2), up(q, y), up(p, y), N);
    const wG = wallOf([-469.75, 756.2], [-480.4, 757.9 + 1.55]), wF = wallOf([-463.4, 756.9], [-469.6, 757.4]);
    const gw = [1.9, 5.4, 8.9].flatMap((u) => [377.6, 380.8].map((y) => ({ u, y, h: 1.5, w: 0.95, sh: K.teal, lw: 0.45 })));
    wall(wG, [[0, 384.4], [wG.L, 384.4]], K.resto, gw.map(hole)); yield* openings(wG, gw, { trim: K.trim, wall: K.resto, surround: 0.12 });
    roof([wG.P(-0.1, 384.15, 0.4), wG.P(wG.L + 0.1, 384.15, 0.4), up(t0, 387.2), up(t1, 387.2)]); eave(wG, -0.1, wG.L + 0.1, 384.15, 0.4);
    for (const u of [1.9, 5.4, 8.9]) yield* gable(wG, { u, hw: 1.05, s: 0.5, y0: 384.4, tan: 0.66, ye: 385.8, ya: 386.75, front: K.board, wins: [{ u, w: 1.0, y: 384.95, h: 1.05 }] });
    wall(wF, [[0, 381.1], [wF.L, 381.1]], K.crepe); roof([wF.P(0, 380.8, 0.4), wF.P(wF.L, 380.8, 0.4), up(t1, 387.2), up(wing, 387.2)]); eave(wF, 0, wF.L, 380.8, 0.4);
    const wS = wallOf([-469.6, 757.4], [-469.75, 756.2]); wall(wS, [[0, 384.4], [wS.L, 384.4]], K.resto);
    wall(wallOf([t1[0], t1[2]], [-469.75, 756.2]), [[0, 387.2], [4.2, 384.3]], K.resto, [], 380);                // over the crêperie's roof
    const gE = wallOf(PLAN.resto[1], [r1[0], r1[2]]); wall(gE, [[0, 384.2], [gE.L, 387.45]], K.resto, [], 380);   // gable end over it
    chimney(-476.0, 769.9, 388.9, 386.2, 0.8, 0.55, wR);
  }
  // the glass veranda in front of both, its roof at 377.5, a glass canopy over the pavement with a white valance
  {
    const V = PLAN.veranda, back = [PLAN.resto[0], PLAN.resto[1], PLAN.crepe[0], PLAN.crepe[1]], y = 377.55, runs = [wallOf(V[0], V[1]), wallOf(V[1], V[2]), wallOf(back[0], V[0]), wallOf(V[2], back[3])];
    B.set('roof', K.flat, ROOF.zinc, 0);
    B.uvf = (p) => [p[0], p[2]];
    for (const pc of [[back[0], V[0], V[1], back[1]], [back[1], V[1], back[2]], [back[2], V[1], V[2], back[3]]]) B.poly(pc.map((p) => at(p, y)), [0, 1, 0]);
    B.uvf = null;
    runs.forEach((w, i) => {
      stone(K.plinth); bar(w, 0, w.L, g, 374.75, 0, 0.04);
      B.set('glass', K.glass, 0);
      B.quad(w.P(0, 374.75), w.P(w.L, 374.75), w.P(w.L, y - 0.25), w.P(0, y - 0.25), w.N);
      paint(K.dark); bar(w, 0, w.L, y - 0.3, y + 0.05, 0, 0.08);
      const n = Math.max(1, Math.round(w.L / (near ? 1.15 : 3)));
      for (let k = 0; k <= n; k++) { const u = Math.min(w.L - 0.07, (w.L * k) / n); bar(w, u, u + 0.07, 374.6, y - 0.3, -0.02, 0.05); }
      if (near) bar(w, 0, w.L, 376.72, 376.77, -0.02, 0.04);
      if (i > 1) return;
      const out = 1.75, m = near ? Math.round(w.L / 1.25) : 1;
      paint(K.marquee);
      B.quad(w.P(0, y + 0.2, 0.02), w.P(w.L, y + 0.2, 0.02), w.P(w.L, y - 0.02, out), w.P(0, y - 0.02, out), [0, 1, 0]);
      paint(K.iron); for (let k = 0; k <= m; k++) { const u = Math.min(w.L - 0.05, (w.L * k) / m); B.quad(w.P(u, y + 0.22, 0), w.P(u + 0.05, y + 0.22, 0), w.P(u + 0.05, y, out), w.P(u, y, out), [0, 1, 0]); }
      paint(K.awnWhite); bar(w, 0, w.L, y - 0.32, y, out - 0.02, out + 0.02, []);
    });
  }
}

/** What is left of [a, b] without the intervals. */
function gaps(a, b, list) {
  const out = [];
  for (const [p, q] of list.sort((s, t) => s[0] - t[0])) { if (p > a) out.push([a, Math.min(p, b)]); a = Math.max(a, q); }
  if (a < b) out.push([a, b]);
  return out.filter(([p, q]) => q - p > 0.02);
}
/** Convex polygon [[u, y], …] between the heights lo and hi. */
function subtractHalf(poly, lo, hi) {
  for (const [s, c] of [[-1, -lo], [1, hi]]) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = s * p[1] - c, dq = s * q[1] - c;
      if (dp <= 0) out.push(p);
      if (dp * dq < 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    poly = out;
    if (poly.length < 3) return [];
  }
  return poly;
}

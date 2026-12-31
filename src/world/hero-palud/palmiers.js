// Hôtel Alpha-Palmiers behind its street front (w20, report 153): court of glass, gallery and garden, planted roofs, light wells. Owner: hero-palud. Plan, sources and what is assumed: palmiers-plan.js.
// The front on the Rue du Petit-Chêne and its names are petit-chene.js. The ground under the hotel is a pit (survey_fixes.py `palmiers`, its edge a hidden line in walls/yards.json), so that the wells are deep.
import earcut from 'earcut';
import { makeFrame, box, revolve, rgb, mix, scale, hash } from './geom.js';
import { CURTAIN, LOUVRE, PANEL, WIN, PLANTED } from './facade.js';
import { railing } from './kit.js';
import { AP, onArc, rimAt, angles, outline, roofY, southY, wellArc, offset, rails, stripsOf, along } from './palmiers-plan.js';

const W = makeFrame([0, 0], [1, 0], [0, 1]), UP = [0, 1, 0], DOWN = [0, -1, 0];
export const apFrame = () => W;
const K = {
  rim: rgb('#aab2bb'), rimD: rgb('#858f99'), conc: rgb('#a5a7a6'), concD: rgb('#84878a'), green: rgb('#6f6a4c'), soil: rgb('#8a7a5e'), glass: rgb('#8b9fb6'), bar: rgb('#e6eaee'), pane: rgb('#d5dee3'), louvre: rgb('#7f98a3'), ledge: rgb('#9db0b8'), panel: rgb('#9fb6bd'),
  stone: rgb('#a9a294'), pale: rgb('#c9ccca'), steel: rgb('#8fa3ad'), dark: rgb('#353c42'), plaster: rgb('#bcb8ac'), plasterD: rgb('#8f8c83'), metal: rgb('#b7c0c8'), white: rgb('#e8ecee'), court: rgb('#5d666c'), red: rgb('#8e2430'), pink: rgb('#d98a86'), orange: rgb('#d8614a'), trunk: rgb('#5b4632'), leaf: rgb('#55803a'), leafD: rgb('#3f6a30'), leafL: rgb('#7c9f4b'), bush: rgb('#3e5f2c'), wood: rgb('#b3a893'), mesh: rgb('#3f6b4a'), iron: rgb('#6d767b'), lawn: rgb('#4f8a45'), cloth: rgb('#d9d5cd'), room: rgb('#3a4650'),
};
const flat = (P) => P.flatMap((p) => [p[0], p[1]]);
const two = (v) => (Array.isArray(v) ? v : [v, v]);
const lerp = (a, b, t) => a + (b - a) * t, on = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Upright face from a to b ([x, z]), heights at both ends or one for both. It looks to the left (side 1) or to the right (-1) of a -> b. s: { pat, u: [from, to] pattern coordinate along it, v: [height of 0, height of 1], at: metres run before a } */
function sheet(B, a, b, lo, hi, col, side, s = {}) {
  const [l0, l1] = two(lo), [h0, h1] = two(hi), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1e-3 || (h0 - l0 < 1e-3 && h1 - l1 < 1e-3)) return;
  const pat = B.pat, uvp = B.uvp, at = (p) => ((p[0] - a[0]) * dx + (p[2] - a[1]) * dz) / L; B.pat = s.pat ?? pat;
  B.uvp = (p) => [s.u ? lerp(s.u[0], s.u[1], at(p) / L) : (s.at ?? 0) + at(p), s.v ? (p[1] - s.v[0]) / (s.v[1] - s.v[0]) : p[1]];
  const n = [side * dz, 0, -side * dx], P = [a[0], l0, a[1]], Q = [b[0], l1, b[1]], R = [b[0], h1, b[1]], S = [a[0], h0, a[1]];
  if (h0 - l0 < 1e-3) B.otri(P, Q, R, col, n); else if (h1 - l1 < 1e-3) B.otri(P, Q, S, col, n); else B.oquad(P, Q, R, S, col, n);
  B.pat = pat; B.uvp = uvp;
}
/** Sheets along a line; heights by function of the point's number or constant */
const curtain = (B, P, lo, hi, col, side, s = {}) => { let at = 0; const f = (v, i) => (typeof v === 'function' ? v(i) : v); for (let i = 0; i + 1 < P.length; i++) { sheet(B, P[i], P[i + 1], [f(lo, i), f(lo, i + 1)], [f(hi, i), f(hi, i + 1)], col, side, { ...s, at }); at += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); } };
/** Level or sloping strip between two lines with as many points */
const strip = (B, P, Q, y, col, dir = UP) => { const f = (v, i) => (typeof v === 'function' ? v(i) : v); for (let i = 0; i + 1 < P.length; i++) { const y0 = f(y, i), y1 = f(y, i + 1); B.oquad([P[i][0], y0, P[i][1]], [P[i + 1][0], y1, P[i + 1][1]], [Q[i + 1][0], y1, Q[i + 1][1]], [Q[i][0], y0, Q[i][1]], col, dir); } };
/** Surface over a plan; y: height or function (x, z), then in triangles with sides of at most `m` metres that meet without gaps, softly shaded */
function plate(B, P, y, col, { dir = UP, m = 3, pat = B.pat } = {}) {
  const I = earcut(flat(P)), f = typeof y === 'function' ? y : null, V = P.map((p) => [p[0], f ? f(p[0], p[1]) : y, p[1]]), old = [B.pat, B.uvp, B.np]; B.pat = pat; B.uvp = (p) => [p[0], p[2]];
  if (f) { // (a corner keeps the normal somebody asked for: up to six triangles share it)
    const e = 0.8, up = Math.sign(dir[1]), far = m * m, long = (a, b) => (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2 > far, mid = (a, b) => { const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2; return [x, f(x, z), z]; };
    B.np = (p) => { if (p.n) return p.n; const a = f(p[0] - e, p[2]) - f(p[0] + e, p[2]), c = f(p[0], p[2] - e) - f(p[0], p[2] + e), l = Math.hypot(a, 2 * e, c) * up; return p.n = [a / l, 2 * e / l, c / l]; };
    // every side that is too long is halved, for both its triangles
    const cut = (a, b, c, left) => {
      let ab = long(a, b), bc = long(b, c), ca = long(c, a); const n = ab + bc + ca; if (!n || !left) { B.otri(a, b, c, col, dir); return; } left--;
      if (n === 3) { const p = mid(a, b), q = mid(b, c), r = mid(c, a); cut(a, p, r, left); cut(p, b, q, left); cut(r, q, c, left); cut(p, q, r, left); return; }
      while (n === 1 ? !ab : ca) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; } const p = mid(a, b);
      if (n === 1) { cut(a, p, c, left); cut(p, b, c, left); } else { const q = mid(b, c); cut(p, b, q, left); cut(a, p, q, left); cut(a, q, c, left); }
    };
    for (let i = 0; i < I.length; i += 3) cut(V[I[i]], V[I[i + 1]], V[I[i + 2]], 8);
  } else for (let i = 0; i < I.length; i += 3) B.otri(V[I[i]], V[I[i + 1]], V[I[i + 2]], col, dir);
  [B.pat, B.uvp, B.np] = old;
}
/** Wall with a top: line, thickness to its right, height of the top, how far down on either side */
function kerb(B, P, w, y, col, left, right = left) { const Q = offset(P, w), f = (i) => (typeof y === 'function' ? y(i) : y); strip(B, P, Q, y, col); if (left) curtain(B, P, (i) => f(i) - left, y, col, 1); if (right) curtain(B, Q, (i) => f(i) - right, y, col, -1); }

export function buildPalmiers(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', ctx = { B, near }; B.F = W; B.use('stone'); B.pat = -1;
  fronts(ctx); slots(ctx); gallery(ctx); roofs(ctx); west(ctx); wells(ctx); street(ctx); outside(ctx); if (near) garden(ctx);
  B.F = W; B.use('stone'); B.pat = 0;
}

const BAND = 0.52;
/** The three fronts of the court: panes between bands of louvres, a ledge over every storey, panels up to the coping */
function fronts({ B, near }) {
  const Y = AP.floors, e = 0.012;
  for (const [n, k] of ['ne', 's', 'w'].entries()) {
    const A = angles(k, near ? 1.42 : 4.3), pan = near ? 1 : 3;
    for (let i = 0; i + 1 < A.length; i++) {
      const a = A[i], b = A[i + 1], step = b - a < 0.2, r = [rimAt(k, a + e)[0], rimAt(k, b - e)[0]], low = Math.min(...r), id = 40 * n + i * pan; if (step) { ends({ B }, k, (a + b) / 2, rimAt(k, a), rimAt(k, b)); continue; }
      for (let s = 0; s < Y.length && Y[s] < low - 0.12; s++) {
        const y0 = Y[s], y1 = Y[s + 1] ?? 999, off = s * AP.step, p = onArc(k, a, off), q = onArc(k, b, off); B.use('stone');
        if (y1 > low + 0.01) { // the last one, up to the coping: panels, over panes where it is high enough
          const t = r.map((v) => v - 0.05), g = Math.min(...t) - 0.6 > y0 + 0.9 ? t.map((v) => v - 0.6) : [y0, y0]; if (g[0] > y0) sheet(B, p, q, y0, g, K.pane, 1, { pat: CURTAIN, u: [id, id + pan], v: [y0, y0 + 2.1] }); sheet(B, p, q, g, t, K.panel, 1, { pat: PANEL, u: [1.16 * id, 1.16 * (id + pan)] });
          break;
        }
        sheet(B, p, q, y0, y1 - BAND, K.pane, 1, { pat: CURTAIN, u: [id, id + pan], v: [y0, y1 - BAND] }); const c = (v, o) => onArc(k, v, off + o); sheet(B, c(a, -0.04), c(b, -0.04), y1 - BAND, y1 - 0.04, K.louvre, 1, { pat: LOUVRE });
        if (near) { // grating to clean the panes from, posts
          strip(B, [c(a, -0.3), c(b, -0.3)], [c(a, AP.step), c(b, AP.step)], y1, K.ledge); strip(B, [c(a, -0.3), c(b, -0.3)], [c(a, 0), c(b, 0)], y1 - 0.06, K.rimD, DOWN); sheet(B, c(a, -0.3), c(b, -0.3), y1 - 0.06, y1, K.rim, 1);
          B.use('paint'); const w = ((0.03 / AP.arcs[k].r) * 180) / Math.PI, m = (v, o) => onArc(k, v, off + o); sheet(B, m(a - w, -0.06), m(a + w, -0.06), y0, y1 - BAND, K.steel, 1); for (const v of [-w, w]) sheet(B, m(a + v, -0.06), m(a + v, 0), y0, y1 - BAND, K.steel, v < 0 ? 1 : -1);
        } else strip(B, [p, q], [c(a, AP.step), c(b, AP.step)], y1, K.ledge);
      }
    }
    // coping
    B.use('stone'); const R = A.map((a, i) => rimAt(k, a + (i ? -1e-6 : 0))), I = A.map((a, i) => onArc(k, a, R[i][1])), O = A.map((a, i) => onArc(k, a, R[i][2])), y = (i) => R[i][0];
    strip(B, I, O, y, K.rim); curtain(B, I, (i) => R[i][0] - 0.3, y, K.rim, 1); curtain(B, O, (i) => R[i][0] - 0.75, y, K.rim, -1); if (near) strip(B, I, A.map((a, i) => onArc(k, a, R[i][1] + 0.3)), (i) => R[i][0] - 0.3, K.rimD, DOWN);
  }
  B.use('paint'); for (const a of AP.fins) { // white fins up the north-east front
    const [y, r] = rimAt('ne', a), w = (0.11 / 44) * 57.3, y0 = AP.gallery.out, r1 = r + 0.15; for (const v of [-w, w]) { const p = onArc('ne', a + v, -0.4), q = onArc('ne', a + v, 0.1), s = onArc('ne', a + v, r1), u = onArc('ne', a + v, r1 - 0.5), t = onArc('ne', a, 0), o = onArc('ne', a + v * 2, 0); B.oquad([p[0], y0, p[1]], [q[0], y0, q[1]], [s[0], y + 0.05, s[1]], [u[0], y + 0.05, u[1]], K.white, [o[0] - t[0], 0, o[1] - t[1]]); }
    const [p, q] = [-w, w].map((v) => [onArc('ne', a + v, -0.4), onArc('ne', a + v, r1 - 0.5)]); B.oquad([p[0][0], y0, p[0][1]], [q[0][0], y0, q[0][1]], [q[1][0], y + 0.05, q[1][1]], [p[1][0], y + 0.05, p[1][1]], K.white, [-1, 0.3, 1]);
  }
  B.use('stone');
}
/** Where a rim steps from one height to another: the ends of the upper storeys */
function ends({ B }, k, a, p, q) {
  const [lo, hi] = p[0] < q[0] ? [p, q] : [q, p], side = p[0] < q[0] ? -1 : 1, Y = AP.floors; // (it looks to the lower part)
  for (let s = 0; s < Y.length; s++) { const y0 = Math.max(Y[s], lo[0] - 1), y1 = Math.min(Y[s + 1] ?? 999, hi[0] - 0.05); if (y1 > y0) sheet(B, onArc(k, a, s * AP.step), onArc(k, a, hi[2]), y0, y1, K.panel, side, { pat: PANEL }); }
}

/** The dark slots in the corners with their stairs */
function slots({ B, near }) {
  const A = AP.arcs, Y = AP.floors, y0 = AP.gallery.out;
  for (const [n, from, to] of [['e', ['ne', A.ne.a[1]], ['s', A.s.a[0]]], ['sw', ['s', A.s.a[1]], ['w', A.w.a[0]]], ['n', ['w', A.w.a[1]], ['ne', A.ne.a[0]]]]) {
    const S = AP.slots[n], I = n === 'n' ? S.in : S.in, P = [onArc(...from), ...I, onArc(...to)], top = Math.max(...[from, to].map(([k, a]) => rimAt(k, a)[0])); B.use('stone');
    plate(B, P, y0 + 0.04, K.dark); for (const [lo, hi, f] of [[y0, y0 + 3, 0.35], [y0 + 3, top - 2, 0.6], [top - 2, top, 1]]) if (hi > lo) curtain(B, I, lo, hi, scale(K.court, f), 1);
    for (const [[k, a], side] of [[from, -1], [to, 1]]) for (let s = 0; s < Y.length && Y[s] < top; s++) sheet(B, onArc(k, a, s * AP.step), onArc(k, a, rimAt(k, a)[1] + 0.02), Y[s], Math.min(Y[s + 1] ?? 99, top), scale(K.court, 0.8), side);
    strip(B, I, S.out, top, K.rim); curtain(B, S.out, top - 0.75, top, K.rim, -1); curtain(B, I, top - 0.25, top + 0.001, K.rim, 1);
    if (!near) continue; // landings of grating at every storey, flights between them
    B.use('paint'); const m = Math.floor(I.length / 2), c = on(I[0], I[m - 1] ?? I[0], 0.5), d = on(I.at(-1), I[m] ?? I.at(-1), 0.5), a = on(on(P[0], P.at(-1), 0.12), c, 0.5), b = on(on(P[0], P.at(-1), 0.88), d, 0.5); // (they keep to the back of the slot)
    let last = y0 + 0.05;
    for (let s = 1; s < Y.length && Y[s] < top - 1; s++) {
      const y = Y[s], [p, q, r, t] = s % 2 ? [a, c, d, b] : [b, d, c, a], h = (v, w) => [on(p, t, v), on(q, r, v)][w]; // landing over 45 % of the way across, the flight comes up from the other side
      for (const [z, dir] of [[y, UP], [y - 0.05, DOWN]]) B.oquad([h(0, 0)[0], z, h(0, 0)[1]], [h(0.42, 0)[0], z, h(0.42, 0)[1]], [h(0.42, 1)[0], z, h(0.42, 1)[1]], [h(0, 1)[0], z, h(0, 1)[1]], K.iron, dir);
      for (const dir of [UP, DOWN]) B.oquad([h(0.42, 0)[0], y, h(0.42, 0)[1]], [h(1, 0)[0], last, h(1, 0)[1]], [on(h(1, 0), h(1, 1), 0.6)[0], last, on(h(1, 0), h(1, 1), 0.6)[1]], [on(h(0.42, 0), h(0.42, 1), 0.6)[0], y, on(h(0.42, 0), h(0.42, 1), 0.6)[1]], K.concD, dir);
      railing({ B, near: false }, W, [h(0, 0), h(0.42, 0)], y, 1, K.steel); last = y;
    }
  }
  B.use('stone');
}

/** The glass gallery round the garden: roof with white bars, its rim, the panes to the garden */
function gallery({ B, near }) {
  const G = AP.gallery, along = (P, t) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const s = t * L.at(-1); let i = 0; while (i + 2 < P.length && s > L[i + 1]) i++; return on(P[i], P[i + 1], (s - L[i]) / (L[i + 1] - L[i])); };
  const y0 = G.out, y1 = G.in, at = (p, y) => [p[0], y, p[1]], cut = (p, q, t) => [lerp(p[0], q[0], t), lerp(y0, y1, t), lerp(p[1], q[1], t)];
  const bar = (p, q, w, lift = 0.05) => { const d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(...d) || 1, n = [(-d[1] / l) * w, (d[0] / l) * w], c = (v, s, h) => [v[0] + s * n[0], v[1] + h, v[2] + s * n[1]]; B.oquad(c(p, -1, lift), c(q, -1, lift), c(q, 1, lift), c(p, 1, lift), K.bar, UP); if (near) for (const s of [-1, 1]) B.oquad(c(p, s, 0), c(q, s, 0), c(q, s, lift), c(p, s, lift), K.bar, [s * n[0], 0, s * n[1]]); };
  const corner = []; for (const k of ['ne', 's', 'w']) {
    const [a0, a1] = AP.arcs[k].a, n = Math.round((((a1 - a0) * Math.PI) / 180 * AP.arcs[k].r) / (near ? G.bars : 3.3)), O = [], I = []; for (let i = 0; i <= n; i++) { O.push(onArc(k, lerp(a0, a1, i / n), 0.02)); I.push(along(G[k], i / n)); } corner.push([O[0], I[0]], [O[n], I[n]]);
    B.use('glass'); B.pat = 0; for (let i = 0; i < n; i++) B.oquad(at(O[i], y0), at(O[i + 1], y0), at(I[i + 1], y1), at(I[i], y1), mix(K.glass, K.metal, 0.35 * hash(i, k.charCodeAt(0))), UP);
    B.use('paint'); for (let i = 0; i <= n; i++) bar(at(O[i], y0), at(I[i], y1), near ? 0.04 : 0.09); for (const t of near ? [0.02, 0.48] : [0.48]) for (let i = 0; i < n; i++) bar(cut(O[i], I[i], t), cut(O[i + 1], I[i + 1], t), 0.03, 0.03);
    if (near) { B.use('stone'); B.pat = -1; for (let i = 0; i < n; i++) B.oquad(at(O[i], y0 - 0.12), at(O[i + 1], y0 - 0.12), at(I[i + 1], y1 - 0.12), at(I[i], y1 - 0.12), K.steel, DOWN); }
  }
  B.use('glass'); B.pat = 0; for (let i = 0; i < 3; i++) { const [p, q] = [corner[(2 * i + 1) % 6], corner[(2 * i + 2) % 6]]; B.oquad(at(p[0], y0), at(q[0], y0), at(q[1], y1), at([q[1][0] + 1e-3, q[1][1]], y1), K.glass, UP); if (Math.hypot(p[1][0] - q[1][0], p[1][1] - q[1][1]) > 0.1) B.otri(at(p[0], y0), at(p[1], y1), at(q[1], y1), K.glass, UP); }
  B.use('paint'); B.pat = -1; const Z = G.strip; B.oquad([Z[0] - 0.5, y1 + 0.06, Z[1]], [Z[0] + 0.5, y1 + 0.06, Z[1]], [Z[0] + 0.5, y0 + 0.14, Z[2]], [Z[0] - 0.5, y0 + 0.14, Z[2]], K.white, UP);
  // rim over the panes to the garden, all round; the first pieces in the north have a broad pale frame
  const R = [...G.ne, ...G.s, ...G.w.slice(1)], n = R.length; B.use('stone'); B.pat = -1;
  curtain(B, R, y1 - 0.34, y1 + 0.08, K.bar, -1); strip(B, R, offset(R, -0.16), y1 + 0.08, K.bar); strip(B, G.ne.slice(0, G.pale + 1), offset(G.ne.slice(0, G.pale + 1), -0.55), y1 + 0.09, K.bar);
  for (let i = 0; i + 1 < n; i++) { // panes: tall ones under a crossbar, posts
    const p = R[i], q = R[i + 1], g = Math.min(...[p, q].map((v) => (v[1] < AP.garden.at ? AP.garden.north : AP.garden.south))) - 0.25, m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.45)), t = 467.75; B.use('glass'); B.pat = 0; sheet(B, p, q, g, y1 - 0.34, K.room, -1);
    if (!near) continue; B.use('paint'); const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l], Q = makeFrame(p, u, [-u[1], u[0]]); for (let j = 0; j <= m; j++) box(B, Q, (l * j) / m - 0.045, (l * j) / m + 0.045, g, y1 - 0.3, 0, 0.09, K.steel, 'flr'); box(B, Q, 0, l, t, t + 0.08, 0, 0.07, K.steel, 'ftd');
  }
  B.F = W; B.use('stone'); B.pat = -1;
}

/** Planted roofs in the north, the east and the south, soil along their edges, low walls, the way down to the stairs */
function roofs({ B, near }) {
  const m = near ? 3 : 9; B.use('stone'); B.pat = -1;
  for (const [k, y] of [['north', (x, z) => roofY('north', x, z)], ['east', (x, z) => roofY('east', x, z)], ['south', southY]]) {
    const P = outline(k); plate(B, P, y, K.green, { m, pat: PLANTED }); const s = P.reduce((v, p, i) => { const q = P[(i + 1) % P.length]; return v + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, C = [...P, P[0]]; curtain(B, C, (i) => y(...C[i]) - 1.6, (i) => y(...C[i]), K.concD, s);
    for (const S of AP[k].soil ?? []) plate(B, S, (x, z) => y(x, z) + 0.06, K.soil, { m, pat: PLANTED });
  }
  for (const { p, w, y } of AP.walls) { let L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); kerb(B, offset(p, -w / 2), w, (i) => lerp(y[0], y[1], L[i] / L.at(-1)), K.rim, 2.6); }
  plate(B, AP.light.p, AP.light.y + 0.02, scale(K.conc, 0.8));
  for (const { p, down } of AP.pits) { // steps from the east end down under the roof
    const [a, b, c, d] = p, h = (q) => roofY('north', ...q), y1 = (h(c) + h(d)) / 2, y0 = y1 - down, C = [a, b, c, d, a], n = near ? 17 : 1; for (const [lo, hi, f] of [[0, 1.2, 0.25], [1.2, 2.4, 0.5], [2.4, 9, 0.85]]) curtain(B, C, y0 + lo, (i) => Math.max(y0 + lo, Math.min(y0 + hi, h(C[i]) + 0.12)), scale(K.conc, f), -1);
    kerb(B, offset(C, -0.28), 0.28, (i) => h(C[i % 4]) + 0.14, K.rim, 0.3, 0); const l = 0.86, q = (t, s) => (s ? on(b, c, 1 - l * t) : on(a, d, 1 - l * t));
    for (let i = 0; i < n; i++) { const y = y1 - (down * (i + 1)) / n, t0 = i / n, t1 = (i + 1) / n, k = scale(K.conc, lerp(0.8, 0.18, t1)); const v = (t, s, z) => [q(t, s)[0], z, q(t, s)[1]]; if (n === 1) { B.oquad(v(0, 0, y1), v(0, 1, y1), v(1, 1, y0), v(1, 0, y0), k, UP); break; } B.oquad(v(t0, 0, y), v(t0, 1, y), v(t1, 1, y), v(t1, 0, y), k, UP); B.oquad(v(t0, 0, y + down / n), v(t0, 1, y + down / n), v(t0, 1, y), v(t0, 0, y), scale(k, 0.8), [a[0] - d[0], 0, a[1] - d[1]]); }
    plate(B, p, y0, scale(K.conc, 0.12));
  }
}

/** Windows in rows on a plain wall, for the sides to the yards */
function rows({ B }, a, b, lo, hi, side, col = K.plaster) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / 2.4), Y = AP.floors; sheet(B, a, b, lo, hi, col, side); if (!n) return;
  for (const y of [465.6, ...Y.slice(0, -1)]) { if (y + 2.2 > hi || y < lo - 0.3) continue; const d = [b[0] - a[0], b[1] - a[1]], o = [(side * d[1]) / L * 0.03, (-side * d[0]) / L * 0.03]; for (let i = 0; i < n; i++) { const m = (i + 0.5) / n, w = 0.7 / L, p = on(a, b, m - w), q = on(a, b, m + w); sheet(B, [p[0] + o[0], p[1] + o[1]], [q[0] + o[0], q[1] + o[1]], y + 0.75, y + 2.1, K.pane, side, { pat: WIN, u: [i * 2 + Math.round(y), i * 2 + 1 + Math.round(y)], v: [y + 0.75, y + 2.1] }); } }
}
/** West block with its coping, the metal roofs along it and on the low part, the walls to the yards */
function west(ctx) {
  const { B, near } = ctx, { roof, y, ring, metal, lift, low } = AP.west; B.use('stone'); B.pat = -1; plate(B, outline('west'), roof, K.green, { pat: PLANTED });
  const N = [onArc('w', 198.45, 2.9), ring[0]], S = [ring.at(-1), onArc('w', 177.65, 2.9)]; kerb(B, N, 0.4, y, K.rim, 0); kerb(B, ring, 0.35, y, K.rim, 0.4, 0.1); kerb(B, offset(S, -0.4), 0.4, y, K.rim, 0);
  sheet(B, N[0], N[1], [481.2, 480.9], y, K.panel, -1, { pat: PANEL }); sheet(B, N[1], metal.ring[0], 480.9, metal.y, K.panel, -1, { pat: PANEL }); rows(ctx, S[0], S[1], 476, y, -1, K.panel);
  plate(B, metal.ring, metal.y, K.metal, { pat: PANEL }); B.use('glass'); B.pat = 0; plate(B, lift.ring, lift.y, K.glass); B.use('stone'); B.pat = -1;
  const P = [[-325.8, -513.8], [-327.2, -509.2], [-328, -504.7], [-330.1, -504.9], [-330.7, -497.6]]; for (let i = 0; i + 1 < P.length; i++) rows(ctx, P[i], P[i + 1], 464, metal.y, -1); kerb(B, P, 0.12, metal.y + 0.06, K.rim, 0.2, 0);
  const L = [[-330.7, -497.6], [-330.7, -495.0], [-328, -495.0], [-326.8, -495.0]]; B.use('glass'); B.pat = 0; curtain(B, L.slice(0, 3), 465, lift.y, K.room, -1); B.use('paint'); for (const p of L.slice(0, 3)) box(B, W, p[0] - 0.06, p[0] + 0.06, 465, lift.y + 0.02, p[1] - 0.06, p[1] + 0.06, K.steel, 'fblr'); if (near) for (const z of AP.floors.slice(0, -1)) for (let i = 0; i < 2; i++) sheet(B, L[i], L[i + 1], z, z + 0.1, K.steel, -1);
  B.use('stone'); sheet(B, L[2], L[3], 464, metal.y, K.plaster, -1);
  plate(B, AP.west.slab.ring, AP.west.slab.y, K.conc); const D = [...AP.west.slab.ring, AP.west.slab.ring[0]]; curtain(B, D, AP.west.slab.y - 0.3, AP.west.slab.y, K.concD, 1);
  const V = low.wall; for (let i = 0; i + 1 < V.length; i++) rows(ctx, V[i], V[i + 1], 464, southY(...on(V[i], V[i + 1], 0.5)) + 0.02, -1); kerb(B, V, 0.3, (i) => southY(...V[i]) + 0.35, K.rim, 0.4, 0.35);
  const lowY = (x, z) => 476.73 + 0.21 * (x + 327.3) - 0.04 * (z + 485.6), R = low.ring, C = [...R, R[0]]; for (const [h, dir] of [[0.1, UP], [-0.02, DOWN]]) plate(B, R, (x, z) => lowY(x, z) + h, dir === UP ? K.metal : K.rimD, { dir, m: near ? 4 : 20, pat: -1 }); curtain(B, C, (i) => lowY(...C[i]) - 0.02, (i) => lowY(...C[i]) + 0.1, K.rim, -1);
  if (near) for (let i = 1; i < 12; i++) { const t = i / 12, a = t < 0.48 ? on(R[0], R[5], t / 0.48) : on(R[5], R[4], (t - 0.48) / 0.52), b = t < 0.52 ? on(R[1], R[2], t / 0.52) : on(R[2], R[3], (t - 0.52) / 0.48); const z = (p) => lowY(...p) + 0.16; B.oquad([a[0], z(a), a[1] - 0.05], [b[0], z(b), b[1] - 0.05], [b[0], z(b), b[1] + 0.05], [a[0], z(a), a[1] + 0.05], K.bar, UP); }
  B.use('paint'); for (const t of [0.04, 0.35, 0.66, 0.96]) { const p = t < 0.48 ? on(R[0], R[5], t / 0.48) : on(R[5], R[4], (t - 0.48) / 0.52); box(B, W, p[0] + 0.1, p[0] + 0.2, 468, lowY(...p), p[1] - 0.05, p[1] + 0.05, K.steel, 'fblr'); } B.use('stone');
}

const DEPTH = { near: [[0.5, 1], [1.6, 0.5], [4, 0.2], [30, 0.06]], far: [[1.2, 0.9], [30, 0.15]] };      // how dark a shaft is: [down to, brightness]
/** Light wells: rim of concrete level with the ground, wall of the hotel on the chord with its windows, both darker with the depth, floor; glass over the two in the east (one half open, over a small court) */
function wells({ B, near }) {
  const shaft = (P, top, y0, col, side) => { let d0 = 0; for (const [d, k] of near ? DEPTH.near : DEPTH.far) { const a = d0; curtain(B, P, (i) => Math.max(y0, top(i) - d), (i) => Math.max(y0, top(i) - a), scale(col, y0 > 475 ? Math.max(0.55, k) : k), side); d0 = d; } };
  for (const w of Object.values(AP.wells)) {
    const n = near ? 16 : 6, y0 = w.floor ?? AP.floor, O = wellArc(w, n), I = wellArc(w, n, w.r - AP.ringW), y = (i) => along(w.ring, i / n), [a, b] = w.chord, s = (O[0][0] - w.o[0]) * (O[1][1] - w.o[1]) - (O[0][1] - w.o[1]) * (O[1][0] - w.o[0]) > 0 ? 1 : -1, m = near ? w.wall.length - 1 : 2, h = (i) => along(w.wall, i / m), E = Array.from({ length: m + 1 }, (_, i) => on(a, b, i / m)), L = Math.hypot(b[0] - a[0], b[1] - a[1]); B.use('stone'); B.pat = -1;
    strip(B, O, I, y, K.conc); curtain(B, O, (i) => y(i) - 0.5, y, K.concD, s); shaft(I, y, y0, K.conc, -s); plate(B, [...I, b, a], y0, scale(K.conc, w.floor ? 0.62 : 0.08));
    const back = offset(E, -s * AP.chordW); strip(B, E, back, h, K.conc); curtain(B, back, (i) => h(i) - 0.5, h, K.concD, -s); shaft(E, h, y0, K.plaster, s);
    if (near) for (const [k, q] of [[1, 2.4], [0.4, 5.1], [0.15, 7.8]]) for (let i = 0, c = Math.round(L / 1.9); i < c; i++) { const p = on(a, b, (i + 0.2) / c), r = on(a, b, (i + 0.8) / c), t = along(w.wall, (i + 0.5) / c) - q, N = [((b[1] - a[1]) / L) * s * 0.03, (-(b[0] - a[0]) / L) * s * 0.03]; if (t > y0 - 0.05) sheet(B, [p[0] + N[0], p[1] + N[1]], [r[0] + N[0], r[1] + N[1]], t, t + 1.5, scale(K.pane, (w.floor ? 0.9 : 0.7) * k), s, { pat: WIN, u: [i + 7 * q, i + 1 + 7 * q], v: [t, t + 1.5] }); }
    if (w.behind) { // the wall of the terrace behind the rim, and a little glass under it
      const { from, to, w: d, y: t } = w.behind, k = near ? 9 : 4, at = (r) => Array.from({ length: k + 1 }, (_, i) => { const v = ((from + ((to - from) * i) / k) * Math.PI) / 180; return [w.o[0] + r * Math.cos(v), w.o[1] + r * Math.sin(v)]; }), Q = at(w.r); strip(B, Q, at(w.r + d), t, K.conc); curtain(B, Q, t - 2.3, t, K.concD, -1);
      const r = w.r - AP.ringW + 0.02, z = w.o[1] - r * 0.86, X = Math.sqrt(r * r - (z - w.o[1]) ** 2), T = [[w.o[0] - X, z], ...wellArc(w, 24, r).filter((p) => p[1] < z), [w.o[0] + X, z]]; B.use('glass'); B.pat = 0; plate(B, T, along(w.ring, 0.5) - 0.02, K.glass); B.use('stone'); B.pat = -1;
    }
    if (!w.glass) continue; // glass on steel bars
    const g = (x, z) => along(w.glass, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L / L), G = w.bar ? [...I.filter((p) => p[0] > w.bar[0][0] + 0.1), b, w.bar[1], w.bar[0]] : [...I, b, a]; B.use('glass'); B.pat = 0; plate(B, G, g, mix(K.room, K.glass, 0.35), { m: near ? 2.4 : 30 });
    B.use('paint'); const H = w.bar ? 3 : 7; if (near) for (let i = w.bar ? 0 : 1; i < H + (w.bar ? 1 : 0); i++) { const t = w.bar ? 0.55 + 0.45 * (i / H) : i / H, p = on(a, b, t), u = [((b[1] - a[1]) / L) * s, (-(b[0] - a[0]) / L) * s]; let q = 0; while (Math.hypot(p[0] + u[0] * (q + 0.2) - w.o[0], p[1] + u[1] * (q + 0.2) - w.o[1]) < w.r - AP.ringW && q < 12) q += 0.2; const e = [p[0] + u[0] * q, p[1] + u[1] * q], v = [((b[0] - a[0]) / L) * 0.035, ((b[1] - a[1]) / L) * 0.035]; B.oquad([p[0] - v[0], g(...p) + 0.05, p[1] - v[1]], [p[0] + v[0], g(...p) + 0.05, p[1] + v[1]], [e[0] + v[0], g(...e) + 0.05, e[1] + v[1]], [e[0] - v[0], g(...e) + 0.05, e[1] - v[1]], K.steel, UP); }
    B.use('stone'); B.pat = -1; if (w.bar) kerb(B, offset(w.bar, -0.2), 0.4, along(w.ring, 0.5), K.conc, 2.6, 2.6); for (const r of w.ribs ?? []) kerb(B, offset(r, -0.15), 0.3, (i) => g(...r[i]) + 0.16, K.conc, 0.2, 0.2);
  }
  B.use('stone'); B.pat = -1; for (const { p, floor, y } of AP.yards) { const C = [...p, p[0]], s = p.reduce((v, q, i) => { const r = p[(i + 1) % p.length]; return v + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1; plate(B, p, floor, scale(K.conc, 0.55)); const t = (i) => y[i % p.length]; curtain(B, C, floor, t, scale(K.conc, 0.75), -s); const D = offset(C, s * -0.28); strip(B, C, D, t, K.conc); curtain(B, D, (i) => t(i) - 0.6, t, K.concD, s); }
}

/** The house on the street: planted roof with its boxes, glass fan and hatch; its back over the low roofs, storeys stepped like the court's */
function street(ctx) {
  const { B, near } = ctx, S = AP.street, P = S.back, Y = AP.floors, y = S.y; B.use('stone'); B.pat = -1; plate(B, [...S.front, ...[...P].reverse()], y, K.green, { pat: PLANTED });
  const top = y + 0.1, E = [P.at(-1), S.front.at(-1)], pan = (a, b, y0, y1, u, n) => { sheet(B, a, b, y0, y1 - BAND, K.pane, 1, { pat: CURTAIN, u: [u, u + n], v: [y0, y1 - BAND] }); sheet(B, a, b, y1 - BAND, y1, K.louvre, 1, { pat: LOUVRE }); };
  kerb(B, [...P, E[1]], 0.55, top, K.rim, 0.45, 0.12); let u = 0;
  for (const [i0, i1, out] of [...S.ledges.map((r) => [...r, true]), [S.fan.from, S.ledges[1][0], false]]) { // over the low roofs two storeys of glass, the lower one further out under a ledge; the bay is glass from edge to floor
    const R = P.slice(i0, i1 + 1), up = out ? offset(R, -0.2) : R, dn = out ? offset(R, -0.62) : R;
    for (let i = 0; i + 1 < R.length; i++) { const n = Math.max(1, Math.round(Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]) / 1.42)); pan(up[i], up[i + 1], 479.75, top - 0.4, u, n); pan(dn[i], dn[i + 1], 477.0, 479.75, u, n); u += n; if (R[i + 1][0] < -317) rows(ctx, dn[i], dn[i + 1], 463.5, 477, 1); }
    if (!out) continue; strip(B, offset(R, -0.85), R, 479.75, K.ledge); if (near) curtain(B, offset(R, -0.85), 479.69, 479.75, K.rim, 1);
    for (const [k, side] of [[0, -1], [R.length - 1, 1]]) { sheet(B, R[k], dn[k], 477.0, 479.75, K.panel, -side, { pat: PANEL }); sheet(B, R[k], up[k], 479.75, top - 0.4, K.panel, -side, { pat: PANEL }); } // its ends
  }
  for (let i = S.yard; i + 1 < P.length; i++) rows(ctx, P[i], P[i + 1], 463.5, top - 0.4, 1); // down into the deep yard
  sheet(B, E[0], E[1], S.end, top - 0.4, K.plaster, 1); sheet(B, S.front.at(-2), E[1], S.end, top, K.plaster, -1); strip(B, [S.front.at(-2), E[1]], [on(S.front.at(-2), P.at(-1), 0.03), on(E[1], P.at(-1), 0.03)], top, K.rim);
  const F = S.fan, O = P.slice(F.from, F.to + 1), q = O.length - 1; B.use('glass'); B.pat = 0; for (let i = 0; i < q; i++) B.oquad([O[i][0], F.y + 0.01, O[i][1]], [O[i + 1][0], F.y + 0.01, O[i + 1][1]], [F.in[i + 1][0], F.y + 0.01, F.in[i + 1][1]], [F.in[i][0], F.y + 0.01, F.in[i][1]], K.glass, UP); plate(B, S.hatch.p, S.hatch.y, K.glass);
  B.use('paint'); B.pat = -1; for (let i = 0; i <= q; i++) { const a = O[i], b = F.in[i], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), v = [(-d[1] / l) * 0.05, (d[0] / l) * 0.05]; B.oquad([a[0] - v[0], F.y + 0.05, a[1] - v[1]], [a[0] + v[0], F.y + 0.05, a[1] + v[1]], [b[0] + v[0], F.y + 0.05, b[1] + v[1]], [b[0] - v[0], F.y + 0.05, b[1] - v[1]], K.bar, UP); } B.use('stone'); kerb(B, F.in, 0.4, F.y + 0.06, K.rim, 0.3);
  curtain(B, [...S.hatch.p, S.hatch.p[0]], y, S.hatch.y, K.rim, 1);
  for (const { p, y: t } of S.boxes) { const C = [...p, p[0]]; plate(B, p, t - 0.05, K.green, { pat: PLANTED }); curtain(B, C, y - 0.1, t, K.plaster, 1); strip(B, C, offset(C, 0.32), t, K.rim); if (near) curtain(B, offset(C, 0.32), t - 0.06, t, K.rim, -1); }
}

/** Wall round the deep yard in the east; yards and shafts cut into the hill; the covered walk of the school; railings and fences */
function outside({ B, near }) {
  B.use('stone'); B.pat = -1; const E = AP.end; kerb(B, E, 0.48, 477.32, K.rim, 0, 0.5); for (let i = 0; i + 1 < E.length; i++) rows({ B }, E[i], E[i + 1], 463.5, 477.3, 1, K.conc);
  const C = AP.courts, deep = (P, y0, top, side) => { let d0 = 0; for (const [d, k] of near ? DEPTH.near : DEPTH.far) { const a = d0; curtain(B, P, (i) => Math.max(y0, top(i) - d), (i) => Math.max(y0, top(i) - a), scale(K.stone, lerp(k, 1, 0.45)), side); d0 = d; } };
  for (const { p, y } of C.floors) plate(B, p, y, scale(K.conc, y > 470 ? 0.3 : 0.9)); sheet(B, C.front.p[0], C.front.p[1], C.front.y0, C.front.y, scale(K.stone, 0.6), -1);
  for (const { p, y0, y } of C.walls) { const top = (i) => y[i] + 0.06; deep(p, y0, top, -1); strip(B, p, offset(p, -0.32), top, K.conc); curtain(B, offset(p, -0.32), (i) => y[i] - 0.5, top, K.concD, 1); }
  const G = C.bank, gy = (x) => { const [a, b, c] = G.y; return x < b[0] ? lerp(a[1], b[1], Math.max(0, (x - a[0]) / (b[0] - a[0]))) : lerp(b[1], c[1], Math.min(1, (x - b[0]) / (c[0] - b[0]))); }; plate(B, G.p, (x) => gy(x), K.green, { m: near ? 1.6 : 6, pat: PLANTED });
  if (near) { B.use('paint'); for (const [x, z, r] of G.shrubs) shrub(B, x, z, gy(x), r); B.use('stone'); B.pat = -1; }
  const N = AP.next, turn = (P) => (P.reduce((v, p, i) => { const q = P[(i + 1) % P.length]; return v + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1); // the neighbours
  for (const t of N.tower) { const h = (x, z) => (t.slope ? Math.min(t.top, Math.max(t.y, t.y + t.slope * (t.z - z))) : t.y), c = [...t.p, t.p[0]]; plate(B, t.p, t.slope ? h : t.y, t.slope ? K.metal : K.pale, { m: near ? 1.5 : 9 }); curtain(B, c, N.foot, (i) => h(...c[i]), K.pale, turn(t.p)); }
  plate(B, N.lawn.p, N.lawn.y, K.lawn, { pat: PLANTED }); for (const dir of [UP, DOWN]) plate(B, N.awning.p, N.awning.y - (dir === UP ? 0 : 0.05), K.cloth, { dir }); { const c = [...N.awning.p, N.awning.p[0]]; curtain(B, c, N.awning.y - 0.3, N.awning.y, K.cloth, turn(N.awning.p)); }
  sheet(B, ...N.screen.p, N.screen.y0, N.screen.y, K.wood, -1, { pat: LOUVRE }); sheet(B, ...N.screen.p, N.screen.y0, N.screen.y, K.wood, 1, { pat: LOUVRE });
  { const [a, b] = N.slats.y, h = (x) => lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); for (const dir of [UP, DOWN]) plate(B, N.slats.p, (x) => h(x) - (dir === UP ? 0 : 0.06), K.white, { dir, m: 9, pat: LOUVRE }); }
  if (near) for (const [x, z] of [...N.awning.p, ...N.slats.p]) box(B, W, x - 0.04, x + 0.04, 479, 481.5, z - 0.04, z + 0.04, K.steel, 'fblr');
  B.use('stone'); B.pat = -1; const H = AP.walk, R = H.ring, Q = [...R, R[0]]; plate(B, R, H.y, K.pale); plate(B, R, H.y - 0.28, K.concD, { dir: DOWN }); curtain(B, Q, H.y - 0.28, H.y, K.pale, -1); for (let i = 0; i < H.posts; i++) for (const w of near ? [0, 1] : [0]) { const P = R.slice(0, 5), t = (i + 0.5 * w + 0.12) / H.posts, l = P.slice(1).map((q, j) => Math.hypot(q[0] - P[j][0], q[1] - P[j][1])), L = l.reduce((v, q) => v + q, 0); let s = t * L, j = 0; while (j < 3 && s > l[j]) s -= l[j++]; const c = on(P[j], P[j + 1], Math.min(1, s / l[j])); box(B, W, c[0] - 0.09, c[0] + 0.09, H.y0 - 0.1, H.y - 0.28, c[1] - 0.45, c[1] - 0.27, K.steel, 'fblr'); }
  for (const r of rails()) if (near) railing({ B, near }, W, r.p, 0, r.h, r.mesh ? K.mesh : K.iron, r.mesh ? 0.22 : 0.14); else { const p = r.p.filter((_, i) => i % 2 === 0 || i === r.p.length - 1); B.use('paint'); curtain(B, p, (i) => p[i][2] + r.h - 0.07, (i) => p[i][2] + r.h, r.mesh ? K.mesh : K.iron, 1); } B.use('stone');
}

/** Palms, umbrellas and the wooden fan in the garden */
function garden({ B }) {
  const g = (z) => (z < AP.garden.at ? AP.garden.north : AP.garden.south), cloth = (P, top, col) => P.forEach((p, i) => { const q = P[(i + 1) % P.length], out = [(p[0] + q[0]) / 2 - top[0], 0.5, (p[2] + q[2]) / 2 - top[2]], k = i % 2 ? col : scale(col, 0.93); B.otri(p, q, top, k, [out[0], 1.5, out[2]]); B.otri([p[0], p[1] - 0.02, p[2]], [q[0], q[1] - 0.02, q[2]], [top[0], top[1] - 0.02, top[2]], scale(col, 0.5), DOWN); B.oquad(p, q, [q[0], q[1] - 0.16, q[2]], [p[0], p[1] - 0.16, p[2]], k, out); });
  B.use('paint'); B.pat = -1; B.F = W; const mast = (x, z, h) => box(B, W, x - 0.03, x + 0.03, g(z) - 0.1, g(z) + h, z - 0.03, z + 0.03, K.steel, 'fblr');
  for (const [x, z] of AP.square) { const y = g(z) + 2.35, r = 1.32; cloth([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * r, y, z + b * r]), [x, y + 0.62, z], K.red); mast(x, z, 2.9); }
  for (const [x, z, o] of AP.round) { const y = g(z) + 2.3; cloth(Array.from({ length: 10 }, (_, i) => [x + 1.25 * Math.cos((i * Math.PI) / 5), y, z + 1.25 * Math.sin((i * Math.PI) / 5)]), [x, y + 0.5, z], o ? K.orange : K.pink); mast(x, z, 2.7); }
  for (const [x, z, h] of AP.palms) palm(B, x, z, g(z), h);
  for (const [x, z, r] of AP.shrubs) shrub(B, x, z, g(z), r);
  const f = AP.fan, n = 17; for (let i = 0; i <= n; i++) { const e = on(f.to[0], f.to[1], i / n), d = [e[0] - f.p[0], e[1] - f.p[1]], l = Math.hypot(...d), bow = 1 + 0.12 * Math.sin((Math.PI * i) / n), v = [(-d[1] / l) * 0.045, (d[0] / l) * 0.045], a = [f.p[0] + d[0] * 0.12, f.p[1] + d[1] * 0.12], b = [f.p[0] + d[0] * bow, f.p[1] + d[1] * bow]; for (const [y, dir] of [[f.y, UP], [f.y - 0.1, DOWN]]) B.oquad([a[0] - v[0], y, a[1] - v[1]], [a[0] + v[0], y, a[1] + v[1]], [b[0] + v[0], y, b[1] + v[1]], [b[0] - v[0], y, b[1] - v[1]], K.wood, dir); if (i % 8 === 0 || i === n) box(B, W, b[0] - 0.06, b[0] + 0.06, g(b[1]) - 0.1, f.y, b[1] - 0.06, b[1] + 0.06, K.wood, 'fblr'); }
}
/** Round bush: r wide, standing at y */
const shrub = (B, x, z, y, r) => revolve(B, x, z, [[r * 0.75, y - 0.1], [r, y + r * 0.5], [r * 0.72, y + r * 1.05], [r * 0.2, y + r * 1.3]], 9, K.bush, { rot: hash(Math.round(x * 9), Math.round(z * 9)) * 6, colFn: (i) => mix(K.bush, K.leaf, i * 0.3) });
/** Hemp palm: shaggy trunk, round fan leaves on stalks, the oldest hanging */
function palm(B, x, z, y, h) {
  const s = hash(Math.round(x * 7), Math.round(z * 5)); revolve(B, x, z, [[0.13, y - 0.1], [0.17, y + h * 0.6], [0.2, y + h - 0.1], [0.08, y + h + 0.12]], 6, K.trunk, { cap: false, rot: s });
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996 + s * 6.28, lift = 1.15 - 1.75 * (i / 16), l = 0.62 + 0.2 * hash(i, Math.round(x)), r = 0.5 + 0.1 * hash(i, 7), c = Math.cos(a), d = Math.sin(a), e = [Math.cos(lift), Math.sin(lift)], col = i < 5 ? K.leafL : i < 12 ? K.leaf : K.leafD, m = [x + c * l * e[0], y + h + l * e[1], z + d * l * e[0]];
    const tip = (t) => { const f = Math.cos(t) * r, g = Math.sin(t) * r, k = lift - 0.35 - 0.25 * Math.abs(t); return [m[0] + c * f * Math.cos(k) - d * g, m[1] + f * Math.sin(k) - 0.1 * Math.abs(g), m[2] + d * f * Math.cos(k) + c * g]; };
    for (const dir of [UP, DOWN]) B.oquad([x - d * 0.012, y + h, z + c * 0.012], [x + d * 0.012, y + h, z - c * 0.012], [m[0] + d * 0.012, m[1], m[2] - c * 0.012], [m[0] - d * 0.012, m[1], m[2] + c * 0.012], K.leafL, dir);
    for (let j = 0; j < 7; j++) { const t0 = -1.75 + (3.5 * j) / 7, t1 = t0 + 0.42, p = tip(t0), q = tip(t1), k = scale(col, 0.85 + 0.3 * hash(i, j)); B.tri(m, p, q, k); B.tri(m, q, p, scale(k, 0.8)); }
  }
}

/** What goes of the survey: everything from the roof of the street house (its front stays petit-chene.js', its short sides stay) to the edge of the hill */
export const apHide = () => [flat(AP.hide)];
export const apDetails = () => [flat(AP.hide)];
export const apAt = () => [[-300, -480], [-323, -500], [-282, -505], [-290, -480], [-320, -487], [-327, -516.6]];
/** The block, the ring walls and what stands on the roofs hold; the roofs carry (nobody should get there, but nobody falls through) */
export function apColliders() {
  const solids = [], wall = (P, w, y0, y1) => { for (let i = 0; i + 1 < P.length; i++) { const Q = offset([P[i], P[i + 1]], w); solids.push({ ring: [P[i], P[i + 1], Q[1], Q[0]], y0, y1, kind: 'wall' }); } };
  solids.push({ ring: [...outline('west').slice(0, -AP.west.ring.length), ...AP.west.metal.ring.slice(0, 1), [-327.2, -509.2], [-328, -504.7], [-330.1, -504.9], [-330.7, -497.6], [-330.7, -495.0]], y0: 460, y1: AP.west.y, kind: 'building' });
  solids.push({ ring: [...AP.street.front, ...[...AP.street.back].reverse()], y0: 460, y1: AP.street.y, kind: 'building' });
  for (const w of Object.values(AP.wells)) { const n = 10, O = wellArc(w, n), I = wellArc(w, n, w.r - AP.ringW); for (let i = 0; i < n; i++) solids.push({ ring: [O[i], O[i + 1], I[i + 1], I[i]], y0: 460, y1: along(w.ring, (i + 0.5) / n), kind: 'wall' }); }
  for (const w of Object.values(AP.wells)) wall(w.chord, 0.3, 460, Math.max(...w.wall)); wall(AP.end, 0.45, 460, 477.32); for (const { p, y } of AP.courts.walls) p.slice(1).forEach((q, i) => wall([p[i], q], -0.3, 460, Math.max(y[i], y[i + 1]))); solids.push({ ring: AP.walk.ring, y0: AP.walk.y - 0.28, y1: AP.walk.y, kind: 'building' });
  return { decks: stripsOf('north').concat(stripsOf('east'), stripsOf('south')), solids, rails: rails().flatMap((r) => r.p.slice(1).map((q, i) => ({ a: r.p[i].slice(0, 2), b: q.slice(0, 2), y0: Math.min(r.p[i][2], q[2]) - 0.4, y1: Math.max(r.p[i][2], q[2]) + r.h }))) };
}

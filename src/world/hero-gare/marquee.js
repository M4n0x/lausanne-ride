// The iron and glass roofs before the passenger building (w29), after the survey and the photos of 2020: along the wings with an arch before each western pavilion, a wide one
// before pavilion c, and the higher one of the hall whose edge swings out under three domes. Pale green cast iron with a chain of ovals (style 1 of the metal), dark ribs below,
// bell lamps. Node-safe. → ceilings for the camera: [{ u0, u1, v0, v1, y }]
import { rgb } from './geom.js';
import { faceNorth, polyDir, fbox } from './facade.js';
import { ironPlate, knob } from './fronts.js';
import { WALLS, BAYS, MARQUEE, PAIRS, HALL_BEAMS, DOME, hallEdge } from './station-plan.js';

const MC = { iron: rgb('#66796f'), dark: rgb('#262d2c'), rib: rgb('#343d3b'), glass: rgb('#5c686e'), dome: rgb('#3e4951'), low: rgb('#46525b'), under: rgb('#232928'), ring: rgb('#46524f'), lamp: rgb('#8696a3'), neck: rgb('#b9bcb8'), bulb: rgb('#fff1cf'), lead: rgb('#6b7276') };

/** v of the wall behind the roof at u (round bays included). */
function wallAt(u) {
  for (const k of ['c', 'a', 'b']) if (u > WALLS[k].w && u < WALLS[k].e) return WALLS[k].n;
  for (const b of BAYS) { const d = u - b.u; if (Math.abs(d) < b.r && (Math.cos((b.a0 + b.a1) / 2) < 0 ? d < 0.1 : d > -0.1)) return Math.min(WALLS.wing.n, b.v - Math.sqrt(b.r * b.r - d * d)); }
  return WALLS.wing.n;
}
/** Height of an arch over the roof (at u; `roof` = height of the roof there): [middle, half width, rise] or [middle, half width, 0, { R, top }] = a level vault. */
const lift = (arches, u, roof) => {
  for (const [c, w, h, o] of arches) { const d = Math.abs(u - c); if (d >= w) continue; if (o) return Math.max(0, o.top - o.R + Math.sqrt(o.R * o.R - d * d) - roof); const R = (w * w + h * h) / (2 * h); return Math.sqrt(R * R - d * d) - (R - h); }
  return 0;
};
/** Height of the glass of a roof M with its arches at (u, v). */
const height = (M, arches, u, v) => { const y = M.y + (-1 - v) * M.rise; return y + lift(arches, u, y); };

/** Edge of cast iron along a path [[u, v], …] (its outer side to the left of the way): ornamented face, mouldings above and below, dark inside. up(u, v) lifts it over an arch. */
function fascia(ctx, path, [ya, yb], { up = () => 0, style = 1 } = {}) {
  path = path.filter((p, i) => !i || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) > 0.02); const { B, near } = ctx, n = path.length, N = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), at = (i, d, y) => [path[i][0] + N[i][0] * d, y + up(...path[i]), path[i][1] + N[i][1] * d];
  let s = 0; B.use('metal');
  for (let i = 0; i + 1 < n; i++) {
    const L = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1], up(...path[i + 1]) - up(...path[i])), o = [N[i][0] + N[i + 1][0], 0, N[i][1] + N[i + 1][1]], q = (d0, y0, d1, y1, col, dir, jt = 2, uvs = null) => { B.jt = jt; polyDir(B, [at(i, d0, y0), at(i + 1, d0, y0), at(i + 1, d1, y1), at(i, d1, y1)], col, dir, uvs); };
    const t = near ? yb - 0.13 : yb - 0.06; q(0, ya + 0.04, 0, t, MC.iron, o, near ? style : 2, [[s, 0], [s + L, 0], [s + L, t - ya - 0.04], [s, t - ya - 0.04]]); s += L;
    q(-0.1, ya, 0, ya + 0.04, MC.iron, [o[0], -1, o[2]]); q(-0.12, ya, -0.12, yb, MC.dark, o.map((x) => -x)); q(-0.12, ya, -0.1, ya, MC.dark, [0, -1, 0]);
    if (near) for (const [d0, y0, d1, y1, k] of [[0, 0.13, 0.05, 0.11, -1], [0.05, 0.11, 0.055, 0.075, 0], [0.055, 0.075, 0.11, 0.045, -1], [0.11, 0.045, 0.115, 0, 0], [0.115, 0, -0.12, 0, 1]]) q(d0, yb - y0, d1, yb - y1, MC.iron, k > 0 ? [0, 1, 0] : [o[0], k * 1.5, o[2]]); else q(0, yb - 0.06, -0.12, yb, MC.iron, [0, 1, 0]);
  }
  for (const [i, d] of [[0, 1], [n - 1, -1]]) { const t = [N[i][1] * d, 0, -N[i][0] * d]; B.jt = 2; polyDir(B, [at(i, 0, ya), at(i, 0, yb), at(i, -0.12, yb), at(i, -0.12, ya)], MC.dark, t); }
  B.jt = 0;
}

/** One level roof from u0 to u1 between the wall and front(u): glass, bars, beams, lamps. */
function level(ctx, M, u0, u1, front, arches, { ribs = [], lamps = [], skipWall = false } = {}) {
  const { B, near } = ctx, y = (v) => M.y + (-1 - v) * M.rise, Y = (u, v) => height(M, arches, u, v), set = new Set([u0, u1]);
  for (const [c, w, , o] of arches) { for (let k = 0; k <= (near ? 16 : 8); k++) set.add(c - w * Math.cos((Math.PI * k) / (near ? 16 : 8))); for (const d of o?.at ?? []) { set.add(c - d); set.add(c + d); } }
  for (const b of BAYS) for (let k = -4; k <= 4; k++) set.add(b.u + (b.r * k) / 4);
  for (const k of ['a', 'b', 'c']) { set.add(WALLS[k].w); set.add(WALLS[k].e); set.add(WALLS[k].w - 0.001); set.add(WALLS[k].e + 0.001); }
  for (let k = 1; k < 5; k++) { set.add(u0 + (MARQUEE.c.corner * k) / 4); set.add(u1 - (MARQUEE.c.corner * k) / 4); }
  const U = [...set].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b).filter((u, i, l) => !i || u - l[i - 1] > 5e-4);
  for (let i = 0; i + 1 < U.length; i++) {
    const a = U[i], b = U[i + 1], e = 1e-4, [wa, wb] = [wallAt(a + e), wallAt(b - e)], [fa, fb] = [front(a), front(b)]; if (b - a < 0.002) continue;
    B.use('glazing'); B.jt = 2; polyDir(B, [[a, Y(a, wa), wa], [b, Y(b, wb), wb], [b, Y(b, fb), fb + 0.06], [a, Y(a, fa), fa + 0.06]], MC.glass, [0, 1, 0]);
    // sheet that turns up at the wall
    if (!skipWall) { B.use('metal'); B.jt = 2; polyDir(B, [[a, Y(a, wa) + 0.38, wa - 0.02], [b, Y(b, wb) + 0.38, wb - 0.02], [b, Y(b, wb - 0.42) + 0.03, wb - 0.42], [a, Y(a, wa - 0.42) + 0.03, wa - 0.42]], MC.lead, [0, 1, -0.6]); }
  }
  B.jt = 0; if (!near) return;
  const inArch = (u) => arches.some(([c, w]) => Math.abs(u - c) < w + 0.02), bar = (p, q, w, h, col = MC.rib) => B.beam(p, q, w, h, col, [0.01, 1, 0.02]);
  B.use('metal'); B.jt = 2;
  // glazing bars from the wall to the edge
  const nb = Math.round((u1 - u0) / 0.75); for (let k = 0; k <= nb; k++) { const u = Math.min(u1 - 0.05, Math.max(u0 + 0.05, u0 + ((u1 - u0) * k) / nb)); if (inArch(u)) continue; const w = wallAt(u), f = front(u); bar([u, Y(u, w) - 0.035, w], [u, Y(u, f) - 0.035, f + 0.1], 0.045, 0.06); }
  for (const [c, w] of arches) for (let k = 0; k <= 14; k++) { const u = c - w * Math.cos((Math.PI * (k + 0.0)) / 14) * 0.995, v = wallAt(u), f = front(u); bar([u, Y(u, v) - 0.035, v], [u, Y(u, f) - 0.035, f + 0.1], 0.05, 0.07); }
  // beams along the building, in the arches curved with them
  const depth = -front((u0 + u1) / 2), lines = depth > 8 ? [0.36, 0.5, 0.66, 0.84] : [0.1, 0.33, 0.57, 0.8];
  for (const t of lines) for (let i = 0; i + 1 < U.length; i++) {
    const a = U[i], b = U[i + 1]; if (b - a < 0.002 || (inArch((a + b) / 2) && t !== lines[0] && t !== lines[2])) continue; const v = -0.1 + (front((a + b) / 2) + 0.1) * t; if (v > wallAt(a + 1e-3) - 0.1 || v > wallAt(b - 1e-3) - 0.1) continue; bar([a, Y(a, v) - 0.12, v], [b, Y(b, v) - 0.12, v], 0.07, 0.12);
  }
  // cantilevers: plates that taper from the wall to the edge
  for (const u of ribs) {
    const w = wallAt(u), f = front(u) + 0.12, dw = Math.min(0.75, 0.3 + (w - f) * 0.07), P = (x, v, d) => [x, y(v) - 0.12 - d, v]; const h = 0.05;
    for (const s of [-1, 1]) polyDir(B, [P(u + s * h, w, 0), P(u + s * h, f, 0), P(u + s * h, f, 0.14), P(u + s * h, w, dw)], MC.rib, [s, 0, 0]);
    polyDir(B, [P(u - 0.09, w, dw), P(u + 0.09, w, dw), P(u + 0.09, f, 0.14), P(u - 0.09, f, 0.14)], MC.rib, [0, -1, 0]);
  }
  // bell lamps of polished metal
  for (const [u, v] of lamps) lamp(B, u, Y(u, v) - 0.12, v);
  B.jt = 0;
}
function lamp(B, u, y, v) {
  B.use('metal'); B.jt = 2; B.beam([u, y, v], [u, y - 0.36, v], 0.025, 0.025, MC.dark, [1, 0, 0]);
  const R = [[0.02, -0.34], [0.055, -0.36], [0.055, -0.45], [0.06, -0.46], [0.13, -0.51], [0.2, -0.6], [0.225, -0.69], [0.225, -0.71]], n = 10;
  for (let j = 0; j + 1 < R.length; j++) for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n, b = (2 * Math.PI * (k + 1)) / n, m = (a + b) / 2, P = (r, t, h) => [u + r * Math.cos(t), y + h, v + r * Math.sin(t)]; polyDir(B, [P(R[j][0], a, R[j][1]), P(R[j][0], b, R[j][1]), P(R[j + 1][0], b, R[j + 1][1]), P(R[j + 1][0], a, R[j + 1][1])], j < 3 ? MC.neck : MC.lamp, [Math.cos(m), (R[j + 1][0] - R[j][0]) / (R[j][1] - R[j + 1][1]), Math.sin(m)]); }
  B.use('stone'); B.jt = 0; polyDir(B, Array.from({ length: n }, (_, k) => [u + 0.16 * Math.cos((2 * Math.PI * k) / n), y - 0.67, v + 0.16 * Math.sin((2 * Math.PI * k) / n)]), MC.bulb, [0, -1, 0]); B.use('metal'); B.jt = 2;
}
/** Scroll that covers a joint of the edge. */
function boss(ctx, F, u, y0, y1) {
  if (!ctx.near) return; const { B } = ctx, c = MC.iron; B.use('metal'); B.jt = 2;
  fbox(B, F, u - 0.15, u + 0.15, y0 - 0.01, y1 + 0.08, 0, 0.13, c, 'flrdu'); fbox(B, F, u - 0.1, u + 0.1, y0 + 0.07, y1 - 0.03, 0.13, 0.15, c, 'flrdu'); fbox(B, F, u - 0.21, u + 0.21, y1 + 0.17, y1 + 0.26, -0.05, 0.17, c, 'flrdu'); fbox(B, F, u - 0.13, u + 0.13, y1 + 0.08, y1 + 0.17, -0.05, 0.12, c, 'flr');
  for (const k of [-1, 1]) { knob(B, F, u + k * 0.17, y1 + 0.13, 0.095, 0.02, 0.2, c); knob(B, F, u + k * 0.16, y0 + 0.05, 0.075, 0, 0.17, c); }
}

function wings(ctx) {
  const M = MARQUEE.wings, C = MARQUEE.c, [[wa, wb, wf], [ea, eb, ef]] = M.runs, between = (a, b) => PAIRS.north.map((c) => c + 2.255).filter((u) => u > a && u < b && u !== 0), row = (a, b, vs, step) => { const L = []; for (let u = a; u < b; u += step) for (const v of vs) L.push([u, v]); return L; };
  const run = (a, b, f, arches, o) => { level(ctx, M, a, b, () => f, arches, o); const S = new Set([a, b]); for (const [c, w] of arches) for (let k = 0; k <= (ctx.near ? 20 : 8); k++) S.add(c - w * Math.cos((Math.PI * k) / (ctx.near ? 20 : 8))); fascia(ctx, [...S].sort((p, q) => p - q).map((u) => [u, f]), M.fascia, { up: (u) => lift(arches, u) }); };
  run(wa, wb, wf, M.arches, { ribs: [0.4, 3.6, 7, 16.9, 20.5, 25.2, 30, 39.9, 42.6, ...between(45, 88)], lamps: [...row(1.6, 7, [-1.9, -4.5], 3.2), ...row(18.6, 30, [-1.9, -4.5], 3.4), ...row(41.6, 86, [-1.9, -4.5], 4.51)] });
  run(ea, C.u[0], ef, [], { ribs: [128.3, ...between(130, 172)], lamps: row(129.6, 172.5, [-1.9, -4.5], 4.51) }); run(C.u[1], eb, ef, [], { ribs: [199.8, 204.2, 208.7, 213.2], lamps: row(201, 214.5, [-1.9, -4.5], 4.51) });
  // ends: beside the bays of the hall and at both ends of the building
  for (const [u, f, d] of [[wa, wf, -1], [wb, wf, 1], [ea, ef, -1], [eb, ef, 1]]) { const w = wallAt(u) - 0.02, x = u + d * 0.012, e = f + 0.012; fascia(ctx, d > 0 ? [[x, e], [x, w]] : [[x, w], [x, e]], M.fascia); }
  for (const u of [45.5, 57.5, 71, 84.1]) boss(ctx, faceNorth(wf), u, ...M.fascia); for (const u of [130.3, 144, 157.65, 171.4, 198.8, 209]) boss(ctx, faceNorth(ef), u, ...M.fascia);
  // before pavilion c
  const [ca, cb] = C.u, r = C.corner, front = (u) => { const d = Math.min(u - ca, cb - u); return d < r ? C.front + r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : C.front; };
  level(ctx, C, ca, cb, front, [C.arch], { ribs: [174.6, 177.6, 180.4, 191.4, 194.2, 197.2], lamps: [[176.1, -4.6], [179, -4.6], [176.1, -7.6], [179, -7.6], [192.8, -4.6], [195.7, -4.6], [192.8, -7.6], [195.7, -7.6]] });
  const n = ctx.near ? 7 : 3, path = [[ca, ef + 0.5]]; for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI / 2; path.push([ca + r - r * Math.cos(t), C.front + r - r * Math.sin(t)]); } const m = ctx.near ? 24 : 10, d = C.arch[3].at[0]; for (let k = 0; k <= m; k++) path.push([C.arch[0] - d * Math.cos((Math.PI * k) / m), C.front]); for (let k = n; k >= 0; k--) { const t = (k / n) * Math.PI / 2; path.push([cb - r + r * Math.cos(t), C.front + r - r * Math.sin(t)]); } path.push([cb, ef + 0.5]);
  fascia(ctx, path, C.edge, { up: (u, v) => height(C, [C.arch], u, v) });
  return [[wa, wb, wf, 451.3], [ea, C.u[0], ef, 451.3], [ca, cb, C.front, 451.2], [C.u[1], eb, ef, 451.3]].map(([u0, u1, v0, y]) => ({ u0, u1, v0, v1: u0 === ca ? WALLS.c.n : 0.1, y }));
}

/** The three domes: panes in twelve fields below and above an iron ring; seen from below all is dark but the lower panes. */
function domes(ctx, list) {
  const { B, near } = ctx, Q = Math.PI / 180, rows = near ? DOME : [DOME[0], DOME[4], DOME[6], DOME[8]], A = near ? Array.from({ length: 12 }, (_, k) => [30 * k - 9, 30 * k - 1, 30 * k + 10]).flat() : Array.from({ length: 12 }, (_, k) => 30 * k);
  for (const [c, v, r] of list) {
    const P = (j, a, up = 0, k = 1) => [c + rows[j][0] * k * Math.cos(a * Q), rows[j][1] + up, v + rows[j][0] * k * Math.sin(a * Q)];
    for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < A.length; k++) {
      const a = A[k], b = A[k + 1] ?? A[0] + 360, m = ((a + b) / 2) * Q, sl = (rows[j][0] - rows[j + 1][0]) / Math.max(0.02, rows[j + 1][1] - rows[j][1]), out = [Math.cos(m), sl, Math.sin(m)], q = (up, f) => (rows[j + 1][0] ? [P(j, a, up, f), P(j, b, up, f), P(j + 1, b, up, f), P(j + 1, a, up, f)] : [P(j, a, up, f), P(j, b, up, f), P(j + 1, 0, up)]);
      const pane = near ? j === 4 || (j === 1 && k % 3) : j === 1; B.use(pane ? 'glazing' : 'metal'); B.jt = !pane ? 2 : j === 1 && near ? 3 : 2; polyDir(B, q(0, 1), pane ? (j === 1 ? MC.low : MC.dome) : MC.iron, out);
      if (near && !pane) { B.jt = 2; polyDir(B, q(-0.03, 0.985), MC.dark, out.map((x) => -x)); }
    }
    if (!near) continue; B.use('metal'); B.jt = 2;
    for (let k = 0; k < 12; k++) { B.beam(P(4, 30 * k - 5, 0.01), P(5, 30 * k - 5, 0.01), 0.1, 0.07, MC.iron, [0.01, 1, 0.02]); for (const o of [-5, 10]) B.beam(P(2, 30 * k + o, 0.02, 1.004), P(3, 30 * k + o, 0, 1.012), 0.06, 0.05, MC.iron, [Math.cos((30 * k + o) * Q), 0, Math.sin((30 * k + o) * Q)]); }
    for (const [j, w] of [[2, 0.07], [3, 0.06], [5, 0.12]]) for (let k = 0; k < A.length; k++) B.beam(P(j, A[k], 0.01), P(j, A[k + 1] ?? A[0] + 360, 0.01), w, 0.05, MC.iron, [0.01, 1, 0.02]);
    // the round frame in the ceiling
    const y0 = 454.6; for (let k = 0; k < 24; k++) { const a = 15 * k, b = a + 15, m = (a + 7.5) * Q, p = (q, t, y) => [c + q * Math.cos(t * Q), y, v + q * Math.sin(t * Q)]; polyDir(B, [p(r, a, y0), p(r, b, y0), p(r, b, 455), p(r, a, 455)], MC.dark, [-Math.cos(m), 0, -Math.sin(m)]); polyDir(B, [p(2.44, a, y0 - 0.05), p(2.44, b, y0 - 0.05), p(2.66, b, y0 - 0.05), p(2.66, a, y0 - 0.05)], MC.ring, [0, -1, 0]); polyDir(B, [p(2.66, a, y0 - 0.05), p(2.66, b, y0 - 0.05), p(2.66, b, y0 + 0.08), p(2.66, a, y0 + 0.08)], MC.ring, [Math.cos(m), 0, Math.sin(m)]); polyDir(B, [p(2.44, a, y0 - 0.05), p(2.44, b, y0 - 0.05), p(r, b, y0 + 0.02), p(r, a, y0 + 0.02)], MC.dark, [-Math.cos(m), -0.3, -Math.sin(m)]); }
  }
}

/** The roof of the hall: sheet between three domes of glass, four beams on the stone consoles. */
function hallRoof(ctx) {
  const { B, near } = ctx, M = MARQUEE.hall, [a, b] = M.u, w = WALLS.hall.n, y = (v) => M.y + (w - v) * M.rise, U = new Set([a, b]); const nU = near ? 90 : 26;
  for (let k = 0; k <= nU; k++) U.add(a + ((b - a) * k) / nU); for (const [c, , r] of M.domes) { U.add(c - r); U.add(c + r); } for (let k = 1; k < 5; k++) { U.add(a + (M.corner * k) / 5); U.add(b - (M.corner * k) / 5); }
  const us = [...U].sort((p, q) => p - q).filter((u, i, l) => !i || u - l[i - 1] > 1e-3), hole = (u) => { for (const [c, v, r] of M.domes) { const d = Math.abs(u - c); if (d < r) { const h = Math.sqrt(r * r - d * d); return [v + h, v - h]; } } return null; };
  B.use('metal');
  for (let i = 0; i + 1 < us.length; i++) {
    const p = us[i], q = us[i + 1], e = 1e-6, [fp, fq] = [hallEdge(p), hallEdge(q)], hp = hole(p + e), hq = hole(q - e), bands = hp || hq ? [[w, w, (hp ?? [hq[0] - 0, 0])[0], (hq ?? hp)[0]], [(hp ?? hq)[1], (hq ?? hp)[1], fp, fq]] : [[w, w, fp, fq]];
    for (const [v0, v1, v2, v3] of bands) for (const [h, col, dir, jt] of [[0, MC.iron, [0, 1, 0], 0], [-0.22, MC.under, [0, -1, 0], 2]]) { B.jt = near ? jt : 2; polyDir(B, [[p, y(v0) + h, v0], [q, y(v1) + h, v1], [q, y(v3) + h, v3], [p, y(v2) + h, v2]], col, dir); }
  }
  fascia(ctx, [[a, w], ...us.map((u) => [u, hallEdge(u)]), [b, w]], M.fascia, { style: 3 });
  domes(ctx, M.domes);
  if (near) { // tapering beams from the consoles to the edge, a plate on the edge before each of them, the plate on the wall and its rod
    const [ya, yb] = M.fascia, joint = (u, h) => { const f = hallEdge(u), F = faceNorth(f); B.use('metal'); B.jt = 2; fbox(B, F, u - h, u + h, ya - 0.03, yb + 0.02, -0.02, 0.085, MC.iron, 'flrdu'); };
    for (const s of HALL_BEAMS) {
      const u = WALLS.hall.mid + s, f = hallEdge(u) + 0.13; B.use('metal'); B.jt = 2;
      for (const q of [-1, 1]) polyDir(B, [[u + q * 0.1, 454.5, w], [u + q * 0.1, 454.55, f], [u + q * 0.1, 454.4, f], [u + q * 0.1, 454.02, w - 0.6], [u + q * 0.1, 454.02, w]], MC.rib, [q, 0, 0]);
      polyDir(B, [[u - 0.15, 454.02, w], [u + 0.15, 454.02, w], [u + 0.15, 454.02, w - 0.6], [u - 0.15, 454.02, w - 0.6]], MC.rib, [0, -1, 0]); polyDir(B, [[u - 0.15, 454.02, w - 0.6], [u + 0.15, 454.02, w - 0.6], [u + 0.15, 454.4, f], [u - 0.15, 454.4, f]], MC.rib, [0, -1, 0]);
      for (const q of [-1, 1]) polyDir(B, [[u + q * 0.15, 454.02, w - 0.6], [u + q * 0.15, 454.4, f], [u + q * 0.15, 454.45, f], [u + q * 0.15, 454.07, w - 0.6]], MC.rib, [q, 0, 0]);
      joint(u, 0.1); ironPlate(B, faceNorth(w), u + 0.05 * Math.sign(s), 456.58, 0.355, 0.41, 0); B.beam([u + 0.05 * Math.sign(s), 456.58, w - 0.2], [u, 455.02, f + 0.45], 0.07, 0.07, MC.iron, [0.01, 1, 0], true);
    }
    for (const u of [99.5, 106.1, 107.75, 113.95]) joint(u, 0.05);
  }
  B.jt = 0; return [{ u0: a, u1: b, v0: -10.6, v1: w, y: 454.0 }];
}

export const marqueeTasks = (ctx, out) => [() => { out.ceilings = [...(out.ceilings ?? []), ...wings(ctx)]; }, () => { out.ceilings = [...(out.ceilings ?? []), ...hallRoof(ctx)]; }];

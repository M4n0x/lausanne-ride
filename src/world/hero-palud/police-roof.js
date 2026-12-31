// Roof and court of the police headquarters (police.js; w28): the band under the roof, sheet metal that leans back over the walls with windows in niches, hardly sloped roofs behind it, a raised half round part
// in the middle, lift houses, the machines in the court. Heights, ridges and boxes: laser survey of 2025 and aerial picture. The court is only seen from the air: rows of windows without their frames.
// Owner: hero-palud. ctx = { B, near }, frames as in geom.js.
import earcut from 'earcut';
import { box, revolve } from './geom.js';
import { face, windows } from './facade.js';
import { PO, poChain, poFrame, poOffset, poUpper } from './police-plan.js';
import { CAST, PLAIN, PANEL, K, run, glazed } from './police-kit.js';

const Y = PO.y, UP = [0, 1, 0], SEAM = 1.16 / 0.5; // (the pattern has a line every 1.16 m, the sheets are 0.5 m wide)

/**
 * Band, leaning roof and gutter over one front, windows upright in niches at `at`. ends: which end is closed (the houses next door). out: how much further out the roof stands at both ends.
 * line: other profile, without niches.
 */
export function mansard(ctx, S, at, { ends = [false, false], out = [0, 0], line = PO.mansard, top = true } = {}) {
  const { B, near } = ctx, { F, L, k0, k1 } = S, M = near || line.length < 7 ? line : [0, 2, 4, 6].map((i) => line[i]), w = PO.pane.w / 2, back = PO.pane.c, o = out[0], G = line.at(-1)[0], X = (e, d) => (e ? L + k1 * (d + out[1]) : -k0 * (d + out[0])), cuts = near ? at.flatMap((u) => [u - w, u + w]) : [], open = [ends[0] ? 0 : null, ends[1] ? L : null];
  run(ctx, S, [...(near ? [[0, Y.band[0]]] : []), [0.19, Y.band[0]], [0.19, Y.band[1]], [-0.25, Y.band[1]]], K.brown, open);
  B.F = F; B.use('stone'); B.pat = PANEL; const old = B.uvp; B.uvp = (p) => { const [u, y] = F.inv(p); return [u * SEAM, y]; };
  for (let j = 0; j <= cuts.length; j++) for (let i = 0; i + 1 < M.length; i++) { if (j % 2 && i > 0 && i < 4) continue; const a = (d, y) => (j ? F(cuts[j - 1], y, d + o) : F(X(0, d), y, d + out[0])), b = (d, y) => (j < cuts.length ? F(cuts[j], y, d + o) : F(X(1, d), y, d + out[1])), [[c, y], [d, z]] = [M[i], M[i + 1]]; B.quad(a(c, y), b(c, y), b(d, z), a(d, z), K.metal); }
  B.uvp = old; B.pat = 0; for (const e of [0, 1]) if (ends[e]) { const P = [[PO.edge, Y.band[0]], [0, Y.band[0]], ...M, [PO.edge, Y.eaves]].map(([c, y]) => F(e ? L : 0, y, c)); B.use('paint'); for (let i = 1; i + 1 < P.length; i++) B.otri(P[0], P[i], P[i + 1], K.metal, F.dir(e ? 1 : -1, 0, 0)); }
  if (!near) { B.use('glass'); for (const u of at) B.quad(F(u - w, 529, o - 0.24), F(u + w, 529, o - 0.24), F(u + w, 530.55, o - 0.56), F(u - w, 530.55, o - 0.56), K.glass); }
  else for (const u of at) {
    const [a, b] = [u - w, u + w], y0 = line[1][1], y1 = line[4][1], C = [[back, y0], ...line.slice(1, 5).map(([d, y]) => [d + o, y]), [back, y1]], c0 = C[1][0] + 0.03, c1 = C[4][0]; B.F = F; B.use('paint'); B.oquad(F(a, y0, c0), F(b, y0, c0), F(b, y0, back), F(a, y0, back), K.steel, UP); B.oquad(F(a, y1, c1), F(b, y1, c1), F(b, y1, back), F(a, y1, back), K.gutter, [0, -1, 0]);
    for (const [v, x] of [[a, 1], [b, -1]]) for (let i = 1; i + 1 < C.length; i++) B.otri(F(v, C[0][1], C[0][0]), F(v, C[i][1], C[i][0]), F(v, C[i + 1][1], C[i + 1][0]), K.gutter, F.dir(x, 0, 0)); glazed(ctx, F, a, b, y0, y1, back, { bars: [0.64], w: 0.05, kind: 1 });
  }
  if (near && at.length) { const E = [X(0, -0.18), ...cuts, X(1, -0.18)]; B.F = F; B.use('paint'); for (let j = 0; j < E.length; j += 2) if (E[j + 1] - E[j] > 0.2) for (const y of [529.45, 529.62]) box(B, F, E[j], E[j + 1], y, y + 0.035, o - 0.2, o - 0.165, K.gutter, 'ft'); } // two rods between any two windows hold the snow back
  if (top) { const g = G + 0.17; run(ctx, S, near ? [[G, Y.gutter], [g, Y.gutter], [g, 531.6]] : [[g, Y.gutter], [g, Y.eaves]], K.gutter, open, { out }); run(ctx, S, [[g, near ? 531.6 : Y.eaves], [PO.edge - Math.max(...out), Y.eaves + 0.04]], K.rim, open, { out }); }
}

/** Sloped planes: [corners [x, z, y], sheets run along z (planes to the north and south) or x]. */
export function poRoofs() {
  const E = poOffset(poUpper(), PO.edge).map((p) => [...p, Y.eaves]), D = poOffset(PO.court.walls, PO.edge).map((p) => [...p, Y.eaves]), n = PO.facets.length + 6;
  const west = [[205, -1213.2, 532.39], [205, -1201, 532.4], [205.5, -1198, 532.4], [206, -1194, 532.4], [207, -1191, 532.4], [208, -1188.5, 532.4], [210, -1184, 532.4], [211, -1182, 532.41], [212.8, -1177.2, 532.46]], gw = [215, -1172.76, 532.48], sw = [213, -1176.8, 532.43];
  const east = [[249.3, -1214.2, 532.39], [250, -1210, 532.41], [250, -1199, 532.41], [249, -1195.5, 532.41], [248, -1192, 532.41], [247, -1189, 532.41], [246, -1186, 532.41], [245, -1181, 532.41], [244, -1178, 532.41], [243.4, -1176.6, 532.41]], low = [[243, -1175, 532.41], [242, -1171.5, 532.41], [241.4, -1170.47, 532.41]], v = [237.8, -1171.4, 531.7];
  const nw = [214.76, -1213.2, 532.38], ne = [238.6, -1214.2, 532.38], ridge = [[237.6, -1224.2, 532.5], [215, -1223.3, 532.47]], N = n - 3, on = (i) => ridge[0].map((v, k) => v + ((ridge[1][k] - v) * i) / N); // (one strip per piece of the curved front: over the whole of it the corners of its edge were joined to each other)
  return [
    [[...E.slice(n + 3, n + 9), gw, ...west.slice().reverse()], 'x'], [[west[0], D[6], D[5], D[4], sw, ...west.slice(1).reverse()], 'x'], [[D[4], D[3], east[9], sw], 'z'],
    [[sw, east[9], v, [234.3, -1172.27, 531.8], [234.3, -1171.25, 531.64], [226.12, -1171.3, 531.64], [226.12, -1172.87, 531.87], [220.6, -1173.05, 531.89], [217.21, -1173.71, 531.98], gw, west[8]], 'z'], [[east[9], ...low, v], 'x'],
    [[E[0], E[1], E[2], ...east, ...low, [245.51, -1169.42, 531.64]], 'x'], [[E[2], E[3], ne, east[0]], 'z'], [[east[0], [237.2, -1214.2, 532.38], [237.3, -1210.52, 531.62], D[0], D[1]], 'z'], [[D[1], D[2], D[3], ...east.slice().reverse()], 'x'],
    [[E[3], E[4], ridge[0], [238, -1214.2, 532.4], ne], 'x'], ...Array.from({ length: N }, (_, i) => [[E[4 + i], E[5 + i], on(i + 1), on(i)], 'z']), [[E[n + 1], E[n + 2], nw, [215.5, -1212.5, 532.5], [215.5, -1223.1, 532.5], ridge[1]], 'x'],
    [[E[n + 2], E[n + 3], west[0], nw], 'z'], [[west[0], D[6], [217.1, -1208.92, 531.62], [216.9, -1213.6, 532.4]], 'z'],
  ];
}
const CORE = { edge: 532.8, a: [227, -1213.2, 533.89], b: [227.62, -1200.45, 533.86], r: 10.23, west: [[217.39, -1200.45], [216.65, -1213.4], [215.5, -1213.4], [214.95, -1222.75]], east: [[237.9, -1224], [238.3, -1214], [237.43, -1214], [237.85, -1200.45]] };

function planes({ B }, F, P, along, col) {
  const flat = P.flatMap(([x, z]) => [x, z]), I = earcut(flat), at = (i) => F(P[i][0], P[i][2], P[i][1]), old = B.uvp; B.F = F; B.use('stone'); B.pat = PANEL; B.uvp = (p) => (along === 'x' ? [p[2] * SEAM, p[0]] : [p[0] * SEAM, p[2]]);
  for (let i = 0; i < I.length; i += 3) B.otri(at(I[i]), at(I[i + 1]), at(I[i + 2]), col, UP); B.uvp = old; B.pat = 0;
}
/** Box over four corners [x, z] at its top. */
function block({ B }, P, y0, y1, col, topCol = col, material = 'paint') {
  B.F = poFrame(); B.use(material); B.pat = material === 'stone' ? PLAIN : 0; const n = P.length, m = [0, 1].map((k) => P.reduce((s, p) => s + p[k], 0) / n);
  P.forEach(([x, z], i) => { const [u, v] = P[(i + 1) % n]; B.oquad([x, y0, z], [u, y0, v], [u, y1, v], [x, y1, z], col, [(x + u) / 2 - m[0], 0, (z + v) / 2 - m[1]]); }); for (let i = 1; i + 1 < n; i++) B.otri([P[0][0], y1, P[0][1]], [P[i][0], y1, P[i][1]], [P[i + 1][0], y1, P[i + 1][1]], topCol, UP); B.pat = 0;
}
const box4 = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Walls to the court or to the yard: a row of windows on every floor, the sloped top under the roof. */
function inner(ctx, S, at, foot, ends) {
  const { B, near } = ctx, { F, L } = S, n = Math.max(1, Math.round((L - 0.8) / 1.7)); B.F = F; B.use('stone'); face(ctx, F, 0, L, foot, Y.band[0], 0, K.wall, CAST); if (L > 2.5) for (const [y0, y1] of near ? [[518.2, 519.9], [521.9, 523.6], PO.second] : [[518.2, 523.6]]) windows(ctx, F, 0.5, L - 0.5, y0, y1, 0.02, n, K.pale, 8, near ? 1 : 2);
  run(ctx, S, [...(near ? [[0, 526.65]] : []), [0.42, 526.65], [0.47, Y.slope[0]], [0.03, Y.slope[1]]], K.brown, [ends[0] ? 0 : null, ends[1] ? L : null]); mansard(ctx, S, at, { ends });
}

export function policeRoof(ctx) {
  const { B, near } = ctx, F = poFrame(), A = PO.apse, W = poChain(PO.court.walls), V = poChain(PO.yard); for (const [P, along] of poRoofs()) planes(ctx, F, P, along, K.roof);
  // raised part in the middle: hipped to the north, half round to the south
  const { a, b, r, edge } = CORE, n = near ? 20 : 8, arc = Array.from({ length: n + 1 }, (_, i) => [b[0] + r * Math.cos((Math.PI * i) / n), b[1] + r * Math.sin((Math.PI * i) / n)]), w = CORE.west.map((p) => [...p, edge]), e = CORE.east.map((p) => [...p, edge]);
  planes(ctx, F, [w[3], e[0], a], 'z', K.roof); planes(ctx, F, [...e, b, a], 'x', K.roof); planes(ctx, F, [...w, a, b], 'x', K.roof); B.F = F; B.use('stone'); B.pat = PANEL; { const old = B.uvp; B.uvp = (p) => [Math.atan2(p[2] - b[1], p[0] - b[0]) * r * SEAM, p[1]]; for (let i = 0; i < n; i++) B.otri([b[0], b[2], b[1]], [arc[i][0], edge, arc[i][1]], [arc[i + 1][0], edge, arc[i + 1][1]], K.roof, UP); B.uvp = old; }
  B.use('paint'); B.pat = 0; const side = [[...w[0], 528], [...w[1], 528], [...w[2], 528], [...w[3], 531.4], [...e[0], 531.4], [...e[1], 531.4], [...e[2], 528], [...e[3], 528]]; for (let i = 0; i + 1 < side.length; i++) { const [p, q] = [side[i], side[i + 1]], y = Math.min(p[3], q[3]); B.oquad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], edge, q[1]], [p[0], edge, p[1]], K.metal, [-(q[1] - p[1]), 0, q[0] - p[0]]); }
  // round wall to the court and its leaning roof
  const m = near ? 18 : 8, [x0, x1] = [A.at[0] - A.r, A.at[0] + A.r], R = poChain([[x0, A.ends[0]], ...Array.from({ length: m + 1 }, (_, i) => [A.at[0] - A.r * Math.cos((Math.PI * i) / m), A.at[1] + A.r * Math.sin((Math.PI * i) / m)]), [x1, A.ends[1]]]);
  for (const S of R) { const k = Math.max(1, Math.round(S.L / 1.75)); face(ctx, S.F, 0, S.L, PO.court.ground - 1, Y.band[0], 0, K.wall, CAST); for (const [y0, y1] of near ? [[518.2, 519.9], [521.9, 523.6], [525.3, 526.9]] : [[518.2, 523.6]]) windows(ctx, S.F, 0.2, S.L - 0.2, y0, y1, 0.02, k, K.pale, 8, near ? 1 : 2); mansard(ctx, S, [], { line: near ? A.line : [A.line[0], A.line[2], A.line[4]], top: false }); }
  W.forEach((S, i) => inner(ctx, S, near ? PO.court.attic[i] : [], PO.court.ground - 1, [i === 0, i === W.length - 1])); V.forEach((S, i) => inner(ctx, S, [], Y.foot, [i === 0, i === V.length - 1]));
  for (const P of PO.party) for (let i = 0; i + 1 < P.length; i++) { const [[x, z, y], [u, v, t]] = [P[i], P[i + 1]]; if (x === u && z === v) continue; B.F = F; B.use('stone'); B.pat = CAST; B.oquad([x, Y.foot, z], [u, Y.foot, v], [u, t, v], [x, y, z], K.wall, [z - v, 0, u - x]); B.pat = 0; }
  // terraces on the cut corners
  for (const [P, y] of [[[PO.E2, PO.E3, PO.TE], PO.cut.floor], [[PO.W3, PO.W2, PO.TW], PO.cut.floor]]) { B.F = F; B.use('stone'); B.pat = 11; B.otri(...P.map(([x, z]) => [x, y, z]), K.slab, UP); B.pat = 0; } block(ctx, box4(208, 209.05, -1220, -1218.2), 524.6, 525.6, K.box);
  // lift houses, vents, mast, skylight
  block(ctx, [[249.65, -1205.59], [249.45, -1210.88], [245.36, -1210.72], [245.56, -1205.44]], 531.5, 533.78, K.box); block(ctx, [[245.37, -1181.05], [246.77, -1186.04], [242.93, -1187.12], [241.53, -1182.12]], 531.5, 534, K.box); block(ctx, [[210.78, -1180.94], [212.51, -1176.9], [216.56, -1178.63], [214.84, -1182.67]], 531.5, 534, K.box);
  block(ctx, box4(217, 219.7, -1208.75, -1205.7), 532.6, 534.32, K.box); block(ctx, box4(228.45, 230.6, -1208, -1205.6), 533.6, 534.5, K.metal); block(ctx, box4(224.2, 225.2, -1207.5, -1206), 533.5, 533.95, K.cooler); revolve(B, 229, -1209, [[0.09, 533.6], [0.06, 535]], near ? 6 : 3, K.steel); if (!near) return;
  for (const [x, z, h, s] of [[228.2, -1209.6, 534.15, 0.45], [227.5, -1212.7, 534.25, 0.18], [227.7, -1203.8, 534.25, 0.2], [227, -1200.3, 534.2, 0.15], [226.1, -1207, 534.2, 0.12]]) block(ctx, box4(x - s, x + s, z - s, z + s), 533.4, h, K.grey);
  block(ctx, box4(218.5, 219.85, -1214.9, -1214.1), 532.8, 533.2, K.metal, K.dark); block(ctx, box4(220.6, 223.2, -1176.2, -1174.7), 532, 532.2, K.metal); block(ctx, box4(221, 223, -1176.1, -1174.9), 532.2, 533.95, K.cooler); planeFanUp(B, 222, -1175.5, 533.97, 0.45);
  // machines on platforms in the court
  const unit = (p, top, fans, s) => { block(ctx, box4(...p), 528.42, top, K.cooler); for (const [x, z] of fans) planeFanUp(B, x, z, top + 0.02, s); };
  block(ctx, box4(238.9, 244.75, -1209.7, -1200.8), 528.2, 528.42, K.steel); unit([239.5, 243.1, -1209, -1206.7], 530.3, [[240.4, -1207.85], [242.2, -1207.85]], 0.55); unit([239, 243.6, -1205.2, -1201.8], 530.2, [0, 1, 2, 3].flatMap((i) => [-1204.35, -1202.65].map((z) => [239.65 + i * 1.1, z])), 0.42);
  block(ctx, box4(210.4, 215.4, -1208, -1203.7), 528.2, 528.42, K.steel); unit([210.7, 214.3, -1207, -1204.3], 530.3, [[211.6, -1205.65], [213.4, -1205.65]], 0.55);
}
/** Dark round opening of a fan, seen from above. */
const planeFanUp = (B, x, z, y, r) => { B.use('paint'); B.pat = 0; for (let i = 0; i < 10; i++) { const [a, b] = [(i * Math.PI) / 5, ((i + 1) * Math.PI) / 5]; B.otri([x, y, z], [x + r * Math.cos(a), y, z + r * Math.sin(a)], [x + r * Math.cos(b), y, z + r * Math.sin(b)], K.fan, UP); } };

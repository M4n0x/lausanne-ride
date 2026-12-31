// Roof of the old hospital (mercerie.js; w28): three hipped wings under brown-red tiles, copper on ridges, hips and valleys, dark wooden dormers under copper, skylights, chimneys, the bell over the court.
// Ridges, eaves and heights: laser survey of 2025; dormers and skylights: aerial picture and two photographs (from the street, from the Pont Bessières). Owner: hero-palud. Frames as in geom.js.
import { box, planeFan, revolve, subFrame } from './geom.js';
import { MC, mcOutline } from './mercerie-plan.js';

const R1 = [-7.05, 7.45, 535], R2 = [11.6, 7.45, 535], W1 = [16.1, -11.1, 530.6], XE = [16.1, 2.93, 530.6], V1 = [-11.1, -11.1, 530.8], XW = [-11.1, 3.2, 530.8];
const SLOPE = 0.975, LIFT = 1.4; // of the tiles behind the first metre; their length over that in plan
/** Planes of the roof, each as a fan of corners [u, c, y] round its first one; turn: the tiles run along c. The first metre over the cornice is flatter. */
export function mcRoof() {
  const at = (d, y) => mcOutline(d).map((p) => [...p, y]), e = at(1.04, 526.06), b = at(0.04, 526.62), EAST = [1, 3, 5, 7];
  return [...e.map((p, i) => { const j = (i + 1) % 8; return { P: [p, e[j], b[j], b[i]], turn: EAST.includes(i) }; }),
    ...[[[b[0], b[1], R2, R1], 0], [[XE, R2, b[1], b[2], W1], 1], [[W1, b[2], b[3]], 0], [[b[3], b[4], XE, W1], 1], [[b[4], b[5], XW, R1, R2, XE], 0], [[b[5], b[6], V1, XW], 1], [[V1, b[6], b[7]], 0], [[XW, V1, b[7], b[0], R1], 1]].map(([P, t]) => ({ P, turn: !!t }))];
}
/** Height of the tiles over a place of the house. */
export function mcTiles(u, c, planes = mcRoof()) {
  for (const { P } of planes) for (let i = 1; i + 1 < P.length; i++) {
    const [a, b, d] = [P[0], P[i], P[i + 1]], k = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]), s = ((u - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c - a[1])) / k, t = ((b[0] - a[0]) * (c - a[1]) - (u - a[0]) * (b[1] - a[1])) / k;
    if (s >= -1e-6 && t >= -1e-6 && s + t <= 1.000001) return a[2] + s * (b[2] - a[2]) + t * (d[2] - a[2]);
  }
  return -Infinity;
}

const WAY = { s: [1, 0], e: [0, -1], n: [-1, 0], w: [0, 1] }; // along a front that looks south, east, north, west
// dormers: width, foot, eaves and top of the body, how far the copper stands out, depth, window [width, sill, head]
const LOW = { w: 1.3, foot: 526.3, eaves: 527.9, top: 528.5, over: 0.2, deep: 2.5, pane: [0.82, 526.62, 527.82] }, HIGH = { w: 0.87, foot: 530.1, eaves: 531.4, top: 531.9, over: 0.17, deep: 1.8, pane: [0.5, 530.62, 531.32] }, SMALL = { w: 1.05, foot: 526.1, eaves: 527.38, top: 527.75, over: 0.18, deep: 2.1, pane: [0.76, 526.47, 527.3] };
/** [kind, u and c of the front, the way it looks]. */
export const MC_DORMERS = [
  ...[-7.8, 0.5, 7.5, 13].map((u) => [LOW, u, 16.3, 's']), ...[-8.4, -3.3, 3.5, 9.2, 13.5].map((u) => [HIGH, u, 12.1, 's']), ...[-5.9, -2.8, 1.1, 4.9, 8.8].map((c) => [LOW, 20.4, c, 'e']), [HIGH, 16.3, 7.75, 'e'],
  ...[[-15.4, -8.8], [-15.5, -2.8], [-15.8, 5.3]].map(([u, c]) => [LOW, u, c, 'w']), [LOW, -10.7, -15, 'n'], [LOW, 16.1, -15, 'n'], [LOW, 11.8, -6.2, 'w'], [LOW, 11.8, -3.2, 'w'], [SMALL, -3.6, -1.85, 'n'], [SMALL, 8.3, -1.85, 'n'], [{ ...HIGH, foot: 530.6, eaves: 531.85, top: 532.35, pane: [0.5, 531.05, 531.75] }, 2.6, 3.25, 'n'],
];
// skylights: middle, the way they look, width, length up the roof; round: the arched ones on the side of the court
const LIGHTS = [
  ...[-10.5, -4.5, 2.8, 9.8, 15.8].map((u) => [u, 14.75, 's', 1.27, 1.45]), ...[-0.85, 3.05, 6.9].map((c) => [19, c, 'e', 1.27, 1.45]), [-14.3, 9, 'w', 1.35, 1.6], [2.2, 8.75, 's', 0.6, 0.95], [-1.1, 4.1, 'n', 0.55, 0.7], [-3.2, 6.7, 'n', 0.55, 0.7], [10.6, 6.7, 'n', 0.55, 0.7],
  [-4.6, 5.2, 'n', 3.2, 2.5, true], [9.5, 5.2, 'n', 3.2, 2.5, true],
];
const CHIMNEYS = [[-6, 8.8, 535.2], [11.2, 8.8, 535.2], [-6.5, 3.5, 533.06]];

/** Dormer of dark boards with a flat gable under copper; its front is the plane c = 0 of the frame Q. */
function dormer({ B, near }, F, K, [k, u, c, way]) {
  const Q = subFrame(F, u, c, ...WAY[way]), r = k.w / 2, { foot, eaves, top, over: o, deep } = k, [w, y0, y1] = k.pane, m = (top - eaves) / r, x = r + o, low = eaves - o * m, up = 0.05;
  B.F = Q; B.use('paint'); B.pat = 0; planeFan(B, Q, [[-r, foot], [r, foot], [r, eaves], [0, top], [-r, eaves]], 0, K.brown); box(B, Q, -r, r, foot, eaves, -deep, 0, K.brown, 'lr');
  for (const s of [-1, 1]) {
    B.oquad(Q(s * x, low + up, o), Q(0, top + up, o), Q(0, top + up, -deep), Q(s * x, low + up, -deep), K.copper, Q.dir(s * m, 1, 0)); if (!near) continue;
    B.oquad(Q(s * x, low - 0.05, o), Q(0, top - 0.05, o), Q(0, top + up, o), Q(s * x, low + up, o), K.copper, Q.dir(0, 0, 1)); B.oquad(Q(s * x, low - 0.05, o), Q(0, top - 0.05, o), Q(0, top - 0.05, -deep), Q(s * x, low - 0.05, -deep), K.brown, Q.dir(-s * m, -1, 0)); B.oquad(Q(s * x, low - 0.05, o), Q(s * x, low - 0.05, -deep), Q(s * x, low + up, -deep), Q(s * x, low + up, o), K.copper, Q.dir(s, 0, 0));
    for (let i = 0; i < 3; i++) { const v = o - 0.35 - i * 0.55; B.oquad(Q(s * x, low + up + 0.03, v), Q(0, top + up + 0.03, v), Q(0, top + up + 0.03, v - 0.05), Q(s * x, low + up + 0.03, v - 0.05), K.lead, Q.dir(s * m, 1, 0)); } // standing seams
  }
  const h = w / 2, rise = k === HIGH ? 0 : 0.12, head = rise && near ? [[h, y1 - rise], [h * 0.55, y1 - rise * 0.3], [0, y1], [-h * 0.55, y1 - rise * 0.3], [-h, y1 - rise]] : [[h, y1], [-h, y1]];
  B.use('glass'); B.pat = near ? 1 : 0; planeFan(B, Q, [[-h, y0], [h, y0], ...head], 0.02, K.pane); B.use('paint'); B.pat = 0; if (!near) return;
  const bar = (a, b, p, q) => box(B, Q, a, b, p, q, 0.02, 0.06, K.white, 'flrt'), t = 0.045; bar(-h, -h + t, y0, y1 - rise); bar(h - t, h, y0, y1 - rise); bar(-h, h, y0, y0 + t); bar(-h, h, y1 - rise - t, y1 - rise); bar(-0.03, 0.03, y0, y1 - rise); bar(-h, h, (y0 + y1) / 2 - 0.015, (y0 + y1) / 2 + 0.015);
  box(B, Q, -h - 0.1, h + 0.1, y0 - 0.07, y0, 0, 0.12, K.copper, 'flrtd');
}

/** Skylight flush in the tiles: a frame of copper, panes between bars. */
function skylight({ B, near }, F, K, [u, c, way, w, l, round], planes) {
  const Q = subFrame(F, u, c, ...WAY[way]), y = mcTiles(u, c, planes), k = Math.hypot(1, SLOPE), [co, si] = [1 / k, SLOPE / k], G = (a, s, h) => Q(a, y + s * si + h * co, -s * co + h * si), n = Q.dir(0, co, si), a = w / 2, b = l / 2, e = 0.09;
  const line = (x, z) => (round ? [[-x, z], [-x, z * 0.1], ...[0.8, 0.45, 0].map((t) => [-x * t, -z * Math.sqrt(1 - t * t * 0.85)]), [x * 0.45, -z * Math.sqrt(1 - 0.17)], [x * 0.8, -z * Math.sqrt(1 - 0.544)], [x, z * 0.1], [x, z]] : [[-x, z], [-x, -z], [x, -z], [x, z]]);
  const O = line(a, b), I = line(a - e, b - e), N = O.length; B.F = Q; B.use('paint'); B.pat = 0;
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, [p, q, r, s] = [O[i], O[j], I[j], I[i]]; B.oquad(G(...p, 0.11), G(...q, 0.11), G(...r, 0.11), G(...s, 0.11), K.frame, n); if (near) B.oquad(G(...p, -0.05), G(...q, -0.05), G(...q, 0.11), G(...p, 0.11), K.lead, Q.dir(-(q[1] - p[1]), 0.01, 0)); }
  B.use('glass'); B.pat = 0; const at = G(...I[0], 0.08); for (let i = 1; i + 1 < N; i++) B.otri(at, G(...I[i], 0.08), G(...I[i + 1], 0.08), K.sky, n);
  if (!near || w < 1) return;
  B.use('paint'); const m = round ? 9 : 4; for (let i = 1; i < m; i++) { const x = -a + (w * i) / m, t = Math.abs(x) / a, z = round ? -b * Math.sqrt(1 - t * t * 0.85) : -b; B.oquad(G(x - 0.025, z + 0.05, 0.1), G(x + 0.025, z + 0.05, 0.1), G(x + 0.025, b - 0.05, 0.1), G(x - 0.025, b - 0.05, 0.1), K.frame, n); }
}

export function hospitalRoof(ctx, F, K0) {
  const { B, near } = ctx, K = { ...K0, pane: [0.012, 0.019, 0.024], sky: [0.09, 0.12, 0.14], frame: K0.patina }, planes = mcRoof(), up = [0, 1, 0], P = ([u, c, y], d = 0) => F(u, y + d, c), old = B.uvp; B.F = F; B.use('roof'); B.pat = 0;
  for (const { P: p, turn } of planes) { B.uvp = (v) => { const [u, , c] = F.inv(v); return turn ? [c, u * LIFT] : [u, c * LIFT]; }; for (let i = 1; i + 1 < p.length; i++) B.otri(P(p[0]), P(p[i]), P(p[i + 1]), K.tile, up); }
  B.uvp = old; B.use('paint');
  // copper: on the ridges and hips two strips that fall with the tiles, in the valleys they rise
  const [e, b] = [mcOutline(1.04), mcOutline(0.04)].map((L, i) => L.map((p) => [...p, i ? 526.62 : 526.06])), strap = (p, q, fall, w = 0.17) => { const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d), s = [(-d[1] / l) * w, (d[0] / l) * w]; for (const k of [-1, 1]) { const o = ([u, c, y]) => F(u + k * s[0], y + 0.03 - fall * w, c + k * s[1]); B.oquad(P(p, 0.06), P(q, 0.06), o(q), o(p), K.patina, up); } };
  const hip = 1 / Math.SQRT2; for (const [i, q] of [[0, R1], [1, R2], [2, W1], [3, W1], [6, V1], [7, V1]]) { strap(e[i], b[i], 0.56 * hip); strap(b[i], q, SLOPE * hip); } for (const [i, q] of [[4, XE], [5, XW]]) { strap(e[i], b[i], -0.56 * hip); strap(b[i], q, -SLOPE * hip); }
  for (const [p, q, f] of [[R1, R2, SLOPE], [W1, XE, SLOPE], [V1, XW, SLOPE], [XE, R2, SLOPE * hip], [XW, R1, SLOPE * hip]]) strap(p, q, f);
  for (const d of MC_DORMERS) dormer(ctx, F, K, d); for (const l of LIGHTS) if (near || l[3] > 1) skylight(ctx, F, K, l, planes);
  for (const [u, c, top] of CHIMNEYS) {
    const r = 0.4, y = mcTiles(u, c, planes) - 1; B.F = F; B.use('stone'); B.pat = 0; box(B, F, u - r, u + r, y, top - 0.32, c - r, c + r, K.plaster, near ? 'fblrt' : 'fblr'); B.use('paint');
    if (near) { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(B, F, u + i * 0.32 - 0.06, u + i * 0.32 + 0.06, top - 0.32, top - 0.08, c + j * 0.32 - 0.06, c + j * 0.32 + 0.06, K.dark, 'fblr'); box(B, F, u - r - 0.05, u + r + 0.05, y + 0.7, y + 1.12, c - r - 0.05, c + r + 0.05, K.lead, 'fblrt'); }
    box(B, F, u - r - 0.06, u + r + 0.06, near ? top - 0.08 : top - 0.32, top, c - r - 0.06, c + r + 0.06, K.dark, 'fblrtd');
  }
  // the bell: drum, eight thin columns, dome with a spike
  const [bu, bc] = MC.bell, [x, , z] = F(bu, 0, bc), n = near ? 16 : 6; B.F = F; B.use('paint'); B.pat = 0;
  revolve(B, x, z, near ? [[0.58, 528.03], [0.52, 528.25], [0.52, 528.7], [0.58, 528.74], [0.58, 528.88], [0.48, 528.92]] : [[0.52, 528.03], [0.52, 528.9]], n, K.patina);
  if (near) { for (let i = 0; i < 8; i++) { const t = (Math.PI * (i + 0.5)) / 4; revolve(B, x + 0.42 * Math.cos(t), z + 0.42 * Math.sin(t), [[0.045, 528.9], [0.045, 530.22]], 6, K.patina, { cap: false }); } revolve(B, x, z, [[0.31, 529.2], [0.26, 529.3], [0.2, 529.62], [0.13, 529.75], [0.03, 529.8]], 12, K.dark); }
  else revolve(B, x, z, [[0.3, 528.9], [0.3, 530.3]], n, K.lead);
  revolve(B, x, z, near ? [[0.4, 530.2], [0.52, 530.22], [0.52, 530.4], [0.62, 530.44], [0.6, 530.62], [0.5, 530.83], [0.33, 531], [0.12, 531.1], [0.05, 531.2], [0.07, 531.3], [0.03, 531.42], [0.008, 531.75]] : [[0.62, 530.3], [0.5, 530.8], [0.1, 531.1], [0.01, 531.75]], n, K.patina);
}

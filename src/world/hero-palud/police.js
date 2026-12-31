// The police headquarters, Rue Saint-Martin 33 (w28): roughcast walls under a grey metal roof that leans back, brown bays on corbels on the second floor, two cut corners with a terrace on top,
// two barred arches beside a curved front of green panels between concrete fins. Owner: hero-palud.
// Plan, heights and what is measured: police-plan.js; roof and court: police-roof.js; test: test/police.test.js. ctx = { B, near }, frames as in geom.js; S = { F, L, k0, k1 } a front (poChain).
import { box, planeFan, revolve, hash, wallWithHoles, rectOutline, makeFrame } from './geom.js';
import { face } from './facade.js';
import { centred } from './etraz.js';
import { PO, bow, poChain, poFront, poFrame, poUpper } from './police-plan.js';
import { CAST, PLAIN, PANEL, SLATS, K, run, sheet, jambs, glazed } from './police-kit.js';
import { policeRoof, mansard } from './police-roof.js';

export { poFrame, poAt, poHide, poColliders } from './police-plan.js';

const Y = PO.y, rect = ([a, b, y0, y1]) => rectOutline(a, b, y0, y1), pair = (v, L, m) => (m ? v : [L - v[1], L - v[0]]);

/** Window of the first floor: green pane below (`low` high), glass, a roller shutter let down by `down` (share), pale panel from `panel` up. */
function casement(ctx, F, [a, b, y0, y1], { low = 0, panel, down = 0, col = K.pale }) {
  const { B, near } = ctx, g = y0 + low, y = panel - down * (panel - g);
  if (!near) { glazed(ctx, F, a, b, g, y, 0.02); if (low) sheet(ctx, F, a, b, y0, g, 0.02, K.leaf); sheet(ctx, F, a, b, y, panel, 0.02, K.blind); sheet(ctx, F, a, b, panel, y1, 0.02, col); return; }
  jambs(ctx, F, [a, b, y0, y1], 0.27, K.wall); if (y - g > 0.05) glazed(ctx, F, a, b, g, panel, -0.25); else sheet(ctx, F, a, b, g, panel, -0.25, K.dark); // (dark in the slits beside a blind that is all the way down)
  if (low) { sheet(ctx, F, a, b, y0, g, -0.2, K.leaf); B.F = F; B.oquad(F(a, g, -0.2), F(b, g, -0.2), F(b, g, -0.25), F(a, g, -0.25), K.frame, [0, 1, 0]); }
  sheet(ctx, F, a, b, panel, y1, -0.12, col); B.oquad(F(a, panel, -0.12), F(b, panel, -0.12), F(b, panel, -0.25), F(a, panel, -0.25), K.frame, [0, -1, 0]);
  if (panel - y > 0.02) { face(ctx, F, a + 0.03, b - 0.03, y, panel, -0.17, K.blind, SLATS, (u, v) => [0.75, v * 3.6]); if (y - g > 0.05) { B.use('paint'); box(B, F, a + 0.03, b - 0.03, y - 0.04, y, -0.19, -0.155, K.frame, 'fd'); } }
}
/** Outline of a wall with gaps [from, to, top] that reach the ground. */
const outline = (L, y0, y1, gaps) => {
  const P = gaps[0]?.[0] < 0.01 ? [] : [[0, y0]]; for (const [a, b, t] of gaps) P.push(...(a < 0.01 ? [[0, t]] : [[a, y0], [a, t]]), ...(b > L - 0.01 ? [[L, t]] : [[b, t], [b, y0]])); if (!(gaps.at(-1)?.[1] > L - 0.01)) P.push([L, y0]); return [...P, [L, y1], [0, y1]];
};
/** Roughcast wall with its openings (holes: [from, to, y0, y1]; gaps reach the ground), base course and the smooth strip over every opening of the ground floor. */
function wall(ctx, { F, L }, { holes = [], gaps = [], low = [], y0 = Y.foot, y1 = Y.band[0], base = null, shape = null }) {
  const { B, near } = ctx; B.F = F; B.use('stone'); B.pat = CAST; wallWithHoles(B, F, 0, L, y0, y1, 0, near ? [...holes, ...low].map(rect) : [], K.wall, { depth: 0, outline: shape ?? outline(L, y0, y1, gaps) }); B.pat = 0;
  if (base) { const E = [0, ...gaps.flatMap(([a, b]) => [Math.max(0, a), Math.min(L, b)]), L]; for (let i = 0; i < E.length; i += 2) if (E[i + 1] - E[i] > 0.05) { B.F = F; B.use('stone'); B.pat = PLAIN; box(B, F, E[i], E[i + 1], y0, base, 0, 0.015, K.base, near ? 'flrt' : 'f'); } }
  if (near) for (const [a, b, , t] of [...low, ...gaps.map(([p, q, r]) => [p, q, 0, r])]) face(ctx, F, a, b, t, t + 0.14, 0.006, K.lintel, PLAIN);
}
/** Opening of the ground floor with pairs of concrete fins before green panes and glass. */
function fins(ctx, F, [a, b, n], [y0, y1], pitch = PO.fin.pitch) {
  const { B, near } = ctx, f = PO.fin, m = (a + b) / 2, H = [y0 + 0.05, f.y[1], f.y[2], y1 - 0.08], c = near ? f.back : 0.01;
  sheet(ctx, F, a, b, y0, f.y[1], c, K.green2); glazed(ctx, F, a, b, f.y[1], f.y[2], c, { w: 0.05 }); sheet(ctx, F, a, b, f.y[2], y1, c, K.green2); if (near) jambs(ctx, F, [a, b, y0, y1], -f.back, K.wall);
  for (let k = 0; k < n; k++) {
    const u = m + (k - (n - 1) / 2) * pitch; B.F = F; B.use('stone'); B.pat = PLAIN; if (!near) { box(B, F, u - f.pair - 0.09, u + f.pair + 0.09, y0, y1, 0, 0.03, K.fin, 'f'); continue; }
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) box(B, F, u + e * f.pair - f.w[i] / 2, u + e * f.pair + f.w[i] / 2, H[i], H[i + 1], f.back, f.c, K.fin, ['flrd', 'flr', 'flrt'][i]);
  }
  B.pat = 0;
}
/** Second floor: windows between brown piers that stand on corbels, a beam over them and a sloped top that runs up under the roof. */
function bays(ctx, S, { piers, ends }) {
  const { B, near } = ctx, { F } = S, { w, line, beam } = PO.pier, [y0, y1] = Y.slope;
  for (const u of piers) {
    const [a, b] = [u - w / 2, u + w / 2]; if (!near) { run(ctx, S, [[0.42, line[0][1]], [0.42, beam[1]]], K.pier, [a, b]); continue; }
    B.F = F; B.use('stone'); B.pat = PLAIN; B.oquad(F(a, line[0][1], 0), F(b, line[0][1], 0), F(b, line[0][1], line[0][0]), F(a, line[0][1], line[0][0]), K.brown, [0, -1, 0]);
    for (let i = 0; i + 1 < line.length; i++) { const [[c, y], [d, z]] = [line[i], line[i + 1]]; B.quad(F(a, y, c), F(b, y, c), F(b, z, d), F(a, z, d), K.pier); B.quad(F(a, y, 0), F(a, y, c), F(a, z, d), F(a, z, 0), K.pier); B.quad(F(b, y, c), F(b, y, 0), F(b, z, 0), F(b, z, d), K.pier); }
  }
  run(ctx, S, [...(near ? [[0, beam[1]]] : []), [beam[0], beam[1]], [beam[2], y0]], K.pier, ends); run(ctx, S, [...(ends.some((e) => e != null) ? [[0, y0]] : []), [beam[2], y0], [0.03, y1]], K.brown, ends);
}
const LEDGE = ([y0, y1]) => (y1 - y0 < 0.15 ? [[0, y0], [0.25, y0], [0.25, y1], [0, y1 + 0.02]] : [[0, y0], [0.19, y0], [0.19, y0 + 0.1], [0.25, y0 + 0.1], [0.25, y1 - 0.02], [0, y1]]);
const ledges = (ctx, S, rows) => { for (const [y0, y1, a, b] of rows) run(ctx, S, ctx.near ? LEDGE([y0, y1]) : [[0.25, y0], [0.25, y1], [0, y1 + 0.02]], K.ledge, [a, b]); };
// how far the shutters at the Rue Saint-Martin are let down (photograph of October 2024, from the north; the last one is not in it)
const DOWN = [0.9, 0.95, 0.75, 1, 0, 0.93, 1, 1, 0.9, 0.5];
const some = (F, i) => { const v = hash(Math.round(F.o[0] * 7), i, 3); return v < 0.35 ? 0 : v < 0.6 ? 0.3 : v < 0.85 ? 0.7 : 1; };

/** A front along one of the streets. */
function street(ctx, S, D, name) {
  const { B, near } = ctx, { F, L } = S, H = D.hole ?? PO.hole, w = PO.pier.w;
  const first = D.first.flatMap((g) => g.at.map((u) => ({ r: [u - g.w / 2, u + g.w / 2, g.y0, PO.head], panel: g.y0 < 522 ? 523.1 : 523.55 }))), second = D.bays.flatMap((g) => g.at.map((u) => { const h = (g.at[1] - g.at[0] - w) / 2; return [u - h, u + h, near ? PO.sill : PO.second[0], PO.second[1]]; }));
  const low = [...D.fins.map(([a, b]) => [a, b, ...H]), ...(D.portal ? [[...D.portal, PO.portal.floor, H[1]]] : [])], door = D.canopy && [D.canopy[0] + 1.1, D.canopy[1] - 1.1, 519.1];
  wall(ctx, S, { holes: [...first.map((o) => o.r), ...second], gaps: door ? [door] : [], low, base: H[0] });
  first.forEach((o, i) => casement(ctx, F, o.r, { ...o, down: name === 'east' ? DOWN[first.length - 1 - i] : some(F, i) })); for (const [a, b, , y1] of second) { const y0 = PO.second[0]; glazed(ctx, F, a, b, y0, y1, near ? -0.2 : 0.02, { kind: 1 }); if (near) { jambs(ctx, F, [a, b, PO.sill, y1], 0.2, K.wall, { sill: false }); B.F = F; B.use('stone'); B.pat = CAST; B.quad(F(a, PO.sill, 0), F(b, PO.sill, 0), F(b, y0, -0.2), F(a, y0, -0.2), K.wall); B.pat = 0; } }
  for (const f of D.fins) fins(ctx, F, f, H); for (const g of D.bays) bays(ctx, S, g); ledges(ctx, S, D.ledges); if (D.portal) portal(ctx, S);
  if (D.canopy) { // way in from the street behind, under a sheet of glass in a pale frame
    const [a, b, y, d] = D.canopy, [p, q, h] = door, c = near ? -0.28 : 0.02, m = (p + q) / 2; if (near) jambs(ctx, F, [p, q, Y.foot, h], 0.3, K.wall, { sill: false }); for (const [u, v] of [[p, m], [m, q]]) glazed(ctx, F, u, v, 516.9, h, c, { w: 0.1 }); sheet(ctx, F, p, q, Y.foot, 516.9, c + 0.01, K.leaf);
    const at = (u, k, o = 0) => F(u, y - 0.04 + (0.1 * k) / d + o, k); B.F = F; B.use('glass'); B.pat = 0; for (const n of [1, -1]) B.oquad(at(a, 0), at(b, 0), at(b, d), at(a, d), K.pane, [0, n, 0]); if (!near) return;
    B.use('paint'); box(B, F, a, b, y + 0.01, y + 0.09, d - 0.06, d, K.rim, 'fbtd'); box(B, F, a, b, y - 0.08, y + 0.02, 0, 0.06, K.rim, 'ftd'); for (let i = 0; i <= 3; i++) { const u = a + ((b - a - 0.06) * i) / 3; B.oquad(at(u, 0, 0.03), at(u + 0.06, 0, 0.03), at(u + 0.06, d, 0.03), at(u, d, 0.03), K.rim, [0, 1, 0]); B.oquad(at(u, 0, -0.05), at(u + 0.06, 0, -0.05), at(u + 0.06, d, -0.05), at(u, d, -0.05), K.rim, [0, -1, 0]); for (const [v, x] of [[u, -1], [u + 0.06, 1]]) B.oquad(at(v, 0, -0.05), at(v, d, -0.05), at(v, d, 0.03), at(v, 0, 0.03), K.rim, F.dir(x, 0, 0)); }
  }
}

/** Blue enamel plate with white capitals: lines [text, height over its lower edge, size]. */
function plate(ctx, F, a, b, y0, y1, lines, k = 0.8) {
  const { B } = ctx, N = makeFrame([F((a + b) / 2, 0, 0)[0], F((a + b) / 2, 0, 0)[2]], [F.t[0] * k, F.t[1] * k], F.n); B.F = F; B.use('paint'); B.pat = 0; box(B, F, a, b, y0, y1, 0, 0.02, K.plate, 'flrtd'); for (const [t, y, h] of lines) centred(B, N, t, h * 0.15, y0 + y, h, 0.024, K.white, 0.17);
}
/** The way in: a green box with its name on it in an open bay, glass on both sides. t counts from the right end of the front. */
function portal(ctx, S) {
  const { B, near } = ctx, { F, L } = S, p = PO.portal, [a, b] = PO.east.portal, top = PO.hole[1], [l, r] = [L - p.t[1], L - p.t[0]], [dl, dr] = [L - p.door[1], L - p.door[0]], front = near ? p.c : 0.03, back = near ? p.back : 0.015;
  if (near) { jambs(ctx, F, [a, b, p.floor, top], -back, K.wall, { sill: false }); B.use('stone'); B.pat = PLAIN; box(B, F, a, b, p.floor - 0.2, p.floor, back, 0, K.base, 't'); B.pat = 0; }
  for (const [u, v, i] of [[a, l, 0], [r, b, 1]]) {
    sheet(ctx, F, u, v, p.floor, p.floor + 0.12, back, K.green2); glazed(ctx, F, u, v, p.floor + 0.12, 519.55, back); glazed(ctx, F, u, v, 519.67, top, back); sheet(ctx, F, u, v, 519.55, 519.67, back + (near ? 0.06 : 0.005), K.green); if (!near) continue;
    const m = i ? [v - 1.3, v - 0.12] : [u + 0.15, u + 1.15]; sheet(ctx, F, ...m, 518.3, 519.5, back + 0.03, K.poster); sheet(ctx, F, m[0] + 0.3, m[1] - 0.25, 518.6, 519.25, back + 0.035, K.face); sheet(ctx, F, m[0] + 0.1, m[1] - 0.1, 518.44, 518.47, back + 0.036, K.white); B.use('paint'); centred(B, F, 'POLICE', (m[0] + m[1]) / 2, 518.33, 0.07, back + 0.036, K.white, 0.17);
  }
  B.F = F; B.use('paint'); B.pat = 0; box(B, F, l, dl, p.floor - 0.1, p.top, back, front, K.green, 'f'); box(B, F, dr, r, p.floor - 0.1, p.top, back, front, K.green, 'f'); box(B, F, dl, dr, p.door[2], p.top, back, front, K.green, 'f'); sheet(ctx, F, dl, dr, p.floor - 0.1, p.door[2], near ? front - 0.35 : front, K.dark); if (!near) return;
  B.use('paint'); box(B, F, l, r, p.floor - 0.1, p.top, back, front, K.green2, 'lr'); box(B, F, l - 0.02, r + 0.02, p.sign, p.top, front, front + 0.03, K.green, 'flrtd'); for (const [u, x] of [[dl, 1], [dr, -1]]) B.oquad(F(u, p.floor, front), F(u, p.door[2], front), F(u, p.door[2], front - 0.35), F(u, p.floor, front - 0.35), K.green2, F.dir(x, 0, 0)); B.oquad(F(dl, p.door[2], front), F(dr, p.door[2], front), F(dr, p.door[2], front - 0.35), F(dl, p.door[2], front - 0.35), K.green2, [0, -1, 0]);
  const narrow = (u, k) => makeFrame([F(u, 0, 0)[0], F(u, 0, 0)[2]], [F.t[0] * k, F.t[1] * k], F.n), c = front + 0.02; centred(B, narrow((l + r) / 2, 0.66), 'HOTEL DE POLICE', 0, p.sign + 0.03, 0.235, front + 0.036, K.white, 0.2);
  for (const [u, v, rows] of [[l + 0.03, dl - 0.03, ['OFFICE DU', 'STATIONNEMENT']], [dr + 0.03, r - 0.03, ['MINISTERE', 'PUBLIC']]]) { const m = (u + v) / 2, s = (v - u) / 0.6; sheet(ctx, F, u, v, 519.08, 519.65, c, K.board); for (const [i, t] of rows.entries()) centred(B, narrow(m, t.length > 10 ? 0.52 * s : 0.72 * s), t, 0, 519.26 - i * 0.12, 0.062, c + 0.004, K.dark, 0.18); sheet(ctx, F, m - 0.2, m + 0.05, 519.51, 519.53, c + 0.004, K.dark); for (const e of [-1, 1]) B.oquad(F(m - 0.21, 519.52, c + 0.004), F(m - 0.12, 519.52 + e * 0.06, c + 0.004), F(m - 0.09, 519.52 + e * 0.06, c + 0.004), F(m - 0.17, 519.52, c + 0.004), K.dark, F.dir(0, 0, 1)); }
  { const u = L - 5.05; B.F = F; B.use('paint'); box(B, F, u - 0.07, u + 0.07, 518.62, 519.05, front, front + 0.05, K.grey, 'flrtd'); sheet(ctx, F, u - 0.04, u + 0.04, 518.68, 518.86, front + 0.054, K.dark); sheet(ctx, F, u - 0.035, u + 0.035, 518.93, 519, front + 0.054, K.white); }
  plate(ctx, F, L - 4.42, L - 4.12, 520.35, 520.55, [['33', 0.045, 0.11]], 1.05); plate(ctx, F, L - 0.86, L - 0.36, 520.4, 520.67, [['RUE', 0.155, 0.08], ['ST-MARTIN', 0.03, 0.08]], 0.6);
}

/** Cut corner: windows, fins or a garage, parapet with its coping. */
function corner(ctx, S, D) {
  const { near } = ctx, { F } = S, c = PO.cut, gaps = D.garage ? [D.garage] : [], base = D.garage ? 517 : 517.71, holes = D.at.map((u) => [u - D.w / 2, u + D.w / 2, D.y0, PO.head]);
  wall(ctx, S, { holes, gaps, low: D.fins.map(([a, b]) => [a, b, ...PO.hole]), y1: c.top - 0.15, base });
  holes.forEach((r, i) => casement(ctx, F, r, { low: D.y0 < 522 ? 0.64 : 0, panel: 523.55, down: D.y0 < 522 ? [0, 0, 0, 0.28, 0.28, 0, 0][i] : some(F, i), col: K.pale2 }));
  for (const f of D.fins) fins(ctx, F, f, PO.hole, 0.825); ledges(ctx, S, D.ledges);
  if (D.garage) { const [a, b, t] = D.garage, d = near ? 0.35 : -0.02; if (near) jambs(ctx, F, [a, b, Y.foot, t], d, K.wall, { sill: false }); face(ctx, F, a, b, Y.foot, t, -d, K.leaf, PANEL, (u, y) => [y * 1.9 + 0.2, u]); }
  run(ctx, S, [...(near ? [[0, c.top - 0.15]] : []), [c.over, c.top - 0.15], [c.over, c.top], [c.inner, c.crest], [c.inner, c.floor]], K.ledge);
}
/** Second floor behind a terrace: windows under small hoods. shape: outline where a piece of the wall goes down to the ground. */
function back(ctx, S, at, shape) {
  const { near } = ctx, { F } = S, H = at.map((u) => [u - 0.6, u + 0.6, 525.45, 526.9]); wall(ctx, S, { holes: H, y0: PO.cut.floor - 0.1, shape });
  for (const r of H) { glazed(ctx, F, ...r, near ? -0.2 : 0.02, { kind: 1 }); if (near) { jambs(ctx, F, r, 0.2, K.wall); run(ctx, S, [[0, 526.95], [0.22, 527], [0.22, 527.12], [0, 527.65]], K.brown, [r[0] - 0.12, r[1] + 0.12]); } }
}

/** Wall beside the curved front: arch with a barred gate, brown bay with three windows. s counts from the outer side (left: that is the left end). */
function recess(ctx, S, { left }) {
  const { B, near } = ctx, { F, L } = S, R = PO.recess, o = R.bay, m = (s) => (left ? s : L - s), iv = (a, b) => pair([a, b], L, left), [a, b] = iv(R.arch[0], R.arch[1]), ys = R.arch[2], mid = (a + b) / 2, r = (b - a) / 2, n = near ? 16 : 6, c = near ? R.gate : 0.02;
  const arc = (k) => Array.from({ length: n + 1 }, (_, i) => [mid - k * Math.cos((Math.PI * i) / n), ys + k * Math.sin((Math.PI * i) / n)]), A = arc(r), W = o.holes.map((h) => iv(...h));
  wall(ctx, S, { holes: W.map(([u, v]) => [u, v, o.sill, o.head]), shape: [[0, Y.foot], [a, Y.foot], ...A, [b, Y.foot], [L, Y.foot], [L, Y.band[0]], [0, Y.band[0]]] });
  B.F = F; B.use('stone'); B.pat = PLAIN; for (const [u, v] of [[0, a], [b, L]]) box(B, F, u, v, Y.foot, R.base, 0, 0.015, K.foot, near ? 'flrt' : 'f');
  if (near) { // sides and vault of the arch, the smooth base in it
    B.pat = CAST; const J = [[a, Y.foot], ...A, [b, Y.foot]]; for (let i = 0; i + 1 < J.length; i++) { const [p, q] = [J[i], J[i + 1]]; B.oquad(F(...p, 0), F(...q, 0), F(...q, c - 0.12), F(...p, c - 0.12), K.wall, F.dir(mid - (p[0] + q[0]) / 2, i && i + 2 < J.length ? ys - (p[1] + q[1]) / 2 : 0, 0)); }
    B.pat = PLAIN; for (const [u, x] of [[a, 1], [b, -1]]) B.oquad(F(u + x * 0.012, Y.foot, 0.015), F(u + x * 0.012, R.base, 0.015), F(u + x * 0.012, R.base, c), F(u + x * 0.012, Y.foot, c), K.foot, F.dir(x, 0, 0)); B.pat = 0;
  }
  // the gate: four leaves of pale slats, bars before the dark above them
  B.F = F; B.use('paint'); planeFan(B, F, [...A], near ? c - 0.1 : c, K.dark); sheet(ctx, F, a, b, Y.foot, near ? 519.27 : ys, c, K.gate); const top = (u) => ys + Math.sqrt(Math.max(0, r * r - (u - mid) ** 2)), P = R.posts.map(m).sort((p, q) => p - q);
  for (let i = 0; i + 1 < P.length; i++) { const u0 = P[i] + 0.05, w = (P[i + 1] - P[i] - 0.1) / 4; for (let k = 0; k < 4; k++) { const u = u0 + w * (k + 0.5), h = near ? 0.0575 : 0.07; for (const [y0, y1] of near ? [[517.25, 518.6], [518.88, 519.27]] : [[517.25, 519.2]]) { B.F = F; B.use('paint'); box(B, F, u - h, u + h, y0, y1, c, c + 0.03, K.slat, near ? 'flrt' : 'f'); } if (near && k) { const v = u0 + w * k; box(B, F, v - 0.02, v + 0.02, 519.27, top(v), c - 0.03, c, K.gate, 'flr'); } } }
  if (near) { B.use('paint'); for (const u of P) box(B, F, u - 0.035, u + 0.035, Y.foot, top(u) + 0.02, c - 0.04, c + 0.07, K.gate, 'flr'); box(B, F, a, b, 517.02, 517.14, c, c + 0.05, K.gate, 'ft'); }
  // the bay: a head on four piers that grow thinner to the foot, sloped top
  const [u0, u1] = iv(...o.u), E = [u0, ...W.sort((p, q) => p[0] - q[0]).flat(), u1]; B.F = F; B.use('stone'); B.pat = PLAIN;
  run(ctx, S, [[0, o.head], [o.c, o.head], [o.c, o.front], [0, o.top]], K.bay, [u0, u1]);
  for (let i = 0; i < 8; i += 2) { const [p, q] = [E[i], E[i + 1]], f = o.foot, h = o.head; B.F = F; B.use('stone'); B.pat = PLAIN; B.quad(F(p, f, o.tip), F(q, f, o.tip), F(q, h, o.c), F(p, h, o.c), K.bay); B.quad(F(p, f, 0), F(p, f, o.tip), F(p, h, o.c), F(p, h, 0), K.bay); B.quad(F(q, f, o.tip), F(q, f, 0), F(q, h, 0), F(q, h, o.c), K.bay); if (near) B.oquad(F(p, f, 0), F(q, f, 0), F(q, f, o.tip), F(p, f, o.tip), K.brown, [0, -1, 0]); }
  for (const [u, v] of W) { if (near) jambs(ctx, F, [u, v, o.sill, o.head], 0.14, K.bay, { pat: PLAIN }); glazed(ctx, F, u, v, o.sill, o.head, near ? -0.12 : 0.02, { w: 0.08 }); }
  if (!near) return;
  for (const s of o.slots) { const u = m(s), at = (y) => o.tip + ((o.c - o.tip) * (y - o.foot)) / (o.head - o.foot) + 0.004; B.F = F; B.use('paint'); B.quad(F(u - 0.012, o.foot, at(o.foot)), F(u + 0.012, o.foot, at(o.foot)), F(u + 0.012, o.head, at(o.head)), F(u - 0.012, o.head, at(o.head)), K.dark); sheet(ctx, F, u - 0.012, u + 0.012, o.head, o.front, o.c + 0.004, K.dark); }
  if (left) { B.F = F; B.use('paint'); box(B, F, 0.23, 0.6, 518.75, 518.89, 0, 0.025, K.white, 'flrt'); box(B, F, 0.23, 0.6, 518.69, 518.75, 0, 0.025, K.red, 'flrd'); box(B, F, 0.42, 0.6, 518.2, 518.6, 0, 0.06, K.grey, 'flrtd'); sheet(ctx, F, 0.46, 0.56, 518.3, 518.48, 0.064, K.dark); }
}

/** The curved front: green panels and windows between upright pieces of concrete. */
function curve(ctx) {
  const { B, near } = ctx, C = PO.curve, F = poFrame(), at = (s, y, c) => { const [x, z] = bow(s, c); return [x, y, z]; }, [y, c] = C.base;
  for (const [s0, s1, c0, c1, top = Y.band[0]] of PO.posts) {
    const tall = top > 530, col = tall ? K.pillar : K.fin, f = tall ? -0.7 : C.glass; B.F = F; B.use('stone'); B.pat = tall ? PLAIN : CAST; B.quad(at(s0, Y.foot, c0), at(s1, Y.foot, c1), at(s1, top, c1), at(s0, top, c0), col);
    B.quad(at(s0, Y.foot, f), at(s0, Y.foot, c0), at(s0, top, c0), at(s0, top, f), col); B.quad(at(s1, Y.foot, c1), at(s1, Y.foot, f), at(s1, top, f), at(s1, top, c1), col); if (tall) B.oquad(at(s0, top, c0), at(s1, top, c1), at(s1, top, f), at(s0, top, f), col, [0, 1, 0]);
  }
  for (let i = 0; i + 1 < PO.posts.length; i++) {
    const { F: Q, L } = poFront(bow(PO.posts[i][1] + 0.08), bow(PO.posts[i + 1][0] - 0.08)); face(ctx, Q, 0, L, Y.foot, y, c, K.base, PLAIN); if (near) { B.F = Q; B.use('stone'); B.pat = PLAIN; B.oquad(Q(0, y, c), Q(L, y, c), Q(L, y, C.panel), Q(0, y, C.panel), K.base, [0, 1, 0]); B.pat = 0; }
    for (const [y0, y1, kind] of C.rows) {
      if (kind === 'glass') { glazed(ctx, Q, 0, L, y0, y1, C.glass, { bars: [0.36], w: 0.07 }); if (near) { B.F = Q; B.use('paint'); box(B, Q, 0.08, L - 0.08, y0 - 0.06, y0, C.glass, C.sill, K.sill, 'ftd'); } continue; }
      sheet(ctx, Q, 0, L, y0, y1, C.panel, y0 === y ? K.leaf : K.green2); if (near && y0 > y) { B.F = Q; B.use('paint'); B.oquad(Q(0, y0, C.panel), Q(L, y0, C.panel), Q(L, y0, C.glass), Q(0, y0, C.glass), K.gate, [0, -1, 0]); }
    }
  }
}

export function buildPolice(B, { lod }) {
  const near = lod === 'near', ctx = { B, near }, U = poChain(poUpper()), east = poChain([PO.E1, PO.E2, PO.E3, PO.E4]), west = poChain([PO.W4, PO.W3, PO.W2, PO.W1]), n = PO.facets.length, w = n + 6;
  // U: Rue Saint-Martin 0-1, terrace 2-3, recess 4, to the curved front 5, the curved front 6 … n + 4, back 5 + n, recess w, terrace w + 1, w + 2, the west from w + 3 on
  street(ctx, U[0], PO.eastSouth, 'eastSouth'); street(ctx, U[1], PO.east, 'east'); ['west', 'west1', 'west2', 'west3', 'west4'].forEach((k, i) => street(ctx, U[w + 3 + i], PO[k], k));
  corner(ctx, east[1], PO.cutNE); corner(ctx, west[1], PO.cutNW); recess(ctx, U[4], PO.recessNE); recess(ctx, U[w], PO.recessNW); curve(ctx);
  const f = PO.cut.floor - 0.1, t = Y.band[0], down = (L, l) => [[0, f], [L - l, f], [L - l, Y.foot], [L, Y.foot], [L, t], [0, t]], up = (L, l) => [[0, Y.foot], [l, Y.foot], [l, f], [L, f], [L, t], [0, t]];
  back(ctx, U[2], PO.terraceNE.at); back(ctx, U[3], PO.terraceE.at, down(U[3].L, 1)); back(ctx, U[w + 1], PO.terraceW.at, up(U[w + 1].L, 0.93)); back(ctx, U[w + 2], PO.terraceNW.at);
  for (const i of [5, n + 5]) wall(ctx, U[i], {});
  if (near) { // rain pipe in the corner of the two streets, the name of the Route du Tunnel beside it
    const [x, , z] = east[0].F(east[0].L + 0.06, 0, 0.1); revolve(B, x, z, [[0.065, Y.foot], [0.065, 518.35], [0.075, 518.36], [0.075, 518.42], [0.065, 518.43], [0.065, t]], 8, K.pipe, { cap: false }); plate(ctx, east[1].F, 0.27, 0.77, 520.42, 520.7, [['ROUTE', 0.165, 0.055], ['DU TUNNEL', 0.03, 0.085]], 0.62);
    { const [u, v] = bow(1.88, 0); revolve(B, u, v, [[0.055, Y.foot], [0.055, t]], 8, K.pipe, { cap: false }); } // another one before the curved front
  }
  // what the bays leave open to the houses next door
  for (const [a, b] of [[PO.W0, [210.32, -1169.67]], [[246.15, -1168.23], PO.E0]]) { const S = poFront(a, b); face(ctx, S.F, 0, S.L, Y.foot, 531.6, 0, K.wall, CAST); }
  // band, leaning roof and its windows round the whole house
  const attic = [PO.eastSouth.attic, PO.east.attic, PO.terraceNE.at, PO.terraceE.at, [], [], [], ...[6.5, 4.83, 3.19, 1.34, -0.45, -3.1, -4.77, -6.56, -8.34, -10.09].map((s, i) => [((PO.facets[i + 1] - s) / (PO.facets[i + 1] - PO.facets[i + 2])) * U[7 + i].L]), [], [], [], PO.terraceW.at, PO.terraceNW.at, ...['west', 'west1', 'west2', 'west3', 'west4'].map((k) => PO[k].attic)];
  const o = PO.bow, out = (i) => (i < 6 || i > n + 4 ? [0, 0] : [i === 6 ? 0 : o, i === n + 4 ? 0 : o]); U.forEach((S, i) => mansard(ctx, S, attic[i], { ends: [i === 0, i === U.length - 1], out: out(i) })); policeRoof(ctx);
}

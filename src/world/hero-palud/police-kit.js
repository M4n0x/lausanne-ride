// Colours and small parts of the police headquarters (police.js, police-roof.js; w28). Owner: hero-palud. ctx = { B, near }, S = { F, L, k0, k1 } a front (police-plan.js poChain), frames as in geom.js.
import { rgb } from './geom.js';
import { PO } from './police-plan.js';

export const CAST = 6.3, PLAIN = 14.3, PANEL = 7, SLATS = 12; // patterns (facade-shader.js): roughcast without joints, smooth stone, sheet metal, slats
export const K = {
  wall: rgb('#a3978b'), base: rgb('#8f8777'), foot: rgb('#86795f'), ledge: rgb('#b3a998'), lintel: rgb('#8a7757'), fin: rgb('#b3a193'), pillar: rgb('#a99677'), pier: rgb('#92867b'), bay: rgb('#6b5849'), brown: rgb('#5a4a43'),
  metal: rgb('#5c5955'), roof: rgb('#676a6b'), gutter: rgb('#2b2a29'), rim: rgb('#a9b4a8'), pale: rgb('#94a68f'), pale2: rgb('#6f8669'), blind: rgb('#6b8a74'), leaf: rgb('#4f7056'), frame: rgb('#3f6b4e'), green: rgb('#558668'), green2: rgb('#3f6348'),
  gate: rgb('#2c5a38'), slat: rgb('#b9cdbb'), plate: rgb('#2b4c9a'), white: rgb('#f0f0ea'), board: rgb('#d4dacf'), red: rgb('#a83a32'), pipe: rgb('#6b6656'), slab: rgb('#b5a894'), dark: rgb('#141516'), glass: rgb('#1d262b'), pane: rgb('#56666a'), sill: rgb('#6f7a6c'), poster: rgb('#24405c'), face: rgb('#6b7f8e'),
  steel: rgb('#8a918c'), grey: rgb('#8b9197'), box: rgb('#a9b3a6'), cooler: rgb('#c9ccc8'), fan: rgb('#3a3d3c'),
};

/** Profile [[before the wall, height], …] from below along a front, from … to; null: on to the next front, mitred with it. out: how much further out it stands at both ends. */
export function run({ B }, { F, L, k0, k1 }, P, col, [a, b] = [null, null], { pat = PLAIN, out = [0, 0] } = {}) {
  const at = ([v, y], e) => { const d = v + out[e]; return F(e ? b ?? L + k1 * d : a ?? -k0 * d, y, d); }; B.F = F; B.use('stone'); B.pat = pat;
  for (let i = 0; i + 1 < P.length; i++) B.quad(at(P[i], 0), at(P[i], 1), at(P[i + 1], 1), at(P[i + 1], 0), col);
  for (const e of [0, 1]) if ((e ? b : a) != null) for (let i = 1; i + 1 < P.length; i++) B.otri(at(P[0], e), at(P[i], e), at(P[i + 1], e), col, F.dir(e ? 1 : -1, 0, 0));
  B.pat = 0;
}
/** Flat painted piece. */
export const sheet = ({ B }, F, a, b, y0, y1, c, col) => { B.F = F; B.use('paint'); B.pat = 0; B.quad(F(a, y0, c), F(b, y0, c), F(b, y1, c), F(a, y1, c), col); };
/** Sides and head of an opening, d deep; sill: its lower side too. */
export function jambs({ B }, F, [a, b, y0, y1], d, col, { pat = CAST, sill = true } = {}) {
  B.F = F; B.use('stone'); B.pat = pat; const q = (p, r, x, y) => B.oquad(F(...p, 0), F(...r, 0), F(...r, -d), F(...p, -d), col, F.dir(x, y, 0));
  q([a, y0], [a, y1], 1, 0); q([b, y0], [b, y1], -1, 0); q([a, y1], [b, y1], 0, -1); if (sill) q([a, y0], [b, y0], 0, 1); B.pat = 0;
}
/** Glass in a frame, with upright bars at `bars` (shares of the width). */
export function glazed(ctx, F, a, b, y0, y1, c, { bars = [], w = 0.06, col = K.frame, kind = 0 } = {}) {
  const { B, near } = ctx; B.F = F; B.use('glass'); B.pat = near ? kind : 0; B.quad(F(a, y0, c), F(b, y0, c), F(b, y1, c), F(a, y1, c), K.glass); B.pat = 0; if (!near) return;
  const f = (p, q, r, s) => sheet(ctx, F, p, q, r, s, c + 0.05, col); f(a, a + w, y0, y1); f(b - w, b, y0, y1); f(a, b, y0, y0 + w); f(a, b, y1 - w, y1); for (const t of bars) { const u = a + (b - a) * t; f(u - w * 0.45, u + w * 0.45, y0, y1); }
}

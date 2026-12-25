// The front of the car park Montbenon on the Chemin de Mornex (w19, report 78): 130 m of offices, five storeys over the entrance level, under the park. Owner: hero-palud.
// It replaces the blank front of a house of the survey that lies under the park and has no outline of its own (the front stood 0.3 m before the wall 'montbenon-parking-o/-e' of the walls layer, which carries the
// ground of the park and stays as it is: collider, cut of the terrain). The sides and the roof under the lawn stay as surveyed.
// Laser 2025: ledges 468.1, 471.1 … 482.95, sills 0.9 m over them, ends of the front, top of the parapet 484.6. Aerial photo 2023: the letters stand 47 to 80 m from the west end. Photo of the city: windows
// 1.6 m apart with dark panels under them, white blinds, red letters, red band over the entrance, shop to its left, concrete piers. ASSUMED: the entrance level more than 17 m from the entrance (glass between piers like
// beside it), which blinds are down. LEFT OUT: the pier in the middle of the entrance (the way of the game runs there); the parapet stands 0.9 m further back in truth.
// Frame: u along the front from the west end, seen left to right from the street, c outward.
import { box, makeFrame, rgb, hash, mix } from './geom.js';
import { windows, WIN } from './facade.js';
import { letters } from './etraz.js';
import { strips, DETAIL } from './fronts.js';

export const PM = {
  o: [-676.4, -592.5], t: [0.95101, 0.30917], a: -0.8, L: 129.5, m: 1.6, ledges: [468.1, 471.1, 474.05, 477.0, 479.95], roof: 482.95, top: 484.75, ground: 464.85,
  mouth: [59.1, 67.7], entrance: [55.9, 71.5], band: [54.7, 72.5], letters: [47.2, 79.4], shop: [43.7, 54.7], pier: 8.2,
};
export const pmonFrame = () => makeFrame(PM.o, PM.t, [-PM.t[1], PM.t[0]]);
const K = {
  slab: rgb('#d9d7d0'), white: rgb('#e8e8e4'), panel: rgb('#1c3440'), blind: rgb('#c9cbc8'), blindD: rgb('#a9adad'), red: rgb('#cf2027'), redD: rgb('#8d161b'), conc: rgb('#a39e94'), dark: rgb('#121416'), steel: rgb('#5a5d60'), blue: rgb('#1d5fa8'), stripe: rgb('#f0f0ec'), lit: rgb('#efe6cd'),
};
const PANE = [rgb('#2b373e'), rgb('#364248'), rgb('#222c32')];

export function buildParkingMontbenon(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', ctx = { B, near }, F = pmonFrame(), { a: U, L, m, ledges, roof, top, ground } = PM, n = Math.round((L - U) / m), d = (L - U) / n;
  const paint = () => { B.F = F; B.use('paint'); B.pat = -1; }; paint();
  // storeys: ledge, dark panels, sill, windows with their blinds between white posts
  for (const [k, y] of ledges.entries()) {
    const z = (ledges[k + 1] ?? roof) - 0.14; paint();
    box(B, F, U, L, y - 0.14, y + 0.12, -0.2, 0.25, K.slab, near ? 'flrtd' : 'f'); if (!near) { box(B, F, U, L, y + 0.12, y + 0.95, -0.2, 0.08, mix(K.panel, K.white, 0.2), 'f'); windows(ctx, F, U, L, y + 0.95, z, 0.08, n, K.white, WIN); continue; }
    box(B, F, U, L, y + 0.12, y + 0.95, -0.2, 0.06, K.white, 'flr'); box(B, F, U, L, y + 0.85, y + 0.95, 0, 0.16, K.white, 'ftd'); box(B, F, U, L, z - 0.12, z, 0, 0.14, K.white, 'fd');
    for (let i = 0; i < n; i++) {
      const a = U + i * d, b = a + d, h = hash(i * 17 + 3, k * 23 + 11), v = hash(i * 5 + 1, k * 7 + 2), y0 = y + 0.95, y1 = z - 0.12; paint();
      box(B, F, a, a + 0.12, y0, y1, 0.02, 0.15, K.white, i ? 'flr' : 'fr'); box(B, F, a + 0.09, b - 0.03, y + 0.2, y + 0.82, 0, 0.085, K.panel, 'f');
      const down = h < 0.55 ? 1 : h < 0.75 ? 0.45 : 0; if (down) box(B, F, a + 0.12, b, y1 - (y1 - y0) * down, y1, 0, 0.075, v < 0.7 ? K.blind : K.blindD, 'f'); if (down < 1) { B.use('glass'); box(B, F, a + 0.12, b, y0, y1 - (y1 - y0) * down, 0, 0.05, PANE[Math.floor(v * 3)], 'f'); }
    }
  }
  // roof edge, white railing panels, the red letters before them
  paint(); box(B, F, U, L, roof - 0.14, roof + 0.12, -0.4, 0.34, K.slab, near ? 'flrtd' : 'ft'); box(B, F, U, L, roof + 0.12, top, -0.3, 0.05, mix(K.white, K.slab, 0.5), 'flr'); box(B, F, U, L, top - 0.02, top + 0.06, -0.4, 0.12, K.slab, 'flrtdb');
  if (near) for (let i = 1; i < n / 2; i++) box(B, F, U + i * 2 * d - 0.03, U + i * 2 * d + 0.03, roof + 0.12, top, 0.05, 0.09, K.steel, 'flr');
  sign(B, F, near);
  // entrance level: concrete, glass between piers, the shop, the mouth with its red band
  const y1 = ledges[0] - 0.14, [e0, e1] = PM.entrance, [q0, q1] = PM.mouth; paint();
  for (const [a, b] of [[U, e0], [e1, L]]) box(B, F, a, b, ground - 0.6, y1, -0.2, 0.04, K.conc, 'flr');
  for (const [a, b] of [[e0, q0], [q1, e1]]) box(B, F, a, b, ground - 0.6, y1 - 0.9, -0.2, 0.05, K.dark, 'f');
  box(B, F, PM.band[0], PM.band[1], 467.2, 468.2, 0, 0.45, K.red, near ? 'flrtd' : 'f'); if (!near) return;
  box(B, F, PM.shop[0], PM.shop[1] - 0.05, 467.15, 468.1, 0, 0.38, K.red, 'flrtd'); letters(B, F, 'SHOP', 49, 467.42, 0.42, 0.39, K.stripe, 0.17); box(B, F, 46.9, 48.6, 467.2, 468.05, 0.3, 0.392, K.stripe, 'f');
  letters(B, F, 'PARKING DE MONTBENON', 56.3, 467.5, 0.38, 0.46, K.stripe, 0.16); letters(B, F, 'ENTREE', 66.2, 467.5, 0.38, 0.46, K.stripe, 0.16);
  for (const u of [65.6, 69.2]) { box(B, F, u - 0.05, u + 0.05, 467.55, 467.9, 0.4, 0.46, K.stripe, 'f'); B.otri(F(u - 0.17, 467.62, 0.46), F(u + 0.17, 467.62, 0.46), F(u, 467.42, 0.46), K.stripe, F.dir(0, 0, 1)); } // arrows down
  for (const u of [e0 - 0.5, e1 + 0.5]) box(B, F, u - 0.5, u + 0.5, ground - 0.6, y1, 0, 0.42, K.conc, 'flr');
  const bays = []; for (let u = e0 - 1; u > 1; u -= PM.pier) bays.push([Math.max(0.3, u - PM.pier), u]); for (let u = e1 + 1; u < L - 1; u += PM.pier) bays.push([u, Math.min(L - 0.3, u + PM.pier)]);
  for (const [i, [a, b]] of bays.entries()) {
    const shop = a > 40 && b < 56, c = Math.max(2, Math.round((b - a) / 1.9)), w = (b - a - 0.5) / c; paint(); box(B, F, a - 0.02, a + 0.5, ground - 0.6, y1, 0, 0.25, K.conc, 'flr');
    for (let k = 0; k < c; k++) { const u = a + 0.5 + k * w, door = !shop && k === c >> 1; B.use('glass'); box(B, F, u + 0.05, u + w - 0.05, ground + (door ? 0.05 : 0.35), y1 - 0.35, 0, 0.07, PANE[Math.floor(hash(i, k) * 3)], 'f'); paint(); box(B, F, u - 0.04, u + 0.04, ground, y1 - 0.35, 0, 0.13, door || shop ? K.white : K.steel, 'flr'); if (shop) { box(B, F, u + 0.1, u + w - 0.1, ground + 0.3, ground + 1.3, 0, 0.3, k % 2 ? K.lit : K.blue, 'flrt'); } if (door) box(B, F, u + w * 0.5 - 0.04, u + w * 0.5 + 0.04, ground, y1 - 0.35, 0, 0.12, K.white, 'flr'); }
  }
  // barriers and ticket posts in the closed parts beside the mouth
  for (const [a, b] of [[e0, q0], [q1, e1]]) { const s = a === e0 ? a + 0.35 : b - 0.35; box(B, F, s - 0.18, s + 0.18, ground, ground + 1.15, 0.1, 0.5, K.blue, 'flrt'); for (let k = 0; k < 6; k++) { const w = (b - a - 0.7) / 6, u = a === e0 ? s + 0.18 + k * w : s - 0.18 - (k + 1) * w; box(B, F, u, u + w, ground + 0.92, ground + 1.02, 0.25, 0.3, k % 2 ? K.red : K.stripe, 'fbtd'); } }
  B.pat = 0;
}
/** PARKING MONTBENON: capitals twice as wide as usual, 1.15 m high, red to the street, dark from the park. */
function sign(B, F, near) {
  const [a, b] = PM.letters, text = 'PARKING MONTBENON', h = 1.15, y = PM.roof + 0.3, w = letters(B, F, text, 0, 0, h, 0, null, 0.17, false), k = (b - a) / w;
  const S = (c, back) => { const o = F(back ? b : a, 0, c), s = back ? -k : k; return makeFrame([o[0], o[2]], [F.t[0] * s, F.t[1] * s], back ? [-F.n[0], -F.n[1]] : F.n); };
  if (!near) { box(B, F, a, b, y + 0.1, y + h - 0.1, 0, 0.36, mix(K.red, K.white, 0.55), 'f'); return; }
  const f = S(0.42), r = S(0.3); for (const [G, col] of [[f, K.red], [r, K.redD]]) { B.F = F; letters(B, G, text, 0, y, h, 0, col, 0.17); }
}
/** Ring of the strip with the surveyed front, 0.3 m before the line of the frame. */
export const pmonHide = () => strips(pmonFrame(), [[[PM.a, 0.3], [PM.L, 0.3]]], 0.25, 0.4);
export const pmonDetails = () => strips(pmonFrame(), [[[PM.a, 0.3], [PM.L, 0.3]]], DETAIL, 0.8);

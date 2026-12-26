// Le Closelet, the shopping centre between the Avenue d'Ouchy and the Avenue de Montchoisi (w19, report 107): the way in, with Migros and Denner, is the short front to the crossing with its round gable.
// Owner: hero-palud. Replaces the surveyed walls of that front, of the one along the Avenue d'Ouchy and of the corner to the Chemin du Closelet; volume and roof stay.
// Laser 2025: roof 448.1 (its edge along the Avenue d'Ouchy), attic 448.9 on the short front and round both corners, top of the gable 450.4, pavement 439.7 falling to 435.6. Street photo (KartaView 2018, looked at only): three bays with a wide arched window in the middle, balustrades under the
// arched windows, high openings of the ground floor with DENNER (left) and MIGROS (middle), mouldings. The front along the Avenue d'Ouchy goes on in the same way (seen from the side only: number of bays ASSUMED).
import { box, makeFrame, rgb, archOutline, bandAlong, mix, scale } from './geom.js';
import { wall } from './kit.js';
import { room, letters } from './etraz.js';
import { strips, DETAIL } from './fronts.js';

export const CL = {
  ring: [[-86.6, -84.5], [-98.5, -88.5], [-111.7, -78.2], [-112.3, -72.1]], roof: 448.1, attic: 448.9, gable: { mid: 6.2, half: 3.2, top: 450.14 }, floor: 443.75,
  ground: [[439.7, 438.25], [438.1, 436.3], [436.2, 435.6]],
  bays: [[{ u: 2.0, w: 2.3 }, { u: 6.2, w: 4.0, big: true }, { u: 10.6, w: 2.4 }], [{ u: 2.4, w: 2.5 }, { u: 6.4, w: 2.5 }, { u: 10.4, w: 2.5 }, { u: 14.4, w: 2.5 }], [{ u: 3.06, w: 2.6 }]],
};
const side = (i) => { const [a, b] = [CL.ring[i], CL.ring[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { Q: makeFrame(a, t, [-t[1], t[0]]), L }; };
export const clFrame = () => side(0).Q;
export const clSides = () => [0, 1, 2].map(side);
const K = { stone: rgb('#b7ad99'), trim: rgb('#cbc2ae'), base: rgb('#8f887b'), dark: rgb('#1a1c1d'), frame: rgb('#3a3632'), bar: rgb('#b08b52'), glass: rgb('#2a343a'), cap: rgb('#7d7f7e'), tint: rgb('#c2581d'), red: rgb('#7b2a22') };

export function buildCloselet(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', ctx = { B, near, plain: -1 };
  for (const [s, { Q, L }] of clSides().entries()) {
    const [g0, g1] = CL.ground[s], lo = Math.min(g0, g1) - 0.6, at = (u) => g0 + ((g1 - g0) * u) / L, G = CL.gable, crest = s === 1 ? CL.roof : CL.attic, style = { pat: -1, col: K.stone, trim: K.trim, bar: K.bar, reveal: scale(K.stone, 0.9) }, ops = [];
    for (const { u, w, big } of CL.bays[s]) ops.push({ u, w, y0: 444.85, y1: big ? 448.55 : 447.55, arch: true, rise: big ? 1.75 : w / 2, seg: big ? 12 : 9, cols: big ? 6 : 4, rows: 2, kind: 'glass', sill: false, trimSeg: 10, trimW: 0.2 }, { u, w, y0: Math.max(at(u - w / 2), at(u + w / 2)) + 0.03, y1: 443.2, kind: 'dark', trim: false, sill: false, depth: 3.7 });
    // the wall with its gable, the attic, cornices
    const arc = s ? null : Array.from({ length: 15 }, (_, k) => { const e = Math.PI * (k / 14); return [G.mid + G.half * Math.cos(e), CL.attic + (G.top - CL.attic) * Math.sin(e)]; });
    wall(ctx, Q, 0, L, lo, crest, style, ops, s ? null : [[0, lo], [L, lo], [L, CL.attic], ...arc, [0, CL.attic]]);
    B.F = Q; B.use('stone'); B.pat = -1; const f = near ? 'flrtd' : 'ft', skip = s ? [[0, L]] : [[0, G.mid - G.half], [G.mid + G.half, L]];
    for (const [a, b] of skip) { box(B, Q, a, b, 447.86, 448.1, 0, 0.32, K.trim, f); if (s === 1) continue; box(B, Q, a, b, CL.attic - 0.12, CL.attic + 0.02, -0.4, 0.12, K.trim, f + 'b'); box(B, Q, a, b, CL.roof - 0.1, CL.attic, -0.4, -0.35, K.stone, 'b'); }
    if (s === 1) for (const [a, b] of [[0, 1.1], [L - 1.1, L]]) box(B, Q, a, b, CL.roof - 0.02, CL.attic, -0.9, 0.06, K.trim, 'fblrt');
    box(B, Q, 0, L, CL.floor - 0.3, CL.floor, 0, 0.2, K.trim, f);
    if (arc) { bandAlong(B, Q, [...arc].reverse(), 0.24, 0.3, K.trim, {}); for (let k = 0; k + 1 < arc.length; k++) { const [p, q] = [arc[k], arc[k + 1]]; B.oquad(Q(p[0], p[1] + 0.02, 0.3), Q(q[0], q[1] + 0.02, 0.3), Q(q[0], q[1] + 0.02, -0.5), Q(p[0], p[1] + 0.02, -0.5), K.cap, Q.dir(0, 1, 0)); B.otri(Q(p[0], p[1], -0.5), Q(q[0], q[1], -0.5), Q(G.mid, CL.roof - 0.1, -0.5), K.stone, Q.dir(0, 0, -1)); } }
    if (!near) continue;
    for (const [k, { u, w, big }] of CL.bays[s].entries()) {
      const a = u - w / 2, b = u + w / 2, y0 = Math.max(at(a), at(b)) + 0.03, y1 = 443.2, r0 = a - 0.3, r1 = b + 0.3;
      // balustrade: rail and plinth between two blocks, turned posts
      B.use('stone'); B.pat = -1; box(B, Q, r0, r1, CL.floor, CL.floor + 0.18, 0, 0.42, K.trim, 'flrtd'); box(B, Q, r0, r1, 444.68, 444.85, 0.02, 0.44, K.trim, 'flrtd'); for (const x of [r0, r1 - 0.28]) box(B, Q, x, x + 0.28, CL.floor + 0.18, 444.68, 0, 0.4, K.trim, 'flr');
      const n = Math.round((w + 0.04) / 0.27); for (let i = 0; i < n; i++) { const x = r0 + 0.28 + ((i + 0.5) * (r1 - r0 - 0.56)) / n; box(B, Q, x - 0.05, x + 0.05, CL.floor + 0.18, 444.68, 0.16, 0.28, K.trim, 'flr'); box(B, Q, x - 0.085, x + 0.085, CL.floor + 0.3, CL.floor + 0.55, 0.12, 0.32, K.trim, 'flrtd'); }
      // ground floor: lit shop behind glass, dark board for the name; the middle one of the gable is the way in
      const door = s === 0 && !!big, c = -0.32; room(B, Q, a + 0.02, b - 0.02, y0, y1, c, 3.2, 120 + s * 9 + k, s ? K.red : K.tint); B.use('pane'); B.pat = -1; box(B, Q, a, b, y0, y1 - 0.8, c + 0.03, c + 0.03, K.glass, 'f'); B.use('paint');
      box(B, Q, a, b, y1 - 0.85, y1, c, -0.12, K.dark, 'fd'); const m = door ? 4 : 2; for (let i = 0; i <= m; i++) { const x = a + 0.04 + ((w - 0.08) * i) / m; box(B, Q, x - 0.035, x + 0.035, y0, y1 - 0.85, c, c + 0.1, K.frame, 'flr'); }
      box(B, Q, a, b, door ? 441.95 : y0, door ? 442.03 : y0 + 0.25, c, c + 0.09, K.frame, 'ftd'); if (door) for (const x of [u - 0.12, u + 0.12]) box(B, Q, x - 0.015, x + 0.015, y0 + 0.8, y0 + 1.6, c + 0.1, c + 0.15, K.bar, 'flr');
      if (big) { B.use('paint'); letters(B, Q, 'LE CLOSELET', u - 1.32, 446.62, 0.25, -0.1, K.trim, 0.12); box(B, Q, a + 0.1, b - 0.1, 446.5, 446.56, -0.2, -0.12, K.bar, 'f'); }
    }
    B.use('stone'); B.pat = -1; for (const u of s ? [0.35, L - 0.35] : [0.35, 3.72, 8.88, L - 0.35]) box(B, Q, u - 0.3, u + 0.3, lo, CL.floor - 0.3, 0, 0.12, K.trim, 'flr');
  }
  B.pat = 0;
}
const runs = () => clSides().map(({ Q, L }) => [Q, [[[0, 0], [L, 0]]]]);
export const clHide = () => runs().flatMap(([Q, r]) => strips(Q, r, 0.6, 0.5));
export const clDetails = () => runs().flatMap(([Q, r]) => strips(Q, r, DETAIL, 0.9));

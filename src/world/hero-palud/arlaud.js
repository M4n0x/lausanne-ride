// Espace Arlaud (Musée Arlaud, 1840; w19), Place de la Riponne 2bis: grey-green molasse, a rustic ground floor with round arches, tall windows under straight hoods, an attic of
// blank panels with three windows in the middle. Owner: hero-palud. The surveyed volume and roof stay (block 710). Outline, storeys, cornices, chimneys, the three awnings:
// 2025 laser survey. Windows, door, pilasters, banner: free photos of the front and of the west end; the east end is drawn like the west one, the side to the lower
// terrace like the front without its door: no free photo shows them. Frame: u along the front from its east corner to the west, y up, c outward to the square (north).
import { box, inscription, makeFrame, rgb } from './geom.js';
import { front, rectRing, runLength, strips } from './fronts.js';

const L = Math.hypot(23.3, 12), T = [-23.3 / L, -12 / L];
export const AR = {
  frame: { o: [-118.5, -953.7], t: T, n: [-T[1], T[0]] }, u: [-0.5, 26.3], c: [-13.2, 0.15], foot: 490.6, ground: 500.6, belt: 506.1, cornice: 510.15, eaves: 513.02,
  bays: [2.6, 5.0, 7.4, 11.0, 13.4, 15.8, 19.4, 21.85, 24.2], door: 13.4,
  chimneys: [[8.0, 9.3, -5.7, -4.1, 517.0], [16.5, 17.9, -5.7, -4.1, 517.0], [8.5, 9.3, -1.4, -0.5, 514.45], [16.4, 17.1, -1.3, -0.6, 514.4], [-0.45, 0.1, -9.0, -8.1, 514.1], [25.6, 26.2, -9.0, -8.1, 514.1]],
};
export const arFrame = () => makeFrame(AR.frame.o, AR.frame.t, AR.frame.n);
const runs = () => { const [a, b] = AR.u, [d, c] = AR.c; return { front: [[a, c], [b, c]], west: [[b, c], [b, d]], back: [[b, d], [a, d]], east: [[a, d], [a, c]] }; };
export const arHide = () => [...strips(arFrame(), Object.values(runs()), 1.1, 0.4), rectRing(arFrame(), [8.3, 17.2, -5.7, -3.6])];

const K = { stone: rgb('#8e9080'), low: rgb('#858777'), trim: rgb('#9a9c8b'), panel: rgb('#a09f92'), bar: rgb('#2b2f2e'), leaf: rgb('#3a332b'), yellow: rgb('#d9c62c'), black: rgb('#1c1c1a'), cloth: rgb('#cfcdc4'), brick: rgb('#8d8478') };
const S = { pat: 1, col: K.stone, trim: K.trim, bar: K.bar, reveal: K.trim }, G = { ...S, pat: 2, col: K.low };

export function buildArlaud(B, { lod = 'near' } = {}) {
  const near = lod === 'near', ctx = { B, near }, F = arFrame(), R = runs(), A = AR;
  const arches = (at, w = 1.35) => ({ at, w, y0: 501.9, y1: 504.85, arch: true, cols: 2, rows: 4, barW: 0.045, trimW: 0.2, seg: 8, sill: true });
  const bands = [[501.55, 501.75, 0.1, K.trim], [505.6, 505.8, 0.12, K.trim], [505.8, A.belt, 0.4, K.trim], [506.65, 506.8, 0.1, K.trim], [509.5, 509.65, 0.1, K.trim], [509.8, 509.95, 0.35, K.trim], [509.95, A.cornice, 0.6, K.trim],
    [512.25, 512.4, 0.1, K.trim], [512.55, 512.72, 0.4, K.trim], [512.72, A.eaves, 0.7, K.trim]];
  const side = (run, low, mid, attic, y0) => {
    const l = runLength(run), Q = front(ctx, F, run, { y0, y1: 505.6, style: G, rows: low }); front(ctx, F, run, { y0: 505.6, y1: A.cornice, style: S, rows: mid }); front(ctx, F, run, { y0: A.cornice, y1: A.eaves, style: S, rows: attic, bands });
    B.F = Q; B.use('stone'); B.pat = 0;
    for (const u of [0.55, l - 0.55]) for (const [p, q] of [[506.8, 509.5], [A.cornice, 512.25]]) box(B, Q, u - 0.4, u + 0.4, p, q, 0, 0.12, K.trim, 'flr');       // corner pilasters
    return Q;
  };
  /** Blank panel in a flat frame. */
  const panel = (Q, a, b) => { B.F = Q; B.use('stone'); B.pat = 0; const y0 = 510.5, y1 = 512.05; box(B, Q, a, b, y0, y1, 0, 0.03, K.panel, 'f'); if (near) { box(B, Q, a - 0.12, b + 0.12, y1, y1 + 0.12, 0, 0.08, K.trim, 'flrd'); box(B, Q, a - 0.12, b + 0.12, y0 - 0.12, y0, 0, 0.08, K.trim, 'flrt'); for (const u of [a - 0.12, b]) box(B, Q, u, u + 0.12, y0, y1, 0, 0.08, K.trim, 'flr'); } };
  /** Straight hood over a window. */
  const hood = (Q, u, w) => { B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, u - w / 2 - 0.3, u + w / 2 + 0.3, 509.12, 509.26, 0, 0.28, K.trim, 'flrtd'); if (near) box(B, Q, u - w / 2 - 0.2, u + w / 2 + 0.2, 508.98, 509.12, 0, 0.12, K.trim, 'flrd'); };
  const rect = (at) => ({ at, w: 1.15, y0: 506.85, y1: 508.85, cols: 2, rows: 3, barW: 0.045, trimW: 0.18 }), top = (at) => ({ at, w: 1.15, y0: 510.6, y1: 512.1, cols: 2, rows: 2, barW: 0.045, trimW: 0.16 });

  // the front to the square and, mirrored and without door, the side over the lower terrace
  const flip = (l) => (u) => l - u;
  for (const [run, main] of [[R.front, true], [R.back, false]]) {
    const at = main ? A.bays.map((u) => u - A.u[0]) : A.bays.map((u) => flip(runLength(run))(u - A.u[0])).reverse(), d = main ? A.door - A.u[0] : null, mid = at.slice(3, 6);
    const low = [arches(at.filter((u) => u !== d)), ...(main ? [{ at: [d], w: 1.8, y0: 500.95, y1: 505.0, arch: true, kind: 'door', leaf: K.leaf, trimW: 0.3, seg: 8 }] : [])];
    const Q = side(run, low, [rect(at)], [top(mid)], main ? A.ground : A.foot); for (const u of at) hood(Q, u, 1.15);
    panel(Q, 1.4, mid[0] - 2.3); panel(Q, mid[2] + 2.3, runLength(run) - 1.4);
    B.F = Q; B.use('stone'); B.pat = 0; for (const u of [mid[0] - 1.8, mid[2] + 1.8]) for (const [p, q] of [[A.ground, 505.6], [506.8, 509.5], [A.cornice, 512.25]]) box(B, Q, u - 0.35, u + 0.35, p, q, 0, 0.14, K.trim, 'flr'); // pilasters of the middle part
    if (!main) continue;
    for (const s of [-1, 1]) box(B, Q, d + s * 1.42 - 0.2, d + s * 1.42 + 0.2, A.ground, 505.6, 0, 0.2, K.trim, 'flr');                                              // piers beside the door, step before it
    box(B, Q, d - 1.7, d + 1.7, A.ground, 500.97, 0, 0.45, K.trim, 'flrt');
    if (near) inscription(B, Q, 'ESPACE ARLAUD', d, 505.24, 0.24, 0.02, K.black);
    if (near) for (let i = 0; i < 5; i++) box(B, Q, d - 0.5 + i * 0.25 - 0.05, d - 0.5 + i * 0.25 + 0.05, 506.2, 506.62, 0.03, 0.16, K.trim, 'flr');                   // small balusters under the middle window
    // awnings of the west wing, almost level (laser), the yellow banner between wing and middle
    B.use('paint'); for (const u of at.slice(6)) B.oquad(Q(u - 0.65, 509.08, 0.3), Q(u + 0.65, 509.08, 0.3), Q(u + 0.65, 508.9, 1.35), Q(u - 0.65, 508.9, 1.35), K.cloth, Q.dir(0, 1, 0.6));
    const b = mid[2] + 1.8; box(B, Q, b - 0.45, b + 0.45, 502.2, 509.2, 0.72, 0.76, K.yellow, 'fblrtd'); if (near) { box(B, Q, b - 0.55, b + 0.55, 509.2, 509.26, 0, 0.78, K.black, 'flrtd'); [...'ESPACE'].forEach((t, i) => inscription(B, Q, t, b, 508.2 - i * 0.42, 0.32, 0.77, K.black)); [...'ARLAUD'].forEach((t, i) => inscription(B, Q, t, b, 505.3 - i * 0.42, 0.32, 0.77, K.black)); }
  }
  // ends: three arches below, three smaller round windows above, one long blank panel
  for (const run of [R.west, R.east]) {
    const l = runLength(run), at = [l * 0.2, l * 0.5, l * 0.8], Q = side(run, [arches(at, 1.45)], [{ at, w: 0.95, y0: 506.95, y1: 508.75, arch: true, cols: 2, rows: 3, barW: 0.045, trimW: 0.18, seg: 7 }], [], A.foot);
    for (const u of at) hood(Q, u, 1.1); panel(Q, 1.4, l - 1.4);
  }
  B.F = F; B.use('stone'); B.pat = 0; for (const [u0, u1, c0, c1, y] of A.chimneys) { box(B, F, u0, u1, 512.8, y - 0.12, c0, c1, K.brick, 'fblr'); box(B, F, u0 - 0.06, u1 + 0.06, y - 0.12, y, c0 - 0.06, c1 + 0.06, K.trim, 'fblrtd'); }
  B.F = null; return B;
}

// The vault under the north end of the Pont Bessières (w19, reports 79): the terrace of the bar Les Grandes Roches goes on under the bridge.
// Its plan, pure numbers, Node- and worker-safe. Drawn by bridges.js, ridden through colliders.js, opened in the wall by subways/openings.js.
//
// Laser points of 2025: along 15 m of the south-west face no return at all between floor and street, while the masonry on both sides of them
// gives plenty; the floor (506.3) reaches the face everywhere and shows again on the ledge behind the bridge (506.8). Not measured, as no laser
// saw it: the arch (rise and crown as on the opposite abutment, bridges.js), the back wall (behind it lies the Terrasse Mère-Sofia, 516), and
// a gap of about 2.4 m beside the pier through which the ledge can be reached there; it is closed here.
// The hill stays in the heightfield (the street lies on it), as at every tunnel.
//
// Frame: a = m along the face from the pier to the north-west, d = m in from the face.
export const O = [161.197, -799.218], A = [-0.678, -0.7347], D = [0.735, -0.678];
export const W = 15, DEEP = 16.4, CROWN = 513.99, RISE = 4.5, FROM = 2.78;      // FROM: masonry between pier and arch
export const R = (W * W / 4 + RISE * RISE) / (2 * RISE), SPRING = CROWN - RISE;
export const at = (a, d) => [O[0] + A[0] * a + D[0] * d, O[1] + A[1] * a + D[1] * d];
export const frame = (x, z) => [(x - O[0]) * A[0] + (z - O[1]) * A[1], (x - O[0]) * D[0] + (z - O[1]) * D[1]];
export const floor = (d) => 506.3 + 0.03 * Math.max(0, d);
/** Underside of the arch over a */
export const arch = (a) => CROWN - R + Math.sqrt(Math.max(0, R * R - (a - W / 2) ** 2));
/** Is (x, z) under the vault, at least r from its walls? */
export const inVault = (x, z, r = 0) => { const [a, d] = frame(x, z); return a >= r && a <= W - r && d >= 0 && d <= DEEP - r; };

/** The opening in the wall along the terrace, as a body of subways/cut.js: { box, planes } */
export function opening() {
  const c = [at(0, -1), at(W, -1), at(W, 0.7), at(0, 0.7)], X = c.map((p) => p[0]), Z = c.map((p) => p[1]), y0 = floor(0) - 0.3, y1 = CROWN + 0.04;
  const side = (n, p) => [n[0], 0, n[1], -n[0] * p[0] - n[1] * p[1]], neg = (n) => [-n[0], -n[1]];
  return { box: [Math.min(...X), y0, Math.min(...Z), Math.max(...X), y1, Math.max(...Z)],
    planes: [side(neg(A), c[0]), side(A, c[1]), side(D, c[2]), side(neg(D), c[0]), [0, 1, 0, -y1], [0, -1, 0, y0]] };
}

const quads = (n, f) => { for (let i = 0; i < n; i++) f(i / n, (i + 1) / n); };
/** Barrel, walls and floor. g: geometry groups of the bridges */
export function drawVault(g, C) {
  const P = (a, d, y) => { const [x, z] = at(a, d); return [x, y, z]; }, N = 20, M = 8;
  quads(M, (e, f) => {
    const d0 = e * DEEP, d1 = f * DEEP;
    const s = e ? d0 : -0.06;      // out to the ring of voussoirs before the face
    quads(N, (p, q) => { const a = p * W, b = q * W; g.ashlar.quad(P(a, s, arch(a)), P(b, s, arch(b)), P(b, d1, arch(b)), P(a, d1, arch(a)), C.vouB); });
    for (const a of [0, W]) g.ashlar.quad(P(a, s, floor(d0) - 0.4), P(a, d1, floor(d1) - 0.4), P(a, d1, SPRING), P(a, s, SPRING), C.pierStone);
    quads(4, (p, q) => g.concrete.quad(P(p * W, d0 - (e ? 0 : 0.6), floor(d0)), P(p * W, d1, floor(d1)), P(q * W, d1, floor(d1)), P(q * W, d0 - (e ? 0 : 0.6), floor(d0)), FLOOR));
  });
  quads(N, (p, q) => { const a = p * W, b = q * W; g.ashlar.quad(P(a, DEEP, floor(DEEP) - 0.4), P(b, DEEP, floor(DEEP) - 0.4), P(b, DEEP, arch(b)), P(a, DEEP, arch(a)), C.pierStone); });
}
const FLOOR = [0.30, 0.29, 0.28];   // trodden asphalt, as on the terrace

/** Floor to ride on and the walls round it */
export function vaultColliders(world) {
  const id = 'grandes-roches:vault', p = (d) => { const [x, z] = at(W / 2, d); return { x, z, y: floor(d), top: SPRING + 3 }; };
  world.addTunnel([p(-0.6), p(DEEP)], W, { id, walls: false, own: true, reach: 2.6 });
  const wall = (a, b) => world.addWall(...at(...a), ...at(...b), { yMin: 505, yMax: CROWN, kind: 'wall', id, own: true });
  wall([0, 0], [0, DEEP]); wall([0, DEEP], [W, DEEP]); wall([W, DEEP], [W, 0]);
}

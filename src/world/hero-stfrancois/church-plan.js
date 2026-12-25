// Église Saint-François as measured (Node-safe): the plan and heights of the model in church.js and of its colliders.
// Own frame: u along the ridge to the east, v to the south, y absolute; read off the classified laser scan of 2025 (walls and
// buttresses too: they are in it as class 26, roofs as class 6). Good to about 0.2 m; test/church-stfrancois.test.js keeps it.
const A = (4.183 * Math.PI) / 180, C = Math.cos(A), S = Math.sin(A);
export const ORIGIN = [-72.0, -612.779];
export const toWorld = (u, v) => [ORIGIN[0] + u * C - v * S, ORIGIN[1] + u * S + v * C];
export const toPlan = (x, z) => { const dx = x - ORIGIN[0], dz = z - ORIGIN[1]; return [dx * C + dz * S, -dx * S + dz * C]; };

export const GROUND = 494.2, EAVE = 511.75, RIDGE = 521.45;
/** Walls of the nave, the choir's sides and corners (A … E, from the south round the east end to the north). */
export const NAVE = { u0: 1.15, u1: 45.1, n: -7.75, s: 7.75 };
export const CHOIR = { s: 5.2, n: -5.75, ring: [[49.05, 5.3], [53.3, 3.95], [54.65, -0.35], [53.3, -4.65], [49.1, -5.9]], c: [48, -0.3] };
export const CHOIR_EAVE = [[49.2, 6.5], [54.2, 4.55], [55.75, -0.55], [54.1, -5.45], [49.3, -6.65]];
export const TOWER = { u0: 36.7, u1: 44.2, n: -15.5, s: -8.3, c: [40.7, -11.97], turrets: [[37.62, -8.8], [43.6, -8.9], [43.35, -14.95], [37.46, -14.94]] };

/** Buttresses: the wall they stand on (n: outward direction), a … b along it (u or v), and the outline [distance, height] from the
 *  foot up: upright to the height, then sloping to the next distance. g: a little gable at the head of these steps. */
const but = (n, a, b, at, prof, g = []) => ({ n, a, b, at, prof, g });
export const BUTTRESSES = [
  // west front and north side of the nave
  but('w', -7.95, -6.65, 1.15, [[1.6, 502.0], [1.4, 502.2], [1.4, 507.0], [1.1, 507.3], [1.1, 509.6], [0, 510.4]]),
  but('w', 5.85, 7.2, 1.15, [[1.6, 502.0], [1.4, 502.2], [1.4, 507.0], [1.1, 507.3], [1.1, 509.6], [0, 510.4]]),
  but('n', 1.15, 2.3, -7.75, [[1.35, 507.0], [1.2, 507.2], [1.2, 509.7], [0, 510.4]]),
  but('n', 10.2, 11.3, -7.75, [[1.35, 507.0], [1.2, 507.2], [1.2, 509.7], [0, 510.4]]),
  // stubs over the south aisle and the sacristy
  but('s', 21.0, 21.9, 7.75, [[0.9, 505.4], [0, 506.1]]), but('s', 28.4, 29.4, 7.75, [[0.9, 505.9], [0, 506.7]]),
  but('s', 34.5, 35.5, 7.8, [[1.4, 507.0], [0, 508.9]]), but('s', 42.9, 44.0, 7.9, [[1.4, 507.0], [0, 508.5]]),
  // chapels on the north side
  but('w', -11.8, -10.7, 2.7, [[1.1, 499.6], [0, 501.3]]), but('n', 2.7, 3.7, -11.75, [[1.15, 499.6], [0, 501.2]]),
  but('n', 8.6, 9.5, -13.1, [[0.75, 499.6], [0, 501.2]]), but('n', 11.4, 12.2, -13.3, [[0.8, 499.6], [0, 501.2]]),
  but('w', -14.8, -13.7, 19.7, [[1.15, 499.3], [0.95, 499.6], [0.95, 503.6], [0, 505.2]]),
  but('n', 19.7, 20.8, -14.8, [[1.2, 499.3], [1.0, 499.6], [1.0, 503.6], [0, 505.2]]),
  but('n', 27.1, 28.2, -14.8, [[1.2, 499.3], [1.0, 499.6], [1.0, 503.6], [0, 505.2]]),
  // sacristy
  but('s', 33.4, 34.6, 14.3, [[0.9, 497.9], [0.7, 498.2], [0.7, 500.4], [0, 501.8]]), but('e', 13.0, 14.3, 43.95, [[0.9, 497.9], [0.7, 498.2], [0.7, 500.4], [0, 501.8]]),
  // tower: west, north, east and south faces
  but('w', -15.45, -13.55, 36.7, [[3.95, 503.7], [2.55, 505.9], [2.55, 511.6], [1.7, 512.9], [1.7, 518.0], [0.85, 519.2], [0.85, 521.5], [0.1, 522.4]], [5, 7]),
  but('w', -9.75, -8.1, 36.7, [[2.75, 511.5], [1.6, 512.9], [1.6, 518.0], [0.85, 519.2], [0.85, 521.5], [0.1, 522.4]], [3, 5]),
  but('n', 36.6, 38.25, -15.5, [[3.8, 504.7], [2.7, 507.0], [2.7, 511.6], [1.75, 513.1], [1.75, 517.8], [1.0, 519.2], [1.0, 521.5], [0.3, 522.4]], [5, 7]),
  but('n', 42.7, 44.3, -15.5, [[3.8, 504.7], [2.7, 507.0], [2.7, 511.6], [1.75, 513.1], [1.75, 517.8], [1.0, 519.2], [1.0, 521.5], [0.3, 522.4]], [5, 7]),
  but('e', -15.65, -14.0, 44.2, [[3.95, 503.7], [2.8, 506.2], [2.8, 511.6], [1.8, 512.9], [1.8, 517.5], [1.1, 519.0], [1.1, 521.5], [0.4, 522.4]], [5, 7]),
  but('e', -10.4, -8.5, 44.2, [[2.25, 517.5], [1.2, 519.4], [1.2, 521.5], [0.4, 522.4]], [1, 3]),
  but('s', 36.9, 38.3, -8.3, [[1.2, 519.5], [0.6, 520.9], [0.6, 521.5], [0.1, 522.4]], [1]), but('s', 43.0, 44.4, -8.3, [[1.2, 519.5], [0.6, 520.9], [0.6, 521.5], [0.1, 522.4]], [1]),
];
/** Piers of the flying buttresses on the south side: their middles, width, front to the street. */
export const PIERS = { u: [2.65, 10.75, 18.8, 26.75], w: 1.2, v0: 11.1, v1: 13.25, top: 504.55, peak: 505.9 };
/** Low parts: outline [u0, v0, u1, v1] of the walls, and where these end. */
export const LOW = {
  aisle: [0.9, 7.75, 34.3, 11.6, 498.6], sacristy: [34.3, 7.75, 43.95, 14.3, 502.55],
  chapelW: [2.7, -11.75, 8.65, -7.75, 501.5], chapelE: [8.65, -13.2, 19.7, -7.75, 501.5], chapel: [19.7, -14.8, 28.3, -7.75, 505.5],
  link: [28.3, -14.1, 36.7, -7.75, 499.85], stair: [44.2, -11.05, 46.9, -5.75, 511.9],
};
const DIR = { w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1] };
/** Foot of a buttress as [u0, v0, u1, v1]. */
export function foot(b) {
  const [du, dv] = DIR[b.n], d = b.prof[0][0];
  return du ? [Math.min(b.at, b.at + du * d), b.a, Math.max(b.at, b.at + du * d), b.b] : [b.a, Math.min(b.at, b.at + dv * d), b.b, Math.max(b.at, b.at + dv * d)];
}
/** Everything that stands on the ground, as boxes in the church's frame: [id, ring in (u, v), top]. */
export function solids() {
  const box = (id, [u0, v0, u1, v1], top) => [id, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], top], out = [];
  BUTTRESSES.forEach((b, i) => { if (b.prof[0][1] < 512 && !(b.n === 's' && b.at < 8)) out.push(box(`buttress-${i}`, foot(b), b.prof[0][1])); });
  PIERS.u.forEach((u, i) => out.push(box(`pier-${i}`, [u - PIERS.w / 2, PIERS.v0, u + PIERS.w / 2, PIERS.v1 + 0.6], PIERS.top)));
  for (const [k, q] of Object.entries(LOW)) out.push(box(k, q, q[4]));
  out.push(box('nave', [NAVE.u0, NAVE.n, NAVE.u1, 8.0], EAVE), box('tower', [TOWER.u0, TOWER.n, TOWER.u1, TOWER.s + 1], 528));
  out.push(['choir', [[NAVE.u1, CHOIR.s], ...CHOIR.ring, [NAVE.u1, CHOIR.n]], EAVE]);
  CHOIR.ring.forEach(([u, v], i) => { // on the corners, square to the outline
    const du = u - CHOIR.c[0], dv = v - CHOIR.c[1], r = Math.hypot(du, dv), a = du / r, b = dv / r, h = 0.55;
    out.push([`choir-${i}`, [[u - b * h, v + a * h], [u + b * h, v - a * h], [u + a * 1.55 + b * h, v + b * 1.55 - a * h], [u + a * 1.55 - b * h, v + b * 1.55 + a * h]], 509]);
  });
  for (const v of [-1.75, 1.75]) out.push(box(`porch${v}`, [-3.35, v - 0.3, -2.75, v + 0.3], 498.5));
  return out;
}

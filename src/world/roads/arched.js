// Tunnels with a round vault and fronts of stone (w20). Plain numbers and quads: Node- and worker-safe. Drawn with the bridges (build.js), ridden past
// through colliders.js; the vault behind the fronts is a barrel of the walls layer (`a`, src/world/walls/index.js). Place, size and the walls beside them:
// pipeline/walls/vaults.py, the same numbers (test/arched.test.js).
//
// Tunnel de la Barre. Measured, laser points of 2025 (230 and 100 of them on the two walls, ± 5 cm): both fronts stand square to the tunnel; round arch
// of 4.47 m, its spring line 6.4 m and its crown 10.85 m over the street; pillars from 6.13 to 7.95 m beside the middle that lean back towards the top,
// by 6 cm in a metre in the west and by 14 in the east; cornice, parapet and the heads of the pillars. From photographs of 2020 (Wikimedia Commons,
// "Tunnel de la Barre (1)" to "(5)"), looked at for proportions and colours (± 5 cm): courses, stones of the ring, consoles, the steps of the eastern
// parapet, the kerbs inside.
// Avenue William-Fraisse under the railway (report 137). Known: the map has an arch, for vehicles up to 3.6 m; laser and aerial photo have the line of the front,
// the tracks 10 m over the street, and before both fronts a carriageway with a pavement on either side that all go in under one opening. No photograph shows
// it, no laser point lies on it: the arch's height and rise, the stone and its courses are guesses.
//
// Frame of a front: t = m along it from the middle of the opening, u = m out of its wall towards the street, y = height.
import { quad, tint, steps, each } from './grandpont.js';
import { drawMarks } from './arched-marks.js';

const E = [0.99859, 0.05305], S = [-0.05305, 0.99859];                        // Tunnel de la Barre: along it to the east, to its south side
const BARRE = { way: 23405137, r: S, half: 4.47, rise: 4.47, high: 10.85, thick: 1.13, bevel: 0.22, stones: 31, side: [-6.13, 6.13], pillar: [6.13, 7.95], course: 0.485 };
const FRAISSE = { way: 24976122, half: 7.075, rise: 3.3, high: 5.6, thick: 0.66, bevel: 0.06, stones: 37, pale: 0.42, wall: [0.92, 0.87, 0.78], stone: [0.92, 0.90, 0.85], ring: [1.02, 1.0, 0.95] };
export const FRONTS = [
  { ...BARRE, id: 'barre-west', o: [122.739, -1264.713], n: [-E[0], -E[1]], road: 514.75, foot: 0.945, lean: 0.0585, slab: [527.82, 528.06], cap: [527.9, 528.16], post: 529.2,
    top: [529.09], deck: 528.15, wall: [0.80, 0.81, 0.84], pale: 0.72, stone: [1.0, 1.01, 1.03], ring: [1.16, 1.17, 1.19] },
  { ...BARRE, id: 'barre-east', o: [179.131, -1261.577], n: E, road: 515.82, foot: 2.145, lean: 0.143, slab: [529.18, 529.42], cap: [529.26, 529.52], post: 530.36,
    top: [530.31, 530.37, 530.43, 530.48, 530.47, 530.42, 530.35], deck: 529.65, wall: [0.98, 0.84, 0.62], pale: 0.88, stone: [0.86, 0.87, 0.88], ring: [1.12, 1.13, 1.14] },
  { ...FRAISSE, id: 'fraisse-south', o: [-569.497, -309.176], r: [0.8442, 0.536], n: [-0.536, 0.8442], road: 436.6, side: [-9.73, 8.07], slab: [446.2, 446.62] },
  { ...FRAISSE, id: 'fraisse-north', o: [-542.948, -350.994], r: [-0.8442, -0.536], n: [0.536, -0.8442], road: 440.81, side: [-8.07, 8.23], slab: [447.0, 447.42], rail: 1.05 },
];
const DEEP = 0.95, PROUD = 0.05, KERB = { wide: 0.55, high: 0.13 };
/** t, u → [x, z] */
export const at = (F, t, u) => [F.o[0] + F.r[0] * t + F.n[0] * u, F.o[1] + F.r[1] * t + F.n[1] * u];
/** How far the face of a pillar stands before the wall at height y */
export const before = (F, y) => F.foot - F.lean * (y - F.road);
/** The circle of the arch: its radius, the height of its middle, half its angle, the height of its spring line */
export function circle(F) {
  const R = (F.half ** 2 + F.rise ** 2) / (2 * F.rise), yc = F.road + F.high - R;
  return { R, yc, half: Math.asin(Math.min(1, F.half / R)), spring: F.road + F.high - F.rise };
}

const BLOCKS = 2, PLAIN = 0, DARK = [0.16, 0.16, 0.165];                       // info.w of the stone groups (roads/index.js): squared stones in mortar, or dressed stone
const noise = (i) => ((Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1 + 1) % 1;

function drawFront(g, F, nr) {
  const stone = g.ashlar, P = (t, u, y) => { const [x, z] = at(F, t, u); return [x, y, z]; }, dir = (t, u, y) => [F.r[0] * t + F.n[0] * u, y, F.r[1] * t + F.n[1] * u];
  const blocks = (f) => { stone.seed = F.pale; stone.off = BLOCKS; f(); stone.seed = 0; stone.off = PLAIN; };
  /** Squared stones on the wall's plane (or u m before it): between t0 and t1, from the heights y0 up to y1 */
  const wall = (t0, t1, y0, y1, u = 0, out = 1) => {
    const [a, b] = [y0, y1].map((y) => (Array.isArray(y) ? y : [y, y]));
    if (t1 - t0 > 1e-6) blocks(() => quad(stone, [P(t0, u, a[0]), P(t1, u, a[1]), P(t1, u, b[1]), P(t0, u, b[0])], dir(0, out, 0), F.wall, [[t0, a[0] - F.road], [t1, a[1] - F.road], [t1, b[1] - F.road], [t0, b[0] - F.road]].map(([x, y]) => [x + 40 * nr, y + 7])));
  };
  const box = (t0, t1, u0, u1, y0, y1, c, no = '', geo = stone) => {           // no: the faces nobody sees: b its back, u its underside, t its top, s, S its ends
    const p = (t, u, y) => P(t ? t1 : t0, u ? u1 : u0, y ? y1 : y0);
    quad(geo, [p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1)], dir(0, 1, 0), c);
    if (!no.includes('b')) quad(geo, [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], dir(0, -1, 0), c);
    if (!no.includes('s')) quad(geo, [p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1)], dir(-1, 0, 0), c);
    if (!no.includes('S')) quad(geo, [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], dir(1, 0, 0), c);
    if (!no.includes('t')) quad(geo, [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [0, 1, 0], c);
    if (!no.includes('u')) quad(geo, [p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0)], [0, -1, 0], c);
  };
  const { R, yc, half, spring } = circle(F), low = F.road - 0.7, outer = R + F.thick, bev = F.bevel, [M0, M1] = F.side, line = F.slab[0];
  const pier = F.pillar ? F.pillar[0] : F.half + 0.95;                                     // up to here the stones beside the opening are dressed

  // ---- the ring: stones with open joints between them, a bevel along their inner edge
  const q = (a, r, u) => P(r * Math.sin(a), u, yc + r * Math.cos(a)), into = (a, u = 0) => dir(-Math.sin(a), u, -Math.cos(a)), j = 0.015 / R, A = steps(-half, half, (2 * half) / F.stones);
  each(A, (a, b, i) => {
    const m = (a + b) / 2, a1 = a + j, b1 = b - j, c = tint(F.ring, 0.88 + 0.24 * noise(i + 50 * nr)), e = PROUD - bev;
    quad(stone, [q(a, R + 0.02, 0), q(b, R + 0.02, 0), q(b, outer - 0.03, 0), q(a, outer - 0.03, 0)], dir(0, 1, 0), DARK);
    quad(stone, [q(a, R + 0.03, 0), q(b, R + 0.03, 0), q(b, R + 0.03, -DEEP), q(a, R + 0.03, -DEEP)], into(m), DARK);
    quad(stone, [q(a1, R + bev, PROUD), q(b1, R + bev, PROUD), q(b1, outer, PROUD), q(a1, outer, PROUD)], dir(0, 1, 0), c);
    quad(stone, [q(a1, R + bev, PROUD), q(b1, R + bev, PROUD), q(b1, R, e), q(a1, R, e)], into(m, 1), tint(c, 0.94));
    quad(stone, [q(a1, R, e), q(b1, R, e), q(b1, R, -DEEP), q(a1, R, -DEEP)], into(m), tint(c, 0.72));
  });
  // ---- the wall over it and beside it
  const over = (t) => yc + Math.sqrt(Math.max(0, (outer - 0.05) ** 2 - t * t)), wide = (outer - 0.05) * Math.sin(half), foot = over(wide);
  each(A.map((a) => (outer - 0.05) * Math.sin(a)), (a, b) => wall(a, b, [over(a), over(b)], line));
  for (const s of [-1, 1]) {
    const end = Math.abs(s < 0 ? M0 : M1), turn = (y) => (Array.isArray(y) ? [y[1], y[0]] : y), span = (a, b, y0, y1) => (s < 0 ? wall(-b, -a, turn(y0), turn(y1)) : wall(a, b, y0, y1));
    if (wide > F.half + 0.05) span(F.half, wide, spring - 0.05, [spring, foot + 0.02]);        // under the slanting first stone of a flat arch
    span(wide, Math.max(wide, pier), spring - 0.05, line);
    if (end > pier + 0.01) span(pier, end, low, line);
  }

  for (const s of [-1, 1]) {
    // ---- under the ring: the impost and the smooth stones below it
    const deep = F.pillar ? 0.34 : 0.26, y1 = spring - deep, inner = F.half + bev;
    box(...[s * (F.half - 0.09), s * pier].sort((a, b) => a - b), -DEEP, 0.11, y1, spring - 0.03, F.ring, F.pillar ? (s > 0 ? 'bS' : 'bs') : 'b');
    each(steps(low + 0.7, y1, 0.6), (a, b, i) => {
      const y = i ? a : low, c = tint(F.stone, 0.9 + 0.2 * noise(i + 7 * s + 90 * nr));
      quad(stone, [P(s * inner, 0, y), P(s * pier, 0, y), P(s * pier, 0, b - 0.012), P(s * inner, 0, b - 0.012)], dir(0, 1, 0), c);
      quad(stone, [P(s * inner, 0, y), P(s * F.half, -bev, y), P(s * F.half, -bev, b - 0.012), P(s * inner, 0, b - 0.012)], dir(-s, 1, 0), tint(c, 0.95));
      quad(stone, [P(s * F.half, -bev, y), P(s * F.half, -DEEP, y), P(s * F.half, -DEEP, b - 0.012), P(s * F.half, -bev, b - 0.012)], dir(-s, 0, 0), tint(c, 0.72));
    });
    const h = F.half + 0.03;
    for (const [a, b, u0, u1, o] of [[inner, pier, -0.03, -0.03, dir(0, 1, 0)], [inner, h, -0.03, -bev, dir(-s, 1, 0)], [h, h, -bev, -DEEP, dir(-s, 0, 0)]]) quad(stone, [P(s * a, u0, low), P(s * b, u1, low), P(s * b, u1, y1), P(s * a, u0, y1)], o, DARK);
    if (F.pillar) pillar(s);
  }
  if (!F.pillar) {                                                             // a plain coping, a railing on it where one can walk up there
    box(M0, M1, -0.5, 0.16, ...F.slab, F.ring);
    if (F.rail) {
      const y = F.slab[1], iron = [0.34, 0.37, 0.36], u = -0.12;
      for (const h of [0.35, 0.7, F.rail]) box(M0 + 0.05, M1 - 0.05, u - 0.02, u + 0.02, y + h - 0.045, y + h, iron, '', g.iron);
      for (const p of steps(M0 + 0.1, M1 - 0.1, 2)) box(p - 0.03, p + 0.03, u - 0.03, u + 0.03, y, y + F.rail, iron, 'u', g.iron);
    }
    return;
  }

  // ---- a pillar: a plain foot, courses with deep joints, its head with consoles, slab and post
  function pillar(s) {
    const [T0, T1] = F.pillar, f = (y) => before(F, y), y0 = F.road + 1.05, top = F.cap[0], back = -1.35;
    const body = (ya, yb, d, c) => {
      const [a, b] = [s * (T0 - d), s * (T1 + d)], [ua, ub] = [f(ya) + d, f(yb) + d];
      quad(stone, [P(a, ua, ya), P(b, ua, ya), P(b, ub, yb), P(a, ub, yb)], dir(0, 1, F.lean), c);
      quad(stone, [P(a, -0.05, ya), P(a, ua, ya), P(a, ub, yb), P(a, -0.05, yb)], dir(-s, 0, 0), c);
      quad(stone, [P(b, back, ya), P(b, ua, ya), P(b, ub, yb), P(b, back, yb)], dir(s, 0, 0), c);
    };
    body(low, top, -0.035, DARK);
    body(low, y0, 0.05, tint(F.stone, 0.95));
    quad(stone, [P(s * (T0 - 0.05), -0.05, y0), P(s * (T1 + 0.05), -0.05, y0), P(s * (T1 + 0.05), f(y0) + 0.05, y0), P(s * (T0 - 0.05), f(y0) + 0.05, y0)], [0, 1, 0], F.stone);
    each(steps(y0 + 0.02, top, F.course), (a, b, i) => body(a, b - 0.035, 0, tint(F.stone, 0.88 + 0.24 * noise(i + 31 * s + 200 * nr))));
    const [a, b] = [s * T0, s * T1].sort((x, y) => x - y), sunk = F.deck - 2.7;   // from above: its back and its side behind the parapet, down into the hill
    quad(stone, [P(a, back, sunk), P(b, back, sunk), P(b, back, top), P(a, back, top)], dir(0, -1, 0), F.stone);
    quad(stone, [P(s * T0, back, sunk), P(s * T0, -0.05, sunk), P(s * T0, -0.05, top), P(s * T0, back, top)], dir(-s, 0, 0), F.stone);
    each(steps(a, b, 0.455), (c, d) => bracket((c + d) / 2, f(top), F.cap[0]));
    box(a - 0.35, b + 0.35, back, f(top) + 0.52, ...F.cap, F.stone);
    box(a, b, back + 0.07, f(top) + 0.14, F.cap[1], F.post - 0.18, F.stone, 'ut');
    box(a - 0.07, b + 0.07, back, f(top) + 0.21, F.post - 0.18, F.post, F.ring);
  }
  // ---- the cornice on its consoles, the parapet
  function bracket(t, u, y, out = 0.42) {
    const w = 0.12, h = 0.46, c = tint(F.stone, 0.92 + 0.16 * noise(t * 3.1 + nr));
    each([[u + 0.08, y - h], [u + out * 0.72, y - h * 0.45], [u + out, y]], ([u0, a], [u1, b]) => {
      quad(stone, [P(t - w, u0, a), P(t + w, u0, a), P(t + w, u1, b), P(t - w, u1, b)], dir(0, 1, -0.6), c);
      for (const k of [-1, 1]) quad(stone, [P(t + k * w, u, a), P(t + k * w, u0, a), P(t + k * w, u1, b), P(t + k * w, u, b)], dir(k, 0, 0), tint(c, 0.9));
    });
    quad(stone, [P(t - w, u, y - h), P(t + w, u, y - h), P(t + w, u + 0.08, y - h), P(t - w, u + 0.08, y - h)], [0, -1, 0], tint(c, 0.8));
  }
  each(steps(M0, M1, 0.555), (a, b) => bracket((a + b) / 2, 0, F.slab[0]));
  box(M0, M1, -0.43, 0.57, ...F.slab, F.stone, 'bsS');
  each(steps(M0, M1, (M1 - M0) / 7), (a, b, i) => {
    const y = F.top[(6 - i) % F.top.length], y1 = y - 0.15;
    wall(a, b, F.slab[1], y1, 0.17); wall(a, b, F.deck - 2.3, y1, -0.43, -1);
    box(a + 0.004, b - 0.004, -0.5, 0.245, y1, y, tint(F.ring, 0.85 + 0.2 * noise(i + 300 * nr)));
  });
}

/** The kerbs along both walls of the Tunnel de la Barre, from front to front */
function drawKerbs(g) {
  const [W, X] = FRONTS, h = W.half, n = 6, y = (f) => W.road + (X.road - W.road) * f, P = (f, t, up) => [W.o[0] + (X.o[0] - W.o[0]) * f + S[0] * t, y(f) + up, W.o[1] + (X.o[1] - W.o[1]) * f + S[1] * t], c = [0.62, 0.62, 0.6];
  for (const s of [-1, 1]) each(steps(0.012, 0.988, 0.976 / n), (a, b) => {
    const dark = tint(c, 0.35 + 0.65 * Math.max(0, 1 - Math.min((a + b) / 2, 1 - (a + b) / 2) * 6)), i = h - KERB.wide;
    quad(g.concrete, [P(a, s * i, KERB.high), P(b, s * i, KERB.high), P(b, s * (h + 0.02), KERB.high), P(a, s * (h + 0.02), KERB.high)], [0, 1, 0], dark);
    quad(g.concrete, [P(a, s * i, -0.1), P(b, s * i, -0.1), P(b, s * i, KERB.high), P(a, s * i, KERB.high)], [-s * S[0], 0, -s * S[1]], dark);
  });
}

/** The concrete slabs over the mouths of the passage beside the Tunnel de la Barre: their underside 2.9 m over the pavement, half a metre out of the walls of
 *  pipeline/walls/vaults.py they follow (photographs; low side on the right) */
export const CANOPIES = [
  { p: [[121.87, -1256.73], [120.26, -1252.86], [119.71, -1252.19], [118.7, -1251.24]], y: [517.78, 518.48] },
  { p: [[180.6, -1247.7], [180.5, -1250.1], [180.3, -1251.5], [180.2, -1253.1], [180.1, -1253.55]], y: [519.0, 519.77] },
];
function drawCanopies(g, out = 0.5, c = [0.78, 0.77, 0.74]) {
  for (const { p, y: [y0, y1] } of CANOPIES) {
    const N = p.slice(1).map(([x, z], i) => { const dx = x - p[i][0], dz = z - p[i][1], l = Math.hypot(dx, dz); return [-dz / l, dx / l]; });
    const O = p.map(([x, z], i) => { const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], k = out / (1 + a[0] * b[0] + a[1] * b[1]); return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k]; });
    const at3 = ([x, z], y) => [x, y, z], end = (i, s) => quad(g.concrete, [at3(p[i], y0), at3(O[i], y0), at3(O[i], y1), at3(p[i], y1)], [s * N[i && N.length - 1][1], 0, -s * N[i && N.length - 1][0]], c);
    N.forEach((n, i) => {
      quad(g.concrete, [at3(O[i], y0), at3(O[i + 1], y0), at3(O[i + 1], y1), at3(O[i], y1)], [n[0], 0, n[1]], c);
      quad(g.concrete, [at3(p[i], y1), at3(p[i + 1], y1), at3(O[i + 1], y1), at3(O[i], y1)], [0, 1, 0], c);
      quad(g.concrete, [at3(p[i], y0), at3(p[i + 1], y0), at3(O[i + 1], y0), at3(O[i], y0)], [0, -1, 0], tint(c, 0.8));
    });
    end(0, -1); end(p.length - 1, 1);
  }
}

/** The street under the railway in the Avenue William-Fraisse: carriageway, kerbs, pavements up to the walls. m right of the way's line going north, at its south and
 *  its north end: they go on from the surveyed kerbs and the white line outside (aerial photo of 2023, laser of 2025) */
export const UNDER = { way: 24976122, walks: new Set([1034154437, 1034154456]), kerbs: [[-5.13, -4.73], [2.7, 4.6]], line: [-1.87, 0.1], walls: [-7.25, 6.9], up: 0.11 };
/** → { middle, width: the asphalt, line: of the white dashes, sides: per pavement its strip { pts, ys, width } and the samples of its kerb } with pts [x, z, …], or null */
export function underStreet(w) {
  if (w?.id !== UNDER.way || !w.ys) return null;
  const n = w.pts.length, [x0, z0] = w.pts, L = Math.hypot(w.pts[n - 2] - x0, w.pts[n - 1] - z0), dx = (w.pts[n - 2] - x0) / L, dz = (w.pts[n - 1] - z0) / L, [K, M] = UNDER.kerbs;
  const rows = [0, 1.5, L - 1.5, L], mix = ([a, b], s) => a + ((b - a) * s) / L, y = (s) => mix([w.ys[0], w.ys.at(-1)], s), lift = (s) => (s > 0 && s < L ? UNDER.up : -0.02);
  const pts = (f) => rows.flatMap((s) => { const t = f(s); return [x0 + dx * s - dz * t, z0 + dz * s + dx * t]; }), ys = rows.map(y);
  const width = Math.max(M[0] - K[0], M[1] - K[1]) + 0.1;
  // (the asphalt runs on a hand's breadth under the street outside, a little lower: edge to edge a crack showed the vault's floor)
  const outer = [-0.15, 1.5, L - 1.5, L + 0.15], centre = outer.flatMap((s) => { const t = (mix(K, s) + mix(M, s)) / 2; return [x0 + dx * s - dz * t, z0 + dz * s + dx * t]; });
  return { ys: outer.map((s) => y(s) - (s < 0 || s > L ? 0.004 : 0)), width, middle: centre, line: pts((s) => mix(UNDER.line, s)), sides: [[K, UNDER.walls[0], -1], [M, UNDER.walls[1], 1]].map(([k, wall, o]) => {
    const broad = Math.max(...k.map((t) => Math.abs(wall - t))) - 0.05, line = pts((s) => mix(k, s));       // (as wide as at its wider end: the rest lies in the wall)
    return { pts: pts((s) => mix(k, s) + o * (0.05 + broad / 2)), ys: rows.map((s) => y(s) + lift(s)), width: broad, side: -o,
      samples: rows.map((s, i) => ({ x: line[2 * i], z: line[2 * i + 1], tx: dx, tz: dz, ox: -o * dz, oz: o * dx, y: y(s), t: s })) };
  }) };
}

/** All fronts. g: geometry groups of the bridges */
export function drawArched(g) { FRONTS.forEach((F, i) => drawFront(g, F, i)); drawKerbs(g); drawCanopies(g); drawMarks(g, FRONTS, at); }

/** What is solid of them besides the headwalls of the walls layer: the pillars, the parapets; the pavements in the underpass to ride on. ways: of roads.json */
export function archedColliders(world, ways = []) {
  for (const p of underStreet(ways.find((w) => w.id === UNDER.way))?.sides ?? []) {
    world.addDeck(p.ys.map((y, i) => ({ x: p.pts[2 * i], z: p.pts[2 * i + 1], y })), p.width, { id: 'fraisse:pavement', kind: 'deck', walls: false });
  }
  for (const F of FRONTS) {
    if (!F.pillar) continue;
    const [T0, T1] = F.pillar, u = before(F, F.road + 0.8), opts = { kind: 'wall', id: F.id, own: true };
    for (const s of [-1, 1]) world.addPolygon([[T0, -0.4], [T1, -0.4], [T1, u], [T0, u]].map(([t, v]) => at(F, s * t, v)), { yMin: F.road - 1, yMax: F.post, ...opts });
    world.addWall(...at(F, -T0, -0.13), ...at(F, T0, -0.13), { yMin: F.deck - 1, yMax: Math.min(...F.top), ...opts });
  }
}

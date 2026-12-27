// The front of the Parking Riponne under the Place de la Madeleine (report 72, w19): white parapet, bays between white posts under a band of dark
// timber, two lanes in, one out, the shop, closed timber under the ledge. Drawn into the concrete of the walls layer (src/world/walls), no draw call
// of its own. Node- and worker-safe. Owner: riponne.
//
// Frame: s = m along the front from the west end, o = m out of it, towards the square.
// Measured: the line of the front, the ledge and the terrace on the laser of 2025 (0.1-0.2 m); posts, band, timber, arrows, signs and the barrier on two street
// photos of 30 January 2026, 45 m away, turned onto the laser (0.3-0.5 m). Estimated: everything inside the hall (depth, ramp, columns, side walls),
// the ticket posts, what the blue panel says, the timber from s = 92 on.
const A = [-121.1, -1020.4], U = [0.43208, -0.90184], N = [0.90184, 0.43208];
export const at = (s, o) => [A[0] + U[0] * s + N[0] * o, A[1] + U[1] * s + N[1] * o];
export const frame = (x, z) => [(x - A[0]) * U[0] + (z - A[1]) * U[1], (x - A[0]) * N[0] + (z - A[1]) * N[1]];

const cross = (P, s) => { let k = 0; while (k < P.length - 2 && P[k + 1][0] < s) k++; const [a, b] = [P[k], P[k + 1]], f = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * f; };
export const PITCH = 8.37, POSTS = Array.from({ length: 10 }, (_, k) => 23.7 + PITCH * k), END = 99.2;
/** Where the wall begins, 9 m before the frame's origin (report 129; laser 2025: its top falls evenly from 503.8 to 503.5, the platform behind it from 502.85 to 502.5). */
export const START = -9;
/** The street front [s, o]: the wall and the bays; from 46 m on the ledge comes 2.8 m forward, the bays stay behind. */
export const EDGE = [[START, 0.12], [0, 0.12], [15, 0.2], [24, 0.42], [31, 0.36], [39.8, 0.15], [46, -0.05], [48.7, 2.72], [75, 2.82], [94.3, 3.0], [END, 3.05]];
const TOP = [[START, 503.5], [0, 503.8], [15, 504.5], [24, 504.8], [31, 504.9], [39.8, 505.3], [46, 505.5], [48.7, 505.7], [END, 505.75]];
export const edge = (s) => cross(EDGE, s), top = (s) => cross(TOP, s);
export const BAND = 503.6, LEDGE = 504.35, TIMBER = 502.95;      // undersides of the parapet (about 503.9 on the photos; the game's terrace lies 0.3 m lower there), the ledge, the timber over the bays
export const HALL = { s0: 23.85, s1: 48.7, deep: 15, flat: 6, slope: 0.1, ceil: 503.45 };   // the open bays: from here to there
const LANES = [25.3, 28.9], OUT_ARM = [32.9, 36.4];
/** Ground that must not be seen: [x, z, x, z, half width, top, bottom] (terrain/ground-shader.js) */
export const HOLES = [[...at(36.27, 0.1), ...at(36.27, -HALL.deep - 0.2), 12.5, 503.5, 498], [...at(48.6, 1.3), ...at(END, 1.3), 1.75, 504.4, 498], [...at(45.6, 1.2), ...at(48.6, 1.2), 1.6, 504.3, 500.85],
  // and in front of it no ground stands higher than the street (triangles of the grid that span the step)
  [...at(20, 3.43), ...at(48.6, 3.43), 3, 505.6, 501.1], [...at(48.6, 4.6), ...at(END, 4.6), 1.5, 505.6, 501.2]];
/** Is this point at the front, where nothing of the street may climb to the terrace? */
export const atFront = (x, z) => { const [s, o] = frame(x, z); return s > START - 0.5 && s < END + 0.5 && o > -3 && o < edge(s) + 3; };

/** Does something at this point stick out of the parapet, up on the terrace? */
export const sticksOut = (x, y, z) => { if (y < 502.5) return false; const [s, o] = frame(x, z); return s > START && s < END && o > edge(s) && o < edge(s) + 3; };

const ID = 'riponne-parking', MOUTH = 648051269;
/** walls of parseWalls(): those along the front make way for it (what stays keeps its number, and so its look). */
export function withFront(walls) {
  if (!walls.some((w) => w.id === 'riponne-terrasse-n')) return walls;
  const out = walls.flatMap((w) => {
    if (w.id === 'riponne-terrasse-s' || (w.kind === 'portal' && w.id === MOUTH)) return [];
    if (w.id !== 'riponne-terrasse-n') return [w];
    const S = w.pts.map((p) => frame(p.x, p.z)[0]), k = S.findIndex((s) => s > END);
    if (k < 1) return [w];
    const a = w.pts[k - 1], b = w.pts[k], f = (END - S[k - 1]) / (S[k] - S[k - 1]), q = { ...b };
    for (const c of ['x', 'z', 'yb', 'yt', 'back']) q[c] = a[c] + (b[c] - a[c]) * f;
    return [{ ...w, pts: [q, ...w.pts.slice(k)] }];
  });
  const pts = [START, END].map((s) => { const [x, z] = at(s, edge(s)); return { x, z, yb: 500.5, yt: 505, nx: N[0], nz: N[1], back: 0 }; });
  return [...out, { no: -1, id: ID, kind: 'front', side: 1, pts, open: null, mat: 1, depth: 0, y0: null, thru: false, hero: false }];
}

/** What holds a rider back: the street front, in one piece from the ground to the top of the parapet. */
export function frontColliders(world) {
  for (let k = 0; k + 1 < EDGE.length; k++) { const [a, b] = [EDGE[k], EDGE[k + 1]]; world.addWall(...at(...a), ...at(...b), { yMin: 499.5, yMax: Math.min(top(a[0]), top(b[0])), kind: 'wall', id: `walls:${ID}` }); }
  return EDGE.length - 1;
}

const WHITE = [1.35, 1.33, 1.28], TIMB = [0.2, 0.125, 0.085], DARK = [0.07, 0.075, 0.08], LIT = [2.2, 2.15, 2.0], RED = [0.8, 0.05, 0.04], YELLOW = [1.1, 0.75, 0.05], BLUE = [0.05, 0.12, 0.55], ASPH = [0.17, 0.17, 0.175];
// letters on a field 2 wide, 4 high, as strokes
const L = { A: '0,0 0,3 1,4 2,3 2,0|0,2 2,2', C: '2,4 0,4 0,0 2,0', E: '2,4 0,4 0,0 2,0|0,2 1.6,2', I: '1,0 1,4', L: '0,4 0,0 2,0', N: '0,0 0,4 2,0 2,4', O: '0,0 0,4 2,4 2,0 0,0', P: '0,0 0,4 2,4 2,2 0,2',
  R: '0,0 0,4 2,4 2,2 0,2|1,2 2,0', S: '0,0 2,0 2,2 0,2 0,4 2,4', T: '1,0 1,4|0,4 2,4', U: '0,4 0,0 2,0 2,4', V: '0,4 1,0 2,4', '<': '2,0 0,2 2,4|0,2 3,2', v: '0,2 1,0 2,2|1,0 1,4' };

/** Draws it. face(a, b, c, d, n, brightness, tile): a face from its corners; paint(rgb): colour of the next faces; ground(x, z). */
export function drawFront(face, paint, ground) {
  const P = (s, y, o) => { const [x, z] = at(s, o); return [x, y, z]; }, out = [N[0], 0, N[1]], back = [-N[0], 0, -N[1]], e = [U[0], 0, U[1]], w = [-U[0], 0, -U[1]], up = [0, 1, 0], down = [0, -1, 0], T = 2.6;
  const street = (s, o = 0.5) => ground(...at(s, edge(s) + o)) + 0.02;
  const front = (s0, s1, y0, y1, o, b = 1) => face(P(s0, y0, o), P(s1, y0, o), P(s1, y1, o), P(s0, y1, o), out, b, T);
  const box = (s0, s1, y0, y1, o0, o1, b = 1) => { // o0 < o1
    front(s0, s1, y0, y1, o1, b);
    face(P(s0, y0, o0), P(s1, y0, o0), P(s1, y1, o0), P(s0, y1, o0), back, b, T);
    for (const [s, n] of [[s0, w], [s1, e]]) face(P(s, y0, o0), P(s, y0, o1), P(s, y1, o1), P(s, y1, o0), n, b, T);
    face(P(s0, y1, o0), P(s1, y1, o0), P(s1, y1, o1), P(s0, y1, o1), up, b, T); face(P(s0, y0, o0), P(s1, y0, o0), P(s1, y0, o1), P(s0, y0, o1), down, b * 0.6, T);
  };
  const text = (str, s, y, h, o, gap = 1.1) => { // from the west to the east, as one reads it from the square
    const k = h / 4, t = h * 0.075;
    for (const ch of str) {
      if (L[ch]) for (const line of L[ch].split('|')) {
        const Q = line.split(' ').map((q) => q.split(',').map(Number));
        for (let i = 0; i + 1 < Q.length; i++) {
          const [a, b] = [Q[i], Q[i + 1]].map(([u, v]) => [s + u * k, y + v * k]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l * t, (b[1] - a[1]) / l * t];
          face(P(a[0] - d[0] - d[1], a[1] - d[1] + d[0], o), P(b[0] + d[0] - d[1], b[1] + d[1] + d[0], o), P(b[0] + d[0] + d[1], b[1] + d[1] - d[0], o), P(a[0] - d[0] + d[1], a[1] - d[1] - d[0], o), out, 1, T);
        }
      }
      s += (ch === 'I' ? 1.4 : ch === ' ' ? 1.6 : 2) * k + gap * k;
    }
  };
  // ---- the white wall and the parapet: front, top, back, underside
  paint(WHITE);
  const cuts = [...new Set([...EDGE.map((q) => q[0]), POSTS[0]])].sort((a, b) => a - b);
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [a, b] = [cuts[k], cuts[k + 1]], [oa, ob] = [edge(a), edge(b)], l = Math.hypot(b - a, ob - oa), n = [(-(ob - oa) * U[0] + (b - a) * N[0]) / l, 0, (-(ob - oa) * U[1] + (b - a) * N[1]) / l], m = n.map((v) => -v);
    const foot = (s) => (b <= POSTS[0] ? Math.min(street(s), street(s, 0.05)) - 0.4 : a >= 46 ? LEDGE : BAND), th = 0.3;
    face(P(a, foot(a), oa), P(b, foot(b), ob), P(b, top(b), ob), P(a, top(a), oa), n, 1, T);
    face(P(a, top(a), oa), P(b, top(b), ob), P(b, top(b), ob - th), P(a, top(a), oa - th), up, 1.05, T);
    face(P(a, top(a) - 1.6, oa - th), P(b, top(b) - 1.6, ob - th), P(b, top(b), ob - th), P(a, top(a), oa - th), m, 0.95, T);
    if (b > POSTS[0] && b < 49) face(P(a, top(a) - 1.02, oa - th), P(b, top(b) - 1.02, ob - th), P(b, top(b) - 1.02, -0.6), P(a, top(a) - 1.02, -0.6), up, 0.8, T);      // (from the parapet back to the edge of the terrace)
    if (b > POSTS[0]) face(P(a, foot(a), oa), P(b, foot(b), ob), P(b, foot(b), Math.min(-0.4, ob - 0.6)), P(a, foot(a), Math.min(-0.4, oa - 0.6)), down, 0.5, T);
  }
  for (const [s, n] of [[START, w], [END, e]]) face(P(s, top(s) - 1.4, edge(s)), P(s, top(s) - 1.4, edge(s) - 0.3), P(s, top(s), edge(s) - 0.3), P(s, top(s), edge(s)), n, 0.9, T);
  // ---- posts
  POSTS.forEach((s, k) => { const o = s < 46 ? edge(s) - 0.03 : 0.12; box(s - 0.15, s + 0.15, street(s) - 0.3, s < 46 ? BAND : LEDGE, o - 0.3, o, 0.95); });
  // ---- timber over the open bays and the shop, closed timber beyond
  for (let k = 0; k + 1 < POSTS.length; k++) {
    const a = POSTS[k] + 0.15, b = POSTS[k + 1] - 0.15, open = k < 3, shop = k === 3, n = open || shop ? 28 : 20;
    for (let j = 0; j < n; j++) {
      const s0 = a + ((b - a) * j) / n, s1 = a + ((b - a) * (j + 1)) / n, o = (s0 < 45 ? edge((s0 + s1) / 2) : 0.1) - 0.22, v = Math.abs(Math.sin((k * 31 + j) * 12.9898) * 43758.5) % 1;
      paint(shop ? [0.13, 0.05, 0.04] : TIMB);
      const y1 = s1 < 45.9 ? BAND : LEDGE, y0 = open || shop ? TIMBER - (shop ? 0 : 0.06 * v) : street(s0) - 0.2;
      front(s0, s1, y0, y1, o, 0.72 + 0.56 * v);
      if (open) face(P(s0, y0, o - 0.12), P(s1, y0, o - 0.12), P(s1, y1, o - 0.12), P(s0, y1, o - 0.12), back, 0.4, T);
    }
  }
  // ---- the shop: dark glass between slim bars
  { const a = POSTS[3] + 0.15, b = POSTS[4] - 0.15; paint(DARK); front(a, b, street(a) - 0.2, TIMBER, -0.2, 1); paint([0.3, 0.3, 0.3]); for (let k = 0; k <= 5; k++) { const s = a + ((b - a) * k) / 5; front(s - 0.03, s + 0.03, street(s) - 0.1, TIMBER, -0.17, 1); } }
  // ---- the hall: floor flat, then down the ramp; lights on the ceiling
  const { s0, s1, deep, flat, slope, ceil } = HALL, y0 = street(36), floor = (o) => y0 - Math.max(0, -o - flat) * slope, lum = (o) => 0.1 + 0.62 * Math.exp(o / 4.5), O = [0.6, -1.5, -3.5, -6, -9, -12, -deep];
  const S = [s0, ...POSTS.slice(1, 3), s1];
  for (let k = 0; k + 1 < O.length; k++) {
    const [a, b] = [O[k], O[k + 1]], ca = lum(Math.min(0, a)), cb = lum(b), c4 = (f) => [ca * f, ca * f, cb * f, cb * f];
    paint(ASPH);
    for (let i = 0; i + 1 < S.length; i++) { const f = (s, o) => (k === 0 && o > 0 ? P(s, street(s, 0.9), edge(Math.min(s, 45)) + 0.05) : P(s, floor(o), o)); face(f(S[i], a), f(S[i + 1], a), f(S[i + 1], b), f(S[i], b), up, c4(1.9), T); }
    paint([0.5, 0.5, 0.49]);
    const h = Math.min(a, 0);
    face(P(s0, ceil, h), P(s1, ceil, h), P(s1, ceil, b), P(s0, ceil, b), down, c4(0.7), T);
    for (const [s, n, o] of [[s0, e, edge(s0) - 0.02], [s1, w, 0.1]]) face(P(s, floor(h), k ? h : o), P(s, floor(b), b), P(s, ceil, b), P(s, k ? ceil : BAND + 0.05, k ? h : o), n, [ca, cb, cb, ca], T);
  }
  paint([0.4, 0.4, 0.4]); face(P(s0, floor(-deep), -deep), P(s1, floor(-deep), -deep), P(s1, ceil, -deep), P(s0, ceil, -deep), out, 0.16, T);
  face(P(s0, ceil, 0), P(s1, ceil, 0), P(s1, BAND, 0), P(s0, BAND, 0), out, 0.1, T);
  paint([0.6, 0.6, 0.58]); for (const s of POSTS.slice(1, 3)) for (const o of [-5.5, -11]) box(s - 0.2, s + 0.2, floor(o) - 0.1, ceil, o - 0.2, o + 0.2, lum(o));
  paint(LIT); for (let i = 0; i + 1 < S.length; i++) for (const o of [-2.2, -4.6, -7.6, -10.6, -13.4]) { const m = (S[i] + S[i + 1]) / 2; for (const d of [-2.1, 2.1]) face(P(m + d - 0.75, ceil - 0.03, o - 0.07), P(m + d + 0.75, ceil - 0.03, o - 0.07), P(m + d + 0.75, ceil - 0.03, o + 0.07), P(m + d - 0.75, ceil - 0.03, o + 0.07), down, 1, T); }
  // ---- kerbs in yellow and black between the lanes, ticket posts, arms
  const arm = (a, b, o) => { const n = Math.round((b - a) / 0.5); for (let k = 0; k < n; k++) { paint(k % 2 ? WHITE : RED); box(a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n, y0 + 0.92, y0 + 1.02, o - 0.04, o + 0.04, 0.8); } paint([0.75, 0.75, 0.74]); box(b, b + 0.32, y0 - 0.1, y0 + 1.12, o - 0.16, o + 0.16, 0.9); };
  for (const s of [27.35, 31.4, 37]) {
    for (let k = 0; k < 8; k++) { paint(k % 2 ? YELLOW : DARK); box(s - 0.18, s + 0.18, y0 - 0.1, y0 + 0.13, -3.6 + k * 0.4, -3.2 + k * 0.4, 0.8); }
    paint(YELLOW); box(s - 0.14, s + 0.14, y0, y0 + 1.25, -2.2, -1.95, 0.85); paint(DARK); front(s - 0.09, s + 0.09, y0 + 0.8, y0 + 1.12, -1.94, 1);
  }
  arm(24.2, 26.85, -2.9); arm(27.8, 30.9, -2.9); arm(...OUT_ARM, -2.9);
  // ---- signs
  const sign = (s) => edge(s) - 0.18;
  paint(LIT); for (const s of LANES) text('v', s - 0.13, 503.2, 0.5, sign(s));
  paint(DARK); front(26.6, 27.8, 503.1, 503.75, sign(27.2));                                               // the board that tells whether there is room
  paint(RED); front(24.35, 24.75, 503.3, 503.7, sign(24.5)); paint(LIT); front(24.42, 24.68, 503.44, 503.56, sign(24.5) + 0.01);
  paint(BLUE); box(33.65, 34.15, 502.15, 502.95, -0.35, -0.2); paint(LIT); text('P', 33.77, 502.33, 0.45, -0.19);                 // (blue on the photo; its letter is a guess)
  paint(DARK); box(36.9, 38.6, y0 + 0.55, y0 + 1.25, -0.6, -0.5); paint(LIT); text('< SORTIE', 37.0, y0 + 0.78, 0.26, -0.49, 0.8);
  text('INOVIL', 49.35, 503.42, 0.42, -0.1); text('ACCUEIL P COLIS', 53.6, 503.48, 0.27, -0.1, 0.9);
  paint([0.6, 0.6, 0.58]);
  // ---- under the ledge: the ground there, closed at the end
paint(ASPH);
  const J = [45.6, 46, 47.35, 48.7, 53.5, 58.5, 64, 69.5, 75, 80, 85, 90, 94.3, END];
  for (let k = 0; k + 1 < J.length; k++) { const [a, b] = [J[k], J[k + 1]], q = (s, o) => P(s, street(s, 0.9), o); face(q(a, edge(a) + 0.4), q(b, edge(b) + 0.4), q(b, -0.4), q(a, -0.4), up, 1.3, T); }
  paint(WHITE); face(P(END, 500.2, -0.3), P(END, 500.2, edge(END)), P(END, LEDGE, edge(END)), P(END, LEDGE, -0.3), w, 0.6, T);
}

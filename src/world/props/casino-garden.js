// The garden before the Casino de Montbenon (w29): what grows there and what stands for it from afar. Data and sums only, Node-safe, no imports: the grass layer draws the leaves
// (grass/index.js), the props layer the bodies, the deck chairs and what stops a rider (garden-models.js, colliders.js), pipeline/trees/bushes.mjs keeps the wild bushes out.
// Outlines and places: aerial photo of 2023 (10 cm). Heights and widths: laser survey of 2025. The windows of the hedge: a photo of about 2014 set into both (their upper edge ± 0.1 m).

/** Upright yews (Taxus baccata 'Fastigiata'), a sheaf of spires each: [x, z, half their width, height]. */
export const YEWS = [[-698.84, -662.97, 0.86, 4.1], [-695.23, -664.59, 1.17, 5.12], [-689.92, -662.84, 0.98, 4.48], [-688.14, -659.32, 0.82, 3.49],
  [-689.67, -653.95, 0.82, 4.35], [-693.59, -651.77, 1.08, 4.72], [-698.72, -653.68, 1.16, 5.12], [-700.57, -657.39, 1.11, 4.41]];
/** Slim conifers with a round top at the corners of the lawns: the same. */
export const CONES = [[-710.79, -670.57, 0.65, 6.97], [-674.51, -658.15, 1.0, 5.53], [-677.77, -647.72, 0.8, 5.22], [-714.37, -659.91, 1.15, 8.95]];

/** The hedge of hornbeam, cut square. s: m along from its western end, o: m to the north from its middle; ground at both ends, top every 4 m, m above sea level. */
export const HEDGE = { from: [-713.3, -649.71], dir: [0.9642, 0.265], ends: [-0.1, 44.1], wide: 1.9, ground: [485.58, 485.26], top: [488.65, 488.65, 488.83, 488.89, 488.82, 488.94, 488.98, 488.89, 488.92, 489.0, 489.04, 489.08],
  posts: { first: 0.9, every: 3.9, n: 12, long: 0.95, deep: 1.5 }, sill: { high: 0.9, wide: 1.0 }, under: 487.65 };
const H = HEDGE, [S0, S1] = H.ends;
export const onHedge = (s, o = 0) => [H.from[0] + H.dir[0] * s + H.dir[1] * o, H.from[1] + H.dir[1] * s - H.dir[0] * o];
export const hedgeTop = (s) => { const i = Math.max(0, Math.min(H.top.length - 2, Math.floor(s / 4))), t = Math.max(0, Math.min(1, s / 4 - i)); return H.top[i] + (H.top[i + 1] - H.top[i]) * t; };
export const hedgeGround = (s) => H.ground[0] + ((H.ground[1] - H.ground[0]) * s) / 44;
/** [from, to] of the posts, the outer ones as far as the ends of the hedge. */
export const POSTS = Array.from({ length: H.posts.n }, (_, k) => { const s = H.posts.first + H.posts.every * k; return [k ? s - H.posts.long / 2 : S0, k < H.posts.n - 1 ? s + H.posts.long / 2 : S1]; });

/** The planted beds, their soil: two long ones, four round the paved place. */
export const BEDS = [
  [[-699.55, -661.55], [-702, -662.35], [-704, -662.95], [-707.6, -664.0], [-708.9, -664.35], [-709.65, -663.9], [-710.0, -663.1], [-709.75, -662.35], [-709.0, -661.75], [-707.5, -661.15], [-704, -659.8], [-702, -659.2], [-700.75, -658.65], [-700.2, -659.1], [-699.95, -660.2]],
  [[-688.3, -657.85], [-686.6, -657.4], [-685, -656.85], [-681.7, -655.5], [-680, -655.0], [-679.2, -654.4], [-678.95, -653.7], [-679.2, -652.8], [-680, -652.25], [-681.5, -652.5], [-685, -653.75], [-687, -654.4], [-688.3, -654.85], [-689.1, -655.5], [-688.8, -656.6], [-688.5, -657.3]],
  [[-700.3, -662.5], [-700.1, -663.3], [-699.6, -663.9], [-699.0, -664.3], [-698.0, -664.7], [-697.0, -665.0], [-696.3, -665.35], [-695.4, -665.65], [-694.5, -665.3], [-694.3, -664.5], [-694.6, -663.8], [-695.0, -663.4], [-695.8, -663.3], [-696.5, -663.1], [-697.3, -662.7], [-698.0, -662.3], [-698.6, -661.95], [-699.3, -661.85]],
  [[-690.5, -664.1], [-689.4, -664.0], [-688.7, -663.2], [-688.1, -662.2], [-687.8, -661.2], [-687.4, -660.2], [-687.2, -659.3], [-687.35, -658.45], [-688.4, -658.4], [-689.1, -658.8], [-689.35, -659.5], [-689.65, -660.2], [-690.0, -660.9], [-690.6, -661.8], [-691.0, -662.8], [-691.0, -663.6]],
  [[-701.75, -658.4], [-701.9, -657.6], [-701.7, -656.5], [-701.4, -655.6], [-700.9, -654.6], [-700.3, -653.7], [-699.8, -652.9], [-699.0, -652.5], [-698.1, -652.7], [-697.75, -653.6], [-698.3, -654.2], [-699.0, -654.9], [-699.5, -655.8], [-699.8, -656.8], [-699.9, -657.9], [-700.4, -658.4]],
  [[-688.4, -654.2], [-688.9, -653.4], [-689.8, -652.6], [-690.7, -651.9], [-691.7, -651.3], [-692.8, -650.85], [-693.7, -650.65], [-694.6, -651.1], [-694.75, -652.0], [-694.3, -652.7], [-693.4, -652.95], [-692.4, -653.2], [-691.4, -653.9], [-690.7, -654.3], [-690.2, -654.8], [-689.7, -655.1], [-689.0, -654.95]],
];
/** Along the middle of the long beds a taller plant every 3.3 m. */
const TALL = [[-708.1, -663.0], [-705.0, -661.8], [-701.9, -660.7], [-686.9, -656.2], [-683.7, -654.9], [-680.5, -653.9]];

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const short = (x, z, l, a) => ({ x0: x - (Math.cos(a) * l) / 2, z0: z - (Math.sin(a) * l) / 2, x1: x + (Math.cos(a) * l) / 2, z1: z + (Math.sin(a) * l) / 2 });

/** The yews as bushes of the grass layer (leaves near, a light body farther off): a sheaf of slim columns, kind 8 (photo of about 2014): most of them round the outside, some within,
 *  a few shorter ones leaning on them; no two of a height. */
export function gardenBushes() {
  return YEWS.flatMap(([x, z, r, h], i) => {
    const out = [], put = (d, a, q, k) => { const w = 0.34 + 0.1 * hash(k, i + 20); out.push({ ...short(x + (d - w / 2) * Math.cos(a), z + (d - w / 2) * Math.sin(a), 0.1, 3 * hash(k, i + 40)), width: w, height: h * q, kind: 8 }); };
    const n = Math.round((2 * Math.PI * (r - 0.19)) / 0.42), m = Math.max(3, Math.round(n / 3)), turn = (q, k, of, by) => ((q + by * hash(i, k)) / of) * 2 * Math.PI;
    for (let k = 0; k < n; k++) put(r, turn(k, k, n, 0.4), 0.79 + 0.16 * hash(k + 3, i), k);
    for (let k = 0; k < m; k++) put(0.52 * r + 0.1, turn(k, k + 30, m, 0.5), k ? 0.88 + 0.1 * hash(k + 9, i) : 1, k + 50);
    for (let k = 0; k < m - 1; k++) put(r + 0.05, turn(k + 0.5, k + 60, m - 1, 0.6), 0.45 + 0.24 * hash(k + 5, i), k + 80);
    return out;
  });
}

/** Hedge and conifers as records of the hedges. kind 9: cut square, from the ground; 10: the same over an opening, from `base` (m above sea level at both ends); 4: a round top. */
export function gardenHedges() {
  const out = [], put = (a, b, q) => { const [x0, z0] = onHedge(a), [x1, z1] = onHedge(b); out.push({ x0, z0, x1, z1, ...q }); };
  const cuts = [S0, ...POSTS.slice(1, -1).map(([a, b]) => (a + b) / 2), S1];      // (a piece ends in the middle of a post)
  cuts.slice(1).forEach((b, k) => { const a = cuts[k], high = (hedgeTop(a) + hedgeTop(b)) / 2 - H.under; put(a, b, { height: high, width: H.wide, kind: 10, base: [hedgeTop(a) - high, hedgeTop(b) - high] }); });
  for (const [a, b] of POSTS) put(a, b, { height: 2.6, width: H.posts.deep, kind: 9 });
  POSTS.slice(1).forEach(([b], k) => put(POSTS[k][1], b, { height: H.sill.high, width: H.sill.wide, kind: 9 }));
  for (const [x, z, r, h] of CONES) out.push({ ...short(x, z, 0.8 * r, 0), width: 2 * r, height: h, kind: 4 });
  return out;
}

const inside = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
/** Low flowers over the soil of the beds, red, white and pink (kind 11): a row along the edge, then the middle; and the taller plants. */
export function gardenFlowers() {
  const out = [];
  BEDS.forEach((R, b) => {
    const own = [], xs = R.map((p) => p[0]), zs = R.map((p) => p[1]), turn = Math.sign(R.reduce((s, [x, z], i) => { const [a, c] = R[(i + 1) % R.length]; return s + x * c - a * z; }, 0));
    const put = (x, z, gap) => {
      if (![[0, 0], [0.17, 0], [-0.17, 0], [0, 0.17], [0, -0.17]].every(([u, v]) => inside(R, x + u, z + v)) || YEWS.some(([a, c, r]) => Math.hypot(a - x, c - z) < r + 0.05) || own.some((q) => Math.hypot(q[0] - x, q[1] - z) < gap)) return;
      own.push([x, z]);
    };
    for (let i = 0, rest = 0; i < R.length; i++) {
      const [x0, z0] = R[i], [x1, z1] = R[(i + 1) % R.length], l = Math.hypot(x1 - x0, z1 - z0), u = (x1 - x0) / l, v = (z1 - z0) / l; let t = rest;
      for (; t < l; t += 0.2) put(x0 + u * t - turn * v * 0.3, z0 + v * t + turn * u * 0.3, 0.52);
      rest = t - l;
    }
    for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.17) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.17) put(x, z, 0.5);
    own.forEach(([x, z], k) => out.push({ ...short(x, z, 0.3, 3.1 * hash(k + 5, b)), width: 0.86, height: 0.27 + 0.1 * hash(k, b + 9), kind: 11 }));
  });
  return [...out, ...TALL.map(([x, z], i) => ({ ...short(x, z, 0.2, i), width: 0.7, height: 0.95, kind: 3 }))];
}

// ---- what the props layer has of it: origin over the middle of the fountain, x east, z south
const AT = [-694.4, -658.3], BASE = 485.29, own = ([x, z]) => [x - AT[0], z - AT[1]], block = (a, b, deep) => [[a, deep / 2], [b, deep / 2], [b, -deep / 2], [a, -deep / 2]].map(([s, o]) => own(onHedge(s, o)));
/** Bodies in the leaves: { ring: [[u, v] …], y: [foot, top] } of the hedge, { at: [u, v], r, y } of the plants; heights over the origin. */
export function gardenBodies() {
  const g = (s) => hedgeGround(s) - BASE, IN = 0.17, out = [];
  for (let s = S0 + IN, k = 0; k < 6; k++) { const e = k < 5 ? S0 + ((S1 - S0) * (k + 1)) / 6 : S1 - IN; out.push({ ring: block(s, e, H.wide - 0.35), y: [H.under + 0.12 - BASE, Math.min(hedgeTop(s), hedgeTop(e)) - IN - BASE] }); s = e; }
  for (const [a, b] of POSTS) out.push({ ring: block(a + IN, b - IN, H.posts.deep - 0.35), y: [g(a) - 0.4, H.under + 0.2 - BASE] });
  out.push({ ring: block(S0 + IN, S1 - IN, H.sill.wide - 0.35), y: [g(44) - 0.5, g(44) + H.sill.high - IN] });
  for (const [x, z, r, h] of YEWS) out.push({ at: own([x, z]), r: r * 0.6, y: [-0.4, h * 0.7], tips: h * 0.9 });      // (near by one sees between the tips of its columns)
  for (const [x, z, r, h] of CONES) out.push({ at: own([x, z]), r: r * 0.68, y: [-0.4, h * 0.86] });
  return out;
}
export const GARDEN = {
  casinoGarden: { s: [44.7, 8, 33.5], far: 480, big: true, base: BASE, c: [
    { p: block(S0, S1, H.sill.wide), h: hedgeGround(0) - BASE + H.sill.high }, ...POSTS.map(([a, b]) => ({ p: block(a, b, H.posts.deep), h: H.under - BASE })),
    ...[...YEWS, ...CONES].map(([x, z, r, h]) => [...own([x, z]), r - 0.18, h])] },
  // a frame of steel tube with a bed of slats, dark green: one lies with the feet towards the front
  deckChair: { s: [0.66, 0.95, 1.86], far: 170, c: [[-0.3, -0.85, 0.3, 0.8, 0.5]] },
  // lamps between the garden and the casino
  fiveGlobe: { s: [1.96, 4.59, 1.96], far: 340, c: [[0, 0, 0.12, 3.2]] },
};

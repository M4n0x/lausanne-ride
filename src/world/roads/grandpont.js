// The Grand-Pont as measured (w19, report 133), and the bar Les Arches under three of its vaults. Plain numbers and quads: Node- and worker-safe.
// Drawn by bridges.js, ridden through colliders.js; rooms.js tells the terraces (pipeline/signs/venues.mjs) where the floors of the bar are.
//
// Where its piers stand: a photograph of April 2020 from the Passerelle Lucy-Dutoit (Wikimedia Commons, "Grand-Pont Lausanne 2020"), its camera
// solved from points that the aerial photo and the laser know too (a pier: ± 0.2 m). One pier every 9.174 m, 1.97 m thick under the impost and
// wider towards its foot; round arches of 7.2 m springing at 487.6 m, crown at 491.2 m; 19 of them on the whole bridge, 15 between the two ends of
// the deck here. Stone from u = 3.8 on the side of the Place de l'Europe to -6.6: the slab of 2022 reaches 3.3 m past it there and 1.5 m on the
// other side. Every pier has a passage with a round head across it, 3.2 m wide; two are open, the others walled up.
//   arches 0-3     over the Route Hélène-Monastier, closed here: no photograph shows them
//   arches 4, 5, 6 Les Arches: tables, the counter, tables, on floors of boards with a broad bench along the front, a dark wall at the back
//   arches 7-11    open
//   arches 12, 13  the street, one lane on each side of the pier
//   arch 14        open; arch 15: Le Romandie, dark, half of it behind the shop next to it
// Read from the photographs and not measured: floors ± 0.1 m, back wall ± 0.4 m, what stands in the rooms ± 0.5 m. The flags: aerial photo of 2023.
//
// Frame: s = m along the bridge from Bel-Air, u = m across it, positive to the Place de l'Europe.
const O = [-259.46, -791.84], T = [0.55656, 0.83081], N = [-0.83081, 0.55656];
export const at = (s, u) => [O[0] + T[0] * s + N[0] * u, O[1] + T[1] * s + N[1] * u];
export const frame = (x, z) => [(x - O[0]) * T[0] + (z - O[1]) * T[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];

const FIRST = 1.41, PITCH = 9.174, THICK = 1.97, LEAN = 0.02;       // LEAN: how much each face of a pier comes forward per metre down
export const COUNT = 16, WEST = 3.8, EAST = -6.6, SPRING = 487.6, SLAB = 0.85, EDGE = 0.5;     // SLAB, EDGE: its depth at the stone and at its edge
export const R = (PITCH - THICK) / 2, CROWN = SPRING + R;
export const pier = (k) => FIRST + PITCH * k;
/** The opening between pier k and the next one: [s0, s1] */
export const arch = (k) => [pier(k) + THICK / 2, pier(k + 1) - THICK / 2];
const RING = 0.65, BAND = 0.4, HOLE = { u: -1.6, r: 1.6, y: 484.6 }, OPEN = new Set([8, 9]);   // the passages through piers 8 and 9 are open
const BLIND = 4, FILL = WEST - 0.45, BACK = -6.25;                                              // arches before BLIND are closed; back wall of the rooms

/** The rooms of the bar: arch, floor, the bench along the front from s to s and its top */
export const ROOMS = [
  { k: 4, floor: 483.3, bench: [41.4, 46.25], top: 483.75 },
  { k: 5, floor: 482.85, bench: [51.2, 55.45], top: 483.32 },
  { k: 6, floor: 482.08, bench: [57.45, 61.9], top: 482.78 },
];
const DEEP = 1.3;                                                   // of the benches
/** The room at (x, z), at least r from its walls and its bench, or null */
export function roomAt(x, z, r = 0) {
  const [s, u] = frame(x, z);
  for (const m of ROOMS) {
    const [a, b] = arch(m.k);
    if (s < a + r || s > b - r || u < BACK + r || u > WEST - (r ? 0 : -0.2)) continue;
    return r && u > WEST - DEEP - r && s > m.bench[0] - r && s < m.bench[1] + r ? null : m;
  }
  return null;
}
/** The Rue Centrale has one lane on each side of pier 13, its mapped line runs into that pier: whoever follows the line goes round it through arch 13.
 *  → the way with two points more after its first node (any other way as it is) */
export const around = (w) => (w.id !== 86072783 || w.pts.length !== 4 ? w : { ...w, pts: [...w.pts.slice(0, 2), ...at(123.6, 5.5), ...at(123.6, -8.3), ...w.pts.slice(2)], nodes: [w.nodes[0], `${w.id}:pier`, `${w.id}:pier2`, w.nodes[1]] });
/** The counter of the middle room and what else stands on the floors: [arch, s0, s1, u0, u1, height] */
const COUNTER = [[5, 50.1, 53.5, 0.35, 0.95, 1.12], [5, 50.1, 50.7, -2.3, 0.35, 1.12], [5, 52.9, 53.5, -2.3, 0.35, 1.12]];
const SHELF = [[5, 48.5, 55.2, -6.2, -5.6, 1.05], [6, 63.8, 64.5, -3.3, -0.5, 1.5], [4, 39.3, 41.2, -6.2, -5.7, 0.9]];
const HEATERS = [[4, 41.6, -3.6], [4, 44.9, -4.6], [4, 40.2, 0.3], [4, 45.4, 0.2], [6, 58.4, -4.4], [6, 62.6, -4.6]];

const lean = (y) => Math.max(0, SPRING - y) * LEAN, half = (y) => THICK / 2 + lean(y);
/** Underside of the arch over s, height */
const vault = (k, s) => { const c = (pier(k) + pier(k + 1)) / 2; return SPRING + Math.sqrt(Math.max(0, R * R - (s - c) ** 2)); };

const ground = (hf, s, u) => hf.getHeight(...at(s, u));
const lowest = (hf, k) => Math.min(ground(hf, pier(k), WEST + 0.6), k < 7 ? Infinity : ground(hf, pier(k), EAST - 0.6));
const ring = (s0, s1, u0, u1) => [[s0, u0], [s1, u0], [s1, u1], [s0, u1]].map(([s, u]) => at(s, u));

/** The layout for bridges.js and colliders.js: arches, piers, and what else stands in the way (feet: [{ ring, y0, y1 }], walls: [{ a, b, y0, y1 }]) */
export function grandPont(chain, hf) {
  const feet = [], walls = [], spans = [], piers = [], deck = (s) => chain.at(s).y - SLAB;
  for (let k = 0; k < COUNT; k++) {
    const y0 = lowest(hf, k) - 0.5, y1 = Math.min(deck(pier(k)), CROWN), t = half(483);
    const [x, z] = at(pier(k), 0), block = (u0, u1, from) => feet.push({ ring: ring(pier(k) - t, pier(k) + t, u0, u1), y0: from, y1 });
    if (OPEN.has(k)) { block(EAST - 0.1, HOLE.u - HOLE.r, y0); block(HOLE.u + HOLE.r, WEST + 0.1, y0); block(HOLE.u - HOLE.r, HOLE.u + HOLE.r, HOLE.y + HOLE.r * 0.7); }
    else piers.push({ s: pier(k), x, z, tx: T[0], tz: T[1], u0: EAST - 0.1, u1: WEST + 0.1, t: 2 * t, y0, y1 });
    const [a0, a1] = arch(k);
    if (k < COUNT - 1) spans.push({ a0, a1, crown: CROWN, spring: SPRING, round: true });
    const across = (u, s1 = a1) => walls.push({ a: at(a0, u), b: at(s1, u), y0: ground(hf, (a0 + s1) / 2, u + 0.5) - 1, y1: CROWN });
    if (k < BLIND) across(FILL);
    if (k === COUNT - 1) { across(FILL, chain.L); across(EAST + 0.3, chain.L); }
  }
  for (const m of ROOMS) {
    const [a, b] = arch(m.k);
    walls.push({ a: at(a, BACK), b: at(b, BACK), y0: m.floor - 2, y1: CROWN });
    feet.push({ ring: ring(m.bench[0], m.bench[1], WEST - DEEP, WEST + 0.15), y0: m.floor - 2, y1: m.top });
  }
  for (const [k, s0, s1, u0, u1, h] of [...COUNTER, ...SHELF]) { const f = ROOMS[k - BLIND].floor; feet.push({ ring: ring(s0, s1, u0, u1), y0: f - 0.5, y1: f + h }); }
  return { look: 'grandpont', piers, spans, covered: [0.4, chain.L], posts: HEATERS.map(([k, s, u]) => { const [x, z] = at(s, u), y = ROOMS[k - BLIND].floor; return { x, z, r: 0.25, y0: y - 0.5, y1: y + 1.1 }; }), feet, walls, rooms: true };
}

/** The floors of the bar, to ride on */
export function roomFloors(world) {
  for (const m of ROOMS) {
    const s = pier(m.k) + PITCH / 2, p = (u) => { const [x, z] = at(s, u); return { x, z, y: m.floor }; };
    world.addDeck([p(WEST + 0.1), p(BACK)], 2 * R, { kind: 'bridge', id: 'arches:floor' });
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------- geometry
const RUBBLE = 1, PLAIN = 0;                                       // info.w of the stone groups: courses of rubble (roads/index.js), or dressed stone
const DARK = 0.10, FRONT = 0.30;                                    // share of pale stones: anywhere; on the faces of the piers
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const steps = (a, b, d) => { const n = Math.max(1, Math.round((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
export const each = (list, f) => { for (let i = 0; i + 1 < list.length; i++) f(list[i], list[i + 1], i); };
const P = (s, u, y) => { const [x, z] = at(s, u); return [x, y, z]; };
const dir = (s, u, y) => [T[0] * s + N[0] * u, y, T[1] * s + N[1] * u];

/** Quad with its face to `out`; at: [lat, hw] of the corners (m along and across the courses) */
export function quad(geo, p, out, color, info) {
  let i0 = 0, best = 0;
  const X = (i) => { const a = p[i], b = p[(i + 1) % 4], d = p[(i + 3) % 4], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; };
  for (let i = 0; i < 4; i++) { const n = X(i), l = Math.hypot(...n); if (l > best) { best = l; i0 = i; } }     // (a corner of a strip may be shut)
  if (best < 1e-6) return;
  const n = X(i0), o = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [i0, i0 + 3, i0 + 2, i0 + 1] : [i0, i0 + 1, i0 + 2, i0 + 3], q = o.map((i) => p[i % 4]);
  if (info) geo.quadI(...q, color, ...o.map((i) => info[i % 4])); else geo.quad(...q, color);
}
export const tint = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
/** Box between s0 and s1, u0 and u1, y0 and y1. no: the faces nobody sees: b its back (u0), u its underside, t its top, s, S its ends */
function box(geo, s0, s1, u0, u1, y0, y1, color, top = color, no = '') {
  const c = (s, u, y) => P(s ? s1 : s0, u ? u1 : u0, y ? y1 : y0);
  quad(geo, [c(0, 1, 0), c(1, 1, 0), c(1, 1, 1), c(0, 1, 1)], dir(0, 1, 0), color);
  if (!no.includes('b')) quad(geo, [c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], dir(0, -1, 0), color);
  if (!no.includes('s')) quad(geo, [c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1)], dir(-1, 0, 0), color);
  if (!no.includes('S')) quad(geo, [c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)], dir(1, 0, 0), color);
  if (!no.includes('t')) quad(geo, [c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], [0, 1, 0], top);
  if (!no.includes('u')) quad(geo, [c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0)], [0, -1, 0], color);
}

export function drawGrandPont(g, hf, chain, C) {
  const L = chain.L, S = chain.S, top = (s) => chain.at(s).y - SLAB, stone = g.ashlar, W1 = [1, 1, 1], IMPOST = [0.72, 0.73, 0.76];
  const rubble = (pale, f) => { stone.seed = pale; stone.off = RUBBLE; f(); stone.seed = 0; stone.off = PLAIN; };

  // ---- the slab: its top under the ways, the edge, the underside rising from the stone to the edge
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1], q = (st, u, dy) => P(st.s, u, st.y - 0.03 - dy), eL = [Math.max(a.uL, EAST), Math.max(b.uL, EAST)];
    quad(g.structure, [q(a, a.uL, 0), q(b, b.uL, 0), q(b, b.uR, 0), q(a, a.uR, 0)], [0, 1, 0], C.deck);
    quad(g.concrete, [q(a, a.uR, 0), q(b, b.uR, 0), q(b, b.uR, EDGE), q(a, a.uR, EDGE)], dir(0, 1, 0), C.fascia);
    quad(g.concrete, [q(a, a.uL, 0), q(b, b.uL, 0), q(b, b.uL, EDGE), q(a, a.uL, EDGE)], dir(0, -1, 0), C.fascia);
    quad(g.concrete, [q(a, a.uR, EDGE), q(b, b.uR, EDGE), q(b, WEST, SLAB - 0.03), q(a, WEST, SLAB - 0.03)], [0, -1, 0], C.tint);
    quad(g.concrete, [q(a, a.uL, EDGE), q(b, b.uL, EDGE), q(b, eL[1], SLAB - 0.03), q(a, eL[0], SLAB - 0.03)], [0, -1, 0], C.tint);
  }

  // how dark it gets away from the openings; from: the inner end of what is seen
  const open = (u) => 1 - 0.42 * smooth(0, 4.6, Math.min(u - EAST, WEST - u)), room = (u) => 1 - 0.7 * smooth(0.3, 8.5, WEST - u), shut = () => 0.9;
  const kind = (k) => (k < 0 ? null : k < BLIND ? { u0: FILL, f: shut } : k < BLIND + 3 ? { u0: BACK, f: room } : k === COUNT - 1 ? { u0: FILL, f: shut } : { u0: EAST, f: open });

  // ---- the arches: ring of long thin stones, the wall over it, the vault
  for (let k = 0; k < COUNT; k++) {
    const c = (pier(k) + pier(k + 1)) / 2, whole = k < COUNT - 1, K = kind(k), H = top(Math.min(c, L)) - SPRING;
    const clip = Math.asin(Math.min(1, H / (R + RING))), A = [...new Set([...steps(0, Math.PI, Math.PI / 18), clip, Math.PI - clip])].sort((a, b) => a - b).filter((a) => whole || a >= Math.PI / 2 - 1e-6);
    const o = (a) => Math.min(R + RING, H / Math.max(1e-3, Math.sin(a))), q = (a, r, u) => P(c + r * Math.cos(a), u, SPRING + r * Math.sin(a)), n = (a) => dir(-Math.cos(a), 0, -Math.sin(a));
    for (const [u, sgn] of k < 6 ? [[WEST, 1]] : [[WEST, 1], [EAST, -1]]) {
      rubble(DARK + 0.08, () => each(A, (a, b) => quad(stone, [q(a, R, u), q(b, R, u), q(b, o(b), u), q(a, o(a), u)], dir(0, sgn, 0), W1, [[0, a * R], [0, b * R], [(o(b) - R) * 0.7, b * R], [(o(a) - R) * 0.7, a * R]].map(([x, y]) => [x + 5 * k + 0.15, y + 40 * k]))));
      rubble(DARK + 0.06, () => each(A, (a, b) => {
        if (Math.max(o(a), o(b)) < R + RING - 1e-6 || Math.min(o(a), o(b)) < R + RING - 1e-3) return;
        const s = [a, b].map((v) => c + (R + RING) * Math.cos(v)), y = [a, b].map((v) => SPRING + (R + RING) * Math.sin(v)), t = s.map((v) => top(Math.min(v, L)));
        quad(stone, [P(s[0], u, y[0]), P(s[1], u, y[1]), P(s[1], u, t[1]), P(s[0], u, t[0])], dir(0, sgn, 0), W1, [[s[0], y[0] - 480], [s[1], y[1] - 480], [s[1], t[1] - 480], [s[0], t[0] - 480]]);
      }));
    }
    if (K.u0 === FILL) rubble(DARK + 0.04, () => each(steps(arch(k)[0], whole ? arch(k)[1] : L, 0.72), (a, b) => {      // closed: a wall a little behind the arch
      const dark = whole ? tint(W1, 0.86) : tint(W1, 0.22), ys = [a, b].map((s) => ground(hf, s, WEST + 0.6) - 0.6);
      quad(stone, [P(a, FILL, ys[0]), P(b, FILL, ys[1]), P(b, FILL, vault(k, b)), P(a, FILL, vault(k, a))], dir(0, 1, 0), dark, [[a, ys[0] - 480], [b, ys[1] - 480], [b, vault(k, b) - 480], [a, vault(k, a) - 480]]);
    }));
    rubble(DARK, () => each(steps(K.u0, WEST, 2.1), (u0, u1) => each(steps(0, Math.PI, Math.PI / 14).filter((a) => whole || a >= Math.PI / 2 - 1e-6), (a, b) =>
      quad(stone, [q(a, R, u0), q(b, R, u0), q(b, R, u1), q(a, R, u1)], n((a + b) / 2), tint(W1, K.f((u0 + u1) / 2)), [[u0, a * R], [u0, b * R], [u1, b * R], [u1, a * R]].map(([x, y]) => [x + 9 * k, y])))));
  }

  // ---- the piers
  for (let k = 0; k < COUNT; k++) {
    const c = pier(k), y0 = lowest(hf, k) - 0.6;
    for (const [u, sgn] of k < 7 ? [[WEST, 1]] : [[WEST, 1], [EAST, -1]]) {
      const f = (y) => u + sgn * lean(y);
      rubble(FRONT, () => quad(stone, [P(c - half(y0), f(y0), y0), P(c + half(y0), f(y0), y0), P(c + half(SPRING), u, SPRING), P(c - half(SPRING), u, SPRING)], dir(0, sgn, 0), W1, [[c - half(y0), y0 - 480], [c + half(y0), y0 - 480], [c + half(SPRING), SPRING - 480], [c - half(SPRING), SPRING - 480]]));
      const w = PITCH / 2 - R - RING, a = Math.max(0, c - (k ? w : c)), b = Math.min(L, c + w);                                  // between the rings, up to the slab
      rubble(DARK + 0.06, () => quad(stone, [P(a, u, SPRING), P(b, u, SPRING), P(b, u, top(b)), P(a, u, top(a))], dir(0, sgn, 0), W1, [[a, 7.6], [b, 7.6], [b, top(b) - 480], [a, top(a) - 480]]));
    }
    for (const sgn of [-1, 1]) {
      const K = kind(sgn < 0 ? k - 1 : k); if (!K) continue;
      const s = (y, d = 0) => c + sgn * (half(y) - d), out = dir(sgn, 0, 0), hole = (u) => HOLE.y + Math.sqrt(Math.max(0, HOLE.r ** 2 - (u - HOLE.u) ** 2));
      const [h0, h1] = [HOLE.u - HOLE.r, HOLE.u + HOLE.r], full = K.u0 < h0, depth = OPEN.has(k) ? null : 0.32;
      const wall = (u0, u1, ya, yb, d = 0, f = 1) => quad(stone, [P(s(ya, d), u0, ya), P(s(yb, d), u1, yb), P(s(SPRING, d), u1, SPRING), P(s(SPRING, d), u0, SPRING)], out, tint(W1, f * K.f((u0 + u1) / 2)), [[u0, ya - 480], [u1, yb - 480], [u1, SPRING - 480], [u0, SPRING - 480]].map(([x, y]) => [x + 60 + 23 * k + 11 * sgn, y]));
      const U = full ? [...steps(K.u0, h0, 1.7), ...steps(h0, h1, 0.53).slice(1), ...steps(h1, WEST, 1.9).slice(1)] : [K.u0, WEST];
      rubble(DARK, () => each(U, (u0, u1) => {
        const over = full && u0 > h0 - 0.01 && u1 < h1 + 0.01, w = over ? 0 : 1, e = u1 > WEST - 0.01;                                  // (out to the leaning front)
        if (!over) { quad(stone, [P(s(y0), u0 - (u0 <= EAST ? lean(y0) : 0), y0), P(s(y0), u1 + (e ? lean(y0) : 0), y0), P(s(SPRING), u1, SPRING), P(s(SPRING), u0, SPRING)], out, tint(W1, K.f((u0 + u1) / 2)), [[u0, y0 - 480], [u1, y0 - 480], [u1, 7.6], [u0, 7.6]].map(([x, y]) => [x + 60 + 23 * k + 11 * sgn, y])); return; }
        wall(u0, u1, hole(u0), hole(u1), 0, w || 1);
      }));
      if (!full) continue;
      // the passage: open to the other side, or walled up a hand's breadth in
      const d0 = 0, d1 = depth ?? half(HOLE.y), J = 0.8;
      rubble(DARK + 0.05, () => {
        for (const [u, m] of [[h0, 1], [h1, -1]]) quad(stone, [P(s(y0, d0), u, y0), P(depth ? s(y0, d1) : c, u, y0), P(depth ? s(HOLE.y, d1) : c, u, HOLE.y), P(s(HOLE.y, d0), u, HOLE.y)], dir(0, m, 0), tint(W1, J * K.f(u)), [[0, y0 - 480], [d1, y0 - 480], [d1, HOLE.y - 480], [0, HOLE.y - 480]]);
        each(steps(0, Math.PI, Math.PI / 8), (a, b) => { const h = [a, b].map((v) => [HOLE.u + HOLE.r * Math.cos(v), HOLE.y + HOLE.r * Math.sin(v)]), i = (y) => (depth ? s(y, d1) : c);
          quad(stone, [P(s(h[0][1]), h[0][0], h[0][1]), P(s(h[1][1]), h[1][0], h[1][1]), P(i(h[1][1]), h[1][0], h[1][1]), P(i(h[0][1]), h[0][0], h[0][1])], dir(0, -Math.cos((a + b) / 2), -Math.sin((a + b) / 2)), tint(W1, J * K.f(HOLE.u)), [[0, a * HOLE.r], [0, b * HOLE.r], [d1, b * HOLE.r], [d1, a * HOLE.r]]);
          const r = HOLE.r + 0.42, e = [a, b].map((v) => [HOLE.u + r * Math.cos(v), HOLE.y + r * Math.sin(v)]), z = (y) => s(y, -0.012);                      // stones round the head
          quad(stone, [P(z(h[0][1]), ...h[0]), P(z(h[1][1]), ...h[1]), P(z(e[1][1]), ...e[1]), P(z(e[0][1]), ...e[0])], out, tint(W1, K.f(HOLE.u)), [[0, a * HOLE.r], [0, b * HOLE.r], [0.3, b * HOLE.r], [0.3, a * HOLE.r]].map(([x, y]) => [x + 0.1, y + 3 * k])); });
      });
      if (depth) rubble(FRONT, () => each(steps(h0, h1, 0.8), (u0, u1) => quad(stone, [P(s(y0, d1), u0, y0), P(s(y0, d1), u1, y0), P(s(hole(u1), d1), u1, hole(u1)), P(s(hole(u0), d1), u0, hole(u0))], out, tint(W1, 0.92 * K.f(HOLE.u)), [[u0, y0 - 480], [u1, y0 - 480], [u1, hole(u1) - 480], [u0, hole(u0) - 480]].map(([x, y]) => [x + 90 + 7 * k, y]))));
    }
    // impost, and the downpipe with its hopper on the side of the square
    box(stone, c - THICK / 2 - 0.15, c + THICK / 2 + 0.15, k < BLIND ? FILL - 0.1 : k < 7 ? BACK - 0.1 : EAST - 0.15, WEST + 0.15, SPRING - BAND, SPRING, IMPOST, IMPOST, k < 7 ? 'b' : '');
    const s = c - 0.1, pipe = [0.30, 0.31, 0.33], y1 = top(c) - 0.6, f = (y) => WEST + lean(y);
    for (const [a, b] of [[y0, SPRING - BAND], [SPRING - BAND, y1]]) {
      const u0 = b > SPRING ? WEST + 0.17 : f(a) + 0.03, u1 = b > SPRING ? WEST + 0.17 : WEST + 0.17, p = (ds, du, y) => P(s + ds, (y === a ? u0 : u1) + du, y);
      quad(g.steel, [p(-0.06, 0.11, a), p(0.06, 0.11, a), p(0.06, 0.11, b), p(-0.06, 0.11, b)], dir(0, 1, 0), pipe);
      for (const m of [-1, 1]) quad(g.steel, [p(0.06 * m, 0, a), p(0.06 * m, 0.11, a), p(0.06 * m, 0.11, b), p(0.06 * m, 0, b)], dir(m, 0, 0), pipe);
    }
    box(g.steel, s - 0.14, s + 0.14, WEST, WEST + 0.32, y1 - 0.05, y1 + 0.32, pipe, pipe, 'bt');
    for (const y of [489.6, 485.4, 483.1]) if (y > y0 + 1) box(g.steel, s - 0.085, s + 0.085, f(y), WEST + (y > SPRING ? 0.3 : 0.2) + lean(y) * 0.6, y, y + 0.05, tint(pipe, 0.8), undefined, 'bu');
  }
  // where the bridge begins: the end of the wall along the street, under the slab
  rubble(DARK, () => quad(stone, [P(0.62, WEST, ground(hf, 1.5, 6) - 0.6), P(0.62, 7.05, ground(hf, 1.5, 6) - 0.6), P(0.62, 7.05, top(0) + 0.3), P(0.62, WEST, top(0))], dir(1, 0, 0), W1, [[0, 5], [3.25, 5], [3.25, 12], [0, 12]]));
  // the back of the last room of the bar, where one can walk round it
  rubble(DARK, () => each(steps(...arch(6), 0.72), (a, b) => quad(stone, [P(a, EAST + 0.12, 480), P(b, EAST + 0.12, 480), P(b, EAST + 0.12, vault(6, b)), P(a, EAST + 0.12, vault(6, a))], dir(0, -1, 0), W1, [[a, 0], [b, 0], [b, vault(6, b) - 480], [a, vault(6, a) - 480]])));
  rubble(DARK, () => each(steps(arch(COUNT - 1)[0], L, 0.72), (a, b) => quad(stone, [P(a, EAST + 0.3, 480), P(b, EAST + 0.3, 480), P(b, EAST + 0.3, vault(COUNT - 1, b)), P(a, EAST + 0.3, vault(COUNT - 1, a))], dir(0, -1, 0), W1, [[a, 0], [b, 0], [b, vault(COUNT - 1, b) - 480], [a, vault(COUNT - 1, a) - 480]])));

  drawRooms(g, hf);
  drawFlags(g, chain);
}

/** Les Arches: floors, benches, back walls, the counter under its hood, what stands along the walls. Tables, chairs and bulbs: pipeline/signs/venues.json */
function drawRooms(g, hf) {
  const wood = g.structure, BOARD = [0.050, 0.030, 0.021], SEAT = [0.150, 0.075, 0.046], BLACK = [0.012, 0.012, 0.014], shade = (u) => 1 - 0.55 * smooth(0, 8, WEST - u), noise = (i) => ((Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1 + 1) % 1;
  for (const m of ROOMS) {
    const [a, b] = arch(m.k), A = steps(a, b, 0.29), front = WEST + 0.1;
    each(A, (s0, s1, i) => { const f = 0.75 + 0.5 * noise(i + 100 * m.k); each([BACK, -1.5, front], (u0, u1) => quad(wood, [P(s0, u0, m.floor), P(s1, u0, m.floor), P(s1, u1, m.floor), P(s0, u1, m.floor)], [0, 1, 0], tint(BOARD, f * shade((u0 + u1) / 2)))); });
    each(steps(a, b, 0.72), (s0, s1) => {
      const y = [s0, s1].map((s) => ground(hf, s, WEST + 0.8) - 0.4);
      quad(wood, [P(s0, front, Math.min(y[0], m.floor)), P(s1, front, Math.min(y[1], m.floor)), P(s1, front, m.floor), P(s0, front, m.floor)], dir(0, 1, 0), tint(BOARD, 0.7));
      quad(wood, [P(s0, BACK, m.floor - 0.1), P(s1, BACK, m.floor - 0.1), P(s1, BACK, vault(m.k, s1)), P(s0, BACK, vault(m.k, s0))], dir(0, 1, 0), BLACK);
    });
    const [b0, b1] = m.bench, u0 = WEST - DEEP, y = m.top - 0.05;
    quad(wood, [P(b0, front + 0.03, m.floor - 0.9), P(b1, front + 0.03, m.floor - 0.9), P(b1, front + 0.03, y), P(b0, front + 0.03, y)], dir(0, 1, 0), tint(BOARD, 0.8));
    quad(wood, [P(b0, u0, m.floor), P(b1, u0, m.floor), P(b1, u0, y), P(b0, u0, y)], dir(0, -1, 0), tint(BOARD, 0.6));
    for (const [s, d] of [[b0, -1], [b1, 1]]) quad(wood, [P(s, u0, m.floor - 0.9), P(s, front + 0.03, m.floor - 0.9), P(s, front + 0.03, y), P(s, u0, y)], dir(d, 0, 0), tint(BOARD, 0.8));
    each(steps(b0 - 0.02, b1 + 0.02, 0.2), (s0, s1, i) => quad(wood, [P(s0, u0 - 0.03, m.top), P(s1, u0 - 0.03, m.top), P(s1, front + 0.06, m.top), P(s0, front + 0.06, m.top)], [0, 1, 0], tint(SEAT, 0.75 + 0.5 * noise(i + 7 * m.k))));
    box(wood, b0 - 0.02, b1 + 0.02, u0 - 0.03, front + 0.06, y, m.top, tint(SEAT, 0.8), undefined, 'tu');
  }
  const box2 = (k, s0, s1, u0, u1, h0, h1, c, t = c, no = 'u') => { const f = ROOMS[k - BLIND].floor; box(wood, s0, s1, u0, u1, f + h0, f + h1, c, t, no); };
  // the counter, a U with its open side to the back; over it the grey hood that closes the bar when it is let down, on four cables
  for (const [k, s0, s1, u0, u1, h] of COUNTER) { box2(k, s0 + 0.06, s1 - 0.06, u0 + 0.05, u1 - 0.05, 0, h - 0.06, [0.020, 0.013, 0.010]); box2(k, s0, s1, u0, u1, h - 0.06, h, [0.21, 0.115, 0.058]); }
  { const f = ROOMS[1].floor, G = [0.33, 0.35, 0.39], y0 = f + 2.35, y1 = y0 + 1.2;
    box(g.steel, 50.15, 53.45, -2.0, 0.85, y0, y1, G, tint(G, 0.8));
    for (const s of [50.5, 53.1]) for (const u of [-1.6, 0.45]) { const top = vault(5, s) - 0.02; if (top > y1) box(g.steel, s - 0.012, s + 0.012, u - 0.012, u + 0.012, y1, top, [0.05, 0.05, 0.055]); } }
  // shelves and crates: rows of boxes in the browns of the photographs
  const CRATE = [[0.105, 0.045, 0.020], [0.060, 0.033, 0.020], [0.150, 0.055, 0.018], [0.085, 0.060, 0.038], [0.045, 0.028, 0.020]];
  box2(5, 48.5, 55.2, -6.2, -5.6, 0, 1.05, [0.030, 0.018, 0.013], [0.055, 0.033, 0.022]);
  for (let i = 0; i < 13; i++) { const s = 48.7 + 0.49 * i, n = 1 + Math.floor(3 * noise(i + 31)); for (let j = 0; j < n; j++) box2(5, s, s + 0.44, -6.15, -5.75, 1.05 + 0.31 * j, 1.05 + 0.31 * j + 0.29, tint(CRATE[Math.floor(5 * noise(i * 3 + j))], 0.8), undefined, j < n - 1 ? 'but' : 'bu'); }
  for (let i = 0; i < 6; i++) { const u = -3.3 + 0.46 * i, n = [3, 6, 5, 3, 4, 3][i]; for (let j = 0; j < n; j++) box2(6, 64.0, 64.42, u, u + 0.42, 0.31 * j, 0.31 * j + 0.29, CRATE[Math.floor(5 * noise(i * 5 + j + 11))], undefined, j < n - 1 ? 'Sut' : 'Su'); }
  box2(4, 39.3, 41.2, -6.2, -5.7, 0, 0.9, [0.040, 0.034, 0.030], [0.07, 0.055, 0.045]);
  // posters on the dark wall: an orange one and a black one
  const sheet = (k, s0, s1, h0, h1, c, d = 0.02) => { const f = ROOMS[k - BLIND].floor; quad(wood, [P(s0, BACK + d, f + h0), P(s1, BACK + d, f + h0), P(s1, BACK + d, f + h1), P(s0, BACK + d, f + h1)], dir(0, 1, 0), c); };
  sheet(4, 40.3, 41.2, 1.35, 2.5, [0.42, 0.115, 0.035]); sheet(4, 40.5, 41.0, 1.6, 1.85, [0.10, 0.17, 0.24], 0.03);
  sheet(4, 44.7, 45.5, 1.4, 2.6, [0.16, 0.16, 0.16]); sheet(4, 44.74, 45.46, 1.44, 2.56, [0.02, 0.02, 0.022], 0.03); for (const [y, w] of [[2.2, 0.5], [2.0, 0.44], [1.75, 0.3]]) sheet(4, 45.1 - w / 2, 45.1 + w / 2, y, y + 0.09, [0.45, 0.45, 0.43], 0.04);
  // heaters: a steel drum with a round table on it and a fire behind its grate
  for (const [k, s, u] of HEATERS) {
    const y = ROOMS[k - BLIND].floor, n = 8, q = (r, i, h) => { const a = (2 * Math.PI * i) / n; return P(s + r * Math.cos(a), u + r * Math.sin(a), y + h); };
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / n, o = dir(Math.cos(a), Math.sin(a), 0);
      for (const [h0, h1, c] of [[0, 0.16, [0.05, 0.05, 0.05]], [0.16, 0.44, [0.95, 0.33, 0.06]], [0.44, 1.02, [0.09, 0.09, 0.095]]]) quad(wood, [q(0.17, i, h0), q(0.17, i + 1, h0), q(0.17, i + 1, h1), q(0.17, i, h1)], o, c);
      quad(wood, [q(0.38, i, 1.02), q(0.38, i + 1, 1.02), q(0.38, i + 1, 1.06), q(0.38, i, 1.06)], o, [0.17, 0.11, 0.06]);
    }
    for (let i = 0; i < n / 2 - 1; i++) quad(wood, [q(0.38, i, 1.06), q(0.38, i + 1, 1.06), q(0.38, n - 2 - i, 1.06), q(0.38, n - 1 - i, 1.06)], [0, 1, 0], [0.23, 0.15, 0.08]);
  }
  // the round sign beside the downpipe of the pier between the counter and the tables; its letters: venues.json
  { const s = pier(6) - 0.32, u = WEST + 0.5, y = 485.12, n = 14, q = (i, d) => { const a = (2 * Math.PI * i) / n; return P(s + d, u + 0.355 * Math.cos(a), y + 0.355 * Math.sin(a)); }, c = [0.018, 0.018, 0.020];
    for (let i = 0; i < n; i++) quad(g.steel, [q(i, -0.02), q(i + 1, -0.02), q(i + 1, 0.02), q(i, 0.02)], dir(0, Math.cos((2 * Math.PI * (i + 0.5)) / n), Math.sin((2 * Math.PI * (i + 0.5)) / n)), c);
    for (const d of [-1, 1]) for (let i = 0; i < n / 2 - 1; i++) quad(g.steel, [q(i, 0.02 * d), q(i + 1, 0.02 * d), q(n - 2 - i, 0.02 * d), q(n - 1 - i, 0.02 * d)], dir(d, 0, 0), c); }
}

/** Banners on slanted poles over the middle of the arches, on both sides: red and white by turns, as in the photographs since 2009 */
function drawFlags(g, chain) {
  const RED = [0.56, 0.030, 0.026], WHITE = [0.72, 0.72, 0.74], pole = [0.20, 0.22, 0.23], TILT = 0.62, LONG = 5.6;     // rad from upright, m
  for (const [side, from] of [[1, 28], [-1, 78]]) for (let k = 0; k < COUNT; k++) {
    const s = pier(k) + 3.9; if (s < from || s > chain.L - 6) continue;
    const st = chain.at(s), u0 = (side > 0 ? st.uR : -st.uL) + 0.03, y0 = st.y - 0.25, q = (t, ds = 0) => P(s + ds, side * (u0 + t * Math.sin(TILT)), y0 + t * Math.cos(TILT)), c = (k + (side < 0)) & 1 ? WHITE : RED;
    const n = dir(0, side * Math.cos(TILT), -Math.sin(TILT)), r = 0.035;
    for (const [a, b, o] of [[[-r, 0], [r, 0], n], [[-r, 0], [-r, 1], dir(-1, 0, 0)], [[r, 0], [r, 1], dir(1, 0, 0)], [[-r, 1], [r, 1], n.map((v) => -v)]]) {
      const p = (t, [ds, d]) => { const v = q(t, ds); return [v[0] - n[0] * 2 * r * d, v[1] - n[1] * 2 * r * d, v[2] - n[2] * 2 * r * d]; };
      quad(g.steel, [p(0, a), p(0, b), p(LONG, b), p(LONG, a)], o, pole);
    }
    // the cloth hangs from the upper part of the pole, blown a little along the bridge
    const cols = 3, rows = 2, hang = (i, j) => { const t = LONG - 0.15 - (i / cols) * 2.9, v = q(t), w = j / rows, d = 1.15 * w, f = Math.sin(i * 1.7 + j * 1.1 + k) * 0.12 * w; return [v[0] + T[0] * d * 0.8 + N[0] * f, v[1] - d * 0.75 - 0.12 * w * i, v[2] + T[1] * d * 0.8 + N[1] * f]; };
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) quad(g.steel, [hang(i, j), hang(i + 1, j), hang(i + 1, j + 1), hang(i, j + 1)], dir(0, side, 0.3), c);
  }
}

// The model of the tram's terminus: platforms, ballast and buffer stops, drains and covers, the shelter round the end of the tracks, the small roof
// before the wall of the Grand-Pont, masts, column, words on the ground (w19). Rails, slab and wires: src/world/metro. Numbers: terminus-plan.js. Node-safe.
import { Shapes, REGION, ATLAS, hex } from './kit.js';
import { on, levels, strips, TRACK, RAIL, PIT, FULL, FOOT, BUFFER, BALLAST, SHELTER, NORTH, COLUMN, MASTS, CROSSING } from './terminus-plan.js';

const KERBSTONE = hex('#a8a59d'), PAVED = hex('#a19b90'), DARK = hex('#2f3236'), STEEL = hex('#2a2f35'), PANEL = hex('#9b9a98'), JOINT = hex('#5c5c5c'), INNER = hex('#35363a'), CONCRETE = hex('#a19f97'), GRATE = hex('#4b5054'), IRON = hex('#3a3936'), WOOD = hex('#b08a5a'), SEDUM = hex('#7a4030'), WHITE = hex('#e8e8e4'), RAILS = hex('#8b8783');
const UP = [0, 1, 0], DOWN = [0, -1, 0], mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);

/** Part of a picture of the atlas on a quad: [u0, u1] x [v0, v1] of it, corners as in Shapes.pic */
function part(K, name, q, [u0, u1], [v0, v1], n) {
  const [x0, y0, x1, y1] = REGION[name], keep = K.atlas, t = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  K.atlas = (p) => { const [a, b] = t[q.indexOf(p)]; return [(x0 + 0.5 + a * (x1 - x0 - 1)) / ATLAS, 1 - (y1 - 0.5 - b * (y1 - y0 - 1)) / ATLAS]; };
  for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) K.tri('paint', q[i], q[j], q[k], [1, 1, 1], n, n === UP ? [UP, UP, UP] : null); // (even: no facets on the slopes)
  K.atlas = keep;
}

export function buildTerminus(ground) {
  const near = new Shapes(on), far = new Shapes(on), { G, rail, top } = levels(ground), p = (a, b, y) => near.p(a, b, y);
  // ---- platforms: paving in tiles of 3 m, kerb of pale concrete, white lines for the blind
  const T = 3, edge = 0.16, line = 0.34, frac = (a0, a1) => { const k = Math.floor(a0 / T + 1e-6); return [a0 / T - k, Math.min(1, a1 / T - k)]; };
  const paved = (a0, a1, b0, b1) => {   // cut where the tiles end
    const As = [a0, a1], Bs = [b0, b1]; for (const [L, s, e] of [[As, a0, a1], [Bs, b0, b1]]) { for (let v = Math.ceil(s / T + 1e-6) * T; v < e - 1e-6; v += T) L.push(v); L.sort((x, y) => x - y); }
    const h = (a, b) => { const u = (a - a0) / (a1 - a0), v = (b - b0) / (b1 - b0); return (top(a0, b0) * (1 - u) + top(a1, b0) * u) * (1 - v) + (top(a0, b1) * (1 - u) + top(a1, b1) * u) * v; };
    for (let i = 0; i + 1 < As.length; i++) for (let j = 0; j + 1 < Bs.length; j++) part(near, 'paving', [p(As[i], Bs[j], h(As[i], Bs[j])), p(As[i + 1], Bs[j], h(As[i + 1], Bs[j])), p(As[i + 1], Bs[j + 1], h(As[i + 1], Bs[j + 1])), p(As[i], Bs[j + 1], h(As[i], Bs[j + 1]))], frac(As[i], As[i + 1]), frac(Bs[j], Bs[j + 1]), UP);
  };
  for (const { a0, a1, b } of strips()) {
    const pit = a0 >= PIT.a - 1e-6;
    for (let j = 0; j + 1 < b.length; j++) {
      let [b0, b1] = [b[j], b[j + 1]]; const m = pit && b0 < 0 && j + 2 === b.length ? -1 : pit && b0 === PIT.north ? 1 : 0;
      if (m) {
        const e = m < 0 ? b1 : b0, q = (o, y = 0) => [[a0, e + m * o], [a1, e + m * o]].map(([a, c]) => p(a, c, top(a, c) + y)), [k0, k1] = q(0), [l0, l1] = q(edge), [w0, w1] = q(edge + line);
        near.quad('solid', k0, k1, l1, l0, KERBSTONE, UP); part(near, 'tactile', [l0, w0, w1, l1], [0, 1], [0, 1], UP);
        near.quad('solid', p(a0, e, G(a0, e) - 0.1), p(a1, e, G(a1, e) - 0.1), k1, k0, KERBSTONE, near.dir(0, -m));
        if (m < 0) b1 -= edge + line; else b0 += edge + line;
      }
      paved(a0, a1, b0, b1);
    }
  }
  const skirt = (a0, b0, a1, b1, n) => near.quad('solid', p(a0, b0, G(a0, b0) - 0.1), p(a1, b1, G(a1, b1) - 0.1), p(a1, b1, top(a1, b1)), p(a0, b0, top(a0, b0)), KERBSTONE, near.dir(...n));
  for (let b = FOOT.south; b < FULL.north - 0.01; b += 1.85) skirt(FOOT.east, b, FOOT.east, Math.min(FULL.north, b + 1.85), [-1, 0]);
  for (let a = FOOT.east; a < FOOT.west - 0.01; a += 1) { skirt(a, FOOT.south, a + 1, FOOT.south, [0, -1]); skirt(a, FULL.north, a + 1, FULL.north, [0, 1]); }
  for (const [b0, b1] of [[PIT.south, PIT.north]]) near.quad('solid', p(PIT.a, b0, G(PIT.a, b0) - 0.1), p(PIT.a, b1, G(PIT.a, b1) - 0.1), p(PIT.a, b1, top(PIT.a, b1)), p(PIT.a, b0, top(PIT.a, b0)), KERBSTONE, near.dir(1, 0));
  for (const [b0, b1, A] of [[FOOT.south, FULL.south, [-11, -7, 6, 20, 34, 47.5, 50]], [FULL.south, PIT.south, [-11, -7, 6, 20, 34, 47.5, 50]], [PIT.north, FULL.north, [-11, -7, 6, 20, 34, 47.5, 50]], [PIT.south, PIT.north, [-11, -7, -2.9]]])
    for (let i = 0; i + 1 < A.length; i++) far.quad('solid', far.p(A[i], b0, top(A[i], b0)), far.p(A[i + 1], b0, top(A[i + 1], b0)), far.p(A[i + 1], b1, top(A[i + 1], b1)), far.p(A[i], b1, top(A[i], b1)), PAVED, UP);

  // ---- between the platforms: concrete, the drain in pieces, cross drains, covers; ballast and rails before the buffers
  const flat = (a0, a1, b0, b1, up, colour, d = 3) => { const n = Math.max(1, Math.ceil((a1 - a0) / d)); for (let i = 0; i < n; i++) { const s = a0 + ((a1 - a0) * i) / n, e = a0 + ((a1 - a0) * (i + 1)) / n; near.quad('paint', p(s, b0, G(s, b0) + up), p(e, b0, G(e, b0) + up), p(e, b1, G(e, b1) + up), p(s, b1, G(s, b1) + up), colour, UP); } };
  flat(BALLAST.a1, 56, -0.36, 0.36, 0.062, CONCRETE, 2);
  for (let a = 4; a < 54; a += 9) flat(a, a + 5.5, -0.14, 0.14, 0.085, GRATE, 2);
  for (const m of [-1, 1]) {
    const c = m * TRACK;
    flat(3.4, 3.8, c - 0.6, c + 0.6, 0.085, IRON); flat(54.6, 54.85, c - 0.62, c + 0.62, 0.085, IRON);
    const n = 12, y = G(51.4, c) + 0.088, P = Array.from({ length: n }, (_, i) => p(49.2 + 0.36 * Math.cos((2 * Math.PI * i) / n), c + 0.36 * Math.sin((2 * Math.PI * i) / n), y));
    for (let i = 1; i + 1 < n; i++) near.tri('paint', P[0], P[i], P[i + 1], IRON, UP);
    for (const r of [-0.7175, 0.7175]) for (let a = BALLAST.a0 + 0.05; a < BALLAST.a1; a += 1.25) near.wedge(a, Math.min(a + 1.25, BALLAST.a1), c + r - 0.035, c + r + 0.035, [G(a, c) + 0.05, G(a, c) + 0.19], [G(a + 1.25, c) + 0.05, G(a + 1.25, c) + (a + 1.25 > BALLAST.a1 ? 0.08 : 0.19)], RAILS, 'bsS');
    // buffer: two cheeks rising to the tram on the rails, beams between, a post with the red disc
    const { a0, a1, half, h } = BUFFER, y0 = G(0, c) + 0.19;
    for (const s of [-1, 1]) { near.wedge(a0, a1, c + s * half - 0.07, c + s * half + 0.07, [y0, y0 + 0.34], [y0, y0 + h], STEEL); near.block(a1 - 0.1, a1 + 0.02, c + s * half - 0.12, c + s * half + 0.12, y0, y0 + h + 0.03, STEEL); }
    for (const [a, y1, y2] of [[a0 + 0.2, 0.12, 0.3], [a0 + 1.5, 0.3, 0.46], [a1 - 0.1, h - 0.24, h]]) near.block(a - 0.09, a + 0.09, c - half, c + half, y0 + y1, y0 + y2, STEEL);
    near.block(a1 - 0.14, a1 - 0.06, c - 0.08, c + 0.08, y0 + h - 0.1, y0 + h + 0.3, WHITE);
    const d = 0.24, q = (b, y1, a) => p(a, c + b, y0 + h + 0.45 + y1);
    near.pic('stop', q(-d, -d, a1 - 0.17), q(d, -d, a1 - 0.17), q(d, d, a1 - 0.17), q(-d, d, a1 - 0.17), near.dir(-1, 0)); near.pic('stop', q(d, -d, a1 - 0.03), q(-d, -d, a1 - 0.03), q(-d, d, a1 - 0.03), q(d, d, a1 - 0.03), near.dir(1, 0));
    far.wedge(a0, a1, c - half, c + half, [y0, y0 + 0.34], [y0, y0 + h], STEEL, 'b');
  }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const { a0, a1, half: w } = BALLAST, A = [a0 + ((a1 - a0) * i) / 2, a0 + ((a1 - a0) * (i + 1)) / 2], B = [-w + w * j, w * j], q = (a, b) => p(a, b, G(a, b) + 0.12); near.pic('ballast', q(A[0], B[0]), q(A[1], B[0]), q(A[1], B[1]), q(A[0], B[1]), UP); }

  // ---- the roofs: dark edge, red stonecrop in it, perforated ceiling
  const roof = ({ roof: Q, top: h, thick }, at0, outer) => {
    const y1 = rail(at0) + h - RAIL, y0 = y1 - thick;
    for (const q of Q) {
      const L = (i, j) => Math.hypot(q[i][0] - q[j][0], q[i][1] - q[j][1]), spread = (k, name, y, n, size) => {
        const nu = Math.max(1, Math.round(Math.max(L(0, 1), L(3, 2)) / size)), nv = Math.max(1, Math.round(Math.max(L(1, 2), L(0, 3)) / size)), at = (u, v) => p(...mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v), y);
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)]; if (name) k.pic(name, ...c, n); else k.quad('solid', ...c, SEDUM, n); }
      };
      spread(near, 'sedum', y1 - 0.05, UP, 3); spread(near, 'gold', y0, DOWN, 1.4); spread(far, null, y1, UP, 99);
    }
    for (let i = 0; i < outer.length; i++) {
      const c = outer[i], e = outer[(i + 1) % outer.length], l = Math.hypot(e[0] - c[0], e[1] - c[1]), n = [(e[1] - c[1]) / l, -(e[0] - c[0]) / l], inA = outer.reduce((s, v) => s + v[0], 0) / outer.length;
      void inA;
      for (const k of [near, far]) k.quad('solid', k.p(...c, y0), k.p(...e, y0), k.p(...e, y1), k.p(...c, y1), DARK, k.dir(...n));
      const ci = [c[0] - n[0] * 0.12, c[1] - n[1] * 0.12], ei = [e[0] - n[0] * 0.12, e[1] - n[1] * 0.12]; near.quad('solid', p(...c, y1), p(...e, y1), p(...ei, y1), p(...ci, y1), DARK, UP);
    }
    return y0;
  };
  // corners so that the outside lies to the right of the way round
  const [E, A] = SHELTER.roof, soffit = roof(SHELTER, 0, [E[0], A[3], A[2], E[3], E[2], E[1]]), [N1, N0] = NORTH.roof, low = roof(NORTH, 18, [N0[0], N1[0], N1[1], N1[2], N1[3], N0[3]].map((v, i, L) => L[i]));
  const S = SHELTER.wall, W = NORTH.wall, floor = (a, b) => top(a, b) ?? G(a, b);
  for (const k of [near, far]) { k.block(S.a0, S.a1 - 0.06, S.b0, S.b1, floor(S.a0, 0) - 0.3, soffit, PANEL, { skip: 'btS' }); k.block(S.a1 - 0.06, S.a1, S.b0, S.b1, floor(S.a0, 0) - 0.4, soffit, INNER, { skip: 'bts' }); k.block(W.a0, W.a1, W.b0, W.b1, floor(18, 7) - 0.6, low, PANEL, { skip: 'btU' }); }
  for (let b = S.b0 + 1.2; b < S.b1 - 0.3; b += 1.2) near.block(S.a0 - 0.006, S.a0, b - 0.012, b + 0.012, floor(S.a0, b), soffit, JOINT, { skip: 'btS' });
  for (let a = W.a0 + 1.9; a < W.a1 - 0.3; a += 1.9) near.block(a - 0.012, a + 0.012, W.b0 - 0.006, W.b0, floor(a, W.b0), low, JOINT, { skip: 'btU' });
  // pictures: [name, middle, width, foot over the platform, height]; the wall to the east, that of the northern platform
  for (const [name, b, w, y, h] of [['ticket', -2.3, 0.75, 0.25, 1.75], ['screen', -1.1, 0.95, 1.2, 0.55], ['map', 1.2, 1.35, 0.75, 1.35]]) { const f = floor(S.a0, b) + y, q = (d, v) => p(S.a0 - 0.02, b + d * w / 2, f + v); near.pic(name, q(-1, 0), q(1, 0), q(1, h), q(-1, h), near.dir(-1, 0)); }
  for (const [name, a, w, y, h] of [['map', 20.2, 1.4, 0.75, 1.4], ['screen', 17.4, 1.0, 1.25, 0.6], ['ticket', 15.6, 0.75, 0.25, 1.75], ['map', 11.6, 1.4, 0.75, 1.4]]) { const f = floor(a, W.b0) + y, q = (d, v) => p(a + d * w / 2, W.b0 - 0.02, f + v); near.pic(name, q(1, 0), q(-1, 0), q(-1, h), q(1, h), near.dir(0, -1)); }
  for (const [a, b, y] of [[14, 5.8, low], [25, 5.8, low], [3.5, -4.2, soffit]]) for (const m of [-1, 1]) { const q = (d, v) => p(a + m * 0.03, b - m * d * 0.8, y - 0.32 + v); near.pic('name', q(-1, 0), q(1, 0), q(1, 0.2), q(-1, 0.2), near.dir(m, 0)); if (m > 0) near.block(a - 0.028, a + 0.028, b - 0.82, b + 0.82, y - 0.33, y, DARK); }
  for (const [a, b] of SHELTER.posts) near.tube(p(a, b, floor(a, b) - 0.1), p(a, b, soffit), 0.06, DARK, 8);
  { const { a0, a1, b0, b1 } = SHELTER.bench; for (let a = a0; a < a1 - 0.1; a += 1.6) { const y = floor(a, b1), e = a + 1.56; for (const o of [0.12, 1.4]) near.block(a + o, a + o + 0.05, b0, b1, y - 0.05, y + 0.42, DARK, { skip: 'b' }); for (const o of [0.02, 0.2, 0.38]) near.block(a, e, b0 + o, b0 + o + 0.14, y + 0.42, y + 0.46, WOOD); for (const o of [0.58, 0.75]) near.block(a, e, b0 - 0.05, b0 - 0.01, y + o, y + o + 0.12, WOOD); near.block(a + 0.7, a + 0.75, b0 - 0.05, b0, y + 0.4, y + 0.85, DARK); } }

  // ---- column with the T, masts
  { const { a, b, w, d, h } = COLUMN, y = floor(a, b); for (const k of [near, far]) k.block(a - d / 2, a + d / 2, b - w / 2, b + w / 2, y - 0.1, y + h, WHITE, { skip: 'b' }); for (const m of [-1, 1]) { const q = (e, v) => p(a + m * (d / 2 + 0.006), b - m * e * w / 2, y + v); near.pic('tee', q(-1, 0.02), q(1, 0.02), q(1, h - 0.02), q(-1, h - 0.02), near.dir(m, 0)); } }
  for (const [a, b] of MASTS) { const y = floor(a, b), h = rail(a) + 7.4; near.tube(p(a, b, y - 0.1), p(a, b, h), 0.13, DARK, 10, 0.1); near.tube(p(a, b, y - 0.05), p(a, b, y + 0.05), 0.24, DARK, 10); far.tube(far.p(a, b, y), far.p(a, b, h), 0.12, DARK, 4); }

  // ---- the crossing west of the platforms: words for those who walk over it, white pieces across the tracks
  for (const m of [-1, 1]) {
    const { a0, a1, b, w } = CROSSING, q = (a, c) => p(a, m * c, G(a, m * c) + 0.085), [l, r] = m > 0 ? [a0, a1] : [a1, a0];
    // read from the outside, looking at the tracks
    near.pic('words', q(l, b + w), q(r, b + w), q(r, b), q(l, b), UP);
    for (let c = 0.45; c < 2.9; c += 0.86) for (const a of [a0 - 0.35, a1 + 0.05]) flat(a, a + 0.3, Math.min(m * c, m * (c + 0.5)), Math.max(m * c, m * (c + 0.5)), 0.088, WHITE);
  }
  return { near, far };
}

/** What a rider meets there: { decks, polygons, circles } (colliders.js) */
export function terminusSolids(ground) {
  const { G, rail, top } = levels(ground), decks = [], polygons = [], circles = [];
  const ring = (a0, a1, b0, b1) => [on(a0, b0), on(a1, b0), on(a1, b1), on(a0, b1)];
  for (const { a0, a1, b } of strips()) decks.push({ points: b.map((v) => { const a = (a0 + a1) / 2, [x, z] = on(a, v); return { x, z, y: (top(a0, v) + top(a1, v)) / 2 }; }), width: a1 - a0 });
  const S = SHELTER.wall, W = NORTH.wall, B = SHELTER.bench, C = COLUMN, box = (id, r, y0, y1, kind = 'wall') => polygons.push({ id: `europe:${id}`, ring: ring(...r), y0, y1, kind });
  box('shelter', [S.a0, S.a1, S.b0, S.b1], rail(S.a0) - 0.6, rail(S.a0) + SHELTER.top); box('north', [W.a0, W.a1, W.b0, W.b1], rail(18) - 1, rail(18) + NORTH.top - 0.4);
  box('bench', [B.a0, B.a1, B.b0 - 0.05, B.b1], rail(4) - 0.4, rail(4) + 1.1, 'prop'); box('column', [C.a - C.d / 2, C.a + C.d / 2, C.b - C.w / 2, C.b + C.w / 2], rail(C.a) - 0.4, rail(C.a) + C.h, 'prop');
  for (const m of [-1, 1]) box('buffer', [BUFFER.a0, BUFFER.a1, m * TRACK - BUFFER.half - 0.1, m * TRACK + BUFFER.half + 0.1], G(0, m * TRACK) - 0.3, G(0, m * TRACK) + 1.2);
  for (const [a, b, r, h, id] of [...SHELTER.posts.map((q) => [...q, 0.08, 2.9, 'post']), ...MASTS.map(([p, q]) => [p, q, 0.15, 7.4, 'mast'])]) { const [x, z] = on(a, b); circles.push({ id: `europe:${id}`, x, z, r, y0: rail(a) - 0.5, y1: rail(a) + h }); }
  return { decks, polygons, circles };
}

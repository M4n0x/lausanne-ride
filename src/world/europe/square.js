// The model of the square round the terminus: paving, beds, fences, shrubs, benches (w19). Numbers: square-plan.js. Node-safe.
import { Shapes, REGION, ATLAS, hex } from './kit.js';
import { on, off, levels } from './terminus-plan.js';
import { PAVED, BEDS, FENCE, BENCHES, BIN, LAMP, COVERS, drape, world } from './square-plan.js';

const STONE = hex('#a19b90'), SOIL = [0.36, 0.25, 0.17], EARTH = hex('#4a3a2c'), WOOD = hex('#b08a5a'), DARK = hex('#2f3236'), IRON = hex('#3a3936'), BARK = hex('#6f6456'), GREY = hex('#6f7477'), UP = [0, 1, 0], EVEN = [UP, UP, UP], T = 3;   // EVEN: small bumps of the ground do not show as facets in a low sun

export function buildSquare(ground, hf) {
  const near = new Shapes(on), far = new Shapes(on), { top } = levels(ground), p = (a, b, y) => near.p(a, b, y), y0 = (a, b) => top(a, b) ?? ground(...on(a, b));
  /** a picture laid over a convex piece in tiles of T m, each tile cut at the edges of the piece */
  const lay = (name, piece, colour, plain, up) => {
    const [X0, Y0, X1, Y1] = REGION[name], A = piece.map((q) => q[0]), B = piece.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...A) / T); i * T < Math.max(...A); i++) for (let j = Math.floor(Math.min(...B) / T); j * T < Math.max(...B); j++) {
      let P = piece; for (const [k, s, v] of [[0, 1, i * T], [0, -1, (i + 1) * T], [1, 1, j * T], [1, -1, (j + 1) * T]]) { const Q = []; P.forEach((c, n) => { const e = P[(n + 1) % P.length], u = s * (c[k] - v), w = s * (e[k] - v); if (u >= 0) Q.push(c); if (u * w < 0) Q.push(c.map((x, m) => x + ((e[m] - x) * u) / (u - w))); }); P = Q; }
      if (P.length < 3) continue;
      near.atlas = ([x, , z]) => { const [a, b] = off(x, z), u = Math.max(0, Math.min(1, a / T - i)), v = Math.max(0, Math.min(1, b / T - j)); return [(X0 + 0.5 + u * (X1 - X0 - 1)) / ATLAS, 1 - (Y1 - 0.5 - v * (Y1 - Y0 - 1)) / ATLAS]; };
      for (const F of drape(hf, world(P))) { const q = F.map(([x, z, y]) => [x, y + up, z]); for (let n = 1; n + 1 < q.length; n++) near.tri('paint', q[0], q[n], q[n + 1], colour, UP, EVEN); }
    }
    near.atlas = new Shapes(on).atlas;
    for (const F of drape(hf, world(piece))) { const q = F.map(([x, z, y]) => [x, y + up, z]); for (let n = 1; n + 1 < q.length; n++) far.tri('paint', q[0], q[n], q[n + 1], plain, UP, EVEN); }
  };
  for (const piece of PAVED) lay('paving', piece, [1, 1, 1], STONE, 0.004);
  for (const { soil } of BEDS) lay('ballast', soil, SOIL, EARTH, 0.012);
  for (const [a, b] of COVERS) { const n = 10, r = 0.33, P = Array.from({ length: n }, (_, i) => { const u = a + r * Math.cos((2 * Math.PI * i) / n), v = b + r * Math.sin((2 * Math.PI * i) / n); return p(u, v, ground(...on(u, v)) + 0.01); }); for (let i = 1; i + 1 < n; i++) near.tri('paint', P[0], P[i], P[i + 1], IRON, UP, EVEN); }

  for (const { fence, shrubs, trees } of BEDS) {
    for (let i = 0; i + 1 < fence.length; i++) {
      const [a0, b0] = fence[i], [a1, b1] = fence[i + 1], n = Math.max(1, Math.round(Math.hypot(a1 - a0, b1 - b0) / 1.5)), at = (t) => [a0 + (a1 - a0) * t, b0 + (b1 - b0) * t], N = near.dir(b1 - b0, a0 - a1);
      for (let k = 0; k < n; k++) { const c = at(k / n), e = at((k + 1) / n), yc = y0(...c), ye = y0(...e); near.pic('stakes', p(...c, yc - 0.05), p(...e, ye - 0.05), p(...e, ye + FENCE), p(...c, yc + FENCE), N); near.tube(p(...c, yc - 0.1), p(...c, yc + FENCE - 0.1), 0.035, WOOD, 5); }
      far.quad('solid', p(a0, b0, y0(a0, b0)), p(a1, b1, y0(a1, b1)), p(a1, b1, y0(a1, b1) + FENCE * 0.9), p(a0, b0, y0(a0, b0) + FENCE * 0.9), WOOD, N);
    }
    const leaves = (name, a, b, y, w, h, n) => { for (let k = 0; k < n; k++) { const t = (Math.PI * (k + ((a * 7.3) % 1))) / n, c = (Math.cos(t) * w) / 2, s = (Math.sin(t) * w) / 2; near.pic(name, p(a - c, b - s, y), p(a + c, b + s, y), p(a + c, b + s, y + h), p(a - c, b - s, y + h), UP); } };
    for (const [a, b, h, brown] of shrubs) leaves(brown ? 'brown' : 'leaf', a, b, ground(...on(a, b)) - 0.05, h * 0.8, h, 3);
    for (const [a, b, h] of trees) {
      const y = ground(...on(a, b)); near.tube(p(a, b, y - 0.1), p(a, b, y + h), 0.04, BARK, 5, 0.012); near.tube(p(a + 0.35, b, y - 0.1), p(a + 0.12, b, y + 1.7), 0.03, WOOD, 4);
      for (const [f, w] of [[0.34, 0.9], [0.55, 1.05], [0.74, 0.75]]) leaves('brown', a, b, y + h * f, w, h * 0.32, 3);
    }
  }
  for (const [a0, a1, b, m] of BENCHES) { const y = y0((a0 + a1) / 2, b); for (const o of [0.12, a1 - a0 - 0.17]) { near.block(a0 + o, a0 + o + 0.05, b, b + 0.5 * m, y - 0.1, y + 0.42, DARK, { skip: 'b' }); near.block(a0 + o, a0 + o + 0.05, b - 0.05, b, y, y + 0.86, DARK, { skip: 'b' }); } for (const o of [0.02, 0.18, 0.34]) near.block(a0, a1, b + o, b + o + 0.13, y + 0.42, y + 0.46, WOOD); for (const o of [0.56, 0.73]) near.block(a0, a1, b, b + 0.03, y + o, y + o + 0.13, WOOD); }
  { const [a, b] = BIN, y = y0(a, b); near.tube(p(a, b, y - 0.05), p(a, b, y + 0.95), 0.2, DARK, 10); near.tube(p(a, b, y + 0.95), p(a, b, y + 1), 0.22, GREY, 10, 0.02); }
  { const [a, b] = LAMP, y = ground(...on(a, b)); near.tube(p(a, b, y - 0.1), p(a, b, y + 6), 0.075, DARK, 8, 0.05); near.block(a - 0.14, a + 0.14, b - 0.1, b + 0.55, y + 5.94, y + 6.06, DARK); far.tube(p(a, b, y), p(a, b, y + 6), 0.07, DARK, 3); }
  return { near, far };
}

export function squareSolids(ground) {
  const walls = [], circles = [], { top } = levels(ground), y0 = (a, b) => top(a, b) ?? ground(...on(a, b));
  for (const { fence, trees } of BEDS) {
    for (let i = 0; i + 1 < fence.length; i++) { const [a, b] = [fence[i], fence[i + 1]], ys = [y0(...a), y0(...b)]; walls.push({ a: on(...a), b: on(...b), y0: Math.min(...ys) - 0.4, y1: Math.max(...ys) + FENCE }); }
    for (const [a, b, h] of trees) circles.push({ at: on(a, b), r: 0.08, y0: ground(...on(a, b)) - 0.3, h });
  }
  for (const [a0, a1, b, m] of BENCHES) walls.push({ a: on(a0, b + 0.25 * m), b: on(a1, b + 0.25 * m), y0: y0(a0, b) - 0.3, y1: y0(a0, b) + 0.8 });
  for (const [[a, b], r, h] of [[BIN, 0.22, 1], [LAMP, 0.1, 6]]) circles.push({ at: on(a, b), r, y0: y0(a, b) - 0.3, h });
  return { walls, circles };
}

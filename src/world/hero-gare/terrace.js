// Wall, parapet, iron fence and low edge of the terrace on the avenue (terrace-plan.js, w30). Near: every stone of the wall with its own bulge, posts of slim bars; far: flat strips, whole posts. The bars of the fence are drawn by the shader in both.
// Node-safe.
import { rgb, hash } from './geom.js';
import { makeFace, rect, fbox, polyDir } from './facade.js';
import { mould } from './fronts.js';
import { AC, PLAIN, member } from './annex-kit.js';
import { TERRACE, FENCE, EDGE } from './terrace-plan.js';

const TC = { stone: rgb('#97968f'), joint: rgb('#3f3d39'), roll: rgb('#636260'), slab: rgb('#565654'), parapet: rgb('#5d5d5b'), edge: rgb('#72716c') };
/** The front of the building on the avenue: s along it, d = e out from its gutter. */
const F = makeFace(-34.5, 1.03, 0.9478, -0.3189, -0.3189, -0.9478), { from: S0, to: S1, face, roll, slab, parapet, floor, courses } = TERRACE;
const groundAt = (env, s, e = face + 0.3) => { const p = F.P(s, 0, e); return env.ground(p[0], p[2]); };

/** One stone between two joints, `left` and `right` = [s at its foot, s at its head]: a rim of 2 cm comes out of the joint, inside it the face is uneven and stained. q: its number. */
function stone({ B }, q, left, right, y0, y1, back) {
  const w = right[0] - left[0], h = y1 - y0, r = 0.02, out = 0.024 + 0.016 * hash(q, 5), belly = 0.014 + 0.036 * hash(q, 6), tone = 0.74 + 0.44 * hash(q, 11), warm = 0.05 * (hash(q, 13) - 0.5);
  const X = [0, r / w, 0.3 + 0.1 * hash(q, 15), 0.62 + 0.1 * hash(q, 16), 1 - r / w, 1], Y = [0, r / h, 0.36 + 0.24 * hash(q, 17), 1 - r / h, 1], m = X.length - 1, n = Y.length - 1, at = (i, j) => {
    const x = X[i], y = Y[j], rim = !i || !j || i === m || j === n, k = hash(i, j, q), l = left[0] + (left[1] - left[0]) * y, e = right[0] + (right[1] - right[0]) * y, inside = Math.min(x, 1 - x) * 3 * Math.min(1, 3 * Math.min(y, 1 - y));
    return [l + (e - l) * x + (rim ? 0 : 0.016 * (k - 0.5)), y0 + h * y + (rim ? 0 : 0.016 * (hash(j, i, q) - 0.5)), rim ? 0.003 : out + belly * Math.min(1, inside) * (0.4 + 0.9 * k)];
  };
  const G = Y.map((_, j) => X.map((_, i) => at(i, j))), up = Math.sign(F.t[0] * F.n[1] - F.t[1] * F.n[0]) || 1; B.use('stone'); B.jt = 9; B.p.grow((m + 1) * (n + 1), m * n * 6); const P = B.p, base = P.n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
    const [s, y, d] = G[j][i], [a, b] = [G[j][Math.max(0, i - 1)], G[j][Math.min(m, i + 1)]], [c, e] = [G[Math.max(0, j - 1)][i], G[Math.min(n, j + 1)][i]], dx = (b[2] - a[2]) / (b[0] - a[0]), dy = (e[2] - c[2]) / (e[1] - c[1]), l = Math.hypot(1, dx, dy), rim = !i || !j || i === m || j === n;
    const wet = hash(Math.round(s * 2.6), 77) < 0.3 ? 1 - 0.3 * Math.max(0, 1 - (roll[0] - y) / 1.1) : 1, k = rim ? 0.42 : tone * wet * (0.8 + 0.42 * hash(i + 31, j + 7, q));                                     // (water runs down from the coping here and there)
    B.v(F.P(s, y, back + d), [(F.N[0] - F.t[0] * dx) / l, -dy / l, (F.N[2] - F.t[1] * dx) / l], [TC.stone[0] * k * (1 + warm), TC.stone[1] * k, TC.stone[2] * k * (1 - warm)], [s, y]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = base + j * (m + 1) + i, b = a + 1, c = b + m + 1, e = a + m + 1; for (const x of up > 0 ? [a, b, c, a, c, e] : [a, e, c, a, c, b]) P.idx[P.ni++] = x; } B.jt = 0;
}
/** Rough stones in courses, 0.3 to 0.75 m long, no joint quite upright; dark joints between them. */
function stones(ctx) {
  const { B, near, env } = ctx, foot = groundAt(env, S0) - 0.45, back = face - 0.055; B.use('stone'); B.jt = 0;
  rect(B, F, S0, S1, foot, roll[0], near ? back : face, near ? TC.joint : TC.stone.map((x) => x * 0.86)); for (const [s, f] of [[S0, 'l'], [S1, 'r']]) fbox(B, F, s, s, foot, roll[0], parapet[0], near ? back : face, TC.stone, f);
  if (!near) return;
  let id = 0; const gap = 0.007;
  for (let j = 0; j < courses.length; j++) {
    const y1 = courses[j], y0 = Math.max(foot, courses[j + 1] ?? foot); let cut = [S0, S0];
    while (cut[0] < S1 - 0.01) {
      const q = ++id, w = (j ? 0.34 : 0.3) + 0.42 * hash(q, 3), last = S1 - cut[0] - w < 0.36, s = last ? S1 : (cut[0] + cut[1]) / 2 + w, lean = last ? 0 : 0.05 * (hash(q, 7) - 0.5), next = [s - lean, s + lean];
      if (y1 > groundAt(env, s - w / 2) - 0.04) stone(ctx, q, cut.map((x) => x + gap), next.map((x) => x - gap), y0 + gap + 0.012 * hash(q, 9), y1 - gap - 0.012 * hash(q, 10), back); cut = next;
    }
  }
}

/** Roll, slab and parapet over the stones, with their ends. */
function coping(ctx) {
  const { B, near } = ctx, [y0, y1, out] = roll, [s0, s1, e, top] = slab, [inner, outer, up] = parapet;
  mould(ctx, F, S0, S1, near ? [[face - 0.055, y0 - 0.02], [out - 0.02, y0 + 0.005], [out, y0 + 0.035], [out, y1 - 0.045], [out - 0.025, y1 - 0.01], [face - 0.03, y1]] : [[face, y0], [out, y0 + 0.03], [out, y1 - 0.03], [face - 0.03, y1]], TC.roll, { ends: false });
  mould(ctx, F, S0, S1, [[face - 0.03, y1], [face - 0.03, s0], [e, s0], [e, s1], [outer, top]], TC.slab, { ends: false }); mould(ctx, F, S0, S1, [[outer, top], [outer, up], [inner, up], [inner, floor - 0.12]], TC.parapet, { ends: false });
  B.use('stone'); B.jt = 0;
  for (const [s, q] of [[S0, -1], [S1, 1]]) {
    const end = (pts, col) => polyDir(B, pts.map(([d, y]) => F.P(s, y, d)), col, [F.t[0] * q, 0, F.t[1] * q]);
    end([[inner, y0], [out, y0], [out, y1], [inner, y1]], TC.roll); end([[inner, y1], [face - 0.03, y1], [face - 0.03, s0], [inner, s0]], TC.slab); end([[outer, s0], [e, s0], [e, s1], [outer, top]], TC.slab); end([[inner, s0], [outer, s0], [outer, up], [inner, up]], TC.parapet);
  }
}

/** A post: slim bars side by side in front and behind, a frame round their heads, a block at their feet, a scroll on each side over the rail; two straps hold it on the outer face of the parapet. */
function post(ctx, s) {
  const { B, near } = ctx, { e, post: [w, d, top], rail } = FENCE, foot = parapet[2], bar = (a, b, y0, y1, p, q, f) => member(B, F, a, b, y0, y1, p, q, AC.iron, f);
  if (!near) return bar(s - w, s + w, foot, top, e - d, e + d, 'fblru');
  const n = 5, t = 0.024, step = (2 * w - t) / (n - 1); for (let k = 0; k < n; k++) for (const p of [e - d, e + d - t]) bar(s - w + k * step, s - w + k * step + t, foot + 0.24, top - 0.07, p, p + t, 'fblr');
  for (const p of [e - 0.012]) for (const a of [s - w, s + w - t]) bar(a, a + t, foot + 0.24, top - 0.07, p, p + t, 'fblr');
  bar(s - w - 0.012, s + w + 0.012, top - 0.07, top, e - d - 0.012, e + d + 0.012, 'fblrud'); bar(s - w - 0.012, s + w + 0.012, foot + 0.1, foot + 0.24, e - d - 0.012, e + d + 0.012, 'fblrud');
  for (const a of [-w, w - 0.03]) bar(s + a, s + a + 0.03, foot, foot + 0.1, e - 0.015, e + 0.015, 'fblr');
  for (const q of [-1, 1]) {
    // (the scroll: along the rail out of the post, a curl, up to the head)
    const L = [[0.0, rail + 0.03], [0.13, rail + 0.03], [0.175, rail + 0.06], [0.165, rail + 0.1], [0.12, rail + 0.11], [0.06, rail + 0.16], [0.025, rail + 0.22], [0.0, top - 0.035]]; B.use('metal'); B.jt = PLAIN;
    for (let k = 0; k + 1 < L.length; k++) B.beam(F.P(s + q * (w + L[k][0]), L[k][1], e), F.P(s + q * (w + L[k + 1][0]), L[k + 1][1], e), 0.05, 0.02, AC.iron, [F.N[0], 0, F.N[2]], true); B.jt = 0;
    const x = s + q * 0.16; bar(x - 0.016, x + 0.016, parapet[2] - 0.25, parapet[2] + 0.02, parapet[1] + 0.001, parapet[1] + 0.014, 'flrud'); bar(x - 0.016, x + 0.016, parapet[2] + 0.004, parapet[2] + 0.02, e, parapet[1] + 0.001, 'lru');
  }
}

/** The fence on the parapet: posts, two rails, between them square bars on one sheet (materials.js barsShader: one in the middle of every unit of uv.x), here and there one that goes down to the stone. */
function fence(ctx) {
  const { B, near } = ctx, { posts, e, rail, low, bar, step, post: [w] } = FENCE, P = [...posts].reverse(), h = bar / 2, m = (a, b, y0, y1, t, f) => member(B, F, a, b, y0, y1, e - t, e + t, AC.iron, f); for (const s of P) post(ctx, s);
  [S0 - w, ...P].forEach((a, i, A) => {
    if (i + 1 >= A.length) return; const p = a + w, q = A[i + 1] - w; m(p, q, rail - 0.036, rail, 0.02, 'fbud'); m(p, q, low - 0.016, low, 0.014, 'fbud');
    const n = Math.round((q - p) / step), k = (q - p) / n, y0 = low - 0.01, y1 = rail - 0.03, at = (s, y) => F.P(s, y, e), a0 = p + k / 2, a1 = q - k / 2; B.use('sign'); B.jt = 1 + bar / k; polyDir(B, [at(a0, y0), at(a1, y0), at(a1, y1), at(a0, y1)], AC.iron, F.N, [[0, bar / k], [n - 1, bar / k], [n - 1, bar / k], [0, bar / k]]); B.jt = 0;
    if (near) for (const j of [Math.round(n / 3), Math.round((2 * n) / 3)]) m(p + j * k - h, p + j * k + h, parapet[2], low - 0.016, h, 'fblr');
  });
}

/** The low edge past the wall: a ledge, a second step up to the terrace, until the pavement has come up to it. */
function edge(ctx) {
  const { ledge: [d0, y0], step: [d1, y1], to } = EDGE; mould(ctx, F, S1, to, [[d0, y0 - 0.95], [d0, y0], [d1, y0], [d1, y1], [d1 - 0.3, y1], [d1 - 0.3, y1 - 0.3]], TC.edge, { ends: false });
  const { B } = ctx, end = (pts) => polyDir(B, pts.map(([d, y]) => F.P(to, y, d)), TC.edge, [F.t[0], 0, F.t[1]]); B.use('stone'); end([[d1, y0 - 0.95], [d0, y0 - 0.95], [d0, y0], [d1, y0]]); end([[d1 - 0.3, y0 - 0.95], [d1, y0 - 0.95], [d1, y1], [d1 - 0.3, y1]]);
}

/** Build steps, in any order. env: { ground(u, v) → height of the terrain }. lod: 'near' | 'far'. */
export function terraceTasks(B, D, env, lod = 'near') { const ctx = { B, D, env, near: lod === 'near' }; return [stones, coping, fence, edge].map((f) => () => f(ctx)); }

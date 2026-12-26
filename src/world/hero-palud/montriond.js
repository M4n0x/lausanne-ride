// Dôme de la Colline de Montriond (w19, report 112): the open-air stage on the hill, a half dome of concrete, painted inside, on a low stage with steps at both sides. Owner: hero-palud.
// Shell, lip, stage, ground: 2025 laser survey (the survey of buildings has a tent of planks there). Concrete, painting, steps, block in the middle, railings: a free photo of May 2020 and the aerial photo of 2023.
// The painting changes from year to year: sky, sun and clouds above and two rows of big letters as on the photo, but with words of our own. Year and architect: found nowhere.
// Frame: u to the right seen from the stage's back to the lawn … drawn as seen from the lawn: u to the east, y up, c outward to the lawn (south-south-west).
import { box, planeFan, makeFrame, mix, rgb, GLYPHS } from './geom.js';
import { railing } from './kit.js';

export const DM = {
  at: [-750.4, -44.85], t: [0.9548, 0.2972], ground: 447.45, stage: 448.05, mid: -1.0,       // u of the axis
  a: 5.62, h: 5.2, b: 4.8, back: -1.1, lip: [0.35, 2.3], rise: 0.45, thick: 0.17, front: 1.0, block: [-3.86, 2.0], podium: [-2.1, -0.1], half: 5.8,
};
export const dmFrame = () => makeFrame(DM.at, DM.t, [-DM.t[1], DM.t[0]]);
const K = { shell: rgb('#8f8c80'), lip: rgb('#a5a094'), stage: rgb('#b9b5aa'), step: rgb('#9c998f'), steel: rgb('#b4b8b8'), sky: rgb('#2f6ea0'), pale: rgb('#7fb0cc'), wall: rgb('#77757a'), blue: rgb('#3b6f9e'), sun: rgb('#e2b437'), sunny: rgb('#c98f2c'), cloud: rgb('#d5d8d8'), ink: rgb('#17171b'), orange: rgb('#e08d3c'), red: rgb('#c23b46'), mauve: rgb('#9d8fb4'), aqua: rgb('#5fa3c0'), mint: rgb('#7fb79b') };
const E = 0.82, pw = (v) => Math.sign(v) * Math.abs(v) ** E;

/** Point of the shell: `e` 0 floor … 1 top along the arch, `p` 0 right edge … 1 left edge over the back; `t` thickness taken off. */
const dome = (e, p, t) => { const A = (e * Math.PI) / 2, B = p * Math.PI, C = pw(Math.cos(A)); return [DM.mid + (DM.a - t) * C * Math.cos(B), DM.stage - 0.25 + (DM.h + 0.25 - t) * pw(Math.sin(A)), DM.back - (DM.b - t) * C * Math.sin(B)]; };
/** Point of the part before it: the arch of the mouth drawn out to the lip, which leans forward and rises. s 0 … 1 along the arch, f 0 back … 1 lip. */
const mouth = (s, f, t) => { const A = s * Math.PI, y = pw(Math.sin(A)), c1 = DM.lip[0] + (DM.lip[1] - DM.lip[0]) * y; return [DM.mid + (DM.a - t) * Math.sign(Math.cos(A)) * Math.abs(Math.cos(A)) ** E, DM.stage - 0.25 + (DM.h + 0.25 - t) * y + DM.rise * f * f * y, DM.back + (c1 - DM.back) * f]; };
/** Depth of the painted face at (u, y), or null beside it. */
export function face(u, y) { const S = Math.min(1, Math.max(0, (y - DM.stage + 0.25) / (DM.h + 0.25 - DM.thick))) ** (1 / E), C = Math.sqrt(1 - S * S) ** E, r = (u - DM.mid) / ((DM.a - DM.thick) * C || 1e-6); return Math.abs(r) > 0.985 ? null : DM.back - (DM.b - DM.thick) * C * Math.sqrt(1 - r * r); }

export function buildMontriond(B, { lod = 'near' } = {}) {
  const near = lod !== 'far', F = dmFrame(), [ne, np, ns] = near ? [9, 26, 26] : [4, 8, 8], G = DM.ground - 0.3; B.F = F; B.pat = -1;
  const quad = (p, q, r, s, col, want) => B.oquad(F(...p), F(...q), F(...r), F(...s), col, want), away = ([u, y, c]) => F.dir(u - DM.mid, y - DM.stage, c - DM.back);
  const sky = (y) => (y < DM.stage + 2.9 ? K.wall : mix(K.pale, K.sky, Math.min(1, (y - DM.stage - 2.9) / 2.2)));
  for (const [t, out] of [[0, 1], [DM.thick, -1]]) {
    const col = (p) => (out > 0 ? K.shell : sky(p[1])), w = (p) => away(p).map((v) => v * out); B.use(out > 0 ? 'stone' : 'paint');
    for (let i = 0; i < ne; i++) for (let j = 0; j < np; j++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => dome(a / ne, b / np, t)); quad(...q, col([0, (q[0][1] + q[2][1]) / 2]), w(q[0])); }
    const nf = near ? 3 : 1; for (let i = 0; i < ns; i++) for (let j = 0; j < nf; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => mouth(a / ns, b / nf, t)), m = [q[0], q[2]].map((p) => p[1]); quad(...q, col([0, (m[0] + m[1]) / 2]), F.dir((q[0][0] + q[1][0] - 2 * DM.mid) * out, (q[0][1] + q[1][1] - 2 * DM.stage + 1) * out, 0)); }
  }
  B.use('stone'); for (let i = 0; i < ns; i++) quad(mouth(i / ns, 1, 0), mouth((i + 1) / ns, 1, 0), mouth((i + 1) / ns, 1, DM.thick + 0.06), mouth(i / ns, 1, DM.thick + 0.06), K.lip, F.dir(0, 0, 1));
  // stage: floor under the shell, its edge, steps at both sides, the block with the podium in the middle
  const u0 = DM.mid - DM.half, u1 = DM.mid + DM.half, Y = DM.stage, [b0, b1] = DM.block, n = near ? 14 : 6, rim = Array.from({ length: n + 1 }, (_, i) => { const A = (Math.PI * i) / n; return [DM.mid + 5.7 * Math.cos(A), DM.back - 4.9 * Math.sin(A)]; }), poly = [[u0, DM.front], [u1, DM.front], [u1, DM.back], ...rim.slice(1, -1), [u0, DM.back]];
  for (let i = 1; i + 1 < poly.length; i++) B.otri(F(poly[0][0], Y, poly[0][1]), F(poly[i][0], Y, poly[i][1]), F(poly[i + 1][0], Y, poly[i + 1][1]), K.stage, [0, 1, 0]);
  for (let i = 2; i < poly.length; i++) { const [p, q] = [poly[i], poly[(i + 1) % poly.length]]; quad([p[0], G, p[1]], [q[0], G, q[1]], [q[0], Y, q[1]], [p[0], Y, p[1]], K.step, F.dir((p[0] + q[0]) / 2 - DM.mid, 0, (p[1] + q[1]) / 2 - DM.back)); }
  quad([u1, G, DM.front], [u1, G, DM.back], [u1, Y, DM.back], [u1, Y, DM.front], K.step, F.dir(1, 0, 0));
  box(B, F, b0, b1, G, Y, DM.front - 0.1, DM.front + 0.12, K.stage, 'flrt'); box(B, F, ...DM.podium, Y, Y + 0.13, -0.2, DM.front + 0.12, K.stage, 'fblrt'); box(B, F, DM.podium[0] + 0.35, DM.podium[1] - 0.35, Y + 0.13, Y + 0.26, 0.1, DM.front + 0.12, K.stage, 'fblrt');
  for (const [a, b] of [[u0 - 0.05, b0], [b1, u1 + 0.05]]) for (let i = 0; i < 3; i++) box(B, F, a, b, G, Y - (i + 1) * 0.15, DM.front, DM.front + (i + 1) * 0.31, i % 2 ? K.stage : K.step, 'flrt');
  // the low curved ends of the bench on both sides
  for (const s of [-1, 1]) { const at = (d) => DM.mid + s * (DM.half - 0.25 - d), P = [[0, 0], [1.0, 0], [1.0, 0.42], [0.8, 0.52], [0.45, 0.56], [0.25, 0.8], [0.12, 1.1], [0, 1.12]].map(([d, y]) => [at(d), Y + y]); planeFan(B, F, P, 0.75, K.mint); B.use('stone'); for (let i = 1; i + 1 < P.length; i++) quad([P[i][0], P[i][1], 0.75], [P[i + 1][0], P[i + 1][1], 0.75], [P[i + 1][0], P[i + 1][1], 0.55], [P[i][0], P[i][1], 0.55], K.lip, F.dir(-s * 0.4, 1, 0)); }
  if (!near) { B.use('paint'); const sun = face(0.2, Y + 3.9); planeFan(B, F, Array.from({ length: 6 }, (_, i) => [0.3 + 0.55 * Math.cos((i * Math.PI) / 3), Y + 4.0 + 0.3 * Math.sin((i * Math.PI) / 3)]), sun + 0.12, K.sun); B.pat = 0; B.F = null; return; }
  // the painting: polygons laid on the inner face, cut so small that they follow it
  B.use('paint'); const on = (u, y, d) => { const c = face(u, y); return c == null ? null : F(u, y, c + d); };
  const ribbon = (a, b, w, d, col) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / L, y = (b[1] - a[1]) / L, k = Math.max(1, Math.ceil(L / 0.5)), at = (t, s) => on(a[0] + x * t + y * s * w, a[1] + y * t - x * s * w, d); for (let i = 0; i < k; i++) { const [t0, t1] = [i, i + 1].map((j) => -w * 0.9 + ((L + 1.8 * w) * j) / k), q = [at(t0, -1), at(t1, -1), at(t1, 1), at(t0, 1)]; if (q.every(Boolean)) B.oquad(...q, col, F.dir(0, 0, 1)); } };
  const disc = (u, y, rx, ry, d, col, m = 14) => { const o = on(u, y, d); for (let i = 0; i < m; i++) { const [p, q] = [i, i + 1].map((j) => on(u + rx * Math.cos((j * 2 * Math.PI) / m), y + ry * Math.sin((j * 2 * Math.PI) / m), d)); if (o && p && q) B.otri(o, p, q, col, F.dir(0, 0, 1)); } };
  /** Big letters with a dark outline and a shade, `w` the half width of a stroke. */
  const word = (text, u, y, h, adv, w, fill, shade) => { [...text].forEach((ch, i) => { const o = u + (i - (text.length - 1) / 2) * adv, tilt = ((i * 7) % 5) * 0.03 - 0.06, G_ = (GLYPHS[ch] ?? []).map(([a, b, c, e]) => [[o + (a - 0.33) * h * 0.82, y + b * h + (a - 0.33) * tilt * h], [o + (c - 0.33) * h * 0.82, y + e * h + (c - 0.33) * tilt * h]]); for (const [p, q] of G_) ribbon([p[0] + 0.09, p[1] - 0.09], [q[0] + 0.09, q[1] - 0.09], w + 0.05, 0.05, shade); for (const [p, q] of G_) ribbon(p, q, w + 0.05, 0.075, K.ink); for (const [p, q] of G_) ribbon(p, q, w, 0.1, fill); }); };
  disc(0.35, Y + 3.95, 0.72, 0.4, 0.05, K.sunny); disc(0.35, Y + 3.95, 0.55, 0.3, 0.075, K.sun);
  for (const [u, y, r] of [[-2.2, 3.45, 0.75], [-1.5, 3.6, 0.6], [-0.7, 3.3, 0.7], [1.6, 3.35, 0.6], [2.3, 3.2, 0.7], [-3.3, 3.2, 0.7]]) disc(u, Y + y, r, 0.17, 0.045, K.cloud, 10);
  ribbon([1.35, Y + 3.75], [1.85, Y + 4.05], 0.07, 0.08, K.cloud); ribbon([1.85, Y + 4.05], [2.4, Y + 3.75], 0.07, 0.08, K.cloud); ribbon([1.3, Y + 3.68], [1.5, Y + 3.8], 0.05, 0.09, K.ink);   // a gull
  word('MONTRIOND', DM.mid + 0.1, Y + 2.02, 0.82, 0.98, 0.115, K.orange, K.red); word('LAUSANNE', DM.mid, Y + 0.45, 1.2, 1.22, 0.16, K.mauve, K.aqua);
  // railings of steel tube along the front of the stage, higher round the podium
  B.pat = 0; const c = DM.front - 0.02, tube = (u, v, y, h) => railing({ B, near }, F, [[u, c], [v, c]], y, h, K.steel, 1.3); tube(b0 + 0.08, DM.podium[0] - 0.12, Y, 0.78); tube(DM.podium[1] + 0.12, b1 - 0.08, Y, 0.78); tube(DM.podium[0] - 0.12, DM.podium[1] + 0.12, Y, 1.08);
  B.F = null;
}

/** Stage and steps as decks, the shell as short walls round it, the block with its railing as a wall. */
export function dmColliders() {
  const F = dmFrame(), p = (u, c) => { const q = F(u, 0, c); return [q[0], q[2]]; }, P = (u, c, y) => { const [x, z] = p(u, c); return { x, z, y }; }, Y = DM.stage, g = DM.ground, u0 = DM.mid - DM.half, u1 = DM.mid + DM.half, [b0, b1] = DM.block, rails = [];
  const decks = [{ pts: [P(u0 + 0.35, -1.6, Y), P(u1 - 0.35, -1.6, Y)], width: 5.2 }, ...[[u0, b0], [b1, u1]].map(([a, b]) => ({ pts: [P((a + b) / 2, DM.front + 1.0, g), P((a + b) / 2, DM.front - 0.05, Y)], width: b - a }))];
  const line = [[DM.mid + 5.5, DM.lip[0]], ...Array.from({ length: 13 }, (_, i) => { const A = (Math.PI * i) / 12; return [DM.mid + 5.5 * Math.cos(A), DM.back - 4.7 * Math.sin(A)]; }), [DM.mid - 5.5, DM.lip[0]]]; for (let i = 0; i + 1 < line.length; i++) rails.push({ a: p(...line[i]), b: p(...line[i + 1]), y0: g - 0.5, y1: Y + 2.6 });
  rails.push({ a: p(b0, DM.front + 0.1), b: p(b1, DM.front + 0.1), y0: g - 0.5, y1: Y + 0.8 }); return { decks, rails };
}

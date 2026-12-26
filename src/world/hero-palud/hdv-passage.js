// Passage de l'Hôtel de Ville (w19, report 99): the arch on the Place de la Louve, the plastered vault behind it, its cross walls, show cases and lantern, and a wall with an arch at the
// gallery of the town hall. The house itself only has a hole in its front (pipeline/buildings/passages.json, `own`): the rest of the passage is drawn here.
import { box, makeFrame, rgb, scale } from './geom.js';

export const VAULT = { a: [-101.84, -832.91], b: [-73.09, -852.34], half: 1.7 };      // from the middle of the arch on the square to the middle of the first bay of the arcade
// Measured in the photos from the Place de la Louve (the front is 19.9 m long, its right edge 0.8 m beside the arch): an arch 2.6 m wide and 3.55 m high, behind it a plastered vault
// 3.4 m wide, two cross walls with arches as wide as the first one and 2.95 m high. The way of OpenStreetMap runs beside it, 1.3 m further right (pipeline/roads/street_survey.json).
const FRONT = { half: 1.28, head: 3.55, deep: 0.6, wall: [[-100.58, -831.21], [-103.25, -834.63]] }, CROSS = { at: [11.7, 20.3], half: 1.33, head: 2.95, thick: 0.55 };
const HEAD = [[0, 4.12], [11.7, 3.45], [28.5, 3.5]], CASES = [2.9, 4.7, 6.5, 8.3], LAMP = 10.7;                       // crown of the vault over the paving, by metres along it
const STONE = rgb('#b3ab99'), PALE = rgb('#c4beb0'), DARK = rgb('#1b1c1d'), GLASS = rgb('#2a3034'), PAPER = rgb('#b9b5a8'), GLOW = rgb('#f4e2b4');
export const vaultAt = (s) => { const { a, b } = VAULT, L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]; };
/** places along it where the ground is read (pipeline/hero-palud/build.mjs writes their heights: palud.json `hdv.vault`) */
export const VAULT_S = [0.3, 2.5, 5, 7.5, 10, 11.7, 14, 17, 20.3, 23, 26, 28.2];
/** The arch in the back wall of the gallery, in the frame of the town hall (hdv.js): middle, half width, foot of the round, thickness of the wall behind it. */
export const MOUTH = { u: 2.0, half: 1.3, spring: 493.0, thick: 0.35 };
/** A wall across at c from ua to ub, up to top(u), round an arched opening; dir: the side it is seen from (1 the street, -1 the passage). */
export function archedWall(B, F, ua, ub, y0, top, { u, half, spring }, c, dir, col, n = 12) {
  const N = F.dir(0, 0, dir), q = (a, b, ya, yb) => { if (b - a > 1e-3) B.oquad(F(a, ya, c), F(b, yb, c), F(b, Math.max(yb, top(b)), c), F(a, Math.max(ya, top(a)), c), col, N); };
  for (const [a, b] of [[ua, u - half], [u + half, ub]]) for (let i = 0; i < 4; i++) q(a + ((b - a) * i) / 4, a + ((b - a) * (i + 1)) / 4, y0, y0);
  const at = (i) => { const w = Math.PI * (1 - i / n); return [u + half * Math.cos(w), spring + half * Math.sin(w)]; };
  for (let i = 0; i < n; i++) q(at(i)[0], at(i + 1)[0], at(i)[1], at(i + 1)[1]);
}
const IN = 0.06, SEG = 12, PLASTER = rgb('#a69e8d');
const along = (table, s) => { let i = 0; while (i + 2 < table.length && s > table[i + 1][0]) i++; const [p, q] = [table[i], table[i + 1]]; return p[1] + ((q[1] - p[1]) * (s - p[0])) / (q[0] - p[0]); };

export function buildVault(B, heights, H, { cb = -2.9, gmin = 490 } = {}) {
  const { a, b, half } = VAULT, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], R = half - IN;
  const known = VAULT_S.map((s, i) => [s, heights[i]]).filter((p) => Number.isFinite(p[1])), y = (s) => along(known, s), spring = (s) => y(s) + along(HEAD, s) - R;
  const F = makeFrame(a, t, [-t[1], t[0]]), G = makeFrame(a, [-t[1], t[0]], t), was = B.F;       // F(along, up, right), G(right, up, along)
  const light = (s) => 0.6 + 0.3 * Math.exp(-s / 3.5) + 0.22 * Math.exp((s - 28.2) / 3.5) + 0.2 * Math.exp(-(((s - LAMP) / 2.6) ** 2));
  const vault = (s) => (q) => spring(s) + Math.sqrt(Math.max(0, R * R - q * q));
  B.F = F; B.uvp = null; B.np = null; B.pat = 0;
  B.use('stone');                                                                                      // (never paint: its gloss mirrors the sky as bright patches in here)
  front(B, F, G, y, vault, light);
  for (const m of CROSS.at) {
    const [s0, s1] = [m - CROSS.thick / 2, m + CROSS.thick / 2], g = y(m), arch = { u: 0, half: CROSS.half, spring: g + CROSS.head - CROSS.half };
    for (const [s, dir] of [[s0, -1], [s1, 1]]) archedWall(B, G, -R, R, g - 0.4, vault(s), arch, s, dir, scale(STONE, light(s)));
    reveal(B, G, arch, g - 0.4, () => s0, () => s1, scale(STONE, 1.08 * light(m)));
    for (const k of [-1, 1]) guard(B, G, k, [CROSS.half - 0.2, R, s0 - 0.16, s1 + 0.16], [CROSS.half - 0.03, R, s0 - 0.03, s1 + 0.03], g - 0.3, g + 0.42, scale(STONE, 0.8 * light(m)));
  }
  lining(B, F, y, spring, light, H, cb, gmin);
  B.F = F; B.use('paint');
  for (const s of CASES) for (const k of [-1, 1]) {      // show cases, 1.7 m high
    const g = y(s) + 0.8, c = (p, q) => [k * (R - p), k * (R - q)].sort((m, n) => m - n);
    box(B, F, s - 0.6, s + 0.6, g, g + 1.65, ...c(-0.02, 0.13), DARK, 'fblrtd');
    box(B, F, s - 0.53, s + 0.53, g + 0.07, g + 1.58, ...c(0.13, 0.135), GLASS, 'fb');
    for (const m of [-0.27, 0.27]) box(B, F, s + m - 0.2, s + m + 0.2, g + 0.35, g + 1.35, ...c(0.135, 0.14), PAPER, 'fb');
  }
  const s = LAMP, top = spring(s) + R;                    // iron lantern on a rod
  box(B, F, s - 0.015, s + 0.015, top - 0.3, top, -0.015, 0.015, DARK, 'fblr');
  box(B, F, s - 0.17, s + 0.17, top - 0.35, top - 0.3, -0.17, 0.17, DARK);
  for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(B, F, s + i * 0.14 - 0.012, s + i * 0.14 + 0.012, top - 0.77, top - 0.35, j * 0.14 - 0.012, j * 0.14 + 0.012, DARK, 'fblr');
  box(B, F, s - 0.15, s + 0.15, top - 0.8, top - 0.77, -0.15, 0.15, DARK);
  box(B, F, s - 0.11, s + 0.11, top - 0.75, top - 0.37, -0.11, 0.11, GLOW, 'fblrd');
  B.F = was;
}

/** The thickness of an arch, from s0(u) to s1(u), in the frame G(right, up, along). */
function reveal(B, G, { u, half, spring }, y0, s0, s1, col, n = SEG) {
  const line = [[u + half, y0], ...Array.from({ length: n + 1 }, (_, i) => { const w = (Math.PI * i) / n; return [u + half * Math.cos(w), spring + half * Math.sin(w)]; }), [u - half, y0]];
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]], up = i > 0 && i + 2 < line.length;
    B.oquad(G(p[0], p[1], s0(p[0])), G(p[0], p[1], s1(p[0])), G(q[0], q[1], s1(q[0])), G(q[0], q[1], s0(q[0])), col, G.dir(u - (p[0] + q[0]) / 2, up ? spring - (p[1] + q[1]) / 2 : 0, 0));
  }
}

/** A guard stone at the foot of a pier: sloped towards the way and to both sides. k: side, low and high: [u0, u1, s0, s1] of its foot and of its top. */
function guard(B, G, k, low, high, y0, y1, col) {
  const at = ([u0, u1, s0, s1], y) => [[u0, s0], [u1, s0], [u1, s1], [u0, s1]].map(([u, s]) => G(k * u, y, s)), p = at(low, y0), q = at(high, y1);
  const out = [[0, 0, -1], [k, 0, 0], [0, 0, 1], [-k, 0, 0]];
  for (let i = 0; i < 4; i++) if (i !== 1) { const j = (i + 1) % 4; B.oquad(p[i], p[j], q[j], q[i], scale(col, i === 3 ? 1.03 : 0.95), G.dir(...out[i])); }
  B.oquad(q[0], q[1], q[2], q[3], scale(col, 1.08), G.dir(0, 1, 0));
}

/** The arch on the Place de la Louve: long and short stones round it, flush with the wall, ashlar jambs on two rough guard stones; inside, the back of that wall. */
function front(B, F, G, y, vault, light) {
  const { half, head, deep, wall } = FRONT, [p, q] = wall.map((v) => F.inv([v[0], 0, v[1]])), face = (u, d = 0) => p[0] + ((q[0] - p[0]) * (u - p[2])) / (q[2] - p[2]) - d;       // the drawn wall stands a little askew to the way
  const g = y(0.3), arch = { u: 0, half, spring: g + head - half }, N = 13, foot = g - 0.4, out = G.dir(0, 0, -1), on = (r, w, d) => { const u = r * Math.cos(w); return G(u, arch.spring + r * Math.sin(w), face(u, d)); };
  const piece = (c, d, col) => {                                                                       // a stone with four corners [radius, angle]: its face and the edges it shows
    const f = c.map(([r, w]) => on(r, w, d)), k = c.map(([r, w]) => on(r, w, 0)); B.oquad(...f, col, out);
    for (let i = 1; i < 4; i++) { const j = (i + 1) % 4, m = c[i][0] + c[j][0], w = (c[i][1] + c[j][1]) / 2; B.oquad(f[i], f[j], k[j], k[i], scale(col, 0.8), G.dir(Math.cos(w) * m, Math.sin(w) * m, 0)); }
  };
  for (let i = 0; i < N; i++) {
    const w0 = (Math.PI * i) / N + 0.004, w1 = (Math.PI * (i + 1)) / N - 0.004, m = (w0 + w1) / 2, r = half + 0.52 + 0.17 * ((i * 5) % 4) / 3, col = scale(STONE, 0.93 + 0.05 * ((i * 7) % 4));
    for (const [e, f] of [[w0, m], [m, w1]]) piece([[half, e], [r, e], [r, f], [half, f]], 0.03, col);
  }
  const rows = [foot, g + 0.72, g + 1.2, g + 1.62, g + 2.04, arch.spring];                              // courses of the jambs
  for (const k of [-1, 1]) for (let i = 0; i + 1 < rows.length; i++) {
    const [u0, u1] = [k * half, k * (half + 0.64)], col = scale(STONE, 0.95 + 0.05 * ((i * 3 + (k > 0 ? 1 : 0)) % 4)), y0 = rows[i] + 0.004, y1 = rows[i + 1] - 0.004, at = (u, h, d) => G(u, h, face(u, d));
    B.oquad(at(u0, y0, 0.04), at(u1, y0, 0.04), at(u1, y1, 0.04), at(u0, y1, 0.04), col, out);
    B.oquad(at(u1, y0, 0.04), at(u1, y0, 0), at(u1, y1, 0), at(u1, y1, 0.04), scale(col, 0.85), G.dir(k, 0, 0));
    if (i + 2 === rows.length) B.oquad(at(u0, y1, 0.04), at(u1, y1, 0.04), at(u1, y1, 0), at(u0, y1, 0), scale(col, 1.05), G.dir(0, 1, 0));
  }
  reveal(B, G, arch, foot, (u) => face(u, 0.03), () => deep, scale(PALE, 0.95));
  for (const k of [-1, 1]) guard(B, G, k, [half - 0.4, half + 0.68, -0.4, deep + 0.1], [half - 0.06, half + 0.66, -0.12, deep], foot, g + 0.78, PALE);
  archedWall(B, G, -(VAULT.half - IN), VAULT.half - IN, foot, vault(deep), arch, deep, 1, scale(STONE, 0.8 * light(deep)));
}

/** Walls and barrel from behind the front to the back of the gallery's wall, plastered over a stone foot; there a wall with an arch, which the gallery shows from its own side. */
function lining(B, F, y, spring, light, H, cb, gmin) {
  const R = VAULT.half - IN, back = cb - MOUTH.thick, FOOT = 0.55, c0 = (q) => H.inv(F(0, 0, q))[2], dc = H.inv(F(1, 0, 0))[2] - H.inv(F(0, 0, 0))[2];
  const last = (q) => (cb - MOUTH.thick / 2 - c0(q)) / dc;                                              // (the wall stands askew to the passage: every line of the lining ends in it)
  const [m, n] = CROSS.at, e = CROSS.thick / 2, S = [FRONT.deep, 2.4, 4.2, 6, 8, 10, m - e, m + e, 14, 16, 18, n - e, n + e, 22.5, 24.5, 26.5, null];
  const P = (s, [q, h, round]) => { const x = s ?? last(q); return F(x, (round ? spring(x) : y(x)) + h, q); };      // corners [right, up, over the spring of the vault?]
  const line = [[R, -0.3, 0], [R, FOOT, 0], ...Array.from({ length: SEG + 1 }, (_, i) => { const w = (Math.PI * i) / SEG; return [R * Math.cos(w), R * Math.sin(w), 1]; }), [-R, FOOT, 0], [-R, -0.3, 0]];
  const n0 = F.dir(0, 0, 1), crown = (v) => {                                                           // (a smooth barrel)
    const [u, h, q] = F.inv(v), w = h > spring(u) + 0.01 ? Math.sqrt(Math.max(0, 1 - (q / R) ** 2)) : 0, side = -Math.sign(q) * Math.sqrt(1 - w * w); return [n0[0] * side, -w, n0[2] * side];
  };
  for (let i = 0; i + 1 < S.length; i++) if (S[i] !== m - e && S[i] !== n - e) for (let j = 0; j + 1 < line.length; j++) {
    const [p, q] = [line[j], line[j + 1]], foot = j === 0 || j === line.length - 2, mid = [(p[0] + q[0]) / 2, p[2] && q[2] ? (p[1] + q[1]) / 2 : 0], l = light((S[i] + (S[i + 1] ?? 28.2)) / 2);
    B.pat = foot ? 0 : -1; B.np = foot ? null : crown; const push = (v) => (foot ? [v[0] - Math.sign(v[0]) * 0.03, v[1], v[2]] : v);      // (pattern -1: smooth render without joints)
    B.oquad(P(S[i], push(p)), P(S[i + 1], push(p)), P(S[i + 1], push(q)), P(S[i], push(q)), scale(foot ? STONE : PLASTER, l * (foot ? 0.85 : 1 - (0.14 * mid[1]) / R)), F.dir(0, -mid[1], -mid[0]));
    if (foot) { const r = j === 0 ? q : p, o = push(r); B.oquad(P(S[i], r), P(S[i + 1], r), P(S[i + 1], o), P(S[i], o), scale(STONE, l * 0.95), F.dir(0, 1, 0)); }
  }
  B.np = null; B.pat = 0;
  // the end wall, seen from the passage, and the thickness of its arch
  const mid = (back - c0(0)) / dc, um = H.inv(F(mid, 0, 0))[0], w = (R + 0.05) / Math.abs(dc), g = spring(mid), { u, half: r, spring: ys } = MOUTH;
  archedWall(B, H, um - w, um + w, gmin, (v) => g + Math.sqrt(Math.max(0, w * w - (v - um) ** 2)), MOUTH, back, -1, scale(STONE, 0.8));
  reveal(B, H, MOUTH, gmin, () => cb, () => back, scale(STONE, 0.9));
}

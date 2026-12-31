// Wrought iron drawn on a sheet (w35: guards before the windows and railings of the balconies at the Avenue Louis-Ruchonnet 1). Owner: walls. Used by barsShader() of src/core/bars.js, attribute 3 = guard of a window, 4 = railing of a balcony.
// The pattern is a list of straight pieces and arcs; the shader and its double in JavaScript are both made from it. uv in metres: guard from its middle, railing along it; height from its foot.
// Evidence: guard - photograph of December 2019 laid flat, 3 cm a pixel: two rails at the top, one at the foot, on each side a scroll that rolls up low outside and high inside, a palmette in the middle. Railing - photographs of 1985 and 2024: upright
// bars, between them rings with scrolls over and under them, open under the top rail. How the scrolls run in detail is drawn after what such iron looked like about 1900.
export const GUARD = { kind: 3, half: 0.64, height: 0.47 }, RAILING = { kind: 4, unit: 0.44, height: 1 };

const RAD = Math.PI / 180, line = (ax, ay, bx, by, hw) => ({ a: [ax, ay], b: [bx, by], hw });
/** Part of a circle: middle, radius, from one angle to another (degrees, against the clock). */
const arc = (cx, cy, r, from, to, hw) => { const m = ((from + to) / 2) * RAD, h = ((to - from) / 2) * RAD; return { c: [cx, cy], r, m: [Math.cos(m), Math.sin(m)], k: Math.cos(Math.min(h, Math.PI)), e: [from, to].map((d) => [cx + r * Math.cos(d * RAD), cy + r * Math.sin(d * RAD)]), hw, turn: h }; };
/** The arc from a to b that swings out to its right by s. */
const swing = (ax, ay, bx, by, s, hw) => { const l = Math.hypot(bx - ax, by - ay), r = (l * l) / (8 * s) + s / 2, n = [(by - ay) / l, (ax - bx) / l], c = [(ax + bx) / 2 - n[0] * (r - s), (ay + by) / 2 - n[1] * (r - s)], h = Math.asin(l / 2 / r), m = Math.atan2(n[1], n[0]); return arc(c[0], c[1], r, (m - h) / RAD, (m + h) / RAD, hw); };

/** A scroll of half circles that get smaller: it begins at the left (from = 180) or the right (0) end of the first, runs against the clock (dir 1) or with it (-1). */
const scroll = (cx, cy, radii, from, dir, hw) => { let [x, side] = [cx, from ? -1 : 1]; return radii.map((r, i) => { if (i) x += side * (radii[i - 1] - r); const p = side < 0 === dir > 0 ? arc(x, cy, r, 180, 360, hw) : arc(x, cy, r, 0, 180, hw); side = -side; return p; }); };

const { half: H, height: T } = GUARD, U = RAILING.unit / 2, R = RAILING.height;
const PIECES = {
  3: [
    line(0, T - 0.01, H + 0.3, T - 0.01, 0.01), line(0, T - 0.085, H + 0.3, T - 0.085, 0.007), line(0, 0.012, H + 0.3, 0.012, 0.01), line(H - 0.009, 0, H - 0.009, T, 0.009), line(0.33, T - 0.085, 0.33, T, 0.006),
    // the scroll: low outside, up the stem, high inside
    ...scroll(0.475, 0.132, [0.1, 0.08, 0.056, 0.032], 180, 1, 0.007), line(0.375, 0.132, 0.33, 0.275, 0.0075), ...scroll(0.255, 0.275, [0.075, 0.056, 0.034], 0, 1, 0.007), ...scroll(0.578, 0.325, [0.043, 0.026], 0, 1, 0.006),
    // the palmette
    line(0, 0, 0, T - 0.085, 0.009), swing(0, 0.1, 0.05, 0.35, 0.02, 0.008), swing(0, 0.07, 0.1, 0.3, 0.032, 0.008), swing(0, 0.045, 0.135, 0.225, 0.04, 0.0075), swing(0, 0.025, 0.135, 0.13, 0.035, 0.007),
  ],
  4: [
    line(0, R - 0.012, U, R - 0.012, 0.014), line(0, 0.8, U, 0.8, 0.008), line(0, 0.05, U, 0.05, 0.01), line(U, 0, U, R, 0.008), arc(0, 0.43, 0.125, 0, 360, 0.009), arc(0, 0.43, 0.05, 0, 360, 0.007),
    ...scroll(0.093, 0.655, [0.085, 0.064, 0.04], 180, -1, 0.0075), ...scroll(0.093, 0.205, [0.085, 0.064, 0.04], 180, 1, 0.0075), line(0, 0.555, 0, 0.8, 0.007), line(0, 0.05, 0, 0.305, 0.007),
  ],
};
/** Area of the iron over that of the sheet: what is left of it from far away. */
const area = (L) => L.reduce((s, p) => s + 2 * p.hw * (p.a ? Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) : 2 * p.turn * p.r), 0);
const MEAN = { 3: area(PIECES[3].map((p) => (p.b?.[0] > H ? line(...p.a, H, p.b[1], p.hw) : p))) / (H * T), 4: area(PIECES[4]) / (U * R) };

/** Share of a pixel (px metres) which a line hw to either side covers, d from its middle; many lines add up, at most to all of it. */
const cover = (d, hw, px) => Math.max(Math.min(hw, d + 0.5 * px) - Math.max(-hw, d - 0.5 * px), 0) / px;
const far = [0.05, 0.16]; // metres a pixel: from here on the pattern gives way to its mean
const distance = (p, x, y) => {
  if (p.a) { const q = [x - p.a[0], y - p.a[1]], d = [p.b[0] - p.a[0], p.b[1] - p.a[1]], t = Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1]) / (d[0] * d[0] + d[1] * d[1]))); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t); }
  const q = [x - p.c[0], y - p.c[1]], l = Math.hypot(...q); return q[0] * p.m[0] + q[1] * p.m[1] >= p.k * l ? Math.abs(l - p.r) : Math.min(...p.e.map((e) => Math.hypot(x - e[0], y - e[1])));
};
/** Share of iron in a pixel at [x, y] of the sheet. */
export function ironwork([x, y], kind, px) {
  const u = kind > 3.5 ? Math.abs(x / RAILING.unit - Math.floor(x / RAILING.unit) - 0.5) * RAILING.unit : Math.abs(x), t = Math.min(1, Math.max(0, (px - far[0]) / (far[1] - far[0]))), c = PIECES[kind].reduce((s, p) => s + cover(distance(p, u, y), p.hw, px), 0);
  return Math.min(1, c) + (MEAN[kind] - Math.min(1, c)) * t * t * (3 - 2 * t);
}

const f = (v) => v.toFixed(5), v2 = ([a, b]) => `vec2(${f(a)}, ${f(b)})`, call = (p) => `  c += iwCover(${p.a ? `iwLine(p, ${v2(p.a)}, ${v2(p.b)})` : `iwArc(p, ${v2(p.c)}, ${f(p.r)}, ${v2(p.m)}, ${f(p.k)}, ${v2(p.e[0])}, ${v2(p.e[1])})`}, ${f(p.hw)}, px);`;
export const IRONWORK = /* glsl */`
float iwCover(float d, float hw, float px) { return max(min(hw, d + 0.5 * px) - max(-hw, d - 0.5 * px), 0.0) / px; }
float iwLine(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float iwArc(vec2 p, vec2 c, float r, vec2 m, float k, vec2 e, vec2 g) { vec2 q = p - c; float l = length(q); return dot(q, m) >= k * l ? abs(l - r) : min(length(p - e), length(p - g)); }
float ironwork(vec2 p, float kind, float px) {
  float c = 0.0, veil = smoothstep(${f(far[0])}, ${f(far[1])}, px);
  if (kind > 3.5) { p.x = abs(fract(p.x / ${f(RAILING.unit)}) - 0.5) * ${f(RAILING.unit)};
${PIECES[4].map(call).join('\n')}
    return mix(min(c, 1.0), ${f(MEAN[4])}, veil); }
  p.x = abs(p.x);
${PIECES[3].map(call).join('\n')}
  return mix(min(c, 1.0), ${f(MEAN[3])}, veil);
}`;

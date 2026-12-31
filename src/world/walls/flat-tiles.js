// Flat clay tiles with round ends, laid in staggered courses so that every one covers the joint of the two under it, as the steep parts of old mansards have them (w33: Avenue Louis-Ruchonnet 15/17). GLSL without geometry; put it after ROCKFACE, whose noise it uses.
// Owner: walls. Used by the stone of src/world/hero-palud (pattern TILES of facade.js). test/flat-tiles.test.js runs the function as JavaScript: keep it to floats.

/** Height of a course along the slope, width of a tile, how much higher its round end lies at the sides than in the middle (m). Averaged over some 400 tiles of a photograph. */
export const TILE = { course: 0.138, width: 0.163, round: 0.045 };
const { course: C, width: W, round: R } = TILE, A = (W * W * 0.25 + R * R) / (2 * R), g = (v) => v.toFixed(5), end = (d) => `(${g(A)} - sqrt(max(${g(A * A)} - ${g(W * W * 0.25)} * ${d} * ${d}, 0.0)))`; // (A: radius of the round end)

/** p: metres along the eaves and up the slope, pw: metres per pixel there. → colour in shares of the roof's own (mean 1 at every distance). */
export const FLAT_TILES = /* glsl */ `
vec3 flatTiles(vec2 p, float pw) {
  float k = floor(p.y / ${g(C)}), y = p.y - k * ${g(C)}, s = p.x / ${g(W)} + 0.5 * mod(k, 2.0), f = fract(s), d = abs(2.0 * f - 1.0), e = ${end('d')};
  // where two round ends meet one sees down to the tile below, in deep shade: a dark spot; the ones of this course and of the next, half a tile beside them
  float x0 = min(f, 1.0 - f) * ${g(W)}, x1 = abs(f - 0.5) * ${g(W)}, sx = 0.00090 + pw * pw * 0.5, sy = 0.00058 + pw * pw * 0.5, v0 = y - ${g(0.42 * R)}, v1 = v0 - ${g(C)}, big = 0.00090 * 0.00058 / (sx * sy);
  float spot = (exp(-x0 * x0 / sx - v0 * v0 / sy) + exp(-x1 * x1 / sx - v1 * v1 / sy)) * sqrt(big);
  // between the round ends it is the tile of the course below, whose middle lies at their joint
  if (y < e) { k -= 1.0; y += ${g(C)}; s += 0.5 * mod(k, 2.0) - 0.5 * mod(k + 1.0, 2.0); d = 1.0 - d; }
  // metres below the edge of the course over it: a faint line; the joint beside the tile
  float o = 1.0 - d, below = ${g(C)} + ${end('o')} - y, w1 = 0.008, w2 = 0.004;
  float shade = (1.0 - smoothstep(0.0, w1 + pw, below)) * w1 / (w1 + pw), seam = (1.0 - smoothstep(0.0, w2 + pw, o * ${g(W / 2)})) * w2 / (w2 + pw);
  float line = mix(1.0, (1.0 - 0.56 * spot) * (1.0 - 0.16 * shade) * (1.0 - 0.16 * seam) * 1.07, 1.0 - smoothstep(0.03, 0.065, pw));
  // each tile has nearly the same tone, one in twenty is a little darker
  float a = rfH(vec2(floor(s) * 1.31 + 0.7, k * 1.73 + 0.2)), b = fract(a * 7.77), one = 0.955 + 0.09 * a - (b > 0.95 ? 0.08 : 0.0), own = 1.0 - smoothstep(0.05, 0.16, pw), warm = 0.03 * (b - 0.5);
  // broad patches and faint runs of rain
  float t = line * mix(1.0, one * 1.004, own) * (0.95 + 0.1 * rfN(vec2(p.x * 0.37 + 5.0, p.y * 0.37 + 5.0))) * (0.98 + 0.04 * rfN(vec2(p.x * 1.7 + 20.0, p.y * 0.3 + 20.0)));
  return vec3(t * (1.0 + warm * own), t, t * (1.0 - warm * own));
}
`;

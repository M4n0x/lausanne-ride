// What the aerial photo and the sky do to a roof: shared by the ordinary houses (facade.js) and those made by hand (hero-palud/index.js). `level`: 1 on a flat roof, 0 on a slope; sheet and gravel
// (material `code` over 1: roofs.js ROOF) come to it little by little, tiles never lie flat.
//  Pattern: the photo gives a roof light and dark patches (pixel over the mean of its surroundings). On tiles they are moss and mended places. On a flat roof they are above all the shadows of its own
//    chimneys and of the house next door, at the hour of the photo and blue as shadows are: only a trace of them stays, without their colour; more on a planted roof, whose patches are real.
//  Sky: 2.3 times the light of the sky, for the sunlit neighbours a street scene leaves out. On a level roof, which sees nothing but the zenith, that was bright blue: there it is 1.5 times, mostly in the
//    colour of the sunlit town around.
const TILES = 0.75, HUE = 0.6, FLAT = 0.32, PLANTS = 0.5, FLAT_HUE = 0.12, SLOPE_SKY = 2.3, FLAT_SKY = 1.5, OWN = 0.4, TOWN = [1.1, 0.99, 0.86], LEVEL = 0.97, LOW = [0.8, 0.95], LUM = [0.2126, 0.7152, 0.0722];
const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v)), v3 = (a) => `vec3(${a.map(f).join(', ')})`;

/** GLSL of the two functions below. */
export const ROOF_LIGHT = /* glsl */`
float roofLevel(float up, float code) { return code < 1.5 ? step(${f(LEVEL)}, abs(up)) : smoothstep(${f(LOW[0])}, ${f(LOW[1])}, abs(up)); }
vec3 roofPattern(vec3 ratio, float level, float plants) {
  float grey = dot(ratio, vec3(${f(1 / 3)}));
  return 1.0 + mix(${f(TILES)}, mix(${f(FLAT)}, ${f(PLANTS)}, plants), level) * (mix(vec3(grey), ratio, mix(${f(HUE)}, ${f(FLAT_HUE)}, level)) - 1.0);
}
vec3 roofSky(vec3 light, float level) {
  return mix(light * ${f(SLOPE_SKY)}, ${f(FLAT_SKY)} * mix(${v3(TOWN)} * dot(light, ${v3(LUM)}), light, ${f(OWN)}), level);
}`;

const mix = (a, b, t) => a + (b - a) * t;
export function roofLevel(up, code) { const t = Math.min(Math.max((Math.abs(up) - LOW[0]) / (LOW[1] - LOW[0]), 0), 1); return code < 1.5 ? +(Math.abs(up) >= LEVEL) : t * t * (3 - 2 * t); }
export function roofPattern(ratio, level, plants) {
  const grey = (ratio[0] + ratio[1] + ratio[2]) / 3, k = mix(TILES, mix(FLAT, PLANTS, plants), level);
  return ratio.map((v) => 1 + k * (mix(grey, v, mix(HUE, FLAT_HUE, level)) - 1));
}
export function roofSky(light, level) {
  const l = light.reduce((s, v, i) => s + v * LUM[i], 0); return light.map((v, i) => mix(v * SLOPE_SKY, FLAT_SKY * mix(TOWN[i] * l, v, OWN), level));
}

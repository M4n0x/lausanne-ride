// Plaster with level grooves, the way ground floors of about 1900 imitate courses of stone (w35: Avenue Louis-Ruchonnet 1). Owner: walls. One shader function; the same rule as JavaScript for the tests. uv.y counts the grooves: one lies at every whole number.
const HALF = 0.037, DARK = 0.42, DEEP = 0.012, FLAT = [0.0055, 0.015]; // half its width in units, how much darker it is, metres it is deep; pixel in units from where its relief goes and where it is gone (a groove five pixels wide): a slope two or three pixels wide turns into dashes in a low sun
const glsl = (v) => v.toFixed(4);
/** (y, pixel in units) -> tone (1 = the colour given), relief in metres. A groove finer than a pixel takes its share of the pixel; once a pixel is as large as the way from one to the next only the even mean is left. */
export const GROOVES = /* glsl */`
vec2 grooves(float y, float px) {
  float d = abs(fract(y + 0.5) - 0.5), cov = max(min(${glsl(HALF)}, d + 0.5 * px) - max(-${glsl(HALF)}, d - 0.5 * px), 0.0) / px, far = smoothstep(0.12, 0.34, px);
  return vec2(1.0 - ${glsl(DARK)} * mix(cov, ${glsl(2 * HALF)}, far), -${glsl(DEEP)} * smoothstep(${glsl(HALF + 0.03)}, ${glsl(HALF - 0.012)}, d) * (1.0 - smoothstep(${glsl(FLAT[0])}, ${glsl(FLAT[1])}, px)));
}`;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function grooves(y, px) {
  const d = Math.abs(y + 0.5 - Math.floor(y + 0.5) - 0.5), cov = Math.max(Math.min(HALF, d + 0.5 * px) - Math.max(-HALF, d - 0.5 * px), 0) / px, far = smooth(0.12, 0.34, px);
  return [1 - DARK * (cov + (2 * HALF - cov) * far), -DEEP * smooth(HALF + 0.03, HALF - 0.012, d) * (1 - smooth(...FLAT, px))];
}

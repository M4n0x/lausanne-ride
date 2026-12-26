// Clouds: GLSL. Owner: clouds agent. One draw: a dome around the camera, two reads of the cloud picture (field.js).
import { PICTURE, CLOUDS } from './field.js';

const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.0`; };

export const DOME_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position * ${f(CLOUDS.radius)}, 1.0);
}`;

/**
 * GLSL: vec2 cloudSky(sampler2D tex, vec3 dir, float turn) → (cover 0..1, brightness, 1 = white side-on to the sun).
 * `turn` = azimuth of our sun + drift (radians). Gradients are explicit, so the wrap at the back of the picture shows
 * no seam; call it outside of loops and branches.
 */
export const CLOUD_SKY_GLSL = /* glsl */`
vec2 cloudSky(sampler2D tex, vec3 d, float turn) {
  float el = atan(d.y * ${f(CLOUDS.lift)}, max(length(d.xz), 1e-5)) * 57.29578;
  float v = pow(clamp((el - ${f(PICTURE.e0)}) / ${f(90 - PICTURE.e0)}, 0.0, 1.0), ${f(1 / PICTURE.pow)});
  float u = (atan(d.x, -d.z) - turn) * 0.15915494 + ${f(CLOUDS.facing / 360)};
  float u2 = fract(u + 0.5);
  vec2 du = vec2(dFdx(u), dFdy(u)), du2 = vec2(dFdx(u2), dFdy(u2));
  if (abs(du2.x) + abs(du2.y) < abs(du.x) + abs(du.y)) du = du2;
  du = clamp(du, -0.02, 0.02);
  v = clamp(v, ${f(1 / PICTURE.rows)}, ${f(1 - 2 / PICTURE.rows)}) * 0.5;
  vec2 dv = vec2(dFdx(v), dFdy(v));
  float a = textureGrad(tex, vec2(u, v), vec2(du.x, dv.x), vec2(du.y, dv.y)).r;
  float b = textureGrad(tex, vec2(u, 1.0 - v), vec2(du.x, -dv.x), vec2(du.y, -dv.y)).r;
  return vec2(a, b * b * ${f(PICTURE.bmax)});
}
// clouds are brightest around the sun (measured on the photo: 1.2 at 20°, 0.95 at 45°, half behind the viewer;
// a little more here, where the eye adaptation would turn those grey)
float cloudGlow(float cosSun) {
  float g = acos(clamp(cosSun, -1.0, 1.0));
  return 0.62 + 0.80 * exp(-g * 1.5) + 0.9 * exp(-g * 9.0);
}`;

export const domeFrag = (atmoGlsl) => /* glsl */`
uniform sampler2D uPicture;
uniform float uTurn, uFade, uHaze;
uniform vec3 uSunDir, uSunCol, uSkyCol;
varying vec3 vDir;
${CLOUD_SKY_GLSL}
${atmoGlsl ? `uniform float uLate;\n#define SKY_LATE uLate\n${atmoGlsl}` : 'void skyAerialParts(vec3 ray, float haze, out vec3 T, out vec3 L) { T = vec3(1.0); L = vec3(0.0); }'}
void main() {
  vec3 d = normalize(vDir);
  vec2 c = cloudSky(uPicture, d, uTurn);
  float cs = dot(d, uSunDir);
  // the light in the streets is full sun: a passing cloud thins out in front of the disc
  float a = c.x * uFade * (1.0 - 0.8 * smoothstep(0.9925, 0.9992, cs));
  if (a < 0.003) discard;
  vec3 col = uSunCol * (${f(CLOUDS.sunGain)} * c.y * cloudGlow(cs)) + uSkyCol * ${f(CLOUDS.ambient)};
  // the haze between the viewer and the cloud
  float dist = min(${f(CLOUDS.height)} / max(d.y, 0.02), ${f(CLOUDS.far)});
  vec3 T, L;
  skyAerialParts(d * dist, uHaze, T, L);
  gl_FragColor = vec4(col * T + L, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a; // premultiplied
}`;

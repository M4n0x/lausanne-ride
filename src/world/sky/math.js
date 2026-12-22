// Pure helpers for the sky layer (Node-safe: no three.js, no DOM) — unit-tested in test/sky.test.js.

const DEG = Math.PI / 180;

/**
 * Unit vector pointing FROM the ground TOWARDS the sun.
 * azimuth: degrees clockwise from north (north = −z, east = +x); elevation: degrees above horizon.
 */
export function sunDirection(azimuthDeg, elevationDeg) {
  const a = azimuthDeg * DEG, e = elevationDeg * DEG;
  const c = Math.cos(e);
  return { x: Math.sin(a) * c, y: Math.sin(e), z: -Math.cos(a) * c };
}

/** Orthonormal light-space basis for a light shining along −dir (dir = towards the sun). */
export function lightBasis(dir) {
  // right = normalize(worldUp × back) where back = dir (camera looks along −dir)
  let rx = dir.z, ry = 0, rz = -dir.x; // up(0,1,0) × dir
  let rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-6) { rx = 1; ry = 0; rz = 0; rl = 1; } // sun at zenith
  rx /= rl; ry /= rl; rz /= rl;
  // up = dir × right
  const ux = dir.y * rz - dir.z * ry;
  const uy = dir.z * rx - dir.x * rz;
  const uz = dir.x * ry - dir.y * rx;
  return { right: { x: rx, y: ry, z: rz }, up: { x: ux, y: uy, z: uz }, back: { ...dir } };
}

/**
 * Snap a world point to the shadow-map texel grid (in light space) so the shadow camera can follow
 * the player without shimmering. All three light-space axes are snapped to the texel size.
 */
export function snapToTexels(p, basis, texel) {
  const { right: r, up: u, back: b } = basis;
  const pr = p.x * r.x + p.y * r.y + p.z * r.z;
  const pu = p.x * u.x + p.y * u.y + p.z * u.z;
  // depth axis too: keeps stored depths (and thus bias comparisons) bit-identical between frames
  const pb = Math.round((p.x * b.x + p.y * b.y + p.z * b.z) / texel) * texel;
  const sr = Math.round(pr / texel) * texel;
  const su = Math.round(pu / texel) * texel;
  return {
    x: r.x * sr + u.x * su + b.x * pb,
    y: r.y * sr + u.y * su + b.y * pb,
    z: r.z * sr + u.z * su + b.z * pb,
  };
}

/** three.js layer for shadow-only proxy meshes (enabled on the sun's shadow camera, never on the main camera). */
export const SHADOW_LAYER = 5;

export const RIDE_HALF = 80; // ±80 m → 160 m shadow frustum around the rider
export const MAX_HALF = 1700; // whole city from the air
const STEPS = 1.18; // extent quantisation ratio (avoid re-projecting every frame while flying)

/**
 * Half-size (m) of the sun's ortho shadow box.
 * ride/paused → RIDE_HALF; otherwise grows with the camera's distance to the focus / altitude.
 */
export function shadowHalfExtent(state, camDist, camAgl) {
  if (state === 'ride' || state === 'paused') return RIDE_HALF;
  const want = Math.max(RIDE_HALF, Math.min(MAX_HALF, Math.max(camDist * 0.6, camAgl * 0.9)));
  // quantise geometrically so the extent (and texel grid) changes in discrete steps
  const k = Math.ceil(Math.log(want / RIDE_HALF) / Math.log(STEPS));
  return Math.min(MAX_HALF, RIDE_HALF * Math.pow(STEPS, k));
}

// --- display-space helpers -------------------------------------------------------------------
// three.js applies fog AFTER tone mapping + sRGB encoding (fog_fragment follows colorspace_fragment),
// so the fog colour must be the *display* colour of the sky's horizon for distant geometry to melt
// into the sky. These replicate three's ACESFilmicToneMapping + sRGB OETF exactly.

function rrtOdt(v) {
  const a = v * (v + 0.0245786) - 0.000090537;
  const b = v * (0.983729 * v + 0.432951) + 0.238081;
  return a / b;
}
const sat = (v) => Math.min(1, Math.max(0, v));

/** three.js ACESFilmicToneMapping (linear in → linear out, 0..1). */
export function acesFilmic([r, g, b], exposure = 1) {
  const k = exposure / 0.6;
  r *= k; g *= k; b *= k;
  // ACESInputMat (column-major GLSL → row form here)
  const ir = 0.59719 * r + 0.35458 * g + 0.04823 * b;
  const ig = 0.076 * r + 0.90834 * g + 0.01566 * b;
  const ib = 0.0284 * r + 0.13383 * g + 0.83777 * b;
  const fr = rrtOdt(ir), fg = rrtOdt(ig), fb = rrtOdt(ib);
  return [
    sat(1.60475 * fr - 0.53108 * fg - 0.07367 * fb),
    sat(-0.10208 * fr + 1.10813 * fg - 0.00605 * fb),
    sat(-0.00327 * fr - 0.07276 * fg + 1.07602 * fb),
  ];
}

/** Linear → sRGB transfer (0..1). */
export function linearToSrgb(c) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** Display (post-tonemap, sRGB-encoded) colour of an HDR linear colour. */
export function displayColor(rgb, exposure = 1) {
  return acesFilmic(rgb, exposure).map(linearToSrgb);
}

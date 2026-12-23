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
/**
 * Optional layer for SIMPLIFIED shadow-only proxies: once any object in the scene is on it, the far sun cascade
 * renders layer 0 + SHADOW_PROXY_LAYER only (and the near cascades layer 0 + SHADOW_LAYER), so full-detail
 * casters never draw into the kilometre-wide far map. Until then every cascade renders layers 0 + SHADOW_LAYER.
 */
export const SHADOW_PROXY_LAYER = 6;
/**
 * Near-only casters (small instanced details: balconies, awnings, cars, props). An object whose layers are
 * `set(SHADOW_NEAR_LAYER)` (NOT layer 0) is drawn by the main camera (the sky layer enables this layer on
 * ctx.camera) and casts into the NEAR_CASCADES finest cascades only — never into the wide far cascade, where it
 * would be sub-texel noise at full vertex cost. Other cameras (water reflection, cube cameras) and raycasters see
 * layer 0 only, so these objects are also skipped there.
 */
export const SHADOW_NEAR_LAYER = 7;
/** How many of the finest cascades render SHADOW_NEAR_LAYER (c0 ≈ ±28 m, c1 ≈ ±140 m while riding). */
export const NEAR_CASCADES = 2;

export const RIDE_HALF = 80; // ±80 m → 160 m shadow frustum around the rider
export const MAX_HALF = 2400; // whole city from the air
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

/** Half sizes (m) of the cascaded sun's shadow boxes, near → far. Riding: fixed; otherwise derived from the
 *  (quantised) far extent so they only change in discrete steps. */
export const RIDE_CASCADES = [28, 140, 700];
export function cascadeHalves(state, camDist, camAgl) {
  if (state === 'ride' || state === 'paused') return RIDE_CASCADES.slice();
  const far = Math.max(RIDE_CASCADES[2], shadowHalfExtent(state, camDist, camAgl));
  return [Math.max(RIDE_CASCADES[0], far / 20), Math.max(RIDE_CASCADES[1], far / 4.5), far];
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

const m3 = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
// row-major forms of three's column-major GLSL matrices
const SRGB_TO_2020 = [0.6274, 0.3293, 0.0433, 0.0691, 0.9195, 0.0113, 0.0164, 0.0880, 0.8956];
const R2020_TO_SRGB = [1.6605, -0.5876, -0.0728, -0.1246, 1.1329, -0.0083, -0.0182, -0.1006, 1.1187];
const AGX_IN = [0.856627153315983, 0.0951212405381588, 0.0482516061458583, 0.137318972929847, 0.761241990602591, 0.101439036467562, 0.11189821299995, 0.0767994186031903, 0.811302368396859];
const AGX_OUT = [1.1271005818144368, -0.11060664309660323, -0.016493938717834573, -0.1413297634984383, 1.157823702216272, -0.016493938717834257, -0.14132976349843826, -0.11060664309660294, 1.2519364065950405];

/** three.js AgXToneMapping (linear in → linear out). */
export function agx(rgb, exposure = 1) {
  const minEv = -12.47393, maxEv = 4.026069;
  let c = m3(SRGB_TO_2020, rgb.map((v) => v * exposure));
  c = m3(AGX_IN, c);
  c = c.map((v) => {
    const x = sat((Math.log2(Math.max(v, 1e-10)) - minEv) / (maxEv - minEv));
    const x2 = x * x, x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  });
  c = m3(AGX_OUT, c).map((v) => Math.pow(Math.max(0, v), 2.2));
  return m3(R2020_TO_SRGB, c).map(sat);
}

/** three.js NeutralToneMapping (Khronos PBR Neutral). */
export function neutral(rgb, exposure = 1) {
  let c = rgb.map((v) => v * exposure);
  const x = Math.min(...c);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - offset);
  const peak = Math.max(...c);
  const start = 0.76;
  if (peak < start) return c;
  const d = 1 - start;
  const newPeak = 1 - (d * d) / (peak + d - start);
  c = c.map((v) => (v * newPeak) / peak);
  const g = 1 - 1 / (0.15 * (peak - newPeak) + 1);
  return c.map((v) => v + (newPeak - v) * g);
}

/**
 * Camera curve (THREE.CustomToneMapping, GLSL in chunks.js): calibrated against photos of Lausanne.
 * Hue-preserving contrast around mid grey (power on luminance), a little saturation, then Khronos PBR Neutral's
 * highlight shoulder — but WITHOUT Neutral's toe offset, which crushes the smallest channel of dark colours and
 * turned shade navy blue.
 */
export const CAMERA_CURVE = { contrast: 1.05, saturation: 1.08, shoulderStart: 0.5, desaturation: 0.12, shoulderPower: 1 };
export function cameraCurve(rgb, exposure = 1, P = CAMERA_CURVE) {
  let c = rgb.map((v) => Math.max(0, v * exposure));
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const Lc = 0.18 * Math.pow(Math.max(L, 1e-6) / 0.18, P.contrast);
  const k = Lc / Math.max(L, 1e-6);
  c = c.map((v) => Math.max(0, Lc + (v * k - Lc) * P.saturation));
  const peak = Math.max(...c);
  if (peak < P.shoulderStart) return c;
  // shoulder: s + d·t / (1 + t^p)^(1/p), t = (peak − s) / d. p = 1 is PBR Neutral's hyperbola (1 − d² / (peak + d − s));
  // p < 1 rolls the highlights off more slowly (sunlit white plaster lands lower, the slope at s stays 1)
  const d = 1 - P.shoulderStart, p = P.shoulderPower ?? 1;
  const t = (peak - P.shoulderStart) / d;
  const newPeak = P.shoulderStart + (d * t) / Math.pow(1 + Math.pow(t, p), 1 / p);
  c = c.map((v) => (v * newPeak) / peak);
  const g = 1 - 1 / (P.desaturation * (peak - newPeak) + 1);
  return c.map((v) => Math.min(1, v + (newPeak - v) * g));
}

/** Tone curve by name ('camera' | 'agx' | 'aces' | 'neutral'), as the renderer applies it. */
export function toneMap(name, rgb, exposure = 1) {
  if (name === 'camera') return cameraCurve(rgb, exposure);
  if (name === 'aces') return acesFilmic(rgb, exposure);
  if (name === 'neutral') return neutral(rgb, exposure);
  return agx(rgb, exposure);
}

/** Display (post-tonemap, sRGB-encoded) colour for a given tone curve. */
export function displayColorWith(name, rgb, exposure = 1) {
  return toneMap(name, rgb, exposure).map((v) => linearToSrgb(Math.min(1, Math.max(0, v))));
}

// Post-processing settings: quality presets and the small pure helpers the chain uses. Owner: post agent.
// No three.js import here, so node tests can load it.

/** One object per preset. Every pass reads only these fields. */
export const POST_PRESETS = {
  low: {
    samples: 2, // MSAA on the HDR scene target
    ao: false,
    aoSlices: 2, aoSteps: 4,
    bloom: true, bloomLevels: 5,
    grain: 0, // grain amplitude (display units, 0..1); the 8-bit dither stays on
    glare: false,
  },
  medium: {
    samples: 4,
    ao: true,
    aoSlices: 2, aoSteps: 5,
    bloom: true, bloomLevels: 6,
    grain: 0.012,
    glare: true,
  },
  high: {
    samples: 4,
    ao: true,
    aoSlices: 3, aoSteps: 6,
    dense: { samples: 2, aoSlices: 2, aoSteps: 4 }, // from DENSE_RATIO device pixels per CSS pixel
    bloom: true, bloomLevels: 6,
    grain: 0.014,
    glare: true,
  },
};

/** Retina: pixels are half the size, so 2x MSAA and fewer AO taps (the 4x4 blur stays) look the same. */
export const DENSE_RATIO = 1.4;

/** Settings of a preset at a given pixel ratio (`dense` overrides on high-density screens). */
export function settingsFor(name, pixelRatio = 1) {
  const { dense, ...base } = POST_PRESETS[name];
  return dense && pixelRatio >= DENSE_RATIO ? { ...base, ...dense } : base;
}

/** Look parameters shared by all presets (tweak here). */
export const POST_LOOK = {
  // ambient occlusion (GTAO, half resolution)
  aoRadius: 1.6, // world metres at the camera …
  aoRadiusPerMetre: 0.006, // … growing with distance, so aerial views keep street-canyon shading
  aoRadiusMax: 9,
  aoMaxPixels: 90, // screen-space cap of the search radius (full-res pixels)
  aoStrength: 0.85, // 0 = none, 1 = full GTAO visibility
  aoPower: 1.25, // contrast of the visibility term
  aoLitProtect: 0.35, // AO is weaker on brightly lit pixels (it should mostly hit ambient light)
  aoFadeStart: 900, // metres from the camera: AO fades out between these
  aoFadeEnd: 2600,
  // bloom (HDR, pre tone mapping)
  bloomThreshold: 1.6, // scene-linear luminance × exposure where bloom starts
  bloomKnee: 0.8,
  bloomStrength: 0.06,
  bloomRadius: 0.75, // 0..1, how much the wide mips contribute
  // grade (display space)
  contrast: 0.7, // S-curve amount around mid grey; with the toe fitted to 20 photos of Lausanne (w15)
  toe: 0.05, // y² / (y + toe): windows, arches and the shade under cars go near black
  saturation: 0.9,
  blackLift: 0,
  sharpen: 0.7, // luminance unsharp mask (0 = off), like a camera's own sharpening
  // exposure meter: the scene's mean log2 luminance pulls the exposure towards meterKey, like an eye getting used to
  // a shaded street
  meterKey: -3.5, // log2 scene luminance that keeps the base exposure
  meterDark: 0.9, meterBright: 0.35, // how far darker / brighter scenes are pulled there (1 = all the way)
  meterMin: 0.6, meterMax: 3.0, // limits of the gain
  meterSeconds: 0.7, // time constant
  roomKey: 0.5, // so much higher in a hall (src/world/sky/rooms.js): there a photographer exposes for the walls, and the windows are white
  white: [0.97, 1, 1.06], // camera white balance (linear): sunlit asphalt comes out neutral grey, as in photos
  vignette: 0.12, // corner darkening
  glareStrength: 0.05, // veiling glare toward the sun (only when the sun is on screen and unoccluded)
};

/** Grade of a display-space luminance: S-curve, then toe (mirrors FINAL_FRAG, without saturation and vignette). */
export function gradeLuma(y, look = POST_LOOK) {
  const c = y + (y * y * (3 - 2 * y) - y) * look.contrast;
  return c > 0 ? (c * c) / (c + look.toe) * (1 + look.toe) : 0;
}

/** Exposure gain for a metered mean log2 luminance (mirrors FINAL_FRAG); room: 0 in the open … 1 in a hall. */
export function meterGain(log2L, look = POST_LOOK, room = 0) {
  const ev = look.meterKey + look.roomKey * room - log2L;
  return Math.min(look.meterMax, Math.max(look.meterMin, 2 ** (ev * (ev > 0 ? look.meterDark : look.meterBright))));
}

/** Menu / URL quality → post preset. `override` (?post=low|medium|high) wins. */
export function presetFor(quality, override) {
  if (override && POST_PRESETS[override]) return override;
  const p = quality?.preset;
  if (p === 'low') return 'low';
  if (p === 'medium') return 'medium';
  return 'high';
}

/** Half-resolution target size (at least 1×1). */
export function halfSize(w, h) {
  return [Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))];
}

/** Sizes of the bloom mip chain, starting at half resolution. */
export function bloomChain(w, h, levels) {
  const out = [];
  let [cw, ch] = halfSize(w, h);
  for (let i = 0; i < levels; i++) {
    out.push([cw, ch]);
    if (cw <= 2 && ch <= 2) break;
    cw = Math.max(1, Math.ceil(cw / 2));
    ch = Math.max(1, Math.ceil(ch / 2));
  }
  return out;
}

/** AO world radius at view distance `dist` (metres); mirrors the shader. */
export function aoRadiusAt(dist, look = POST_LOOK) {
  return Math.min(look.aoRadiusMax, look.aoRadius + dist * look.aoRadiusPerMetre);
}

/**
 * View-space depth (positive metres) from a depth-buffer value, for a perspective camera.
 * reversed: three's reversed-Z (EXT_clip_control, zero-to-one): near → 1, far → 0.
 * Otherwise the classic [0,1] window depth of a [-1,1] NDC range.
 */
export function viewDepth(d, near, far, reversed) {
  if (reversed) return (near * far) / (near + d * (far - near));
  const ndc = d * 2 - 1;
  return (2 * near * far) / (far + near - ndc * (far - near));
}

/** x, y, z so that viewDepth() = x / (y + d · z): the shaders' uLin */
export const depthFactors = (near, far, reversed) => (reversed ? [near * far, near, far - near] : [near * far, far, near - far]);

/** Window depth for a view distance (inverse of viewDepth); used by tests. */
export function depthOf(z, near, far, reversed) {
  if (reversed) return (near * far / z - near) / (far - near);
  const ndc = (far + near - (2 * near * far) / z) / (far - near);
  return (ndc + 1) / 2;
}

/** GTAO arc integral for one side of a slice (horizon angle h, projected normal angle n). */
export function integrateArc(h, n) {
  return 0.25 * (Math.cos(n) + 2 * h * Math.sin(n) - Math.cos(2 * h - n));
}

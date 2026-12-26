// Post-processing settings: quality presets and the small pure helpers the chain uses. Owner: post agent.
// No three.js import here, so node tests can load it.

/** One object per preset. Every pass reads only these fields. */
export const POST_PRESETS = {
  low: {
    samples: 2, // MSAA on the HDR scene target
    ao: false,
    aoSlices: 2, aoSteps: 4,
    bounce: false, air: false, // light bouncing between surfaces (comes with the occlusion), sunlit haze when the sun is low
    bloom: true, bloomLevels: 5,
    grain: 0, // share of the look's grain; the 8-bit dither stays on
    glare: false,
  },
  medium: {
    samples: 4,
    ao: true,
    aoSlices: 2, aoSteps: 4,
    bounce: true, air: true,
    bloom: true, bloomLevels: 6,
    grain: 1,
    glare: true,
  },
  high: {
    samples: 4,
    ao: true,
    aoSlices: 2, aoSteps: 5, // and both sides of each slice
    dense: { samples: 2, aoSlices: 2, aoSteps: 4 }, // from DENSE_RATIO device pixels per CSS pixel
    bounce: true, air: true,
    bloom: true, bloomLevels: 6,
    grain: 1,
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

/** Look parameters shared by all presets (tweak here): the afternoon. POST_EVENING says what changes while the sun sinks. */
export const POST_LOOK = {
  // ambient occlusion (GTAO, half resolution): deep, because the bounce light fills it again
  aoRadius: 2.4, // world metres at the camera …
  aoRadiusPerMetre: 0.006, // … growing with distance, so aerial views keep street-canyon shading
  aoRadiusMax: 9,
  aoMaxPixels: 90, // screen-space cap of the search radius (full-res pixels)
  aoStrength: 1, // 0 = none, 1 = full GTAO visibility
  aoPower: 1.8, // contrast of the visibility term
  aoLitProtect: 0.5, // AO is weaker on brightly lit pixels (it should mostly hit ambient light)
  aoFadeStart: 900, // metres from the camera: AO fades out between these
  aoFadeEnd: 2600,
  // light from one surface to the next, found by the same samples
  bounce: 1, // 0 = none
  bounceRadius: 3.5, bounceRadiusPerMetre: 0.03, bounceMaxPixels: 260, bounceFadeEnd: 700,
  // sunlit haze: beams between the houses
  air: -0.1, // nothing until the sun is lower
  airDensity: 0.0016, airReach: 260, // 1/m, m
  // bloom (HDR, pre tone mapping)
  bloomThreshold: 1.6, // scene-linear luminance × exposure where bloom starts
  bloomKnee: 0.8,
  bloomStrength: 0.045,
  bloomRadius: 0.75, // 0..1, how much the wide mips contribute
  halo: 0, // red share of it, as light coming back through a film's red layer
  // exposure meter: the scene's mean log2 luminance pulls the exposure towards meterKey, like an eye getting used to
  // a shaded street
  meterKey: -3.5, // log2 scene luminance that keeps the base exposure
  meterDark: 0.85, meterBright: 0.4, // how far darker / brighter scenes are pulled there (1 = all the way)
  meterMin: 0.6, meterMax: 3.0, // limits of the gain
  meterSeconds: 0.7, // time constant
  ev: 0, // extra exposure, stops
  white: [0.975, 1, 1.05], // camera white balance (linear): sunlit asphalt comes out neutral grey, as in photos
  // shade as photos of Lausanne have it (p25 of the streets 71 … 82 of 255): [lift, desaturation, upper end, lower end], exposed scene light
  shade: [1.28, 0.4, 0.3, 0.03],
  // sensor curve (Lottes 2016)
  contrast: 1.72, shoulder: 0.96,
  mid: 0.185, // where a grey card comes out (linear)
  whiteAt: 10, // light that comes out white
  hue: 0.75, // share of the hue the curve keeps; 0: channel by channel, blue skies turn cyan
  mix: 0.05, // channels leaking into each other, as in film and sensors
  toe: 0.02, // y² / (y + toe): windows, arches and the gaps under cars go near black
  saturation: 1.1,
  olive: 0.45, // foliage: less green, more yellow
  // display space
  cool: [0, 0, 0], warm: [0, 0, 0], // tint of the shadows, of the highlights
  blackLift: 0,
  vignette: 0.12, // corner darkening
  grain: 0.012, // amplitude
  sharpen: 0.65, // luminance unsharp mask (0 = off), like a camera's own sharpening
  glareStrength: 0.05, // veiling glare toward the sun (only when the sun is on screen and unoccluded)
};

/** The golden hour (day.js: late = 1). */
export const POST_EVENING = {
  bounce: 1.12, air: 0.6,
  bloomThreshold: 1.1, bloomStrength: 0.07, halo: 0.05,
  white: [1, 1, 1], shade: [1.2, 0.3, 0.3, 0.03],
  contrast: 1.55, mid: 0.175, whiteAt: 16, hue: 0.4, mix: 0.06, saturation: 1.12, olive: 0.55,
  cool: [-0.014, 0, 0.018], warm: [0.015, 0.004, -0.015], blackLift: 0.006,
  vignette: 0.18, grain: 0.022, sharpen: 0.5,
};

/** The camera on the helmet (camera-rig.js): a small sensor behind a wide bent lens. */
export const POST_HELMET = {
  contrast: 1.6, whiteAt: 5, ev: 0.12, meterBright: 0.75, saturation: 1.12,
  vignette: 0.34, grain: 0.028, sharpen: 0.8, // through a lens the picture is resampled: softer
};
export const HELMET_LENS = { bend: 0.3, fringe: 0.0025, shutter: 1 / 110 }; // shutter: s

/** out = a, moved by the share k towards what b says. out may be a. */
export function mixLook(out, a, b, k) {
  for (const key in a) {
    const x = a[key], y = b[key];
    out[key] = y === undefined || !k ? x : Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * k) : x + (y - x) * k;
  }
  return out;
}

/** The sensor curve's constants: grey 0.18 → mid, whiteAt → 1. → [contrast, shoulder, b, c] */
export function curveOf({ contrast: a, shoulder: d, whiteAt: h, mid }) {
  const m = 0.18, P = Math.pow, den = (P(h, a * d) - P(m, a * d)) * mid;
  return [a, d, (-P(m, a) + P(h, a) * mid) / den, (P(h, a * d) * P(m, a) - P(h, a) * P(m, a * d) * mid) / den];
}

/** Display colour (sRGB, 0 … 1) of exposed scene light (mirrors FINAL_FRAG, without tints, vignette, grain and what neighbours do). */
export function develop(rgb, look = POST_LOOK) {
  const [ka, kd, kb, kc] = curveOf(look), [lift, desat, hi, lo] = look.shade;
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const curve = (x) => { const p = Math.min(x, look.whiteAt) ** ka; return p / (p ** kd * kb + kc); };
  let c = rgb.map((v, i) => v * look.white[i]), l = lum(c);
  const sh = 1 - step(lo, hi, l), up = mix(1, lift, sh * step(0.004, 0.035, l));
  const strong = step(0.6, 0.95, 1 - Math.min(...c) / Math.max(...c, 1e-5));
  c = c.map((v) => mix(v, l, sh * desat * (1 - strong)) * up);
  const green = Math.max(0, c[1] - Math.max(c[0], c[2])) * look.olive;
  c = [0.55, -0.22, -0.05].map((k, i) => Math.max(0, c[i] + k * green));
  l = lum(c); c = c.map((v) => mix(v, l, look.mix));
  const peak = Math.max(...c, 1e-5), k = curve(peak) / peak;
  c = c.map((v) => mix(curve(v), v * k, look.hue));
  l = Math.max(lum(c), 1e-5);
  const t = (l * l) / (l + look.toe) * (1 + look.toe);
  return c.map((v) => {
    const x = Math.min(1, Math.max(0, mix(t, v * (t / l), look.saturation)));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  });
}

/** Exposure gain for a metered mean log2 luminance (mirrors FINAL_FRAG). */
export function meterGain(log2L, look = POST_LOOK) {
  const ev = look.meterKey - log2L;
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
 * Otherwise the classic [0,1] window depth of a [-1,1] NDC range. Mirrors the shaders' viewPos().
 */
export function viewDepth(d, near, far, reversed) {
  if (reversed) return (near * far) / (near + d * (far - near));
  const ndc = d * 2 - 1;
  return (2 * near * far) / (far + near - ndc * (far - near));
}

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

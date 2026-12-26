// Physically based atmosphere (Node-safe: no three.js, no DOM) — owner: sky agent. Unit-tested in test/sky-atmosphere.test.js.
//
// Hillaire 2020 ("A Scalable and Production Ready Sky and Atmosphere Rendering Technique"), evaluated on the
// CPU once per sun position (the sun is fixed for a session, late afternoon):
//   1. transmittance LUT T(r, μ)                        (Bruneton parameterisation)
//   2. multiple-scattering LUT Ψms(r, μs)               (isotropic 2nd order + infinite-series transfer f_ms)
//   3. sky-view LUT L(azimuth from sun, elevation)      for one viewer altitude, latitude mapping dense at the horizon
// The renderer samples (3) for the sky dome / environment, and the aerial perspective of the geometry uses the
// same coefficients in a closed form (`aerial()` below, mirrored in GLSL by chunks.js):
//   T   = exp(−τ),  τ = ∫ σt dt along the view ray (exponential height profiles integrated analytically)
//   Lin = (1 − T)/τ · ( (τR·pR(ν) + τMs·pM(ν)) · Esun + (τR + τMs) · Ψms )
// i.e. single scattering of the (attenuated) sun + the multiple-scattering term, assuming the source term is
// constant along the ray — exact for a homogeneous layer, and it converges to the sky-view horizon radiance.
//
// Units: distances in km inside the LUT code, metres in the aerial-perspective API (the game's world units).
// Radiance/irradiance are relative to a top-of-atmosphere solar irradiance of 1 (multiply by SUN_SCALE for
// three.js light units).

const PI = Math.PI;

/** Atmosphere of a clear, slightly hazy early-summer afternoon over Lake Geneva. */
export const ATMO = {
  bottom: 6360, // km, planet radius (y = 0 m a.s.l.)
  top: 6460, // km
  rayleigh: [5.802e-3, 13.558e-3, 33.1e-3], // scattering /km at sea level (Hillaire)
  rayleighH: 8.0, // km
  // Mie aerosols. Hillaire's default (3.996e-3 /km) is a crystal-clear day. Calibrated against 31 photos of the
  // same viewpoints (reports/realism): Lausanne from 3 km is crisp, haze shows beyond ~10 km, the Alps at 30–60 km
  // are blue-grey but clear → ×2.5 in a 1.2 km boundary layer (visibility ≈ 120 km). Forward peak g = 0.8 keeps
  // the glare around the sun tight.
  mieScattering: 3.996e-3 * 2.5,
  mieExtinction: 4.4e-3 * 2.5,
  mieH: 1.2, // km
  mieG: 0.8,
  ozone: [0.65e-3, 1.881e-3, 0.085e-3], // absorption /km, tent profile around 25 km
  ozoneCenter: 25, ozoneWidth: 15,
  groundAlbedo: 0.14, // lake + town + fields
  // Low haze layer over the lake (metres): density × exp(−(y − base)/H). Water vapour / aerosols trapped near
  // the surface — what makes the far shore milky. Mie-like, slightly less forward-peaked.
  lakeHaze: 0.27e-5, // extinction /m at lake level
  lakeHazeH: 180, // m
  lakeHazeBase: 372.13, // m a.s.l.
  lakeHazeAlbedo: 0.95,
};

/** Light units: three.js DirectionalLight intensity of the top-of-atmosphere sun. */
export const SUN_SCALE = 6.0;
/**
 * Camera white balance (per channel, applied with SUN_SCALE): a daylight-balanced camera (~5000 K) rather than
 * the D65 render white — sunlight at the lake stays warm but not orange, shade gets a mild (not navy) blue cast.
 */
export const WHITE_BALANCE = [1.0, 1.04, 1.10];
/** Model units (TOA = 1) → light units (three.js), white balanced. */
export const toLight = (v) => [v[0] * SUN_SCALE * WHITE_BALANCE[0], v[1] * SUN_SCALE * WHITE_BALANCE[1], v[2] * SUN_SCALE * WHITE_BALANCE[2]];

// ---------------------------------------------------------------- small vector helpers
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const expv = (a) => [Math.exp(-a[0]), Math.exp(-a[1]), Math.exp(-a[2])];

// ---------------------------------------------------------------- phase functions
export function rayleighPhase(mu) { return (3 / (16 * PI)) * (1 + mu * mu); }
/** Cornette-Shanks (normalised Henyey-Greenstein variant used by Hillaire / Bruneton). */
export function miePhase(mu, g) {
  const k = (3 / (8 * PI)) * (1 - g * g) / (2 + g * g);
  return k * (1 + mu * mu) / Math.pow(Math.max(1e-6, 1 + g * g - 2 * g * mu), 1.5);
}

// ---------------------------------------------------------------- medium
function medium(A, hKm) {
  const h = Math.max(0, hKm);
  const r = Math.exp(-h / A.rayleighH);
  const m = Math.exp(-h / A.mieH);
  const o = Math.max(0, 1 - Math.abs(h - A.ozoneCenter) / A.ozoneWidth);
  const sR = scl(A.rayleigh, r);
  const sM = A.mieScattering * m;
  const eM = A.mieExtinction * m;
  const ext = add(add(sR, [eM, eM, eM]), scl(A.ozone, o));
  return { sR, sM, ext };
}

function distToTop(A, r, mu) {
  const disc = r * r * (mu * mu - 1) + A.top * A.top;
  return Math.max(0, -r * mu + Math.sqrt(Math.max(0, disc)));
}
function distToBottom(A, r, mu) {
  const disc = r * r * (mu * mu - 1) + A.bottom * A.bottom;
  return Math.max(0, -r * mu - Math.sqrt(Math.max(0, disc)));
}
function hitsGround(A, r, mu) {
  return mu < 0 && r * r * (mu * mu - 1) + A.bottom * A.bottom >= 0;
}

// ---------------------------------------------------------------- 1. transmittance LUT
const T_W = 128, T_H = 48;

function transmittanceRaw(A, r, mu, steps = 48) {
  const d = distToTop(A, r, mu);
  const dt = d / steps;
  let tau = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt;
    const rr = Math.sqrt(r * r + t * t + 2 * r * mu * t);
    tau = add(tau, scl(medium(A, rr - A.bottom).ext, dt));
  }
  return expv(tau);
}

function buildTransmittance(A) {
  const H = Math.sqrt(A.top * A.top - A.bottom * A.bottom);
  const data = new Float32Array(T_W * T_H * 3);
  for (let j = 0; j < T_H; j++) {
    const xr = j / (T_H - 1);
    const rho = H * xr;
    const r = Math.sqrt(rho * rho + A.bottom * A.bottom);
    for (let i = 0; i < T_W; i++) {
      const xmu = i / (T_W - 1);
      const dMin = A.top - r, dMax = rho + H;
      const d = dMin + xmu * (dMax - dMin);
      const mu = d === 0 ? 1 : clamp((H * H - rho * rho - d * d) / (2 * r * d), -1, 1);
      const T = transmittanceRaw(A, r, mu);
      data.set(T, (j * T_W + i) * 3);
    }
  }
  return { data, H };
}

function sampleTransmittance(A, lut, r, mu) {
  const H = lut.H;
  r = clamp(r, A.bottom, A.top);
  const rho = Math.sqrt(Math.max(0, r * r - A.bottom * A.bottom));
  const d = distToTop(A, r, mu);
  const dMin = A.top - r, dMax = rho + H;
  const xmu = dMax > dMin ? (d - dMin) / (dMax - dMin) : 0;
  const xr = rho / H;
  return bilinear(lut.data, T_W, T_H, xmu, xr);
}

function bilinear(data, W, Hh, u, v) {
  const x = clamp(u, 0, 1) * (W - 1), y = clamp(v, 0, 1) * (Hh - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(Hh - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const a = data[(y0 * W + x0) * 3 + c], b = data[(y0 * W + x1) * 3 + c];
    const e = data[(y1 * W + x0) * 3 + c], f = data[(y1 * W + x1) * 3 + c];
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (e * (1 - fx) + f * fx) * fy;
  }
  return out;
}

/** Transmittance from radius r towards the sun (μs = cos zenith), 0 when the planet blocks it. */
function sunTransmittance(A, lut, r, muS) {
  if (hitsGround(A, r, muS)) return [0, 0, 0];
  return sampleTransmittance(A, lut, r, muS);
}

// ---------------------------------------------------------------- 2. multiple scattering LUT
const MS_N = 16;
const MS_DIRS = 64;

async function buildMultiScattering(A, tl, y) {
  const data = new Float32Array(MS_N * MS_N * 3);
  // uniform sphere directions (Fibonacci)
  const dirs = [];
  for (let k = 0; k < MS_DIRS; k++) {
    const y = 1 - (2 * (k + 0.5)) / MS_DIRS;
    const rr = Math.sqrt(1 - y * y), phi = k * 2.399963229728653;
    dirs.push([rr * Math.cos(phi), y, rr * Math.sin(phi)]);
  }
  const iso = 1 / (4 * PI);
  for (let j = 0; j < MS_N; j++) {
    const h = (j / (MS_N - 1)) * (A.top - A.bottom);
    const r = A.bottom + Math.max(0.01, h);
    for (let i = 0; i < MS_N; i++) {
      const muS = (i / (MS_N - 1)) * 2 - 1;
      const sun = [Math.sqrt(Math.max(0, 1 - muS * muS)), muS, 0];
      let L2 = [0, 0, 0], fms = [0, 0, 0];
      for (const d of dirs) {
        const mu = d[1];
        const ground = hitsGround(A, r, mu);
        const tMax = ground ? distToBottom(A, r, mu) : distToTop(A, r, mu);
        const steps = 16;
        const dt = tMax / steps;
        let thr = [1, 1, 1], L = [0, 0, 0], f = [0, 0, 0];
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) * dt;
          const p = [d[0] * t, r + d[1] * t, d[2] * t];
          const rs = Math.hypot(p[0], p[1], p[2]);
          const up = scl(p, 1 / rs);
          const muSs = up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2];
          const md = medium(A, rs - A.bottom);
          const sTot = add(md.sR, [md.sM, md.sM, md.sM]);
          const Ts = sunTransmittance(A, tl, rs, muSs);
          const Tstep = expv(scl(md.ext, dt));
          const S = scl(mul(sTot, Ts), iso);
          for (let c = 0; c < 3; c++) {
            const e = Math.max(1e-9, md.ext[c]);
            L[c] += thr[c] * (S[c] - S[c] * Tstep[c]) / e;
            f[c] += thr[c] * (sTot[c] - sTot[c] * Tstep[c]) / e;
          }
          thr = mul(thr, Tstep);
        }
        if (ground) {
          const p = [d[0] * tMax, r + d[1] * tMax, d[2] * tMax];
          const rs = Math.hypot(p[0], p[1], p[2]);
          const up = scl(p, 1 / rs);
          const muSs = up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2];
          const Ts = sunTransmittance(A, tl, rs, muSs);
          L = add(L, scl(mul(thr, Ts), Math.max(0, muSs) * A.groundAlbedo / PI));
        }
        L2 = add(L2, scl(L, 1 / MS_DIRS));
        fms = add(fms, scl(f, 1 / MS_DIRS));
      }
      const psi = [0, 1, 2].map((c) => L2[c] / Math.max(1e-6, 1 - fms[c]));
      data.set(psi, (j * MS_N + i) * 3);
    }
    if (j % 4 === 3) await y();
  }
  return { data };
}

function sampleMultiScattering(A, ms, r, muS) {
  const u = clamp((muS + 1) / 2, 0, 1);
  const v = clamp((r - A.bottom) / (A.top - A.bottom), 0, 1);
  return bilinear(ms.data, MS_N, MS_N, u, v);
}

// ---------------------------------------------------------------- 3. sky radiance (ray march)
/**
 * Radiance (TOA solar irradiance = 1) seen from altitude hKm along unit dir (y up), sun at unit sunDir.
 * Includes the ground's reflected light when the ray hits the planet.
 */
function skyRadianceRaw(A, tl, ms, hKm, dir, sunDir, steps = 40) {
  const r = A.bottom + Math.max(0.001, hKm);
  const mu = dir[1];
  const ground = hitsGround(A, r, mu);
  const tMax = ground ? distToBottom(A, r, mu) : distToTop(A, r, mu);
  const nu = dir[0] * sunDir[0] + dir[1] * sunDir[1] + dir[2] * sunDir[2];
  const pR = rayleighPhase(nu), pM = miePhase(nu, A.mieG);
  let thr = [1, 1, 1], L = [0, 0, 0];
  let tPrev = 0;
  for (let s = 0; s < steps; s++) {
    // quadratic distribution: dense near the viewer, where the air is thickest
    const t1 = tMax * Math.pow((s + 1) / steps, 2);
    const dt = t1 - tPrev;
    const t = tPrev + 0.5 * dt;
    tPrev = t1;
    const p = [dir[0] * t, r + dir[1] * t, dir[2] * t];
    const rs = Math.hypot(p[0], p[1], p[2]);
    const up = scl(p, 1 / rs);
    const muS = up[0] * sunDir[0] + up[1] * sunDir[1] + up[2] * sunDir[2];
    const md = medium(A, rs - A.bottom);
    const Ts = sunTransmittance(A, tl, rs, muS);
    const psi = sampleMultiScattering(A, ms, rs, muS);
    const Tstep = expv(scl(md.ext, dt));
    for (let c = 0; c < 3; c++) {
      const S = (md.sR[c] * pR + md.sM * pM) * Ts[c] + (md.sR[c] + md.sM) * psi[c];
      const e = Math.max(1e-9, md.ext[c]);
      L[c] += thr[c] * (S - S * Tstep[c]) / e;
    }
    thr = mul(thr, Tstep);
  }
  if (ground) {
    const p = [dir[0] * tMax, r + dir[1] * tMax, dir[2] * tMax];
    const rs = Math.hypot(p[0], p[1], p[2]);
    const up = scl(p, 1 / rs);
    const muS = up[0] * sunDir[0] + up[1] * sunDir[1] + up[2] * sunDir[2];
    const Ts = sunTransmittance(A, tl, rs, muS);
    L = add(L, scl(mul(thr, Ts), Math.max(0, muS) * A.groundAlbedo / PI));
  }
  return L;
}

// ---------------------------------------------------------------- sky-view LUT
export const SV_W = 96; // azimuth from the sun, 0..π (symmetric)
export const SV_H = 96; // elevation −π/2..π/2, sqrt mapping (dense near the horizon)

/** Elevation (rad) → v in [0, 1]; non-linear so the horizon gets most texels. Mirrored in GLSL. */
export function skyViewV(el) {
  const l = clamp(el / (PI / 2), -1, 1);
  return 0.5 + 0.5 * Math.sign(l) * Math.sqrt(Math.abs(l));
}
export function skyViewEl(v) {
  const s = (v - 0.5) * 2;
  return Math.sign(s) * s * s * (PI / 2);
}

// ---------------------------------------------------------------- public API
const tables = new Map(); // params → { transmittance, multiple scattering }
/**
 * Build the atmosphere for a sun direction (unit, towards the sun, y up) and a viewer altitude (m a.s.l.).
 * Returns LUTs + helpers. ~60–120 ms of CPU in total; `yieldFn` (async) is awaited between stages (and every
 * `rows` rows of the sky table) so the main thread is never blocked for long.
 */
export async function buildAtmosphere(sunDir, { viewerAltitude = 500, params = ATMO, yieldFn = null, rows = 32 } = {}) {
  const A = params;
  const y = async () => { if (yieldFn) await yieldFn(); };
  const sd = normalize3(sunDir);
  if (!tables.has(A)) tables.set(A, (async () => { // the same for every sun: built once
    const tl = buildTransmittance(A);
    await y();
    return { tl, ms: await buildMultiScattering(A, tl, y) };
  })());
  const { tl, ms } = await tables.get(A);
  await y();
  const hKm = viewerAltitude / 1000;
  // sky-view LUT, in a frame where the sun lies at azimuth 0 (x/z plane rotated): dir(az, el)
  const sunEl = Math.asin(clamp(sd[1], -1, 1));
  const sunLocal = [Math.cos(sunEl), Math.sin(sunEl), 0];
  const sky = new Float32Array(SV_W * SV_H * 3);
  for (let j = 0; j < SV_H; j++) {
    const el = skyViewEl((j + 0.5) / SV_H);
    const ce = Math.cos(el), se = Math.sin(el);
    for (let i = 0; i < SV_W; i++) {
      const az = ((i + 0.5) / SV_W) * PI;
      const d = [ce * Math.cos(az), se, ce * Math.sin(az)];
      sky.set(skyRadianceRaw(A, tl, ms, hKm, d, sunLocal), (j * SV_W + i) * 3);
    }
    if (j % rows === rows - 1) await y();
  }

  const rView = A.bottom + hKm;
  const rLake = A.bottom + A.lakeHazeBase / 1000;
  const muSun = sd[1];
  /** Solar irradiance (TOA = 1) arriving at altitude yM (m) — the sun's colour and strength there. */
  const sunIrradianceAt = (yM) => sunTransmittance(A, tl, A.bottom + yM / 1000, muSun);
  const sunGround = sunIrradianceAt(A.lakeHazeBase + 80);
  const msGround = sampleMultiScattering(A, ms, rLake + 0.08, muSun);

  /** Sky radiance (TOA = 1) in world direction dir (unit, y up) from the LUT. */
  const skyRadiance = skyLookup(sky, sd);
  /** Direct ray-marched radiance (no LUT) — for tests. */
  function skyRadianceExact(dir, altitudeM = viewerAltitude) {
    const dn = normalize3(dir);
    return skyRadianceRaw(A, tl, ms, altitudeM / 1000, dn, sd, 64);
  }
  // Cosine-weighted sky irradiance on a horizontal surface (TOA = 1), without the direct sun.
  let skyIrr = [0, 0, 0];
  {
    const N = 24, M = 48;
    for (let j = 0; j < N; j++) {
      const el = ((j + 0.5) / N) * (PI / 2);
      const w = Math.sin(el) * Math.cos(el) * (PI / 2 / N) * (2 * PI / M);
      for (let i = 0; i < M; i++) {
        const az = ((i + 0.5) / M) * 2 * PI;
        const d = [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
        skyIrr = add(skyIrr, scl(skyRadiance(d), w));
      }
    }
  }
  const out = {
    params: A,
    sunDir: sd,
    viewerAltitude,
    skyView: { data: sky, width: SV_W, height: SV_H },
    transmittance: tl,
    multiScattering: ms,
    /** Sun irradiance at the lake (TOA = 1): colour and strength of the DirectionalLight. */
    sunGround,
    /** Ψms at the lake: multiple-scattered radiance per unit scattering optical depth (TOA = 1). */
    msGround,
    skyIrradiance: skyIrr,
    sunIrradianceAt,
    skyRadiance,
    skyRadianceExact,
    /** Sun-disc radiance (TOA = 1) at the viewer, before limb darkening: E / Ω. */
    sunDiscRadiance: scl(sunTransmittance(A, tl, rView, muSun), 1 / (PI * SUN_ANGULAR_RADIUS ** 2)),
    aerial: (camPos, worldPos) => aerial(A, sd, sunGround, msGround, camPos, worldPos),
  };
  return out;
}

/** Sky radiance (TOA = 1) in world direction dir (unit, y up) from a sky-view table for the sun direction `sd`. */
export function skyLookup(sky, sd) {
  return (dir) => {
    const dn = normalize3(dir);
    return bilinearCentered(sky, SV_W, SV_H, azimuthFromSun(dn, sd) / PI, skyViewV(Math.asin(clamp(dn[1], -1, 1))));
  };
}

export const SUN_ANGULAR_RADIUS = 0.004675; // rad (0.268°)

function bilinearCentered(data, W, Hh, u, v) {
  // texel centres at (i + 0.5)/W, clamp-to-edge — same as GPU LinearFilter + ClampToEdge
  const x = clamp(u * W - 0.5, 0, W - 1), y = clamp(v * Hh - 0.5, 0, Hh - 1);
  return bilinear(data, W, Hh, x / (W - 1), y / (Hh - 1));
}

function normalize3(v) {
  const x = Array.isArray(v) ? v[0] : v.x, y = Array.isArray(v) ? v[1] : v.y, z = Array.isArray(v) ? v[2] : v.z;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Angle (0..π) between the horizontal projections of dir and the sun. */
export function azimuthFromSun(dir, sun) {
  const dl = Math.hypot(dir[0], dir[2]), sl = Math.hypot(sun[0], sun[2]);
  if (dl < 1e-6 || sl < 1e-6) return 0;
  return Math.acos(clamp((dir[0] * sun[0] + dir[2] * sun[2]) / (dl * sl), -1, 1));
}

// ---------------------------------------------------------------- aerial perspective (metres)
/**
 * ∫₀ᵈ exp(−(h(t) − base)/H) dt for a straight segment from height h0 to h1 (m), length d (m).
 * Closed form of the exponential height profile; mirrored in GLSL (skyLayer).
 */
export function layerDepth(h0, h1, d, H, base = 0) {
  const lo = Math.min(h0, h1), hi = Math.max(h0, h1);
  const x = (hi - lo) / H;
  const a = Math.exp(Math.min(30, -(lo - base) / H));
  if (x < 1e-4) return d * a * (1 - 0.5 * x);
  return d * a * (1 - Math.exp(-x)) / x;
}

/** Optical depths (per channel) between two world points (metres, y = m a.s.l.). */
export function opticalDepths(A, camPos, worldPos, lakeHaze = A.lakeHaze) {
  const dx = worldPos[0] - camPos[0], dy = worldPos[1] - camPos[1], dz = worldPos[2] - camPos[2];
  const d = Math.hypot(dx, dy, dz);
  const h0 = camPos[1], h1 = worldPos[1];
  const iR = layerDepth(h0, h1, d, A.rayleighH * 1000);
  const iM = layerDepth(h0, h1, d, A.mieH * 1000);
  const iH = layerDepth(h0, h1, d, A.lakeHazeH, A.lakeHazeBase);
  const tR = scl(A.rayleigh, iR / 1000);
  const tMs = (A.mieScattering * iM) / 1000 + lakeHaze * iH * A.lakeHazeAlbedo;
  const tMe = (A.mieExtinction * iM) / 1000 + lakeHaze * iH;
  return { d, dir: d > 0 ? [dx / d, dy / d, dz / d] : [0, 0, -1], tR, tMs, tMe };
}

/**
 * Aerial perspective between camera and a world point: { T (transmittance rgb), L (in-scattered radiance,
 * TOA = 1) }. Final colour = surface · T + L.
 */
export function aerial(A, sunDir, sunE, msE, camPos, worldPos, lakeHaze = A.lakeHaze) {
  const o = opticalDepths(A, camPos, worldPos, lakeHaze);
  const nu = o.dir[0] * sunDir[0] + o.dir[1] * sunDir[1] + o.dir[2] * sunDir[2];
  const pR = rayleighPhase(nu), pM = miePhase(nu, A.mieG);
  const T = [0, 0, 0], L = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const tau = o.tR[c] + o.tMe;
    T[c] = Math.exp(-tau);
    const S = (o.tR[c] * pR + o.tMs * pM) * sunE[c] + (o.tR[c] + o.tMs) * msE[c];
    L[c] = tau > 1e-9 ? (S * (1 - T[c])) / tau : 0;
  }
  return { T, L };
}

// ---------------------------------------------------------------- fast path (no LUTs)
/**
 * Sun irradiance and Ψms at the lake, computed directly (≈ 5 ms, synchronous). Used to build the aerial
 * perspective shader constants before any layer compiles; the LUT path (buildAtmosphere) agrees within ~2 %.
 */
export function groundLighting(sunDir, A = ATMO, altitudeM = A.lakeHazeBase + 80) {
  const sd = normalize3(sunDir);
  const r = A.bottom + altitudeM / 1000;
  const sunT = (rr, mu) => (hitsGround(A, rr, mu) ? [0, 0, 0] : transmittanceRaw(A, rr, mu, 24));
  const sunGround = sunT(r, sd[1]);
  // Ψms at (r, μs): same integral as buildMultiScattering, exact sun transmittance
  const sun = [Math.sqrt(Math.max(0, 1 - sd[1] * sd[1])), sd[1], 0];
  const iso = 1 / (4 * PI);
  const N = 48;
  let L2 = [0, 0, 0], fms = [0, 0, 0];
  for (let k = 0; k < N; k++) {
    const yy = 1 - (2 * (k + 0.5)) / N;
    const rr = Math.sqrt(1 - yy * yy), phi = k * 2.399963229728653;
    const d = [rr * Math.cos(phi), yy, rr * Math.sin(phi)];
    const ground = hitsGround(A, r, d[1]);
    const tMax = ground ? distToBottom(A, r, d[1]) : distToTop(A, r, d[1]);
    const steps = 14;
    let thr = [1, 1, 1], L = [0, 0, 0], f = [0, 0, 0], tPrev = 0;
    for (let s = 0; s < steps; s++) {
      const t1 = tMax * Math.pow((s + 1) / steps, 2);
      const dt = t1 - tPrev, t = tPrev + 0.5 * dt;
      tPrev = t1;
      const p = [d[0] * t, r + d[1] * t, d[2] * t];
      const rs = Math.hypot(p[0], p[1], p[2]);
      const muSs = (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / rs;
      const md = medium(A, rs - A.bottom);
      const sTot = add(md.sR, [md.sM, md.sM, md.sM]);
      const Ts = sunT(rs, muSs);
      const Tstep = expv(scl(md.ext, dt));
      for (let c = 0; c < 3; c++) {
        const e = Math.max(1e-9, md.ext[c]);
        L[c] += thr[c] * (sTot[c] * Ts[c] * iso) * (1 - Tstep[c]) / e;
        f[c] += thr[c] * sTot[c] * (1 - Tstep[c]) / e;
      }
      thr = mul(thr, Tstep);
    }
    if (ground) {
      const p = [d[0] * tMax, r + d[1] * tMax, d[2] * tMax];
      const rs = Math.hypot(p[0], p[1], p[2]);
      const muSs = (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / rs;
      L = add(L, scl(mul(thr, sunT(rs, muSs)), Math.max(0, muSs) * A.groundAlbedo / PI));
    }
    L2 = add(L2, scl(L, 1 / N));
    fms = add(fms, scl(f, 1 / N));
  }
  const msGround = [0, 1, 2].map((c) => L2[c] / Math.max(1e-6, 1 - fms[c]));
  return { sunDir: sd, sunGround, msGround };
}

// ---------------------------------------------------------------- misc helpers
export function luminance(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
export { v3 };

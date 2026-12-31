// Pure "game state → sound parameter" mappings. Node-safe (no Web Audio, no DOM).
export const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const unit = (v) => clamp(v, 0, 1);

/** Wind at the ears: none up to 11 km/h, a breath at 20, 1 at 58 km/h, a little more downhill. pitch = nose-up radians. */
export function wind(speed, pitch = 0) {
  const s = unit((Math.abs(fin(speed)) - 3) / 13);
  const downhill = unit(-fin(pitch) / 0.12) * unit((s - 0.3) / 0.4);
  return { gain: s ** 1.25 * (1 + 0.15 * downhill) };
}

/** Tyre roll noise. rough 0 (asphalt) … 1 (steps); rumble is the bump modulation depth and rate. */
export function tyre(speed, grounded = true, rough = 0) {
  const v = Math.abs(fin(speed)), r = unit(fin(rough));
  const s = unit(v / 12);
  const on = grounded && v > 0.2;
  return {
    gain: on ? (0.16 * s ** 0.8) * (1 + 1.2 * r) : 0,
    freq: 180 + 420 * s + 700 * r,
    depth: on ? 0.8 * r : 0,
    rate: clamp(v / 0.22, 4, 34), // one bump per paver
  };
}

/** Freewheel clicks per second (only when coasting forward). */
export function tickRate(speed, pedalling = false, braking = false) {
  const v = fin(speed);
  if (pedalling || braking || v < 0.6) return 0;
  return Math.min(42, (v / (2 * Math.PI * 0.35)) * 12);
}

/** Chain/pedal pulses per second (two per crank turn, matching bike-physics crankPerMetre). */
export function pedalRate(speed, pedalling = false) {
  if (!pedalling) return 0;
  return (Math.max(Math.abs(fin(speed)) * 1.07, 4) / (2 * Math.PI)) * 2;
}

export function squeal(speed, braking = false, grounded = true) {
  const v = Math.abs(fin(speed));
  const k = braking && grounded ? unit((v - 3.5) / 6) : 0;
  return { gain: 0.06 * k, freq: 2100 + 30 * clamp(v, 0, 15) };
}

/** The tyre on the ground: it rubs when one brakes, and scrapes when it slides (state.skid 0..1). */
export function scrub(speed, skid = 0, braking = false, grounded = true) {
  const v = Math.abs(fin(speed)), k = unit(fin(skid));
  return { gain: grounded ? 0.05 * (braking ? unit((v - 1.5) / 6) : 0) * (1 - k) + 0.3 * k * unit(v / 4) : 0, freq: 620 + 500 * k + 28 * clamp(v, 0, 15) };
}

export function motor(speed, boosting = false) {
  const v = Math.abs(fin(speed));
  return { gain: boosting ? 0.02 + 0.022 * unit(v / 12) : 0, freq: 210 + 48 * clamp(v, 0, 16) };
}

/** Lake lapping level 0..1 from horizontal distance to water (m) and height above the lake (m). */
export function lapping(shoreDist, heightAboveLake) {
  const d = fin(shoreDist, Infinity), h = fin(heightAboveLake, Infinity);
  return unit(1 - d / 130) * unit(1 - (h - 3) / 25);
}

/** Distant city hum: fuller in the centre, faint by the lake / at the edges. */
export function cityHum(x, z) {
  const d = Math.hypot(fin(x) + 150, fin(z) + 750); // ≈ St-François / Flon
  return 0.018 + 0.04 * unit(1 - d / 1400);
}

/** Paver roughness of an OSM way from roads.json. */
export function wayRoughness(w) {
  if (!w) return 0;
  if (w.steps || w.kind === 'steps') return 1;
  const s = w.surface;
  if (s === 'sett' || s === 'cobblestone' || s === 'unhewn_cobblestone') return 0.9;
  if (s === 'gravel' || s === 'fine_gravel' || s === 'pebblestone') return 0.65;
  if (s === 'paving_stones' || s === 'wood' || s === 'concrete:plates') return 0.45;
  if (!s && w.kind === 'pedestrian') return 0.45;
  return 0;
}

/** While Noélie talks the tyres rumble less on cobbles, so that she is understood at speed too; asphalt stays as it is. */
export const behindHer = (rough) => 1 - 0.6 * unit(fin(rough));
/** How hard a landing sounds, 0..1, from the speed into the ground (m/s): a kerb nothing, a hop (3.1) a soft thud, down some steps a knock. */
export const land = (v) => (fin(v) < 1 ? 0 : clamp(0.08 + (fin(v) - 1) / 11, 0, 1));
/** How hard a hit sounds, 0..1: the speed into the wall. lastHit = { speed, angle } of bike-physics (angle π/2: head-on). Leaning along a wall is silent. */
export function knock(hit) {
  const into = fin(hit?.speed) * Math.sin(clamp(fin(hit?.angle), 0, Math.PI / 2));
  return into < 1.2 ? 0 : clamp(0.15 + (into - 1.2) / 8, 0, 1);
}

// The wind at the rider's ears: no hiss. A deep, soft buffeting that grows with the speed, and in the gusts a little rush of air above it.
// Both layers read one long stereo bed of pink noise. Left and right differ, so the wind is around the head and not in the middle of it,
// and the layers read the bed at different speeds, so nothing comes back while one listens.
import { clamp, fin } from './mapping.js';

export const BED_SECONDS = 9;
const BED_RATE = 24000;     // nothing above 2 kHz is left of it, so half the usual rate is plenty
const FADE_SECONDS = 0.5;   // the end of the bed runs into its beginning
const BODY = 0.8, AIR = 0.32;

/** Pink noise (each octave as strong as the next), written into `out` so that it loops without a seam. */
export function pinkLoop(out, fade, seed) {
  const n = out.length;
  let a = 0, b = 0, c = 0;
  for (let i = -4000; i < n + fade; i++) {
    seed = (seed * 16807) % 2147483647;
    const w = (seed / 2147483647) * 2 - 1;
    a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913;
    if (i < 0) continue;       // the slow part of the filter fills first
    const x = 0.1 * (a + b + c + w * 0.1848);
    if (i < fade) out[i] = x * Math.sin((Math.PI / 2) * (i / fade));
    else if (i < n) out[i] = x;
    else out[i - n] += x * Math.cos((Math.PI / 2) * ((i - n) / fade));
  }
  return out;
}

/** The nodes: bed → filters → level of each layer → balance → `to`. */
export function createWindVoice(ac, { count, gain, filter }, to) {
  const rate = Math.min(BED_RATE, ac.sampleRate), fade = Math.round(rate * FADE_SECONDS);
  const bed = ac.createBuffer(2, Math.round(rate * BED_SECONDS), rate);
  for (let ch = 0; ch < 2; ch++) pinkLoop(bed.getChannelData(ch), fade, 4711 + 90001 * ch);
  const read = (speed, at, into) => {
    const s = count(ac.createBufferSource());
    s.buffer = bed; s.loop = true; s.playbackRate.value = speed; s.connect(into); s.start(0, at);
  };
  const pan = count(ac.createStereoPanner()); pan.connect(to);
  const bodyG = gain(0, pan), rumble = filter('highpass', 55, 0.5, bodyG), bodyF = filter('lowpass', 200, 0.4, rumble);
  const airG = gain(0, pan), soft = filter('lowpass', 1500, 0.4, airG), airF = filter('bandpass', 500, 0.5, soft);
  read(0.87, 0, bodyF); read(1.09, BED_SECONDS * 0.43, airF);
  return { body: { g: bodyG, f: bodyF }, air: { g: airG, f: airF }, pan };
}

/** A value 0 … 1 that wanders to a new place every lo … hi seconds, never in a beat. */
function wander(random, lo, hi, tau) {
  let v = 0.5, to = 0.5, left = 0;
  return (dt) => {
    left -= dt;
    if (left <= 0) { left = lo + (hi - lo) * random(); to = random(); }
    return (v += (to - v) * Math.min(1, dt / tau));
  };
}

/** Wind level 0 … 1 (mapping.js) → levels and pitch of the two layers: slow gusts, now more left, now more right, and a small quick flutter at speed. */
export function createGusts(random = Math.random) {
  const gust = wander(random, 1.6, 5.5, 1.2), flutter = wander(random, 0.1, 0.4, 0.08), side = wander(random, 2, 7, 2);
  return (dt, level) => {
    const l = clamp(fin(level), 0, 1.25), g = gust(dt), q = (flutter(dt) - 0.5) * Math.min(1, l), s = side(dt) - 0.5;
    return {
      body: BODY * l * (0.75 + 0.5 * g) * (1 + 0.4 * q), bodyF: (150 + 200 * l) * (0.88 + 0.24 * g),
      air: AIR * l * (0.3 + 1.3 * g * g) * (1 + 0.6 * q), airF: (380 + 320 * l) * (0.85 + 0.3 * g),
      pan: 0.6 * s,
    };
  };
}

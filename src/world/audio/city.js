// Pure helpers for the street soundscape. Node-safe (no Web Audio).
import { clamp, fin } from './mapping.js';

export const DIESEL_LINES = new Set(['13', '16', '17', '18', '19', '24', '60']);

/** Distance gain: full inside `ref`, ~1/d beyond, faded to 0 at `range`. */
export function attenuation(d, ref, range) {
  if (!(d < range)) return 0;
  return (ref / Math.max(ref, d)) * clamp((range - d) / (range * 0.35), 0, 1);
}

/** Stereo position of (dx, dz) for a listener whose right-hand vector is (rx, rz). */
export function panOf(dx, dz, rx, rz) {
  return clamp(fin((dx * rx + dz * rz) / (Math.hypot(dx, dz) + 3)), -1, 1) * 0.85;
}

/** Continuous voice of a vehicle: two oscillators + filtered noise. */
export function vehicleTone(kind, speed) {
  const v = clamp(Math.abs(fin(speed)), 0, 40);
  if (kind === 'diesel') {
    const f = 36 + ((v % 4.5) / 4.5) * 28 + v * 2.2; // revs climb, then a gear change
    return { a: 'sawtooth', af: f, ag: 0.16, b: 'square', bf: f * 0.5, bg: 0.08, nf: 180 + 35 * v, ng: 0.25 + 0.02 * v };
  }
  if (kind === 'trolley') {
    return { a: 'triangle', af: 100, ag: 0.14, b: 'sine', bf: 330 + 75 * v, bg: v > 0.3 ? 0.05 + 0.004 * v : 0.008, nf: 240 + 50 * v, ng: 0.04 + 0.035 * Math.min(v, 12) };
  }
  if (kind === 'rubber') { // m2 on tyres: motor whine over a soft broad roar
    return { a: 'sine', af: 140 + 48 * v, ag: v > 0.3 ? 0.11 : 0.02, b: 'sine', bf: 283 + 97 * v, bg: v > 0.3 ? 0.035 : 0, nf: 300 + 55 * v, ng: 0.04 + 0.05 * Math.min(v, 14) };
  }
  // steel wheels: m1, tram, SBB (a standing train hums)
  return { a: 'triangle', af: v > 0.3 ? 80 + 14 * v : 100, ag: 0.12, b: 'sine', bf: 620 + 60 * v, bg: v > 0.3 ? 0.012 : 0.004, nf: 350 + 90 * v, ng: 0.02 + 0.06 * Math.min(v, 14) };
}

/** A car going by: the rush of its tyres, and the engine mostly when it pulls away. closing = m/s towards the listener (Doppler). Standing: nothing. */
export function carTone(speed, accel = 0, closing = 0) {
  const v = clamp(Math.abs(fin(speed)), 0, 25), on = clamp((v - 0.4) / 1.5, 0, 1), k = 343 / (343 - clamp(fin(closing), -30, 30));
  return {
    road: 0.24 * (v / 14) ** 1.4 * on, roadF: (300 + 26 * v) * k,
    engine: on * (0.03 + 0.08 * clamp(fin(accel) / 1.5, 0, 1)), engineF: (48 + (v % 5.5) * 7 + 1.5 * v) * k,
  };
}

export const RANGE = { diesel: [7, 90], trolley: [6, 70], rubber: [9, 120], steel: [9, 130], sbb: [16, 220] };

/** Strokes the cathedral rings for an hour 0..23. */
export const strokes = (hour) => (((Math.floor(hour) % 12) + 12) % 12) || 12;

/** Crowd murmur 0..1 from the number of people close by. */
export const murmur = (people) => clamp((fin(people) - 3) / 45, 0, 1) ** 0.7;

/** Nearest point on the quay segments (quays.bin: int16 [x0, z0, x1, z1 (5 cm), top]). */
export function nearestQuay(rec, x, z, max = 200) {
  let best = max * max, bx = 0, bz = 0;
  for (let o = 0; o + 4 < rec.length; o += 5) {
    const mx = (rec[o] + rec[o + 2]) * 0.025, mz = (rec[o + 1] + rec[o + 3]) * 0.025;
    const d = (mx - x) ** 2 + (mz - z) ** 2;
    if (d < best) { best = d; bx = mx; bz = mz; }
  }
  return best < max * max ? { x: bx, z: bz, dist: Math.sqrt(best) } : null;
}

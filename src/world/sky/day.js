// The afternoon goes on while one rides: the sun sinks from where it stands at the start to the golden hour, and stays there.
// Owner: sky agent. Pure (no three.js): test/day.test.js.
//
// `late` (0 … 1) is how far the sun is on its way. Everything that depends on the sun follows from it, in JS here and in GLSL (chunks.js: SKY_LATE):
// its direction is the straight mix of both ends (sunAt), its strength and colour a curve through three points (through3).
// Scattering for one sun takes ~100 ms, so a few skies are computed ahead in small pieces (skyKeys) and the ones between are mixed (mixSkies).
import { buildAtmosphere, skyLookup } from './atmosphere.js';
import { sunDirection } from './math.js';

export const DAY = {
  start: { azimuth: 235, elevation: 30 }, // ° clockwise from north, ° above the horizon: a late afternoon in early summer
  end: { azimuth: 277, elevation: 13 }, // golden hour: long shadows, and the sun still reaches the streets that run west
  minutes: 20, // of riding from one to the other
  keys: 5, // skies computed ahead
};

const v = ({ azimuth, elevation }) => { const d = sunDirection(azimuth, elevation); return [d.x, d.y, d.z]; };
export const SUN_START = v(DAY.start), SUN_END = v(DAY.end);

/** Unit vector to the sun at `late`. */
export function sunAt(late) {
  const d = SUN_START.map((a, i) => a + (SUN_END[i] - a) * late), l = Math.hypot(...d);
  return d.map((a) => a / l);
}

/** How late it is after `seconds` of riding: sets off and arrives gently. */
export function lateAfter(seconds) {
  const x = Math.min(1, Math.max(0, seconds / (DAY.minutes * 60)));
  return x * (1 + x * (1 - x)); // slope 1 at the start, 0 at the end
}

/** ?sun=start | golden | 0…1: a sun that stands still, for pictures and tools. null: it moves. */
export function heldSun(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value === 'golden') return 1;
  if (value === 'start') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
}

/** Coefficients [c0, c1, c2] of c0 + late·(c1 + late·c2) through the values at 0, ½ and 1 (per channel). */
export function through3(a, m, b) {
  return [a.slice(), a.map((x, i) => 4 * m[i] - 3 * x - b[i]), a.map((x, i) => 2 * x + 2 * b[i] - 4 * m[i])];
}
export const at3 = (c, late) => c[0].map((x, i) => x + late * (c[1][i] + late * c[2][i]));

/** One sky computed ahead. */
export async function skyKey(late, opts) { return { late, ...(await buildAtmosphere(sunAt(late), opts)) }; }

/** The sky between two computed ones. The table is laid out from the sun's own azimuth, so mixing moves no feature sideways. */
export function mixSkies(a, b, late) {
  const k = b.late > a.late ? Math.min(1, Math.max(0, (late - a.late) / (b.late - a.late))) : 0;
  const mix3 = (p, q) => p.map((x, i) => x + (q[i] - x) * k);
  const { width, height } = a.skyView, data = new Float32Array(a.skyView.data.length), p = a.skyView.data, q = b.skyView.data;
  for (let i = 0; i < data.length; i++) data[i] = p[i] + (q[i] - p[i]) * k;
  const sunDir = sunAt(late);
  return {
    late, sunDir, skyView: { data, width, height },
    sunGround: mix3(a.sunGround, b.sunGround), msGround: mix3(a.msGround, b.msGround), skyIrradiance: mix3(a.skyIrradiance, b.skyIrradiance),
    sunDiscRadiance: mix3(a.sunDiscRadiance, b.sunDiscRadiance), skyRadiance: skyLookup(data, sunDir),
  };
}

/** The mixed sky at `late` from the keys there are (sorted), null while the ones around it are missing. */
export function skyAt(keys, late) {
  for (let i = 0; i < keys.length; i++) {
    if (Math.abs(keys[i].late - late) < 1e-6) return mixSkies(keys[i], keys[i], late);
    if (keys[i].late > late) return i ? mixSkies(keys[i - 1], keys[i], late) : null;
  }
  return null;
}

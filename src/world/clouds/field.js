// Clouds: numbers and pure functions (no three, Node-safe, tested in test/clouds.test.js). Owner: clouds agent.
//
// The clouds are photographed: public/data/clouds/fair.webp holds cloud cover and cloud brightness of a CC0 sky photo
// (Poly Haven, see fair.json), cut from its sky by pipeline/clouds/build_sky.py. One grey picture, WIDTH × 2·ROWS:
//   upper half  cover, horizon at the top edge, zenith in the middle
//   lower half  sqrt(brightness / bmax), mirrored: zenith in the middle, horizon at the bottom edge
// Columns run clockwise from the photo's sun; rows are denser towards the horizon, where clouds are small.

export const PICTURE = { file: 'clouds/fair.webp', width: 4096, rows: 896, e0: -1, pow: 1.5, bmax: 2 }; // = fair.json

export const CLOUDS = {
  /** ° clockwise from the photo's sun to the spot that faces our sun: a gap between two clouds. */
  facing: -5,
  /** ° per second, clockwise: a cloud 5 km away in a 3 m/s wind. */
  drift: 0.012,
  /** Heights are read at tan(h) · lift: above 1 the clouds stand lower, as if farther away. */
  lift: 1.05,
  radius: 57000, // m, inside the 60 km far plane: every mountain hides the clouds behind it
  height: 1600, // m above the lake, for the haze in front of a cloud
  far: 42000, // m, longest haze path
  sunGain: 0.17, // radiance of a white cloud side-on to the sun / illuminance of the sun
  ambient: 0.45, // share of the sky's own light
  fadeIn: 1.5, // s, when the picture arrives after the first frame
};

const RAD = Math.PI / 180;

/** World direction → { u (0..1, wraps), v (0 horizon … 1 zenith) } in the picture. Same maths as the shader. */
export function pictureUv(dx, dy, dz, sunAz, drift = 0, P = PICTURE, C = CLOUDS) {
  const l = Math.hypot(dx, dy, dz) || 1, y = dy / l;
  const el = Math.atan2(y * C.lift, Math.max(Math.hypot(dx, dz) / l, 1e-6)) / RAD;
  const v = Math.min(1, Math.max(0, (el - P.e0) / (90 - P.e0))) ** (1 / P.pow);
  const u = (Math.atan2(dx, -dz) - sunAz - drift) / (2 * Math.PI) + C.facing / 360;
  return { u: u - Math.floor(u), v };
}

/** Azimuth of a direction, radians clockwise from north (−z). */
export const azimuth = (d) => Math.atan2(d.x, -d.z);

/** Dome of unit directions from just below the horizon to the zenith (rings denser near the horizon). */
export function domeDirections(segs = 48, rings = 14, minElevDeg = -1.5) {
  const pos = [], idx = [], e0 = minElevDeg * RAD, W = segs + 1;
  for (let r = 0; r <= rings; r++) {
    const e = e0 + (Math.PI / 2 - e0) * (r / rings) ** 1.6;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      pos.push(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a));
    }
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = r * W + s, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { positions: new Float32Array(pos), index: new Uint16Array(idx) };
}

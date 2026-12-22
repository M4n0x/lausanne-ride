// Coordinate helpers. Pure functions, no DOM / three.js — safe in Node.
// Runtime conversions use swisstopo's published approximate formulas (≈1 m accuracy).
// Pipelines must use pyproj (EPSG:4326 -> EPSG:2056) for exact results.
import { CONFIG } from './config.js';

const { origin, bounds, chunk } = CONFIG;

export function lv95ToLocal(e, n) {
  return { x: e - origin.e, z: origin.n - n };
}

export function localToLv95(x, z) {
  return { e: x + origin.e, n: origin.n - z };
}

/** WGS84 degrees -> LV95 metres (swisstopo approximate formula). */
export function wgs84ToLv95(lat, lon) {
  const phi = (lat * 3600 - 169028.66) / 10000;
  const lam = (lon * 3600 - 26782.5) / 10000;
  const e = 2600072.37 + 211455.93 * lam - 10938.51 * lam * phi - 0.36 * lam * phi * phi - 44.54 * lam ** 3;
  const n = 1200147.07 + 308807.95 * phi + 3745.25 * lam * lam + 76.63 * phi * phi
    - 194.56 * lam * lam * phi + 119.79 * phi ** 3;
  return { e, n };
}

/** LV95 metres -> WGS84 degrees (swisstopo approximate formula). */
export function lv95ToWgs84(e, n) {
  const y = (e - 2600000) / 1e6;
  const x = (n - 1200000) / 1e6;
  const lam = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3;
  const phi = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x ** 3;
  return { lat: (phi * 100) / 36, lon: (lam * 100) / 36 };
}

export const wgs84ToLocal = (lat, lon) => {
  const { e, n } = wgs84ToLv95(lat, lon);
  return lv95ToLocal(e, n);
};

export const localToWgs84 = (x, z) => {
  const { e, n } = localToLv95(x, z);
  return lv95ToWgs84(e, n);
};

export function inBounds(x, z, margin = 0) {
  return x >= bounds.xMin + margin && x <= bounds.xMax - margin && z >= bounds.zMin + margin && z <= bounds.zMax - margin;
}

/** Chunk indices containing local point (x, z); may be out of range near/outside the edges. */
export function chunkOf(x, z) {
  return { cx: Math.floor((x - bounds.xMin) / chunk.size), cz: Math.floor((z - bounds.zMin) / chunk.size) };
}

export function chunkBounds(cx, cz) {
  const x0 = bounds.xMin + cx * chunk.size;
  const z0 = bounds.zMin + cz * chunk.size;
  return { x0, z0, x1: x0 + chunk.size, z1: z0 + chunk.size };
}

export function* allChunks() {
  for (let cz = 0; cz < chunk.rows; cz++) for (let cx = 0; cx < chunk.cols; cx++) yield { cx, cz };
}

/** Heading (radians clockwise from north) -> unit direction {x, z}. */
export const headingToDir = (h) => ({ x: Math.sin(h), z: -Math.cos(h) });

/** Direction (dx, dz) -> heading (radians clockwise from north). */
export const dirToHeading = (dx, dz) => Math.atan2(dx, -dz);

export function wrapAngle(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

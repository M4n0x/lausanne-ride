// Lake Geneva water mask — Node-safe (no three.js, no DOM). Owner: water agent.
//
// public/data/water/mask.bin.gz is a u8 grid of the signed distance to the real shoreline of the
// open lake (+ in the water, − on land), built by pipeline/water/build_mask.py from a flood fill of
// the heightfield (harbour basins connected to the lake are water, inland hollows are not).
// Outside the grid the nearest edge sample is used (south edge = open lake).

/** Water is drawn where the signed distance is above this (m): reaches the first land vertex. */
export const WATER_EDGE = -1.0;

export async function loadWaterMask(assets, base = 'water/') {
  const meta = await assets.loadJSON(`${base}meta.json`);
  const buf = await assets.loadBinary(`${base}${meta.file}`);
  const data = new Uint8Array(buf);
  if (data.length !== meta.cols * meta.rows) {
    throw new Error(`water mask size mismatch: ${data.length} vs ${meta.cols}x${meta.rows}`);
  }
  return createWaterMask(meta, data);
}

export function createWaterMask(meta, data) {
  const { cols, rows, res, x0, z0 } = meta;
  const { scale, offset } = meta.encoding;
  const at = (i, j) => {
    if (i < 0) i = 0; else if (i > cols - 1) i = cols - 1;
    if (j < 0) j = 0; else if (j > rows - 1) j = rows - 1;
    return data[j * cols + i];
  };
  /** Signed distance to the shoreline in metres (bilinear, clamped to the grid edge). */
  function signedDistance(x, z) {
    const gx = (x - x0) / res, gz = (z - z0) / res;
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const v = (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz)
      + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
    return (v - offset) / scale;
  }
  return {
    meta, data, cols, rows, res, x0, z0,
    signedDistance,
    isWater: (x, z) => signedDistance(x, z) > WATER_EDGE,
  };
}

export default loadWaterMask;

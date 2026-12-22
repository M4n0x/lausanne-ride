// Lake Geneva water mask — Node-safe (no three.js, no DOM). Owner: water agent.
//
// public/data/water/mask.bin.gz is a u8 grid of the signed distance to the real shoreline of the
// open lake (+ in the water, − on land), built by pipeline/water/build_mask.py from a flood fill of
// the heightfield (harbour basins connected to the lake are water, inland hollows are not).
// Beyond the core grid, ring.bin.gz (same encoding, 10 m, the horizon layer's context ring
// x,z ∈ [−5120, 5120]) gives the lake on the horizon ring's own lake bed; beyond the ring
// everything counts as water (the far backdrop's land sits above lake level and hides it).

/** Water is drawn where the signed distance is above this (m): reaches the first land vertex. */
export const WATER_EDGE = -1.0;
/** Same on the 10 m ring grid. */
export const RING_EDGE = -5.0;
/** Signed distance reported beyond the ring. */
export const OPEN_SD = 200;

export async function loadWaterMask(assets, base = 'water/') {
  const meta = await assets.loadJSON(`${base}meta.json`);
  const buf = await assets.loadBinary(`${base}${meta.file}`);
  const data = new Uint8Array(buf);
  if (data.length !== meta.cols * meta.rows) {
    throw new Error(`water mask size mismatch: ${data.length} vs ${meta.cols}x${meta.rows}`);
  }
  let ring = null;
  if (meta.ring) {
    const rb = new Uint8Array(await assets.loadBinary(`${base}${meta.ring.file}`));
    if (rb.length !== meta.ring.cols * meta.ring.rows) throw new Error('water ring mask size mismatch');
    ring = createGrid({ ...meta.ring, encoding: meta.encoding }, rb);
  }
  return createWaterMask(meta, data, ring);
}

/** Bilinear signed-distance lookup on one u8 grid. */
export function createGrid(meta, data) {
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
  const inside = (x, z) => x >= x0 && z >= z0 && x <= x0 + (cols - 1) * res && z <= z0 + (rows - 1) * res;
  return { meta, data, cols, rows, res, x0, z0, signedDistance, inside };
}

export function createWaterMask(meta, data, ring = null) {
  const core = createGrid(meta, data);
  /** Signed distance (m) and the edge threshold that applies at (x, z). */
  function sample(x, z) {
    if (core.inside(x, z) || !ring) return [core.signedDistance(x, z), WATER_EDGE];
    if (ring.inside(x, z)) return [ring.signedDistance(x, z), RING_EDGE];
    return [OPEN_SD, RING_EDGE];
  }
  return {
    ...core, ring, core,
    signedDistance: (x, z) => sample(x, z)[0],
    isWater: (x, z) => { const [sd, edge] = sample(x, z); return sd > edge; },
  };
}

export default loadWaterMask;

// Building colliders — one ground footprint ring per building (courtyards stay open: rings with
// holes are pre-split by the pipeline; building passages / open ground floors are already cut out).
// Node-safe: no three.js, no DOM (the headless robot loads this).
//
// Data: public/data/buildings/footprints.bin.gz (pipeline/buildings/build.py)
//   'CMF1' | u32 ringCount | per ring: u32 buildingId, f32 yMin, f32 yMax, u32 n, n × (f32 x, f32 z)

import { loadMaybeGz } from './load.js';

export const FOOTPRINTS_FILE = 'buildings/footprints.bin.gz';

/** Parse footprints.bin → [{ id, yMin, yMax, ring: Float32Array [x0,z0,x1,z1,...] }] */
export function parseFootprints(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMF1') throw new Error(`buildings footprints: bad magic ${magic}`);
  const count = dv.getUint32(4, true);
  const out = new Array(count);
  let o = 8;
  for (let k = 0; k < count; k++) {
    const id = dv.getUint32(o, true);
    const yMin = dv.getFloat32(o + 4, true);
    const yMax = dv.getFloat32(o + 8, true);
    const n = dv.getUint32(o + 12, true);
    o += 16;
    const ring = new Float32Array(2 * n);
    for (let i = 0; i < 2 * n; i++) ring[i] = dv.getFloat32(o + 4 * i, true);
    o += 8 * n;
    out[k] = { id, yMin, yMax, ring };
  }
  return out;
}

export async function registerColliders(world, { assets }) {
  const rings = parseFootprints(await loadMaybeGz(assets, FOOTPRINTS_FILE));
  let n = 0;
  for (const r of rings) {
    if (world.addPolygon(r.ring, { yMin: r.yMin, yMax: r.yMax, kind: 'building', id: `building:${r.id}` }) >= 0) n++;
  }
  return { polygons: n };
}

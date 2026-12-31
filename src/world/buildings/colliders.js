// Building colliders — ground-level footprint rings per building (pipeline/buildings/build.py):
// the swisstopo outline minus courtyards, roof plazas / buried parts, lifted floors, building passages
// and pavements under eaves (see the pipeline README, "Colliders").
// Node-safe: no three.js, no DOM (the headless robot loads this).
//
// Data: public/data/buildings/footprints.bin.gz
//   'CMF1' | u32 ringCount | per ring: u32 buildingId, f32 yMin, f32 yMax, u32 n, n × (f32 x, f32 z)
//
// Rings of one footprint can share edges (polygons with holes are split into simple rings). Such an edge
// has the same building on both sides, so it gets no wall: only the outline blocks, and split seams
// never act as walls. Edges between two different buildings keep their walls (heights differ).

import { loadMaybeGz } from './load.js';

export const FOOTPRINTS_FILE = 'buildings/footprints.bin.gz';
// Walkways across roofs that are the real walking surface (plazas / terraces on buildings dug into the
// slope): decks at roof height, the collider is cut out underneath. { decks: [{ building, way, width,
// pts: [[x, y, z], ...] }], holds: [[building, x, z, dx, dz (cm), foot, height (dm)], ...] }
// holds: walls and posts that are drawn outside the rings (pipeline/buildings/holds.mjs)
export const ROOFWAYS_FILE = 'buildings/roofways.json';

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

const q = (v) => Math.round(v * 100);
// directed edge key (end points rounded to 1 cm)
const dirKey = (id, x0, z0, x1, z1) => `${id}:${q(x0)},${q(z0)}|${q(x1)},${q(z1)}`;
const edgeKey = (id, x0, z0, x1, z1) => {
  const a = `${q(x0)},${q(z0)}`, b = `${q(x1)},${q(z1)}`;
  return a < b ? `${id}:${a}|${b}` : `${id}:${b}|${a}`;
};

function ringSign(r) {
  let a = 0;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1];
  return a >= 0 ? 1 : -1;
}

/** Rings of one building share a wall only when they start at the same level: under a house on columns (its upper ring starts at the first floor) the wall behind stays. */
const own = (r) => `${r.id}:${Math.round(r.yMin)}`;
/** Seams: edges two rings of the same building share with opposite orientation (adjacent pieces; a
 *  duplicated ring runs the same way and keeps its walls) → Set of undirected keys. */
export function sharedEdges(rings) {
  const seen = new Set();
  const shared = new Set();
  for (const r of rings) {
    const n = r.ring.length / 2;
    const sg = ringSign(r.ring);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      let x0 = r.ring[2 * i], z0 = r.ring[2 * i + 1], x1 = r.ring[2 * j], z1 = r.ring[2 * j + 1];
      if (sg < 0) [x0, z0, x1, z1] = [x1, z1, x0, z0];   // as if every ring ran the same way round
      if (seen.has(dirKey(own(r), x1, z1, x0, z0))) shared.add(edgeKey(own(r), x0, z0, x1, z1));
      seen.add(dirKey(own(r), x0, z0, x1, z1));
    }
  }
  return shared;
}

async function loadFootprints(assets) {
  // Node only: BUILDINGS_FOOTPRINTS=<file> lets the robot compare an alternative collider file.
  const alt = typeof process !== 'undefined' && typeof window === 'undefined' ? process.env?.BUILDINGS_FOOTPRINTS : null;
  if (alt) {
    const fsName = 'node:fs', zlibName = 'node:zlib'; // variables: keep bundlers away from Node built-ins
    const fs = await import(/* @vite-ignore */ fsName);
    const zlib = await import(/* @vite-ignore */ zlibName);
    const b = zlib.gunzipSync(fs.readFileSync(alt));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  return loadMaybeGz(assets, FOOTPRINTS_FILE);
}

export async function registerColliders(world, { assets }) {
  const rings = parseFootprints(await loadFootprints(assets));
  const shared = sharedEdges(rings);
  let n = 0;
  let walls = 0;
  for (const r of rings) {
    const opts = { yMin: r.yMin, yMax: r.yMax, kind: 'building', id: `building:${r.id}` };
    if (world.addPolygon(r.ring, { ...opts, walls: false }) < 0) continue;
    n++;
    const m = r.ring.length / 2;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      const x0 = r.ring[2 * i], z0 = r.ring[2 * i + 1], x1 = r.ring[2 * j], z1 = r.ring[2 * j + 1];
      if (shared.has(edgeKey(own(r), x0, z0, x1, z1))) continue;
      world.addWall(x0, z0, x1, z1, opts);
      walls++;
    }
  }
  let decks = 0;
  const alt = typeof window === 'undefined' && typeof process !== 'undefined' && process.env?.BUILDINGS_FOOTPRINTS;
  const rw = alt ? null : await assets.loadJSON(ROOFWAYS_FILE).catch(() => null);
  for (const d of rw?.decks ?? []) {
    if (d.pts.length < 2) continue;
    world.addDeck(d.pts.map((p) => ({ x: p[0], y: p[1], z: p[2] })), d.width,
      { kind: 'roof', id: `roofway:${d.way}` });
    decks++;
  }
  for (const [id, x, z, dx, dz, y, h] of rw?.holds ?? []) {
    world.addWall(x / 100, z / 100, (x + dx) / 100, (z + dz) / 100, { yMin: y / 10, yMax: (y + h) / 10, kind: 'building', id: `hold:${id}` });
  }
  return { polygons: n, walls, sharedEdges: shared.size, decks, holds: rw?.holds?.length ?? 0 };
}

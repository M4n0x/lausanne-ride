// Splits a big static mesh into square tiles, so the camera and each shadow cascade skip what they don't see. Owner: perf.
import { drain } from './slice.js';

/** → array of BufferGeometry, one per `size` m tile (triangles by centroid, vertices copied, bounds set). */
export const tileGeometry = (THREE, geometry, size) => drain(tileSteps(THREE, geometry, size));

/** The same in pieces: await run(tileSteps(…)) (core/slice.js). */
export function* tileSteps(THREE, geometry, size = 250) {
  const idx = geometry.index.array, P = geometry.attributes.position.array, names = Object.keys(geometry.attributes);
  const tiles = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const key = `${Math.floor((P[a] + P[b] + P[c]) / 3 / size)},${Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / size)}`;
    let list = tiles.get(key);
    if (!list) tiles.set(key, (list = []));
    list.push(idx[t], idx[t + 1], idx[t + 2]);
    if (t % 30000 === 0) yield;
  }
  const remap = new Int32Array(P.length / 3), out = [];
  for (const list of tiles.values()) {
    remap.fill(-1);
    const verts = [];
    const index = new Uint32Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (remap[v] < 0) { remap[v] = verts.length; verts.push(v); }
      index[i] = remap[v];
    }
    const g = new THREE.BufferGeometry();
    for (const n of names) {
      const src = geometry.attributes[n], s = src.itemSize, arr = new src.array.constructor(verts.length * s);
      for (let i = 0; i < verts.length; i++) for (let k = 0; k < s; k++) arr[i * s + k] = src.array[verts[i] * s + k];
      g.setAttribute(n, new THREE.BufferAttribute(arr, s, src.normalized));
    }
    g.setIndex(new THREE.BufferAttribute(verts.length > 65535 ? index : new Uint16Array(index), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    out.push(g);
    yield;
  }
  return out;
}

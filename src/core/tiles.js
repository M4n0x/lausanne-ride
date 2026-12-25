// Splits a big static mesh into square tiles, so the camera and each shadow cascade skip what they don't see. Owner: perf.
import { drain } from './slice.js';

/** → array of BufferGeometry, one per `size` m tile (triangles by centroid, vertices copied, bounds set). */
export const tileGeometry = (THREE, geometry, size) => drain(tileSteps(THREE, geometry, size));

/** Eight sectors round the middle of the map, for what lies all round the town: `size` of tileSteps. */
export const sector = (x, z) => Math.floor((Math.atan2(z, x) / Math.PI + 1) * 4) % 8;

/**
 * Puts the index of `geometry` in order by tiles (`size` as in tileSteps), nothing is copied: run(runSteps(…)).
 * → [{ start, count, box }]: where each tile lies in the index, for pieces()
 */
export function* runSteps(THREE, geometry, size) {
  const idx = geometry.index.array, P = geometry.attributes.position.array, tiles = new Map(), key = keyBy(size), out = [], v = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, k = key((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    let tile = tiles.get(k);
    if (!tile) tiles.set(k, (tile = { list: [], box: new THREE.Box3() }));
    tile.list.push(idx[t], idx[t + 1], idx[t + 2]);
    for (const q of [a, b, c]) tile.box.expandByPoint(v.set(P[q], P[q + 1], P[q + 2]));
    if (t % 30000 === 0) yield;
  }
  const index = new idx.constructor(idx.length);
  let start = 0;
  for (const { list, box } of tiles.values()) { index.set(list, start); out.push({ start, count: list.length, box }); start += list.length; }
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

const cut = new Set();   // groups made by pieces()

/**
 * A mesh as a group of its name that is drawn as a whole or in pieces, `runs` of its index (runSteps). All share its buffers. children[0] = the whole.
 * The picture is the same either way: choosePieces() takes what costs less.
 */
export function pieces(THREE, mesh, runs) {
  const g = new THREE.Group(), { geometry } = mesh;
  g.name = mesh.name;
  mesh.name += ':all';
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  g.add(mesh);
  runs.forEach(({ start, count, box }, i) => {
    const part = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(geometry.attributes)) part.setAttribute(n, a);
    part.setIndex(geometry.index);
    part.setDrawRange(start, count);
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, mesh.material);
    m.name = `${g.name}:${i}`;
    for (const k of ['castShadow', 'receiveShadow', 'renderOrder', 'matrixAutoUpdate', 'onBeforeRender']) m[k] = mesh[k];
    m.layers.mask = mesh.layers.mask;
    m.visible = false;
    g.add(m);
  });
  cut.add(g);
  geometry.addEventListener('dispose', () => cut.delete(g));
  return g;
}

/**
 * Once per frame: from the air nearly every piece is in the picture, and 16 draw calls cost more than the few triangles they save (3 % of the frame
 * over the lake). More than half of the triangles in the picture: the whole. Not while riding: the two finer shadow maps then cover a small part of the
 * town and take only the pieces there.
 */
export function choosePieces(frustum, riding) {
  for (const { children: [whole, ...parts] } of cut) {
    let n = 0, seen = 0;
    for (const m of parts) if (frustum.intersectsSphere(m.geometry.boundingSphere)) { n++; seen += m.geometry.drawRange.count; }
    whole.visible = !riding && n > 2 && seen > whole.geometry.index.count / 2;
    for (const m of parts) m.visible = !whole.visible;
  }
}

const keyBy = (size) => (typeof size === 'function' ? size : (x, z) => `${Math.floor(x / size)},${Math.floor(z / size)}`);

/** The same in pieces: await run(tileSteps(…)) (core/slice.js). `size`: m, or (x, z) => key. */
export function* tileSteps(THREE, geometry, size = 250) {
  const keyOf = keyBy(size);
  const idx = geometry.index.array, P = geometry.attributes.position.array, names = Object.keys(geometry.attributes);
  const tiles = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const key = keyOf((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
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

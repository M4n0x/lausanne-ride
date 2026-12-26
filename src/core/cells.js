// Big static meshes, drawn only where the picture is. Owner: perf.
// The roads, walls, rails and signs of the town and the hero buildings are a few big meshes, so that they cost few draw calls. But a mesh goes into a
// picture as a whole: a rider in a street drew every kerb behind the camera, and the finest shadow map (56 m) every stone of a church next to it.
// cellSteps() puts the triangles of such an index in order by squares of the map and keeps each square's box; cull.js picks the squares a frustum meets and
// hooks() draws only those: the first run of the index the usual way, the others in one multi-draw behind it, with the same program and buffers.
// Same triangles in the picture, same pixels.
import { BufferAttribute, DoubleSide } from 'three';
import { drain } from './slice.js';

/** Interleaves the low 10 bits of x and y: neighbours on the map lie near each other in the index, so neighbouring squares make one run. */
export function morton(x, y) {
  const part = (n) => { n &= 1023; n = (n | (n << 8)) & 0x00ff00ff; n = (n | (n << 4)) & 0x0f0f0f0f; n = (n | (n << 2)) & 0x33333333; return (n | (n << 1)) & 0x55555555; };
  return part(x) | (part(y) << 1);
}

/** Eight sectors round the middle of the map, for what lies all round the town. */
export const sector = (x, z) => Math.floor((Math.atan2(z, x) / Math.PI + 1) * 4) % 8;

/**
 * Puts index[from .. to) in order by squares of `size` m (x, z of a triangle's middle; or size(x, z) => whole number); triangles keep their order
 * inside a square. `pos`: x, y, z per vertex. In steps (core/slice.js); the index changes in the last one.
 * → [{ start, count, lo: [3], hi: [3] }] in the order of the index
 */
export function* orderSteps(index, pos, size, from = 0, to = index.length) {
  const n = Math.floor((to - from) / 3), cellOf = new Int32Array(n), cells = [], found = new Map();
  let x0 = Infinity, z0 = Infinity;
  for (let i = from; i < from + n * 3; i++) { const p = index[i] * 3; if (pos[p] < x0) x0 = pos[p]; if (pos[p + 2] < z0) z0 = pos[p + 2]; }
  const keyOf = typeof size === 'function' ? size : (x, z) => morton(Math.floor((x - x0) / size), Math.floor((z - z0) / size));
  for (let t = 0; t < n; t++) {
    if (t % 8000 === 0) yield;
    const a = index[from + 3 * t] * 3, b = index[from + 3 * t + 1] * 3, c = index[from + 3 * t + 2] * 3;
    const key = keyOf((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3);
    let k = found.get(key);
    if (k === undefined) { found.set(key, (k = cells.length)); cells.push({ key, start: 0, count: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }); }
    cellOf[t] = k;
    const { lo, hi } = cells[k];
    cells[k].count += 3;
    for (let d = 0; d < 3; d++) {
      const u = pos[a + d], v = pos[b + d], w = pos[c + d];
      lo[d] = Math.min(lo[d], u, v, w); hi[d] = Math.max(hi[d], u, v, w);
    }
  }
  yield;
  const out = [...cells].sort((p, q) => p.key - q.key), old = index.slice(from, from + n * 3), at = new Map();
  let start = from;
  for (const c of out) { c.start = start; at.set(c, start); start += c.count; }
  const next = cells.map((c) => c.start);
  for (let t = 0; t < n; t++) { const k = cellOf[t], q = next[k]; index[q] = old[3 * t]; index[q + 1] = old[3 * t + 1]; index[q + 2] = old[3 * t + 2]; next[k] = q + 3; }
  return out.map(({ start: s, count, lo, hi }) => ({ start: s, count, lo, hi }));
}
export const orderByCells = (...a) => drain(orderSteps(...a));

/**
 * Gives a geometry without an index one: corners that are the same in every attribute become one vertex, so the GPU works them out once and keeps them once.
 * In steps; the geometry changes in the last one. → true if it has an index now
 */
export function* weldSteps(g) {
  const names = Object.keys(g.attributes), list = [...new Set(Object.values(g.attributes))], n = g.attributes.position.count;   // uv and uv1 may be one
  if (g.index || g.morphAttributes.position || list.some((a) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.isGLBufferAttribute || a.count !== n || a.array.length !== n * a.itemSize)) return false;
  // the bits of a vertex, as numbers as wide as they come
  const views = list.map(({ array: a, itemSize }) => { const bytes = itemSize * a.BYTES_PER_ELEMENT, wide = bytes % 4 === 0 && a.byteOffset % 4 === 0; return { v: new (wide ? Uint32Array : Uint8Array)(a.buffer, a.byteOffset, wide ? a.byteLength / 4 : a.byteLength), s: wide ? bytes / 4 : bytes }; });
  let size = 1024; while (size < 2 * n) size *= 2;
  const table = new Int32Array(size).fill(-1), index = new Uint32Array(n), kept = new Uint32Array(n);
  let u = 0;
  for (let i = 0; i < n; i++) {
    if (i % 16000 === 0) yield;
    let h = 17;
    for (const { v, s } of views) for (let k = i * s; k < i * s + s; k++) { h = Math.imul(h ^ v[k], 0x5bd1e995); h ^= h >>> 15; }
    for (let q = h & (size - 1); ; q = (q + 1) & (size - 1)) {
      const at = table[q];
      if (at < 0) { table[q] = u; kept[u] = i; index[i] = u++; break; }
      const j = kept[at];
      if (views.every(({ v, s }) => { for (let k = 0; k < s; k++) if (v[i * s + k] !== v[j * s + k]) return false; return true; })) { index[i] = at; break; }
    }
  }
  const next = new Map();
  for (const a of list) {
    yield;
    const { itemSize: s, array } = a, out = new array.constructor(u * s);
    for (let i = 0; i < u; i++) for (let k = 0; k < s; k++) out[i * s + k] = array[kept[i] * s + k];
    const b = new a.constructor(out, s, a.normalized); b.name = a.name; b.gpuType = a.gpuType; b.usage = a.usage; next.set(a, b);
  }
  g.dispose();   // the GPU's copy of the old ones
  for (const k of names) g.setAttribute(k, next.get(g.attributes[k]));
  g.setIndex(new BufferAttribute(u > 65535 ? index : new Uint16Array(index), 1));
  return true;
}

const MIN_INDICES = 18000;   // a smaller mesh is drawn as a whole
const side = ({ min, max }) => Math.min(80, Math.max(10, Math.max(max.x - min.x, max.z - min.z) / 16));

/**
 * Is there something to gain by cells? Not in a small mesh, nor in groups, nor (unless `size` is given) in a see-through one: it shows the order of its triangles.
 * Never in one that three draws twice, back faces first: hooks() draws the further runs once.
 */
export function cellsPossible({ geometry: g, material: m }, size = null) {
  const pos = g.attributes.position, data = g.index ?? pos;
  return data.count >= MIN_INDICES && data.array.length > 0 && pos.array?.length > 0 && !g.groups.length && !Array.isArray(m) && !m.wireframe && (!m.transparent || (!!size && (m.side !== DoubleSide || m.forceSinglePass)))
    && pos.itemSize === 3 && !pos.isInterleavedBufferAttribute && !pos.normalized && (!!g.index || g.drawRange.count === Infinity);
}

/**
 * Cells for the geometry of a static mesh: await run(cellSteps(mesh)) (core/slice.js), or drain(). Puts its index in order (and makes one if it has none),
 * so no other geometry may draw a part of the same index. `size` as in orderSteps. userData.sections: ends of the parts of the index that are drawn one
 * without the other. → true if it has some
 */
export function* cellSteps(mesh, size = null) {
  const g = mesh.geometry;
  if (g.userData.cells) return true;
  if (!cellsPossible(mesh, size) || (!g.index && !(yield* weldSteps(g)))) return false;
  const ix = g.index, pos = g.attributes.position;
  if (!g.boundingBox) g.computeBoundingBox();
  const cells = [];
  let from = 0;
  for (const end of g.userData.sections ?? [ix.count]) { cells.push(...yield* orderSteps(ix.array, pos.array, size ?? side(g.boundingBox), from, end)); from = end; }
  ix.needsUpdate = true;   // at once: until the GPU has the new order the cells do not fit
  g.userData.cells = { index: ix, list: cells };
  return true;
}

const GAP = 384;   // indices: a hole this small is drawn along, two runs cost more

/** The cells of a mesh as flat arrays in world space (`e`: elements of its matrix), for pick(). Grown by nothing: the caller pads. */
export function flatten(cells, e) {
  const n = cells.length, f = { n, start: new Int32Array(n), end: new Int32Array(n), mid: new Float64Array(3 * n), ext: new Float64Array(3 * n) };
  cells.forEach(({ start, count, lo, hi }, i) => {
    f.start[i] = start; f.end[i] = start + count;
    const m = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), h = [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2);
    for (let k = 0; k < 3; k++) {
      f.mid[3 * i + k] = e[k] * m[0] + e[4 + k] * m[1] + e[8 + k] * m[2] + e[12 + k];
      f.ext[3 * i + k] = Math.abs(e[k]) * h[0] + Math.abs(e[4 + k]) * h[1] + Math.abs(e[8 + k]) * h[2];
    }
  });
  return f;
}

/**
 * The runs of the index between `from` and `to` whose cells lie on the inner side of the first four planes of a frustum (its sides; `pad` m of slack).
 * runs: { start: Int32Array, count: Int32Array, n } to write into. `reach`: { at: Vector3, r }, nothing further from there. → runs.n
 */
export function pick(f, planes, pad, from, to, runs, reach = null) {
  const { mid, ext, start, end } = f;
  let n = 0, last = -Infinity;
  for (let i = 0; i < f.n; i++) {
    if (end[i] <= from || start[i] >= to) continue;
    const x = mid[3 * i], y = mid[3 * i + 1], z = mid[3 * i + 2], a = ext[3 * i], b = ext[3 * i + 1], c = ext[3 * i + 2];
    let inside = true;
    if (reach) {
      const { at, r } = reach, u = Math.max(0, Math.abs(at.x - x) - a), v = Math.max(0, Math.abs(at.y - y) - b), w = Math.max(0, Math.abs(at.z - z) - c);
      if (u * u + v * v + w * w > r * r) continue;
    }
    for (let k = 0; k < 4; k++) {
      const { normal: q, constant: d } = planes[k];
      if (q.x * x + q.y * y + q.z * z + d + Math.abs(q.x) * a + Math.abs(q.y) * b + Math.abs(q.z) * c < -pad) { inside = false; break; }
    }
    if (!inside) continue;
    const s = Math.max(start[i], from), e = Math.min(end[i], to);
    if (n && s - last <= GAP) runs.count[n - 1] = e - runs.start[n - 1]; else { runs.start[n] = s; runs.count[n++] = e - s; }
    last = e;
  }
  return (runs.n = n);
}

/** `mesh` is drawn in runs: state = { view, sun }, those cull.js picked for the picture and for the shadow map being drawn; null: all of it. */
export function hooks(mesh, state) {
  const range = { start: 0, count: Infinity };
  let bytes = null, on = false;
  const before = (geometry, runs) => {
    // not when it is drawn unasked (warm.js) or left out of this map (casters.js)
    on = !!runs?.n && mesh.frustumCulled && geometry.drawRange.count > 0;
    if (!on) return;
    range.start = geometry.drawRange.start; range.count = geometry.drawRange.count;
    geometry.setDrawRange(runs.start[0], runs.count[0]);
  };
  const after = (renderer, geometry, runs) => {
    if (!on) return;
    on = false;
    geometry.setDrawRange(range.start, range.count);
    if (runs.n < 2) return;
    const gl = renderer.getContext(), ext = renderer.extensions.has('WEBGL_multi_draw') ? renderer.extensions.get('WEBGL_multi_draw') : null, wide = geometry.index.array.BYTES_PER_ELEMENT === 4, type = wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size = wide ? 4 : 2;
    if (!bytes || bytes.length < runs.n) bytes = new Int32Array(runs.start.length);
    let total = 0;
    for (let i = 1; i < runs.n; i++) { bytes[i] = runs.start[i] * size; total += runs.count[i]; }
    if (ext) { ext.multiDrawElementsWEBGL(gl.TRIANGLES, runs.count, 1, type, bytes, 1, runs.n - 1); renderer.info.update(total, gl.TRIANGLES, 1); }
    else for (let i = 1; i < runs.n; i++) { gl.drawElements(gl.TRIANGLES, runs.count[i], type, bytes[i]); renderer.info.update(runs.count[i], gl.TRIANGLES, 1); }   // a browser without it
  };
  const { onBeforeRender, onAfterRender, onBeforeShadow, onAfterShadow } = mesh;
  mesh.onBeforeRender = function (r, scene, camera, geometry, ...rest) { onBeforeRender.call(this, r, scene, camera, geometry, ...rest); before(geometry, state.view); };
  mesh.onAfterRender = function (r, scene, camera, geometry, ...rest) { after(r, geometry, state.view); onAfterRender.call(this, r, scene, camera, geometry, ...rest); };
  mesh.onBeforeShadow = function (r, o, camera, sun, geometry, ...rest) { onBeforeShadow.call(this, r, o, camera, sun, geometry, ...rest); before(geometry, state.sun); };
  mesh.onAfterShadow = function (r, o, camera, sun, geometry, ...rest) { after(r, geometry, state.sun); onAfterShadow.call(this, r, o, camera, sun, geometry, ...rest); };
}

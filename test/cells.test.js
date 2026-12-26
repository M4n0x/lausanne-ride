import test from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { cellSteps, orderByCells, sector, flatten, pick, weldSteps } from '../src/core/cells.js';
import { sweep } from '../src/core/release.js';
import { drain } from '../src/core/slice.js';
import { boxMeets, boxFrustum, installBoxCulling } from '../src/core/cull.js';

installBoxCulling(THREE);
const giveCells = (m, size) => drain(cellSteps(m, size));
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** n small triangles strewn over `wide` m */
function strewn(n, wide, seed = 7) {
  const r = rng(seed), pos = new Float32Array(n * 9), index = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const x = r() * wide, y = r() * 20, z = r() * wide;
    for (let k = 0; k < 3; k++) { pos.set([x + r() * 3, y + r() * 3, z + r() * 3], 9 * t + 3 * k); index[3 * t + k] = 3 * t + k; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
const tris = (index, from, count) => { const out = []; for (let i = from; i < from + count; i += 3) out.push(`${index[i]},${index[i + 1]},${index[i + 2]}`); return out; };
const frustumOf = (cam) => { cam.updateMatrixWorld(true); return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); };

test('cells: the same triangles, each in one cell whose box holds it, in the old order inside it', () => {
  const g = strewn(5000, 300), before = g.index.array.slice(), ix = g.index.array, pos = g.attributes.position.array;
  const cells = orderByCells(ix, pos, 30);
  assert.deepEqual([...tris(ix, 0, ix.length)].sort(), [...tris(before, 0, before.length)].sort());
  let at = 0;
  for (const c of cells) {
    assert.equal(c.start, at); at += c.count;
    let last = -1;
    for (let i = c.start; i < c.start + c.count; i++) {
      for (let k = 0; k < 3; k++) { const v = pos[3 * ix[i] + k]; assert.ok(v >= c.lo[k] && v <= c.hi[k]); }
      if (i % 3 === 0) { assert.ok(ix[i] > last); last = ix[i]; }
    }
  }
  assert.equal(at, ix.length);
});

test('cells: only the part asked for is put in order', () => {
  const g = strewn(1000, 200), ix = g.index.array, before = ix.slice();
  orderByCells(ix, g.attributes.position.array, 25, 300, 1800);
  assert.deepEqual(ix.slice(0, 300), before.slice(0, 300));
  assert.deepEqual(ix.slice(1800), before.slice(1800));
  assert.deepEqual(tris(ix, 300, 1500).sort(), tris(before, 300, 1500).sort());
});

test('cells: no triangle in sight is left out, in any direction, for a turned and moved mesh', () => {
  const g = strewn(9000, 400), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  m.position.set(50, 3, -80); m.rotation.y = 0.7; m.updateMatrixWorld(true);
  const version = g.index.version;
  assert.ok(giveCells(m));
  assert.ok(g.index.version > version, 'the GPU gets the new order before the next draw');
  const ix = g.index.array, v = new THREE.Vector3(), r = rng(3);
  let drawn = 0, all = 0;
  for (let k = 0; k < 40; k++) {
    const cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000);
    cam.position.set(r() * 500, 5 + r() * 40, r() * 500 - 300); cam.lookAt(r() * 500, 0, r() * 500 - 300);
    const f = frustumOf(cam), f4 = flatten(g.userData.cells.list, m.matrixWorld.elements), runs = { n: 0, start: new Int32Array(f4.n), count: new Int32Array(f4.n) };
    pick(f4, f.planes, 0, 0, ix.length, runs);
    const kept = new Uint8Array(ix.length);
    for (let i = 0; i < runs.n; i++) { kept.fill(1, runs.start[i], runs.start[i] + runs.count[i]); drawn += runs.count[i]; }
    all += ix.length;
    for (let i = 0; i < ix.length; i++) if (!kept[i]) assert.ok(!f.containsPoint(v.fromBufferAttribute(g.attributes.position, ix[i]).applyMatrix4(m.matrixWorld)));
  }
  assert.ok(drawn < 0.6 * all, `${(100 * drawn / all).toFixed(0)} % drawn`);
});

test('cells: runs stay inside the draw range', () => {
  const g = strewn(9000, 400), cells = orderByCells(g.index.array, g.attributes.position.array, 40, 0, 27000);
  const f4 = flatten(cells, new THREE.Matrix4().elements), runs = { n: 0, start: new Int32Array(f4.n), count: new Int32Array(f4.n) };
  const all = [0, 1, 2, 3].map(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6));
  assert.equal(pick(f4, all, 0, 999, 12000, runs), 1);
  assert.deepEqual([runs.start[0], runs.count[0]], [999, 11001]);
});

/** A mesh with cells and what the renderer would do with it: → the index ranges drawn */
function drawnBy(mesh, call, multi = true) {
  const g = mesh.geometry, out = [], gl = { TRIANGLES: 4, UNSIGNED_INT: 5125, UNSIGNED_SHORT: 5123, drawElements: (_m, n, _t, at) => out.push([at / 4, n]) };
  const ext = { multiDrawElementsWEBGL: (_m, counts, co, _t, bytes, bo, n) => { for (let i = 0; i < n; i++) out.push([bytes[bo + i] / 4, counts[co + i]]); } };
  const r = { getContext: () => gl, extensions: { has: () => multi, get: () => ext }, info: { update: (n) => { out.counted = (out.counted ?? 0) + 1; } } };
  call(r, () => { const { start, count } = g.drawRange; if (count) out.unshift([start, Math.min(count, g.index.count)]); });
  return out;
}

test('culling: a mesh with cells draws its runs, and its draw range is as before afterwards', () => {
  const g = strewn(9000, 400), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  m.updateMatrixWorld(true); assert.ok(giveCells(m));
  const cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 5000); cam.position.set(200, 5, 200); cam.lookAt(400, 5, 220);
  const picture = (r, draw) => { m.onBeforeRender(r, null, cam, g, m.material, null); draw(); m.onAfterRender(r, null, cam, g, m.material, null); };
  const main = frustumOf(cam);
  assert.equal(m.intersectsFrustum(main), true);
  const runs = drawnBy(m, picture), n = runs.reduce((s, [, c]) => s + c, 0);
  assert.ok(runs.length > 1 && n < g.index.count * 0.6 && n > 0, `${runs.length} runs, ${n} of ${g.index.count}`);
  assert.deepEqual({ ...g.drawRange }, { start: 0, count: Infinity });
  const single = drawnBy(m, picture, false);
  assert.equal(single.counted, runs.length - 1, 'every call is counted (three counts the first)'); assert.equal(runs.counted, 1);
  assert.deepEqual([...single], [...runs], 'a browser without WEBGL_multi_draw draws the same');
  // the shadow map in between has its own runs
  const sun = { camera: new THREE.OrthographicCamera(-30, 30, 30, -30, 0, 500) };
  sun.camera.position.set(100, 200, 100); sun.camera.lookAt(110, 0, 100);
  assert.deepEqual(drawnBy(m, picture), runs);
  // drawn unasked (warm.js) and left out of a map (casters.js): the range they set counts
  m.frustumCulled = false; g.drawRange.count = 3;
  assert.deepEqual(drawnBy(m, picture), [[0, 3]]);
  m.frustumCulled = true; g.drawRange.count = 0;
  assert.deepEqual(drawnBy(m, picture), []);
  g.drawRange.count = Infinity;
  cam.lookAt(200, 5, -5000); cam.position.set(200, 5, -300);
  assert.equal(m.intersectsFrustum(frustumOf(cam)), false);
});

test('cells: none for small, see-through, grouped or instanced meshes', () => {
  const mat = new THREE.MeshBasicMaterial();
  assert.equal(giveCells(new THREE.Mesh(strewn(100, 400), mat)), false);
  assert.equal(giveCells(new THREE.Mesh(strewn(9000, 400), new THREE.MeshBasicMaterial({ transparent: true }))), false);
  assert.equal(giveCells(new THREE.Mesh(strewn(9000, 400), new THREE.MeshBasicMaterial({ transparent: true })), 200), true, 'unless asked for');
  assert.equal(giveCells(new THREE.Mesh(strewn(9000, 400), new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: false })), 200), false, 'drawn twice');
  const grouped = strewn(9000, 400); grouped.addGroup(0, 300, 0);
  assert.equal(giveCells(new THREE.Mesh(grouped, mat)), false);
});

test('cells: one per sector of the circle; the parts of an index keep to themselves', () => {
  const g = strewn(9000, 400).translate(-200, 0, -200), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  assert.ok(giveCells(m, sector)); assert.equal(g.userData.cells.list.length, 8);
  const r = strewn(9000, 400), before = r.index.array.slice(); r.userData.sections = [15000, 27000];
  assert.ok(giveCells(new THREE.Mesh(r, m.material)));
  for (const [from, n] of [[0, 15000], [15000, 12000]]) assert.deepEqual(tris(r.index.array, from, n).sort(), tris(before, from, n).sort());
  assert.ok(r.userData.cells.list.every((c) => c.start + c.count <= 15000 || c.start >= 15000));
});

test('cells: nothing beyond the reach of a mesh; another index has no cells', () => {
  const g = strewn(9000, 400), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()), cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 5000);
  m.updateMatrixWorld(true); assert.ok(giveCells(m));
  cam.position.set(0, 5, 0); cam.lookAt(400, 5, 400); const f = frustumOf(cam);
  const total = () => { assert.equal(m.intersectsFrustum(f), true); return drawnBy(m, (r, draw) => { m.onBeforeRender(r, null, cam, g, m.material, null); draw(); m.onAfterRender(r, null, cam, g, m.material, null); }).reduce((s, [, c]) => s + c, 0); };
  const all = total(); m.userData.reach = { at: cam.position, r: 100 };
  const near = total(); assert.ok(near > 0 && near < all / 4, `${near} of ${all}`);
  cam.position.set(-500, 5, 0); assert.equal(m.intersectsFrustum(f), false);
  g.setIndex(g.index.clone()); assert.equal(total(), 27000);
});

test('culling: box against the slanted box of a shadow map, against sampling', () => {
  const r = rng(11), c = [0, 0, 0], q = new THREE.Quaternion(), p = new THREE.Vector3(), inv = new THREE.Quaternion();
  let hit = 0, miss = 0;
  for (let k = 0; k < 400; k++) {
    q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); inv.copy(q).invert();
    const h = [2 + r() * 6, 2 + r() * 6, 20 + r() * 20], ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => p.set(...a).applyQuaternion(q).toArray());
    const lo = [r() * 60 - 30, r() * 60 - 30, r() * 60 - 30], hi = lo.map((v) => v + 1 + r() * 20);
    let inside = false;
    for (let i = 0; i < 1500 && !inside; i++) { p.set(lo[0] + r() * (hi[0] - lo[0]), lo[1] + r() * (hi[1] - lo[1]), lo[2] + r() * (hi[2] - lo[2])).applyQuaternion(inv); inside = Math.abs(p.x) <= h[0] && Math.abs(p.y) <= h[1] && Math.abs(p.z) <= h[2]; }
    const says = boxMeets(lo, hi, c, ax, h);
    if (inside) assert.ok(says); else if (!says) miss++;
    hit += says;
  }
  assert.ok(hit > 40 && miss > 40, `${hit} meet, ${miss} do not`);
});

test('culling: what a sun light sees of a town street', () => {
  const sun = new THREE.DirectionalLight(); sun.position.set(300, 400, 100); sun.shadow.camera = new THREE.OrthographicCamera(-28, 28, 28, -28, 1, 1200);
  sun.updateMatrixWorld(true); sun.target.updateMatrixWorld(true);
  boxFrustum(sun.shadow); sun.shadow.updateMatrices(sun);
  const f = sun.shadow.getFrustum(), box = (x, y, z, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial()); m.position.set(x, y, z); m.updateMatrixWorld(true); return m; };
  assert.equal(box(0, 0, 0, 5).intersectsFrustum(f), true);
  assert.equal(box(150, 200, 50, 5).intersectsFrustum(f), true, 'on the way to the sun');
  assert.equal(box(60, 0, -60, 5).intersectsFrustum(f), false);
});

test('weld: the same corners in the same order, each kept once', () => {
  const g = new THREE.TorusKnotGeometry(5, 1, 200, 24).toNonIndexed(), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(3 * n).map((_, i) => 40 * (i % 9 < 3)), 3, true));   // the first corner of a triangle differs
  const before = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, { array: a.array.slice(), s: a.itemSize }]));
  g.setAttribute('uv1', g.attributes.uv);
  assert.equal(drain(weldSteps(g)), true);
  assert.equal(g.attributes.uv1, g.attributes.uv, 'one buffer stays one'); assert.notEqual(g.attributes.uv, g.attributes.normal);
  assert.equal(g.index.count, n); assert.ok(g.attributes.position.count < 0.5 * n && g.attributes.color.normalized && g.index.array instanceof Uint16Array);
  for (const [k, { array, s }] of Object.entries(before)) for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) assert.equal(g.attributes[k].array[g.index.array[i] * s + c], array[i * s + c]);
  assert.equal(drain(weldSteps(g)), false);
});

test('sweep: big meshes get their cells, two that share an index do not, all are let go', async () => {
  const scene = new THREE.Scene(), root = new THREE.Group(), mat = new THREE.MeshBasicMaterial(); root.name = 'layer:heroes'; scene.add(root);
  const a = strewn(9000, 300), b = strewn(9000, 300, 5).toNonIndexed(), c = strewn(9000, 300, 9), part = new THREE.BufferGeometry(), small = strewn(50, 10);
  part.setAttribute('position', c.attributes.position); part.setIndex(c.index); part.setDrawRange(600, 12000);
  const order = c.index.array.slice();
  const moving = strewn(9000, 300, 3), as = moving.index.array.slice(); moving.attributes.position.setUsage(THREE.DynamicDrawUsage);
  for (const g of [a, b, c, part, small, moving]) root.add(new THREE.Mesh(g, mat));
  const seen = new WeakSet(); let left = 1;
  for (let i = 0; i < 200 && left; i++) { left = sweep(scene, seen); await new Promise((go) => setTimeout(go, 5)); }
  assert.equal(left, 0);
  assert.ok(a.userData.cells && b.userData.cells && b.index);
  assert.ok(!c.userData.cells && !part.userData.cells && !small.userData.cells); assert.deepEqual(c.index.array, order);
  for (const g of [a, b, c, part, small, moving]) assert.ok(seen.has(g));
  assert.ok(!moving.userData.cells); assert.deepEqual(moving.index.array, as);
});

test('culling: a geometry that a mesh no longer wears is not kept alive', async () => {
  v8.setFlagsFromString('--expose_gc'); const gc = vm.runInNewContext('gc');
  const m = new THREE.Mesh(strewn(9000, 400), new THREE.MeshBasicMaterial()), cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 5000);
  m.updateMatrixWorld(true); assert.ok(giveCells(m)); cam.position.set(200, 5, 200); m.intersectsFrustum(frustumOf(cam));
  const old = [m.geometry, m.geometry.index].map((o) => new WeakRef(o));
  m.geometry = new THREE.BoxGeometry();   // behind the camera from here on: never tested again
  for (let i = 0; i < 10 && old.some((r) => r.deref()); i++) { await new Promise((go) => setTimeout(go, 5)); gc(); }
  assert.deepEqual(old.map((r) => r.deref() === undefined), [true, true]);
});

test('culling: bounds that change in place count', () => {
  const g = new THREE.BoxGeometry(2, 2, 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()), cam = new THREE.PerspectiveCamera(50, 1.5, 0.1, 500);
  const f = frustumOf(cam); m.updateMatrixWorld(true); g.computeBoundingSphere(); assert.equal(m.intersectsFrustum(f), true);
  g.translate(0, 0, 60); g.computeBoundingBox(); g.computeBoundingSphere(); assert.equal(m.intersectsFrustum(f), false);
  g.translate(0, 0, -120); g.computeBoundingBox(); g.computeBoundingSphere(); assert.equal(m.intersectsFrustum(f), true);
});

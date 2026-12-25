// Which shadow map draws what, and how often (src/world/sky/shadows.js, casters.js), and big meshes in pieces (src/core/tiles.js). Owner: perf (w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { nearSunLine, castFirst, castUpTo, orderCells } from '../src/world/sky/casters.js';
import { createCascades } from '../src/world/sky/shadows.js';
import { RIDE_CASCADES } from '../src/world/sky/math.js';
import { cutParts } from '../src/world/hero-ouchy/index.js';
import { drain } from '../src/core/slice.js';
import { choosePieces, pieces, runSteps, sector } from '../src/core/tiles.js';

const dir = new THREE.Vector3(Math.cos(Math.PI / 6) * 0.5, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6) * Math.sqrt(0.75));
function world(state = 'ride') {
  const camera = new THREE.PerspectiveCamera(60, 1.8, 0.1, 9000), ctx = { THREE, camera, state, focus: new THREE.Vector3(0, 400, 0), renderer: { shadowMap: {} }, heightfield: { getHeight: () => 400 } };
  camera.position.set(0, 402.5, 0);
  const c = createCascades(ctx, { root: new THREE.Group(), dir, color: 0xffffff, intensity: 1 });
  c.setEnabled(true);
  /** One frame → which maps are drawn anew. */
  const frame = () => { for (const l of c.lights) l.shadow.needsUpdate = false; camera.updateMatrixWorld(true); c.update(); return c.lights.map((l) => l.shadow.needsUpdate); };
  return { ctx, camera, c, frame };
}

test('shadow maps: the wide one is drawn anew at most every 8th frame, riding or flying, and never far behind its place', () => {
  for (const [state, step, turn] of [['ride', 7 / 60, 0.01], ['ride', 14 / 60, 0.03], ['flyover', 40 / 60, 0.004]]) {
    const { ctx, camera, c, frame } = world(state), n = [0, 0, 0];
    for (let k = 0; k < 40; k++) frame();
    const fwd = new THREE.Vector3(), mid = new THREE.Vector3();
    let far = 0;
    for (let k = 0; k < 480; k++) {
      camera.rotation.y += turn; camera.getWorldDirection(fwd); camera.position.addScaledVector(fwd, step); ctx.focus.addScaledVector(fwd, step);
      const go = frame(); go.forEach((g, i) => { if (g) n[i]++; });
      const half = c.stats()[2].half; mid.copy(state === 'ride' ? camera.position : ctx.focus);
      if (state === 'ride') mid.addScaledVector(camera.getWorldDirection(fwd), half * 0.7);
      far = Math.max(far, Math.hypot(c.lights[2].target.position.x - mid.x, c.lights[2].target.position.z - mid.z) / half);
    }
    assert.equal(n[0], 480);                                     // rider and cars nearby move
    assert.ok(n[1] >= 150, `${state}: middle map ${n[1]} times`); // so do cars further off
    assert.ok(n[2] >= 20 && n[2] <= 480 / 8 + 1 || turn > 0.02, `${state}: wide map ${n[2]} times in 480 frames`);
    assert.ok(far < 0.12, `${state}: wide map ${(far * 100).toFixed(1)} % of its half off its place`);
  }
});

test('nearSunLine: everything inside the box of map 0 is kept, whichever way the rider looks and before the next look', () => {
  const { camera, c, frame } = world(), v = new THREE.Vector3(), at = camera.position.clone(), near = nearSunLine(dir, at, 5, 0);
  let inside = 0, kept = 0, all = 0;
  for (let k = 0; k < 24; k++) {
    camera.rotation.y = k; camera.position.set(at.x + 4 * Math.sin(k * 2), at.y, at.z + 4 * Math.cos(k * 2)); frame();
    const s = c.lights[0].shadow; s.updateMatrices(c.lights[0]); s.camera.updateMatrixWorld();
    const m = new THREE.Matrix4().multiplyMatrices(s.camera.projectionMatrix, s.camera.matrixWorldInverse);
    for (let x = -240; x <= 240; x += 6) for (let z = -240; z <= 240; z += 6) for (const y of [400, 415, 440]) {
      v.set(x, y, z).applyMatrix4(m); const box = Math.max(Math.abs(v.x), Math.abs(v.y)) <= 1, n = near(x, y, z);
      all++; if (n) kept++; if (box) { inside++; assert.ok(n, `${x},${y},${z} throws a shadow into map 0 and is left out`); }
    }
  }
  assert.ok(inside > 1000 && kept < 0.35 * all, `${inside} inside, ${(100 * kept / all).toFixed(0)} % kept`);
});

test('castFirst and castUpTo: each map gets its share, the picture and flying are untouched', () => {
  const ctx = { state: 'ride' }, m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 10), cam = (map) => ({ userData: { map } });
  m.count = 6; m.userData.first = 2; m.userData.all = 9; castFirst(ctx, m);
  const drawn = (k) => { m.onBeforeShadow(null, m, null, cam(k), m.geometry); const n = m.count; m.onAfterShadow(null, m, null, cam(k), m.geometry); assert.equal(m.count, 6); return n; };
  assert.deepEqual([0, 1, 2].map(drawn), [2, 9, 9]);
  const b = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); b.geometry.setDrawRange(3, 12); castUpTo(ctx, b, 0);
  const range = (k) => { b.onBeforeShadow(null, b, null, cam(k), b.geometry); const n = b.geometry.drawRange.count; b.onAfterShadow(null, b, null, cam(k), b.geometry); assert.deepEqual([b.geometry.drawRange.start, b.geometry.drawRange.count], [3, 12]); return n; };
  assert.deepEqual([0, 1, 2].map(range), [12, 0, 0]);
  ctx.state = 'flyover';
  assert.deepEqual([0, 1, 2].map(drawn), [9, 9, 9]); assert.deepEqual([0, 1, 2].map(range), [12, 12, 12]);
  assert.ok(RIDE_CASCADES[1] * (1 - 0.7) + RIDE_CASCADES[1] > 60 * 2);   // trees near the camera (60 m) lie in the middle map
});

test('pieces: nothing lost, every piece looks like the whole, sectors cover the circle', () => {
  const tris = (g, a = 0, n = g.index.count) => { const out = []; for (let i = a; i < a + n; i += 3) out.push(Array.from(g.index.array.subarray(i, i + 3)).join()); return out; };
  for (const [size, n] of [[500, 4], [sector, 8]]) {
    const g = new THREE.PlaneGeometry(1000, 1000, 20, 20).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial()), all = tris(g).sort();
    mesh.name = 'x'; mesh.renderOrder = 2; mesh.castShadow = true; mesh.layers.set(7); mesh.matrixAutoUpdate = false;
    const p = pieces(THREE, mesh, drain(runSteps(THREE, g, size))), [whole, ...parts] = p.children;
    assert.equal(p.name, 'x'); assert.equal(parts.length, n); assert.equal(whole, mesh);
    assert.deepEqual(tris(g).sort(), all);
    assert.deepEqual(parts.flatMap((m) => tris(m.geometry, m.geometry.drawRange.start, m.geometry.drawRange.count)).sort(), all);
    for (const m of parts) {
      assert.ok(m.renderOrder === 2 && m.castShadow && !m.receiveShadow && m.layers.mask === mesh.layers.mask && !m.matrixAutoUpdate && m.material === mesh.material);
      assert.ok(m.geometry.attributes.position === g.attributes.position && m.geometry.index === g.index, 'no copies');
      for (let i = m.geometry.drawRange.start, v = new THREE.Vector3(); i < m.geometry.drawRange.start + m.geometry.drawRange.count; i++) assert.ok(m.geometry.boundingSphere.distanceToPoint(v.fromBufferAttribute(g.attributes.position, g.index.array[i])) < 1e-3);
    }
    // seen from high above the whole is drawn, from the ground its pieces: never both, never neither
    const cam = new THREE.PerspectiveCamera(60, 1.8, 0.1, 9000), look = (x, y, z, tx, ty, tz, riding = false) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); choosePieces(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), riding); return [whole.visible, ...new Set(parts.map((m) => m.visible))]; };
    assert.deepEqual(look(0, 1500, 10, 0, 0, 0), [true, false]);
    assert.deepEqual(look(400, 2, 400, 900, 2, 900), [false, true]);
    assert.deepEqual(look(0, 1500, 10, 0, 0, 0, true), [false, true]);
    g.dispose(); assert.deepEqual(look(0, 1500, 10, 0, 0, 0), [false, true]);   // thrown away: no longer looked after
  }
});

test('orderCells: until it is asked again nothing in the picture is missing, what can cast comes in the right part, the nearest first', () => {
  const cells = []; for (let x = -800; x < 800; x += 16) for (let z = -800; z < 800; z += 16) cells.push({ x, y: 400, z, r: 12, n: 3 });
  const at = new THREE.Vector3(3, 402, 5), cam = new THREE.PerspectiveCamera(60, 1.8, 0.1, 9000), look = new THREE.Vector3(), near = nearSunLine(dir, at, 5, 16), F = new THREE.Frustum(), ball = new THREE.Sphere();
  const half = Math.atan(Math.tan(Math.PI / 6) * Math.hypot(1, 1.8)) + 0.05, turn = 6 * Math.PI / 180;
  for (let k = 0; k < 12; k++) {
    cam.rotation.set(0, k, 0); cam.position.copy(at); cam.updateMatrixWorld(); cam.getWorldDirection(look);
    const o = orderCells(cells, at, look, { half, near, reach: 700, cast: 110, move: 5, turn }), sum = (l) => l.reduce((n, c) => n + c.n, 0), drawn = new Set([...o.cast.slice(0, o.count / 3), ...o.far]);
    assert.equal(sum(o.cast), o.all); assert.ok(o.first <= o.count && o.count <= o.all);
    assert.ok(drawn.size < 0.55 * cells.filter((c) => Math.hypot(c.x - at.x, c.z - at.z) < 700).length, `${drawn.size} cells in the picture`);
    for (const c of cells) if (Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) < 110) assert.ok(o.cast.includes(c), 'casts');
    for (const c of o.cast.slice(o.first / 3)) assert.ok(!near(c.x, c.y, c.z), 'reaches map 0 and is not among the first');
    for (const l of [o.cast.slice(o.first / 3, o.count / 3), o.far]) for (let i = 1; i < l.length; i++) assert.ok(at.distanceTo(l[i]) >= at.distanceTo(l[i - 1]));
    // the camera has gone nearly 4 m on and turned by nearly 6 degrees
    for (const [t, m] of [[0, 0], [0.1, 0], [-0.1, 0], [0.07, 3.9], [-0.07, -3.9]]) {
      cam.rotation.y = k + t; cam.position.copy(at).addScaledVector(look, m); cam.updateMatrixWorld();
      F.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const c of cells) if (cam.position.distanceTo(c) - c.r < 700 && F.intersectsSphere(ball.set(new THREE.Vector3(c.x, c.y, c.z), c.r))) assert.ok(drawn.has(c), `cell ${c.x},${c.z} in the picture and not drawn`);
    }
  }
});

test('hero-ouchy cutParts: every triangle once, with its colours and numbers, in pieces of 30 m', () => {
  const part = (n, k) => { const p = { pos: [], nrm: [], col: [], uv: [], k: [] }; for (let t = 0; t < n; t++) { const x = (t * 37) % 100, z = (t * 61) % 80; p.pos.push(x, k, z, x + 1, k, z, x, k + 1, z + 1); for (const [a, s] of [['nrm', 9], ['col', 9], ['uv', 6], ['k', 6]]) for (let i = 0; i < s; i++) p[a].push(t * 100 + i); } return p; };
  const parts = { stone: part(500, 1), glass: part(90, 2) }, cut = drain(cutParts(parts)), keys = (P, m) => P.flatMap((q) => (q[m] ? Array.from({ length: q[m].pos.length / 9 }, (_, t) => [['pos', 9], ['nrm', 9], ['col', 9], ['uv', 6], ['k', 6]].map(([a, s]) => q[m][a].slice(t * s, t * s + s).join()).join('|')) : [])).sort();
  assert.ok(cut.length >= 9);
  for (const m of ['stone', 'glass']) assert.deepEqual(keys(cut, m), keys([parts], m));
  for (const c of cut) for (const p of Object.values(c)) { const x = p.pos.filter((_, i) => i % 3 === 0); assert.ok(Math.max(...x) - Math.min(...x) <= 32); }
});

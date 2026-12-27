// Trees layer: LiDAR-placed trees in three LODs, one draw call each.
//   near (< 60 m)  full models   BatchedMesh, casts shadows
//   mid  (< 220 m) light models  BatchedMesh, casts shadows
//   far            impostors     InstancedMesh, baked from the models once the textures are in
// and the tree pits of the paved streets (pits.js): one mesh, within 80 m
import * as THREE from 'three';
import { loadPbrSet } from '../../core/pbr.js';
import { slice } from '../../core/slice.js';
import { parseTrees, SPECIES_COUNT, TREES_FILE } from './format.js';
import { createModels, leafBottom, sideOf, viewOrders, SIDES, VARIANTS } from './geometry.js';
import { castUpTo } from '../sky/casters.js';
import { createPits, parsePits, PITS_FILE, PIT_DIST } from './pits.js';
import { loadBark } from './bark.js';
import { bakeImpostors, makeImpostorMaterial, makeLeafMaterial } from './materials.js';

const CHUNK = 125;
const NEAR = 60, MID = 220;
const NEAR_CAP = 220, MID_CAP = 1500;
const MEAN_RGB = [66, 82, 58]; // average crown colour in the orthophoto (pipeline/trees/build.mjs)

/** Per-tree matrix, tint and impostor data, grouped into chunks. */
function prepare(trees) {
  const n = trees.length;
  const matrix = new Float32Array(n * 16), color = new Float32Array(n * 3), data = new Float32Array(n * 4);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const chunks = new Map();
  trees.forEach((t, i) => {
    const w = t.radius * 2;
    q.setFromAxisAngle(up, t.seed * 0.0246);
    // no two alike: each tree is squeezed a little differently (besides its variant and heading)
    const e = (((t.seed * 29) % 61) / 61 - 0.5) * 0.24;
    m.compose(p.set(t.x, t.y - 0.2, t.z), q, s.set(w * (1 + e), t.height, w * (1 - e)));
    m.toArray(matrix, i * 16);
    // tint toward the colour this crown has in the photo, so the city matches from above
    const jitter = 0.95 + ((t.seed * 73) % 97) / 97 * 0.3;
    // (w19) copper beeches and purple plums are red in the photo: they take its colour in full
    const red = t.rgb[0] > t.rgb[1], full = red ? 1.1 : 0.6;
    for (let k = 0; k < 3; k++) color[i * 3 + k] = jitter * Math.min(1.45, Math.max(red ? 0.35 : 0.65, 1 + (t.rgb[k] / MEAN_RGB[k] - 1) * full));
    data.set([w, t.height, t.type + 16 * t.lift, t.seed & 1], i * 4);
    const key = `${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`;
    let ch = chunks.get(key);
    if (!ch) chunks.set(key, (ch = { ids: [], box: new THREE.Box3(), dist: 0 }));
    ch.ids.push(i);
    ch.box.expandByPoint(p.set(t.x - 8, t.y, t.z - 8)).expandByPoint(p.set(t.x + 8, t.y + t.height + 1, t.z + 8));
  });
  return { matrix, color, data, chunks: [...chunks.values()] };
}

function batched(models, cap, material, name, shadows, orders = 1) {
  const verts = models.reduce((n, g) => n + g.attributes.position.count, 0);
  const indices = models.reduce((n, g) => n + g.index.count, 0);
  const mesh = new THREE.BatchedMesh(cap, verts, indices * orders, material);
  mesh.name = name;
  const geometryIds = models.map((g) => mesh.addGeometry(g, -1, g.index.count * orders));
  const white = new THREE.Color(1, 1, 1), identity = new THREE.Matrix4();
  for (let i = 0; i < cap; i++) {
    const id = mesh.addInstance(geometryIds[0]);
    mesh.setMatrixAt(id, identity);
    mesh.setColorAt(id, white);
    mesh.setVisibleAt(id, false);
  }
  mesh.frustumCulled = false; // per-instance culling stays on
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  return { mesh, geometryIds, cap, used: 0, shown: 0 };
}

/**
 * Every tree is drawn from the camera's side backwards (geometry.js viewOrders): the leaves hidden behind others are not shaded. The orders are
 * put in after `ready`, a model at a time; until then a tree is drawn in the order it was built.
 */
async function nearSideFirst(l, models, gone) {
  const { mesh, geometryIds } = l, index = mesh.geometry.index, own = SPECIES_COUNT * VARIANTS, sorted = new Uint8Array(geometryIds.length ? Math.max(...geometryIds) + 1 : 0);
  const m = new THREE.Matrix4(), byDepth = (a, b) => a.z - b.z, infos = new Map(geometryIds.map((id) => [mesh.getGeometryRangeAt(id).start, id]));
  mesh.customSort = function (list, camera) {
    list.sort(byDepth);
    if (camera.isOrthographicCamera) return;       // a shadow map: no shading to save
    const c = camera.matrixWorld.elements;
    for (const item of list) {
      if (!sorted[infos.get(item.start)]) continue;
      const e = this.getMatrixAt(item.index, m).elements, x = c[12] - e[12], z = c[14] - e[14];
      item.start += item.count * sideOf((x * e[0] + z * e[2]) / Math.hypot(e[0], e[2]), (x * e[8] + z * e[10]) / Math.hypot(e[8], e[10]));
    }
  };
  for (let i = 0; i < own; i++) {
    await slice();
    if (gone()) return;
    const order = viewOrders(models[i]);
    for (let k = i; k < geometryIds.length; k += own) {   // the lifted ones (LIFT) have the same triangles
      const { start, vertexStart } = mesh.getGeometryRangeAt(geometryIds[k]);
      for (let q = 0; q < order.length; q++) index.array[start + q] = order[q] + vertexStart;
      index.addUpdateRange(start, order.length);
      sorted[geometryIds[k]] = 1;
    }
    index.needsUpdate = true;
  }
}

export default {
  name: 'trees',
  async load(ctx) {
    const [file, pitFile] = await Promise.all([ctx.assets.loadBinary(TREES_FILE), ctx.assets.loadBinary(PITS_FILE).catch(() => null)]), trees = parseTrees(file);
    let pitList = [];
    try { if (pitFile) pitList = parsePits(pitFile, trees); } catch (e) { console.warn(`[trees] ${e.message}`); }   // (trees without pits rather than no trees)
    ctx.progress?.('layer:trees', 0.5, 'Trees');
    for (const t of trees) t.y = ctx.heightfield.getHeight(t.x, t.z) - t.sunk;
    const { matrix, color, data, chunks } = prepare(trees);

    const uniforms = { uTime: { value: 0 }, uAlbedo: { value: null }, uNormals: { value: null }, uBaked: { value: 0 } };
    const root = new THREE.Group();
    root.name = 'layer:trees';
    const shadows = !!ctx.quality?.shadows;
    const leafMaterial = makeLeafMaterial(uniforms);
    const models = [createModels(0), createModels(1)];
    // where the crown starts on the baked pictures (poplar boughs reach the ground: keep some trunk, as raise() does)
    uniforms.uLowest = { value: Array.from({ length: SPECIES_COUNT }, (_, k) => Math.max(0.08, leafBottom(models[0][k * VARIANTS]))) };
    const lods = [
      batched(models[0], NEAR_CAP, leafMaterial, 'trees:near', shadows, SIDES),
      batched(models[1], MID_CAP, leafMaterial, 'trees:mid', shadows),
    ];
    for (const l of lods) { l.mesh.visible = false; l.mesh.userData.soon = true; root.add(l.mesh); } // soon: see core/warm.js

    // (w19) within 60 m of the rider the middle shadow map is used, the wide one never
    castUpTo(ctx, lods[0].mesh, 1);

    const quad = new THREE.PlaneGeometry(1, 1);
    const aTree = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 4), 4);
    aTree.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('aTree', aTree);
    const impostorMaterial = makeImpostorMaterial(uniforms);
    const far = new THREE.InstancedMesh(quad, impostorMaterial, trees.length);
    far.name = 'trees:far';
    far.frustumCulled = false;
    far.visible = false; // until the impostors are baked
    far.userData.soon = true;
    far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(trees.length * 3), 3);
    far.instanceColor.setUsage(THREE.DynamicDrawUsage);
    root.add(far);
    const pits = createPits(THREE, ctx.heightfield, trees, pitList, shadows);
    root.add(pits.mesh);
    ctx.scene.add(root);

    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), tmp = new THREE.Matrix4(), tint = new THREE.Color();
    const lastPos = new THREE.Vector3(Infinity, 0, 0), lastQuat = new THREE.Quaternion();
    let lastFov = 0, lastAspect = 0, textured = false, requested = false, disposed = false, bake = null, baking = null, pending = null;

    function rebucket(camera) {
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv, camera.coordinateSystem, camera.reversedDepth);
      const cp = camera.position;
      const visible = [];
      for (const ch of chunks) {
        ch.dist = ch.box.distanceToPoint(cp);
        // chunks right around the camera stay in (turning, and shadows from trees behind)
        if (ch.dist < 70 || frustum.intersectsBox(ch.box)) visible.push(ch);
      }
      visible.sort((a, b) => a.dist - b.dist);
      for (const l of lods) l.used = 0;
      const fm = far.instanceMatrix.array, fc = far.instanceColor.array, fd = aTree.array;
      let nFar = 0;
      pits.begin();
      for (const ch of visible) {
        for (const i of ch.ids) {
          const t = trees[i];
          const d2 = (t.x - cp.x) ** 2 + (t.y + t.height / 2 - cp.y) ** 2 + (t.z - cp.z) ** 2;
          if (ch.dist < PIT_DIST && (t.x - cp.x) ** 2 + (t.y - cp.y) ** 2 + (t.z - cp.z) ** 2 < PIT_DIST * PIT_DIST) pits.add(i);
          let lod = !textured || d2 > MID * MID ? 2 : d2 > NEAR * NEAR ? 1 : 0;
          while (lod < 2 && lods[lod].used >= lods[lod].cap) lod++;
          if (lod < 2) {
            const l = lods[lod], k = l.used++;
            l.mesh.setGeometryIdAt(k, l.geometryIds[(t.lift * SPECIES_COUNT + t.type) * VARIANTS + ((t.seed >> 1) % VARIANTS)]);
            l.mesh.setMatrixAt(k, tmp.fromArray(matrix, i * 16));
            l.mesh.setColorAt(k, tint.fromArray(color, i * 3));
          } else {
            for (let e = 0; e < 16; e++) fm[nFar * 16 + e] = matrix[i * 16 + e];
            for (let e = 0; e < 3; e++) fc[nFar * 3 + e] = color[i * 3 + e];
            for (let e = 0; e < 4; e++) fd[nFar * 4 + e] = data[i * 4 + e];
            nFar++;
          }
        }
      }
      for (const l of lods) {
        for (let k = 0; k < Math.max(l.used, l.shown); k++) l.mesh.setVisibleAt(k, k < l.used);
        l.shown = l.used;
        l.mesh.visible = l.used > 0;
      }
      far.count = nFar;
      pits.end();
      for (const attr of [far.instanceMatrix, far.instanceColor, aTree]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, nFar * attr.itemSize);
        attr.needsUpdate = true;
      }
    }

    function refresh(camera, force) {
      if (!force && camera.position.distanceToSquared(lastPos) < 25 && Math.abs(camera.quaternion.dot(lastQuat)) > 0.9995
        && Math.abs(camera.fov - lastFov) < 1.5 && camera.aspect === lastAspect) return; // fov eases with the speed
      lastPos.copy(camera.position);
      lastQuat.copy(camera.quaternion);
      lastFov = camera.fov;
      lastAspect = camera.aspect;
      rebucket(camera);
    }
    refresh(ctx.camera, true);

    return {
      count: trees.length,
      list: trees, // sky/visibility.js: crowns shade the ground
      get textured() { return textured; },
      update(dt, c) {
        uniforms.uTime.value = c.time;
        if (!requested) { // textures only after `ready`
          requested = true;
          nearSideFirst(lods[0], models[0], () => disposed);
          loadPbrSet(c, 'trees-foliage').then((set) => { pending = set; });
          for (const [k, name] of ['ground-soil', 'ground-gravel'].entries()) loadPbrSet(c, name).then((set) => { if (set && !disposed) pits.dress(...(k ? [null, set.maps.map] : [set.maps.map])); });   // (the ground layer has them too)
          loadBark(c.renderer).then((bark) => {
            if (!bark || disposed) { bark?.dispose(); return; }
            uniforms.uBark.value.dispose();
            uniforms.uBark.value = bark;
          });
        }
        let force = false;
        if (pending && !disposed) {
          const map = pending.maps.map;
          map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
          leafMaterial.map.dispose();
          leafMaterial.map = map; // same program: it was compiled with a 1 px stand-in
          baking = bakeImpostors(c.renderer, models[0], map, { warm: c.warm });
          pending = null;
        }
        if (baking && !disposed && (bake = baking())) {
          baking = null;
          uniforms.uAlbedo.value = bake.albedo.texture;
          uniforms.uNormals.value = bake.normals.texture;
          uniforms.uBaked.value = 1;
          textured = force = true;
          far.visible = true;
        }
        refresh(c.camera, force);
      },
      dispose() {
        disposed = true;
        ctx.scene.remove(root);
        for (const l of lods) l.mesh.dispose();
        for (const list of models) for (const g of list) g.dispose();
        quad.dispose();
        pits.dispose();
        far.dispose();
        leafMaterial.dispose();
        uniforms.uBark.value.dispose();
        impostorMaterial.dispose();
        bake?.albedo.dispose();
        bake?.normals.dispose();
      },
    };
  },
};

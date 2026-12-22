// Trees layer: one InstancedMesh per archetype × LOD (≤ 12 draw calls + near shadows).
// Instances are re-bucketed by chunk (frustum + distance) whenever the camera moves.
import * as THREE from 'three';
import { parseTrees, TREES_FILE } from './format.js';
import { createArchetypes } from './geometry.js';

const CHUNK = 125;
const LOD_DIST = [110, 420];   // near | mid | far
const LOD_CAP = [650, 2200, Infinity];
// muted, around the art-direction greens #5f8f3a / #47732d
const GREENS = [
  ['#557a3a', '#5d8040', '#4b7034', '#647f42', '#47682f', '#58763a'], // round
  ['#2f4f31', '#26432b', '#385a35', '#213c28'],                       // conifer
  ['#5a7a3c', '#4f7236', '#667f42'],                                  // poplar
  ['#678043', '#587a41', '#73834a', '#557a3a'],                       // ornamental
  ['#5c7a3b', '#66803f', '#526f35', '#6d8246'],                       // plane
  ['#4d7536', '#56793a', '#446a30'],                                  // lime
];
const WIDTH = [1.0, 1.0, 1.0, 1.0, 1.08, 1.0];

function makeMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float crown;\nuniform float uTime;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, color.rgb * instanceColor.rgb, crown);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.071 + instanceMatrix[3].z * 0.053;
          float bend = position.y * position.y * crown;
          transformed.x += bend * (sin(uTime * 1.3 + phase) * 0.018 + sin(uTime * 3.1 + phase * 2.3 + position.z * 9.0) * 0.007);
          transformed.z += bend * (cos(uTime * 1.1 + phase * 1.4) * 0.014 + sin(uTime * 2.7 + position.x * 11.0) * 0.006);
        #endif`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-trees';
  return mat;
}

/** Per-tree matrices/colours, grouped into chunks. */
function prepare(trees) {
  const n = trees.length;
  const matrix = new Float32Array(n * 16), color = new Float32Array(n * 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const chunks = new Map();
  trees.forEach((t, i) => {
    const a = ((t.seed * 37) % 101) / 101, b = ((t.seed * 73) % 97) / 97;
    const k = 0.75 + 0.5 * a; // ±25 % size
    const h = t.height * k, w = h * WIDTH[t.type] * (0.9 + 0.2 * b);
    q.setFromAxisAngle(up, t.seed * 0.0246);
    // sink slightly so trunks never float on slopes
    m.compose(p.set(t.x, t.y - 0.25, t.z), q, s.set(w, h, w));
    m.toArray(matrix, i * 16);
    const palette = GREENS[t.type];
    c.set(palette[t.seed % palette.length]).multiplyScalar(0.86 + 0.22 * b);
    c.toArray(color, i * 3);
    const key = `${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`;
    let ch = chunks.get(key);
    if (!ch) chunks.set(key, (ch = { ids: [], box: new THREE.Box3(), dist: 0 }));
    ch.ids.push(i);
    ch.box.expandByPoint(p.set(t.x - 8, t.y, t.z - 8)).expandByPoint(p.set(t.x + 8, t.y + h + 1, t.z + 8));
  });
  return { matrix, color, chunks: [...chunks.values()] };
}

export default {
  name: 'trees',
  async load(ctx) {
    const trees = parseTrees(await ctx.assets.loadBinary(TREES_FILE));
    ctx.progress?.('layer:trees', 0.5, 'Trees');
    // ground from the live heightfield: the baked y goes stale when terrain is reshaped
    for (const t of trees) t.y = ctx.heightfield.getHeight(t.x, t.z);
    const { matrix, color, chunks } = prepare(trees);
    const perType = [0, 0, 0, 0, 0, 0];
    for (const t of trees) perType[t.type]++;

    const uniforms = { uTime: { value: 0 } };
    const material = makeMaterial(uniforms);
    const root = new THREE.Group();
    root.name = 'layer:trees';
    const shadows = !!ctx.quality?.shadows;
    // silhouettes without their own geometry at a LOD share the ROUND mesh there
    const slots = [];
    const meshes = [0, 1, 2].map((lod) => createArchetypes(lod).map((geo, type, all) => {
      (slots[lod] ??= [])[type] = geo ? type : 0;
      if (!geo) return null;
      const shared = type === 0 ? all.reduce((n, g, k) => n + (g ? 0 : perType[k]), 0) : 0;
      const cap = Math.max(1, Math.min(LOD_CAP[lod], perType[type] + shared));
      const mesh = new THREE.InstancedMesh(geo, material, cap);
      mesh.name = `trees:${type}:lod${lod}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = shadows && lod === 0;
      mesh.receiveShadow = shadows && lod === 0;
      root.add(mesh);
      return mesh;
    }));
    ctx.scene.add(root);

    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
    const lastPos = new THREE.Vector3(Infinity, 0, 0), lastQuat = new THREE.Quaternion();
    let lastFov = 0, lastAspect = 0;

    function rebucket(camera) {
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      const cp = camera.position;
      const visible = [];
      for (const ch of chunks) {
        ch.dist = ch.box.distanceToPoint(cp);
        // chunks right around the camera stay in (turning, and shadows from trees behind)
        if (ch.dist < 60 || frustum.intersectsBox(ch.box)) visible.push(ch);
      }
      visible.sort((a, b) => a.dist - b.dist);
      const counts = [0, 1, 2].map(() => [0, 0, 0, 0, 0, 0]);
      const used = [0, 0, 0];
      for (const ch of visible) {
        for (const i of ch.ids) {
          const t = trees[i];
          const d2 = (t.x - cp.x) ** 2 + (t.y - cp.y) ** 2 + (t.z - cp.z) ** 2;
          let lod = d2 < LOD_DIST[0] ** 2 ? 0 : d2 < LOD_DIST[1] ** 2 ? 1 : 2;
          while (lod < 2 && used[lod] >= LOD_CAP[lod]) lod++;
          used[lod]++;
          const slot = slots[lod][t.type];
          const k = counts[lod][slot]++;
          const mesh = meshes[lod][slot];
          const dst = mesh.instanceMatrix.array, dc = mesh.instanceColor.array;
          for (let e = 0; e < 16; e++) dst[k * 16 + e] = matrix[i * 16 + e];
          for (let e = 0; e < 3; e++) dc[k * 3 + e] = color[i * 3 + e];
        }
      }
      meshes.forEach((row, lod) => row.forEach((mesh, type) => {
        if (!mesh) return;
        const count = counts[lod][type];
        mesh.count = count;
        mesh.visible = count > 0;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }));
    }

    function refresh(camera) {
      if (camera.position.distanceToSquared(lastPos) < 36 && Math.abs(camera.quaternion.dot(lastQuat)) > 0.9995
        && camera.fov === lastFov && camera.aspect === lastAspect) return;
      lastPos.copy(camera.position);
      lastQuat.copy(camera.quaternion);
      lastFov = camera.fov;
      lastAspect = camera.aspect;
      rebucket(camera);
    }
    refresh(ctx.camera);

    return {
      count: trees.length,
      update(dt, c) {
        uniforms.uTime.value = c.time;
        refresh(c.camera);
      },
      dispose() {
        ctx.scene.remove(root);
        for (const row of meshes) for (const mesh of row.filter(Boolean)) { mesh.geometry.dispose(); mesh.dispose(); }
        material.dispose();
      },
    };
  },
};

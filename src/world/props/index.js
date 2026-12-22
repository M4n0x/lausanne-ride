// Props layer: street lamps, benches, fountains, bus shelters, walls and fences.
// 8 draw calls: one InstancedMesh per prop model + one merged mesh each for walls and fences.
// Instances / triangles are re-gathered (distance + frustum culled per chunk) when the camera moves.
import * as THREE from 'three';
import { parseProps, PROPS_FILE } from './format.js';
import * as G from './geometry.js';
import { buildWalls, buildFences } from './strips.js';

const CHUNK = 125;
const RADIUS = CHUNK * 0.75;

function instanced(name, geo, material, items, { maxDist, cap, place }) {
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, Math.min(cap, items.length)));
  mesh.name = `props:${name}`;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const o = new THREE.Object3D(), chunks = new Map();
  for (const it of items) {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    place(it, o);
    o.updateMatrix();
    const cx = Math.floor(it.x / CHUNK), cz = Math.floor(it.z / CHUNK), k = `${cx},${cz}`;
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, y: o.position.y, list: [] }));
    c.list.push({ x: it.x, y: o.position.y, z: it.z, m: o.matrix.toArray(new Float32Array(16)) });
  }
  return {
    mesh,
    gather(visible, cp) {
      let n = 0;
      const out = mesh.instanceMatrix.array, limit = mesh.instanceMatrix.count;
      for (const c of visible(chunks, maxDist)) {
        for (const i of c.list) {
          if (n >= limit) break;
          if ((i.x - cp.x) ** 2 + (i.y - cp.y) ** 2 + (i.z - cp.z) ** 2 > maxDist * maxDist) continue;
          out.set(i.m, n++ * 16);
        }
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function merged(name, chunks, material, maxDist, maxVerts) {
  let total = 0;
  for (const c of chunks.values()) total += c.pos.length / 3;
  const cap = Math.max(3, Math.min(total, maxVerts));
  const geo = new THREE.BufferGeometry();
  for (const [attr, key] of [['position', 'pos'], ['normal', 'nor'], ['color', 'col']]) {
    const a = new THREE.BufferAttribute(new Float32Array(cap * 3), 3);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(attr, a);
    for (const c of chunks.values()) if (Array.isArray(c[key])) c[key] = new Float32Array(c[key]);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `props:${name}`;
  mesh.frustumCulled = false;
  return {
    mesh,
    gather(visible) {
      let n = 0;
      for (const c of visible(chunks, maxDist)) {
        const count = c.pos.length / 3;
        if (n + count > cap) break;
        geo.attributes.position.array.set(c.pos, n * 3);
        geo.attributes.normal.array.set(c.nor, n * 3);
        geo.attributes.color.array.set(c.col, n * 3);
        n += count;
      }
      geo.setDrawRange(0, n);
      mesh.visible = n > 0;
      for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
    },
  };
}

export default {
  name: 'props',
  async load(ctx) {
    const data = parseProps(await ctx.assets.loadJSON(PROPS_FILE));
    const hf = ctx.heightfield;
    const ground = (x, z) => hf.getHeight(x, z);
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    const fenceMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const glass = new THREE.MeshLambertMaterial({ color: 0xa9d3e0, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    const stand = (it, o) => { o.position.set(it.x, ground(it.x, it.z) - 0.03, it.z); o.rotation.y = -it.heading; };
    const fountain = (it, o) => {
      // rim height measured from the highest ground under the basin; the wall reaches 0.7 m below
      let y = ground(it.x, it.z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, ground(it.x + dx * it.r, it.z + dz * it.r)));
      o.position.set(it.x, y, it.z);
      o.scale.set(it.r, 1, it.r);
    };
    const shelterGeo = G.shelterGlassGeometry();

    const parts = [
      instanced('lamps', G.lampGeometry(), solid, data.lamps, { maxDist: 380, cap: 450, place: stand }),
      instanced('benches', G.benchGeometry(), solid, data.benches, { maxDist: 200, cap: 350, place: stand }),
      instanced('fountains', G.fountainGeometry(), solid, data.fountains.filter((f) => !f.style), { maxDist: 420, cap: 80, place: fountain }),
      instanced('basins', G.basinGeometry(), solid, data.fountains.filter((f) => f.style), { maxDist: 600, cap: 40, place: fountain }),
      instanced('shelters', G.shelterFrameGeometry(), solid, data.shelters, { maxDist: 450, cap: 60, place: stand }),
      instanced('shelter-glass', shelterGeo, glass, data.shelters, { maxDist: 450, cap: 60, place: stand }),
      merged('walls', buildWalls(data.walls, ground), solid, 500, 120000),
      merged('fences', buildFences(data.fences, ground), fenceMat, 220, 90000),
    ];

    const root = new THREE.Group();
    root.name = 'layer:props';
    const shadows = !!ctx.quality?.shadows;
    for (const { mesh } of parts) {
      mesh.castShadow = shadows && !/glass|fences/.test(mesh.name);
      mesh.receiveShadow = shadows && !/glass|fences/.test(mesh.name);
      root.add(mesh);
    }
    ctx.scene.add(root);

    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
    const lastPos = new THREE.Vector3(Infinity, 0, 0), lastQuat = new THREE.Quaternion();
    let lastProj = 0;

    function refresh(camera) {
      const proj = camera.fov * 10 + camera.aspect;
      if (camera.position.distanceToSquared(lastPos) < 16 && Math.abs(camera.quaternion.dot(lastQuat)) > 0.9995 && proj === lastProj) return;
      lastPos.copy(camera.position); lastQuat.copy(camera.quaternion); lastProj = proj;
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      const cp = camera.position;
      // nearest chunks first, so the caps drop the farthest items
      const visible = (chunks, maxDist) => {
        const out = [];
        for (const c of chunks.values()) {
          c.d = Math.hypot(c.x - cp.x, c.z - cp.z);
          if (c.d > maxDist + RADIUS || cp.y - (c.y ?? 0) > maxDist + 60) continue;
          sphere.center.set(c.x, c.y, c.z);
          sphere.radius = RADIUS + 40;
          if (c.d < 100 || frustum.intersectsSphere(sphere)) out.push(c);
        }
        return out.sort((a, b) => a.d - b.d);
      };
      for (const p of parts) p.gather(visible, cp);
    }
    refresh(ctx.camera);

    return {
      data,
      update(dt, c) { refresh(c.camera); },
      dispose() {
        ctx.scene.remove(root);
        for (const { mesh } of parts) { mesh.geometry.dispose(); mesh.dispose?.(); }
        for (const m of [solid, fenceMat, glass]) m.dispose();
      },
    };
  },
};

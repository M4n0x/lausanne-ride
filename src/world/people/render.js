// Instanced rendering of the crowd: three LOD InstancedMeshes (near / mid / far) sharing one material and
// one baked bone texture. Owner: people agent.
// Per frame: frustum + distance test per person, LOD pick (near capped), instance attributes rewritten for
// the visible ones only (32 floats each). Near and mid meshes cast shadows, into the near cascades only
// (sky SHADOW_NEAR_LAYER: drawn by the main camera, skipped by reflections and the wide far cascade).
import { buildBody } from './body.js';
import { bake } from './rig.js';
import { createPeopleMaterial } from './material.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

export const NEAR_RANGE = 24;   // m: detailed mesh (faces, strand shells), casts shadows
export const MID_RANGE = 85;    // m: medium mesh
export const NEAR_MAX = 100;
export const SHADOW_BEHIND = 14; // m: people just outside the view still cast into it

const LOD_SPECS = [0, 1, 2];

export function createPeopleRenderer(ctx, root, cap) {
  const { THREE } = ctx;
  const bk = bake();
  const tex = new THREE.DataTexture(bk.data, bk.width, bk.height, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const { material, depthMaterial } = createPeopleMaterial(THREE, tex);

  const meshes = LOD_SPECS.map((lod) => {
    const b = buildBody({ lod });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(b.normal, 3));
    const nv = b.position.length / 3, skin = new Float32Array(nv * 3), part = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      skin[i * 3] = b.bones[i * 2]; skin[i * 3 + 1] = b.bones[i * 2 + 1]; skin[i * 3 + 2] = b.weight[i];
      part[i * 3] = b.region[i]; part[i * 3 + 1] = b.t[i]; part[i * 3 + 2] = b.mask[i];
    }
    g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 3));
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 3));
    g.setAttribute('aMorphF', new THREE.BufferAttribute(b.morphF, 3));
    g.setAttribute('aMorphW', new THREE.BufferAttribute(b.morphW, 3));
    g.setAttribute('aMorphC', new THREE.BufferAttribute(b.morphC, 3));
    g.setIndex(new THREE.BufferAttribute(b.index, 1));
    const n = lod === 0 ? NEAR_MAX : cap;
    const attrs = {};
    for (const name of ['iAnimA', 'iAnimB', 'iLook0', 'iLook1']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      attrs[name] = a;
    }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.InstancedMesh(g, material, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    m.name = `people:lod${lod}`;
    m.customDepthMaterial = depthMaterial;
    m.castShadow = lod < 2 && ctx.quality?.shadows !== false;
    m.layers.set(SHADOW_NEAR_LAYER);
    m.receiveShadow = true;
    root.add(m);
    return { mesh: m, attrs, cap: n, tris: b.stats.triangles, count: 0 };
  });

  const frustum = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  const planes = new Float32Array(24);
  const stats = { near: 0, mid: 0, far: 0, triangles: 0, culled: 0 };

  /**
   * crowd: { n, active (Uint8Array), x, y, z, h, s (Float32Array), animA, animB (Float32Array n*4),
   *          look0, look1 (Float32Array n*4) }
   */
  const view = { planes, cx: 0, cy: 0, cz: 0 };
  /** Camera frustum planes (also used by the crowd to spawn out of view). */
  function computeView(camera) {
    camera.updateMatrixWorld();
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth);
    for (let k = 0; k < 6; k++) {
      const p = frustum.planes[k];
      planes[k * 4] = p.normal.x; planes[k * 4 + 1] = p.normal.y; planes[k * 4 + 2] = p.normal.z; planes[k * 4 + 3] = p.constant;
    }
    view.cx = camera.position.x; view.cy = camera.position.y; view.cz = camera.position.z;
    return view;
  }

  function update(crowd, v) {
    const cx = v.cx, cy = v.cy, cz = v.cz;
    for (const L of meshes) L.count = 0;
    let culled = 0;
    const { n, active, x, y, z, h, s, animA, animB, look0, look1 } = crowd;
    const near2 = NEAR_RANGE * NEAR_RANGE, mid2 = MID_RANGE * MID_RANGE, sh2 = SHADOW_BEHIND * SHADOW_BEHIND;
    for (let i = 0; i < n; i++) {
      if (!active[i]) continue;
      const px = x[i], py = y[i] + 0.9 * s[i], pz = z[i];
      const dx = px - cx, dy = py - cy, dz = pz - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      // inside / against the camera: never fill the screen with a torso. Hard cut (no screen-door fade, which read as
      // a grey checkerboard ghost); the crowd steers walkers out of the camera's way so this rarely triggers.
      if (d2 < 0.8 || (dx * dx + dz * dz < 0.5 && cy > y[i] - 0.3 && cy < y[i] + 1.9 * s[i])) continue;
      const r = 1.1 * s[i];
      let inside = true;
      for (let k = 0; k < 6; k++) {
        if (planes[k * 4] * px + planes[k * 4 + 1] * py + planes[k * 4 + 2] * pz + planes[k * 4 + 3] < -r) { inside = false; break; }
      }
      let L;
      if (!inside) {
        if (d2 < sh2 && meshes[0].count < meshes[0].cap) L = meshes[0]; // shadow casters just off-screen
        else { culled++; continue; }
      } else if (d2 < near2 && meshes[0].count < meshes[0].cap) L = meshes[0];
      else if (d2 < mid2) L = meshes[1];
      else L = meshes[2];
      if (L.count >= L.cap) continue;
      const j = L.count++;
      const e = L.mesh.instanceMatrix.array, o = j * 16;
      const c = Math.cos(h[i]) * s[i], sn = Math.sin(h[i]) * s[i], sc = s[i];
      e[o] = c; e[o + 1] = 0; e[o + 2] = sn; e[o + 3] = 0;
      e[o + 4] = 0; e[o + 5] = sc; e[o + 6] = 0; e[o + 7] = 0;
      e[o + 8] = -sn; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0;
      e[o + 12] = x[i]; e[o + 13] = y[i]; e[o + 14] = z[i]; e[o + 15] = 1;
      const q = i * 4, w = j * 4;
      const A = L.attrs;
      for (let k = 0; k < 4; k++) {
        A.iAnimA.array[w + k] = animA[q + k];
        A.iAnimB.array[w + k] = animB[q + k];
        A.iLook0.array[w + k] = look0[q + k];
        A.iLook1.array[w + k] = look1[q + k];
      }
    }
    let tris = 0;
    for (const L of meshes) {
      L.mesh.count = L.count;
      if (L.count) {
        L.mesh.instanceMatrix.clearUpdateRanges();
        L.mesh.instanceMatrix.addUpdateRange(0, L.count * 16);
        L.mesh.instanceMatrix.needsUpdate = true;
        for (const a of Object.values(L.attrs)) { a.clearUpdateRanges(); a.addUpdateRange(0, L.count * 4); a.needsUpdate = true; }
      }
      L.mesh.visible = L.count > 0;
      tris += L.count * L.tris;
    }
    stats.near = meshes[0].count; stats.mid = meshes[1].count; stats.far = meshes[2].count;
    stats.triangles = tris; stats.culled = culled;
  }

  function setShadows(on) { meshes[0].mesh.castShadow = meshes[1].mesh.castShadow = !!on; }

  function dispose() {
    for (const L of meshes) { root.remove(L.mesh); L.mesh.geometry.dispose(); L.mesh.dispose?.(); }
    material.dispose(); depthMaterial.dispose(); tex.dispose();
  }

  return { update, computeView, dispose, setShadows, stats, clips: bk.clips, cycle: bk.cycle, meshes };
}

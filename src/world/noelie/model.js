// Noélie's dedicated 3D character on the cathedral belfry: realistic Rocketbox Female_Adult_01 in a casual red summer
// dress and finely woven straw chapeau, with 2048 px PBR textures (1024 px on low quality), SSS skin wrap, matched
// cotton-linen cloth sheen, and a 60-bone real-time pose solver.
// Loads public/data/noelie/noelie.bin.gz lazily when the rider nears the cathedral, decodes off-thread (worker.js),
// uploads 1 texture/frame, and frustum-culls via a fixed bounding sphere.
import { createNoelieMaterials } from './material.js';
import { createNoeliePose } from './pose.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

export const NOELIE_FILE = 'noelie/noelie.bin.gz';

export function createNoelieModel(ctx) {
  const { THREE, scene, renderer, events } = ctx;
  const root = new THREE.Group();
  root.name = 'layer:noelie';
  root.visible = false;
  scene.add(root);

  const mats = createNoelieMaterials(THREE);
  const bones = [new THREE.Bone()];
  let skeleton = new THREE.Skeleton(bones, [new THREE.Matrix4()]);
  const bounds = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 1.5);

  const emptyGeo = () => {
    const g = new THREE.BufferGeometry();
    const z = (n, s, T = Float32Array, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(new T(3 * s), s, norm));
    z('position', 3); z('normal', 3); z('uv', 2); z('aRough', 1); z('skinIndex', 4, Uint8Array); z('skinWeight', 4, Uint8Array, true);
    g.setIndex([0, 1, 2]);
    g.boundingSphere = bounds.clone();
    return g;
  };
  const makeMesh = (name, mat) => {
    const mesh = new THREE.SkinnedMesh(emptyGeo(), mat);
    mesh.name = name;
    mesh.castShadow = ctx.quality?.shadows !== false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.boundingSphere = bounds.clone(); // SkinnedMesh frustum culling reads mesh.boundingSphere, not geometry.boundingSphere
    mesh.layers.set(SHADOW_NEAR_LAYER);
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh);
    return mesh;
  };

  const bodyMesh = makeMesh('noelie-body', mats.body);
  const costumeMesh = makeMesh('noelie-costume', mats.costume);
  const lashesMesh = makeMesh('noelie-lashes', mats.lashes);
  lashesMesh.castShadow = false;
  const meshes = [bodyMesh, costumeMesh, lashesMesh];

  const offQuality = events?.on?.('quality', (q) => {
    bodyMesh.castShadow = costumeMesh.castShadow = q.shadows !== false;
  });

  let disposed = false, ready = false, failed = false, loading = false, solver = null, worker = null;
  let wantLoad = false;
  const queue = [];
  const pendingTextures = [];
  const poseState = { time: 0, wave: 0, step: null, lookPitch: 0.22, lookYaw: 0 };
  const stats = { ready: false, triangles: 0, state: 'waiting' };

  function setModel(M) {
    solver = createNoeliePose(THREE, M.rest);
    bones.length = 0;
    const inv = [];
    for (let i = 0; i < M.rest.bones.length; i++) {
      const b = new THREE.Bone();
      b.name = M.rest.bones[i];
      b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
      bones.push(b);
      const [jx, jy, jz] = M.rest.joints[i];
      inv.push(new THREE.Matrix4().makeTranslation(-jx, -jy, -jz));
    }
    skeleton.dispose();
    skeleton = new THREE.Skeleton(bones, inv);
    stats.triangles = 0;
    for (const [mesh, key] of [[bodyMesh, 'body'], [costumeMesh, 'costume'], [lashesMesh, 'lashes']]) {
      const G = M[key], g = new THREE.BufferGeometry();
      for (const [name, [array, size, norm]] of Object.entries(G.attributes)) {
        g.setAttribute(name, new THREE.BufferAttribute(array, size, !!norm));
      }
      g.setIndex(new THREE.BufferAttribute(G.index, 1));
      g.boundingSphere = bounds.clone();
      mesh.geometry.dispose();
      mesh.geometry = g;
      mesh.boundingSphere = bounds.clone();
      mesh.bind(skeleton, new THREE.Matrix4());
      stats.triangles += G.index.length / 3;
    }
  }

  async function start() {
    if (loading || disposed || ready || failed) return;
    loading = true;
    stats.state = 'loading';
    try {
      const buf = await ctx.assets.loadBinary(NOELIE_FILE, { priority: 'low' });
      if (disposed) return;
      const ext = renderer.extensions;
      const compress = ext.has('WEBGL_compressed_texture_s3tc') && ext.has('WEBGL_compressed_texture_s3tc_srgb');
      const maxSize = ctx.quality?.preset === 'low' ? 1024 : 2048;
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      const got = await new Promise((resolve, reject) => {
        worker.onerror = (e) => reject(new Error(e.message || 'noelie worker failed'));
        worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
        worker.postMessage({ buf, compress, maxSize }, [buf]);
      });
      worker.terminate(); worker = null;
      if (disposed) return;

      const mkTex = (mips, srgb) => {
        const s = Math.sqrt(compress ? mips[0].length : mips[0].length / 4);
        const levels = mips.map((data, l) => ({ data, width: Math.max(1, s >> l), height: Math.max(1, s >> l) }));
        const t = compress
          ? new THREE.CompressedTexture(levels, s, s, THREE.RGBA_S3TC_DXT5_Format)
          : new THREE.DataTexture(mips[0], s, s, THREE.RGBAFormat);
        if (!compress) t.mipmaps = levels;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = false;
        t.anisotropy = maxSize > 1024 ? 8 : 4;
        t.needsUpdate = true;
        return t;
      };

      const bodyColor = mkTex(got.bodyColor, true);
      const bodyNormal = mkTex(got.bodyNormal, false);
      const costumeColor = mkTex(got.costumeColor, true);
      const costumeNormal = mkTex(got.costumeNormal, false);
      const lashesMap = mkTex(got.lashes, true);
      pendingTextures.push(bodyColor, bodyNormal, costumeColor, costumeNormal, lashesMap);

      queue.push(
        () => renderer.initTexture(bodyColor),
        () => renderer.initTexture(bodyNormal),
        () => renderer.initTexture(costumeColor),
        () => renderer.initTexture(costumeNormal),
        () => renderer.initTexture(lashesMap),
        () => {
          pendingTextures.length = 0; // ownership transfers to mats
          mats.setTextures({ bodyColor, bodyNormal, costumeColor, costumeNormal, lashesMap });
          setModel(got.model);
          ready = stats.ready = true;
          stats.state = 'on';
        },
      );
    } catch (err) {
      worker?.terminate(); worker = null;
      failed = true;
      stats.state = 'failed';
      console.warn('[noelie] model load failed:', err);
    }
  }

  let offState = null;
  if (ctx.state === 'loading') {
    offState = events?.on?.('state', ({ from }) => { if (from === 'loading' && wantLoad) start(); });
  }

  return {
    object3D: root,
    get ready() { return ready; },
    get failed() { return failed; },
    get stats() { return stats; },
    get handHeight() {
      const i = solver?.I?.['R Hand'];
      return i !== undefined ? solver.p[i].y : 0;
    },
    setModel, // for unit tests without WebGL
    /** Update world placement and 60-bone pose each frame. place: from tower.js createWatch; eye: { x, y, z } of rider/camera. */
    update(place, eye) {
      if (place && !loading && !ready && !failed && !disposed) {
        wantLoad = true;
        if (ctx.state !== 'loading') start();
      }
      if (queue.length && !disposed) queue.shift()();
      if (!ready || !solver || !place) { root.visible = false; return; }
      root.visible = true;
      root.position.set(place.x, place.y, place.z);
      // Model faces -z in rest pose; heading h puts forward at (sin h, 0, -cos h)
      root.rotation.set(0, -place.h, 0);

      poseState.time = place.time ?? 0;
      poseState.wave = place.wave ?? 0;
      poseState.step = place.step ?? null;
      if (eye && Number.isFinite(eye.x + eye.z)) {
        const dx = eye.x - place.x, dz = eye.z - place.z, horiz = Math.hypot(dx, dz) || 1;
        const dy = (place.y + 1.61) - (Number.isFinite(eye.y) ? eye.y + 1.4 : place.y - 30);
        poseState.lookPitch = Math.atan2(dy, horiz);
        const toSam = Math.atan2(dx, -dz);
        let diff = toSam - place.h;
        diff -= Math.round(diff / (2 * Math.PI)) * 2 * Math.PI;
        poseState.lookYaw = -diff * 0.65;
      } else {
        poseState.lookPitch = 0.22;
        poseState.lookYaw = 0;
      }

      const M = solver.update(poseState);
      for (let i = 0; i < M.length; i++) bones[i].matrixWorld.copy(M[i]);
    },
    dispose() {
      disposed = true;
      queue.length = 0;
      for (const t of pendingTextures) t.dispose();
      pendingTextures.length = 0;
      worker?.terminate(); worker = null;
      if (typeof offState === 'function') offState();
      if (typeof offQuality === 'function') offQuality();
      for (const m of meshes) { m.geometry.dispose(); m.removeFromParent(); }
      skeleton.dispose();
      mats.dispose();
      scene.remove(root);
    },
  };
}

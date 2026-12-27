// The rider: a real person (Microsoft Rocketbox avatar, MIT License, see public/data/rider/LICENSE-rocketbox.txt) on the
// bike of bike-model.js, with a fitted helmet and backpack. Owner: people agent.
//
// Skinned meshes on one skeleton of 56 bones: body (own material: photographed colour + normal map), backpack (the bike's
// cloth material) and helmet (its clear-coated paint). Looking ahead in first person a fourth takes their place, what one then sees of
// oneself (data.js, ownView); their shadow stays a whole person's. They exist from the start with one empty triangle, so their
// programs compile with the scene. public/data/rider/rider.bin.gz loads after `ready`; worker.js unpacks it and
// compresses the textures; then one upload per frame, and the stand-in body gives way in a single frame. If anything
// fails, the stand-in stays.
import { createRiderMaterial } from './material.js';
import { parseRider } from './data.js';

export const RIDER_FILE = 'rider/rider.bin.gz';

export function createRider(THREE, { parent, cloth, paint, setRider, swap }) {
  const { material, uniforms, dispose: disposeMaterial } = createRiderMaterial(THREE);
  // The bones are plain matrices in the bike's (leaning) frame, never part of the scene graph.
  const bones = [new THREE.Bone()];
  let skeleton = new THREE.Skeleton(bones, [new THREE.Matrix4()]);
  const empty = (accessory) => {
    const g = new THREE.BufferGeometry(), z = (n, s, T = Float32Array, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(new T(3 * s), s, norm));
    z('position', 3); z('normal', 3); z('uv', 2); z('skinIndex', 4, Uint8Array); z('skinWeight', 4, Uint8Array, true);
    if (accessory) { z('color', 3); z('rough', 1); } else z('aRough', 1);
    g.setIndex([0, 1, 2]);
    return g;
  };
  const make = (name, mat, accessory) => {
    const mesh = new THREE.SkinnedMesh(empty(accessory), mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bindMode = THREE.DetachedBindMode; // bone matrices are relative to the mesh's parent, not to the world
    mesh.bind(skeleton, new THREE.Matrix4());
    parent.add(mesh);
    return mesh;
  };
  const body = make('rider-body', material, false), pack = make('rider-pack', cloth, true), helmet = make('rider-helmet', paint, true);
  const own = make('rider-own', material, false), meshes = [body, pack, helmet, own];
  let disposed = false, renderer = null, solver = null, queue = [], fp = false, eye = null, inside = false, headless = Infinity, worker = null;
  // Who looks decides what is drawn (w20): the player's own camera, while it looks out of the person's eyes, sees them without head and helmet; looking
  // ahead it stands a little behind the eyes, `inside` the chest, and sees `own`, forearms, hands and legs. The sun and the lake's
  // mirror always see the whole person (before, their shadow was that of two arms and two legs with light between them).
  own.castShadow = own.visible = false;
  const mine = (camera) => fp && (!eye || camera === eye);
  for (const mesh of [body, pack, helmet]) {
    mesh.onBeforeRender = (r, scene, camera) => {
      renderer = r;
      mesh.geometry.setDrawRange(0, !mine(camera) ? Infinity : inside || mesh === helmet ? 0 : mesh === body ? headless : Infinity);
    };
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
  }
  own.onBeforeRender = (r, scene, camera) => own.geometry.setDrawRange(0, mine(camera) ? Infinity : 0);
  const ELBOW = 0.02, elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), arms = []; // m the closed end stands out over the joint

  const self = {
    on: false, meshes, material, stats: { triangles: 0, state: 'waiting' },
    /** Called by the bike model after the solver ran. */
    frame() {
      if (!solver) return;
      const n = solver.M.length;
      for (let i = 0; i < n; i++) bones[i].matrixWorld.copy(solver.M[i]);
      arms.forEach(([fore, hand], k) => { // everything above the elbow, in one point
        elbow.setFromMatrixPosition(solver.M[fore]); wrist.setFromMatrixPosition(solver.M[hand]);
        bones[n + k].matrixWorld.makeScale(1e-4, 1e-4, 1e-4).setPosition(elbow.addScaledVector(wrist.sub(elbow).normalize(), -ELBOW));
      });
    },
    /** `camera`: the one that looks out of the person's eyes (none given: every camera does); `chest`: it stands in the chest, not in the head */
    setFirstPerson(v, camera = null, chest = false) { fp = v; eye = camera; inside = v && chest; own.visible = self.on && inside; },
    /** Parsed file → geometry and skeleton, without textures (tests, viewers). */
    setModel(R) {
      solver = setRider(R.rest);
      bones.length = 0;
      for (const n of [...R.rest.bones, 'L Elbow end', 'R Elbow end']) { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; bones.push(b); }
      const inv = R.bind.map((a) => new THREE.Matrix4().fromArray(a).invert());
      arms.length = 0;
      for (const s of ['L', 'R']) { arms.push([R.rest.bones.indexOf(`${s} Forearm`), R.rest.bones.indexOf(`${s} Hand`)]); inv.push(new THREE.Matrix4()); }
      skeleton.dispose();
      skeleton = new THREE.Skeleton(bones, inv);
      self.stats.triangles = 0;
      for (const [mesh, key] of [[body, 'body'], [pack, 'pack'], [helmet, 'helmet']]) {
        const G = R[key], g = new THREE.BufferGeometry();
        for (const [name, [array, size, norm]] of Object.entries(G.attributes)) g.setAttribute(name, new THREE.BufferAttribute(array, size, !!norm));
        g.setIndex(new THREE.BufferAttribute(G.index, 1));
        mesh.geometry.dispose(); mesh.geometry = g;
        mesh.bind(skeleton, new THREE.Matrix4());
        self.stats.triangles += G.index.length / 3;
      }
      headless = R.body.headless;
      const g = new THREE.BufferGeometry();
      for (const name of Object.keys(R.body.attributes)) g.setAttribute(name, name === 'skinIndex' ? new THREE.BufferAttribute(R.body.own.skinIndex, 4) : body.geometry.getAttribute(name));
      g.setIndex(new THREE.BufferAttribute(R.body.own.index, 1));
      own.geometry.dispose(); own.geometry = g; own.bind(skeleton, new THREE.Matrix4());
    },
    show() {
      swap(); self.on = true; self.stats.state = 'on'; own.visible = inside;
    },
    dispose() {
      disposed = true; worker?.terminate();
      for (const m of meshes) { m.geometry.dispose(); m.removeFromParent(); }
      skeleton.dispose(); disposeMaterial();
    },
    /** One upload per frame (called from update through the bike model). */
    step() { if (queue.length && !disposed) queue.shift()(); },
  };

  async function start(assets) {
    if (disposed) return;
    self.stats.state = 'loading';
    // on the bike the rider is in every picture: before the textures of the houses; during the opening flight there is time
    const buf = await assets.loadBinary(RIDER_FILE, { priority: window.__game?.state === 'ride' ? 'high' : 'low' });
    if (disposed) return;
    while (!renderer) { await new Promise((r) => setTimeout(r, 200)); if (disposed) return; }
    const ext = renderer.extensions, compress = ext.has('WEBGL_compressed_texture_s3tc') && ext.has('WEBGL_compressed_texture_s3tc_srgb');
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const got = await new Promise((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message || 'rider worker failed'));
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
      worker.postMessage({ buf, compress }, [buf]);
    });
    worker.terminate(); worker = null;
    if (disposed) return;
    const tex = (mips, srgb) => {
      const s = Math.sqrt(compress ? mips[0].length : mips[0].length / 4);
      const levels = mips.map((data, l) => ({ data, width: Math.max(1, s >> l), height: Math.max(1, s >> l) }));
      const t = compress ? new THREE.CompressedTexture(levels, s, s, THREE.RGBA_S3TC_DXT5_Format) : new THREE.DataTexture(mips[0], s, s, THREE.RGBAFormat);
      if (!compress) t.mipmaps = levels;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    };
    const color = tex(got.color, true), normal = tex(got.normal, false);
    queue.push(() => renderer.initTexture(color), () => renderer.initTexture(normal), () => { uniforms(color, normal); self.setModel(got.model); }, () => self.show());
  }
  if (typeof window !== 'undefined') {
    (function wait() {
      if (disposed) return;
      if (!window.__game?.ready) { setTimeout(wait, 400); return; }
      import('../../core/assets.js').then((m) => start(m.default)).catch((err) => { self.stats.state = 'failed'; console.warn('[rider] the stand-in stays:', err); });
    })();
  }
  return self;
}
export { parseRider };

// hero-flon layer (Wave 8): faithful models of the Flon's landmark buildings, replacing the generic blocks
// (ARCHITECTURE §5.6): MAD (murals), Les Jumeaux (Port-Franc warehouses) with the MAD canopy, loading dock and the
// glass roof between them, Pathé Flon (channel-glass box), Flon Pépinières (lace screen), the membrane-cushion
// building at the east end of the Esplanade, the pale green glass office ("Quartier du Flon") and the Tour Bel-Air /
// Bel-Air Métropole (east part of the merged block 742, hidden through ctx.hiddenBuildingParts).
// Owner: hero-flon agent. Data: public/data/hero-flon/flon.json (pipeline/hero-flon/build.mjs); geometry from
// models.js (Node-safe), textures drawn at load (paint.js). Two LODs (near ≤ NEAR_DIST m of the cluster, far
// beyond), one mesh per material each → ≤ 8 draw calls (+1 far-cascade shadow proxy); CPU per frame: one distance test.
import { buildFlonSteps } from './models.js';
import { FLON_FILE, ROOFS_FILE, NEAR_DIST, MATS } from './layout.js';
import { paintAtlas, laceTile, drawRoofs, ashlarTile } from './paint.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { loadPbrSet } from '../../core/pbr.js';

/** Material settings. set: CC0 PBR set; size: metres per tile; mean: the set's mean linear albedo. */
const DEF = {
  paint: { roughness: 0.92, detail: { set: 'facade-plaster', size: 2.5 } },
  stone: { roughness: 0.85, set: 'props-limestone', size: 2.0, mean: [0.396, 0.371, 0.311] },
  roof: { roughness: 0.8, set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541] },
  gravel: { roughness: 0.95, set: 'ground-gravel', size: 2.0, mean: [0.4673, 0.3769, 0.2665] },
  glass: { roughness: 0.07, metalness: 0.2 },
  metal: { roughness: 0.48, metalness: 0.55 },
  lace: { roughness: 0.42, metalness: 0.55, alphaTest: 0.5 },
  // Tour Bel-Air limestone: drawn ashlar courses (colour × vertex colour) + limestone relief in world metres
  ashlar: { roughness: 0.86, detail: { set: 'props-limestone', size: 2.0 } },
};

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

function createMaterials(ctx, atlasCanvas, laceCanvas, ashlarCanvas) {
  const { THREE } = ctx;
  const mats = {};
  for (const name of MATS) {
    const d = DEF[name];
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide,
      alphaTest: d.alphaTest ?? 0,
    });
    m.name = `hero-flon:${name}`;
    mats[name] = m;
  }
  // paint: atlas (uv) × vertex colour; plaster relief + roughness + AO in world metres (uv1)
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  mats.paint.map = atlas;
  const lace = new THREE.CanvasTexture(laceCanvas);
  lace.colorSpace = THREE.SRGBColorSpace;
  lace.wrapS = lace.wrapT = THREE.RepeatWrapping;
  lace.repeat.set(1 / 4, 1 / 4);
  lace.anisotropy = atlas.anisotropy;
  mats.lace.map = lace;
  const ashlar = new THREE.CanvasTexture(ashlarCanvas);
  ashlar.colorSpace = THREE.SRGBColorSpace;
  ashlar.wrapS = ashlar.wrapT = THREE.RepeatWrapping;
  ashlar.repeat.set(1 / 4, 1 / 4);
  ashlar.anisotropy = atlas.anisotropy;
  mats.ashlar.map = ashlar;
  const own = [atlas, lace, ashlar];

  for (const [name, d] of Object.entries(DEF)) {
    const m = mats[name];
    const spec = d.detail || (d.set ? d : null);
    if (!spec) continue;
    loadPbrSet(ctx, spec.set, { repeat: [1 / spec.size, 1 / spec.size] }).then((r) => {
      if (!r || m.userData.disposed) return;
      if (d.detail) {
        // detail maps only, on uv1 (world metres); the colour stays the atlas
        for (const k of ['normalMap', 'roughnessMap', 'aoMap']) {
          if (!r.maps[k]) continue;
          const t = r.maps[k].clone();
          t.channel = 1; t.needsUpdate = true; own.push(t);
          m[k] = t;
        }
        if (m.normalMap) m.normalScale.set(0.6, 0.6);
        if (m.roughnessMap) m.roughness = 1;
      } else {
        Object.assign(m, r.maps);
        for (const k of ['aoMap']) if (m[k]) { const t = m[k].clone(); t.channel = 1; t.needsUpdate = true; own.push(t); m[k] = t; }
        if (r.maps.roughnessMap) m.roughness = 1;
        if (r.maps.metalnessMap) m.metalnessMap = null; // stone, tiles and gravel are dielectric
        m.color.setRGB(1 / d.mean[0], 1 / d.mean[1], 1 / d.mean[2]); // vertex colour = real albedo
      }
      m.needsUpdate = true;
    }).catch((e) => console.warn(`[hero-flon] PBR set ${spec.set} unavailable`, e?.message || e));
  }
  return { mats, own };
}

function toMeshes(THREE, kit, mats, group) {
  const out = [];
  for (const name of MATS) {
    const p = kit.parts[name];
    if (!p.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(p.uv1, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[name]);
    m.name = `hero-flon:${group}:${name}`;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    out.push(m);
  }
  return out;
}

/** (x, z) → underside (m) of the MAD canopy or the twins' glass roof, else null (ARCHITECTURE §5.6). */
export function makeCeiling(ceilings) {
  const inPoly = (poly, x, z) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const boxes = ceilings.map((c) => {
    const xs = c.poly.map((p) => p[0]), zs = c.poly.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  return (x, z) => {
    for (let i = 0; i < ceilings.length; i++) {
      const b = boxes[i];
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (inPoly(ceilings[i].poly, x, z)) return ceilings[i].y;
    }
    return null;
  };
}

export default {
  name: 'hero-flon',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(FLON_FILE);
    // the model build in steps of < 50 ms, one per frame
    const job = buildFlonSteps(data, (x, z) => hf.getHeight(x, z));
    const stepMs = [];
    for (const step of job.steps) {
      const t0 = performance.now();
      step();
      stepMs.push(+(performance.now() - t0).toFixed(1));
      await nextFrame();
    }
    const built = job.result();
    const tBuild = Math.max(...stepMs);
    const t1 = performance.now();
    const atlasCanvas = paintAtlas();
    const tAtlas = performance.now() - t1;
    await nextFrame();
    const t2 = performance.now();
    const laceCanvas = laceTile();
    const ashlarCanvas = ashlarTile();
    const tLace = performance.now() - t2;
    await nextFrame();
    const { mats, own } = createMaterials(ctx, atlasCanvas, laceCanvas, ashlarCanvas);

    const root = new THREE.Group();
    root.name = 'layer:hero-flon';
    const near = toMeshes(THREE, built.near, mats, 'near');
    const far = toMeshes(THREE, built.far, mats, 'far');
    const shadows = () => !!ctx.quality?.shadows;
    for (const m of [...near, ...far]) { m.castShadow = shadows(); m.receiveShadow = true; root.add(m); }
    for (const m of far) m.visible = false;
    // shadows (ARCHITECTURE §5.3): the detailed near meshes cast into the near cascades only (layer 7); the far
    // cascade gets one merged shell proxy (layer 6) while the near LOD is shown
    for (const m of near) m.layers.set(SHADOW_NEAR_LAYER);
    const proxyGeo = new THREE.BufferGeometry();
    {
      const parts = far.map((m) => m.geometry.attributes.position.array);
      const arr = new Float32Array(parts.reduce((n, a) => n + a.length, 0));
      let o = 0; for (const a of parts) { arr.set(a, o); o += a.length; }
      proxyGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      proxyGeo.computeBoundingSphere();
    }
    const proxyMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.name = 'hero-flon:shadow-proxy';
    proxy.layers.set(SHADOW_PROXY_LAYER);
    proxy.castShadow = shadows();
    proxy.matrixAutoUpdate = false;
    root.add(proxy);
    scene.add(root);

    // replace the generic buildings (ARCHITECTURE §5.6)
    const hidden = (ctx.hiddenBuildings ??= new Set());
    for (const id of built.ids) hidden.add(id);
    // Tour Bel-Air: the east part of the merged block 742 only
    const partList = (ctx.hiddenBuildingParts ??= []);
    for (const p of built.parts) partList.push(p);
    ctx.events?.emit?.('buildings:hidden', { ids: built.ids, parts: built.parts });

    // roof orthophotos: after the layer is up, low priority (never blocks ready)
    assets.loadBinary(ROOFS_FILE, { priority: 'low' })
      .then((buf) => createImageBitmap(new Blob([buf], { type: 'image/webp' })))
      .then((img) => { if (mats.paint.userData.disposed) return; drawRoofs(atlasCanvas, img); mats.paint.map.needsUpdate = true; img.close?.(); })
      .catch((e) => console.warn('[hero-flon] roofs', e?.message || e));

    const ceiling = makeCeiling(built.ceilings);
    (ctx.cameraCeilings ??= []).push(ceiling);

    const count = (ms) => ms.reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0);
    const stats = {
      ids: built.ids, drawCallsNear: near.length, drawCallsFar: far.length,
      trianglesNear: count(near), trianglesFar: count(far),
      buildMs: +tBuild.toFixed(1), buildStepsMs: stepMs, parts: built.parts.map((p) => p.id), atlasMs: +tAtlas.toFixed(1), laceMs: +tLace.toFixed(1), buildings: built.info.buildings,
    };
    ctx.heroFlon = stats;

    const offQuality = ctx.events?.on?.('quality', (q) => { for (const m of [...near, ...far, proxy]) m.castShadow = !!q.shadows; });
    const bb = built.bbox, cam = new THREE.Vector3();
    let isNear = true;
    return {
      stats,
      update() {
        ctx.camera.getWorldPosition(cam);
        const dx = Math.max(bb.x0 - cam.x, 0, cam.x - bb.x1), dz = Math.max(bb.z0 - cam.z, 0, cam.z - bb.z1);
        const dy = Math.max(0, cam.y - 500);
        const d = Math.hypot(dx, dz, dy);
        const want = isNear ? d < NEAR_DIST + 15 : d < NEAR_DIST - 15;
        if (want !== isNear) {
          isNear = want;
          for (const m of near) m.visible = isNear;
          for (const m of far) m.visible = !isNear;
          proxy.visible = isNear;
        }
      },
      dispose() {
        const k = ctx.cameraCeilings?.indexOf(ceiling) ?? -1;
        if (k >= 0) ctx.cameraCeilings.splice(k, 1);
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const m of [...near, ...far]) m.geometry.dispose();
        proxyGeo.dispose(); proxyMat.dispose();
        for (const p of built.parts) { const k = ctx.hiddenBuildingParts?.indexOf(p) ?? -1; if (k >= 0) ctx.hiddenBuildingParts.splice(k, 1); }
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); }
        for (const t of own) t.dispose();
      },
    };
  },
};

// Heroes layer — hand-built hero models for Lausanne's star landmarks, placed on top of the generic layers.
// Owner: heroes agent. Data: public/data/heroes/heroes.json (pipeline/heroes/build.mjs).
//   - Escaliers du Marché (escaliers.js, w19): wooden steps, walls, posts and roofs as measured, in an opening of the ground
//   - Cathédrale: the whole church (cathedral.js) in place of swissBUILDINGS3D building 722 (ARCHITECTURE §5.6), in two
//     details: near (within CATH_NEAR of the camera) and far (one mesh, also the near model's far-cascade shadow)
//   - Terrace parapets around the cathedral and on the Esplanade du Château
//   - Place de la Palud: Fontaine de la Justice
//   - Sentier des Colombes (colombes.js, w19): covered stairs, platform and fountain in place of building 706
//   - Below the station (grancy.js, w19): the shops at Boulevard de Grancy 4, and on the Terrasse Alfred-Stucky the brick house and the lifts
// Photoreal (ARCHITECTURE §9): MeshStandardMaterials with CC0 PBR sets (swapped in when loaded, never blocking
// `ready`); vertex colours are real albedo, divided by each set's mean albedo once its texture is on. Only the
// lanterns emit. One mesh per material per group: "near" (escaliers + fountain, drawn within CULL_DIST), "parapets"
// (always), cathedral near (5) or far (1).
import { buildParapets, buildFountain } from './builders.js';
import { buildEscaliers, escaliersCeiling } from './escaliers.js';
import { buildColombes, colombesCeiling, COLOMBES } from './colombes.js';
import { buildGrancy, HIDDEN as GRANCY_PART, HOUSE as GRANCY_HOUSE } from './grancy.js';
import { buildCathedral, CATHEDRAL_ID } from './cathedral.js';
import { toWorld } from './cath-kit.js';
import { createCathedralStone, createCathedralTiles, kitGeometry } from './cath-material.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { HEROES_FILE } from './colliders.js';
import { pbrMaps } from '../../core/pbr.js';

const CULL_DIST = 600;   // m: escaliers and fountain are drawn within this distance of the camera

/** Material parts used by the builders. set: CC0 PBR set, size: metres per texture tile, mean: linear albedo. */
const MATS = {
  stone: { set: 'props-limestone', size: 2.0, mean: [0.396, 0.371, 0.311], roughness: 0.88 },
  molasse: { set: 'facade-molasse', size: 2.4, mean: [0.531, 0.526, 0.482], roughness: 0.9 },
  wood: { set: 'road-wood', size: 2.0, mean: [0.122, 0.092, 0.063], roughness: 0.85 },
  tiles: { set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541], roughness: 0.8 },
  paint: { roughness: 0.78 },
  plain: { roughness: 0.55, metalness: 0.4 },
  glass: { roughness: 0.12, metalness: 0.1 },
  porch: { roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.55 },
  lamp: { roughness: 0.4, emissive: [1.0, 0.66, 0.34], emissiveIntensity: 1.6 },
  ashlar: { set: 'hero-stfrancois-molasse', size: 3.0, mean: [0.5002, 0.497, 0.4886], roughness: 0.9 }, // coursed masonry
  water: { roughness: 0.05, transparent: true, opacity: 0.62, streaks: true },                          // fountain jets
};

/** Falling-water streaks (alpha-ish luminance stripes along v), scrolled every frame. */
function streakTexture(THREE) {
  const W = 8, H = 64, d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = 0.72 + 0.28 * Math.sin(j * 0.9 + i * 2.1) * Math.sin(j * 0.37 + 1.3 * i);
    const k = (j * W + i) * 4;
    d[k] = d[k + 1] = d[k + 2] = Math.round(255 * Math.min(1, v)); d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function createMaterials(ctx) {
  const { THREE } = ctx;
  const mats = {};
  for (const [name, d] of Object.entries(MATS)) {
    if (name === 'tiles') { mats.tiles = createCathedralTiles(ctx, d); continue; }     // flat tiles on every old roof here
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide,
      transparent: !!d.transparent, opacity: d.opacity ?? 1, depthWrite: !d.transparent,
    });
    if (d.emissive) { m.emissive.setRGB(...d.emissive); m.emissiveIntensity = d.emissiveIntensity; }
    if (d.streaks) { m.map = streakTexture(THREE); m.userData.scroll = m.map; }
    m.name = `heroes:${name}`;
    mats[name] = m;
    if (d.set) {
      pbrMaps(ctx, m, d.set, {
        repeat: [1 / d.size, 1 / d.size],
        apply: (r) => {
          if (r.maps.roughnessMap) m.roughness = 1; // roughness lives in the ORM texture
          m.color.setRGB(1 / d.mean[0], 1 / d.mean[1], 1 / d.mean[2]); // vertex colour = real albedo
        },
      });
    }
  }
  return mats;
}

export const CATH_NEAR = 250; // m from the middle of the church (hysteresis ± 12 m)

/** Near model: one mesh per material; far model: one mesh. Hides the generic building. */
async function createCathedral(ctx, mats, root, stats) {
  const { THREE } = ctx;
  const t0 = performance.now();
  const far = buildCathedral({ near: false });
  let ms = performance.now() - t0;
  await new Promise((r) => setTimeout(r, 0));
  const t1 = performance.now();
  const kit = buildCathedral({ near: true });
  const own = [createCathedralStone(ctx), createCathedralStone(ctx, { textured: false }), createCathedralStone(ctx, { set: 'heroes-carved', size: 1 })];
  const mat = { stone: own[0], carved: own[2] };
  const meshes = [];
  const add = (name, parts, mat) => {
    const m = new THREE.Mesh(kitGeometry(THREE, parts), mat);
    m.name = `heroes:cathedral:${name}`;
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.receiveShadow = true;
    m.userData.shadow = name === 'stone' || name === 'tiles' || name === 'glass' || name === 'far';   // glass: or the sun crosses the nave
    root.add(m); meshes.push(m);
    return m;
  };
  const near = Object.entries(kit.parts).map(([k, p]) => add(k, [p], mat[k] ?? mats[k]));
  const farMesh = add('far', Object.values(far.parts), own[1]);
  // near casters draw into the two finest shadow cascades only; the far mesh is their proxy in the wide one
  for (const m of near) if (m.userData.shadow) m.layers.set(SHADOW_NEAR_LAYER);
  ms += performance.now() - t1;
  stats.cathedral = { triangles: kit.triangles, far: far.triangles, buildMs: Math.round(ms) };
  (ctx.hiddenBuildings ??= new Set()).add(CATHEDRAL_ID);
  ctx.events?.emit?.('buildings:hidden', { ids: [CATHEDRAL_ID] });
  const [cx, cz] = toWorld(-22, 0);
  let isNear = null;
  return {
    meshes, drawCalls: near.length,
    update(cam) {
      const d = Math.hypot(cam.x - cx, cam.y - 550, cam.z - cz), want = d < CATH_NEAR + (isNear ? 12 : -12);
      if (want === isNear) return;
      isNear = want;
      for (const m of near) m.visible = want;
      farMesh.layers.set(want ? SHADOW_PROXY_LAYER : 0);
    },
    dispose() {
      for (const m of own) { m.userData.disposed = true; m.dispose(); }
      ctx.hiddenBuildings?.delete(CATHEDRAL_ID);
      ctx.events?.emit?.('buildings:hidden', { ids: [] });
    },
  };
}

/** Merge builder parts by material → one mesh per material. */
function toMeshes(THREE, builders, mats, group) {
  const out = [];
  for (const name of Object.keys(MATS)) {
    const parts = builders.map((b) => b.parts[name]).filter((p) => p && p.pos.length);
    if (!parts.length) continue;
    const cat = (k) => new Float32Array(parts.flatMap((p) => p[k]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(cat('pos'), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(cat('nrm'), 3));
    g.setAttribute('color', new THREE.BufferAttribute(cat('col'), 3));
    const uv = new THREE.BufferAttribute(cat('uv'), 2);
    g.setAttribute('uv', uv);
    g.setAttribute('uv1', uv); // aoMap (ORM) uses the same mapping
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[name]);
    m.name = `heroes:${group}:${name}`;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    m.userData.shadow = !MATS[name].transparent && name !== 'lamp';
    out.push(m);
  }
  return out;
}

export default {
  name: 'heroes',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(HEROES_FILE);
    const root = new THREE.Group();
    root.name = 'layer:heroes';
    const mats = createMaterials(ctx);
    const stats = { triangles: 0, drawCalls: 0 };

    const esc = buildEscaliers(data.escaliers, hf);
    stats.escaliers = { triangles: esc.builder.triangles + esc.masonry.triangles, ...esc.info };
    const fountains = data.fountains.map((f) => {
      const fo = buildFountain(f, hf);
      stats[`fountain-${f.id}`] = { triangles: fo.builder.triangles };
      return fo.builder;
    });
    const parapets = buildParapets(data.parapets ?? []);
    stats.parapets = { triangles: parapets.builder.triangles, count: parapets.count };
    const cath = await createCathedral(ctx, mats, root, stats);

    const colombes = buildColombes((x, z) => hf.getHeight(x, z));
    stats.colombes = { triangles: colombes.triangles };
    const grancy = buildGrancy();
    stats.grancy = { triangles: grancy.triangles };
    for (const id of [COLOMBES.building, GRANCY_HOUSE.building]) (ctx.hiddenBuildings ??= new Set()).add(id);
    (ctx.hiddenBuildingParts ??= []).push(GRANCY_PART);
    ctx.events?.emit?.('buildings:hidden', { ids: [COLOMBES.building, GRANCY_HOUSE.building], parts: [GRANCY_PART] });
    const near = toMeshes(THREE, [esc.builder, ...fountains], mats, 'near');
    for (const m of near) m.userData.cull = CULL_DIST;
    const meshes = [...near, ...toMeshes(THREE, [parapets.builder, esc.masonry], mats, 'parapets'), ...toMeshes(THREE, [colombes], mats, 'colombes'), ...toMeshes(THREE, [grancy], mats, 'grancy')];
    // its small parts (water, panes, fittings: 0.3k triangles, a draw call each in every pass) are under a pixel from there
    for (const m of meshes) if (/:(colombes:(plain|glass|water)|grancy:glass)$/.test(m.name)) m.userData.cull = CULL_DIST;

    // camera ceiling (ARCHITECTURE §5.6): underside of the beams under the roofs of the Escaliers
    const ceiling = escaliersCeiling(data.escaliers);
    (ctx.cameraCeilings ??= []).push(ceiling, colombesCeiling);

    const shadows = () => !!ctx.quality?.shadows;
    for (const m of meshes) {
      m.castShadow = m.userData.shadow && shadows();
      m.receiveShadow = true;
      stats.triangles += m.geometry.attributes.position.count / 3;
      stats.drawCalls++;
      root.add(m);
    }
    for (const m of cath.meshes) m.castShadow = m.userData.shadow && shadows();
    stats.triangles += stats.cathedral.triangles;
    stats.drawCalls += cath.drawCalls;
    const all = [...meshes, ...cath.meshes];
    scene.add(root);
    ctx.heroes = stats;

    const offQuality = ctx.events?.on?.('quality', (q) => { for (const m of all) m.castShadow = m.userData.shadow && !!q.shadows; });
    const cam = new THREE.Vector3();
    ctx.camera.getWorldPosition(cam);
    cath.update(cam);
    return {
      stats,
      update() {
        const flow = mats.water.userData.scroll;
        if (flow) flow.offset.y = -((performance.now() / 1000) * 1.6) % 1; // water runs down the jets
        ctx.camera.getWorldPosition(cam);
        cath.update(cam);
        for (const m of meshes) {
          const d = m.userData.cull;
          if (!d) continue;
          const s = m.geometry.boundingSphere;
          m.visible = cam.distanceTo(s.center) < d + s.radius;
        }
      },
      dispose() {
        for (const f of [ceiling, colombesCeiling]) { const k = ctx.cameraCeilings?.indexOf(f) ?? -1; if (k >= 0) ctx.cameraCeilings.splice(k, 1); }
        for (const id of [COLOMBES.building, GRANCY_HOUSE.building]) ctx.hiddenBuildings?.delete(id);
        if (ctx.hiddenBuildingParts) ctx.hiddenBuildingParts = ctx.hiddenBuildingParts.filter((p) => p !== GRANCY_PART);
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        cath.dispose();
        for (const m of all) m.geometry.dispose();
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.userData.scroll?.dispose(); m.dispose(); }
      },
    };
  },
};

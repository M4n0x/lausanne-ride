// hero-stfrancois layer (Wave 8): faithful models of the landmark buildings around Place Saint-François, replacing
// the generic swissBUILDINGS3D blocks (ARCHITECTURE §5.6 "Building replacement").
//   - Église Saint-François (church.js, own model on the plan measured from the laser: church-plan.js): walls, buttresses, roofs, the tower's belfry
//     stage, corner turrets and green copper spire
//   - Hôtel des Postes (1900), Banque Cantonale Vaudoise (1903) and Place Saint-François 16 (UBS): limestone
//     palaces with rusticated ground floors, columns, cornices, balustrades, slate mansards and dormers
//   - Chapelle de Guillaume Tell on Montbenon (chapel.js, hand-built; in both LOD groups, it is far from the square)
// Data: public/data/hero-stfrancois/stfrancois.json (pipeline/hero-stfrancois/build.mjs). Geometry is generated
// here (build.js, Node-safe) in two LODs: 'near' (within NEAR_DIST of the square) and 'far'. One mesh per material
// and LOD → ≤ 6 draw calls on screen. CPU per frame: one distance test.
// Shadows (ARCHITECTURE §5.3): the near model casts into the near cascades only; the far cascade gets one merged proxy
// of the far model, whose walls have no window holes.
import { buildStFrancois } from './build.js';
import { buildChapel } from './chapel.js';
import { DATA_FILE, HIDDEN_IDS } from './colliders.js';
import { pbrMaps } from '../../core/pbr.js';
import { createCathedralTiles } from '../heroes/cath-material.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';

export const CENTER = { x: -40, z: -575 };
export const NEAR_DIST = 290; // camera within this distance of the square centre → near LOD (hysteresis ±20 m)

/** set: CC0 PBR set, size: metres per tile, mean: linear mean albedo of the set's albedo map. */
const MATS = {
  stone: { set: 'hero-stfrancois-ashlar', size: 3.0, mean: [0.5, 0.5, 0.5], roughness: 0.85 },
  molasse: { set: 'hero-stfrancois-molasse', size: 3.0, mean: [0.5, 0.5, 0.5], roughness: 0.9 },
  tiles: { set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541], roughness: 0.8 },
  slate: { set: 'hero-stfrancois-slate', size: 2.0, mean: [0.5, 0.5, 0.5], roughness: 0.7 },
  paint: { roughness: 0.6 },
  glass: { roughness: 0.06, metalness: 0.0, side: 'front' },
};

function createMaterials(ctx) {
  const { THREE } = ctx;
  const mats = {};
  for (const [name, d] of Object.entries(MATS)) {
    if (name === 'tiles') { mats.tiles = createCathedralTiles(ctx, d); mats.tiles.name = 'hero-stfrancois:tiles'; continue; }   // flat tiles, calm at a distance
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0,
      side: d.side === 'front' ? THREE.FrontSide : THREE.DoubleSide,
    });
    m.name = `hero-stfrancois:${name}`;
    if (name === 'glass') m.envMapIntensity = 1.4;
    mats[name] = m;
    if (d.set) {
      pbrMaps(ctx, m, d.set, {
        repeat: [1 / d.size, 1 / d.size],
        apply: (r) => {
          const mean = r.source?.meanAlbedo ?? d.mean;
          if (r.maps.roughnessMap) m.roughness = 1;
          if (r.maps.metalnessMap) m.metalness = 1; // ORM blue channel is 0 → dielectric
          m.color.setRGB(1 / mean[0], 1 / mean[1], 1 / mean[2]); // vertex colour = real albedo
        },
      });
    }
  }
  return mats;
}

function toMeshes(THREE, builders, mats, tag) {
  const out = [];
  for (const name of Object.keys(MATS)) {
    const parts = builders.map((b) => b.parts[name]).filter((p) => p && p.pos.n);
    if (!parts.length) continue;
    const cat = (k) => {
      const n = parts.reduce((a, p) => a + p[k].n, 0);
      const arr = new Float32Array(n);
      let o = 0;
      for (const p of parts) { arr.set(p[k].array, o); o += p[k].n; }
      return arr;
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(cat('pos'), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(cat('nrm'), 3));
    g.setAttribute('color', new THREE.BufferAttribute(cat('col'), 3));
    const uv = new THREE.BufferAttribute(cat('uv'), 2);
    g.setAttribute('uv', uv);
    g.setAttribute('uv1', uv);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[name]);
    m.name = `hero-stfrancois:${tag}:${name}`;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    // the near walls have real window holes: without the panes the sun shone through the whole building. The far walls
    // are closed behind their panes
    m.userData.shadow = name !== 'glass' || tag === 'near';
    out.push(m);
  }
  return out;
}

/** One position-only mesh of the given meshes, seen by the far sun cascade alone. */
function shadowProxy(THREE, meshes) {
  const arrs = meshes.map((m) => m.geometry.attributes.position.array);
  const pos = new Float32Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrs) { pos.set(a, o); o += a.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.name = 'hero-stfrancois:shadow-proxy';
  m.layers.set(SHADOW_PROXY_LAYER);
  m.userData.shadow = true;
  m.matrixAutoUpdate = false;
  return m;
}

const frame = () => new Promise((r) => setTimeout(r, 0));

export default {
  name: 'hero-stfrancois',
  async load(ctx) {
    const { THREE, scene, assets } = ctx;
    const data = await assets.loadJSON(DATA_FILE);
    // hide the generic buildings we replace (ARCHITECTURE §5.6)
    const ids = [...data.buildings.flatMap((b) => b.ids), ...(data.chapel?.ids ?? [])];
    const hidden = (ctx.hiddenBuildings ??= new Set());
    for (const id of ids) hidden.add(id);
    ctx.events?.emit?.('buildings:hidden', { ids });

    const root = new THREE.Group();
    root.name = 'layer:hero-stfrancois';
    const mats = createMaterials(ctx);
    const stats = { near: { triangles: 0, drawCalls: 0 }, far: { triangles: 0, drawCalls: 0 }, buildings: {}, ids, buildMs: 0 };
    // build one building per task (each well under 50 ms), far LOD first (it is what the flyover sees)
    const lods = {};
    for (const lod of ['far', 'near']) {
      const builders = [];
      for (const bd of data.buildings) {
        const t0 = performance.now();
        const { builder, stats: st } = buildStFrancois(data, { lod, only: [bd.key] });
        stats.buildMs += performance.now() - t0;
        builders.push(builder);
        (stats.buildings[bd.key] ??= {})[lod] = st[bd.key];
        await frame();
      }
      if (data.skirts?.length) { // roof skirts on generic buildings (build.js)
        const { builder, stats: st } = buildStFrancois(data, { lod, only: ['skirts'] });
        builders.push(builder);
        for (const [k, n] of Object.entries(st)) (stats.buildings[k] ??= {})[lod] = n;
      }
      if (data.chapel) {
        const { builder, triangles } = buildChapel(data.chapel);
        builders.push(builder);
        (stats.buildings[data.chapel.key] ??= {})[lod] = triangles;
      }
      const meshes = toMeshes(THREE, builders, mats, lod);
      const grp = new THREE.Group();
      grp.name = `hero-stfrancois:${lod}`;
      for (const m of meshes) {
        m.castShadow = m.userData.shadow && !!ctx.quality?.shadows;
        m.receiveShadow = true;
        if (lod === 'near') m.layers.set(SHADOW_NEAR_LAYER);
        stats[lod].triangles += m.geometry.attributes.position.count / 3;
        stats[lod].drawCalls++;
        grp.add(m);
      }
      lods[lod] = grp;
      root.add(grp);
    }
    stats.buildMs = Math.round(stats.buildMs);
    lods.near.visible = false;
    const proxy = shadowProxy(THREE, lods.far.children.filter((m) => m.userData.shadow));
    proxy.castShadow = !!ctx.quality?.shadows;
    proxy.visible = false;
    root.add(proxy);
    scene.add(root);
    ctx.heroStFrancois = stats;

    const all = [...lods.near.children, ...lods.far.children, proxy];
    const offQuality = ctx.events?.on?.('quality', (q) => { for (const m of all) m.castShadow = m.userData.shadow && !!q.shadows; });
    const cam = new THREE.Vector3();
    let near = false;
    const update = () => {
      ctx.camera.getWorldPosition(cam);
      const d = Math.hypot(cam.x - CENTER.x, cam.z - CENTER.z, Math.max(0, cam.y - 560) * 0.8);
      const want = near ? d < NEAR_DIST + 20 : d < NEAR_DIST - 20;
      if (want !== near) { near = want; lods.near.visible = proxy.visible = near; lods.far.visible = !near; }
    };
    update();
    return {
      stats,
      update,
      dispose() {
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const m of all) m.geometry.dispose();
        proxy.material.dispose();
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); }
        for (const id of ids) hidden.delete(id);
        ctx.events?.emit?.('buildings:hidden', { ids: [] });
      },
    };
  },
};

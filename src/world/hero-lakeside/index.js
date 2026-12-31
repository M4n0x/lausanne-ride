// hero-lakeside layer (Wave 9, MCBA in round 4 of Wave 11): hand-built models of landmarks, replacing
// the generic swissBUILDINGS3D boxes (ARCHITECTURE §5.6). Owner: hero-lakeside agent.
//   - Musée Olympique (museum.js): white marble and glass under the grey roof louvres, the rings over the entrance,
//     the flame cauldron, and its forecourt and park (olympic-court.js): pools, columns, slabs, sails, canal,
//   - Tour Haldimand (haldimand.js): the 1825 romantic ruin tower, rubble base, ashlar shaft, broken crown,
//   - Pavillon thaïlandais (thai.js): open hall on twelve gilded columns, crossing roofs of orange tiles, gold spire,
//   - Église Anglaise / Christ Church (anglaise.js): Gothic Revival stone church with slate roofs and its flèche,
//   - MCBA at Plateforme 10 (mcba.js): the long pale-brick volume with its fin façade, entrance box, and the 1911
//     locomotive-hall gable on the trackside; measured in seven photos whose cameras are solved (w30),
//   - mudac / Photo Élysée next to it (mudac.js): the white concrete cube with its zigzag slit of glass.
// Data: public/data/hero-lakeside/lakeside.json (pipeline/hero-lakeside/build.mjs, ~1 KB: measured frames, ids,
// OSM positions); geometry is generated here (Node-safe models.js, ~25 ms for every site and LOD).
// Draw calls: one BatchedMesh per material (≤ 8 for the whole layer); each site has a near and a far LOD instance,
// switched by distance with hysteresis (one distance test per site per frame). Textures: CC0 / own PBR sets, loaded
// low priority after the layer is up (flat vertex colours = real albedo until then).
// Shadows: the batches cast into the near cascades (SHADOW_NEAR_LAYER); a merged far-LOD proxy casts into the far one.
import { buildSite } from './models.js';
import { CASTERS, DATA_FILE, MATS, PBR } from './layout.js';
import { engrave } from './olympic-names.js';
import { STAIRS_FILE } from '../stairs/pits.js';
import { pbrMaps } from '../../core/pbr.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';

const HYST = 15, NAMES_R = 25;
const later = () => new Promise((r) => setTimeout(r, 0));

const DEF = {
  ashlar: { roughness: 0.9 },
  rubble: { roughness: 0.95 },
  marble: { roughness: 0.4 },
  slate: { roughness: 0.7 },
  granite: { roughness: 0.8 },
  // coated architectural glass: all reflection, the vertex colour is the mirror strength (dark = a hole)
  glass: { roughness: 0.05, metalness: 1 },
  metal: { roughness: 0.45, metalness: 0.6 },
  brick: { roughness: 0.9 },
};

/**
 * Level water lies on the ways of the map, which are pulled towards the eye by the slope of their depth (roads/index.js: GROUND_OFFSET, as four pixels' worth). So the level faces of the mirror glass are
 * lifted by hand, in the depth only: over a level plane 1 / depth grows by (pixels / focal length in pixels) / height of the eye. Upright and sloping panes keep their own depth: with a polygonOffset on
 * the whole material a pane that one sees edge on comes through the walls before it (the north lights of the MCBA showed as white hairlines on its front).
 */
export const LEVEL_LIFT = 7 / 500;
function liftLevel(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  if (normal.y > 0.999) gl_Position.z += gl_Position.w * projectionMatrix[3][2] * ${LEVEL_LIFT.toFixed(4)} / max(0.5, abs(cameraPosition.y - (modelMatrix * vec4(transformed, 1.0)).y));`);
  };
  m.customProgramCacheKey = () => 'hero-lakeside-level-1';
}

export function createMaterials(ctx) {
  const { THREE } = ctx;
  const mats = {}, own = [];
  for (const name of MATS) {
    const d = DEF[name];
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide });
    m.name = `hero-lakeside:${name}`;
    if (name === 'glass') liftLevel(m);
    if (name === 'granite') { m.polygonOffset = true; m.polygonOffsetFactor = -7; m.polygonOffsetUnits = -7; } // slabs of the Olympic forecourt lie on the ways of the map, which have -4 themselves (roads layer)
    mats[name] = m;
    const p = PBR[name];
    if (!p) continue;
    pbrMaps(ctx, m, p.set, {
      repeat: [0, 1].map((k) => 1 / (p.tile[k] ?? p.tile)),
      slots: ['map', 'normalMap', 'roughnessMap', 'aoMap'], // no metalness: all dielectric
      apply: (r) => {
        if (r.maps.roughnessMap) m.roughness = 1;
        m.color.setRGB(1 / p.mean[0], 1 / p.mean[1], 1 / p.mean[2]); // vertex colour = real albedo
      },
    });
  }
  return {
    mats,
    dispose() { for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); } for (const t of own) t.dispose(); },
  };
}

function toGeometries(THREE, kit) {
  const out = {};
  for (const m of MATS) {
    const p = kit.parts[m];
    if (!p.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    out[m] = g;
  }
  return out;
}

export default {
  name: 'hero-lakeside',
  async load(ctx) {
    const { THREE, scene, assets } = ctx;
    const hf = ctx.heightfield;
    const ground = (x, z) => hf?.getHeight?.(x, z) ?? 380;
    const data = await assets.loadJSON(DATA_FILE);
    const root = new THREE.Group();
    root.name = 'layer:hero-lakeside';
    let alive = true;

    // replace the generic buildings (their colliders stay; colliders.js adds ours)
    const ids = data.sites.flatMap((s) => s.ids);
    ctx.hiddenBuildings ??= new Set();
    for (const id of ids) ctx.hiddenBuildings.add(id);
    ctx.events?.emit?.('buildings:hidden', { ids });

    const M = createMaterials(ctx);
    // geometry: every site, both LODs, built with a yield in between (each ≤ ~15 ms)
    const t0 = performance.now();
    const items = [];
    for (const site of data.sites) {
      const far = buildSite(site, 'far', ground);
      await later();
      const near = buildSite(site, 'near', ground);
      await later();
      if (!alive) return { update() {}, dispose() {} };
      items.push({ site, far, near, useNear: false, shown: undefined });
    }
    const buildMs = performance.now() - t0;

    // one BatchedMesh per material; instance per (site, LOD)
    const geos = items.map((it) => ({ far: toGeometries(THREE, it.far), near: toGeometries(THREE, it.near) }));
    const shadows = () => !!ctx.quality?.shadows;
    const batches = {};
    for (const m of MATS) {
      let nv = 0, n = 0;
      for (const g of geos) for (const l of ['far', 'near']) if (g[l][m]) { nv += g[l][m].attributes.position.count; n++; }
      if (!n) continue;
      const bm = new THREE.BatchedMesh(n, nv, 0, M.mats[m]);
      bm.name = `hero-lakeside:${m}`;
      bm.layers.set(SHADOW_NEAR_LAYER);
      bm.castShadow = shadows();
      bm.receiveShadow = true;
      bm.matrixAutoUpdate = false;
      const inst = {};
      geos.forEach((g, i) => {
        for (const l of ['far', 'near']) {
          if (!g[l][m]) continue;
          const gid = bm.addGeometry(g[l][m]);
          inst[`${i}:${l}`] = bm.addInstance(gid);
          bm.setVisibleAt(inst[`${i}:${l}`], false);
          g[l][m].dispose();
        }
      });
      batches[m] = { bm, inst };
      root.add(bm);
    }
    // far-cascade shadow proxy: the far LODs' opaque parts merged
    let proxy = null;
    {
      const parts = [];
      for (const it of items) for (const m of CASTERS) if (it.far.parts[m].pos.length) parts.push(it.far.parts[m].pos);
      const pos = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
      let o = 0;
      for (const p of parts) { pos.set(p, o); o += p.length; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeBoundingSphere();
      proxy = new THREE.Mesh(g, M.mats.ashlar);
      proxy.name = 'hero-lakeside:shadow-proxy';
      proxy.layers.set(SHADOW_PROXY_LAYER);
      proxy.castShadow = shadows();
      proxy.matrixAutoUpdate = false;
      root.add(proxy);
    }
    // the names on the steps through the Olympic park: one more draw call, within NAMES_R
    let names = null;
    assets.loadJSON(STAIRS_FILE).then((s) => { if (!alive) return; names = engrave(THREE, s.flights); names.visible = false; root.add(names); }).catch(() => {});
    ctx.camera?.layers?.enable(SHADOW_NEAR_LAYER);
    scene.add(root);

    const tris = (kit) => Math.round(kit.triangles);
    const stats = {
      ids, buildMs: +buildMs.toFixed(1), drawCalls: Object.keys(batches).length,
      sites: Object.fromEntries(items.map((it) => [it.site.key, { near: tris(it.near), far: tris(it.far), lod: 'far' }])),
      triangles: 0,
    };
    for (const it of items) { it.nearTris = tris(it.near); it.farTris = tris(it.far); it.near = it.far = null; }

    const setVis = (i, l, on) => { for (const { bm, inst } of Object.values(batches)) { const id = inst[`${i}:${l}`]; if (id !== undefined) bm.setVisibleAt(id, on); } };
    const cam = new THREE.Vector3();
    const update = () => {
      if (!alive) return;
      ctx.camera.getWorldPosition(cam);
      let t = 0;
      items.forEach((it, i) => {
        const [cx, cz] = it.site.center;
        const d = Math.max(0, Math.hypot(cam.x - cx, cam.z - cz) - it.site.radius);
        const nd = it.site.nearDist ?? 160;
        const want = it.useNear ? d < nd + HYST : d < nd;
        const show = !it.off;
        if (want !== it.useNear || show !== it.shown) {
          it.useNear = want; it.shown = show;
          setVis(i, 'far', show && !want);
          setVis(i, 'near', show && want);
          stats.sites[it.site.key].lod = show ? (want ? 'near' : 'far') : 'off';
        }
        if (show) t += want ? it.nearTris : it.farTris;
      });
      stats.triangles = t;
      if (names) names.visible = names.geometry.boundingSphere.distanceToPoint(cam) < NAMES_R;
    };
    // dev / before-after shots: ctx.heroLakeside.show('museum', false) puts the generic building back
    stats.show = (key, on) => {
      const it = items.find((q) => q.site.key === key);
      if (!it) return false;
      it.off = !on;
      for (const id of it.site.ids) if (on) ctx.hiddenBuildings.add(id); else ctx.hiddenBuildings.delete(id);
      ctx.events?.emit?.('buildings:hidden', { ids: on ? it.site.ids : [] });
      update();
      return true;
    };
    const offQuality = ctx.events?.on?.('quality', (q) => {
      for (const { bm } of Object.values(batches)) bm.castShadow = !!q.shadows;
      if (proxy) proxy.castShadow = !!q.shadows;
    });
    update();
    ctx.heroLakeside = stats;
    return {
      stats,
      update,
      dispose() {
        alive = false;
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const { bm } of Object.values(batches)) bm.dispose();
        proxy?.geometry.dispose();
        if (names) { names.geometry.dispose(); names.material.alphaMap.dispose(); names.material.dispose(); }
        M.dispose();
        for (const id of ids) ctx.hiddenBuildings?.delete(id);
        ctx.events?.emit?.('buildings:hidden', { ids: [] });
      },
    };
  },
};

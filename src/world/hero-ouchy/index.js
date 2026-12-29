// hero-ouchy layer (Wave 8): hand-detailed models of the Ouchy landmarks that replace the generic extruded blocks.
// Owner: hero-ouchy agent. Data: public/data/hero-ouchy/ouchy.json (pipeline/hero-ouchy/build.mjs).
//   - Château d'Ouchy (hotel, 1889–93, around the 12th-century keep): limestone ashlar, cross windows with hood
//     moulds, corbel tables, Gothic stone dormers with pinnacles, corbelled corner turrets, polychrome glazed-tile
//     roofs, the rubble keep with its arcaded triplets, machicolation cornice, patterned pyramid and ivy, verandas.
//   - Place de la Navigation clock-tower building (former Lausanne–Ouchy company offices): ochre plaster, arcaded
//     ground floor, arched first floor with balconies, cornice, polychrome mansard with dormers, clock, loggia.
//   - Beau-Rivage Palace (1861 hotel + 1908 Palace wing): cream and white plaster, wrought-iron balconies, yellow
//     awnings, slate mansards with dormers, the domed rotunda and the glazed half-round restaurant.
//   - Hôtel d'Angleterre (18th c., part of the merged block 2667) and the Maison Panchaud (its Résidence): white
//     plaster, grey stone quoins, louvred shutters, red-tiled roofs with dormers, the iron balcony.
// The generic swissBUILDINGS3D buildings are hidden (ARCHITECTURE §5.6 "Building replacement", whole ids and parts
// of merged blocks); their colliders stay (colliders.js adds the ones that are missing).
//
// Draw calls: all buildings share 4 materials. Every LOD of every building is one geometry in a BatchedMesh per
// material and LOD set (far set built during load(), near set built in ≤ 8 ms slices after load): ≤ 8 draw calls
// for the whole layer, whatever the number of buildings. Per frame: one distance check per building.
// Shadows: both sets live on SHADOW_NEAR_LAYER (drawn by the main camera, cast into the near cascades only); a
// merged shadow-only proxy of the far shells on SHADOW_PROXY_LAYER casts into the wide far cascade (1 draw).
import { Builder } from './geom.js';
import { buildSteps, decodeBuilding } from './build.js';
import { createMaterials } from './materials.js';
import { panes } from '../hero-palud/glass.js';
import { run } from '../../core/slice.js';
import { DATA_FILE } from './colliders.js';
import { beaurivageFlags } from './beaurivage.js';
import { createFlagMaterial, createFlagSet } from '../flags/cloth.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';

export const NEAR_DIST = 150; // m from the building's bounding circle (per building: b.nearDist)
const HYST = 15;
const SLICE_MS = 8;
const PIECE = 30;           // m, near models
const MATS = ['stone', 'roof', 'glass', 'paint'];

const later = () => new Promise((r) => setTimeout(r, 0));

/** Run a generator in slices of ≤ SLICE_MS, yielding to the event loop in between. */
async function runSliced(gen, alive) {
  let t0 = performance.now();
  for (const _ of gen) {
    if (performance.now() - t0 > SLICE_MS) {
      await later();
      if (!alive()) return false;
      t0 = performance.now();
    }
  }
  return true;
}

/** parts: { stone: { pos, nrm, … }, … } → a geometry for each. */
function toGeometries(THREE, parts) {
  const out = {};
  for (const m of MATS) {
    const p = parts[m];
    if (!p || !p.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(p.k, 2));
    if (m === 'glass') { // size of each pane and its room (hero-palud/glass.js); the kind of room is in aK.x
      const w = p.pane ? p : panes({ pos: p.pos, nrm: p.nrm, pat: p.k.filter((_, i) => i % 2 === 0) });
      g.setAttribute('pane', new THREE.Float32BufferAttribute(w.pane, 4));
      g.setAttribute('room', new THREE.Float32BufferAttribute(w.room, 1));
    }
    g.computeBoundingSphere();
    out[m] = g;
  }
  return out;
}

/**
 * Builder parts of a near model cut into pieces of `size` m (w19): the finest shadow map covers 56 m, so it takes a wing instead of the whole hotel.
 * → [{ stone: { pos, nrm, … }, … }], the triangles of each piece in their old order
 */
export function* cutParts(parts, size = PIECE) {
  const out = [], W = { pos: 9, nrm: 9, col: 9, uv: 6, k: 6 };
  const at = new Map();
  for (const m of MATS) {
    const p = parts[m];
    if (!p || !p.pos.length) continue;
    for (let t = 0; t < p.pos.length / 9; t++) {
      const P = p.pos, o = t * 9, key = `${Math.floor((P[o] + P[o + 3] + P[o + 6]) / 3 / size)},${Math.floor((P[o + 2] + P[o + 5] + P[o + 8]) / 3 / size)}`;
      let c = at.get(key);
      if (!c) { at.set(key, (c = {})); out.push(c); }
      c = c[m] ??= { pos: [], nrm: [], col: [], uv: [], k: [] };
      for (const a in W) for (let i = t * W[a], e = i + W[a]; i < e; i++) c[a].push(p[a][i]);
      if (t % 4000 === 0) yield;
    }
  }
  return out;
}

/** One BatchedMesh per material holding one geometry + instance per building (or piece of one); returns { meshes, ids[item][mat] }. */
function batch(THREE, mats, geos, name, shadows) {
  const meshes = [];
  const ids = geos.map(() => ({}));
  for (const m of MATS) {
    let nv = 0, n = 0;
    for (const g of geos) if (g[m]) { nv += g[m].attributes.position.count; n++; }
    if (!n) continue;
    const bm = new THREE.BatchedMesh(n, nv, 0, mats[m]);
    bm.name = `hero-ouchy:${name}:${m}`;
    bm.layers.set(SHADOW_NEAR_LAYER);
    bm.castShadow = shadows;
    bm.receiveShadow = true;
    bm.matrixAutoUpdate = false;
    geos.forEach((g, i) => {
      if (!g[m]) return;
      const gid = bm.addGeometry(g[m]);
      ids[i][m] = bm.addInstance(gid);
      g[m].dispose(); // copied into the batch
    });
    meshes.push(bm);
  }
  return { meshes, ids, byMat: Object.fromEntries(meshes.map((bm) => [bm.name.split(':').pop(), bm])) };
}

/** Shadow-only far-cascade proxy: positions of every far shell, merged into one mesh. */
function proxyMesh(THREE, mat, Bs) {
  let n = 0;
  for (const B of Bs) for (const m of ['stone', 'roof']) n += B.parts[m]?.pos.length ?? 0;
  const pos = new Float32Array(n);
  let o = 0;
  for (const B of Bs) for (const m of ['stone', 'roof']) { const p = B.parts[m]?.pos; if (p) { pos.set(p, o); o += p.length; } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'hero-ouchy:shadow-proxy';
  mesh.layers.set(SHADOW_PROXY_LAYER);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export default {
  name: 'hero-ouchy',
  async load(ctx) {
    const { THREE, scene, assets } = ctx;
    const data = await assets.loadJSON(DATA_FILE);
    for (const b of data.buildings) decodeBuilding(b);
    const root = new THREE.Group();
    root.name = 'layer:hero-ouchy';
    const M = createMaterials(ctx);
    let alive = true;

    // hide the generic buildings we replace: whole ids, and parts of merged blocks (their colliders stay)
    const ids = data.buildings.flatMap((b) => b.ids);
    const parts = data.buildings.flatMap((b) => (b.parts ?? []).map((p) => ({ id: p.id, ring: p.ring })));
    ctx.hiddenBuildings ??= new Set();
    for (const id of ids) ctx.hiddenBuildings.add(id);
    if (parts.length) (ctx.hiddenBuildingParts ??= []).push(...parts);
    ctx.events?.emit?.('buildings:hidden', { ids });

    ctx.camera?.layers?.enable(SHADOW_NEAR_LAYER); // (the sky layer does it too) the main camera draws both LOD sets
    const shadows = () => !!ctx.quality?.shadows;
    const stats = { buildings: {}, hidden: ids, hiddenParts: parts.map((p) => p.id), drawCalls: 0, triangles: 0 };
    const items = data.buildings.map((b) => ({ b, useNear: false, farTris: 0, nearTris: 0, nearDist: b.nearDist ?? NEAR_DIST }));

    // far set (during load)
    const farB = [];
    for (const it of items) {
      const B = new Builder();
      await runSliced(buildSteps(B, it.b, 'far'), () => alive);
      farB.push(B);
      it.farTris = B.triangles;
      stats.buildings[it.b.key] = { far: Math.round(B.triangles), near: 0 };
    }
    const far = batch(THREE, M.mats, farB.map((B) => toGeometries(THREE, B.parts)), 'far', shadows());
    for (const bm of far.meshes) root.add(bm);
    const proxy = proxyMesh(THREE, M.mats.stone, farB);
    proxy.castShadow = shadows();
    root.add(proxy);
    farB.length = 0;
    const brFlags = items.some((it) => it.b.key === 'beaurivage') ? beaurivageFlags() : [];
    const flagMats = brFlags.length ? createFlagMaterial(THREE, 'hero-ouchy:flags:cloth') : null;
    const flagSet = flagMats ? createFlagSet(THREE, brFlags, flagMats, { name: 'hero-ouchy:beaurivage:flags', shadows: shadows(), nearShadow: true }) : null;
    const flagMesh = flagSet?.mesh ?? null;
    if (flagMesh) root.add(flagMesh);
    scene.add(root);

    const setVisible = (set, i, on) => { for (const j of set.own?.[i] ?? [i]) for (const m of MATS) { const id = set.ids[j][m]; if (id !== undefined) set.byMat[m].setVisibleAt(id, on); } };
    // near set, built after load in slices; swapped in by distance in update()
    let near = null;
    const nearDone = (async () => {
      const cut = [], own = [];     // own: building → its pieces
      for (const it of items) {
        await later();
        if (!alive) return;
        const B = new Builder();
        if (!(await runSliced(buildSteps(B, it.b, 'near'), () => alive))) return;
        const made = await run(cutParts(B.parts));
        if (!alive) return;
        own.push(made.map((c) => cut.push(toGeometries(THREE, c)) - 1));
        it.nearTris = B.triangles;
        stats.buildings[it.b.key].near = Math.round(B.triangles);
      }
      await later();
      if (!alive) return;
      near = { ...batch(THREE, M.mats, cut, 'near', shadows()), own };
      items.forEach((it, i) => setVisible(near, i, false));
      for (const bm of near.meshes) root.add(bm);
    })();

    const offQuality = ctx.events?.on?.('quality', (q) => {
      for (const o of [...far.meshes, ...(near?.meshes ?? []), proxy, ...(flagMesh ? [flagMesh] : [])]) o.castShadow = !!q.shadows;
    });
    const cam = new THREE.Vector3();
    const update = (dt = 0) => {
      ctx.camera.getWorldPosition(cam);
      let tris = 0;
      items.forEach((it, i) => {
        const d = Math.hypot(cam.x - it.b.center[0], cam.z - it.b.center[1]) - it.b.radius;
        const want = !!near && (it.useNear ? d < it.nearDist + HYST : d < it.nearDist);
        const show = !it.off;
        if (want !== it.useNear || show !== it.shown) {
          it.useNear = want;
          it.shown = show;
          setVisible(far, i, show && !want);
          if (near) setVisible(near, i, show && want);
        }
        if (it.b.key === 'beaurivage' && flagMesh) {
          flagMesh.visible = show && d < 900;
          if (flagMesh.visible) flagSet.tick(dt, ctx.camera, ctx.time);
        }
        if (show) tris += want ? it.nearTris : it.farTris;
      });
      stats.drawCalls = far.meshes.length + (near ? near.meshes.length : 0) + (flagMesh?.visible ? 1 : 0);
      stats.triangles = Math.round(tris);
    };
    // dev / before-after shots: ctx.heroOuchy.show('beaurivage', false) puts the generic building back
    stats.show = (key, on) => {
      const it = items.find((q) => q.b.key === key);
      if (!it) return false;
      it.off = !on;
      for (const id of it.b.ids) if (on) ctx.hiddenBuildings.add(id); else ctx.hiddenBuildings.delete(id);
      for (const p of parts.filter((q) => (it.b.parts ?? []).some((r) => r.id === q.id && r.ring[0] === q.ring[0]))) {
        const k = ctx.hiddenBuildingParts.indexOf(p);
        if (on && k < 0) ctx.hiddenBuildingParts.push(p); else if (!on && k >= 0) ctx.hiddenBuildingParts.splice(k, 1);
      }
      ctx.events?.emit?.('buildings:hidden', { ids: on ? it.b.ids : [] });
      update();
      return true;
    };
    update();
    ctx.heroOuchy = stats;
    return {
      stats,
      nearDone,
      update,
      dispose() {
        alive = false;
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const bm of [...far.meshes, ...(near?.meshes ?? [])]) bm.dispose();
        if (flagMesh) flagMesh.geometry.dispose();
        if (flagMats) flagMats.dispose();
        proxy.geometry.dispose();
        M.dispose();
        for (const id of ids) ctx.hiddenBuildings?.delete(id);
        for (const p of parts) {
          const k = ctx.hiddenBuildingParts?.indexOf(p) ?? -1;
          if (k >= 0) ctx.hiddenBuildingParts.splice(k, 1);
        }
        ctx.events?.emit?.('buildings:hidden', { ids: [] });
      },
    };
  },
};

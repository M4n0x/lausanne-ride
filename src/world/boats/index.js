// Boats layer (Wave 5, realism). Owner: boats agent.
//
// - ~830 moored yachts: the Port d'Ouchy, CGN basin, Vieux-Port and Bellerive boats where the
//   SWISSIMAGE orthophoto shows them, plus the Port de Vidy rows along its OSM pontoons
//   (public/data/boats/boats.json, pipeline/boats/).
// - a few boats under way on the lake (sails up, slow ellipse loops; one motorboat with a wake),
// - the Belle Époque paddle steamer at the Ouchy landing stage, where the orthophoto shows it.
//
// Draw calls: 3 kit LODs (InstancedMesh, one geometry holding a sailboat + motorboat, parts masked
// per instance) + steamer + marina pontoons (+ breakwater riprap and light) + wakes = 6. One shared material (material.js): PBR gelcoat, teak,
// stainless, canvas, glass; bobbing on the water layer's swell in the vertex shader.
// LOD selection every frame on the CPU: nearest boats in view → LOD 0 (≤ LOD0_MAX), then LOD 1
// out to LOD1_RANGE, LOD 2 beyond; boats behind the camera are dropped (horizontal cone, wide
// enough for the planar reflection). Not colliders. The data loads after `ready`.
import { slice } from '../../core/slice.js';
import { buildKit, REF, KIT_INFO, hullZ } from './kit.js';
import { buildSteamer, steamerDims } from './steamer.js';
import { decodeMoored, lakePose, BITS } from './format.js';
import { createBoatMaterial } from './material.js';
import { createWakes } from './wake.js';
import { buildPontoons } from './pontoons.js';
import { buildBreakwater } from './breakwater.js';
import { buildLanding, toSteamerFrame, mergeMeshes } from './landing.js';

export const LOD0_MAX = 16;      // (w19: 24 and 450 m before; with the 120 boats more of Ouchy a picture hardly has more triangles)
export const LOD0_RANGE = 130;
export const LOD1_RANGE = 300;
export const FAR_RANGE = 6000;
const WIND_FROM = (225 * Math.PI) / 180; // south-west breeze (the "vent" of a summer afternoon)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default {
  name: 'boats',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:boats';
    scene.add(root);
    const lake = ctx.heightfield?.lakeLevel ?? ctx.config.lakeLevel;

    let inst = null; // filled once the data is in
    let disposed = false;
    const start = () => {
      if (inst || disposed) return;
      inst = 'loading';
      ctx.assets.loadJSON('boats/boats.json')
        .then(async (data) => { await slice(); return data; }) // one late layer builds at a time
        .then((data) => { if (!disposed) inst = build(ctx, root, data, lake); })
        .catch((err) => { console.warn('[boats]', err); inst = null; });
    };
    // new downloads after `ready` (the flyover's first frames are over the old town)
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    if (ctx.params?.boatsNow) start();

    return {
      object3D: root,
      get stats() { return inst && inst !== 'loading' ? inst.stats() : null; },
      get ready() { return !!inst && inst !== 'loading'; },
      update(dt) { if (inst && inst !== 'loading') inst.update(dt); },
      dispose() {
        disposed = true;
        if (typeof offState === 'function') offState();
        if (inst && inst !== 'loading') inst.dispose();
        scene.remove(root);
      },
    };
  },
};

function kitGeometry(THREE, k) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(k.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(k.normal, 3));
  const pma = new Float32Array(k.vertexCount * 3);
  for (let i = 0; i < k.vertexCount; i++) { pma[i * 3] = k.part[i]; pma[i * 3 + 1] = k.mask[i]; pma[i * 3 + 2] = k.aux[i]; }
  g.setAttribute('aPMA', new THREE.BufferAttribute(pma, 3));
  g.setAttribute('aMorph', new THREE.BufferAttribute(k.morph, 3));
  g.setAttribute('aMorphN', new THREE.BufferAttribute(k.morphN, 3));
  g.setIndex(new THREE.BufferAttribute(k.index, 1));
  return g;
}

function instancedMesh(THREE, geom, material, depthMaterial, cap, name) {
  geom.setAttribute('iHull', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  geom.setAttribute('iCover', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
  geom.setAttribute('iInfo', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geom.setAttribute('iVar', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4));
  for (const n of ['iHull', 'iCover', 'iInfo', 'iVar']) geom.getAttribute(n).setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.InstancedMesh(geom, material, cap);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.customDepthMaterial = depthMaterial;
  m.frustumCulled = false; // culled per boat below
  m.name = name;
  m.count = 0;
  return m;
}

function build(ctx, root, data, lake) {
  const { THREE } = ctx;
  const sd = steamerDims(data.steamer);
  const { material, depthMaterial, uniforms } = createBoatMaterial(THREE, {
    paddle: [hullZ(0, 0) * 0 + sd.z(sd.tP, 0), sd.yP, sd.rP],
    pivots: [KIT_INFO.mastZ(), hullZ(0, 0) + 0.2],
  });
  const lin = (hex) => new THREE.Color(hex);
  const hulls = data.hulls.map(lin), covers = data.covers.map(lin);

  // ---------------------------------------------------------------- boats (static + lake)
  const moored = decodeMoored(data.moored);
  const boats = []; // {x, z, r, mat(16), hull, cover, info[4], bits, lake?}
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const scaleOf = (len, beam, fy = 1) => sc.set(beam / REF.B, Math.pow(len / REF.L, 0.9) * fy, len / REF.L);
  const compose = (out, x, z, h, len, beam, heel = 0, pitch = 0, y = lake, fy = 1) => {
    e.set(pitch, -h, heel, 'YXZ');
    q.setFromEuler(e);
    m4.compose(pos.set(x, y, z), q, scaleOf(len, beam, fy));
    m4.toArray(out);
  };
  for (const b of moored) {
    const mat = new Float32Array(16);
    const seed = ((b.x * 12.9898 + b.z * 78.233) % 6.283 + 6.283) % 6.283;
    compose(mat, b.x, b.z, b.h, b.len, b.beam, 0, 0, lake, 0.93 + 0.14 * ((seed * 7.31) % 1)); // freeboard varies
    boats.push({ x: b.x, z: b.z, r: b.len * 1.6, mat, hull: hulls[b.hull], cover: covers[b.cover],
      info: [b.type, seed, 0.45, 0], bits: b.bits, type: b.type, vari: [b.mast ?? 1, b.finish ?? 0, b.gap ?? 0, 0] });
  }
  const lakeBoats = [];
  for (const L of data.lake) {
    const motor = L.type === 1;
    const bits = BITS.HULL | (motor ? BITS.MOTOR : BITS.SAIL | BITS.SAILS_UP | BITS.COCKPIT);
    const o = { x: L.cx, z: L.cz, r: L.len * 1.6, mat: new Float32Array(16), hull: hulls[L.hull], cover: covers[L.cover],
      info: [motor ? 1 : 0, L.phase, 1.0, 0], bits, type: L.type, lake: L, pose: {}, heel: 0, vari: [1, motor ? 2 : 0, 0, 0] };
    boats.push(o); lakeBoats.push(o);
  }

  // ---------------------------------------------------------------- meshes
  const kits = [0, 1, 2].map((l) => buildKit(l));
  const meshes = kits.map((k, l) => {
    const m = instancedMesh(THREE, kitGeometry(THREE, k), material, depthMaterial, boats.length, `boats-lod${l}`);
    m.receiveShadow = l < 2;
    root.add(m);
    return m;
  });
  const shadows = () => { const on = !!ctx.quality?.shadows; meshes[0].castShadow = on; steamer.castShadow = on; };

  // steamer + the CGN landing gear (piles, bollards, mooring lines, gangways, hut, signs), one mesh
  const sk = mergeMeshes(buildSteamer(data.steamer, 0), toSteamerFrame(buildLanding(data.steamer), data.steamer));
  const steamer = instancedMesh(THREE, kitGeometry(THREE, sk), material, depthMaterial, 1, 'boats-steamer');
  {
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(data.steamer.x, lake, data.steamer.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -data.steamer.heading, 0)), new THREE.Vector3(1, 1, 1));
    steamer.setMatrixAt(0, mat);
    const white = lin('#ffffff');
    steamer.geometry.getAttribute('iHull').setXYZ(0, white.r, white.g, white.b);
    steamer.geometry.getAttribute('iCover').setXYZ(0, 0.8, 0.8, 0.8);
    steamer.geometry.getAttribute('iInfo').setXYZW(0, 0, 1.7, 0.12, 0);
    steamer.geometry.getAttribute('iVar').setXYZW(0, 1, 0, 0, BITS.HULL);
    steamer.count = 1;
    steamer.receiveShadow = true;
    root.add(steamer);
  }
  // pontoons: world-space geometry, one identity instance with no bobbing
  const hf = ctx.heightfield;
  const pk = mergeMeshes(buildPontoons(data.pontoons || []),
    buildBreakwater(data.breakwater, hf?.getHeight ? (x, z) => hf.getHeight(x, z) - lake : null));
  const pontoons = instancedMesh(THREE, kitGeometry(THREE, pk), material, depthMaterial, 1, 'boats-pontoons');
  {
    pontoons.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, lake, 0));
    pontoons.geometry.getAttribute('iHull').setXYZ(0, 1, 1, 1);
    pontoons.geometry.getAttribute('iCover').setXYZ(0, 0.5, 0.5, 0.5);
    pontoons.geometry.getAttribute('iInfo').setXYZW(0, 0, 0, 0, 0);
    pontoons.geometry.getAttribute('iVar').setXYZW(0, 1, 0, 0, BITS.HULL);
    pontoons.count = 1;
    pontoons.receiveShadow = true;
    root.add(pontoons);
  }
  shadows();
  const offQuality = ctx.events?.on?.('quality', shadows);

  const wakes = createWakes(ctx, lakeBoats.length);
  root.add(wakes.object3D);

  // ---------------------------------------------------------------- per-frame
  let time = 0;
  const fwd = new THREE.Vector3();
  const lists = [[], [], []];
  const dist = new Float32Array(boats.length);
  const order = [];
  let lastSig = '';

  function fill(mesh, list) {
    const g = mesh.geometry;
    const im = mesh.instanceMatrix.array, h = g.getAttribute('iHull').array, c = g.getAttribute('iCover').array,
      inf = g.getAttribute('iInfo').array, va = g.getAttribute('iVar').array;
    for (let k = 0; k < list.length; k++) {
      const b = boats[list[k]];
      im.set(b.mat, k * 16);
      h[k * 3] = b.hull.r; h[k * 3 + 1] = b.hull.g; h[k * 3 + 2] = b.hull.b;
      c[k * 3] = b.cover.r; c[k * 3 + 1] = b.cover.g; c[k * 3 + 2] = b.cover.b;
      inf[k * 4] = b.info[0]; inf[k * 4 + 1] = b.info[1]; inf[k * 4 + 2] = b.info[2]; inf[k * 4 + 3] = b.info[3];
      va[k * 4] = b.vari[0]; va[k * 4 + 1] = b.vari[1]; va[k * 4 + 2] = b.vari[2]; va[k * 4 + 3] = b.bits;
    }
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    for (const n of ['iHull', 'iCover', 'iInfo', 'iVar']) g.getAttribute(n).needsUpdate = true;
  }

  function updateLake(dt) {
    for (const o of lakeBoats) {
      const L = o.lake, p = lakePose(L, time, o.pose);
      o.x = p.x; o.z = p.z;
      let heel = 0, pitch = 0;
      if (L.type === 0) {
        const awa = wrap(WIND_FROM - p.heading);             // > 0: wind from starboard
        const target = -Math.sign(awa) * (0.05 + 0.16 * Math.abs(Math.sin(awa)));
        o.heel += (target - o.heel) * Math.min(1, dt * 0.5);
        heel = o.heel + 0.015 * Math.sin(time * 0.7 + L.phase);
        // boom out to leeward: close-hauled ≈ 0.15 rad, running ≈ 1.2 rad
        o.info[3] = Math.sign(awa) * (0.12 + 1.0 * Math.pow(Math.abs(awa) / Math.PI, 1.3));
      } else {
        pitch = 0.05; heel = 0.6 * L.speed * L.speed * p.curv; // bank into the turn
      }
      compose(o.mat, p.x, p.z, p.heading, L.len, L.len * (L.type ? 0.36 : 0.33), heel, pitch);
    }
  }

  function select() {
    const cam = ctx.camera;
    const cp = cam.position;
    cam.getWorldDirection(fwd);
    const fl = Math.hypot(fwd.x, fwd.z);
    const steep = fl < 0.35;
    const fx = fwd.x / (fl || 1), fz = fwd.z / (fl || 1);
    const hfov = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * (cam.aspect || 1.78));
    const cosCone = Math.cos(Math.min(Math.PI, hfov + 0.45));
    order.length = 0;
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      const dx = b.x - cp.x, dz = b.z - cp.z, dy = lake - cp.y;
      const dh = Math.hypot(dx, dz);
      const d = Math.hypot(dh, dy);
      dist[i] = d;
      if (d > FAR_RANGE) continue;
      if (!steep && dh > b.r + 25 && (dx * fx + dz * fz) / dh < cosCone) continue;
      order.push(i);
    }
    order.sort((a, b) => dist[a] - dist[b]);
    lists[0].length = lists[1].length = lists[2].length = 0;
    for (const i of order) {
      const d = dist[i];
      if (d < LOD0_RANGE && lists[0].length < LOD0_MAX) lists[0].push(i);
      else if (d < LOD1_RANGE) lists[1].push(i);
      else lists[2].push(i);
    }
  }

  return {
    update(dt) {
      const w = ctx.layers?.water;
      time += dt;
      uniforms.uTime.value = typeof w?.time === 'number' ? w.time : time;
      updateLake(dt);
      select();
      const sig = lists.map((l) => l.join(',')).join('|');
      const changed = sig !== lastSig;
      lastSig = sig;
      for (let l = 0; l < 3; l++) {
        const hasLake = lists[l].some((i) => boats[i].lake);
        if (changed || hasLake) fill(meshes[l], lists[l]);
      }
      wakes.update(dt, lakeBoats, lake, time);
    },
    stats() {
      const tri = (m) => (m.geometry.index.count / 3) * m.count;
      return {
        moored: moored.length, lake: lakeBoats.length,
        calls: [...meshes, steamer, pontoons].filter((m) => m.count > 0).length + 1,
        lod: meshes.map((m) => m.count), triangles: meshes.reduce((s, m) => s + tri(m), 0) + tri(steamer) + tri(pontoons) + wakes.triangles,
        lakeNow: lakeBoats.map((o) => ({ type: o.type, x: +o.x.toFixed(1), z: +o.z.toFixed(1), heading: +(o.pose.heading ?? 0).toFixed(3) })),
        perBoat: kits.map((k) => k.triangleCount), steamer: sk.triangleCount, pontoons: pk.triangleCount,
      };
    },
    dispose() {
      if (typeof offQuality === 'function') offQuality();
      for (const m of [...meshes, steamer, pontoons]) { m.geometry.dispose(); root.remove(m); }
      wakes.dispose();
      material.dispose(); depthMaterial.dispose();
    },
  };
}

// Metro layer (Wave 7, city life): Lausanne's m2 and m1 and tram line 5 as seen from the street.
// Owner: metro agent. Data: public/data/metro/metro.json (pipeline/metro/build.py), fetched after `ready`.
//
// - Open-air track (structures.js): the m2 between Grancy and Délices (rubber-tyred track in a walled
//   cutting, cable railings, the short bridge), the m2 deck under the Pont Charles-Bessières, the m1 from
//   the Vigie portal over its viaduct with catenary, the grooved rails and contact wires of tram 5 (in
//   passenger service since 13 December 2026) from Lausanne-Flon westwards. Tunnel portals with dark mouths.
// - Station entrances (entrances.js): every m2 door, lift kiosk, station hall and open stair, with the tl signs (signs.js).
// - Trains (trains.js): m2 Be 8/8 two-car units, m1 Bem 4/6 double units, Tramlink trams; timetable from
//   the wall clock (sim.js), 1 m/s² acceleration and braking, ~20 s dwell with doors open, lit interiors.
//   Hidden in tunnels; clipped at the portal plane so they slide in and out of the mouths.
// Draw calls: static structures 1 + tram rails 1 (per 250 m tile in view) + glass 1 + wires 1 + one per vehicle type (3) = 7.
// API: ctx.layers.metro.trainsNear(x, z, r) → [{x, y, z, heading, speed, line, underground}] (sound hook).
import { tileSteps } from '../../core/tiles.js';
import { slice, run } from '../../core/slice.js';
import { planStructures, buildStatic } from './structures.js';
import { createTrains } from './trains.js';
import { createStaticMaterial, createGlassMaterial, createWireMaterial } from './material.js';
import { bandKey, createSignAtlas, signKey, signKeys, signSlots, tileUv, wideUv } from './signs.js';
import { unitState as unitStateImport } from './sim.js';

const SHADOW_NEAR_LAYER = 7; // src/world/sky/math.js

export default {
  name: 'metro',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:metro';
    scene.add(root);
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    let inst = null, disposed = false;
    const start = () => {
      if (inst || disposed) return;
      inst = 'loading';
      ctx.assets.loadJSON('metro/metro.json')
        .then((data) => (disposed ? null : build(ctx, root, data, q)))
        .then((r) => { if (r) inst = r; })
        .catch((err) => { console.warn('[metro]', err); ctx.errors?.push?.(String(err)); inst = null; });
    };
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    if (q?.has('metroNow')) start();

    const api = {
      object3D: root,
      get ready() { return !!inst && inst !== 'loading'; },
      get stats() { return inst && inst !== 'loading' ? inst.stats() : null; },
      trainsNear(x, z, r) { return inst && inst !== 'loading' ? inst.trains.trainsNear(x, z, r) : []; },
      /** debug / screenshots: pin the timetable clock (seconds) or release it (null) */
      setClock(t) { if (inst && inst !== 'loading') inst.setClock(t); },
      /** debug: a clock time at which a unit of `line` is centred nearest (x, z) while visible */
      findTime(line, x, z, opts) { return inst && inst !== 'loading' ? inst.findTime(line, x, z, opts) : null; },
      get internals() { return inst && inst !== 'loading' ? inst : null; },
      update(dt) { if (inst && inst !== 'loading') inst.update(dt); },
      dispose() {
        disposed = true;
        if (typeof offState === 'function') offState();
        if (inst && inst !== 'loading') inst.dispose();
        scene.remove(root);
      },
    };
    return api;
  },
};

async function build(ctx, root, data, q) {
  const { THREE } = ctx;
  const t0 = performance.now();
  const hf = ctx.heightfield;
  const plan = planStructures(data, hf);
  // signs: one column face per (station, lines), one band per station, the two special bands (signs.js)
  const keys = signKeys(data);
  const ents = (data.entrances || []).map((e) => ({ ...e, sign: signKey(e.name, e.lines), band: bandKey(e) }));
  const wells = (data.stairwells || []).map((w) => ({ ...w, sign: signKey(w.name, w.lines), band: bandKey(w), word: 'metro|wide' }));
  // the generic models of the station buildings drawn here (ARCHITECTURE §5.6)
  const hide = [...ents, ...wells].flatMap((e) => e.hide ?? []);
  const hidden = (ctx.hiddenBuildings ??= new Set());
  for (const id of hide) hidden.add(id);
  ctx.events?.emit?.('buildings:hidden', { ids: hide });
  const atlas = createSignAtlas(THREE, keys);
  const slots = signSlots(keys);
  const tile = (key) => tileUv(slots.get(key));
  tile.wide = (key) => wideUv(slots.get(key));
  await slice();
  const S = buildStatic(plan, hf, { entrances: ents, tile, stairwells: wells });
  await slice();

  const geo = (a) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    if (a.normal) g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
    if (a.color) g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
    if (a.aRM) g.setAttribute('aRM', new THREE.BufferAttribute(a.aRM, 4));
    if (a.aUv) g.setAttribute('aUv', new THREE.BufferAttribute(a.aUv, 2));
    if (a.aWire) g.setAttribute('aWire', new THREE.BufferAttribute(a.aWire, 4));
    g.setIndex(new THREE.BufferAttribute(a.index, 1));
    g.computeBoundingSphere();
    return g;
  };
  const staticMat = createStaticMaterial(THREE, atlas);
  staticMat.side = THREE.DoubleSide;
  // 250 m tiles: the line crosses the whole map
  const opaque = (await run(tileSteps(THREE, geo(S.opaque)))).map((g) => {
    const m = new THREE.Mesh(g, staticMat);
    m.name = 'metro-structures';
    m.receiveShadow = true;
    root.add(m);
    return m;
  });
  // the tram's rails lie in the street, which is drawn nearer than it is: so are they (w19)
  const trackMat = createStaticMaterial(THREE, atlas, true);
  trackMat.side = THREE.DoubleSide;
  const track = !S.track.index.length ? [] : (await run(tileSteps(THREE, geo(S.track)))).map((g) => {
    const m = new THREE.Mesh(g, trackMat);
    m.name = 'metro-track';
    m.receiveShadow = true;
    root.add(m);
    return m;
  });
  const glass = new THREE.Mesh(geo(S.glass), createGlassMaterial(THREE));
  glass.name = 'metro-glass';
  glass.renderOrder = 2;
  if (S.glass.index.length) root.add(glass);
  const wireMat = createWireMaterial(THREE);
  const wires = new THREE.Mesh(geo(S.wires), wireMat);
  wires.name = 'metro-wires';
  wires.frustumCulled = true;
  if (S.wires.index.length) root.add(wires);

  const near = ctx.camera.layers.isEnabled(SHADOW_NEAR_LAYER) ? SHADOW_NEAR_LAYER : null;
  let pinned = q?.has('metroTime') ? Number(q.get('metroTime')) : null;
  const tStart = Date.now() / 1000 - (ctx.time ?? 0);
  await slice();
  const trains = createTrains(ctx, data, { nearLayer: near, clock: () => pinned ?? tStart + (ctx.time ?? 0) });
  for (const m of trains.meshes) root.add(m);
  const tBuild = performance.now() - t0;
  if (ctx.timings?.layers) ctx.timings.layers.metroBuild = Math.round(tBuild);
  const dbs = new THREE.Vector2();
  let cpu = 0;

  function setClock(t) { pinned = t; }
  const origUpdate = trains.update;
  function update(dt) {
    const a = performance.now();
    origUpdate(dt);
    for (const m of opaque) m.castShadow = !!ctx.quality?.shadows;
    ctx.renderer.getDrawingBufferSize(dbs);
    wireMat.uniforms.uViewH.value = dbs.y;
    cpu = cpu * 0.95 + (performance.now() - a) * 0.05;
  }

  function findTime(lineId, x, z, { from = Date.now() / 1000, span = 3600, k = null } = {}) {
    const ln = trains.lines.find((l) => l.L.id === lineId);
    if (!ln) return null;
    const S = ln.S;
    let best = null;
    const st = {}, p = {};
    for (let t = from; t < from + span; t += 0.5) {
      for (let u = 0; u < S.units; u++) {
        const s = (unitStateImport(S, u, t, st), st);
        if (k != null && s.k !== k) continue;
        S.tracks[s.k].at(Math.max(0, s.s - S.len / 2), p);
        const d = Math.hypot(p.x - x, p.z - z);
        if (!best || d < best.d) best = { t, d, u, k: s.k, speed: s.speed };
      }
    }
    return best;
  }

  return {
    trains, plan, update, setClock, findTime,
    stats: () => ({ ...trains.stats(), staticTriangles: S.opaque.triangles + S.track.triangles, glassTriangles: S.glass.index.length / 3,
      wireSegments: S.wires.index.length / 6, buildMs: Math.round(tBuild), cpuMs: +cpu.toFixed(3),
      drawCalls: 4 + trains.meshes.filter((m) => m.count > 0).length }),
    dispose() {
      for (const id of hide) hidden.delete(id);
      for (const m of [...opaque, ...track]) m.geometry.dispose(); staticMat.dispose(); trackMat.dispose(); glass.geometry.dispose(); glass.material.dispose();
      wires.geometry.dispose(); wireMat.dispose(); atlas?.dispose?.(); trains.dispose();
    },
  };
}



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
// - The tram's bed (bed.js) and its stops Port-Franc and EPSIC (stops-plan.js numbers, stops.js models, stops-atlas.js pictures).
// Draw calls: static structures 1 + tram rails and bed 1 + glass 1 + wires 1 + one per vehicle type (3) + the tram stop in view 1 = 8.
// API: ctx.layers.metro.trainsNear(x, z, r) → [{x, y, z, heading, speed, line, underground}] (sound hook).
import { cellSteps } from '../../core/cells.js';
import { slice, run } from '../../core/slice.js';
import { planStructures, buildStatic } from './structures.js';
import { createTrains } from './trains.js';
import { createStaticMaterial, createGlassMaterial, createWireMaterial } from './material.js';
import { bandKey, createSignAtlas, signKey, signKeys, signSlots, tileUv, wideUv } from './signs.js';
import { unitState as unitStateImport } from './sim.js';
import { watchStations } from './near.js';
import { meshStop, NEAR_AT, FAR_AT } from './stops.js';
import { createStopsAtlas } from './stops-atlas.js';

const SHADOW_NEAR_LAYER = 7; // src/world/sky/math.js

/** The panes of the railings: they throw no shadow, but lie in that of the houses. */
export function glassMesh(THREE, geometry) { const m = new THREE.Mesh(geometry, createGlassMaterial(THREE)); m.name = 'metro-glass'; m.renderOrder = 2; m.receiveShadow = true; return m; }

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
  const wells = [...(data.stairwells || []).map((w) => ({ ...w, sign: signKey(w.name, w.lines), band: bandKey(w), word: 'metro|wide' })), ...(data.platformStairs ?? [])];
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
  // the line crosses the whole map: only what is in the picture is drawn
  const add = async (name, g, material) => {
    const m = new THREE.Mesh(g, material);
    m.name = name; m.receiveShadow = true;
    await run(cellSteps(m));
    root.add(m);
    return m;
  };
  const opaque = await add('metro-structures', geo(S.opaque), staticMat);
  // the tram's rails lie in the street, which is drawn nearer than it is: so are they (w19)
  const stopAtlas = createStopsAtlas(THREE, plan.stops), trackMat = createStaticMaterial(THREE, stopAtlas, true);
  trackMat.side = THREE.DoubleSide;
  const track = S.track.index.length ? await add('metro-track', geo(S.track), trackMat) : null;
  const glass = glassMesh(THREE, geo(S.glass));
  if (S.glass.index.length) root.add(glass);
  const wireMat = createWireMaterial(THREE);
  const wires = new THREE.Mesh(geo(S.wires), wireMat);
  wires.name = 'metro-wires';
  wires.frustumCulled = true;
  if (S.wires.index.length) root.add(wires);

  // the stops of the tram: the full model near by, a plain one beyond
  const stopMat = createStaticMaterial(THREE, stopAtlas), stops = [];
  stopMat.side = THREE.DoubleSide;
  for (const s of plan.stops) {
    const [x, z] = s.at((s.reach[0] + s.reach[1]) / 2, 0), full = await add(`metro-stop:${s.name}`, geo(meshStop(s, true).arrays()), stopMat), plain = await add(`metro-stop-far:${s.name}`, geo(meshStop(s, false).arrays()), stopMat);
    plain.visible = false; stops.push({ x, z, full, plain });
  }

  const near = ctx.camera.layers.isEnabled(SHADOW_NEAR_LAYER) ? SHADOW_NEAR_LAYER : null;
  let pinned = q?.has('metroTime') ? Number(q.get('metroTime')) : null;
  const tStart = Date.now() / 1000 - (ctx.time ?? 0);
  await slice();
  const clock = () => pinned ?? tStart + (ctx.time ?? 0), trains = createTrains(ctx, data, { nearLayer: near, clock }), stations = watchStations(ctx, data, { trains, clock, through: staticMat.userData.through });
  for (const m of trains.meshes) root.add(m);
  const tBuild = performance.now() - t0;
  if (ctx.timings?.layers) ctx.timings.layers.metroBuild = Math.round(tBuild);
  const dbs = new THREE.Vector2();
  let cpu = 0;

  function setClock(t) { pinned = t; }
  const origUpdate = trains.update;
  function update(dt) {
    const a = performance.now();
    stations.update(dt);
    origUpdate(dt);
    opaque.castShadow = !!ctx.quality?.shadows;
    for (const s of stops) {
      const d = Math.hypot(ctx.camera.position.x - s.x, ctx.camera.position.z - s.z);
      s.full.visible = d < NEAR_AT; s.plain.visible = !s.full.visible && d < FAR_AT;
      s.full.castShadow = s.plain.castShadow = opaque.castShadow;
    }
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
    trains, plan, update, setClock, findTime, stations,
    stats: () => ({ ...trains.stats(), staticTriangles: S.opaque.triangles + S.track.triangles, glassTriangles: S.glass.index.length / 3,
      wireSegments: S.wires.index.length / 6, buildMs: Math.round(tBuild), cpuMs: +cpu.toFixed(3),
      drawCalls: 4 + stops.filter((s) => s.full.visible || s.plain.visible).length + trains.meshes.filter((m) => m.count > 0).length }),
    dispose() {
      stations.dispose();
      for (const id of hide) hidden.delete(id);
      opaque.geometry.dispose(); track?.geometry.dispose(); staticMat.dispose(); trackMat.dispose(); stopMat.dispose(); stopAtlas?.dispose?.();
      for (const s of stops) { s.full.geometry.dispose(); s.plain.geometry.dispose(); }
      glass.geometry.dispose(); glass.material.dispose();
      wires.geometry.dispose(); wireMat.dispose(); atlas?.dispose?.(); trains.dispose();
    },
  };
}



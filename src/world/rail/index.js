// Rail layer (Wave 7, city life): the Gare de Lausanne and the main line through the core area.
// Owner: rail agent.
//
// Data: public/data/rail/rail.json.gz (pipeline/rail/build.py, from OSM + swissALTI3D), fetched after `ready`.
// Draw calls (6): ballast bed (procedural stones; far sleepers + rails painted on it), rails (merged, faded out
// beyond ~75 m), sleepers (InstancedMesh, only within SLEEPER_R of the focus, refreshed per 32 m cell),
// structures (platforms, bridge decks, buffer stops, catenary masts / portals / cantilevers, signals, point
// machines, fences: one merged mesh), overhead wires (transparent ribbons, ≥ 1.2 px, coverage alpha), trains
// (one BatchedMesh, livery atlas painted on a canvas).
// Hook for sound: ctx.layers.rail.trainsNear(x, z, r) → [{x, y, z, heading, speed}] (nearest car per train).
import { decodeRail } from './format.js';
import { buildBallast, buildRails, sleeperSteps, sleeperGeometry } from './track.js';
import { structureSteps } from './structures.js';
import { buildWires } from './wires.js';
import { trainSteps } from './trains.js';
import {
  createRailUniforms, createBallastMaterial, stoneTexture, createRailMaterial, createSleeperMaterial, createStructMaterial, createWireMaterial, RAIL_FAR,
} from './materials.js';
import { stoneSteps } from './stones.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { cellSteps } from '../../core/cells.js';
import { slice, run } from '../../core/slice.js';

export const DATA_FILE = 'rail/rail.json.gz';
const WOOD = [0.094, 0.078, 0.068], CONCRETE = [0.335, 0.33, 0.32]; // colours of the sleepers, linear (the shader takes what is darker than 0.2 in red for wood)
export const SLEEPER_R = 110;     // instanced sleepers within this radius of the focus
const CELL = 32;
const T0 = 9 * 3600 + 7 * 60;     // timetable clock at game time 0 (a busy moment: several trains in the station)

// URL debug params (?railNow, ?railT=s, ?railAt=s); ctx.params only carries the core options.
const QP = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const qp = (k) => (QP ? QP.get(k) : null);

export default {
  name: 'rail',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:rail';
    scene.add(root);

    let inst = null;
    let disposed = false;
    const timings = {};
    const start = () => {
      if (inst || disposed) return;
      inst = 'loading';
      const t0 = performance.now();
      ctx.assets.loadJSON(DATA_FILE, { priority: 'low' })
        .then(async (doc) => {
          timings.fetch = Math.round(performance.now() - t0);
          if (disposed) return;
          inst = await build(ctx, root, decodeRail(doc), timings);
          timings.total = Math.round(performance.now() - t0);
          events?.emit?.('layer:loaded', { name: 'rail:detail' });
        })
        .catch((err) => { console.warn('[rail]', err); inst = null; });
    };
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    if (qp('railNow') != null) start();

    const api = {
      object3D: root,
      timings,
      get ready() { return !!inst && inst !== 'loading'; },
      get stats() { return inst && inst !== 'loading' ? inst.stats() : null; },
      /** Trains near (x, z) within r m → [{ x, y, z, heading, speed }], nearest first (one entry per train). */
      trainsNear(x, z, r = 300) { return inst && inst !== 'loading' ? inst.trains.near(x, z, r) : []; },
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

/** The bed is drawn a little nearer than the ground it lies on, and all that lies on the bed with it: else it swallows the sleepers (5 cm high) from 25 m on. */
const onBed = (m) => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; };

async function build(ctx, root, data, timings) {
  const { THREE } = ctx;
  const hf = ctx.heightfield;
  const heightAt = (x, z) => (hf ? hf.getHeight(x, z) : 0);
  const U = createRailUniforms(THREE);
  const shadows = !!ctx.quality?.shadows;
  const disposables = [];
  const geo = (attrs, index) => {
    const g = new THREE.BufferGeometry();
    for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, n));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    disposables.push(g);
    return g;
  };
  let t = performance.now();
  // the line crosses the whole map: only what is in the picture (or a shadow map) is drawn
  const add = async (mesh) => {
    mesh.matrixAutoUpdate = false;
    mesh.userData.soon = true; // ballast and rails: 150 ms each for the driver on a first visit (core/warm.js)
    await run(cellSteps(mesh));
    root.add(mesh);
  };
  const lap = (k) => { const n = performance.now(); timings[k] = Math.round(n - t); t = n; };

  // ---- ballast + rails
  const tracks = data.tracks;
  const bal = buildBallast(tracks, hf ? heightAt : null, data.platforms.flatMap((p) => p.open));
  const stones = U.uStones.value = stoneTexture(THREE, await run(stoneSteps())); disposables.push(stones);
  const low = ctx.quality?.preset === 'low';
  const ballast = new THREE.Mesh(geo({ position: [bal.position, 3], normal: [bal.normal, 3], aTrack: [bal.track, 3] }, bal.index), createBallastMaterial(THREE, U, low ? { steps: 0, shade: 0 } : undefined));
  ballast.name = 'rail:ballast';
  ballast.receiveShadow = true;
  onBed(ballast.material);
  await add(ballast);
  await slice();
  const rl = buildRails(tracks);
  const rails = new THREE.Mesh(geo({ position: [rl.position, 3], normal: [rl.normal, 3], aShine: [rl.shine, 1] }, rl.index), createRailMaterial(THREE));
  rails.name = 'rail:rails';
  onBed(rails.material);
  rails.receiveShadow = true;
  rails.userData.reach = { at: ctx.camera.position, r: RAIL_FAR + 1 };   // faded out there
  await slice();
  await add(rails);
  lap('track');
  await slice();

  // ---- sleepers (instanced near the focus)
  const sl = await run(sleeperSteps(tracks, CELL));
  const sg = sleeperGeometry();
  const sGeo = geo({ position: [sg.position, 3], normal: [sg.normal, 3] }, sg.index);
  const cap = Math.min(sl.count, 30000);
  const sleepers = new THREE.InstancedMesh(sGeo, createSleeperMaterial(THREE), cap);
  sleepers.name = 'rail:sleepers';
  onBed(sleepers.material);
  sleepers.receiveShadow = true;
  sleepers.count = 0;
  sleepers.frustumCulled = false;
  sleepers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sleepers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  root.add(sleepers);
  // precomputed matrices (column-major 4x4) and colours
  const SM = new Float32Array(sl.count * 16), SC = new Float32Array(sl.count * 3);
  for (let i = 0; i < sl.count; i++) {
    const c = Math.cos(sl.yaw[i]), s = Math.sin(sl.yaw[i]);
    const o = 16 * i;
    SM[o] = c; SM[o + 2] = -s; SM[o + 5] = 1; SM[o + 8] = s; SM[o + 10] = c;
    SM[o + 12] = sl.x[i]; SM[o + 13] = sl.y[i]; SM[o + 14] = sl.z[i]; SM[o + 15] = 1;
    const w = sl.wood[i];
    const v = 0.9 + 0.2 * ((i * 2654435761) % 1000) / 1000;
    for (let k = 0; k < 3; k++) SC[3 * i + k] = v * (w ? WOOD : CONCRETE)[k];
  }
  let sleeperKey = '';
  const refreshSleepers = (fx, fz) => {
    const cx = Math.floor(fx / CELL), cz = Math.floor(fz / CELL);
    const key = `${cx},${cz}`;
    if (key === sleeperKey) return;
    sleeperKey = key;
    const R = Math.ceil(SLEEPER_R / CELL);
    let n = 0;
    const im = sleepers.instanceMatrix.array, ic = sleepers.instanceColor.array;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      if (Math.hypot(a, b) > R + 0.5) continue;
      const list = sl.cells.get(`${cx + a},${cz + b}`);
      if (!list) continue;
      for (const j of list) {
        if (n >= cap) break;
        if (Math.hypot(sl.x[j] - fx, sl.z[j] - fz) > SLEEPER_R) continue;
        im.set(SM.subarray(16 * j, 16 * j + 16), 16 * n);
        ic[3 * n] = SC[3 * j]; ic[3 * n + 1] = SC[3 * j + 1]; ic[3 * n + 2] = SC[3 * j + 2];
        n++;
      }
    }
    sleepers.count = n;
    sleepers.instanceMatrix.needsUpdate = true;
    sleepers.instanceColor.needsUpdate = true;
    U.uSleeperC.value.set(fx, 0, fz);
    U.uSleeperR.value = n ? SLEEPER_R : 0;
  };
  lap('sleepers');
  await slice();

  // ---- structures
  const st = await run(structureSteps(data, heightAt));
  const sa = st.arrays;
  const struct = new THREE.Mesh(geo({ position: [sa.position, 3], normal: [sa.normal, 3], color: [sa.color, 3], aMat: [sa.mat, 4] }, sa.index), createStructMaterial(THREE));
  struct.name = 'rail:struct';
  struct.castShadow = shadows; struct.receiveShadow = true;
  struct.layers.set(SHADOW_NEAR_LAYER);
  await add(struct);
  lap('structures');
  await slice();

  // ---- wires
  const wr = buildWires(data);
  const wa = wr.arrays;
  const wm = createWireMaterial(THREE);
  const wires = new THREE.Mesh(geo({ position: [wa.position, 3], wire: [wa.wire, 4] }, wa.index), wm);
  wires.name = 'rail:wires';
  wires.renderOrder = 2;
  wires.frustumCulled = true;
  const vp = new THREE.Vector4();
  wires.onBeforeRender = (renderer, scene, camera) => {
    renderer.getCurrentViewport(vp);
    const h = vp.w || renderer.domElement.height || 1080;
    wm.userData.uPx.value = 2 / (camera.projectionMatrix.elements[5] * h);
  };
  root.add(wires);
  lap('wires');
  await slice();

  // ---- trains
  const trains = await run(trainSteps(THREE, data, {
    maxAniso: ctx.renderer?.capabilities?.getMaxAnisotropy?.() ?? 8, shadowLayer: SHADOW_NEAR_LAYER, shadows,
  }));
  root.add(trains.mesh);
  lap('trains');

  const focus = new THREE.Vector3();
  let clock = 0;
  const cpu = { ms: 0, n: 0 };
  const count = (m) => (m.geometry.index ? m.geometry.index.count / 3 : 0);
  return {
    trains,
    update(dt) {
      const a = performance.now();
      clock += dt;
      const f = ctx.focus || ctx.camera.position;
      focus.copy(f);
      refreshSleepers(focus.x, focus.z);
      // ?railT=s shifts the timetable; ?railAt=s (timetable seconds, QA shots) freezes it
      const at = ctx.params?.railAt ?? qp('railAt');
      trains.update(at != null && at !== '' ? Number(at) : T0 + clock + Number(qp('railT') || 0));
      cpu.ms = cpu.ms * 0.95 + (performance.now() - a) * 0.05; cpu.n++;
    },
    stats() {
      return {
        drawCalls: 6,
        triangles: { ballast: count(ballast), rails: count(rails), sleepers: sleepers.count * (sg.index.length / 3), struct: count(struct), wires: count(wires), trains: trains.stats.tris },
        sleepersTotal: sl.count, sleepersShown: sleepers.count,
        structures: st.stats, wires: wr.stats, trains: trains.stats, cpuMs: +cpu.ms.toFixed(3), timings,
      };
    },
    dispose() {
      for (const g of disposables) g.dispose();
      for (const m of [ballast, rails, sleepers, struct, wires]) m.material.dispose();
      trains.dispose();
      root.clear();
    },
  };
}

// Trains: every car of every train in ONE BatchedMesh (one draw call), livery atlas painted at runtime.
// Moving trains follow the timetable (schedule.js) along the pipeline routes; a few sets stand stabled in
// the sidings. Car poses come from the two bogie points on the path (so cars follow curves and grades).
// Owner: rail agent.
import { tellMoving } from '../../render/moves.js';
import { drain } from '../../core/slice.js';
import { buildCar, TYPES, TYPE_KEYS } from './cars.js';
import { paintAtlas, TYPE_DECALS } from './livery.js';
import { makePath } from './format.js';
import { buildTimetable, activeAt, consistLayout, CYCLE } from './schedule.js';

const MAP_X = 1245, MAP_Z = 1495;

export function createTrainMaterial(THREE, atlasTex) {
  const m = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.38, metalness: 0.0 });
  m.name = 'rail:trains';
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nfloat gGlass;')
      .replace('#include <map_fragment>', `#include <map_fragment>
gGlass = 1.0 - smoothstep(0.45, 0.9, sampledDiffuseColor.a);
diffuseColor.a = 1.0;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, gGlass);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.03, gGlass);');
    tellMoving(sh);
  };
  m.customProgramCacheKey = () => 'rail-trains-2';
  return m;
}

/**
 * data: decodeRail(); opts: { maxAniso, shadowLayer, shadows }.
 * → { mesh, update(t), near(x, z, r), stats }
 */
export const createTrains = (THREE, data, opts) => drain(trainSteps(THREE, data, opts));

/** The same in pieces (core/slice.js). */
export function* trainSteps(THREE, data, opts = {}) {
  // ---- atlas
  const make = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
  const canvas = paintAtlas(make);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.maxAniso || 8;
  tex.premultiplyAlpha = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const material = createTrainMaterial(THREE, tex);
  yield;

  // ---- geometries
  const geos = {};
  let verts = 0, index = 0, tris = {};
  for (const key of TYPE_KEYS) {
    const a = buildCar(key, TYPE_DECALS[key] || []);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
    g.setIndex(new THREE.BufferAttribute(a.index, 1));
    geos[key] = g;
    verts += a.position.length / 3; index += a.index.length; tris[key] = a.tris;
    yield;
  }

  // ---- routes, timetable, stabled sets
  const routes = data.routes.map((r) => ({ ...r, path: makePath(r.P) }));
  const trips = buildTimetable(routes.map((r) => ({ ref: r.ref, east: r.east, stop: r.stop, length: r.path.length })));
  const stabled = [];
  const stabledKinds = ['flirt', 'kiss', 'ic2000', 'flirt2', 'fvdosto', 'flirt'];
  data.stabled.forEach((s, i) => {
    const path = makePath(s.P);
    for (const k of [stabledKinds[i % stabledKinds.length], 'flirt']) {
      const lay = consistLayout(k);
      if (lay.length + 12 < path.length) { stabled.push({ path, layout: lay, front: path.length / 2 + lay.length / 2 }); break; }
    }
  });

  let maxInst = stabled.reduce((n, s) => n + s.layout.cars.length, 0);
  for (const tr of trips) maxInst += tr.layout.cars.length;
  const mesh = new THREE.BatchedMesh(maxInst + 4, verts + 16, index + 16, material);
  mesh.name = 'rail:trains';
  mesh.frustumCulled = false; // per-instance culling inside
  mesh.perObjectFrustumCulled = true;
  mesh.sortObjects = false;
  const gid = {};
  for (const key of TYPE_KEYS) gid[key] = mesh.addGeometry(geos[key]);
  const inst = (key) => { const id = mesh.addInstance(gid[key]); mesh.setVisibleAt(id, false); return id; };
  for (const tr of trips) tr.ids = tr.layout.cars.map((c) => inst(c.type));
  for (const s of stabled) s.ids = s.layout.cars.map((c) => inst(c.type));
  mesh.castShadow = !!opts.shadows;
  mesh.receiveShadow = true;
  if (opts.shadowLayer != null) mesh.layers.set(opts.shadowLayer);

  // ---- posing
  const M = new THREE.Matrix4();
  const pa = {}, pb = {};
  const xA = new THREE.Vector3(), yA = new THREE.Vector3(), zA = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const cars = []; // current car centres (for near())
  const placeCar = (id, path, sF, dir, car, trainKey, speed) => {
    const sa = sF - dir * (car.off + car.bogie), sb = sF - dir * (car.off + car.len - car.bogie);
    path.at(sa, pa); path.at(sb, pb);
    const cx = (pa.x + pb.x) / 2, cz = (pa.z + pb.z) / 2, cy = (pa.y + pb.y) / 2;
    if (Math.abs(cx) > MAP_X || Math.abs(cz) > MAP_Z) { mesh.setVisibleAt(id, false); return; }
    zA.set(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
    if (car.flip) zA.negate();
    zA.normalize();
    xA.crossVectors(up, zA).normalize();
    yA.crossVectors(zA, xA);
    M.makeBasis(xA, yA, zA).setPosition(cx, cy, cz);
    mesh.setMatrixAt(id, M);
    mesh.setVisibleAt(id, true);
    cars.push({ x: cx, y: cy, z: cz, heading: Math.atan2(zA.x * (car.flip ? -1 : 1), -zA.z * (car.flip ? -1 : 1)), speed, train: trainKey });
  };

  for (const s of stabled) s.layout.cars.forEach((c, i) => placeCar(s.ids[i], s.path, s.front, 1, c, 'stabled', 0));
  const stabledCars = cars.slice();

  let active = 0;
  return {
    mesh, texture: tex, trips, stabled,
    update(t) {
      cars.length = 0;
      for (const c of stabledCars) cars.push(c);
      const act = activeAt(trips, t);
      const on = new Set();
      for (const a of act) {
        const tr = a.trip, r = routes[tr.route];
        const dir = tr.dir;
        const sF = dir > 0 ? a.d : r.path.length - a.d;
        tr.layout.cars.forEach((c, i) => placeCar(tr.ids[i], r.path, sF, dir, c, tr.id, Math.abs(a.v)));
        on.add(tr);
      }
      for (const tr of trips) if (!on.has(tr) && tr._on) for (const id of tr.ids) mesh.setVisibleAt(id, false);
      for (const tr of trips) tr._on = on.has(tr);
      active = act.length;
    },
    /** Cars near (x, z) within r → nearest car per train [{x, y, z, heading, speed}] */
    near(x, z, r) {
      const best = new Map();
      for (const c of cars) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (d > r) continue;
        const b = best.get(c.train);
        if (!b || d < b.d) best.set(c.train, { d, c });
      }
      return [...best.values()].sort((a, b) => a.d - b.d).map(({ c }) => ({ x: c.x, y: c.y, z: c.z, heading: c.heading, speed: c.speed }));
    },
    get stats() { return { active, trips: trips.length, stabled: stabled.length, instances: maxInst, verts, tris, cycle: CYCLE }; },
    dispose() { tex.dispose(); material.dispose(); for (const g of Object.values(geos)) g.dispose(); mesh.dispose?.(); },
  };
}

export { TYPES };

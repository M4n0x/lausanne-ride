// Trains: one InstancedMesh per vehicle type (m2, m1, tram), cars placed every frame from the timetable.
// Owner: metro agent.
import { buildCar, carLayout, TYPES, PART } from './vehicles.js';
import { buildSchedule, chooseTurn, unitState, unitVisible } from './sim.js';
import { createVehicleMaterial } from './material.js';
import { F_OPEN, F_CORE } from './track.js';

const VIS = F_OPEN | F_CORE;

/** pure placement of the cars of a unit (front at sFront on track tr) → [{x,y,z,h,pitch,flip,clip:[z0,z1]|null,...}] */
export function placeCars(tr, type, sFront, out = []) {
  const lay = carLayout(type);
  const a = {}, b = {};
  out.length = 0;
  for (let i = 0; i < lay.length; i++) {
    const c = lay[i];
    const sMid = sFront - c.off;
    const sF = sMid + c.piv, sR = sMid - c.piv;
    tr.at(Math.min(Math.max(sF, 0), tr.length), a);
    tr.at(Math.min(Math.max(sR, 0), tr.length), b);
    // body faces −z: the cab end of a flipped car points backwards (towards lower s)
    const F = c.flip ? b : a, R = c.flip ? a : b;
    const dx = F.x - R.x, dz = F.z - R.z;
    const d = Math.hypot(dx, dz) || 1e-6;
    // visible part of the car in track s (tunnel portals): scan the car's span
    const s0 = sMid - c.len / 2 - 0.3, s1 = sMid + c.len / 2 + 0.3;
    let va = Infinity, vb = -Infinity, any = false, all = true;
    const i0 = tr.seg(Math.max(0, s0)), i1 = tr.seg(Math.min(tr.length, s1));
    for (let k = i0; k <= i1; k++) {
      const vis = (tr.flags[k] & VIS) === VIS;
      const sa = Math.max(tr.s[k], s0), sb = Math.min(tr.s[k + 1] ?? tr.length, s1);
      if (vis) { any = true; va = Math.min(va, sa); vb = Math.max(vb, sb); } else if (sb > sa) all = false;
    }
    let clip = null;
    if (any && !all) {
      // s → car z: non-flipped car: z = −(s − sMid); flipped: z = s − sMid
      const z0 = c.flip ? va - sMid : -(vb - sMid), z1 = c.flip ? vb - sMid : -(va - sMid);
      clip = [Math.max(z0, -c.len / 2 - 1), Math.min(z1, c.len / 2 + 1)];
      if (va <= s0 + 0.01) { if (c.flip) clip[0] = -99; else clip[1] = 99; }
      if (vb >= s1 - 0.01) { if (c.flip) clip[1] = 99; else clip[0] = -99; }
    }
    out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, h: Math.atan2(dx, -dz),
      pitch: Math.atan2(F.y - R.y, d), flip: c.flip, mid: c.mid, cab: c.cab, len: c.len, visible: any, clip });
  }
  return out;
}

/** the part of a car the ride does not draw itself (cars placed on its own tracks, ride/line.js: there "visible" is what lies underground), as a clip; null: nothing of it is in the open */
export const rest = (car) => (!car.visible ? [-99, 99] : !car.clip ? null : car.clip[0] <= -90 ? [car.clip[1], 99] : [-99, car.clip[0]]);

export function createTrains(ctx, data, { nearLayer = null, clock: clockFn = null } = {}) {
  const { THREE } = ctx;
  const interior = { value: 1.0 };
  const lines = data.lines.map((L) => {
    const turn = chooseTurn(L);
    const S = buildSchedule(L, { turnB: turn.turnB });
    return { L, S, type: L.kind, shift: 0, hidden: -1, own: null }; // ride/: s its clock is ahead, the unit one sits in, and { unit, door, cars } of it if one sees it from outside
  });
  const meshes = {};
  const types = [...new Set(lines.map((l) => l.type))];
  for (const type of types) {
    const g = buildCar(type);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3));
    geo.setAttribute('aZFlat', new THREE.BufferAttribute(g.zFlat, 1));
    geo.setAttribute('aNormalFlat', new THREE.BufferAttribute(g.normalFlat, 3));
    geo.setAttribute('aPart', new THREE.BufferAttribute(g.part, 1));
    geo.setIndex(new THREE.BufferAttribute(g.index, 1));
    const cap = lines.filter((l) => l.type === type).reduce((a, l) => a + l.S.units * TYPES[type].cars.length, 0);
    const info = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    const clip = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    info.setUsage(THREE.DynamicDrawUsage); clip.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iInfo', info);
    geo.setAttribute('iClip', clip);
    const mat = createVehicleMaterial(THREE, type, { interior });
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // per-car culling below
    mesh.count = 0;
    mesh.name = `metro-${type}`;
    mesh.receiveShadow = true;
    if (nearLayer != null) mesh.layers.set(nearLayer);
    meshes[type] = { mesh, info, clip, cap, triangles: g.triangles };
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const sc = new THREE.Vector3();
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const st = {}, cars = [];
  const units = []; // last state per unit for trainsNear
  let clock = 0;
  const t0 = Date.now() / 1000;

  function put(M, c, zs, door, flags, unit, clip) {
    const idx = M.mesh.count++;
    e.set(c.pitch, -c.h, 0, 'YXZ');
    q.setFromEuler(e);
    m4.compose(pos.set(c.x, c.y, c.z), q, zs === 1 ? one : sc.set(1, 1, zs));
    M.mesh.setMatrixAt(idx, m4);
    M.info.setXYZW(idx, zs, door, flags, unit);
    if (clip) M.clip.setXY(idx, clip[0], clip[1]); else M.clip.setXY(idx, -99, 99);
  }

  function update(dt) {
    clock = clockFn ? clockFn() : t0 + (ctx.time ?? 0);
    const cam = ctx.camera;
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    for (const k in meshes) meshes[k].mesh.count = 0;
    units.length = 0;
    for (const ln of lines) {
      const { S, type } = ln;
      const M = meshes[type];
      for (let u = 0; u < S.units; u++) {
        if (u === ln.hidden) continue;
        unitState(S, u, clock + ln.shift, st);
        const tr = S.tracks[st.k];
        const p = tr.at(Math.max(0, st.s - S.len / 2), {});
        const vis = unitVisible(tr, st.s, S.len, 1);
        units.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, speed: st.speed, line: ln.L.id, underground: !vis, door: st.door, stop: st.stop });
        if (!vis) continue;
        sphere.center.set(p.x, p.y + 2, p.z); sphere.radius = S.len / 2 + 4;
        if (!frustum.intersectsSphere(sphere)) continue;
        placeCars(tr, type, st.s, cars);
        const n = cars.length;
        for (let i = 0; i < n; i++) {
          const c = cars[i];
          if (!c.visible) continue;
          // lights: the cab at the front of the unit leads; the one at the back trails
          const isFirst = i === 0, isLast = i === n - 1;
          let flags = c.mid ? 1 : 0;
          if (c.cab && isFirst) flags += 2;
          if (c.cab && isLast) flags += 4;
          put(M, c, type === 'tram' ? c.len / TYPES.tram.len : 1, st.door, flags, type === 'm2' ? u + 0.3 * i : (u * 7.31 + i * 1.7) % 10, c.clip);
        }
      }
      ln.own?.cars.forEach((c, i) => { const clip = rest(c); if (clip) put(M, c, 1, ln.own.door, 8 + (i ? 4 : 2), ln.own.unit + 0.3 * i, clip); }); // 8: its saloon is drawn by the ride
    }
    for (const k in meshes) {
      const M = meshes[k];
      M.mesh.instanceMatrix.needsUpdate = true;
      M.info.needsUpdate = true; M.clip.needsUpdate = true;
      M.mesh.castShadow = !!ctx.quality?.shadows;
    }
  }

  function trainsNear(x, z, r) {
    const out = [];
    for (const u of units) {
      if (Math.hypot(u.x - x, u.z - z) <= r) out.push({ x: u.x, y: u.y, z: u.z, heading: u.heading, speed: u.speed, line: u.line, underground: u.underground });
    }
    return out;
  }

  return {
    meshes: Object.values(meshes).map((m) => m.mesh),
    lines, update, trainsNear, interior,
    get units() { return units; },
    stats() {
      let tris = 0, inst = 0;
      for (const k in meshes) { tris += meshes[k].mesh.count * meshes[k].triangles; inst += meshes[k].mesh.count; }
      return { cars: inst, triangles: tris };
    },
    dispose() { for (const k in meshes) { meshes[k].mesh.geometry.dispose(); meshes[k].mesh.material.dispose(); } },
  };
}
void PART;

// Traffic-light lenses: one InstancedMesh, colours cycled per junction. The two approach axes of a
// junction alternate (Swiss order: red, red+amber, green, amber); pedestrians walk while the road is red.
import * as THREE from 'three';

export const CYCLE = 44; // s
const ON = { r: [2.6, 0.12, 0.05], a: [2.4, 1.1, 0.02], g: [0.05, 2.0, 0.7] };
const OFF = { r: [0.05, 0.008, 0.005], a: [0.05, 0.03, 0.005], g: [0.005, 0.04, 0.02] };

/** Phase of an axis (0 | 1) at time t → which lamps are lit for vehicles. */
export function vehicleState(t, axis) {
  const s = (((t + axis * (CYCLE / 2)) % CYCLE) + CYCLE) % CYCLE;
  if (s < 17) return { g: true };
  if (s < 20) return { a: true };
  if (s < CYCLE - 2) return { r: true };
  return { r: true, a: true };
}

/** Group heads within 35 m into junctions; heading picks the axis. */
export function junctions(heads) {
  const list = [];
  return heads.map((h) => {
    let j = list.find((k) => Math.hypot(k.x - h.x, k.z - h.z) < 35);
    if (!j) list.push((j = { x: h.x, z: h.z, ref: h.heading, offset: (list.length * 7.3) % CYCLE }));
    const axis = Math.abs(Math.cos(h.heading - j.ref)) > 0.7 ? 0 : 1;
    return { j, axis };
  });
}

export function createSignals(data, ground) {
  const heads = [...data.signals.map((s) => ({ ...s, ped: false })), ...data.peds.map((s) => ({ ...s, ped: true }))];
  const info = junctions(heads);
  const lenses = [];
  const o = new THREE.Object3D();
  heads.forEach((h, i) => {
    // a pedestrian head looks across the road, so its road is the other axis of its own heading
    const axis = h.ped ? 1 - info[i].axis : info[i].axis;
    const fx = Math.sin(h.heading), fz = -Math.cos(h.heading);
    const spots = h.ped ? [['r', 2.78, 0.075], ['g', 2.55, 0.075]] : [['r', 3.67, 0.095], ['a', 3.4, 0.095], ['g', 3.13, 0.095]];
    for (const [lamp, y, r] of spots) {
      o.position.set(h.x + fx * (h.ped ? 0.112 : 0.133), ground(h.x, h.z) - 0.03 + y, h.z + fz * (h.ped ? 0.112 : 0.133));
      o.rotation.y = -h.heading + Math.PI;
      o.scale.setScalar(r);
      o.updateMatrix();
      lenses.push({ m: o.matrix.clone(), lamp, axis, ped: h.ped, offset: info[i].j.offset });
    }
  });
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial(), Math.max(1, lenses.length));
  mesh.name = 'props:lenses';
  const c = new THREE.Color();
  lenses.forEach((l, i) => { mesh.setMatrixAt(i, l.m); mesh.setColorAt(i, c.fromArray(OFF[l.lamp])); });
  mesh.count = lenses.length;
  mesh.computeBoundingSphere();
  let last = -1;
  return {
    mesh,
    update(time) {
      const tick = Math.floor(time * 2);
      if (tick === last) return;
      last = tick;
      lenses.forEach((l, i) => {
        const v = vehicleState(time + l.offset, l.axis);
        const lit = l.ped ? (l.lamp === 'g') === !!(v.r && !v.a) : !!v[l.lamp];
        mesh.setColorAt(i, c.fromArray(lit ? ON[l.lamp] : OFF[l.lamp]));
      });
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

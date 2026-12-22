// People rig: 17-bone skeleton, hand-authored clips (FK), baked into a compact bone-matrix table.
// Owner: people agent. Node-safe (no three, no DOM).
//
// Bind pose: a 1.75 m adult standing at the origin, feet on y = 0, facing −z, arms hanging (+x = the
// person's right). Every bone's bind orientation is the identity, so a skin matrix is
// S = W · T(−bind) with W the bone's world transform in the pose.
// Rotations are [rx, ry, rz] radians, R = Ry·Rz·Rx (flex first, then side bend, then yaw in the parent frame). Sign conventions:
//   legs/arms (pointing down): +rx swings the hand/foot forward (−z); foot +rx lifts the toes.
//   spine/neck/head (pointing up): +rx leans back (+z), so −rx looks down / bends forward.
//   +rz on a left limb (at −x) pulls it toward the body; −rz abducts it.
//
// bake() → { data: Float32Array (rows = frames, NB*3 RGBA texels per row: the 3×4 skin matrix rows),
// width, height, clips: { name: { row, frames, seconds? } } }.

export const BONES = [
  // name, parent, bind position (m)
  ['pelvis', -1, [0, 0.97, 0]],
  ['spine', 0, [0, 1.07, 0]],
  ['chest', 1, [0, 1.26, 0]],
  ['neck', 2, [0, 1.485, 0.005]],
  ['head', 3, [0, 1.565, 0.01]],
  ['armL', 2, [-0.18, 1.43, 0.01]],
  ['foreL', 5, [-0.19, 1.13, 0.015]],
  ['handL', 6, [-0.19, 0.875, 0.0]],
  ['armR', 2, [0.18, 1.43, 0.01]],
  ['foreR', 8, [0.19, 1.13, 0.015]],
  ['handR', 9, [0.19, 0.875, 0.0]],
  ['thighL', 0, [-0.092, 0.925, 0]],
  ['shinL', 11, [-0.098, 0.505, 0]],
  ['footL', 12, [-0.1, 0.085, 0.01]],
  ['thighR', 0, [0.092, 0.925, 0]],
  ['shinR', 14, [0.098, 0.505, 0]],
  ['footR', 15, [0.1, 0.085, 0.01]],
];
export const NB = BONES.length;
export const B = Object.fromEntries(BONES.map(([n], i) => [n, i]));

const D = Math.PI / 180;
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ small math (row-major 3×4)
function rotM(rx, ry, rz) { // Ry · Rz · Rx
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const Rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Rz = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul3(Ry, mul3(Rz, Rx));
}
function mul3(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  return o;
}
function app3(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; }

/**
 * Forward kinematics. pose = { root: [dx,dy,dz], rot: [[rx,ry,rz] × NB] } →
 * { R: [mat3 × NB], P: [world joint position × NB], skin: Float32Array(NB*12) (3×4 rows) }.
 */
export function fk(pose) {
  const R = new Array(NB), P = new Array(NB), skin = new Float32Array(NB * 12);
  for (let b = 0; b < NB; b++) {
    const [, parent, bind] = BONES[b];
    const r = pose.rot[b] || [0, 0, 0];
    const local = rotM(r[0], r[1], r[2]);
    if (parent < 0) {
      R[b] = local;
      P[b] = [bind[0] + pose.root[0], bind[1] + pose.root[1], bind[2] + pose.root[2]];
    } else {
      const pb = BONES[parent][2];
      const off = app3(R[parent], [bind[0] - pb[0], bind[1] - pb[1], bind[2] - pb[2]]);
      R[b] = mul3(R[parent], local);
      P[b] = [P[parent][0] + off[0], P[parent][1] + off[1], P[parent][2] + off[2]];
    }
    // S = [R | P − R·bind]
    const rb = app3(R[b], bind);
    const m = R[b], o = b * 12;
    for (let row = 0; row < 3; row++) {
      skin[o + row * 4] = m[row * 3];
      skin[o + row * 4 + 1] = m[row * 3 + 1];
      skin[o + row * 4 + 2] = m[row * 3 + 2];
      skin[o + row * 4 + 3] = P[b][row] - rb[row];
    }
  }
  return { R, P, skin };
}

/** Apply a 3×4 skin matrix block to a point. */
export function skinPoint(skin, b, p) {
  const o = b * 12;
  return [
    skin[o] * p[0] + skin[o + 1] * p[1] + skin[o + 2] * p[2] + skin[o + 3],
    skin[o + 4] * p[0] + skin[o + 5] * p[1] + skin[o + 6] * p[2] + skin[o + 7],
    skin[o + 8] * p[0] + skin[o + 9] * p[1] + skin[o + 10] * p[2] + skin[o + 11],
  ];
}

// periodic Catmull-Rom through [[phase, value], ...] (phases in [0, 1), sorted)
function curve(keys) {
  const n = keys.length;
  return (t) => {
    t = ((t % 1) + 1) % 1;
    let i = n - 1;
    for (let k = 0; k < n; k++) if (keys[k][0] > t) { i = k - 1; break; }
    const k0 = (i + n) % n, k1 = (k0 + 1) % n, km = (k0 - 1 + n) % n, k2 = (k1 + 1) % n;
    const t0 = keys[k0][0], t1 = k1 > k0 ? keys[k1][0] : keys[k1][0] + 1;
    const tt = t < t0 ? t + 1 : t;
    const u = (tt - t0) / Math.max(1e-6, t1 - t0);
    const p0 = keys[km][1], p1 = keys[k0][1], p2 = keys[k1][1], p3 = keys[k2][1];
    const u2 = u * u, u3 = u2 * u;
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
  };
}

function blank() { return { root: [0, 0, 0], rot: BONES.map(() => [0, 0, 0]) }; }

// ------------------------------------------------------------------ walk (phase 0 = left heel strike)
// Sagittal joint angles after normative gait data (Winter), degrees.
const hipC = curve([[0, 27], [0.15, 17], [0.3, 5], [0.45, -7], [0.53, -12], [0.62, -6], [0.75, 15], [0.87, 29], [0.95, 29]]);
const kneeC = curve([[0, 2], [0.13, 14], [0.3, 8], [0.42, 13], [0.52, 30], [0.62, 52], [0.72, 60], [0.84, 36], [0.93, 6]]);
const ankC = curve([[0, 0], [0.07, -6], [0.25, 4], [0.45, 10], [0.55, 0], [0.63, -16], [0.7, -8], [0.78, 4], [0.86, 6], [0.94, 2]]);

export function poseWalk(t) {
  const p = blank();
  const s = Math.sin(TAU * t), c2 = Math.cos(2 * TAU * t);
  p.root = [-0.014 * s, -0.024 * c2 - 0.03, 0];
  p.rot[B.pelvis] = [-3 * D, 4.5 * D * Math.cos(TAU * t), -3 * D * Math.sin(TAU * t)];
  p.rot[B.spine] = [2 * D, -2 * D * Math.cos(TAU * t), 2 * D * Math.sin(TAU * t)];
  p.rot[B.chest] = [-1 * D, -4.5 * D * Math.cos(TAU * t), 1 * D * Math.sin(TAU * t)];
  p.rot[B.neck] = [-3 * D, 1.5 * D * Math.cos(TAU * t), 0];
  p.rot[B.head] = [3 * D + 1.2 * D * c2, 1.0 * D * Math.cos(TAU * t), 0];
  for (const [side, ph, sx] of [['L', 0, -1], ['R', 0.5, 1]]) {
    const u = t + ph;
    // thighs undo the pelvis yaw / list so the legs stay in their walking planes
    p.rot[B['thigh' + side]] = [hipC(u) * D, -4.5 * D * Math.cos(TAU * t), 3 * D * Math.sin(TAU * t) - sx * 1.0 * D];
    p.rot[B['shin' + side]] = [-kneeC(u) * D, 0, 0];
    p.rot[B['foot' + side]] = [ankC(u) * D, sx * -4 * D, 0];
    // arms swing against the same-side leg
    const swing = -Math.cos(TAU * (u - 0.02)); // +1 when this arm is forward (leg back)
    p.rot[B['arm' + side]] = [(4 + 15 * swing) * D, 0, sx * 6 * D];
    p.rot[B['fore' + side]] = [(16 + 10 * (swing * 0.5 + 0.5)) * D, sx * 6 * D, 0];
    p.rot[B['hand' + side]] = [4 * D, 0, sx * -4 * D];
  }
  return p;
}

// ------------------------------------------------------------------ standing idles
function standBase(t, weight = 1) {
  const p = blank();
  const s = Math.sin(TAU * t), b = Math.sin(TAU * t * 3); // weight shift, breathing (3 per loop)
  const w = weight * (0.6 + 0.4 * s); // weight on the right leg
  p.root = [0.028 * w, -0.008 - 0.006 * Math.abs(w), 0];
  p.rot[B.pelvis] = [-2 * D, 3 * D * s, 3.5 * D * w];
  p.rot[B.spine] = [1 * D + 0.5 * D * b, 0, -2.5 * D * w];
  p.rot[B.chest] = [0.8 * D * b, -2 * D * s, -1.0 * D * w];
  p.rot[B.neck] = [-2 * D, 0, 0];
  p.rot[B.head] = [-2 * D, (14 * Math.sin(TAU * t + 0.7) + 6 * Math.sin(TAU * 2 * t)) * D, 2 * D * w];
  // left leg relaxed (bent), right leg straight (pelvis tilt compensated)
  p.rot[B.thighL] = [6 * D * w, 6 * D, -3.5 * D * w + 2 * D];
  p.rot[B.shinL] = [-12 * D * w, 0, 0];
  p.rot[B.footL] = [6 * D * w, 10 * D, 0];
  p.rot[B.thighR] = [-1 * D, -6 * D, -3.5 * D * w - 1 * D];
  p.rot[B.shinR] = [-2 * D, 0, 0];
  p.rot[B.footR] = [1 * D, -10 * D, 0];
  for (const [side, sx] of [['L', -1], ['R', 1]]) {
    p.rot[B['arm' + side]] = [3 * D, 0, sx * (5 + 0.6 * b) * D];
    p.rot[B['fore' + side]] = [12 * D, sx * 8 * D, 0];
    p.rot[B['hand' + side]] = [3 * D, 0, sx * -6 * D];
  }
  return p;
}
export function poseIdle(t) { return standBase(t); }

export function posePhone(t) { // looking at a phone held in both hands
  const p = standBase(t, 0.6);
  const b = Math.sin(TAU * t * 3), tap = Math.sin(TAU * t * 11);
  p.rot[B.neck] = [-14 * D, 0, 0];
  p.rot[B.head] = [-20 * D + 1.5 * D * b, 3 * D * Math.sin(TAU * t), 0];
  p.rot[B.armR] = [28 * D, 0, 2 * D];
  p.rot[B.foreR] = [96 * D, 26 * D, 0];
  p.rot[B.handR] = [-15 * D, 0, 10 * D];
  p.rot[B.armL] = [24 * D, 0, -2 * D];
  p.rot[B.foreL] = [(90 + 2 * tap) * D, -32 * D, 0];
  p.rot[B.handL] = [-10 * D, 0, -10 * D];
  return p;
}

export function poseChat(t) { // talking: one hand gesturing, the other hand on the hip/strap
  const p = standBase(t, 0.8);
  const g = Math.max(0, Math.sin(TAU * t * 2)) ** 2, h = Math.sin(TAU * t * 5);
  p.rot[B.head] = [(-1 + 3 * Math.sin(TAU * t * 4)) * D, (-10 + 8 * Math.sin(TAU * t)) * D, 3 * D * Math.sin(TAU * t * 2)];
  p.rot[B.armR] = [(14 + 16 * g) * D, 0, 10 * D];
  p.rot[B.foreR] = [(40 + 40 * g + 8 * h * g) * D, 18 * D, 0];
  p.rot[B.handR] = [(-10 * g) * D, 0, 0];
  p.rot[B.armL] = [-8 * D, 0, -18 * D];
  p.rot[B.foreL] = [70 * D, -55 * D, 0];
  p.rot[B.handL] = [0, 0, 10 * D];
  return p;
}

// ------------------------------------------------------------------ seated (bench / café chair)
export const SEAT = { pelvisY: 0.57, pelvisZ: 0.03 }; // where the pelvis sits above the seat origin
export function poseSit(t, lean = 0) {
  const p = blank();
  const b = Math.sin(TAU * t * 2), s = Math.sin(TAU * t);
  p.root = [0, SEAT.pelvisY - BONES[0][2][1], SEAT.pelvisZ];
  p.rot[B.pelvis] = [(8 - 14 * lean) * D, 0, 0];
  p.rot[B.spine] = [(-4 - 4 * lean) * D + 0.6 * D * b, 0, 0];
  p.rot[B.chest] = [(-2 - 8 * lean) * D + 0.6 * D * b, 3 * D * s, 0];
  p.rot[B.neck] = [-4 * D, 0, 0];
  p.rot[B.head] = [(-2 + 6 * lean) * D, (18 * Math.sin(TAU * t + 1.3) + 6 * s) * D, 0];
  for (const [side, sx] of [['L', -1], ['R', 1]]) {
    p.rot[B['thigh' + side]] = [(84 - 8 + 14 * lean) * D, sx * -7 * D, 0];
    p.rot[B['shin' + side]] = [(-86) * D, sx * 4 * D, 0];
    p.rot[B['foot' + side]] = [4 * D, sx * -8 * D, 0];
    p.rot[B['arm' + side]] = [(26 + 30 * lean) * D, 0, sx * 4 * D];
    p.rot[B['fore' + side]] = [(48 + 30 * lean) * D, sx * 30 * D, 0];
    p.rot[B['hand' + side]] = [-15 * D, 0, 0];
  }
  return p;
}
export function poseSitTable(t) { return poseSit(t, 1); }

// ------------------------------------------------------------------ clips + bake
export const CLIPS = [
  // name, pose fn, frames, natural loop seconds (walk: per cycle, scaled at runtime by speed/stride)
  ['walk', poseWalk, 32],
  ['idle', poseIdle, 48],
  ['phone', posePhone, 48],
  ['chat', poseChat, 48],
  ['sit', poseSit, 24],
  ['sitTable', poseSitTable, 24],
];
export const LOOP_SECONDS = { idle: 9, phone: 10, chat: 6.5, sit: 8, sitTable: 7 };

/**
 * Distance travelled per walk cycle (m) for the 1.75 m bind skeleton: the planted (flat) foot's speed
 * relative to the pelvis, measured on the FK, so feet don't slide.
 */
export function walkCycleLength() {
  const at = (t) => { const f = fk(poseWalk(t)); return f.P[B.footL]; };
  // stance = the part of the cycle where the left ankle is lowest; measure its z travel 0.02 → 0.55
  const a = at(0.05), b = at(0.45); // heel strike settled → heel off
  return ((b[2] - a[2]) / 0.4);
}

export function bake() {
  let rows = 0;
  const clips = {};
  for (const [name, , frames] of CLIPS) { clips[name] = { row: rows, frames }; rows += frames; }
  const width = NB * 3;
  const data = new Float32Array(width * rows * 4);
  for (const [name, fn, frames] of CLIPS) {
    for (let f = 0; f < frames; f++) {
      const { skin } = fk(fn(f / frames));
      const row = clips[name].row + f;
      data.set(skin, row * width * 4);
    }
  }
  return { data, width, height: rows, clips, cycle: walkCycleLength() };
}

// City e-bike + rider (wave 5, photoreal). Owner: bike-model agent.
//   createBikeModel(THREE) -> { object3D, update(state, dt), dispose(), getEye(out), setFirstPerson(bool, camera, inChest), stats }
//
// Model space: metres, forward = −z, up = +y, origin = tyre contact point midway between the wheels.
// The player positions/yaws object3D; update() animates pitch (rotation.x = +pitch), lean
// (rotation.z = −lean), wheel spin (−wheelAngle), steering (fork + bar about the real head-tube axis),
// cranks (pedalPhase), legs (2-bone IK, feet on pedals), arms (IK to the wrists; hands are rigid on the
// grips), torso effort lean, brake pose (state.braking when present, else inferred from deceleration
// beyond the natural slope/drag one), the left foot down when stopped, and a push pose (state.pushing:
// rider walks on the left, left hand on the bar, right hand on the saddle, distance-driven step cycle,
// bike upright; 0.55 s blend).
//
// Rendering: ONE 22-bone skeleton drives 6 SkinnedMeshes (one per material → 6 draw calls):
//   paint  (MeshPhysical, clearcoat: frame, fork, fenders, helmet, lamp bodies)
//   metal  (chrome / brushed alu / steel: bar, spokes, rims, chain, rotors)
//   rubber (tyres, grips, saddle, pedals, shoes, cables — leather-grain normal map)
//   cloth  (shirt, trousers, backpack — woven-cotton normal map + sheen)
//   skin   (arms, hands, neck, head, hair)
//   glow   (lamp lenses only)
// The person is in rider/ (a photographed avatar with helmet and backpack: 3 more meshes on their own 56 bones, loaded after
// `ready`). It takes the state worked out here (setRider, RT). The body in this file is the stand-in until then, or if
// that file fails: afterwards its parts are cut out of the meshes, leaving 7 draw calls (paint, metal, rubber, glow + 3),
// and one for the screen of the display (display.js).
// The stand-in's body is continuous skinned geometry (rings swept along the limbs, blended weights across hips,
// knees, shoulders, elbows, wrists, neck) bound in the riding rest pose. Bike parts are rigid (weight 1),
// cables blend from the steering to the frame. Per-vertex colour × neutral texture, per-vertex roughness
// (attribute `rough`, injected into the standard shader). Texture sets (public/data/materials/
// rider-cloth, bike-leather; CC0 ambientCG) load after `ready`; flat shading until then.

import { pbrMaps } from '../core/pbr.js';
import { steerMax } from '../physics/bike-physics.js';
import { DISPLAY, caseShape, createDisplay } from './display.js';
import { createRider } from './rider/index.js';
import { createRiderPose, footPitch, WALK_STEP } from './rider/pose.js';

const WB = 0.55;   // half wheelbase
const WR = 0.35;   // wheel radius (28" × 1.6")
const CR = 0.17;   // crank length

const BONES = ['frame', 'steer', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR', 'pelvis', 'torso', 'head',
  'upperL', 'foreL', 'upperR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'handL', 'handR', 'leverL', 'leverR'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

const COL = {
  red: 0xc61f29, white: 0xe9e7e2, black: 0x161617, graphite: 0x2e3033, silver: 0xc4c7cb, chrome: 0xe0e2e4,
  steel: 0x9a9ca0, chain: 0x3b3c3e, alu: 0xb3b6ba, tread: 0x161616, wall: 0x9c8664, leather: 0x4f3322,
  skin: 0xc4947a, skinDark: 0xb07f66, hair: 0x2f241d, shirt: 0xdcd8cf, trousers: 0x262f40, belt: 0x2b2018,
  shoe: 0xe4e2dc, sole: 0x8d6a48, pack: 0x2c302f, lens: 0x0d0e10, lamp: 0xfff1c8, tail: 0xff2a20,
  plastic: 0x1c1d1f, rotor: 0xa9abae,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));

export function createBikeModel(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group();
  root.name = 'bike-model';
  const pitchG = new THREE.Group();
  const leanG = new THREE.Group();
  root.add(pitchG); pitchG.add(leanG); pitchG.rotation.order = 'YXZ';

  // ------------------------------------------------------------------ key points (model space)
  const RA = V(0, WR, WB), FA = V(0, WR, -WB);
  const BB = V(0, 0.28, 0.12);
  const ST = V(0, 0.78, 0.275);
  const HT_T = V(0, 0.86, -0.365), HT_B = V(0, 0.70, -0.415);
  const AX = new THREE.Vector3().subVectors(HT_T, HT_B).normalize(); // steering axis (up)
  const STEM = HT_T.clone().addScaledVector(AX, 0.1);
  // grips: centre + axis (outward along the swept-back bar end)
  const GRIP = [V(-0.272, 1.005, -0.287), V(0.272, 1.005, -0.287)];
  const GRIP_AX = [V(-1, 0.03, 0.23).normalize(), V(1, 0.03, 0.23).normalize()];
  const SD = -0.045;                         // saddle height for the rider's leg length (2 cm hip-to-pedal reserve)
  const SADDLE = V(0, 0.958 + SD, 0.33);
  const SADDLE_HAND = V(0, 0.977 + SD, 0.251);
  const SADDLE_AX = V(0, 0, 1);
  // the open palm, index and little finger on the flare of the saddle (hand frame while pushing)
  const PALM_POS = V(0.0031, 0.9670 + SD, 0.251);
  const PALM_X = V(0.4611, 0.1046, 0.8812).normalize();
  const PALM_Y = V(-0.8668, 0.2657, 0.422).normalize();
  const HIP = V(0, 1.03, 0.31);
  const L1 = 0.44, L2 = 0.445;               // thigh, shin (knee → ankle)
  const UA = 0.285, FA_LEN = 0.255;          // upper arm, forearm (elbow → wrist)
  const WRIST = 0.075, WRIST_Z = -0.018;     // grip centre → wrist (hand frame +y; the forearm line passes over the grip)
  // brake levers (hydraulic, one- and two-finger blades): pivot beside the clamp, blade in front of the grip, pulled
  // toward it about the pivot axis (n) when braking. lp = clamp on the bar, e = outward along the bar,
  // f = forward-down, perpendicular to the bar.
  const LEVER = [0, 1].map((i) => {
    const e = GRIP_AX[i].clone(), fw = V(0, -0.13, -1);
    const f = fw.addScaledVector(e, -fw.dot(e)).normalize();
    const lp = GRIP[i].clone().addScaledVector(e, -0.085);
    return { e, f, lp, piv: lp.clone().addScaledVector(f, 0.026), n: V().crossVectors(e, f).normalize() };
  });
  const GET_OFF = 0.55, FOOT_DOWN = 0.55, FOOT_UP = 0.36; // s
  const LEVER_PULL = 0.17;                    // rad at full brake (blade end ≈ 13 mm toward the grip)
  const ANKLE_OFF = V(0, 0.085, 0.07);       // pedal spindle → ankle (foot frame)

  // ------------------------------------------------------------------ skeleton + pose
  const bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; leanG.add(b); return b; });
  const m4 = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), steerM = new THREE.Matrix4();
  const torsoM = new THREE.Matrix4(), pelvisM = new THREE.Matrix4(), handMs = [new THREE.Matrix4(), new THREE.Matrix4()];
  const vX = V(), vY = V(), vZ = V(), vT = V();
  const setBone = (i, m) => m.decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
  const ZF = V(0, 0, 1), XF = V(1, 0, 0), Z_AXIS = V(0, 0, 1);
  function aim(out, a, dir, hint = ZF) {
    vY.copy(dir).normalize();
    vX.crossVectors(vY, hint);
    if (vX.lengthSq() < 1e-6) vX.crossVectors(vY, XF);
    vX.normalize();
    vZ.crossVectors(vX, vY);
    return out.makeBasis(vX, vY, vZ).setPosition(a);
  }
  const ikD = V(), ikP = V();
  function ik(a, b, l1, l2, hint, out) {
    ikD.subVectors(b, a);
    let len = ikD.length();
    if (len < 1e-4) { ikD.set(0, -1, 0); len = 1e-4; } else ikD.multiplyScalar(1 / len);
    len = clamp(len, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    ikP.copy(hint).addScaledVector(ikD, -hint.dot(ikD));
    if (ikP.lengthSq() < 1e-8) ikP.set(0, 0, -1);
    ikP.normalize();
    return out.copy(a).addScaledVector(ikD, along).addScaledVector(ikP, h);
  }
  // hand frame: origin = grip centre, X = grip axis (outward for the right hand, inward for the mirrored
  // left one), Y = toward the wrist/forearm (perpendicular to X), Z = X × Y.
  const hY = V(), hX = V(), hZ = V(), barY = V(), armAxis = V(), radial = V(), tangent = V();

  let skinMesh;
  const ARM = [B.upperL, B.foreL, B.handL, B.upperR, B.foreR, B.handR];
  const armQ = { ok: false, lag: false, q: ARM.map(() => new THREE.Quaternion()) };
  const FP_HIDE = [B.head, B.torso]; // keep elbow blends at full scale
  const BAR = 22;         // 1/s
  const LEAN = 0.9;       // of the lean the forces ask for: a rider goes round a bend with the bike a little under them
  const OWN = { lean: 0.32, bar: 0.16, slide: 0.45 }; // through the rider's eyes: share of the lean, and of the slide; rad the bar turns at most (else a hand leaves the picture and the other sleeve comes up into it)
  // hopping: up out of the saddle, the bike drawn up under the rider; knees and elbows take the landing. m, share less through the rider's eyes (the hands stay in the picture), m, rad, 1/s, 1/s, a spring's 1/s and damping, m/s
  const HOP = { up: 0.075, eyes: 0.5, back: 0.03, bend: 0.08, in: 16, out: 8, w: 13, z: 0.6, land: 0.34, most: 2.6 };
  const anim = { bar: 0, barV: 0, effort: 0, brake: 0, pull: 0, foot: 0, footT: 0, push: 0, walk: 0, walkAmp: 0, air: 0, squat: 0, squatV: 0, landings: null, prevSpeed: null, look: 0, fp: false, own: 0, t: 0 };
  const hipJ = [V(), V()], ankle = [V(), V()], knee = V(), pedal = V(), sho = V(), elbow = V(), wrist = V(), gnd = V();
  const hip = V(), pushHip = V(), walkAnk = V(), gC = V(), gA = V();
  const kneeHint = [V(-0.12, 0.25, -1), V(0.12, 0.25, -1)];
  const elbowHint = [V(-0.36, -0.55, 0.68), V(0.36, -0.55, 0.68)];
  const pushElbowHint = [V(0.28, -0.35, 0.85), V(-0.48, -0.6, 0.32)];
  const rotOnly = new THREE.Matrix3();

  // ---- drawn-road contact. Physics rides the heightfield; the road ribbons are draped on it but sit 0.6 cm
  // (asphalt level) to ~3 cm (chords across concave ground, Quai d'Ouchy) above it, which cut a visible chord
  // off both tyres and the planted shoe. Every 2.5 m the road triangles within 4.5 m are copied into a small
  // buffer; each frame the drawn height under each wheel lifts the whole model by the positive gap (≤ 8 cm).
  const RS = { tri: new Float32Array(9 * 4096), n: 0, cx: 1e9, cz: 1e9, layer: null, scan: -1e9, lift: 0, t: 0, gap: [0, 0], dp: 0, p: 0 };
  const rsBox = new THREE.Box3();
  function roadGather(x, z, y) {
    RS.n = 0; RS.cx = x; RS.cz = z;
    const R = 4.5;
    for (const o of RS.layer.children) {
      if (!o.isMesh || o.isInstancedMesh || !o.name.startsWith('roads:tile')) continue;
      const g = o.geometry, P = g.attributes.position;
      if (!P) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      o.updateWorldMatrix(true, false);
      rsBox.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (x < rsBox.min.x - R || x > rsBox.max.x + R || z < rsBox.min.z - R || z > rsBox.max.z + R) continue;
      const e = o.matrixWorld.elements, I = g.index, pa = P.array, st = P.isInterleavedBufferAttribute ? P.data.stride : P.itemSize;
      const off = P.isInterleavedBufferAttribute ? P.offset : 0, nt = (I ? I.count : P.count) / 3;
      for (let t = 0; t < nt && RS.n < 4096; t++) {
        let inX = 0, inZ = 0;
        const base = RS.n * 9;
        for (let v = 0; v < 3; v++) {
          const vi = I ? I.array[t * 3 + v] : t * 3 + v, q = vi * st + off;
          const px = pa[q], py = pa[q + 1], pz = pa[q + 2];
          const wx = e[0] * px + e[4] * py + e[8] * pz + e[12], wy = e[1] * px + e[5] * py + e[9] * pz + e[13], wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
          RS.tri[base + v * 3] = wx; RS.tri[base + v * 3 + 1] = wy; RS.tri[base + v * 3 + 2] = wz;
          inX |= wx < x - R ? 1 : wx > x + R ? 2 : 3; inZ |= wz < z - R ? 1 : wz > z + R ? 2 : 3;
          if (Math.abs(wy - y) > 3) { inX = 0; break; }
        }
        if (inX & 2 && inX & 1 && inZ & 2 && inZ & 1) RS.n++; // the triangle's x and z spans overlap the window
      }
    }
  }
  function roadY(x, z, yRef) { // highest drawn road under (x, z) within [yRef − 5 cm, yRef + 12 cm], NaN if none
    let best = NaN;
    const T = RS.tri;
    for (let i = 0, b = 0; i < RS.n; i++, b += 9) {
      const ax = T[b], az = T[b + 2], bx = T[b + 3] - ax, bz = T[b + 5] - az, cx = T[b + 6] - ax, cz = T[b + 8] - az;
      const d = bx * cz - bz * cx;
      if (Math.abs(d) < 1e-9) continue;
      const px = x - ax, pz = z - az, u = (px * cz - pz * cx) / d, v = (bx * pz - bz * px) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      const y = T[b + 1] + u * (T[b + 4] - T[b + 1]) + v * (T[b + 7] - T[b + 1]);
      if (y > yRef - 0.05 && y < yRef + 0.12 && !(y < best)) best = y;
    }
    return best;
  }
  function roadLift(state, pitch, dt) {
    const x = state.x, z = state.z, y = state.y, h = fin(state.heading);
    if (!Number.isFinite(x + z + y)) { RS.dp = 0; return 0; }
    RS.t += dt;
    if (!RS.layer && RS.t - RS.scan > 2) {
      RS.scan = RS.t;
      let s = root; while (s.parent) s = s.parent;
      RS.layer = s.getObjectByName?.('layer:roads') || null;
      if (RS.layer) RS.cx = 1e9;
    }
    if (!RS.layer) { RS.dp = 0; return 0; }
    if (Math.abs(x - RS.cx) > 2.5 || Math.abs(z - RS.cz) > 2.5) roadGather(x, z, y);
    const sh = Math.sin(h), ch = Math.cos(h), hc = WB * Math.cos(pitch), vs = WB * Math.sin(pitch);
    for (let i = 0; i < 2; i++) { // front (s = +1: forward = (sin h, −cos h)), rear; each wheel onto max(road, ground)
      const s = 1 - 2 * i, cy = y + s * vs, ry = roadY(x + s * hc * sh, z - s * hc * ch, cy);
      RS.gap[i] = ry > cy ? Math.min(ry - cy, 0.08) : 0;
    }
    RS.dp = Math.asin(clamp((RS.gap[0] - RS.gap[1]) / (2 * WB), -0.08, 0.08)); // coarse road ramps: pitch to match
    return 0.5 * (RS.gap[0] + RS.gap[1]);
  }

  // torso cross-section (shirt profile, torso-bone space): y, half-width, half-depth front (−z), back (+z)
  const RIB = [[0.05, 0.165, 0.105, 0.115], [0.1, 0.16, 0.108, 0.106], [0.18, 0.152, 0.11, 0.1], [0.26, 0.162, 0.12, 0.105],
    [0.34, 0.17, 0.125, 0.11], [0.41, 0.178, 0.112, 0.106], [0.44, 0.176, 0.094, 0.092]];
  const invTorso = new THREE.Matrix4(), exC = V(), exR = V(), exT = V(), exP = V(), exQ = V();
  function ribScore(p, mg) { // (x/a)² + (z/b)² against the inflated section; < 1 = inside
    if (p.y < RIB[0][0] || p.y > RIB[RIB.length - 1][0]) return 9;
    let k = 0; while (p.y > RIB[k + 1][0]) k++;
    const A = RIB[k], C = RIB[k + 1], t = (p.y - A[0]) / (C[0] - A[0]);
    const w = A[1] + (C[1] - A[1]) * t + mg, d = (p.z < 0 ? A[2] + (C[2] - A[2]) * t : A[3] + (C[3] - A[3]) * t) + mg;
    return (p.x / w) ** 2 + (p.z / d) ** 2;
  }
  const exM = [0, 0]; // margins (m) for the elbow and the upper-arm midpoint, set per arm in pose()
  function armClear(e) { // elbow and upper-arm midpoint (uses sho; invTorso set per pose)
    return Math.min(ribScore(exQ.copy(e).applyMatrix4(invTorso), exM[0]), ribScore(exQ.copy(e).add(sho).multiplyScalar(0.5).applyMatrix4(invTorso), exM[1]));
  }

  // the real rider (rider/): replaces the parametric body once its file is there
  let screen = null; // the display on the stem
  let riderPose = null, rider = { on: false, frame() {}, step() {} };
  const RT = { pushHip, ground: gnd, hands: handMs };

  function pose(state = {}, dt = 0) {
    dt = clamp(fin(dt), 0, 0.25);
    screen?.update(state, dt);
    const speed = fin(state.speed), slope = clamp(fin(state.slope), -2, 2);
    const grounded = state.grounded !== false;
    const ph = fin(state.pedalPhase), wa = fin(state.wheelAngle);
    const steer = clamp(fin(state.steer), -1, 1);
    const pushing = state.pushing === true;
    const k = (rate) => 1 - Math.exp(-rate * dt);

    anim.push = clamp(anim.push + (pushing ? 1 : -1) * dt / GET_OFF, 0, 1);
    const PU = smooth(anim.push);
    let braking = 0;
    if (typeof state.braking === 'boolean') braking = state.braking && Math.abs(speed) > 0.3 ? 1 : 0;
    else if (anim.prevSpeed !== null && dt > 1e-4 && grounded) {
      const a = (speed - anim.prevSpeed) / dt;
      const natural = -9.81 * slope / Math.sqrt(1 + slope * slope) - 0.1 - 0.0034 * speed * speed;
      if (speed > 0.3 && a < natural - 3 && !state.pedalling) braking = 1;
    }
    if (pushing) braking = 0;
    anim.prevSpeed = speed;
    const stopped = !pushing && Math.abs(speed) < 0.02 && fin(state.stopTimer) > 0.35 && !state.pedalling && grounded;
    const effortT = state.pedalling && !pushing ? clamp(0.35 + slope * 4 + (state.boosting ? 0.35 : 0), 0, 1) : 0;
    anim.effort += (effortT - anim.effort) * k(3);
    anim.brake += (braking - anim.brake) * k(braking ? 10 : 3);
    anim.footT = clamp(anim.footT + (stopped ? dt / FOOT_DOWN : -dt / FOOT_UP), 0, 1);
    anim.foot = smooth(anim.footT);
    // the fingers and the lever, a moment after the body braces: 0.15 s to the blade
    anim.pull += clamp((anim.brake - anim.pull) * k(16), -2.7 * dt, 2.7 * dt);
    // the bar follows the key without a jerk: hands and elbows hang on it
    if (dt > 0) { const n = Math.ceil(dt * 120), h = dt / n; for (let i = 0; i < n; i++) { anim.barV += (BAR * BAR * (steer - anim.bar) - 2 * BAR * anim.barV) * h; anim.bar += anim.barV * h; } }
    anim.look += (steer * 0.35 - anim.look) * k(4);
    anim.walk = (anim.walk + Math.min(Math.abs(speed), 3) * dt * (2 * Math.PI / WALK_STEP)) % (2 * Math.PI * 1000);
    anim.walkAmp += (clamp(Math.abs(speed) / 0.8, 0, 1) - anim.walkAmp) * k(6);
    anim.t += dt;
    const fly = !grounded && !pushing; anim.air += ((fly ? 1 : 0) - anim.air) * k(fly ? HOP.in : HOP.out);
    if (anim.landings !== null && state.landings > anim.landings) anim.squatV += Math.min(HOP.most, HOP.land * fin(state.landV));
    anim.landings = state.landings ?? 0;
    if (dt > 0) { const n = Math.ceil(dt * 120), h = dt / n; for (let i = 0; i < n; i++) { anim.squatV += (-HOP.w * HOP.w * anim.squat - 2 * HOP.z * HOP.w * anim.squatV) * h; anim.squat += anim.squatV * h; } }
    const E = anim.effort, BR = anim.brake, F = anim.foot * (1 - PU), RI = 1 - PU;
    const pitch = clamp(fin(state.pitch), -0.7, 0.7);

    const tilt = 0.16 * F;
    const lift = roadLift(state, pitch, dt), kl = dt > 0 ? 1 - Math.exp(-(lift > RS.lift ? 30 : 12) * dt) : 1;
    RS.lift += (lift - RS.lift) * kl;
    RS.p += (RS.dp - RS.p) * kl;
    pitchG.rotation.x = pitch + RS.p - 0.025 * BR;
    pitchG.position.y = RS.lift;
    // Through the rider's eyes the horizon stays level (camera-rig.js) and the bike tips over under them: a third of it is plenty, else
    // the outer arm comes up into the picture.
    anim.own += ((anim.fp ? 1 : 0) - anim.own) * k(6);
    const tip = clamp(fin(state.lean), -0.7, 0.7) * LEAN * (1 - (1 - OWN.lean) * anim.own) * RI;
    leanG.rotation.z = tilt * RI - tip;

    setBone(B.frame, m4.identity());
    // the back wheel slides: the bike turns about its front wheel, and the rider steers against it
    const slide = clamp(fin(state.slide), -0.8, 0.8) * (1 - (1 - OWN.slide) * anim.own) * RI, F0 = FA.z;
    pitchG.rotation.y = -slide; pitchG.position.x = F0 * Math.sin(slide); pitchG.position.z = F0 * (1 - Math.cos(slide)); // (yaw first: order YXZ)
    const turned = anim.bar * steerMax(speed) - slide, delta = turned + (OWN.bar * Math.tanh(turned / OWN.bar) - turned) * anim.own;
    steerM.makeTranslation(HT_T.x, HT_T.y, HT_T.z)
      .multiply(mA.makeRotationAxis(AX, -delta))
      .multiply(mB.makeTranslation(-HT_T.x, -HT_T.y, -HT_T.z));
    setBone(B.steer, steerM);
    rotOnly.setFromMatrix4(steerM);
    setBone(B.wheelF, m4.copy(steerM).multiply(mA.makeTranslation(FA.x, FA.y, FA.z)).multiply(mB.makeRotationX(-wa)));
    setBone(B.wheelR, m4.makeTranslation(RA.x, RA.y, RA.z).multiply(mB.makeRotationX(-wa)));
    setBone(B.crank, m4.makeTranslation(BB.x, BB.y, BB.z).multiply(mB.makeRotationX(-ph)));

    // pelvis + torso
    const W = anim.walk, WA = anim.walkAmp;
    // braking: weight back (hips + more upright torso); less at full lock, where the far arm runs out of reach
    const lock = clamp(Math.abs(delta) / 0.5, 0, 1), brk = BR * (1 - 0.75 * lock);
    // A small forward reach at lock reduces the far shoulder's reach correction.
    // Limit chest rotation as the bars turn in, while preserving the head look.
    const deepTurn = sstep(0.29, 0.58, Math.abs(delta));
    const chestYaw = (0.65 - 0.4 * deepTurn) * delta;
    const ang = ((58 - 2 * deepTurn - 13 * E + BR + 4 * brk + 6 * F) * RI + 74 * PU) * Math.PI / 180;
    const bob = 0.01 * E * Math.abs(Math.sin(ph)) + Math.max(-0.006, HOP.up * (1 - HOP.eyes * anim.own) * anim.air - anim.squat); // (never into the saddle)
    const back = 0.02 * BR + 0.045 * brk + HOP.back * anim.air;
    hip.set(0, HIP.y + (rider.on ? 0 : SD * (1 - F)) - 0.045 * F + bob, HIP.z + back - 0.1 * F);
    // Settle closer to the saddle after the feet change sides.
    const settle = 0.04 * sstep(0.6, 1, PU);
    // uphill the walker stays upright and the bike tips back: as far behind the bar as on the flat
    pushHip.set(-0.42 + settle, 0.93 + 0.018 * WA * Math.abs(Math.cos(W)), 0.13 + settle + (pitch > 0 ? 0.8 : 0.3) * Math.sin(pitch));
    hip.lerp(pushHip, PU);
    hip.y += 0.1 * Math.sin(Math.PI * PU);
    const upright = -pitch * PU;
    pelvisM.makeTranslation(hip.x, hip.y, hip.z).multiply(mA.makeRotationX(upright - 0.2 * RI))
      .multiply(mB.makeRotationY(-0.2 * PU + 0.1 * WA * PU * Math.sin(W) + 0.05 * E * RI * Math.sin(ph)));
    setBone(B.pelvis, pelvisM);
    torsoM.makeTranslation(hip.x, hip.y, hip.z)
      .multiply(mA.makeRotationX(upright))
      .multiply(mB.makeRotationY(0.05 * E * Math.sin(ph) - 0.5 * PU - chestYaw * RI))
      .multiply(m4.makeRotationZ(0.04 * E * Math.cos(ph) + 0.08 * F));
    torsoM.multiply(m4.makeRotationX(-(Math.PI / 2 - ang)));
    setBone(B.torso, torsoM);
    invTorso.copy(torsoM).invert();
    m4.copy(torsoM).multiply(mA.makeTranslation(0, 0.52, 0))
      .multiply(mB.makeRotationX((Math.PI / 2 - ang) * 0.97 - 0.02));
    m4.multiply(mA.makeRotationY((chestYaw - anim.look) * RI + 0.45 * PU));
    setBone(B.head, m4);

    // legs
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      hipJ[i].set(0.088 * s, -0.01, 0).applyMatrix4(pelvisM);
      pedal.set(0, BB.y + CR * s * Math.cos(ph), BB.z - CR * s * Math.sin(ph));
      const alpha = ph + (s < 0 ? Math.PI : 0);
      let fp = rider.on ? footPitch(alpha) : -0.03 + 0.13 * Math.cos(alpha - 0.5);
      pedal.x = 0.145 * s;
      setBone(i === 0 ? B.pedalL : B.pedalR, m4.makeTranslation(pedal.x - 0.03 * s, pedal.y, pedal.z).multiply(mA.makeRotationX(fp)));
      ankle[i].copy(ANKLE_OFF).applyAxisAngle(XF, fp).add(pedal);
      if (i === 0 && F > 0.001) {
        gnd.set(-0.32, 0, 0.06).applyAxisAngle(Z_AXIS, -leanG.rotation.z);
        gnd.y += 0.075;
        ankle[i].lerp(gnd, F); ankle[i].y += 0.12 * Math.sin(Math.PI * F);
        fp *= 1 - F;
      }
      if (PU > 0.001) {
        const a = W + (s < 0 ? 0 : Math.PI);
        walkAnk.set(pushHip.x + 0.1 * s, 0.075 + 0.08 * WA * Math.max(0, Math.sin(a)), pushHip.z + 0.22 * WA * Math.cos(a));
        ankle[i].lerp(walkAnk, PU);
        fp = fp * RI + PU * (-pitch + 0.25 * WA * Math.sin(a) * (Math.sin(a) > 0 ? 1 : 0.4));
      }
      ik(hipJ[i], ankle[i], L1, L2, kneeHint[i], knee);
      setBone(i === 0 ? B.thighL : B.thighR, aim(m4, hipJ[i], vT.subVectors(knee, hipJ[i])));
      setBone(i === 0 ? B.shinL : B.shinR, aim(m4, knee, vT.subVectors(ankle[i], knee)));
      setBone(i === 0 ? B.footL : B.footR, m4.makeTranslation(ankle[i].x, ankle[i].y, ankle[i].z).multiply(mA.makeRotationX(fp)));
    }
    // hands (rigid on the grips; right hand → saddle while pushing) and arms (IK shoulder → wrist)
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      sho.set(0.18 * s, 0.45, 0.0).applyMatrix4(torsoM);
      gC.copy(GRIP[i]).applyMatrix4(steerM);
      gA.copy(GRIP_AX[i]).applyMatrix3(rotOnly);
      if (i === 1) {
        gC.lerp(riderPose ? PALM_POS : SADDLE_HAND, PU);
        gC.y += 0.105 * Math.sin(Math.PI * PU);
        gA.lerp(riderPose ? PALM_X : SADDLE_AX, PU).normalize();
      }
      vT.copy(elbowHint[i]).lerp(pushElbowHint[i], PU);
      if (i === 1) vT.z += 0.6 * Math.sin(Math.PI * PU);
      // Hold a constant roll relative to the lever. Only the right hand
      // changes its grip frame, to follow the nose of the saddle.
      hX.copy(gA); if (i === 0) hX.negate();
      barY.copy(LEVER[i].f).negate().applyMatrix3(rotOnly)
        .applyAxisAngle(vX.copy(GRIP_AX[i]).applyMatrix3(rotOnly), -0.31 * s);
      if (i === 1) barY.lerp(riderPose ? PALM_Y : vX.set(-0.26, 0.08, 0).normalize().applyAxisAngle(SADDLE_AX, -0.18), PU);
      hY.copy(barY).addScaledVector(hX, -barY.dot(hX)).normalize();
      hZ.crossVectors(hX, hY);
      handMs[i].makeBasis(hX, hY, hZ).setPosition(gC);
      setBone(i === 0 ? B.handL : B.handR, handMs[i]);
      wrist.set(0, WRIST, WRIST_Z).applyMatrix4(handMs[i]);
      const reach = sho.distanceTo(wrist);
      if (reach > UA + FA_LEN - 0.002) sho.lerp(wrist, 1 - (UA + FA_LEN - 0.002) / reach);
      ik(sho, wrist, UA, FA_LEN, vT, elbow);
      // Rotate along the two-bone IK circle toward a straighter wrist.
      // Bound the correction and ease it out as the joint straightens.
      armAxis.subVectors(wrist, sho).normalize();
      radial.subVectors(elbow, sho);
      radial.addScaledVector(armAxis, -radial.dot(armAxis));
      const radius = radial.length();
      if (radius > 1e-5) {
        tangent.crossVectors(armAxis, radial).divideScalar(radius);
        const cap = 0.46 + 0.54 * RI; // riding: up to 57° round the circle (full lock); walking keeps 26°
        const turn = clamp((1.25 + 0.95 * RI) * hY.dot(tangent), -cap, cap) * sstep(0.02, 0.09, radius);
        elbow.addScaledVector(radial, Math.cos(turn) - 1).addScaledVector(tangent, radius * Math.sin(turn));
      }
      // keep the elbow and upper arm outside the rib cage: on the dismount / remount the hand path to the saddle
      // swept the right elbow through the shirt, and at full lock the upper arm sank into the chest. Turn the
      // elbow round the shoulder–wrist axis to the nearest clear angle (right arm, walking and transfers only:
      // riding poses keep their wrist alignment).
      // riding: only a buried elbow (stopped at full lock it sat inside the chest); walking: elbow + upper arm
      exM[0] = 0.02 + 0.02 * PU; exM[1] = 0.035 * PU;
      if (i === 1 && armClear(elbow) < 1) {
        armAxis.subVectors(wrist, sho).normalize();
        exC.copy(sho).addScaledVector(armAxis, exR.subVectors(elbow, sho).dot(armAxis));
        exR.subVectors(elbow, exC); exT.crossVectors(armAxis, exR);
        let bestS = armClear(elbow), bestT = 0;
        search: for (let k = 1; k <= 14; k++) {
          for (let sg = -1; sg <= 1; sg += 2) {
            const th = sg * k * 0.11;
            const sc = armClear(exP.copy(exC).addScaledVector(exR, Math.cos(th)).addScaledVector(exT, Math.sin(th)));
            if (sc > bestS) { bestS = sc; bestT = th; }
            if (sc >= 1) break search;
          }
        }
        const th = bestT;
        elbow.copy(exC).addScaledVector(exR, Math.cos(th)).addScaledVector(exT, Math.sin(th));
      }
      setBone(i === 0 ? B.upperL : B.upperR, aim(m4, sho, vT.subVectors(elbow, sho)));
      setBone(i === 0 ? B.foreL : B.foreR, aim(m4, elbow, vT.subVectors(wrist, elbow), hZ));
    }
    // motion pass: while mounting / dismounting, arm bones turn at most ≈8° per 60 Hz frame (the IK would
    // otherwise snap the elbow / forearm twist across in one frame at full lock on steep stairs)
    const trans = (anim.push > 0.001 && anim.push < 0.999) || armQ.lag;
    armQ.lag = false;
    for (let k = 0; k < ARM.length; k++) {
      const q = bones[ARM[k]].quaternion;
      if (trans && armQ.ok && dt > 0) {
        const step = 0.14 * dt * 60;
        if (armQ.q[k].angleTo(q) > step) armQ.lag = true;
        armQ.q[k].rotateTowards(q, step); q.copy(armQ.q[k]);
      }
      armQ.q[k].copy(q);
    }
    armQ.ok = dt > 0 || armQ.ok;
    // Left index and right index / middle cover the levers and follow the pull.
    const pull = anim.pull * RI;
    for (let i = 0; i < 2; i++) {
      const L = LEVER[i];
      m4.copy(steerM).multiply(mA.makeTranslation(L.piv.x, L.piv.y, L.piv.z))
        .multiply(mB.makeRotationAxis(L.n, -LEVER_PULL * sstep(0.4, 1, pull)))
        .multiply(mA.makeTranslation(-L.piv.x, -L.piv.y, -L.piv.z));
      setBone(i === 0 ? B.leverL : B.leverR, m4);
    }
    rider.step(); // the rider's textures and meshes go up one per frame
    if (riderPose) {
      const lean = (34.5 + 2 * deepTurn + 10.5 * E - BR - 4 * brk - 20 * F) * Math.PI / 180 + HOP.bend * anim.air + 1.1 * Math.max(0, anim.squat);
      Object.assign(RT, { RI, PU, push: anim.push, E, F, lean, tip, chestYaw, look: anim.look, nod: 0.04 * BR + 0.5 * anim.squat, upright, bob, back, pull, ph, W, WA, t: anim.t, pitch, dt });
      gnd.set(-0.32, 0, 0.06).applyAxisAngle(Z_AXIS, -leanG.rotation.z);
      riderPose.update(RT);
      rider.frame(dt);
    }
    if (skinMesh && !rider.on) {
      skinMesh.morphTargetInfluences[0] = sstep(0, 0.45, PU);
      skinMesh.morphTargetInfluences[1] = sstep(0.4, 1, pull) * (1 - skinMesh.morphTargetInfluences[0]);
    }
    if (anim.fp) for (const b of FP_HIDE) bones[b].scale.setScalar(1e-3);
  }

  // rest (bind) pose = riding, right pedal at the top
  pose({}, 0);
  const restM = bones.map((b) => new THREE.Matrix4().compose(b.position, b.quaternion, b.scale));
  anim.prevSpeed = null;

  // ------------------------------------------------------------------ part builders
  // every part ends up in bind space with attributes position, normal, uv, color, rough, skinIndex, skinWeight
  const parts = { paint: [], metal: [], rubber: [], cloth: [], skin: [], glow: [] };
  const UP = V(0, 1, 0);
  const tmpQ = new THREE.Quaternion();
  const col = new THREE.Color();
  const pv = V();

  /** Rigid part built in the local frame of `bone`. opts: { color (hex | fn(localPos)), rough (num | fn), uv: [su, sv] } */
  function add(mat, geo, bone, color, matrix, opts = {}) {
    if (matrix) geo.applyMatrix4(matrix);
    if (!geo.index) geo = indexify(geo);
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 3), r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pv.fromBufferAttribute(geo.attributes.position, i);
      col.setHex(typeof color === 'function' ? color(pv) : color);
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      r[i] = typeof opts.rough === 'function' ? opts.rough(pv) : (opts.rough ?? 1);
    }
    if (opts.colors) c.set(opts.colors);
    if (opts.roughArr) r.set(opts.roughArr);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.setAttribute('rough', new THREE.BufferAttribute(r, 1));
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    else if (opts.uv) { const u = geo.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * opts.uv[0], u.getY(i) * opts.uv[1]); }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const bi = B[bone];
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.applyMatrix4(restM[bi]);  // bone-local → bind space
    parts[mat].push(geo);
    return geo;
  }
  function indexify(g) {
    const n = g.attributes.position.count;
    g.setIndex([...Array(n).keys()]);
    return g;
  }
  function between(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    tmpQ.setFromUnitVectors(UP, d.clone().normalize());
    return new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), tmpQ, V(1, 1, 1));
  }
  function tube(mat, bone, a, b, r, color, segs = 12, r2 = r, opts) {
    return add(mat, new THREE.CylinderGeometry(r2, r, a.distanceTo(b), segs, 1, true), bone, color, between(a, b), opts);
  }
  function curve(mat, bone, pts, r, color, seg = 16, rad = 12, opts) {
    return add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, rad, false), bone, color, null, opts);
  }
  function ball(mat, bone, p, sx, sy, sz, color, w = 16, h = 12, opts) {
    return add(mat, new THREE.SphereGeometry(1, w, h), bone, color, new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(p), opts);
  }
  function rbox(mat, bone, p, sx, sy, sz, color, rot, opts) { // rounded box (capsule-ish)
    const g = new THREE.CapsuleGeometry(0.5, 0.0001, 4, 12);
    const m = new THREE.Matrix4();
    if (rot) m.makeRotationFromEuler(rot);
    m.multiply(new THREE.Matrix4().makeScale(sx, sy, sz)).setPosition(p);
    return add(mat, g, bone, color, m, opts);
  }
  function box(mat, bone, p, sx, sy, sz, color, rot, opts) {
    const m = new THREE.Matrix4();
    if (rot) m.makeRotationFromEuler(rot);
    m.setPosition(p);
    return add(mat, new THREE.BoxGeometry(sx, sy, sz), bone, color, m, opts);
  }
  class Arc extends THREE.Curve {
    constructor(c, R, a0, a1, x = 0) { super(); this.c = c; this.R = R; this.a0 = a0; this.a1 = a1; this.x = x; }
    getPoint(t, out = new THREE.Vector3()) {
      const a = this.a0 + (this.a1 - this.a0) * t;
      return out.set(this.c.x + this.x, this.c.y + this.R * Math.sin(a), this.c.z - this.R * Math.cos(a));
    }
  }
  /** Tube whose skin weights blend between two bones along its length (cables, the neck). wFn(t) → weight of boneB. */
  function blendTube(mat, boneA, boneB, pts, r, color, wFn, seg = 24, rad = 6, opts) {
    // points are given in bind (model) space
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), seg, r, rad, false);
    finishBind(mat, g, (i) => { const t = Math.floor(i / (rad + 1)) / seg; return [[B[boneA], 1 - wFn(t)], [B[boneB], wFn(t)]]; }, color, opts);
  }
  /** Geometry already in bind space; weights(i, pos) → [[bone, w], ...] */
  function finishBind(mat, geo, weights, color, opts = {}) {
    if (!geo.index) geo = indexify(geo);
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 3), r = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pv.fromBufferAttribute(geo.attributes.position, i);
      col.setHex(typeof color === 'function' ? color(pv, i) : color);
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
      r[i] = typeof opts.rough === 'function' ? opts.rough(pv, i) : (opts.rough ?? 1);
      const w = weights(i, pv);
      let tot = 0;
      for (let k = 0; k < Math.min(4, w.length); k++) { si[i * 4 + k] = w[k][0]; sw[i * 4 + k] = Math.max(0, w[k][1]); tot += Math.max(0, w[k][1]); }
      for (let k = 0; k < 4; k++) sw[i * 4 + k] /= tot || 1;
      if (!tot) sw[i * 4] = 1;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    geo.setAttribute('rough', new THREE.BufferAttribute(r, 1));
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    parts[mat].push(geo);
    return geo;
  }

  /**
   * Ring mesh: a closed surface swept through rings. Each ring: { m: Matrix4 (bind-space frame, ring lies
   * in its local XZ plane), shape(a) → [x, z] (local), w: [[bone, weight]...], v: metres along, c: colour
   * (hex | fn(a)), r: roughness }. End rings collapse to their centre (caps). Smooth normals, metric UVs.
   */
  function ringMesh(mat, rings, radial = 20, opts = {}) {
    const nr = rings.length, nv = nr * (radial + 1);
    const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const ringW = [], ringC = [], ringR = [];
    const p = V();
    for (let i = 0; i < nr; i++) {
      const R = rings[i];
      let per = 0, prev = null;
      for (let j = 0; j <= radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const [x, z] = R.shape(a);
        p.set(x, 0, z).applyMatrix4(R.m);
        pos.set([p.x, p.y, p.z], (i * (radial + 1) + j) * 3);
        if (prev) per += Math.hypot(x - prev[0], z - prev[1]);
        prev = [x, z];
        uv[(i * (radial + 1) + j) * 2] = per / (opts.uvScale || 0.1);
        uv[(i * (radial + 1) + j) * 2 + 1] = (R.v ?? i * 0.02) / (opts.uvScale || 0.1);
      }
      ringW.push(R.w); ringC.push(R.c); ringR.push(R.r ?? 1);
    }
    const idx = [];
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (opts.flip) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
    g.computeVertexNormals();
    // weld the u-seam normals
    const nrm = g.attributes.normal;
    for (let i = 0; i < nr; i++) {
      const a = i * (radial + 1), b = a + radial;
      const x = nrm.getX(a) + nrm.getX(b), y = nrm.getY(a) + nrm.getY(b), z = nrm.getZ(a) + nrm.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      nrm.setXYZ(a, x / l, y / l, z / l); nrm.setXYZ(b, x / l, y / l, z / l);
    }
    return finishBind(mat, g, (i) => ringW[Math.floor(i / (radial + 1))],
      (pp, i) => { const c = ringC[Math.floor(i / (radial + 1))]; return typeof c === 'function' ? c((i % (radial + 1)) / radial * Math.PI * 2) : c; },
      { rough: (pp, i) => ringR[Math.floor(i / (radial + 1))] });
  }
  const frameAt = (bone, x, y, z, rot) => {
    const m = restM[B[bone]].clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    if (rot) m.multiply(rot);
    return m;
  };
  const slerpFrame = (m1, m2, t) => {
    const p1 = V(), p2 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = V();
    m1.decompose(p1, q1, s); m2.decompose(p2, q2, s);
    return new THREE.Matrix4().compose(p1.lerp(p2, t), q1.slerp(q2, t), V(1, 1, 1));
  };
  const ellipse = (rx, rz, n = 2) => (a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [rx * Math.sign(c) * Math.abs(c) ** (2 / n), rz * Math.sign(s) * Math.abs(s) ** (2 / n)];
  };

  // ================================================================== BIKE
  const P = 'paint', MT = 'metal', RB = 'rubber';
  const gloss = { rough: 1 };
  // ---- head tube + headset
  tube(P, 'frame', HT_B.clone().addScaledVector(AX, -0.02), HT_T.clone().addScaledVector(AX, 0.01), 0.026, COL.red, 24, 0.024);
  tube(MT, 'frame', HT_T.clone().addScaledVector(AX, 0.008), HT_T.clone().addScaledVector(AX, 0.03), 0.028, COL.graphite, 24, 0.028, { rough: 0.5 });
  tube(MT, 'frame', HT_B.clone().addScaledVector(AX, -0.04), HT_B.clone().addScaledVector(AX, -0.018), 0.029, COL.graphite, 24, 0.029, { rough: 0.5 });
  { // Swiss cross badge on the head tube
    const n = V(0, AX.z, -AX.y);
    const c = HT_B.clone().lerp(HT_T, 0.55).addScaledVector(n, 0.025);
    const e = new THREE.Euler(Math.atan2(AX.z, AX.y), 0, 0);
    box(P, 'frame', c, 0.03, 0.03, 0.004, COL.white, e);
    box(P, 'frame', c.clone().addScaledVector(n, 0.0015), 0.006, 0.02, 0.004, COL.red, e);
    box(P, 'frame', c.clone().addScaledVector(n, 0.0015), 0.02, 0.006, 0.004, COL.red, e);
  }
  // ---- down tube (oversized, integrated battery underneath) + low step-through top tube
  const downPts = [V(0, 0.735, -0.405), V(0, 0.56, -0.28), V(0, 0.39, -0.07), V(0, 0.3, 0.09)];
  {
    const crv = new THREE.CatmullRomCurve3(downPts, false, 'centripetal');
    const rings = [];
    const NR = 28;
    for (let i = 0; i <= NR; i++) {
      const t = i / NR, c = crv.getPointAt(t), tg = crv.getTangentAt(t);
      const q = new THREE.Quaternion().setFromUnitVectors(UP, tg);
      const m = new THREE.Matrix4().compose(c, q, V(1, 1, 1));
      const w = 0.025 + 0.004 * Math.sin(Math.PI * t), d = 0.031 + 0.012 * Math.sin(Math.PI * clamp((t - 0.1) / 0.8, 0, 1));
      const end = i === 0 || i === NR ? 0.92 : 1;
      rings.push({ m, shape: ellipse(w * end, d * end, 2.6), w: [[B.frame, 1]], v: t * 0.6, c: (a) => (Math.sin(a) > 0.55 && t > 0.15 && t < 0.85 ? COL.graphite : (t > 0.62 && t < 0.7 ? COL.white : COL.red)), r: 1 });
    }
    ringMesh(P, rings, 24);
  }
  curve(P, 'frame', [V(0, 0.835, -0.375), V(0, 0.71, -0.22), V(0, 0.565, 0.02), V(0, 0.505, 0.19)], 0.017, COL.red, 24, 14);
  // ---- motor (mid-drive) under the bottom bracket
  {
    const g = new THREE.SphereGeometry(1, 24, 16);
    add(P, g, 'frame', COL.graphite, new THREE.Matrix4().makeScale(0.07, 0.075, 0.095).setPosition(0, 0.25, 0.085), { rough: 1.6 });
    add(MT, new THREE.CylinderGeometry(0.045, 0.045, 0.16, 24).rotateZ(Math.PI / 2), 'frame', COL.alu, new THREE.Matrix4().makeTranslation(BB.x, BB.y, BB.z), { rough: 1.4 });
  }
  // ---- seat tube, seat clamp, stays
  tube(P, 'frame', BB, ST, 0.0175, COL.red, 20);
  tube(P, 'frame', BB.clone().lerp(ST, 0.66), BB.clone().lerp(ST, 0.72), 0.0182, COL.white, 20);
  tube(MT, 'frame', ST.clone().lerp(BB, 0.0), ST.clone().lerp(BB, -0.045), 0.02, COL.graphite, 20, 0.02, { rough: 0.6 });
  for (const s of [-1, 1]) {
    curve(P, 'frame', [V(0.028 * s, BB.y + 0.005, BB.z + 0.03), V(0.05 * s, 0.3, 0.3), V(0.062 * s, RA.y - 0.005, RA.z - 0.03)], 0.011, COL.red, 16, 10);
    curve(P, 'frame', [V(0.02 * s, ST.y - 0.04, ST.z - 0.004), V(0.045 * s, 0.6, 0.41), V(0.062 * s, RA.y + 0.03, RA.z - 0.02)], 0.0085, COL.red, 16, 10);
    box(P, 'frame', V(0.064 * s, RA.y + 0.004, RA.z), 0.006, 0.055, 0.045, COL.red);
    box(MT, 'frame', V(0.07 * s, RA.y, RA.z), 0.004, 0.018, 0.018, COL.steel); // axle nut
  }
  // ---- seat post + saddle (sprung leather city saddle)
  tube(MT, 'frame', ST, V(0, 0.925 + SD, 0.32), 0.0135, COL.chrome, 16, 0.0135, { rough: 0.35 });
  {
    const g = new THREE.SphereGeometry(1, 32, 16);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), y = pos.getY(i);
      const w = 0.28 + 0.72 * clamp((z + 0.3) / 1.1, 0, 1) ** 0.75;
      pos.setX(i, pos.getX(i) * w);
      pos.setY(i, y < 0 ? y * 0.35 : y * (1 - 0.25 * Math.max(0, -z)));
      if (z > 0.5) pos.setY(i, pos.getY(i) - 0.15 * (z - 0.5) * (y > 0 ? 0 : 1));
    }
    g.computeVertexNormals();
    add(RB, g, 'frame', (p) => (p.y < SADDLE.y - 0.008 ? COL.plastic : COL.leather), new THREE.Matrix4().makeScale(0.1, 0.045, 0.14).setPosition(SADDLE), { rough: 0.55, uv: [3, 3] });
    // rails from the nose through the post clamp to the coil springs, which stand on the rails and carry the
    // saddle's rear plate (spring tops touch the underside at y ≈ 0.945)
    box(MT, 'frame', V(0, 0.929 + SD, 0.32), 0.085, 0.012, 0.03, COL.steel, null, { rough: 1.2 });
    for (const s of [-1, 1]) {
      curve(MT, 'frame', [V(0.02 * s, 0.948 + SD, 0.2), V(0.034 * s, 0.934 + SD, 0.27), V(0.04 * s, 0.926 + SD, 0.33), V(0.046 * s, 0.91 + SD, 0.41), V(0.047 * s, 0.902 + SD, 0.43)], 0.0045, COL.steel, 16, 6);
      const coil = [];
      for (let k = 0; k <= 44; k++) { const t = k / 44, a = t * Math.PI * 2 * 5.5; coil.push(V(0.047 * s + 0.0115 * Math.cos(a), 0.905 + SD + 0.039 * t, 0.43 + 0.0115 * Math.sin(a))); }
      curve(MT, 'frame', coil, 0.0026, COL.chrome, 44, 5, { rough: 0.3 });
      rbox(MT, 'frame', V(0.047 * s, 0.946 + SD, 0.43), 0.032, 0.005, 0.032, COL.black, null, { rough: 1.5 }); // spring cup under the saddle
      rbox(MT, 'frame', V(0.047 * s, 0.903 + SD, 0.43), 0.03, 0.006, 0.03, COL.steel, null, { rough: 1.2 }); // spring seat on the rail end
    }
    // the rail ends are joined under both coils (the "U" of a sprung saddle frame), so the springs read as
    // standing on the frame that the post clamp holds
    tube(MT, 'frame', V(-0.047, 0.901 + SD, 0.43), V(0.047, 0.901 + SD, 0.43), 0.0045, COL.steel, 10);
  }
  // ---- rear rack (black aluminium) + rear light + reflector
  for (const s of [-1, 1]) {
    tube(P, 'frame', V(0.075 * s, 0.735, 0.33), V(0.075 * s, 0.735, 0.8), 0.0065, COL.black, 10);
    tube(P, 'frame', V(0.075 * s, 0.735, 0.74), V(0.068 * s, RA.y + 0.025, RA.z + 0.015), 0.006, COL.black, 10);
    tube(P, 'frame', V(0.075 * s, 0.735, 0.5), V(0.066 * s, RA.y + 0.02, RA.z - 0.01), 0.005, COL.black, 10);
    tube(P, 'frame', V(0.075 * s, 0.735, 0.36), V(0.025 * s, ST.y - 0.025, ST.z + 0.012), 0.005, COL.black, 10);
  }
  for (const z of [0.4, 0.5, 0.6, 0.7]) tube(P, 'frame', V(-0.075, 0.737, z), V(0.075, 0.737, z), 0.004, COL.black, 8);
  curve(P, 'frame', [V(-0.075, 0.735, 0.8), V(-0.06, 0.735, 0.815), V(0.06, 0.735, 0.815), V(0.075, 0.735, 0.8)], 0.0065, COL.black, 10, 8);
  rbox(P, 'frame', V(0, 0.71, 0.815), 0.085, 0.036, 0.03, COL.black);
  box('glow', 'frame', V(0, 0.71, 0.8305), 0.07, 0.022, 0.002, COL.tail);
  // ---- fenders (painted white, with stays)
  {
    const fender = (bone, c, a0, a1) => {
      const crv = new Arc(c, WR + 0.032, a0, a1);
      const rings = [];
      const NR = 30;
      for (let i = 0; i <= NR; i++) {
        const t = i / NR, p = crv.getPoint(t), p2 = crv.getPoint(Math.min(1, t + 0.01)), p1 = crv.getPoint(Math.max(0, t - 0.01));
        const tg = p2.clone().sub(p1).normalize();
        const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(UP, tg), V(1, 1, 1));
        // C-shaped profile: wide shallow arc, open towards the wheel
        rings.push({ m, shape: (a) => [0.032 * Math.cos(a), 0.012 * Math.sin(a) + 0.004 * Math.cos(2 * a)], w: [[B[bone], 1]], v: t, c: COL.white, r: 1 });
      }
      // the ring local z axis must point radially: build in a frame where local z = radial outward
      ringMesh(P, rings.map((R, i) => {
        const t = i / NR, p = crv.getPoint(t);
        const rad = p.clone().sub(V(c.x, c.y, c.z)).normalize();
        const tg = V(); R.m.extractBasis(V(), tg, V());
        const x = V().crossVectors(tg, rad).normalize();
        const z = V().crossVectors(x, tg);
        return { ...R, m: new THREE.Matrix4().makeBasis(x, tg, z).setPosition(p) };
      }), 16);
    };
    // rear (from in front of the seat tube over the top to behind), front (behind the fork to the front)
    fender('frame', RA, 0.8, 3.5);
    fender('steer', FA, 0.25, 2.6);
    for (const s of [-1, 1]) {
      tube(MT, 'frame', V(0.062 * s, RA.y, RA.z + 0.01), V(0.035 * s, RA.y + 0.25, RA.z + 0.26), 0.0025, COL.steel, 6);
      tube(MT, 'steer', V(0.054 * s, FA.y, FA.z), V(0.035 * s, FA.y + 0.12, FA.z - 0.36), 0.0025, COL.steel, 6);
    }
  }
  // ---- chain guard (white, right side)
  {
    const sh = new THREE.Shape();
    sh.moveTo(0.0, 0.3);
    sh.quadraticCurveTo(-0.005, 0.4, 0.12, 0.405);
    sh.lineTo(0.555, 0.41);
    sh.quadraticCurveTo(0.6, 0.408, 0.6, 0.385);
    sh.lineTo(0.585, 0.37);
    sh.lineTo(0.235, 0.35);
    sh.quadraticCurveTo(0.2, 0.31, 0.13, 0.33);
    sh.quadraticCurveTo(0.05, 0.33, 0.035, 0.295);
    sh.lineTo(0.0, 0.3);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 10 });
    g.rotateY(-Math.PI / 2);
    g.translate(0.096, 0, 0);
    add(P, g, 'frame', COL.white);
  }
  // ---- kickstand (folded)
  curve(MT, 'frame', [V(-0.05, 0.3, 0.2), V(-0.06, 0.22, 0.38), V(-0.065, 0.2, 0.47)], 0.008, COL.alu, 10, 8, { rough: 1.3 });
  // ---- e-bike display + cables
  // ---- drivetrain: chainring (teeth), rear sprocket, chain links (static), crank arms, pedals
  {
    const N = 38, R = 0.098;
    const sh = new THREE.Shape();
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 0.5) / N) * Math.PI * 2;
      const pt = (a, r) => [r * Math.cos(a), r * Math.sin(a)];
      const p0 = pt(a0 - 0.02, R - 0.004), p1 = pt(a0 + 0.035, R + 0.004), p2 = pt(a1 - 0.035, R + 0.004), p3 = pt(a1 + 0.02, R - 0.004);
      if (i === 0) sh.moveTo(...p0); else sh.lineTo(...p0);
      sh.lineTo(...p1); sh.lineTo(...p2); sh.lineTo(...p3);
    }
    const hole = new THREE.Path();
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = 0.06;
      if (i === 0) hole.moveTo(r * Math.cos(a), r * Math.sin(a)); else hole.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: false, curveSegments: 2 });
    g.rotateY(Math.PI / 2).translate(0.07, 0, 0);
    add(MT, g, 'crank', COL.steel, null, { rough: 1.2 });
    for (let i = 0; i < 5; i++) { // spider arms
      const a = (i / 5) * Math.PI * 2;
      tube(MT, 'crank', V(0.071, 0.015 * Math.sin(a), 0.015 * Math.cos(a)), V(0.071, 0.063 * Math.sin(a), 0.063 * Math.cos(a)), 0.006, COL.alu, 6);
    }
    add(MT, new THREE.CylinderGeometry(0.034, 0.034, 0.01, 18).rotateZ(Math.PI / 2), 'frame', COL.steel, new THREE.Matrix4().makeTranslation(0.072, RA.y, RA.z), { rough: 1.2 });
    add(MT, new THREE.CylinderGeometry(0.04, 0.04, 0.07, 24).rotateZ(Math.PI / 2), 'frame', COL.alu, new THREE.Matrix4().makeTranslation(0.02, RA.y, RA.z), { rough: 1.2 }); // gear hub shell (static part)
    // chain path: top run, wrap around the sprocket, bottom run, wrap around the ring
    const path = new THREE.CurvePath();
    const rr = 0.034;
    const top0 = V(0.072, BB.y + R, BB.z), top1 = V(0.072, RA.y + rr, RA.z);
    const bot1 = V(0.072, RA.y - rr, RA.z), bot0 = V(0.072, BB.y - R, BB.z);
    path.add(new THREE.LineCurve3(top0, top1));
    path.add(new Arc(V(0, RA.y, RA.z), rr, Math.PI / 2, Math.PI * 1.5, 0.072));
    path.add(new THREE.LineCurve3(bot1, bot0));
    path.add(new Arc(V(0, BB.y, BB.z), R, -Math.PI / 2, Math.PI / 2, 0.072));
    const L = path.getLength(), n = Math.floor(L / 0.0127);
    for (let i = 0; i < n; i++) {
      const t = i / n, p = path.getPointAt(t), tg = path.getTangentAt(t);
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), tg), V(1, 1, 1));
      add(MT, new THREE.BoxGeometry(i % 2 ? 0.0085 : 0.006, 0.0065, 0.0128), 'frame', COL.chain, m, { rough: 1.8 });
    }
  }
  for (const s of [-1, 1]) {
    // crank arm: tapered, rounded
    const a = V(0.086 * s, 0, 0), b = V(0.098 * s, CR * s, 0);
    add(MT, new THREE.CapsuleGeometry(0.011, CR, 4, 12).scale(0.7, 1, 1.25), 'crank', COL.alu, between(a, b), { rough: 1.1 });
    add(MT, new THREE.CylinderGeometry(0.007, 0.007, 0.06, 10).rotateZ(Math.PI / 2), 'crank', COL.steel, new THREE.Matrix4().makeTranslation(0.125 * s, CR * s, 0));
    const pb = s < 0 ? 'pedalL' : 'pedalR';
    rbox(RB, pb, V(0.03 * s, 0, 0), 0.1, 0.02, 0.085, COL.plastic, null, { rough: 0.9 });
    for (const dx of [-0.035, 0.035]) for (const dz of [-0.03, 0.03]) box(MT, pb, V(0.03 * s + dx, 0.011, dz), 0.004, 0.006, 0.004, COL.steel);
    box('glow', pb, V(0.03 * s, 0, 0.044), 0.06, 0.01, 0.002, 0xc08a2a);
  }

  // ---- steering assembly: fork, stem, bar, grips, levers, bell, display, lamp, disc caliper
  for (const s of [-1, 1]) {
    const pts = [V(0.042 * s, 0.67, -0.428), V(0.046 * s, 0.53, -0.47), V(0.05 * s, 0.41, -0.518), V(0.052 * s, 0.352, -0.55)];
    const crv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const rings = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, c = crv.getPointAt(t), tg = crv.getTangentAt(t);
      const m = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(UP, tg), V(1, 1, 1));
      const r = lerp(0.016, 0.009, t) * (i === 16 ? 0.7 : 1);
      rings.push({ m, shape: ellipse(r * 0.8, r * 1.2, 2), w: [[B.steer, 1]], v: t * 0.35, c: COL.red, r: 1 });
    }
    ringMesh(P, rings, 14);
    box(P, 'steer', V(0.054 * s, FA.y + 0.005, FA.z), 0.006, 0.045, 0.035, COL.red);
  }
  rbox(P, 'steer', HT_B.clone().addScaledVector(AX, -0.055), 0.115, 0.04, 0.06, COL.red, new THREE.Euler(Math.atan2(AX.z, AX.y), 0, 0));
  tube(MT, 'steer', HT_T, STEM, 0.0145, COL.black, 16, 0.0145, { rough: 2 });
  curve(MT, 'steer', [STEM, V(0, 0.975, -0.36), V(0, 0.99, -0.385)], 0.0155, COL.black, 10, 14, { rough: 2 });
  rbox(MT, 'steer', V(0, 0.99, -0.387), 0.05, 0.036, 0.036, COL.black, null, { rough: 2 });
  const onBar = (i, t) => GRIP[i].clone().addScaledVector(GRIP_AX[i], t);
  curve(MT, 'steer', [onBar(0, 0.045), GRIP[0], onBar(0, -0.085), V(-0.08, 0.993, -0.383), V(0, 0.99, -0.388),
    V(0.08, 0.993, -0.383), onBar(1, -0.085), GRIP[1], onBar(1, 0.045)], 0.0111, COL.chrome, 48, 12, { rough: 0.25 });
  for (const [i, s] of [[0, -1], [1, 1]]) {
    // Straight leather sleeve, dark lock ring and a flat bar-end plug outside the pinky.
    tube(RB, 'steer', onBar(i, -0.060), onBar(i, 0.060), 0.0165, COL.leather, 24, 0.0165, { rough: 1.18, uv: [2, 4] });
    for (const t of [-0.062, 0.062]) {
      add(RB, new THREE.CylinderGeometry(0.0168, 0.0168, 0.004, 24), 'steer', COL.graphite,
        between(onBar(i, t - 0.002), onBar(i, t + 0.002)), { rough: 1.2 });
    }
    add(RB, new THREE.CylinderGeometry(0.014, 0.0155, 0.002, 24), 'steer', COL.black,
      between(onBar(i, 0.064), onBar(i, 0.066)), { rough: 1.2 });
    // hydraulic brake: clamp + reservoir on the bar, pivot boss, blade on its own bone
    const { e, f, lp, piv, n } = LEVER[i];
    const lb = i ? 'leverR' : 'leverL';
    rbox(MT, 'steer', lp.clone().add(V(0, 0.012, 0)).addScaledVector(e, -0.004), 0.03, 0.032, 0.042, COL.black, null, { rough: 1.6 });
    add(MT, new THREE.CylinderGeometry(0.0085, 0.0085, 0.017, 14), 'steer', COL.black,
      new THREE.Matrix4().compose(piv, new THREE.Quaternion().setFromUnitVectors(UP, n), V(1, 1, 1)), { rough: 1.6 });
    tube(MT, 'steer', lp, piv, 0.007, COL.black, 10, 0.007, { rough: 1.6 });
    // End the left blade just past the index pad, clear of the curled middle finger at full pull.
    const bl = LEVER[i].curve = new THREE.CatmullRomCurve3([piv.clone().addScaledVector(e, 0.004), piv.clone().addScaledVector(f, 0.014).addScaledVector(e, 0.016),
      lp.clone().addScaledVector(f, 0.05).addScaledVector(e, 0.034), lp.clone().addScaledVector(f, 0.05).addScaledVector(e, i ? 0.068 : 0.056),
      lp.clone().addScaledVector(f, i ? 0.046 : 0.049).addScaledVector(e, i ? 0.081 : 0.061)], false, 'centripetal');
    const blade = [];
    for (let k = 0; k <= 22; k++) {
      const t = k / 22, c = bl.getPointAt(t), tg = bl.getTangentAt(t);
      const z = V().crossVectors(n, tg).normalize(), x = V().crossVectors(tg, z);
      const end = k === 22 ? 0.35 : k === 21 ? 0.85 : 1;
      blade.push({ m: new THREE.Matrix4().makeBasis(x, tg, z).setPosition(c), shape: ellipse(0.0052 * end * (1 - 0.15 * t), 0.0027 * end, 2.6),
        w: [[B[lb], 1]], v: t * 0.1, c: COL.alu, r: 1.1 });
    }
    ringMesh(MT, blade, 10);
  }
  // Clamps join the bell and display to the swept centre of the bar.
  tube(RB, 'steer', V(-0.164, 1.0, -0.327), V(-0.17, 1.016, -0.355), 0.008, COL.graphite, 10);
  ball(MT, 'steer', V(-0.17, 1.018, -0.355), 0.024, 0.014, 0.024, COL.chrome, 16, 8, { rough: 0.25 }); // bell
  { // display (display.js): a black case on an arm from the clamp, its glass to the rider, a button on each side
    const { w, h, tilt, glass } = DISPLAY, c = STEM.clone().add(V(0, 0.06, 0.03)), n = V(0, Math.cos(tilt), Math.sin(tilt)), face = new THREE.Euler(tilt - Math.PI / 2, 0, 0), e = 0.0015;
    const on = (k) => new THREE.Matrix4().makeRotationFromEuler(face).setPosition(c.clone().addScaledVector(n, k));
    tube(RB, 'steer', V(0, 1.0, -0.385), c.clone().addScaledVector(n, -h), 0.009, COL.graphite, 10);
    add(RB, new THREE.ExtrudeGeometry(caseShape(THREE), { depth: h - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2 }), 'steer', COL.plastic, on(e - h), { rough: 0.55 });
    box(RB, 'steer', c.clone().addScaledVector(n, -h + 0.001), w - 0.004, 0.002, 0.05, COL.black, new THREE.Euler(tilt, 0, 0)); // its back
    for (const s of [-1, 1]) add(RB, new THREE.CylinderGeometry(0.0028, 0.0028, 0.005, 12).rotateZ(Math.PI / 2), 'steer', COL.graphite, on(-h / 2).multiply(new THREE.Matrix4().makeTranslation(s * (w / 2 + 0.001), 0.008, 0)), { rough: 0.5 });
    screen = createDisplay(THREE); screen.mesh.position.copy(c).addScaledVector(n, -glass.deep); screen.mesh.rotation.copy(face); bones[B.steer].add(screen.mesh);
  }
  {
    const c = V(0, 0.79, -0.475);
    tube(P, 'steer', HT_B.clone().lerp(HT_T, 0.4), c.clone().add(V(0, 0, 0.03)), 0.006, COL.black, 8);
    add(P, new THREE.CylinderGeometry(0.036, 0.028, 0.075, 24).rotateX(Math.PI / 2), 'steer', COL.black, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
    add(MT, new THREE.TorusGeometry(0.033, 0.004, 6, 24), 'steer', COL.chrome, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z - 0.037), { rough: 0.25 });
    add('glow', new THREE.CircleGeometry(0.031, 24).rotateY(Math.PI), 'steer', COL.lamp, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z - 0.0385));
  }
  // disc brakes: rotors on the hubs (wheel bones) + calipers (fork / frame)
  for (const bone of ['wheelF', 'wheelR']) {
    const ring = new THREE.RingGeometry(0.055, 0.08, 40, 1).rotateY(Math.PI / 2);
    add(MT, ring, bone, COL.rotor, new THREE.Matrix4().makeTranslation(-0.05, 0, 0), { rough: 1.2 });
    add(MT, new THREE.RingGeometry(0.055, 0.08, 40, 1).rotateY(-Math.PI / 2), bone, COL.rotor, new THREE.Matrix4().makeTranslation(-0.051, 0, 0), { rough: 1.2 });
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; tube(MT, bone, V(-0.05, 0.02 * Math.sin(a), 0.02 * Math.cos(a)), V(-0.05, 0.057 * Math.sin(a + 0.3), 0.057 * Math.cos(a + 0.3)), 0.004, COL.rotor, 4); }
  }
  rbox(MT, 'steer', V(-0.06, FA.y + 0.06, FA.z + 0.055), 0.03, 0.06, 0.05, COL.black, null, { rough: 1.8 });
  rbox(MT, 'frame', V(-0.06, RA.y + 0.06, RA.z - 0.055), 0.03, 0.06, 0.05, COL.black, null, { rough: 1.8 });
  // cables: from the levers / display, loop in front of the head tube, along the down tube (steer → frame blend)
  {
    const toBind = (p) => p; // steer rest = identity at rest (steer 0)
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const lp = GRIP[i].clone().addScaledVector(GRIP_AX[i], -0.085);
      const pts = [lp.clone().add(V(-0.01 * s, 0.005, -0.01)), V(0.12 * s, 0.97, -0.43), V(0.03 * s, 0.86, -0.47), V(0.024 * s, 0.7, -0.45),
        V(0.03 * s, 0.6, -0.33), V(0.035 * s, 0.46, -0.16), V(0.04 * s, 0.33, 0.04)];
      blendTube(RB, 'steer', 'frame', pts.map(toBind), 0.0028, COL.black, (t) => sstep(0.35, 0.55, t), 40, 5, { rough: 0.5 });
    }
    // brake hose down the left fork leg
    curve(RB, 'steer', [V(-0.045, 0.67, -0.44), V(-0.055, 0.55, -0.48), V(-0.06, FA.y + 0.09, FA.z + 0.05)], 0.0028, COL.black, 12, 5, { rough: 0.5 });
  }

  // ---- wheels (local origin = axle): tyres with tan walls and tread, double-wall rims, 36 spokes, hubs
  for (const bone of ['wheelF', 'wheelR']) {
    const R0 = WR - 0.021, tr = 0.021;
    const rings = [];
    const NT = 60;
    for (let i = 0; i <= NT; i++) {
      const a = (i / NT) * Math.PI * 2;
      const c = V(0, R0 * Math.cos(a), R0 * Math.sin(a));
      const rad = V(0, Math.cos(a), Math.sin(a));
      const tg = V(0, -Math.sin(a), Math.cos(a));
      // ring local: x = axle (lateral), z = radial outward, y = tangent
      const m = restM[B[bone]].clone().multiply(new THREE.Matrix4().makeBasis(V(1, 0, 0), tg, rad).setPosition(c));
      const knob = 1 + 0.06 * Math.max(0, Math.sin(i * 1.7) * Math.sin(i * 0.9));
      rings.push({
        m, w: [[B[bone], 1]], v: (i / NT) * 2.2, r: 1,
        shape: (t) => { const ct = Math.cos(t), st = Math.sin(t); const tread = st > 0.55 ? knob : 1; return [tr * 0.92 * ct, tr * st * (st > 0 ? tread : 1)]; },
        c: (t) => { const st = Math.sin(t); return st > 0.5 ? COL.tread : st > -0.75 ? COL.wall : COL.black; },
      });
    }
    ringMesh(RB, rings, 10, { uvScale: 0.03 });
    // rim: box-section, braking flank
    add(MT, new THREE.TorusGeometry(WR - 0.045, 0.01, 6, 48).rotateY(Math.PI / 2).scale(1.9, 1, 1), bone, COL.alu, null, { rough: 1.3 });
    add(MT, new THREE.CylinderGeometry(0.02, 0.02, 0.11, 16, 1, true).rotateZ(Math.PI / 2), bone, COL.alu, null, { rough: 1.1 });
    for (const s of [-1, 1]) add(MT, new THREE.CylinderGeometry(0.031, 0.031, 0.005, 20).rotateZ(Math.PI / 2), bone, COL.alu, new THREE.Matrix4().makeTranslation(0.034 * s, 0, 0), { rough: 1.1 });
    if (bone === 'wheelR') add(MT, new THREE.CylinderGeometry(0.042, 0.042, 0.06, 24).rotateZ(Math.PI / 2), bone, COL.alu, null, { rough: 1.2 }); // internal gear hub
    const N = 36, rr = WR - 0.055;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, s = i % 2 ? 1 : -1, ah = a + s * 0.55 * (i % 4 < 2 ? 1 : -1);
      const hr = bone === 'wheelR' ? 0.04 : 0.03;
      tube(MT, bone, V(0.032 * s, hr * Math.cos(ah), hr * Math.sin(ah)), V(0.004 * s, rr * Math.cos(a), rr * Math.sin(a)), 0.001, COL.silver, 4, 0.001, { rough: 0.8 });
    }
    // valve
    tube(MT, bone, V(0, WR - 0.055, 0.0), V(0, WR - 0.09, 0), 0.003, COL.steel, 6);
  }

  // ================================================================== RIDER (stand-in until rider/ has loaded; the parts
  // from here on are cut out of the merged meshes then)
  const bikeParts = Object.fromEntries(Object.entries(parts).map(([k, l]) => [k, l.length]));
  // ---- torso (pelvis → shoulders), shirt above the belt, trousers below
  {
    const T = (y) => frameAt('torso', 0, y, 0);
    const prof = [ // y, half-width, half-depth (front), half-depth (back)
      [-0.13, 0.02, 0.02, 0.02], [-0.11, 0.11, 0.08, 0.1], [-0.07, 0.165, 0.105, 0.135], [-0.02, 0.175, 0.11, 0.135],
      [0.045, 0.165, 0.105, 0.115], [0.069, 0.162, 0.104, 0.108], [0.078, 0.161, 0.104, 0.106],
      [0.083, 0.166, 0.109, 0.111], [0.088, 0.167, 0.11, 0.112], [0.1, 0.16, 0.108, 0.106], [0.18, 0.152, 0.11, 0.1], [0.26, 0.162, 0.12, 0.105],
      [0.34, 0.17, 0.125, 0.11], [0.41, 0.178, 0.112, 0.106], [0.445, 0.176, 0.094, 0.092], [0.477, 0.142, 0.07, 0.07],
      [0.515, 0.075, 0.05, 0.05], [0.53, 0.055, 0.045, 0.045],
    ];
    const rings = [];
    for (let i = 0; i < prof.length; i++) {
      const [y, w, df, db] = prof[i];
      const wt = sstep(0.02, 0.2, y);
      const isTrousers = y < 0.07;
      rings.push({
        m: T(y), v: y,
        w: y > 0.47 ? [[B.torso, 0.7], [B.head, 0.3]] : [[B.pelvis, 1 - wt], [B.torso, wt]],
        shape: (a) => {
          const c = Math.cos(a), s = Math.sin(a);
          const ex = y > 0.38 ? 2.0 : 2.4;
          let x = w * Math.sign(c) * Math.abs(c) ** (2 / ex);
          let z = (s < 0 ? df : db) * Math.sign(s) * Math.abs(s) ** (2 / ex); // local −z = front? (s<0 → −z = front)
          // shirt folds: soft wrinkles around the waist and the lower back
          if (y > 0.07 && y < 0.3) { const f = 1 + 0.025 * Math.sin(7 * a + y * 40) * (1 - Math.abs(y - 0.16) / 0.15); x *= f; z *= f; }
          return [x, z];
        },
        c: y < 0.055 ? COL.trousers : y < 0.08 ? COL.belt : COL.shirt,
        r: isTrousers ? 1 : 1,
      });
    }
    ringMesh('cloth', rings, 28, { uvScale: 0.05 });
  }
  // ---- backpack (small urban daypack): rounded-box body with its back panel on the shirt, front pocket, zips,
  // grab loop; padded shoulder straps with stitched edges, ladder adjusters and a sternum strap
  {
    // soft (0..1): loaded cloth instead of a rigid pill. The front sags into the lower half, the contents sit a
    // little off-centre, the top corners slump, and the lower strap anchors pinch the sides in.
    const sbox = (hx, hy, hz, n, flatBack = 0, soft = 0) => {
      const g = new THREE.SphereGeometry(1, 22, 16);
      const pos = g.attributes.position;
      const e = 2 / n;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const f = (v) => Math.sign(v) * Math.abs(v) ** e;
        let zz = f(z) * hz;
        if (z < 0) zz *= 1 - flatBack; // flatter back panel
        let X = f(x) * hx * (1 - 0.06 * Math.max(0, y)), Y = f(y) * hy, Z = zz + (z > 0 ? 0.012 * (1 - y * y) * (1 - x * x) : 0);
        if (soft) {
          const fx = f(x), fy = f(y);
          if (z > 0) Z += soft * hz * (1 - fx * fx) * (0.28 * (1 - sstep(-0.7, 0.35, fy)) + 0.1 * Math.exp(-(((fx - 0.35) / 0.4) ** 2) - (((fy + 0.1) / 0.5) ** 2)));
          Y -= soft * hy * 0.07 * fx * fx * Math.max(0, fy) ** 2;          // slumped top corners
          const q = soft * Math.exp(-(((Math.abs(fx) - 0.86) / 0.22) ** 2) - (((fy + 0.74) / 0.22) ** 2)); // strap anchors
          X *= 1 - 0.1 * q; Z *= 1 - 0.3 * q;
        }
        pos.setXYZ(i, X, Y, Z);
      }
      g.computeVertexNormals();
      return g;
    };
    // torso back ≈ z 0.105 … 0.11 between y 0.18 and 0.41: the back panel sits on it
    add('cloth', sbox(0.132, 0.17, 0.058, 3.4, 0, 1), 'torso', COL.pack, new THREE.Matrix4().makeTranslation(0, 0.275, 0.158), { uv: [6, 6] });
    add('cloth', sbox(0.105, 0.075, 0.026, 3.0, 0, 0.8), 'torso', 0x262a29, new THREE.Matrix4().makeTranslation(0, 0.19, 0.217), { uv: [4, 3], rough: 1.05 });
    const zip = (pts, c = 0x161818) => curve('cloth', 'torso', pts, 0.0024, c, 24, 4, { rough: 0.6 });
    // main zip round the top, pocket zip across, grab loop
    zip([V(-0.128, 0.2, 0.19), V(-0.12, 0.36, 0.19), V(-0.07, 0.433, 0.19), V(0, 0.446, 0.19), V(0.07, 0.433, 0.19), V(0.12, 0.36, 0.19), V(0.128, 0.2, 0.19)]);
    zip([V(-0.09, 0.248, 0.238), V(0, 0.255, 0.246), V(0.09, 0.248, 0.238)]);
    curve('cloth', 'torso', [V(-0.022, 0.438, 0.15), V(-0.016, 0.468, 0.152), V(0.016, 0.468, 0.152), V(0.022, 0.438, 0.15)], 0.004, 0x1f2221, 12, 5);
    // shoulder straps: padded over the shoulder, webbing below, stitched edges
    for (const s of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([
        V(0.07 * s, 0.4, 0.125), V(0.095 * s, 0.455, 0.075), V(0.104 * s, 0.497, 0.012),
        V(0.112 * s, 0.468, -0.058), V(0.115 * s, 0.397, -0.097), V(0.128 * s, 0.32, -0.104),
        V(0.159 * s, 0.25, -0.05), V(0.16 * s, 0.2, 0.027), V(0.11 * s, 0.155, 0.13),
      ]);
      const webbing = [];
      for (let k = 0; k <= 48; k++) {
        const t = k / 48, p = path.getPointAt(t), y = path.getTangentAt(t);
        const z = V().crossVectors(XF, y).normalize(), x = V().crossVectors(y, z);
        const pad = sstep(0.05, 0.15, t) * (1 - sstep(0.5, 0.62, t));
        const hw = lerp(0.0125, 0.024, pad), ht = lerp(0.0028, 0.0075, pad);
        webbing.push({ m: restM[B.torso].clone().multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p)),
          shape: ellipse(hw, ht, pad > 0.5 ? 2.6 : 4), w: [[B.torso, 1]], v: t * 0.6, r: 1.1,
          c: (a) => (Math.abs(Math.cos(a)) > 0.93 && Math.abs(Math.cos(a)) < 0.985 ? 0x3c403f : 0x1c1f1e) });
      }
      ringMesh('cloth', webbing, 12, { uvScale: 0.03 });
      // ladder adjuster where padding meets webbing
      const ap = path.getPointAt(0.64), at = path.getTangentAt(0.64);
      add('rubber', new THREE.BoxGeometry(0.03, 0.016, 0.006), 'torso', 0x121313,
        new THREE.Matrix4().compose(ap.clone().addScaledVector(V().crossVectors(XF, at).normalize(), -0.004), new THREE.Quaternion().setFromUnitVectors(UP, at), V(1, 1, 1)), { rough: 0.9 });
    }
    // sternum strap with a buckle
    const sp = (x) => V(x, 0.335, -0.105 - 0.026 * (1 - (x / 0.12) ** 2));
    curve('cloth', 'torso', [sp(-0.12), sp(-0.06), sp(0), sp(0.06), sp(0.12)], 0.0035, 0x1c1f1e, 16, 6);
    rbox('rubber', 'torso', V(0, 0.335, -0.135), 0.03, 0.018, 0.008, 0x111212, null, { rough: 0.9 });
  }
  // ---- neck + head (skin), hair, ears, nose; helmet (paint), sunglasses (paint)
  {
    const rings = [];
    for (const [y, r, wH] of [[0.46, 0.056, 0], [0.5, 0.055, 0.2], [0.53, 0.054, 0.5]]) rings.push({ m: frameAt('torso', 0, y, 0), shape: ellipse(r, r * 0.95), w: [[B.torso, 1 - wH], [B.head, wH]], v: y, c: COL.skin, r: 1 });
    for (const [y, r] of [[0.05, 0.053], [0.09, 0.05], [0.11, 0.04], [0.12, 0.001]]) rings.push({ m: frameAt('head', 0, y, 0.01), shape: ellipse(r, r * 0.95), w: [[B.head, 1]], v: 0.5 + y, c: COL.skin, r: 1 });
    ringMesh('skin', rings, 18, { uvScale: 0.05 });
    const g = new THREE.SphereGeometry(1, 64, 44, 0, Math.PI * 2, Math.PI * 0.22, Math.PI * 0.78); // scalp cap (always under the helmet) left out
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // jaw narrows and comes forward below the cheekbones, chin, brow ridge, flat back of the skull
      if (y < -0.1) { const t = clamp((-0.1 - y) / 0.9, 0, 1); x *= 1 - 0.38 * t; z = z < 0 ? z * (1 - 0.1 * t) : z * (1 - 0.45 * t); }
      if (z < -0.75 && Math.abs(x) < 0.4 && y > 0.15 && y < 0.45) z -= 0.05;
      if (z > 0) z *= 0.95;
      if (z < 0) {      // face: eye sockets, cheekbones, mouth, chin
        const g2 = (cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
        const front = clamp(-z, 0, 1);
        z += 0.06 * front * (g2(0.36, 0.13, 0.18, 0.1) + g2(-0.36, 0.13, 0.18, 0.1));
        z -= 0.035 * front * (g2(0.5, -0.08, 0.2, 0.12) + g2(-0.5, -0.08, 0.2, 0.12));
        x *= 1 + 0.03 * (g2(0.6, -0.05, 0.25, 0.15) + g2(-0.6, -0.05, 0.25, 0.15));
        // Continuous nasal bridge, tip and alae. Fade into both cheeks.
        z -= front * (0.14 * g2(0, -0.09, 0.125, 0.24) + 0.16 * g2(0, -0.24, 0.146, 0.102)
          + 0.109 * g2(Math.sign(x) * 0.137, -0.277, 0.088, 0.067));
        z -= 0.03 * front * g2(0, -0.45, 0.3, 0.15) + 0.05 * front * g2(0, -0.78, 0.25, 0.12);
      }
      pos.setXYZ(i, x * 0.073, y * 0.112, z * 0.095);
    }
    g.computeVertexNormals();
    const CHEEK = new THREE.Color(0xc98670), STUB = new THREE.Color(0x8f7364), hc = new THREE.Color();
    add('skin', g, 'head', (p) => {   // warmer cheeks / nose, light stubble on the jaw and upper lip
      const nx = p.x / 0.073, ny = (p.y - 0.145) / 0.112, nz = (p.z + 0.012) / 0.095;
      hc.setHex(COL.skin);
      if (nz < -0.3) hc.lerp(CHEEK, 0.3 * Math.exp(-(((Math.abs(nx) - 0.45) / 0.2) ** 2) - (((ny + 0.05) / 0.15) ** 2)));
      const jaw = ny < -0.3 && !(Math.abs(nx) < 0.3 && ny > -0.58 && ny < -0.36 && nz < -0.6);
      if (jaw) hc.lerp(STUB, 0.13 * clamp((-0.3 - ny) / 0.15, 0, 1) * clamp((0.6 - nz) / 0.6, 0, 1));
      return hc.getHex();
    }, new THREE.Matrix4().makeTranslation(0, 0.145, -0.012), { rough: 1 });
    for (const s of [-1, 1]) ball('skin', 'head', V(0.072 * s, 0.145, 0.0), 0.012, 0.028, 0.02, COL.skinDark, 12, 10);
    // lips + mouth line
    const lip = (y, z, w, r, c) => add('skin', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((u) => V(u * w, -0.0012 * u * u, z + 0.011 * u * u)), false, 'centripetal'), 10, r, 6, false)
      .scale(1, 0.75, 1), 'head', c, new THREE.Matrix4().makeTranslation(0, y, 0), { rough: 0.8 });
    lip(0.0965, -0.0972, 0.017, 0.0034, 0xa86b5d);
    lip(0.0888, -0.0955, 0.015, 0.0042, 0xb37565);
    box('skin', 'head', V(0, 0.0928, -0.096), 0.026, 0.0014, 0.003, 0x6b3e35);
    // hair (short, visible below the helmet at the back and sides)
    const hg = new THREE.SphereGeometry(1, 24, 12, Math.PI / 2 - 1.45, 2.9, Math.PI * 0.28, Math.PI * 0.42);
    add('skin', hg, 'head', COL.hair, new THREE.Matrix4().makeScale(0.077, 0.115, 0.1).setPosition(0, 0.15, -0.005), { rough: 1.2 });
    // helmet: shell with vents and a short visor
    const helm = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hp = helm.attributes.position;
    for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z > 0) hp.setZ(i, z * 1.05);
      else hp.setY(i, hp.getY(i) - 0.24 * z * clamp(1 - hp.getY(i), 0, 1)); }
    const HM = new THREE.Matrix4().makeScale(0.092, 0.11, 0.12).setPosition(0, 0.17, 0.0);
    helm.applyMatrix4(HM);
    helm.computeVertexNormals();
    const hpos = helm.attributes.position, hnrm = helm.attributes.normal, WS = 40, HS = 18;
    const hv = (ix, iy, out = 0) => V().fromBufferAttribute(hpos, iy * (WS + 1) + ix).addScaledVector(V().fromBufferAttribute(hnrm, iy * (WS + 1) + ix), out);
    // add() bakes the bind transform. Sample hv() in head-local space first.
    // shell rim: a separate rounded black band over the lower edge (clean line instead of a vertex-colour step)
    {
      const loop = [];
      for (let ix = 0; ix <= WS; ix++) loop.push(hv(ix % WS, HS, 0.001).add(V(0, 0.003, 0)));
      const crv = new THREE.CatmullRomCurve3(loop.slice(0, WS), true, 'centripetal');
      const rim = [];
      for (let k = 0; k <= 64; k++) {
        const t = (k % 64) / 64, c = crv.getPointAt(t), tg = crv.getTangentAt(t);
        const outw = V(c.x, 0, c.z).normalize(), x = V().crossVectors(tg, UP).normalize();
        if (x.dot(outw) < 0) x.negate();
        const z = V().crossVectors(x, tg);
        rim.push({ m: new THREE.Matrix4().makeBasis(x, tg, z).setPosition(c), shape: ellipse(0.0042, 0.0085, 3), w: [[B.head, 1]], v: t, c: COL.black, r: 1.4 });
      }
      ringMesh(P, rim.map((R) => ({ ...R, m: restM[B.head].clone().multiply(R.m) })), 8);
    }
    // red centre stripe: a thin raised band front → back along the crown
    {
      const pts = [];
      for (let iy = HS - 3; iy >= 1; iy--) pts.push(hv(30, iy, 0.0012));
      pts.push(hv(0, 0, 0.0012));
      for (let iy = 1; iy <= HS - 2; iy++) pts.push(hv(10, iy, 0.0012));
      const crv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const st = [];
      for (let k = 0; k <= 40; k++) {
        const t = k / 40, c = crv.getPointAt(t), tg = crv.getTangentAt(t);
        const n = c.clone().sub(V(0, 0.17, 0)).normalize(), x = V().crossVectors(tg, n).normalize(), z = V().crossVectors(x, tg);
        const end = k === 0 || k === 40 ? 0.3 : 1;
        st.push({ m: restM[B.head].clone().multiply(new THREE.Matrix4().makeBasis(x, tg, z).setPosition(c)), shape: ellipse(0.011 * end, 0.0016, 5), w: [[B.head, 1]], v: t * 0.3, c: COL.red, r: 1 });
      }
      ringMesh(P, st, 10);
    }
    add(P, helm, 'head', COL.white, null, { rough: 1.3 });
    rbox(P, 'head', V(0, 0.205, -0.122), 0.15, 0.012, 0.045, COL.black, new THREE.Euler(-0.3, 0, 0), { rough: 1.5 });
    for (const s of [-1, 1]) curve(RB, 'head', [V(0.08 * s, 0.19, 0.0), V(0.074 * s, 0.11, -0.02), V(0.045 * s, 0.05, -0.05), V(0, 0.04, -0.055)], 0.003, COL.black, 12, 4);
    for (const side of [-1, 1]) {
      curve(P, 'head', [V(side * 0.056, 0.158, -0.109), V(side * 0.07, 0.16, -0.092), V(side * 0.076, 0.161, -0.054), V(side * 0.078, 0.163, -0.017),
        V(side * 0.077, 0.159, 0.015)], 0.0032, COL.lens, 8, 6);
    }
    // sunglasses: two curved lenses in thin frames, bridge over the nose (temples above)
    for (const s of [-1, 1]) {
      const LM = new THREE.Matrix4().makeTranslation(0.034 * s, 0.158, -0.121).multiply(new THREE.Matrix4().makeRotationY(-0.3 * s)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.07)); // about the optical centre, outer edge toward the temple
      add(P, new THREE.SphereGeometry(0.07, 14, 10, 1.5 * Math.PI - 0.36, 0.72, Math.PI / 2 - 0.25, 0.5), 'head', COL.lens, LM.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0)), { rough: 0.12 });
      const rimPts = [];
      for (let k = 0; k < 20; k++) {
        const a = k / 20 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const u = Math.sign(c) * Math.abs(c) ** 0.6, v = Math.sign(sn) * Math.abs(sn) ** 0.6 * (sn < 0 ? 1 : 0.9);
        const ph = 1.5 * Math.PI + 0.36 * u, th = Math.PI / 2 - 0.25 * v;
        rimPts.push(V(-0.07 * Math.cos(ph) * Math.sin(th), 0.07 * Math.cos(th), 0.07 * Math.sin(ph) * Math.sin(th)).applyMatrix4(LM));
      }
      add(P, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true, 'centripetal'), 24, 0.0017, 5, true), 'head', 0x1d1f22, null, { rough: 0.6 });
    }
    curve(P, 'head', [V(-0.012, 0.165, -0.121), V(0, 0.163, -0.122), V(0.012, 0.165, -0.121)], 0.0022, 0x1d1f22, 6, 5, { rough: 0.6 }); // bridge
  }
  // ---- hand anatomy (hand frame, see the hands section): knuckle (MCP) line on the grip, fingers, palm loft
  const MCP = (a, R) => [R * Math.cos(a), -R * Math.sin(a)];
  const FING = [ // x at the knuckle, radius, phalanx lengths, knuckle angle + radius around the grip axis
    { x: -0.0285, r: 0.0096, L: [0.041, 0.025, 0.0195], a: 1.64, R: 0.0315 },  // index
    { x: -0.0093, r: 0.0098, L: [0.045, 0.028, 0.021], a: 1.72, R: 0.0322 },   // middle
    { x: 0.0098, r: 0.0093, L: [0.042, 0.026, 0.0195], a: 1.7, R: 0.0315 },    // ring
    { x: 0.0276, r: 0.0082, L: [0.034, 0.02, 0.018], a: 1.62, R: 0.0298 },     // little
  ];
  const KN = MCP(1.69, 0.0312);
  const palms = {}, roots = {}, armSides = 52;
  // Carry two low ridges through the wrist and fan them towards the index and middle knuckles.
  // x is measured across the right hand, t runs from wrist (0) to knuckles (1).
  function extensor(x, t) {
    const fan = clamp(t, 0, 1);
    const line = (centre) => Math.exp(-(((x - centre) / 0.004) ** 2));
    return sstep(-1.35, -0.22, t) * (1 - sstep(0.61, 0.9, t)) *
      (line(lerp(-0.011, -0.0285, fan)) + 0.9 * line(lerp(0.002, -0.0093, fan)));
  }
  function palmRings(S, i) {
    const ha = 'hand' + S, WY = WRIST, WZ = WRIST_Z;
    // palm: lofted wrist → knuckles, back of the hand arched, thenar / hypothenar pads underneath, knuckle ridge
    const rings = [];
    const T2 = V(0, KN[0] - WY, KN[1] - WZ).normalize(), Zr = V().crossVectors(XF, T2);
    const prof = [[-0.085, 0.026, 0.0185, 0.0188], [0.035, 0.0275, 0.016, 0.0175], [0.16, 0.031, 0.013, 0.0175], [0.36, 0.036, 0.0118, 0.0175],
      [0.56, 0.0395, 0.0112, 0.0158], [0.74, 0.0415, 0.0115, 0.0138], [0.87, 0.0395, 0.0105, 0.012]];
    for (const [t, hw, dd, dp] of prof) {
      const c = V(0, lerp(WY, KN[0], t), lerp(WZ, KN[1], t));
      const mirror = i ? 1 : -1;
      const palm = restM[B[ha]].clone().multiply(new THREE.Matrix4().makeBasis(XF.clone().negate(), T2, Zr.clone().negate()).setPosition(c));
      const fore = 'fore' + S;
      const mix = sstep(-0.23, 0.2, t);
      rings.push({
        m: mix === 1 ? palm : slerpFrame(frameAt(fore, 0, FA_LEN + t * 0.08, 0), palm, mix),
        v: t * 0.08, r: 1.12,
        w: [[B[ha], mix], [B[fore], 1 - mix]],
        shape: (a) => {
          // The forearm's +X points toward hand −X. Advance by half a turn
          // to join corresponding points while keeping the dorsal relief on −Z.
          const ca = -Math.cos(a), sa = -Math.sin(a);
          let x = hw * Math.sign(ca) * Math.abs(ca) ** (2 / 2.7);
          if (x * mirror < 0) x *= 1 + 0.11 * Math.exp(-(((t - 0.3) / 0.17) ** 2)); // thumb mound on the index side
          const xc = x * mirror; // canonical (right-hand) x
          let d;
          if (sa > 0) {   // back of the hand (−Z side): arched, knuckle bumps near the end
            d = dd * (1 - 0.3 * (x / hw) ** 2);
            if (t > 0.7) {
              // knuckle domes with valleys between them, so the fingers leave four knuckles, not one straight ledge
              for (const F of FING) d += 0.0025 * sstep(0.7, 0.88, t) * Math.exp(-(((xc - F.x) / 0.0056) ** 2));
              for (let k = 0; k < 3; k++) d -= 0.0017 * sstep(0.84, 1, t) * Math.exp(-(((xc - 0.5 * (FING[k].x + FING[k + 1].x)) / 0.0036) ** 2));
            }
            d += 0.0015 * extensor(xc, t);
            // wrist bones: ulnar head (little-finger side) and the smaller radial styloid
            d += Math.exp(-(((t + 0.02) / 0.07) ** 2)) * (0.0034 * Math.exp(-(((xc - 0.02) / 0.006) ** 2)) + 0.0018 * Math.exp(-(((xc + 0.021) / 0.006) ** 2)));
          } else {        // palm: thenar pad on the index side, hypothenar on the little-finger side
            d = dp * (1 - 0.2 * (x / hw) ** 2);
            d += 0.006 * sstep(0.0, 0.25, t) * (1 - sstep(0.45, 0.75, t)) * Math.exp(-(((xc + 0.02) / 0.013) ** 2));
            d += 0.003 * sstep(0.0, 0.25, t) * (1 - sstep(0.55, 0.8, t)) * Math.exp(-(((xc - 0.025) / 0.012) ** 2));
          }
          return [-x, -Math.sign(sa) * d * Math.abs(sa) ** (2 / 2.4)]; // frame turned π about Y (matches the forearm rings)
        },
        c: (a) => {
          if (t <= 0 && Math.sin(a) > 0) return COL.skin;
          if (Math.sin(a) > 0) return 0xcc9b83;
          const x = -hw * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / 2.7) * mirror;
          if (t > 0.7) return FING.some(F => Math.abs(F.x - x) < 0.0045) ? 0xc79079 : FING.some(F => Math.abs(F.x - x) < 0.0075) ? 0xbd8670 : 0xae7864;
          const tendon = extensor(x, t);
          return tendon > 0.55 ? 0xca977f : tendon > 0.18 ? 0xc39077 : 0xbc8872;
        },
      });
    }
    return rings;
  }
  // ---- arms (skin, continuous shoulder → wrist) + short sleeves (cloth)
  for (const S of ['L', 'R']) {
    const up = 'upper' + S, fo = 'fore' + S, ha = 'hand' + S;
    const rings = [];
    // Shoulder line: the sleeve crown (and the skin under it) is flattened on the side facing the torso's up
    // axis, so the sleeves no longer stand above the shoulders like pads in chase / rear views.
    const upL = V().setFromMatrixColumn(restM[B.torso], 1).transformDirection(restM[B[up]].clone().invert());
    const ul = Math.hypot(upL.x, upL.z) || 1, ux = upL.x / ul, uz = upL.z / ul;
    const crown = (k, y, sh) => (a) => {
      const p = sh(a), f = 1 - k * (1 - sstep(0.02, 0.075, y)) * Math.max(0, Math.cos(a) * ux + Math.sin(a) * uz) ** 2;
      return [p[0] * f, p[1] * f];
    };
    const armProf = [[-0.03, 0.03], [0.0, 0.048], [0.05, 0.047], [0.15, 0.043], [0.24, 0.038]];
    for (const [y, r] of armProf) rings.push({ m: frameAt(up, 0, y, 0), shape: crown(0.27, y, ellipse(r, r * 0.92)), w: y < 0.03 ? [[B.torso, 0.4], [B[up], 0.6]] : [[B[up], 1]], v: y, c: COL.skin, r: 1 });
    rings.push({ m: slerpFrame(frameAt(up, 0, UA, 0), frameAt(fo, 0, 0, 0), 0.5), shape: ellipse(0.036, 0.034), w: [[B[up], 0.5], [B[fo], 0.5]], v: UA, c: COL.skin, r: 1 });
    // Offset the radial muscle belly and taper it into the thumb side.
    for (const [y, r, rz] of [[0.023, 0.038, 0.035], [0.065, 0.04, 0.036], [0.115, 0.037, 0.032],
      [0.16, 0.032, 0.027], [0.2, 0.029, 0.024], [0.236, 0.0268, 0.0205]]) {
      const side = S === 'L' ? -1 : 1, belly = Math.exp(-(((y - 0.085) / 0.066) ** 2));
      rings.push({ m: frameAt(fo, side * belly * 0.002, y, 0), w: [[B[fo], 1]], v: UA + y,
        shape: a => {
          const x = Math.cos(a), z = Math.sin(a);
          const ridge = Math.max(0, side * x * 0.8 - z * 0.6) ** 6;
          const tendon = z < 0 ? extensor(-side * x * r, (y - FA_LEN) / 0.08) : 0;
          return [x * (r + 0.003 * belly * ridge), z * (rz + 0.002 * belly * ridge + 0.0011 * tendon)];
        },
        c: a => {
          if (Math.sin(a) > 0.35) return 0xce9e86;
          if (Math.sin(a) < 0 && extensor(-side * Math.cos(a) * r, (y - FA_LEN) / 0.08) > 0.45) return 0xc8967e;
          return side * Math.cos(a) > 0.5 ? COL.skin : 0xbf8d76;
        }, r: 1.06 });
    }
    for (const R of palmRings(S, S === 'L' ? 0 : 1)) rings.push({ ...R, v: UA + FA_LEN + R.v });
    palms[S] = ringMesh('skin', rings, armSides, { uvScale: 0.05 });
    // sleeve: loose, set into the shirt (top rings follow the torso), seam over the shoulder, folded hem
    // with a turned-in lip so the inside never shows
    const sl = [];
    for (const [y, r, wt, c] of [[-0.063, 0, 0.83, COL.shirt], [-0.057, 0.025, 0.8, COL.shirt], [-0.05, 0.036, 0.75, COL.shirt], [-0.032, 0.05, 0.6, COL.shirt], [-0.012, 0.056, 0.42, COL.shirt], [0.012, 0.058, 0.25, COL.shirt],
      [0.05, 0.057, 0, COL.shirt], [0.09, 0.056, 0, COL.shirt], [0.118, 0.056, 0, COL.shirt], [0.121, 0.0575, 0, 0xc9c5bc], [0.134, 0.0575, 0, COL.shirt],
      [0.139, 0.054, 0, COL.shirt], [0.136, 0.05, 0, 0xb8b4ab], [0.11, 0.047, 0, 0xb8b4ab]]) {
      sl.push({ m: frameAt(up, 0, y, 0), w: wt ? [[B.torso, wt], [B[up], 1 - wt]] : [[B[up], 1]], v: y, r: 1,
        shape: crown(0.2, y, (a) => {
          const f = 1 + (y > 0.02 && y < 0.12 ? 0.035 * Math.sin(5 * a + y * 30) + 0.02 * Math.sin(9 * a + 1) : 0.012 * Math.sin(7 * a));
          return [r * f * Math.cos(a), r * 0.94 * f * Math.sin(a)];
        }),
        c: (a) => (y < 0.02 && Math.abs(Math.cos(a) + 0.0) < 0.06 ? 0xc0bcb2 : c) });
    }
    ringMesh('cloth', sl, 22, { uvScale: 0.05 });
  }
  // ---- hands. Hand frame: X along the bar (right hand: outward; the left hand is the mirror image), +Y toward
  // the wrist, −Z = over the grip (back of the hand / knuckles), +Z = under it (thumb). Angle a around the grip
  // axis: (y, z) = R (cos a, −sin a), so a = π/2 is over the grip, π in front of it, 3π/2 under it.
  // Fingers are 3-phalanx chains (anatomical lengths) whose joints flex just enough to wrap the grip with a
  // nominal 0.2 mm gap: knuckles stand proud, the PIP joints make the corner in front of the grip, the tips tuck
  // under it, the thumb comes round underneath. Morph 0 (right hand): open hand on the saddle nose (pushing).
  // Morph 1: one-finger braking on the left, two on the right.
  const morphParts = [new Map(), new Map()];
  {
    const GR = 0.0165, WY = WRIST, WZ = WRIST_Z;
    const palmDir = [KN[0] - WY, KN[1] - WZ], pl = Math.hypot(...palmDir); palmDir[0] /= pl; palmDir[1] /= pl;
    // 2-D wrap solver: each phalanx turns (flexes) the least amount that keeps it clear of every obstacle circle
    const rot = (d, p) => [d[0] * Math.cos(p) + d[1] * Math.sin(p), -d[0] * Math.sin(p) + d[1] * Math.cos(p)];
    const segDist = (p, q, c) => {
      const vx = q[0] - p[0], vy = q[1] - p[1], wx = c[0] - p[0], wy = c[1] - p[1];
      const t = clamp((vx * wx + vy * wy) / (vx * vx + vy * vy), 0, 1);
      return Math.hypot(p[0] + vx * t - c[0], p[1] + vy * t - c[1]);
    };
    function wrap(start, L, obst, fMin, fMax, d0 = palmDir) {
      const pts = [start]; let d = d0, p = start;
      for (let k = 0; k < L.length; k++) {
        // hug: the most flexed direction that is still clear (scanning up from the relaxed minimum)
        let best = null, fallback = null;
        for (let phi = fMin[k]; phi <= fMax[k] + 1e-6; phi += 0.01) {
          const dd = rot(d, phi), q = [p[0] + dd[0] * L[k], p[1] + dd[1] * L[k]];
          fallback = fallback || [dd, q];
          const clear = obst.every(([c, R]) => segDist(p, q, c) >= R);
          if (clear) best = [dd, q];
          else if (best) break;           // end of the first clear range: touching
        }
        best = best || fallback;
        [d, p] = best; pts.push(p);
      }
      return pts;
    }
    // finger / thumb tube along joint points (3-D, hand space) with rounded joints, knuckle bulges, a nail,
    // dorsal creases; colours + roughness per vertex. prof(s) → radius factor, s = metres from the root.
    const NAIL = new THREE.Color(0xd7a593), NAILTIP = new THREE.Color(0xdfbcac), KNUC = new THREE.Color(0xb98270),
      CREASE = new THREE.Color(0x9a6a58), PALMC = new THREE.Color(0xd6a48d), SKIN = new THREE.Color(COL.skin);
    const SIDES = 12;
    function digit(joints, r, L, side, { thumb = false, finger } = {}, saddle = false) {
      const pts = [], segLen = [];
      const dirs = [];
      for (let k = 0; k < joints.length - 1; k++) { const d = joints[k + 1].clone().sub(joints[k]); segLen.push(d.length()); dirs.push(d.normalize()); }
      // rounded joints: a point either side of every inner joint
      pts.push(joints[0].clone().addScaledVector(dirs[0], -0.6 * r), joints[0]);
      for (let k = 1; k < joints.length - 1; k++) {
        const rr = Math.min(0.55 * r, 0.3 * segLen[k - 1], 0.3 * segLen[k]);
        pts.push(joints[k].clone().addScaledVector(dirs[k - 1], -rr), joints[k].clone().addScaledVector(dirs[k], rr));
      }
      pts.push(joints.at(-1));
      const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const total = path.getLength(), jointS = [0];
      for (const l of segLen) jointS.push(jointS.at(-1) + l);
      const s0 = 0.6 * r;      // buried root length
      const rows = [], N = 15;
      for (let k = 0; k <= N; k++) {
        const u = k / N, p = path.getPointAt(u), t = path.getTangentAt(u), s = u * total - s0;
        rows.push([p, t, s]);
      }
      const [end, dir] = rows[N];
      const rEnd = r * prof(L.reduce((x, y) => x + y, 0) - 0.001);
      for (let j = 1; j <= 3; j++) { const a = j * Math.PI / 7; rows.push([end.clone().addScaledVector(dir, rEnd * 0.9 * Math.sin(a)), dir, 1e9, Math.cos(a)]); }
      function prof(s) {
        if (thumb) return s < 0 ? 1.45 : s < L[0] ? lerp(1.45, 1.08, s / L[0]) : s < L[0] + L[1] ? lerp(1.08, 0.98, (s - L[0]) / L[1]) : lerp(0.98, 0.88, (s - L[0] - L[1]) / L[2]);
        const kn = (j) => Math.exp(-(((s - jointS[j]) / (0.45 * r)) ** 2));
        let f = s < 0 ? 1.12 + 0.1 * (-s / s0) : s < L[0] ? lerp(1.05, 0.9, s / L[0]) : s < L[0] + L[1] ? lerp(0.9, 0.84, (s - L[0]) / L[1]) : lerp(0.84, 0.8, (s - L[0] - L[1]) / L[2]);
        return f + 0.07 * kn(1) + 0.04 * kn(2);
      }
      const xyz = [], cols = [], rough = [], idx = [], uvs = [];
      const o = V(), out = V(), cc = new THREE.Color();
      for (const [k, [p, t, s, capK]] of rows.entries()) {
        const z = V().crossVectors(XF, t).normalize(), x = V().crossVectors(t, z);
        // Bury the open starter ring inside the palm in both morphs.
        const isCap = capK !== undefined, rad = isCap ? rEnd * capK : r * prof(s) * (k === 0 ? 0.32 : 1);
        out.set(0, p.y, p.z).normalize();          // away from the grip axis: the back of the finger
        const se = isCap ? L.reduce((a, b) => a + b, 0) : s;
        for (let j = 0; j < SIDES; j++) {
          const a = j * 2 * Math.PI / SIDES;
          o.copy(x).multiplyScalar(Math.cos(a) * 1.05).addScaledVector(z, Math.sin(a) * 0.95);
          const back = o.dot(out) / o.length();
          const nail = se > jointS[2] + 0.3 * L[2] && back > 0.42;
          const v = p.clone().addScaledVector(o, rad * (nail ? 1.03 : 1) * (back > 0 ? 1 - 0.06 * back * back : 1));
          if (!thumb) {
            // Compress the side pads near the neighbouring finger, keeping
            // the nail and dorsal profile round. Preserve a narrow crease.
            const F = FING[finger], neighbour = FING[finger + Math.sign(o.x)];
            if (neighbour) {
              const limit = 0.5 * (F.x + neighbour.x) - Math.sign(o.x) * 0.00028;
              const distance = (limit - v.x) * Math.sign(o.x);
              if (distance < 0.002) {
                v.x = limit - Math.sign(o.x) * 0.002 * Math.exp(distance / 0.002 - 1);
              }
            }
          }
          // Conform the loaded pads to the sleeve, easing back to the free surface
          // over a few millimetres. The open saddle pose has its own profile.
          const gap = Math.hypot(v.y, v.z) - GR;
          const pressure = !saddle && (thumb || finger >= 2 || (!side && finger === 1))
            ? (1 - sstep(0.0015, 0.0055, gap)) * sstep(0.2, 0.65, -back) : 0;
          if (pressure > 0) {
            const scale = 1 - pressure * (gap - 0.00032) / (GR + gap);
            v.y *= scale;
            v.z *= scale;
          }
          xyz.push(v.x, v.y, v.z);
          uvs.push(j / SIDES * 2 * Math.PI * r / 0.05, (isCap ? se + (1 - capK) * rEnd : s) / 0.05);
          cc.copy(SKIN);
          if (back < -0.25) cc.lerp(PALMC, 0.6 * Math.min(1, (-back - 0.25) / 0.4));
          for (let jj = 1; jj < jointS.length - 1; jj++) {   // knuckle colour + 2 fine creases over each joint
            const ds = se - jointS[jj];
            if (back > 0) cc.lerp(KNUC, 0.45 * back * Math.exp(-((ds / (0.7 * r)) ** 2)));
            if (back > -0.2 && (Math.abs(ds - 0.0025) < 0.0012 || Math.abs(ds + 0.0015) < 0.0011)) cc.lerp(CREASE, 0.34);
          }
          if (!thumb) {
            const valley = Math.abs(o.x) ** 4 * (FING[finger + Math.sign(o.x)] ? 1 : 0);
            cc.lerp(CREASE, 0.42 * valley);
            cc.lerp(KNUC, 0.34 * Math.exp(-((se / 0.009) ** 2)));
          }
          if (nail) cc.copy(se > jointS.at(-1) - 0.0018 ? NAILTIP : NAIL);
          cc.multiplyScalar(1 - 0.57 * pressure);
          cols.push(cc.r, cc.g, cc.b); rough.push(nail ? 0.75 : 1.12);
          const u = k * SIDES + j, nx = k * SIDES + (j + 1) % SIDES;
          if (k) idx.push(u - SIDES, u, nx - SIDES, nx - SIDES, u, nx);
        }
      }
      if (!thumb) {
        // A common knuckle plane for all poses. The two inner edges of each
        // adjacent pair form a recessed crotch, shared below in the index.
        const P = joints[0];
        for (let j = 0; j < SIDES; j++) {
          const a = j * Math.PI / 6, x = Math.cos(a), d = Math.sin(a);
          const other = FING[finger + Math.sign(x)];
          const shared = other && Math.abs(x) > 0.85;
          const root = shared
            ? V((P.x + other.x) / 2, -0.004 + 0.009 * Math.max(0, -d), -0.031 - d * 0.013)
            : V(P.x + x * r * 1.08, P.y + Math.abs(d) * 0.0025, P.z - d * r * 1.13);
          const next = V().fromArray(xyz, 6 * SIDES + 3 * j);
          // Taper the first phalanx away from the web.
          if (other) next.x = lerp(P.x, next.x, 0.97);
          next.toArray(xyz, 6 * SIDES + 3 * j);
          root.toArray(xyz, 3 * j);
          root.lerp(next, 0.5).toArray(xyz, 3 * (SIDES + j));
          if (shared) for (let c = 0; c < 3; c++) cols[3 * j + c] *= 0.78;
        }
      }
      // close the tip
      const tipI = xyz.length / 3; const tip = end.clone().addScaledVector(dir, rEnd * 0.9);
      xyz.push(tip.x, tip.y, tip.z); cols.push(SKIN.r, SKIN.g, SKIN.b); rough.push(1.1); uvs.push(0, (L.reduce((a, b) => a + b, 0) + rEnd) / 0.05);
      const last = (rows.length - 1) * SIDES;
      for (let j = 0; j < SIDES; j++) idx.push(last + j, tipI, last + (j + 1) % SIDES);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      if (!side) { g.scale(-1, 1, 1); flipWinding(g); }
      return { g, cols: new Float32Array(cols), rough: new Float32Array(rough) };
    }
    const at3 = (x, [y, z]) => V(x, y, z);
    for (const [i, S] of [[0, 'L'], [1, 'R']]) {
      const ha = 'hand' + S;
      const addDigit = (joints, r, L, alt, opts) => {
        const { g, cols, rough } = digit(joints, r, L, i, opts);
        const part = add('skin', g, ha, COL.skin, null, { colors: cols, roughArr: rough });
        for (let m = 0; m < 2; m++) {
          const aj = alt[m];
          if (aj) morphParts[m].set(part, digit(aj, r, L, i, opts, m === 0).g.applyMatrix4(restM[B[ha]]));
        }
        return part;
      };
      // The riding hand and bar turn together, so fit the curve once in bind space.
      const toHand = restM[B[ha]].clone().invert(), Lv = LEVER[i];
      const pulledM = new THREE.Matrix4().makeTranslation(Lv.piv.x, Lv.piv.y, Lv.piv.z)
        .multiply(new THREE.Matrix4().makeRotationAxis(Lv.n, -LEVER_PULL)).multiply(new THREE.Matrix4().makeTranslation(-Lv.piv.x, -Lv.piv.y, -Lv.piv.z));
      const bladePts = [false, true].map((pulled) => {
        const out = [];
        for (let k = 0; k <= 80; k++) {
          const p = Lv.curve.getPointAt(k / 80);
          if (pulled) p.applyMatrix4(pulledM);
          p.applyMatrix4(toHand);
          out.push([i ? p.x : -p.x, p.y, p.z]);
        }
        return out;
      });
      const bladeAt = (xc, pulled) => { // blade centre at canonical x = xc (nearest curve sample)
        let best = null;
        for (const b of bladePts[pulled ? 1 : 0]) if (!best || Math.abs(b[0] - xc) < Math.abs(best[0] - xc)) best = b;
        return [best[1], best[2]];
      };
      const fj = [];
      for (const [f, F] of FING.entries()) {
        const gap = 0.0002, start = MCP(F.a, F.R);
        const grip = [[0, 0], GR + F.r + gap];
        const drift = (k) => F.x * (1 - 0.012 * k);
        const toJ = (pts) => pts.map((p, k) => at3(drift(k), p));
        const base = wrap(start, F.L, [grip], [0.32, 0.55, 0.3], [1.6, 1.95, 1.35]);
        // The saddle flares from the index towards the little finger. Fit
        // each joint chain around the nose and the rail beneath it.
        const open = i ? [start] : null;
        if (open) {
          const flex = [[0.73, 0.48, 0.3], [0.74, 0.48, 0.3], [0.77, 0.2, 0.15], [0.57, 0.32, 0.25]][f];
          let d = palmDir;
          for (let j = 0; j < 3; j++) {
            d = rot(d, flex[j]);
            open.push([open[j][0] + d[0] * F.L[j], open[j][1] + d[1] * F.L[j]]);
          }
        }
        // Cover the lever at rest and curl around the pulled blade.
        let brake = null, reach = null;
        if (f === 0 || (i && f === 1)) {
          brake = wrap(start, F.L, [grip, [bladeAt(F.x, true), (f === 0 ? 0.0045 : 0.0031) + F.r]], [-0.8, 0.2, 0.2], [1.4, 1.9, 1.3]);
          reach = wrap(start, F.L, [grip, [bladeAt(F.x, false), (f === 0 ? 0.0059 : 0.0045) + F.r]], [-0.8, 0.2, 0.2], [1.4, 1.9, 1.3]);
        }
        fj.push({ F, base: toJ(reach || base), alt: [open && toJ(open), brake && toJ(brake)] });
      }
      roots[S] = fj.map(({ F, base, alt }, finger) => addDigit(base, F.r, F.L, alt, { finger }));
      // thumb: from the thenar pad round under the grip toward the index tip (opposed on +Z)
      const TL = [0.042, 0.031, 0.024];
      const tb = [V(-0.016, 0.058, -0.012), V(-0.032, 0.032, 0.009), V(-0.039, 0.007, 0.0275), V(-0.03, -0.016, 0.0235)];
      const to = [V(-0.016, 0.058, -0.012), V(-0.04, 0.035, 0.009), V(-0.059, 0.018, 0.016), V(-0.0686, -0.004, 0.012)];
      addDigit(tb, 0.0098, TL, [i ? to : null, null], { thumb: true });
    }
  }
  // Stitch the open palm to the four first phalanges once, after merging.
  // Sharing indices also keeps the web closed during both morphs.
  function joinKnuckles(g, list) {
    const offsets = new Map();
    let cursor = 0;
    for (const part of list) {
      offsets.set(part, cursor);
      cursor += part.attributes.position.count;
    }
    const indices = Array.from(g.index.array), weld = new Map(), seam = new Set();
    const at = j => V().fromBufferAttribute(g.attributes.position, j);
    for (const S of ['L', 'R']) {
      const f = roots[S].map(part => offsets.get(part));
      for (let k = 1; k < 4; k++) {
        for (let j = -1; j <= 1; j++) weld.set(f[k] + 6 - j, f[k - 1] + (12 + j) % 12);
      }
      // From the index edge across the pads, around the little finger
      // and back across the knuckles. Reverse the mirrored hand.
      const rim = [f[0] + 6];
      for (const start of f) rim.push(start + 7, start + 8, start + 9, start + 10);
      rim.push(f[3] + 11, f[3]);
      for (const start of f.slice().reverse()) rim.push(start + 1, start + 2, start + 3, start + 4);
      rim.push(f[0] + 5);
      if (S === 'L') {
        rim.reverse();
        rim.push(...rim.splice(0, rim.length / 2 - 1));
      }
      const last = offsets.get(palms[S]) + palms[S].attributes.position.count - armSides - 1;
      const palm = Array.from({ length: armSides + 1 }, (_, j) => last + j);
      rim.push(rim[0]);
      // Advance the side that gives the shorter diagonal.
      for (let a = 0, b = 0; a < armSides || b < rim.length - 1;) {
        const p = palm[a], q = rim[b];
        if (b === rim.length - 1 || (a < armSides && at(palm[a + 1]).distanceToSquared(at(q)) < at(rim[b + 1]).distanceToSquared(at(p)))) {
          indices.push(p, q, palm[++a]);
        } else indices.push(p, q, rim[++b]);
      }
      for (const j of palm) seam.add(j);
      for (const start of f) for (let j = 0; j < 12; j++) seam.add(start + j);
    }
    g.setIndex(indices.map(j => weld.get(j) ?? j));
    // Recompute just the join normals in bind, saddle and brake poses.
    const patch = new THREE.BufferGeometry(), triangles = [];
    const ix = g.index.array;
    for (let j = 0; j < ix.length; j += 3) {
      if (seam.has(ix[j]) || seam.has(ix[j + 1]) || seam.has(ix[j + 2])) triangles.push(ix[j], ix[j + 1], ix[j + 2]);
    }
    patch.setIndex(triangles);
    const update = (position, normal) => {
      patch.setAttribute('position', position);
      patch.computeVertexNormals();
      for (const j of seam) if (!weld.has(j)) normal.copyAt(j, patch.attributes.normal, j);
    };
    update(g.attributes.position, g.attributes.normal);
    g.morphAttributes.position.forEach((p, i) => update(p, g.morphAttributes.normal[i]));
    patch.dispose();
  }
  function flipWinding(g) {
    if (!g.index) indexify(g);
    const ix = g.index.array;
    for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
  }
  // ---- legs (trousers, continuous hip → ankle) + sneakers
  for (const S of ['L', 'R']) {
    const th = 'thigh' + S, sh = 'shin' + S, ft = 'foot' + S;
    const rings = [];
    rings.push({ m: frameAt(th, 0, -0.06, 0), shape: ellipse(0.06, 0.06), w: [[B.pelvis, 0.8], [B[th], 0.2]], v: -0.06, c: COL.trousers, r: 1 });
    for (const [y, r] of [[-0.02, 0.088], [0.05, 0.09], [0.15, 0.083], [0.27, 0.074], [0.37, 0.064], [0.41, 0.06]]) {
      rings.push({ m: frameAt(th, 0, y, 0), shape: ellipse(r, r * 0.95), w: y < 0.04 ? [[B.pelvis, 0.35], [B[th], 0.65]] : [[B[th], 1]], v: y, c: COL.trousers, r: 1 });
    }
    // knee: blended frame, with fabric folds behind
    rings.push({ m: slerpFrame(frameAt(th, 0, L1, 0), frameAt(sh, 0, 0, 0), 0.5), shape: (a) => { const back = Math.sin(a) > 0 ? 1 + 0.06 * Math.sin(6 * a) : 1; return [0.058 * Math.cos(a), 0.06 * back * Math.sin(a)]; }, w: [[B[th], 0.5], [B[sh], 0.5]], v: L1, c: COL.trousers, r: 1 });
    for (const [y, r] of [[0.04, 0.058], [0.13, 0.06], [0.22, 0.056], [0.32, 0.051], [0.39, 0.05], [0.425, 0.052], [0.43, 0.04]]) {
      rings.push({ m: frameAt(sh, 0, y, 0), shape: (a) => { const f = y > 0.3 ? 1 + 0.05 * Math.sin(5 * a + y * 25) : 1; return [r * f * Math.cos(a), r * f * Math.sin(a)]; }, w: [[B[sh], 1]], v: L1 + y, c: COL.trousers, r: 1 });
    }
    rings.push({ m: frameAt(sh, 0, 0.44, 0), shape: ellipse(0.004, 0.004), w: [[B[sh], 1]], v: L1 + 0.44, c: COL.trousers, r: 1 });
    ringMesh('cloth', rings, 22, { uvScale: 0.05 });
    // ankle (sock) bridging shin → foot
    tube('cloth', ft, V(0, -0.02, 0.005), V(0, 0.05, 0.005), 0.034, 0x2a2a2a, 14);
    // sneaker: lofted from heel to toe (foot frame: ankle origin, toes −z, sole at y ≈ −0.072)
    const rs = [];
    const prof = [[0.075, 0.03, 0.05], [0.06, 0.042, 0.085], [0.03, 0.046, 0.1], [-0.02, 0.048, 0.095], [-0.07, 0.05, 0.07], [-0.12, 0.048, 0.055], [-0.16, 0.042, 0.045], [-0.185, 0.03, 0.035], [-0.195, 0.005, 0.02]];
    for (const [z, w, h] of prof) {
      const yc = -0.075 + h / 2;
      const m = frameAt(ft, 0, yc, z, new THREE.Matrix4().makeRotationX(Math.PI / 2));
      rs.push({ m, shape: (a) => { const c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(c) * Math.abs(c) ** 0.7, (h / 2) * Math.sign(s) * Math.abs(s) ** 0.8]; },
        w: [[B[ft], 1]], v: z, r: 1, c: (a) => (Math.sin(a) > 0.72 ? COL.sole : COL.shoe) });
    }
    ringMesh(RB, rs, 20, { uvScale: 0.04, flip: true });
    // laces strip
    rbox(RB, ft, V(0, -0.02, -0.06), 0.035, 0.01, 0.08, 0xcfcdc7, new THREE.Euler(0.35, 0, 0), { rough: 1.1 });
  }

  // ------------------------------------------------------------------ merge into skinned meshes
  const skeleton = new THREE.Skeleton(bones, restM.map((m) => m.clone().invert()));
  // skin: wrap diffuse with a warm terminator (cheap subsurface look: light bleeds red past the shadow line)
  const SSS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    // Wrapping the shared irradiance also feeds grazing GGX and sheen at dotNL = 0.
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 );
    vec3 skinWrap = vec3( 0.24, 0.085, 0.04 ) * ( wrapNL - dotNL ) * directLight.color;
    reflectedLight.directDiffuse += ( irradiance + skinWrap ) * diffuseBRDF`);
  const withRough = (m, skin = false) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough;\nvarying float vRough;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * vRough, 0.04, 1.0);');
      if (skin) {
        // A screen-space random rotation leaves a visible grid on nearby hands
        // in penumbra. Use a stable disk on skin only, preserving all five taps.
        const shadows = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
          'interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.4 * PI2');
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', SSS)
          .replace('#include <shadowmap_pars_fragment>', shadows);
      }
    };
    m.customProgramCacheKey = () => (skin ? 'bike-rough-skin' : 'bike-rough');
    return m;
  };
  // fine skin micro-relief (pores / creases), generated: tiling normal map, metric UVs (1 unit = 5 cm)
  function skinNormalMap() {
    const N = 128, h = new Float32Array(N * N);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 900; k++) { // pores: small dimples
      const cx = rnd() * N, cy = rnd() * N, r = 0.8 + rnd() * 1.2, d = 0.4 + rnd() * 0.6;
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
        const px = ((Math.floor(cx) + x) % N + N) % N, py = ((Math.floor(cy) + y) % N + N) % N;
        h[py * N + px] -= d * Math.exp(-(x * x + y * y) / (r * r));
      }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += 0.25 * Math.sin((x + 0.3 * y) * 0.35) * Math.sin(y * 0.07); // faint lines
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      const l = Math.hypot(dx, dy, 2);
      const i = (y * N + x) * 4;
      data[i] = 128 - 127 * dx / l; data[i + 1] = 128 - 127 * dy / l; data[i + 2] = 127 + 128 * 2 / l; data[i + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1.5); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }
  const mats = {
    paint: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.12 })),
    metal: withRough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 1.0 })),
    rubber: withRough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 })),
    cloth: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, sheen: 0.3, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x9a9a9a) })),
    skin: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.64, metalness: 0, sheen: 0.04, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xd9785a),
      specularIntensity: 0.38, normalMap: skinNormalMap(), normalScale: new THREE.Vector2(0.35, 0.35) }), true),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  let triangles = 0;
  const meshes = [], standIn = []; // standIn: [mesh, index count of the bike's own parts]
  const ATTRS = [['position', 3, Float32Array], ['normal', 3, Float32Array], ['uv', 2, Float32Array], ['color', 3, Float32Array],
    ['rough', 1, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]];
  for (const [key, list] of Object.entries(parts)) {
    if (!list.length) continue;
    let nv = 0, ni = 0;
    const counts = list.map((g) => g.index.count);
    for (const g of list) { if (!g.attributes.normal) g.computeVertexNormals(); nv += g.attributes.position.count; ni += g.index.count; }
    const arrs = Object.fromEntries(ATTRS.map(([n, s, T]) => [n, new T(nv * s)]));
    const index = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const g of list) {
      const n = g.attributes.position.count;
      for (const [name, s] of ATTRS) {
        const a = g.attributes[name];
        for (let i = 0; i < n * s; i++) arrs[name][vo * s + i] = a.array[i] ?? 0;
        if (a.itemSize !== s) throw new Error(`attr ${name}`);
      }
      const ia = g.index.array;
      for (let i = 0; i < ia.length; i++) index[io + i] = ia[i] + vo;
      vo += n; io += ia.length;
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    for (const [name, s, T] of ATTRS) g.setAttribute(name, T === Uint16Array ? new THREE.Uint16BufferAttribute(arrs[name], s) : new THREE.BufferAttribute(arrs[name], s));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    if (key === 'skin') {
      // hand morphs (bind space): 0 = open hand on the saddle (right), 1 = index + middle on the brake blades
      for (const attr of ['position', 'normal']) {
        g.morphAttributes[attr] = morphParts.map((alts) => {
          const target = g.attributes[attr].clone();
          let offset = 0;
          for (const part of list) {
            const alt = alts.get(part);
            if (alt) target.array.set(alt.attributes[attr].array, offset);
            offset += part.attributes[attr].array.length;
          }
          return target;
        });
      }
      joinKnuckles(g, list);
    }
    triangles += g.index.count / 3;
    const mesh = new THREE.SkinnedMesh(g, mats[key]);
    mesh.name = `bike-${key}`;
    mesh.castShadow = key !== 'glow';
    mesh.receiveShadow = key !== 'glow';
    mesh.frustumCulled = false;
    leanG.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    if (key === 'skin') skinMesh = mesh;
    meshes.push(mesh);
    let own = 0;
    for (let i = 0; i < bikeParts[key]; i++) own += counts[i];
    if (own < g.index.count) standIn.push([mesh, own]);
  }

  /** The person of rider/ takes the place of the stand-in (called by rider/index.js; also by the pipeline and tests). */
  function setRider(rest) {
    riderPose = rest ? createRiderPose(THREE, rest) : null;
    return riderPose;
  }
  rider = createRider(THREE, {
    parent: leanG, cloth: mats.cloth, paint: mats.paint, setRider,
    swap() {
      for (const [mesh, own] of standIn) { if (own) mesh.geometry.setDrawRange(0, own); else { mesh.visible = false; mesh.geometry.dispose(); } }
    },
  });

  // ------------------------------------------------------------------ textures (after `ready`, browser only)
  let disposed = false;
  const later = (mat, set, normalScale) => pbrMaps(null, mat, set, {
    slots: ['map', 'normalMap', 'roughnessMap'],
    start: false,
    apply: (r) => { if (r.maps.normalMap) mat.normalScale.set(normalScale, normalScale); },
  });
  const textureLoads = [later(mats.cloth, 'rider-cloth', 0.9), later(mats.rubber, 'bike-leather', 0.5)];
  function loadTextures() {
    if (disposed || typeof window === 'undefined') return;
    if (!window.__game?.ready) { setTimeout(loadTextures, 700); return; }
    for (const load of textureLoads) load();
  }
  loadTextures();

  return {
    object3D: root,
    update: pose,
    stats: { triangles, drawCalls: meshes.length + 1 + rider.meshes.length, bones: bones.length },
    rider, setRider,
    getEye(out = new THREE.Vector3()) {
      // head bone rotation + translation only: the first-person scale (1e-3) on the head must never move the eye
      const head = bones[B.head];
      leanG.updateWorldMatrix(true, false);
      if (rider.on) return leanG.localToWorld(riderPose.eye(out)); // the person's own eyes
      return leanG.localToWorld(out.set(0, 0.15, -0.01).applyQuaternion(head.quaternion).add(head.position));
    },
    /** Where the back wheel stands. */
    getRear(out = new THREE.Vector3()) { pitchG.updateWorldMatrix(true, false); return pitchG.localToWorld(out.set(0, 0, RA.z)); },
    /** The middle of the handlebar, where the bike leans to. */
    getBar(out = new THREE.Vector3()) { leanG.updateWorldMatrix(true, false); return leanG.localToWorld(out.copy(STEM)); },
    setFirstPerson(v, camera, inChest) { rider.setFirstPerson(!!v, camera, inChest); anim.fp = !!v; for (const b of FP_HIDE) bones[b].scale.setScalar(anim.fp ? 1e-3 : 1); },
    dispose() {
      disposed = true;
      rider.dispose(); screen.dispose();
      for (const m of meshes) { m.geometry.dispose(); m.removeFromParent(); }
      mats.skin.normalMap?.dispose();
      for (const m of Object.values(mats)) m.dispose();
      skeleton.dispose();
    },
  };
}

export default createBikeModel;

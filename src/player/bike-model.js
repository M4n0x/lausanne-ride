// City e-bike + rider (wave 5, photoreal). Owner: bike-model agent.
//   createBikeModel(THREE) -> { object3D, update(state, dt), dispose(), getEye(out), setFirstPerson(bool), stats }
//
// Model space: metres, forward = −z, up = +y, origin = tyre contact point midway between the wheels.
// The player positions/yaws object3D; update() animates pitch (rotation.x = +pitch), lean
// (rotation.z = −lean), wheel spin (−wheelAngle), steering (fork + bar about the real head-tube axis),
// cranks (pedalPhase), legs (2-bone IK, feet on pedals), arms (IK to the wrists; hands are rigid on the
// grips), torso effort lean, brake pose (state.braking when present, else inferred from deceleration
// beyond the natural slope/drag one), the left foot down when stopped, and a push pose (state.pushing:
// rider walks on the left, left hand on the bar, right hand on the saddle, distance-driven step cycle,
// bike upright; 0.3 s blend).
//
// Rendering: ONE 22-bone skeleton drives 6 SkinnedMeshes (one per material → 6 draw calls):
//   paint  (MeshPhysical, clearcoat: frame, fork, fenders, helmet, lamp bodies)
//   metal  (chrome / brushed alu / steel: bar, spokes, rims, chain, rotors)
//   rubber (tyres, grips, saddle, pedals, shoes, cables — leather-grain normal map)
//   cloth  (shirt, trousers, backpack — woven-cotton normal map + sheen)
//   skin   (arms, hands, neck, head, hair)
//   glow   (lamp lenses only)
// The body is continuous skinned geometry (rings swept along the limbs, blended weights across hips,
// knees, shoulders, elbows, wrists, neck) bound in the riding rest pose. Bike parts are rigid (weight 1),
// cables blend from the steering to the frame. Per-vertex colour × neutral texture, per-vertex roughness
// (attribute `rough`, injected into the standard shader). Texture sets (public/data/materials/
// rider-cloth, bike-leather; CC0 ambientCG) load after `ready`; flat shading until then.

import { loadPbrSet } from '../core/pbr.js';

const WB = 0.55;   // half wheelbase
const WR = 0.35;   // wheel radius (28" × 1.6")
const CR = 0.17;   // crank length

const BONES = ['frame', 'steer', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR', 'pelvis', 'torso', 'head',
  'upperL', 'foreL', 'upperR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'handL', 'handR'];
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
  root.add(pitchG); pitchG.add(leanG);

  // ------------------------------------------------------------------ key points (model space)
  const RA = V(0, WR, WB), FA = V(0, WR, -WB);
  const BB = V(0, 0.28, 0.12);
  const ST = V(0, 0.78, 0.275);
  const HT_T = V(0, 0.86, -0.365), HT_B = V(0, 0.70, -0.415);
  const AX = new THREE.Vector3().subVectors(HT_T, HT_B).normalize(); // steering axis (up)
  const STEM = HT_T.clone().addScaledVector(AX, 0.1);
  // grips: centre + axis (outward along the swept-back bar end)
  const GRIP = [V(-0.272, 1.005, -0.244), V(0.272, 1.005, -0.244)];
  const GRIP_AX = [V(-0.057, 0.003, 0.094).normalize(), V(0.057, 0.003, 0.094).normalize()];
  const SADDLE = V(0, 0.958, 0.33);
  const SADDLE_HAND = V(0.0, 1.0, 0.235);
  const SADDLE_AX = V(0, 0, 1);
  const HIP = V(0, 1.03, 0.31);
  const L1 = 0.44, L2 = 0.445;               // thigh, shin (knee → ankle)
  const UA = 0.285, FA_LEN = 0.255;          // upper arm, forearm (elbow → wrist)
  const WRIST = 0.075;                       // grip centre → wrist (hand frame +y)
  const ANKLE_OFF = V(0, 0.072, 0.07);       // pedal spindle → ankle (foot frame)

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
  const hY = V(), hX = V(), hZ = V();
  function handFrame(out, i, centre, axis, toward) {
    hX.copy(axis); if (i === 0) hX.negate();
    hY.subVectors(toward, centre); hY.addScaledVector(hX, -hY.dot(hX));
    if (hY.lengthSq() < 1e-8) hY.set(0, 1, 0);
    hY.normalize();
    hZ.crossVectors(hX, hY);
    return out.makeBasis(hX, hY, hZ).setPosition(centre);
  }

  const FP_HIDE = [B.head, B.torso, B.upperL, B.upperR];
  const anim = { effort: 0, brake: 0, foot: 0, push: 0, walk: 0, walkAmp: 0, prevSpeed: null, look: 0, fp: false, t: 0 };
  const hipJ = [V(), V()], ankle = [V(), V()], knee = V(), pedal = V(), sho = V(), elbow = V(), wrist = V(), gnd = V();
  const hip = V(), pushHip = V(), walkAnk = V(), gC = V(), gA = V(), shoTmp = V();
  const kneeHint = [V(-0.12, 0.25, -1), V(0.12, 0.25, -1)];
  const elbowHint = [V(-0.7, -0.45, 0.45), V(0.7, -0.45, 0.45)];
  const pushElbowHint = [V(-0.5, -0.6, 0.3), V(-0.2, -0.6, 0.5)];
  const rotOnly = new THREE.Matrix3();

  function pose(state = {}, dt = 0) {
    dt = clamp(fin(dt), 0, 0.25);
    const speed = fin(state.speed), slope = clamp(fin(state.slope), -2, 2);
    const grounded = state.grounded !== false;
    const ph = fin(state.pedalPhase), wa = fin(state.wheelAngle);
    const steer = clamp(fin(state.steer), -1, 1);
    const pushing = state.pushing === true;
    const k = (rate) => 1 - Math.exp(-rate * dt);

    anim.push = clamp(anim.push + (pushing ? 1 : -1) * dt / 0.3, 0, 1);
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
    const stopped = !pushing && Math.abs(speed) < 0.25 && fin(state.stopTimer) > 0.35 && !state.pedalling && grounded;
    const effortT = state.pedalling && !pushing ? clamp(0.35 + slope * 4 + (state.boosting ? 0.35 : 0), 0, 1) : 0;
    anim.effort += (effortT - anim.effort) * k(3);
    anim.brake += (braking - anim.brake) * k(braking ? 10 : 3);
    anim.foot += ((stopped ? 1 : 0) - anim.foot) * k(stopped ? 4 : 9);
    anim.look += (steer * 0.35 - anim.look) * k(4);
    anim.walk = (anim.walk + Math.min(Math.abs(speed), 3) * dt * (2 * Math.PI / 1.3)) % (2 * Math.PI * 1000);
    anim.walkAmp += (clamp(Math.abs(speed) / 0.8, 0, 1) - anim.walkAmp) * k(6);
    anim.t += dt;
    const E = anim.effort, BR = anim.brake, F = anim.foot * (1 - PU), RI = 1 - PU;
    const pitch = clamp(fin(state.pitch), -0.7, 0.7);

    const tilt = 0.16 * F;
    pitchG.rotation.x = pitch - 0.025 * BR;
    leanG.rotation.z = (-clamp(fin(state.lean), -0.7, 0.7) + tilt) * RI;

    setBone(B.frame, m4.identity());
    const delta = steer * 0.6 / (1 + (speed / 6) ** 2);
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
    const ang = ((60 - 15 * E + 7 * BR + 6 * F) * RI + 78 * PU) * Math.PI / 180;
    const bob = 0.01 * E * Math.abs(Math.sin(ph));
    hip.set(0, HIP.y - 0.045 * F + bob, HIP.z + 0.035 * BR - 0.1 * F);
    pushHip.set(-0.42, 0.93 + 0.018 * WA * Math.abs(Math.cos(W)), 0.05);
    hip.lerp(pushHip, PU);
    hip.y += 0.1 * Math.sin(Math.PI * PU);
    const upright = -pitch * PU;
    pelvisM.makeTranslation(hip.x, hip.y, hip.z).multiply(mA.makeRotationX(upright - 0.2 * RI))
      .multiply(mB.makeRotationY(-0.2 * PU + 0.1 * WA * PU * Math.sin(W) + 0.05 * E * RI * Math.sin(ph)));
    setBone(B.pelvis, pelvisM);
    torsoM.makeTranslation(hip.x, hip.y, hip.z)
      .multiply(mA.makeRotationX(upright))
      .multiply(mB.makeRotationY(0.05 * E * Math.sin(ph) - 0.35 * PU))
      .multiply(m4.makeRotationZ(0.04 * E * Math.cos(ph) + 0.08 * F));
    torsoM.multiply(m4.makeRotationX(-(Math.PI / 2 - ang)));
    setBone(B.torso, torsoM);
    m4.copy(torsoM).multiply(mA.makeTranslation(0, 0.52, 0))
      .multiply(mB.makeRotationX((Math.PI / 2 - ang) * 0.8 - 0.05));
    m4.multiply(mA.makeRotationY(-anim.look * RI + 0.3 * PU));
    setBone(B.head, m4);

    // legs
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      hipJ[i].set(0.088 * s, -0.01, 0).applyMatrix4(pelvisM);
      pedal.set(0, BB.y + CR * s * Math.cos(ph), BB.z - CR * s * Math.sin(ph));
      const alpha = ph + (s < 0 ? Math.PI : 0);
      let fp = -0.03 + 0.13 * Math.cos(alpha - 0.5);
      pedal.x = 0.145 * s;
      setBone(i === 0 ? B.pedalL : B.pedalR, m4.makeTranslation(pedal.x - 0.03 * s, pedal.y, pedal.z).multiply(mA.makeRotationX(fp)));
      ankle[i].copy(ANKLE_OFF).applyAxisAngle(XF, fp).add(pedal);
      if (i === 0 && F > 0.001) {
        gnd.set(-0.36, 0, -0.02).applyAxisAngle(Z_AXIS, -leanG.rotation.z);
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
      if (i === 1 && PU > 0.001) { gC.lerp(SADDLE_HAND, PU); gA.lerp(SADDLE_AX, PU).normalize(); }
      shoTmp.copy(sho).add(vT.set(0, 0.05, 0.08));
      handFrame(handMs[i], i, gC, gA, shoTmp);
      setBone(i === 0 ? B.handL : B.handR, handMs[i]);
      wrist.set(0, WRIST, 0.012).applyMatrix4(handMs[i]);
      vT.copy(elbowHint[i]).lerp(pushElbowHint[i], PU);
      ik(sho, wrist, UA, FA_LEN, vT, elbow);
      setBone(i === 0 ? B.upperL : B.upperR, aim(m4, sho, vT.subVectors(elbow, sho)));
      setBone(i === 0 ? B.foreL : B.foreR, aim(m4, elbow, vT.subVectors(wrist, elbow)));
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
  tube(MT, 'frame', ST, V(0, 0.925, 0.32), 0.0135, COL.chrome, 16, 0.0135, { rough: 0.35 });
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
    for (const s of [-1, 1]) {
      curve(MT, 'frame', [V(0.03 * s, 0.94, 0.21), V(0.035 * s, 0.925, 0.3), V(0.045 * s, 0.93, 0.42)], 0.0035, COL.steel, 10, 6);
      add(MT, new THREE.TorusGeometry(0.016, 0.004, 6, 16, Math.PI * 5).scale(1, 1, 1).rotateX(Math.PI / 2), 'frame', COL.chrome, // springs
        new THREE.Matrix4().makeTranslation(0.045 * s, 0.915, 0.43), { rough: 0.3 });
    }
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
  curve(MT, 'steer', [V(-0.3, 1.005, -0.2), V(-0.27, 1.005, -0.25), V(-0.2, 1.0, -0.335), V(-0.08, 0.993, -0.383), V(0, 0.99, -0.388),
    V(0.08, 0.993, -0.383), V(0.2, 1.0, -0.335), V(0.27, 1.005, -0.25), V(0.3, 1.005, -0.2)], 0.0111, COL.chrome, 48, 12, { rough: 0.25 });
  for (const [i, s] of [[0, -1], [1, 1]]) {
    // ergonomic grip: palm wing on the outside-top
    const a = GRIP[i].clone().addScaledVector(GRIP_AX[i], -0.06), b = GRIP[i].clone().addScaledVector(GRIP_AX[i], 0.065);
    add(RB, new THREE.CapsuleGeometry(0.0165, a.distanceTo(b) - 0.03, 4, 16), 'steer', COL.leather, between(a, b), { rough: 0.6, uv: [2, 4] });
    rbox(RB, 'steer', GRIP[i].clone().addScaledVector(GRIP_AX[i], 0.02).add(V(0.012 * s, 0.006, 0.0)), 0.05, 0.02, 0.09, COL.leather,
      new THREE.Euler(0, Math.atan2(GRIP_AX[i].x, GRIP_AX[i].z), 0), { rough: 0.6 });
    // brake lever + clamp + hydraulic reservoir
    const lp = GRIP[i].clone().addScaledVector(GRIP_AX[i], -0.085);
    rbox(MT, 'steer', lp.clone().add(V(0, 0.012, 0)), 0.03, 0.03, 0.04, COL.black, null, { rough: 1.6 });
    curve(MT, 'steer', [lp.clone().add(V(0, 0.0, -0.025)), lp.clone().add(V(0.05 * s, -0.005, -0.04)), lp.clone().add(V(0.1 * s, -0.006, -0.03))], 0.0045, COL.alu, 10, 6, { rough: 1.2 });
  }
  ball(MT, 'steer', V(-0.17, 1.018, -0.355), 0.024, 0.014, 0.024, COL.chrome, 16, 8, { rough: 0.25 }); // bell
  rbox(RB, 'steer', V(-0.06, 1.02, -0.39), 0.05, 0.018, 0.035, COL.plastic, new THREE.Euler(-0.4, 0, 0), { rough: 0.5 }); // display
  box('glow', 'steer', V(-0.06, 1.0295, -0.385), 0.036, 0.0015, 0.022, 0x3b5f6b, new THREE.Euler(-0.4, 0, 0));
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
    const NT = 96;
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
    ringMesh(RB, rings, 14, { uvScale: 0.03 });
    // rim: box-section, braking flank
    add(MT, new THREE.TorusGeometry(WR - 0.045, 0.01, 8, 96).rotateY(Math.PI / 2).scale(1.9, 1, 1), bone, COL.alu, null, { rough: 1.3 });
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

  // ================================================================== RIDER
  // ---- torso (pelvis → shoulders), shirt above the belt, trousers below
  {
    const T = (y) => frameAt('torso', 0, y, 0);
    const prof = [ // y, half-width, half-depth (front), half-depth (back)
      [-0.13, 0.02, 0.02, 0.02], [-0.11, 0.11, 0.08, 0.1], [-0.07, 0.165, 0.105, 0.135], [-0.02, 0.175, 0.11, 0.135],
      [0.04, 0.165, 0.105, 0.115], [0.1, 0.155, 0.105, 0.1], [0.18, 0.152, 0.11, 0.1], [0.26, 0.162, 0.12, 0.105],
      [0.34, 0.17, 0.125, 0.11], [0.41, 0.175, 0.11, 0.105], [0.45, 0.165, 0.09, 0.09], [0.485, 0.125, 0.065, 0.068],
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
        c: y < 0.055 ? COL.trousers : y < 0.085 ? COL.belt : COL.shirt,
        r: isTrousers ? 1 : 1,
      });
    }
    ringMesh('cloth', rings, 28, { uvScale: 0.05 });
  }
  // ---- backpack (small urban daypack) + straps
  {
    const g = new THREE.CapsuleGeometry(0.12, 0.17, 6, 16);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * (pos.getZ(i) < 0 ? 0.35 : 0.55));
    g.computeVertexNormals();
    add('cloth', g, 'torso', COL.pack, new THREE.Matrix4().makeScale(1.05, 1, 1).setPosition(0, 0.27, 0.155), { uv: [6, 6] });
    rbox('cloth', 'torso', V(0, 0.2, 0.235), 0.17, 0.1, 0.03, 0x262928);
    // shoulder straps: flat webbing over the shoulders, tucked under the arms (front part hugs the chest)
    for (const s of [-1, 1]) add('cloth', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.075 * s, 0.41, 0.14), V(0.09 * s, 0.472, 0.06), V(0.095 * s, 0.47, -0.02), V(0.1 * s, 0.42, -0.105), V(0.11 * s, 0.33, -0.122)], false, 'centripetal'), 20, 0.006, 6, false), 'torso', 0x1f2221, new THREE.Matrix4().makeScale(1.6, 1, 1));
  }
  // ---- neck + head (skin), hair, ears, nose; helmet (paint), sunglasses (paint)
  {
    const rings = [];
    for (const [y, r, wH] of [[0.46, 0.056, 0], [0.5, 0.055, 0.2], [0.53, 0.054, 0.5]]) rings.push({ m: frameAt('torso', 0, y, 0), shape: ellipse(r, r * 0.95), w: [[B.torso, 1 - wH], [B.head, wH]], v: y, c: COL.skin, r: 1 });
    for (const [y, r] of [[0.05, 0.053], [0.09, 0.05], [0.11, 0.04], [0.12, 0.001]]) rings.push({ m: frameAt('head', 0, y, 0.01), shape: ellipse(r, r * 0.95), w: [[B.head, 1]], v: 0.5 + y, c: COL.skin, r: 1 });
    ringMesh('skin', rings, 18, { uvScale: 0.05 });
    const g = new THREE.SphereGeometry(1, 40, 30);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // jaw narrows and comes forward below the cheekbones, chin, brow ridge, flat back of the skull
      if (y < -0.1) { const t = clamp((-0.1 - y) / 0.9, 0, 1); x *= 1 - 0.38 * t; z = z < 0 ? z * (1 - 0.1 * t) : z * (1 - 0.45 * t); }
      if (z < -0.75 && Math.abs(x) < 0.4 && y > 0.15 && y < 0.45) z -= 0.05;
      if (z > 0) z *= 0.95;
      pos.setXYZ(i, x * 0.073, y * 0.112, z * 0.095);
    }
    g.computeVertexNormals();
    add('skin', g, 'head', COL.skin, new THREE.Matrix4().makeTranslation(0, 0.145, -0.012), { rough: 1 });
    // nose
    const ng = new THREE.ConeGeometry(0.016, 0.042, 12, 1).rotateX(Math.PI * 0.62);
    add('skin', ng, 'head', COL.skin, new THREE.Matrix4().makeTranslation(0, 0.14, -0.105));
    for (const s of [-1, 1]) ball('skin', 'head', V(0.072 * s, 0.145, 0.0), 0.012, 0.028, 0.02, COL.skinDark, 12, 10);
    // lips hint
    box('skin', 'head', V(0, 0.095, -0.097), 0.03, 0.006, 0.006, 0x9c6458);
    // hair (short, visible below the helmet at the back and sides)
    const hg = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.42);
    add('skin', hg, 'head', COL.hair, new THREE.Matrix4().makeScale(0.077, 0.115, 0.1).setPosition(0, 0.15, -0.005), { rough: 1.2 });
    // helmet: shell with vents and a short visor
    const helm = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hp = helm.attributes.position;
    for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z > 0) hp.setZ(i, z * 1.05); }
    helm.computeVertexNormals();
    add(P, helm, 'head', (p) => {
      const lx = p.x / 0.09, lz = p.z / 0.118, ly = (p.y - 0.17) / 0.11;
      if (ly < 0.2) return COL.black;                                     // lower rim
      if (Math.abs(lx) < 0.12 && ly > 0.4) return COL.red;                // red centre stripe
      return COL.white;
    }, new THREE.Matrix4().makeScale(0.092, 0.11, 0.12).setPosition(0, 0.17, 0.0), { rough: 1.3 });
    rbox(P, 'head', V(0, 0.205, -0.122), 0.15, 0.012, 0.045, COL.black, new THREE.Euler(-0.3, 0, 0), { rough: 1.5 });
    for (const s of [-1, 1]) curve(RB, 'head', [V(0.08 * s, 0.19, 0.0), V(0.074 * s, 0.11, -0.02), V(0.045 * s, 0.05, -0.05), V(0, 0.04, -0.055)], 0.003, COL.black, 12, 4);
    // wrap-around sunglasses
    const sg = new THREE.CylinderGeometry(0.094, 0.094, 0.036, 32, 1, false, Math.PI * 0.62, Math.PI * 0.76);
    add(P, sg, 'head', COL.lens, new THREE.Matrix4().makeScale(0.88, 1, 1.32).setPosition(0, 0.163, -0.008), { rough: 0.15 });
    box(P, 'head', V(0, 0.176, -0.123), 0.03, 0.008, 0.01, COL.lens, null, { rough: 0.3 }); // bridge
  }
  // ---- arms (skin, continuous shoulder → wrist) + short sleeves (cloth)
  for (const S of ['L', 'R']) {
    const up = 'upper' + S, fo = 'fore' + S, ha = 'hand' + S;
    const rings = [];
    const armProf = [[-0.03, 0.03], [0.0, 0.048], [0.05, 0.047], [0.15, 0.043], [0.24, 0.038]];
    for (const [y, r] of armProf) rings.push({ m: frameAt(up, 0, y, 0), shape: ellipse(r, r * 0.92), w: y < 0.03 ? [[B.torso, 0.4], [B[up], 0.6]] : [[B[up], 1]], v: y, c: COL.skin, r: 1 });
    rings.push({ m: slerpFrame(frameAt(up, 0, UA, 0), frameAt(fo, 0, 0, 0), 0.5), shape: ellipse(0.036, 0.034), w: [[B[up], 0.5], [B[fo], 0.5]], v: UA, c: COL.skin, r: 1 });
    for (const [y, r, rz] of [[0.05, 0.04, 0.036], [0.12, 0.037, 0.032], [0.2, 0.029, 0.024], [0.24, 0.026, 0.02]]) rings.push({ m: frameAt(fo, 0, y, 0), shape: ellipse(r, rz), w: [[B[fo], 1]], v: UA + y, c: COL.skin, r: 1 });
    rings.push({ m: frameAt(fo, 0, FA_LEN + 0.005, 0), shape: ellipse(0.027, 0.019), w: [[B[fo], 0.5], [B[ha], 0.5]], v: UA + FA_LEN, c: COL.skin, r: 1 });
    rings.push({ m: frameAt(fo, 0, FA_LEN + 0.03, 0), shape: ellipse(0.006, 0.006), w: [[B[ha], 1]], v: UA + FA_LEN + 0.03, c: COL.skin, r: 1 });
    ringMesh('skin', rings, 16, { uvScale: 0.05 });
    // sleeve: loose, ends above the elbow with a hem
    const sl = [];
    for (const [y, r] of [[-0.04, 0.048], [0.0, 0.056], [0.05, 0.056], [0.11, 0.055], [0.13, 0.056], [0.135, 0.046]]) {
      sl.push({ m: frameAt(up, 0, y, 0), shape: (a) => { const f = 1 + 0.04 * Math.sin(5 * a + y * 30); return [r * f * Math.cos(a), r * 0.95 * f * Math.sin(a)]; }, w: y < 0.03 ? [[B.torso, 0.45], [B[up], 0.55]] : [[B[up], 1]], v: y, c: COL.shirt, r: 1 });
    }
    ringMesh('cloth', sl, 18, { uvScale: 0.05 });
  }
  // ---- hands: palm wrapped around the grip, four curled fingers, thumb (hand-local: X along the grip)
  for (const [i, S] of [[0, 'L'], [1, 'R']]) {
    const ha = 'hand' + S;
    const mir = i === 0 ? new THREE.Matrix4().makeScale(-1, 1, 1) : null; // mirrored left hand
    const addH = (geo, m) => {
      if (mir) { geo.applyMatrix4(m || new THREE.Matrix4()); geo.applyMatrix4(mir); flipWinding(geo); add('skin', geo, ha, COL.skin, null); }
      else add('skin', geo, ha, COL.skin, m || null);
    };
    // palm: flattened rounded block between the wrist and the grip
    const pg = new THREE.CapsuleGeometry(0.03, 0.035, 6, 16);
    addH(pg, new THREE.Matrix4().makeScale(1.3, 1.0, 0.62).setPosition(0, 0.038, 0.012));
    // fingers: arcs around the grip axis (X), from the palm side over the top/front and underneath
    const gr = 0.0165 + 0.0095;
    for (let f = 0; f < 4; f++) {
      const x = -0.03 + f * 0.0195, r = 0.0095 - (f === 3 ? 0.0015 : 0);
      const arc = new Arc(V(0, 0, 0), gr, Math.PI / 2 - 0.3, Math.PI / 2 - 0.3 - (Math.PI * 1.25 - f * 0.05), 0);
      // Arc param: (y = R sin a, z = −R cos a) — rotate into hand space where Y points to the wrist
      const g = new THREE.TubeGeometry(arc, 14, r, 10, false);
      addH(g, new THREE.Matrix4().makeTranslation(x, 0, 0));
      addH(new THREE.SphereGeometry(r, 10, 8), new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(new THREE.Matrix4().makeTranslation(...arc.getPoint(1).toArray())));
    }
    // thumb: from the palm's inner side around the other way
    const th = new THREE.CatmullRomCurve3([V(-0.04, 0.045, -0.015), V(-0.045, 0.025, -0.03), V(-0.035, 0.004, -0.032), V(-0.022, -0.012, -0.025)], false, 'centripetal');
    addH(new THREE.TubeGeometry(th, 12, 0.0105, 10, false));
    addH(new THREE.SphereGeometry(0.0105, 10, 8), new THREE.Matrix4().makeTranslation(-0.022, -0.012, -0.025));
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
  const withRough = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough;\nvarying float vRough;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * vRough, 0.04, 1.0);');
    };
    m.customProgramCacheKey = () => 'bike-rough';
    return m;
  };
  const mats = {
    paint: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.12 })),
    metal: withRough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 1.0 })),
    rubber: withRough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0 })),
    cloth: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, sheen: 0.3, sheenRoughness: 0.85, sheenColor: new THREE.Color(0x9a9a9a) })),
    skin: withRough(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffd9c8), clearcoat: 0.08, clearcoatRoughness: 0.5 })),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  let triangles = 0;
  const meshes = [];
  const ATTRS = [['position', 3, Float32Array], ['normal', 3, Float32Array], ['uv', 2, Float32Array], ['color', 3, Float32Array],
    ['rough', 1, Float32Array], ['skinIndex', 4, Uint16Array], ['skinWeight', 4, Float32Array]];
  for (const [key, list] of Object.entries(parts)) {
    if (!list.length) continue;
    let nv = 0, ni = 0;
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
    triangles += ni / 3;
    const mesh = new THREE.SkinnedMesh(g, mats[key]);
    mesh.name = `bike-${key}`;
    mesh.castShadow = key !== 'glow';
    mesh.receiveShadow = key !== 'glow';
    mesh.frustumCulled = false;
    leanG.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    meshes.push(mesh);
  }

  // first-person eye anchor (head bone)
  const eye = new THREE.Object3D();
  eye.position.set(0, 0.15, -0.01);
  bones[B.head].add(eye);

  // ------------------------------------------------------------------ textures (after `ready`, browser only)
  let disposed = false;
  const texCtx = { THREE, renderer: null };
  function loadTextures() {
    if (disposed || typeof window === 'undefined') return;
    if (!window.__game?.ready) { setTimeout(loadTextures, 700); return; }
    const apply = (mat, set, repeat, normalScale) => loadPbrSet(texCtx, set, { repeat }).then((r) => {
      if (!r || disposed) return;
      const { map, normalMap, roughnessMap } = r.maps;
      Object.assign(mat, { map, normalMap: normalMap || null, roughnessMap: roughnessMap || null });
      if (normalMap) mat.normalScale.set(normalScale, normalScale);
      mat.needsUpdate = true;
    }).catch(() => {});
    apply(mats.cloth, 'rider-cloth', [1, 1], 0.9);
    apply(mats.rubber, 'bike-leather', [1, 1], 0.5);
  }
  loadTextures();

  return {
    object3D: root,
    update: pose,
    stats: { triangles, drawCalls: meshes.length, bones: bones.length },
    getEye(out = new THREE.Vector3()) {
      root.updateWorldMatrix(true, true);
      return eye.getWorldPosition(out);
    },
    setFirstPerson(v) { anim.fp = !!v; for (const b of FP_HIDE) bones[b].scale.setScalar(anim.fp ? 1e-3 : 1); },
    dispose() {
      disposed = true;
      for (const m of meshes) { m.geometry.dispose(); m.removeFromParent(); }
      for (const m of Object.values(mats)) m.dispose();
      skeleton.dispose();
    },
  };
}

export default createBikeModel;

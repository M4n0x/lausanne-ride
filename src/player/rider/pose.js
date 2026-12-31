// The rider's pose: joint positions and rotations of a real person's skeleton (56 bones, fingers included) for the
// state bike-model.js works out each frame. Owner: people agent. Node-safe, allocation-free per frame.
//
// rest = { bones, joints [[x, y, z] …] of the A-pose (x = right, facing −z, metres), grip (pipeline/rider/grip.py) }.
// A bone's rotation q is measured from the A-pose in world axes, so a vertex v of the A-pose goes to q·(v − joint) + p.
// Limbs are solved with the person's own lengths: hips on the saddle, soles on the pedals, palms on the grips.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180;

/** Pedal spindle → ankle with the foot level: ball of the foot a little ahead of the spindle, sole on the pedal's pins. */
const SOLE = 0.121, SOLE_FLAT = 0.111;
const ANKLE_UP = 0.121, ANKLE_BACK = 0.104, PEDAL_X = 0.138;
/** Foot pitch (rad, toes up = +) over the crank angle of that foot (0 = top). */
export const footPitch = (alpha) => -0.19 + 0.13 * Math.cos(alpha - 0.5);
export const WALK_STEP = 1.15; // m per walk cycle
/** Straightest knee of a leg that carries weight: 14° from straight. */
const KNEE_MIN = 14 * D2R;
/** Blinks: seconds between them (irregular), and how long one takes. */
const BLINK_EVERY = 3.7, BLINK_FOR = 0.17, LID_TURN = 0.7;

export function createRiderPose(THREE, rest) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
  const names = rest.bones, N = names.length, I = Object.fromEntries(names.map((n, i) => [n, i]));
  const J = rest.joints.map((j) => V(...j));
  const p = names.map(() => V()), q = names.map(() => Q()), M = names.map(() => new THREE.Matrix4());
  const off = (a, b) => V().subVectors(J[I[b]], J[I[a]]); // bone a → bone b in the A-pose
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), ONE = V(1, 1, 1);
  const m = new THREE.Matrix4(), qa = Q(), qb = Q(), qc = Q(), va = V(), vb = V(), vc = V(), vd = V(), ve = V();
  const frame = (out, dir, hinge) => { // Y = along the limb, X = its hinge
    vb.copy(dir).normalize(); va.copy(hinge).addScaledVector(vb, -hinge.dot(vb)).normalize(); vc.crossVectors(va, vb);
    return out.setFromRotationMatrix(m.makeBasis(va, vb, vc));
  };
  const follow = (b, a) => p[I[b]].copy(chainOff[b]).applyQuaternion(q[I[a]]).add(p[I[a]]);
  const chainOff = {};
  const link = (b, a) => { chainOff[b] = off(a, b); };
  if (I['L Lid'] !== undefined) { link('L Lid', 'Head'); link('R Lid', 'Head'); }
  link('Spine', 'Pelvis'); link('Spine1', 'Spine'); link('Spine2', 'Spine1'); link('Neck', 'Spine2'); link('Head', 'Neck');

  const side = ['L', 'R'].map((s, k) => {
    const n = (b) => I[`${s} ${b}`], sg = k ? 1 : -1;
    link(`${s} Clavicle`, 'Spine2'); link(`${s} UpperArm`, `${s} Clavicle`); link(`${s} Thigh`, 'Pelvis');
    const u = off(`${s} UpperArm`, `${s} Forearm`), f = off(`${s} Forearm`, `${s} Hand`), t = off(`${s} Thigh`, `${s} Calf`), c = off(`${s} Calf`, `${s} Foot`);
    const hingeA = V().crossVectors(u, f).normalize(); // elbow: closing turns the forearm about + this
    const hingeK = V(1, 0, 0);
    const fingers = rest.grip.fingers.map((b, i) => ({ i: n(b), par: i % 3 ? n(rest.grip.fingers[i - 1]) : n('Hand'), off: off(i % 3 ? `${s} ${rest.grip.fingers[i - 1]}` : `${s} Hand`, `${s} ${b}`) }));
    const quat = (a) => (k ? Q().set(...a) : Q().set(a[0], -a[1], -a[2], a[3])); // the left hand is the mirror image
    const P = rest.grip.poses, w = rest.grip.wrist;
    return {
      s, sg, UA: u.length(), FA: f.length(), L1: t.length(), L2: c.length(),
      clav: n('Clavicle'), upper: n('UpperArm'), upperT: n('UpperTwist'), fore: n('Forearm'), foreT: n('ForeTwist'), hand: n('Hand'),
      thigh: n('Thigh'), calf: n('Calf'), foot: n('Foot'), toe: n('Toe0'), toeOff: off(`${s} Foot`, `${s} Toe0`),
      u0: frame(Q(), u, hingeA).invert(), f0: frame(Q(), f, hingeA).invert(), t0: frame(Q(), t, hingeK).invert(), c0: frame(Q(), c, hingeK).invert(),
      uDir: u.clone().normalize(), fDir: f.clone().normalize(),
      wrist: V(w[0] * sg, w[1], w[2]), palm: quat(rest.grip.hand),
      fingers, poses: { grip: P.grip.map(quat), open: P.open.map(quat) },
      // braking: rotations of the fingers that take the lever (index into `fingers`), one set per step of the way
      reach: P.reach ? { at: P.reach.at, roll: P.reach[s].roll, joints: P.reach[s].joints, keys: P.reach[s].keys.map((k) => k.map(quat)) } : null, lid: I[`${s} Lid`],
      elbowHint: V(0.42 * sg, -0.5, 0.62), pushHint: k ? V(0.1, -0.5, 0.9) : V(-0.2, -0.7, 0.6), kneeHint: V(0.1 * sg, 0.25, -1),
      sho: V(), elbow: V(), wr: V(), ankle: V(), knee: V(), fp: 0, turnOut: 0, cross: 0, reach2: 0, roll0: 0, step: 0, part: 0, last: [Q(), Q(), Q(), Q(), Q()], arm: [],
    };
  });
  for (const S of side) S.arm = [S.upper, S.upperT, S.fore, S.foreT, S.hand];

  function ik(a, b, l1, l2, hint, out) {
    vd.subVectors(b, a);
    const real = vd.length();
    vd.multiplyScalar(1 / (real || 1));
    const len = clamp(real, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 5e-4), along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    ve.copy(hint).addScaledVector(vd, -hint.dot(vd)).normalize();
    return out.copy(a).addScaledVector(vd, along).addScaledVector(ve, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  }
  /** Turn about `axis` that `r` contains (swing–twist). */
  const twistOf = (r, axis) => { let a = 2 * Math.atan2(r.x * axis.x + r.y * axis.y + r.z * axis.z, r.w); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; return a; };

  const eul = (out, up, yaw, roll, lean) => out.setFromAxisAngle(X, up).multiply(qa.setFromAxisAngle(Y, yaw)).multiply(qa.setFromAxisAngle(Z, roll)).multiply(qa.setFromAxisAngle(X, -lean));
  const st = { ok: false, lag: false, reach: [0, 0] };
  const hX = V(), hY = V(), hZ = V(), KNUCKLES = 0.18;
  const hipV = V(), ank = V(), hint = V(), axis = V(), rad = V(), tan = V(), dirU = V(), dirF = V(), hinge = V(), chestInv = Q(), cen = V(), ex = V(), et = V(), eq = V();

  /** Elbow (margin a) and middle of the upper arm (margin b) against the chest, an ellipse in its own frame; < 1 = inside. */
  function clear(e, sho, a, b) {
    let s = 9;
    for (let k = 0; k < 2; k++) {
      eq.copy(e); if (k) eq.add(sho).multiplyScalar(0.5);
      eq.sub(p[I.Spine2]).applyQuaternion(chestInv);
      if (eq.y > 0.1 || eq.y < -0.42) continue;
      const g = k ? b : a;
      s = Math.min(s, (eq.x / (0.175 + g)) ** 2 + ((eq.z + 0.01) / (0.13 + g)) ** 2);
    }
    return s;
  }

  // In a bend the bike tips over under the rider: hips with it, chest less, head almost level. Bent forward and turned towards
  // the bar the trunk would even fall further into the bend than the bike: that is taken out first.
  const OVER = { pelvis: 0.08, low: 0.14, mid: 0.24, chest: 0.32, head: 0.74 }; // share of the bike's tip they do not take part in
  /** Roll for a part turned by `yaw` and bent forward by `lean`, so that it stands `share` of T.tip further up than the bike. */
  const upright = (T, share, yaw, lean) => Math.asin(clamp((Math.tan(share * T.tip) * Math.cos(lean) - Math.sin(lean) * Math.sin(yaw)) / (Math.cos(lean) * Math.cos(yaw)), -0.7, 0.7)) * T.RI;
  function spine(T, extra, twist) {
    const { E, RI, PU, F, ph, t } = T;
    const lean = (T.lean + extra) * RI, breathe = 0.006 * Math.sin(t * 1.7) * (1 - 0.6 * E);
    const yaw = -(T.chestYaw + twist) * RI, sway = 0.05 * E * Math.sin(ph) * RI, roll = (0.035 * E * Math.cos(ph) + 0.02 * F) * RI;
    const walkYaw = 0.1 * T.WA * PU * Math.sin(T.W);
    const over = (share, turn, bent) => upright(T, share, yaw * turn, lean * bent);
    eul(q[I.Pelvis], T.upright, yaw * 0.12 + sway - 0.12 * PU + walkYaw, roll * 0.5 + over(OVER.pelvis, 0.12, 0.3), lean * 0.3 + 0.02 * PU);
    p[I.Pelvis].copy(hipV);
    eul(q[I.Spine], T.upright, yaw * 0.4 + sway * 0.5 - 0.2 * PU + walkYaw * 0.4, roll + over(OVER.low, 0.4, 0.82), lean * 0.82 + 0.06 * PU);
    eul(q[I.Spine1], T.upright, yaw * 0.72 - 0.3 * PU, roll + over(OVER.mid, 0.72, 1.05), lean * 1.05 + 0.14 * PU + breathe);
    eul(q[I.Spine2], T.upright, yaw - 0.38 * PU - walkYaw * 0.4, roll + over(OVER.chest, 1, 1.22), lean * 1.22 + 0.2 * PU + breathe);
    for (const [b, a] of SPINE) follow(b, a);
  }
  const SPINE = [['Spine', 'Pelvis'], ['Spine1', 'Spine'], ['Spine2', 'Spine1']];

  function shoulder(S, T, wr) {
    const { sg } = S, c = I[`${S.s} Clavicle`];
    follow(`${S.s} Clavicle`, 'Spine2');
    // reaching for the bar: shoulders forward and slightly down; the far one at full lock goes with the hand
    const f = 0.16 * T.RI + (S.extra || 0);
    q[c].copy(q[I.Spine2]).multiply(qa.setFromAxisAngle(Y, f * sg)).multiply(qa.setFromAxisAngle(Z, -0.05 * sg));
    p[S.upper].copy(chainOff[`${S.s} UpperArm`]).applyQuaternion(q[c]).add(p[c]);
    return p[S.upper].distanceTo(wr) - (S.UA + S.FA);
  }

  /** Where a foot is: on its pedal, on the ground at a stop, walking, or on its way between them. */
  function foot(S, k, T) {
    const { sg } = S, { F, PU } = T;
    const alpha = T.ph + (k ? 0 : Math.PI);
    let fp = footPitch(alpha);
    const c = Math.cos(fp), s = Math.sin(fp);
    S.ankle.set(PEDAL_X * sg, 0.28 + 0.17 * Math.cos(alpha) + ANKLE_UP * c - ANKLE_BACK * s, 0.12 - 0.17 * Math.sin(alpha) + ANKLE_UP * s + ANKLE_BACK * c);
    let turnOut = 0.12 * sg; // the A-pose has the toes 14° out; about half of that on the pedals
    S.cross = 0;
    if (!k && F > 0.001) { // foot down: ball of the foot on the ground, heel a little up
      const fg = -0.12;
      ank.copy(T.ground); ank.y += SOLE * Math.cos(fg) - 0.13 * Math.sin(fg);
      S.ankle.lerp(ank, F); S.ankle.y += 0.06 * Math.sin(Math.PI * F);
      fp = lerp(fp, fg, F); turnOut *= 1 - F;
    }
    if (PU > 0.001) { // walking: the standing foot moves back exactly as fast as the bike goes forward
      const a = ((T.W + (k ? Math.PI : 0)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), A = WALK_STEP / 4 * T.WA;
      let z, y = 0, f = 0;
      if (a >= Math.PI) {
        const u = (a - Math.PI) / Math.PI;
        z = A * (2 * u - 1); f = 0.22 * (1 - sstep(0, 0.22, u)) - 0.55 * sstep(0.62, 1, u);
      } else {
        const u = a / Math.PI;
        z = A * Math.cos(a); y = 0.05 * Math.sin(a); f = lerp(-0.55, 0.22, sstep(0, 0.75, u));
      }
      f *= T.WA;
      // toe-off turns about the ball of the foot, landing about the heel
      const roll = f < 0 ? -0.13 * Math.sin(f) : 0.05 * Math.sin(f);
      ank.set(T.pushHip.x + 0.085 * sg, SOLE_FLAT + y * T.WA + roll, T.pushHip.z + 0.01 + z);
      // getting off: the left foot goes down first, then the right one comes over the frame's low tubes, ahead of the seat tube
      if (!k) {
        const u = sstep(0, 0.62, T.push);
        S.ankle.lerp(ank, u); fp = lerp(fp, f - T.pitch, u); turnOut *= 1 - u;
      } else {
        const u = clamp((T.push - 0.08) / 0.92, 0, 1), t = u * u * (3 - 2 * u);
        path[0].copy(S.ankle); path[4].copy(ank);
        curve(S.ankle, t);
        S.cross = Math.sin(Math.PI * clamp(t / 0.8, 0, 1));
        fp = lerp(fp, f - T.pitch, sstep(0.55, 1, t)) + 0.5 * S.cross; turnOut *= 1 - t;
      }
    }
    S.fp = fp; S.turnOut = turnOut;
    // reach of a leg with the knee this side of straight; the leg in the air has all of it
    S.reach2 = S.L1 * S.L1 + S.L2 * S.L2 + 2 * S.L1 * S.L2 * Math.cos(KNEE_MIN);
  }
  /** The right ankle's way over the frame: Catmull–Rom through the pedal, three points in the bike's frame, the ground. */
  const path = [V(), V(0.125, 0.67, 0.02), V(0.0, 0.79, 0.09), V(-0.165, 0.63, 0.12), V()], AT = [0, 0.28, 0.5, 0.72, 1];
  function curve(out, t) {
    let i = 0; while (i < 3 && t > AT[i + 1]) i++;
    const h = AT[i + 1] - AT[i], u = (t - AT[i]) / h, u2 = u * u, u3 = u2 * u;
    const slope = (o, j) => (j === 0 || j === 4 ? o.set(0, 0, 0) : o.subVectors(path[j + 1], path[j - 1]).multiplyScalar(h / (AT[j + 1] - AT[j - 1])));
    slope(vc, i); slope(vd, i + 1);
    return out.set(0, 0, 0).addScaledVector(path[i], 2 * u3 - 3 * u2 + 1).addScaledVector(vc, u3 - 2 * u2 + u).addScaledVector(path[i + 1], 3 * u2 - 2 * u3).addScaledVector(vd, u3 - u2);
  }

  /**
   * T: { push 0–1 linear in time (PU eased), RI riding 0–1, PU pushing 0–1, E effort, F foot down, lean (rad), tip (how far the bike tips over, right +, rad), chestYaw, look, upright (−pitch while pushing),
   *   bob, back (hips back when braking), pull (brake), ph, W, WA, t, pushHip, ground (Vector3: the planted foot), pitch,
   *   hands [Matrix4, Matrix4] (grip frames), steer (Quaternion), dt, moving }
   */
  function update(T) {
    const { RI, PU, F } = T;
    // hips: on the saddle, in front of it with a foot down, beside the bike
    hipV.set(0, lerp(1.025, 0.925, F) + T.bob, lerp(0.365, 0.115, F) + T.back);
    ank.copy(T.pushHip); ank.y -= 0.035 + 0.02 * T.WA;
    hipV.lerp(ank, PU); hipV.y += 0.075 * Math.sin(Math.PI * PU);
    for (let k = 0; k < 2; k++) foot(side[k], k, T);
    // a leg that carries weight never locks: the hips come down instead (eased over 4 mm)
    let drop = 0;
    eul(q[I.Pelvis], T.upright, -0.12 * PU, 0, (T.lean * 0.3) * RI + 0.02 * PU);
    for (let k = 0; k < 2; k++) {
      const S = side[k];
      va.copy(chainOff[`${S.s} Thigh`]).applyQuaternion(q[I.Pelvis]).add(hipV);
      const h = Math.hypot(S.ankle.x - va.x, S.ankle.z - va.z), low = S.ankle.y + Math.sqrt(Math.max(0, S.reach2 - h * h));
      const over = va.y - low;
      drop = Math.max(drop, over > 0.004 ? over : over > -0.004 ? (over + 0.004) ** 2 / 0.016 : 0);
    }
    hipV.y -= drop;

    // hands first: they are where the bar is
    for (let k = 0; k < 2; k++) {
      const S = side[k];
      qb.setFromRotationMatrix(T.hands[k]);
      q[S.hand].copy(qb).multiply(S.palm);
      S.wr.copy(S.wrist);
      // braking: the hand rolls back round the grip so that the fingers get over the lever
      const pull = clamp(T.pull, 0, 1), R = S.reach;
      S.step = 0; S.part = 0;
      if (R && pull > 0) {
        while (S.step < R.at.length - 2 && pull > R.at[S.step + 1]) S.step++;
        S.part = clamp((pull - R.at[S.step]) / (R.at[S.step + 1] - R.at[S.step]), 0, 1);
        qc.setFromAxisAngle(X, lerp(R.roll[S.step], R.roll[S.step + 1], S.part));
        q[S.hand].copy(qb).multiply(qc).multiply(S.palm);
        S.wr.applyQuaternion(qc);
      }
      S.wr.applyMatrix4(T.hands[k]);
      p[S.hand].copy(S.wr);
      S.extra = 0;
    }
    // walking beside the bike: the left hand turns round the grip until it carries on the line of the forearm (uphill the bar
    // tips back, the person does not)
    if (PU > 0.001) {
      const S = side[0];
      spine(T, 0, 0); shoulder(S, T, S.wr);
      let roll = 0;
      hX.set(1, 0, 0).transformDirection(T.hands[0]); hY.set(0, 1, 0).transformDirection(T.hands[0]); hZ.crossVectors(hX, hY);
      for (let i = 0; i < 3; i++) {
        ik(p[S.upper], S.wr, S.UA, S.FA, S.pushHint, S.elbow);
        dirF.subVectors(S.elbow, S.wr);
        roll = clamp(Math.atan2(dirF.dot(hZ), dirF.dot(hY)) - KNUCKLES, -1.2, 1.1);
        qc.setFromAxisAngle(X, roll * PU);
        q[S.hand].setFromRotationMatrix(T.hands[0]).multiply(qc).multiply(S.palm);
        S.wr.copy(S.wrist).applyQuaternion(qc).applyMatrix4(T.hands[0]);
      }
      p[S.hand].copy(S.wr); S.roll0 = roll * PU;
    }
    // trunk: leans and turns a little further when an arm would not reach
    let more = 0, turn = 0;
    for (let k = 0; k < 4; k++) {
      spine(T, more, turn);
      const l = shoulder(side[0], T, side[0].wr), r = shoulder(side[1], T, side[1].wr), slack = -0.02;
      if ((l < slack && r < slack) || RI < 0.01) break;
      const a = Math.max(0, l - slack), b = Math.max(0, r - slack);
      side[0].extra = clamp(side[0].extra + a * 3, 0, 0.35); side[1].extra = clamp(side[1].extra + b * 3, 0, 0.35);
      turn = clamp(turn + (a - b) * 1.6, -0.5, 0.5); more = clamp(more + (a + b) * 0.9, 0, 0.4);
    }
    chestInv.copy(q[I.Spine2]).invert();
    st.reach[0] = shoulder(side[0], T, side[0].wr); st.reach[1] = shoulder(side[1], T, side[1].wr);
    // head: looks where the bike goes, level
    { const down = 0.05 + 0.1 * T.E * RI + T.nod; eul(q[I.Head], T.upright, -T.look * RI - 0.05 * PU, upright(T, OVER.head, -T.look * RI, down), down); }
    q[I.Neck].copy(q[I.Spine2]).slerp(q[I.Head], 0.55);
    follow('Neck', 'Spine2'); follow('Head', 'Neck');

    // legs
    for (let k = 0; k < 2; k++) {
      const S = side[k], { sg } = S;
      follow(`${S.s} Thigh`, 'Pelvis');
      const fp = S.fp, turnOut = S.turnOut;
      hint.copy(S.kneeHint); hint.x += -0.25 * F * (k ? 0 : 1) + (k ? 0.05 * F : 0);
      if (PU) hint.x *= 1 - 0.6 * PU;
      if (k) hint.x += 0.22 * S.cross; // over the frame with the knee out to the bike's right
      ik(p[S.thigh], S.ankle, S.L1, S.L2, hint, S.knee);
      dirU.subVectors(S.knee, p[S.thigh]); dirF.subVectors(S.ankle, S.knee);
      hinge.crossVectors(dirF, dirU);
      if (hinge.lengthSq() < 1e-5) hinge.copy(X).applyQuaternion(q[I.Pelvis]);
      else { hinge.normalize(); if (hinge.x < 0) hinge.negate(); }
      p[S.calf].copy(S.knee);
      frame(q[S.thigh], dirU, hinge).multiply(S.t0);
      frame(q[S.calf], dirF, hinge).multiply(S.c0);
      p[S.foot].copy(S.knee).addScaledVector(dirF.normalize(), S.L2);
      q[S.foot].setFromAxisAngle(X, fp).multiply(qa.setFromAxisAngle(Y, turnOut));
      p[S.toe].copy(S.toeOff).applyQuaternion(q[S.foot]).add(p[S.foot]);
      q[S.toe].copy(q[S.foot]);
      if (!k && F > 0.001 && fp < 0) q[S.toe].premultiply(qa.setFromAxisAngle(X, -fp * F)); // … and at a stop
      if (PU > 0.001 && fp + T.pitch < 0) q[S.toe].premultiply(qa.setFromAxisAngle(X, clamp(-(fp + T.pitch), 0, 0.5) * PU)); // toes stay flat at toe-off
    }

    // arms
    for (let k = 0; k < 2; k++) {
      const S = side[k], { sg } = S, sho = p[S.upper], wr = S.wr, el = S.elbow;
      hint.copy(S.elbowHint).lerp(S.pushHint, PU);
      if (k) hint.z += 0.6 * Math.sin(Math.PI * PU);
      ik(sho, wr, S.UA, S.FA, hint, el);
      axis.subVectors(wr, sho).normalize();
      // turn the elbow round the line shoulder – wrist so that the hand continues the forearm sideways
      rad.subVectors(el, sho); rad.addScaledVector(axis, -rad.dot(axis));
      const r = rad.length();
      if (r > 1e-4) {
        tan.crossVectors(axis, rad).divideScalar(r);
        vb.copy(Y); if (!k && PU > 0.001) vb.applyAxisAngle(X, S.roll0); // hand → forearm
        vb.transformDirection(T.hands[k]);
        const a = clamp((1.0 + 0.9 * RI) * vb.dot(tan), -0.7, 0.7) * sstep(0.02, 0.09, r);
        el.addScaledVector(rad, Math.cos(a) - 1).addScaledVector(tan, r * Math.sin(a));
      }
      // … and out of the ribs
      const ga = 0.045, gb = 0.03;
      let best = clear(el, sho, ga, gb);
      if (best < 1) {
        cen.copy(sho).addScaledVector(axis, ex.subVectors(el, sho).dot(axis));
        ex.subVectors(el, cen); et.crossVectors(axis, ex);
        let th = 0;
        for (let i = 1; i <= 16 && best < 1; i++) for (let sn = -1; sn <= 1; sn += 2) {
          const a = sn * i * 0.09, c = clear(vc.copy(cen).addScaledVector(ex, Math.cos(a)).addScaledVector(et, Math.sin(a)), sho, ga, gb);
          if (c > best) { best = c; th = a; }
        }
        // just as far as it takes: in whole steps the elbow would jump while the trunk turns
        if (best >= 1) { let a = th - Math.sign(th) * 0.09, b = th; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (clear(vc.copy(cen).addScaledVector(ex, Math.cos(m)).addScaledVector(et, Math.sin(m)), sho, ga, gb) < 1) a = m; else b = m; } th = b; }
        el.copy(cen).addScaledVector(ex, Math.cos(th)).addScaledVector(et, Math.sin(th));
      }
      dirU.subVectors(el, sho); dirF.subVectors(wr, el);
      hinge.crossVectors(dirU, dirF);
      if (hinge.lengthSq() < 1e-5) hinge.crossVectors(axis, hint);
      hinge.normalize();
      p[S.fore].copy(el); p[S.upperT].copy(sho); p[S.foreT].copy(el);
      frame(q[S.upperT], dirU, hinge).multiply(S.u0);
      frame(q[S.fore], dirF, hinge).multiply(S.f0);
      // upper arm: the roll builds up from the shoulder to the elbow
      qb.copy(q[S.clav]).invert().multiply(q[S.upperT]);
      const ru = twistOf(qb, S.uDir);
      q[S.upper].copy(q[S.upperT]).multiply(qc.setFromAxisAngle(S.uDir, -0.7 * ru));
      // forearm: the hand's roll builds up towards the wrist
      qb.copy(q[S.fore]).invert().multiply(q[S.hand]);
      S.roll = twistOf(qb, S.fDir);
      q[S.foreT].copy(q[S.fore]).multiply(qc.setFromAxisAngle(S.fDir, 0.9 * S.roll));
      // getting on and off: no arm bone turns faster than 8° per 60th of a second
      if (st.ok && T.dt > 0 && ((PU > 0.001 && PU < 0.999) || st.lag)) {
        const step = 0.14 * T.dt * 60;
        for (let i = 0; i < 5; i++) { const b = q[S.arm[i]]; if (S.last[i].angleTo(b) > step) st.lagNow = true; S.last[i].rotateTowards(b, step); b.copy(S.last[i]); }
      }
      for (let i = 0; i < 5; i++) S.last[i].copy(q[S.arm[i]]);
      // fingers: round the grip; for the brake they stretch over the lever and close on it; flat on the saddle
      const pull = clamp(T.pull, 0, 1), open = k ? sstep(0, 0.45, PU) : 0, G = S.poses, W = S.reach;
      const w = S.step, wf = S.part; // the step of the way to and with the lever
      for (let i = 0; i < 15; i++) {
        const f = S.fingers[i];
        qb.copy(G.grip[i]);
        const j = W && pull > 0 ? W.joints.indexOf(i) : -1;
        if (j >= 0) qb.copy(W.keys[w][j]).slerp(W.keys[w + 1][j], wf);
        if (open > 0) qb.slerp(G.open[i], open);
        p[f.i].copy(f.off).applyQuaternion(q[f.par]).add(p[f.par]);
        q[f.i].copy(q[f.par]).multiply(qb);
      }
    }
    // eyelids: a blink now and then
    if (side[0].lid !== undefined) {
      const n = Math.floor(T.t / BLINK_EVERY), at = (n + 0.15 + 0.7 * Math.abs(Math.sin(n * 12.9898) * 43758.5453 % 1)) * BLINK_EVERY;
      const b = Math.sin(Math.PI * clamp((T.t - at) / BLINK_FOR, 0, 1));
      for (const S of side) { follow(`${S.s} Lid`, 'Head'); q[S.lid].copy(q[I.Head]).multiply(qa.setFromAxisAngle(X, -LID_TURN * b)); }
    }
    st.lag = st.lagNow === true; st.lagNow = false; st.ok = true;
    for (let i = 0; i < N; i++) M[i].compose(p[i], q[i], ONE);
  }

  /** Middle between the eyes, in the bike's (leaning) frame. */
  const EYE = V(...(rest.eye || [0, 0.10096, -0.08759]));
  const eye = (out) => out.copy(EYE).applyQuaternion(q[I.Head]).add(p[I.Head]);

  return { names, index: I, J, p, q, M, side, reach: st.reach, eye, update, reset() { st.ok = false; st.lag = false; } };
}

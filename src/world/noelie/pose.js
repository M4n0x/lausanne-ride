// Noélie's real-time 60-bone procedural pose solver. Node-safe, allocation-free per frame.
//
// Produces natural, graceful human motion on the cathedral belfry:
//   - Standing: relaxed feminine contrapposto, breathing, natural asymmetric arm & foot poise beside her casual red dress.
//   - Gaze: splits steep downward gaze toward Sam across subtle rail lean, neck/head pitch (capped so hat brim stays open),
//     and genuine eyeball rotation (LEye / REye) for warm eye contact from 45° above.
//   - Waving: smooth quaternion-driven 2-bone IK wave with bent elbow (65-100°), palm facing FORWARD toward Sam,
//     relaxed open waving fingers, shoulder/clavicle lift, friendly head tilt — blended continuously even across walks.
//   - Walking: biomechanically accurate gait (opposite arm/leg swing, correct pelvis counter-yaw, zero-skate stance travel
//     matched to tower.js STRIDE = 1.04 m, floor-contact heel/toe clearance, and smooth walk<->idle blending).
//   - Blinking: irregular natural eyelid blinks on L Lid / R Lid.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BLINK_EVERY = 3.9, BLINK_FOR = 0.16, LID_TURN = 0.68;
const WALK_BLEND_RATE = 4.5; // s^-1: smooth ~0.22 s blend between standing and walking
const HALF_STEP = 0.26;      // m: planted foot travels -0.26 -> +0.26 = 0.52 m per half-cycle (STRIDE = 1.04 m)

export function createNoeliePose(THREE, rest) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const Q = () => new THREE.Quaternion();
  const names = rest.bones, N = names.length, I = Object.fromEntries(names.map((n, i) => [n, i]));
  const J = rest.joints.map((j) => V(...j));
  const p = names.map(() => V()), q = names.map(() => Q()), M = names.map(() => new THREE.Matrix4());
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), ONE = V(1, 1, 1);
  const m = new THREE.Matrix4(), qa = Q(), qb = Q();
  const va = V(), vb = V(), vc = V(), vd = V(), ve = V(), vf = V();
  const fa = V(), fb = V(), fc = V();

  const off = (a, b) => V().subVectors(J[I[b]], J[I[a]]);
  const chainOff = {};
  const link = (b, a) => { chainOff[b] = off(a, b); };
  const follow = (b, a) => p[I[b]].copy(chainOff[b]).applyQuaternion(q[I[a]]).add(p[I[a]]);

  link('Spine', 'Pelvis'); link('Spine1', 'Spine'); link('Spine2', 'Spine1');
  link('Neck', 'Spine2'); link('Head', 'Neck');
  if (I['L Lid'] !== undefined) { link('L Lid', 'Head'); link('R Lid', 'Head'); }
  if (I.LEye !== undefined) { link('LEye', 'Head'); link('REye', 'Head'); }

  const frame = (out, dir, hinge) => {
    fb.copy(dir).normalize();
    fa.copy(hinge).addScaledVector(fb, -hinge.dot(fb));
    if (fa.lengthSq() < 1e-8) fa.set(1, 0, 0).addScaledVector(fb, -fb.x);
    fa.normalize();
    fc.crossVectors(fa, fb);
    return out.setFromRotationMatrix(m.makeBasis(fa, fb, fc));
  };

  // Precompute arm & leg rest frames + finger chains
  const FINGER_NAMES = Array.from({ length: 5 }, (_, f) => ['', '1', '2'].map((j) => `Finger${f}${j}`)).flat();
  const side = ['L', 'R'].map((s, k) => {
    const sg = k ? 1 : -1;
    const n = (b) => I[`${s} ${b}`];
    link(`${s} Clavicle`, 'Spine2');
    link(`${s} UpperArm`, `${s} Clavicle`);
    link(`${s} Thigh`, 'Pelvis');
    const u = off(`${s} UpperArm`, `${s} Forearm`);
    const f = off(`${s} Forearm`, `${s} Hand`);
    const th = off(`${s} Thigh`, `${s} Calf`);
    const ca = off(`${s} Calf`, `${s} Foot`);
    const toeOff = off(`${s} Foot`, `${s} Toe0`);
    const hingeA = V().crossVectors(u, f).normalize();
    const hingeK = V(1, 0, 0);

    const mid = off(`${s} Hand`, `${s} Finger2`).normalize();
    const across = V().subVectors(J[n('Finger1')], J[n('Finger4')]).normalize();
    const palmIn = V().crossVectors(mid, across).multiplyScalar(sg).normalize();
    if (palmIn.y > 0.2) palmIn.negate();
    const hY0 = mid.clone();
    const hZ0 = palmIn.clone().addScaledVector(hY0, -palmIn.dot(hY0)).normalize();
    const hX0 = V().crossVectors(hY0, hZ0).normalize();
    const hand0Inv = Q().setFromRotationMatrix(m.makeBasis(hX0, hY0, hZ0)).invert();

    const fingers = FINGER_NAMES.map((fn, idx) => {
      const bi = n(fn), par = idx % 3 ? n(FINGER_NAMES[idx - 1]) : n('Hand');
      const full = `${s} ${fn}`;
      const rel = rest.relaxed?.[full] ? Q().set(...rest.relaxed[full]) : Q();
      const waveQ = Q().slerpQuaternions(Q(), rel, 0.28);
      return { i: bi, par, off: V().subVectors(J[bi], J[par]), relaxed: rel, wave: waveQ };
    });

    return {
      s, sg, UA: u.length(), FA: f.length(), L1: th.length(), L2: ca.length(),
      clav: n('Clavicle'), upper: n('UpperArm'), upperT: n('UpperTwist'), fore: n('Forearm'), foreT: n('ForeTwist'), hand: n('Hand'),
      thigh: n('Thigh'), calf: n('Calf'), foot: n('Foot'), toe: n('Toe0'), toeOff,
      u0: frame(Q(), u, hingeA).invert(), f0: frame(Q(), f, hingeA).invert(),
      t0: frame(Q(), th, hingeK).invert(), c0: frame(Q(), ca, hingeK).invert(),
      uDir: u.clone().normalize(), fDir: f.clone().normalize(),
      hand0Inv, fingers, lid: I[`${s} Lid`], eye: I[`${s}Eye`],
      wr: V(), elb: V(), ank: V(), knee: V(), hint: V(),
    };
  });

  function ik(a, b, l1, l2, hint, out) {
    vd.subVectors(b, a);
    const real = vd.length();
    vd.multiplyScalar(1 / (real || 1));
    const len = clamp(real, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 5e-4);
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    ve.copy(hint).addScaledVector(vd, -hint.dot(vd));
    if (ve.lengthSq() < 1e-8) ve.set(0, 0, 1);
    ve.normalize();
    return out.copy(a).addScaledVector(vd, along).addScaledVector(ve, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  }

  const twistOf = (r, axis) => {
    let a = 2 * Math.atan2(r.x * axis.x + r.y * axis.y + r.z * axis.z, r.w);
    if (a > Math.PI) a -= 2 * Math.PI;
    else if (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };

  function solveArm(S, wristTarget, hintVec, palmDir, fingerWave, wristWaveAngle) {
    const sho = p[S.upper];
    ik(sho, wristTarget, S.UA, S.FA, hintVec, S.elb);
    va.subVectors(S.elb, sho).normalize();
    vb.subVectors(wristTarget, S.elb).normalize();
    vc.crossVectors(va, vb);
    if (vc.lengthSq() < 1e-6) vc.crossVectors(va, hintVec);
    vc.normalize();
    frame(q[S.upper], va, vc).multiply(S.u0);
    frame(q[S.fore], vb, vc).multiply(S.f0);
    p[S.upperT].copy(sho);
    p[S.fore].copy(S.elb);
    p[S.foreT].copy(S.elb);
    p[S.hand].copy(S.elb).addScaledVector(vb, S.FA);

    vd.copy(vb);
    if (Math.abs(wristWaveAngle) > 1e-4) {
      qa.setFromAxisAngle(palmDir, wristWaveAngle);
      vd.applyQuaternion(qa).normalize();
    }
    vf.copy(palmDir).addScaledVector(vd, -palmDir.dot(vd));
    if (vf.lengthSq() < 1e-6) vf.set(0, 0, -1);
    vf.normalize();
    ve.crossVectors(vd, vf).normalize();
    q[S.hand].setFromRotationMatrix(m.makeBasis(ve, vd, vf)).multiply(S.hand0Inv);

    qa.copy(q[S.fore]).invert().multiply(q[S.hand]);
    const twF = clamp(twistOf(qa, S.fDir), -1.35, 1.35);
    q[S.foreT].copy(q[S.fore]).multiply(qb.setFromAxisAngle(S.fDir, twF * 0.58));

    qa.copy(q[S.clav]).invert().multiply(q[S.upper]);
    const twU = clamp(twistOf(qa, S.uDir), -0.9, 0.9);
    q[S.upperT].copy(q[S.upper]).multiply(qb.setFromAxisAngle(S.uDir, twU * 0.35));

    for (const f of S.fingers) {
      qa.slerpQuaternions(f.relaxed, f.wave, fingerWave);
      q[f.i].copy(q[f.par]).multiply(qa);
      p[f.i].copy(f.off).applyQuaternion(q[f.par]).add(p[f.par]);
    }
  }

  function solveLeg(S, ankleTarget, footPitch, footYaw = 0) {
    const hip = p[S.thigh];
    S.hint.set(S.sg * 0.08, 0.15, -1.0);
    ik(hip, ankleTarget, S.L1, S.L2, S.hint, S.knee);
    va.subVectors(S.knee, hip).normalize();
    vb.subVectors(ankleTarget, S.knee).normalize();
    vc.set(1, 0, 0);
    frame(q[S.thigh], va, vc).multiply(S.t0);
    frame(q[S.calf], vb, vc).multiply(S.c0);
    p[S.calf].copy(S.knee);
    p[S.foot].copy(S.knee).addScaledVector(vb, S.L2);
    q[S.foot].setFromAxisAngle(Y, footYaw).multiply(qa.setFromAxisAngle(X, footPitch));
    // Toe counter-flexes (+X = toes up) during heel-off (-footPitch) so the forefoot stays flat on the floor
    const toePitch = footPitch < 0 ? -footPitch * 0.85 : 0;
    q[S.toe].copy(q[S.foot]).multiply(qa.setFromAxisAngle(X, toePitch));
    p[S.toe].copy(S.toeOff).applyQuaternion(q[S.foot]).add(p[S.foot]);
  }

  const eul = (out, pitch, yaw, roll) => out.setFromAxisAngle(Y, yaw).multiply(qa.setFromAxisAngle(X, pitch)).multiply(qa.setFromAxisAngle(Z, roll));

  // Scratch vectors (zero per-frame allocations)
  const palmL = V(), palmR = V(), palmIdleL = V(), palmWalkL = V(), palmIdleR = V(), palmWalkR = V(), palmBaseR = V();
  const wrIdleL = V(), wrWalkL = V(), wrIdleR = V(), wrWalkR = V(), wrBaseR = V(), wrWaveR = V();
  const hintIdleL = V(), hintWalkL = V(), hintIdleR = V(), hintWalkR = V(), hintBaseR = V();
  const ankIdle = V(), ankWalk = V();
  const hipBase = J[I.Pelvis].clone();
  const ankleBase = side.map((S) => J[S.foot].clone());

  // Persistent blend state for seamless idle <-> walk continuity
  let prevTime = null, walkBlend = 0, lastPhase = 0;

  // Minimum ankle elevation so neither heel (z=+0.045) nor forefoot ball (z=-0.125) ever dips below y=0.
  const soleLift = (pitch, baseY) => Math.max(
    0,
    0.045 * Math.sin(pitch) - baseY * (1 - Math.cos(pitch)),
    -0.125 * Math.sin(pitch) - baseY * (1 - Math.cos(pitch)),
  );
  // Foot gait kinematics for leg cycle u in [0, 1):
  //   u in [0, 0.5] = planted stance: exact linear backward travel -HALF_STEP -> +HALF_STEP (zero skating!)
  //   u in (0.5, 1) = lifted swing: smooth forward arc with toe clearance, C0 continuous at u=0 and u=0.5.
  //   pitch sign (+X): + lifts toes UP (heel strike), - lifts heel UP (toe-off).
  const footGait = (u, baseY, out) => {
    const ph = ((u % 1) + 1) % 1;
    let zOff, yOff, pitch;
    if (ph <= 0.5) {
      const s = ph * 2; // 0 = heel strike, 0.5 = mid-stance, 1 = toe-off
      zOff = -HALF_STEP + 2 * HALF_STEP * s;
      if (s < 0.14) pitch = 0.15 * (1 - sstep(0, 0.14, s));
      else if (s <= 0.72) pitch = 0;
      else pitch = -0.32 * sstep(0.72, 1.0, s);
      yOff = soleLift(pitch, baseY);
    } else {
      const sw = (ph - 0.5) * 2; // 0 = toe-off, 1 = next heel strike
      const fwd = 0.5 - 0.5 * Math.cos(sw * Math.PI);
      zOff = HALF_STEP - 2 * HALF_STEP * fwd;
      pitch = -0.32 * (1 - sstep(0, 0.35, sw)) + 0.15 * sstep(0.25, 1.0, sw);
      const yStart = soleLift(-0.32, baseY), yEnd = soleLift(0.15, baseY);
      yOff = Math.max(soleLift(pitch, baseY), yStart * (1 - sw) + yEnd * sw + 0.056 * Math.sin(sw * Math.PI));
    }
    out.zOff = zOff; out.yOff = yOff; out.pitch = pitch;
  };
  const gaitOut = { zOff: 0, yOff: 0, pitch: 0 };

  /**
   * Update all 60 bone matrices for current tower state.
   * state: { time (s), wave (0..1), step (0..1 walk phase | null), lookPitch (rad, + = looking down at Sam), lookYaw (rad), walkBlend? (0..1 override) }
   */
  function update(state) {
    const t = Number.isFinite(state?.time) ? state.time : 0;
    const wave = clamp(Number.isFinite(state?.wave) ? state.wave : 0, 0, 1);
    const walking = state?.step !== null && state?.step !== undefined && Number.isFinite(state.step);
    if (walking) lastPhase = ((state.step % 1) + 1) % 1;

    if (Number.isFinite(state?.walkBlend)) {
      walkBlend = clamp(state.walkBlend, 0, 1);
    } else if (prevTime === null || t < prevTime || t - prevTime > 0.5) {
      walkBlend = walking ? 1 : 0;
    } else {
      const dt = t - prevTime;
      walkBlend = clamp(walkBlend + (walking ? 1 : -1) * dt * WALK_BLEND_RATE, 0, 1);
    }
    prevTime = t;

    const wb = walkBlend * walkBlend * (3 - 2 * walkBlend);
    const step = lastPhase * 2 * Math.PI; // phase 0 = Left heel strike (L forward, R back)
    const lookPitch = clamp(Number.isFinite(state?.lookPitch) ? state.lookPitch : 0.22, -0.25, 0.80);
    const lookYaw = clamp(Number.isFinite(state?.lookYaw) ? state.lookYaw : 0, -0.50, 0.50);

    // ---- 1. Pelvis & Spine (feminine contrapposto idle blended smoothly with accurate walk sway/yaw/bob)
    const breathe = Math.sin(t * 1.65);
    // Idle contrapposto: weight shifted softly onto left leg (-x), subtle organic sway
    const idleSway = -0.020 + 0.010 * Math.sin(t * 0.55);
    const idleBob = -0.006 + 0.002 * breathe;
    const idlePelYaw = 0.035 + 0.025 * Math.sin(t * 0.42);
    const idlePelRoll = -0.042 + 0.009 * Math.sin(t * 0.55);

    // Walk pelvis kinematics (at phase 0 = Left foot forward, Left hip (-x) goes forward -> negative Y yaw!)
    // At phase 0.25 (sin = +1, Left mid-stance): body shifts over Left leg (-x), Right hip dips (-Z roll), pelvis rises
    const walkSway = -0.020 * Math.sin(step);
    const walkBob = -0.026 + 0.022 * Math.abs(Math.sin(step));
    const walkPelYaw = -0.075 * Math.cos(step);
    const walkPelRoll = -0.032 * Math.sin(step);

    const sway = idleSway * (1 - wb) + walkSway * wb;
    const bob = idleBob * (1 - wb) + walkBob * wb;
    const pelYaw = idlePelYaw * (1 - wb) + walkPelYaw * wb;
    const pelRoll = idlePelRoll * (1 - wb) + walkPelRoll * wb;

    p[I.Pelvis].set(hipBase.x + sway, hipBase.y + bob, hipBase.z);
    eul(q[I.Pelvis], 0.015, pelYaw, pelRoll);

    // Gentle forward lean toward the rail when looking steeply down from the tower (keeps face sunlit under brim!)
    const steepExtra = sstep(0.28, 0.78, lookPitch) * (1 - wb);
    const watchLean = (-0.035 - 0.075 * steepExtra) * (1 - wb) - 0.025 * wave;
    const waveTilt = -0.045 * wave;
    // Counter-roll upper spine against idle contrapposto so shoulders remain gracefully poised
    const counterRoll = 0.036 * (1 - wb);
    eul(q[I.Spine], watchLean * 0.35, pelYaw * 0.35, pelRoll * 0.25 + counterRoll * 0.35 + waveTilt * 0.30);
    eul(q[I.Spine1], watchLean * 0.65 + 0.009 * breathe, -pelYaw * 0.25, counterRoll * 0.65 + waveTilt * 0.65);
    eul(q[I.Spine2], watchLean + 0.014 * breathe, -pelYaw * 0.75 + 0.04 * wave, counterRoll + waveTilt);
    follow('Spine', 'Pelvis');
    follow('Spine1', 'Spine');
    follow('Spine2', 'Spine1');

    // ---- 2. Neck, Head, Eyeballs (LEye/REye) & Blinking Eyelids
    // Cap head+neck downward pitch at ~25° so hat brim never shades her eyes; eyeballs carry the rest down to ~45°!
    const effPitch = lookPitch * (1 - 0.65 * wb);
    const torsoDown = Math.max(0, -watchLean);
    const remPitch = Math.max(-0.25, effPitch - torsoDown);
    const headTotal = clamp(remPitch * 0.68, -0.22, 0.44);
    const eyePitch = clamp(remPitch - headTotal, -0.15, 0.30);

    const idleScan = (1 - wb) * (0.045 * Math.sin(t * 0.48) + 0.020 * Math.sin(t * 1.13));
    const headPitch = -headTotal; // -X pitches face downward toward -z/-y
    const headYaw = lookYaw * 0.72 + idleScan;
    const eyeYaw = clamp(lookYaw * 0.28, -0.24, 0.24);
    const headRoll = 0.075 * wave + 0.025 * Math.sin(t * 0.65) * (1 - wave) * (1 - wb);

    follow('Neck', 'Spine2');
    eul(q[I.Neck], headPitch * 0.42, headYaw * 0.42, headRoll * 0.40);
    q[I.Neck].premultiply(q[I.Spine2]);
    follow('Head', 'Neck');
    eul(q[I.Head], headPitch * 0.58, headYaw * 0.58, headRoll * 0.60);
    q[I.Head].premultiply(q[I.Neck]);

    // Natural irregular eye blink + downward eye gaze toward Sam
    const bt = (t + 0.8 * Math.sin(t * 0.37)) % BLINK_EVERY;
    const blink = bt > 0 && bt < BLINK_FOR ? Math.sin((bt / BLINK_FOR) * Math.PI) : 0;
    for (const S of side) {
      if (S.lid !== undefined) {
        follow(`${S.s} Lid`, 'Head');
        // Subtle natural eyelid follow when looking steeply down + full blink
        const lidDown = Math.max(0, eyePitch) * 0.32 + blink * LID_TURN;
        q[S.lid].copy(q[I.Head]).multiply(qa.setFromAxisAngle(X, -lidDown));
      }
      if (S.eye !== undefined) {
        follow(`${S.s}Eye`, 'Head');
        q[S.eye].copy(q[I.Head]).multiply(eul(qb, -eyePitch, eyeYaw, 0));
      }
    }

    // ---- 3. Shoulders (Clavicles)
    for (const S of side) {
      follow(`${S.s} Clavicle`, 'Spine2');
      if (S.sg > 0) {
        const lift = 0.28 * wave;
        q[S.clav].copy(q[I.Spine2]).multiply(qa.setFromAxisAngle(Z, lift)).multiply(qb.setFromAxisAngle(Y, -0.08 * wave));
      } else {
        q[S.clav].copy(q[I.Spine2]).multiply(qa.setFromAxisAngle(Z, 0.03 * wave));
      }
      follow(`${S.s} UpperArm`, `${S.s} Clavicle`);
    }

    // ---- 4. Left Arm (graceful asymmetric idle poise blended smoothly with OPPOSITE-phase walk swing!)
    // At phase 0 (cos = +1): Left leg is forward (-z) -> Left arm swings BACKWARD (+z)!
    const SL = side[0];
    const armSw = Math.cos(step);
    wrIdleL.set(-0.228, 0.930 + 0.004 * breathe, -0.082 + 0.007 * Math.sin(t * 0.68));
    hintIdleL.set(-0.26, -0.62, 0.74);
    palmIdleL.set(0.88, -0.10, 0.46).normalize();

    wrWalkL.set(-0.255, 0.905 + 0.024 * Math.abs(armSw), -0.015 + 0.16 * armSw);
    hintWalkL.set(-0.30, -0.58, 0.76);
    palmWalkL.set(0.92, -0.12, -0.34).normalize();

    SL.wr.lerpVectors(wrIdleL, wrWalkL, wb);
    SL.hint.lerpVectors(hintIdleL, hintWalkL, wb).normalize();
    palmL.lerpVectors(palmIdleL, palmWalkL, wb).normalize();
    solveArm(SL, SL.wr, SL.hint, palmL, 0, 0);

    // ---- 5. Right Arm (ALWAYS blends smoothly between idle/walk base and warm bent-elbow wave — zero snaps!)
    // At phase 0 (cos = +1): Left leg is forward (-z) -> Right arm swings FORWARD (-z)!
    const SR = side[1];
    wrIdleR.set(0.242, 0.902 + 0.004 * breathe, -0.025 - 0.005 * Math.sin(t * 0.65));
    hintIdleR.set(0.28, -0.66, 0.70);
    palmIdleR.set(-0.92, -0.10, 0.36).normalize();

    wrWalkR.set(0.255, 0.905 + 0.024 * Math.abs(armSw), -0.015 - 0.16 * armSw);
    hintWalkR.set(0.30, -0.58, 0.76);
    palmWalkR.set(-0.92, -0.12, -0.34).normalize();

    wrBaseR.lerpVectors(wrIdleR, wrWalkR, wb);
    hintBaseR.lerpVectors(hintIdleR, hintWalkR, wb).normalize();
    palmBaseR.lerpVectors(palmIdleR, palmWalkR, wb).normalize();

    const phi = t * (2 * Math.PI / 1.15);
    const osc = Math.sin(phi);
    const wristLag = Math.sin(phi - 0.48);
    wrWaveR.set(
      0.375 + 0.072 * osc,
      1.655 + 0.022 * Math.cos(phi),
      -0.135 - 0.015 * Math.cos(phi),
    );

    const arc = Math.sin(wave * Math.PI);
    SR.wr.lerpVectors(wrBaseR, wrWaveR, wave);
    SR.wr.x += 0.09 * arc;
    SR.wr.z -= 0.05 * arc;

    SR.hint.set(
      hintBaseR.x * (1 - wave) + 0.84 * wave,
      hintBaseR.y * (1 - wave) - 0.80 * wave,
      hintBaseR.z * (1 - wave) + 0.15 * wave,
    ).normalize();

    palmR.set(
      palmBaseR.x * (1 - wave) - 0.08 * wave,
      palmBaseR.y * (1 - wave) - 0.18 * wave,
      palmBaseR.z * (1 - wave) - 0.97 * wave,
    ).normalize();

    solveArm(SR, SR.wr, SR.hint, palmR, sstep(0.35, 0.9, wave), -0.24 * wristLag * wave);

    // ---- 6. Legs & Feet (grounded contrapposto blended seamlessly with zero-skate, floor-safe gallery walk!)
    follow('L Thigh', 'Pelvis');
    follow('R Thigh', 'Pelvis');
    for (let k = 0; k < 2; k++) {
      const S = side[k], base = ankleBase[k];
      // Idle contrapposto: left leg carries weight cleanly under hip; right foot slightly forward & relaxed
      ankIdle.set(base.x * (k ? 0.96 : 0.84), base.y, base.z + (k ? -0.036 : 0.022));
      const yawIdle = k ? -0.11 : 0.04;

      footGait(lastPhase + (k ? 0.5 : 0), base.y, gaitOut);
      ankWalk.set(base.x * 0.90, base.y + gaitOut.yOff, base.z + gaitOut.zOff);

      S.ank.lerpVectors(ankIdle, ankWalk, wb);
      const footPitch = gaitOut.pitch * wb;
      const footYaw = yawIdle * (1 - wb);
      solveLeg(S, S.ank, footPitch, footYaw);
    }

    // ---- 7. Compose world matrices (boneInverses[i] = translate(-J[i]), so M[i] = T(p[i]) * R(q[i]))
    for (let i = 0; i < N; i++) M[i].compose(p[i], q[i], ONE);
    return M;
  }

  return { update, p, q, M, I, J, side };
}

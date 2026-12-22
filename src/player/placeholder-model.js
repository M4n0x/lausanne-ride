// Placeholder city bike + rider (wave 1). Same interface as the wave-2 model:
//   createPlaceholderModel(THREE) -> { object3D, update(state, dt), dispose() }
//
// Model space: metres, forward = −z, up = +y, origin = ground contact midway between the tyres.
// The PLAYER positions/yaws object3D (position = contact point, rotation.y = −heading);
// update() animates pitch (rotation.x = +pitch, nose up), lean (rotation.z = −lean, + = right),
// wheel spin (rotation.x = −wheelAngle) and cranks (pedalPhase); legs/arms follow by 2-bone IK.
// Rider top of helmet ≈ 1.8 m.

const WB = 0.55;   // half wheelbase
const WR = 0.35;   // wheel radius

export function createPlaceholderModel(THREE) {
  const root = new THREE.Group();
  root.name = 'bike-placeholder';
  const pitchG = new THREE.Group();
  const leanG = new THREE.Group();
  root.add(pitchG); pitchG.add(leanG);

  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: 0xe3262f, roughness: 0.45, metalness: 0.3 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.7 }),
    jersey: new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.8 }),
    shorts: new THREE.MeshStandardMaterial({ color: 0x24324a, roughness: 0.85 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xd9a787, roughness: 0.7 }),
    helmet: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
  };
  const geos = [];
  const track = (g) => { geos.push(g); return g; };
  const unitCyl = track(new THREE.CylinderGeometry(1, 1, 1, 8)); // scaled per use
  const Y = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();

  const mesh = (geo, mat, parent = leanG) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  // a cylinder stretched between two points (re-placeable for IK limbs)
  const limb = (r, mat, parent = leanG) => {
    const m = mesh(unitCyl, mat, parent);
    m.userData.r = r;
    return m;
  };
  const place = (m, a, b) => {
    tmpV.subVectors(b, a);
    const len = tmpV.length() || 1e-4;
    m.position.copy(a).addScaledVector(tmpV, 0.5);
    m.quaternion.setFromUnitVectors(Y, tmpV.multiplyScalar(1 / len));
    m.scale.set(m.userData.r, len, m.userData.r);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------------------------------------------------------------- wheels
  const wheels = [];
  const tyreGeo = track(new THREE.TorusGeometry(WR - 0.025, 0.028, 8, 28).rotateY(Math.PI / 2));
  const rimGeo = track(new THREE.TorusGeometry(WR - 0.06, 0.012, 6, 24).rotateY(Math.PI / 2));
  const hubGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10).rotateZ(Math.PI / 2));
  const spokeGeo = track(new THREE.BoxGeometry(0.008, (WR - 0.06) * 2, 0.008));
  for (const z of [WB, -WB]) {
    const w = new THREE.Group();
    w.position.set(0, WR, z);
    leanG.add(w);
    mesh(tyreGeo, mats.tyre, w);
    mesh(rimGeo, mats.metal, w);
    mesh(hubGeo, mats.metal, w);
    for (let k = 0; k < 4; k++) { const s = mesh(spokeGeo, mats.metal, w); s.rotation.x = (k * Math.PI) / 4; s.castShadow = false; }
    wheels.push(w);
  }

  // ---------------------------------------------------------------- frame (step-through city bike)
  const R = V(0, WR, WB), F = V(0, WR, -WB);
  const BB = V(0, 0.3, 0.08), ST = V(0, 0.86, 0.24), HT = V(0, 0.92, -0.38), HB = V(0, 0.7, -0.43);
  const tube = (a, b, r = 0.022, mat = mats.frame) => place(limb(r, mat), a, b);
  tube(BB, ST); tube(BB, HB, 0.026); tube(V(0, 0.5, 0.15), V(0, 0.78, -0.4), 0.02); // step-through
  tube(HB, HT, 0.025);
  for (const s of [-1, 1]) {
    tube(V(0.05 * s, WR, WB), V(0.02 * s, BB.y, BB.z), 0.012);
    tube(V(0.05 * s, WR, WB), V(0.02 * s, ST.y - 0.08, ST.z), 0.011);
    tube(V(0.05 * s, WR, -WB), V(0.02 * s, HB.y, HB.z), 0.014, mats.metal); // fork
  }
  // fenders, rack, basket-ish block
  const fender = track(new THREE.TorusGeometry(WR + 0.04, 0.03, 4, 16, Math.PI * 0.75).rotateY(Math.PI / 2));
  const fr = mesh(fender, mats.dark); fr.position.copy(R); fr.rotation.x = Math.PI * 0.05;
  const ff = mesh(fender, mats.dark); ff.position.copy(F); ff.rotation.x = Math.PI * 0.2;
  const rack = mesh(track(new THREE.BoxGeometry(0.14, 0.02, 0.42)), mats.dark); rack.position.set(0, 0.74, 0.5);
  // stem + handlebar
  const BAR = V(0, 1.06, -0.34);
  tube(HT, BAR, 0.016, mats.metal);
  const bar = mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8).rotateZ(Math.PI / 2)), mats.metal);
  bar.position.copy(BAR);
  for (const s of [-1, 1]) { const gp = mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 8).rotateZ(Math.PI / 2)), mats.dark); gp.position.set(0.27 * s, BAR.y, BAR.z); }
  // saddle + seatpost
  tube(ST, V(0, 0.95, 0.27), 0.014, mats.metal);
  const saddle = mesh(track(new THREE.BoxGeometry(0.16, 0.06, 0.27)), mats.dark);
  saddle.position.set(0, 0.97, 0.26);
  // lamp
  const lamp = mesh(track(new THREE.CylinderGeometry(0.04, 0.03, 0.07, 10).rotateX(Math.PI / 2)), mats.jersey);
  lamp.position.set(0, 0.86, -0.47);

  // ---------------------------------------------------------------- cranks
  const crank = new THREE.Group();
  crank.position.copy(BB);
  leanG.add(crank);
  const ring = mesh(track(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 18).rotateZ(Math.PI / 2)), mats.metal, crank);
  ring.position.x = 0.06;
  const CR = 0.17;
  for (const s of [-1, 1]) {
    const arm = mesh(track(new THREE.BoxGeometry(0.02, CR, 0.03)), mats.metal, crank);
    arm.position.set(0.085 * s, (CR / 2) * s, 0);
    const pedal = mesh(track(new THREE.BoxGeometry(0.1, 0.02, 0.07)), mats.dark, crank);
    pedal.position.set(0.13 * s, CR * s, 0);
  }

  // ---------------------------------------------------------------- rider
  const HIP = V(0, 1.0, 0.24);
  const SHO = V(0, 1.47, -0.02);
  const pelvis = mesh(track(new THREE.BoxGeometry(0.3, 0.16, 0.2)), mats.shorts); pelvis.position.copy(HIP);
  const torso = place(limb(0.15, mats.jersey), V(0, HIP.y + 0.05, HIP.z), SHO);
  void torso;
  const shoulders = mesh(track(new THREE.BoxGeometry(0.38, 0.12, 0.16)), mats.jersey);
  shoulders.position.copy(SHO); shoulders.rotation.x = -0.45;
  const neck = place(limb(0.045, mats.skin), SHO, V(0, 1.58, -0.07)); void neck;
  const head = mesh(track(new THREE.SphereGeometry(0.105, 14, 10)), mats.skin); head.position.set(0, 1.66, -0.1);
  const helmet = mesh(track(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), mats.helmet);
  helmet.position.set(0, 1.68, -0.09); helmet.scale.set(1, 0.95, 1.15);

  const legs = [-1, 1].map((s) => ({ s, thigh: limb(0.065, mats.shorts), shin: limb(0.045, mats.skin), shoe: mesh(track(new THREE.BoxGeometry(0.09, 0.06, 0.2)), mats.dark) }));
  const arms = [-1, 1].map((s) => ({ s, upper: limb(0.045, mats.jersey), fore: limb(0.035, mats.skin) }));

  // 2-bone IK: joint between a (root) and b (end) with lengths l1, l2, bending toward `hint`
  const ik = (a, b, l1, l2, hint, out) => {
    const d = tmpV.subVectors(b, a);
    let len = d.length();
    const maxL = l1 + l2 - 1e-3;
    if (len > maxL) { b = a.clone().addScaledVector(d.normalize(), maxL); len = maxL; d.subVectors(b, a); }
    const u = d.clone().normalize();
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const p = hint.clone().addScaledVector(u, -hint.dot(u)).normalize();
    return out.copy(a).addScaledVector(u, along).addScaledVector(p, h);
  };
  const knee = new THREE.Vector3(), elbow = new THREE.Vector3(), foot = new THREE.Vector3();
  const kneeHint = V(0, 0.3, -1), elbowHint = V(0, -0.4, 0.6);
  const hipP = new THREE.Vector3(), shoP = new THREE.Vector3(), hand = new THREE.Vector3();

  function update(state, dt) {
    pitchG.rotation.x = state.pitch || 0;
    leanG.rotation.z = -(state.lean || 0);
    for (const w of wheels) w.rotation.x = -(state.wheelAngle || 0);
    const ph = state.pedalPhase || 0;
    crank.rotation.x = -ph;
    for (const L of legs) {
      // pedal position in leanG space: crank rotation.x = −ph applied to (0.13s, CR·s, 0)
      foot.set(0.13 * L.s, BB.y + CR * L.s * Math.cos(ph), BB.z - CR * L.s * Math.sin(ph));
      hipP.set(0.1 * L.s, HIP.y, HIP.z);
      ik(hipP, foot.clone().add(tmpV.set(0, 0.04, 0)), 0.46, 0.46, kneeHint, knee);
      place(L.thigh, hipP, knee);
      place(L.shin, knee, foot);
      L.shoe.position.set(foot.x, foot.y + 0.04, foot.z - 0.03);
    }
    for (const A of arms) {
      shoP.set(0.18 * A.s, SHO.y, SHO.z);
      hand.set(0.27 * A.s, BAR.y + 0.02, BAR.z);
      ik(shoP, hand, 0.3, 0.3, elbowHint, elbow);
      place(A.upper, shoP, elbow);
      place(A.fore, elbow, hand);
    }
    void dt;
  }
  update({ pitch: 0, lean: 0, wheelAngle: 0, pedalPhase: 0 }, 0);

  return {
    object3D: root,
    update,
    dispose() { for (const g of geos) g.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}

export default createPlaceholderModel;

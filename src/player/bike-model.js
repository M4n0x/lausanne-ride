// City e-bike + rider (wave 2). Owner: bike-model agent.
//   createBikeModel(THREE) -> { object3D, update(state, dt), dispose(), getEye(out), setFirstPerson(bool), stats }
//
// Model space: metres, forward = −z, up = +y, origin = tyre contact point midway between the wheels.
// The player positions/yaws object3D; update() animates pitch (rotation.x = +pitch), lean
// (rotation.z = −lean), wheel spin (−wheelAngle), steering (fork + bar about the real head-tube axis),
// cranks (pedalPhase), legs (2-bone IK, feet on pedals), arms (IK to the grips), torso effort lean,
// brake pose (state.braking when the physics provides it, else inferred from deceleration beyond the
// natural slope/drag one), the left foot down when stopped, and a push pose (state.pushing: rider walks
// on the left, left hand on the bar, right hand on the saddle, distance-driven step cycle, bike upright;
// 0.3 s blend).
//
// Rendering: every part is built in the local frame of one rigid "bone"; all parts sharing a material
// are merged into ONE SkinnedMesh (rigid skinning, weight 1) driven by a single 20-bone skeleton.
// → 4 draw calls (paint, metal, matte, glow), ≈6–7 k triangles, colours via vertex colours.

const WB = 0.55;   // half wheelbase
const WR = 0.35;   // wheel radius
const CR = 0.17;   // crank length

const BONES = ['frame', 'steer', 'wheelF', 'wheelR', 'crank', 'pedalL', 'pedalR', 'pelvis', 'torso', 'head',
  'upperL', 'foreL', 'upperR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

const COL = {
  red: 0xe3262f, white: 0xf4f2ee, black: 0x1d1d1f, graphite: 0x3a3c40, silver: 0xc9ccd1, chain: 0x55585e,
  tread: 0x1a1a1a, wall: 0xc9b48c, leather: 0x7a4a2c, skin: 0xd6a383, hair: 0x4a3426,
  shirt: 0xefeae0, trousers: 0x2c3a52, shoe: 0xf2f1ec, sole: 0x3a3634, pack: 0x3b4a3f, lens: 0x16181c,
  lamp: 0xfff1c8, tail: 0xff2a20,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function createBikeModel(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group();
  root.name = 'bike-model';
  const pitchG = new THREE.Group();
  const leanG = new THREE.Group();
  root.add(pitchG); pitchG.add(leanG);

  // ------------------------------------------------------------------ part collection
  const parts = { paint: [], metal: [], matte: [], glow: [] };
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const UP = V(0, 1, 0);

  /** add(material, geometry, bone, colour | fn(pos)->hex, matrix?) — geometry is consumed. */
  function add(mat, geo, bone, color, matrix) {
    if (matrix) geo.applyMatrix4(matrix);
    parts[mat].push({ geo, bone: B[bone], color });
  }
  // matrix placing a +y-aligned primitive between a and b (length along y)
  function between(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    tmpQ.setFromUnitVectors(UP, d.clone().normalize());
    return new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), tmpQ, V(1, 1, 1));
  }
  function tube(mat, bone, a, b, r, color, segs = 8, r2 = r) {
    const len = a.distanceTo(b);
    add(mat, new THREE.CylinderGeometry(r2, r, len, segs, 1, true), bone, color, between(a, b));
  }
  function curve(mat, bone, pts, r, color, seg = 10, rad = 8) {
    add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad, false), bone, color);
  }
  function ball(mat, bone, p, sx, sy, sz, color, w = 10, h = 7) {
    add(mat, new THREE.SphereGeometry(1, w, h), bone, color, new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(p));
  }
  function box(mat, bone, p, sx, sy, sz, color, rot) {
    const m = new THREE.Matrix4();
    if (rot) m.makeRotationFromEuler(rot);
    m.setPosition(p);
    add(mat, new THREE.BoxGeometry(sx, sy, sz), bone, color, m);
  }
  function lathe(mat, bone, prof, color, segs = 10, matrix) {
    add(mat, new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), segs), bone, color, matrix);
  }
  // circular arc in the wheel (YZ) plane around `c`; φ measured from forward (−z) toward up
  class Arc extends THREE.Curve {
    constructor(c, R, a0, a1) { super(); this.c = c; this.R = R; this.a0 = a0; this.a1 = a1; }
    getPoint(t, out = new THREE.Vector3()) {
      const a = this.a0 + (this.a1 - this.a0) * t;
      return out.set(this.c.x, this.c.y + this.R * Math.sin(a), this.c.z - this.R * Math.cos(a));
    }
  }

  // ------------------------------------------------------------------ key frame points (model space)
  const RA = V(0, WR, WB), FA = V(0, WR, -WB);
  const BB = V(0, 0.28, 0.12);
  const ST = V(0, 0.78, 0.275);
  const HT_T = V(0, 0.86, -0.365), HT_B = V(0, 0.70, -0.415);
  const AX = new THREE.Vector3().subVectors(HT_T, HT_B).normalize(); // steering axis, pointing up
  const STEM = HT_T.clone().addScaledVector(AX, 0.1);
  const GRIP = [V(-0.27, 1.005, -0.245), V(0.27, 1.005, -0.245)]; // hands (L, R)
  const HIP = V(0, 1.04, 0.31);

  // ------------------------------------------------------------------ frame (bone 'frame')
  const P = 'paint';
  tube(P, 'frame', HT_B.clone().addScaledVector(AX, -0.03), HT_T.clone().addScaledVector(AX, 0.02), 0.031, COL.red, 12);
  // white Swiss cross on the head tube front
  {
    const n = V(0, -AX.z, AX.y).multiplyScalar(-1); // forward-facing normal of the head tube (≈ −z, tilted)
    const c = HT_B.clone().lerp(HT_T, 0.55).addScaledVector(n, 0.03);
    const e = new THREE.Euler(Math.atan2(AX.z, AX.y), 0, 0);
    box(P, 'frame', c, 0.012, 0.042, 0.006, COL.white, e);
    box(P, 'frame', c, 0.042, 0.012, 0.006, COL.white, e);
  }
  // collars
  tube(P, 'frame', HT_T.clone().addScaledVector(AX, 0.015), HT_T.clone().addScaledVector(AX, 0.035), 0.033, COL.black, 12);
  tube(P, 'frame', HT_B.clone().addScaledVector(AX, -0.045), HT_B.clone().addScaledVector(AX, -0.025), 0.033, COL.black, 12);
  // down tube (curved, step-through) + twin low top tube
  const downPts = [V(0, 0.735, -0.405), V(0, 0.55, -0.27), V(0, 0.38, -0.06), V(0, 0.29, 0.1)];
  curve(P, 'frame', downPts, 0.027, COL.red, 12, 10);
  curve(P, 'frame', [V(0, 0.835, -0.375), V(0, 0.71, -0.22), V(0, 0.565, 0.02), V(0, 0.505, 0.188)], 0.019, COL.red, 10, 8);
  // e-bike battery on the down tube + motor at the bottom bracket
  {
    const a = V(0, 0.61, -0.34), b = V(0, 0.42, -0.13);
    const m = between(a, b).multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.03));
    add(P, new THREE.CapsuleGeometry(0.034, a.distanceTo(b), 3, 8).scale(1, 1, 0.8), 'frame', COL.graphite, m);
    box('glow', 'frame', V(0, 0.585, -0.345), 0.012, 0.012, 0.012, 0x6bff8a);
  }
  ball(P, 'frame', V(0, 0.25, 0.09), 0.07, 0.075, 0.085, COL.graphite, 12, 8);
  // seat tube + white band
  tube(P, 'frame', BB, ST, 0.024, COL.red, 10);
  tube(P, 'frame', BB.clone().lerp(ST, 0.62), BB.clone().lerp(ST, 0.7), 0.0255, COL.white, 10);
  tube(P, 'frame', ST.clone().lerp(BB, 0.02), ST.clone().lerp(BB, -0.05), 0.028, COL.black, 10);
  // white pinstripe band on the down tube
  curve(P, 'frame', [V(0, 0.47, -0.17), V(0, 0.42, -0.11), V(0, 0.385, -0.065)], 0.0285, COL.white, 3, 10);
  // stays
  for (const s of [-1, 1]) {
    tube(P, 'frame', V(0.03 * s, BB.y, BB.z + 0.02), V(0.062 * s, RA.y, RA.z), 0.013, COL.red, 6, 0.011);
    tube(P, 'frame', V(0.024 * s, ST.y - 0.04, ST.z - 0.005), V(0.062 * s, RA.y + 0.02, RA.z - 0.01), 0.012, COL.red, 6, 0.01);
    box(P, 'frame', V(0.064 * s, RA.y + 0.008, RA.z), 0.008, 0.05, 0.04, COL.red);
  }
  // seat post + leather saddle
  const SADDLE = V(0, 0.965, 0.33);
  tube('metal', 'frame', ST, V(0, 0.935, 0.322), 0.0135, COL.silver);
  {
    const g = new THREE.SphereGeometry(1, 14, 8);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);            // −1 nose … +1 back
      const w = 0.3 + 0.7 * clamp((z + 0.35) / 1.1, 0, 1) ** 0.7;
      pos.setX(i, pos.getX(i) * w);
      if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) * 0.4);
    }
    g.computeVertexNormals();
    add('matte', g, 'frame', COL.leather, new THREE.Matrix4().makeScale(0.09, 0.04, 0.145).setPosition(SADDLE));
    for (const s of [-1, 1]) tube('metal', 'frame', V(0.035 * s, 0.94, 0.42), V(0.03 * s, 0.94, 0.24), 0.004, COL.silver, 4);
  }
  // rear rack (black)
  for (const s of [-1, 1]) {
    tube(P, 'frame', V(0.075 * s, 0.735, 0.33), V(0.075 * s, 0.735, 0.8), 0.008, COL.black, 6);
    tube(P, 'frame', V(0.075 * s, 0.735, 0.74), V(0.068 * s, RA.y + 0.03, RA.z + 0.02), 0.007, COL.black, 6);
    tube(P, 'frame', V(0.075 * s, 0.735, 0.36), V(0.03 * s, ST.y - 0.03, ST.z + 0.01), 0.006, COL.black, 6);
  }
  for (const z of [0.42, 0.56, 0.7]) tube(P, 'frame', V(-0.075, 0.738, z), V(0.075, 0.738, z), 0.006, COL.black, 6);
  tube(P, 'frame', V(-0.075, 0.735, 0.8), V(0.075, 0.735, 0.8), 0.008, COL.black, 6);
  // rear light
  box('glow', 'frame', V(0, 0.705, 0.815), 0.07, 0.03, 0.012, COL.tail);
  box(P, 'frame', V(0, 0.705, 0.8), 0.078, 0.038, 0.02, COL.black);
  // rear fender (white)
  add(P, new THREE.TubeGeometry(new Arc(V(0, 0, 0), WR + 0.035, 0.75, 3.45), 16, 0.016, 6, false).scale(2.0, 1, 1), 'frame', COL.white,
    new THREE.Matrix4().makeTranslation(RA.x, RA.y, RA.z));
  box('glow', 'frame', V(0, RA.y + (WR + 0.035) * Math.sin(3.2), RA.z - (WR + 0.035) * Math.cos(3.2) + 0.012), 0.04, 0.05, 0.008, 0xb3120c);
  // chain guard (white, right side) + lower chain run
  {
    const sh = new THREE.Shape();
    sh.moveTo(0.01, 0.29);
    sh.quadraticCurveTo(0.005, 0.405, 0.125, 0.41);
    sh.lineTo(0.555, 0.415);
    sh.quadraticCurveTo(0.6, 0.413, 0.6, 0.385);
    sh.lineTo(0.585, 0.37);
    sh.lineTo(0.235, 0.35);
    sh.quadraticCurveTo(0.2, 0.31, 0.13, 0.33);
    sh.quadraticCurveTo(0.05, 0.33, 0.04, 0.285);
    sh.lineTo(0.01, 0.29);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false, curveSegments: 4 });
    g.rotateY(-Math.PI / 2);
    g.translate(0.098, 0, 0);
    add(P, g, 'frame', COL.white);
    tube('metal', 'frame', V(0.072, BB.y - 0.1, BB.z), V(0.072, RA.y - 0.04, RA.z), 0.005, COL.chain, 4);
    ball('metal', 'frame', V(0.072, RA.y, RA.z), 0.006, 0.045, 0.045, COL.chain, 10, 4);
  }

  // ------------------------------------------------------------------ steering assembly (bone 'steer', built at steer = 0)
  for (const s of [-1, 1]) {
    curve(P, 'steer', [V(0.044 * s, 0.67, -0.428), V(0.048 * s, 0.53, -0.47), V(0.05 * s, 0.41, -0.518), V(0.052 * s, 0.355, -0.55)], 0.012, COL.red, 8, 6);
  }
  box(P, 'steer', HT_B.clone().addScaledVector(AX, -0.06), 0.11, 0.035, 0.05, COL.red, new THREE.Euler(Math.atan2(AX.z, AX.y), 0, 0));
  tube('metal', 'steer', HT_T, STEM, 0.016, COL.silver);
  curve('metal', 'steer', [STEM, V(0, 0.985, -0.372), V(0, 0.99, -0.385)], 0.0145, COL.silver, 4, 8);
  curve('metal', 'steer', [V(-0.3, 1.005, -0.2), V(-0.27, 1.005, -0.25), V(-0.2, 1.0, -0.335), V(-0.08, 0.993, -0.383), V(0, 0.99, -0.388),
    V(0.08, 0.993, -0.383), V(0.2, 1.0, -0.335), V(0.27, 1.005, -0.25), V(0.3, 1.005, -0.2)], 0.0105, COL.silver, 24, 6);
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const g = GRIP[i];
    tube('matte', 'steer', V(0.245 * s, 1.003, -0.29), V(0.302 * s, 1.006, -0.196), 0.0175, COL.leather, 8);
    tube('metal', 'steer', V(0.2 * s, 1.0, -0.335), V(0.255 * s, 0.995, -0.36), 0.005, COL.silver, 4); // brake lever
    void g;
  }
  ball('metal', 'steer', V(-0.16, 1.02, -0.355), 0.022, 0.014, 0.022, COL.silver, 10, 5); // bell
  // front lamp on the fork crown
  {
    const c = V(0, 0.79, -0.475);
    tube(P, 'steer', HT_B.clone().lerp(HT_T, 0.4), c.clone().add(V(0, 0, 0.03)), 0.007, COL.black, 4);
    add(P, new THREE.CylinderGeometry(0.036, 0.03, 0.075, 14).rotateX(Math.PI / 2), 'steer', COL.black, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
    add('glow', new THREE.CircleGeometry(0.031, 14).rotateY(Math.PI), 'steer', COL.lamp, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z - 0.0385));
  }
  // front fender (white)
  add(P, new THREE.TubeGeometry(new Arc(V(0, 0, 0), WR + 0.035, 0.25, 2.55), 14, 0.016, 6, false).scale(2.0, 1, 1), 'steer', COL.white,
    new THREE.Matrix4().makeTranslation(FA.x, FA.y, FA.z));

  // ------------------------------------------------------------------ wheels (bones wheelF / wheelR, local origin = axle)
  for (const bone of ['wheelF', 'wheelR']) {
    const tyre = new THREE.TorusGeometry(WR - 0.025, 0.025, 8, 32).rotateY(Math.PI / 2);
    add('matte', tyre, bone, (p) => {
      const c = (Math.hypot(p.y, p.z) - (WR - 0.025)) / 0.025;
      return c > 0.45 ? COL.tread : c > -0.85 ? COL.wall : COL.black;
    });
    add('metal', new THREE.TorusGeometry(WR - 0.052, 0.011, 4, 32).rotateY(Math.PI / 2).scale(1.7, 1, 1), bone, COL.silver);
    add('metal', new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10).rotateZ(Math.PI / 2), bone, COL.silver);
    for (const s of [-1, 1]) add('metal', new THREE.CylinderGeometry(0.034, 0.034, 0.006, 12).rotateZ(Math.PI / 2), bone, COL.silver, new THREE.Matrix4().makeTranslation(0.032 * s, 0, 0));
    const N = 28, rr = WR - 0.06;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, s = i % 2 ? 1 : -1, ah = a + s * 0.45 * (i % 4 < 2 ? 1 : -1);
      tube('metal', bone, V(0.03 * s, 0.032 * Math.cos(ah), 0.032 * Math.sin(ah)), V(0, rr * Math.cos(a), rr * Math.sin(a)), 0.0016, COL.silver, 3);
    }
  }

  // ------------------------------------------------------------------ cranks + pedals
  add('metal', new THREE.CylinderGeometry(0.1, 0.1, 0.005, 24).rotateZ(Math.PI / 2), 'crank', COL.silver, new THREE.Matrix4().makeTranslation(0.072, 0, 0));
  add('metal', new THREE.CylinderGeometry(0.015, 0.015, 0.19, 8).rotateZ(Math.PI / 2), 'crank', COL.silver);
  for (const s of [-1, 1]) {
    box('metal', 'crank', V(0.088 * s, (CR / 2) * s, 0), 0.014, CR + 0.03, 0.026, COL.silver);
    const pb = s < 0 ? 'pedalL' : 'pedalR';
    box('matte', pb, V(0.03 * s, 0, 0), 0.095, 0.02, 0.07, COL.black);
    box('glow', pb, V(0.03 * s, 0, 0.036), 0.07, 0.012, 0.003, 0xd9a030);
  }

  // ------------------------------------------------------------------ rider
  const M = 'matte';
  // pelvis (local: origin hip centre)
  ball(M, 'pelvis', V(0, 0.0, 0.0), 0.155, 0.1, 0.12, COL.trousers, 12, 7);
  // torso (origin hip centre, +y up the spine, −z forward)
  lathe(M, 'torso', [[0, -0.04], [0.135, 0.0], [0.145, 0.06], [0.14, 0.12], [0.15, 0.22], [0.17, 0.33], [0.18, 0.42], [0.16, 0.48], [0.07, 0.535], [0, 0.54]],
    (p) => (p.y < 0.085 ? COL.trousers : p.y < 0.1 ? COL.leather : COL.shirt), 12, new THREE.Matrix4().makeScale(1, 1, 0.68));
  // backpack + straps
  add(M, new THREE.CapsuleGeometry(0.11, 0.16, 3, 8).scale(1.15, 1, 0.5), 'torso', COL.pack, new THREE.Matrix4().makeTranslation(0, 0.3, 0.155));
  box(M, 'torso', V(0, 0.39, 0.215), 0.15, 0.06, 0.02, 0x2f3b33);
  for (const s of [-1, 1]) curve(M, 'torso', [V(0.09 * s, 0.44, 0.1), V(0.105 * s, 0.47, -0.02), V(0.1 * s, 0.36, -0.115), V(0.11 * s, 0.2, -0.1)], 0.012, 0x2f3b33, 6, 4);
  // head (origin neck base, +y up)
  tube(M, 'head', V(0, -0.02, 0.0), V(0, 0.11, -0.01), 0.048, COL.skin, 8);
  ball(M, 'head', V(0, 0.175, -0.015), 0.095, 0.112, 0.105, COL.skin, 14, 10);
  ball(M, 'head', V(0, 0.15, -0.115), 0.014, 0.025, 0.02, COL.skin, 6, 4); // nose
  ball(M, 'head', V(0, 0.175, 0.03), 0.09, 0.09, 0.085, COL.hair, 10, 6); // hair at the back
  for (const s of [-1, 1]) ball(M, 'head', V(0.094 * s, 0.17, 0.0), 0.016, 0.028, 0.02, COL.skin, 6, 4); // ears
  box(M, 'head', V(0, 0.185, -0.103), 0.17, 0.034, 0.04, COL.lens, new THREE.Euler(0.12, 0, 0)); // sunglasses
  {
    const g = new THREE.SphereGeometry(0.128, 16, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    add(M, g, 'head', (p) => (Math.abs(p.x) < 0.024 * 1.0 && p.y > 0.0 ? COL.red : COL.white),
      new THREE.Matrix4().makeScale(0.93, 0.92, 1.12).setPosition(0, 0.19, -0.005));
    box(M, 'head', V(0, 0.225, -0.14), 0.16, 0.012, 0.05, COL.black, new THREE.Euler(-0.25, 0, 0)); // visor
    for (const s of [-1, 1]) tube(M, 'head', V(0.09 * s, 0.2, 0.0), V(0.06 * s, 0.09, -0.03), 0.004, COL.black, 3); // strap
  }
  // arms: upper (rolled shirt sleeve) along +y; forearm (skin) + fist
  for (const s of ['L', 'R']) {
    lathe(M, 'upper' + s, [[0, -0.05], [0.045, -0.035], [0.056, 0.0], [0.05, 0.12], [0.046, 0.25], [0.048, 0.285], [0, 0.3]], COL.shirt, 9);
    lathe(M, 'fore' + s, [[0, -0.02], [0.038, -0.005], [0.04, 0.06], [0.033, 0.2], [0.027, 0.245], [0, 0.255]], COL.skin, 8);
    ball(M, 'fore' + s, V(0, 0.27, -0.006), 0.04, 0.05, 0.036, COL.skin, 8, 6);
  }
  // legs: thigh / shin (trousers) along +y; foot (sneaker) origin at ankle, toes −z
  const L1 = 0.45, L2 = 0.455;
  for (const s of ['L', 'R']) {
    lathe(M, 'thigh' + s, [[0, -0.05], [0.07, -0.03], [0.08, 0.05], [0.074, 0.22], [0.058, 0.4], [0.05, L1], [0, L1 + 0.03]], COL.trousers, 10);
    lathe(M, 'shin' + s, [[0, -0.03], [0.052, -0.01], [0.054, 0.12], [0.046, 0.3], [0.04, L2 - 0.02], [0.042, L2], [0, L2 + 0.01]], COL.trousers, 9);
    const g = new THREE.CapsuleGeometry(0.044, 0.17, 3, 9).rotateX(Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { if (pos.getY(i) < -0.02) pos.setY(i, -0.02 - (-0.02 - pos.getY(i)) * 0.3); }
    g.computeVertexNormals();
    add(M, g, 'foot' + s, (p) => (p.y < -0.055 ? COL.sole : COL.shoe), new THREE.Matrix4().makeScale(1, 0.95, 1).setPosition(0, -0.045, -0.055));
    tube(M, 'foot' + s, V(0, -0.03, 0.0), V(0, 0.05, 0.0), 0.04, COL.shoe, 8); // ankle collar
  }

  // ------------------------------------------------------------------ merge into skinned meshes
  const bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; leanG.add(b); return b; });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.18 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.75 }),
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const col = new THREE.Color();
  const pv = new THREE.Vector3();
  let triangles = 0;
  const meshes = [];
  for (const [key, list] of Object.entries(parts)) {
    if (!list.length) continue;
    let nv = 0, ni = 0;
    for (const p of list) {
      if (!p.geo.index) { const n = p.geo.attributes.position.count; p.geo.setIndex([...Array(n).keys()]); }
      nv += p.geo.attributes.position.count; ni += p.geo.index.count;
    }
    const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), color = new Float32Array(nv * 3);
    const skinIndex = new Uint16Array(nv * 4), skinWeight = new Float32Array(nv * 4);
    const index = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const p of list) {
      const pa = p.geo.attributes.position, na = p.geo.attributes.normal, ia = p.geo.index;
      for (let i = 0; i < pa.count; i++) {
        const k = vo + i;
        pv.fromBufferAttribute(pa, i);
        position.set([pv.x, pv.y, pv.z], k * 3);
        if (na) normal.set([na.getX(i), na.getY(i), na.getZ(i)], k * 3);
        col.setHex(typeof p.color === 'function' ? p.color(pv) : p.color);
        color.set([col.r, col.g, col.b], k * 3);
        skinIndex[k * 4] = p.bone; skinWeight[k * 4] = 1;
      }
      for (let i = 0; i < ia.count; i++) index[io + i] = ia.getX(i) + vo;
      vo += pa.count; io += ia.count;
      p.geo.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    triangles += ni / 3;
    const mesh = new THREE.SkinnedMesh(g, mats[key]);
    mesh.name = `bike-${key}`;
    mesh.castShadow = key !== 'glow';
    mesh.receiveShadow = key !== 'glow';
    mesh.frustumCulled = false; // bone-driven; bounding sphere would be stale
    leanG.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    meshes.push(mesh);
  }

  // first-person eye anchor (child of the head bone)
  const eye = new THREE.Object3D();
  eye.position.set(0, 0.19, -0.085);
  bones[B.head].add(eye);

  // ------------------------------------------------------------------ animation
  const m4 = new THREE.Matrix4(), mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), steerM = new THREE.Matrix4();
  const torsoM = new THREE.Matrix4(), pelvisM = new THREE.Matrix4();
  const vX = new THREE.Vector3(), vY = new THREE.Vector3(), vZ = new THREE.Vector3(), vT = new THREE.Vector3();
  const setBone = (i, m) => m.decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
  const ZF = V(0, 0, 1), XF = V(1, 0, 0);
  // matrix with +y along dir from `a`, twist so that local z stays close to `hint`
  function aim(out, a, dir, hint = ZF) {
    vY.copy(dir).normalize();
    vX.crossVectors(vY, hint);
    if (vX.lengthSq() < 1e-6) vX.crossVectors(vY, XF);
    vX.normalize();
    vZ.crossVectors(vX, vY);
    return out.makeBasis(vX, vY, vZ).setPosition(a);
  }
  // 2-bone IK: joint position for root a, end b, lengths l1/l2, bending toward hint
  const ikD = new THREE.Vector3(), ikP = new THREE.Vector3();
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

  const FP_HIDE = [B.head, B.torso, B.upperL, B.upperR]; // camera sits inside these in first person
  const anim = { effort: 0, brake: 0, foot: 0, push: 0, walk: 0, walkAmp: 0, prevSpeed: null, look: 0, fp: false, t: 0 };
  const hipJ = [V(), V()], ankle = [V(), V()], knee = V(), pedal = V(), sho = V(), elbow = V(), hand = V(), grip = V(), gnd = V();
  const hip = V(), pushHip = V(), walkAnk = V();
  const kneeHint = [V(-0.15, 0.25, -1), V(0.15, 0.25, -1)];
  const elbowHint = [V(-0.6, -0.5, 0.5), V(0.6, -0.5, 0.5)];
  const pushElbowHint = [V(-0.5, -0.6, 0.3), V(-0.2, -0.6, 0.5)];
  const ANKLE_OFF = V(0, 0.075, 0.07);
  const SADDLE_HAND = V(0.0, 1.0, 0.24);  // right hand on the saddle nose while pushing
  const Z_AXIS = V(0, 0, 1);
  const smooth = (t) => t * t * (3 - 2 * t);

  function update(state = {}, dt = 0) {
    dt = clamp(fin(dt), 0, 0.25);
    const speed = fin(state.speed), slope = clamp(fin(state.slope), -2, 2);
    const grounded = state.grounded !== false;
    const ph = fin(state.pedalPhase), wa = fin(state.wheelAngle);
    const steer = clamp(fin(state.steer), -1, 1);
    const pushing = state.pushing === true;
    const k = (rate) => 1 - Math.exp(-rate * dt);

    // push blend: linear over 0.3 s, eased
    anim.push = clamp(anim.push + (pushing ? 1 : -1) * dt / 0.3, 0, 1);
    const PU = smooth(anim.push);

    // braking: physics flag when present, else inferred from deceleration beyond slope + rolling + drag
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
    // walking: step cycle driven by distance (stride 1.3 m per left+right cycle)
    anim.walk = (anim.walk + Math.min(Math.abs(speed), 3) * dt * (2 * Math.PI / 1.3)) % (2 * Math.PI * 1000);
    anim.walkAmp += (clamp(Math.abs(speed) / 0.8, 0, 1) - anim.walkAmp) * k(6);
    anim.t += dt;
    const E = anim.effort, BR = anim.brake, F = anim.foot * (1 - PU), RI = 1 - PU;
    const pitch = clamp(fin(state.pitch), -0.7, 0.7);

    // whole-bike orientation (+ a little tilt toward the planted foot); upright while pushed
    const tilt = 0.16 * F;
    pitchG.rotation.x = pitch - 0.025 * BR;
    leanG.rotation.z = (-clamp(fin(state.lean), -0.7, 0.7) + tilt) * RI;

    // frame + steering
    setBone(B.frame, m4.identity());
    const delta = steer * 0.6 / (1 + (speed / 6) ** 2);
    steerM.makeTranslation(HT_T.x, HT_T.y, HT_T.z)
      .multiply(mA.makeRotationAxis(AX, -delta))
      .multiply(mB.makeTranslation(-HT_T.x, -HT_T.y, -HT_T.z));
    setBone(B.steer, steerM);
    setBone(B.wheelF, m4.copy(steerM).multiply(mA.makeTranslation(FA.x, FA.y, FA.z)).multiply(mB.makeRotationX(-wa)));
    setBone(B.wheelR, m4.makeTranslation(RA.x, RA.y, RA.z).multiply(mB.makeRotationX(-wa)));
    setBone(B.crank, m4.makeTranslation(BB.x, BB.y, BB.z).multiply(mB.makeRotationX(-ph)));

    // pelvis + torso (riding pose blended with the walking-beside pose)
    const W = anim.walk, WA = anim.walkAmp;
    const ang = ((58 - 15 * E + 7 * BR + 6 * F) * RI + 76 * PU) * Math.PI / 180; // spine angle above horizontal
    const bob = 0.012 * E * Math.abs(Math.sin(ph));
    hip.set(0, HIP.y - 0.045 * F + bob, HIP.z + 0.035 * BR - 0.1 * F);
    pushHip.set(-0.42, 0.95 + 0.018 * WA * Math.abs(Math.cos(W)), 0.05);
    hip.lerp(pushHip, PU);
    hip.y += 0.1 * Math.sin(Math.PI * PU); // hop on / off
    const upright = -pitch * PU;           // walker stays vertical on slopes/stairs
    pelvisM.makeTranslation(hip.x, hip.y, hip.z).multiply(mA.makeRotationX(upright - 0.25 * RI))
      .multiply(mB.makeRotationY(-0.2 * PU + 0.12 * WA * PU * Math.sin(W)));
    setBone(B.pelvis, pelvisM);
    torsoM.makeTranslation(hip.x, hip.y, hip.z)
      .multiply(mA.makeRotationX(upright))
      .multiply(mB.makeRotationY(0.06 * E * Math.sin(ph) - 0.35 * PU))
      .multiply(m4.makeRotationZ(0.05 * E * Math.cos(ph) + 0.08 * F));
    torsoM.multiply(m4.makeRotationX(-(Math.PI / 2 - ang)));
    setBone(B.torso, torsoM);
    m4.copy(torsoM).multiply(mA.makeTranslation(0, 0.525, 0))
      .multiply(mB.makeRotationX((Math.PI / 2 - ang) * 0.8 - 0.05));
    m4.multiply(mA.makeRotationY(-anim.look * RI + 0.3 * PU));
    setBone(B.head, m4);

    // legs
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      hipJ[i].set(0.092 * s, 0, 0).applyMatrix4(pelvisM);
      pedal.set(0, BB.y + CR * s * Math.cos(ph), BB.z - CR * s * Math.sin(ph));
      const alpha = ph + (s < 0 ? Math.PI : 0);
      let fp = -0.03 + 0.13 * Math.cos(alpha - 0.5);
      pedal.x = 0.115 * s;
      setBone(i === 0 ? B.pedalL : B.pedalR, m4.makeTranslation(pedal.x - 0.03 * s, pedal.y, pedal.z).multiply(mA.makeRotationX(fp)));
      ankle[i].copy(ANKLE_OFF).applyAxisAngle(XF, fp).add(pedal);
      if (i === 0 && F > 0.001) {
        // planted foot: ground point beside the bike, expressed in the tilted lean frame
        gnd.set(-0.36, 0, -0.02).applyAxisAngle(Z_AXIS, -leanG.rotation.z);
        gnd.y += 0.075;
        const lift = 0.12 * Math.sin(Math.PI * F);
        ankle[i].lerp(gnd, F); ankle[i].y += lift;
        fp *= 1 - F;
      }
      if (PU > 0.001) {
        // walking beside the bike: feet on the (pitched) ground plane, swing forward with a lift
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
    // arms → grips (follow the steered bar); pushing: left hand on the left grip, right hand on the saddle
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      sho.set(0.185 * s, 0.455, 0.0).applyMatrix4(torsoM);
      grip.copy(GRIP[i]).applyMatrix4(steerM);
      hand.copy(grip).add(vT.set(0, 0.01, 0.0));
      if (i === 1 && PU > 0.001) hand.lerp(SADDLE_HAND, PU);
      vT.copy(elbowHint[i]).lerp(pushElbowHint[i], PU);
      ik(sho, hand, 0.29, 0.265, vT, elbow);
      setBone(i === 0 ? B.upperL : B.upperR, aim(m4, sho, vT.subVectors(elbow, sho)));
      setBone(i === 0 ? B.foreL : B.foreR, aim(m4, elbow, vT.subVectors(hand, elbow)));
    }
    if (anim.fp) for (const b of FP_HIDE) bones[b].scale.setScalar(1e-3);
  }
  update({}, 0);
  anim.prevSpeed = null;

  return {
    object3D: root,
    update,
    stats: { triangles, drawCalls: meshes.length, bones: bones.length },
    /** World-space position of the rider's eyes (for the first-person camera). */
    getEye(out = new THREE.Vector3()) {
      root.updateWorldMatrix(true, true);
      return eye.getWorldPosition(out);
    },
    /** Hide the head (camera sits inside it). */
    setFirstPerson(v) { anim.fp = !!v; for (const b of FP_HIDE) bones[b].scale.setScalar(anim.fp ? 1e-3 : 1); },
    dispose() {
      for (const m of meshes) { m.geometry.dispose(); m.removeFromParent(); }
      for (const m of Object.values(mats)) m.dispose();
      skeleton.dispose();
    },
  };
}

export default createBikeModel;

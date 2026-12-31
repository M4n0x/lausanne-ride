// Facade details as instances (Wave 5/6): balconies (concrete slab + metal railing: interwar to modern
// blocks), wrought-iron balconies on a thin stone slab (old town, Belle Époque 1st / top floors) and shop
// awnings. Placed by the pipeline (pipeline/buildings/build.py facade_details, by construction era) in
// public/data/buildings/details.bin.gz:
//   'CMD1', u32 n, n × (f32 x, y, z, heading, width, u8 kind, u8 variant, u16 building)
//   building = footprint id + 1 (0 = unknown): details of ctx.hiddenBuildings are skipped (ARCHITECTURE §5.6)
//   kind 0 balcony, 1 awning, 2 wrought-iron balcony, 3 street door (sill on the local street level)
// heading = outward normal of the facade (dir = (sin h, 0, −cos h)), y = balcony slab top / awning top.
// Street doors: one per entrance of the register of buildings (pipeline/buildings/entrances.py), with its number plate (numbers.js).
// Four InstancedMeshes (4 draw calls + their casts into the near cascades: SHADOW_NEAR_LAYER); only instances within RADIUS of the camera are
// uploaded (re-picked when the camera moved, put in order when it turns), scaled down to nothing at the edge so they don't pop.
// Loaded after `ready`.

import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { castFirst, nearSunLine } from '../sky/casters.js';
import { createNumbers, NUMBERS_FILE, parseNumbers, SEEN } from './numbers.js';
import { isHiddenAt, partsById, hideStamp } from './hide.js';

const FILE = 'buildings/details.bin.gz';
const RADIUS = 260;
const FADE = 40;
const MAX_VISIBLE = 6000;
const MOVE = 4, TURN = 6 * Math.PI / 180;   // m, rad: from here on they are put in order again (arrange)

export function parseDetails(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMD1') throw new Error(`details: bad magic ${magic}`);
  const n = dv.getUint32(4, true);
  const out = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), w: new Float32Array(n), kind: new Uint8Array(n), variant: new Uint8Array(n), building: new Int32Array(n) };
  for (let i = 0, o = 8; i < n; i++, o += 24) {
    out.x[i] = dv.getFloat32(o, true); out.y[i] = dv.getFloat32(o + 4, true); out.z[i] = dv.getFloat32(o + 8, true);
    out.h[i] = dv.getFloat32(o + 12, true); out.w[i] = dv.getFloat32(o + 16, true);
    out.kind[i] = dv.getUint8(o + 20); out.variant[i] = dv.getUint8(o + 21); out.building[i] = dv.getUint16(o + 22, true) - 1;
  }
  return out;
}

// unit-width geometries, facade plane at z = 0, outward = −z, origin at the slab top / awning top
function boxInto(pos, nrm, col, x0, x1, y0, y1, z0, z1, c) {
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const F = [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 4, 7, 3, [-1, 0, 0]], [1, 2, 6, 5, [1, 0, 0]], [3, 7, 6, 2, [0, 1, 0]], [0, 1, 5, 4, [0, -1, 0]]];
  for (const [a, b, cc, d, n] of F) {
    for (const tri of [[a, b, cc], [a, cc, d]]) {
      const [A, B, C] = tri.map((k) => P[k]);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const t = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? tri : [tri[0], tri[2], tri[1]];   // CCW seen from outside
      for (const k of t) { pos.push(...P[k]); nrm.push(...n); col.push(...c); }
    }
  }
}

function balconyGeometry(THREE) {
  const pos = [], nrm = [], col = [];
  const slab = [0.62, 0.60, 0.57], metal = [0.09, 0.09, 0.09];
  const D = 1.15;
  boxInto(pos, nrm, col, -0.5, 0.5, -0.16, 0, -D, 0, slab);                   // slab
  boxInto(pos, nrm, col, -0.5, 0.5, -0.24, -0.16, -D - 0.02, -D + 0.06, slab); // drip edge
  boxInto(pos, nrm, col, -0.5, 0.5, 0.98, 1.03, -D + 0.02, -D + 0.07, metal);  // hand rail
  boxInto(pos, nrm, col, -0.5, 0.5, 0.08, 0.12, -D + 0.03, -D + 0.06, metal);  // bottom rail
  for (let k = 0; k <= 14; k++) {                                                // balusters
    const x = -0.49 + (0.98 * k) / 14;
    boxInto(pos, nrm, col, x - 0.006, x + 0.006, 0.0, 0.98, -D + 0.035, -D + 0.055, metal);
  }
  for (const s of [-1, 1]) {                                                       // side rails
    const x = s * 0.49;
    boxInto(pos, nrm, col, x - 0.02, x + 0.02, 0.98, 1.03, -D + 0.05, 0, metal);
    for (let k = 1; k <= 4; k++) boxInto(pos, nrm, col, x - 0.006, x + 0.006, 0, 0.98, -D * (k / 5) - 0.01, -D * (k / 5) + 0.01, metal);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function ironBalconyGeometry(THREE) {
  // shallow stone slab (moulded edge, two consoles) and a wrought-iron railing: dense bars, a scroll band
  const pos = [], nrm = [], col = [];
  const stone = [0.78, 0.74, 0.66], iron = [0.05, 0.05, 0.055];
  const D = 0.62;
  boxInto(pos, nrm, col, -0.5, 0.5, -0.14, 0, -D, 0, stone);
  boxInto(pos, nrm, col, -0.5, 0.5, -0.2, -0.14, -D + 0.04, -0.02, stone);
  for (const x of [-0.36, 0.36]) boxInto(pos, nrm, col, x - 0.05, x + 0.05, -0.45, -0.2, -D + 0.12, 0, stone);
  const z0 = -D + 0.05, z1 = -D + 0.075;
  boxInto(pos, nrm, col, -0.5, 0.5, 0.93, 0.97, z0 - 0.01, z1 + 0.01, iron);    // hand rail
  boxInto(pos, nrm, col, -0.5, 0.5, 0.02, 0.05, z0, z1, iron);                  // bottom rail
  boxInto(pos, nrm, col, -0.5, 0.5, 0.2, 0.22, z0, z1, iron);                   // scroll band
  boxInto(pos, nrm, col, -0.5, 0.5, 0.78, 0.8, z0, z1, iron);
  for (let k = 0; k <= 12; k++) {
    const x = -0.49 + (0.98 * k) / 12;
    boxInto(pos, nrm, col, x - 0.005, x + 0.005, 0.02, 0.95, z0, z1, iron);
    if (k < 12) boxInto(pos, nrm, col, x + 0.025, x + 0.055, 0.06, 0.18, z0, z1, iron);   // scroll motif
  }
  for (const sx of [-1, 1]) boxInto(pos, nrm, col, sx * 0.49 - 0.01, sx * 0.49 + 0.01, 0.02, 0.97, -D + 0.05, 0, iron);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function awningGeometry(THREE) {
  // sloped canvas from the wall (y = 0) out 1.4 m, down 0.55 m, with a 0.25 m valance. A closed slab 2.5 cm
  // thick (single-sided material): the old two coincident sheets z-fought and the down-facing one fed the
  // shadow normal bias the wrong way (QA w9 oldtown-31 acne). No side arms: they stuck up past the canvas
  // ends and read as flaps (QA w9 oldtown-20, slopes-18)
  const pos = [], nrm = [], col = [];
  const c = [1, 1, 1], under = [0.8, 0.8, 0.8], T = 0.025;
  const quad = (A, B, C, D, n, cc) => {   // A B C D counter-clockwise seen along -n
    for (const P of [A, B, C, A, C, D]) { pos.push(...P); nrm.push(...n); col.push(...cc); }
  };
  const k = Math.hypot(1.4, 0.55), ny = 1.4 / k, nz = -0.55 / k;
  const tw0 = [-0.5, 0, 0], tw1 = [0.5, 0, 0], tt1 = [0.5, -0.55, -1.4], tt0 = [-0.5, -0.55, -1.4];
  const dn = (P) => [P[0], P[1] - T, P[2]];
  quad(tw0, tt0, tt1, tw1, [0, ny, nz], c);                                   // top, up and out
  quad(dn(tw0), dn(tw1), dn(tt1), dn(tt0), [0, -ny, -nz], under);              // underside
  quad(tt0, dn(tt0), dn(tt1), tt1, [0, 0, -1], c);                             // front edge
  quad(tw0, tw1, dn(tw1), dn(tw0), [0, 0, 1], under);                          // back (against the wall)
  quad(tw0, dn(tw0), dn(tt0), tt0, [-1, 0, 0], c);                             // ends
  quad(tw1, tt1, dn(tt1), dn(tw1), [1, 0, 0], c);
  boxInto(pos, nrm, col, -0.5, 0.5, -0.8, -0.55 - T, -1.42, -1.39, c);       // valance
  // fix the winding against the declared normals (CCW from outside)
  for (let t = 0; t < pos.length; t += 9) {
    const ux = pos[t + 3] - pos[t], uy = pos[t + 4] - pos[t + 1], uz = pos[t + 5] - pos[t + 2];
    const vx = pos[t + 6] - pos[t], vy = pos[t + 7] - pos[t + 1], vz = pos[t + 8] - pos[t + 2];
    const d = (uy * vz - uz * vy) * nrm[t] + (uz * vx - ux * vz) * nrm[t + 1] + (ux * vy - uy * vx) * nrm[t + 2];
    if (d < 0) for (let e = 0; e < 3; e++) { const a = pos[t + 3 + e]; pos[t + 3 + e] = pos[t + 6 + e]; pos[t + 6 + e] = a; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// street door (unit width = 1.3 m opening incl. surround): a stone surround and step (untinted) and a panel
// (tinted per instance). Origin at the sill on the street, facade plane z = 0, outward = −z
function doorGeometry(THREE) {
  const pos = [], nrm = [], col = [];
  const st = [0.80, 0.77, 0.70];
  boxInto(pos, nrm, col, -0.5, -0.38, 0, 2.42, -0.07, 0.02, st);             // jambs
  boxInto(pos, nrm, col, 0.38, 0.5, 0, 2.42, -0.07, 0.02, st);
  boxInto(pos, nrm, col, -0.5, 0.5, 2.28, 2.46, -0.08, 0.02, st);            // lintel
  boxInto(pos, nrm, col, -0.5, 0.5, -0.6, 0.04, -0.32, 0.02, [0.62, 0.61, 0.58]); // step (into the pavement)
  const frame = pos.length / 3;
  boxInto(pos, nrm, col, -0.38, 0.38, 0.04, 2.28, -0.02, 0.02, [0.55, 0.55, 0.55]);  // leaf: the dark rebate ...
  // ... stiles and rails proud of it, three raised panels, a transom bar, and a glazed fanlight (QA w13 flon-29)
  for (const [a, b, c, d] of [[-0.36, -0.27, 0.05, 1.84], [0.27, 0.36, 0.05, 1.84], [-0.27, 0.27, 0.05, 0.24],
    [-0.27, 0.27, 0.86, 1.0], [-0.27, 0.27, 1.72, 1.84]]) boxInto(pos, nrm, col, a, b, c, d, -0.045, -0.02, [1, 1, 1]);
  boxInto(pos, nrm, col, -0.22, 0.22, 0.30, 0.80, -0.036, -0.02, [0.92, 0.92, 0.92]);
  for (const x of [-0.115, 0.115]) boxInto(pos, nrm, col, x - 0.09, x + 0.09, 1.06, 1.66, -0.036, -0.02, [0.92, 0.92, 0.92]);
  boxInto(pos, nrm, col, -0.38, 0.38, 1.84, 1.90, -0.06, -0.02, [1.1, 1.1, 1.1]);
  boxInto(pos, nrm, col, -0.35, 0.35, 1.92, 2.25, -0.026, -0.02, [0.30, 0.34, 0.40]);
  boxInto(pos, nrm, col, -0.012, 0.012, 1.90, 2.27, -0.04, -0.02, [1, 1, 1]);
  boxInto(pos, nrm, col, 0.24, 0.3, 1.0, 1.06, -0.07, -0.02, [3.2, 3.0, 2.6]); // handle (brass, ×tint)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(Float32Array.from({ length: pos.length / 3 }, (_, k) => (k < frame ? 0 : 1)), 1));
  return g;
}
const DOOR_TINT = [[0.27, 0.19, 0.13], [0.20, 0.25, 0.21], [0.16, 0.16, 0.18], [0.38, 0.26, 0.16], [0.30, 0.12, 0.10],
  [0.22, 0.27, 0.33], [0.33, 0.24, 0.17], [0.24, 0.25, 0.25]];   // none as pale as plaster: it read as a frame around the bare wall

const BALC_TINT = [[1, 1, 1], [0.95, 0.93, 0.9], [0.85, 0.86, 0.86], [1.0, 0.97, 0.92]];
// canvas of the awnings by name (pipeline/buildings/looks.py): the rule takes one of the first six, a front on a street photo has its own (striped: red and white from afar)
export const AWNINGS = ['red', 'green', 'blue', 'beige', 'grey', 'rust', 'white', 'striped'];
const AWN = [[0.42, 0.10, 0.10], [0.13, 0.27, 0.18], [0.12, 0.16, 0.30], [0.60, 0.52, 0.38], [0.25, 0.25, 0.26], [0.55, 0.20, 0.08], [0.70, 0.68, 0.63], [0.66, 0.32, 0.27]];

export async function createDetails(ctx, assetsLoad, shadows) {
  const { THREE } = ctx;
  let data;
  try { data = parseDetails(await assetsLoad(FILE)); } catch (e) { console.warn('[buildings] details unavailable', e?.message || e); return null; }
  const root = new THREE.Group();
  root.name = 'buildings-details';
  const mk = (geo, mat, name) => {
    const m = new THREE.InstancedMesh(geo, mat, MAX_VISIBLE);
    m.name = name;
    m.count = 0;
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    m.frustumCulled = false;
    // near-only caster layer (sky/math.js): drawn by the main camera, casts into the finest cascades only
    m.layers.set(SHADOW_NEAR_LAYER);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.userData.first = m.userData.all = 0;
    castFirst(ctx, m);
    root.add(m);
    return m;
  };
  const balcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.0 });
  const awnMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const balc = mk(balconyGeometry(THREE), balcMat, 'buildings-balconies');
  const awn = mk(awningGeometry(THREE), awnMat, 'buildings-awnings');
  const ironMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.0 });
  const iron = mk(ironBalconyGeometry(THREE), ironMat, 'buildings-iron-balconies');
  const doorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  doorMat.customProgramCacheKey = () => 'buildings-doors-v2';          // the frame keeps its stone, only the leaf takes the tint: one draw call for both
  doorMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint;')
      .replace('#include <color_vertex>', 'vColor = vec4(1.0);\nvColor.rgb *= color * mix(vec3(1.0), instanceColor.rgb, aTint);');
  };
  const doorL = mk(doorGeometry(THREE), doorMat, 'buildings-doors');
  const plates = createNumbers(THREE), plateOf = new Map();          // index in details -> its plate
  root.add(plates.mesh);
  Promise.resolve(assetsLoad(NUMBERS_FILE)).then((b) => {
    const doors = [];
    for (let i = 0; i < data.n; i++) if (data.kind[i] === 3) doors.push(i);
    for (const n of parseNumbers(b)) plateOf.set(doors[n.door], n);
    last.set(1e9, 0, 0);
  }).catch((e) => console.warn('[buildings] numbers', e?.message || e));
  ctx.scene.add(root);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  const colr = new THREE.Color();
  const last = new THREE.Vector3(1e9, 0, 0);
  const cam = new THREE.Vector3();
  // spatial index: 50 m cells
  const CELL = 50, cells = new Map();
  for (let i = 0; i < data.n; i++) {
    const k = `${Math.floor(data.x[i] / CELL)},${Math.floor(data.z[i] / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  let stamp = '';
  // what stands within RADIUS, as picked (15 m of way ago at most), and the order it is drawn in (arrange)
  const picks = [balc, awn, iron, doorL].map((m) => ({ mesh: m, n: 0, m: new Float32Array(MAX_VISIBLE * 16), c: new Float32Array(MAX_VISIBLE * 3), order: new Int32Array(MAX_VISIBLE) }));
  function pick(c) {
    const hidden = c.hiddenBuildings, parts = partsById(c.hiddenBuildingParts, false, true), hs = (hidden && hidden.size) || parts;
    for (const k of picks) k.n = 0;
    plates.clear();
    const r = Math.ceil(RADIUS / CELL);
    const ci = Math.floor(cam.x / CELL), cj = Math.floor(cam.z / CELL);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const list = cells.get(`${ci + a},${cj + b}`);
      if (!list) continue;
      for (const i of list) {
        // anchor 0.5 m inside the wall (heading = outward normal) for the part rings
        if (hs && isHiddenAt(data.building[i], data.x[i] - Math.sin(data.h[i]) * 0.5, data.z[i] + Math.cos(data.h[i]) * 0.5, hidden, parts)) continue;
        const dx = data.x[i] - cam.x, dy = data.y[i] - cam.y, dz = data.z[i] - cam.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > RADIUS) continue;
        if (d < SEEN + 15 && plateOf.has(i)) plates.add(data, i, plateOf.get(i));
        const kind = data.kind[i], k = picks[kind], f = kind === 3 ? 1 : Math.min(1, (RADIUS - d) / FADE);
        if (!k || k.n >= MAX_VISIBLE) continue;
        const T = kind === 1 ? AWN : kind === 3 ? DOOR_TINT : BALC_TINT, t = T[data.variant[i] % T.length];
        q.setFromAxisAngle(yAxis, -data.h[i]);
        m4.compose(p.set(data.x[i], data.y[i], data.z[i]), q, s.set(data.w[i], f, f)).toArray(k.m, k.n * 16);
        k.c.set(colr.setRGB(t[0], t[1], t[2]).toArray(), k.n * 3);
        k.n++;
      }
    }
    plates.done();
  }
  /**
   * (w19) In this order: what may throw a shadow into the finest map (sky/casters.js), in sight or not, then the rest in sight, then what only the
   * middle map needs. The first group goes into map 0, the first two into the picture, all into map 1.
   */
  const dir = new THREE.Vector3(), lastDir = new THREE.Vector3(), lastAt = new THREE.Vector3(1e9, 0, 0);
  let lastFov = 0, lastAspect = 0;
  function arrange(c) {
    const sun = c.layers?.sky?.sunDir, near = sun ? nearSunLine(sun, cam, MOVE + 1, 6) : () => true;
    const h = Math.tan((c.camera.fov ?? 60) * Math.PI / 360), half = Math.atan(h * Math.hypot(1, c.camera.aspect ?? 1.8)) + TURN + 0.05;   // to the corner of the picture
    for (const k of picks) {
      const M = k.m, O = k.order, m = k.mesh;
      let a = 0, b = 0, e = k.n;
      const seen = (x, y, z) => { const u = x - cam.x, v = y - cam.y, w = z - cam.z, d = Math.hypot(u, v, w); return d < 25 || Math.acos(Math.max(-1, Math.min(1, (u * dir.x + v * dir.y + w * dir.z) / d))) < half + Math.asin((MOVE + 6) / d); };
      for (let i = 0; i < k.n; i++) if (near(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14])) O[a++] = i;
      b = a;
      for (let i = 0, j = 0; i < k.n; i++) { if (j < a && O[j] === i) { j++; continue; } if (seen(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14])) O[b++] = i; else O[--e] = i; }
      const A = m.instanceMatrix.array, C = m.instanceColor.array;
      for (let i = 0; i < k.n; i++) {
        const o = O[i];
        for (let q = 0; q < 16; q++) A[i * 16 + q] = M[o * 16 + q];
        for (let q = 0; q < 3; q++) C[i * 3 + q] = k.c[o * 3 + q];
      }
      m.userData.first = a; m.userData.all = k.n; m.count = b;
      for (const [at, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, k.n * w); at.needsUpdate = true; }
    }
  }
  function refresh(c) {
    c.camera.getWorldPosition(cam);
    c.camera.getWorldDirection(dir);
    const st = hideStamp(c), again = cam.distanceToSquared(last) >= 15 * 15 || st !== stamp;
    if (again) { stamp = st; last.copy(cam); pick(c); }
    if (!again && cam.distanceToSquared(lastAt) < MOVE * MOVE && dir.dot(lastDir) > Math.cos(TURN) && Math.abs(c.camera.fov - lastFov) < 2 && c.camera.aspect === lastAspect) return;
    lastAt.copy(cam); lastDir.copy(dir); lastFov = c.camera.fov; lastAspect = c.camera.aspect;
    arrange(c);
  }
  return {
    root, count: data.n, balconies: balc, awnings: awn, ironBalconies: iron,
    update(dt, c) { refresh(c); },
    /** re-pick now (after ctx.hiddenBuildings changed) */
    invalidate() { last.set(1e9, 0, 0); },
    stats() { return { total: data.n, balconies: balc.userData.all, awnings: awn.userData.all, iron: iron.userData.all, doors: doorL.userData.all, plates: plates.mesh.count }; },
    dispose() { ctx.scene.remove(root); balc.dispose(); awn.dispose(); iron.dispose(); doorL.dispose(); plates.dispose(); doorMat.dispose(); balcMat.dispose(); awnMat.dispose(); ironMat.dispose(); },
  };
}

// What is not in the picture is not drawn: a precise test for whole meshes. Owner: perf.
// three asks only whether the bounding sphere of a mesh meets the frustum. The sphere of a long wall, a quarter or an 800 m tile of road meets nearly every
// frustum, and that of a shadow map (56 m wide, 800 m long) meets everything in the street. Here its box has to meet it as well: same picture, fewer triangles.
// Of a mesh with cells (cells.js) only those the frustum meets are drawn.
import { flatten, pick, hooks } from './cells.js';

/**
 * Does the axis-aligned box lo..hi (arrays of 3) meet the box round `c` with the orthonormal axes `ax` (3 x [x, y, z]) and half sizes `h`?
 * Separating axes: exact.
 */
export function boxMeets(lo, hi, c, ax, h) {
  const dx = (lo[0] + hi[0]) / 2 - c[0], dy = (lo[1] + hi[1]) / 2 - c[1], dz = (lo[2] + hi[2]) / 2 - c[2];
  const ex = (hi[0] - lo[0]) / 2, ey = (hi[1] - lo[1]) / 2, ez = (hi[2] - lo[2]) / 2;
  const apart = (x, y, z) => {
    let r = Math.abs(x) * ex + Math.abs(y) * ey + Math.abs(z) * ez;
    for (let i = 0; i < 3; i++) r += Math.abs(x * ax[i][0] + y * ax[i][1] + z * ax[i][2]) * h[i];
    return Math.abs(x * dx + y * dy + z * dz) > r + 1e-6;
  };
  if (apart(1, 0, 0) || apart(0, 1, 0) || apart(0, 0, 1)) return false;
  for (let i = 0; i < 3; i++) if (apart(ax[i][0], ax[i][1], ax[i][2])) return false;
  for (let i = 0; i < 3; i++) { const [x, y, z] = ax[i]; if (apart(0, z, -y) || apart(-z, 0, x) || apart(y, -x, 0)) return false; }   // x, y, z cross the axis
  return true;
}

const PAD = 2;        // m: what a vertex shader may move (roads towards the eye)
const PAD_SUN = 5;    // m: in a shadow map the back faces of thin walls stand 2 to 4 m away from the sun (warm.js)

/** A mesh whose place in the world is its geometry's box: not a set of instances, not a skeleton. */
export const plain = (o) => !o.isInstancedMesh && !o.isBatchedMesh && !o.isSkinnedMesh && !o.geometry.isInstancedBufferGeometry && !o.morphTargetInfluences?.length;

/** Makes every plain THREE.Mesh pass the box test too. Once, before the first picture. */
export function installBoxCulling(THREE) {
  const proto = THREE.Mesh.prototype, sphere = proto.intersectsFrustum, known = new WeakMap(), pad = new THREE.Box3(), mid = new THREE.Vector3();
  if (sphere.boxes) return;
  let marks = 0;
  const mark = (x) => (x ? (x.cullMark ??= ++marks) : 0);   // a number in place of the thing itself: a geometry thrown away must not live on in here
  /** World box of a mesh (.box) and its cells, kept until its place or its geometry changes; null: its bounds were set by hand to something else (moved in the shader). */
  const boxOf = (o) => {
    const g = o.geometry, m = o.matrixWorld.elements, s = g.boundingSphere, k = known.get(o);
    if (k && k.g === g.id && (s ? k.r === s.radius && k.at.equals(s.center) : k.r === null)) { let i = 0; while (i < 16 && k.m[i] === m[i]) i++; if (i === 16 && k.ix === mark(g.index) && k.c === mark(g.userData.cells)) return k; }
    if (!g.boundingBox && g.attributes.position?.count) g.computeBoundingBox();
    const b = g.boundingBox, r = b ? b.min.distanceTo(b.max) / 2 : NaN;
    const own = !!b && !!s && s.center.distanceTo(b.getCenter(mid)) <= 0.01 * r + 1e-3 && s.radius <= 1.001 * r + 1e-3;
    const box = own ? b.clone().applyMatrix4(o.matrixWorld) : null, c = g.userData.cells, cells = box && c?.index === g.index ? c.list : null;
    const state = k?.state ?? { view: null, sun: null }, now = { g: g.id, r: s ? s.radius : null, at: s?.center.clone(), m: Float64Array.from(m), box, cells: cells ? flatten(cells, m) : null, state, c: mark(c), ix: mark(g.index) };
    if (now.cells) {
      const n = now.cells.n, runs = () => ({ n: 0, start: new Int32Array(n), count: new Int32Array(n) });
      now.view = runs(); now.sun = runs();
      if (!k?.hooked) hooks(o, state);
      now.hooked = true;
    } else { now.hooked = k?.hooked; state.view = state.sun = null; }
    known.set(o, now);
    return now;
  };
  /** Is the box on the inner side of the four sides of the frustum, all of it? */
  const within = (planes, { min, max }) => {
    for (let i = 0; i < 4; i++) { const { normal: q, constant } = planes[i]; if (q.x * (q.x > 0 ? min.x : max.x) + q.y * (q.y > 0 ? min.y : max.y) + q.z * (q.z > 0 ? min.z : max.z) + constant < 0) return false; }
    return true;
  };
  proto.intersectsFrustum = function (frustum) {
    if (!sphere.call(this, frustum)) return false;
    if (!plain(this)) return true;
    const k = boxOf(this), { box } = k, sun = !!frustum.meets;
    if (!box) return true;
    if (!(sun ? frustum.meets(box) : frustum.intersectsBox(pad.copy(box).expandByScalar(PAD)))) return false;
    if (!k.cells) return true;
    const { start, count } = this.geometry.drawRange, which = sun ? 'sun' : 'view';
    k.state[which] = null;                                       // null: all of it
    const reach = sun ? null : this.userData.reach;              // { at, r }: seen from no further away
    if (!reach && within(frustum.planes, box)) return true;
    if (!pick(k.cells, frustum.planes, sun ? PAD_SUN : PAD, start, Math.min(this.geometry.index.count, start + count), k[which], reach)) return false;
    k.state[which] = k[which];
    return true;
  };
  proto.intersectsFrustum.boxes = true;
}

/** The frustum of a sun's shadow map as the box it is: its six planes alone let through what lies beside a long slanted box. */
export function boxFrustum(shadow) {
  const c = [0, 0, 0], h = [0, 0, 0], ax = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], lo = [0, 0, 0], hi = [0, 0, 0];
  shadow.getFrustum().meets = (box) => {
    const cam = shadow.camera, e = cam.matrixWorld.elements, mid = (cam.near + cam.far) / 2;
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) ax[i][j] = e[4 * i + j]; c[i] = e[12 + i] - e[8 + i] * mid; }
    h[0] = cam.right + PAD_SUN; h[1] = cam.top + PAD_SUN; h[2] = (cam.far - cam.near) / 2 + PAD_SUN;
    box.min.toArray(lo); box.max.toArray(hi);
    return boxMeets(lo, hi, c, ax, h);
  };
}

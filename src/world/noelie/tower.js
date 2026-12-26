// Noélie on the tower: where she stands in the open gallery of the cathedral's belfry, which way she looks and when she waves. Pure.
//   const watch = createWatch(); watch.update(dt, me, { talking, sees }) → her place for people/index.js `guest`, or null when nobody could see her.
// She stands on the side of the tower that faces the rider, in an opening that no buttress hides (sees, createTower). When another one is
// better she walks there along the gallery; when the rider has gone round to another side she comes out from behind its corner.
import { buildCathedral, GALLERY } from '../heroes/cathedral.js';
import { toWorld } from '../heroes/cath-kit.js';

const SEEN = 420;          // m: further away she is less than three pixels tall
const WAVES = 200;         // m: nearer, she waves
const REST = 1.5, ON = 3.6, EVERY = 8; // s: at her place she waits a moment, waves for a while, then lets the arm rest
const PACE = 2;            // m/s along the gallery
const CHECK = 0.4, HIDDEN = 0.8; // s: looks whether the rider can see her; hidden for so long, she moves
const IN = 0.56, BEHIND = 0.95; // m behind the face of the wall: at the rail; behind the columns
const HEAD = 1.55;         // m over the floor
const STEEP = 1.55;        // up / along: from right under the tower the ledge hides all but her hair
const STRIDE = 1.35;       // m per walk cycle

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/** The four openings of each side: { x, z, nx, nz (out of the tower), from (behind the corner) } in the world. */
export function places(G = GALLERY) {
  const um = (G.u0 + G.u1) / 2, vm = (G.v0 + G.v1) / 2, out = [];
  for (const [side, nu, nv] of [['S', 0, 1], ['W', -1, 0], ['N', 0, -1], ['E', 1, 0]]) for (const s of [-0.75, -0.25, 0.25, 0.75]) {
    const e = G.half(side), wall = nu ? (G.u1 - G.u0) / 2 : (G.v1 - G.v0) / 2;
    const at = (along, inset) => toWorld(um + nu * (wall - inset) + (nu ? 0 : along), vm + nv * (wall - inset) + (nu ? along : 0));
    const [x, z] = at(s * e, IN), [bx, bz] = at(s * e, 0), [fx, fz] = at(Math.sign(s) * (e + 0.45), BEHIND), l = Math.hypot(bx - x, bz - z);
    out.push({ side, x, z, nx: (bx - x) / l, nz: (bz - z) / l, from: { x: fx, z: fz } });
  }
  return out;
}

/**
 * see(cam, her): is nothing of the city between the camera and her? Ground, houses and walls, sampled every few metres, and the crowns of
 * the trees. The tower itself doesn't count.
 */
export function createSight({ heightfield, collision }, [{ x: tx, z: tz }] = places()) {
  let trees = [], known = -1;
  const crowns = () => {
    const all = collision.circles ?? [];
    if (known !== all.length) { known = all.length; trees = all.filter((c) => c.kind === 'tree' && c.crownR > 0 && Math.hypot(c.x - tx, c.z - tz) < SEEN); }
    return trees;
  };
  return (cam, her) => {
    const dx = her.x - cam.x, dy = her.y + 1.4 - cam.y, dz = her.z - cam.z, d = Math.hypot(dx, dz), n = Math.ceil(d / 3);
    if (!(d > 0)) return true;
    for (let i = 1; i < n; i++) {
      const k = i / n, x = cam.x + dx * k, z = cam.z + dz * k, y = cam.y + dy * k;
      if (d * (1 - k) < 9) break;
      if (heightfield.getHeight(x, z) > y) return false;
      const hit = collision.insideSolid(x, z, y - 0.5);
      if (hit && (hit.kind === 'building' || hit.kind === 'wall')) return false;
    }
    for (const c of crowns()) { // an egg round the middle of the crown; its rim is thin
      const r = c.crownR * 0.85, h = Math.max(0.5, (c.top - c.crownBase) / 2), m = (c.top + c.crownBase) / 2;
      const ax = (c.x - cam.x) / r, ay = (m - cam.y) / h, az = (c.z - cam.z) / r, bx = dx / r, by = dy / h, bz = dz / r;
      const k = clamp((ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz), 0, 1);
      if ((ax - bx * k) ** 2 + (ay - by * k) ** 2 + (az - bz * k) ** 2 < 1) return false;
    }
    return true;
  };
}

/** clear(cam, her): does nothing of the church itself (its simple model) stand between the camera and her head? */
export function createTower() {
  const T = [], top = GALLERY.floor + 2.4; // seen from below: nothing higher can be in the way
  for (const p of Object.values(buildCathedral({ near: false }).parts)) for (let i = 0; i < p.ni; i += 3) {
    const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3], q = p.pos;
    if (Math.min(q[a + 1], q[b + 1], q[c + 1]) < top) T.push(q[a], q[a + 1], q[a + 2], q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2], q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]);
  }
  const tri = Float32Array.from(T);
  return (cam, her) => {
    const dx = her.x - cam.x, dy = her.y + HEAD - cam.y, dz = her.z - cam.z;
    if (dy > STEEP * Math.hypot(dx, dz)) return false;
    for (let i = 0; i < tri.length; i += 9) {
      const ux = tri[i + 3], uy = tri[i + 4], uz = tri[i + 5], vx = tri[i + 6], vy = tri[i + 7], vz = tri[i + 8];
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-9) continue;
      const sx = cam.x - tri[i], sy = cam.y - tri[i + 1], sz = cam.z - tri[i + 2], u = (sx * px + sy * py + sz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const k = (vx * qx + vy * qy + vz * qz) / det;
      if (k > 0 && k < 0.999) return false;
    }
    return true;
  };
}

export function createWatch({ all = places(), floor = GALLERY.floor } = {}) {
  const cx = all.reduce((s, p) => s + p.x, 0) / all.length, cz = all.reduce((s, p) => s + p.z, 0) / all.length;
  let here = null, clock = 0, heading = 0, wave = 0, check = 0, hidden = 0;
  let from = null, walked = 0, way = 0, along = false; // m gone, m to go; along the same wall
  const her = { x: 0, y: floor, z: 0, h: 0, phase: 0, step: null, time: 0, wave: 0, side: '', seen: false };
  const spot = { x: 0, y: floor, z: 0 };
  return {
    /** talking: she waves without a pause. sees({ x, y, z }): can the rider see somebody standing there? */
    update(dt, me, { talking = false, sees = () => true } = {}) {
      const dx = me.x - cx, dz = me.z - cz, d = Math.hypot(dx, dz);
      if (!(d < SEEN)) { here = null; return null; }
      const faces = (p) => (dx * p.nx + dz * p.nz) / (d || 1), near = (p) => Math.hypot(me.x - p.x, me.z - p.z);
      const free = (p) => sees(Object.assign(spot, { x: p.x, z: p.z }));
      const better = (a, b) => (!a || faces(b) > faces(a) + 1e-6 || (b.side === a.side && near(b) < near(a)) ? b : a);
      let next = null;
      if (here && (check += dt) > CHECK) {
        her.seen = faces(here) > 0 && free(here);
        hidden = her.seen ? 0 : hidden + check; check = 0;
        if (hidden > HIDDEN) next = all.filter((p) => faces(p) > 0.15 && free(p)).reduce(better, null);
      }
      if (!here || faces(here) < 0) {
        const open = all.filter((p) => faces(p) > 0.15 && free(p));
        next = (open.length ? open : all).reduce(better, null);
        if (!here) { here = next; from = null; walked = way = 0; heading = Math.atan2(here.nx, -here.nz); clock = wave = 0; her.seen = open.length > 0; next = null; } // the first time she is there already
      }
      if (next && next !== here) {
        along = next.side === here.side;
        from = along ? { x: her.x, z: her.z } : next.from;
        here = next; walked = 0; way = Math.hypot(here.x - from.x, here.z - from.z); hidden = check = 0;
        if (!along) { heading = Math.atan2(here.x - from.x, -(here.z - from.z)); wave = 0; }
        clock = 0;
      }
      clock += dt;
      walked = Math.min(way, walked + PACE * dt);
      const walking = walked < way, k = way ? walked / way : 1, back = along ? (BEHIND - IN) * Math.sin(Math.PI * k) : 0; // round the columns
      her.x = (from && way ? from.x + (here.x - from.x) * k : here.x) - here.nx * back; her.z = (from && way ? from.z + (here.z - from.z) * k : here.z) - here.nz * back; her.side = here.side;
      const out = Math.atan2(here.nx, -here.nz);
      const to = walking ? Math.atan2(here.x - from.x, -(here.z - from.z)) : out + clamp(wrap(Math.atan2(me.x - her.x, -(me.z - her.z)) - out), -1, 1);
      heading += clamp(wrap(to - heading), -dt * 4, dt * 4);
      her.h = heading;
      const wants = !walking && d < WAVES && (talking || (clock - way / PACE - REST + EVERY) % EVERY < ON);
      wave = clamp(wave + (wants ? dt : -dt) * 3, 0, 1);
      her.wave = wave * wave * (3 - 2 * wave);
      her.time = clock; her.phase = clock / 9;
      her.step = walking ? (walked / STRIDE) % 1 : null;
      return her;
    },
  };
}

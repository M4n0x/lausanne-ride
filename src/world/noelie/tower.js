// Noélie on the tower: where she stands in the open gallery of the cathedral's belfry, which way she looks and when she waves. Pure.
//   const watch = createWatch(); watch.update(dt, me, { talking, sees }) → her place for world/noelie/model.js (or people.guest fallback), or null when nobody could see her.
// She stands on the side of the tower that faces the rider, in an opening that no buttress hides (sees, createTower). When another one is
// better she walks there along the gallery; when the rider has gone round to another side she comes out from behind its corner.
import { buildCathedral, GALLERY } from '../heroes/cathedral.js';
import { toWorld } from '../heroes/cath-kit.js';
import { createSight as citySight } from '../sight.js';

const SEEN = 420;          // m: further away she is less than three pixels tall
const WAVES = 200;         // m: nearer, she waves
const REST = 1.5, ON = 3.6, EVERY = 8; // s: at her place she waits a moment, waves for a while, then lets the arm rest
const PACE = 2;            // m/s along the gallery
const CHECK = 0.4, HIDDEN = 0.8; // s: looks whether the rider can see her; hidden for so long, she moves
const IN = 0.62, BEHIND = 0.86; // m behind outer wall face: clear of rail (0.34); centered between column bases (0.60) and inner wall (1.125)
const RAMP = 0.55;         // m at each end of a gallery walk to step smoothly back to BEHIND before reaching the first column
const HEAD = 1.55;         // m over the floor
const STEEP = 1.55;        // up / along: from right under the tower the ledge hides all but her hair
const STRIDE = 1.04;       // m per full walk cycle (0.52 m per step, matching pose.js zero-skate stance travel)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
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

/** see(cam, her): is nothing of the city between the camera and her? The tower itself doesn't count. */
export function createSight(ctx, [{ x, z }] = places()) {
  const free = citySight(ctx, { x, z, reach: SEEN, step: 3 }), at = { x: 0, y: 0, z: 0 };
  return (cam, her) => free(cam, Object.assign(at, { x: her.x, y: her.y + 1.4, z: her.z }), 9);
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
  let here = null, clock = 0, totalTime = 0, heading = 0, wave = 0, check = 0, hidden = 0;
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
        clock = 0; // wave pause schedule restarts on arrival; totalTime never resets so breathing/sway stay continuous
      }
      clock += dt;
      totalTime += dt;
      walked = Math.min(way, walked + PACE * dt);
      const walking = walked < way, k = way ? walked / way : 1;
      // Step smoothly back to BEHIND within RAMP m before passing any column, stay at BEHIND past all intermediate columns
      const back = along ? (BEHIND - IN) * sstep(Math.min(walked, way - walked) / RAMP) : 0;
      her.x = (from && way ? from.x + (here.x - from.x) * k : here.x) - here.nx * back;
      her.z = (from && way ? from.z + (here.z - from.z) * k : here.z) - here.nz * back;
      her.side = here.side;
      const out = Math.atan2(here.nx, -here.nz);
      const to = walking ? Math.atan2(here.x - from.x, -(here.z - from.z)) : out + clamp(wrap(Math.atan2(me.x - her.x, -(me.z - her.z)) - out), -1, 1);
      heading += clamp(wrap(to - heading), -dt * 4, dt * 4);
      her.h = heading;
      const wants = !walking && d < WAVES && (talking || (clock - way / PACE - REST + EVERY) % EVERY < ON);
      wave = clamp(wave + (wants ? dt : -dt) * 3, 0, 1);
      her.wave = wave * wave * (3 - 2 * wave);
      her.time = totalTime;
      her.phase = totalTime / 9;
      her.step = walking ? (walked / STRIDE) % 1 : null;
      return her;
    },
  };
}

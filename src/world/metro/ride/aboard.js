// Who rides in the trains near the eyes: they sit and stand in the saloon (carriage.js) and go along with it. Pure (Node-safe). Whoever gets on takes one of its places,
// whoever gets off had one: passengers.js, who has them as long as they walk. All of it is made up. The front of the first car is kept free: there the rider stands.
import { SEATS, FLOOR, DOORS, LEN } from '../m2/shape.js';

export const RIDERS = 48;        // drawn at once
const FULL = [9, 10], MORE = 5;   // people in the front and in the rear car, up to so many more
const WALK = 1.3, PHONE = 1 << 15, LOOP = { idle: 9, phone: 10, sit: 8 }, Q = Math.PI / 2, TAU = 2 * Math.PI, AHEAD = 0.05;
const sit = SEATS.filter((s) => !s[3]).map(([x, z, to]) => ({ x: x + [0, AHEAD, 0, -AHEAD][to], z: z + [-AHEAD, 0, AHEAD, 0][to], h: to * Q, sits: true }));
const stand = [[-0.42, -0.3, 1], [0.42, 0.42, 3], [0.4, -0.36, 0], [-0.44, 0.48, 0], [-0.5, -2.2, 1], [0.5, -2.95, 3], [0.46, -1.6, 2], [-0.4, 4.4, 0], [0.42, 5, 3], [0.38, 4.26, 2], [0.05, 6.3, 0]].map(([x, z, to]) => ({ x, z, h: to * Q + x * 0.5 }));
const end = [[-0.62, -6.35, 0], [0.12, -6.45, 0], [0.7, -5.8, 0], [-0.42, -4.8, 1], [0.42, -4.3, 3]].map(([x, z, to]) => ({ x, z, h: to * Q + x * 0.3 }));
/** the places of each car: [front, rear] */
export const PLACES = [[...sit, ...stand], [...sit, ...stand, ...end]];
/** where one walks along the car at z: beside the poles, between the seats */
export const aisle = (z) => (z > 1.1 && z < 3.5 ? -0.25 : z > 5.4 ? 0 : 0.3);

/** a place of a car (placeCars()) in the world: [x, y, z] */
export const inWorld = (c, x, z) => { const s = Math.sin(c.h), k = Math.cos(c.h); return [c.x + x * k - z * s, c.y + FLOOR - z * Math.sin(c.pitch), c.z + x * s + z * k]; };

/** crowd: arrays of passengers.js; from: the first row that is ours */
export function createAboard({ makeLook, clips, stride = () => 1.4 }, crowd, from) {
  const units = new Map();
  let seed = 77; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const settled = (a, p) => Object.assign(a, { place: p, to: p.h + (p.sits ? 0 : (rnd() - 0.5) * 0.9), clip: p.sits ? 'sit' : rnd() < 0.45 ? 'phone' : 'idle', idle: rnd() });
  function people(u) {
    let U = units.get(u); if (U) return U;
    seed = 1000 + u * 7919; units.set(u, (U = [[], []]));
    U.forEach((who, k) => { const free = [...PLACES[k]]; for (let n = FULL[k] + Math.floor(rnd() * MORE); n > 0; n--) { const p = free.splice(Math.floor(rnd() * (rnd() < 0.5 ? Math.min(free.length, sit.length - 2) : free.length)), 1)[0], a = settled({ look: makeLook(1 + Math.floor(rnd() * 1e6), { shopping: 0.1 }), still: 1, phase: 0 }, p); a.h = a.to; who.push(a); } });
    return U;
  }
  return {
    people,
    /** Somebody gets off through the door of car k nearest to z… → { look, at: [[x, z] in the car, … to the middle of the door], z: which door, car: k, h } or null. `doors`(k, z): is that door in use */
    give(u, doors) {
      const all = people(u).flatMap((who, k) => who.map((a) => ({ a, k }))).filter(({ a }) => a.place && a.still === 1); if (!all.length) return null;
      for (let t = 0; t < 6; t++) {
        const { a, k } = all[Math.floor(rnd() * all.length)], z = [...DOORS].sort((p, q) => Math.abs(p - a.place.z) - Math.abs(q - a.place.z)).find((d) => doors(k, d)); if (z === undefined || Math.abs(z - a.place.z) > 6) continue;
        people(u)[k].splice(people(u)[k].indexOf(a), 1); return { look: a.look, car: k, z, h: a.h, at: [[a.place.x, a.place.z], [aisle(a.place.z), a.place.z], [aisle(z), z]] };
      }
      return null;
    },
    /** A place for somebody who comes in through the door at z of car k → { at: the way from that door, sits, here(look, h, phase, on): the train has them, `on`: { x, z, legs } not at their place yet, so many pieces of the way to go, off(): they do not come } or null */
    take(u, k, z) {
      const who = people(u)[k], free = PLACES[k].filter((p) => who.every((a) => a.place !== p && a.wants !== p) && Math.abs(p.z - z) < 5.2 && (k || p.z > -3.6)); if (!free.length) return null;
      const p = free[Math.floor(rnd() * free.length)], one = { wants: p, place: null, look: null }; who.push(one);
      const way = [[aisle(z), z], [aisle(p.z), p.z], [p.x, p.z]];
      return { at: way, sits: !!p.sits, here(look, h, phase = 0, on = null) { settled(one, p); Object.assign(one, { wants: null, look, h, phase, still: 0, on: on && { x: on.x, z: on.z, way: way.slice(-on.legs) } }); }, off() { const i = who.indexOf(one); if (i >= 0) who.splice(i, 1); } };
    },
    /** trains: [{ unit, cars: placeCars() }], the nearest first */
    update(dt, trains) {
      const c = crowd, end = c.n; let i = from;
      for (const { unit, cars } of trains) people(unit).forEach((who, k) => { const car = cars[k]; for (const a of who) {
        if (!a.place) continue;
        let to = a.to; if (a.on) { // on the way through the train
          const o = a.on, [X, Z] = o.way[0], l = Math.hypot(X - o.x, Z - o.z), m = WALK * dt; if (l > 0.05) to = Math.atan2(X - o.x, o.z - Z);
          if (l > m) { o.x += ((X - o.x) / l) * m; o.z += ((Z - o.z) / l) * m; } else { [o.x, o.z] = o.way.shift(); if (!o.way.length) a.on = null; } a.phase = (a.phase + (dt * WALK) / 1.4) % 1;
        }
        let t = to - a.h; t -= Math.round(t / TAU) * TAU; a.h += Math.sign(t) * Math.min(Math.abs(t), dt * 4); a.still = a.on ? 0 : Math.min(1, a.still + 3.5 * dt); a.idle = (a.idle + dt / LOOP[a.clip]) % 1;
        if (i >= end || !car) continue;
        const { x, z } = a.on ?? a.place, sits = a.place.sits && !a.on, P = inWorld(car, x, z), { look0, look1, scale: s0 } = a.look, scale = sits ? Math.max(0.95, Math.min(1.05, s0)) : s0, W = clips.walk, C = clips[a.clip], j = i * 4, f = a.still;
        c.active[i] = 1; c.x[i] = P[0]; c.y[i] = P[1] + (sits ? 0.005 + 0.45 * (1 - scale) : 0); c.z[i] = P[2]; c.h[i] = car.h + a.h; c.s[i] = scale; c.look0.set(look0, j); c.look1.set(look1, j);
        if (f >= 1) { c.animA.set([C.row, C.frames, a.idle, 0], j); c.animB.set([C.row, C.frames, a.idle, 0], j); } else { c.animA.set([W.row, W.frames, a.phase, 0], j); c.animB.set([C.row, C.frames, a.idle, f * f * (3 - 2 * f)], j); }
        c.look1[j + 2] = sits ? 0 : a.clip === 'phone' ? look1[2] + PHONE : look1[2];
        if (sits) c.floor.fill(0, i * 6, i * 6 + 6); else c.floor.set([Math.sin(car.h), Math.sin(car.pitch), -Math.cos(car.h), Math.cos(car.h), 0, Math.sin(car.h)], i * 6);
        i++;
      } });
      for (; i < end; i++) c.active[i] = 0;
    },
  };
}
/** the car and the place in it of a point of the world: { k, x, z } or null */
export function inCar(cars, X, Z) {
  for (let k = 0; k < cars.length; k++) { const c = cars[k], a = X - c.x, b = Z - c.z, s = Math.sin(c.h), q = Math.cos(c.h), x = a * q + b * s, z = -a * s + b * q; if (Math.abs(z) < LEN / 2 + 0.3 && Math.abs(x) < 6) return { k, x, z }; }
  return null;
}

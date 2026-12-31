// The people on the platforms one stands on or stops at: they wait, sit, look at their phones, talk; when the doors open some get off and go up, then those who waited
// get on; others come down. Pure (Node-safe): people/render.js draws `crowd`, whose arrays have the shape of the crowd in the streets (people/crowd.js).
// Who gets on goes to a place in the train that stands there and rides on with it, who gets off comes from one (aboard.js); without a train in sight they come and go in its
// door. All of it is made up. They keep away from where the rider waits and leave the front door to them.
import { STATIONS, DOORS, NOSE, FLOOR, EDGE } from './stations-plan.js';
import { DOORS as LEAVES } from '../m2/shape.js';
import { sideOf, trackAt } from './line.js';
import { createAboard, inWorld, inCar, RIDERS } from './aboard.js';

export const RUN = 0.29, RISE = 0.165, FIRST = 0.3; // m: the steps of the stairs (station.js), the first one behind the end of the hall
export const CROWD = 44;
const MANY = { 'Lausanne-Flon': 10, 'Lausanne-Gare': 7, 'Riponne - Maurice Béjart': 7, CHUV: 8, 'Ouchy-Olympique': 6 }, FEW = 5; // on each platform
const AWAY = 2.9, DEEP = 1.5, UP = 4.6;          // m: from the rider; into the train; along the stairs until one is out of sight
const PHONE = 1 << 15, LOOP = { idle: 9, phone: 10, chat: 6.5, sit: 8 }, TAU = 2 * Math.PI;

export function createPassengers(L, { makeLook, clips, stride = () => 1.4 }) {
  const n = CROWD + RIDERS, c = { n, active: new Uint8Array(n), x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), s: new Float32Array(n), animA: new Float32Array(n * 4), animB: new Float32Array(n * 4), look0: new Float32Array(n * 4), look1: new Float32Array(n * 4),
    floor: new Float32Array(n * 6) }; // the ground under them: a metre up the line, a metre across (for the soft dark patch at their feet)
  const all = Array(CROWD).fill(null), p = {}, P = [], Q = [];
  let at = -1, sides = [], seed = 1, visits = 0;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  const aboard = createAboard({ makeLook, clips, stride }, c, CROWD);
  function add(q, s, o, k = null) {
    const i = all.indexOf(null); if (i < 0) return null;
    k ??= makeLook(1 + Math.floor(rnd() * 1e6), { shopping: 0.12 }); const one = { look: k, spot: null, i, q, s, o, h: 0, to: null, way: null, then: null, mode: 'stand', clip: 'idle', speed: k.speed, cycle: stride(k) * k.scale, scale: k.scale, bits: k.look1[2], phase: rnd(), idle: rnd(), still: 1, seat: null, after: 0 };
    all[i] = one; c.active[i] = 1; c.look0.set(k.look0, i * 4); c.look1.set(k.look1, i * 4); return one;
  }
  const drop = (a) => { all[a.i] = null; c.active[a.i] = 0; };
  /** a place in a car of the train at the platform, seen from the line: [s, o] */
  const seen = (t, k, x, z) => { const [X, , Z] = inWorld(t.cars[k], x, z), s = L.paths[0].project(X, Z).s; L.paths[0].at(s, p); return [s, (X - p.x) * Math.cos(p.heading) + (Z - p.z) * Math.sin(p.heading)]; };
  const doorOf = (t, s, o) => { L.point(s, o, 0, P); const q = inCar(t.cars, P[0], P[2]); return q && { k: q.k, z: LEAVES.reduce((a, b) => (Math.abs(b - q.z) < Math.abs(a - q.z) ? b : a)) }; };
  function stay(a) { // from here on the train has them: they walk on in it if they are not at their place yet
    L.point(a.s, a.o, 0, P); const car = a.train.cars[a.car], q = inCar([car], P[0], P[2]); L.paths[0].at(Math.max(0, a.s), p);
    a.spot.here(a.look, p.heading + a.h - car.h, a.phase, q && a.way?.length ? { x: q.x, z: q.z, legs: a.way.length } : null); a.spot = null; drop(a);
  }
  const waiting = (q) => all.filter((a) => a && a.q === q && (a.mode === 'stand' || a.then === 'stand'));
  /** a free place to stand on, or null */
  function place(q, room, places, ids = 0) {
    for (let t = 0; t < 30; t++) {
      const s = room.s0 + 2 + rnd() * (room.s1 - room.s0 - 4), o = q.e + q.d * (1 + rnd() * Math.max(0.1, q.deep - 1.55));
      const free = Math.hypot(s - q.wait, o - q.stand) > AWAY && places.solids.every((e) => Math.hypot(e.s - s, e.o - o) > e.r + 0.35) && places.seats.every((e) => Math.hypot(e.s - s, e.o - o) > 0.75) && all.every((a) => !a || Math.hypot((a.aim?.[0] ?? a.s) - s, (a.aim?.[1] ?? a.o) - o) > 0.75 + ids);
      if (free) return [s, o];
    }
    return null;
  }
  const seatFor = (q, places) => { const f = places.seats.filter((e) => e.d === q.d && Math.hypot(e.s - q.wait, e.o - q.stand) > AWAY && !all.some((a) => a?.seat === e)); return f.length ? f[Math.floor(rnd() * f.length)] : null; };
  const toTracks = (q) => q.d * -Math.PI / 2;            // headings are seen from the line: 0 up the hill
  function settle(a, places) { // what one does while waiting
    a.mode = 'stand'; a.way = null; const r = rnd();
    if (a.seat) { a.clip = 'sit'; a.to = toTracks(a.q); return; }
    a.clip = r < 0.42 ? 'phone' : 'idle'; a.to = toTracks(a.q) + (rnd() - 0.5) * (a.clip === 'phone' ? 3.4 : 1.6);
  }
  function fill(q, room, places) {
    const want = Math.max(2, q.many - Math.floor(rnd() * 3));
    while (waiting(q).length < want) {
      const r = rnd(), seat = r < 0.4 ? seatFor(q, places) : null, z = seat ? [seat.s, seat.o] : place(q, room, places); if (!z) break;
      const a = add(q, z[0], z[1]); if (!a) break; a.seat = seat; settle(a, places); a.h = a.to;
      if (!seat && r > 0.72) { // two who talk
        const f = rnd() * TAU, s = z[0] + Math.cos(f) * 0.85, o = z[1] + Math.sin(f) * 0.85, d = (o - q.e) * q.d;
        if (d > 0.9 && d < q.deep - 0.5 && Math.hypot(s - q.wait, o - q.stand) > AWAY && places.solids.every((e) => Math.hypot(e.s - s, e.o - o) > e.r + 0.35) && all.every((b) => !b || b === a || Math.hypot(b.s - s, b.o - o) > 0.75)) {
          const b = add(q, s, o); if (b) { a.clip = b.clip = 'chat'; a.h = a.to = Math.atan2(o - z[1], s - z[0]); b.h = b.to = a.to + Math.PI; }
        }
      }
    }
  }
  function open(i, places) {
    for (const a of all) if (a) { if (a.spot) stay(a); else drop(a); }
    at = i; if (i < 0) { sides = []; return; }
    seed = (i + 1) * 7919 + visits++ * 104729; const room = L.rooms[i], T = L.tracks(room.mid);
    sides = (i ? [0, 1] : [0]).map((k) => {
      const d = sideOf(i, k), e = (i ? (d > 0 ? Math.max(...T) : Math.min(...T)) : 0) + d * EDGE, wait = L.wait(i, k), doors = DOORS.map((v) => (i ? room.mids[k] : room.mid) + NOSE - v).filter((v) => v > room.s0 + 0.8 && v < room.s1 - 0.8), front = doors.reduce((a, b) => (Math.abs(b - wait) < Math.abs(a - wait) ? b : a));
      const far = k ? 1 : -1, stairs = places.stairs.filter((x) => x.d === d), way = stairs.find((x) => x.far === far) ?? places.lifts.find((x) => x.d === d) ?? stairs[0];
      return { k, d, e, deep: STATIONS[i][d > 0 ? 'right' : 'left'], wait, stand: trackAt(L, wait, k) + d * (EDGE + 1.75), doors: doors.filter((v) => v !== front && Math.abs(v - wait) > 1.8), me: { s: wait, o: trackAt(L, wait, k) + d * (EDGE + 1.75), r: 0.7 }, way, past: !!way?.far && way.far !== far, many: MANY[STATIONS[i].name] ?? FEW, open: 0, was: 0, out: 0, next: 4 + rnd() * 6 };
    });
    for (const q of sides) fill(q, room, places);
  }
  /** the way between a point of the platform and the street: along a lane, to the foot of the stairs or a lift, up */
  function wayOut(q, off) {
    const w = q.way, lane = q.past ? q.e + q.d * (q.deep - 0.75) : q.e + q.d * (1.35 + off * 0.35);
    return w.far ? [[w.s - w.far * 0.9, q.past ? w.o : lane + (w.o - lane) * 0.7], [w.s + w.far * FIRST, w.o + off * 0.3], [w.s + w.far * (FIRST + UP), w.o + off * 0.3]] : [[w.s, w.o - q.d * 0.7], [w.s, w.o + q.d * 0.3]];
  }
  const near = (q, s) => q.doors.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
  function go(a, way, then) { a.way = way; a.then = then; a.mode = 'walk'; a.seat = null; a.aim = way.at(-1); }

  function doors(q, dt, door, train) {
    if (door > 0.85) {
      if (!q.open) { q.leave = 2 + Math.floor(rnd() * 3); q.next = 0.2; for (const a of waiting(q)) if (a.mode === 'stand') a.after = 2.2 + rnd() * 3; }
      q.open += dt; const shut = door < q.was;
      if (q.leave > 0 && !shut && (q.next -= dt) < 0) { // somebody gets off
        q.leave--; q.next = 0.5 + rnd() * 1.1; const from = train && all.includes(null) ? aboard.give(train.unit, (k, z) => { const [s] = seen(train, k, 0, z); return q.doors.some((e) => Math.abs(e - s) < 0.8); }) : null, way = from?.at.map(([x, z]) => seen(train, from.car, x, z));
        const s = way ? way.at(-1)[0] + (rnd() - 0.5) * 0.4 : q.doors[Math.floor(rnd() * q.doors.length)] + (rnd() - 0.5) * 0.5, a = train ? (way ? add(q, ...way[0], from.look) : null) : add(q, s, q.e - q.d * DEEP);
        if (a && way) { const off = (rnd() - 0.5) * 2; L.paths[0].at(Math.max(0, a.s), p); a.h = from.h + train.cars[from.car].h - p.heading; go(a, [...way.slice(1, -1), [s, way.at(-1)[1]], [s, q.e + q.d * (0.9 + 0.3 * rnd())], ...(q.past ? [[s, q.e + q.d * (q.deep - 0.75)]] : []), ...wayOut(q, off)], 'gone'); }
        else if (a) { const off = (rnd() - 0.5) * 2; a.h = q.d * Math.PI / 2; go(a, [[s, q.e + q.d * (0.9 + 0.3 * rnd())], ...(q.past ? [[s, q.e + q.d * (q.deep - 0.75)]] : []), ...wayOut(q, off)], 'gone'); }
      }
      if (!shut && q.open < 11) for (const a of waiting(q)) if (a.mode === 'stand' && a.after && a.after < q.open) {
        const s = near(q, a.s) + (rnd() - 0.5) * 0.45, d = train && doorOf(train, s, q.e - q.d * 1), spot = d && aboard.take(train.unit, d.k, d.z); if (train && !spot) { a.after = 0; continue; } // (it is full)
        const to = spot ? spot.at.map(([x, z]) => seen(train, d.k, x, z)) : null; go(a, [[s + Math.sign(a.s - s) * 0.3, q.e + q.d * 0.95], [s, q.e - q.d * 0.3], ...(to ?? [[s, q.e - q.d * DEEP]])], spot ? 'aboard' : 'gone'); a.speed = Math.max(a.speed, 1.35); if (spot) Object.assign(a, { spot, train, car: d.k }); }
    } else if (q.open) { q.open = 0; q.next = 6 + rnd() * 8; for (const a of waiting(q)) a.after = 0; }
    if (door < q.was && door < 0.95) for (const a of all) if (a?.q === q && a.way && (a.then === 'aboard' || (a.then === 'gone' && Math.abs(a.aim[1] - (q.e - q.d * DEEP)) < 0.01)) && (a.o - q.e) * q.d > 0.35) { a.spot?.off(); a.spot = null; a.then = null; settle(a); } // too late
    q.was = door;
  }
  function come(q, dt, room, places) { // somebody comes down
    if (q.open || (q.next -= dt) > 0) return;
    q.next = 3 + rnd() * 6; if (!q.way || waiting(q).length >= q.many - 1) return;
    const seat = rnd() < 0.35 ? seatFor(q, places) : null, z = seat ? [seat.s, seat.o] : place(q, room, places); if (!z) return;
    const out = wayOut(q, (rnd() - 0.5) * 2).reverse(), a = add(q, ...out[0]); if (!a) return;
    const [s, o] = out[1]; a.h = Math.atan2(o - out[0][1], s - out[0][0]); go(a, [...out.slice(1), ...(q.past ? [[z[0], out.at(-1)[1]]] : []), ...(seat ? [[z[0], z[1] - q.d * 0.45]] : []), z], 'stand'); a.seat = seat;
  }
  function step(a, dt, places) {
    let moving = false;
    if (a.way) {
      const [s, o] = a.way[0], x = s - a.s, y = o - a.o, l = Math.hypot(x, y), stairs = a.q.way?.far && (a.s - a.q.way.s) * a.q.way.far > FIRST, m = a.speed * (stairs ? 0.62 : 1) * dt;
      moving = true; if (l > 0.05) a.to = Math.atan2(y, x);
      if (l <= m) { a.s = s; a.o = o; a.way.shift(); if (!a.way.length) { if (a.then === 'gone') return drop(a); if (a.then === 'aboard') return stay(a); a.then = null; settle(a, places); } }
      else { a.s += (x / l) * m; a.o += (y / l) * m; }
      if (!stairs) for (const e of [...places.solids, a.q.me]) { const u = a.s - e.s, v = a.o - e.o, r = Math.hypot(u, v), k = e.r + 0.24; if (r < k && r > 0.01 && (a.o - a.q.e) * a.q.d > 0.4) { a.s += (u / r) * Math.min(k - r, dt); a.o += (v / r) * Math.min(k - r, dt); } }
    }
    let t = a.to - a.h; t -= Math.round(t / TAU) * TAU; a.h += Math.sign(t) * Math.min(Math.abs(t), dt * 5);
    a.still = Math.max(0, Math.min(1, a.still + (moving ? -4 : 4) * dt));
    if (moving) a.phase = (a.phase + (dt * a.speed) / a.cycle) % 1; a.idle = (a.idle + dt / LOOP[a.clip]) % 1;
  }
  function show(a) {
    const { i, q } = a, w = q.way, up = w?.far ? Math.max(0, Math.min(UP + 1, (a.s - w.s) * w.far - FIRST + 0.1)) * (RISE / RUN) : 0, sits = a.clip === 'sit' && !a.way, scale = sits ? Math.max(0.95, Math.min(1.05, a.scale)) : a.scale, W = clips.walk, C = clips[a.clip], j = i * 4;
    L.point(a.s, a.o, FLOOR + up + (sits ? -0.02 + 0.45 * (1 - scale) : 0), P); L.paths[0].at(Math.max(0, a.s), p);
    c.x[i] = P[0]; c.y[i] = P[1]; c.z[i] = P[2]; c.h[i] = p.heading + a.h; c.s[i] = scale;
    if (up) c.floor.fill(0, i * 6, i * 6 + 6); else { L.point(a.s + 0.5, a.o, 0, P); L.point(a.s - 0.5, a.o, 0, Q); c.floor.set([P[0] - Q[0], P[1] - Q[1], P[2] - Q[2], Math.cos(p.heading), 0, Math.sin(p.heading)], i * 6); }
    const f = a.still; // from walking to standing and back
    if (f >= 1) { c.animA.set([C.row, C.frames, a.idle, 0], j); c.animB.set([C.row, C.frames, a.idle, 0], j); } else { c.animA.set([W.row, W.frames, a.phase, 0], j); c.animB.set([C.row, C.frames, a.idle, f * f * (3 - 2 * f)], j); }
    c.look1[j + 2] = sits ? 0 : a.clip === 'phone' && !a.way ? a.bits + PHONE : a.bits;
  }
  function hall(dt, i, places, door, trains) {
    if (i >= 0 && !places) i = -1;
    if (i !== at) open(i, places);
    if (i < 0) return;
    const room = L.rooms[i];
    for (const q of sides) {
      const stands = trains.find((t) => t.at === i && (t.k === q.k || !i)) ?? null;
      if (!stands || !(i ? door[q.k] : Math.max(door[0], door[1]))) for (const a of all) if (a?.spot && a.q === q && (a.o - q.e) * q.d < 0) stay(a); // it goes: whoever is in it is there
      doors(q, dt, i ? door[q.k] : Math.max(door[0], door[1]), stands); come(q, dt, room, places);
    }
    for (const a of all) if (a) step(a, dt, places);
    for (const a of all) if (a) show(a);
  }
  return {
    crowd: c,
    /** i: the hall that is near, or -1; places: what stands in it (station.js); door: how far the doors of its trains are open, by direction;
     *  trains: those near the eyes, the nearest first: [{ unit, k: direction, at: the station it stands in or -1, cars: placeCars() }] */
    update(dt, i, places, door, trains = []) {
      hall(dt, i, places, door, trains); aboard.update(dt, trains);
    },
  };
}

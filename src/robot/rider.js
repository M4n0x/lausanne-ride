// Robot rider: follows one route with the pure-pursuit controller, detects and classifies problems,
// recovers (back up once, then hop past the blocker). Shared by the Node runner (tools/robot.mjs)
// and the in-game autopilot. Node-safe.
//
//   const rider = createRider({ world, heightfield, graph, host, onProblem, run });
//   rider.start(route, { id })                    // densified route (graph.js)
//   each physics step / frame:
//     rider.observe(state, dt)                    // state AFTER the last physics step(s)
//     const input = rider.update(state, dt)       // input for the next step(s)
//   rider.status: 'idle' | 'riding' | 'done' | 'failed'
//
// host.teleport(x, z, heading, yHint) must place the bike (yHint = deck height or NaN for the ground).
import { STEP_UP } from '../physics/collision.js';
import { createFollower } from './controller.js';
import { ownerFor } from './problems.js';

const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const headingTo = (dx, dz) => Math.atan2(dx, -dz);
const G = {}, C = {};

export const DETECT = {
  stuckSpeed: 0.5,   // m/s
  stuckTime: 3,      // s under stuckSpeed with throttle on
  popDy: 1,          // m in one step
  dropHeight: 1.0,   // m of free fall over the ground = ledge (drop)
  sameSpot: 6,       // m: second stall within this distance = hard block → skip
  backupTime: 1.4,   // s reversing after the first stall
  skipMin: 5, skipMax: 45,
  maxSkips: 8,
  watchdog: 25,      // s without 3 m of route progress → stuck (circling / wedged)
  lostDist: 18,      // m off the route → put back on it
  offLevel: 2.5,     // m above or below a way with its own level (bridge, tunnel) → put back on it
};

export function createRider({ world, heightfield, graph, host, onProblem, run = 'ride', maxRouteTime = null, maxSkips = DETECT.maxSkips }) {
  const hf = heightfield;
  const rider = {
    status: 'idle', follower: null, routeId: null, meta: null,
    stats: { distance: 0, time: 0, stalls: 0, skips: 0, lost: 0, splashes: 0, routes: 0, done: 0, failed: 0 },
    onCover: null, // (way, seg, dir) callback when the bike passes a route point
    lastInput: { throttle: 0, steer: 0, brake: false, boost: false },
    start, observe, update, describeWay,
  };
  let route = null, f = null, prev = null, slowT = 0, mode = 'ride', modeT = 0, backupSteer = 0;
  let stalls = [], skips = 0, routeT = 0, progS = 0, progT = 0, lastCovered = -1, teleported = false;
  let hist = [], histT = 0, air = null, lastFall = null, splashAt = null, lastTeleportT = -1e9;
  // ground speed from actual displacement (a bike wedged in a corner can report speed > 0 while not moving)
  const trail = []; let trailT = 0, moveSpeed = 0, offT = 0;

  function start(r, meta = {}) {
    route = r;
    f = createFollower(r, { isSteps: (w) => graph.ways[w]?.steps });
    rider.follower = f;
    rider.routeId = meta.id ?? rider.stats.routes;
    rider.meta = meta;
    rider.status = r.length >= 2 ? 'riding' : 'done';
    rider.stats.routes++;
    slowT = 0; mode = 'ride'; modeT = 0; stalls = []; skips = 0; routeT = 0; progS = 0; progT = 0; lastCovered = 0;
    hist = []; histT = 0; air = null; splashAt = null; trail.length = 0; trailT = 0; moveSpeed = 0; offT = 0;
    teleported = true; // the caller usually just placed the bike
  }

  function describeWay(i, x, z, y) {
    let wi = i;
    let onWay = wi >= 0;
    if (wi < 0) { const nw = graph.nearestWay(x, z, 8, y); wi = nw ? nw.way : -1; }
    const w = wi >= 0 ? graph.ways[wi] : null;
    return { onWay, way: w ? { id: w.id, name: w.name, kind: w.kind, piece: w.idx, bridge: w.bridge || undefined } : null };
  }

  function record(state, cat, blocker, extra = {}) {
    const cur = route[Math.min(route.length - 1, f.idx + 1)];
    let { onWay, way } = describeWay(cur.way, state.x, state.z, state.y);
    const dockLeg = run === 'docks' && cur.way < 0 && cur.area < 0; // lead-in / lead-out between a dock and the street
    if (dockLeg) { onWay = true; way = { ...(way || {}), dockApproach: true }; }
    if (cur.area >= 0 && graph.areas[cur.area]) {
      const a = graph.areas[cur.area];
      onWay = true; way = { id: a.id, name: a.name, kind: a.kind, area: true };
    }
    const p = {
      cat, x: +state.x.toFixed(2), z: +state.z.toFixed(2), y: +state.y.toFixed(2),
      heading: +state.heading.toFixed(3), speed: +state.speed.toFixed(2),
      speedHist: hist.map((v) => +v.toFixed(2)), t: +state.time.toFixed(2), run, route: rider.routeId,
      onWay: dockLeg || (onWay && f.lateral < Math.max(2.5, (graph.ways[cur.way]?.width ?? 3) / 2 + 1.5)),
      lateral: +f.lateral.toFixed(2), way, blocker, hard: false, sinceTeleport: +(state.time - lastTeleportT).toFixed(2), ...extra,
    };
    p.owner = ownerFor(p);
    onProblem?.(p);
    return p;
  }

  /** Direction of the route at the bike's projection. */
  function routeDir() {
    const a = route[f.idx], b = route[Math.min(route.length - 1, f.idx + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { ux: (b.x - a.x) / l, uz: (b.z - a.z) / l };
  }

  const nearDeck = (x, z, y) => {
    for (const [ox, oz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
      const g = world.groundAt(x + ox, z + oz, y + 3, G);
      if (g.onDeck) return true;
    }
    return false;
  };

  /** Point on the route at arc length s: { x, z, yHint, i }. */
  function pointAt(s) {
    let i = Math.max(0, Math.min(route.length - 2, f.idx));
    while (i > 0 && route[i].s > s) i--;
    while (i < route.length - 2 && route[i + 1].s < s) i++;
    const a = route[i], b = route[i + 1] || a;
    const L = b.s - a.s, t = L > 1e-9 ? Math.min(1, Math.max(0, (s - a.s) / L)) : 0;
    const yHint = Number.isFinite(a.y) && Number.isFinite(b.y) ? a.y + (b.y - a.y) * t : NaN;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yHint, i };
  }

  /**
   * Walk the route centreline from just behind the bike to a few metres ahead, following the ground
   * like a rider would: the first collider crossing it or step up > STEP_UP. → { type, …, x, z, along } | null
   */
  function probeRoute(state, back = 1.5, ahead = 5) {
    const total = route[route.length - 1].s;
    const s0 = Math.max(0, f.s - back), s1 = Math.min(total, f.s + ahead);
    let p = pointAt(s0);
    let y = world.groundAt(p.x, p.z, state.y + 0.3, G).y;
    let onDeck = G.onDeck;
    for (let s = s0 + 0.25; s <= s1 + 1e-6; s += 0.25) {
      const q = pointAt(s);
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
      if (L > 1e-6) {
        const hit = world.raycast(p.x, p.z, dx, dz, L, y);
        if (hit && hit.kind !== 'bounds') {
          return { type: 'collider', kind: hit.kind, id: hit.id, x: +(p.x + (dx / L) * hit.dist).toFixed(2), z: +(p.z + (dz / L) * hit.dist).toFixed(2), along: +(s - f.s).toFixed(2) };
        }
      }
      const g = world.groundAt(q.x, q.z, y, G);
      if (g.y - y > STEP_UP) {
        return { type: 'step', height: +(g.y - y).toFixed(2), x: +q.x.toFixed(2), z: +q.z.toFixed(2), along: +(s - f.s).toFixed(2), deck: onDeck || g.onDeck || nearDeck(q.x, q.z, y) };
      }
      y = g.y; onDeck = g.onDeck; p = q;
    }
    return null;
  }

  /** Why is the bike not moving? → { cat, blocker } (blocker.x/z = where it crosses the route, if known) */
  function classifyStall(state) {
    const hit = state.lastHit;
    const { ux, uz } = routeDir();
    const y0 = state.y;
    const probe = probeRoute(state);
    const hitD = hit ? Math.hypot(hit.x - state.x, hit.z - state.z) : Infinity;
    const recentHit = hit && hitD < 2.5 && (state.time - hit.t < 1.5 || (hitD < 1 && state.time - hit.t < 8));
    const deck = state.onDeck || nearDeck(state.x, state.z, y0);
    if (recentHit && hit.kind !== 'terrain') {
      const b = { type: 'collider', kind: hit.kind, id: hit.id };
      if (probe && probe.type === 'collider' && probe.id === hit.id) Object.assign(b, { x: probe.x, z: probe.z, crossesWay: true });
      return { cat: 'wall-on-way', blocker: b };
    }
    if (probe && probe.along < 3.5) {
      if (probe.type === 'collider') return { cat: 'wall-on-way', blocker: { ...probe, crossesWay: true } };
      return { cat: 'ledge', blocker: { ...probe } };
    }
    // obstacle / step / steep rise right ahead of the bike, along the route and along its heading
    const hx = Math.sin(state.heading), hz = -Math.cos(state.heading);
    let worst = null;
    for (const [dx, dz] of [[ux, uz], [hx, hz]]) {
      const c = world.collide(state.x + dx * 0.35, state.z + dz * 0.35, 0.45, y0, C);
      if (c.hit && c.kind !== 'bounds') return { cat: 'wall-on-way', blocker: { type: 'collider', kind: c.kind, id: c.id } };
      let rise = 0, at = 0;
      for (const d of [0.1, 0.2, 0.4, 0.6, 0.8, 1.0]) {
        const g = world.groundAt(state.x + dx * d, state.z + dz * d, y0, G);
        if (g.y - y0 > rise) { rise = g.y - y0; at = d; }
      }
      const g3 = world.groundAt(state.x + dx * 3, state.z + dz * 3, y0, G).y;
      const g16 = world.groundAt(state.x + dx * 1.6, state.z + dz * 1.6, y0, G).y;
      const g05 = world.groundAt(state.x + dx * 0.5, state.z + dz * 0.5, y0, G).y;
      const grade = Math.max((g3 - y0) / 3, (g16 - y0) / 1.6);
      let r = null;
      if (rise > STEP_UP) r = { cat: 'ledge', blocker: { type: 'step', height: +rise.toFixed(2), at, deck } };
      else if ((g05 - y0) / 0.5 > 0.7 && g16 - y0 > STEP_UP) r = { cat: 'ledge', blocker: { type: 'step', height: +(g16 - y0).toFixed(2), at: 1.6, deck, steep: true } };
      else if (grade > 0.2) r = { cat: 'unclimbable', blocker: { type: 'slope', grade: +grade.toFixed(3), deck } };
      if (r && (!worst || (worst.cat === 'unclimbable' && r.cat === 'ledge'))) worst = r;
    }
    if (worst) return worst;
    if ((state.slope ?? 0) > 0.2) return { cat: 'unclimbable', blocker: { type: 'slope', grade: +state.slope.toFixed(3), deck } };
    const rise = 0, at = 0;
    if (recentHit && hit.kind === 'terrain') return { cat: 'ledge', blocker: { type: 'step', height: +rise.toFixed(2), at, deck, steep: true } };
    if (probe) {
      if (probe.type === 'collider') return { cat: 'wall-on-way', blocker: { ...probe, crossesWay: true } };
      return { cat: 'ledge', blocker: { ...probe } };
    }
    // the physics' own "steep terrain = wall" test (bike-physics steepAhead) in a fan around the heading:
    // it stops the bike silently when the slope normal is side-on
    for (let k = -3; k <= 3; k++) {
      const h = state.heading + k * 0.2;
      const dx = Math.sin(h), dz = -Math.cos(h);
      const ya = world.groundAt(state.x + dx * 0.5, state.z + dz * 0.5, y0, G).y;
      const yb = world.groundAt(state.x + dx * 1.6, state.z + dz * 1.6, y0, G).y;
      if ((ya - y0) / 0.5 > 0.7 && (ya - y0 > STEP_UP || yb - y0 > STEP_UP)) {
        return { cat: 'ledge', blocker: { type: 'step', height: +Math.max(ya - y0, yb - y0).toFixed(2), at: 1.6, deck, steep: true, sideOn: k !== 0 } };
      }
    }
    const lh = hit ? { kind: hit.kind, id: hit.id, ago: +(state.time - hit.t).toFixed(2), dist: +hitD.toFixed(2) } : null;
    return { cat: 'stuck', blocker: { type: 'unknown', deck, lastHit: lh } };
  }

  /** Teleport past the current spot along the route. Returns false if nowhere valid. */
  function skipAhead(state, from = f.s) {
    for (let s = from + DETECT.skipMin; s <= from + DETECT.skipMax; s += 1.5) {
      // locate route point at arc s
      let i = f.idx;
      while (i < route.length - 2 && route[i + 1].s < s) i++;
      const a = route[i], b = route[i + 1] || a;
      if (s > route[route.length - 1].s) return false;
      const L = b.s - a.s, t = L > 1e-9 ? Math.min(1, Math.max(0, (s - a.s) / L)) : 0;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const yHint = Number.isFinite(a.y) && Number.isFinite(b.y) ? a.y + (b.y - a.y) * t : NaN;
      const yRef = Number.isFinite(yHint) ? yHint + 0.1 : hf.getHeight(x, z) + 0.1;
      const g = world.groundAt(x, z, yRef, G);
      if (g.kind === 'water') continue;
      if (world.insideSolid(x, z, g.y)) continue;
      if (world.collide(x, z, 0.5, g.y, C).hit) continue;
      const h = headingTo(b.x - a.x, b.z - a.z);
      host.teleport(x, z, h, Number.isFinite(yHint) ? yHint : NaN);
      teleported = true;
      f.reproject({ x, z }, i, 4);
      skips++; rider.stats.skips++;
      slowT = 0; mode = 'ride'; progS = f.s; progT = routeT; air = null;
      return true;
    }
    return false;
  }

  function fail(reason) {
    rider.status = 'failed'; rider.failReason = reason; rider.stats.failed++;
  }

  // ------------------------------------------------------------------ observe (after physics)
  function observe(state, dt) {
    if (teleported) lastTeleportT = state.time;
    if (rider.status !== 'riding') { prev = snap(state); return; }
    rider.stats.time += dt; routeT += dt;
    if (prev && !teleported) rider.stats.distance += Math.hypot(state.x - prev.x, state.z - prev.z);

    histT += dt;
    if (histT >= 0.5) { histT = 0; hist.push(state.speed); if (hist.length > 10) hist.shift(); }
    trailT += dt;
    if (teleported) trail.length = 0;
    if (trailT >= 0.1 || !trail.length) {
      trailT = 0;
      trail.push({ x: state.x, z: state.z, t: state.time });
      while (trail.length > 2 && state.time - trail[1].t >= 0.5) trail.shift();
      const o = trail[0], dtT = state.time - o.t;
      moveSpeed = dtT > 0.2 ? Math.hypot(state.x - o.x, state.z - o.z) / dtT : Math.abs(state.speed);
    }

    // ---- water / respawns
    if (prev && !prev.splashed && state.splashed) {
      rider.stats.splashes++;
      record(state, 'water', { type: 'water', deck: nearDeck(state.x, state.z, state.y) });
      splashAt = f.s;
    }
    if (prev && state.respawns > prev.respawns) {
      if (splashAt === null && !teleported) record(state, 'fall-through', { type: 'respawn', reason: 'nan' });
      const from = splashAt ?? f.s;
      splashAt = null;
      f.reproject(state);
      if (!skipAhead(state, Math.max(from, f.s))) { fail('water'); }
      prev = snap(state);
      return;
    }
    if (state.splashed) { prev = snap(state); return; }

    // ---- pops / falling through / inside solids
    if (prev && !teleported) {
      if (prev.grounded && state.grounded && Math.abs(state.y - prev.y) > DETECT.popDy) {
        record(state, 'fall-through', { type: 'pop', dy: +(state.y - prev.y).toFixed(2), deck: prev.onDeck || state.onDeck });
      }
      const th = hf.getHeight(state.x, state.z);
      if (state.y < th - 0.3 && !state.onDeck) {
        if (!lastFall || Math.hypot(lastFall.x - state.x, lastFall.z - state.z) > 5) {
          lastFall = { x: state.x, z: state.z };
          record(state, 'fall-through', { type: 'under-terrain', depth: +(th - state.y).toFixed(2) });
        }
      }
      const solid = world.insideSolid(state.x, state.z, state.y);
      if (solid && (!lastFall || Math.hypot(lastFall.x - state.x, lastFall.z - state.z) > 5)) {
        lastFall = { x: state.x, z: state.z };
        record(state, 'fall-through', { type: 'inside-solid', kind: solid.kind, id: solid.id, deck: state.onDeck });
      }
    }

    // ---- airtime: drops off ledges / deck ends
    if (!state.grounded) {
      if (!air) air = { fromDeck: !!(prev && prev.onDeck), maxClear: 0, x: prev?.x ?? state.x, z: prev?.z ?? state.z };
      const gy = world.groundAt(state.x, state.z, state.y, G).y;
      air.maxClear = Math.max(air.maxClear, state.y - gy);
    } else if (air) {
      if (air.maxClear > DETECT.dropHeight) {
        const cur = route[Math.min(route.length - 1, f.idx + 1)];
        if (cur.way >= 0 || f.lateral < 3) {
          record({ ...state, x: air.x, z: air.z }, 'ledge', {
            type: air.fromDeck ? 'deck-gap' : 'drop', height: +air.maxClear.toFixed(2), deck: air.fromDeck || nearDeck(air.x, air.z, state.y),
          }, { soft: true });
        }
      }
      air = null;
    }

    // ---- soft head-on hits on the way (the bike bounced but may have got round)
    if (prev && state.hits > prev.hits && state.lastHit && state.lastHit.kind !== 'terrain' && state.lastHit.kind !== 'bounds'
      && state.lastHit.angle > 1.15 && prev.speed > 2.5 && mode === 'ride') {
      const cur = route[Math.min(route.length - 1, f.idx + 1)];
      if (cur.way >= 0 && f.lateral < 1.2) {
        record(state, 'wall-on-way', { type: 'collider', kind: state.lastHit.kind, id: state.lastHit.id }, { soft: true });
      }
    }

    // ---- coverage
    if (rider.onCover) {
      for (let i = Math.max(1, lastCovered + 1); i <= f.idx; i++) {
        const p = route[i];
        if (p.way >= 0 || p.area >= 0) rider.onCover(p);
      }
    }
    if (f.idx > lastCovered) lastCovered = f.idx;

    teleported = false;
    prev = snap(state);
  }

  // ------------------------------------------------------------------ update (before physics)
  function update(state, dt) {
    const idle = { throttle: 0, steer: 0, brake: true, boost: false };
    if (rider.status !== 'riding' || state.splashed) return (rider.lastInput = idle);
    let input = f.update(state, dt);
    if (f.done) {
      if (rider.onCover) for (let i = Math.max(1, lastCovered + 1); i < route.length; i++) if (route[i].way >= 0 || route[i].area >= 0) rider.onCover(route[i]);
      rider.status = 'done'; rider.stats.done++;
      return (rider.lastInput = input);
    }
    if (maxRouteTime && routeT > maxRouteTime(route)) { fail('timeout'); return (rider.lastInput = idle); }

    // lost (deflected far off the route): put it back
    if (f.lateral > DETECT.lostDist) {
      rider.stats.lost++;
      if (!skipAhead(state, f.s - DETECT.skipMin)) fail('lost');
      return (rider.lastInput = idle);
    }

    // on the wrong level: it missed the end of the bridge and rides on beside or under it. What stands in its way there
    // is not on the route, so back onto the deck.
    const level = pointAt(f.s).yHint;
    offT = state.grounded && Math.abs(state.y - level) > DETECT.offLevel ? offT + dt : 0;
    if (offT > 0.4) {
      rider.stats.lost++; offT = 0;
      if (skips >= maxSkips || !skipAhead(state, f.s - DETECT.skipMin)) fail('lost');
      return (rider.lastInput = idle);
    }

    if (f.s > progS + 3) { progS = f.s; progT = routeT; }

    if (mode === 'backup') {
      modeT -= dt;
      input = { throttle: -1, steer: backupSteer, brake: false, boost: false };
      if (modeT <= 0) { mode = 'ride'; slowT = 0; progT = routeT; }
      return (rider.lastInput = input);
    }

    // stall detection
    if (input.throttle > 0 && f.wantsMove && Math.min(Math.abs(state.speed), moveSpeed) < DETECT.stuckSpeed) slowT += dt;
    else slowT = 0;
    const watchdog = routeT - progT > DETECT.watchdog;
    if (slowT > DETECT.stuckTime || watchdog) {
      rider.stats.stalls++;
      const c = watchdog && slowT <= DETECT.stuckTime ? { cat: 'stuck', blocker: { type: 'circling' } } : classifyStall(state);
      const near = stalls.find((s) => Math.hypot(s.x - state.x, s.z - state.z) < DETECT.sameSpot);
      if (near) {
        near.rec.hard = true; near.n++;
        if (skips >= maxSkips || !skipAhead(state)) fail('blocked');
      } else {
        if (state.speed > 1 && moveSpeed < 0.3) c.blocker.wedged = +state.speed.toFixed(2); // speedometer says moving, bike is not
        const rec = record(state, c.cat, c.blocker, { moveSpeed: +moveSpeed.toFixed(2) });
        stalls.push({ x: state.x, z: state.z, rec, n: 1 });
        if (watchdog) {
          rec.hard = true;
          if (skips >= maxSkips || !skipAhead(state)) fail('blocked');
        } else {
          mode = 'backup'; modeT = DETECT.backupTime;
          backupSteer = f.heading > 0 ? -1 : 1;
        }
      }
      slowT = 0; progT = routeT;
      return (rider.lastInput = { throttle: 0, steer: 0, brake: true, boost: false });
    }
    return (rider.lastInput = input);
  }

  return rider;
}

function snap(s) {
  return { x: s.x, y: s.y, z: s.z, speed: s.speed, grounded: s.grounded, onDeck: s.onDeck, splashed: s.splashed, respawns: s.respawns, hits: s.hits };
}

export { wrap, headingTo };

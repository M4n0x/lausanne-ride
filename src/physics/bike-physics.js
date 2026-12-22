// Pure bike simulation — Node-safe (no three.js, no DOM), deterministic.
// Owner: bike agent. Used by src/player/bike.js (browser) and the headless robot / tests.
//
//   const state = createBikeState({ x, z, heading }, world);
//   const event = stepBike(state, input, 1 / 120, world);   // -> null | 'splash' | 'respawn'
//   respawnBike(state, world, 'key');                       // R key / stuck recovery
//
// input: { throttle −1..1 (W/S), steer −1..1 (A/D, + = right), brake: bool, boost: bool (e-assist) }
//
// Conventions (ARCHITECTURE §3): heading = radians clockwise from north, dir = (sin h, 0, −cos h).
//   state.y        feet / tyre-contact height (m a.s.l.)
//   state.speed    signed m/s along the heading (negative = rolling backwards)
//   state.steer    ramped steering input −1..1 (+ = right)
//   state.lean     roll (rad), + = leaning RIGHT (into a right turn).  Model: rotation.z = −lean
//   state.pitch    (rad), + = nose UP (climbing).                     Model: rotation.x = +pitch
//   state.wheelAngle, state.pedalPhase   accumulated rotation (rad, wrapped to [0, 2π))
//                                        forward rolling: wheel.rotation.x = −wheelAngle
//
// Physics is arcade-but-believable: accelerations per unit mass (rider + bike ≈ 95 kg),
// power-limited pedalling with a cadence fade (≈30 km/h flat, ≈45 km/h with e-assist),
// gravity along the slope, rolling resistance + quadratic drag (≈57 km/h coasting down 10 %).
// Ground and obstacles come ONLY from the CollisionWorld (groundAt / collide).

import { STEP_UP } from './collision.js';

export const STEP = 1 / 120;

export const PARAMS = {
  g: 9.81,
  wheelbase: 1.1,          // m (contact points at ±0.55 m)
  wheelRadius: 0.35,       // m (28" city bike)
  radius: 0.45,            // collision circle radius
  crankPerMetre: 1.07,     // crank rad per metre travelled (≈85 rpm at 30 km/h)

  // --- propulsion (accelerations, m/s² ; power in W/kg) ---
  pedalPower: 3.9,         // ≈370 W for 95 kg — sprinty arcade rider
  pedalAccelMax: 1.7,      // traction / torque limit at low speed
  pedalCadenceMax: 9.1,    // m/s: pedalling stops helping above this…
  pedalFadeBand: 0.9,      // …fading linearly over this band below it → ≈8.3 m/s (30 km/h) flat
  boostPower: 8.6,         // e-assist (Shift): ≈820 W total
  boostAccelMax: 2.8,
  boostCadenceMax: 13.3,   // → ≈12.5 m/s (45 km/h) flat
  boostFadeBand: 1.0,
  rolling: 0.1,            // m/s² rolling resistance
  drag: 0.0034,            // 1/m  (≈ ½ρ·CdA / m)
  brakeDecel: 7.0,         // m/s² (S/↓ while moving, Space)
  reverseSpeed: 1.4,       // m/s walking the bike backwards (S held when stopped)
  reverseAccel: 1.6,
  reverseDelay: 0.25,      // s stopped before S starts reversing
  maxSpeed: 26,            // hard cap (m/s)

  // --- steering ---
  steerRamp: 3.2,          // /s keyboard ramp toward the input
  steerReturn: 5.5,        // /s back toward centre
  maxSteerLow: 0.6,        // rad front-wheel angle at walking pace…
  steerSpeedRef: 6,        // …scaled by 1 / (1 + (v / ref)²)
  latAccelMax: 6.5,        // m/s² cap on v·yawRate (≈33° lean)
  pivotRate: 0.9,          // rad/s turning on the spot (walking the bike) when |v| < pivotSpeed
  pivotSpeed: 0.6,
  maxLean: 0.62,
  leanRate: 9,             // 1/s smoothing
  pitchRate: 14,
  maxPitch: 0.6,

  // --- ground ---
  stepUp: STEP_UP,         // 0.6 m
  maxClimbSlope: 0.7,      // tan(35°): steeper terrain ahead that keeps rising > stepUp = wall
  wallProbe: 0.5,          // m ahead for the slope test
  wallRiseProbe: 1.6,      // m ahead for the "does it keep rising" test
  launchTol: 1.5,          // m/s: ground falling away faster than ballistic by this → airborne
  maxFall: 60,

  // --- impacts ---
  headOnSin: 0.94,         // impact angle > ≈70° from the wall surface = head-on (stop + bounce)
  impactLoss: 0.3,         // extra speed loss ∝ sin(impact angle) when sliding
  bounce: 0.2,             // head-on bounce speed fraction…
  bounceMax: 1.5,          // …capped (m/s)
  bounceTime: 0.35,        // s during which the bounce may roll backwards
  bounceMinSpeed: 2,       // m/s: slower head-on contacts just stop
  landingLoss: 0.04,       // speed fraction lost per m/s of landing vy beyond 3 m/s (max 40 %)

  // --- water / respawn ---
  splashTime: 1.0,         // s in the water before respawning
  safeInterval: 0.5,       // s between "last safe" samples
  safeSlots: 16,           // ring size (8 s of history)
  safeLookback: 2.0,       // respawn at a sample at least this old (not the edge you fell from)
  safeWaterClearance: 3,   // m: samples this close to water are not "safe"
  maxDt: 0.25,             // s: larger dt (tab hidden, debugger) is clamped, then sub-stepped
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const wrap2Pi = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };
const headingOf = (dx, dz) => Math.atan2(dx, -dz);

// scratch objects (no per-step allocation; module-level is fine: steps are synchronous)
const G0 = {}, G1 = {}, G2 = {}, C0 = {};

/** New bike state standing on the topmost surface at spawn {x, z, heading}. */
export function createBikeState(spawn, world) {
  const x = fin(spawn?.x), z = fin(spawn?.z), heading = wrapPi(fin(spawn?.heading));
  const g = world.groundAt(x, z, Infinity, {});
  const state = {
    x, y: g.y, z, heading, speed: 0, vy: 0, grounded: true,
    steer: 0, lean: 0, pitch: 0, pedalPhase: 0, wheelAngle: 0,
    surface: g.kind, onDeck: !!g.onDeck, groundId: g.id ?? null,
    lastHit: null, splashed: false,
    // internals
    time: 0, yawRate: 0, slope: 0, airTime: 0, splashTimer: 0, splashAt: 0, stopTimer: 0, bounceT: 0,
    groundSteps: 0, pedalling: false, boosting: false,
    safe: [], safeTimer: 0,
    spawn: { x, z, heading },
    respawns: 0, splashes: 0, hits: 0,
  };
  state.slope = slopeAlong(world, x, z, state.y, Math.sin(heading), -Math.cos(heading));
  return state;
}

/** Teleport (resets dynamics and the safe-position history). */
export function placeBike(state, world, x, z, heading = 0) {
  const fresh = createBikeState({ x, z, heading }, world);
  const keep = { respawns: state.respawns, splashes: state.splashes, hits: state.hits, time: state.time };
  Object.assign(state, fresh, keep);
  return state;
}

/**
 * Advance the simulation by dt (normally exactly STEP). Larger dt is clamped to PARAMS.maxDt and
 * sub-stepped at STEP, so dt spikes can't tunnel through walls or blow up.
 * Returns null, 'splash' (just fell in the water) or 'respawn' (just respawned).
 */
export function stepBike(state, input, dt, world) {
  if (!(dt > 0)) return null;
  dt = Math.min(dt, PARAMS.maxDt);
  let event = null;
  while (dt > 1e-9) {
    const h = dt > STEP ? STEP : dt;
    const e = step1(state, input || {}, h, world);
    if (e) event = e;
    dt -= h;
  }
  return event;
}

/** Put the bike back at the last safe position. reason: 'water' | 'key' | 'stuck' | 'nan' … */
export function respawnBike(state, world, reason = 'key') {
  const P = PARAMS;
  const ring = state.safe;
  // newest sample that is old enough — and, for R / stuck, not the very spot we're stuck at
  let idx = -1;
  const tRef = state.splashed ? state.splashAt : state.time; // lookback from the moment we fell in
  for (const minDist of reason === 'water' ? [0] : [3, 0]) {
    for (let i = ring.length - 1; i >= 0; i--) {
      if (tRef - ring[i].t < P.safeLookback) continue;
      if (Math.hypot(ring[i].x - state.x, ring[i].z - state.z) < minDist) continue;
      idx = i; break;
    }
    if (idx >= 0) break;
  }
  if (idx < 0 && ring.length) idx = 0;
  const from = { x: state.x, z: state.z };
  let s = idx >= 0 ? ring[idx] : { x: state.spawn.x, z: state.spawn.z, heading: state.spawn.heading, t: state.time };
  let heading = s.heading;
  if (reason === 'water') heading = awayFromWater(world, s, from, heading);
  const keep = { respawns: state.respawns + 1, splashes: state.splashes, hits: state.hits, time: state.time };
  const history = idx >= 0 ? ring.slice(0, idx + 1) : [];
  Object.assign(state, createBikeState({ x: s.x, z: s.z, heading }, world), keep);
  // stand on the same surface the sample was taken on (decks: not the topmost one above)
  if (Number.isFinite(s.y)) {
    const g = world.groundAt(s.x, s.z, s.y + 0.05, G0);
    state.y = g.y; state.surface = g.kind; state.onDeck = !!g.onDeck; state.groundId = g.id ?? null;
  }
  state.safe = history; // samples newer than the one we used are dropped
  return state;
}

// ------------------------------------------------------------------------------------------------

function awayFromWater(world, s, from, fallback) {
  // baseline: away from where we fell in
  let ax = s.x - from.x, az = s.z - from.z;
  let al = Math.hypot(ax, az);
  if (al > 1e-3) { ax /= al; az /= al; } else { ax = Math.sin(fallback); az = -Math.cos(fallback); }
  // repulsion from water around the safe point
  let wx = 0, wz = 0;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    for (const r of [6, 14]) {
      const g = world.groundAt(s.x + Math.sin(a) * r, s.z - Math.cos(a) * r, (s.y ?? 1e9) + 0.05, G1);
      if (g.kind === 'water') { wx += Math.sin(a) / r; wz += -Math.cos(a) / r; }
    }
  }
  const wl = Math.hypot(wx, wz);
  if (wl > 1e-6) { ax = ax * 0.3 - (wx / wl); az = az * 0.3 - (wz / wl); }
  return headingOf(ax, az);
}

function recordSafe(state, world) {
  const P = PARAMS;
  if (!state.grounded || state.surface === 'water') return;
  const last = state.safe[state.safe.length - 1];
  if (last && Math.hypot(last.x - state.x, last.z - state.z) < 1.5) return; // not moving: keep the older sample
  const r = P.safeWaterClearance;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    if (world.groundAt(state.x + Math.sin(a) * r, state.z - Math.cos(a) * r, state.y, G1).kind === 'water') return;
  }
  state.safe.push({ x: state.x, y: state.y, z: state.z, heading: state.heading, t: state.time });
  if (state.safe.length > P.safeSlots) state.safe.shift();
}

/** Robust slope along (ux, uz) at the bike: the gentler of the rear and front half-slopes. */
function slopeAlong(world, x, z, y, ux, uz) {
  const half = PARAMS.wheelbase / 2;
  const gc = world.groundAt(x, z, y, G1).y;
  const gf = world.groundAt(x + ux * half, z + uz * half, y, G1).y;
  const gr = world.groundAt(x - ux * half, z - uz * half, y, G1).y;
  const sf = (gf - gc) / half, sr = (gc - gr) / half;
  const s = Math.abs(sf) < Math.abs(sr) ? sf : sr;
  return clamp(s, -PARAMS.maxClimbSlope, PARAMS.maxClimbSlope);
}

/** Terrain (or deck/terrain mix) rising too steeply in direction (ux, uz) → acts as a wall. */
function steepAhead(world, x, z, y, ux, uz) {
  const P = PARAMS;
  const a = P.wallProbe;
  const ya = world.groundAt(x + ux * a, z + uz * a, y, G1).y;
  if ((ya - y) / a <= P.maxClimbSlope) return false;
  if (ya - y > P.stepUp) return true;
  const yb = world.groundAt(x + ux * P.wallRiseProbe, z + uz * P.wallRiseProbe, y, G1).y;
  return yb - y > P.stepUp;
}

/** Horizontal outward normal of a terrain wall near (px, pz) (points downhill), into out {x, z}. */
function slopeNormal(world, px, pz, y, ux, uz, out) {
  const e = 0.5;
  const gx = world.groundAt(px + e, pz, y, G1).y - world.groundAt(px - e, pz, y, G1).y;
  const gz = world.groundAt(px, pz + e, y, G1).y - world.groundAt(px, pz - e, y, G1).y;
  const l = Math.hypot(gx, gz);
  if (l < 1e-6 || -(gx * ux + gz * uz) / l > -0.05) { out.x = -ux; out.z = -uz; } // degenerate → straight back
  else { out.x = -gx / l; out.z = -gz / l; }
  return out;
}

const N0 = { x: 0, z: 0 };

/**
 * Collision response against a wall with outward normal (nx, nz).
 * Glancing: keep the tangential component (minus a loss ∝ impact angle), heading follows the wall.
 * Head-on: stop with a small bounce. Returns true if the bike was moving into the wall.
 */
function impact(state, nx, nz, kind, id) {
  const P = PARAMS;
  const v = Math.abs(state.speed);
  if (v < 1e-4) return false;
  const sgn = state.speed >= 0 ? 1 : -1;
  const dx = Math.sin(state.heading) * sgn, dz = -Math.cos(state.heading) * sgn;
  const into = dx * nx + dz * nz;
  if (into >= -1e-3) return false;
  const sinA = Math.min(1, -into);
  state.hits++;
  state.lastHit = { kind: kind ?? 'wall', id: id ?? null, t: state.time, speed: v, angle: Math.asin(sinA), x: state.x, z: state.z };
  if (sinA > P.headOnSin) {
    if (v > P.bounceMinSpeed) { // a real crash: small bounce back
      state.speed = -sgn * Math.min(P.bounceMax, v * P.bounce);
      state.bounceT = P.bounceTime;
    } else state.speed = 0;      // just pushing against it: stop (lets you pivot away)
    return true;
  }
  let tx = dx - into * nx, tz = dz - into * nz;
  const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const cosA = Math.sqrt(Math.max(0, 1 - sinA * sinA));
  state.speed = sgn * v * cosA * (1 - P.impactLoss * sinA);
  state.heading = wrapPi(headingOf(tx * sgn, tz * sgn));
  return true;
}

function step1(state, input, dt, world) {
  const P = PARAMS;
  state.time += dt;

  if (state.splashed) {
    state.splashTimer -= dt;
    state.speed *= Math.exp(-4 * dt);
    const sx = Math.sin(state.heading) * state.speed * dt, sz = -Math.cos(state.heading) * state.speed * dt;
    state.x += sx; state.z += sz;
    state.y -= 0.8 * dt; // sinking
    state.vy = -0.8; state.lean *= Math.exp(-2 * dt);
    if (state.splashTimer <= 0) { respawnBike(state, world, 'water'); return 'respawn'; }
    return null;
  }

  const throttle = clamp(fin(input.throttle), -1, 1);
  const steerIn = clamp(fin(input.steer), -1, 1);
  const brake = !!input.brake;
  const boost = !!input.boost;

  // ---------------------------------------------------------------- steering (ramped)
  {
    const s = state.steer;
    const toward = steerIn !== 0 && (s === 0 || Math.sign(steerIn) === Math.sign(s)) && Math.abs(steerIn) > Math.abs(s);
    const rate = (toward ? P.steerRamp : P.steerReturn) * dt;
    state.steer = s + clamp(steerIn - s, -rate, rate);
  }

  let v = state.speed;
  const av = Math.abs(v);
  let hx = Math.sin(state.heading), hz = -Math.cos(state.heading);

  // ---------------------------------------------------------------- heading
  if (state.grounded) {
    const dmax = P.maxSteerLow / (1 + (av / P.steerSpeedRef) ** 2);
    let yaw = (v * Math.tan(state.steer * dmax)) / P.wheelbase;
    if (av > 0.1) { const cap = P.latAccelMax / av; yaw = clamp(yaw, -cap, cap); }
    if (av < P.pivotSpeed) yaw += state.steer * P.pivotRate * (1 - av / P.pivotSpeed);
    state.yawRate = yaw;
    state.heading = wrapPi(state.heading + yaw * dt);
    hx = Math.sin(state.heading); hz = -Math.cos(state.heading);
  } else {
    state.yawRate *= Math.exp(-3 * dt);
  }

  // ---------------------------------------------------------------- longitudinal
  state.stopTimer = av < 0.3 ? state.stopTimer + dt : 0;
  if (state.bounceT > 0) state.bounceT -= dt;
  let reversing = false;
  state.pedalling = false; state.boosting = false;
  if (state.grounded) {
    const slope = state.slope; // along the heading, measured at the end of the previous step
    let aProp = -P.g * slope / Math.sqrt(1 + slope * slope); // gravity along the slope
    let aRes = P.rolling + P.drag * v * v;                   // opposes motion, never flips sign
    if (state.bounceT <= 0) {
      if (throttle > 0) {
        if (v < -0.05) aRes += P.brakeDecel * throttle;
        else {
          const power = boost ? P.boostPower : P.pedalPower;
          const amax = boost ? P.boostAccelMax : P.pedalAccelMax;
          const vcap = boost ? P.boostCadenceMax : P.pedalCadenceMax;
          const band = boost ? P.boostFadeBand : P.pedalFadeBand;
          const fade = clamp((vcap - v) / band, 0, 1);
          aProp += throttle * Math.min(amax, power / Math.max(v, 0.5)) * fade;
          state.pedalling = true; state.boosting = boost;
        }
      } else if (throttle < 0) {
        if (v > 0.3 || (v >= 0 && state.stopTimer < P.reverseDelay)) aRes += P.brakeDecel * -throttle;
        else {
          reversing = true;
          if (v > -P.reverseSpeed) aProp -= P.reverseAccel * -throttle;
          else aRes += P.reverseAccel;
        }
      }
    }
    if (brake) aRes += P.brakeDecel;
    let v1 = v + aProp * dt;
    const dr = aRes * dt;
    v1 = v1 > 0 ? Math.max(0, v1 - dr) : Math.min(0, v1 + dr);
    // feet down: no rolling backwards unless walking it back (S) or bouncing off a wall
    if (v1 < 0 && !reversing && state.bounceT <= 0) v1 = 0;
    v = clamp(v1, -P.maxSpeed, P.maxSpeed);
  } else {
    const d = P.drag * v * v * dt;
    v = v > 0 ? Math.max(0, v - d) : Math.min(0, v + d);
  }
  state.speed = v;

  // ---------------------------------------------------------------- horizontal move
  const x0 = state.x, z0 = state.z, y0 = state.y;
  let cosP = state.grounded ? 1 / Math.sqrt(1 + state.slope * state.slope) : 1;
  let mx = hx * v * dt * cosP, mz = hz * v * dt * cosP;

  if (state.grounded && Math.abs(v) > 1e-5) {
    const sgn = v > 0 ? 1 : -1;
    let ux = hx * sgn, uz = hz * sgn;
    if (steepAhead(world, x0, z0, y0, ux, uz)) {
      const n = slopeNormal(world, x0 + ux * P.wallProbe, z0 + uz * P.wallProbe, y0, ux, uz, N0);
      impact(state, n.x, n.z, 'terrain', null);
      v = state.speed;
      const s2 = v >= 0 ? 1 : -1;
      ux = Math.sin(state.heading) * s2; uz = -Math.cos(state.heading) * s2;
      if (Math.abs(v) > 1e-5 && !steepAhead(world, x0, z0, y0, ux, uz)) {
        mx = ux * Math.abs(v) * dt * cosP; mz = uz * Math.abs(v) * dt * cosP;
      } else {
        mx = 0; mz = 0;
        if (!(state.bounceT > 0)) state.speed = 0;
      }
    }
  }

  let nx = x0 + mx, nz = z0 + mz;
  const c = world.collide(nx, nz, P.radius, y0, C0);
  if (c.hit) {
    nx = c.x; nz = c.z;
    impact(state, c.nx, c.nz, c.kind, c.id);
  }

  // ---------------------------------------------------------------- vertical
  let g = world.groundAt(nx, nz, y0, G0);
  let event = null;
  if (state.grounded) {
    if (g.y - y0 > P.stepUp) { // can't get up there (pushed against a ledge) → stay put
      nx = x0; nz = z0;
      g = world.groundAt(nx, nz, y0, G0);
      state.speed = 0;
    }
    // vy while grounded follows the slope (not raw Δy/dt: kerbs and deck joints would inject spikes)
    const vyG = (g.y - y0) / dt;
    const vyBall = state.vy - P.g * dt;
    if (state.groundSteps >= 2 && vyG < vyBall - P.launchTol) {
      state.grounded = false; state.airTime = 0; state.groundSteps = 0;
      state.vy = vyBall;
      state.y = y0 + state.vy * dt;
    } else {
      state.y = g.y;
      state.groundSteps++;
    }
  } else {
    state.airTime += dt;
    state.vy = Math.max(-P.maxFall, state.vy - P.g * dt);
    let yNew = y0 + state.vy * dt;
    if (yNew <= g.y) {
      if (g.y - y0 > P.stepUp) { // flew into the side of a slope / ledge: block horizontally
        nx = x0; nz = z0;
        state.speed = -state.speed * 0.1;
        g = world.groundAt(nx, nz, y0, G0);
      }
    }
    if (yNew <= g.y) {
      const impactVy = -state.vy;
      state.y = g.y; state.grounded = true; state.groundSteps = 0;
      state.vy = 0;
      state.speed *= 1 - Math.min(0.4, Math.max(0, impactVy - 3) * P.landingLoss);
    } else state.y = yNew;
  }
  state.x = nx; state.z = nz;
  if (state.grounded) {
    state.slope = slopeAlong(world, nx, nz, state.y, Math.sin(state.heading), -Math.cos(state.heading));
    state.vy = clamp(state.speed * state.slope / Math.sqrt(1 + state.slope * state.slope), -P.maxFall, P.maxFall);
  }
  state.surface = g.kind; state.onDeck = !!g.onDeck; state.groundId = g.id ?? null;

  // ---------------------------------------------------------------- water
  if (state.grounded && g.kind === 'water') {
    state.splashed = true; state.splashTimer = P.splashTime; state.splashes++; state.splashAt = state.time;
    event = 'splash';
  }

  // ---------------------------------------------------------------- visuals: lean / pitch / wheels
  const vv = state.speed;
  const latA = vv * state.yawRate;
  const leanT = state.grounded ? clamp(Math.atan2(latA, P.g), -P.maxLean, P.maxLean) : state.lean;
  state.lean += (leanT - state.lean) * (1 - Math.exp(-P.leanRate * dt));
  const pitchT = state.grounded ? clamp(Math.atan(state.slope), -P.maxPitch, P.maxPitch) : clamp(state.pitch, -P.maxPitch, P.maxPitch);
  state.pitch += (pitchT - state.pitch) * (1 - Math.exp(-P.pitchRate * dt));
  state.wheelAngle = wrap2Pi(state.wheelAngle + (vv / P.wheelRadius) * dt);
  if (state.pedalling) state.pedalPhase = wrap2Pi(state.pedalPhase + Math.max(vv * P.crankPerMetre, 4) * dt);

  // ---------------------------------------------------------------- safe positions
  state.safeTimer += dt;
  if (state.safeTimer >= P.safeInterval) {
    state.safeTimer = 0;
    recordSafe(state, world);
  }

  // ---------------------------------------------------------------- paranoia
  if (!(Number.isFinite(state.x) && Number.isFinite(state.y) && Number.isFinite(state.z)
    && Number.isFinite(state.speed) && Number.isFinite(state.vy) && Number.isFinite(state.heading))) {
    respawnBike(state, world, 'nan');
    return 'respawn';
  }
  return event;
}

export default { PARAMS, STEP, createBikeState, stepBike, respawnBike, placeBike };

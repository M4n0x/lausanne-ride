// Pure bike simulation — Node-safe (no three.js, no DOM), deterministic.
// Owner: bike agent. Used by src/player/bike.js (browser) and the headless robot / tests.
//
//   const state = createBikeState({ x, z, heading }, world);
//   const event = stepBike(state, input, 1 / 120, world);   // -> null | 'splash' | 'respawn'
//   respawnBike(state, world, 'key');                       // R key / stuck recovery
//
// input: { throttle −1..1 (W/S), steer −1..1 (A/D, + = right), brake: bool, boost: bool (e-assist), turbo: bool (its second gear),
//          hop: bool, true for the one step in which the key goes down }
//
// Conventions (ARCHITECTURE §3): heading = radians clockwise from north, dir = (sin h, 0, −cos h).
//   state.y        feet / tyre-contact height (m a.s.l.)
//   state.speed    signed m/s along the heading (negative = rolling backwards)
//   state.steer    ramped steering input −1..1 (+ = right)
//   state.lean     roll (rad), + = leaning RIGHT (into a right turn).  Model: rotation.z = −lean
//   state.pitch    (rad), + = nose UP (climbing).                     Model: rotation.x = +pitch
//   state.wheelAngle, state.pedalPhase   accumulated rotation (rad, wrapped to [0, 2π))
//                                        forward rolling: wheel.rotation.x = −wheelAngle
//   state.pushing  true while the rider walks the bike (pedalling into a slope / steps too steep to
//                  ride, even with e-assist): ≈1.3 m/s (1.5 with Shift) on any grade up to pushMaxSlope.
//                  Entered below pushEnterSpeed, left with hysteresis once the slope eases (or no throttle).
//   state.braking  true while braking: S while rolling forward, input.brake, or dragging the brakes on a steep
//                  descent (speed capped by grade, see downCap*). Downhill the bike stays glued to the
//                  ground unless it drops away steeper than snapSlope (real ledges still launch).
//   state.yVisOffset  render-only height offset (m) that absorbs kerbs / step risers / deck joints and
//                  decays in ≈visualTau; physics y stays exact. Render at y + yVisOffset.
//   state.skid 0..1, state.slide (rad, + = the nose further right than the way it goes): the back wheel slides. Draw the
//                  bike at heading + slide, turned about its front wheel.
//   state.hops, state.landings, state.landV   counts, and how hard the last landing was (m/s into the ground). state.high: from a
//                  hop until the wheels are on the ground again; grounded and high: standing on a bench or a planter.
//                  A hop is half a metre: over kerbs, benches and low walls. Never over anything 0.65 m above the ground it stands
//                  on, never onto a roof, into a fountain or a boat, and not over a low wall with a deep drop behind it.
//   state.recovered   count of fall-through fixes (stepped into a solid → back to the last free spot;
//                  placed inside one → nearest free point ≤ recoverMax; under the ground → onto it).
//   Wall contact: the velocity is projected onto the wall tangent, the heading turns smoothly toward it
//   (no snap), a scrape only loses a little to friction, inside corners use both normals (no jitter).
//
// Physics is arcade-but-believable: accelerations per unit mass (rider + bike ≈ 95 kg),
// power-limited pedalling with a cadence fade (≈30 km/h flat, ≈45 km/h with e-assist),
// gravity along the slope, rolling resistance + quadratic drag (≈57 km/h coasting down 10 %).
// Ground and obstacles come ONLY from the CollisionWorld (groundAt / collide; collideMoving: the cars and buses on their way).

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
  turboPower: 78,          // the e-assist's second gear (input.turbo, src/player/secret.js): drag alone takes 40 W/kg at that speed
  turboAccelMax: 5.5,
  turboCadenceMax: 22.75,  // → ≈22.2 m/s (80 km/h) flat
  rolling: 0.1,            // m/s² rolling resistance
  drag: 0.0034,            // 1/m  (≈ ½ρ·CdA / m)
  brakeDecel: 7.0,         // m/s² (S/↓ while moving, input.brake)
  reverseSpeed: 1.4,       // m/s walking the bike backwards (S held when stopped)
  reverseAccel: 1.6,
  reverseDelay: 0.25,      // s stopped before S starts reversing…
  reverseWait: 1.2,        // …or this long when it is still held from braking: who brakes wants to stand

  // --- the back wheel slides: S (not input.brake, the robot's) hard in a bend ---
  skidFrom: 4.4,           // m/s
  skidSteer: 0.5,          // of the steering key's way
  skidIn: 7, skidOut: 5,   // 1/s
  skidTurn: 1.4,           // times the turn rate while it slides
  slideMax: 0.5,           // rad the back comes out
  slideRate: 7,            // 1/s
  slideKeep: 0.6,          // of it is the new heading when the wheel grips again: the bike goes on where it points
  footSpeed: 0.3,          // m/s: slower than this and nothing pressed, a foot goes to the ground…
  footDecel: 1.2,          // …and stops the bike (m/s²); from then on it holds it on any slope
  maxSpeed: 26,            // hard cap (m/s)

  // --- steering ---
  steerRamp: 3.2,          // /s keyboard ramp toward the input, at walking pace…
  steerReturn: 5.5,        // /s back toward centre
  steerCalm: 0.65,         // …and what is left of both from steerCalmAt on: at speed a tap is a small correction
  steerCalmAt: 7,          // m/s
  maxSteerLow: 0.6,        // rad front-wheel angle at walking pace…
  steerSpeedRef: 6,        // …scaled by 1 / (1 + (v / ref)²)
  latAccelMax: 6.5,        // m/s² cap on v·yawRate (≈33° lean)
  pivotRate: 0.9,          // rad/s turning on the spot (walking the bike) when |v| < pivotSpeed
  pivotSpeed: 0.6,
  maxLean: 0.62,
  leanRate: 11,            // 1/s: the bike goes over and comes up like a weight on a spring that never swings through
  pitchRate: 14,
  maxPitch: 0.6,

  // --- ground ---
  stepUp: STEP_UP,         // 0.6 m
  maxClimbSlope: 0.7,      // tan(35°): steeper terrain ahead that keeps rising > stepUp = wall
  wallProbe: 0.5,          // m ahead for the slope test
  wallRiseProbe: 1.6,      // m ahead for the "does it keep rising" test
  launchTol: 1.5,          // m/s: ground falling away faster than ballistic by this → airborne
  maxFall: 60,

  // --- hop (Space) ---
  hopHeight: 0.5,          // m riding…
  hopStill: 0.28,          // …and standing (all of it from hopFrom on)
  hopFrom: 2,              // m/s
  hopBuffer: 0.14,         // s a key pressed too early waits for the wheels to touch down
  hopLate: 0.1,            // s after rolling off an edge one can still hop
  hopRoom: 1.85,           // m kept free between the feet and a tunnel's ceiling
  hopCatch: 0.12,          // m: a wheel that comes down this much too low on a bench's edge still gets up onto it
  hopClears: 0.5,          // m: however high one flies, only what is lower than this (+ BODY_CLEARANCE) over the ground there is cleared
  dropFrom: 1.2,           // m: a wall is not hopped over when the ground behind it lies deeper than this…
  dropPerMetre: 0.7,       // …and this much for each metre it is away (a slope one could ride)
  levelRate: 14,           // 1/s: in the air the pedals go level, so that the rider can stand on both
  airPitch: 0.035,         // rad per m/s upwards: the front wheel leaves the ground first, both touch it together (state.nose, a part of state.pitch)

  // --- impacts ---
  headOnSin: 0.94,         // impact angle > ≈70° from the wall surface = head-on (stop + bounce)
  impactLoss: 0.3,         // extra speed loss ∝ sin(impact angle) when sliding
  bounce: 0.2,             // head-on bounce speed fraction…
  bounceMax: 1.5,          // …capped (m/s)
  bounceTime: 0.35,        // s during which the bounce may roll backwards
  bounceMinSpeed: 2,       // m/s: slower head-on contacts just stop
  landingLoss: 0.04,       // speed fraction lost per m/s of landing vy beyond 3 m/s (max 40 %)
  wallAlignRate: 7,        // 1/s: heading turns smoothly toward the wall tangent while scraping
  contactHold: 0.06,       // s: a contact this recent with a similar normal is the same scrape (no new loss)
  terrainHold: 0.5,        // s: same for a terrain wall (the steep test only fires while heading into it)
  bumpHold: 0.5,           // s: same for a car on its way (its side and our wheels part and meet while we turn)
  scrapeDecel: 0.8,        // m/s² friction while scraping along a wall

  // --- push mode (too steep to ride: hop off and push, also up steps) ---
  pushSpeed: 1.3,          // m/s walking pace (e-assist "walk assist": pushSpeedBoost)
  pushSpeedBoost: 1.5,
  pushAccel: 1.6,          // m/s² toward the walking pace
  pushDecel: 3.0,          // m/s² when slowing to it / stopping
  pushEnterSpeed: 1.8,     // m/s: only switch to pushing below this
  pushMargin: 0.15,        // m/s²: push when gravity + rolling > available pedal accel − margin
  pushExitMargin: 0.6,     // m/s²: back on the bike once the slope leaves this much spare accel…
  pushExitTime: 0.5,       // …for this long (hysteresis)
  pushIdleExit: 0.4,       // s without throttle before leaving push mode
  pushProbe: 1.2,          // m ahead for the slope that triggers pushing
  pushMaxSlope: 1.1,       // tan(48°): steeper than this (and rising > stepUp) is a wall even on foot

  // --- steep descents ---
  downCapFrom: 0.2,        // grade beyond which the downhill speed is capped…
  downCapMax: 16,          // m/s at downCapFrom…
  downCapPerGrade: 30,     // …minus this per unit grade…
  downCapMin: 4,           // …but never below (m/s)
  downCapDecel: 3,         // m/s² the rider brakes with (on top of cancelling gravity) above the cap
  snapSlope: 1.0,          // ground dropping away less steeply than this (per metre moved) never launches

  // --- kerbs / visual ground smoothing ---
  kerbMin: 0.025,          // m: per-step height jump beyond the slope = a kerb / step
  kerbLoss: 0.5,           // speed fraction lost per m of kerb climbed (capped at kerbLossMax)
  kerbLossMax: 0.2,
  visualTau: 0.08,         // s: render-height offset decay (physics y stays exact)

  // --- recovery (fall-through / inside a solid) ---
  recoverMax: 4,           // m: never move the bike further than this to get it out of a solid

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
const G0 = {}, G1 = {}, G2 = {}, C0 = {}, C1 = {}, C2 = {}, V0 = {}, V1 = {}, V2 = {};
const BODY = [[0, PARAMS.radius], [PARAMS.wheelbase / 2, PARAMS.wheelRadius], [-PARAMS.wheelbase / 2, PARAMS.wheelRadius]]; // m ahead of the middle, radius

/** Front-wheel angle (rad) of a steering key held down, at v m/s: the tightest bend there is, never more than it takes (what is over it would be a stretch of the key that does nothing). */
export function steerMax(v) {
  const P = PARAMS, a = Math.abs(v), d = P.maxSteerLow / (1 + (a / P.steerSpeedRef) ** 2);
  return a > 0.1 ? Math.min(d, Math.atan(P.latAccelMax * P.wheelbase / (a * a))) : d;
}

/** New bike state standing on the topmost surface at spawn {x, z, heading}. */
export function createBikeState(spawn, world) {
  const x = fin(spawn?.x), z = fin(spawn?.z), heading = wrapPi(fin(spawn?.heading));
  const low = Number.isFinite(spawn?.y) ? spawn.y : undefined; // y: not the topmost surface but the one there (under a bridge)
  const g = world.groundAt(x, z, low === undefined ? Infinity : low + 0.05, {});
  const state = {
    x, y: g.y, z, heading, speed: 0, vy: 0, grounded: true,
    steer: 0, lean: 0, leanV: 0, skid: 0, slide: 0, pitch: 0, pedalPhase: 0, wheelAngle: 0,
    surface: g.kind, onDeck: !!g.onDeck, groundId: g.id ?? null,
    lastHit: null, splashed: false,
    // internals
    time: 0, yawRate: 0, slope: 0, airTime: 0, splashTimer: 0, splashAt: 0, stopTimer: 0, bounceT: 0,
    groundSteps: 0, pedalling: false, boosting: false,
    pushing: false, braking: false, heldBrake: false, recovered: 0, yVisOffset: 0,
    pushT: 0, pushExitT: 0, contactT: -1, contactNx: 0, contactNz: 0, contactTerrain: false, lastFree: null,
    contact2T: -1, contact2Nx: 0, contact2Nz: 0,
    bumpT: -1, bumpNx: 0, bumpNz: 0,
    hopT: 0, hopped: false, high: false, base: g.y, topY: -Infinity, hops: 0, landings: 0, landV: 0, nose: 0,
    safe: [], safeTimer: 0,
    spawn: { x, y: low, z, heading },
    respawns: 0, splashes: 0, hits: 0,
  };
  state.slope = slopeAlong(world, x, z, state.y, Math.sin(heading), -Math.cos(heading));
  return state;
}

/** Teleport (resets dynamics and the safe-position history). */
export function placeBike(state, world, x, z, heading = 0) {
  const fresh = createBikeState({ x, z, heading }, world);
  const keep = { respawns: state.respawns, splashes: state.splashes, hits: state.hits, time: state.time, recovered: state.recovered };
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
  let s = idx >= 0 ? ring[idx] : { ...state.spawn, t: state.time };
  let heading = s.heading;
  if (reason === 'water') heading = awayFromWater(world, s, from, heading);
  const keep = { respawns: state.respawns + 1, splashes: state.splashes, hits: state.hits, time: state.time, recovered: state.recovered };
  const history = idx >= 0 ? ring.slice(0, idx + 1) : [];
  Object.assign(state, createBikeState({ x: s.x, y: s.y, z: s.z, heading }, world), keep); // on the surface the sample was taken on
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
  if (!state.grounded || state.high || state.surface === 'water') return;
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
function steepAhead(world, x, z, y, ux, uz, maxSlope = PARAMS.maxClimbSlope) {
  const P = PARAMS;
  const a = P.wallProbe;
  const ya = world.groundAt(x + ux * a, z + uz * a, y, G1).y;
  if ((ya - y) / a <= maxSlope) return false;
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
 * Glancing: the velocity is projected onto the wall tangent (speed loss ∝ impact angle on a fresh
 * contact only; a continuing scrape just loses a little to friction). The heading is NOT snapped: it
 * turns smoothly toward the tangent (state.contact*), and the move is redirected along the wall.
 * Head-on: stop with a small bounce. Returns true if the bike was moving into the wall.
 */
function impact(state, nx, nz, kind, id, dt = STEP) {
  const P = PARAMS;
  const v = Math.abs(state.speed);
  if (v < 1e-4) return false;
  const sgn = state.speed >= 0 ? 1 : -1;
  const dx = Math.sin(state.heading) * sgn, dz = -Math.cos(state.heading) * sgn;
  const into = dx * nx + dz * nz;
  if (into >= -1e-3) return false;
  const sinA = Math.min(1, -into);
  const match1 = inContact(state) && state.contactNx * nx + state.contactNz * nz > 0.7;
  const match2 = inContact2(state) && state.contact2Nx * nx + state.contact2Nz * nz > 0.7;
  const same = match1 || match2;
  if (!match1 && inContact(state)) { // a second wall (inside corner): remember both, no flip-flop
    state.contact2T = state.contactT; state.contact2Nx = state.contactNx; state.contact2Nz = state.contactNz;
  }
  state.contactT = state.time; state.contactNx = nx; state.contactNz = nz; state.contactTerrain = kind === 'terrain';
  if (!same) {
    state.hits++;
    state.lastHit = { kind: kind ?? 'wall', id: id ?? null, t: state.time, speed: v, angle: Math.asin(sinA), x: state.x, z: state.z };
  } else if (state.lastHit) state.lastHit.t = state.time;
  if (sinA > P.headOnSin && !same) {
    if (v > P.bounceMinSpeed) { // a real crash: small bounce back
      state.speed = -sgn * Math.min(P.bounceMax, v * P.bounce);
      state.bounceT = P.bounceTime;
    } else state.speed = 0;      // just pushing against it: stop (lets you pivot away)
    return true;
  }
  if (sinA > P.headOnSin) { state.speed = 0; return true; } // still pressing straight into it
  if (same) state.speed = sgn * Math.max(0, v - P.scrapeDecel * dt);
  else {
    const cosA = Math.sqrt(Math.max(0, 1 - sinA * sinA));
    state.speed = sgn * v * cosA * (1 - P.impactLoss * sinA);
  }
  return true;
}

/** The cars and buses on their way against the bike at (x, z): its middle and both wheels (a bonnet is lower than the bars: the wheel would stand in it). */
function meet(world, x, z, heading, y, out) {
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  let deepest = 0;
  out.hit = false;
  for (const [at, r] of BODY) {
    const m = world.collideMoving(x + dx * at, z + dz * at, r, y, V0);
    if (!m.hit || m.depth <= deepest) continue;
    deepest = m.depth;
    out.hit = true; out.body = m.body; out.nx = m.nx; out.nz = m.nz; out.x = m.x - dx * at; out.z = m.z - dz * at;
  }
  out.depth = deepest;
  return out;
}

/**
 * Against a car or a bus on its way (outward normal nx, nz): like a wall, but one that drives off in front of us only takes the speed
 * we have more than it.
 */
function bump(state, body, nx, nz, dt) {
  const sgn = state.speed >= 0 ? 1 : -1;
  const into = -(Math.sin(state.heading) * nx - Math.cos(state.heading) * nz) * sgn;  // how squarely we go at it
  const away = -(body.vx * nx + body.vz * nz);                                        // how fast that side of it gets away from us
  if (away < 0.3) {
    // the wheel leaves its side and comes back while the bike turns along it: still the same scrape
    if (state.time - state.bumpT < PARAMS.bumpHold && state.bumpNx * nx + state.bumpNz * nz > 0.7) { state.contactT = state.time; state.contactNx = nx; state.contactNz = nz; }
    state.bumpT = state.time; state.bumpNx = nx; state.bumpNz = nz;
    impact(state, nx, nz, body.kind, body.id, dt);
    return;
  }
  const v = Math.abs(state.speed), closing = v * into - away;
  if (into <= 0 || closing <= 0) return;
  if (closing > 1) {
    state.hits++;
    state.lastHit = { kind: body.kind, id: body.id, t: state.time, speed: closing, angle: Math.asin(Math.min(1, into)), x: state.x, z: state.z };
  }
  state.speed = sgn * (away / into);
}

/** Wall contact this step or very recently (scraping along it). */
const inContact = (state) => state.contactT >= 0
  && state.time - state.contactT <= (state.contactTerrain ? PARAMS.terrainHold : PARAMS.contactHold);

const inContact2 = (state) => state.contact2T >= 0 && state.time - state.contact2T <= PARAMS.contactHold;

/**
 * Remove the into-the-wall component of a move (mx, mz) and give it the full length back along the wall.
 * In an inside corner (two recent contacts) the move is projected out of both; wedged → no move, stop.
 */
function slideMove(state, mx, mz, out) {
  const nx = state.contactNx, nz = state.contactNz;
  const into = mx * nx + mz * nz;
  out.x = mx; out.z = mz;
  if (into >= 0) return out;
  const len = Math.hypot(mx, mz);
  const pinned = () => { out.x = 0; out.z = 0; state.contactT = state.time; state.speed = 0; return out; };
  if (-into > PARAMS.headOnSin * len) return pinned(); // head-on
  let tx = mx - into * nx, tz = mz - into * nz;
  if (inContact2(state)) {
    const n2x = state.contact2Nx, n2z = state.contact2Nz;
    const i2 = tx * n2x + tz * n2z;
    if (i2 < 0) {
      tx -= i2 * n2x; tz -= i2 * n2z;
      if (tx * nx + tz * nz < -1e-9) return pinned(); // the two walls close in on us
      state.contact2T = state.time;
    }
  }
  const tl = Math.hypot(tx, tz);
  if (tl < 0.3 * len) return pinned();
  out.x = tx / tl * len; out.z = tz / tl * len;
  state.contactT = state.time; // still pressing against it: the scrape goes on
  return out;
}

/** Turn the heading smoothly toward the wall tangent (keeps heading continuity while scraping). */
function alignToWall(state, dt) {
  const nx = state.contactNx, nz = state.contactNz;
  const sgn = state.speed >= 0 ? 1 : -1;
  const dx = Math.sin(state.heading) * sgn, dz = -Math.cos(state.heading) * sgn;
  const into = dx * nx + dz * nz;
  if (into >= 0 || -into > PARAMS.headOnSin) return; // head-on: stays pinned (steer away to leave)
  const tx = dx - into * nx, tz = dz - into * nz;
  if (Math.hypot(tx, tz) < 1e-6) return;
  const target = headingOf(tx * sgn, tz * sgn);
  const k = 1 - Math.exp(-PARAMS.wallAlignRate * dt);
  state.heading = wrapPi(state.heading + wrapPi(target - state.heading) * k);
}

/** Nearest point just outside polygon p from (x, z) (edge point + normal · clearance), into out. */
function outsidePoly(p, x, z, clearance, out) {
  const r = p.ring, n = r.length / 2;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1];
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
    let t = l2 > 0 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0;
    t = clamp(t, 0, 1);
    const px = ax + ex * t, pz = az + ez * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      let ox = px - x, oz = pz - z;
      if (d < 1e-6) { const l = Math.sqrt(l2) || 1; ox = ez / l; oz = -ex / l; } else { ox /= d; oz /= d; }
      out.x = px + ox * clearance; out.z = pz + oz * clearance; out.nx = ox; out.nz = oz; out.d = d + clearance;
    }
  }
  return out;
}

const M0 = { x: 0, z: 0 }, R0 = { x: 0, z: 0, nx: 0, nz: 0, d: 0 };

/** Grade along (ux, uz) from the feet to `dist` ahead (or the steeper of near / far for steps). */
function gradeAhead(world, x, z, y, ux, uz, dist) {
  const a = world.groundAt(x + ux * dist * 0.5, z + uz * dist * 0.5, y, G1).y;
  const b = world.groundAt(x + ux * dist, z + uz * dist, y, G1).y;
  return Math.max((a - y) / (dist * 0.5), (b - y) / dist);
}

/** The back wheel slides out of the bend, or grips again. */
function slip(state, sliding, v, dt) {
  const P = PARAMS;
  state.skid = clamp(state.skid + (sliding ? P.skidIn : -P.skidOut) * dt, 0, 1);
  if (!state.skid && !state.slide) return;
  const to = Math.sign(state.steer) * P.slideMax * state.skid * clamp((v - 0.5) / 5, 0, 1), was = state.slide;
  state.slide += (to - was) * (1 - Math.exp(-P.slideRate * dt));
  if (Math.abs(state.slide) < 1e-3 && !state.skid) state.slide = 0;
  if (state.grounded && Math.abs(state.slide) < Math.abs(was)) state.heading = wrapPi(state.heading + (was - state.slide) * P.slideKeep);
}

/** Speed upwards (m/s) of a hop from y; 0: no room for one. */
function hopSpeed(state, y, ceil) {
  const P = PARAMS, k = clamp(Math.abs(state.speed) / P.hopFrom, 0, 1);
  const h = Math.min(P.hopStill + (P.hopHeight - P.hopStill) * k, ceil - y - P.hopRoom);
  return h > 0.03 ? Math.sqrt(2 * P.g * h) : 0;
}

/** Off the ground. from: height of the wheels, base: of the ground under them (lower on a bench). */
function takeOff(state, from, base, vy) {
  state.topY = state.high && from > base ? from : -Infinity; state.base = base;
  state.vy = vy; state.grounded = false; state.hopped = state.high = true;
  state.hopT = 0; state.airTime = 0; state.groundSteps = 0; state.hops++;
}

/** Does the ground fall away deep in direction (ux, uz) from (x, z)? Into the lake one may jump. */
function deepAhead(world, x, z, base, ux, uz) {
  const P = PARAMS;
  for (const d of DEEP) {
    const g = world.groundAt(x + ux * d, z + uz * d, base, G1);
    if (g.kind !== 'water' && base - g.y > P.dropFrom + P.dropPerMetre * d) return true;
  }
  return false;
}
const DEEP = [0.9, 1.4, 2, 2.7, 3.5];

/** Ground, or the bench under someone who hopped (state.high) → out, out.base: the ground under it. */
function under(state, world, x, z, y, out) {
  if (!state.high) { world.groundAt(x, z, y, out); out.base = out.y; return out; }
  world.groundAt(x, z, Math.max(state.base, y - PARAMS.hopClears), out); // a platform is no lower for someone in the air
  out.base = out.y;
  const top = state.grounded ? world.topAt(x, z, y) : state.vy <= 0 ? world.topAt(x, z, y + PARAMS.hopCatch) : -Infinity;
  if (top > out.y) { out.y = top; if (out.kind === 'water') out.kind = 'terrain'; }
  return out;
}

function step1(state, input, dt, world) {
  const P = PARAMS;
  state.time += dt;
  if (input.hop) state.hopT = P.hopBuffer; else if (state.hopT > 0) state.hopT -= dt;

  if (state.splashed) {
    state.splashTimer -= dt;
    state.speed *= Math.exp(-4 * dt);
    const sx = Math.sin(state.heading) * state.speed * dt, sz = -Math.cos(state.heading) * state.speed * dt;
    state.x += sx; state.z += sz;
    state.y -= 0.8 * dt; // sinking
    state.vy = -0.8; state.lean *= Math.exp(-2 * dt); state.leanV = 0;
    state.pushing = false; state.braking = false;
    state.yVisOffset *= Math.exp(-dt / P.visualTau);
    if (state.splashTimer <= 0) { respawnBike(state, world, 'water'); return 'respawn'; }
    return null;
  }

  const throttle = clamp(fin(input.throttle), -1, 1);
  const steerIn = clamp(fin(input.steer), -1, 1);
  const brake = !!input.brake;
  const boost = !!input.boost, turbo = boost && !!input.turbo;

  // ---------------------------------------------------------------- steering (ramped)
  {
    const s = state.steer;
    const toward = steerIn !== 0 && (s === 0 || Math.sign(steerIn) === Math.sign(s)) && Math.abs(steerIn) > Math.abs(s);
    const calm = 1 - (1 - P.steerCalm) * clamp(Math.abs(state.speed) / P.steerCalmAt, 0, 1);
    const rate = (toward ? P.steerRamp : P.steerReturn) * calm * dt;
    state.steer = s + clamp(steerIn - s, -rate, rate);
  }

  let v = state.speed;
  const av = Math.abs(v);
  let hx = Math.sin(state.heading), hz = -Math.cos(state.heading);
  const scraping = inContact(state);

  // ---------------------------------------------------------------- heading
  if (state.grounded) {
    let yaw = (v * Math.tan(state.steer * steerMax(av))) / P.wheelbase;
    if (av > 0.1) { const cap = P.latAccelMax / av; yaw = clamp(yaw, -cap, cap); }
    if (av < P.pivotSpeed) yaw += state.steer * P.pivotRate * (1 - av / P.pivotSpeed);
    const sliding = throttle < 0 && !scraping && !state.pushing && Math.abs(state.steer) > P.skidSteer && v > P.skidFrom * (state.skid > 0 ? 0.35 : 1);
    slip(state, sliding, v, dt);
    yaw *= 1 + (P.skidTurn - 1) * state.skid;
    if (scraping && av > 0.1) {
      // steering further into the wall we're scraping does nothing (no grinding / jitter)
      const sgn = v >= 0 ? 1 : -1;
      const h2 = state.heading + yaw * dt;
      const into0 = (hx * state.contactNx + hz * state.contactNz) * sgn;
      const into1 = (Math.sin(h2) * state.contactNx - Math.cos(h2) * state.contactNz) * sgn;
      if (into1 < into0) yaw = 0;
    }
    state.yawRate = yaw;
    state.heading = wrapPi(state.heading + yaw * dt);
    if (scraping && av > 0.1) alignToWall(state, dt);
    hx = Math.sin(state.heading); hz = -Math.cos(state.heading);
  } else {
    state.yawRate *= Math.exp(-3 * dt);
    slip(state, false, v, dt);
  }

  // ---------------------------------------------------------------- push mode (too steep to ride)
  if (state.grounded && !brake && throttle > 0 && v > -0.05) {
    const amax = (turbo ? P.turboAccelMax : boost ? P.boostAccelMax : P.pedalAccelMax) * throttle;
    const gr = Math.max(state.slope, gradeAhead(world, state.x, state.z, state.y, hx, hz, P.pushProbe));
    const need = P.g * gr / Math.sqrt(1 + gr * gr) + P.rolling;
    if (!state.pushing) {
      if (v < P.pushEnterSpeed && need > amax - P.pushMargin) { state.pushing = true; state.pushExitT = 0; }
    } else if (need < amax - P.pushExitMargin) {
      state.pushExitT += dt;
      if (state.pushExitT >= P.pushExitTime) state.pushing = false;
    } else state.pushExitT = 0;
    state.pushT = 0;
  } else if (state.pushing) {
    state.pushT += dt;
    if (brake || throttle < 0 || !state.grounded || state.pushT >= P.pushIdleExit) { state.pushing = false; state.pushT = 0; }
  }
  const pushing = state.pushing;

  // ---------------------------------------------------------------- longitudinal
  state.stopTimer = av < 0.3 ? state.stopTimer + dt : 0;
  if (state.bounceT > 0) state.bounceT -= dt;
  if (throttle >= 0) state.heldBrake = false;
  let reversing = false;
  let braking = false;
  state.pedalling = false; state.boosting = false;
  if (state.grounded && pushing) {
    // walking the bike: the rider holds it on any slope, pace set by the legs
    const target = Math.max(0, throttle) * (boost ? P.pushSpeedBoost : P.pushSpeed);
    if (v < target) v = Math.min(target, v + P.pushAccel * dt);
    else v = Math.max(target, v - P.pushDecel * dt);
    state.boosting = boost && throttle > 0;
  } else if (state.grounded) {
    const slope = state.slope; // along the heading, measured at the end of the previous step
    let aProp = -P.g * slope / Math.sqrt(1 + slope * slope); // gravity along the slope
    let aRes = P.rolling + P.drag * v * v;                   // opposes motion, never flips sign
    if (state.bounceT <= 0) {
      if (throttle > 0) {
        if (v < -0.05) { aRes += P.brakeDecel * throttle; braking = true; }
        else {
          const power = turbo ? P.turboPower : boost ? P.boostPower : P.pedalPower;
          const amax = turbo ? P.turboAccelMax : boost ? P.boostAccelMax : P.pedalAccelMax;
          const vcap = turbo ? P.turboCadenceMax : boost ? P.boostCadenceMax : P.pedalCadenceMax;
          const band = boost ? P.boostFadeBand : P.pedalFadeBand;
          const fade = clamp((vcap - v) / band, 0, 1);
          aProp += throttle * Math.min(amax, power / Math.max(v, 0.5)) * fade;
          state.pedalling = true; state.boosting = boost;
        }
      } else if (throttle < 0) {
        if (v > 3) state.heldBrake = true;
        if (v > 0.3 || (v >= 0 && state.stopTimer < (state.heldBrake ? P.reverseWait : P.reverseDelay))) { aRes += P.brakeDecel * -throttle; braking = v > 0.05; }
        else {
          reversing = true;
          if (v > -P.reverseSpeed) aProp -= P.reverseAccel * -throttle;
          else aRes += P.reverseAccel;
        }
      }
    }
    if (brake) { aRes += P.brakeDecel; braking = true; }
    if (throttle === 0 && state.bounceT <= 0) {
      if (v === 0) aProp = 0;                                                   // a foot on the ground: it stays there until the rider pedals
      else if (av < P.footSpeed && aProp * Math.sign(v) < aRes) aRes += P.footDecel; // rolling out (a slope that still carries it goes on doing so)
    }
    let v1 = v + aProp * dt;
    const dr = aRes * dt;
    v1 = v1 > 0 ? Math.max(0, v1 - dr) : Math.min(0, v1 + dr);
    // feet down: no rolling backwards unless walking it back (S) or bouncing off a wall
    if (v1 < 0 && !reversing && state.bounceT <= 0) v1 = 0;
    // walking it backwards (S when stopped) is on foot too: the rider holds it against the slope
    if (reversing) {
      const target = -P.reverseSpeed * -throttle;
      v1 = v > target ? Math.max(target, v - P.reverseAccel * dt) : Math.min(target, v + P.reverseAccel * dt);
    }
    // steep descent: the rider drags the brakes to a sensible speed (no 60 km/h down a stairway)
    if (slope < -P.downCapFrom && v1 > 0) {
      const cap = Math.max(P.downCapMin, P.downCapMax - (-slope - P.downCapFrom) * P.downCapPerGrade);
      if (v1 > cap) {
        const grav = P.g * -slope / Math.sqrt(1 + slope * slope);
        v1 = Math.max(cap, v1 - (grav + P.downCapDecel) * dt);
        braking = true;
      }
    }
    v = clamp(v1, -P.maxSpeed, P.maxSpeed);
  } else {
    const d = P.drag * v * v * dt;
    v = v > 0 ? Math.max(0, v - d) : Math.min(0, v + d);
  }
  state.speed = v;
  state.braking = braking && Math.abs(v) > 0.05;

  // ---------------------------------------------------------------- horizontal move
  const x0 = state.x, z0 = state.z, y0 = state.y;
  const climbMax = pushing ? P.pushMaxSlope : P.maxClimbSlope;
  let cosP = state.grounded ? 1 / Math.sqrt(1 + state.slope * state.slope) : 1;
  let mx = hx * v * dt * cosP, mz = hz * v * dt * cosP;

  if (state.grounded && Math.abs(v) > 1e-5) {
    const sgn = v > 0 ? 1 : -1;
    let ux = hx * sgn, uz = hz * sgn;
    if (steepAhead(world, x0, z0, y0, ux, uz, climbMax)) {
      const n = slopeNormal(world, x0 + ux * P.wallProbe, z0 + uz * P.wallProbe, y0, ux, uz, N0);
      impact(state, n.x, n.z, 'terrain', null, dt);
      v = state.speed;
      const s2 = v >= 0 ? 1 : -1;
      ux = Math.sin(state.heading) * s2; uz = -Math.cos(state.heading) * s2;
      // slide along the slope foot (tangent), if that way isn't steep too
      const sm = slideMove(state, ux, uz, M0);
      const sl = Math.hypot(sm.x, sm.z);
      if (Math.abs(v) > 1e-5 && sl > 1e-6 && !steepAhead(world, x0, z0, y0, sm.x / sl, sm.z / sl, climbMax)) {
        mx = sm.x / sl * Math.abs(v) * dt * cosP; mz = sm.z / sl * Math.abs(v) * dt * cosP;
      } else {
        mx = 0; mz = 0;
        if (!(state.bounceT > 0)) state.speed = 0;
      }
    } else if (scraping && mx * state.contactNx + mz * state.contactNz < 0) {
      // still pressing into the wall we scrape? (re-check: it may have ended, or we're on foot now)
      const ml = Math.hypot(mx, mz);
      // terrain: riding, the slope foot keeps guiding us for the hold time; on foot only a real wall does
      const blocked = state.contactTerrain
        ? !pushing || steepAhead(world, x0, z0, y0, mx / ml, mz / ml, climbMax)
        : world.collide(x0 + mx, z0 + mz, P.radius, y0, C0).hit || (world.moving?.length > 0 && meet(world, x0 + mx, z0 + mz, state.heading, y0, V1).hit);
      if (blocked) {
        const sm = slideMove(state, mx, mz, M0); // keep gliding along the wall, not into it
        mx = sm.x; mz = sm.z;
      } else state.contactT = -1;
    }
  }

  // in the air after a hop: what one could not ride up one does not fly up either
  const air = state.high && !state.grounded;
  if (air && Math.abs(v) > 1e-5) {
    const sgn = v > 0 ? 1 : -1, ux = hx * sgn, uz = hz * sgn, a = P.wallProbe;
    if (steepAhead(world, x0, z0, state.base, ux, uz) && world.groundAt(x0 + ux * a, z0 + uz * a, state.base, G1).y > y0) {
      const n = slopeNormal(world, x0 + ux * a, z0 + uz * a, state.base, ux, uz, N0);
      impact(state, n.x, n.z, 'terrain', null, dt);
      mx = 0; mz = 0;
    }
  }

  let nx = x0 + mx, nz = z0 + mz;
  const feet = air ? Math.max(Math.min(state.topY, y0), Math.min(y0, state.base + P.hopClears)) : y0;
  let c = world.collide(nx, nz, P.radius, feet, C0, state.high ? state.base : feet, y0);
  if (state.high && (mx || mz)) { // over something that stops who rides: not if it stands there because of the drop behind it
    const at = state.base - 0.12, low = world.collide(nx, nz, P.radius, at, C1, at, y0), // (the edge itself, no higher than a kerb, too)
      ml = Math.hypot(mx, mz), ux = mx / ml, uz = mz / ml;
    const over = low.hit && (deepAhead(world, nx, nz, state.base, ux, uz) || state.base - world.groundAt(nx, nz, state.base, G1).y > P.dropFrom + P.dropPerMetre); // (or a gap right at the railing)
    if (over || (low.hit && deepAhead(world, nx, nz, state.base, -low.nx, -low.nz))) {
      const dot = mx * low.nx + mz * low.nz;
      if (!world.collide(x0, z0, P.radius, at, C2, at, y0).hit) c = low;
      else if (over) c = Object.assign(C2, { hit: true, x: x0, z: z0, dx: -mx, dz: -mz, nx: -ux, nz: -uz, kind: low.kind, id: low.id }); // already over it (a bench at the edge)
      else if (dot < 0) c = Object.assign(C2, { hit: true, x: nx - low.nx * dot, z: nz - low.nz * dot, dx: -low.nx * dot, dz: -low.nz * dot, nx: low.nx, nz: low.nz, kind: low.kind, id: low.id }); // along it, not across
    }
  }
  if (c.hit) {
    nx = c.x; nz = c.z;
    // the total push-out is a stable normal at corners (two walls → their bisector, no flip-flop)
    const pl = Math.hypot(c.dx, c.dz);
    const cnx = pl > 1e-7 ? c.dx / pl : c.nx, cnz = pl > 1e-7 ? c.dz / pl : c.nz;
    impact(state, cnx, cnz, c.kind, c.id, dt);
  }
  if (world.moving?.length) {
    const h = state.heading, m = meet(world, nx, nz, h, y0, V1);
    if (m.hit) { // out of its way; between it and a wall we stay where we are, or go where it is wider
      bump(state, m.body, m.nx, m.nz, dt);
      if (!world.collide(m.x, m.z, P.radius, y0, C0).hit) { nx = m.x; nz = m.z; }
      else if (m.depth > meet(world, x0, z0, h, y0, V2).depth) { nx = x0; nz = z0; }
    }
  }

  // ---------------------------------------------------------------- vertical
  let g = under(state, world, nx, nz, y0, G0);
  if (air && (mx || mz)) { // nor down onto a car or a shed that stands right behind the edge
    const p = world.insideSolid(nx, nz, g.base), ml = Math.hypot(mx, mz);
    if (p && !p.stand && !world.insideSolid(x0, z0, state.base)) { nx = x0; nz = z0; impact(state, -mx / ml, -mz / ml, p.kind, p.id, dt); g = under(state, world, nx, nz, y0, G0); }
  }
  let event = null, landed = 0;
  const wasGrounded = state.grounded;
  if (state.grounded) {
    if (g.y - y0 > P.stepUp) { // can't get up there (pushed against a ledge) → stay put
      nx = x0; nz = z0;
      g = under(state, world, nx, nz, y0, G0);
      state.speed = 0;
    }
    const up = state.hopT > 0 && !pushing && g.kind !== 'water' ? hopSpeed(state, Math.max(y0, g.y), g.ceil) : 0;
    // vy while grounded follows the slope (not raw Δy/dt: kerbs and deck joints would inject spikes)
    const vyG = (g.y - y0) / dt;
    const vyBall = state.vy - P.g * dt;
    const moved = Math.hypot(nx - x0, nz - z0);
    const snap = moved * P.snapSlope + 0.002; // ground falling away gently: stay glued to it
    if (up) {
      const from = Math.max(y0, g.y);
      if (from > y0) state.yVisOffset = clamp(state.yVisOffset - (from - y0), -P.stepUp - 0.1, P.stepUp + 0.1);
      takeOff(state, from, g.base, state.vy + up);
      state.y = from + state.vy * dt;
    } else if (state.groundSteps >= 2 && vyG < vyBall - P.launchTol && y0 - g.y > snap) {
      state.grounded = false; state.airTime = 0; state.groundSteps = 0;
      state.vy = vyBall;
      state.y = y0 + state.vy * dt;
    } else {
      state.y = g.y;
      state.groundSteps++;
    }
  } else {
    state.airTime += dt;
    if (state.hopT > 0 && !state.hopped && state.airTime < P.hopLate) { // just rolled off an edge
      const up = hopSpeed(state, y0, g.ceil), t = state.airTime;
      if (up) { takeOff(state, y0, g.base, state.vy + P.g * t + up); state.airTime = t; }
    }
    state.vy = Math.max(-P.maxFall, state.vy - P.g * dt);
    let yNew = y0 + state.vy * dt;
    if (state.high && state.vy > 0 && yNew + P.hopRoom > g.ceil) { yNew = Math.max(g.y, Math.min(y0, g.ceil - P.hopRoom)); state.vy = 0; }
    if (yNew <= g.y) {
      if (g.y - y0 > P.stepUp) { // flew into the side of a slope / ledge: block horizontally
        nx = x0; nz = z0;
        state.speed = -state.speed * 0.1;
        g = under(state, world, nx, nz, y0, G0);
      }
    }
    if (yNew <= g.y) {
      const impactVy = -state.vy;
      if (state.high && g.y - yNew > P.kerbMin) state.yVisOffset = clamp(state.yVisOffset - (g.y - yNew), -P.stepUp - 0.1, P.stepUp + 0.1);
      landed = Math.max(impactVy, 1e-6); state.hopped = false;
      state.y = g.y; state.grounded = true; state.groundSteps = 0;
      state.vy = 0;
      state.speed *= 1 - Math.min(0.4, Math.max(0, impactVy - 3) * P.landingLoss);
    } else state.y = yNew;
  }
  state.base = g.base;
  if (state.high && state.grounded && !(g.y > g.base)) { state.high = false; state.topY = -Infinity; }
  else if (state.high && state.grounded) state.topY = g.y;

  // ---------------------------------------------------------------- recovery: never inside a solid / under the ground
  {
    const solid = world.insideSolid(nx, nz, state.y);
    if (solid) {
      const lf = state.lastFree;
      let fixed = false;
      // 1) we just stepped in: back to where we came from (that spot was free), wall contact
      if (!world.insideSolid(x0, z0, y0) && Math.hypot(nx - x0, nz - z0) < P.recoverMax) {
        const r = outsidePoly(solid, nx, nz, 0, R0);
        nx = x0; nz = z0; state.y = y0;
        g = world.groundAt(nx, nz, y0, G0);
        if (!impact(state, r.nx, r.nz, solid.kind, solid.id, dt)) { // e.g. its vertical range now overlaps (low ceiling)
          state.hits++;
          state.lastHit = { kind: solid.kind ?? 'building', id: solid.id ?? null, t: state.time, speed: Math.abs(state.speed), angle: Math.PI / 2, x: x0, z: z0 };
          state.speed = 0;
        }
        fixed = true;
      }
      // 2) already inside (placed there): the nearest free point — last free spot or just outside the edge
      if (!fixed) {
        const r = outsidePoly(solid, nx, nz, P.radius + 0.05, R0);
        let tx = null, tz = null;
        if (r.d <= P.recoverMax) { tx = r.x; tz = r.z; }
        if (lf && Math.hypot(lf.x - nx, lf.z - nz) <= P.recoverMax && (tx === null || Math.hypot(lf.x - nx, lf.z - nz) < r.d)) { tx = lf.x; tz = lf.z; }
        if (tx !== null) { // must be free and at about our height (not onto a deck / terrain metres away vertically)
          const gy = world.groundAt(tx, tz, state.y + 0.5, G2).y;
          if (Math.abs(gy - state.y) > P.stepUp || world.insideSolid(tx, tz, gy)) tx = null;
        }
        if (tx === null) { // split pieces / neighbours: nearest free spot on rings around us
          search: for (let rr = 0.75; rr <= P.recoverMax; rr += 0.75) {
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * TAU, px = nx + Math.sin(a) * rr, pz = nz - Math.cos(a) * rr;
              const gy = world.groundAt(px, pz, state.y + 0.5, G2).y;
              if (Math.abs(gy - state.y) > P.stepUp || world.insideSolid(px, pz, gy)) continue;
              if (world.collide(px, pz, P.radius, gy, C0).hit) continue;
              tx = px; tz = pz; break search;
            }
          }
        }
        if (tx !== null) {
          const gy = world.groundAt(tx, tz, state.y + 0.5, G2);
          if (!world.insideSolid(tx, tz, gy.y)) {
            const c2 = world.collide(tx, tz, P.radius, gy.y, C0);
            nx = c2.x; nz = c2.z;
            g = world.groundAt(nx, nz, gy.y, G0);
            state.y = g.y; state.grounded = true; state.vy = 0; state.groundSteps = 0;
            state.speed *= 0.5;
            fixed = true;
          }
        }
      }
      if (fixed) state.recovered++;
    }
    // below the surface we stand on (should not happen, but never leave the rider under the ground)
    const gNow = world.groundAt(nx, nz, state.high ? Math.max(state.base, state.y - P.hopClears) : state.y + P.stepUp, G2);
    if (state.y < gNow.y - 0.05 && gNow.y - state.y < P.stepUp + 0.05) {
      state.y = gNow.y; g = world.groundAt(nx, nz, state.y, G0);
      if (!state.grounded) { state.grounded = true; state.vy = 0; state.groundSteps = 0; }
      state.recovered++;
    }
    if (!world.insideSolid(nx, nz, state.y)) {
      const lf = state.lastFree || (state.lastFree = { x: 0, z: 0, y: 0 });
      lf.x = nx; lf.z = nz; lf.y = state.y;
    }
  }

  // ---------------------------------------------------------------- kerbs: exact physics, smoothed visuals
  if (wasGrounded && state.grounded) {
    const along = (nx - x0) * hx + (nz - z0) * hz;
    const jump = (state.y - y0) - state.slope * along;
    if (Math.abs(jump) > P.kerbMin) {
      state.yVisOffset = clamp(state.yVisOffset - jump, -P.stepUp - 0.1, P.stepUp + 0.1);
      if (jump > 0 && !pushing) state.speed *= 1 - Math.min(P.kerbLossMax, jump * P.kerbLoss);
    }
  }
  state.yVisOffset *= Math.exp(-dt / P.visualTau);
  if (Math.abs(state.yVisOffset) < 1e-5) state.yVisOffset = 0;

  state.x = nx; state.z = nz;
  if (state.grounded) {
    state.slope = state.high ? 0 : slopeAlong(world, nx, nz, state.y, Math.sin(state.heading), -Math.cos(state.heading));
    if (landed) { state.landings++; state.landV = Math.max(0, landed + state.speed * state.slope); }
    state.vy = clamp(state.speed * state.slope / Math.sqrt(1 + state.slope * state.slope), -P.maxFall, P.maxFall);
  }
  state.surface = g.kind; state.onDeck = !!g.onDeck; state.groundId = g.id ?? null;
  if (!state.grounded) state.pushing = false;

  // ---------------------------------------------------------------- water
  if (state.grounded && g.kind === 'water') {
    state.splashed = true; state.splashTimer = P.splashTime; state.splashes++; state.splashAt = state.time;
    state.pushing = false;
    event = 'splash';
  }

  // ---------------------------------------------------------------- visuals: lean / pitch / wheels
  const vv = state.speed;
  const latA = vv * state.yawRate;
  const leanT = state.grounded && !state.pushing ? clamp(Math.atan2(latA, P.g), -P.maxLean, P.maxLean) : state.grounded ? 0 : state.high ? 0.5 * state.lean : state.lean;
  state.leanV += (P.leanRate * P.leanRate * (leanT - state.lean) - 2 * P.leanRate * state.leanV) * dt;
  state.lean += state.leanV * dt;
  const noseT = state.high && !state.grounded ? P.airPitch * clamp(state.vy, 0, 4) : 0;
  const pitchT = state.grounded ? clamp(Math.atan(state.slope), -P.maxPitch, P.maxPitch) : state.high ? clamp(Math.atan(state.slope) + noseT, -P.maxPitch, P.maxPitch) : clamp(state.pitch, -P.maxPitch, P.maxPitch);
  state.pitch += (pitchT - state.pitch) * (1 - Math.exp(-P.pitchRate * dt));
  state.nose += (noseT - state.nose) * (1 - Math.exp(-P.pitchRate * dt));
  state.wheelAngle = wrap2Pi(state.wheelAngle + (vv / P.wheelRadius) * dt);
  if (state.pedalling) state.pedalPhase = wrap2Pi(state.pedalPhase + Math.max(vv * P.crankPerMetre, 4) * dt);
  else if (state.high && !state.grounded) { const d = Math.PI / 2 - state.pedalPhase; state.pedalPhase = wrap2Pi(state.pedalPhase + (d - Math.PI * Math.round(d / Math.PI)) * (1 - Math.exp(-P.levelRate * dt))); }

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

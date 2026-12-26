// Pure-pursuit route follower for the robot cyclist. Node-safe, deterministic.
// Produces the same input shape as the keyboard: { throttle −1..1, steer −1..1, brake, boost }.
//
//   const f = createFollower(route);          // route: densified points with .s (arc length), see graph.js
//   const input = f.update(bikeState, dt);    // also updates f.idx (progress), f.lateral, f.done
//
// Steering inverts the bike's kinematic model (bike-physics.js): yaw = v·tan(steer·δmax)/wheelbase,
// δmax = maxSteerLow / (1 + (v/steerSpeedRef)²). Pure pursuit: κ = 2·sin(α)/L → δ = atan(κ·wheelbase).
// Speed target: corner speed from the curvature ahead (lateral accel ≤ 3 m/s²) with braking distance.
// E-assist (boost) on climbs over 6 % (as a player holding Shift would).
import { PARAMS } from '../physics/bike-physics.js';

const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const headingTo = (dx, dz) => Math.atan2(dx, -dz);

export const FOLLOW = {
  vMax: 8.2,          // m/s cruise (≈30 km/h — pedal cap)
  vSteps: 3.0,        // m/s on steps
  vOffroad: 5.5,      // m/s on off-road links / square crossings
  latAccel: 3.0,      // m/s² corner speed
  brakeAccel: 3.5,    // m/s² planning deceleration
  lookBase: 2.2,      // m lookahead at standstill
  lookGain: 0.45,     // s (lookahead grows with speed)
  boostGrade: 0.06,   // e-assist on climbs > 6 %
  vTurn: 1.2,         // m/s where the route turns back on itself
  vEnd: 1.5,          // m/s at the end of a route
  turnOnSpot: 1.6,    // rad off the route from which it turns the bike round standing …
  turnedTo: 0.5,      // … until it is this close to it again
  cut: 0.2,           // m: on steps it cuts no corner by more than this (a rider steers round the corner of a landing) …
  lookLeast: 0.9,     // m … with at least this lookahead …
  vCorner: 1.5,       // m/s … and at walking pace …
  turnOnSteps: 0.8,   // rad … turning the bike by hand from here on
  window: 24,         // points searched ahead for the projection (2 m spacing → 48 m)
};

export function createFollower(route, opts = {}) {
  const P = { ...FOLLOW, ...opts };
  const n = route.length;
  const end = route[n - 1];
  const total = end.s ?? 0;
  const f = {
    route, idx: 0, seg: 0, t: 0, s: 0, lateral: 0, done: false,
    vTarget: 0, wantsMove: true, heading: 0, target: null,
    /** Re-project after a teleport / respawn (searches the whole route near hint index). */
    reproject(state, around = f.idx, span = 200) {
      const a = Math.max(0, around - span), b = Math.min(n - 2, around + span);
      let best = f.idx, bd = Infinity;
      for (let i = a; i <= b; i++) {
        const d = segDist(route[i], route[i + 1], state.x, state.z);
        if (d.d < bd) { bd = d.d; best = i; }
      }
      f.idx = best; project(state);
    },
    remaining() { return total - f.s; },
    update,
  };

  function segDist(a, b, x, z) {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1) : 0;
    return { d: Math.hypot(x - a.x - dx * t, z - a.z - dz * t), t };
  }

  function project(state) {
    if (n < 2) { f.done = true; return; }
    let best = f.idx, bd = Infinity, bt = 0;
    const hi = Math.min(n - 2, f.idx + P.window);
    for (let i = f.idx; i <= hi; i++) {
      const r = segDist(route[i], route[i + 1], state.x, state.z);
      // ties (route doubling back on itself, hairpins): prefer the later segment if it is close in arc length
      if (r.d < bd - 1e-9 || (r.d < bd + 0.1 && i > best && route[i].s - route[best + 1].s < 4)) { bd = Math.min(bd, r.d); best = i; bt = r.t; }
    }
    f.idx = best; f.t = bt; f.lateral = bd;
    const a = route[best], b = route[best + 1];
    f.s = a.s + (b.s - a.s) * bt;
    if (total - f.s < 1.5 || (best >= n - 2 && bt > 0.98)) f.done = true;
    // close to the end point (tiny ways, U-turns onto the way just ridden): don't orbit it
    else if (total - f.s < 5 && Math.hypot(end.x - state.x, end.z - state.z) < 2.2) f.done = true;
  }

  /** Point at arc length s along the route (clamped). */
  function at(s) {
    s = clamp(s, 0, total);
    let i = f.idx;
    while (i < n - 2 && route[i + 1].s < s) i++;
    const a = route[i], b = route[i + 1] || a;
    const L = b.s - a.s;
    const t = L > 1e-9 ? (s - a.s) / L : 0;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, i };
  }

  /** Lookahead on steps: so short that the straight line to its end leaves no point of the route further than `cut` aside. */
  function lookOnSteps(state, L) {
    for (; L > P.lookLeast; L -= 0.3) {
      const t = at(f.s + L);
      let ok = true;
      for (let i = f.idx + 1; ok && i <= t.i; i++) ok = segDist(state, t, route[i].x, route[i].z).d <= P.cut;
      if (ok) return L;
    }
    return P.lookLeast;
  }

  // curvature-limited speed, recomputed every ~0.1 s
  let speedT = 0, vCurve = P.vMax, turning = false;
  function curveSpeed(v) {
    const horizon = Math.min(60, 8 + (v * v) / (2 * P.brakeAccel) + 6);
    let vmin = P.vMax;
    let prevH = null, prevS = f.s;
    for (let d = 2; d <= horizon; d += 2) {
      const p0 = at(f.s + d - 2), p1 = at(f.s + d);
      if (Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.5) {
        // the end of the route, or a point where it turns back on itself (both samples on the same spot)
        if (f.s + d < total) vmin = Math.min(vmin, Math.sqrt(P.vTurn * P.vTurn + 2 * P.brakeAccel * Math.max(0, d - 2)));
        break;
      }
      const h = headingTo(p1.x - p0.x, p1.z - p0.z);
      if (prevH !== null) {
        const k = Math.abs(wrap(h - prevH)) / 2; // rad per metre
        const vc = k > 1e-4 ? Math.sqrt(P.latAccel / k) : P.vMax;
        const vAllowed = Math.sqrt(vc * vc + 2 * P.brakeAccel * Math.max(0, d - 2));
        if (vAllowed < vmin) vmin = vAllowed;
      }
      prevH = h; prevS = d;
      const pt = route[p1.i + 1] || route[p1.i];
      const cap = pt.way === -1 ? P.vOffroad : P.vMax;
      const capS = Math.sqrt(cap * cap + 2 * P.brakeAccel * Math.max(0, d - 2));
      if (capS < vmin) vmin = capS;
    }
    void prevS;
    // routes chain without a stop, but where the next one goes is not known yet: often straight back
    vmin = Math.min(vmin, Math.sqrt(P.vEnd * P.vEnd + 2 * P.brakeAccel * Math.max(0, total - f.s - 3.5)));
    return Math.max(1.5, vmin);
  }

  function update(state, dt = 1 / 120) {
    project(state);
    const v = Math.max(0, state.speed);
    const cur = route[Math.min(n - 1, f.idx + 1)];
    const far = P.lookBase + P.lookGain * v, onSteps = cur.way >= 0 && opts.isSteps?.(cur.way);
    const L = onSteps ? lookOnSteps(state, far) : far;
    const tgt = at(f.s + L);
    f.target = tgt;
    const dx = tgt.x - state.x, dz = tgt.z - state.z;
    const dist = Math.hypot(dx, dz);
    const alpha = dist > 0.05 ? wrap(headingTo(dx, dz) - state.heading) : 0;
    f.heading = alpha;

    // ---- steering (pure pursuit through the bike's steering model)
    const kappa = (2 * Math.sin(alpha)) / Math.max(1, dist);
    const dmax = PARAMS.maxSteerLow / (1 + (v / PARAMS.steerSpeedRef) ** 2);
    let steer;
    if (v < PARAMS.pivotSpeed + 0.4) steer = clamp(alpha * 2.5, -1, 1);                    // walking pace: pivot
    else steer = clamp(Math.atan(kappa * PARAMS.wheelbase) / dmax * 1.15, -1, 1);
    if (Math.abs(alpha) > 1.2) steer = alpha > 0 ? 1 : -1;

    // ---- speed
    speedT -= dt;
    if (speedT <= 0) { vCurve = curveSpeed(v); speedT = 0.1; }
    let vT = vCurve;
    if (L < far - 0.5) vT = Math.min(vT, P.vCorner);
    if (onSteps) vT = Math.min(vT, P.vSteps);
    // big heading error: slow right down so the bike can turn (U-turns at the start of a way)
    const ca = Math.abs(alpha);
    if (ca > 0.35) vT = Math.min(vT, Math.max(1.2, 6 * Math.cos(Math.min(ca, 1.5)) ** 2));
    if (f.lateral > 3) vT = Math.min(vT, 3);
    f.vTarget = vT;
    f.wantsMove = !f.done;

    const input = { throttle: 0, steer, brake: false, boost: false };
    if (f.done) { input.brake = v > 0.5; return input; }
    // turning round: stop and turn the bike on the spot, as a rider on a narrow path does. In an arc it swept 4 m to
    // the side, off the path and into whatever stands there.
    turning = ca > (turning ? P.turnedTo : onSteps ? P.turnOnSteps : P.turnOnSpot);
    if (turning) { input.brake = true; return input; }
    if (v < vT - 0.15) input.throttle = clamp((vT - v) * 1.5 + 0.35, 0, 1);
    else if (v > vT + Math.min(0.9, 0.3 * vT)) input.brake = true;
    // e-assist on climbs (bike slope along the heading, or the route grade ahead)
    input.boost = (state.slope ?? 0) > P.boostGrade && input.throttle > 0;
    return input;
  }

  return f;
}

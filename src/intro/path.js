// Flyover path planning — pure math, Node-safe (no three.js, no DOM). Owner: flyover agent.
//
// buildFlyoverPath({ heightfield, collision, crowns, places, landing, finalPose }) -> path
//   path.pose(t, out?)  -> { px, py, pz, lx, ly, lz }   camera position + look-at target at time t (s)
//   path.duration       total seconds
//   path.descentStart   time where the final descent begins (before it: >= MIN_CLEARANCE above ground,
//                       buildings and tree tops)
//   path.captions       [{ t, title, subtitle, ms, final? }]
//   path.world          obstacle model used by the planner: solidTop(x,z), top(x,z), crownAt(x,y,z,m)
//   path.keys           keyframes (debug)
//
// Positions and look targets are non-uniform Catmull-Rom splines (Barry–Goldman, knots = keyframe
// times → C1 in time, so speed is continuous across keyframes). A global time warp eases the start
// (camera accelerates from rest) and the end (camera settles exactly on the chase pose).
//
// Trees are crowns (crown base .. top, radius), not discs from the ground: the camera may pass UNDER a
// crown but never through one. The final approach (azimuth + elevation) is searched so that neither
// the camera path nor its line of sight to the rider crosses foliage, and it keeps off walls.
import { crownBase } from '../world/trees/format.js';

export const MIN_CLEARANCE = 40;   // m above terrain, buildings and tree tops until the descent
const PLAN_CLEARANCE = 48;         // what the planner aims for (margin for the spline between samples)
const RAMP_IN = 2.5;               // s of acceleration at the start
const RAMP_OUT = 3.0;              // s of deceleration at the end
const MAX_DURATION = 39.5;         // s, the whole flyover (compressed down to 75 % speed-up if needed)
const CRUISE = 150;                // m/s outbound (lake → Flon)
const SWOOP = 165;                 // m/s from the cathedral down to a far landing
const ORBIT_SPEED = 0.6;           // rad/s around the spire
const SETTLE = 3.4;                // s from the approach point A onto the chase pose
const TURN = 1.05;                 // rad/s: how fast the camera may swing round on the way down
const WALL_GAP = 2.0;              // m: horizontal distance the descending camera keeps from walls

const CORE = { xMin: -1240, xMax: 1240, zMin: -1490, zMax: 1490 }; // the bike can't leave this
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// ---------------------------------------------------------------- obstacles
/** Crowns from tree circle colliders, if the trees layer provides top / crownBase / crownR. */
export function crownsFromColliders(collision) {
  const out = [];
  for (const c of collision?.circles || []) {
    if (c.kind !== 'tree') continue;
    if (!finite(c.top) || !finite(c.crownBase) || !finite(c.crownR)) return null;
    out.push({ x: c.x, z: c.z, base: c.crownBase, top: c.top, r: c.crownR });
  }
  return out.length ? out : null;
}

/** Crowns from parsed trees.bin records ({x, z, height, radius, type}); ground from the heightfield. */
export function crownsFromTrees(trees, heightfield) {
  return trees.map((t) => {
    const y = heightfield ? heightfield.getHeight(t.x, t.z) : t.y || 0;
    return { x: t.x, z: t.z, base: y + crownBase(t), top: y + t.height, r: t.radius };
  });
}

/**
 * Obstacle model. Leaf cards stick out of the modelled crown, so crowns are inflated a little
 * (radius × 1.12 + 0.4 m, base − 0.6 m, top + 0.5 m).
 */
export function makeWorld(heightfield, collision, crowns) {
  const groundAt = (x, z) => { const y = heightfield ? heightfield.getHeight(x, z) : 372; return finite(y) ? y : 372; };
  // posts, dock terminals, lamps…: circle colliders other than tree trunks (those are modelled as crowns)
  const PC = 16, posts = new Map();
  for (const c of collision?.circles || []) {
    if (c.kind === 'tree' || !finite(c.x) || !finite(c.yMax) || c.yMax > 2000 || !(c.r < 6)) continue;
    const k = `${Math.floor(c.x / PC)},${Math.floor(c.z / PC)}`;
    if (!posts.has(k)) posts.set(k, []);
    posts.get(k).push(c);
  }
  function solidTop(x, z) {
    let y = groundAt(x, z);
    if (posts.size) {
      const ix = Math.floor(x / PC), iz = Math.floor(z / PC);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const c of posts.get(`${ix + a},${iz + b}`) || []) {
          const r = c.r + 0.5;
          if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) y = Math.max(y, c.yMax + 0.3);
        }
      }
    }
    if (collision?.insideSolid) {
      // insideSolid(x, z, yFeet) only returns polygons reaching above yFeet + 0.15: walk upwards.
      let feet = -Infinity;
      for (let n = 0; n < 12; n++) {
        const p = collision.insideSolid(x, z, feet);
        if (!p || !finite(p.yMax) || p.yMax > 2000) break;
        y = Math.max(y, p.yMax);
        feet = p.yMax;
      }
    }
    return y;
  }
  const TC = 16;
  const grid = new Map();
  let maxR = 0;
  for (const c0 of crowns || []) {
    if (!finite(c0.x) || !finite(c0.top) || !finite(c0.r)) continue;
    const c = { x: c0.x, z: c0.z, r: c0.r * 1.12 + 0.4, base: c0.base - 0.6, top: c0.top + 0.5 };
    maxR = Math.max(maxR, c.r);
    const k = `${Math.floor(c.x / TC)},${Math.floor(c.z / TC)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(c);
  }
  const span = Math.ceil((maxR + 3) / TC);
  function* near(x, z) {
    const ix = Math.floor(x / TC), iz = Math.floor(z / TC);
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) {
      const cell = grid.get(`${ix + a},${iz + b}`);
      if (cell) yield* cell;
    }
  }
  /** highest surface at (x, z) including tree tops (for the cruise clearance rule) */
  function top(x, z) {
    let y = solidTop(x, z);
    for (const c of near(x, z)) if ((c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r) y = Math.max(y, c.top);
    return y;
  }
  /** the crown containing (x, y, z) grown by margin m, or null — under a crown is fine */
  function crownAt(x, y, z, m = 0) {
    for (const c of near(x, z)) {
      const r = c.r + m;
      if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r && y > c.base - m && y < c.top + m) return c;
    }
    return null;
  }
  /** max solid top in a disc of radius r (wall clearance for a low camera) */
  function solidNear(x, z, r) {
    let y = solidTop(x, z);
    if (r > 0) for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      y = Math.max(y, solidTop(x + Math.cos(ang) * r, z + Math.sin(ang) * r));
    }
    return y;
  }
  /** line of sight a → b free of crowns (ignores the last `skipEnd` metres at b) */
  function sightClear(a, b, skipEnd = 2.5) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.ceil(L / 1.0);
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      if (L * (1 - s) < skipEnd) break;
      if (crownAt(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, 0)) return false;
    }
    return true;
  }
  return { groundAt, solidTop, top, crownAt, solidNear, sightClear, crownCount: [...grid.values()].reduce((s, v) => s + v.length, 0) };
}

/** Max of top() in a small disc (radius r) around (x, z) — the camera has a field of view. */
function obstacleNear(top, x, z, r = 12) {
  let y = top(x, z);
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    y = Math.max(y, top(x + Math.cos(ang) * r, z + Math.sin(ang) * r));
  }
  return y;
}

// ---------------------------------------------------------------- spline
function catmull(keys, field, t, out) {
  // keys sorted by t; field = 'p' or 'l'; out = [x,y,z]
  const n = keys.length;
  if (t <= keys[0].t) { const v = keys[0][field]; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; }
  if (t >= keys[n - 1].t) { const v = keys[n - 1][field]; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; }
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const k0 = i > 0 ? keys[i - 1] : { t: 2 * k1.t - k2.t, [field]: k1[field].map((v, c) => 2 * v - k2[field][c]) };
  const k3 = i + 2 < n ? keys[i + 2] : { t: 2 * k2.t - k1.t, [field]: k2[field].map((v, c) => 2 * v - k1[field][c]) };
  const t0 = k0.t, t1 = k1.t, t2 = k2.t, t3 = k3.t;
  for (let c = 0; c < 3; c++) {
    const p0 = k0[field][c], p1 = k1[field][c], p2 = k2[field][c], p3 = k3[field][c];
    const a1 = ((t1 - t) * p0 + (t - t0) * p1) / (t1 - t0);
    const a2 = ((t2 - t) * p1 + (t - t1) * p2) / (t2 - t1);
    const a3 = ((t3 - t) * p2 + (t - t2) * p3) / (t3 - t2);
    const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
    const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
    out[c] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
  }
  return out;
}

// Time warp: real time t in [0, D] -> spline time tau in [0, T], D = T + (RAMP_IN + RAMP_OUT) / 2.
// d tau / dt ramps 0 -> 1 (smoothstep) over the first RAMP_IN s and 1 -> 0 over the last RAMP_OUT s.
function rampInt(s) { return s * s * s - (s * s * s * s) / 2; } // ∫0^s smoothstep, s in [0,1]
function warp(t, D) {
  t = clamp(t, 0, D);
  let tau = 0;
  const a = Math.min(t, RAMP_IN);
  tau += RAMP_IN * rampInt(a / RAMP_IN);
  if (t > RAMP_IN) tau += Math.min(t, D - RAMP_OUT) - RAMP_IN;
  if (t > D - RAMP_OUT) {
    const s = (t - (D - RAMP_OUT)) / RAMP_OUT; // 0..1, derivative 1 - smoothstep(s)
    tau += RAMP_OUT * (s - rampInt(s));
  }
  return tau;
}
function unwarp(tau, D) {
  let lo = 0, hi = D;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (warp(m, D) < tau) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------- planning
/**
 * @param {object} o
 * @param o.heightfield  Heightfield (getHeight)
 * @param o.collision    CollisionWorld (insideSolid, circles) | null
 * @param o.crowns       [{x, z, base, top, r}] tree crowns (m a.s.l. / m); default: from tree colliders
 * @param o.places       CONFIG.places
 * @param o.landing      { x, z, heading, y?, label? }
 * @param o.finalPose    { px,py,pz, lx,ly,lz } the chase camera pose to end on (optional)
 */
export function buildFlyoverPath({ heightfield, collision, crowns, places = {}, landing, finalPose } = {}) {
  const world = makeWorld(heightfield, collision, crowns ?? crownsFromColliders(collision));
  const { top, solidNear, crownAt, sightClear } = world;
  const ground = world.groundAt;
  const P = (name, fx, fz) => {
    const p = places[name];
    return finite(p?.x) && finite(p?.z) ? [p.x, p.z] : [fx, fz];
  };
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // ---- landing / final pose (robust to odd spawns)
  let lx = finite(landing?.x) ? landing.x : -50, lz = finite(landing?.z) ? landing.z : -1085;
  lx = clamp(lx, CORE.xMin, CORE.xMax); lz = clamp(lz, CORE.zMin, CORE.zMax);
  const heading = finite(landing?.heading) ? landing.heading : 0;
  const fwd = [Math.sin(heading), -Math.cos(heading)];
  const by = finite(landing?.y) ? landing.y : ground(lx, lz);
  let F = finalPose;
  const fOk = F && ['px', 'py', 'pz', 'lx', 'ly', 'lz'].every((k) => finite(F[k]))
    && Math.hypot(F.px - lx, F.pz - lz) < 40 && Math.abs(F.py - by) < 40;
  if (!fOk) {
    F = { px: lx - fwd[0] * 7, py: by + 3, pz: lz - fwd[1] * 7, lx: lx + fwd[0] * 3, ly: by + 1.2, lz: lz + fwd[1] * 3 };
    F.py = Math.max(F.py, ground(F.px, F.pz) + 1.5);
  }
  const Fp = [F.px, F.py, F.pz];
  const rider = [lx, by + 1.0, lz]; // sight target (a crown right over the rider's head doesn't count, see skipEnd)
  // rider parked under a tree: nobody can see them from above, so only the last approach needs a clear view
  const riderCovered = !sightClear([lx, by + 60, lz], rider);

  // ---- landmarks
  const [ouX, ouZ] = P('ouchy', -500, 823);
  const [gaX, gaZ] = P('gare', -369, -314);
  const [euX, euZ] = P('europe', -300, -741);
  const [gpX, gpZ] = P('grandPont', -209, -714);
  const [caX, caZ] = P('cathedral', 61, -911);
  // the spire (crossing tower) sits ~50 m east of the west front; orbit around the middle of the nave
  const spX = caX + 25, spZ = caZ - 10;
  const spireTop = Math.max(ground(spX, spZ) + 60, obstacleNear(world.solidTop, spX, spZ, 30));
  const spireLook = [spX, spireTop - 25, spZ];
  const cathLook = [caX, ground(caX, caZ) + 30, caZ];
  const toLand = [lx - spX, lz - spZ];
  const farLanding = Math.hypot(toLand[0], toLand[1]) > 450;

  // ---- approach candidates: azimuth around "behind the bike" × (distance, height), cheapest first
  const backAz = Math.atan2(-fwd[1], -fwd[0]);
  const lineOk = (a, b, low = false) => {
    // straight line a → b: off walls, out of crowns, rider in sight (the last metres near the chase pose are the rig's)
    const L = dist3(a, b), n = Math.ceil(L / 1.5) + 1;
    for (let i = 1; i < n; i++) {
      const s = i / n, rem = L * (1 - s);
      const p = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
      const gap = rem > 6 ? WALL_GAP : WALL_GAP * rem / 6;
      if (p[1] < solidNear(p[0], p[2], gap) + (low ? 0.8 : Math.min(3, 0.5 + rem * 0.2))) return false;
      if (crownAt(p[0], p[1], p[2], low ? 0 : clamp((rem - 3) * 0.5, 0, 2.5))) return false;
      if (rem > 4 && i % 2 === 0 && !sightClear(p, rider)) return false;
    }
    return true;
  };
  const cands = [];
  for (const off of [0, 20, -20, 40, -40, 60, -60, 90, -90, 120, -120, 180]) {
    for (const [d, h] of [[70, 30], [60, 38], [50, 46], [40, 56], [30, 68], [20, 82], [12, 100]]) {
      const az = backAz + (off * Math.PI) / 180;
      const A = [F.px + Math.cos(az) * d, F.py + h, F.pz + Math.sin(az) * d];
      cands.push({ A, dir: [Math.cos(az), Math.sin(az)], cost: Math.abs(off) * 0.8 + h });
    }
  }
  // last resorts before the vertical drop: a low, level approach that slips in under the crowns
  // (w23: every 15 degrees and from nearer too: crowns hang as low as the laser saw them now, and the gaps between them are smaller)
  for (let k = 0; k < 24; k++) {
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15;
    for (const [d, h] of [[40, 5], [25, 3], [40, 0.2], [25, 0.2], [18, 1.5], [18, 0.2]]) {
      const az = backAz + (off * Math.PI) / 180;
      const A = [F.px + Math.cos(az) * d, F.py + h, F.pz + Math.sin(az) * d];
      for (const run of [30, 18, 45]) cands.push({ A, dir: [Math.cos(az), Math.sin(az)], cost: 500 + Math.abs(off) + h + Math.abs(run - 30), low: true, run });
    }
  }
  cands.sort((p, q) => p.cost - q.cost);
  cands.push({ A: [F.px, F.py + 130, F.pz], dir: [-fwd[0], -fwd[1]], cost: 1e9, last: true });

  let plan = null, tries = 0, fallback = null, calm = null;     // calm: the clean approach that turns the least, if all turn faster than TURN
  const planLog = [];
  for (const c of cands) {
    if (!c.last) {
      if (c.low ? c.A[1] < solidNear(c.A[0], c.A[2], WALL_GAP) + 1.0 || crownAt(c.A[0], c.A[1], c.A[2], 1)
        : c.A[1] < obstacleNear(top, c.A[0], c.A[2], 6) + 12) continue;
      if (!sightClear(c.A, rider) || !lineOk(c.A, Fp, c.low)) continue;
    }
    const p = assemble(c);
    tries++;
    if (!fallback) fallback = p;
    const turn = c.last ? 0 : p.verify();          // false: into a wall or a crown
    if (c.last && calm) break;
    if (c.last || (turn !== false && turn < TURN)) { plan = p; break; }
    if (turn !== false && !(calm?.turn <= turn)) calm = { turn, p };
    if (tries >= 160) break;
  }
  plan = plan || calm?.p || fallback;

  function assemble({ A, dir: aDir, low = false, run = 30 }) {     // run: how far before A the camera comes down
    // keyframes get times from distances and speeds (then the whole timeline is fitted into MAX_DURATION)
    const keys = [];
    let t = 0;
    const key = (p, l, speed, minDt = 0) => {
      if (keys.length) t += Math.max(minDt, dist3(p, keys[keys.length - 1].p) / speed);
      keys.push({ t, p: p.slice(), l: l.slice() });
      return t;
    };
    const tags = {};

    // 1. high over the lake, south of Ouchy, looking north up the hill to the cathedral
    key([ouX - 110, 740, ouZ + 680], cathLook, CRUISE);
    key([ouX - 60, 560, ouZ + 330], [ouX + 40, 420, ouZ - 150], CRUISE);
    // 2. over the château d'Ouchy and the harbour
    tags.ouchy = key([ouX + 10, 480, ouZ - 60], [ouX + 120, 450, ouZ - 520], CRUISE);
    // 3. up Avenue d'Ouchy
    tags.avenue = key([ouX + 170, 520, ouZ - 560], [gaX + 80, 470, gaZ], CRUISE);
    // 4. over the Gare, then the Flon and the Grand-Pont
    tags.gare = key([gaX + 60, 570, gaZ - 40], [euX, 480, euZ], CRUISE);
    tags.flon = key([gpX - 70, 590, gpZ + 140], [caX, ground(caX, caZ) + 20, caZ], CRUISE);

    // 5. orbit the cathedral spire (about half a turn)
    const R = 165;
    const orbitY0 = Math.max(spireTop + PLAN_CLEARANCE + 5, 640);
    const ang = (x, z) => Math.atan2(z - spZ, x - spX);
    const a0 = ang(gpX + 20, gpZ + 60); // enter on the Grand-Pont side
    // far landing: leave the orbit on the far side, cathedral in front, the landing (lake, Alps) beyond it.
    // near landing: leave lined up behind the approach point.
    const exitAngle = farLanding ? ang(spX - toLand[0], spZ - toLand[1]) : ang(A[0] + aDir[0] * 120, A[2] + aDir[1] * 120);
    const TAU = Math.PI * 2;
    const norm = (a) => ((a % TAU) + TAU) % TAU;
    const ccw = norm(exitAngle - a0), cw = norm(a0 - exitAngle);
    const cand = [[ccw, 1], [ccw + TAU, 1], [cw, -1], [cw + TAU, -1]].filter(([sw]) => sw >= 1.9 && sw <= 4.4);
    cand.sort((p, q) => Math.abs(p[0] - Math.PI) - Math.abs(q[0] - Math.PI));
    const [sweep, dir] = cand[0] || [Math.PI, 1];
    const nOrbit = Math.max(4, Math.ceil(sweep / (Math.PI / 4)));
    for (let i = 0; i <= nOrbit; i++) {
      const s = i / nOrbit;
      const a = a0 + dir * sweep * s;
      const p = [spX + Math.cos(a) * R, orbitY0 - 20 * s, spZ + Math.sin(a) * R];
      if (i === 0) tags.orbit = key(p, spireLook, CRUISE);
      else { t += (sweep / nOrbit) / ORBIT_SPEED; keys.push({ t, p, l: spireLook.slice() }); }
    }
    const E = keys[keys.length - 1].p;

    // 6. swoop towards a far landing: down the slope over the roofs (via St-François / the Gare when on the way)
    let descentKey = keys.length - 1;
    if (dist3(E, A) > 320) {
      const Pp = [A[0] + aDir[0] * 140, 0, A[2] + aDir[1] * 140];
      Pp[1] = Math.max(A[1] + 25, obstacleNear(top, Pp[0], Pp[2], 20) + PLAN_CLEARANCE + 4);
      const ex = Pp[0] - E[0], ez = Pp[2] - E[2], el = Math.hypot(ex, ez) || 1;
      const via = [];
      for (const name of ['stFrancois', 'gare', 'olympic']) {
        const pl = places[name];
        if (!finite(pl?.x)) continue;
        const rx = pl.x - E[0], rz = pl.z - E[2];
        const s = (rx * ex + rz * ez) / (el * el), perp = Math.abs(rx * ez - rz * ex) / el;
        if (s > 0.15 && s < 0.85 && perp < 320) via.push({ s, x: pl.x, z: pl.z });
      }
      via.sort((a, b) => a.s - b.s);
      // split long legs so the altitude profile follows the slope
      const pts = [];
      let prev = { s: 0, x: E[0], z: E[2] };
      for (const v of [...via, { s: 1, x: Pp[0], z: Pp[2], last: true }]) {
        const n = Math.max(1, Math.ceil(Math.hypot(v.x - prev.x, v.z - prev.z) / 420));
        for (let i = 1; i <= n; i++) {
          const f = i / n;
          pts.push({ s: prev.s + (v.s - prev.s) * f, x: prev.x + (v.x - prev.x) * f, z: prev.z + (v.z - prev.z) * f, last: v.last && i === n });
        }
        prev = v;
      }
      const ux = (lx - E[0]) / el, uz = (lz - E[2]) / el;
      const lookFar = [lx + ux * 700, by + 10, lz + uz * 700];
      // the look glides from the spire down the slope to the lake: first key looks just past the cathedral
      const lookMid = [spX + ux * 450, ground(spX + ux * 450, spZ + uz * 450) + 20, spZ + uz * 450];
      let first = true;
      for (const q of pts) {
        if (q.last) break;
        const y = Math.max(E[1] + (Pp[1] - E[1]) * q.s, obstacleNear(top, q.x, q.z, 20) + PLAN_CLEARANCE + 6);
        key([q.x, y, q.z], first ? lookMid : lookFar, SWOOP);
        first = false;
      }
      descentKey = keys.length - 1;
      key(Pp, [lx + fwd[0] * 40, by + 4, lz + fwd[1] * 40], SWOOP, low ? 4.0 : 2.0);   // (low: time to turn from the lake to the rider)
    }
    const descentStart = keys[descentKey].t;

    // 7. swoop down to A (looking past the rider along the heading) and settle on the chase pose
    if (low) {
      // level run-in under the crowns: come down outside them, then slide in at rider height
      const B = [A[0] + aDir[0] * run, 0, A[2] + aDir[1] * run];
      B[1] = Math.max(A[1] + 4, solidNear(B[0], B[2], WALL_GAP) + 2);
      key(B, [lx, by + 1, lz], 40, 2.4);
    }
    key(A, [lx + fwd[0] * 30, by + 3, lz + fwd[1] * 30], low ? 25 : 50, 2.6);
    const tLastFree = t;
    const kA = keys.length - 1;
    t = tLastFree + SETTLE;
    keys.push({ t, p: Fp.slice(), l: [F.lx, F.ly, F.lz] });

    // ---- fit into MAX_DURATION: compress everything but the final settle (never faster than 1/0.75)
    const fixedEnd = SETTLE + (RAMP_IN + RAMP_OUT) / 2;
    const k = Math.max(0.75, Math.min(1, (MAX_DURATION - fixedEnd) / tLastFree));
    for (let i = 0; i < keys.length - 1; i++) keys[i].t *= k;
    keys[keys.length - 1].t = tLastFree * k + SETTLE;
    for (const n in tags) tags[n] *= k;
    const T = keys[keys.length - 1].t;
    const tDescent = descentStart * k;
    const nCruise = descentKey + 1; // keys [0, descentKey] obey the clearance rule

    // ---- clearance repair: raise keyframes until the sampled cruise path stays >= PLAN_CLEARANCE up
    const tmp = [0, 0, 0];
    for (let iter = 0; iter < 12; iter++) {
      let worst = 0, worstT = -1;
      for (let s = 0; s <= tDescent; s += 0.1) {
        catmull(keys, 'p', s, tmp);
        const deficit = obstacleNear(top, tmp[0], tmp[2]) + PLAN_CLEARANCE - tmp[1];
        if (deficit > worst) { worst = deficit; worstT = s; }
      }
      if (worst <= 0) break;
      for (let i = 0; i < nCruise; i++) {
        const w = Math.max(0, 1 - Math.abs(keys[i].t - worstT) / 5);
        keys[i].p[1] += (worst + 3) * w;
      }
    }

    const D = T + (RAMP_IN + RAMP_OUT) / 2;
    const tA = unwarp(keys[kA].t, D);
    const pos = [0, 0, 0], look = [0, 0, 0];
    const pose = (time, out = {}) => {
      const tau = warp(time, D);
      catmull(keys, 'p', tau, pos);
      catmull(keys, 'l', tau, look);
      out.px = pos[0]; out.py = pos[1]; out.pz = pos[2];
      out.lx = look[0]; out.ly = look[1]; out.lz = look[2];
      return out;
    };
    /** the descent as flown (spline, not straight lines): off walls, out of crowns, rider in sight at the end */
    const verify = () => {
      const t0 = unwarp(tDescent, D), q = {};
      const tSight = riderCovered ? tA : D - 8;
      const fail = (why, tt, p) => { planLog.push(`${low ? 'low' : 'high'} A=${A.map((v) => v.toFixed(0))} ${why} t=${tt.toFixed(2)} p=${p.map((v) => v.toFixed(1))}`); return false; };
      let was = null, turn = 0;
      for (let tt = t0; tt <= D; tt += 0.05) {
        pose(tt, q);
        const l = [q.lx - q.px, q.ly - q.py, q.lz - q.pz], n = Math.hypot(...l) || 1, is = l.map((v) => v / n);
        if (was) turn = Math.max(turn, Math.acos(Math.min(1, is[0] * was[0] + is[1] * was[1] + is[2] * was[2])) / 0.05);
        was = is;
        const p = [q.px, q.py, q.pz];
        const rem = dist3(p, Fp);
        if (rem < 0.05) break;
        const gap = rem > 6 ? WALL_GAP : WALL_GAP * rem / 6;
        if (p[1] < solidNear(p[0], p[2], gap) + (low && rem < 45 ? 0.6 : Math.min(2, 0.4 + rem * 0.2))) return fail('solid', tt, p);
        if (crownAt(p[0], p[1], p[2], low ? 0 : clamp((rem - 3) * 0.5, 0, 2.5))) return fail('crown', tt, p);
        if (tt > tSight && rem > 4 && !sightClear(p, rider)) return fail('sight', tt, p);
      }
      return turn;                                 // rad/s: how fast the camera swings round
    };
    return { keys, tags, tDescent, D, pose, verify, A, tA };
  }

  const { keys, tags, tDescent, D, pose, A, tA } = plan;
  const toReal = (tau) => unwarp(tau, D);

  // landing caption: 'Ouchy' by the lake, else the dock / place name
  const nearOuchy = Math.hypot(lx - ouX, lz - ouZ) < 500;
  const landTitle = nearOuchy ? 'Ouchy' : (landing?.label && landing.label !== 'custom' ? landing.label : 'Lausanne');
  const captions = [ // say: a text in lang/*.js; subtitle: the same in every language
    { t: 0.6, title: 'Lausanne Ride', subtitle: 'Ça monte', ms: 4500 },
    { t: toReal(tags.ouchy - 1.2), title: 'Ouchy', say: 'fly.ouchy', ms: 3200 },
    { t: toReal(tags.avenue + 0.3), title: "Avenue d'Ouchy", say: 'fly.avenue', ms: 2800 },
    { t: toReal(tags.flon - 1.2), title: 'Le Flon', subtitle: 'Grand-Pont', ms: 3000 },
    { t: toReal(tags.orbit + 0.3), title: 'Cathédrale', subtitle: 'Notre-Dame de Lausanne · 1275', ms: 4000 },
    { t: Math.max(toReal(tDescent), D - 4), title: landTitle, say: 'fly.land', ms: 4500, final: true },
  ];

  return {
    keys, captions, world,
    duration: D,
    descentStart: toReal(tDescent),
    landing: { x: lx, z: lz, y: by, heading },
    rider, riderCovered,
    approachTime: tA,
    finalPose: { ...F },
    approach: A,
    planTries: tries,
    planLog,
    pose,
    obstacleTop: top,
    clearanceAt(time) {
      const p = pose(time);
      return p.py - top(p.px, p.pz);
    },
  };
}

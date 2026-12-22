// Flyover path planning — pure math, Node-safe (no three.js, no DOM). Owner: flyover agent.
//
// buildFlyoverPath({ heightfield, collision, places, landing, finalPose }) -> path
//   path.pose(t, out?)  -> { px, py, pz, lx, ly, lz }   camera position + look-at target at time t (s)
//   path.duration       total seconds
//   path.descentStart   time where the final descent begins (before it: >= MIN_CLEARANCE above ground/buildings)
//   path.captions       [{ t, title, subtitle, ms }]
//   path.keys           keyframes (debug)
//
// Positions and look targets are non-uniform Catmull-Rom splines (Barry–Goldman, knots = keyframe
// times → C1 in time, so speed is continuous across keyframes). A global time warp eases the start
// (camera accelerates from rest) and the end (camera settles exactly on the chase pose).

export const MIN_CLEARANCE = 40;   // m above terrain and building tops until the descent
const PLAN_CLEARANCE = 48;         // what the planner aims for (margin for the spline between samples)
const RAMP_IN = 2.5;               // s of acceleration at the start
const RAMP_OUT = 3.0;              // s of deceleration at the end
const MAX_DURATION = 39.5;         // s, the whole flyover (compressed down to 75 % speed-up if needed)
const CRUISE = 150;                // m/s outbound (lake → Flon)
const SWOOP = 165;                 // m/s from the cathedral down to a far landing
const ORBIT_SPEED = 0.6;           // rad/s around the spire
const TREE_TOP = 17;               // m above the trunk base: plane-tree canopies (~12–15 m) + margin
const TREE_R = 6;                  // m canopy radius

const CORE = { xMin: -1240, xMax: 1240, zMin: -1490, zMax: 1490 }; // the bike can't leave this
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** Highest solid surface at (x, z): terrain or the top of any building/collider polygon there. */
export function makeObstacleTop(heightfield, collision) {
  // tree canopies: collision only knows trunks, so add a canopy disc per tree collider
  const trees = new Map();
  const TC = 16;
  for (const c of collision?.circles || []) {
    if (c.kind !== 'tree' || !finite(c.x) || !finite(c.yMin)) continue;
    const ix = Math.floor(c.x / TC), iz = Math.floor(c.z / TC);
    const k = `${ix},${iz}`;
    if (!trees.has(k)) trees.set(k, []);
    trees.get(k).push(c);
  }
  return function obstacleTop(x, z) {
    let y = heightfield ? heightfield.getHeight(x, z) : 372;
    if (!finite(y)) y = 372;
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
    if (trees.size) {
      const ix = Math.floor(x / TC), iz = Math.floor(z / TC);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const c of trees.get(`${ix + a},${iz + b}`) || []) {
          if ((c.x - x) ** 2 + (c.z - z) ** 2 < TREE_R * TREE_R) y = Math.max(y, c.yMin + 0.5 + TREE_TOP);
        }
      }
    }
    return y;
  };
}

/** Max obstacle top in a small disc (radius r) around (x, z) — the camera has a field of view. */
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
  // monotone: bisection
  let lo = 0, hi = D;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (warp(m, D) < tau) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------- planning
/**
 * @param {object} o
 * @param o.heightfield  Heightfield (getHeight)
 * @param o.collision    CollisionWorld (insideSolid) | null
 * @param o.places       CONFIG.places
 * @param o.landing      { x, z, heading, y?, label? }
 * @param o.finalPose    { px,py,pz, lx,ly,lz } the chase camera pose to end on (optional)
 */
export function buildFlyoverPath({ heightfield, collision, places = {}, landing, finalPose } = {}) {
  const top = makeObstacleTop(heightfield, collision);
  const ground = (x, z) => { const y = heightfield ? heightfield.getHeight(x, z) : 372; return finite(y) ? y : 372; };
  const P = (name, fx, fz) => {
    const p = places[name];
    return finite(p?.x) && finite(p?.z) ? [p.x, p.z] : [fx, fz];
  };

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

  // ---- landmarks
  const [ouX, ouZ] = P('ouchy', -500, 823);
  const [gaX, gaZ] = P('gare', -369, -314);
  const [euX, euZ] = P('europe', -300, -741);
  const [gpX, gpZ] = P('grandPont', -209, -714);
  const [caX, caZ] = P('cathedral', 61, -911);
  // the spire (crossing tower) sits ~50 m east of the west front; orbit around the middle of the nave
  const spX = caX + 25, spZ = caZ - 10;
  const spireTop = Math.max(ground(spX, spZ) + 60, obstacleNear(top, spX, spZ, 30));
  const spireLook = [spX, spireTop - 25, spZ];
  const cathLook = [caX, ground(caX, caZ) + 30, caZ];

  // keyframes get times from distances and speeds (then the whole timeline is fitted into MAX_DURATION)
  const keys = [];
  let t = 0;
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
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

  // ---- the landing: approach point A behind the bike with a clear line down to the final pose
  const back = [-fwd[0], -fwd[1]];
  const clearLine = (a, b, margin) => {
    const n = Math.ceil(dist3(a, b) / 3) + 1;
    for (let i = 1; i < n; i++) {
      const s = i / n;
      const x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s, z = a[2] + (b[2] - a[2]) * s;
      const need = margin * Math.min(1, (1 - s) * 4); // the margin fades out near the chase pose
      if (y < obstacleNear(top, x, z, 3) + need) return false;
    }
    return true;
  };
  const Fp = [F.px, F.py, F.pz];
  let A = null;
  for (const [d, h] of [[70, 30], [60, 38], [50, 46], [40, 56], [30, 68], [20, 82], [12, 100], [6, 120]]) {
    const c = [F.px + back[0] * d, F.py + h, F.pz + back[1] * d];
    if (c[1] >= obstacleNear(top, c[0], c[2], 6) + 12 && clearLine(c, Fp, 5)) { A = c; break; }
  }
  if (!A) A = [F.px, F.py + 130, F.pz];

  // 5. orbit the cathedral spire (about half a turn)
  const R = 165;
  const orbitY0 = Math.max(spireTop + PLAN_CLEARANCE + 5, 640);
  const ang = (x, z) => Math.atan2(z - spZ, x - spX);
  const a0 = ang(gpX + 20, gpZ + 60); // enter on the Grand-Pont side
  const toLand = [lx - spX, lz - spZ];
  const farLanding = Math.hypot(toLand[0], toLand[1]) > 450;
  // far landing: leave the orbit on the far side, cathedral in front, the landing (lake, Alps) beyond it.
  // near landing: leave lined up behind the approach point.
  const exitAngle = farLanding ? ang(spX - toLand[0], spZ - toLand[1]) : ang(A[0] + back[0] * 120, A[2] + back[1] * 120);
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
    else { const t0 = t; key(p, spireLook, 1e9); t = t0 + (sweep / nOrbit) / ORBIT_SPEED; keys[keys.length - 1].t = t; }
  }
  const E = keys[keys.length - 1].p;

  // 6. swoop towards a far landing: down the slope over the roofs (via St-François / the Gare when on the way)
  let descentKey = keys.length - 1;
  if (dist3(E, A) > 320) {
    const Pp = [A[0] + back[0] * 140, 0, A[2] + back[1] * 140];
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
    const lookFar = [lx + (lx - E[0]) / el * 700, by + 10, lz + (lz - E[2]) / el * 700];
    // the look glides from the spire down the slope to the lake: first key looks just past the cathedral
    const ux = (lx - E[0]) / el, uz = (lz - E[2]) / el;
    const lookMid = [spX + ux * 450, ground(spX + ux * 450, spZ + uz * 450) + 20, spZ + uz * 450];
    let first = true;
    for (const q of pts) {
      if (q.last) break;
      const y = Math.max(E[1] + (Pp[1] - E[1]) * q.s, obstacleNear(top, q.x, q.z, 20) + PLAN_CLEARANCE + 6);
      key([q.x, y, q.z], first ? lookMid : lookFar, SWOOP);
      first = false;
    }
    descentKey = keys.length - 1;
    key(Pp, [lx + fwd[0] * 40, by + 4, lz + fwd[1] * 40], SWOOP, 2.0);
  }
  const descentStart = keys[descentKey].t;

  // 7. swoop down behind the bike and settle on the chase pose
  key(A, [lx + fwd[0] * 30, by + 3, lz + fwd[1] * 30], 50, 2.6);
  const tLastFree = t;
  key(Fp, [F.lx, F.ly, F.lz], 1, 3.2);
  t = tLastFree + 3.2; keys[keys.length - 1].t = t;

  // ---- fit into MAX_DURATION: compress everything but the final settle (never faster than 1/0.75)
  const fixedEnd = 3.2 + (RAMP_IN + RAMP_OUT) / 2;
  const k = Math.max(0.75, Math.min(1, (MAX_DURATION - fixedEnd) / tLastFree));
  for (let i = 0; i < keys.length - 1; i++) keys[i].t *= k;
  keys[keys.length - 1].t = tLastFree * k + 3.2;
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
  const toReal = (tau) => unwarp(tau, D);

  // landing caption: 'Ouchy' by the lake, else the dock / place name
  const nearOuchy = Math.hypot(lx - ouX, lz - ouZ) < 500;
  const landTitle = nearOuchy ? 'Ouchy' : (landing?.label && landing.label !== 'custom' ? landing.label : 'Lausanne');
  const captions = [
    { t: 0.6, title: 'Ça monte', subtitle: 'Lausanne à vélo', ms: 4500 },
    { t: toReal(tags.ouchy - 1.2), title: 'Ouchy', subtitle: 'Château & harbour', ms: 3200 },
    { t: toReal(tags.avenue + 0.3), title: "Avenue d'Ouchy", subtitle: '+130 m up to the station', ms: 2800 },
    { t: toReal(tags.flon - 1.2), title: 'Le Flon', subtitle: 'Grand-Pont', ms: 3000 },
    { t: toReal(tags.orbit + 0.3), title: 'Cathédrale', subtitle: 'Notre-Dame de Lausanne · 1275', ms: 4000 },
    { t: Math.max(toReal(tDescent), D - 4), title: landTitle, subtitle: '↑ / W to pedal', ms: 4500, final: true },
  ];

  const pos = [0, 0, 0], look = [0, 0, 0];
  return {
    keys, captions,
    duration: D,
    descentStart: toReal(tDescent),
    landing: { x: lx, z: lz, y: by, heading },
    finalPose: { ...F },
    approach: A,
    pose(time, out = {}) {
      const tau = warp(time, D);
      catmull(keys, 'p', tau, pos);
      catmull(keys, 'l', tau, look);
      out.px = pos[0]; out.py = pos[1]; out.pz = pos[2];
      out.lx = look[0]; out.ly = look[1]; out.lz = look[2];
      return out;
    },
    obstacleTop: top,
    clearanceAt(time) {
      const p = this.pose(time);
      return p.py - top(p.px, p.pz);
    },
  };
}

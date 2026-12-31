// Camera rig (wave 2). Owner: bike-model agent.
//   createCameraRig(ctx) -> { update(dt, state), carry(dt, state, from), setMode(m), cycle(), snap(state), arrive(), mode, dispose() }
// `state` = player renderState (interpolated x, y, z, heading + physics fields).
//
// Modes (KeyC cycles; ignored while typing, with modifiers, or unless ctx.state === 'ride'):
//   'first'     rider's eyes (model.getEye(), this camera sees no head: model.setFirstPerson) on the road and the town; looking ahead, the
//               camera stands a little behind and below them, which keeps the bar + hands at the lower edge (AHEAD). The bike
//               leans under the rider; the horizon stays almost level (LEVEL), and the camera behind the middle of the bar.
//   'chase'     smooth follow; distance + FOV widen with speed; looks ahead into turns; pulled in front
//               of walls/buildings (collision.raycast from the bike toward the camera), kept above the
//               ground and above terrain between bike and camera. A bus on its way counts as a wall, a car as something low.
//   'cinematic' slow orbit/drift around the rider with the same collision handling.
// Holding the mouse button on the picture and dragging looks around in all three (look.js); riding on, the view drifts back.
// Mode changes blend position/orientation/FOV over ~0.8 s and pass the rider's shoulder. snap(state) jumps instantly.
// The first mode is ctx.view.mode (view.js), and C tells it. arrive(): the opening flight lands behind the rider all the same; the
// view goes on into their eyes a moment later (ENTER), or as soon as they ride.

import { createKick } from './kick.js';
import { createLook } from './look.js';
import { t as words } from '../lang/index.js';

export const MODES = ['first', 'chase', 'cinematic'];
const LABEL = { chase: 'cam.chase', first: 'cam.first', cinematic: 'cam.cinematic' };
// Thin / low occluders: no pull-in along the ray (trunks, lamp posts, benches, 1 m railings). The camera
// is still pushed out of them if it ends up inside one (pushOut).
const SOFT_KINDS = new Set(['tree', 'prop', 'railing', 'car']);
const CAM_RADIUS = 0.45; // sphere-cast / push-out radius of the camera
const LATERAL = [0, -0.35, 0.35];
const CHANGE = 0.8;                    // s from one mode to the next
const ENTER = { wait: 3.4, time: 2.2 }; // s behind the rider after the flight, s from there into their eyes: "You must be Sam"
const SHOULDER = { side: 0.95, back: 0.55, up: 0.2 }; // m from the eyes: the way in and out goes round here, not through the backpack

const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const ease = (t) => t * t * (3 - 2 * t);

export function createCameraRig(ctx) {
  const { THREE, camera, collision, heightfield } = ctx;
  const UP = new THREE.Vector3(0, 1, 0);
  const G = {};
  const m4 = new THREE.Matrix4();
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmp = new THREE.Vector3();
  const baseFov = camera.fov || 60;

  const pose = () => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: baseFov });
  const out = pose();                    // what the camera shows
  const from = pose();                   // frozen pose at the start of a transition (blended toward the live one)
  let mode = ctx.view?.mode ?? 'chase';  // view.js: how they like to ride
  let blend = 1, takes = CHANGE;         // 0 → 1 during a transition; how long it takes (s)
  let entering = NaN;                    // s until the view goes from behind the rider into their eyes, NaN: it does not
  let initialized = false;
  const look = createLook(), kick = createKick();

  const TU = {};
  const tunnels = () => !!collision?.tunnels?.length;
  // w19: a subway for people on foot is so low that a point a little over the camera is over its ceiling already:
  // it is asked along the floor from the rider to it too, else the ground above would count and lift the camera out
  const FOOT = { x: 0, y: NaN, z: 0 }; // the rider's feet
  function inTunnel(x, z, y) {
    if (!tunnels()) return false;
    if (collision.tunnelAt(x, z, y, TU)) return true;
    if (!collision.subways || !Number.isFinite(FOOT.y)) return false;
    const dx = x - FOOT.x, dz = z - FOOT.z, n = Math.min(24, Math.ceil(Math.hypot(dx, dz) / 0.6));
    let f = FOOT.y, inside = collision.tunnelAt(FOOT.x, FOOT.z, f + 0.5, TU);
    for (let i = 1; i <= n; i++) { f = floorOn(FOOT.x + dx * i / n, FOOT.z + dz * i / n, f); inside = TU.in; }
    return inside;
  }
  // the floor at (x, z) for somebody who comes from the height f; TU.in: it is a tunnel's
  function floorOn(x, z, f) {
    TU.in = collision.tunnelAt(x, z, f + 0.5, TU);
    if (TU.in) return TU.floor;
    const g = collision.groundAt(x, z, f + 0.5, G);
    return g && Number.isFinite(g.y) ? g.y : f;
  }
  // How far from the rider along (bx, bz) the camera may stand without the edge of a subway's ceiling between
  // them (Infinity: no edge in the way). On stairs to a subway it waits at the mouth until the rider is well in or out.
  function mouthClear(bx, bz, L, up) {
    if (!collision?.subways) return Infinity;
    let f = FOOT.y, was = collision.tunnelAt(FOOT.x, FOOT.z, f + 0.5, TU), ceil = TU.ceil, edge = 0, cut = 0;
    for (let d = 0.3; d <= L + 0.01; d += 0.3) {
      f = floorOn(FOOT.x + bx * d, FOOT.z + bz * d, f);
      if (TU.in) ceil = TU.ceil;
      if (TU.in !== was) { edge = d; cut = ceil; was = TU.in; }
      if (!edge) continue;
      const cy = was ? Math.min(ceil - 0.3, FOOT.y + up) : Math.max(FOOT.y + up, f + 0.8), ey = FOOT.y + 1.25;
      if (ey + (cy - ey) * edge / d > cut - 0.1) return edge - 0.5;
    }
    return Infinity;
  }
  function groundY(x, z, y) {
    // w13: inside a road tunnel the hill the heightfield still models is overhead; the floor is the ground
    if (inTunnel(x, z, y)) return TU.floor;
    let t = heightfield ? heightfield.getHeight(x, z) : 0;
    if (!Number.isFinite(t)) t = y - 2;
    if (collision) {
      const g = collision.groundAt(x, z, y, G);
      if (g && Number.isFinite(g.y) && g.y <= y + 0.01) t = Math.max(t, g.y);
    }
    return t;
  }

  function rayBlock(x, z, dx, dz, max, yFeet) {
    let start = 0;
    for (let i = 0; i < 6 && start < max; i++) {
      const hit = collision.raycast(x + dx * start, z + dz * start, dx, dz, max - start, yFeet);
      if (!hit) return Infinity;
      if (!SOFT_KINDS.has(hit.kind)) return start + hit.dist;
      start += hit.dist + 0.3;
    }
    return Infinity;
  }
  // Sphere cast (3 parallel rays × 2 height bands) from (x,z) toward (dx,dz): distance at which a solid
  // obstacle blocks the camera, Infinity if none. Bands: (yFeet−0.55 … +1.1) and (+1.05 … +2.7) — i.e.
  // ≈0.05 … 3.3 m above the rider's feet when called with yFeet = feet + 0.6, the camera's whole range.
  function blockedAt(x, z, dx, dz, max, yFeet) {
    if (!collision) return Infinity;
    let best = Infinity;
    const px = -dz, pz = dx, traffic = collision.moving?.length > 0; // lateral
    for (const yf of [yFeet - 0.7, yFeet + 0.9]) {
      for (const o of LATERAL) best = Math.min(best, rayBlock(x + px * o, z + pz * o, dx, dz, max, yf), traffic ? collision.raycastMoving(x + px * o, z + pz * o, dx, dz, max, yf, SOFT_KINDS) : Infinity);
    }
    return best;
  }
  // push the camera position out of any collider it overlaps (kiosks, wall slabs beside it, posts)
  const C0 = {};
  function pushOut(p, radius = CAM_RADIUS) {
    if (!collision?.collide) return;
    for (let i = 0; i < 3; i++) {
      let c = collision.collide(p.x, p.z, radius, p.y - 1.0, C0);
      if (!c?.hit && collision.moving?.length) c = collision.collideMoving(p.x, p.z, radius, p.y - 1.0, C0);
      if (!c || !c.hit || !Number.isFinite(c.x + c.z)) return;
      p.x = c.x; p.z = c.z;
    }
  }
  // Smoothed push-out: the full-radius correction is eased in (≈0.1 s) so sliding past a post or trunk
  // doesn't pop; a hard push-out at a smaller radius still guarantees the lens never enters it.
  function pushOutSmooth(p, st, dt, snap) {
    const x = p.x, z = p.z;
    pushOut(p);
    const tx = p.x - x, tz = p.z - z;
    const k = snap ? 1 : 1 - Math.exp(-12 * dt);
    st.ox += (tx - st.ox) * k; st.oz += (tz - st.oz) * k;
    p.x = x + st.ox; p.z = z + st.oz;
    pushOut(p, 0.3);
  }

  // ---- thin occluders (wave 8): trunks, poles, lamp / sign posts (CollisionWorld circles of kind tree/prop).
  // The horizontal rays above skip them on purpose (no hard pull-in for every post going by); here the
  // rider→camera sight line is tested against their real height (a trunk up to its crown base), and the
  // chase / cinematic camera swings sideways or eases in in front of them. Foliage is NOT an obstacle (wave 9,
  // flon-14): the camera passes through crowns rather than being pulled into the rider. Own 8 m grid,
  // rebuilt when layers add circles.
  const TCELL = 8, THIN_R = 1.0, SOFT_V = 4; // SOFT_V: max dolly-in speed (m/s) in front of a post
  const thin = { n: -1, grid: new Map(), q: 0, near: [] };
  const tkey = (ix, iz) => (ix + 40000) * 80000 + (iz + 40000);
  function thinIndex() {
    const cs = collision?.circles;
    if (!Array.isArray(cs)) return null;
    if (thin.n === cs.length) return thin;
    thin.n = cs.length; thin.grid.clear();
    for (const c of cs) {
      if (c.kind !== 'tree' && c.kind !== 'prop') continue;
      if (!(c.r <= THIN_R)) continue; // fountain basins etc.: low and wide, the push-out handles them
      const trunkTop = c.kind === 'tree' && Number.isFinite(c.crownBase) ? Math.max(c.yMax, c.crownBase) : c.yMax;
      const o = { x: c.x, z: c.z, r: c.r, y0: c.yMin, y1: trunkTop, _q: 0 };
      const e = o.r;
      for (let ix = Math.floor((o.x - e) / TCELL); ix <= Math.floor((o.x + e) / TCELL); ix++)
        for (let iz = Math.floor((o.z - e) / TCELL); iz <= Math.floor((o.z + e) / TCELL); iz++) {
          const k = tkey(ix, iz);
          let b = thin.grid.get(k);
          if (!b) thin.grid.set(k, b = []);
          b.push(o);
        }
    }
    return thin;
  }
  // thin occluders within `rad` of (x, z) → thin.near (deduplicated)
  function gatherThin(x, z, rad) {
    const near = thin.near; near.length = 0;
    if (!thinIndex()) return near;
    const q = ++thin.q;
    for (let ix = Math.floor((x - rad) / TCELL); ix <= Math.floor((x + rad) / TCELL); ix++)
      for (let iz = Math.floor((z - rad) / TCELL); iz <= Math.floor((z + rad) / TCELL); iz++) {
        const b = thin.grid.get(tkey(ix, iz));
        if (!b) continue;
        for (const o of b) { if (o._q !== q) { o._q = q; near.push(o); } }
      }
    return near;
  }
  // Rider sight point A=(ax, ay, az) → camera at horizontal distance L along (bx, bz), height cy. Returns the
  // largest camera distance that keeps every gathered post / trunk out of the sight line (Infinity if
  // none blocks). The tested radius widens a little toward the camera (≈8°) so a trunk right beside the lens
  // that would fill a third of the frame also counts.
  function thinClear(ax, ay, az, bx, bz, L, cy) {
    const near = thin.near;
    let best = Infinity;
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      const ox = o.x - ax, oz = o.z - az;
      const along = ox * bx + oz * bz;               // distance of the post along the boom
      if (along <= 0.3 || along > L + o.r + 0.3) continue;
      const lat = Math.abs(ox * bz - oz * bx);
      // trunk / post: vertical cylinder up to its visible top
      const y = ay + (cy - ay) * clamp(along / L, 0, 1);
      if (y > o.y0 && y < o.y1 + 0.3 && lat < o.r + 0.25 + 0.15 * along) best = Math.min(best, along - o.r - 0.6);
    }
    return best;
  }
  // ---- never inside the rider or the bike (wave 9, flon-14 / slopes-01). Bike-local box: ±0.5 m across (the
  // walking rider's side too while pushing), 1.0 m ahead / behind the contact midpoint (wheels + 0.1), up to
  // 2.05 m (helmet). A camera inside is moved horizontally to the box's nearest side face behind or beside the
  // rider (continuous, so no pop); it is never moved forward through the rider.
  function keepOffRider(p, state) {
    const h = fin(state.heading), fx = Math.sin(h), fz = -Math.cos(h);
    const yF = fin(state.y);
    if (p.y > yF + 2.05 || p.y < yF - 0.3) return;
    const dx = p.x - state.x, dz = p.z - state.z;
    const lz = -(dx * fx + dz * fz);           // + behind the rider
    const lx = dx * -fz + dz * fx;             // + to the rider's right
    const xMin = state.pushing ? -0.95 : -0.5, xMax = 0.5, zMax = 1.0, zMin = -1.0;
    if (lx <= xMin || lx >= xMax || lz <= zMin || lz >= zMax) return;
    // candidate exits: behind, left, right (never forward); take the shortest
    let nlx = lx, nlz = zMax, cost = zMax - lz;
    if (lx - xMin < cost) { cost = lx - xMin; nlx = xMin; nlz = lz; }
    if (xMax - lx < cost) { nlx = xMax; nlz = lz; }
    p.x = state.x + nlx * -fz - nlz * fx;
    p.z = state.z + nlx * fx - nlz * fz;
  }

  // ---- camera ceilings (ARCHITECTURE §5.6): covered stairs, canopies. ctx.cameraCeilings = [(x, z) => yUnderside | null]
  const CEIL_GAP = 0.3;
  function ceilingAt(x, z, above) {
    const list = ctx.cameraCeilings || [];
    let m = Infinity;
    for (let i = 0; i < list.length; i++) {
      let y;
      try { y = list[i](x, z); } catch { y = null; }
      if (y != null && Number.isFinite(y) && y > above && y < m) m = y;
    }
    if (tunnels()) { const c = collision.ceilingAt(x, z, above - 1.0); if (c > above && c < m) m = c; } // w13: tunnel barrels
    if (m < Infinity) capOut.roof = true; // a real roof: shorten the boom too
    return m;
  }
  // Lowest allowed camera height for a rider→camera boom ending at (px, pz): min(ceiling − gap) over the
  // rider, samples along the boom and a little beyond (→ out.now, a hard limit), and over points where
  // the rider will be in ≈0.5–1.5 s (→ out.ahead, so the camera starts lowering before the roof edge).
  // Infinity when nothing covers it. No ceilings registered → no work at all.
  const capOut = { now: Infinity, ahead: Infinity, roof: false };
  function boomCap(state, px, pz) {
    capOut.now = capOut.ahead = Infinity; capOut.roof = false;
    if (!ctx.cameraCeilings?.length && !tunnels()) return capOut;
    const above = fin(state.y) + 1.0; // ignore "roofs" below the rider's head (e.g. riding on top of one)
    for (const t of [0, 0.25, 0.5, 0.75, 1, 1.2]) {
      const c = ceilingAt(state.x + (px - state.x) * t, state.z + (pz - state.z) * t, above);
      if (c - CEIL_GAP < capOut.now) capOut.now = c - CEIL_GAP;
    }
    const v = clamp(fin(state.speed), -3, 15), h = fin(state.heading);
    for (const s of [0.5, 1.0, 1.5]) {
      const d = v * s;
      if (Math.abs(d) < 0.3) continue;
      const c = ceilingAt(state.x + Math.sin(h) * d, state.z - Math.cos(h) * d, above);
      if (c - CEIL_GAP < capOut.ahead) capOut.ahead = c - CEIL_GAP;
    }
    return capOut;
  }
  // Apply a smoothed ceiling cap to camera position p (chase / cinematic). `rs` holds the smoothing state.
  function applyCeiling(p, state, rs, dt, snap) {
    if (!ctx.cameraCeilings?.length && !tunnels() && rs.cover === 0) return;
    const { now, ahead } = boomCap(state, p.x, p.z);
    const covered = now < Infinity || ahead < Infinity;
    const roof = capOut.roof;
    rs.cover = snap ? (roof ? 1 : 0) : clamp(rs.cover + (roof ? 1 : -1) * dt / 0.6, 0, 1);
    // smoothed cap: the real/anticipated one, or (uncovered) well above the camera so it releases slowly
    const target = covered ? Math.min(now, ahead) : p.y + 1.5;
    if (snap || !Number.isFinite(rs.cap)) rs.cap = target;
    else rs.cap += (target - rs.cap) * (1 - Math.exp(-(target < rs.cap ? 6 : 1.5) * dt));
    if (p.y > rs.cap) p.y = rs.cap;
    if (p.y > now) p.y = now; // hard limit: never above (ceiling − 0.3) over the rider or the boom
    // don't push the camera into the ground: keep ≥ 0.3 m above it (ceiling wins over the 0.6 m comfort margin)
    const gy = groundY(p.x, p.z, p.y + 0.5) + 0.3;
    if (p.y < gy) p.y = gy;
    if (inTunnel(p.x, p.z, p.y) && p.y > TU.ceil - 0.3) p.y = Math.max(TU.floor + 0.3, TU.ceil - 0.3); // (a ceiling that falls away behind a rider on steps)
  }

  // keep `p` (camera) above ground and terrain line of sight from `head`
  function clearTerrain(p, head) {
    let need = groundY(p.x, p.z, p.y + 1) + 0.6;
    for (let i = 1; i <= 6; i++) {
      const t = i / 7;
      const x = head.x + (p.x - head.x) * t, z = head.z + (p.z - head.z) * t;
      const ly = head.y + (p.y - head.y) * t;
      const gy = inTunnel(x, z, ly) ? TU.floor : heightfield ? heightfield.getHeight(x, z) : -Infinity;
      if (Number.isFinite(gy) && gy + 0.35 > ly) {
        // raise the camera so the segment passes over this sample
        need = Math.max(need, head.y + (gy + 0.35 - head.y) / t);
      }
    }
    if (p.y < need) p.y = need;
  }

  // ------------------------------------------------------------------ chase
  const SWINGS = [0, -0.35, 0.35, -0.7, 0.7, -1.05, 1.05];
  const chase = { push: { ox: 0, oz: 0 }, roof: { cover: 0, cap: Infinity }, yaw: 0, swing: 0, swingT: 0, dist: 5, look: new THREE.Vector3(), pos: new THREE.Vector3(), fov: baseFov, lat: 0, ok: false };
  const head = new THREE.Vector3(), kicked = new THREE.Vector3();
  const NODS = { behind: 0.22, eyes: 0.05, ahead: 0.05 }; // m what the chase camera looks at goes down when braking hard; rad, m the rider's eyes do
  function chaseWant(state, outPos, outLook, snap) {
    const v = Math.max(0, fin(state.speed));
    const yaw = chase.yaw + look.yaw;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const distW = (4.4 + 0.17 * v) * (1 - 0.3 * chase.roof.cover);
    const yF = fin(state.y);
    // Boxed in behind (kiosk, wall slab, narrow passage)? Swing the boom sideways toward the most open
    // side. Score = clear distance − penalty for swinging; hysteresis keeps the choice stable (no jitter).
    // posts / trunks near the boom (gathered once per frame) — tested along the sight line
    gatherThin(state.x, state.z, distW + 2);
    const camY = yF + 1.75 + 0.05 * v, eyeY = yF + 1.25;
    const softFor = (a) => thin.near.length ? thinClear(state.x, eyeY, state.z, -Math.sin(a), Math.cos(a), distW, camY) : Infinity;
    const clearFor = (o) => {
      const a = yaw + o;
      const hard = blockedAt(state.x, state.z, -Math.sin(a), Math.cos(a), distW + 0.6, yF + 0.6) - 0.45;
      return Math.max(0.5, Math.min(distW, hard, softFor(a)));
    };
    const cur = clearFor(chase.swingT);
    if (cur < distW - 0.01 || chase.swingT !== 0) {
      let best = chase.swingT, bestScore = cur - 1.2 * Math.abs(chase.swingT) + 0.4; // +0.4: hysteresis
      for (const o of SWINGS) {
        if (o === chase.swingT) continue;
        const sc = clearFor(o) - 1.2 * Math.abs(o);
        if (sc > bestScore) { bestScore = sc; best = o; }
      }
      chase.swingT = best;
    }
    chase.swing = snap ? chase.swingT : chase.swing + (chase.swingT - chase.swing) * (1 - Math.exp(-2.2 * chase.dt));
    const a = yaw + chase.swing;
    const bx = -Math.sin(a), bz = Math.cos(a);
    const blocked = blockedAt(state.x, state.z, bx, bz, distW + 0.6, yF + 0.6);
    const dMax = Math.max(0.5, Math.min(distW, blocked - 0.45));
    const dSoft = Math.max(1.4, Math.min(dMax, softFor(a), mouthClear(bx, bz, distW, 1.75))); // a post never pulls the camera into the rider
    // solid obstacles: pull in instantly; posts / trunks: ease in (≈0.25 s) — a brief partial occlusion
    // beats a pop; ease out slowly
    if (snap || dMax < chase.dist) chase.dist = snap ? dSoft : dMax;
    else chase.dist += Math.max(-SOFT_V * chase.dt, (dSoft - chase.dist) * (1 - Math.exp(-(dSoft < chase.dist ? 4 : 1.6) * chase.dt)));
    const d = chase.dist;
    const near = 1 - clamp((d - 1.1) / 3, 0, 1); // close to a wall: go higher, look down more
    // looking up, the camera goes down so that the rider stays in the picture; looking down, up
    const h = 1.75 + 0.05 * v + 1.2 * near - (look.pitch > 0 ? 0.9 : 2.6) * look.pitch;
    const slope = clamp(fin(state.pitch) - fin(state.nose), -0.5, 0.5) * Math.cos(look.yaw);
    outPos.set(state.x + bx * d, yF + h - Math.tan(slope) * d * 0.55, state.z + bz * d);
    const ahead = (2.2 + 0.25 * v) * (1 - 0.55 * near); // boxed in close: aim nearer so the rider stays in frame
    const lat = chase.lat * Math.max(0, Math.cos(look.yaw));
    outLook.set(state.x + fx * ahead + (-fz) * lat, yF + 1.15 - 0.25 * near, state.z + fz * ahead + fx * lat);
    tilt(outPos, outLook);
    return outPos;
  }
  function chaseStep(dt, state, snap) {
    chase.dt = dt;
    const v = Math.max(0, fin(state.speed));
    if (snap || !chase.ok) { chase.yaw = fin(state.heading); chase.dist = 4.4 + 0.17 * v; chase.lat = 0; chase.swing = chase.swingT = 0; }
    else if (fin(state.speed) > -0.2) chase.yaw = wrap(chase.yaw + wrap(fin(state.heading) - chase.yaw) * (1 - Math.exp(-3.2 * dt)));
    // look into the turn: lateral offset ∝ yaw rate
    const latT = clamp(fin(state.yawRate) * (1.5 + 0.2 * v), -2.5, 2.5);
    chase.lat += (latT - chase.lat) * (snap ? 1 : 1 - Math.exp(-3 * dt));
    const wantPos = chaseWant(state, tmp, chase._look || (chase._look = new THREE.Vector3()), snap || !chase.ok);
    if (snap || !chase.ok) { chase.pos.copy(wantPos); chase.look.copy(chase._look); chase.ok = true; }
    else {
      chase.pos.lerp(wantPos, 1 - Math.exp(-7 * dt));
      chase.look.lerp(chase._look, 1 - Math.exp(-11 * dt));
      // never behind the wall even while lerping: re-check the actual position
      const dx = chase.pos.x - state.x, dz = chase.pos.z - state.z, dl = Math.hypot(dx, dz);
      if (dl > 0.2) {
        const b = blockedAt(state.x, state.z, dx / dl, dz / dl, dl + 0.5, fin(state.y) + 0.6);
        if (b - 0.4 < dl) { const s = Math.max(0.5, b - 0.4) / dl; chase.pos.x = state.x + dx * s; chase.pos.z = state.z + dz * s; }
      }
    }
    head.set(state.x, fin(state.y) + 1.5, state.z);
    pushOutSmooth(chase.pos, chase.push, dt, snap);
    clearTerrain(chase.pos, head);
    applyCeiling(chase.pos, state, chase.roof, dt, snap);
    keepOffRider(chase.pos, state);
    kicked.copy(chase.look); kicked.y += 0.5 * kick.sink - NODS.behind * kick.nod;
    const fovT = clamp(baseFov + 0.85 * v, baseFov, baseFov + 18);
    chase.fov = snap ? fovT : chase.fov + (fovT - chase.fov) * (1 - Math.exp(-2 * dt));
    return lookPose(chase.pos, kicked, chase.fov);
  }

  /** Raise or lower what the camera looks at by the pitch of looking around. */
  function tilt(pos, at) {
    if (!look.pitch) return;
    const d = Math.max(0.5, Math.hypot(at.x - pos.x, at.z - pos.z));
    at.y = pos.y + d * Math.tan(clamp(Math.atan2(at.y - pos.y, d) + look.pitch, -1.2, 1.25));
  }

  const P = pose();
  function lookPose(pos, look, fov, target = P) {
    target.pos.copy(pos);
    m4.lookAt(pos, look, UP);
    target.quat.setFromRotationMatrix(m4);
    target.fov = fov;
    return target;
  }

  // ------------------------------------------------------------------ first person
  // Really looking ahead one does not see one's hands: the bar is 70° below the horizon. A step back and down, and it is 45°.
  const AHEAD = { down: 0.16, back: 0.28, low: 0.22, wide: 20, chest: 0.4 }; // rad | m, m from the eyes | ° more than the chase camera | share of the step from which on the camera is in the chest
  const SLIDES = 0.35;   // how much of the slide of the back wheel the view turns with
  const LEVEL = 0.12;    // how much of the bike's lean the horizon takes: all of it, or half, makes people sick
  const BESIDE = { up: 0.07, turn: 0.1 }; // rad: walking beside the bike, less down than riding, a little towards it
  const LOOSE = 0.12;    // in the air the head follows the bike up and down, all but this much of it
  const fp = { height: 0, y: 0, air: false, ox: 0, oz: 0, ok: false, roll: 0, push: 0, ahead: 0 };
  const barAt = new THREE.Vector3(), NECK = new THREE.Vector3(0, 0.15, -0.11); // from where the neck turns to the eyes
  const FP = pose();
  function firstStep(dt, state, snap) {
    const model = ctx.player?.model;
    const h = fin(state.heading);
    // pushing (walking left of the bike): up the street, a little to the bike
    fp.push = clamp(fp.push + (state.pushing ? 1 : -1) * (snap ? 1 : dt / 0.4), 0, 1);
    const pu = fp.push * fp.push * (3 - 2 * fp.push);
    if (model?.getEye) { // the avatar's own eyes; the stand-in's are moved up to the bar
      model.getEye(tmp);
      if (!model.rider?.on) { tmp.x += Math.sin(h) * 0.03; tmp.z -= Math.cos(h) * 0.03; }
    }
    else tmp.set(state.x - Math.sin(h) * 0.08, fin(state.y) + 1.62, state.z + Math.cos(h) * 0.08);
    if (!Number.isFinite(tmp.x + tmp.y + tmp.z)) tmp.set(state.x, fin(state.y) + 1.6, state.z);
    // Horizontally only the eye's offset from the bike is damped (25/s), never the bike's own travel: no
    // world-space lag that put the eye behind the shoulders at speed and exposed the near-clipped arms, while
    // pedalling and torso sway stay filtered. Height keeps the old 25/s damping (kerbs, steps, bob).
    const k = snap || !fp.ok ? 1 : 1 - Math.exp(-25 * dt), bx = fin(state.x), bz = fin(state.z);
    fp.ox += (tmp.x - bx - fp.ox) * k; fp.oz += (tmp.z - bz - fp.oz) * k;
    const fly = state.grounded === false, y = fin(state.y);
    if (!snap && fp.ok && (fly || fp.air)) fp.height += (y - fp.y) * (1 - LOOSE); // a hop is the bike's own travel too: else the bar comes up into the picture and drops out of it
    fp.y = y; fp.air = fly;
    fp.height += (tmp.y - fp.height) * k;
    fp.ok = true;
    // Turning the head brings the camera to the real eyes: beside and below them there is a body it must not be in.
    const aheadT = model?.rider?.on ? (1 - pu) * (1 - clamp(Math.hypot(look.yaw / 0.9, look.pitch / 0.5), 0, 1)) : 0;
    fp.ahead += (aheadT - fp.ahead) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    const back = AHEAD.back * fp.ahead;
    // Leaning, the head is further out than the bar: with a level horizon the bar would slide out of the picture.
    let side = 0;
    if (fp.ahead > 0.001 && model?.getBar) { model.getBar(barAt); side = ((barAt.x - bx - fp.ox) * Math.cos(h) + (barAt.z - bz - fp.oz) * Math.sin(h)) * fp.ahead; }
    FP.pos.set(bx + fp.ox - Math.sin(h) * back + Math.cos(h) * side, fp.height - AHEAD.low * fp.ahead, bz + fp.oz + Math.cos(h) * back + Math.sin(h) * side);
    FP.pos.x += Math.sin(h) * NODS.ahead * kick.nod; FP.pos.z -= Math.cos(h) * NODS.ahead * kick.nod; FP.pos.y += kick.sink;
    // a head turns round its neck: the eyes swing out over the shoulder or forward over the bar, and never look into the collar (w20)
    FP.pos.add(tmp.copy(NECK).applyEuler(eul.set(look.pitch, -look.yaw, 0, 'YXZ')).sub(NECK).applyAxisAngle(UP, -h));
    const rollT = -fin(state.lean) * LEVEL;
    fp.roll += (rollT - fp.roll) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    eul.set(clamp(clamp(fin(state.pitch) - 0.8 * fin(state.nose), -0.6, 0.6) * 0.7 - AHEAD.down - NODS.eyes * kick.nod + BESIDE.up * pu + look.pitch, -1.3, 1.2),
      -h - clamp(fin(state.steer), -1, 1) * 0.12 - fin(state.slide) * SLIDES - BESIDE.turn * pu - look.yaw, fp.roll * Math.cos(look.yaw), 'YXZ');
    FP.quat.setFromEuler(eul);
    FP.fov = baseFov + AHEAD.wide;
    return FP;
  }

  // ------------------------------------------------------------------ cinematic
  const cin = { push: { ox: 0, oz: 0 }, roof: { cover: 0, cap: Infinity }, a: 0, t: 0, center: new THREE.Vector3(), pos: new THREE.Vector3(), ok: false, dist: 8 };
  const CP = pose(), EP = pose();
  const cLook = new THREE.Vector3();
  function cinStep(dt, state, snap) {
    if (snap || !cin.ok) { cin.a = fin(state.heading) + 2.4; cin.center.set(state.x, fin(state.y), state.z); }
    cin.t += dt;
    cin.a += dt * 0.16;
    // drift a little ahead of the rider so a moving bike stays framed
    const hh = fin(state.heading);
    let lead = clamp(fin(state.speed), 0, 15) * 0.35;
    if (lead > 0.1) lead = Math.max(0, Math.min(lead, blockedAt(state.x, state.z, Math.sin(hh), -Math.cos(hh), lead + 1, fin(state.y) + 0.6) - 1));
    cin.center.lerp(tmp.set(state.x + Math.sin(hh) * lead, fin(state.y), state.z - Math.cos(hh) * lead), snap || !cin.ok ? 1 : 1 - Math.exp(-6 * dt));
    const R = 7.5 + 2.5 * Math.sin(cin.t * 0.11);
    const ca = cin.a + look.yaw;
    const dx = Math.sin(ca), dz = -Math.cos(ca);
    const blocked = blockedAt(cin.center.x, cin.center.z, dx, dz, R + 0.6, fin(state.y) + 0.6);
    if (blocked < 2.5) cin.a += dt * 1.2; // wall right there: keep orbiting to an open side
    const dMax = Math.max(0.5, Math.min(R, blocked - 0.45));
    const hgt = 1.0 + 1.6 * (0.5 + 0.5 * Math.sin(cin.t * 0.07 + 1));
    gatherThin(cin.center.x, cin.center.z, R + 2);
    // test the current angle and where the orbit will be in ≈1.5 s, so the dolly starts early; while a post
    // hides the rider, orbit faster to get past it
    let soft = Infinity;
    if (thin.near.length) {
      const sy = cin.center.y + 1.05, cy = cin.center.y + hgt, a2 = ca + 0.3;
      soft = thinClear(cin.center.x, sy, cin.center.z, dx, dz, R, cy);
      if (soft < R) cin.a += dt * 0.35;
      soft = Math.min(soft, thinClear(cin.center.x, sy, cin.center.z, Math.sin(a2), -Math.cos(a2), R, cy));
      // …and from where the rider will be in ≈1 s (posts sweep into the line as the bike rolls by)
      const ld = clamp(fin(state.speed), 0, 15);
      if (ld > 0.5) soft = Math.min(soft, thinClear(cin.center.x + Math.sin(hh) * ld, sy, cin.center.z - Math.cos(hh) * ld, dx, dz, R, cy));
    }
    const dSoft = Math.max(1.4, Math.min(dMax, soft, mouthClear(dx, dz, R, hgt)));
    if (snap || !cin.ok) cin.dist = dSoft;
    else if (dMax < cin.dist) cin.dist = dMax;
    else cin.dist += Math.max(-SOFT_V * dt, (dSoft - cin.dist) * (1 - Math.exp(-(dSoft < cin.dist ? 3 : 1.2) * dt)));
    cin.pos.set(cin.center.x + dx * cin.dist, cin.center.y + hgt, cin.center.z + dz * cin.dist);
    head.set(state.x, fin(state.y) + 1.5, state.z);
    pushOutSmooth(cin.pos, cin.push, dt, snap || !cin.ok);
    clearTerrain(cin.pos, head);
    applyCeiling(cin.pos, state, cin.roof, dt, snap || !cin.ok);
    keepOffRider(cin.pos, state);
    cin.ok = true;
    cLook.set(cin.center.x, cin.center.y + 1.05, cin.center.z);
    tilt(cin.pos, cLook);
    return lookPose(cin.pos, cLook, baseFov - 12, CP);
  }

  const STEP = { chase: chaseStep, first: firstStep, cinematic: cinStep };

  function apply(p) {
    camera.position.copy(p.pos);
    camera.quaternion.copy(p.quat);
    if (Math.abs(camera.fov - p.fov) > 0.01) { camera.fov = p.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ a closer look (look.focus)
  const NEAR = 0.18, FAR = 0.34, TALL = 1.75, SHARE = 0.12, CLOSE = 15; // rad off the middle: settled, let go; their height (m), its share of the picture; ° at most
  const toward = new THREE.Vector3(), gazeQ = new THREE.Quaternion();
  function settle(dt) {
    const f = look.focus;
    let want = 0;
    if (f && (look.yaw || look.pitch) && look.pitch > 0.12) {
      const off = toward.set(f.x, f.y, f.z).sub(out.pos).normalize().angleTo(tmp.set(0, 0, -1).applyQuaternion(out.quat));
      want = clamp((FAR - off) / (FAR - NEAR), 0, 1);
    }
    look.gaze += (want - look.gaze) * (1 - Math.exp(-3.5 * dt));
    if (look.gaze < 0.002) { look.gaze = 0; return; }
    if (!f) return; // lets go without turning
    const k = ease(look.gaze);
    m4.lookAt(out.pos, tmp.set(f.x, f.y, f.z), UP);
    out.quat.slerp(gazeQ.setFromRotationMatrix(m4), k);
    const close = clamp((2 * Math.atan(TALL / (2 * SHARE * out.pos.distanceTo(tmp))) * 180) / Math.PI, CLOSE, out.fov);
    out.fov += (close - out.fov) * k;
  }

  let own = false, leaving = false; // the head is out of the way; on the way out of first person
  function setFirst(on) { own = on; ctx.player?.model?.setFirstPerson?.(on, camera, fp.ahead > AHEAD.chest); }
  // on the way in and out the head goes when the camera is about to enter it, not earlier
  const inHead = () => !ctx.player?.model?.getEye || out.pos.distanceTo(ctx.player.model.getEye(tmp)) < 0.55;

  function setMode(m) {
    if (!MODES.includes(m) || m === mode) return;
    change(m, CHANGE);
    ctx.events?.emit?.('toast', { text: words(LABEL[mode]), ms: 1200 });
  }
  const over = new THREE.Vector3(), base = new THREE.Vector3(); // the shoulder; where the bike was in the last picture
  let round = false;
  function change(m, seconds) {
    from.pos.copy(out.pos); from.quat.copy(out.quat); from.fov = out.fov;
    leaving = mode === 'first'; entering = NaN; takes = seconds;
    round = (leaving && m === 'chase') || (mode === 'chase' && m === 'first');
    mode = m;
    blend = initialized ? 0 : 1;
    // re-seed the new mode's smoothing (it starts from its own target; the blend hides the jump)
    chase.ok = mode === 'chase' ? false : chase.ok;
    cin.ok = mode === 'cinematic' ? false : cin.ok;
    fp.ok = mode === 'first' ? false : fp.ok;
    look.reset();
  }
  /** Between behind the bike and the rider's eyes, k = 0..1 of the way: a curve round the right shoulder. */
  function pass(a, b, k, state) {
    if (!round) { out.pos.lerpVectors(a, b, k); return; }
    const h = fin(state.heading), s = Math.sin(h), c = Math.cos(h), eye = leaving ? a : b, q = 1 - k;
    over.set(eye.x + c * SHOULDER.side - s * SHOULDER.back, eye.y + SHOULDER.up, eye.z + s * SHOULDER.side + c * SHOULDER.back);
    out.pos.set(0, 0, 0).addScaledVector(a, q * q).addScaledVector(over, 2 * q * k).addScaledVector(b, k * k);
  }
  /** Before the opening flight: it ends behind the rider, whatever they ride in. */
  function arrive() { if (mode === 'first') { mode = 'chase'; entering = ENTER.wait; } }

  function snap(state) {
    if (!state) return;
    FOOT.x = state.x; FOOT.y = fin(state.y); FOOT.z = state.z;
    chase.ok = false; fp.ok = false; cin.ok = false;
    look.reset(); kick.reset();
    const p = STEP[mode](0, state, true);
    out.pos.copy(p.pos); out.quat.copy(p.quat); out.fov = p.fov;
    blend = 1;
    setFirst(mode === 'first');
    initialized = true;
    base.set(state.x, FOOT.y, state.z);
    apply(out);
  }

  function update(dt, state) {
    if (!state) return;
    dt = clamp(fin(dt), 0, 0.1);
    FOOT.x = state.x; FOOT.y = fin(state.y); FOOT.z = state.z;
    if (!initialized) { snap(state); return; }
    // teleport / respawn without snap(): jump
    if (mode !== 'first' && out.pos.distanceToSquared(tmp.set(state.x, fin(state.y), state.z)) > 70 * 70) { snap(state); return; }
    if (entering > 0 && !look.held && ((entering -= dt) <= 0 || Math.abs(fin(state.speed)) > 1)) change('first', ENTER.time);
    kick.update(dt, state);
    look.update(dt, fin(state.speed), { first: mode === 'first' });
    from.pos.add(tmp.set(state.x, FOOT.y, state.z).sub(base)); base.set(state.x, FOOT.y, state.z); // where one comes from rides along
    const p = STEP[mode](dt, state, false);
    if (blend < 1) {
      blend = Math.min(1, blend + dt / takes);
      const e = ease(blend);
      pass(from.pos, p.pos, e, state);
      out.quat.slerpQuaternions(from.quat, p.quat, e);
      out.fov = from.fov + (p.fov - from.fov) * e;
      // a straight blend may cut through ground: keep it above
      const gy = groundY(out.pos.x, out.pos.z, out.pos.y + 1) + 0.3;
      if (mode !== 'first' && out.pos.y < gy) out.pos.y = gy;
    } else {
      out.pos.copy(p.pos); out.quat.copy(p.quat); out.fov = p.fov;
    }
    settle(dt);
    setFirst(blend < 1 ? (mode === 'first' || leaving) && inHead() : mode === 'first');
    apply(out);
  }

  /** Carried along (the m2, world/metro/ride/): out of the rider's eyes as on the street, in every mode; the mode stays for afterwards (snap). Nothing to
   *  smooth: what carries them runs evenly, and a height that lags would lift the bar on a steep line. `from`: out of other eyes, { first: only the head
   *  turns, at(look) → { pos, yaw, pitch, fov } }. */
  function carry(dt, state, from = null) {
    look.update(clamp(fin(dt), 0, 0.1), 0, { first: from?.first ?? true });
    if (from) {
      const v = from.at(look); fp.ok = false;
      EP.pos.set(...v.pos); EP.quat.setFromEuler(eul.set(v.pitch, -v.yaw, 0, 'YXZ')); EP.fov = v.fov;
      ctx.player?.model?.setFirstPerson?.(false, camera, false);
      apply(EP);
      return;
    }
    const p = firstStep(dt, state, true); fp.ok = false;
    ctx.player?.model?.setFirstPerson?.(true, camera, fp.ahead > AHEAD.chest);
    apply(p);
  }

  // ------------------------------------------------------------------ KeyC
  const typing = () => {
    const el = typeof document !== 'undefined' ? document.activeElement : null;
    if (!el) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true;
  };
  const onKey = (e) => {
    if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (ctx.state !== 'ride') return; // paused / flyover / debug: ignore
    if (entering > 0) { change('first', CHANGE); return; } // on the way there already
    rig.cycle();
    ctx.view?.choose(mode);
  };
  const hasWindow = typeof window !== 'undefined' && window.addEventListener;
  if (hasWindow) window.addEventListener('keydown', onKey);

  // ------------------------------------------------------------------ the mouse: hold and drag to look around
  const canvas = hasWindow ? ctx.renderer?.domElement : null;
  let finger = null, mx = 0, my = 0;
  const onDown = (e) => {
    if (e.button !== 0 || finger !== null || ctx.state !== 'ride') return;
    finger = e.pointerId; mx = e.clientX; my = e.clientY;
    try { canvas.setPointerCapture(finger); } catch { /* already gone */ }
    canvas.style.cursor = 'move';
    look.hold();
  };
  const onMove = (e) => {
    if (e.pointerId !== finger) return;
    if (ctx.state !== 'ride') { onUp(e); return; }
    look.drag(e.clientX - mx, e.clientY - my);
    mx = e.clientX; my = e.clientY;
  };
  const onUp = (e) => {
    if (e.pointerId !== finger) return;
    finger = null; canvas.style.cursor = '';
    look.release();
  };
  const MOUSE = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['lostpointercapture', onUp]];
  for (const [type, fn] of MOUSE) canvas?.addEventListener(type, fn);

  const rig = {
    get mode() { return mode; },
    look,
    /** The camera is in the rider's head (which is hidden). */
    get inHead() { return own; },
    update,
    carry,
    snap,
    setMode,
    arrive,
    cycle() { setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); },
    dispose() {
      if (hasWindow) window.removeEventListener('keydown', onKey);
      for (const [type, fn] of MOUSE) canvas?.removeEventListener(type, fn);
      setFirst(false);
    },
  };
  return rig;
}

export default createCameraRig;

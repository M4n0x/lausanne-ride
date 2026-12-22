// Camera rig (wave 2). Owner: bike-model agent.
//   createCameraRig(ctx) -> { update(dt, state), setMode(m), cycle(), snap(state), mode, dispose() }
// `state` = player renderState (interpolated x, y, z, heading + physics fields).
//
// Modes (KeyC cycles; ignored while typing, with modifiers, or unless ctx.state === 'ride'):
//   'chase'     smooth follow; distance + FOV widen with speed; looks ahead into turns; pulled in front
//               of walls/buildings (collision.raycast from the bike toward the camera), kept above the
//               ground and above terrain between bike and camera.
//   'first'     rider's eyes (model.getEye(), head hidden via model.setFirstPerson), bar + hands in view.
//   'cinematic' slow orbit/drift around the rider with the same collision handling.
// Mode changes blend position/orientation/FOV over ~0.8 s. snap(state) jumps instantly.

export const MODES = ['chase', 'first', 'cinematic'];
const LABEL = { chase: 'Caméra : poursuite', first: 'Caméra : première personne', cinematic: 'Caméra : cinéma' };
// Thin / low occluders: no pull-in along the ray (trunks, lamp posts, benches, 1 m railings). The camera
// is still pushed out of them if it ends up inside one (pushOut).
const SOFT_KINDS = new Set(['tree', 'prop', 'railing']);
const CAM_RADIUS = 0.45; // sphere-cast / push-out radius of the camera
const LATERAL = [0, -0.35, 0.35];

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
  let mode = 'chase';
  let blend = 1;                         // 0 → 1 during a transition
  let initialized = false;

  function groundY(x, z, y) {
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
    const px = -dz, pz = dx; // lateral
    for (const yf of [yFeet - 0.7, yFeet + 0.9]) {
      for (const o of LATERAL) best = Math.min(best, rayBlock(x + px * o, z + pz * o, dx, dz, max, yf));
    }
    return best;
  }
  // push the camera position out of any collider it overlaps (kiosks, wall slabs beside it, posts)
  const C0 = {};
  function pushOut(p) {
    if (!collision?.collide) return;
    for (let i = 0; i < 3; i++) {
      const c = collision.collide(p.x, p.z, CAM_RADIUS, p.y - 1.0, C0);
      if (!c || !c.hit || !Number.isFinite(c.x + c.z)) return;
      p.x = c.x; p.z = c.z;
    }
  }

  // ---- camera ceilings (ARCHITECTURE §5.6): covered stairs, canopies. ctx.cameraCeilings = [(x, z) => yUnderside | null]
  const CEIL_GAP = 0.3;
  function ceilingAt(x, z, above) {
    const list = ctx.cameraCeilings;
    let m = Infinity;
    for (let i = 0; i < list.length; i++) {
      let y;
      try { y = list[i](x, z); } catch { y = null; }
      if (y != null && Number.isFinite(y) && y > above && y < m) m = y;
    }
    return m;
  }
  // Lowest allowed camera height for a rider→camera boom ending at (px, pz): min(ceiling − gap) over the
  // rider, samples along the boom and a little beyond (→ out.now, a hard limit), and over points where
  // the rider will be in ≈0.5–1.5 s (→ out.ahead, so the camera starts lowering before the roof edge).
  // Infinity when nothing covers it. No ceilings registered → no work at all.
  const capOut = { now: Infinity, ahead: Infinity };
  function boomCap(state, px, pz) {
    capOut.now = capOut.ahead = Infinity;
    if (!ctx.cameraCeilings?.length) return capOut;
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
    if (!ctx.cameraCeilings?.length && rs.cover === 0) return;
    const { now, ahead } = boomCap(state, p.x, p.z);
    const covered = now < Infinity || ahead < Infinity;
    rs.cover = snap ? (now < Infinity ? 1 : 0) : clamp(rs.cover + (covered ? 1 : -1) * dt / 0.6, 0, 1);
    // smoothed cap: the real/anticipated one, or (uncovered) well above the camera so it releases slowly
    const target = covered ? Math.min(now, ahead) : p.y + 1.5;
    if (snap || !Number.isFinite(rs.cap)) rs.cap = target;
    else rs.cap += (target - rs.cap) * (1 - Math.exp(-(target < rs.cap ? 6 : 1.5) * dt));
    if (p.y > rs.cap) p.y = rs.cap;
    if (p.y > now) p.y = now; // hard limit: never above (ceiling − 0.3) over the rider or the boom
    // don't push the camera into the ground: keep ≥ 0.3 m above it (ceiling wins over the 0.6 m comfort margin)
    const gy = groundY(p.x, p.z, p.y + 0.5) + 0.3;
    if (p.y < gy) p.y = gy;
  }

  // keep `p` (camera) above ground and terrain line of sight from `head`
  function clearTerrain(p, head) {
    let need = groundY(p.x, p.z, p.y + 1) + 0.6;
    for (let i = 1; i <= 6; i++) {
      const t = i / 7;
      const x = head.x + (p.x - head.x) * t, z = head.z + (p.z - head.z) * t;
      const ly = head.y + (p.y - head.y) * t;
      const gy = heightfield ? heightfield.getHeight(x, z) : -Infinity;
      if (Number.isFinite(gy) && gy + 0.35 > ly) {
        // raise the camera so the segment passes over this sample
        need = Math.max(need, head.y + (gy + 0.35 - head.y) / t);
      }
    }
    if (p.y < need) p.y = need;
  }

  // ------------------------------------------------------------------ chase
  const SWINGS = [0, -0.35, 0.35, -0.7, 0.7, -1.05, 1.05];
  const chase = { roof: { cover: 0, cap: Infinity }, yaw: 0, swing: 0, swingT: 0, dist: 5, look: new THREE.Vector3(), pos: new THREE.Vector3(), fov: baseFov, lat: 0, ok: false };
  const head = new THREE.Vector3();
  function chaseWant(state, outPos, outLook, snap) {
    const v = Math.max(0, fin(state.speed));
    const yaw = chase.yaw;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    const distW = (4.4 + 0.17 * v) * (1 - 0.3 * chase.roof.cover);
    const yF = fin(state.y);
    // Boxed in behind (kiosk, wall slab, narrow passage)? Swing the boom sideways toward the most open
    // side. Score = clear distance − penalty for swinging; hysteresis keeps the choice stable (no jitter).
    const clearFor = (o) => {
      const a = yaw + o;
      return Math.max(0.5, Math.min(distW, blockedAt(state.x, state.z, -Math.sin(a), Math.cos(a), distW + 0.6, yF + 0.6) - 0.45));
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
    // pull in instantly, ease out slowly
    chase.dist = snap || dMax < chase.dist ? dMax : chase.dist + (dMax - chase.dist) * (1 - Math.exp(-1.6 * chase.dt));
    const d = chase.dist;
    const near = 1 - clamp((d - 1.1) / 3, 0, 1); // close to a wall: go higher, look down more
    const h = 1.75 + 0.05 * v + 1.2 * near;
    const slope = clamp(fin(state.pitch), -0.5, 0.5);
    outPos.set(state.x + bx * d, yF + h - Math.tan(slope) * d * 0.55, state.z + bz * d);
    const ahead = 2.2 + 0.25 * v;
    outLook.set(state.x + fx * ahead + (-fz) * chase.lat, yF + 1.15 - 0.25 * near, state.z + fz * ahead + fx * chase.lat);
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
    pushOut(chase.pos);
    clearTerrain(chase.pos, head);
    applyCeiling(chase.pos, state, chase.roof, dt, snap);
    const fovT = clamp(baseFov + 0.85 * v, baseFov, baseFov + 18);
    chase.fov = snap ? fovT : chase.fov + (fovT - chase.fov) * (1 - Math.exp(-2 * dt));
    return lookPose(chase.pos, chase.look, chase.fov);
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
  const fp = { pos: new THREE.Vector3(), ok: false, roll: 0 };
  const FP = pose();
  function firstStep(dt, state, snap) {
    const model = ctx.player?.model;
    const h = fin(state.heading);
    if (model?.getEye) { model.getEye(tmp); tmp.x += Math.sin(h) * 0.17; tmp.z -= Math.cos(h) * 0.17; tmp.y += 0.1; } // head up and out over the bar so the front tyre clears the lamp
    else tmp.set(state.x - Math.sin(h) * 0.08, fin(state.y) + 1.62, state.z + Math.cos(h) * 0.08);
    if (!Number.isFinite(tmp.x + tmp.y + tmp.z)) tmp.set(state.x, fin(state.y) + 1.6, state.z);
    if (snap || !fp.ok) { fp.pos.copy(tmp); fp.ok = true; }
    else fp.pos.lerp(tmp, 1 - Math.exp(-25 * dt)); // damp pedalling bob a little
    FP.pos.copy(fp.pos);
    const rollT = -fin(state.lean) * 0.55;
    fp.roll += (rollT - fp.roll) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    eul.set(clamp(fin(state.pitch), -0.6, 0.6) * 0.7 - 0.6, -h - clamp(fin(state.steer), -1, 1) * 0.12, fp.roll, 'YXZ');
    FP.quat.setFromEuler(eul);
    FP.fov = baseFov + 30; // wide enough to see the bar, hands and the front wheel below it
    return FP;
  }

  // ------------------------------------------------------------------ cinematic
  const cin = { roof: { cover: 0, cap: Infinity }, a: 0, t: 0, center: new THREE.Vector3(), pos: new THREE.Vector3(), ok: false, dist: 8 };
  const CP = pose();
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
    const dx = Math.sin(cin.a), dz = -Math.cos(cin.a);
    const blocked = blockedAt(cin.center.x, cin.center.z, dx, dz, R + 0.6, fin(state.y) + 0.6);
    if (blocked < 2.5) cin.a += dt * 1.2; // wall right there: keep orbiting to an open side
    const dMax = Math.max(0.5, Math.min(R, blocked - 0.45));
    cin.dist = dMax < cin.dist || snap || !cin.ok ? dMax : cin.dist + (dMax - cin.dist) * (1 - Math.exp(-1.2 * dt));
    const hgt = 1.0 + 1.6 * (0.5 + 0.5 * Math.sin(cin.t * 0.07 + 1));
    cin.pos.set(cin.center.x + dx * cin.dist, cin.center.y + hgt, cin.center.z + dz * cin.dist);
    head.set(state.x, fin(state.y) + 1.5, state.z);
    pushOut(cin.pos);
    clearTerrain(cin.pos, head);
    applyCeiling(cin.pos, state, cin.roof, dt, snap || !cin.ok);
    cin.ok = true;
    cLook.set(cin.center.x, cin.center.y + 1.05, cin.center.z);
    return lookPose(cin.pos, cLook, baseFov - 12, CP);
  }

  const STEP = { chase: chaseStep, first: firstStep, cinematic: cinStep };

  function apply(p) {
    camera.position.copy(p.pos);
    camera.quaternion.copy(p.quat);
    if (Math.abs(camera.fov - p.fov) > 0.01) { camera.fov = p.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  function setFirst(on) { ctx.player?.model?.setFirstPerson?.(on); }

  function setMode(m) {
    if (!MODES.includes(m) || m === mode) return;
    from.pos.copy(out.pos); from.quat.copy(out.quat); from.fov = out.fov;
    mode = m;
    blend = initialized ? 0 : 1;
    if (mode !== 'first') setFirst(false);
    // re-seed the new mode's smoothing (it starts from its own target; the blend hides the jump)
    chase.ok = mode === 'chase' ? false : chase.ok;
    cin.ok = mode === 'cinematic' ? false : cin.ok;
    fp.ok = mode === 'first' ? false : fp.ok;
    ctx.events?.emit?.('toast', { text: LABEL[mode], ms: 1200 });
  }

  function snap(state) {
    if (!state) return;
    chase.ok = false; fp.ok = false; cin.ok = false;
    const p = STEP[mode](0, state, true);
    out.pos.copy(p.pos); out.quat.copy(p.quat); out.fov = p.fov;
    blend = 1;
    setFirst(mode === 'first');
    initialized = true;
    apply(out);
  }

  function update(dt, state) {
    if (!state) return;
    dt = clamp(fin(dt), 0, 0.1);
    if (!initialized) { snap(state); return; }
    // teleport / respawn without snap(): jump
    if (mode !== 'first' && out.pos.distanceToSquared(tmp.set(state.x, fin(state.y), state.z)) > 70 * 70) { snap(state); return; }
    const p = STEP[mode](dt, state, false);
    if (blend < 1) {
      blend = Math.min(1, blend + dt / 0.8);
      const e = ease(blend);
      out.pos.lerpVectors(from.pos, p.pos, e);
      out.quat.slerpQuaternions(from.quat, p.quat, e);
      out.fov = from.fov + (p.fov - from.fov) * e;
      // a straight blend may cut through ground: keep it above
      const gy = groundY(out.pos.x, out.pos.z, out.pos.y + 1) + 0.3;
      if (mode !== 'first' && out.pos.y < gy) out.pos.y = gy;
    } else {
      out.pos.copy(p.pos); out.quat.copy(p.quat); out.fov = p.fov;
    }
    setFirst(mode === 'first' && blend > 0.6);
    apply(out);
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
    rig.cycle();
  };
  const hasWindow = typeof window !== 'undefined' && window.addEventListener;
  if (hasWindow) window.addEventListener('keydown', onKey);

  const rig = {
    get mode() { return mode; },
    update,
    snap,
    setMode,
    cycle() { setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); },
    dispose() { if (hasWindow) window.removeEventListener('keydown', onKey); setFirst(false); },
  };
  return rig;
}

export default createCameraRig;

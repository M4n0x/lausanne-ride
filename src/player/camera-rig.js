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
const SOFT_KINDS = new Set(['tree', 'prop', 'railing', 'dock']); // don't pull the camera in for these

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

  // distance from (x,z) toward (dx,dz) at which a solid obstacle blocks the camera (Infinity if none)
  function blockedAt(x, z, dx, dz, max, yFeet) {
    if (!collision) return Infinity;
    let start = 0;
    for (let i = 0; i < 6 && start < max; i++) {
      const hit = collision.raycast(x + dx * start, z + dz * start, dx, dz, max - start, yFeet);
      if (!hit) return Infinity;
      if (!SOFT_KINDS.has(hit.kind)) return start + hit.dist;
      start += hit.dist + 0.3;
    }
    return Infinity;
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
  const chase = { yaw: 0, dist: 5, look: new THREE.Vector3(), pos: new THREE.Vector3(), fov: baseFov, lat: 0, ok: false };
  const head = new THREE.Vector3();
  function chaseWant(state, outPos, outLook) {
    const v = Math.max(0, fin(state.speed));
    const yaw = chase.yaw;
    const bx = -Math.sin(yaw), bz = Math.cos(yaw);
    const fx = -bx, fz = -bz;
    const distW = 4.4 + 0.17 * v;
    const yF = fin(state.y);
    const blocked = blockedAt(state.x, state.z, bx, bz, distW + 0.6, yF + 0.6);
    const dMax = Math.max(0.5, Math.min(distW, blocked - 0.45));
    // release slowly, pull in instantly
    chase.dist = dMax < chase.dist ? dMax : chase.dist + (dMax - chase.dist) * 0.06;
    const d = chase.dist;
    const near = 1 - clamp((d - 1.1) / 3, 0, 1); // close to a wall: go higher, look down more
    const h = 1.75 + 0.05 * v + 0.9 * near;
    const slope = clamp(fin(state.pitch), -0.5, 0.5);
    outPos.set(state.x + bx * d, yF + h - Math.tan(slope) * d * 0.55, state.z + bz * d);
    const ahead = 2.2 + 0.25 * v;
    outLook.set(state.x + fx * ahead + (-fz) * chase.lat, yF + 1.15 - 0.25 * near, state.z + fz * ahead + fx * chase.lat);
    return outPos;
  }
  function chaseStep(dt, state, snap) {
    const v = Math.max(0, fin(state.speed));
    if (snap || !chase.ok) { chase.yaw = fin(state.heading); chase.dist = 4.4 + 0.17 * v; chase.lat = 0; }
    else if (fin(state.speed) > -0.2) chase.yaw = wrap(chase.yaw + wrap(fin(state.heading) - chase.yaw) * (1 - Math.exp(-3.2 * dt)));
    // look into the turn: lateral offset ∝ yaw rate
    const latT = clamp(fin(state.yawRate) * (1.5 + 0.2 * v), -2.5, 2.5);
    chase.lat += (latT - chase.lat) * (snap ? 1 : 1 - Math.exp(-3 * dt));
    const wantPos = chaseWant(state, tmp, chase._look || (chase._look = new THREE.Vector3()));
    if (snap || !chase.ok) { chase.pos.copy(wantPos); chase.look.copy(chase._look); chase.ok = true; }
    else {
      chase.pos.lerp(wantPos, 1 - Math.exp(-7 * dt));
      chase.look.lerp(chase._look, 1 - Math.exp(-11 * dt));
      // never behind the wall even while lerping: re-check the actual position
      const dx = chase.pos.x - state.x, dz = chase.pos.z - state.z, dl = Math.hypot(dx, dz);
      if (dl > 0.2) {
        const b = blockedAt(state.x, state.z, dx / dl, dz / dl, dl + 0.5, fin(state.y) + 0.6);
        if (b - 0.4 < dl) { const s = Math.max(0.8, b - 0.4) / dl; chase.pos.x = state.x + dx * s; chase.pos.z = state.z + dz * s; }
      }
    }
    head.set(state.x, fin(state.y) + 1.5, state.z);
    clearTerrain(chase.pos, head);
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
    if (model?.getEye) model.getEye(tmp);
    else tmp.set(state.x - Math.sin(h) * 0.08, fin(state.y) + 1.62, state.z + Math.cos(h) * 0.08);
    if (!Number.isFinite(tmp.x + tmp.y + tmp.z)) tmp.set(state.x, fin(state.y) + 1.6, state.z);
    if (snap || !fp.ok) { fp.pos.copy(tmp); fp.ok = true; }
    else fp.pos.lerp(tmp, 1 - Math.exp(-25 * dt)); // damp pedalling bob a little
    FP.pos.copy(fp.pos);
    const rollT = -fin(state.lean) * 0.55;
    fp.roll += (rollT - fp.roll) * (snap ? 1 : 1 - Math.exp(-8 * dt));
    eul.set(clamp(fin(state.pitch), -0.6, 0.6) * 0.7 - 0.27, -h - clamp(fin(state.steer), -1, 1) * 0.12, fp.roll, 'YXZ');
    FP.quat.setFromEuler(eul);
    FP.fov = baseFov + 12;
    return FP;
  }

  // ------------------------------------------------------------------ cinematic
  const cin = { a: 0, t: 0, center: new THREE.Vector3(), pos: new THREE.Vector3(), ok: false, dist: 8 };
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
    cin.dist = dMax < cin.dist || snap || !cin.ok ? dMax : cin.dist + (dMax - cin.dist) * 0.05;
    const hgt = 1.0 + 1.6 * (0.5 + 0.5 * Math.sin(cin.t * 0.07 + 1));
    cin.pos.set(cin.center.x + dx * cin.dist, cin.center.y + hgt, cin.center.z + dz * cin.dist);
    head.set(state.x, fin(state.y) + 1.5, state.z);
    clearTerrain(cin.pos, head);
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

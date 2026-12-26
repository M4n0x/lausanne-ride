// Free flight: W A S D along the view, E / Q (or Space) up and down, Shift faster, the wheel changes the speed, the mouse looks around.
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);
const MIN = 1, MAX = 200, OVER = 0.35; // m/s; m over the ground at least

const T = {};
/** Highest thing to stand on that is not over the camera: tunnel floor, deck or ground. */
const floorUnder = (world, x, y, z) => (world.tunnelAt(x, z, y, T) ? T.floor : world.groundAt(x, z, y, T).y);

/**
 * Height after a step from (x0, y0, z0) to (x, y, z): never through the ground from above. A mouth of a tunnel or a stairway is open:
 * there the hill stands up like a wall, or a tunnel floor is below. Who is under the ground anyhow moves freely.
 */
export function glide(world, x0, y0, z0, x, y, z) {
  const was = floorUnder(world, x0, y0, z0);
  if (y0 < was + OVER - 0.05) return y;
  const g = floorUnder(world, x, Math.min(y0, y), z), hill = g - was > 2.5 && Math.hypot(x - x0, z - z0) < 2.5;
  return hill ? y : Math.max(y, g + OVER);
}

export function createFlight(ctx, { typing }) {
  const { camera, collision, heightfield: hf, renderer } = ctx, canvas = renderer.domElement;
  const down = new Set(), v = { x: 0, y: 0, z: 0 };
  let on = false, speed = 14, yaw = 0, pitch = 0, drag = null;

  const has = (...k) => k.some((c) => down.has(c));
  const locked = () => document.pointerLockElement === canvas;
  const look = (dx, dy) => {
    const k = 0.0022 * (camera.fov / 60);
    yaw += dx * k;
    pitch = Math.max(-1.55, Math.min(1.55, pitch - dy * k));
  };
  function lock() { if (on && !locked()) try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here: drag instead */ } }
  const free = () => { if (locked()) document.exitPointerLock(); };

  const onDown = (e) => {
    if (!on || !KEYS.has(e.code) || typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    down.add(e.code);
  };
  const onUp = (e) => down.delete(e.code);
  const onMove = (e) => {
    if (!on) return;
    if (locked()) look(e.movementX, e.movementY);
    else if (drag) {
      drag.far += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (drag.far > 4) look(-e.movementX, -e.movementY); // hold the picture and pull it
    }
  };
  const onPress = (e) => { if (on && e.button === 0 && !locked()) drag = { far: 0 }; };
  const onRelease = () => { if (drag && drag.far <= 4) lock(); drag = null; };
  const onWheel = (e) => { if (on) { e.preventDefault(); speed = Math.max(MIN, Math.min(MAX, speed * Math.exp(-Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 60) * 0.18))); } };
  const clear = () => { down.clear(); drag = null; };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', clear);
  document.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onPress);
  window.addEventListener('mouseup', onRelease);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const dir = () => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
  const floor = (x, y, z) => floorUnder(collision, x, y, z);

  function place(p, d) {
    camera.position.set(p.x, p.y, p.z);
    yaw = Math.atan2(d.x, -d.z);
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    v.x = v.y = v.z = 0;
    aim();
  }
  function aim() {
    const p = camera.position, d = dir();
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x + d.x, p.y + d.y, p.z + d.z);
    camera.updateMatrixWorld();
    const gy = hf.getHeight(p.x, p.z), agl = Math.max(0, p.y - gy), ahead = Math.min(500, pitch < -0.05 ? agl / Math.tan(-pitch) : 8 + agl), h = Math.hypot(d.x, d.z) || 1;
    const fx = p.x + (d.x / h) * ahead, fz = p.z + (d.z / h) * ahead;
    ctx.focus.set(fx, hf.getHeight(fx, fz), fz); // shadows and fine detail go where one looks
  }

  return {
    get on() { return on; },
    get speed() { return speed * (has('ShiftLeft', 'ShiftRight') ? 5 : 1); },
    get yaw() { return yaw; },
    get above() { return camera.position.y - floor(camera.position.x, camera.position.y, camera.position.z); },
    lock, free, clear, place,
    start() {
      on = true; clear();
      const e = camera.matrixWorld.elements;
      place(camera.position.clone(), { x: -e[8], y: -e[9], z: -e[10] });
    },
    stop() { on = false; clear(); free(); },
    update(dt) {
      const f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), r = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'), u = has('KeyE', 'Space') - has('KeyQ');
      const d = dir(), s = this.speed, n = Math.hypot(f, r, u) || 1, k = 1 - Math.exp(-dt * 9), p = camera.position;
      if (f || r || u) camera.fov !== 60 && (camera.fov += (60 - camera.fov) * k, camera.updateProjectionMatrix());
      v.x += (((d.x * f + Math.cos(yaw) * r) / n) * s - v.x) * k;
      v.y += (((d.y * f + u) / n) * s - v.y) * k;
      v.z += (((d.z * f + Math.sin(yaw) * r) / n) * s - v.z) * k;
      const x0 = p.x, y0 = p.y, z0 = p.z;
      p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
      p.y = glide(collision, x0, y0, z0, p.x, p.y, p.z);
      aim();
    },
  };
}

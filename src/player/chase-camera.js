// TEMPORARY chase camera (wave 1). Same interface as the wave-2 rig:
//   createChaseCamera(ctx) -> { update(dt, state), setMode(m), cycle(), snap(state) }
// `state` is the player's render state (interpolated x, y, z, heading + physics fields).
// - smooth yaw lag behind the bike, distance/height grow a little with speed
// - pulled in when a wall/building is between bike and camera (collision.raycast)
// - never below the ground at the camera position (terrain and decks) + 0.6 m
// - snaps when the target is far away (first frame, teleport, respawn)

const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export function createChaseCamera(ctx) {
  const { THREE, camera, collision, heightfield } = ctx;
  const pos = new THREE.Vector3();
  const want = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lookWant = new THREE.Vector3();
  let yaw = null;
  let mode = 'chase';
  const G = {};

  const TU = {};
  function groundY(x, z, y) {
    if (collision?.tunnelAt?.(x, z, y, TU)) return TU.floor; // w13: inside a road tunnel
    const t = heightfield.getHeight(x, z);
    const g = collision ? collision.groundAt(x, z, y, G).y : t;
    return Math.max(t, g);
  }

  function target(state, outPos, outLook) {
    const v = Math.abs(state.speed || 0);
    const dist = mode === 'far' ? 11 + 0.2 * v : 5.2 + 0.12 * v;
    const height = mode === 'far' ? 4.5 : 2.0 + 0.035 * v;
    const bx = -Math.sin(yaw), bz = Math.cos(yaw); // behind the bike
    let d = dist;
    if (collision) {
      const hit = collision.raycast(state.x, state.z, bx, bz, dist + 0.5, state.y + 0.5);
      if (hit) d = Math.max(1.4, Math.min(dist, hit.dist - 0.4));
    }
    outPos.set(state.x + bx * d, state.y + height * (0.6 + 0.4 * (d / dist)), state.z + bz * d);
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    outLook.set(state.x + fx * 2.5, state.y + 1.25, state.z + fz * 2.5);
  }

  function clampGround(p) {
    const gy = groundY(p.x, p.z, p.y) + 0.6;
    if (p.y < gy) p.y = gy;
    if (collision?.tunnelAt?.(p.x, p.z, p.y, TU) && p.y > TU.ceil - 0.3) p.y = Math.max(TU.floor + 0.6, TU.ceil - 0.3);
  }

  function snap(state) {
    yaw = state.heading;
    target(state, pos, look);
    clampGround(pos);
    camera.position.copy(pos);
    camera.lookAt(look);
  }

  return {
    snap,
    setMode(m) { mode = m; },
    cycle() { mode = mode === 'chase' ? 'far' : 'chase'; },
    update(dt, state) {
      if (yaw === null) { snap(state); return; }
      // yaw follows the heading (not while rolling backwards: no spinning camera)
      if ((state.speed || 0) > -0.2) yaw += wrap(state.heading - yaw) * (1 - Math.exp(-3.5 * dt));
      yaw = wrap(yaw);
      target(state, want, lookWant);
      if (pos.distanceToSquared(want) > 60 * 60) { snap(state); return; }
      const k = 1 - Math.exp(-7 * dt);
      pos.lerp(want, k);
      look.lerp(lookWant, 1 - Math.exp(-12 * dt));
      clampGround(pos);
      camera.position.copy(pos);
      camera.lookAt(look);
    },
  };
}

export default createChaseCamera;

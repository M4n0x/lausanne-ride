// STUB player — owned by the "bike" agent (wave 1), who replaces it with real physics,
// model and camera rig. Contract (see ARCHITECTURE.md "Player contract"):
//   createPlayer(ctx, spawn) -> { state, position (THREE.Vector3), object3D, input,
//                                 update(dt), setActive(bool), teleport(x, z, heading) }
import { headingToDir } from '../core/geo.js';

export async function createPlayer(ctx, spawn) {
  const { THREE, scene, camera, collision } = ctx;
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 1.7), new THREE.MeshStandardMaterial({ color: 0xe3262f }));
  body.position.y = 0.8;
  body.castShadow = true;
  group.add(body);
  scene.add(group);

  const state = { x: spawn.x, z: spawn.z, y: 0, heading: spawn.heading ?? 0, speed: 0 };
  state.y = collision.groundAt(state.x, state.z, Infinity).y;
  const input = { throttle: 0, steer: 0, brake: false, boost: false };
  const keys = new Set();
  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  let active = false;
  const position = new THREE.Vector3(state.x, state.y, state.z);
  const camTarget = new THREE.Vector3();
  const tmp = {};

  return {
    state, position, object3D: group, input, inputOverride: null,
    setActive(v) { active = v; },
    teleport(x, z, heading = 0) {
      Object.assign(state, { x, z, heading, speed: 0 });
      state.y = collision.groundAt(x, z, Infinity).y;
    },
    update(dt) {
      if (active) {
        if (!this.inputOverride) {
          input.throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
          input.steer = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        } else Object.assign(input, this.inputOverride);
        state.speed = Math.max(-3, Math.min(12, (state.speed + input.throttle * 5 * dt) * 0.995));
        state.heading += input.steer * 1.5 * dt * Math.min(1, Math.abs(state.speed) / 3);
        const d = headingToDir(state.heading);
        let nx = state.x + d.x * state.speed * dt;
        let nz = state.z + d.z * state.speed * dt;
        const g = collision.groundAt(nx, nz, state.y);
        if (g.y - state.y > 0.6) { state.speed = 0; nx = state.x; nz = state.z; }
        const c = collision.collide(nx, nz, 0.45, state.y, tmp);
        state.x = c.x; state.z = c.z;
        state.y = collision.groundAt(state.x, state.z, state.y).y;
        const dir = headingToDir(state.heading);
        camTarget.set(state.x - dir.x * 7, state.y + 3.2, state.z - dir.z * 7);
        camera.position.lerp(camTarget, 1 - Math.exp(-dt * 6));
        camera.lookAt(state.x + dir.x * 4, state.y + 1.2, state.z + dir.z * 4);
      }
      group.position.set(state.x, state.y, state.z);
      group.rotation.y = -state.heading;
      position.copy(group.position);
    },
  };
}

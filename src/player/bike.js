// Player: keyboard/autopilot input → fixed-step bike physics → model + camera. Owner: bike agent.
// Contract (ARCHITECTURE §5.5):
//   createPlayer(ctx, spawn) -> { state, position (THREE.Vector3), object3D, input, inputOverride,
//                                 update(dt), setActive(bool), teleport(x, z, heading) }
//   extras: respawn(reason), model, cameraRig, renderState, keyboard
//   held() → true keeps the rider where they are (noelie: a first ride starts with the bell); wants = they pedal all the same
//
// Physics: src/physics/bike-physics.js, fixed 1/120 s steps with an accumulator (max 8 steps per
// frame, the rest is dropped so a hidden tab can't explode), rendered with interpolation between
// the last two steps. Events: 'player:splash' {x, z}, 'player:respawn' {x, z, reason}.
//
// WAVE-2 INTEGRATION POINTS (no edit of this file needed — they're picked up automatically):
//   src/player/bike-model.js  export function createBikeModel(THREE) -> { object3D, update(state, dt), dispose?() }
//       object3D origin = tyre contact point midway between the wheels, facing −z.
//       This file sets object3D.position + rotation.y = −heading; the model animates the rest from
//       state (pitch: rotation.x = +pitch; lean: rotation.z = −lean; wheels: rotation.x = −wheelAngle;
//       cranks: pedalPhase; also steer, speed, grounded, splashed, boosting, pedalling,
//       pushing (rider walks the bike: too steep to ride / steps), braking (brake key, S while
//       rolling, or dragging the brakes on a steep descent), recovered (count of fall-through fixes)).
//   renderState.y is the VISUAL height: physics y + a decaying kerb offset (state.yVisOffset), so
//   kerbs / steps / deck joints don't pop the model or the camera. renderState.yPhysics = exact y.
//   src/player/camera-rig.js  export function createCameraRig(ctx) -> { update(dt, state), setMode(m), cycle(), snap?(state) }
//       `state` = renderState (interpolated x, y, z, heading + every physics field).
//   Until those files exist: placeholder-model.js + chase-camera.js (same interfaces).
import { castUpTo } from '../world/sky/casters.js';
import { createBikeState, stepBike, respawnBike, placeBike, STEP } from '../physics/bike-physics.js';
import { createKeyboard, stay } from './input.js';
import { createMarks } from './marks.js';
import { listen } from './secret.js';
import { createPlaceholderModel } from './placeholder-model.js';
import { createChaseCamera } from './chase-camera.js';

const MAX_STEPS_PER_FRAME = 8;

// Optional wave-2 modules: Vite resolves this glob at build time (empty object if the files don't exist).
const OPTIONAL = import.meta.glob(['./bike-model.js', './camera-rig.js']);

async function optional(ctx, path, name) {
  const load = OPTIONAL[path];
  if (!load) return null;
  try {
    const mod = await load();
    return typeof mod[name] === 'function' ? mod[name] : null;
  } catch (err) {
    console.warn(`[player] ${path} failed, using placeholder`, err);
    (window.__game?.errors || []).push(`player ${path}: ${err.message}`);
    return null;
  }
}

const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

export async function createPlayer(ctx, spawn) {
  const { THREE, scene, collision, events } = ctx;

  const createModel = (await optional(ctx, './bike-model.js', 'createBikeModel')) || createPlaceholderModel;
  const createRig = (await optional(ctx, './camera-rig.js', 'createCameraRig')) || createChaseCamera;

  const state = createBikeState(spawn, collision);
  const prev = { x: state.x, y: state.y, z: state.z, heading: state.heading, yOff: state.yVisOffset || 0 };
  const renderState = { ...state };

  const root = new THREE.Group();
  root.name = 'player';
  const model = createModel(THREE);
  root.add(model.object3D);
  model.object3D.traverse((o) => { if (o.isMesh && o.castShadow) castUpTo(ctx, o, 0); });   // rider and bike stand in the finest shadow map while riding
  scene.add(root);
  const marks = createMarks(THREE), rear = new THREE.Vector3();
  scene.add(marks.mesh);

  const cameraRig = createRig(ctx);
  const keyboard = createKeyboard(window);
  const input = { throttle: 0, steer: 0, brake: false, boost: false };
  const position = new THREE.Vector3(state.x, state.y, state.z);
  let active = false, hop = false, hopping = false; // hop: asked for, until a physics step has taken it (fast screens draw pictures without one)
  let acc = 0;
  let noInterp = true;

  function emit(ev, reason) {
    if (ev === 'splash') events.emit('player:splash', { x: state.x, z: state.z });
    else if (ev === 'respawn') events.emit('player:respawn', { x: state.x, z: state.z, reason: reason || 'water' });
  }

  function savePrev() { prev.x = state.x; prev.y = state.y; prev.z = state.z; prev.heading = state.heading; prev.yOff = state.yVisOffset || 0; }

  function syncRender(a) {
    Object.assign(renderState, state);
    renderState.x = prev.x + (state.x - prev.x) * a;
    renderState.yPhysics = prev.y + (state.y - prev.y) * a;
    renderState.y = renderState.yPhysics + prev.yOff + ((state.yVisOffset || 0) - prev.yOff) * a; // kerb filter
    renderState.pushing = state.pushing === true;
    renderState.braking = state.braking === true;
    renderState.z = prev.z + (state.z - prev.z) * a;
    renderState.heading = wrapPi(prev.heading + wrapPi(state.heading - prev.heading) * a);
    root.position.set(renderState.x, renderState.y, renderState.z);
    root.rotation.y = -renderState.heading;
    position.copy(root.position);
  }

  const player = {
    state, position, object3D: root, input, inputOverride: null, held: null, wants: false, turbo: false,
    carried: null, // something carries rider and bike (the m2, world/metro/ride/): { place(dt, renderState), look(dt, renderState), stop() }; `state` waits where it was
    model, cameraRig, renderState, keyboard,

    setActive(v) {
      active = !!v;
      acc = 0; hop = false;
      if (active) keyboard.clear();
    },

    teleport(x, z, heading = 0) {
      this.carried?.stop();
      placeBike(state, collision, x, z, heading);
      acc = 0; savePrev(); noInterp = true;
      syncRender(1);
      cameraRig.snap?.(renderState);
    },

    respawn(reason = 'key') {
      this.carried?.stop();
      respawnBike(state, collision, reason);
      noInterp = true;
      emit('respawn', reason);
    },

    update(dt) {
      if (this.carried) {
        this.carried.place(dt, renderState);
        if (this.carried) {
          root.position.set(renderState.x, renderState.y, renderState.z); root.rotation.y = -renderState.heading; position.copy(root.position);
          model.update(renderState, dt); this.carried.look(dt, renderState);
          keyboard.clear(); acc = 0; noInterp = true;
          return;
        }
      }
      if (active) {
        const ov = this.inputOverride;
        if (ov && typeof ov === 'object') {
          input.throttle = ov.throttle ?? 0; input.steer = ov.steer ?? 0;
          input.brake = !!ov.brake; input.boost = !!ov.boost;
          if (ov.hop && !hopping) hop = true;
          hopping = !!ov.hop;
          keyboard.consume('KeyR'); keyboard.consume('Space');
        } else {
          keyboard.read(input);
          const held = !!this.held?.();
          this.wants = held && stay(input);
          if (keyboard.consume('KeyR') && !held) this.respawn('key');
          hop = (keyboard.consume('Space') || hop) && !held;
        }
        input.turbo = this.turbo;
        acc += Math.max(0, dt || 0);
        let n = 0;
        while (acc >= STEP && n < MAX_STEPS_PER_FRAME) {
          savePrev();
          input.hop = hop; hop = false;
          const ev = stepBike(state, input, STEP, collision);
          if (ev === 'respawn') noInterp = true;
          if (ev) emit(ev);
          acc -= STEP; n++;
        }
        if (acc >= STEP) acc = 0; // fell behind (hidden tab, slow frame): drop, don't spiral
      }
      if (noInterp) { savePrev(); noInterp = false; } // teleport / respawn: no smear between positions
      syncRender(acc / STEP);
      model.update(renderState, dt);
      if (model.getRear) { marks.roll(state.skid > 0.3 && state.grounded ? model.getRear(rear) : root.position, state.grounded && state.skid > 0.3 ? state.skid : 0); marks.update(dt || 0); }
      if (active) cameraRig.update(dt, renderState);
    },
  };

  syncRender(1);
  model.update(renderState, 0);
  listen(ctx, player);
  return player;
}

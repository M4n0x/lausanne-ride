// Looking around: hold the mouse button and drag. How far the view is turned away from the ride, for all three cameras. Pure.
//   yaw > 0: to the right of the bike's heading, pitch > 0: up (rad). Standing, it stays; riding, it drifts back to the road.
const PER_PX = 0.0045;       // rad of view for a pixel of the mouse
const WAIT = 1.5, BACK = 1.7; // s after the last drag, then 1/s
const SOFT = 16;             // 1/s: the view follows the hand
const UP = 1.15, DOWN = -0.5, NECK = 1.9, NECK_UP = 1.28, NECK_DOWN = -0.75; // first person: the head turns, not the body; up a tower, down to the bar

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createLook() {
  let toYaw = 0, toPitch = 0, idle = 0;
  const look = {
    yaw: 0, pitch: 0, held: false,
    /** Somebody has looked up once: no need to say how. */
    knows: false,
    /** Somebody worth a closer look, { x, y, z } or null: the view settles on them when it is turned there. gaze: how much it has, 0..1 */
    focus: null, gaze: 0,
    hold() { look.held = true; },
    release() { look.held = false; idle = 0; },
    drag(dx, dy) { toYaw += dx * PER_PX; toPitch -= dy * PER_PX; idle = 0; },
    update(dt, speed = 0, { first = false } = {}) {
      const turn = Math.round(look.yaw / (2 * Math.PI)) * 2 * Math.PI; // a full turn is no turn
      if (turn) { look.yaw -= turn; toYaw -= turn; }
      if (first) toYaw = clamp(toYaw, -NECK, NECK);
      toPitch = clamp(toPitch, first ? NECK_DOWN : DOWN, first ? NECK_UP : UP);
      if (!look.held && (toYaw || toPitch) && Math.abs(speed) > 1 && (idle += dt) > WAIT) {
        const k = Math.exp(-BACK * dt);
        toYaw = Math.abs(toYaw) < 0.004 ? 0 : toYaw * k; toPitch = Math.abs(toPitch) < 0.004 ? 0 : toPitch * k;
      }
      const s = 1 - Math.exp(-SOFT * dt);
      look.yaw += (toYaw - look.yaw) * s; look.pitch += (toPitch - look.pitch) * s;
      if (!toYaw && Math.abs(look.yaw) < 1e-4) look.yaw = 0;
      if (!toPitch && Math.abs(look.pitch) < 1e-4) look.pitch = 0;
      if (look.pitch > 0.35) look.knows = true;
    },
    reset() { look.yaw = look.pitch = toYaw = toPitch = idle = 0; look.held = false; look.gaze = 0; },
  };
  return look;
}

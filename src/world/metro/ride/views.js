// Where one looks from on board (key C): out of one's own eyes (player/camera-rig.js carry()), from the middle of the saloon, from before the train. Pure (Node-safe).
// Dragging the mouse turns one round in the saloon; outside it moves the camera round the front, as far as tunnel and platforms leave room.
import { trackAt, LAST } from './line.js';
import { inWorld } from './aboard.js';

export const VIEWS = ['eyes', 'saloon', 'outside'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const AWAY = 6, ROOM = 1.25, PASS = 1.5;   // m before the nose; aside of the middle of the outer tracks; from the middle of a track on which the other trains come

/** car: placeCars()[0]; look: player/look.js → { pos, yaw, pitch, fov } */
export function saloonView(car, look) { const [x, y, z] = inWorld(car, 0.7, -2.4); return { pos: [x, y + 1.7, z], yaw: car.h - 0.15 + look.yaw, pitch: car.pitch + look.pitch - 0.12, fov: 60 }; }

/** the train on track k with its nose at s; → the same, and `s`: where along the line the camera is. The mouse moves it as it does behind the bike: to look right it goes left, to look down it goes up. */
export function outsideView(L, k, s, look) {
  const up = k ? -1 : 1, last = L.paths[k].length, nose = L.along(k, Math.min(s, last)) - (k ? Math.max(0, s - last) : 0), a = clamp(look.yaw * 0.66, -1.25, 1.25), first = L.rooms[0].s0 + 0.5;
  const room = k ? nose - first : LAST - nose, end = ease(clamp((10 - room) / 6, 0, 1)); // before the wall at the end of the line it steps aside, onto the other track, where no train comes
  const at = nose + up * Math.min(AWAY * Math.max(0.5, Math.cos(a)), room), S = Math.max(0, at), own = trackAt(L, S, k), other = trackAt(L, S, 1 - k), to = Math.sign(other - own), gap = Math.abs(other - own);
  let lo = -Infinity, hi = Infinity; // room all the way to the front
  for (const q of [S - 3, S, S + 3, nose]) { const T = L.tracks(Math.max(0, q)); lo = Math.max(lo, Math.min(...T) - ROOM); hi = Math.min(hi, Math.max(...T) + ROOM); }
  if (gap > 0.6) { const near = own + to * Math.max(0, gap - PASS); if (to > 0) hi = near; else lo = near; }
  const o = mix(clamp(own + (k ? 1 : -1) * 1.2 + AWAY * Math.sin(a) * up, lo, hi), 3.3, end);
  const free = Math.max(0, ...L.open.map(([p, q]) => Math.min(at - p, q - at))), top = mix(3.45, 8.5, ease(clamp((free - 2) / 10, 0, 1))), y = mix(clamp(2.2 - 9 * look.pitch, 1, top), 2, end);
  const pos = L.point(at, o, y), aim = L.point(nose - up * 1.5, trackAt(L, Math.max(0, nose), k), 1.75), d = aim.map((v, i) => v - pos[i]);
  return { pos, yaw: Math.atan2(d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])), fov: mix(52, 62, end), s: at };
}

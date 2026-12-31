// Rooms: halls under a roof that one can ride into (w29). The sky map (visibility.js) knows the town from above only and finds no light under a roof: in the great hall of the station rider and
// people were black figures before bright walls. A layer names its rooms, `rooms: [{ ring, light }]`: four corners [x, z], convex, and how much of the light below there is (0 … 1). In there
// everything gets that light instead of the sky's, up to 6 m over the floor (higher up it turns into the light of the map), and within about a metre at the doors.
// Node-safe: src/world/hero-gare/hall-light.js lays the light of its walls over this one.

/** What a white wall shows in a room: light of lamps and high windows, a little warm; `up` more on faces that look up, as much less on those that look down. */
const TINT = [1.03, 1, 0.94], SIDE = 0.145, UP = 0.055;
export const roomLight = (n) => TINT.map((t) => t * (SIDE + UP * n[1]));

/** What glass and steel mirror in a room: a wall of stone in that light. */
export const ROOM_MIRROR = roomLight([1, 0, 0]).map((l) => l * 0.55);

/** The same for the light chunk (chunks.js), which counts π times as much; n = GLSL name of the direction. */
export const roomGlsl = (n) => `vec3( ${TINT.map((t) => (t * Math.PI).toFixed(4)).join(', ')} ) * ( ${SIDE.toFixed(4)} + ${UP.toFixed(4)} * ${n}.y )`;

/** Edges of all rooms, four each, [a, b, c]: a·x + b·z − c = metres inside of that edge; their light; their ceilings. */
export function roomEdges(layers) {
  const edges = [], light = [], tops = [];
  for (const r of Object.values(layers ?? {}).flatMap((l) => l?.rooms ?? [])) {
    if (r.ring.length !== 4) throw new Error('[sky] a room has four corners');
    const m = [0, 1].map((k) => r.ring.reduce((t, p) => t + p[k] / 4, 0));
    r.ring.forEach(([x, z], i) => { const [p, q] = r.ring[(i + 1) % 4], l = Math.hypot(p - x, q - z), a = (z - q) / l, b = (p - x) / l, c = a * x + b * z, s = a * m[0] + b * m[1] > c ? 1 : -1; edges.push([a * s, b * s, c * s]); });
    light.push(r.light ?? 1); tops.push(r.top ?? Infinity);
  }
  return { edges, light, tops };
}

const DEEP = 3; // m behind the door
/** How far a camera is in one of the rooms (roomEdges), 0 … 1: the picture is exposed for its walls there (src/render/settings.js, roomKey). Under its ceiling only. */
export function roomShare({ edges, tops }, x, y, z) {
  let share = 0;
  tops.forEach((top, k) => { if (y < top) share = Math.max(share, Math.min(1, ...edges.slice(4 * k, 4 * k + 4).map(([a, b, c]) => (a * x + b * z - c) / DEEP))); });
  return share;
}

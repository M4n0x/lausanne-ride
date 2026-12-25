// Which hedges, bushes and plants are drawn (w19, perf). Those that cast come first, whichever way they lie; of the others only what is in the
// picture until the next look. Node-safe.
const TURN = Math.acos(0.985), SPARE = 0.06;   // rad: after so much of a turn they are picked anew

/** Half the width of the picture as an angle on the map, `pitch` = the y of the unit vector the camera looks along; Math.PI: all round (it looks down). */
export function halfView(fov, aspect, pitch) {
  const v = Math.tan(fov * Math.PI / 360), front = Math.sqrt(Math.max(0, 1 - pitch * pitch)) - v * Math.abs(pitch);
  return front < 0.15 ? Math.PI : Math.atan(v * aspect / front);
}

/** Has the camera moved or turned so far since `last` { x, z, dx, dz, half } that they must be picked anew? */
export const stale = (last, x, z, dx, dz, half, move) => !last || Math.hypot(x - last.x, z - last.z) >= move || dx * last.dx + dz * last.dz < 0.985 || half > last.half + SPARE / 2;

/**
 * near: [{ d, x, z, r, … }] = distance, middle and half length of all within reach. view: { x, z, dx, dz (unit vector on the map), half }.
 * → { list, shadow }: what is drawn, the nearest first; the first `shadow` of them cast (d <= cast)
 */
export function pickInView(near, view, { cast, move, most }) {
  const wide = view.half + TURN + SPARE, list = near.filter(({ d, x, z, r }) => {
    if (d <= cast || wide >= Math.PI) return true;
    const s = r + move;
    if (d <= s) return true;
    return Math.acos(Math.max(-1, Math.min(1, ((x - view.x) * view.dx + (z - view.z) * view.dz) / d))) < wide + Math.asin(s / d);
  }).sort((a, b) => a.d - b.d).slice(0, most);
  return { list, shadow: list.findLastIndex((q) => q.d <= cast) + 1 };
}

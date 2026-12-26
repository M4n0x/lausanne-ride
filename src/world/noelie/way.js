// Where a place is, seen from the rider. Pure.
export function wayTo(me, p) {
  const dx = p.x - me.x, dz = p.z - me.z, a = Math.atan2(dx, -dz) - me.heading;
  return { distance: Math.hypot(dx, dz), angle: Math.atan2(Math.sin(a), Math.cos(a)) };
}
export const side = (angle) => (Math.abs(angle) < 0.8 ? 'ahead' : Math.abs(angle) > 2.3 ? 'behind' : angle < 0 ? 'left' : 'right');

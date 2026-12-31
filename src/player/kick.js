// What braking and landing do to a head on a neck: a nod and a dip that swing out. For the camera (camera-rig.js). Pure.
//   nod: 0..≈1.2, forward and down while the bike slows down hard; sink: m, down after a landing
const NOD = { w: 11, z: 0.62 }, SINK = { w: 13, z: 0.5 }; // 1/s, damping (1: does not swing)
const HARD = 7;      // m/s², a full brake
const LAND = 0.32;   // m/s the head goes down for each m/s of the landing…
const LAND_MAX = 2.2; // …at most
const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const spring = (s, to, { w, z }, dt) => { for (let n = Math.ceil(dt * 120), h = dt / n; n-- > 0;) { s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; } };

export function createKick() {
  const nod = { x: 0, v: 0 }, sink = { x: 0, v: 0 }, calm = still(); let speed = null, slows = 0, landings = null;
  return {
    get nod() { return nod.x; },
    get sink() { return sink.x; },
    update(dt, state) {
      if (!(dt > 0) || calm) return;
      const v = Number.isFinite(state.speed) ? state.speed : 0, a = speed === null ? 0 : (speed - v) / dt; speed = v;
      // only what the brakes take: a wall is a knock, no nod; brakes dragging down a steep street slow nothing down
      slows += ((state.braking && a > 0 && a < 40 ? Math.min(1, a / HARD) : 0) - slows) * (1 - Math.exp(-25 * dt));
      spring(nod, slows, NOD, dt);
      if (landings !== null && state.landings > landings) sink.v -= Math.min(LAND_MAX, LAND * (state.landV || 0));
      landings = state.landings ?? 0;
      spring(sink, 0, SINK, dt);
    },
    reset() { nod.x = nod.v = sink.x = sink.v = slows = 0; speed = null; landings = null; },
  };
}

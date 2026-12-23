// Headless: ride into all 6 mouths (as probe-tunnel.mjs) with the real bike physics; plus a ride over the top.
import { loadWorld } from '../../../src/robot/load-world.js';
import { createBikeState, stepBike, placeBike, STEP } from '../../../src/physics/bike-physics.js';
const { world, colliders } = await loadWorld();
console.log('walls colliders', JSON.stringify(colliders.walls));
const mouths = [
  ['barre-east', [178.3, -1261.7], [123.7, -1264.6]], ['barre-west', [123.7, -1264.6], [178.3, -1261.7]],
  ['fraisse-north', [-571.6, -305.5], [-543.0, -350.6]], ['fraisse-south', [-543.0, -350.6], [-571.6, -305.5]],
  ['ouchy-north', [-69.7, -151.9], [-83.6, -117.0]], ['ouchy-south', [-83.6, -117.0], [-69.7, -151.9]],
];
for (const [name, m, o] of mouths) {
  const dx = o[0] - m[0], dz = o[1] - m[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  const st = createBikeState({ x: m[0] - tx * 12, z: m[1] - tz * 12, heading: Math.atan2(tx, -tz) }, world);
  const row = [];
  let t = 0;
  for (let i = 0; i < 40 * 60; i++) {
    stepBike(st, { throttle: 1, steer: 0, brake: false }, STEP, world); t += STEP;
    if (i % 240 === 239) row.push([st.lastHit?.id ?? "", +(((st.x - m[0]) * tx + (st.z - m[1]) * tz)).toFixed(1), +st.y.toFixed(2), +st.speed.toFixed(1)]);
  }
  const exit = row.find((r) => r[1] > L + 3);
  console.log(name.padEnd(14), 'L', L.toFixed(1), exit ? 'EXIT' : 'NO-EXIT', JSON.stringify(row));
}

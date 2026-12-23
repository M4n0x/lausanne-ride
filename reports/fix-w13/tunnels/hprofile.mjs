// Heightfield + groundAt along each barrel axis, 6 m beyond each mouth.
import { loadWorld } from '../../../src/robot/load-world.js';
const { world, heightfield: hf } = await loadWorld();
const B = [['barre', [178.3, -1261.7], [123.7, -1264.6]], ['fraisse', [-571.6, -305.5], [-543.0, -350.6]], ['ouchy', [-69.7, -151.9], [-83.6, -117.0]]];
for (const [n, a, b] of B) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const row = [];
  for (let s = -8; s <= L + 8; s += 2) {
    const x = a[0] + dx * s / L, z = a[1] + dz * s / L;
    const g = world.groundAt(x, z, 1e9, {});
    row.push(`${s.toFixed(0)}:${hf.getHeight(x, z).toFixed(1)}`);
  }
  console.log(n, L.toFixed(1), row.join(' '));
}

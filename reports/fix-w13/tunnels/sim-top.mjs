// Headless: ride every non-tunnel way that crosses a tunnel axis, over the top, both ways; the bike must stay
// on the terrain (y ≈ heightfield), never drop to the tunnel floor.
import { loadWorld } from '../../../src/robot/load-world.js';
import { createBikeState, stepBike, STEP } from '../../../src/physics/bike-physics.js';
const { world, roads, heightfield: hf } = await loadWorld();
const segX = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]; const den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null; };
let bad = 0, n = 0;
for (const T of world.tunnels) {
  const P = T.points;
  for (const w of roads.ways) {
    if (w.tunnel || w.area || w.kind === 'steps') continue;
    const m = w.pts.length / 2;
    for (let i = 0; i + 1 < m; i++) {
      const a = [w.pts[2 * i], w.pts[2 * i + 1]], b = [w.pts[2 * i + 2], w.pts[2 * i + 3]];
      let hit = null;
      for (let k = 0; k + 1 < P.length && !hit; k++) hit = segX(a, b, [P[k].x, P[k].z], [P[k + 1].x, P[k + 1].z]);
      if (!hit) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      for (const dir of [1, -1]) {
        const st = createBikeState({ x: hit[0] - ux * dir * 10, z: hit[1] - uz * dir * 10, heading: Math.atan2(ux * dir, -uz * dir) }, world);
        let minDy = Infinity, maxDrop = 0;
        for (let j = 0; j < 8 * 120; j++) {
          stepBike(st, { throttle: 0.6, steer: 0, brake: false }, STEP, world);
          const dy = st.y - hf.getHeight(st.x, st.z);
          if (dy < minDy) minDy = dy;
          if (Math.hypot(st.x - hit[0], st.z - hit[1]) < 4) maxDrop = Math.max(maxDrop, -dy);
        }
        const ok = minDy > -0.6; n++; if (!ok) bad++;
        console.log(hit.map((v) => v.toFixed(1)).join(','), Math.atan2(ux * dir, -uz * dir).toFixed(2), T.id, w.id, w.kind, (w.name || '').padEnd(24), dir, ok ? 'ok ' : 'BAD', 'min y-terrain', minDy.toFixed(2), 'onDeck', st.onDeck, st.surface);
      }
    }
  }
}
console.log(`${n} crossings, ${bad} bad`);

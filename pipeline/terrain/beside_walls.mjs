// beside_walls.mjs <out>: every corner of the 2 m grid within 3.3 m of a wall as the game has it (the ground cut and settled along the walls):
// x, z, height, side (m from the nearest wall, + on its low side), foot and top of that wall, as Float32. For beside_walls.py.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../../src/robot/load-world.js';
import { parseWalls, WALLS_FILE } from '../../src/world/walls/format.js';

const { heightfield: hf } = await loadWorld(), NEAR = 3.3, best = new Map();
for (const w of parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`../../public/data/${WALLS_FILE}`, import.meta.url)))))) {
  if (w.kind === 'portal' || w.kind === 'barrel') continue;
  for (let n = 0; n + 1 < w.pts.length; n++) {
    const a = w.pts[n], b = w.pts[n + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    if (L < 1e-3) continue;
    const from = (v, o) => Math.max(0, Math.ceil((v - NEAR - o) / hf.res)), to = (v, o, m) => Math.min(m - 1, Math.floor((v + NEAR - o) / hf.res));
    for (let j = from(Math.min(a.z, b.z), hf.z0); j <= to(Math.max(a.z, b.z), hf.z0, hf.rows); j++) for (let i = from(Math.min(a.x, b.x), hf.x0); i <= to(Math.max(a.x, b.x), hf.x0, hf.cols); i++) {
      const x = hf.x0 + i * hf.res - a.x, z = hf.z0 + j * hf.res - a.z, t = Math.max(0, Math.min(1, (x * dx + z * dz) / L / L)), d = Math.hypot(t * dx - x, t * dz - z), k = j * hf.cols + i;
      if (d > NEAR || best.get(k)?.[0] <= d) continue;
      best.set(k, [d, x + a.x, z + a.z, hf.data[k], (Math.sign((z * dx - x * dz) * w.side) || 1) * d, a.yb + 0.4 + t * (b.yb - a.yb), a.yt + t * (b.yt - a.yt)]);
    }
  }
}
fs.writeFileSync(process.argv[2], Buffer.from(new Float32Array([...best.values()].flatMap((v) => v.slice(1))).buffer));

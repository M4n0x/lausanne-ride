// Where a thing may hang on a house (objects.py): stdin [[x, z, nx, nz, y0, h, half width]], stdout { walls: [distance of the drawn wall along the normal, or null],
// shops: the same for the shop windows, gates: [[x0, z0, x1, z1]] of the garage gates and open mouths }. A wall counts only where it is flat behind the whole thing.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseShopfronts } from '../../src/world/buildings/shopfronts.js';
import { wallProbe } from '../buildings/wall_probe.mjs';

const hf = await Heightfield.load(), front = await wallProbe();
const raw = zlib.gunzipSync(fs.readFileSync(new URL('../../public/data/buildings/shopfronts.bin.gz', import.meta.url)));
const panels = parseShopfronts(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const walls = JSON.parse(fs.readFileSync(0, 'utf8')).map(([x, z, nx, nz, y0, h, w]) => {
  const g = hf.getHeight(x + nx * 0.4, z + nz * 0.4), d = [];
  for (const u of [-w, 0, w]) for (const y of [y0 + 0.05, h - 0.05]) d.push(front(x - nz * u, g + y, z + nx * u, nx, nz));
  return d.every((v) => v !== null && Math.abs(v) < 0.6) && Math.max(...d) - Math.min(...d) < 0.06 ? +Math.max(...d).toFixed(3) : null;
});
process.stdout.write(JSON.stringify({ walls, shops: Array.from({ length: panels.n }, (_, i) => Array.from(panels.f.slice(7 * i, 7 * i + 4))), gates: [...panels.gates, ...panels.mouths].map((q) => [q.x0, q.z0, q.x1, q.z1]) }));

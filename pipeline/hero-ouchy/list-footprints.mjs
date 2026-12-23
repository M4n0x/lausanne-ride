// Dev helper: list building footprints in a bbox. node pipeline/hero-ouchy/list-footprints.mjs x0 z0 x1 z1
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
const [x0, z0, x1, z1] = process.argv.slice(2, 6).map(Number);
let buf = fs.readFileSync(new URL('../../public/data/buildings/footprints.bin.gz', import.meta.url));
if (buf[0] === 0x1f) buf = zlib.gunzipSync(buf);
const rings = parseFootprints(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
for (const r of rings) {
  const n = r.ring.length / 2;
  let cx = 0, cz = 0, a = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) a += (r.ring[2 * j] * r.ring[2 * i + 1] - r.ring[2 * i] * r.ring[2 * j + 1]) / 2;
  for (let i = 0; i < n; i++) { cx += r.ring[2 * i] / n; cz += r.ring[2 * i + 1] / n; }
  if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
  console.log(r.id, cx.toFixed(1), cz.toFixed(1), 'area', Math.abs(a).toFixed(0), 'y', r.yMin.toFixed(1), r.yMax.toFixed(1), 'n', n);
}

// The hard pieces of the measured ground cover as outlines, for relight.py: node pipeline/cover/pieces.mjs <cover.bin.gz>
// -> JSON [[number in the file, kind, [ring, …]] …], ring = [x, z, x, z …]
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KIND, parseCover } from '../../src/world/terrain/cover.js';

const buf = gunzipSync(readFileSync(process.argv[2])), { tiles } = parseCover(buf), P = buf.readUInt32LE(4), nth = new Map(), out = [];
for (let k = 0; k < P; k++) {
  const tile = buf[24 + k] | (buf[24 + P + k] << 8), i = nth.get(tile) ?? 0, p = tiles.get(tile)[i];
  nth.set(tile, i + 1);
  if (p.kind >= KIND.asphalt) out.push([k, p.kind, p.rings.map((r) => Array.from(r, (v) => Math.round(v * 100) / 100))]);
}
process.stdout.write(JSON.stringify(out));

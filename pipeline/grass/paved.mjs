#!/usr/bin/env node
// Where the roads layer draws a surface, for build_mask.py: no blade grows through a street, a pavement, a rounded corner or a path.
// The road mesh itself is drawn into a raster of 0.5 m cells (a cell counts when any of its four quarters has its middle on a triangle).
//   node pipeline/grass/paved.mjs   ->   data-raw/grass/paved.bin, 5000 x 6000 bytes, row 0 = north, x -1250..1250, z -1500..1500
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { buildRoads, decodeAreas } from '../../src/world/roads/build.js';
import { Heightfield } from '../../src/core/heightfield.js';

const root = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root)), json = (p) => JSON.parse(read(p));
const unzip = (p) => { const b = gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
/** -> the raster (test/greens.test.js draws it from the data of the game) */
export async function pavedRaster() {
  const hf = await Heightfield.load();
  const drawn = await buildRoads({
    roads: json('public/data/roads/roads.json'), render: json('public/data/roads/render.json'), bridges: json('public/data/roads/bridges.json'),
    areaData: decodeAreas(unzip('public/data/roads/areas.bin.gz')), hf, busStops: json('public/data/roads/busstops.json'),
    markings: JSON.parse(gunzipSync(read('public/data/roads/markings.json.gz'))),
  });

  const W = 5000, H = 6000, Q = 4;                 // quarters per metre: 0.25 m
  const out = new Uint8Array(W * H);
  let n = 0;
  for (const [name, { pos, idx, ni }] of Object.entries(drawn.geos)) {
    if (name === 'markings') continue;
    for (let i = 0; i < ni; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const ax = (pos[a] + 1250) * Q, az = (pos[a + 2] + 1500) * Q, bx = (pos[b] + 1250) * Q, bz = (pos[b + 2] + 1500) * Q, cx = (pos[c] + 1250) * Q, cz = (pos[c + 2] + 1500) * Q;
      const y = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]);
      if (y > hf.getHeight((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) + 1) continue;      // a bridge: the ground below keeps its grass (build_mask.py)
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (!area) continue;
      for (let v = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)); v <= Math.min(H * 2 - 1, Math.max(az, bz, cz) - 0.5); v++)
        for (let u = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); u <= Math.min(W * 2 - 1, Math.max(ax, bx, cx) - 0.5); u++) {
          const x = u + 0.5, z = v + 0.5;
          const p = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / area, q = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / area;
          if (p < 0 || q < 0 || p + q > 1) continue;
          const k = (v >> 1) * W + (u >> 1);
          if (!out[k]) { out[k] = 1; n++; }
        }
    }
  }
  return { out, n };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { out, n } = await pavedRaster();
  fs.mkdirSync(new URL('data-raw/grass/', root), { recursive: true });
  fs.writeFileSync(new URL('data-raw/grass/paved.bin', root), out);
  console.log(`paved: ${(n * 0.25 / 1e4).toFixed(1)} ha`);
}

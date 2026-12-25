#!/usr/bin/env node
// The surfaces the roads layer draws on the ground, as plain triangles, for pipeline/cover/build.py: what is drawn there is no lawn.
//   node pipeline/cover/surfaces.mjs <folder>   ->   surfaces.bin (streets, pavements, paths), squares.bin (paved squares, with the lawns cut
//   out of them): f32 x, z of three corners per triangle; bridges and paint left out
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildRoads, decodeAreas } from '../../src/world/roads/build.js';
import { Heightfield } from '../../src/core/heightfield.js';

const root = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root)), json = (p) => JSON.parse(read(p));
const unzip = (p) => { const b = gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const hf = await Heightfield.load();
const areaData = decodeAreas(unzip('public/data/roads/areas.bin.gz')), none = {};
const squares = [];
for (const [mat, a] of Object.entries(areaData)) {
  for (const i of a.idx) squares.push(a.xz[2 * i] / 20, a.xz[2 * i + 1] / 20);
  none[mat] = { ...a, xz: a.xz.slice(0, 0), idx: a.idx.slice(0, 0), ...(a.angle ? { angle: a.angle.slice(0, 0) } : {}) };
}
const drawn = await buildRoads({
  roads: json('public/data/roads/roads.json'), render: json('public/data/roads/render.json'), bridges: json('public/data/roads/bridges.json'),
  areaData: none, hf, busStops: json('public/data/roads/busstops.json'),
  markings: JSON.parse(gunzipSync(read('public/data/roads/markings.json.gz'))),
});
const out = [];
for (const [name, { pos, idx, ni }] of Object.entries(drawn.geos)) {
  if (name === 'markings') continue;
  for (let i = 0; i < ni; i += 3) {
    const t = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], m = (c) => (pos[t[0] + c] + pos[t[1] + c] + pos[t[2] + c]) / 3;
    if (Math.min(...t.map((v) => pos[v + 1])) > hf.getHeight(m(0), m(2)) + 1) continue;      // a bridge: the ground below keeps its cover
    for (const v of t) out.push(pos[v], pos[v + 2]);
  }
}
for (const [name, a] of [['surfaces', out], ['squares', squares]]) fs.writeFileSync(`${process.argv[2]}/${name}.bin`, new Uint8Array(Float32Array.from(a).buffer));
console.log(`surfaces: ${out.length / 6} triangles, squares: ${squares.length / 6}`);

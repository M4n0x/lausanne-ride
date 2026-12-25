// The ground is built for the houses that stand (pipeline/terrain/start/, w19): a house that came, went or changed its outline has to be taken over
// (pipeline/terrain/start.py --take x,z,metres), or the ground keeps the hole or the hill of the old one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';

const FIRM = 2753;                                     // houses up to this number keep it from build to build
const areas = (file) => {
  const b = zlib.gunzipSync(fs.readFileSync(new URL(file, import.meta.url))), by = new Map();
  for (let k = 0, o = 8; k < b.readUInt32LE(4); k++) {
    const id = b.readUInt32LE(o), n = b.readUInt32LE(o + 12), p = [];
    for (let i = 0; i < n; i++) p.push([b.readFloatLE(o + 16 + 8 * i), b.readFloatLE(o + 20 + 8 * i)]);
    o += 16 + 8 * n;
    const area = Math.abs(p.reduce((s, [x, z], i) => { const [u, w] = p[(i + 1) % n]; return s + (x - p[0][0]) * (w - p[0][1]) - (u - p[0][0]) * (z - p[0][1]); }, 0)) / 2;
    const h = by.get(id) ?? { area: 0, x: p[0][0], z: p[0][1] };
    h.area += area; if (id <= FIRM) by.set(id, h);
  }
  return by;
};

test('the ground is built for the houses that stand', () => {
  const now = areas('../public/data/buildings/footprints.bin.gz'), start = areas('../pipeline/terrain/start/footprints.bin.gz'), bad = [];
  assert.ok(now.size > 2600 && start.size > 2600);
  for (const id of new Set([...now.keys(), ...start.keys()])) {
    const a = now.get(id)?.area ?? 0, b = start.get(id)?.area ?? 0, at = now.get(id) ?? start.get(id);
    if (Math.abs(a - b) > 150 && Math.abs(a - b) > 0.06 * Math.max(a, b)) bad.push(`house at (${Math.round(at.x)}, ${Math.round(at.z)}): ${Math.round(b)} m2 for the ground, ${Math.round(a)} m2 now`);
  }
  assert.deepEqual(bad, [], 'pipeline/terrain/start.py --take x,z,metres');
});

// Shop windows, street doors and church windows against the drawn walls (public/data/buildings). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { wallProbe } from '../pipeline/buildings/wall_probe.mjs';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';

const read = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url));
const sf = zlib.gunzipSync(read('buildings/shopfronts.bin.gz'));
const panels = Array.from({ length: sf.readUInt32LE(4) }, (_, i) => Array.from({ length: 7 }, (_, k) => sf.readFloatLE(8 + 32 * i + 4 * k)));

test('shopfronts: every panel stands on a drawn wall, none free across the pavement', async () => {
  const front = await wallProbe();
  const off = panels.filter(([x0, z0, x1, z1, y0, y1]) => {
    const L = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
    const d = front((x0 + x1) / 2, Math.max(y0, y1) + 1.3, (z0 + z1) / 2, nx, nz);
    return d === null || Math.abs(d) > 0.3;
  });
  assert.ok(panels.length > 1500, `${panels.length} panels`);
  assert.ok(off.length <= 5, `${off.length} panels off their wall: ${off.slice(0, 5).map((p) => p.slice(0, 2).map(Math.round))}`);
});

test('shopfronts: no street door in front of a shop window', () => {
  const b = zlib.gunzipSync(read('buildings/details.bin.gz')), bad = [];
  for (let i = 0; i < b.readUInt32LE(4); i++) {
    const o = 8 + 24 * i;
    if (b.readUInt8(o + 20) !== 3) continue;
    const x = b.readFloatLE(o), y = b.readFloatLE(o + 4), z = b.readFloatLE(o + 8), h = b.readFloatLE(o + 12);
    for (const [x0, z0, x1, z1, , , top] of panels) {
      if (Math.abs(x - x0) > 40 || Math.abs(z - z0) > 40) continue;
      const L = Math.hypot(x1 - x0, z1 - z0), u = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L;
      const d = ((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / L;
      const same = ((z1 - z0) * Math.sin(h) + (x1 - x0) * Math.cos(h)) / L > 0.9;       // on this wall, not round the corner
      if (same && y < top && u > 0 && u < L && Math.abs(d) < 0.3) bad.push([Math.round(x), Math.round(z)]);
    }
  }
  assert.ok(bad.length <= 2, `${bad.length} doors over shop windows: ${bad.slice(0, 5)}`);
});

test('churches: the walls carry windows (they were blank concrete)', async () => {
  const { byId, chunks, decode } = await loadBuildings();
  for (const id of [607, 569, 2328, 1148]) {      // Riponne chapel, Notre-Dame, Montolivet, Villamont
    let n = 0;
    for (const [ci, s0, len] of byId.get(id)) {
      const { col, ext, idx } = decode(chunks[ci]);
      for (let t = s0; t < s0 + len; t++) {
        const v = idx[3 * t], kind = col[4 * v + 3] >> 6;
        if (kind >= 2 && (ext[4 * v + 1] & 1023) > 0 && (ext[4 * v + 3] >> 8) > (ext[4 * v + 3] & 255)) n++;
      }
    }
    assert.ok(n > 0, `building ${id}: no church windows`);
  }
});

test('shopfronts: a café puts its tables before its own front, not before the door of the shop next to it', async () => {
  const { parseProps } = await import('../src/world/props/format.js'), fronts = JSON.parse(read('signs/shopfronts.json')).shopfronts, bad = [];
  const { tables } = parseProps(JSON.parse(read('props/props.json')));
  const off = (t, s) => { const X = s.x1 - s.x0, Z = s.z1 - s.z0, u = Math.min(1, Math.max(0, ((t.x - s.x0) * X + (t.z - s.z0) * Z) / (X * X + Z * Z || 1))); return Math.hypot(s.x0 + u * X - t.x, s.z0 + u * Z - t.z); };
  for (const t of tables) {
    const [d, s] = fronts.map((q) => [off(t, q), q]).reduce((a, b) => (b[0] < a[0] ? b : a));
    if (d < 2.5 && !['restaurant', 'cafe', 'bar'].includes(s.kind)) bad.push(`${s.name} (${t.x}, ${t.z})`);        // (five of 77 before, w20)
  }
  assert.ok(tables.length > 60, `${tables.length} tables`); assert.deepEqual(bad, []);
});

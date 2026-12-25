// The harbour front of Ouchy (pipeline/props/quay.json): there, in nobody's way, solid, and on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { placements } from '../src/world/props/index.js';
import { PARK, parkSolids } from '../src/world/props/parks.js';
import { QUAY_MODELS } from '../src/world/props/quay-models.js';
import { buildModel } from '../src/world/props/geometry.js';
import { sectionOf } from '../src/world/roads/edges.js';

const data = parseProps(await assets.loadJSON(PROPS_FILE)), roads = await assets.loadJSON('roads/roads.json'), ground = await Heightfield.load();
const measured = JSON.parse(fs.readFileSync(new URL('../pipeline/props/quay.json', import.meta.url)));
const mine = data.park.filter((p) => QUAY_MODELS[p.kind]);
const near = (list, x, z, r) => list.filter((p) => Math.hypot(p.x - x, p.z - z) < r);

test('what was measured on the quay stands there', () => {
  const least = { portPavilion: 2, bannerRed: 10, bannerBlue: 15, wingLamp: 39, portalBollard: 50, tubeLamp: 20, monolith: 4, avenueLamp: 6, avenueLampP: 3, signTree: 1, slipRails: 1, mastRamp: 1, logFrame: 5, zoneSign: 5, arcBench: 3 };
  for (const [k, n] of Object.entries(least)) assert.ok(mine.filter((p) => p.kind === k).length >= n, `${k}: ${mine.filter((p) => p.kind === k).length}`);
  for (const m of measured.filter((q) => ['portPavilion', 'avenueLamp', 'avenueLampP', 'bannerRed', 'bannerBlue'].includes(q.k))) assert.ok(near(mine, m.x, m.z, 0.05).some((p) => p.kind === m.k), `${m.k} at ${m.x}, ${m.z}`);
  assert.equal(data.flags.length, 0, 'no made-up flags');
});

test('the long bench over the stairs of the Passage Vincent-Perdonnet looks at the lake (w19, report 48)', () => {
  const b = mine.filter((p) => p.kind === 'longBench'); assert.equal(b.length, 1);
  assert.ok(Math.hypot(b[0].x - 492.65, b[0].z + 721.38) < 0.1 && Math.abs(b[0].heading - Math.PI) < 0.02, JSON.stringify(b[0]));
  const s = parkSolids(b[0]), seat = s.find((q) => q.h < 0.6), back = s.find((q) => q.h > 0.8), mid = (r) => r.reduce((t, p) => t + p[1], 0) / r.length;
  assert.ok(mid(seat.ring) > mid(back.ring) + 0.2, 'its back is to the street in the north, the seat to the south');
  const X = back.ring.map((p) => p[0]); assert.ok(Math.max(...X) - Math.min(...X) > 5.2, 'as long as the laser has it');
  const at = back.ring.concat(seat.ring).map(([x, z]) => ground.getHeight(x, z)); assert.ok(Math.max(...at) - Math.min(...at) < 0.35, 'on level ground');
});

test('no made-up street lamp next to the real ones', () => {
  const real = mine.filter((p) => ['tubeLamp', 'wingLamp', 'discLamp', 'avenueLamp', 'avenueLampP'].includes(p.kind));
  const bad = data.lamps.filter((l, i) => data.lampStyle[i] !== 3 && near(real, l.x, l.z, 14).length);
  assert.deepEqual(bad.map((l) => [l.x, l.z]), []);
});

test('nothing of it stands on a carriageway', () => {
  const bad = [], mine = data.park.filter((p) => QUAY_MODELS[p.kind] && p.kind !== 'longBench');      // (that one closes the end of a street, before its stairs)
  for (const w of roads.ways.filter((q) => q.e && !q.tunnel && !q.bridge)) {
    const p = w.pts, S = sectionOf(w);
    if (!mine.some((m) => Math.hypot(m.x - p[0], m.z - p[1]) < 400)) continue;
    let s = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      for (const it of mine) for (const { circle, ring } of parkSolids(it)) for (const [x, z, r] of circle ? [circle] : ring.map((q) => [...q, 0])) {
        const t = ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l, side = ((z - p[i + 1]) * dx - (x - p[i]) * dz) / l;
        if (t < 0 || t > l || Math.abs(side) > 20) continue;
        if (Math.abs(side) - r < S.kerb(s + t, Math.sign(side)) - 0.02) bad.push(`${it.kind} ${it.x},${it.z} on ${w.id}`);
      }
      s += l;
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('nothing of it stands on paint', () => {
  const { lines, zebras } = JSON.parse(gunzipSync(fs.readFileSync(new URL('../public/data/roads/markings.json.gz', import.meta.url)))), bad = [];
  const segs = [...lines.flatMap((l) => Array.from({ length: (l.length - 7) / 2 }, (_, i) => [...l.slice(5 + 2 * i, 9 + 2 * i), l[1] / 2])), ...zebras.map((z) => [...z.slice(0, 4), z[4] / 2])]
    .filter(([x, z]) => x > -790 && x < -230 && z > 620 && z < 1020);
  for (const it of mine) for (const { circle } of parkSolids(it)) if (circle) for (const [ax, az, bx, bz, half] of segs) {
    const [x, z, r] = circle, dx = bx - ax, dz = bz - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    if (t >= 0 && t <= 1 && Math.abs((x - ax) * dz - (z - az) * dx) / Math.hypot(dx, dz) < half + r) bad.push(`${it.kind} ${it.x},${it.z}`);
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('on the ground within 3 cm, and no gap under a foot', () => {
  const h = (x, z) => ground.getHeight(x, z), bad = [], low = {};
  const rows = placements(data, h).filter(([k]) => QUAY_MODELS[k]);
  assert.ok(rows.length >= mine.length + 8, 'and the bins of the quay are its own');
  for (const [k, x, y, z, heading] of rows) {
    if (!low[k]) { const g = buildModel(k, true); g.computeBoundingBox(); low[k] = g.boundingBox.min.y; }
    if (Math.abs(y - h(x, z)) > 0.031) bad.push(`${k} ${x},${z}: ${(y - h(x, z)).toFixed(3)} m`);
    for (const { circle, ring } of parkSolids({ kind: k, x, z, heading, sx: 1, sy: 1, sz: 1 })) for (const [a, b] of circle ? [circle] : ring) {
      if (y + Math.min(low[k], 0) - h(a, b) > 0.03) bad.push(`${k} ${x},${z}: ${(y + low[k] - h(a, b)).toFixed(2)} m of air`);
    }
  }
  assert.deepEqual(bad, []);
});

test('all of it can be hit', () => { for (const k of Object.keys(QUAY_MODELS)) if (k !== 'slipRails') assert.ok(PARK[k].c.length, k); });

// Hedges that gave way to a drive, a path or the map's outline of a car park, and green that was called asphalt (w20t: pipeline/roads/SURVEY.md point 20, pipeline/cover/greens.json)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assets from '../src/core/assets.js';
import { streets } from '../pipeline/trees/streets.mjs';
import { BUSHES, parseBushes, parseHedges, parsePlants } from '../src/world/grass/format.js';
import { parseCover, classAt, KIND } from '../src/world/terrain/cover.js';

const gz = (p) => gunzipSync(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)));
const green = [...parseBushes(gz(BUSHES)), ...parseHedges(gz('grass/hedges.bin.gz')), ...parsePlants(gz('grass/gardens.bin.gz'))];
const gap = (x, z, s) => { const ex = s.x1 - s.x0, ez = s.z1 - s.z0, u = Math.max(0, Math.min(1, ((x - s.x0) * ex + (z - s.z0) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - s.x0 - u * ex, z - s.z0 - u * ez) - s.width / 2; };

// from one end of the hedge to the other, off the photo of 2023 and the laser of 2025
const HEDGES = [
  ['between two car parks', -52.7, 270, -53.6, 280],
  ['between a car park and the street', -188.9, -28.2, -176.3, -44.5],
  ['along a drive', 836, 105.4, 854, 105.4],
  ['along the edge of a terrace', -242, -561.4, -210, -560],
  ['in a car park', 657.5, 589.9, 667, 592.3],
  ['between parked cars', 163, -60.9, 169.8, -57.6],
];
const along = ([, x0, z0, x1, z1]) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0)); return Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); };

test('six hedges stand that a drive or a car park had taken away', () => {
  for (const h of HEDGES) {
    const P = along(h), stands = P.filter(([x, z]) => green.some((s) => gap(x, z, s) < 0.5)).length / P.length;
    assert.ok(stands >= 0.85, `${h[0]} at ${h[1]}, ${h[2]}: ${Math.round(stands * 100)} % of it stands`);
  }
});

test('no street and no path runs over them', async () => {
  const { ways } = await assets.loadJSON('roads/roads.json'), { corners } = await assets.loadJSON('roads/render.json');
  const street = streets(ways, corners);
  for (const h of HEDGES) for (const [x, z] of along(h)) assert.ok(street(x, z, 0) !== 'way', `${h[0]}: a way at ${x.toFixed(1)}, ${z.toFixed(1)}`);
});

test('lawns, setts and a planted bed lie where the photo has them', () => {
  const cover = parseCover(gz('terrain/cover.bin.gz')), name = (k) => Object.keys(KIND).find((n) => KIND[n] === k);
  for (const [what, x, z, kind] of [
    ['quay at Ouchy, oval lawn round the tree', -17, 797.5, 'grass'],
    ['quay at Ouchy, setts between the lawns', -14.5, 802.5, 'paving'],
    ['lawn beside the long roof of the station', -383, -230, 'grass'],
    ['planted bed on a square', -336.9, -848, 'bed'],
  ]) assert.equal(name(classAt(cover, x, z)), kind, `${what} (${x}, ${z})`);
});

test('a path round a hedge stays a path: every bend is wide enough for a bicycle and joins on', async () => {
  const ways = new Map((await assets.loadJSON('roads/roads.json')).ways.map((w) => [w.id, w])), { ways: bends } = JSON.parse(fs.readFileSync(new URL('../pipeline/roads/path_bends.json', import.meta.url)));
  let n = 0;
  for (const [id, list] of Object.entries(bends)) {
    const w = ways.get(+id);
    assert.ok(w, `way ${id} is on the map`);
    assert.ok(w.width >= 1, `way ${id}: ${w.width} m wide`);   // (three trails were surveyed 1 to 1.1 m wide before)
    for (const b of list) { n++; for (let i = 1; i < b.length; i++) assert.ok(Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]) < 40, `way ${id}: a gap in the bend at ${b[i]}`); }
  }
  assert.ok(n > 50, `${n} bends`);
});

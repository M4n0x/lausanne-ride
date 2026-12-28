// The quay and the Avenue Général-Guisan as a rider sees them (w22: photos of September 2023, aerial photo of the same summer, laser of 2025).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { crownBase, TYPE, parseTrees } from '../src/world/trees/format.js';
import { parsePits, FILL } from '../src/world/trees/pits.js';
import { parseHedges, parsePlants, parseBushes, BUSHES } from '../src/world/grass/format.js';
import { parseCover, classAt, KIND } from '../src/world/terrain/cover.js';

const gz = (p) => gunzipSync(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url))), buf = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const ways = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url))).ways, quay = ways.filter((w) => !w.tunnel && /^Quai (de Belgique|d'Ouchy)$/.test(w.name || ''));
const toSeg = (x, z, a, b, c, d) => { const e = c - a, f = d - b, u = Math.max(0, Math.min(1, ((x - a) * e + (z - b) * f) / (e * e + f * f || 1))); return Math.hypot(x - a - u * e, z - b - u * f); };
const off = (w, x, z) => { let d = Infinity; for (let i = 0; i + 3 < w.pts.length; i += 2) d = Math.min(d, toSeg(x, z, ...w.pts.slice(i, i + 4))); return d - w.width / 2; };

test('the rows along the Quai de Belgique and the Quai d\'Ouchy are no flat plane trees on bare poles: full crowns from where the laser has their lowest twigs', () => {
  const row = parseTrees(buf(gz('trees/trees.bin.gz'))).filter((t) => t.x > -340 && t.x < 600 && t.z > 740 && quay.some((w) => off(w, t.x, t.z) < 3.4));
  assert.ok(row.length > 200, `${row.length}`);
  assert.equal(row.filter((t) => t.type === TYPE.PLANE).length, 0);
  const free = row.filter((t) => t.type === TYPE.LIME).map(crownBase).sort((a, b) => a - b);
  assert.ok(free.length > 150 && free[free.length >> 1] < 4.8, `half of the crowns begin over ${free[free.length >> 1]?.toFixed(1)} m`);     // laser: 3.9 m; no lower than a bus is high
  // (what hangs over the street itself: test/crowns.test.js, leaf by leaf)
});

test('the southern row of the quay stands in long islands of grass, and no other tree does', () => {
  const trees = parseTrees(buf(gz('trees/trees.bin.gz'))), islands = parsePits(gz('trees/pits.bin.gz'), trees).filter((p) => p.look === FILL.grass), street = quay.filter((w) => w.kind === 'tertiary');
  assert.ok(islands.length >= 55, `${islands.length} islands`);
  const long = islands.map((p) => p.reach[2] + p.reach[3]).sort((a, b) => a - b); assert.ok(long[long.length >> 1] > 4, `half of them under ${long[long.length >> 1]} m`);
  for (const p of islands) {
    const t = trees[p.tree]; assert.ok(t.x > -345 && street.some((w) => { const d = off(w, t.x, t.z) + w.width / 2; return d > 3.9 && d < 6.6; }), `${t.x}, ${t.z}`);
    // lengthwise along the street
    const way = street.map((w) => [off(w, t.x, t.z), w]).sort((a, b) => a[0] - b[0])[0][1], c = Math.sin(p.heading) * 2, s = -Math.cos(p.heading) * 2;
    assert.ok(Math.abs(off(way, t.x + c, t.z + s) - off(way, t.x - c, t.z - s)) < 1.2, `${t.x}, ${t.z}: across the street`);
  }
});

test('the lawn between the two paths of the quay runs on under its trees', () => {
  const cover = parseCover(gz('terrain/cover.bin.gz')), bad = [];
  // bright as the open lawn beside it in the laser (over 4,850; the paths under 4,350), asphalt or slabs in the map until w22
  for (const [x, z] of [[-365.1, 815.3], [-318.0, 820.9], [-258.9, 802.2], [-84.4, 777.5], [-47.0, 785.8], [57.0, 827.5], [133.7, 856.6], [162.3, 871.1], [213.5, 888.4], [232.5, 895.7], [259.9, 907.3], [284.5, 915.9], [310.2, 927.0], [371.6, 951.1], [438.6, 977.4]]) {
    const k = classAt(cover, x, z); if (k !== KIND.grass && k !== KIND.bed && k !== KIND.soil) bad.push(`${x}, ${z}: ${k}`);
  }
  assert.deepEqual(bad, []);
});

test('the cycle path north of the Quai d\'Ouchy has its yellow middle line, three metres of paint and three of gap', () => {
  const { lines, colours } = JSON.parse(gz('roads/markings.json.gz')), yellow = colours.indexOf('yellow'), path = ways.find((w) => w.id === 465134887), found = [];
  for (const l of lines) { const n = l.flat(Infinity); if (n[0] !== yellow) continue; const p = n.slice(-4); if (p[0] > 30 && p[0] < 560 && off(path, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2) < 0.2 && Math.abs(Math.hypot(p[2] - p[0], p[3] - p[1]) - 3) < 0.25) found.push((p[0] + p[2]) / 2); }
  assert.ok(found.length >= 75, `${found.length} strokes`);
  found.sort((a, b) => a - b);
  const gaps = found.slice(1).map((x, i) => x - found[i]).sort((a, b) => a - b); assert.ok(Math.abs(gaps[gaps.length >> 1] - 5.55) < 0.35, `every ${gaps[gaps.length >> 1]} m eastwards`);
});

test('south of the quay a yellow broken line parts cyclists from walkers, in the gaps between the islands of grass and never on them', () => {
  const { lines, colours } = JSON.parse(gz('roads/markings.json.gz')), yellow = colours.indexOf('yellow'), street = quay.filter((w) => w.kind === 'tertiary'), found = [];
  for (const l of lines) { const n = l.flat(Infinity); if (n[0] !== yellow) continue; const [a, b, c, d] = n.slice(-4), x = (a + c) / 2, z = (b + d) / 2; if (x > -280 && x < 522 && z > 740 && Math.abs(Math.hypot(c - a, d - b) - 1.4) < 0.15 && street.some((w) => { const o = off(w, x, z) + w.width / 2; return o > 3.6 && o < 6.2; })) found.push([x, z]); }
  assert.ok(found.length >= 110, `${found.length} strokes`);
  const trees = parseTrees(buf(gz('trees/trees.bin.gz'))), islands = parsePits(gz('trees/pits.bin.gz'), trees).filter((p) => p.look === FILL.grass), on = [];
  for (const [x, z] of found) for (const p of islands) {
    const t = trees[p.tree], c = Math.cos(p.heading), s = Math.sin(p.heading), u = c * (x - t.x) + s * (z - t.z), v = s * (x - t.x) - c * (z - t.z);
    if (u > -p.reach[0] && u < p.reach[1] && v > -p.reach[2] && v < p.reach[3]) on.push(`${x}, ${z}`);
  }
  assert.deepEqual(on, []);
});

test('clipped hedges stand along the Avenue Général-Guisan in one piece', () => {
  const clipped = [...parseHedges(gz('grass/hedges.bin.gz')), ...parsePlants(gz('grass/gardens.bin.gz')), ...parseBushes(gz(BUSHES))].filter((h) => (h.kind ?? 0) <= 1);
  const list = JSON.parse(fs.readFileSync(new URL('../pipeline/cover/lakefront.json', import.meta.url))).hedges, bad = [];
  assert.ok(list.length >= 9);
  for (const { line, h } of list) for (let i = 0; i + 1 < line.length; i++) for (const u of [0.1, 0.5, 0.9]) {
    const x = line[i][0] + (line[i + 1][0] - line[i][0]) * u, z = line[i][1] + (line[i + 1][1] - line[i][1]) * u;
    if (!clipped.some((c) => toSeg(x, z, c.x0, c.z0, c.x1, c.z1) < 0.25 && Math.abs(c.height - h) < 0.15)) bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  assert.deepEqual(bad, []);
});

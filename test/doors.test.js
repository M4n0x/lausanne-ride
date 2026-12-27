// House doors, number plates, paths to the doors and addresses (w19): pipeline/buildings/entrances.py, numbers.mjs, pipeline/cover/paths.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseDetails } from '../src/world/buildings/details.js';
import { encodeNumbers, packText, parseNumbers, plateSpot, plateWidth } from '../src/world/buildings/numbers.js';
import { addressList, beforeDoor, findPlaces } from '../src/ui/report/places.js';
import { band, doorPaths } from '../pipeline/cover/paths.mjs';
import { drawnWalls, wallNear, REPLACED } from '../tools/ghost-walls.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url));
const gz = (p) => { const b = gunzipSync(read(`public/data/${p}`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const { streets, entrances } = JSON.parse(read('pipeline/buildings/entrances.json'));
const D = parseDetails(gz('buildings/details.bin.gz')), doors = [];
for (let i = 0; i < D.n; i++) if (D.kind[i] === 3) doors.push({ i, x: D.x[i], y: D.y[i], z: D.z[i], h: D.h[i], w: D.w[i], b: D.building[i] });

const rings = [], grid = new Map(), cell = (v) => Math.floor(v / 25);
{
  const f = new DataView(gz('buildings/footprints.bin.gz'));
  for (let k = f.getUint32(4, true), o = 8; k > 0; k--) {
    const n = f.getUint32(o + 12, true), r = new Float32Array(f.buffer, o + 16, 2 * n), xs = r.filter((_, i) => i % 2 === 0), zs = r.filter((_, i) => i % 2 === 1);
    const q = { b: f.getUint32(o, true), r };
    rings.push(q);
    for (let i = cell(Math.min(...xs)); i <= cell(Math.max(...xs)); i++) for (let j = cell(Math.min(...zs)); j <= cell(Math.max(...zs)); j++) { const c = `${i},${j}`; if (!grid.has(c)) grid.set(c, []); grid.get(c).push(q); }
    o += 16 + 8 * n;
  }
}
const inside = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
const segment = (x, z, a, b, c, d) => { const u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - (c - a) * u, z - b - (d - b) * u); };
const rim = (r, x, z) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) d = Math.min(d, segment(x, z, r[j], r[j + 1], r[i], r[i + 1])); return d; };
const houseAt = (x, z) => (grid.get(`${cell(x)},${cell(z)}`) ?? []).filter((q) => inside(q.r, x, z));
const houseOf = entrances.map(([x, z]) => houseAt(x, z)[0]);

test('doors: every entrance of the register at a drawn house has its door within 3 m, or a shop or a gate is there', () => {
  const f = new DataView(gz('buildings/shopfronts.bin.gz')), fronts = [], none = [];
  for (let part = 0, o = 4; part < 3 && o < f.byteLength; part++) { const n = f.getUint32(o, true); o += 4; for (let i = 0; i < n; i++, o += 32) fronts.push([0, 4, 8, 12].map((q) => f.getFloat32(o + q, true))); }
  const schools = JSON.parse(read('public/data/buildings/meta.json')).schools.map((s) => s[0]);
  let all = 0;
  entrances.forEach(([x, z, s, n], e) => {
    const q = houseOf[e], d = q && rim(q.r, x, z);
    if (!q || d > 6 || n.includes('.') || schools.includes(q.b)) return;        // ("9.1": annexes, back doors, garages)
    all++;
    if (!doors.some((o) => o.b === q.b && Math.hypot(o.x - x, o.z - z) < d + 3) && !fronts.some((g) => segment(x, z, ...g) < d + 2)) none.push(`${streets[s]} ${n}`);
  });
  assert.ok(all > 4000, `${all} entrances`);
  assert.ok(none.length < 0.08 * all, `${none.length} of ${all} without a door: ${none.slice(0, 8).join(', ')}`);
});

test('doors: no street door without a reason: an entrance of the register, a school, or the one door of a house that has none', () => {
  const schools = new Set(JSON.parse(read('public/data/buildings/meta.json')).schools.map((s) => s[0])), near = new Map(), of = new Map();
  entrances.forEach(([x, z]) => { const k = `${cell(x)},${cell(z)}`; if (!near.has(k)) near.set(k, []); near.get(k).push([x, z]); });
  for (const d of doors) of.set(d.b, (of.get(d.b) ?? 0) + 1);
  const bad = doors.filter((d) => {
    if (schools.has(d.b) || of.get(d.b) === 1) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [x, z] of near.get(`${cell(d.x) + i},${cell(d.z) + j}`) ?? []) if (Math.hypot(x - d.x, z - d.z) < 25) return false;
    return true;
  });
  assert.ok(bad.length <= 5, `${bad.length}: ${bad.slice(0, 5).map((d) => `(${d.x.toFixed(0)}, ${d.z.toFixed(0)})`).join(' ')}`);
  assert.ok(doors.length <= entrances.length, `${doors.length} doors, ${entrances.length} entrances`);
});

test('doors: a plate beside a door carries the number of the register', () => {
  const plates = parseNumbers(gz('buildings/numbers.bin.gz')), bad = [];
  assert.ok(plates.length > 3500, `${plates.length} plates`);
  assert.equal(new Set(plates.map((p) => p.door)).size, plates.length, 'two plates at one door');
  assert.ok(read('public/data/buildings/numbers.bin.gz').length < 40_000);
  for (const { door, text } of plates) {
    const d = doors[door], mine = entrances.filter((e, i) => e[3] === text && Math.hypot(e[0] - d.x, e[1] - d.z) < 25 && (houseOf[i]?.b === d.b || !houseOf[i]));
    if (!mine.length) bad.push(`${text} at (${d.x.toFixed(0)}, ${d.z.toFixed(0)})`);
  }
  assert.ok(bad.length < 0.01 * plates.length, `${bad.length}: ${bad.slice(0, 6).join(', ')}`);
});

test('numbers: format, glyphs and place of a plate', () => {
  const list = [{ door: 3, side: 1, text: '12' }, { door: 700, side: -1, text: '3bis' }, { door: 701, side: 0, text: '7a' }], b = encodeNumbers(list);
  assert.deepEqual(parseNumbers(b.buffer), list);
  assert.deepEqual(packText('12'), [2 + 32 * 3, 0]);
  assert.ok(packText('102bis').every((v) => v < 2 ** 24));
  const p = plateSpot(0, 10, 0, 0, 1.3, 1, 2);                  // front to the north: the plate east of the door, before the wall, clear of the frame
  assert.ok(p.x - plateWidth(2) / 2 > 0.65 && p.z < 0 && p.y > 11.5 && p.y < 12.2, JSON.stringify(p));
});

test('paths to the doors: none through a house or a wall', () => {
  const { paths } = JSON.parse(new TextDecoder().decode(gz('terrain/doorpaths.json.gz'))), bad = [], walls = new Map();
  for (const { k, p } of JSON.parse(new TextDecoder().decode(gz('walls/walls.json.gz'))).walls) if (k !== 'barrel') for (let i = 0; i + 7 < p.length; i += 4) {
    const g = [p[i], p[i + 1], p[i + 4], p[i + 5]];
    for (let a = cell(Math.min(g[0], g[2]) - 1); a <= cell(Math.max(g[0], g[2]) + 1); a++) for (let c = cell(Math.min(g[1], g[3]) - 1); c <= cell(Math.max(g[1], g[3]) + 1); c++) { const q = `${a},${c}`; if (!walls.has(q)) walls.set(q, []); walls.get(q).push(g); }
  }
  assert.ok(paths.length > 1000, `${paths.length} paths`);
  for (const [half, ...p] of paths) {
    let l = 0;
    assert.ok(half >= 0.5 && p.length <= 10, 'a band of at most four pieces');
    for (let i = 0; i + 3 < p.length; i += 2) {
      const n = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      for (let d = i ? 0 : 0.6; d < n - (i + 5 < p.length ? 0 : 0.5); d += 0.25) {
        const x = p[i] + (p[i + 2] - p[i]) * d / n, z = p[i + 1] + (p[i + 3] - p[i + 1]) * d / n;
        if (houseAt(x, z).length || (walls.get(`${cell(x)},${cell(z)}`) ?? []).some((g) => segment(x, z, ...g) < 0.2)) { bad.push(`(${x.toFixed(0)}, ${z.toFixed(0)})`); i = 99; break; }
      }
      l += n;
    }
    assert.ok(l < 27, `${l} m`);
  }
  assert.ok(bad.length <= 5, `${bad.length}: ${bad.slice(0, 8).join(' ')}`);
});

test('paths to the doors: straight ahead, round a wall, not up a bank, not without paved ground', () => {
  const run = (blocks, height = () => 0, street = true) => {
    const cells = new Uint8Array(5000 * 6000).fill(1), houses = new Uint8Array(5000 * 6000), at = (x, z) => Math.floor((z + 1500) * 2) * 5000 + Math.floor((x + 1250) * 2);
    for (let x = -30; x < 30; x += 0.5) { if (street) for (let z = -12; z < -6; z += 0.5) cells[at(x, z)] = 5; for (let z = 0; z < 8; z += 0.5) if (Math.abs(x) < 6) houses[at(x, z)] = 1; }
    return doorPaths({ doors: [{ x: 0, z: 0, h: 0, b: 1 }], cells, houses, blocks, ways: street ? [[0, -9]] : [], height });
  };
  const a = run([]), b = run([[-4, -4, 4, -4, 0.2]]);
  assert.deepEqual(a.paths[0].p.map((p) => p[0]), [0, 0]);
  assert.ok(a.paths[0].length > 5.5 && a.paths[0].length < 7);
  assert.ok(b.paths.length === 1 && b.paths[0].p.length >= 3 && b.paths[0].p.some((p) => Math.abs(p[0]) > 4), JSON.stringify(b.paths));
  assert.equal(run([], (x, z) => (z < -3 ? -4 : 0)).paths.length, 0);
  assert.equal(run([], undefined, false).paths.length, 0);
  assert.deepEqual(band([[0, 0], [0, -4]]).length, 4);
});

test('Go to: an address stands before its door; a street name alone means the street', () => {
  const list = [{ name: 'Avenue Gabriel-de-Rumine', what: 'Street', x: 0, z: 0, key: 'avenue gabriel de rumine' }, ...addressList(JSON.parse(new TextDecoder().decode(gz('buildings/addresses.json.gz'))))];
  assert.ok(list.length > 5000);
  const [hit] = findPlaces(list, 'avenue de rumine 20'), e = entrances.find((q) => streets[q[2]] === 'Avenue Gabriel-de-Rumine' && q[3] === '20');
  assert.equal(hit.name, 'Avenue Gabriel-de-Rumine 20');
  assert.ok(Math.hypot(hit.x - e[0], hit.z - e[1]) < 15);
  assert.deepEqual(findPlaces(list, 'rumine').map((p) => p.what), ['Street']);
  assert.deepEqual(findPlaces(list, 'avenue de rumine 12').map((p) => p.what), ['Street'], 'no such number: the street');
  const c = beforeDoor({ x: 10, z: 20, h: Math.PI / 2 }, () => 5);
  assert.ok(c.x > 15 && Math.abs(c.z - 20) < 1e-9 && c.y > 6 && c.tx === 10);
  assert.ok(beforeDoor({ x: 10, z: 20, h: Math.PI / 2 }, () => 5, (x) => x > 14).x < 14, 'not in the house across the lane');
});

test('house doors and balconies stand on a wall, not free before it (w20: 34 doors and 420 balconies and awnings stood 0.2 to 1 m off)', async () => {
  const walls = await drawnWalls(), off = (x, y, z) => wallNear(walls, x, y, z) > 0.18;
  const free = doors.filter((d) => !REPLACED.has(d.b) && off(d.x, d.y + 1, d.z));
  assert.ok(free.length <= 2, `${free.length} doors: ${free.slice(0, 5).map((d) => `${d.b} at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`).join('; ')}`);
  let n = 0;
  for (let i = 0; i < D.n; i++) if (D.kind[i] !== 3 && !REPLACED.has(D.building[i]) && off(D.x[i], D.y[i] - 0.1, D.z[i])) n++;
  assert.ok(n <= 15, `${n} balconies and awnings`);
});

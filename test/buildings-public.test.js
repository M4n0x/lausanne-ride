// Schools, hotels, hospitals and big offices of before 1946 show a public front: stone or plain plaster, no shutters (pipeline/buildings/civic.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { parseDetails } from '../src/world/buildings/details.js';
import { decodeFacadeExtZ, decodeFacadeFlags, ERAS, LOOK_SHUTTERS } from '../src/world/buildings/facade.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const F_STONE = 32768, F_BALC = 16384, KIND_WINDOWS = 1;
const { mesh, schools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/meta.json'), 'utf8'));
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const buf = await assets.loadBinary(mesh.file);
const len = new DataView(buf).getUint32(4, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
const blob = new Uint8Array(buf, 8 + len);

const houses = new Map();      // footprint id -> window walls: m2, of them stone, their middle, m2 of the pre-war eras
for (const c of header.chunks) {
  const get = (r, n, w) => { const a = new Uint8Array(n * w); MeshoptDecoder.decodeVertexBuffer(a, n, w, blob.subarray(r[0], r[0] + r[1])); return a; };
  const pos = new Uint16Array(get(c.pos, c.verts, 8).buffer), ext = new Uint16Array(get(c.ext, c.verts, 8).buffer), col = get(c.col, c.verts, 4);
  const idx = new Uint32Array(c.tris * 3);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, 4, blob.subarray(c.idx[0], c.idx[0] + c.idx[1]));
  for (const [id, first, n] of c.bld) for (let t = first; t < first + n; t++) {
    const v = [0, 1, 2].map((k) => idx[3 * t + k]);
    if (col[4 * v[0] + 3] >> 6 !== KIND_WINDOWS || !decodeFacadeFlags(ext[4 * v[0] + 1]).facade) continue;
    const [a, b, d] = v.map((i) => [0, 1, 2].map((k) => c.origin[k] + pos[4 * i + k] * c.scale));
    const e = b.map((x, k) => x - a[k]), f = d.map((x, k) => x - a[k]);
    const m2 = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
    const h = houses.get(id) || houses.set(id, { m2: 0, stone: 0, rule: 0, x: 0, z: 0, old: 0, tall: 0, school: 0, rgb: [0, 0, 0] }).get(id);
    h.rgb = h.rgb.map((s, k) => s + m2 * col[4 * v[0] + k]);
    h.m2 += m2; h.x += m2 * (a[0] + b[0] + d[0]) / 3; h.z += m2 * (a[2] + b[2] + d[2]) / 3;
    const bare = decodeFacadeFlags(ext[4 * v[0] + 1]).look && LOOK_SHUTTERS[(col[4 * v[0] + 3] & 63) >> 3] === 'none';        // a front after a photo that shows none (w25)
    if (ext[4 * v[0] + 1] & F_STONE || bare) h.stone += m2;
    if (ext[4 * v[0] + 1] & F_STONE) h.rule += m2;
    if (decodeFacadeFlags(ext[4 * v[0] + 1]).tall) h.tall += m2;
    if (!(ext[4 * v[0] + 1] & F_BALC) && ext[4 * v[0] + 3] & 1) h.school += m2;
    if (['old', 'belle', 'interwar'].includes(ERAS[decodeFacadeExtZ(ext[4 * v[0] + 2]).era] ?? '')) h.old += m2;
  }
}
for (const h of houses.values()) { h.x /= h.m2; h.z /= h.m2; }
const at = (x, z) => [...houses.values()].reduce((p, h) => (Math.hypot(h.x - x, h.z - z) < Math.hypot(p.x - x, p.z - z) ? h : p));

const PUBLIC = [
  ['Gymnase de la Cité, with its south wing', 66, -1020],
  ['school of 1902', 499, -978],
  ['hospital of 1933', 799, -1345],
  ['hospital of 1931', 118, 492],
  ['sports hall of 1929', -872, 223],
  ['office house of 1930', 792, -606],
  ['museum in a country house of 1780', -106, 475],
  ['Château de Béthusy', 933, -972],
  ['Château de Beaulieu', -695, -1464],
];

test('public houses: known schools, hospitals, offices and country houses stand in stone or plain plaster, without shutters', () => {
  for (const [name, x, z] of PUBLIC) {
    const h = at(x, z);
    assert.ok(Math.hypot(h.x - x, h.z - z) < 6, `${name}: no house at ${x}, ${z}`);
    assert.ok(h.stone > 0.9 * h.m2, `${name}: ${Math.round(100 * h.stone / h.m2)} % of the front without shutters`);
    assert.equal(h.tall, 0, `${name}: pointed windows`);
  }
});

test('the villa in the park of the Olympic Museum has its coral plaster, on every side (w19, report 122)', () => {
  const h = at(29, 686), [r, g, b] = h.rgb.map((s) => s / h.m2);
  assert.ok(Math.hypot(h.x - 29, h.z - 686) < 6, `no house there: ${h.x.toFixed(0)}, ${h.z.toFixed(0)}`);
  assert.ok(r - b > 70 && r > 200, `its walls are ${[r, g, b].map(Math.round)}`);
  assert.ok(h.stone < 0.1 * h.m2, 'plaster with shutters, not the stone of an office');
});

test('public houses: the flats beside them keep their plaster and shutters', () => {
  // (w28: only what the rules of civic.py turn to stone; a house whose photo shows no shutters is a fact, not a guess. The limit was 10 % with both)
  const old = [...houses.values()].filter((h) => h.old > 0.5 * h.m2), stone = old.filter((h) => h.rule > 0.5 * h.m2);
  assert.ok(old.length > 1000 && stone.length < 0.08 * old.length, `${stone.length} of ${old.length} pre-war houses are stone`);
});

test('public houses: an office tower has no balconies (Tour Edipresse, 1964)', async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz')), near = [];
  for (let i = 0; i < d.n; i++) if (d.kind[i] === 0 && Math.hypot(d.x[i] - 67, d.z[i] + 274) < 18) near.push([d.x[i], d.y[i], d.z[i]].map(Math.round));
  assert.equal(near.length, 0, `${near.length} balconies: ${JSON.stringify(near.slice(0, 3))}`);
});

// report 102: houses the map calls a school look like one (civic.py): class room windows, no shutters, no balconies, one wide entrance
test('schools: rows of class room windows, no balconies, one entrance of two leaves', async () => {
  const look = [...houses.values()].filter((h) => h.school > 0.5 * h.m2);
  assert.ok(look.length >= 45, `${look.length} houses with the look of a school`);
  assert.ok(schools.length > 0.8 * look.length, `${schools.length} entrances for ${look.length} schools`);
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz')), bad = [];
  for (const [id, name, x, z] of schools) {
    const h = houses.get(id);
    if (!h || h.school < 0.9 * h.m2) bad.push(`${name ?? id}: ${h ? Math.round(100 * h.school / h.m2) : '?'} % of the front`);
    let leaves = 0;
    for (let i = 0; i < d.n; i++) if (d.kind[i] === 3 && Math.hypot(d.x[i] - x, d.z[i] - z) < 1) leaves++;
    if (leaves !== 2) bad.push(`${name ?? id}: ${leaves} leaves in the entrance at ${x}, ${z}`);
  }
  assert.deepEqual(bad, []);
});

test('schools: the Collège de Villamont opens to the Chemin des Magnolias, with its name over the door', () => {
  const it = schools.find((s) => /Villamont/.test(s[1] ?? '') && Math.hypot(s[2] - 337, s[3] + 520) < 25);
  assert.ok(it, 'no entrance');
  assert.ok(it[3] < -517 && it[2] > 325 && it[2] < 350, `entrance at ${it[2]}, ${it[3]}`);
});

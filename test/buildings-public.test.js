// Schools, hotels, hospitals and big offices of before 1946 show a public front: stone or plain plaster, no shutters (pipeline/buildings/civic.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { parseDetails } from '../src/world/buildings/details.js';
import { decodeFacadeExtZ, decodeFacadeFlags, ERAS } from '../src/world/buildings/facade.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const F_STONE = 32768, KIND_WINDOWS = 1;
const { mesh } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/meta.json'), 'utf8'));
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
    const h = houses.get(id) || houses.set(id, { m2: 0, stone: 0, x: 0, z: 0, old: 0, tall: 0 }).get(id);
    h.m2 += m2; h.x += m2 * (a[0] + b[0] + d[0]) / 3; h.z += m2 * (a[2] + b[2] + d[2]) / 3;
    if (ext[4 * v[0] + 1] & F_STONE) h.stone += m2;
    if (decodeFacadeFlags(ext[4 * v[0] + 1]).tall) h.tall += m2;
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

test('public houses: the flats beside them keep their plaster and shutters', () => {
  const old = [...houses.values()].filter((h) => h.old > 0.5 * h.m2), stone = old.filter((h) => h.stone > 0.5 * h.m2);
  assert.ok(old.length > 1000 && stone.length < 0.1 * old.length, `${stone.length} of ${old.length} pre-war houses are stone`);
});

test('public houses: an office tower has no balconies (Tour Edipresse, 1964)', async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz')), near = [];
  for (let i = 0; i < d.n; i++) if (d.kind[i] === 0 && Math.hypot(d.x[i] - 67, d.z[i] + 274) < 18) near.push([d.x[i], d.y[i], d.z[i]].map(Math.round));
  assert.equal(near.length, 0, `${near.length} balconies: ${JSON.stringify(near.slice(0, 3))}`);
});

// Two squares that were one bare plane (w20, found beside street photos): planted islands on the Place du Vallon, long steps on the Place Liliane-Bergier
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeAreas } from '../src/world/roads/build.js';
import { KIND, classAt, parseCover } from '../src/world/terrain/cover.js';
import { PROPS_FILE, parseProps } from '../src/world/props/format.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), json = (p) => JSON.parse(read(p));
const unzip = (p) => { const b = gunzipSync(read(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const cover = parseCover(unzip('public/data/terrain/cover.bin.gz')), areas = decodeAreas(unzip('public/data/roads/areas.bin.gz'));
const middle = (p) => { let a = 0, x = 0, z = 0; p.forEach(([x0, z0], i) => { const [x1, z1] = p[(i + 1) % p.length], c = x0 * z1 - x1 * z0; a += c; x += (x0 + x1) * c; z += (z0 + z1) * c; }); return [x / (3 * a), z / (3 * a)]; };
/** Does the paving of a square lie there? */
function paved(x, z) {
  for (const { xz, idx } of Object.values(areas)) for (let i = 0; i < idx.length; i += 3) {
    const s = [0, 1, 2].map((k) => { const a = idx[i + k], b = idx[i + (k + 1) % 3]; return (xz[2 * b] / 20 - xz[2 * a] / 20) * (z - xz[2 * a + 1] / 20) - (xz[2 * b + 1] / 20 - xz[2 * a + 1] / 20) * (x - xz[2 * a] / 20); });
    if (s.every((v) => v > 0) || s.every((v) => v < 0)) return true;
  }
  return false;
}

test('Place du Vallon: nine planted beds lie open in its asphalt, seven islands have a kerb all round', () => {
  const { pieces } = json('pipeline/cover/vallon.json'), beds = pieces.filter((p) => p.k === 'bed'), { isles } = json('pipeline/roads/roundabouts.json'), { rings } = json('public/data/roads/render.json');
  assert.equal(beds.length, 9); assert.equal(isles.length, 7);
  for (const { n, p } of beds) { const [x, z] = middle(p); assert.equal(classAt(cover, x, z), KIND.bed, n); assert.equal(paved(x, z), false, `${n}: asphalt on it`); }
  for (const { name, p } of isles) { const [x, z] = middle(p); assert.ok(rings.some((r) => { let mx = 0, mz = 0; for (let i = 0; i < r.length; i += 2) { mx += r[i] / (r.length / 2); mz += r[i + 1] / (r.length / 2); } return Math.hypot(mx - x, mz - z) < 1.5; }), name); }
  assert.equal(paved(397.3, -1411.3), true, 'the square round them stays asphalt');
  // nothing green right outside a kerb: asphalt or paving, of the square, of a street or as the photo shows it
  for (const { name, p } of isles) p.forEach(([x0, z0], i) => {
    const [x1, z1] = p[(i + 1) % p.length], l = Math.hypot(x1 - x0, z1 - z0) || 1, [cx, cz] = middle(p); let nx = (z1 - z0) / l, nz = (x0 - x1) / l;
    if ((cx - x0) * nx + (cz - z0) * nz > 0) { nx = -nx; nz = -nz; }
    const x = (x0 + x1) / 2 + nx * 0.4, z = (z0 + z1) / 2 + nz * 0.4;
    assert.ok(![KIND.grass, KIND.bed].includes(classAt(cover, x, z)) || paved(x, z), `${name}: green outside its kerb at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  });
});

test('Place Liliane-Bergier: long low steps of stone with earth between them', () => {
  const steps = parseProps(json(`public/data/${PROPS_FILE}`)).park.filter((o) => o.kind === 'seatWall' && Math.hypot(o.x + 832, o.z + 1385) < 24);
  assert.ok(steps.length >= 56, `${steps.length} stones`);
  const earth = json('pipeline/cover/bergier.json').pieces.filter((p) => p.k === 'soil'); assert.ok(earth.length >= 10);
  const seen = earth.filter(({ p }) => { const [x, z] = middle(p); return classAt(cover, x, z) === KIND.soil && !paved(x, z); }).length;
  assert.ok(seen >= earth.length * 0.8, `earth to be seen in ${seen} of ${earth.length} strips`);
});

test('a kitchen garden in the Cité: soil and rows of vegetables, though a car park of the map reaches over it', () => {
  for (const [x, z] of [[289.3, -840.3], [294.3, -839.3], [298.3, -838.3], [304.3, -837.3]]) {
    assert.equal(paved(x, z), false, `asphalt at (${x}, ${z})`); assert.ok([KIND.soil, KIND.bed].includes(classAt(cover, x, z)), `(${x}, ${z})`);
  }
  assert.equal(paved(281.3, -838.3), true, 'the car park beside it stays');
});

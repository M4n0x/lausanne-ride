// The land right round the map (w19): trees, streets and lawns, colours of the houses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { BELT, CORE, COVER, decodeBelt, encodeBelt, outside } from '../src/world/horizon/belt-format.js';
import { beltArrays, beltCell, REACH, TINT } from '../src/world/horizon/belt.js';
import { shadeFrame, shadeMatrix, SHADE_SIZE, SHADE_GLSL } from '../src/world/horizon/shade.js';
import { sunDirection } from '../src/world/sky/math.js';
import { orderByCells } from '../src/core/cells.js';
import { crownTint, parseTrees, SPECIES_COUNT, TREES_FILE } from '../src/world/trees/format.js';
import { decodeBlocks, houses, inBlock, ringGround } from '../pipeline/horizon/belt.mjs';

const dir = new URL('../public/data/', import.meta.url), size = (f) => fs.statSync(new URL(f, dir)).size;
const meta = JSON.parse(fs.readFileSync(new URL('horizon/horizon.json', dir), 'utf8'));
const trees = decodeBelt(gunzipSync(fs.readFileSync(new URL(`horizon/${BELT.trees}`, dir))));
const { V } = await decodeBlocks(), H = houses(V);
const cover = await sharp(new URL(`horizon/${BELT.cover}`, dir).pathname).removeAlpha().raw().toBuffer({ resolveWithObject: true });
/** [street, lawn, paved, water] at a point, as belt.js reads the three strips */
const classAt = (x, z) => {
  const w = COVER.x1 - COVER.in;
  let c, r;
  if (x < -COVER.in) [c, r] = [x - COVER.x0, z - COVER.z0]; else if (x > COVER.in) [c, r] = [x - COVER.in + w, z - COVER.z0]; else if (z < COVER.inN) [c, r] = [z - COVER.z0 + 2 * w, x + COVER.in]; else return null;
  if (x < COVER.x0 || x >= COVER.x1 || z < COVER.z0 || z >= COVER.z1) return null;
  const o = (Math.floor(r) * cover.info.width + Math.floor(c)) * 3, [R, G, B] = [0, 1, 2].map((k) => cover.data[o + k] > 127);
  return { street: R && !G, lawn: G && !R, paved: B, water: R && G };
};

test('trees round the map: many, all outside it, up to 2.5 km', () => {
  assert.equal(trees.length, meta.belt.count);
  assert.ok(trees.length > 60000 && trees.length < 85000, `${trees.length}`);
  for (const t of trees) {
    assert.ok(t.x < CORE.x0 || t.x > CORE.x1 || t.z < CORE.z0 || t.z > CORE.z1, `inside the map: ${t.x}, ${t.z}`);
    assert.ok(outside(t.x, t.z) < 2501 && t.height > 2 && t.height < 50 && t.radius >= 0.9 && t.radius <= 9 && t.type < SPECIES_COUNT);
  }
  const near = trees.filter((t) => outside(t.x, t.z) < 1300).length;
  assert.ok(near > 45000, `${near} in the first 1.3 km`);
});

test('they stand on the ground of the ring, not in the lake, in no house and on no street', async () => {
  const ground = await ringGround(meta.ring), squares = new Map();
  for (const h of H) { const xs = h.eaves.map((p) => p[0]), zs = h.eaves.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / 50); i <= Math.floor(Math.max(...xs) / 50); i++) for (let j = Math.floor(Math.min(...zs) / 50); j <= Math.floor(Math.max(...zs) / 50); j++) { const k = `${i},${j}`; if (!squares.has(k)) squares.set(k, []); squares.get(k).push(h.eaves); } }
  let street = 0;
  for (const t of trees) {
    const y = ground(t.x, t.z);
    assert.ok(y !== null && Math.abs(y - t.y) < 0.45, `${t.x}, ${t.z}: ground ${y}, foot ${t.y}`);     // (the file knows a place to 0.25 m)
    assert.ok(y > meta.lakeLevel - 0.3, `in the lake: ${t.x}, ${t.z}`);
    assert.ok(!(squares.get(`${Math.floor(t.x / 50)},${Math.floor(t.z / 50)}`) ?? []).some((e) => inBlock(e, t.x, t.z)), `in a house: ${t.x}, ${t.z}`);
    if (classAt(t.x, t.z)?.street) street++;
  }
  assert.ok(street < 20, `${street} stems on a street`);
});

test('no tree of the map stands there twice', () => {
  const raw = gunzipSync(fs.readFileSync(new URL(TREES_FILE, dir))), own = parseTrees(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)).filter((t) => Math.abs(t.x) > 1235 || Math.abs(t.z) > 1485);
  for (const t of trees.filter((q) => outside(q.x, q.z) < 15)) for (const o of own) assert.ok(Math.hypot(o.x - t.x, o.z - t.z) > 0.6 * Math.min(o.radius, t.radius), `${t.x}, ${t.z}`);
});

test('size: at most 900 KB more to download, and nothing of it before the first picture', () => {
  assert.ok(size(`horizon/${BELT.trees}`) + size(`horizon/${BELT.cover}`) + size('horizon/buildings.bin.gz') - 748014 < 880e3);
  const early = fs.readFileSync(new URL('../src/core/preload.js', import.meta.url), 'utf8');
  assert.ok(!early.includes('belt'));
});

test('what covers the ground: three strips, streets that run on from the map, lawns between them', () => {
  assert.deepEqual([cover.info.width, cover.info.height], [COVER.w, COVER.h]);
  const roads = JSON.parse(fs.readFileSync(new URL('roads/roads.json', dir), 'utf8')).ways;
  let met = 0, all = 0;
  for (const w of roads) {
    if (w.tunnel || w.bridge || w.layer < 0 || !['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(w.kind)) continue;
    for (let i = 0; i < w.pts.length; i += 2) {
      const [x, z] = [w.pts[i], w.pts[i + 1]];
      if (outside(x, z) < 1 || outside(x, z) > 60 || z > 1000) continue;
      all++; if (classAt(x, z)?.street) met++;
    }
  }
  assert.ok(all > 20 && met / all > 0.95, `${met} of ${all} points of streets beyond the edge`);
  let lawn = 0, n = 0;
  for (let x = -1900; x < 1900; x += 13) for (let z = -2150; z < 0; z += 13) { const c = classAt(x, z); if (c) { n++; if (c.lawn) lawn++; } }
  assert.ok(lawn / n > 0.4 && lawn / n < 0.75, `${lawn / n}`);
});

test('houses: roofs and walls in many colours, tiled roofs brown and not orange, flat ones grey', () => {
  const dv = (v, k) => V[v * 12 + 8 + k], tones = new Set(), walls = new Set();
  let orange = 0, colourful = 0, pitched = 0, flat = 0;
  for (const h of H) {
    const r = [0, 1, 2].map((k) => dv(h.roof, k)), spread = Math.max(...r) - Math.min(...r);
    tones.add(r.join()); walls.add([0, 1, 2].map((k) => dv(h.from, k)).join());
    if (h.flat) { flat++; if (spread > 45) colourful++; } else { pitched++; if (r[0] - r[2] > 80) orange++; }
  }
  assert.ok(tones.size > 100 && walls.size > 60, `${tones.size} roof tones, ${walls.size} wall tones`);
  assert.ok(orange / pitched < 0.1, `${orange} of ${pitched} pitched roofs orange`);
  assert.ok(colourful / flat < 0.05, `${colourful} of ${flat} flat roofs not grey`);
});

test('one mesh in cells, near trees first; its corners hold the place and size the shader reads', async () => {
  const some = trees.filter((_, i) => i % 40 === 0), { pos, tree, col, index } = await beltArrays(some, async () => {});
  some.forEach((t, i) => {
    const v = i * 4, w = tree[v * 4] * 0.2;
    assert.ok(Math.abs(pos[v * 3] + w * REACH - t.x) < 0.1 && Math.abs(pos[v * 3 + 1] + 0.2 - t.y) < 0.01 && Math.abs(pos[v * 3 + 2] + w * REACH - t.z) < 0.1);
    assert.ok(Math.abs(tree[v * 4 + 1] * 0.25 - t.height) < 0.13 && (tree[v * 4 + 3] >> 2) === t.flip);
  });
  assert.ok(Math.max(...crownTint([255, 255, 255], 4)) <= TINT && col.every((v) => v > 0));
  const cells = orderByCells(index, pos, beltCell), away = cells.map((c) => outside((c.lo[0] + c.hi[0]) / 2, (c.lo[2] + c.hi[2]) / 2));
  assert.ok(cells.length > 100 && cells.length < 700, `${cells.length} cells`);
  assert.ok(away.slice(0, 20).reduce((a, b) => a + b) / 20 < 200 && away.slice(-20).reduce((a, b) => a + b) / 20 > 2000);
  assert.deepEqual([...index].sort((a, b) => a - b), [...new Uint32Array(some.length * 6).map((_, i) => Math.floor(i / 6) * 4 + [0, 0, 1, 2, 2, 3][i % 6])]);
});

test('the file gives back what was put in', () => {
  const a = [{ x: 1300.5, z: -700, y: 512.4, height: 12.25, radius: 3.4, type: 6, flip: 1, rgb: [60, 84, 48] }, { x: -1400, z: 300.5, y: 380, height: 5, radius: 1.5, type: 1, flip: 0, rgb: [120, 90, 60] }];
  assert.deepEqual(decodeBelt(encodeBelt(a)).sort((p, q) => q.x - p.x), a);
});

test('shadows round the map: one picture from the sun holds the first 1.3 km; what is nearer to the sun lies in front', () => {
  const d = sunDirection(277, 13), F = shadeFrame(d), m = shadeMatrix(F), at = (x, y, z) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
  F.ax.forEach((a, i) => F.ax.forEach((b, k) => assert.ok(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] - (i === k ? 1 : 0)) < 1e-9)));
  for (const x of [CORE.x0 - 1300, CORE.x1 + 1300]) for (const z of [CORE.z0 - 1300, 1200]) for (const y of [373, 850]) {
    const [u, v, t] = at(x, y, z);
    assert.ok(u >= 0 && u <= SHADE_SIZE[0] && v >= 0 && v <= SHADE_SIZE[1] && t >= 0 && t <= 1, `${x}, ${y}, ${z}: ${u}, ${v}, ${t}`);
  }
  // a roof 20 m up hides the ground 20 / tan 13 deg further on, and nothing else
  const s = 20 / Math.tan(13 * Math.PI / 180), h = Math.hypot(d.x, d.z), roof = at(1300, 470, -90), shaded = at(1300 - d.x / h * s, 450, -90 - d.z / h * s);
  assert.ok(Math.hypot(roof[0] - shaded[0], roof[1] - shaded[1]) < 0.05 && shaded[2] > roof[2]);
  const px = Math.hypot(...[0, 1].map((r) => at(1310, 450, -90)[r] - at(1300, 450, -90)[r])) / 10;
  assert.ok(px > 0.15, `${px} pixels a metre along the ground`);
});

test('ground and houses of the ring read that picture', () => {
  const src = fs.readFileSync(new URL('../src/world/horizon/index.js', import.meta.url), 'utf8');
  assert.equal(src.match(/shadeUse\(/g)?.length, 2);
  assert.match(SHADE_GLSL, /if \(uShadeIs\.x < 0\.5\) return 1\.0;/);      // before it is drawn, and without shadows: full sun
});

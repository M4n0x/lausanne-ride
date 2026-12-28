// The crowns of the trees beside streets and paths (w23): where they begin, what stays free under them, and that every way of drawing them agrees.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CROWN_BASE, crownBase, encodeTrees, parseTrees, raised, RAISED, TREES_FILE, TYPE } from '../src/world/trees/format.js';
import { createModels, VARIANTS } from '../src/world/trees/geometry.js';
import { pieces, edgeGap } from '../src/world/roads/edges.js';

const hf = await Heightfield.load(), trees = parseTrees(await assets.loadBinary(TREES_FILE));
const ways = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url))).ways.filter((w) => !w.tunnel && !w.indoor && !w.area);
const DRIVABLE = /^(primary|secondary|tertiary|residential|unclassified|living_street|service|busway|bus_guideway)(_link)?$/;
const models = [createModels(0), createModels(1)];

test('crowns beside the streets are no flat discs on bare poles', () => {
  const up = trees.filter((t) => t.low > 0), flat = up.filter((t) => t.height - crownBase(t) < t.radius);
  assert.ok(up.length > 10000 && flat.length < 700, `${flat.length} of ${up.length} raised crowns are less deep than half their width`);      // 2,626 before; the laser has 37 over all lanes
  const q = up.map(crownBase).sort((a, b) => a - b); assert.ok(q[q.length >> 1] < 4, `half of them begin over ${q[q.length >> 1].toFixed(1)} m`);     // laser: 3 m over lanes, 2.5 m over paths
  assert.ok(new Set(up.map((t) => t.low)).size > 40, 'each at its own height');
});

test('no leaf hangs in the way of a bus in its lane, or of a rider on a path', () => {
  const grid = new Map(); for (const t of trees) { const k = `${Math.floor(t.x / 20)},${Math.floor(t.z / 20)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  // the lowest leaf of a model from so far outwards
  const skirt = models.flatMap((list) => list.map((g, m) => { const p = g.attributes.position, leaf = g.attributes.leaf, r = g.attributes.rise, out = []; for (let i = 0; i < p.count; i++) if (leaf.getX(i) > 0) out.push([Math.hypot(p.getX(i), p.getZ(i)), p.getY(i), r.getX(i)]); return { m, out: out.sort((a, b) => a[1] - b[1]) }; }));
  const bad = new Set(), seen = new Set();
  for (const w of ways) for (const p of pieces(w)) {
    const head = DRIVABLE.test(w.kind) ? 3.4 : 2.6, dx = p.x1 - p.x0, dz = p.z1 - p.z0;
    for (let i = Math.floor((Math.min(p.x0, p.x1) - 14) / 20); i <= Math.floor((Math.max(p.x0, p.x1) + 14) / 20); i++) for (let j = Math.floor((Math.min(p.z0, p.z1) - 14) / 20); j <= Math.floor((Math.max(p.z0, p.z1) + 14) / 20); j++) for (const t of grid.get(`${i},${j}`) ?? []) {
      const d = edgeGap(p, t.x, t.z); if (d > t.radius * 1.3 || bad.has(t)) continue;
      const u = Math.max(0, Math.min(1, ((t.x - p.x0) * dx + (t.z - p.z0) * dz) / (dx * dx + dz * dz || 1))), free = hf.getHeight(p.x0 + dx * u, p.z0 + dz * u) + head - (hf.getHeight(t.x, t.z) - t.sunk - 0.2);
      if (free > 0.8 * t.height) continue;                      // (a way over the tree's head: a street on the wall beside it)
      seen.add(t);
      for (const { m, out } of skirt) if (Math.floor(m / VARIANTS) === t.type && out.some(([r, y, rise]) => r * 2 * t.radius > Math.max(0, d) + 0.05 && raised(y, rise, t.low) * t.height < free - 0.05)) { bad.add(t); break; }
    }
  }
  assert.ok(seen.size > 8000, `${seen.size} trees over ways`);
  assert.ok(bad.size <= 0.01 * seen.size, `${bad.size} of ${seen.size}: ${[...bad].slice(0, 8).map((t) => `(${t.x}, ${t.z}) ${t.height} m, r ${t.radius}, type ${t.type}, low ${t.low}`).join(' | ')}`);
});

test('one model per kind: the raised crown keeps its top, its lowest leaf is where it shall be, and the far picture and the near model agree', () => {
  for (const list of models) {
    assert.equal(list.length, CROWN_BASE.length * VARIANTS);
    for (const g of list) for (const base of [0.1, 0.27, 0.5, 0.75]) {
      const p = g.attributes.position, leaf = g.attributes.leaf, rise = g.attributes.rise, low = g.userData.low; let least = 1;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), to = raised(y, rise.getX(i), base); if (leaf.getX(i) > 0) least = Math.min(least, to);
        assert.equal(raised(y, rise.getX(i), 0), y);
        if (leaf.getX(i) > 0 && y > low && y < 1) { const back = 1 - (1 - to) * (1 - low) / (1 - base); assert.ok(Math.abs(back - y) < 1e-5); }     // materials.js, makeImpostorMaterial: where the far picture looks
      }
      assert.ok(Math.abs(least - base) < 0.03 && Math.abs(raised(1, low, base) - 1) < 1e-6);
    }
  }
  assert.match(RAISED, /float raised\(float y, float rise, float base\)/); assert.doesNotMatch(RAISED, /\$\{/);
});

test('trees.bin: the height of the lowest leaf survives, never lower than asked for', () => {
  const t = { x: -12.3, z: 456.7, height: 9.25, radius: 3.1, type: TYPE.LIME, seed: 200, rgb: [60, 80, 50], sunk: 0.31 }, back = parseTrees(encodeTrees([{ ...t, low: 0.333 }, { ...t, x: 1249.9, z: -1499.9, low: 0 }]).buffer);
  assert.ok(back[0].low >= 0.333 && back[0].low < 0.345 && back[1].low === 0);
  for (const k of ['x', 'z', 'height', 'radius', 'type', 'seed']) assert.equal(back[0][k], t[k]);
  assert.deepEqual([back[0].rgb, back[0].sunk, back[1].x, back[1].z], [t.rgb, 0.31, 1249.9, -1499.9]);
  assert.equal(crownBase(back[1]), 9.25 * CROWN_BASE[TYPE.LIME]);
});

test('crowns begin where the laser saw the lowest boughs', () => {
  const measured = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/measured.json.gz', import.meta.url)))), at = new Map(trees.map((t) => [`${t.x},${t.z}`, t])), off = [];
  for (const [x, z, h, , , , , , , low] of measured) { const t = at.get(`${x},${z}`); if (t && low >= 2 && t.low > 0 && Math.abs(t.height - h) < 0.3) off.push(crownBase(t) - low); }
  off.sort((a, b) => a - b); const q = (p) => off[Math.floor(p * (off.length - 1))];
  assert.ok(off.length > 5000 && Math.abs(q(0.5)) < 0.3 && q(0.1) > -0.8 && q(0.8) < 1, `${off.length} trees: ${[0.1, 0.5, 0.8, 0.9].map((p) => q(p).toFixed(2))}`);
});

test('the trees the ground is built with have the same layout, and only format.js and trees_file.py know it', () => {
  const b = gunzipSync(fs.readFileSync(new URL('../pipeline/terrain/start/trees.bin.gz', import.meta.url))), held = parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  assert.ok(held.length > 25000 && held.every((t) => Math.abs(t.x) <= 1300 && Math.abs(t.z) <= 1550 && t.type < CROWN_BASE.length));
  const root = new URL('../pipeline/', import.meta.url), own = [];         // (three steps counted the bytes themselves: they would have read trunks at places where none is, without a word)
  for (const f of fs.readdirSync(root, { recursive: true })) if (/\.(py|mjs)$/.test(f) && !f.endsWith('trees_file.py')) { const s = fs.readFileSync(new URL(f, root), 'utf8'); if (/trees\.bin/.test(s) && /8 \+ 11 \*|\('r', 'V6'\)|b'CMT/.test(s)) own.push(f); }
  assert.deepEqual(own, []);
});

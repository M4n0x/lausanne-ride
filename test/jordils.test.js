// The two pale squares with the narrow lane between them at the Avenue des Jordils, and the four stone basins at the Rue du Bugnon (w19).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseCover, pieceAt, KIND } from '../src/world/terrain/cover.js';
import { parsePlants } from '../src/world/grass/format.js';
import { alongWay } from '../src/world/roads/build.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { parkSolids } from '../src/world/props/parks.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), json = (p) => JSON.parse(read(p));
const ways = json('public/data/roads/roads.json').ways, render = json('public/data/roads/render.json'), way = (id) => ways.find((w) => w.id === id);
const cover = parseCover(gunzipSync(read('public/data/terrain/cover.bin.gz')));
const at = (e, s, c) => { for (let i = 5; i < e.length; i += 5) if (s * 10 <= e[i]) { const u = (s * 10 - e[i - 5]) / (e[i] - e[i - 5]); return (e[i - 5 + c] + (e[i + c] - e[i - 5 + c]) * u) / 100; } return NaN; };

test('Avenue d\'Ouchy: the kerb runs straight past the mouth of the Avenue des Jordils', () => {
  const e = way(461919241).e, k = Array.from({ length: 41 }, (_, i) => at(e, 171 + i, 2));
  assert.ok(Math.max(...k) - Math.min(...k) < 0.15, `${Math.min(...k)} to ${Math.max(...k)} m`);
});

test('Avenue des Jordils: a lane under 4 m wide between the two squares, wider behind them', () => {
  const e = way(959889220).e;
  for (let s = 15; s <= 31; s++) { const w = at(e, s, 1) + at(e, s, 2); assert.ok(w > 2.5 && w < 4, `${w.toFixed(2)} m at ${s}`); }
  assert.ok(at(e, 40, 1) + at(e, 40, 2) > 8, 'the lane and its row of parking');
});

test('the two squares are paving with sandy fields, and no street', () => {
  assert.ok(!way(1376875712), 'the square mapped as a street');
  for (const [x, z, kind] of [[-473, 470.5, 'paving'], [-467, 477.8, 'paving'], [-471, 466.5, 'loose'], [-478, 488.5, 'paving'], [-471.5, 495, 'paving'], [-470, 489, 'loose'], [-477, 492, 'loose']]) assert.equal(pieceAt(cover, x, z)?.kind, KIND[kind], `${x}, ${z}`);
  const lane = way(959889220), p = lane.pts;
  for (const [x, z] of [[-473, 470.5], [-478, 488.5]]) for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz)));
    assert.ok(Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) > 2, `the lane's line runs over ${x}, ${z}`);
  }
});

const BASINS = [[442.47, -959.32], [460.99, -956.73], [479.51, -954.02], [497.92, -951.44]], T = (8.2 * Math.PI) / 180;
const place = ([x, z], u, v) => [x + u * Math.cos(T) - v * Math.sin(T), z + u * Math.sin(T) + v * Math.cos(T)];

test('Rue du Bugnon: a hedge knee to hip high round every basin, open in the middle of its north and south side', () => {
  const b = gunzipSync(read('public/data/grass/gardens.bin.gz')), plants = parsePlants(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const hedge = (x, z) => plants.some((h) => { const dx = h.x1 - h.x0, dz = h.z1 - h.z0, t = ((x - h.x0) * dx + (z - h.z0) * dz) / (dx * dx + dz * dz || 1); return t > -0.01 && t < 1.01 && h.height > 0.5 && h.height < 0.75 && Math.hypot(x - h.x0 - dx * t, z - h.z0 - dz * t) < h.width / 2; });
  for (const c of BASINS) {
    for (const [u, v] of [[-3, -5.45], [3, -5.45], [-3, 5.45], [3, 5.45], [-5.45, 0], [5.45, 0], [5.45, 4], [-5.45, -4]]) assert.ok(hedge(...place(c, u, v)), `no hedge ${u}, ${v} from ${c}`);
    for (const v of [-5.45, 5.45]) for (const u of [-0.4, 0, 0.4]) assert.ok(!hedge(...place(c, u, v)), `the opening is shut, ${u}, ${v} from ${c}`);
  }
});

test('Rue du Bugnon: the basins are a foot deep, their paving is level, and the ways keep clear of the seats', async () => {
  const hf = await Heightfield.load();
  for (const c of BASINS) {
    const floor = hf.getHeight(...c), rim = [[4, 0], [-4, 0], [0, 4], [0, -4]].map(([u, v]) => hf.getHeight(...place(c, u, v)));
    for (const y of rim) assert.ok(y - floor > 0.2 && y - floor < 0.45, `${(y - floor).toFixed(2)} m deep at ${c}`);
  }
  const seats = parseProps(json(`public/data/${PROPS_FILE}`)).park.filter((p) => p.kind === 'cornerSeat');
  assert.equal(seats.length, 8);
  for (const id of [329819569, 329819571, 769095947, 769095951]) {
    const w = way(id);
    for (const s of seats) for (const { ring } of parkSolids(s)) for (const [x, z] of ring) for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const dx = w.pts[i + 2] - w.pts[i], dz = w.pts[i + 3] - w.pts[i + 1], t = Math.max(0, Math.min(1, ((x - w.pts[i]) * dx + (z - w.pts[i + 1]) * dz) / (dx * dx + dz * dz)));
      assert.ok(Math.hypot(x - w.pts[i] - dx * t, z - w.pts[i + 1] - dz * t) > w.width / 2 + 0.25, `seat ${s.x}, ${s.z} on way ${id}`);
    }
  }
});

test('stretches of a path that are not drawn count from its first point, also where the path begins at a kerb', () => {
  // the way to the first basin begins in the middle of the street, its strip 3.7 m further on: what is hidden lay as much too far along (dark scraps on the slabs, no way to the south)
  const straight = [0, 0, 0, 20], cut = [0, 3.7, 0, 16], a = alongWay(straight, cut);
  assert.ok(Math.abs(a(0, 3.7, 0) - 3.7) < 1e-6 && Math.abs(a(0, 10, 6.3) - 10) < 1e-6);
  const u = alongWay([0, 0, 0, 10, 2, 10, 2, 0], [0, 3, 0, 10, 2, 10, 2, 1]);      // there and back again, 2 m apart
  assert.ok(Math.abs(u(1.2, 4, 14) - 18) < 0.01, `${u(1.2, 4, 14)}`);
  const w = way(329819569), [[from, to]] = render.yards[w.id];
  assert.ok(from > 5 && to < alongWay(w.pts, w.pts)(...w.pts.slice(-2), 40) - 5, 'a way to either street is left');
});

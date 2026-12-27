// Esplanade de Montbenon, its north-east corner over the Avenue Jean-Jacques-Mercier (report 119, w19): the steps in two flights behind the low front wall, the
// planted bank beside them and the balustrade of stone on the terrace. Heights: laser of 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseProps } from '../src/world/props/format.js';
import { buildFences } from '../src/world/props/strips.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url)), json = (p) => JSON.parse(read(p));
const hf = await Heightfield.load(), walls = parseWalls(JSON.parse(zlib.gunzipSync(read('public/data/walls/walls.json.gz')))), props = parseProps(json('public/data/props/props.json'));
const lines = json('pipeline/props/edges.json').lines.filter((l) => l.kind === 'balustrade'), ways = json('public/data/roads/roads.json').ways;
const near = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

test('the steps go up eastwards behind the front wall, turn, and come back west to the pavement above', () => {
  const as = [[-501.2, -732.08, 487.3], [-500.13, -731.68, 487.92], [-498.98, -731.37, 488.4], [-497.06, -730.85, 488.9], [-495.67, -729.57, 489.29], [-495.63, -728.4, 489.54],
    [-496.4, -727.28, 489.77], [-498, -727.23, 490.21], [-499.6, -727.18, 490.64], [-500.8, -727.14, 491.05], [-502, -727.1, 491.31]];
  for (const [x, z, y] of as) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.16, `${hf.getHeight(x, z).toFixed(2)} at (${x}, ${z}), measured ${y}`);
  const way = ways.find((w) => w.id === 560084448), low = ways.find((w) => w.id === 1307019566), high = ways.find((w) => w.id === 1086220749);
  assert.ok(low.nodes.includes(way.nodes[0]) && high.nodes.includes(way.nodes[way.nodes.length - 1]), 'their ends lie on the pavements');
  assert.equal(ways.some((w) => w.id === 1307019569), false, 'no path through the front wall');
});

test('bank and pavement beside them lie as measured, the front wall between them', () => {
  for (const [x, z, y] of [[-491, -727, 489.4], [-487, -727, 488.52], [-493, -729, 489.14], [-489, -725, 489.79], [-501.2, -729.4, 490.2], [-491, -731, 486.59], [-497, -733, 486.95], [-485, -729.4, 486.27], [-505, -731, 491.35]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.35, `${hf.getHeight(x, z).toFixed(2)} at (${x}, ${z}), measured ${y}`);
  const own = walls.filter((w) => String(w.id).startsWith('yard-montbenon')), old = walls.filter((w) => String(w.id).startsWith('street-23405497') && w.pts.some((p) => p.x > -503));
  assert.ok(own.length >= 2);
  assert.deepEqual(old.map((w) => w.pts.map((p) => `${p.x},${p.z}`).join(' ')), [], 'what the rule had found there is gone');
});

test('a balustrade stands along the whole edge of the terrace, no steel railing beside it', () => {
  const F = props.fences.flatMap((f) => f.pts.slice(1).map((b, k) => ({ f, a: f.pts[k], b })));
  let n = 0;
  for (const l of lines) for (let k = 1; k < l.p.length; k++) {
    const [a, b] = [l.p[k - 1], l.p[k]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s < L; s += 0.5) {
      const x = a[0] + ((b[0] - a[0]) * s) / L, z = a[1] + ((b[1] - a[1]) * s) / L, at = F.filter((q) => near(x, z, q.a, q.b) < 0.9); n++;
      assert.ok(at.some((q) => q.f.balustrade), `nothing at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      assert.ok(at.every((q) => q.f.balustrade), `a railing of steel as well at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
  assert.ok(n > 130, `${n} places looked at`);
  assert.deepEqual(props.park.filter((p) => ['posterColumn', 'globeLamp'].includes(p.kind)).length, 3, 'the column for posters and the lamps on the end piers');
});

test('a balustrade: piers in even bays, turned balusters between them, every face towards its normal', () => {
  const [one] = [...buildFences([{ height: 0.94, balustrade: true, pts: [[10, 10], [14, 11], [23.2, 13.3]] }], () => 400).values()], P = one.pos, N = one.nor, tops = [];
  for (let i = 0; i < P.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((k) => P.slice(i + k, i + k + 3)), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n[0] * N[i] + n[1] * N[i + 1] + n[2] * N[i + 2] > 0, `face ${i / 9} looks the wrong way`);
    if (N[i + 1] === 1 && a[1] > 401) tops.push(a[0]);
  }
  assert.ok(Math.abs(Math.max(...P.filter((_, i) => i % 3 === 1)) - 401.03) < 0.02, 'the piers stand a hand higher than the coping');
  assert.ok(Math.max(...tops) - Math.min(...tops) > 12, 'from the first pier to the last');
  assert.ok(P.length / 9 / 13.6 < 90, `${(P.length / 9 / 13.6).toFixed(0)} triangles a metre`);
});

// Roofs that the laser of 2025 saw are drawn and stand over the ground; the car park on the roof at the Rue du Grand-Chêne has an edge; drives
// under open sky are no part of a house (w19, reports 77, 76, 75).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { ground, buried } from '../tools/ground-over-roofs.mjs';
import { drawnWalls } from '../tools/ghost-walls.mjs';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import assets from '../src/core/assets.js';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url));
const hf = await ground();
const inside = (ring, x, z) => {
  let r = false;
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) if (ring[i][1] > z !== ring[k][1] > z && x < (ring[k][0] - ring[i][0]) * (z - ring[i][1]) / (ring[k][1] - ring[i][1]) + ring[i][0]) r = !r;
  return r;
};
/** The upward and downward faces of house `id` over x, z: [heights]. */
const { byId, chunks, decode } = await loadBuildings();
function facesAt(id, x, z) {
  const out = [];
  for (const [ci, s0, n] of byId.get(id) ?? []) {
    const { pos, idx, o, s } = decode(chunks[ci]);
    for (let t = s0; t < s0 + n; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => { const v = 4 * idx[3 * t + k]; return [0, 1, 2].map((q) => o[q] + pos[v + q] * s); });
      const d = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (Math.abs(d) < 1e-6) continue;
      const v = ((z - a[2]) * (c[0] - a[0]) - (x - a[0]) * (c[2] - a[2])) / d, w = ((b[2] - a[2]) * (x - a[0]) - (b[0] - a[0]) * (z - a[2])) / d;
      if (v >= 0 && w >= 0 && v + w <= 1) out.push(a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]));
    }
  }
  return out;
}

test('the shops along the Avenue Jean-Jacques-Mercier have their roofs, over the ground (w19, report 77)', () => {
  for (const [x, z, y] of [[-440, -731, 482.5], [-452, -735, 483.9], [-468, -740, 483.9], [-482, -744, 485.5], [-492, -748, 485.5], [-505, -751, 485.5], [-516, -755, 485.5], [-548, -765, 487.7]]) {
    const top = Math.max(-Infinity, ...facesAt(868, x, z));
    assert.ok(Math.abs(top - y) < 0.6, `roof at ${x}, ${z}: ${top.toFixed(1)}, the laser has ${y}`);
    assert.ok(hf.getHeight(x, z) < top - 0.3, `the ground at ${x}, ${z} stands at ${hf.getHeight(x, z).toFixed(1)}`);
  }
});

test('no ground comes up through a roof the laser saw (w19)', async () => {
  const b = zlib.gunzipSync(read('pipeline/buildings/seen_roofs.bin.gz')), nz = b.readUInt32LE(0), nx = b.readUInt32LE(4);
  const seen = (x, z) => { const k = Math.floor(z + 1510) * nx + Math.floor(x + 1260); return k >= 0 && k < nz * nx && (b[8 + (k >> 3)] >> (7 - (k & 7))) & 1; };
  const list = (await buried(hf)).filter((p) => p.ground > p.roof + 0.3 && seen(p.x, p.z));
  const by = new Map();
  for (const p of list) by.set(p.id, (by.get(p.id) ?? 0) + 0.25);
  assert.ok(!(by.get(868) > 4), `house 868: ${by.get(868)} m2`);
});

test('a yard on a garage that goes on level with the ground beside it is ground, no roof in sight (w19)', () => {
  // (held for roofs these yards lost their ground, which was then 3 m down beside the houses)
  const b = zlib.gunzipSync(read('pipeline/buildings/seen_roofs.bin.gz')), nx = b.readUInt32LE(4);
  const seen = (x, z) => { const k = Math.floor(z + 1510) * nx + Math.floor(x + 1260); return (b[8 + (k >> 3)] >> (7 - (k & 7))) & 1; };
  for (const [x, z, y] of [[-17, -1301, 525.6], [921, -725, 561.1], [925, -723, 561.1], [-1169, -391, 437.1], [11, 575, 406.5], [25, 581, 406.4], [-223, 599, 398.5], [-187, 609, 398.6]]) {
    assert.ok(!seen(x, z), `${x}, ${z} is held for a roof`);
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.45, `yard at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(1)}, the laser has ${y}`);
  }
  assert.ok(seen(-492, -748) && seen(-548, -765), 'the shops under the street are roofs');
});

test('the planted roof of the gym hall at the Elysée school is a roof: whole, over the ground, though a path runs along it at its level (w27)', () => {
  // (held for a garden on a garage it was laid under the ground, which climbs inside the hall from the pitch to the path: holes, and earth between them)
  for (const [x, z] of [[-240, 600], [-230, 602], [-225, 604], [-217, 609], [-205, 612], [-190, 617], [-195, 624], [-182, 622]]) {
    const top = Math.max(-Infinity, ...facesAt(2531, x, z));
    assert.ok(Math.abs(top - 398.2) < 0.6, `roof at ${x}, ${z}: ${top.toFixed(1)}`);
    assert.ok(hf.getHeight(x, z) < top - 0.3, `the ground at ${x}, ${z} stands at ${hf.getHeight(x, z).toFixed(1)}`);
  }
});

test('the terrace of the cathedral does not come up through the roof at the foot of its bastion (w19)', async () => {
  // (what lies across a wall is not the ground before a house: pipeline/terrain/fronts.py)
  // (the yard beside it lies 0.2 m over the rim of that roof as drawn, which the survey has 0.5 m lower than the laser: no fault of the terrace)
  const list = (await buried(hf, [36, -912, 46, -900])).filter((p) => p.ground > p.roof + 0.5);
  assert.equal(list.length, 0, `${list.length} points, ${list.slice(0, 3).map((p) => `${p.x}, ${p.z}: ${(p.ground - p.roof).toFixed(1)} m`).join('; ')}`);
});

test('the car park on the roof at the Rue du Grand-Chêne is level up to its edge and ends there (w19, report 76)', () => {
  // 1 m inside the edges the deck, 1 m outside what the laser has there
  for (const [x, z] of [[-255, -668], [-257, -662], [-260, -673.6], [-268, -675.4], [-276, -677], [-279.4, -677.8], [-282.5, -671], [-270, -660], [-262.8, -650], [-284.4, -655.5]])
    assert.ok(Math.abs(hf.getHeight(x, z) - 497.3) < 0.3, `deck at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
  for (const [x, z, y] of [[-260, -676.2, 496.2], [-275, -679.4, 496.2], [-259.3, -653, 494.7], [-259.9, -646, 495.7], [-286, -659, 494.6]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.6, `beside the deck at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, not ${y}`);
});

test('no roof of a house lies in the deck of that car park, the head of the stairs stands on it (w19, report 76)', () => {
  for (const [x, z] of [[-257, -670], [-260, -663], [-268, -668], [-280, -672], [-283, -671], [-280, -648], [-266, -641]])
    assert.ok(!facesAt(973, x, z).some((y) => y > 496), `house 973 at ${x}, ${z}`);
  const all = [...byId.keys()].filter((id) => id > 3000).flatMap((id) => facesAt(id, -273.5, -649));
  assert.ok(all.some((y) => Math.abs(y - 499.9) < 0.4), 'its roof is 2.7 m over the deck');
});

test('what lies under open sky is no part of a house: no ceiling, no collider, a wall along it (w19, report 75)', async () => {
  const open = JSON.parse(read('pipeline/buildings/overhangs.json')).open.filter((r) => r.sky);
  assert.ok(open.length >= 9);
  const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((q) => ({ id: q.id, points: Array.from({ length: q.ring.length / 2 }, (_, k) => [q.ring[2 * k], q.ring[2 * k + 1]]) }));
  for (const r of open) for (const ring of r.sky) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    let n = 0, roofed = 0, held = 0;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.7) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.7) {
      if (![[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([a, b]) => inside(ring, x + a, z + b))) continue;
      n++;
      if (facesAt(r.b, x, z).some((y) => y > hf.getHeight(x, z) + 1.5)) roofed++;
      if (rings.some((q) => q.id === r.b && inside(q.points, x, z))) held++;
    }
    assert.ok(n > 3 && roofed <= 0.03 * n, `house ${r.b} at ${ring[0]}: ${roofed} of ${n} points have something of it over them`);
    assert.ok(held <= 0.03 * n, `house ${r.b} at ${ring[0]}: ${held} of ${n} points stop the bike`);
  }
  // the drive beside house 1634: a wall from the ground to the roof along its side
  const walls = await drawnWalls(), grid = [...walls.values()].flat().filter((T) => T[9] === 1634);
  assert.ok(grid.some((T) => T[10] > 446 && Math.min(T[1], T[4], T[7]) < 440.5 && [0, 3, 6].every((k) => Math.hypot(T[k] + 151, T[k + 2] + 128) < 14)));
});

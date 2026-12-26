// The station's south side along the Rue du Simplon (w19, reports 114, 115): entrance, footbridge, old platform 5, building yard. Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CollisionWorld } from '../src/physics/collision.js';
import { COLLIDERS, LAYERS } from '../src/world/layers.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as A from '../src/core/assets.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { inRing } from '../src/world/buildings/hide.js';
import { withOpenings } from '../src/world/subways/openings.js';
import { buildSimplon } from '../src/world/simplon/mesh.js';
import { FACE, FENCES, BOXES, KIOSK, ENTRY, QUAY, corners, line } from '../src/world/simplon/plan.js';

const assets = A.assets ?? A.default ?? A, json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const roads = json('roads/roads.json').ways;
let world, hf, rings;
before(async () => {
  hf = await Heightfield.load(); world = new CollisionWorld(hf);
  for (const c of COLLIDERS) await (await c.load()).registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  const b = await assets.loadBinary(FOOTPRINTS_FILE); rings = parseFootprints(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b);
});
/** Walks along P [[x, z], …] from level y on: every 0.1 m a floor within a step's height, room for a handlebar; → the level at its end */
function walk(P, y) {
  const L = line(P);
  for (let s = 0; s <= L.L; s += 0.1) {
    const [x, z] = L.at(s), g = world.groundAt(x, z, y + 0.3, {});
    assert.ok(Math.abs(g.y - y) < 0.24, `a step of ${(g.y - y).toFixed(2)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    y = g.y;
    const h = world.collide(x, z, 0.3, y + 0.05, {}); assert.ok(!h.hit, `against ${h.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  return y;
}

test('what was pulled down is gone: the end of the row at the square, the block and the roof of platform 5', () => {
  for (const [x, z] of [[-330, -220], [-340, -215], [-308, -213], [-300, -207], [-460, -255], [-430, -240], [-390, -232]]) {
    const r = rings.find((q) => inRing(x, z, q.ring)); assert.ok(!r, `house ${r?.id} at ${x}, ${z}`);
  }
  assert.ok(rings.some((q) => inRing(-280, -200, q.ring)), 'the rest of the row stands');
});

test('levels of the laser: platform, ledge, street, yard', () => {
  for (const [x, z, y] of [[-431, -249, 447.6], [-399, -239, 447.6], [-385, -231, 447.5], [-409, -233, 443.42], [-395, -229, 443.42], [-471, -251, 443.42], [-409, -227, 437.75], [-351, -227, 438.75], [-331, -219, 438.7], [-309, -219, 439.25]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.3, `${hf.getHeight(x, z).toFixed(2)} at ${x}, ${z}, laser ${y}`);
});

test('the platform over the stairs of the entrance is whole, no ground hangs through their ceiling', () => {
  for (let x = -312; x < -305.5; x += 0.5) for (let z = -232; z < -228; z += 0.5) assert.ok(Math.abs(hf.getHeight(x, z) - 447.0) < 0.25, `${hf.getHeight(x, z).toFixed(2)} at ${x}, ${z}, laser 447.03`);
});

test('the entrance: from the square up the steps into the subway under the tracks', () => {
  const y = walk([[-311, -214], [-309.3, -222], [-308.48, -226.15], [-306.85, -233.1], [-306.3, -235.3], [-303.1, -247.1]], 439.0);
  assert.ok(Math.abs(y - 443.65) < 0.1, `${y}`);
  walk([[-305.5, -219], [-303.95, -224.85], [-303.05, -231.8]], 439.25);       // and to the lift
});

test('the footbridge: from the street up its stairs into the western subway', () => {
  const y = walk([[-427.5, -232.4], [-430, -233.8], [-442, -237.7], [-443.6, -238.4], [-442.55, -242.95], [-441.0, -248.3], [-436.5, -263.7]], hf.getHeight(-427.5, -232.4));
  assert.ok(Math.abs(y - 443.55) < 0.12, `${y}`);
});

test('an opening half way up a wall leaves the wall below it', () => {
  const w = { kind: 'osm', pts: [[0, 0], [10, 0]].map(([x, z]) => ({ x, z, yb: 0, yt: 9, nx: 0, nz: 1, back: 0 })) };
  const room = { box: [4, 5.7, -2, 6, 8.04, 2], planes: [[-1, 0, 0, 4], [1, 0, 0, -6], [0, 0, -1, -2], [0, 0, 1, -2], [0, 1, 0, -8.04], [0, -1, 0, 5.7]] };
  const under = withOpenings([w], [room]).filter((q) => q.under);
  assert.equal(under.length, 1); assert.ok(under[0].pts.every((p) => p.yb === 0 && Math.abs(p.yt - 5.98) < 0.01));
  room.box[1] = -0.3; room.planes[5][3] = -0.3;                                  // (level with its foot: nothing stays)
  assert.equal(withOpenings([w], [room]).filter((q) => q.under).length, 0);
});

test('canopy, signs, arches and site: drawn within the budget, free of the ways', () => {
  assert.ok(LAYERS.some((l) => l.name === 'simplon') && COLLIDERS.some((l) => l.name === 'simplon'));
  const { solid, clear, signs } = buildSimplon((x, z) => hf.getHeight(x, z));
  assert.ok((solid.idx.length + clear.idx.length) / 3 < 16000); assert.equal(signs.length, 5);
  assert.ok(![...solid.pos, ...clear.pos].some((v) => !Number.isFinite(v)));
  for (const m of ENTRY.mouths) assert.ok(m.s - m.w / 2 > ENTRY.from && m.s + m.w / 2 < ENTRY.to, 'an opening beside the canopy');
  const solidLines = [...FENCES.map((f) => f.P), QUAY, ...[...BOXES, KIOSK].map((b) => [...corners(b), corners(b)[0]])].map(line);
  for (const w of roads) {
    if (w.tunnel || w.layer > 0 || w.level) continue;
    for (const L of solidLines) for (let s = 0; s <= L.L; s += 0.5) {
      const [x, z] = L.at(s);
      for (let k = 0; k + 3 < w.pts.length; k += 2) {
        const [a, b, c, d] = w.pts.slice(k, k + 4), l2 = (c - a) ** 2 + (d - b) ** 2 || 1, u = ((x - a) * (c - a) + (z - b) * (d - b)) / l2, t = Math.min(1, Math.max(0, u)), e = Math.hypot(x - a - t * (c - a), z - b - t * (d - b));
        const past = (u < 0 && !k) || (u > 1 && k + 5 > w.pts.length);           // (beyond the end of a way: only not on its very end)
        assert.ok(e > (past ? 0.6 : w.width / 2 + 0.2), `way ${w.id} (${w.width} m) ${e.toFixed(2)} m from a fence or container at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
  assert.ok(FACE.L > 110);
});

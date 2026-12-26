// The Escalier de l'Université beside the Palais de Rumine, the round terrace behind it (w19, reports 91 and 89).
// Levels: laser points of 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../src/core/heightfield.js';
import { buildAll } from '../src/world/hero-palud/index.js';
import { BALLS } from '../src/world/hero-palud/rumine.js';
import { parseWalls, railPieces } from '../src/world/walls/format.js';

const gz = (p) => zlib.gunzipSync(fs.readFileSync(new URL('../public/data/' + p, import.meta.url)));
const walls = parseWalls(JSON.parse(gz('walls/walls.json.gz'))), hf = await Heightfield.load();
const named = (id) => walls.filter((w) => w.id === id);
const near = (a, b, x, z) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return { t, d: Math.hypot(x - a.x - dx * t, z - a.z - dz * t) }; };
/** distance to a wall, and its top there */
const onWall = (list, x, z) => {
  let best = { d: Infinity };
  for (const w of list) for (let k = 0; k + 1 < w.pts.length; k++) { const a = w.pts[k], b = w.pts[k + 1], q = near(a, b, x, z); if (q.d < best.d) best = { d: q.d, top: a.yt + (b.yt - a.yt) * q.t, foot: a.yb + (b.yb - a.yb) * q.t }; }
  return best;
};

test("Escalier de l'Université: one wall with a railing holds the terrace from the head of the stairs to the square", () => {
  const w = named('rumine-terrasse');
  assert.equal(w.length, 1, 'in one piece');
  for (const [x, z] of [[-34, -975.3], [-38, -977.3], [-42, -979.2], [-46, -981.2], [-50, -982.1], [-54, -981.3], [-58, -980.2], [-63.5, -975], [-64.2, -960]]) {
    const q = onWall(w, x, z);
    assert.ok(q.d < 0.35, `${q.d.toFixed(2)} m off at ${x}, ${z}`);
    assert.ok(q.top > 508.2 && q.top < 509.3, `its top at ${x}, ${z}: ${q.top.toFixed(2)}`);
  }
  const rails = railPieces(w[0]), L = w[0].pts.reduce((s, p, k) => k ? s + Math.hypot(p.x - w[0].pts[k - 1].x, p.z - w[0].pts[k - 1].z) : 0, 0);
  assert.ok(rails.reduce((s, r) => s + Math.hypot(r[2] - r[0], r[3] - r[1]), 0) > L - 0.5, 'the railing runs along all of it');
});

test("Escalier de l'Université: landing, yard and terrace lie level between their walls, no ground sticks out over one", () => {
  const at = (x, z, y, what) => { const h = hf.getHeight(x, z); assert.ok(Math.abs(h - y) < 0.4, `${what} at ${x}, ${z}: ${h.toFixed(2)}, not ${y}`); };
  for (const [x, z] of [[-48.5, -984], [-49.5, -986], [-47.5, -986], [-50, -983]]) at(x, z, 503.4, 'landing');
  for (const [x, z] of [[-56, -983], [-54.5, -982.5], [-53.5, -983.3]]) at(x, z, 500.55, 'yard behind the kiosk');
  for (const [x, z] of [[-60, -978.5], [-55, -979], [-51, -980.5], [-46, -980], [-41, -977.5], [-62, -972]]) at(x, z, 508.6, 'terrace');
  for (const id of ['rumine-terrasse', 'rumine-hof']) for (const w of named(id)) for (let k = 0; k + 1 < w.pts.length; k++) for (const t of [0.1, 0.5, 0.9]) for (const o of [0.15, 0.6, 1.2]) {
    const a = w.pts[k], b = w.pts[k + 1], x = a.x + (b.x - a.x) * t - (a.nx + (b.nx - a.nx) * t) * o, z = a.z + (b.z - a.z) * t - (a.nz + (b.nz - a.nz) * t) * o, top = a.yt + (b.yt - a.yt) * t;
    if (id === 'rumine-hof' && onWall(named('rumine-terrasse'), x, z).d < 0.6) continue;      // (its end stands in the wall of the terrace: that is the upper terrace)
    assert.ok(hf.getHeight(x, z) < top + 0.1, `ground ${(hf.getHeight(x, z) - top).toFixed(2)} m over ${id} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test("Escalier de l'Université: the broad flight between two stone parapets", () => {
  for (const id of ['rumine-rampe-s', 'rumine-rampe-n']) {
    const [w] = named(id); assert.ok(w, id);
    const mid = w.pts[Math.floor(w.pts.length / 2)], over = mid.yt - hf.getHeight(mid.x - mid.nx * 1.0, mid.z - mid.nz * 1.0);
    assert.ok(over > 0.5 && over < 1.5, `${id}: ${over.toFixed(2)} m over the steps`);
  }
  const F = JSON.parse(fs.readFileSync(new URL('../public/data/stairs/stairs.json', import.meta.url))).flights, [low, up] = [113, 925170079].map((id) => F.find((f) => f.id === id));
  assert.ok(low && up, 'both parts of the lower flight');
  assert.equal(low.n[0] + up.n[0], 22, 'steps');
  assert.deepEqual([low.p[2], low.p[3], low.y.at(-1)], [up.p[0], up.p[1], up.y[1]], 'one goes on where the other ends');
  assert.ok(Math.abs(hf.getHeight(-57.6, -989.4) - low.y[1]) < 0.15 && Math.abs(hf.getHeight(-50, -986) - up.y.at(-1)) < 0.15, 'from the ground of the square to the landing');
});

test('behind the palace: no hut, and one parapet all round the terrace (report 89)', () => {
  const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const b = gz('buildings/footprints.bin.gz'); let off = 8; const at = [];
  for (let n = b.readUInt32LE(4); n > 0; n--) {
    const id = b.readUInt32LE(off), m = b.readUInt32LE(off + 12), ring = Array.from({ length: m }, (_, k) => [b.readFloatLE(off + 16 + 8 * k), b.readFloatLE(off + 20 + 8 * k)]); off += 16 + 8 * m;
    for (const [x, z] of [[16, -1110.5], [13.5, -1108]]) if (inside(ring, x, z)) at.push([id, x, z]);
  }
  assert.deepEqual(at, [], 'houses the laser of 2025 does not have');
  const w = [...named('rumine-nord'), ...named('rumine-nord-o')]; assert.equal(w.length, 2);
  for (let a = -145; a <= 20; a += 5) {                  // (its outer face: 16 m from the middle in the west, 14.4 in the east)
    const r = 15.4 - 0.9 * Math.cos((a * Math.PI) / 180), q = onWall(w, 30.5 + r * Math.cos((a * Math.PI) / 180), -1105.5 + r * Math.sin((a * Math.PI) / 180));
    assert.ok(q.d < 0.8 && Math.abs(q.top - 514.4) < 0.15, `at ${a} degrees: ${q.d.toFixed(2)} m off, top ${q.top?.toFixed(2)}`);
  }
  for (const [x, z] of [[20, -1110], [30, -1117], [40, -1108], [43.5, -1105.5]]) assert.ok(Math.abs(hf.getHeight(x, z) - 512.8) < 0.35, `the ground on top at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
});

test("Escalier de l'Université: a stone ball on the post at the foot of each parapet, in the near model of the palace and in the far one", () => {
  const { rumine } = buildAll(JSON.parse(fs.readFileSync(new URL('../public/data/hero-palud/palud.json', import.meta.url))), hf);
  for (const lod of ['near', 'far']) for (const [x, z] of BALLS.at) {
    let top = -Infinity;
    for (const { pos } of Object.values(rumine[lod].parts)) for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i] - x, pos[i + 2] - z) < 0.5) top = Math.max(top, pos[i + 1]);
    assert.ok(Math.abs(top - BALLS.top) < 0.05, `${lod}, ${x}, ${z}: ${top}`);
  }
});

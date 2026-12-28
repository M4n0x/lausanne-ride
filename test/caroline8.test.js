// Rue Caroline 8 (w20, report 142: "missing parking entry"): the mouth of the car park under the house is open, a turning lane leads to it past the pavement, one rides in and out.
// Heights, the kerb and the paint were read once from the laser survey of 2025 and the aerial photo of 2023 and are written down here. Reads public/data and the pipeline's own tables only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { C8, c8Floor, c8Pavement, c8Open, c8Frame } from '../src/world/hero-palud/caroline8.js';
import { walk } from '../src/world/hero-palud/caroline.js';
import { canPaint } from '../src/world/roads/markings.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url))), { world, heightfield: hf } = await loadWorld(), W = walk(C8.line), at = (s, c) => W.off(s, c), mid = (C8.mouth[0] + C8.mouth[1]) / 2;
const make = (lod) => { const B = new Builder(); KNOWN.caroline8.build(B, { lod }); return B; }, near = make('near');
const tris = (B, mats = Object.keys(B.parts)) => mats.flatMap((m) => { const { pos: P, col } = B.parts[m]; return Array.from({ length: P.length / 9 }, (_, i) => ({ v: [0, 3, 6].map((k) => P.slice(9 * i + k, 9 * i + k + 3)), col: col.slice(9 * i, 9 * i + 3) })); });
/** Does anything of the model lie across the way from a to b (world [x, y, z])? */
function blocked(T, a, b) {
  const d = b.map((v, i) => v - a[i]), x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return T.some(({ v }) => { const e = v[1].map((q, i) => q - v[0][i]), f = v[2].map((q, i) => q - v[0][i]), h = x(d, f), D = dot(e, h); if (Math.abs(D) < 1e-9) return false; const s = a.map((q, i) => q - v[0][i]), u = dot(s, h) / D, q = x(s, e), w = dot(d, q) / D, t = dot(f, q) / D; return u > 0 && w > 0 && u + w < 1 && t > 0 && t < 1; });
}

test('the mouth of the garage is open, 5.5 m wide and 2.5 m high; the walls beside it are not', () => {
  const T = tris(near), look = (s, up, deep) => { const [x, z] = at(s, 2), [x1, z1] = at(s, -deep), y = c8Pavement(s) + up; return blocked(T, [x, y, z], [x1, y, z1]); };
  for (let s = C8.mouth[0] + 0.3; s < C8.mouth[1] - 0.2; s += 0.4) assert.ok(!look(s, 1.2, 1.5), `something across the mouth at ${s.toFixed(1)}`);
  for (const s of [20, 27, 31, 36, 45]) assert.ok(look(s, 1.2, 2), `no wall at ${s}`);
  for (const s of [C8.mouth[0] + 0.4, mid, C8.mouth[1] - 0.4]) { assert.ok(!look(s, 1.9, 0.2), `lintel too low at ${s}`); assert.ok(look(s, 3.4, 1), `no house over the mouth at ${s}`); }
});

test('the block of the house is cut open there up to the lintel, and nowhere else', () => {
  const [cx, cz] = at(mid, -3), mine = json('pipeline/buildings/collider_patches.json').patches.filter((p) => p.op === 'cut' && p.ring && Math.hypot(p.ring[0][0] - cx, p.ring[0][1] - cz) < 8);
  assert.equal(mine.length, 1); assert.deepEqual(mine[0].ring, c8Open(), 'the ring of the model: run the tool again after a change of the mouth'); assert.equal(mine[0].over, C8.mouth[2]);
  const inside = (s, c, up = 0) => { const [x, z] = at(s, c); return world.insideSolid(x, z, c8Floor(s, c) + up); };
  for (const c of [0.4, -1, -3, -5, -7]) assert.ok(!inside(mid + 1, c), `shut ${c} m before the wall`); for (const s of [15, 20, 28, 34, 42]) assert.ok(inside(s, -1), `open at ${s}`);
});

test('no closed gate is laid across the mouth', () => {
  const { gates } = json('pipeline/buildings/gates.json'), [x, z] = at(mid, 0); assert.ok(gates.length > 100);
  for (const g of gates) assert.ok(Math.hypot((g.l[0] + g.l[2]) / 2 - x, (g.l[1] + g.l[3]) / 2 - z) > 12, `gate at ${g.l}`);
});

/** Rides along [[x, z], …], steering for the next point. */
function ride(P) {
  const [x, z] = P[0], [x1, z1] = P[1], s = createBikeState({ x, z, y: world.groundAt(x, z, 519).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let k = 1;
  for (let i = 0; i < 120 * 60 && k < P.length; i++) {
    const [tx, tz] = P[k], d = Math.hypot(tx - s.x, tz - s.z); if (d < 1) { k++; continue; }
    let e = Math.atan2(tx - s.x, -(tz - s.z)) - s.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(s, { throttle: s.speed > 3.2 ? 0 : 1, steer: Math.max(-1, Math.min(1, 2.5 * e)), brake: 0, boost: false }, 1 / 120, world);
  }
  return { k, s };
}
test('one rides from the turning lane through the mouth into the garage, and out again', () => {
  const lane = [[289.2, -751.2], [294.2, -755.3], [299.6, -758.9]], way = [...lane, at(mid + 1.2, 3.4), at(mid + 0.4, 0), at(mid + 0.6, -3.2)];
  for (const [name, P] of [['in', way], ['out', [...way].reverse()]]) { const r = ride(P); assert.equal(r.k, P.length, `${name}: stopped at ${r.s.x.toFixed(1)}, ${r.s.z.toFixed(1)} by ${r.s.lastHit?.id}`); }
});

test('board, canopy and shop windows are there; from afar the front keeps its colours', () => {
  const T = tris(near, ['paint']), F = c8Frame(), over = (pick, y0, y1) => T.filter((t) => pick(t.col) && t.v.every((p) => p[1] > y0 && p[1] < y1)), led = over((c) => c[1] > 0.4 && c[1] > 3 * c[0], ...C8.board.y);
  assert.ok(led.length > 30, `free places in green light: ${led.length}`); const [x, z] = at(C8.board.s, 1.6); assert.ok(led.every((t) => t.v.every((p) => Math.hypot(p[0] - x, p[2] - z) < 1.2)));
  assert.ok(F && tris(near, ['glass']).length > 200); const far = make('far'); for (const pick of [(c) => c[0] > 1.6 * c[2] && c[0] > 1.25 * c[1], (c) => c[1] > c[0] && c[1] > c[2]]) assert.ok(tris(far, ['paint']).filter((t) => pick(t.col)).length > 6);
});

test('the kerb steps back after the bus stop: the lane into the car park is asphalt, the pavement stays along the house', () => {
  const sv = json('pipeline/roads/street_survey.json'), roads = json('public/data/roads/roads.json').ways;
  // kerb in the photo: [x, z]
  const seen = [[286.3, -747.4, 27336723], [289.7, -749.85, 27336723], [292.2, -752.0, 923819740], [295.2, -754.7, 923819740], [299.5, -757.1, 923819740], [302.6, -759.2, 923819740], [305.7, -761.7, 923819740]];
  for (const [x, z, id] of seen) {
    const w = roads.find((r) => r.id === id), p = w.pts, R = sv.ways[id]; let best = [1e9], S = 0;
    for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), t = [(p[i + 2] - p[i]) / l, (p[i + 3] - p[i + 1]) / l], v = [x - p[i], z - p[i + 1]], a = Math.max(0, Math.min(l, v[0] * t[0] + v[1] * t[1])), d = Math.hypot(v[0] - a * t[0], v[1] - a * t[1]); if (d < best[0]) best = [d, S + a, -t[1] * v[0] + t[0] * v[1]]; S += l; }
    let k = 0; while (k + 10 <= R.length && R[k + 5] < best[1] * 10) k += 5; const f = Math.min(1, Math.max(0, (best[1] * 10 - R[k]) / ((R[k + 5] ?? R[k] + 1) - R[k]))), kerb = (R[k + 2] + ((R[k + 7] ?? R[k + 2]) - R[k + 2]) * f) / 100;
    assert.ok(Math.abs(kerb - best[2]) < 0.35, `kerb at ${x}, ${z}: ${kerb.toFixed(2)} for ${best[2].toFixed(2)}`);
  }
  assert.ok(sv.words.some(([t, x, z]) => t === '^' && Math.hypot(x - 293.6, z + 754.8) < 1), 'the painted P'); assert.ok(sv.words.every(([t]) => canPaint(t))); assert.ok(sv.arrows.some(([k, x, z]) => k === 'R' && Math.hypot(x - 297.4, z + 757.7) < 1), 'the arrow');
  const { lines } = JSON.parse(gunzipSync(fs.readFileSync(new URL('../public/data/roads/markings.json.gz', import.meta.url)))), dashes = lines.filter((l) => l[2] > 0 && l[5] > 283 && l[5] < 311 && l[6] > -765 && l[6] < -747 && Math.abs(l[2] - l[3]) < 0.1); assert.ok(dashes.length >= 2, `the dashed line of the lane: ${dashes.length}`);
});

test('no lane of the traffic runs in the turning lane, no car over the new kerb', () => {
  const { links } = json('public/data/traffic/network.json'); let n = 0;
  for (const l of links) for (let i = 0; i + 3 < l[8].length; i += 2) { const [x, z] = [l[8][i], l[8][i + 1]]; if (Math.hypot(x - 295, z + 758) > 12) continue; n++; for (const o of l[11]?.[0] ?? []) assert.ok(o < 6, `a lane ${o} m right of the line at ${x}, ${z}`); }
  assert.ok(n > 0, 'no street found');
});

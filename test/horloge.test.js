// The Horloge de la Palud (report 90; src/world/hero-palud/horloge.js, horloge-show.js): it hangs on the wall over the pharmacy where the 2025 laser survey has its canopy, no window, sign
// or cross in it; its hands show the time of Lausanne in summer and winter; the show starts, runs and ends. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { assets } from '../src/core/assets.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { HL, SCENES, buildHorloge, hlFrame, hlHide, movingPieces } from '../src/world/hero-palud/horloge.js';
import { PLAN, SHOW, createDirector, createHorloge, handAngles, hourShow, lausanneTime, pose } from '../src/world/hero-palud/horloge-show.js';
import { hiddenParts } from '../src/world/hero-palud/index.js';
import { isHiddenAt, partsById } from '../src/world/buildings/hide.js';
import { hiddenSigns, parseSigns } from '../src/world/signs/format.js';
import { createGraph } from '../src/world/audio/graph.js';
import { HOUSES } from '../src/ui/report/places.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';

const F = hlFrame(), S = HL.stage, data = await assets.loadJSON('hero-palud/palud.json'), make = (lod) => { const B = new Builder(); buildHorloge(B, { lod }); return B; }, near = make('near'), far = make('far');
const local = (B, m) => { const p = B.parts[m].pos, o = []; for (let i = 0; i < p.length; i += 9) o.push([0, 3, 6].map((k) => F.inv([p[i + k], p[i + k + 1], p[i + k + 2]]))); return o; };
const HOUR = 3600e3, at = (h, m, s = 0) => Date.UTC(2026, 11, 26, h - 1, m, s); // winter: Lausanne is one hour ahead

test('horloge: hangs on the surveyed wall, its canopy as in the laser survey', async () => {
  const id = data.horloge?.block; assert.ok(id != null, 'the house is not found: node pipeline/hero-palud/build.mjs');
  const wall = (await lod2ById([id])).get(id).map((t) => t.v.map((p) => F.inv(p))).filter((t) => t.every((p) => Math.abs(p[2]) < 0.05 && p[0] > -0.1 && p[0] < HL.L + 0.1));
  assert.ok(Math.min(...wall.flat().map((p) => p[0])) < 0.05 && Math.max(...wall.flat().map((p) => p[0])) > HL.L - 0.05, 'no wall there'); assert.ok(Math.max(...wall.flat().map((p) => p[1])) > S.y1);
  const top = (u, c) => { let y = -Infinity; for (const [a, b, d] of local(near, 'paint')) { const x1 = a[0] - u, z1 = a[2] - c, x2 = b[0] - u, z2 = b[2] - c, x3 = d[0] - u, z3 = d[2] - c, p = x2 * z3 - x3 * z2, q = x3 * z1 - x1 * z3, r = x1 * z2 - x2 * z1; if ((p >= 0 && q >= 0 && r >= 0 || p <= 0 && q <= 0 && r <= 0) && Math.abs(p + q + r) > 1e-9) { const v = (p * a[1] + q * b[1] + r * d[1]) / (p + q + r); if (v < 496.8) y = Math.max(y, v); } } return y; };
  for (const [u, c, y] of [[0.45, 0.22, 496.31], [1.47, 0.42, 496.29], [2.88, 0.18, 496.37], [3.9, 0.64, 496.25], [4.97, 0.67, 496.25], [6.25, 0.27, 496.35], [6.72, 0.69, 496.3]]) assert.ok(Math.abs(top(u, c) - y) < 0.06, `canopy at ${u}, ${c}: ${top(u, c)}`);
  const all = ['stone', 'paint', 'glass', 'roof'].flatMap((m) => local(near, m)).flat(); assert.ok(all.every((p) => p[2] > -0.35 && p[2] < 1.1 && p.every(Number.isFinite)));
});
test('horloge: no window, sign or cross in the stage; the pharmacy keeps its sign', () => {
  for (const B of [near, far]) for (const t of local(B, 'glass')) assert.ok(Math.min(...t.map((p) => p[1])) > 496.45, 'a window behind the stage');
  const parts = hiddenParts(data).filter((p) => p.id === data.horloge.block); assert.ok(parts.some((p) => p.ring.join() === hlHide().ring.join()), 'the old wall with its windows still stands');
  const b = gunzipSync(readFileSync(new URL('../public/data/signs/signs.bin.gz', import.meta.url))), s = parseSigns(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), drop = hiddenSigns(s, null, partsById(parts, true), isHiddenAt, partsById(parts.filter((p) => p.noBlades)));
  let kept = 0; for (let i = 0; i < s.n; i++) { const [u, y, c] = F.inv([s.x[i], s.y[i], s.z[i]]); if (u < 0 || u > HL.L || Math.abs(c) > 1.2) continue; if (drop[i]) continue; kept++; assert.ok(y < S.y0 - 0.2, `sign ${i} at ${y} in the stage`); }
  assert.ok(kept >= 1, 'the pharmacy lost its sign');
});
test('horloge: the hands show the time of Lausanne, summer and winter', () => {
  assert.deepEqual(lausanneTime(Date.UTC(2026, 0, 15, 14, 30)), [15, 30]); assert.deepEqual(lausanneTime(Date.UTC(2026, 6, 15, 14, 30)), [16, 30]); assert.deepEqual(lausanneTime(Date.UTC(2026, 0, 15, 23, 5)), [0, 5]);
  const [h, m] = handAngles([15, 30]); assert.ok(Math.abs(h - (3.5 * Math.PI) / 6) < 1e-9 && Math.abs(m - Math.PI) < 1e-9);
  // the drawn hands: at three o'clock the hour hand points to the right as seen from the square, the minute hand up
  const mesh = createHorloge(THREE, new THREE.MeshBasicMaterial()); mesh.draw(Date.UTC(2026, 0, 15, 14, 0), -1); const p = mesh.mesh.geometry.attributes.position.array, P = movingPieces(), D = HL.dial, o = P[0].pos.length, tip = (from, n) => { let best = [0, 0], r = 0; for (let i = from; i < from + n; i += 3) { const d = [p[i] - D.u, p[i + 1] - D.y], l = Math.hypot(...d); if (l > r) { r = l; best = d; } } return best; };
  const a = tip(o, P[1].pos.length), b = tip(o + P[1].pos.length, P[2].pos.length); assert.ok(a[0] > 0.19 && Math.abs(a[1]) < 0.01, `hour hand ${a}`); assert.ok(b[1] > 0.3 && Math.abs(b[0]) < 0.01, `minute hand ${b}`); assert.ok(Math.hypot(...b) < 0.4, 'longer than the dial');
});
test('horloge: every scene comes out of the screen, goes past before the houses and is gone at the end', () => {
  assert.ok(PLAN.end <= 90 && PLAN.end > 60, `${PLAN.end} s`); assert.equal(SCENES[2].figures.length, 6);
  const P = movingPieces().filter((p) => p.scene != null);
  for (const p of P) {
    const s = PLAN.scenes[p.scene]; let seen = 0, last = null; for (let t = 0; t <= PLAN.end; t += 1 / 30) { const q = pose(p, t); if (!q.on) continue; seen++; assert.ok(t >= s.start && t <= s.end); assert.ok(q.y >= S.floor && q.y < S.floor + 0.05 && q.c < S.depth && q.c > 0.35); if (last !== null) assert.ok(last - q.u > 0 && last - q.u < 0.02, 'jumps'); last = q.u; }
    assert.ok(seen / 30 > 12, `seen for ${seen / 30} s`); assert.equal(pose(p, PLAN.end - 0.01).on, false); assert.equal(pose(p, -1).on, false);
  }
});
test('horloge: plays at the full hour by day, for a rider who looks at it, not again at once, and stops when he leaves', () => {
  assert.equal(hourShow(at(11, 0, 20)), 20); assert.equal(hourShow(at(11, 5)), -1); assert.equal(hourShow(at(19, 0, 5)), 5); assert.equal(hourShow(at(8, 0, 5)), -1); assert.equal(hourShow(at(20, 0, 5)), -1); assert.equal(hourShow(Date.UTC(2026, 6, 15, 7, 0, 10)), 10); // 9 h in summer
  const run = (D, s, o, now = at(11, 20)) => { const cues = []; for (let t = 0; t < s; t += 0.1) { const r = D.step(0.1, { now: now + t * 1000, ...o }); if (r.cue !== null) cues.push(r.cue); } return cues; };
  let D = createDirector(); run(D, 5, { d: 40, look: 1 }); assert.equal(D.t, -1, 'too far'); run(D, 5, { d: 15, look: 0 }); assert.equal(D.t, -1, 'looks elsewhere');
  assert.deepEqual(run(D, PLAN.end - 1, { d: 15, look: 0.9 }), [0, 1, 2, 3, 4]); assert.ok(D.t > PLAN.farewell); run(D, 2, { d: 15, look: 0.9 }); assert.equal(D.t, -1, 'does not end'); run(D, 200, { d: 15, look: 0.9 }); assert.equal(D.t, -1, 'starts again at once'); run(D, SHOW.again - 190, { d: 15, look: 0.9 }); assert.ok(D.t >= 0);
  D = createDirector(); run(D, 3, { d: 15, look: 0.9 }); assert.deepEqual(run(D, 30, { d: 60, look: 0 }), [], 'music for nobody'); run(D, 0.2, { d: 90, look: 0 }); assert.equal(D.t, -1);
  D = createDirector(); run(D, 1, { d: 50, look: 0 }, at(12, 0, 30)); assert.ok(D.t > 30 && D.t < 32, 'joins the show of the full hour'); run(D, PLAN.end, { d: 50, look: 0 }, at(12, 0, 31)); assert.equal(D.t, -1);
});
test('horloge: one mesh, few triangles, nothing written while nobody is near', () => {
  let ms = at(11, 20); const H = createHorloge(THREE, new THREE.MeshBasicMaterial(), { now: () => ms }), camera = new THREE.PerspectiveCamera(), ctx = { camera, state: 'ride', events: { emit: (n, p) => said.push([n, p.cue]) } }, said = [], pos = H.mesh.geometry.attributes.position;
  assert.ok(H.triangles + near.triangles <= 15_000, `${H.triangles} + ${near.triangles}`); assert.ok(far.triangles < 200);
  const stand = (d) => { const p = F(3.8, 492, d), q = F(3.8, 495, 0); camera.position.set(...p); camera.lookAt(...q); camera.updateMatrixWorld(true); }, v = pos.version;
  stand(300); H.update(0.1, ctx); assert.equal(H.mesh.visible, false); assert.equal(pos.version, v);
  stand(60); H.update(0.1, ctx); assert.equal(H.mesh.visible, true); const w = pos.version; H.update(0.1, ctx); H.update(0.1, ctx); assert.equal(pos.version, w, 'writes though nothing moves'); const idle = H.mesh.geometry.drawRange.count;
  stand(15); for (let i = 0; i < 120; i++) { ms += 100; H.update(0.1, ctx); } assert.deepEqual(said, [['horloge', 0], ['horloge', 1]]); assert.ok(H.mesh.geometry.drawRange.count > idle && pos.array.every(Number.isFinite));
  // the figures stand where the frame says: on the track, before the stage
  const P = movingPieces(); let o = 0; for (const p of P.slice(0, 3)) o += p.pos.length; assert.ok(pos.array[o] > 1.9 && pos.array[o] < 6.3 && pos.array[o + 1] > S.floor && pos.array[o + 2] < S.depth);
  const world = new THREE.Vector3(3.8, 495, 0.4).applyMatrix4(H.mesh.matrix), want = F(3.8, 495, 0.4); assert.ok(world.distanceTo(new THREE.Vector3(...want)) < 1e-6);
  for (let i = 0; i < 900; i++) { ms += 100; H.update(0.1, ctx); } assert.equal(H.mesh.geometry.drawRange.count, idle, 'figures left on the stage');
});
test('horloge: music from code for every cue, and a line in "Go to"', () => {
  const param = () => new Proxy({ value: 0 }, { get: (o, k) => (k === 'value' ? 0 : () => {}) }), node = () => new Proxy({}, { get: (o, k) => o[k] ?? (['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio', 'attack', 'release', 'detune', 'playbackRate'].includes(k) ? (o[k] = param()) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const ac = new Proxy({ currentTime: 0, sampleRate: 8000, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) }, { get: (o, k) => o[k] ?? (() => node()) }), G = createGraph(ac);
  for (let cue = 0; cue <= 4; cue++) { const n = G.stats().oneShots; G.sounds.horloge(cue, 0.5); assert.ok(G.stats().oneShots > n, `cue ${cue} is silent`); }
  const h = HOUSES.find((p) => p[0] === 'Horloge de la Palud'), q = F.inv([h[2], 0, h[3]]); assert.ok(h && q[2] > 3 && q[2] < SHOW.near && q[0] > -5 && q[0] < 13);
});

// Platform 1 of the station along the building (w30): the signs under its roof and what stands before its wall. Places measured in photos whose cameras are solved (28 February 2020 from u 39.8 to the east; 24 November 2012,
// the west end; two of 10 March 2022, the east; what had only come with the building site of that year is left out).
// Station axes: u to the east, v to the south, y above sea level; the platform is gare-platform.test.js, the other platforms gare-quays.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { buildQuays } from '../src/world/hero-gare/quays.js';
import { makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { LEAN } from '../src/world/hero-gare/yard-plan.js';
import { quaySolids, sectorAt } from '../src/world/hero-gare/quay-plan.js';
import * as one from '../src/world/hero-gare/one-plan.js';
import { OPENINGS } from '../src/world/hero-gare/south-plan.js';
import { loadWorld } from '../src/robot/load-world.js';
import { parseProps } from '../src/world/props/format.js';
import { placements } from '../src/world/props/index.js';
import { pictures } from './pictures.js';
import { rider } from './riding.js';
import { turned } from './turned.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url))), p1 = platformAt(D, '1');
const build = (lod) => { const B = new Builder(); buildQuays(B, D, lod); return B; };
const near = (list, want, tol) => list.find((s) => Object.entries(want).every(([k, x]) => (typeof x === 'number' ? Math.abs(s[k] - x) <= tol : s[k] === x)));

test('signs under the roof of platform 1 hang where the photos have them', () => {
  const L = one.signs().map((s) => ({ ...s, y: (s.y0 + s.y1) / 2 })), miss = [];
  for (const [tol, w] of [
    // near the camera of 2020: the name of the town with a warning beside it, the name once more, small, the way to platform 70 over the open passage, the backs of two screens for the drivers
    [0.12, { kind: 'board', u: 42.46, v: 25.84, y: 450.85, west: 'name' }], [0.12, { kind: 'danger', u: 42.46, v: 27, y: 451.08, west: 'danger' }], [0.12, { kind: 'small', u: 47.08, v: 22.74, y: 450.19, west: 'small' }], [0.2, { kind: 'front', u: 51.88, v: 22, y: 450.66, south: 'way70' }],
    [0.15, { kind: 'monitor', u: 51.7, v: 28.02, y: 451.05 }], [0.15, { kind: 'monitor', u: 51.7, v: 28.45, y: 451.05 }],
    // sector and track, the sector letters as since the end of 2019
    [0.15, { kind: 'square', u: 56.32, v: 27.27, y: 450.9, west: 'lF' }], [0.15, { kind: 'square', u: 56.32, v: 27.78, y: 450.9, west: 'n1' }], [0.2, { kind: 'square', u: 129.3, v: 27.3, y: 450.9, west: 'lE' }], [0.2, { kind: 'square', u: 129.3, v: 27.81, y: 450.9, west: 'n1' }],
    // flat displays, the ways down, a warning, the clock, platform 70 straight on
    [0.2, { kind: 'flat', u: 70.18, v: 25.91, y: 450.9 }], [0.2, { kind: 'way', u: 74.8, v: 25.04, y: 450.39, west: 'ways' }], [0.2, { kind: 'danger', u: 88.66, v: 26.98, y: 450.99 }], [0.2, { kind: 'clock', u: 104, v: 26.03, y: 450.82 }], [0.2, { kind: 'way', u: 116.3, v: 24.13, y: 450.6, west: 'up70' }], [0.25, { kind: 'flat', u: 151, v: 25.78, y: 450.9 }],
    // the west end (2012; D was the letter there before the letters were turned round); the name on the wall, for whoever sits in a train (2015)
    [0.4, { kind: 'square', u: 5.5, v: 26.17, y: 450.8, west: 'lG' }], [0.4, { kind: 'square', u: 5.5, v: 26.68, y: 450.8, west: 'n1' }], [0.4, { kind: 'way', u: 10.12, v: 23.55, y: 450.65, west: 'resto' }], [0.4, { kind: 'front', u: 150.85, v: 22, y: 450.63, south: 'small' }],
    // before the hall of the eastern pavilion and east of it (2022; two photos agree on the first two): the way down to the platforms 3 to 9, the name for whoever sits in a train, sector and track, name and clock side by side, the door of the police, warnings
    [0.25, { kind: 'way', u: 188.5, v: 26.05, y: 450.86, west: 'west39', east: 'east39' }], [0.2, { kind: 'front', u: 188.2, v: 22.74, y: 450.17, south: 'small' }], [0.3, { kind: 'square', u: 164.7, v: 27.4, y: 450.9, west: 'lE' }], [0.3, { kind: 'square', u: 164.7, v: 27.9, y: 450.9, east: 'n1' }],
    [0.2, { kind: 'clock', u: 203.9, v: 26.5, y: 450.92 }], [0.2, { kind: 'board', u: 203.9, v: 25, y: 450.85, east: 'name' }], [0.2, { kind: 'way', u: 208.45, v: 23.2, y: 450.66, east: 'police' }], [0.25, { kind: 'danger', u: 178.95, v: 28.93, y: 451.13 }],
  ]) if (!near(L, w, tol)) miss.push(JSON.stringify(w));
  assert.deepEqual(miss, []);
});

test('platform 1: every sign hangs on a girder of the roof, high enough to walk under, clear of the trains', () => {
  const bad = []; assert.ok(one.signs().length >= 20);
  for (const s of one.signs()) {
    const at = `${s.kind} ${s.west ?? s.south ?? ''} at u ${s.u}`, [mid, w, top] = p1(s.u), across = s.kind !== 'front';
    if (s.y0 < top + 2.3) bad.push(`${at}: ${(s.y0 - top).toFixed(2)} m over the platform`);
    if (s.v + (across ? s.w / 2 : s.t / 2) > mid + w / 2 - (s.kind === 'danger' ? 0.25 : 0.95)) bad.push(`${at}: over the edge, where the trains are`);      // (the small plates that warn of the wire hang right beside it)
    if (s.kind === 'square' && s.west[0] === 'l' && s.west[1] !== sectorAt(s.u)) bad.push(`${at}: sector ${sectorAt(s.u)}`);
    if (!across) continue;
    if (!LEAN.girders.some((g) => Math.abs(g - s.u) < 0.01)) bad.push(`${at}: between two girders`);
    assert.ok(s.rods.length, at);
    for (const v of s.rods) { const l = one.girderFoot(s.u, v) - s.y1; if (Math.abs(v - s.v) > s.w / 2 || l < 0.04 || l > 0.9) bad.push(`${at}: rod at v ${v} of ${l.toFixed(2)} m`); }
  }
  assert.deepEqual(bad, []);
});

test('platform 1: its signs read from left to right, the displays are lit on both sides', () => {
  const L = pictures(build('near')).filter((e) => e.at[2] < 30);
  assert.deepEqual(L.filter((e) => !e.key || (!e.ok && e.key !== 'white')).slice(0, 5), []);
  for (const [key, n, count] of [['name', -1, 4], ['name', 1, 4], ['n1', -1, 8], ['n1', 1, 8], ['lF', -1, 2], ['lE', 1, 4], ['lG', -1, 2], ['ways', -1, 2], ['up70', -1, 2], ['resto', -1, 2], ['clock', 1, 4], ['clock', -1, 4], ['west39', -1, 2], ['west39', 1, 0], ['east39', 1, 2], ['east39', -1, 0], ['police', 1, 2]]) assert.equal(L.filter((e) => e.key === key && e.n[0] === n).length, count, `${key} seen from the ${n < 0 ? 'west' : 'east'}`);
  for (const [key, n] of [['way70', 2], ['small', 4], ['lockers', 2]]) assert.equal(L.filter((e) => e.key === key && e.n[2] === 1).length, n, `${key} seen from the tracks`);
  for (const n of [-1, 1]) assert.equal(L.filter((e) => e.part === 'lit' && e.key === 'flat' && e.n[0] === n).length, 4, 'two displays');
});

test('on platform 1 stands what the photos show: lockers, benches, bins, a frame with timetables, the yellow lift for wheelchairs, a stamp for tickets, machines in a recess', () => {
  const L = one.things(D), miss = [];
  for (const [tol, w] of [
    // 2020: boxes for four kinds of waste (where a round bin stood in 2012), a chest and a bench before the recess with the two machines, a round white column
    [0.4, { kind: 'sorting', u: 77.93, v: 25.6 }], [0.5, { kind: 'sorting', u: 97.15, v: 22.5 }], [0.5, { kind: 'chest', u: 68.5, v: 22.33 }], [0.8, { kind: 'seat', u: 71.2, v: 22.4 }], [0.5, { kind: 'machine', u: 69.3, v: 21.1 }], [0.5, { kind: 'booth', u: 72.5, v: 21.3 }], [0.4, { kind: 'column', u: 92.3, v: 22.3 }],
    // 2022: seen from the other side of the tracks
    [0.3, { kind: 'lockers', u: 166.62, v: 22.47, l: 4.75, w: 0.95, h: 2.05 }], [0.3, { kind: 'sorting', u: 206.95, v: 25.35 }], [0.5, { kind: 'sorting', u: 151.8, v: 24.1 }], [0.5, { kind: 'frame', u: 155.3, v: 24.35 }], [0.3, { kind: 'validator', u: 215.75, v: 23.2 }], [0.4, { kind: 'seat', u: 195.2, v: 22.4 }], [0.4, { kind: 'lift', u: 154.4, v: 22.35 }],
    // 2012 and 2015
    [0.4, { kind: 'seat', u: 3.65, v: 22.4 }], [1, { kind: 'bin', u: 19, v: 25.7 }], [1, { kind: 'bin', u: 112, v: 25.4 }], [1, { kind: 'bin', u: 127, v: 24.8 }],
  ]) if (!near(L, w, tol)) miss.push(JSON.stringify(w));
  assert.deepEqual(miss, []); assert.ok(L.every((t) => Math.abs(t.y - p1(t.u)[2]) < 1e-6), 'on the platform');
});

test('platform 1: one cannot ride through what stands there, but past it, from one end to the other and back; no door is barred', async () => {
  const { world } = await loadWorld(), fr = makeFrame(D.frame), ride = rider(world, fr), S = quaySolids(D).filter((s) => s.row === '1'), bad = [], box = (s) => { const u = s.ring.map((q) => q[0]), v = s.ring.map((q) => q[1]); return [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]; };
  for (const t of one.things(D)) { const s = S.find((q) => q.id === t.kind && Math.abs((q.ring[0][0] + q.ring[1][0]) / 2 - t.u) < 0.01); if (!s) { bad.push(`${t.kind} at ${t.u}: not solid`); continue; } const [x, z] = fr.toWorld(t.u, t.v + t.w / 2); if (!world.collide(x, z, 0.3, t.y, {}).hit) bad.push(`${t.kind} at ${t.u}: one rides through it`); }
  const edge = (u) => p1(u)[0] + p1(u)[1] / 2, P = []; for (let u = 4; u <= 213; u += 4) P.push([...fr.toWorld(u, edge(u) - 1.45), p1(u)[2]]);
  for (const [dir, K] of [['to the east', P], ['to the west', [...P].reverse()]]) { const r = ride(K); if (!r.ok) bad.push(`${dir}: ${r.why}`); }
  for (const s of S) {
    const [a, b, c, d] = box(s), at = `${s.id} at ${((a + b) / 2).toFixed(1)}`; if (d > edge((a + b) / 2) - 1.9) bad.push(`${at}: ${(edge((a + b) / 2) - d).toFixed(2)} m from the edge`);
    for (const [p, q, kind] of OPENINGS) if (['door', 'open'].includes(kind) && b > p + 0.1 && a < q - 0.1 && c < 24) bad.push(`${at}: before the door at ${p}`);
    for (const o of S) { if (o === s) continue; const [e, f, g, h] = box(o); if (Math.min(b, f) - Math.max(a, e) > 0 && Math.min(d, h) - Math.max(c, g) > 0) bad.push(`${at}: in a ${o.id}`); }
  }
  assert.deepEqual(bad, []);
});

test('on the wall of platform 1: timetable and map in one blue frame, the sign of the first aid, steel cases, a cooler over a window; nothing of it is seen from behind', () => {
  const W = one.wall(D), B = build('near'), far = build('far');
  for (const [kind, u, y] of [
    ['times', 55.94, 449.12], ['plan', 57.26, 449.12], ['times', 212.51, 448.87], ['plan', 213.37, 448.87], ['aid', 174.6, 449.74], ['case', 173.9, 448.4], ['case', 214.03, 448.52], ['case', 4.15, 448.35], ['tools', 47.35, 449.05], ['tools', 91.9, 449], ['stamp', 55.1, 448.8], ['cooler', 194.2, 450.48], ['mirror', 210.1, 450.2], ['netmap', 61.35, 449.9], ['housing', 189.45, 450.43],
  ]) assert.ok(W.some((w) => w.kind === kind && Math.abs((w.u0 + w.u1) / 2 - u) < 0.25 && Math.abs((w.y0 + w.y1) / 2 - y) < 0.15), `${kind} at ${u}`);
  for (const w of W) assert.ok(w.u1 > w.u0 && w.y1 > w.y0 && w.y0 > p1(w.u0)[2] + 0.2 && w.y1 < 450.95, JSON.stringify(w));
  for (const [a, b] of [[55, 58], [211, 215]]) assert.equal(pictures(B).filter((e) => e.at[2] < 24 && e.at[0] > a && e.at[0] < b && ['times', 'plan'].includes(e.key) && e.n[2] === 1).length, 4, `timetable and map at ${a}`);
  assert.ok(far.triangles < B.triangles * 0.2);
  for (const [part, p] of Object.entries(B.parts)) if (p.ni) assert.match(turned({ position: p.pos.subarray(0, 3 * p.n), normal: p.nrm.subarray(0, 3 * p.n), index: p.idx.subarray(0, p.ni) }), /^0 of/, part);
});

test('the drinking tap stands at the white column by the great hall, its front to the platform, not out in the middle where people walk: the map has all that stands on this platform a metre too far south', () => {
  const { frame } = D, fr = makeFrame(frame), data = parseProps(JSON.parse(fs.readFileSync(new URL('../public/data/props/props.json', import.meta.url)))), c = one.things(D).find((t) => t.kind === 'column'), taps = placements(data, () => 0).filter(([m]) => m === 'drinkTap').map(([, x, , z, h]) => [...fr.toLocal(x, z), h]).filter(([u, v]) => u > -5 && u < 215 && v > 21.5 && v < 31);
  assert.equal(taps.length, 1); const [u, v, h] = taps[0]; assert.ok(Math.abs(u - c.u) < 0.15 && v - c.v > 0.3 && v - c.v < 0.55, `${u.toFixed(2)}, ${v.toFixed(2)}`); assert.ok(Math.abs(((((h - Math.PI - frame.theta) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.1, `it looks to ${((h * 180) / Math.PI).toFixed(0)}`);
});

// Riding along on the m2 (src/world/metro/ride/): the journey, the ways down, the places where one comes up again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSchedule, chooseTurn, unitState } from '../src/world/metro/sim.js';
import { STATIONS, BEYOND, waysDown, wayAt, placeOutside, DOORS } from '../src/world/metro/ride/stations-plan.js';
import { createJourney, stopOf, forward, COMES_IN } from '../src/world/metro/ride/journey.js';
import { loadWorld } from '../src/robot/load-world.js';
import { stands } from '../src/world/ride.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
const line = data.lines.find((l) => l.id === 'm2');
const S = buildSchedule(line, { turnB: chooseTurn(line).turnB }), names = STATIONS.map((s) => s.name);

/** a journey with a clock one can run by hand */
function world({ t0 = 1000, ready } = {}) {
  let t = t0, shift = 0;
  const heard = [], jumps = [], w = { heard, jumps };
  w.j = createJourney({ S, names, time: () => t + shift, push: (by) => { assert.ok(by >= 0 && by < S.period, `${by}`); jumps.push({ by, dark: w.j.dark }); shift += by; }, ready, on: (e, v) => heard.push(v === undefined ? e : `${e} ${v}`) });
  w.run = (until, max = 400) => { let n = 0; while (!until(w.j)) { t += 1 / 30; w.j.update(1 / 30); if ((n += 1 / 30) > max) throw new Error(`${w.j.phase} for ${max} s, at ${w.j.at} next ${w.j.next} to ${w.j.to}`); } return n; };
  w.wait = (s) => { const e = t + s; w.run(() => t >= e); };
  return w;
}

test('metro ride: the stations are those of the line, in its order, and the rest is named', () => {
  assert.deepEqual([...names, ...BEYOND], line.tracks[0].stops.map((s) => s.name));
  assert.deepEqual([...names, ...BEYOND].reverse(), line.tracks[1].stops.map((s) => s.name));
});

test('metro ride: every station has a way down, and one is only told at its doors', () => {
  const ways = waysDown(data);
  STATIONS.forEach((s, i) => assert.ok(ways.some((w) => w.i === i), s.name));
  const w = ways[0];
  assert.equal(wayAt(ways, w.x + 3, w.y, w.z)?.i, w.i);
  assert.equal(wayAt(ways, w.x + 3, w.y + 9, w.z), null, 'a bridge over it');
  assert.equal(wayAt(ways, w.x + 60, w.y, w.z + 300), null);
});

test('metro ride: whatever the time, the next train stands there within some ten seconds', () => {
  for (const [at, to] of [[0, 9], [3, 0], [5, 9], [9, 0], [6, 5]]) for (const t0 of [0, 77, 501, 1234.5]) {
    const w = world({ t0 });
    w.j.enter(at, to);
    const n = w.run((j) => j.canBoard);
    assert.ok(n < COMES_IN + 6, `${names[at]} -> ${names[to]}: ${n.toFixed(1)} s`);
    assert.equal(w.j.k, to > at ? 0 : 1);
  }
});

test('metro ride: the clock only moves in the dark, or when no train is near', () => {
  const w = world();
  w.j.enter(4, 7);
  w.run((j) => j.canBoard); w.j.board(); w.run((j) => j.canLeap); w.j.leap(); w.run((j) => j.phase === 'off');
  assert.ok(w.jumps.length >= 3);
  for (const q of w.jumps) assert.equal(q.dark, 1);
});

test('metro ride: from every station to every other one', () => {
  for (let a = 0; a < names.length; a++) for (let b = 0; b < names.length; b++) if (a !== b) {
    const w = world({ t0: 100 * a + 7 * b });
    w.j.enter(a, b);
    w.run((j) => j.canBoard); assert.ok(w.j.board());
    w.run((j) => { if (j.canLeap) j.leap(); return j.phase === 'off'; });
    assert.equal(w.j.at, b, `${names[a]} -> ${names[b]}`);
    assert.deepEqual(w.heard.filter((e) => e !== 'leap'), [`platform ${a}`, 'board', 'inside', 'alight', `platform ${b}`, `out ${b}`, 'off']);
  }
});

test('metro ride: in real time the train runs like the others and takes the time it takes', () => {
  const w = world();
  w.j.enter(0, 4); w.run((j) => j.canBoard); w.j.board(); w.run((j) => j.phase === 'ride' && !j.dark);
  const seen = []; let last = null, jump = 0;
  const n = w.run((j) => { if (last !== null && j.phase === 'ride') jump = Math.max(jump, Math.abs(j.s - last)); last = j.phase === 'ride' ? j.s : null; if (j.standing && seen.at(-1) !== j.next) seen.push(j.next); return j.phase === 'alight'; });
  assert.deepEqual(seen, [0, 1, 2, 3, 4]);
  assert.ok(jump < 14 / 30, `${jump} m in a frame`);
  const a = stopOf(S, 0, names[0]), b = stopOf(S, 0, names[4]);
  assert.ok(Math.abs(n - (b.t0 - a.t0 - a.T)) < 12, `${n} s`);
});

test('metro ride: where to get off can change on the way, not to what lies behind', () => {
  const w = world();
  w.j.enter(5, 6);
  w.wait(2);
  assert.ok(w.j.choose(-1)); w.wait(2); // over the way: the other platform
  assert.equal(w.j.k, 1); assert.equal(w.j.to, 4);
  assert.ok(w.j.choose(1)); w.wait(2);
  assert.equal(w.j.k, 0); assert.equal(w.j.to, 6);
  w.run((j) => j.canBoard); w.j.board(); w.run((j) => j.phase === 'ride' && !j.standing);
  assert.equal(w.j.choose(-1), false);
  assert.ok(w.j.choose(1)); assert.ok(w.j.choose(1)); assert.ok(w.j.choose(1)); assert.equal(w.j.choose(1), false, 'the map ends at the CHUV');
  w.run((j) => j.standing && j.next === 7 && j.door > 0.9);
  assert.ok(w.j.off()); w.run((j) => j.phase === 'off'); assert.equal(w.j.at, 7);
});

test('metro ride: one press on the way asks for the next stop', () => {
  const w = world();
  w.j.enter(1, 9); w.run((j) => j.canBoard); w.j.board(); w.run((j) => j.phase === 'ride' && !j.standing);
  assert.ok(w.j.off()); assert.equal(w.j.to, 2); w.run((j) => j.phase === 'off'); assert.equal(w.j.at, 2);
});

test('metro ride: a leap also ends a stop on the way, and never passes the place to get off', () => {
  const w = world();
  w.j.enter(3, 6); w.run((j) => j.canBoard); w.j.board(); w.run((j) => j.phase === 'ride' && !j.dark);
  assert.ok(w.j.canLeap && w.j.leap()); w.run((j) => j.next === 4 && j.standing && !j.dark); assert.ok(w.j.leap());
  w.run((j) => j.next === 5 && !j.standing && !j.dark); w.run((j) => j.next === 5 && j.standing); assert.ok(w.j.leap());
  const n = w.run((j) => j.next === 6 && j.standing); assert.ok(n < 11, `${n}`); assert.equal(w.j.canLeap, false); w.run((j) => j.phase === 'off'); assert.equal(w.j.at, 6);
});

test('metro ride: a missed train is followed by another one soon, without one vanishing before our eyes', () => {
  const w = world();
  w.j.enter(5, 9); w.run((j) => j.canBoard); w.run((j) => !j.standing); w.jumps.length = 0;
  const n = w.run((j) => j.canBoard);
  assert.ok(n < 75, `${n}`);
});

test('metro ride: back up again without a ride, and nothing goes on afterwards', () => {
  const w = world();
  w.j.enter(8); w.wait(3); assert.ok(w.j.leave()); w.run((j) => j.phase === 'off');
  assert.deepEqual(w.heard, ['platform 8', 'out 8', 'off']); assert.equal(w.j.dark, 0);
  w.j.enter(8); w.wait(1); w.j.stop(); assert.equal(w.j.phase, 'off'); assert.equal(w.j.dark, 0);
});

test('metro ride: it stays dark until the station is built', () => {
  let built = false; const w = world({ ready: () => built });
  w.j.enter(2); w.wait(4); assert.equal(w.j.dark, 1); assert.equal(w.j.phase, 'down');
  built = true; w.wait(0.1); assert.equal(w.j.phase, 'platform');
});

test('metro ride: doors of the platform stand where the doors of the train stop', () => {
  for (const k of [0, 1]) for (const n of names.slice(1)) { const q = stopOf(S, k, n), at = line.tracks[k].stops.find((s) => s.name === n).s; if (!q.end) assert.ok(Math.abs(q.s - S.len / 2 - at) < 0.6, n); }
  DOORS.forEach((d, i) => assert.ok(Math.abs(d + DOORS[5 - i] - S.len) < 0.05));
  assert.ok(forward(S, 10, 10).by < S.headway); unitState(S, 0, 0);
});

test('metro ride: one comes up in a free place, on the bike, and can ride off', async () => {
  const { world: c } = await loadWorld();
  for (let i = 0; i < STATIONS.length; i++) {
    const free = (p) => { const y = c.groundAt(p.x, p.z, 1e4, {}).y; return stands(c, { ...p, y }); };
    const p = placeOutside(i, free);
    assert.ok(free(p), `${names[i]}: no free place`);
    const [x, z] = STATIONS[i].exit.reduce((a, b) => (Math.hypot(a[0] - p.x, a[1] - p.z) < Math.hypot(b[0] - p.x, b[1] - p.z) ? a : b));
    assert.ok(Math.hypot(p.x - x, p.z - z) < 9 && (p.x - x) * Math.sin(p.heading) - (p.z - z) * Math.cos(p.heading) > 1.5, `${names[i]}: in front of the door`);
    const b = createBikeState(p, c), y0 = b.y;
    for (let t = 0; t < 2.5; t += STEP) stepBike(b, { throttle: 1, steer: 0, brake: false, boost: false }, STEP, c);
    assert.ok(Math.hypot(b.x - p.x, b.z - p.z) > 2, `${names[i]}: stuck, ${Math.hypot(b.x - p.x, b.z - p.z).toFixed(2)} m`);
    assert.ok(Math.abs(b.y - y0) < 1.5, `${names[i]}: fell ${(b.y - y0).toFixed(1)} m`);
  }
});

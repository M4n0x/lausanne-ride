// The people on the platforms of the m2 (src/world/metro/ride/passengers.js): they wait, sit, get off, get on, and leave the rider alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSchedule, chooseTurn } from '../src/world/metro/sim.js';
import { run } from '../src/core/slice.js';
import { layLine, trackAt, sideOf } from '../src/world/metro/ride/line.js';
import { STATIONS, FLOOR, EDGE } from '../src/world/metro/ride/stations-plan.js';
import { buildStation } from '../src/world/metro/ride/station.js';
import { createPassengers } from '../src/world/metro/ride/passengers.js';
import { makeLook } from '../src/world/people/looks.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
const line = data.lines.find((l) => l.id === 'm2'), L = await run(layLine(buildSchedule(line, { turnB: chooseTurn(line).turnB })));
const sheet = new Proxy({}, { get: () => ({ r: [0, 0, 1, 1], ratio: 4 }) });
const PLACES = L.rooms.map((r) => buildStation(L, r, sheet).places);
const clips = Object.fromEntries(['walk', 'idle', 'phone', 'chat', 'sit'].map((n, i) => [n, { row: i, frames: 30, seconds: 5 }]));
const make = () => createPassengers(L, { makeLook, clips, stride: () => 1.4 });
/** everybody in the frame of the line: { i, s, o, y, clip } */
const all = (c) => Array.from({ length: c.n }, (_, i) => i).filter((i) => c.active[i]).map((i) => { const p = {}, s = L.paths[0].project(c.x[i], c.z[i]).s; L.paths[0].at(s, p); return { i, s, o: (c.x[i] - p.x) * Math.cos(p.heading) + (c.z[i] - p.z) * Math.sin(p.heading), y: c.y[i] - p.y, clip: c.animA[i * 4] }; });
const still = (P, i, secs = 1) => { for (let t = 0; t < secs; t += 0.05) P.update(0.05, i, PLACES[i], [0, 0]); };
const waits = (i) => [0, 1].map((k) => { const s = L.wait(i, k), d = sideOf(i, k); return { s, d, o: trackAt(L, s, k) + d * (EDGE + 1.75) }; });

test('metro passengers: somebody waits in every hall, on the platform, away from the rider, from columns and from each other', () => {
  STATIONS.forEach((q, i) => {
    const P = make(); still(P, i); const who = all(P.crowd), T = L.tracks(L.rooms[i].mid);
    assert.ok(who.length >= 4 && who.length <= 26, `${q.name}: ${who.length}`);
    for (const a of who) {
      assert.ok(Math.abs(a.y - FLOOR) < 0.08, `${q.name}: feet ${a.y}`);
      const right = a.o > 0 && i > 0, deep = right ? a.o - Math.max(...T) - EDGE : Math.min(i ? Math.min(...T) : 0, 0) - EDGE - a.o;
      assert.ok(deep > 0.7 && deep < (right ? q.right : q.left) - 0.15, `${q.name}: ${deep.toFixed(2)} m from the edge`);
      for (const w of waits(i)) if (Math.sign(a.o) === w.d) assert.ok(Math.hypot(a.s - w.s, a.o - w.o) > 2.4, `${q.name}: too near where the rider waits`);
      for (const c of PLACES[i].solids) assert.ok(Math.hypot(a.s - c.s, a.o - c.o) > c.r + 0.2, `${q.name}: in a column`);
      for (const b of who) if (b.i < a.i) assert.ok(Math.hypot(a.s - b.s, a.o - b.o) > 0.45, `${q.name}: two in one place`);
    }
  });
});

test('metro passengers: who sits, sits on a seat', () => {
  let n = 0; STATIONS.forEach((q, i) => { const P = make(); still(P, i); for (const a of all(P.crowd)) if (a.clip === clips.sit.row) { n++; assert.ok(PLACES[i].seats.some((s) => Math.hypot(s.s - a.s, s.o - a.o) < 0.3), q.name); } });
  assert.ok(n >= 6, `${n} sit`);
});

test('metro passengers: with the doors open some get off and go up, those who wait get on; the platform fills again', () => {
  for (const [i, k] of [[5, 0], [3, 0], [7, 1], [2, 1], [0, 0]]) {
    const P = make(), d = sideOf(i, k), name = STATIONS[i].name; still(P, i); const here = () => all(P.crowd).filter((a) => a.o * d > 0).map((a) => `${a.i}:${P.crowd.look1[a.i * 4]}`), those = here(), before = those.length;
    let most = 0, high = 0, inside = 0; const door = (v) => (k ? [0, v] : [v, 0]), w = waits(i)[k];
    for (let t = 0; t < 34; t += 0.05) { // as sim.js: 1.6 s to open, open 14 s
      const v = t < 14 ? Math.min(1, t / 1.6) : Math.max(0, 1 - (t - 14) / 1.6); P.update(0.05, i, PLACES[i], door(v)); const who = all(P.crowd).filter((a) => a.o * d > 0);
      most = Math.max(most, who.length); high = Math.max(high, ...who.map((a) => a.y - FLOOR)); 
      for (const a of who) { const from = (a.o - trackAt(L, a.s, k)) * d; if (from < EDGE + 0.1) { inside++; assert.ok(v > 0.3, `${name}: through a closed door`); } assert.ok(Math.hypot(a.s - w.s, a.o - w.o) > 0.75, `${name}: through the rider`); }
    }
    const now = here(), left = those.filter((a) => now.includes(a)).length;
    assert.ok(inside > 20 && most > before, `${name}: nobody got off or on (${before}, ${most}, ${inside})`); assert.ok(left <= before * 0.4, `${name}: they are still there: ${left} of ${before}`);
    if (i !== 7) assert.ok(high > 0.6, `${name}: nobody went up the stairs: ${high}`);
    still(P, i, 60); assert.ok(all(P.crowd).filter((a) => a.o * d > 0).length >= before - 1, `${name}: nobody else came`);
  }
});

test('metro passengers: nobody jumps; elsewhere there is nobody', () => {
  const P = make(); still(P, 6); const at = new Map();
  for (let t = 0; t < 40; t += 0.05) { P.update(0.05, 6, PLACES[6], [t > 5 && t < 18 ? 1 : 0, 0]); for (const a of all(P.crowd)) { const b = at.get(a.i); if (b && b.t === t - 0.05) assert.ok(Math.hypot(a.s - b.s, a.o - b.o) < 0.15, `${Math.hypot(a.s - b.s, a.o - b.o)} m in one step`); at.set(a.i, { ...a, t }); } }
  P.update(0.05, -1, null, [0, 0]); assert.equal(all(P.crowd).length, 0);
});

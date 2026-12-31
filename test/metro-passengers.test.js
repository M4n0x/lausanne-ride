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

// ------------------------------------------------------------------ in the trains (ride/aboard.js)
import { PLACES as SPOTS, RIDERS, inWorld, inCar } from '../src/world/metro/ride/aboard.js';
import { CROWD } from '../src/world/metro/ride/passengers.js';
import { SEATS, DOORS as LEAVES, LEAF, HW } from '../src/world/metro/m2/shape.js';
import { STAND } from '../src/world/metro/ride/carriage.js';
import { placeCars } from '../src/world/metro/trains.js';
import { stopOf } from '../src/world/metro/ride/journey.js';
/** a train that stands at station i on track k */
const train = (i, k, unit = 2) => ({ unit, k, at: i, cars: placeCars(L.paths[k], 'm2', stopOf(L.S, k, STATIONS[i].name).s).map((c) => ({ ...c })) });
const riders = (c) => Array.from({ length: c.n - CROWD }, (_, i) => i + CROWD).filter((i) => c.active[i]);

test('metro riders: places are on seats or on free floor, a body apart; the front is left to the rider with the bike', () => {
  SPOTS.forEach((spots, k) => {
    for (const p of spots) {
      assert.ok(Math.abs(p.x) < HW - 0.3); if (p.sits) assert.ok(SEATS.some(([x, z, , up]) => !up && Math.hypot(x - p.x, z - p.z) < 0.1)); else for (const [x, z, , up] of SEATS) assert.ok(Math.hypot(x - p.x, z - p.z) > (up ? 0.38 : 0.45), `stands in a seat at ${p.x}, ${p.z}`);
      for (const q of spots) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.42, `two in one place: ${[p.x, p.z, q.x, q.z]}`);
      for (const d of LEAVES) assert.ok(Math.hypot(p.x, p.z - d) > 0.35, 'in a pole');
      if (!k) assert.ok(p.z > STAND.z + 2.2, 'in front of or beside the rider');
    }
  });
});

test('metro riders: they go along with their train, each on their own floor, at any slope', () => {
  const P = make(), a = train(5, 0), b = train(7, 1, 4); P.update(0.05, -1, null, [0, 0], [a, b]); const who = riders(P.crowd); assert.ok(who.length > 20 && who.length <= RIDERS, `${who.length}`);
  for (const i of who) { const X = P.crowd.x[i], Z = P.crowd.z[i], t = [a, b].find((t) => inCar(t.cars, X, Z)), at = inCar(t.cars, X, Z), w = inWorld(t.cars[at.k], at.x, at.z); assert.ok(Math.abs(at.x) < 1.1 && Math.abs(w[1] - P.crowd.y[i]) < 0.08, `${at.x}, ${w[1] - P.crowd.y[i]}`); }
  const x0 = P.crowd.x[who[0]], z0 = P.crowd.z[who[0]]; a.cars = placeCars(L.paths[0], 'm2', stopOf(L.S, 0, STATIONS[5].name).s - 60).map((c) => ({ ...c })); P.update(0.05, -1, null, [0, 0], [a, b]); assert.ok(Math.hypot(P.crowd.x[who[0]] - x0, P.crowd.z[who[0]] - z0) > 40); P.update(0.05, -1, null, [0, 0], []); assert.equal(riders(P.crowd).length, 0);
});

test('metro riders: who gets off was in the train, who gets on stays in it; nobody appears out of nothing and nobody jumps', () => {
  for (const [i, k] of [[5, 0], [3, 1], [1, 0]]) {
    const P = make(), t = train(i, k), name = STATIONS[i].name, c = P.crowd, face = (n) => [...c.look0.slice(n * 4, n * 4 + 4), c.look1[n * 4]].join(); still(P, i); P.update(0.05, i, PLACES[i], [0, 0], [t]);
    const ids = (from, to) => { const m = new Map(); for (let n = from; n < to; n++) if (c.active[n]) m.set(face(n), [c.x[n], c.z[n]]); return m; }, was = ids(CROWD, c.n), hall = ids(0, CROWD); let last = new Map([...was, ...hall]), off = 0; const moved = new Set();
    for (let s = 0; s < 40; s += 0.05) {
      const v = s < 14 ? Math.min(1, s / 1.6) : Math.max(0, 1 - (s - 14) / 1.6); P.update(0.05, i, PLACES[i], k ? [0, v] : [v, 0], [t]); const now = new Map([...ids(CROWD, c.n), ...ids(0, CROWD)]);
      if (s < 19) for (const [f, p] of now) { const q = last.get(f); if (q) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); assert.ok(d < 0.2, `${name}: ${d.toFixed(2)} m in one step at ${s.toFixed(2)} s`); if (d > 0.01) moved.add(f); } else assert.ok(!inCar(t.cars, ...p) || Math.abs(inCar(t.cars, ...p).x) > 2, `${name}: somebody appears in the train`); }
      last = now;
    }
    const after = ids(CROWD, c.n); for (const f of was.keys()) if (!after.has(f)) off++;
    const on = [...after.keys()].filter((f) => hall.has(f)).length; assert.ok(off >= 1 && on >= 1, `${name}: ${off} off, ${on} on`);
  }
});

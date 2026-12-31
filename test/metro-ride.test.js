// Riding along on the m2 (src/world/metro/ride/): the journey, the ways down, the places where one comes up again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildSchedule, chooseTurn, unitState } from '../src/world/metro/sim.js';
import { STATIONS, BEYOND, waysDown, wayAt, placeOutside, DOORS } from '../src/world/metro/ride/stations-plan.js';
import { createJourney, stopOf, forward, COMES_IN } from '../src/world/metro/ride/journey.js';
import { loadWorld } from '../src/robot/load-world.js';
import { run } from '../src/core/slice.js';
import { layLine, outOf } from '../src/world/metro/ride/line.js';
import { buildTunnel, layTrack, sectionsOf } from '../src/world/metro/ride/tunnel.js';
import { LineKit, STEEL } from '../src/world/metro/ride/kit.js';
import * as THREE from 'three';
import { createMouths, mouthsOf } from '../src/world/metro/ride/mouths.js';
import { planStructures } from '../src/world/metro/structures.js';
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
    const [x, z, h] = STATIONS[i].exit.reduce((a, b) => (Math.hypot(a[0] - p.x, a[1] - p.z) < Math.hypot(b[0] - p.x, b[1] - p.z) ? a : b));
    assert.ok(Math.hypot(p.x - x, p.z - z) < 9 && (p.x - x) * Math.sin(h) - (p.z - z) * Math.cos(h) > 1.5, `${names[i]}: in front of the door`);
    const b = createBikeState(p, c), y0 = b.y;
    for (let t = 0; t < 2.5; t += STEP) stepBike(b, { throttle: 1, steer: 0, brake: false, boost: false }, STEP, c);
    assert.ok(Math.hypot(b.x - p.x, b.z - p.z) > 2, `${names[i]}: stuck, ${Math.hypot(b.x - p.x, b.z - p.z).toFixed(2)} m`);
    assert.ok(Math.abs(b.y - y0) < 1.5, `${names[i]}: fell ${(b.y - y0).toFixed(1)} m`);
  }
});

test('metro ride: where a box of concrete meets a vault, nobody looks out past the wall', async () => {
  const L = await run(layLine(S)); let changes = 0;
  for (const [a, b] of L.tunnels) for (const q of sectionsOf(a, b)) {
    if (q.s1 >= b) continue;
    changes++;
    const s = q.s1, tri = [];
    for (const [f, t] of [[Math.max(a, s - 40), s], [s, Math.min(b, s + 40)]]) { const g = buildTunnel(L, f, t, [a, b]).arrays(); for (let i = 0; i < g.index.length; i++) tri.push(...g.position.subarray(g.index[i] * 3, g.index[i] * 3 + 3)); }
    const hit = (o, d) => { // Moeller-Trumbore, both sides
      for (let i = 0; i < tri.length; i += 9) {
        const e = [tri[i + 3] - tri[i], tri[i + 4] - tri[i + 1], tri[i + 5] - tri[i + 2]], f = [tri[i + 6] - tri[i], tri[i + 7] - tri[i + 1], tri[i + 8] - tri[i + 2]];
        const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], n = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(n) < 1e-9) continue;
        const r = [o[0] - tri[i], o[1] - tri[i + 1], o[2] - tri[i + 2]], u = (r[0] * h[0] + r[1] * h[1] + r[2] * h[2]) / n; if (u < -1e-4 || u > 1.0001) continue;
        const c = [r[1] * e[2] - r[2] * e[1], r[2] * e[0] - r[0] * e[2], r[0] * e[1] - r[1] * e[0]], v = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / n; if (v < -1e-4 || u + v > 1.0001) continue;
        if ((f[0] * c[0] + f[1] * c[1] + f[2] * c[2]) / n > 0) return true;
      }
      return false;
    };
    // where the tunnel itself ends close behind (4.6 m at the Pont Bessières), one looks out through its opening
    const ends = [a, b].map((e) => { const p = L.point(e, 0, 0), q = L.point(e, 1, 0), t = L.tracks(e), r = [q[0] - p[0], q[2] - p[2]]; return { p, r, f: [r[1], -r[0]], lo: Math.min(...t) - 1.95, hi: Math.max(...t) + 1.95 }; });
    const out = (o, d) => ends.some(({ p, r, f, lo, hi }) => { const k = ((p[0] - o[0]) * f[0] + (p[2] - o[2]) * f[1]) / (d[0] * f[0] + d[2] * f[1]); if (!(k > 0)) return false; const x = (o[0] + d[0] * k - p[0]) * r[0] + (o[2] + d[2] * k - p[2]) * r[1], y = o[1] + d[1] * k - p[1]; return x > lo && x < hi && y > 0 && y < 4.05; });
    const T = L.tracks(s), lo = Math.min(...T) - 1.9, hi = Math.max(...T) + 1.9;
    for (const from of [-9, 9]) {
      if (s + from < a || s + from > b) continue;
      const eye = L.point(s + from, 0, 2);
      for (let i = 0; i <= 12; i++) for (const y of [3.3, 3.8, 4.2, 4.7, 5.2, 5.6]) { // up here no ray gets to the end of the pieces without meeting a wall
        const p = L.point(s, lo + ((hi - lo) * i) / 12, y), d = p.map((v, c) => v - eye[c]);
        assert.ok(hit(eye, d) || out(eye, d), `at ${s} seen from ${s + from}: open at ${i}/12, ${y} m`);
      }
    }
  }
  assert.ok(changes >= 6, `${changes}`);
});

test('metro ride: at the Pont Bessières the tunnel ends in the openings of the piers, and one looks out over the bridge from it', async () => {
  const L = await run(layLine(S)), piers = planStructures(data, (await loadWorld()).heightfield).portals.filter((p) => p.pier), view = createMouths(THREE, L, { reversed: true }); assert.equal(piers.length, 2);
  for (const p of piers) {
    const near = mouthsOf(L).map((m) => { const [x, , z] = L.point(m.s, 0, 0), dx = x - p.x, dz = z - p.z; return { m, off: Math.hypot(dx, dz), before: -dx * Math.sin(p.heading) + dz * Math.cos(p.heading) }; }).sort((a, b) => a.off - b.off)[0];
    assert.ok(Math.abs(near.before) < 1, `the tunnel ends ${near.before.toFixed(2)} m before the mouth in the pier at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    const { town, end } = view.at(near.m.s + near.m.into * 20, 130); assert.ok(town && !end, `20 m before the mouth at ${p.x.toFixed(0)}, ${p.z.toFixed(0)} nothing of the town is seen`);
  }
});

test('metro ride: a rail goes on where the last piece of it ends, also where two tracks become one', async () => {
  const L = await run(layLine(S)), from = new Set(), ends = [], key = (s, o, y) => `${s.toFixed(2)} ${Math.round(o * 50)} ${y}`;
  class Rails extends LineKit {
    strip(s0, s1, a, b, c, kind) { if (kind !== STEEL) return; for (const [o, y, o1 = o] of [a, b]) { for (const d of [-0.02, 0, 0.02]) from.add(key(s0, o + d, y)); ends.push([s1, o1, y]); } }
    across() {}
  }
  const k = new Rails(L);
  for (const [a, b] of L.tunnels) { from.clear(); ends.length = 0; layTrack(k, a, b, -5, 5, L.rails ?? L.tracks); for (const [s, o, y] of ends) if (s < b - 0.01 && !(s > 58 && s < 67 && o > 1.5)) assert.ok(from.has(key(s, o, y)), `at ${s.toFixed(1)} m a rail stops ${o.toFixed(2)} m beside the track`); }
});

test('metro ride: one waits in the hall at every station, in both directions, and its hall ends before the open line', async () => {
  const L = await run(layLine(S));
  const mouths = L.open.map(([a, b]) => [a + outOf(a), b - outOf(b)]);
  L.rooms.forEach((r, i) => {
    for (const k of [0, 1]) { const s = L.wait(i, k); assert.ok(s >= r.s0 + 1.9 && s <= r.s1 - 1.9, `${names[i]} ${k}: ${s} in ${r.s0}-${r.s1}`); assert.ok(Math.abs(s - (r.mids[k] + (k ? -14.42 : 14.42))) < 7, `${names[i]} ${k}: at the front of the train`); }
    for (const [a, b] of mouths) assert.ok(r.s1 < a || r.s0 > b, `${names[i]} reaches out of the tunnel`);
  });
});

test('metro ride: nothing of it is in the first download, it is fetched near a station only', () => {
  const src = new URL('../src/', import.meta.url), from = [];
  for (const f of readdirSync(src, { recursive: true })) {
    if (!f.endsWith('.js') || f.replaceAll('\\', '/').startsWith('world/metro/ride/')) continue;
    const code = readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8');
    if (/(?:from|import)\s*'[^']*(?:metro|\.)\/ride\/[^']*'/.test(code)) from.push(f);
    if (/import\(\s*'[^']*\/ride\/index\.js'\s*\)/.test(code)) assert.equal(f.replaceAll('\\', '/'), 'world/metro/near.js');
  }
  assert.deepEqual(from, []);
});

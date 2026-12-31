// The ten halls of the m2 (src/world/metro/ride/halls.js): each one is its own, as photos and the engineers' drawings show it, and nothing in it stands in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSchedule, chooseTurn } from '../src/world/metro/sim.js';
import { run } from '../src/core/slice.js';
import { layLine, trackAt, sideOf } from '../src/world/metro/ride/line.js';
import { STATIONS, FLOOR, EDGE } from '../src/world/metro/ride/stations-plan.js';
import { buildStation } from '../src/world/metro/ride/station.js';
import { TILES } from '../src/world/metro/ride/signs.js';
import { HOOKS } from '../src/world/metro/ride/saloon.js';
import { MASONRY, HOLES, WOOD, ROOF, FORM, DAY } from '../src/world/metro/ride/kit.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
const line = data.lines.find((l) => l.id === 'm2'), S = buildSchedule(line, { turnB: chooseTurn(line).turnB }), L = await run(layLine(S));
const asked = new Set(), sheet = new Proxy({}, { get(_, n) { asked.add(n); assert.ok(TILES.includes(n), `no sign "${String(n)}" in the sheet`); return { r: [0, 0, 1, 1], ratio: 4 }; } });
/** every plate as its corners in the frame of the line: [s, o, y], and its kind */
const HALLS = STATIONS.map((q, i) => {
  const t0 = performance.now(), built = buildStation(L, L.rooms[i], sheet), ms = performance.now() - t0, up = L.paths[0], plates = [], p = {};
  for (const [name, kit] of [['solid', built.solid], ['glass', built.glass]]) for (let n = 0; n < kit.n; n += 4) {
    const P = []; for (let v = n; v < n + 4; v++) { const x = kit.pos[v * 3], y = kit.pos[v * 3 + 1], z = kit.pos[v * 3 + 2], s = up.project(x, z).s; up.at(s, p); P.push([s, (x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading), y - p.y]); }
    plates.push({ P, kind: kit.mat[n * 3], glass: name === 'glass', col: kit.col.slice(n * 3, n * 3 + 3) });
  }
  return { q, i, ms, built, plates, room: L.rooms[i] };
});
const of = (name) => HALLS.find((h) => h.q.name.startsWith(name));
const top = (h) => Math.max(...h.plates.flatMap((p) => p.P.map((v) => v[2]))), some = (h, f) => h.plates.filter(f).length;
const beside = (h, d) => (p) => p.P.every((v) => v[1] * d > (d > 0 ? Math.max(...L.tracks(h.room.mid)) : -Math.min(...L.tracks(h.room.mid))) + EDGE + 0.8);

test('metro halls: finite, not too heavy, quickly built', () => {
  for (const h of HALLS) {
    const tris = (h.built.solid.idx.length + h.built.glass.idx.length) / 3;
    assert.ok(h.built.solid.pos.every(Number.isFinite) && h.built.solid.col.every((v) => Number.isFinite(v) && v >= 0), h.q.name);
    assert.ok(tris < 45000, `${h.q.name}: ${tris} triangles`);
  }
  console.log(HALLS.map((h) => `${h.q.name} ${((h.built.solid.idx.length + h.built.glass.idx.length) / 3000).toFixed(1)}k ${h.ms.toFixed(0)} ms`).join(', '));
});

test('metro halls: the trains go through, and the rider waits in a free place', () => {
  for (const h of HALLS) {
    const { room: r, q } = h, T = L.tracks(r.mid);
    for (const p of h.plates) {
      const o = p.P.map((v) => v[1]), y = p.P.map((v) => v[2]), s = p.P.map((v) => v[0]);
      if (Math.min(...s) > r.s0 + 1 && Math.max(...s) < r.s1 - 0.3) for (const t of h.i ? T : [0]) assert.ok(!(Math.min(...o) < t + 1.25 && Math.max(...o) > t - 1.25 && Math.min(...y) < 3.4 && Math.max(...y) > 0.35), `${q.name}: in the way of the train at ${s[0].toFixed(1)}, ${o.map((v) => v.toFixed(2))}, ${y.map((v) => v.toFixed(2))}`);
    }
    for (const k of [0, 1]) {
      const s = L.wait(h.i, k), d = sideOf(h.i, k), at = trackAt(L, s, k) + d * (EDGE + 1.75);
      for (const p of h.plates) {
        const a = (c) => [Math.min(...p.P.map((v) => v[c])), Math.max(...p.P.map((v) => v[c]))], [s0, s1] = a(0), [o0, o1] = a(1), [y0, y1] = a(2);
        assert.ok(!(s0 < s + 1.2 && s1 > s - 1.2 && o0 < at + 0.45 && o1 > at - 0.45 && y0 < FLOOR + 2.1 && y1 > FLOOR + 0.05), `${q.name} ${k}: something stands where the rider waits (${o0.toFixed(2)}..${o1.toFixed(2)}, ${y0.toFixed(2)}..${y1.toFixed(2)})`);
      }
    }
  }
});

test('metro halls: what makes each of them that station', () => {
  const j = of('Jordils');
  assert.ok(some(j, (p) => p.kind === MASONRY && beside(j, 1)(p)) > 60 && !some(j, (p) => p.kind === MASONRY && beside(j, -1)(p)), 'Jordils: the arches of the old station, on the side towards the Croisettes only');
  const s = j.plates.filter((p) => p.kind === MASONRY).flatMap((p) => p.P.map((v) => v[0])); assert.ok(Math.min(...s) > 284 && Math.max(...s) < 316, `where the old house stands (287-314 m): ${Math.min(...s)}-${Math.max(...s)}`);
  const de = of('Délices'), wall = Math.max(...L.tracks(de.room.mid)) + EDGE + de.q.right;
  assert.ok(some(de, (p) => p.P.every((v) => v[1] > wall + 2.5)) > 20 && some(de, (p) => p.glass && p.P.every((v) => Math.abs(v[1] - wall) < 0.2)) > 5, 'Délices: glass, and a light court behind it');
  assert.ok(some(of('Grancy'), (p) => p.kind === ROOF) > 10, 'Grancy: a roof of glass');
  assert.ok(some(of('Lausanne-Gare'), (p) => p.kind === HOLES && p.P[0][2] > FLOOR + 3) > 10, 'Gare: a ceiling with holes');
  assert.ok(some(of('Lausanne-Flon'), (p) => p.kind === WOOD && p.P[0][2] > FLOOR + 3) > 10, 'Flon: a ceiling of wood');
  assert.ok(some(of('Bessières'), (p) => p.kind === FORM) > 10, 'Bessières: smooth pale concrete');
  assert.ok(top(of('Ours')) > FLOOR + 17, `Ours: the shaft goes up to the square, 22 m: ${top(of('Ours'))}`);
  for (const h of HALLS) if (h.q.name !== 'Ours') assert.ok(top(h) < 13, `${h.q.name}: ${top(h)}`);
  const c = of('CHUV'), out = (y0, y1) => Math.max(...c.plates.filter((p) => p.P.every((v) => v[2] > y0 && v[2] < y1)).flatMap((p) => p.P.map((v) => v[1])));
  assert.ok(out(4.2, 9) > out(0.9, 2.6) + 0.4, 'CHUV: the walls lean out towards the light');
  for (const n of ['Lausanne-Gare', 'Riponne', 'Lausanne-Flon', 'Ours']) assert.ok(!some(of(n), (p) => p.kind === DAY && p.P.every((v) => v[2] < FLOOR + 3 && v[2] > FLOOR)) , `${n}: no window to the street down here`);
});

test('metro halls: at every platform the name is on the doors, the line plan over them, and stairs go up where the rider looks', () => {
  for (const h of HALLS) for (const n of [`door:${h.q.name}`, `plan:${h.q.name}:0`, h.q.name]) assert.ok(asked.has(n), n);
  for (const h of HALLS) for (const k of [0, 1]) {
    if (h.i === 0 && k === 0) continue;
    const end = k ? h.room.s1 : h.room.s0, far = k ? 1 : -1; if (L.toOpen(end) < 2) continue; // (there one looks out into the open)
    assert.ok(some(h, (p) => p.P.every((v) => (v[0] - end) * far > 0.5 && v[2] > FLOOR + 0.1 && v[1] * sideOf(h.i, k) > 0)) > 8, `${h.q.name} ${k}: no stairs`);
  }
});

test('metro halls: the inside of the trains finds its place in the shader of the trains', () => {
  const src = readFileSync(new URL('../src/world/metro/material.js', import.meta.url), 'utf8'); for (const [n, line] of Object.entries(HOOKS)) assert.equal(src.split(line).length, 2, n);
});

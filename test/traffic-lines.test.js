// Traffic: tl bus lines (real OSM routes and stops), timetable buses that stop and open their doors,
// kerb-side door positions for other layers, and the bus models per fleet type.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPES, BUS, BUS_DBL, BUS_SOLO, BUS_SECTIONS, BELLOWS, isBus, parseNetwork, parseLines } from '../src/world/traffic/format.js';
import { busMesh, poleMesh } from '../src/world/traffic/models.js';
import { createTraffic, busDoors } from '../src/world/traffic/sim.js';
import { slowness } from './yardstick.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const NET = parseNetwork(readJSON('public/data/traffic/network.json'));
const LINES = parseLines(readJSON('public/data/traffic/lines.json'));

test('lines: real tl lines with termini, fleet types and stops', () => {
  const refs = new Set(LINES.lines.map((l) => l.ref));
  for (const r of ['1', '2', '3', '4', '6', '7', '8', '9', '13', '16', '21', '25']) assert.ok(refs.has(r), `line ${r} present`);
  const of = (r) => LINES.lines.filter((l) => l.ref === r);
  for (const l of of('9')) assert.equal(l.type, BUS_DBL, 'line 9 runs double-articulated trolleybuses');
  for (const r of ['1', '2', '6', '8', '21', '25']) for (const l of of(r)) { assert.ok(l.trolley, `line ${r} is a trolleybus`); assert.equal(l.type, BUS); }
  for (const r of ['13', '16']) for (const l of of(r)) { assert.ok(!l.trolley, `line ${r} is a diesel bus`); assert.equal(l.type, BUS_SOLO); }
  assert.ok(of('2').some((l) => /Désert/.test(l.to)), 'line 2 to Désert');
  let stops = 0;
  for (const l of LINES.lines) {
    assert.ok(l.headway >= 300 && l.headway <= 1200, `${l.ref} headway ${l.headway}`);
    assert.ok(l.hops.length > 0 && l.to && l.display.length >= 1, `${l.ref} has a route and a display`);
    for (const t of l.display) assert.equal(t, t.toUpperCase(), 'display text upper case');
    for (const st of l.stops) { assert.ok(st.name && st.hop >= 0 && st.hop < l.hops.length && st.s >= 0); stops++; }
  }
  assert.ok(stops > 200, `${stops} stops`);
});

test('lines: timetable buses follow their route, stop, open doors, dwell 15–30 s and pull out', () => {
  const sim = createTraffic(NET, { seed: 4, maxCars: 120, maxBuses: 24, lines: LINES.lines, heightAt: () => 0 });
  assert.ok(sim.runs.length >= 30, `${sim.runs.length} runs`);
  const view = { x: -60, z: -590 }; // St-François
  const dwell = new Map(), doorsSeen = new Set(), offRoute = [];
  let maxBuses = 0, minGap = Infinity, total = 0, n = 0;
  const s0 = slowness();
  for (let i = 0; i < 60 * 240; i++) {
    const t0 = performance.now();
    sim.step(1 / 60, view);
    total += performance.now() - t0; n++;
    const buses = sim.cars.filter((c) => c.bus);
    maxBuses = Math.max(maxBuses, buses.length);
    for (const c of buses) {
      assert.ok(c.route, 'every bus comes from the timetable');
      if (c.dwell > 0 && !dwell.has(c.id)) dwell.set(c.id, c.dwellT);
      if (c.doors) { doorsSeen.add(c.id); assert.ok(c.v < 0.05, 'doors only open at a standstill'); }
      const el = c.els[c.ci];
      if (el.type === 'lane' && !c.route.run.lanes.includes(el.id)) offRoute.push(c.route.run.line.ref);
    }
    if (i % 30 === 0) for (const el of sim.lanes) for (let k = 0; k + 1 < el.cars.length; k++) {
      const a = el.cars[k], b = el.cars[k + 1];
      minGap = Math.min(minGap, b.s - b.rear - (a.s + a.front));
    }
  }
  assert.ok(maxBuses >= 5, `${maxBuses} buses around St-François`);
  assert.ok(dwell.size >= 5, `${dwell.size} buses stopped`);
  for (const d of dwell.values()) assert.ok(d >= 15 && d <= 30, `dwell ${d}`);
  assert.ok(doorsSeen.size >= 4, `${doorsSeen.size} buses opened their doors`);
  assert.deepEqual(offRoute, [], 'buses stay on their line');
  assert.ok(minGap > -0.05, `no overlap (min gap ${minGap.toFixed(2)})`);
  const slow = (s0 + slowness()) / 2;
  assert.ok(total / n / slow < 1, `${(total / n).toFixed(3)} ms per step on a machine ${slow.toFixed(1)} times slower`);
});

test('busDoors: kerb-side door centres along every section', () => {
  for (const type of [BUS, BUS_DBL, BUS_SOLO]) {
    const T = TYPES[type], secs = BUS_SECTIONS[type];
    const h = 0.7, c = { type, T, x: 10, z: 20, heading: h, secs: [] };
    // straight line: trailing sections lined up behind the cab
    const fx = Math.sin(h), fz = -Math.cos(h);
    let back = secs[0].L - secs[0].axles.at(-1) + BELLOWS / 2 + (secs[0].axles[1] - secs[0].axles[0]) / 2;
    for (let k = 1; k < secs.length; k++) {
      back += BELLOWS / 2 + secs[k].axles[0];
      c.secs.push({ x: c.x - fx * back, z: c.z - fz * back, h, p: 0 });
      back += secs[k].L - secs[k].axles[0] + BELLOWS / 2;
    }
    const doors = busDoors(c);
    assert.equal(doors.length, secs.reduce((a, s) => a + s.doors.length, 0), `${T.name} door count`);
    const rx = Math.cos(h), rz = Math.sin(h);
    let prev = Infinity;
    for (const d of doors) {
      const lat = (d.x - c.x) * rx + (d.z - c.z) * rz, lon = (d.x - c.x) * fx + (d.z - c.z) * fz;
      assert.ok(Math.abs(lat - (T.W / 2 + 0.45)) < 1e-6, `${T.name} door on the kerb side (${lat})`);
      assert.ok(lon < prev, 'doors ordered front to back');
      prev = lon;
    }
    assert.ok(prev > -(back + 1), `${T.name} last door within the bus`);
  }
});

test('bus models: every fleet type and section, LOD budgets, open-door variants, trolley pole', () => {
  for (const type of [BUS, BUS_DBL, BUS_SOLO]) {
    assert.ok(isBus(type));
    BUS_SECTIONS[type].forEach((sec, idx) => {
      let prev = Infinity;
      for (const lod of [0, 1, 2]) {
        for (const open of lod <= 1 ? [false, true] : [false]) {
          const g = busMesh(type, idx, lod, { open }).build();
          const tris = g.index.length / 3;
          assert.ok(g.position.every(Number.isFinite) && g.normal.every(Number.isFinite), 'finite');
          if (!open) { assert.ok(tris < prev, `type ${type} sec ${idx} LOD ${lod} smaller`); prev = tris; }
          assert.ok(tris < (lod === 0 ? 12000 : lod === 1 ? 2200 : 500), `type ${type} sec ${idx} LOD ${lod}: ${tris} tris`);
          let z0 = Infinity, z1 = -Infinity;
          for (let i = 2; i < g.position.length; i += 3) { z0 = Math.min(z0, g.position[i]); z1 = Math.max(z1, g.position[i]); }
          const L = z1 - z0 - (idx > 0 ? BELLOWS + 0.15 : 0); // the bellows reach 0.15 m into the section ahead
          assert.ok(Math.abs(L - sec.L) < 0.1, `section length ${L} vs ${sec.L}`);
        }
      }
    });
  }
  assert.ok(poleMesh().build().index.length / 3 < 100);
});

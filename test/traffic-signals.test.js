// Traffic: cars and buses obey the props layer's traffic lights (same heads, junction grouping and cycle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNetwork, parseLines, BUS } from '../src/world/traffic/format.js';
import { createTraffic, attachSignals, buildLanes } from '../src/world/traffic/sim.js';
import { busMesh } from '../src/world/traffic/models.js';
import { vehicleState, junctions } from '../src/world/props/signals.js';
import { parseProps } from '../src/world/props/format.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const NET = parseNetwork(readJSON('public/data/traffic/network.json'));
const LINES = parseLines(readJSON('public/data/traffic/lines.json'));
const PROPS = parseProps(readJSON('public/data/props/props.json'));

/** vehicle heads exactly as src/world/traffic/index.js builds them from the props data */
function heads() {
  const all = [...PROPS.signals.map((h) => ({ ...h, ped: false })), ...PROPS.peds.map((h) => ({ ...h, ped: true }))];
  const info = junctions(all);
  return PROPS.signals.map((h, i) => ({ x: h.x, z: h.z, heading: h.heading, axis: info[i].axis, offset: info[i].j.offset }));
}

test('signals: heads are matched to the lanes they face', () => {
  const { lanes } = buildLanes(NET);
  const n = attachSignals(lanes, heads());
  assert.ok(PROPS.signals.length > 100, `${PROPS.signals.length} vehicle heads`);
  assert.ok(n > 120, `${n} signalled lanes`);
  for (const el of lanes) if (el.sig) assert.ok(el.sig.axis === 0 || el.sig.axis === 1);
});

test('signals: stop on red, queue, go on green; nobody starts across on red', () => {
  let T = 0;
  const sim = createTraffic(NET, {
    seed: 3, maxCars: 150, maxBuses: 22, lines: LINES.lines, heightAt: () => 0,
    signals: heads(), signalState: vehicleState, signalTime: () => T,
  });
  const view = { x: -625, z: -1021 }; // Chauderon: a signalled crossroads
  const prev = new Map(), amberPos = new Map();
  const cross = { g: 0, a: 0, r: 0 };
  let lateRed = 0, queued = 0, minGap = Infinity;
  for (let f = 0; f < 60 * 200; f++) {
    T += 1 / 60;
    sim.step(1 / 60, view);
    for (const c of sim.cars) {
      const el = c.els[c.ci], p = prev.get(c);
      if (el.sig) {
        const st = vehicleState(T + el.sig.offset, el.sig.axis);
        if (st.g) amberPos.delete(c); else if (!amberPos.has(c)) { const d = el.len - c.s - c.front; amberPos.set(c, d - (c.v * c.v) / (2 * 3.2) - 0.8); } // > 0: could still stop comfortably
      }
      if (p && p.sig && el !== p && el.type === 'conn') {
        const st = vehicleState(T + p.sig.offset, p.sig.axis);
        const k = st.g ? 'g' : st.r && !st.a ? 'r' : 'a';
        cross[k]++;
        // crossing on red is only allowed for cars that could not stop comfortably when it turned (the sim's rule)
        if (k === 'r' && (amberPos.get(c) ?? 0) > 0.5) lateRed++;
      }
      prev.set(c, el);
    }
    if (f % 30 === 0) {
      for (const el of sim.lanes) {
        if (!el.sig) continue;
        const st = vehicleState(T + el.sig.offset, el.sig.axis);
        if (st.r && el.cars.filter((c) => c.v < 0.3).length >= 2) queued++;
        for (let k = 0; k + 1 < el.cars.length; k++) {
          const a = el.cars[k], b = el.cars[k + 1];
          minGap = Math.min(minGap, b.s - b.rear - (a.s + a.front));
        }
      }
    }
  }
  const total = cross.g + cross.a + cross.r;
  assert.ok(total > 150, `${total} crossings`);
  assert.ok(cross.g > total * 0.7, `mostly on green ${JSON.stringify(cross)}`);
  assert.ok(lateRed <= 2, `${lateRed} cars started across on red`);
  assert.ok(sim.stats.redStops > 30, `${sim.stats.redStops} stops at red lights`);
  assert.ok(queued > 10, `queues at red lights (${queued} samples)`);
  assert.ok(minGap > -0.05, `no overlap (min gap ${minGap.toFixed(2)})`);
});

test('diesel articulated buses have no trolley-pole bases', () => {
  const trolley = busMesh(BUS, 0, 0).build().index.length, diesel = busMesh(BUS, 0, 0, { trolley: false }).build().index.length;
  assert.ok(diesel < trolley, `${diesel} < ${trolley}`);
});

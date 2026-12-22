// Node check: tl buses on their lines (timetable spawns, stops, dwell). node reports/traffic/tools/buses.mjs
import fs from 'node:fs';
import { parseNetwork, parseLines } from '../../../src/world/traffic/format.js';
import { createTraffic } from '../../../src/world/traffic/sim.js';
const R = (f) => JSON.parse(fs.readFileSync(new URL(`../../../public/data/traffic/${f}`, import.meta.url)));
const net = parseNetwork(R('network.json'));
const L = parseLines(R('lines.json'));
const sim = createTraffic(net, { seed: 3, maxCars: 150, maxBuses: 24, lines: L.lines });
console.log('runs', sim.runs.length, 'stops', sim.runs.reduce((a, r) => a + r.stops.length, 0));
const view = { x: -60, z: -590, r: 330 }; // St-François
let dwellSeen = new Set(), maxB = 0, t0 = performance.now(), doorFrames = 0, n = 0;
for (let f = 0; f < 60 * 400; f++) {
  sim.step(1 / 60, view, null, null);
  const b = sim.cars.filter((c) => c.route);
  maxB = Math.max(maxB, b.length);
  for (const c of b) { if (c.dwell > 0) dwellSeen.add(c.id); if (c.doors) doorFrames++; }
  if (f % 3600 === 0) console.log(`t=${(f / 60).toFixed(0)}s buses ${b.length}: ` + b.map((c) => `${c.route.run.line.ref}${c.dwell > 0 ? '*' : ''}(${c.v.toFixed(1)})`).join(' '));
  n++;
}
console.log('max buses', maxB, 'buses that dwelt', dwellSeen.size, 'door frames', doorFrames, 'ms/step', ((performance.now() - t0) / n).toFixed(3), sim.stats);

import fs from 'node:fs';
import { parseNetwork } from '../../../src/world/traffic/format.js';
import { createTraffic } from '../../../src/world/traffic/sim.js';
const NET = parseNetwork(JSON.parse(fs.readFileSync('public/data/traffic/network.json', 'utf8')));
const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0 });
const view = { x: -150, z: -250 };
sim.step(1 / 60, view);
const hist = new Map();
for (let i = 0; i < 60 * 60; i++) {
  sim.step(1 / 60, view);
  for (const c of sim.cars) { const h = hist.get(c.id) || []; h.push(`${i}:${c.els[c.ci].type}${c.els[c.ci].id ?? c.els[c.ci].uid} s${c.s.toFixed(1)} v${c.v.toFixed(1)} res${c.reserved}`); if (h.length > 8) h.shift(); hist.set(c.id, h); }
  for (const el of sim.lanes) for (let k = 0; k + 1 < el.cars.length; k++) {
    const a = el.cars[k], b = el.cars[k + 1];
    const gap = b.s - b.rear - (a.s + a.front);
    if (gap < -0.5) { console.log('frame', i, 'lane', el.id, 'len', el.len.toFixed(1), 'gap', gap.toFixed(2), 'stats', JSON.stringify(sim.stats)); console.log('A', a.id, a.bus, hist.get(a.id).join(' | ')); console.log('B', b.id, b.bus, hist.get(b.id).join(' | ')); process.exit(0); }
  }
}
console.log('no overlap');

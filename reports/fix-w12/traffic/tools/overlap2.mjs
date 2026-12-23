// car–car body overlaps and stopped-rider overlaps (lane and junction), headless sim
import fs from 'node:fs';
import { parseNetwork } from '../../../../src/world/traffic/format.js';
import { createTraffic } from '../../../../src/world/traffic/sim.js';
const NET = parseNetwork(JSON.parse(fs.readFileSync('public/data/traffic/network.json', 'utf8')));
const sat = (a, b) => {
  const tx = b.x - a.x, tz = b.z - a.z;
  for (const [ax, az] of [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]]) {
    const ra = a.hl * Math.abs(a.dx * ax + a.dz * az) + a.hw * Math.abs(-a.dz * ax + a.dx * az);
    const rb = b.hl * Math.abs(b.dx * ax + b.dz * az) + b.hw * Math.abs(-b.dz * ax + b.dx * az);
    if (Math.abs(tx * ax + tz * az) > ra + rb) return false;
  }
  return true;
};
import { BUS_SECTIONS, BELLOWS } from '../../../../src/world/traffic/format.js';
// body boxes as drawn (bus: one per section), sides 0.1 m in (rounded bodies), ends 0.05 m in
const bodiesOf = (c) => {
  const T = c.T, sh = Math.sin(c.heading), ch = Math.cos(c.heading);
  if (!c.bus) { const off = c.front - T.L / 2; return [{ x: c.x + sh * off, z: c.z - ch * off, dx: sh, dz: -ch, hl: T.L / 2 - 0.05, hw: T.W / 2 - 0.1, c }]; }
  const secs = BUS_SECTIONS[c.type], a0 = T.WB / 2 + T.FO - secs[0].L / 2;
  const out = [{ x: c.x + sh * a0, z: c.z - ch * a0, dx: sh, dz: -ch, hl: secs[0].L / 2 - 0.05, hw: T.W / 2 - 0.1, c }];
  secs.slice(1).forEach((sec, k) => { const o = c.secs[k], a = sec.axles[0] - sec.L / 2; out.push({ x: o.x + Math.sin(o.h) * a, z: o.z - Math.cos(o.h) * a, dx: Math.sin(o.h), dz: -Math.cos(o.h), hl: sec.L / 2 - 0.05, hw: T.W / 2 - 0.1, c }); });
  return out;
};
const [VX = -150, VZ = -250, SECS = 120, GUARD = 1] = process.argv.slice(2).map(Number);
const sim = createTraffic(NET, { seed: 5, maxCars: 150, heightAt: () => 0, carGuard: !!GUARD });
const view = { x: VX, z: VZ };
let pairs = 0; const where = new Map();
for (let i = 0; i < 60 * SECS; i++) {
  sim.step(1 / 60, view);
  if (i % 10) continue;
  const B = sim.cars.flatMap(bodiesOf);
  for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) {
    if (Math.abs(B[a].x - B[b].x) > 20 || Math.abs(B[a].z - B[b].z) > 20) continue;
    if (B[a].c === B[b].c) continue;
    if (sat(B[a], B[b])) {
      pairs++;
      const ea = B[a].c.els[B[a].c.ci], eb = B[b].c.els[B[b].c.ci];
      const k = `${ea.type}${ea.type === 'conn' ? 'J' + ea.junction : ea.id}|${eb.type}${eb.type === 'conn' ? 'J' + eb.junction : eb.id}`;
      const w = where.get(k) || { n: 0, x: B[a].x.toFixed(0), z: B[a].z.toFixed(0), va: B[a].c.v.toFixed(1), vb: B[b].c.v.toFixed(1) }; w.n++; where.set(k, w);
    }
  }
}
console.log(JSON.stringify({ pairs, kinds: where.size, stats: sim.stats, top: [...where].sort((a, b) => b[1].n - a[1].n).slice(0, 15) }));

// Moving cars vs the roads layer's kerb lines: how often a car body point is > 0.3 m behind a kerb (on the pavement).
// usage: node reports/fix-w12/traffic/tools/kerbprobe.mjs [x z radius]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseNetwork, TYPES } from '../../../../src/world/traffic/format.js';
import { createTraffic } from '../../../../src/world/traffic/sim.js';
import { planCurbs, decodeAreas } from '../../../../src/world/roads/build.js';
import { kerbIndex, roadRibbons, triIndex, offAsphalt } from '../../../../pipeline/traffic/placement-env.mjs';
const [X = 172.7, Z = 6.8, RAD = 150] = process.argv.slice(2).map(Number);
const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const roads = J('public/data/roads/roads.json'), render = J('public/data/roads/render.json');
const hints = { inSquare: new Set(render.inSquare || []), inSlabs: new Set(render.inSlabs || []), inArea: new Set(render.inArea || []), lift: new Set(render.lift || []) };
const ab = zlib.gunzipSync(fs.readFileSync('public/data/roads/areas.bin.gz'));
const areas = decodeAreas(ab.buffer.slice(ab.byteOffset, ab.byteOffset + ab.byteLength));
const { grid, key } = kerbIndex(await planCurbs(roads, hints, areas));
const onRoad = roadRibbons(roads, hints), lot = triIndex([areas.asphalt, areas.gravel]);
let offN = 0; const offSpots = [], offEl = new Map();
const sim = createTraffic(parseNetwork(J('public/data/traffic/network.json')), { seed: 3, maxCars: 150, heightAt: () => 0 });
const view = { x: X, z: Z, r: RAD };
let samples = 0, bad = 0; const byEl = new Map(), spots = [];
for (let i = 0; i < 60 * 240; i++) {
  sim.step(1 / 60, view);
  if (i % 30) continue;
  for (const c of sim.cars) {
    if (Math.hypot(c.x - X, c.z - Z) > RAD) continue;
    samples++;
    const T = TYPES[c.type] ?? TYPES[0], dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
    const pts = [[T.L / 2, T.W / 2], [T.L / 2, -T.W / 2], [-T.L / 2, T.W / 2], [-T.L / 2, -T.W / 2]].map(([f, r]) => [c.x + dx * f + rx * r, c.z + dz * f + rz * r]);
    const oa = offAsphalt(c, onRoad, lot);
    if (oa > 0.15) { offN++; const el = c.els[c.ci]; const k = `${el.type}:${el.id ?? el.uid}`; offEl.set(k, (offEl.get(k) || 0) + 1); if (offSpots.length < 2000) offSpots.push([+c.x.toFixed(1), +c.z.toFixed(1), el.type, +oa.toFixed(2)]); }
    let worst = 0;
    for (const [x, z] of pts) for (const s of grid.get(key(Math.floor(x / 8), Math.floor(z / 8))) || []) {
      const [ax, az, bx, bz, ox, oz] = s, L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L;
      const along = (x - ax) * tx + (z - az) * tz; if (along < 0 || along > L) continue;
      const out = (x - ax) * ox + (z - az) * oz; if (out > 0.3 && out < 3) worst = Math.max(worst, out);
    }
    if (worst > 0) {
      bad++; const el = c.els[c.ci]; const k = `${el.type}:${el.id ?? el.uid}`;
      byEl.set(k, (byEl.get(k) || 0) + 1);
      if (spots.length < 400) spots.push([+c.x.toFixed(1), +c.z.toFixed(1), el.type, +worst.toFixed(2)]);
    }
  }
}
const top = [...byEl].sort((a, b) => b[1] - a[1]).slice(0, 15);
console.log(JSON.stringify({ at: [X, Z, RAD], samples, onPavement: bad, rate: +(bad / samples).toFixed(4), top, offAsphalt: offN, offRate: +(offN / samples).toFixed(4), offTop: [...offEl].sort((a, b) => b[1] - a[1]).slice(0, 12), offNear: offSpots.filter((s) => Math.hypot(s[0] - X, s[1] - Z) < 40).slice(0, 20), spots: spots.filter((s) => Math.hypot(s[0] - X, s[1] - Z) < 40).slice(0, 30) }, null, 0));

#!/usr/bin/env node
// Last pipeline pass: the parked-car placement validator (rules in src/world/traffic/placement.js).
// Every parked car is checked as an oriented box against the other parked cars (≥ 0.5 m apart), the driving
// lanes and junction connectors of the simulation (with the moving vehicles' half width + mirror + margin, and
// aligned with the kerb next to a lane), junction mouths, crossings, steps, footways, robot-graph links,
// trolleybus poles, dock keep-outs (published `clear` corridors), and the solid colliders of every other layer
// (building footprints and walls, trees, props, heroes), every props.json item, bus-stop zones, hedges, lawns
// (grass mask) and the ground under the car (cross slope ≤ 6 %, no bump into the body). A violator is moved (≤ 1.6 m along / 1.4 m across,
// or swapped for the smaller hatch) when that fixes it, dropped otherwise.
//   node pipeline/traffic/validate.mjs   (after build_traffic.py and build_wires.py; rewrites parked.json)
import fs from 'node:fs';
import path from 'node:path';
import { TYPES, parseParked } from '../../src/world/traffic/format.js';
import { validateParked, violations } from '../../src/world/traffic/placement.js';
import { ROOT, readJSON, loadPlacementEnv } from './placement-env.mjs';

const t0 = performance.now();
const env = await loadPlacementEnv();
const parkedPath = path.join(ROOT, 'public/data/traffic/parked.json');
const parked = readJSON('public/data/traffic/parked.json');
const cars = parseParked(parked);
// the painted place each car of a bay belongs to: it may move there, but not out of it
const places = readJSON('pipeline/roads/street_survey.json').stalls.flatMap(([, , L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => ({ x: q[3 * i], z: q[3 * i + 1], L, W })));
for (const c of cars) if (c.bay) {
  let d = 1.2;
  for (const p of places) { const e = Math.hypot(p.x - c.x, p.z - c.z); if (e < d) { d = e; c.room = p; } }
}
const deg = (h) => ((Math.round((h * 180) / Math.PI) % 360) + 360) % 360;
// (tried as the file will hold it, to 0.1 m and 1 degree: 208 cars had passed and stood over a limit once they were rounded)
const res = validateParked(cars, env.check, (c) => ({ ...c, x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10, heading: (deg(c.heading) * Math.PI) / 180 }));
parked.cars = res.cars.flatMap((c) => [Math.round(c.x * 10), Math.round(c.z * 10), deg(c.heading), c.type * 16 + c.colour]);
// rounding to 0.1 m / 1° may nudge a car back over a limit: re-check after quantisation, drop those
const inBays = (gone = null) => res.cars.filter((c, i) => c.bay && !gone?.has(i)).length;       // (they stay the first ones)
parked.inBays = inBays();
const bad = new Set(violations(parseParked(parked), env.check).map((v) => v.i));
if (bad.size) parked.cars = parked.cars.filter((_, k) => !bad.has(k >> 2));
parked.inBays = inBays(bad);
const left = violations(parseParked(parked), env.check);
if (left.length) { console.error('validator left violations', left.slice(0, 5)); process.exit(1); }
// cars in OSM parking areas the roads layer does not pave: the traffic layer draws their bays (index list)
parked.bays = parseParked(parked).flatMap((c, i) => (env.needsBay(c) ? [i] : []));
fs.writeFileSync(parkedPath, JSON.stringify(parked));

const q = parseParked(parked);
const rep = path.join(ROOT, 'reports/traffic/pipeline.json');
const j = fs.existsSync(rep) ? JSON.parse(fs.readFileSync(rep, 'utf8')) : {};
delete j.prune;
j.validate = {
  before: cars.length, kept: q.length, bays: parked.bays.length, inBays: parked.inBays, moved: res.moved, retyped: res.retyped, dropped: res.dropped, quantised: bad.size,
  rules: env.rules.counts, obstacles: env.obstacles.n, layers: env.layers, ms: Math.round(performance.now() - t0), bytes: fs.statSync(parkedPath).size,
  types: Object.fromEntries(TYPES.slice(0, 5).map((T, t) => [T.name, q.filter((c) => c.type === t).length])),
};
fs.writeFileSync(rep, JSON.stringify(j, null, 1));
console.log(JSON.stringify(j.validate));

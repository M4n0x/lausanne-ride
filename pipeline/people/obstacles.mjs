// Street-furniture + dock footprints for the people pipeline (waiting spots must not land in a bike rack, a bin, a
// shelter...). Reuses the props / docks parsers so the footprints match what is drawn and collided.
//   node pipeline/people/obstacles.mjs > data-raw/people/obstacles.json    → [[x, z, r], ...] (m)
//   node pipeline/people/obstacles.mjs --solids                            → [[[x, z], ...], ...]: sculptures, play equipment, long benches, the veranda and stair at the Place du Port, the pedal boats, parked motorbikes and cars: one walks round them
import fs from 'node:fs';
import { parseProps } from '../../src/world/props/format.js';
import { shelterAt, shelterSolids } from '../../src/world/props/shelter-plan.js';
import { parkSolids } from '../../src/world/props/parks.js';
import { frameOf, totemOf } from '../../src/world/metro/entrances.js';
import { dockCircles } from '../../src/world/docks/layout.js';
import { portColliders } from '../../src/world/hero-ouchy/port.js';
import { solids as riponne } from '../../src/world/riponne/plan.js';
import { SHORE_FILE, pedaloRing } from '../../src/world/shore/layout.js';
import { MOTOS_FILE, parseMotos, motoGroups } from '../../src/world/traffic/motos.js';
import { PARKED_FILE, parseParked, dressParked, footprintRing } from '../../src/world/traffic/format.js';
const root = new URL('../../public/data/', import.meta.url);
const P = parseProps(JSON.parse(fs.readFileSync(new URL('props/props.json', root), 'utf8')));
const D = JSON.parse(fs.readFileSync(new URL('docks/docks.json', root), 'utf8'));
const boats = JSON.parse(fs.readFileSync(new URL(SHORE_FILE, root), 'utf8')).pedalos;
const MOTOS = fs.existsSync(new URL(MOTOS_FILE, root)) ? parseMotos(JSON.parse(fs.readFileSync(new URL(MOTOS_FILE, root), 'utf8'))) : [];
if (process.argv.includes('--solids')) {        // (one outline per piece: nobody walks between the legs of a climbing frame)
  const round = ([x, z, r]) => Array.from({ length: 8 }, (_, k) => [x + (r / Math.cos(Math.PI / 8)) * Math.cos((k + 0.5) * Math.PI / 4), z + (r / Math.cos(Math.PI / 8)) * Math.sin((k + 0.5) * Math.PI / 4)]);
  const rings = P.park.map((it) => parkSolids(it).flatMap((s) => (s.circle ? round(s.circle) : s.ring))).filter((r) => r.length);
  for (const { ring } of portColliders()) rings.push(ring.flatMap((v, i) => (i % 2 ? [] : [[v, ring[i + 1]]])));   // the veranda and the outside stair at the Place du Port
  for (const s of P.shelters) for (const { ring } of shelterSolids(s)) rings.push(ring);   // back walls, ends and benches of the bus shelters: one passes under the front of the roof or behind
  rings.push(...riponne());   // the wooden deck on the Place de la Riponne
  rings.push(...boats.map((p) => pedaloRing(p, 0.5)));   // the pedal boats on the beach, with room for a shoulder: nobody squeezes through between two
  for (const { ring } of motoGroups(MOTOS)) rings.push(ring.flatMap((v, i) => (i % 2 ? [] : [[v, ring[i + 1]]])));   // rows of scooters and motorbikes
  const cars = new URL(PARKED_FILE, root);              // parked cars: in a measured bay one may stand 0.35 m from the middle of a narrow pavement (src/world/traffic/placement.js BAY)
  if (fs.existsSync(cars)) for (const c of dressParked(parseParked(JSON.parse(fs.readFileSync(cars, 'utf8'))))) rings.push(footprintRing(c.x, c.z, c.heading, c.type).flatMap((v, i, r) => (i % 2 ? [] : [[v, r[i + 1]]])));
  await new Promise((done) => process.stdout.write(JSON.stringify(rings.map((r) => r.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]))), done));   // (a pipe takes 64 kB at a time: wait for all of it)
  process.exit(0);
}
const out = [];
const c = (x, z, r) => out.push([+x.toFixed(2), +z.toFixed(2), r]);
P.lamps.forEach((l, i) => c(l.x, l.z, P.lampStyle[i] === 3 ? 0.29 : 0.16));
for (const s of P.shelters) { // circles along the back wall, the bench, the ticket machine and the bin: one waits under the front of the roof
  const a = -s.l / 2 + 0.5, b = s.l / 2 + (s.desk ? 0.7 : -0.5), n = Math.ceil((b - a) / 1.1);
  for (let i = 0; i <= n; i++) c(...shelterAt(s, a + ((b - a) * i) / n, s.kind === 'canopy' ? 0.2 : Math.max(s.w / 2 - 0.65, 0)), s.kind === 'canopy' ? 0.3 : 0.7);
}
for (const p of P.benches || []) { const rx = Math.cos(p.heading || 0), rz = Math.sin(p.heading || 0); for (const k of [-0.55, 0.55]) c(p.x + rx * k, p.z + rz * k, 0.4); }
const R = { bins: 0.28, bollards: 0.09, signals: 0.15, signs: 0.08, planters: 0.42, peds: 0.08, roadsigns: 0.08, stops: 0.17, postboxes: 0.28, recycling: 0.95, ticketm: 0.42, meters: 0.22, hydrants: 0.17, flags: 0.12 };
for (const [k, r] of Object.entries(R)) for (const p of P[k] || []) c(p.x, p.z, r);
for (const p of P.tables) c(p.x, p.z, p.umbrella ? 0.8 : 0.75);
for (const p of P.racks) { const rx = Math.cos(p.heading), rz = Math.sin(p.heading); for (const s of [-0.65, 0.65]) c(p.x + rx * s, p.z + rz * s, 0.6); }
for (const f of P.fountains) c(f.x, f.z, f.r);
for (const m of MOTOS) for (const k of [-0.55, 0.55]) c(m.x + Math.sin(m.heading) * k, m.z - Math.cos(m.heading) * k, 0.5);
for (const p of boats) { const [a, b, , , e, f] = pedaloRing(p), m = [(a[0] + f[0]) / 2, (a[1] + f[1]) / 2], n = [(b[0] + e[0]) / 2, (b[1] + e[1]) / 2]; for (const u of [0.2, 0.5, 0.85]) c(m[0] + (n[0] - m[0]) * u, m[1] + (n[1] - m[1]) * u, 0.95); }
for (const d of D.docks) for (const q of dockCircles(d, d.id === D.spawnId)) c(q.x, q.z, q.r);
// open stairwells, those in the platforms of the station too (metro.json `stairwells`, `platformStairs`): circles along the pit, past its balustrade
const M = JSON.parse(fs.readFileSync(new URL('metro/metro.json', root), 'utf8'));
for (const s of [...M.stairwells || [], ...M.platformStairs || []]) {
  const full = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), L = s.platform ? Math.min(full, s.cover) : full, r = s.w / 2 + 0.3;      // (the slab goes on over the covered end)
  for (let u = 0; u <= L + 1e-6; u += Math.max(0.5, L / Math.ceil(L / r))) {
    c(s.a[0] + (s.b[0] - s.a[0]) * u / full, s.a[1] + (s.b[1] - s.a[1]) * u / full, r);
  }
}
// metro lifts, Flon's edicule and the white totems (metro.json `entrances`)
for (const e of M.entrances) {
  const E = frameOf(e), [w, d] = e.kind === 'lift' ? e.size : e.kind === 'edicule' ? [e.W + 0.6, e.depth] : [0, 0];
  const n = w ? Math.ceil(w / 1.5) : 0, m = d ? Math.ceil(d / 1.5) : 0, back = e.kind === 'edicule' ? -d / 2 : 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = E.at(w * ((i + 0.5) / n - 0.5), back + d * ((j + 0.5) / m - 0.5)); c(q[0], q[1], 1.05); }
  if (e.solid) { // a house of its own (Jordils, CHUV): circles on its floor
    const [p, q, , o] = e.ring, L = Math.hypot(q[0] - p[0], q[1] - p[1]), K = Math.hypot(o[0] - p[0], o[1] - p[1]), i1 = Math.ceil(L / 1.5), j1 = Math.ceil(K / 1.5);
    for (let i = 0; i < i1; i++) for (let j = 0; j < j1; j++) { const a = (i + 0.5) / i1, b = (j + 0.5) / j1; c(p[0] + (q[0] - p[0]) * a + (o[0] - p[0]) * b, p[1] + (q[1] - p[1]) * a + (o[1] - p[1]) * b, 1.05); }
  }
  const t = e.kind === 'totem' ? e : e.totem ? totemOf(e) : null;
  if (t) c(t.x, t.z, 0.6);
}
process.stdout.write(JSON.stringify(out));

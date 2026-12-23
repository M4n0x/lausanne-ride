// Street-furniture + dock footprints for the people pipeline (waiting spots must not land in a bike rack, a bin, a
// shelter...). Reuses the props / docks parsers so the footprints match what is drawn and collided.
//   node pipeline/people/obstacles.mjs > data-raw/people/obstacles.json    → [[x, z, r], ...] (m)
import fs from 'node:fs';
import { parseProps, SHELTER } from '../../src/world/props/format.js';
import { frameOf, totemOf } from '../../src/world/metro/entrances.js';
import { dockCircles } from '../../src/world/docks/layout.js';
const root = new URL('../../public/data/', import.meta.url);
const P = parseProps(JSON.parse(fs.readFileSync(new URL('props/props.json', root), 'utf8')));
const D = JSON.parse(fs.readFileSync(new URL('docks/docks.json', root), 'utf8'));
const out = [];
const c = (x, z, r) => out.push([+x.toFixed(2), +z.toFixed(2), r]);
P.lamps.forEach((l, i) => c(l.x, l.z, P.lampStyle[i] === 3 ? 0.29 : 0.16));
for (const s of P.shelters) { // whole footprint: circles along the shelter's width
  const rx = Math.cos(s.heading), rz = Math.sin(s.heading);
  for (const k of [-1, -0.33, 0.33, 1]) c(s.x + rx * k * (SHELTER.width / 2 - 0.4), s.z + rz * k * (SHELTER.width / 2 - 0.4), 0.7);
}
for (const p of P.benches || []) { const rx = Math.cos(p.heading || 0), rz = Math.sin(p.heading || 0); for (const k of [-0.55, 0.55]) c(p.x + rx * k, p.z + rz * k, 0.4); }
const R = { bins: 0.28, bollards: 0.09, signals: 0.15, signs: 0.08, planters: 0.42, peds: 0.08, roadsigns: 0.08, stops: 0.17, postboxes: 0.28, recycling: 0.95, ticketm: 0.42, meters: 0.22, hydrants: 0.17, flags: 0.12 };
for (const [k, r] of Object.entries(R)) for (const p of P[k] || []) c(p.x, p.z, r);
for (const p of P.tables) c(p.x, p.z, p.umbrella ? 0.8 : 0.75);
for (const p of P.racks) { const rx = Math.cos(p.heading), rz = Math.sin(p.heading); for (const s of [-0.65, 0.65]) c(p.x + rx * s, p.z + rz * s, 0.6); }
for (const f of P.fountains) c(f.x, f.z, f.r);
for (const d of D.docks) for (const q of dockCircles(d, d.id === D.spawnId)) c(q.x, q.z, q.r);
// open metro stairwells (metro.json `stairwells`): circles along the pit, past its balustrade
const M = JSON.parse(fs.readFileSync(new URL('metro/metro.json', root), 'utf8'));
for (const s of M.stairwells || []) {
  const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), r = s.w / 2 + 0.3;
  for (let u = 0; u <= L + 1e-6; u += Math.max(0.5, L / Math.ceil(L / r))) {
    c(s.a[0] + (s.b[0] - s.a[0]) * u / L, s.a[1] + (s.b[1] - s.a[1]) * u / L, r);
  }
}
// metro lifts, Délices / Flon edicules and the white totems (metro.json `entrances`)
for (const e of M.entrances) {
  const E = frameOf(e), [w, d] = e.kind === 'lift' ? e.size : e.kind === 'edicule' ? [e.W + 0.6, e.depth] : [0, 0];
  const n = w ? Math.ceil(w / 1.5) : 0, m = d ? Math.ceil(d / 1.5) : 0, back = e.kind === 'edicule' ? -d / 2 : 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = E.at(w * ((i + 0.5) / n - 0.5), back + d * ((j + 0.5) / m - 0.5)); c(q[0], q[1], 1.05); }
  const t = e.kind === 'totem' ? e : e.totem ? totemOf(e) : null;
  if (t) c(t.x, t.z, 0.6);
}
process.stdout.write(JSON.stringify(out));

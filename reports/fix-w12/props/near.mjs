// node reports/fix-w12/props/near.mjs : props near each finding
import fs from 'node:fs';
import { parseProps } from '../../../src/world/props/format.js';
const d = parseProps(JSON.parse(fs.readFileSync('public/data/props/props.json')));
const near = (k, x, z, r) => console.log(k, d[k].filter((p) => Math.hypot(p.x - x, p.z - z) < r).map((p) => `(${p.x.toFixed(1)},${p.z.toFixed(1)} h${Math.round(p.heading * 57.3)}${p.name ? ' ' + p.name : ''})`).join(' '));
near('lanterns', -93.8, -563.7, 45);
near('shelters', 89.5, 487.4, 40); near('stops', 89.5, 487.4, 40);
near('stops', -225.4, -686.2, 40); near('shelters', -225.4, -686.2, 40);
near('tables', -282.4, -1079.8, 25); near('benches', -282.4, -1079.8, 25);
near('signals', -378.7, 272, 20); near('peds', -378.7, 272, 20);
near('peds', 124.9, 274.5, 25); near('signals', 124.9, 274.5, 25);
console.log('benches', d.benches.length, 'shelters', d.shelters.length, 'stops', d.stops.length, 'peds', d.peds.length, 'signals', d.signals.length, 'lanterns', d.lanterns.length, 'tables', d.tables.length);

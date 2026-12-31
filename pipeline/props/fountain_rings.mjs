// The outlines of the basins and pools of fountains.json on the map, [[[x, z] …] …] on stdout: no blade of grass grows in one (pipeline/grass/build_mask.py).
import fs from 'node:fs';
import { parkSolids } from '../../src/world/props/parks.js';

const { things } = JSON.parse(fs.readFileSync(new URL('fountains.json', import.meta.url), 'utf8'));
const round = ([x, z, r]) => Array.from({ length: 12 }, (_, i) => [x + r * Math.cos(i * Math.PI / 6), z + r * Math.sin(i * Math.PI / 6)]);
fs.writeFileSync(1, JSON.stringify(things.flatMap((o) => parkSolids({ ...o, kind: o.k, heading: (o.h * Math.PI) / 180, sx: 1, sy: 1, sz: 1 }).map(({ ring, circle }) => (ring ?? round(circle)).map((p) => p.map((v) => +v.toFixed(2)))))));

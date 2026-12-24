// Which street-name plate spots have a drawn wall behind the plate? stdin: [[x, z, nx, nz]], stdout: [bool]. Called by build.py:
// a footprint corner says nothing about the height there, and a plate hung on the roof edge of a low garage (w15 slopes-18).
import fs from 'node:fs';
import { Heightfield } from '../../src/core/heightfield.js';
import { wallProbe } from '../buildings/wall_probe.mjs';

const hf = await Heightfield.load(), front = await wallProbe();
const PLATE = [2.55, 3.1];         // m over the ground: under the plate and just over it (src/world/props/text.js)
const ok = ([x, z, nx, nz]) => PLATE.every((h) => {
  const d = front(x, hf.getHeight(x, z) + h, z, nx, nz);
  return d !== null && Math.abs(d) < 0.35;
});
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(ok)));

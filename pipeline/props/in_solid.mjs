// Which things nobody could see or reach: in something solid of the finished world (a landmark model has no outline in footprints.bin), or with a drawn wall between
// them and the way beside them? stdin [[x, z, nx, nz, d]] (n: from the thing towards that way, d: how far it is), stdout [bool]. Called by objects.py.
import fs from 'node:fs';
import { loadWorld } from '../../src/robot/load-world.js';
import { wallProbe } from '../buildings/wall_probe.mjs';

const { world, heightfield } = await loadWorld(), front = await wallProbe();
for (const id of ['props', 'park', 'fountain']) world.removeById(id);
fs.writeFileSync(1, JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(([x, z, nx, nz, d]) => {
  const y = heightfield.getHeight(x, z), wall = front(x, y + 1.5, z, nx, nz) ?? 0;
  return !!world.insideSolid(x, z, y + 0.3) || (wall > 0.1 && wall < d);
})));

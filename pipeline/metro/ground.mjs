// Heights of the ground as the game has it (cut along the walls, which the bare height grid is not): JSON [[x, z], ...] on stdin -> [y, ...]
import fs from 'node:fs';
import { Heightfield } from '../../src/core/heightfield.js';
const hf = await Heightfield.load();
process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(([x, z]) => +hf.getHeight(x, z).toFixed(3))));

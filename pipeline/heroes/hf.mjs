// Dev helper: node pipeline/heroes/hf.mjs x,z x,z ...  -> terrain heights (Node, height.bin)
import { Heightfield } from '../../src/core/heightfield.js';
const hf = await Heightfield.load();
for (const a of process.argv.slice(2)) { const [x, z] = a.split(',').map(Number); console.log(a, hf.getHeight(x, z).toFixed(2)); }

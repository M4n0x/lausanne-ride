// Dev helper: terrain height at points. node pipeline/hero-ouchy/ground.mjs x,z x,z ...
import { Heightfield } from '../../src/core/heightfield.js';
const hf = await Heightfield.load();
for (const a of process.argv.slice(2)) { const [x, z] = a.split(',').map(Number); console.log(a, hf.getHeight(x, z).toFixed(2)); }

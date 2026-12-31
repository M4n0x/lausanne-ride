// The blocks of the ring as they are shipped, one record per house: node pipeline/horizon/belt_blocks.mjs <out.json>  (for belt_houses.py)
// A house is five or more flat faces with corners of their own (buildings.py): four walls, then the roof, flat (1 face) or hipped (4).
import fs from 'node:fs';
import { decodeBlocks, houses } from './belt.mjs';
const { V, I } = await decodeBlocks();
fs.writeFileSync(process.argv[2], JSON.stringify(houses(V, I).map((h) => ({ flat: h.flat, xz: h.eaves }))));

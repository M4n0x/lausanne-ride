// The measured trees round the map, packed: node pipeline/horizon/belt_pack.mjs <trees.json of belt_trees.py>  -> pipeline/horizon/belt/trees.bin.gz
import fs from 'node:fs';
import zlib from 'node:zlib';
import { encodeBelt } from '../../src/world/horizon/belt-format.js';
const trees = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).map(([x, z, height, radius, type, flip, ...rgb]) => ({ x, z, height, radius, type, flip, rgb }));
const out = zlib.gzipSync(encodeBelt(trees), { level: 9 });
fs.writeFileSync(new URL('./belt/trees.bin.gz', import.meta.url), out);
console.log(`${trees.length} trees, ${out.length} bytes`);

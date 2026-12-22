// node reports/props/strip-log.mjs  — wall/fence segments split or dropped against the current height.bin
import fs from 'node:fs';
import { assets } from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseProps, groundStrip } from '../../src/world/props/format.js';
const hf = await Heightfield.load();
const d = parseProps(await assets.loadJSON('props/props.json'));
let split = 0; const dropped = [];
for (const [kind, list] of [['wall', d.walls], ['fence', d.fences]]) {
  for (const s of list) {
    const r = groundStrip(s.pts, (x, z) => hf.getHeight(x, z));
    split += r.split;
    dropped.push(...r.dropped.map((p) => `${kind} x=${p[0]} z=${p[1]} dy=${p[2]}`));
  }
}
fs.writeFileSync(new URL('strip-segments.log', import.meta.url), `split ${split}, dropped ${dropped.length}\n${dropped.join('\n')}\n`);
console.log('split', split, 'dropped', dropped.length);

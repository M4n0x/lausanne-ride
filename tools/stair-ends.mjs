#!/usr/bin/env node
// Stairs with a hole or a ledge right before their first or last step: the ground a rider finds 0.15 to 0.9 m before the end, over the width, against the height of the end.
//   node tools/stair-ends.mjs [least difference in m: 0.3]       (1 s)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../src/robot/load-world.js';

/** → [{ end: 'id:start' or 'id:end', x, z, n (of 36 samples), low, high }], the worst first. Ends that are shut, inside a hall or under another flight are left out. */
export function stairEnds({ world, heightfield }, least = 0.3) {
  const g = {}, bad = [];
  for (const f of heightfield.pits.flights) for (const e of [0, 1]) {
    if (f.shut & (e + 1) || f.hall & (e + 1) || f.sub === e) continue;
    const y = f.height(e ? f.L : 0);
    let low = 0, high = 0, n = 0;
    for (const d of [0.15, 0.4, 0.65, 0.9]) for (let k = -4; k <= 4; k++) {
      const p = f.at(e ? f.L + d : -d, (k / 4) * f.half * 0.95, {});
      if (Math.abs(p.x) > 1245 || Math.abs(p.z) > 1495) continue;
      const h = world.groundAt(p.x, p.z, y + 0.9, g).y - y;
      if (Math.abs(h) > least && Math.abs(h) >= 0.2 + 0.6 * d) { n++; low = Math.min(low, h); high = Math.max(high, h); }      // (a slope of 60 % is a path, no hole)
    }
    const p = f.at(e ? f.L : 0, 0, {});
    if (n > 2) bad.push({ end: `${f.id}:${e ? 'end' : 'start'}`, x: +p.x.toFixed(1), z: +p.z.toFixed(1), n, low: +low.toFixed(2), high: +high.toFixed(2) });
  }
  return bad.sort((a, b) => b.n * Math.max(-b.low, b.high) - a.n * Math.max(-a.low, a.high));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const l = stairEnds(await loadWorld(), +(process.argv[2] ?? 0.3));
  console.log(`${l.length} ends with a hole or a ledge`);
  for (const q of l) console.log(JSON.stringify(q));
}

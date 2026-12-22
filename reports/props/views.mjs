// node reports/props/views.mjs > reports/props/views.json  — close and 30 m views of the dressed squares
import { assets } from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseProps } from '../../src/world/props/format.js';
const hf = await Heightfield.load(), d = parseProps(await assets.loadJSON('props/props.json'));
const y = (x, z) => hf.getHeight(x, z);
const near = (a, x, z) => [...a].sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
const look = (name, it, dist, h, turn = 0.5, th = 1) => {
  const a = (it.heading || 0) + turn, x = it.x + Math.sin(a) * dist, z = it.z - Math.cos(a) * dist;
  return { name, cam: [x, y(x, z) + h, z, it.x, y(it.x, it.z) + th, it.z], wait: 2500 };
};
const spots = { palud: [-50, -842], stfrancois: [-50, -608], flon: [-300, -741], ouchy: [-480, 815] };
const out = [];
for (const [n, [x, z]] of Object.entries(spots)) {
  const t = near(d.tables, x, z);
  out.push(look(`${n}-close`, t, 6, 2, 0.6), look(`${n}-30m`, t, 26, 14, 0.3));
}
out.push(look('av-ouchy-signal', near(d.signals, -440, 470), 7, 2.2, 0.4, 2.4), look('av-ouchy-30m', near(d.shelters, -440, 500), 28, 12, 0.4),
  look('shelter', near(d.shelters, -450, 500), 7, 2, 0.6), look('justice', near(d.fountains, -49, -843), 8, 2.5, 2, 2.2),
  look('bench', near(d.benches, -395, 818), 3.5, 1.5, 0.6, 0.5), look('racks', near(d.racks, -300, -741), 5, 2, 0.5, 0.6),
  look('lantern', near(d.lanterns, -30, -860), 6, 2.5, 0.9, 3.4));
console.log(JSON.stringify(out));

import { assets } from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseProps } from '../../src/world/props/format.js';
const hf = await Heightfield.load(), d = parseProps(await assets.loadJSON('props/props.json'));
const y = (x, z) => hf.getHeight(x, z);
const near = (a, x, z) => [...a].sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
const look = (name, it, dist, h, turn = 0, th = 2) => {
  const a = (it.heading || 0) + turn, x = it.x + Math.sin(a) * dist, z = it.z - Math.cos(a) * dist;
  return { name, cam: [x, y(x, z) + h, z, it.x, y(it.x, it.z) + th, it.z], wait: 3000 };
};
console.log(JSON.stringify([
  look('stop', near(d.stops, -50, -600), 4, 2, 1.4, 2.2), look('stop-ouchy', near(d.stops, -480, 760), 9, 2.2, 1.2, 1.6),
  look('signal', near(d.signals, -60, -600), 9, 2.4, 0.3, 2.6), look('plate', near(d.plates, -50, -840), 3.2, 2.6, 0.1, 2.9),
  look('stop-face', near(d.stops, -480, 760), 2.6, 2.4, 1.5708, 2.6),
  look('roadsign', near(d.roadsigns.filter((s) => s.kind === 3), -200, -700), 4.5, 2, 0.15, 2.3),
  look('postbox', near(d.postboxes, -100, -600), 2.6, 1.5, 0.3, 0.8), look('hydrant', near(d.hydrants, -100, -700), 2, 1.1, 0.3, 0.4),
  look('recycling', near(d.recycling, -200, -700), 4, 1.8, 0.3, 0.8), look('ticket', near(d.ticketm, -50, -600), 2.8, 1.6, 0.3, 1),
  { name: 'flags', cam: [-622, y(-622, 780) + 2, 780, -575, y(-575, 808) + 5, 808], wait: 3000 },
]));

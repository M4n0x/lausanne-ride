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
const R = JSON.parse((await import('node:fs')).readFileSync(new URL('../realism/ref-views-fov.json', import.meta.url)));
const fixed = (R.views ?? R).filter((v) => /navigation-[23]/.test(v.name));
const meter = near(d.meters, -100, -600);
console.log(JSON.stringify([...fixed,
  look('stop-face', near(d.stops, -480, 760), 3.4, 2, 1.5708, 1.6), look('signal', near(d.signals, -60, -600), 5.5, 2.4, 0.3, 2.6),
  look('plate', near(d.plates, -50, -840), 4.5, 2.2, 0.35, 2.6), look('postbox', near(d.postboxes, -100, -600), 2.6, 1.5, 0.3, 0.9),
  look('hydrant', near(d.hydrants, -100, -700), 2, 1.1, 0.3, 0.4), look('recycling', near(d.recycling, -200, -700), 3.6, 1.8, 0.2, 0.8),
  look('ticket', near(d.ticketm, -50, -600), 2.8, 1.6, 0.5, 1), look('meter', meter, 2.6, 1.6, 0.3, 1.1),
]));

// The Fnac under the Terrasse Jean-Monnet (house 800, Rue de Genève 6; w19, report 62: "should be the fnac here"): its logo at the court below the square,
// at the street, on the corner and on the column; its doors, the stairs and the escalators free. Data: public/data (committed). Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { Kit } from '../src/world/hero-flon/kit.js';
import { MATS } from '../src/world/hero-flon/layout.js';
import { buildFnac, streetBays, fnacColliders } from '../src/world/hero-flon/fnac.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const d = json('../public/data/hero-flon/flon.json').fnac;
let world, hf, near, far, info;
before(async () => {
  ({ world, heightfield: hf } = await loadWorld());
  near = new Kit(MATS); far = new Kit(MATS); info = buildFnac(near, far, d, (x, z) => hf.getHeight(x, z));
});
const seg = (p, a, b) => { const u = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2))); return Math.hypot(a[0] + u[0] * t - p[0], a[1] + u[1] * t - p[1]); };
const off = (p, line) => Math.min(...line.slice(1).map((b, i) => seg(p, line[i], b)));

test('its logo hangs at the court, over the main entrance, on the corner of the square, on two banners and on every side of the column', () => {
  const at = (what) => info.logos.filter((l) => l.what === what), ground = (l) => hf.getHeight(l.at[0] + l.n[0], l.at[2] + l.n[1]);
  const [court] = at('court'), [entrance] = at('entrance'), [tip] = at('tip');
  assert.ok(off([court.at[0], court.at[2]], d.court.p) < 0.7 && court.h >= 1 && court.at[1] - ground(court) > 3 && court.at[1] < 493.5, JSON.stringify(court));
  assert.ok(off([entrance.at[0], entrance.at[2]], d.street.p) < 0.5 && entrance.h > 0.6 && entrance.at[1] - ground(entrance) > 2.6 && entrance.at[1] - ground(entrance) < 4.5, JSON.stringify(entrance));
  assert.ok(off([tip.at[0], tip.at[2]], d.tip.p) < 0.5 && Math.abs(tip.at[1] - 493.66) < 0.1, JSON.stringify(tip));
  assert.equal(at('banner').length, 4); assert.equal(at('totem').length, 3);
  for (const l of at('banner')) assert.ok(l.at[1] - hf.getHeight(l.at[0], l.at[2]) > 5, 'a banner hangs over the heads');
  for (const l of at('totem')) assert.ok(l.at[1] > 495 && l.at[1] + l.h * d.letters.width < d.totem.top, 'the word on the column over the railing of the pavement');
  // whole letters: f and n in one piece, a with its hole, c
  assert.deepEqual(d.letters.letters.map((l) => l.holes.length), [0, 1, 0]);
  assert.ok(info.logos.length === 10);
});

test('no other shop has its sign or its window in the front under the square, and no board stands for the logo', () => {
  const fronts = json('../public/data/signs/shopfronts.json').shopfronts.filter((s) => s.building === 800);
  for (const s of fronts) {
    assert.ok(!/fnac|devialet/i.test(s.name), `${s.name} drawn by the signs layer too`);
    assert.ok(off([(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2], d.court.p) > 1.5, `${s.name} in the front of the Fnac`);
  }
});

test('it stands on the outline of the house, every wall of it down to the ground', () => {
  const foot = new Map();
  for (const p of Object.values(far.parts)) for (let i = 0; i < p.pos.length; i += 3) { const k = `${Math.round(p.pos[i])},${Math.round(p.pos[i + 2])}`; foot.set(k, Math.min(foot.get(k) ?? 1e9, p.pos[i + 1])); }
  const lines = [streetBays(d), d.tip.p, d.slope.p, d.court.p, d.west.p];
  for (const line of lines) for (const p of line) {
    const y = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => foot.get(`${Math.round(p[0]) + a},${Math.round(p[1]) + b}`) ?? 1e9));
    assert.ok(y < hf.getHeight(...p) + 0.05, `in the air at ${p.map((v) => v.toFixed(1))}: ${y.toFixed(2)} over ${hf.getHeight(...p).toFixed(2)}`);
  }
});

test('nothing stands before its doors, in the passage to the lift, or between stairs, doors and escalators', () => {
  const free = (x, z, r, y) => { const c = world.collide(x, z, r, y); return !c.hit || Math.hypot(c.x - x, c.z - z) < 0.02; };
  const [a, b] = d.court.p, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]];
  for (const [u, w] of d.court.doors) for (const s of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const o of [0.7, 1.5, 2.5, 3.5]) {
    const p = [a[0] + t[0] * (u + s) + n[0] * o, a[1] + t[1] * (u + s) + n[1] * o]; assert.ok(free(...p, 0.4, 488.97), `court door blocked at ${p.map((v) => v.toFixed(1))}`);
  }
  const c = streetBays(d), i = d.street.entrance, m = [0, 1].map((k) => (c[i][k] + c[i + 1][k]) / 2), l = Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1]), q = [-(c[i + 1][1] - c[i][1]) / l, (c[i + 1][0] - c[i][0]) / l];
  for (const o of [0.7, 1.5, 2.5]) assert.ok(free(m[0] + q[0] * o, m[1] + q[1] * o, 0.4, hf.getHeight(m[0] + q[0] * o, m[1] + q[1] * o)), `street door blocked ${o} m before it`);
  // from the stairs of the Escalier de Bel-Air past the column to the doors, and on to the escalators, on the bicycle
  const P = [[-366.3, -872.8], [-364.6, -871.3], [-361.5, -869.5], [-358.5, -868.6], [-357, -871.6], [-355.2, -871.6]];
  const st = createBikeState({ x: P[0][0], z: P[0][1], heading: Math.atan2(P[1][0] - P[0][0], -(P[1][1] - P[0][1])) }, world);
  for (const to of P.slice(1)) { let k = 0; for (; k < 1200 && Math.hypot(to[0] - st.x, to[1] - st.z) > 0.7; k++) { const e = Math.atan2(to[0] - st.x, -(to[1] - st.z)) - st.heading, s = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(st, { throttle: st.speed < 1.6 ? 0.6 : 0, brake: st.speed > 2 ? 1 : 0, steer: Math.max(-1, Math.min(1, 2.5 * s)) }, STEP, world); } assert.ok(k < 1200, `stuck at ${st.x.toFixed(1)}, ${st.z.toFixed(1)} on the way to ${to}`); }
  // the column can be run into, and only the column
  const [T] = fnacColliders(d), g = [0, 1].map((k) => T.ring.reduce((s, p) => s + p[k], 0) / 3);
  assert.ok(world.insideSolid(...g, 489));
});

test('light enough: 30,000 triangles near, 5,000 far', () => assert.ok(near.triangles < 30000 && far.triangles < 5000, `${near.triangles} near, ${far.triangles} far`));

// Sports grounds (w20): measured colours, and nets, hoops, goals and ball fences where the laser and the photo have them. No raw data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { parkPoint } from '../src/world/props/parks.js';
import { SPORT } from '../src/world/props/sport.js';
import { buildModel } from '../src/world/props/geometry.js';
import { pitchTexels } from '../src/world/terrain/ground-shader.js';

const { pitches } = await assets.loadJSON('terrain/pitches.json'), by = new Map(pitches.map((p) => [p.id, p]));
const table = JSON.parse(fs.readFileSync(new URL('../pipeline/props/sport.json', import.meta.url)));
const data = parseProps(await assets.loadJSON(PROPS_FILE));
/** (u, v) of a point in the frame of a pitch: along its length, across it */
const inPitch = (p, x, z) => { const c = Math.cos(p.a), s = Math.sin(p.a), dx = x - p.c[0], dz = z - p.c[1]; return [dx * c + dz * s, dz * c - dx * s]; };
const kind = (o) => ({ kind: o.k, x: o.x, z: o.z, heading: (o.h * Math.PI) / 180, sx: 1, sy: 1, sz: o.s ? o.s[2] / SPORT[o.k].s[2] : 1 });

test('every pitch has the colour measured for it, a tennis court a second one for the ground outside its lines', () => {
  assert.ok(pitches.length >= 57 && pitches.every((p) => p.k?.length === 3), 'no pitch without a colour');
  const t = pitchTexels(pitches), at = (id, n) => { const i = pitches.findIndex((p) => p.id === id); return [...t.slice(i * 24 + n * 4, i * 24 + n * 4 + 3)]; };
  const [r, g, b] = at(272612192, 2);
  assert.ok(r > 2 * g && r > 2 * b, `red tartan, once drawn as asphalt: ${r} ${g} ${b}`);
  const [y, w, u] = at(46507435, 2);
  assert.ok(w > 0.7 * y && u < 0.7 * w, `a sand-yellow court, once red: ${y} ${w} ${u}`);
  const inside = at(88747585, 2), outside = at(88747585, 3);
  assert.ok(inside[0] > 1.5 * inside[1] && outside[1] > 1.5 * outside[0], `pink on turquoise: ${inside} | ${outside}`);
  assert.ok(pitches.filter((p) => p.m === 2 && p.o).length >= 12);
});

test('a net stands across the middle of its court', () => {
  const nets = table.things.filter((o) => o.k === 'tennisNet');
  assert.ok(nets.length >= 14);
  for (const o of nets) {
    const p = by.get(o.pitch), q = p.q ?? [0, 0, p.l, p.w], [u, v] = inPitch(p, o.x, o.z), [a, b] = [-1, 1].map((e) => inPitch(p, ...parkPoint(kind(o), e * 6.4, 0)));
    assert.ok(Math.hypot(u - q[0], v - q[1]) < 0.6, `net of ${o.pitch}: ${Math.hypot(u - q[0], v - q[1]).toFixed(2)} m beside the middle`);
    assert.ok(Math.abs(a[0] - b[0]) < 0.6 && Math.abs(a[1] - b[1]) > 12, `net of ${o.pitch} lies along its court`);
  }
});

test('hoops look onto their pitch, goals have their net behind them', () => {
  let n = 0;
  for (const o of table.things) {
    const p = by.get(o.pitch), it = SPORT[o.k] && kind(o), hoop = o.k.startsWith('hoop'), goal = o.k.startsWith('goal');
    if (!p || !(hoop || goal)) continue;
    const front = inPitch(p, ...parkPoint(it, 0, hoop ? -SPORT[o.k].s[2] + 0.4 : -0.5)), back = inPitch(p, ...parkPoint(it, 0, hoop ? 0 : 1));
    assert.ok(Math.abs(front[0]) < p.l + 1 && Math.abs(front[1]) < p.w + 1.5, `${o.k} at ${o.x},${o.z} hangs beside pitch ${o.pitch}`);
    // (towards the middle of the pitch, or towards the other goal where two small ones stand on a large field)
    const look = [front[0] - back[0], front[1] - back[1]], to = ([u, v]) => { const d = [u - back[0], v - back[1]]; return (d[0] * look[0] + d[1] * look[1]) / (Math.hypot(...d) * Math.hypot(...look) || 1); };
    const others = table.things.filter((q) => q !== o && q.pitch === o.pitch && q.k === o.k).map((q) => inPitch(p, q.x, q.z));
    if (Math.hypot(...back) > 4) assert.ok(to([0, 0]) > 0 || others.some((q) => to(q) > 0.9), `${o.k} at ${o.x},${o.z} looks away from pitch ${o.pitch}`);
    n++;
  }
  assert.ok(n > 45, `${n} hoops and goals`);
});

test('all of them stand in the game, exactly there', () => {
  const lost = table.things.filter((o) => SPORT[o.k] && !data.park.some((q) => q.kind === o.k && Math.hypot(q.x - o.x, q.z - o.z) < 0.02)).map((o) => `${o.k} ${o.x},${o.z}`);
  assert.deepEqual(lost, []);
});

test('the ball fences are there in their height', () => {
  const near = (x, z, f) => { for (let i = 0; i + 1 < f.pts.length; i++) { const [a, b, c, d] = [...f.pts[i], ...f.pts[i + 1]], t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); if (Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 0.3) return true; } return false; };
  const high = data.fences.filter((f) => f.chainlink);
  assert.ok(high.length > 30, `${high.length} mesh fences`);
  let m = 0, all = 0;
  for (const f of table.fences) for (let i = 0; i + 1 < f.p.length; i++) { const x = (f.p[i][0] + f.p[i + 1][0]) / 2, z = (f.p[i][1] + f.p[i + 1][1]) / 2; all++; if (high.some((h) => Math.abs(h.height - f.h) < 0.06 && near(x, z, h))) m++; }
  assert.ok(m >= 0.95 * all, `${m} of ${all} pieces`);
});

test('light models', () => {
  let sum = 0;
  for (const k of Object.keys(SPORT)) { const n = buildModel(k, true).attributes.position.count / 3; assert.ok(n < 700, `${k}: ${n} triangles`); sum += n; }
  assert.ok(sum < 5000, `${sum} triangles`);
});

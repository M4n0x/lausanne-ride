// The terrace on the avenue before the building west of the passenger building of the station (w30): level with the square, one row of parked cars wide. A wall of rough squared stones under a smooth dark
// parapet with an iron fence holds it over the pavement, which climbs beside it from 444.7 m to the square; past the turret a low edge goes on until the pavement has caught up.
// Heights: laser survey of 2025; stones, mouldings and iron: street photos of 2016 (looked at only); trees and cars: aerial photos of 2017 and 2020. s: along the front of the building from its western
// corner to the turret, e: out from its gutter to the avenue. Station axes: u to the east, v to the south.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Builder } from '../src/world/hero-gare/geom.js';
import { makeFrame } from '../src/world/hero-gare/layout.js';
import { parseProps } from '../src/world/props/format.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { parseParked } from '../src/world/traffic/format.js';
import { loadWorld } from '../src/robot/load-world.js';
import { flicker } from './flicker.js';
import { turned } from './turned.js';
import { look } from './rays.js';
import { rider } from './riding.js';

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)), D = JSON.parse(read('hero-gare/gare.json')), fr = makeFrame(D.frame);
const N = (s, e) => [-34.5 + 0.9478 * s - 0.3189 * e, 1.03 - 0.3189 * s - 0.9478 * e], IN = [0.3189, 0, 0.9478];                 // (IN: from the avenue towards the building)
const { world, heightfield } = await loadWorld(), ground = (s, e) => heightfield.getHeight(...fr.toWorld(...N(s, e)));
const lib = await import('../src/world/hero-gare/terrace.js').catch(() => null);
const model = (lod) => { const B = new Builder(); for (const t of lib?.terraceTasks(B, D, { ground: (u, v) => heightfield.getHeight(...fr.toWorld(u, v)) }, lod) ?? []) t(); return { B, L: Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, col: [...p.col.subarray(k[0], k[0] + 3)] }); })) }; };
const near = model('near'), far = model('far'), both = [['near', near], ['far', far]];
/** What somebody on the avenue sees of it at (s, height): { e, part, col } or null. */
const front = (m, s, y) => { const [u, v] = N(s, 8), h = look(m.L, [u, y, v], IN, 7.9); return h && { e: 8 - h.t, part: h.part, col: h.col }; };
const down = (m, s, e, y) => { const [u, v] = N(s, e), h = look(m.L, [u, y, v], [0, -1, 0], 8); return h ? y - h.t : NaN; }, tone = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** The sheets with bars: { s0, s1, y0, y1, e, n bars, share of a bar in the space from one to the next }. */
const sheets = (B) => {
  const p = B.parts.sign, L = []; if (!p) return L;
  for (let i = 0; i < p.n; i += 4) if (p.jt[i] > 1) {
    const V = [0, 1, 2, 3].map((k) => { const [u, y, v] = p.pos.subarray(3 * (i + k)); return { s: 0.9478 * (u + 34.5) - 0.3189 * (v - 1.03), e: -0.3189 * (u + 34.5) - 0.9478 * (v - 1.03), y, x: p.uv[2 * (i + k)] }; }), of = (k, f) => f(...V.map((q) => q[k]));
    L.push({ s0: of('s', Math.min), s1: of('s', Math.max), y0: of('y', Math.min), y1: of('y', Math.max), e: V[0].e, n: of('x', Math.max) - of('x', Math.min), share: p.jt[i] - 1, deep: [0, 1, 2, 3].map((k) => p.uv[2 * (i + k) + 1]) });
  }
  return L;
};
/** The pavement along the foot of the wall in the survey. */
const FOOT = [[0, 444.67], [2, 444.81], [4, 444.97], [6, 445.17], [8, 445.34], [10, 445.52], [12, 445.65], [14, 445.82], [16, 446.01], [18, 446.19], [20, 446.36], [22, 446.55], [24, 446.75], [26, 446.94], [28, 447.1]];
const POSTS = [23.1, 19.25, 15.45, 11.65, 7.8, 3.95];

test('the terrace lies level with the square, the pavement climbs beside it', () => {
  const bad = []; for (const s of [1.2, 3, 5.5, 8, 10.5, 13, 15.5, 18, 20.5, 23, 25, 27]) for (const e of [-0.3, 0.6, 1.4, 2.1]) if (!(s > 23 && e < 0)) { const y = ground(s, e); if (Math.abs(y - (s < 24 ? 447.4 : 447.44)) > 0.08) bad.push(`terrace s ${s}, e ${e}: ${y.toFixed(2)}`); }
  // (the pavements of the game lie on the ground of the carriageway beside them, a kerb lower than real ones)
  for (const [s, y] of FOOT) for (const e of [3.3, 4.2]) { const g = ground(s, e); if (g - y > 0.1 || g - y < -0.2) bad.push(`pavement s ${s}, e ${e}: ${g.toFixed(2)} for ${y}`); }
  assert.deepEqual(bad, []);
});

test('its wall: courses of rough stones, a roll, a slab that stands out, over it a smooth dark parapet up to half a metre over the terrace', () => {
  for (const [name, m] of both) for (let s = 1.35; s < 23; s += 1.7) {
    const g = ground(s, 3.3); for (const y of [446.9, 446.45, 446, 445.5, 445.1]) if (y > g + 0.15) { const h = front(m, s, y); assert.ok(h && h.part === 'stone' && h.e > 2.88 && h.e < 3.13, `${name}, rough stones at ${s.toFixed(1)}, ${y}: ${h?.e.toFixed(2)}`); }
    for (const [y, e, tol] of [[447.215, 3, 0.06], [447.45, 2.98, 0.04], [447.75, 2.72, 0.03]]) { const h = front(m, s, y); assert.ok(h && Math.abs(h.e - e) < tol, `${name} at ${s.toFixed(1)}, ${y}: ${h?.e.toFixed(2)} for ${e}`); }
    assert.ok(Math.abs(down(m, s, 2.62, 448.03) - 447.9) < 0.02 && Math.abs(down(m, s, 2.28, 448.03) - 447.9) < 0.02, `${name}: top at ${s.toFixed(1)}`); assert.ok(front(m, s, ground(s, 3.3) - 0.2), `${name}: it goes down into the pavement at ${s.toFixed(1)}`);
  }
  for (const [name, m] of both) { const mean = (y) => { let a = 0; for (let k = 0; k < 100; k++) a += tone(front(m, 1.2 + 0.217 * k, y).col) / 100; return a; }; assert.ok(mean(447.75) < 0.6 * mean(446.9), `${name}: the parapet is darker than the stones: ${mean(447.75).toFixed(3)}, ${mean(446.9).toFixed(3)}`); }
  const R = Array.from({ length: 160 }, (_, k) => front(near, 8 + 0.03 * k, 446.45).e), a = R.reduce((x, y) => x + y, 0) / 160, sd = Math.sqrt(R.reduce((x, y) => x + (y - a) ** 2, 0) / 160); assert.ok(sd > 0.012 && sd < 0.06, `relief ${sd.toFixed(3)}`);
  const joints = new Set(); for (let k = 0; k < 700; k++) { const h = front(near, 2 + 0.03 * k, 446.9); if (h.e < 2.95 && tone(h.col) < 0.13) joints.add(Math.round((2 + 0.03 * k) / 0.15)); } assert.ok(joints.size > 22 && joints.size < 70, `${joints.size} upright joints in 21 m of the top course`);
});

test('on the parapet an iron fence: posts of slim bars with scrolls every 3.85 m, between them square bars 20 cm apart, a rail at 449.69 m and one just over the stone; one sees through it', () => {
  for (const s of POSTS) { const h = [-0.09, 0, 0.09].map((d) => front(near, s + d, 449.86)).filter(Boolean); assert.ok(h.length > 0 && h.every((q) => q.part === 'metal'), `post at ${s}`); assert.ok(front(far, s, 449), `far: post at ${s}`); let y = 0; for (let d = -0.12; d <= 0.121; d += 0.01) for (const e of [2.35, 2.38, 2.41, 2.45, 2.49, 2.52, 2.55]) y = Math.max(y, down(near, s + d, e, 451) || 0); assert.ok(Math.abs(y - 450) < 0.05, `top of the post at ${s}: ${y.toFixed(2)}`); }
  for (const [name, m] of both) for (let s = 1.1; s < 23; s += 0.53) assert.ok(front(m, s, 449.69)?.part === 'metal', `${name}: rail at ${s.toFixed(1)}`);
  for (const s of [2, 5.8, 9.7, 13.6, 17.4, 21.2]) assert.equal(front(near, s, 449.86), null, `nothing over the rail at ${s}`);
  // the bars: one sheet from post to post on which the shader leaves nothing but bars (materials.js, barsShader): their number and breadth stand in its corners
  for (const [name, m] of both) {
    const L = sheets(m.B).sort((a, b) => a.s0 - b.s0); assert.equal(L.length, 6, `${name}: ${L.length} sheets of bars`);
    for (const [i, q] of L.entries()) {
      const pitch = (q.s1 - q.s0) / q.n; assert.ok(Math.abs(pitch - 0.2) < 0.012 && Math.abs(q.share * pitch - 0.02) < 1e-3 && Math.abs(q.n - Math.round(q.n)) < 1e-6 && q.deep.every((x) => Math.abs(x * pitch - 0.02) < 1e-3), `${name}, sheet ${i}: a bar ${(100 * q.share * pitch).toFixed(1)} cm broad, ${(100 * q.deep[0] * pitch).toFixed(1)} deep, every ${pitch.toFixed(3)} m`);
      assert.ok(Math.abs(q.y0 - 448.07) < 0.02 && Math.abs(q.y1 - 449.67) < 0.02 && Math.abs(q.e - 2.45) < 0.01, `${name}, sheet ${i}: ${q.y0.toFixed(2)} to ${q.y1.toFixed(2)}, e ${q.e.toFixed(2)}`);
      if (i) { const p = [...POSTS].reverse()[i - 1]; assert.ok(q.s0 - p > 0.1 && q.s0 - p < 0.35 && L[i - 1].s1 < p - 0.1 && L[i - 1].s1 > p - 0.35, `${name}: sheets beside the post at ${p}: ${L[i - 1].s1.toFixed(2)}, ${q.s0.toFixed(2)}`); }
    }
  }
});

test('past the wall a low edge in two steps goes on beside the turret and runs out into the pavement', () => {
  for (const [name, m] of both) { for (const s of [23.7, 25, 26.5]) { assert.ok(Math.abs(down(m, s, 2.75, 448) - 447.2) < 0.03 && Math.abs(down(m, s, 2.4, 448) - 447.41) < 0.02, `${name}: steps at ${s}: ${down(m, s, 2.75, 448).toFixed(2)}, ${down(m, s, 2.4, 448).toFixed(2)}`); assert.equal(front(m, s, 447.6), null); } assert.ok(!(down(m, 30.5, 2.75, 448) > ground(30.5, 2.75) + 0.02), `${name}: gone at 30.5`); }
});

test('one rides from the square onto the terrace, not through its wall, not up from the pavement', () => {
  const ride = rider(world, fr), at = (s, e, y) => [...fr.toWorld(...N(s, e)), y ?? ground(s, e)], bad = [];
  for (const K of [[[33, 2.6], [29, 1.4], [25, 1], [22.4, 0.9]], [[22.4, 0.9], [25, 1], [29, 1.4], [33, 2.6]]]) { const r = ride(K.map(([s, e]) => at(s, e))); if (!r.ok) bad.push(r.why); }
  const [ax, az] = fr.toWorld(0, 0), [bx, bz] = fr.toWorld(IN[0], IN[2]), dx = bx - ax, dz = bz - az;
  for (let s = 0.9; s < 27; s += 0.8) { const [x, z] = fr.toWorld(...N(s, 4.6)), r = world.raycast(x, z, dx, dz, 6, ground(s, 4.6)); if (!r || Math.abs(4.6 - r.dist - 2.98) > 0.12) bad.push(`from the pavement at ${s.toFixed(1)}: ${r ? (4.6 - r.dist).toFixed(2) : 'nothing'} (${r?.id})`); }
  for (let s = 1.2; s < 23; s += 0.8) { const [x, z] = fr.toWorld(...N(s, 1.95)); if (!world.collide(x, z, 0.3, 447.4, {}).hit) bad.push(`through the parapet at ${s.toFixed(1)}`); }
  assert.deepEqual(bad, []);
});

test('two street trees stand between the kerb and the way one walks along the wall; cars are parked behind the parapet', () => {
  const at = ({ x, z }) => { const [u, v] = fr.toLocal(x, z); return [0.9478 * (u + 34.5) - 0.3189 * (v - 1.03), -0.3189 * (u + 34.5) - 0.9478 * (v - 1.03)]; };
  let b = read(TREES_FILE); if (b[0] === 0x1f) b = gunzipSync(b); const trees = parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).map((t) => [...at(t), t.height]).filter(([s, e]) => s > -16 && s < 30 && e > 2.9 && e < 7);
  assert.equal(trees.length, 2, `${trees.length} trees`); for (const [s, e] of [[-5.7, 5.6], [6, 5.56]]) assert.ok(trees.some((t) => Math.hypot(t[0] - s, t[1] - e) < 0.4 && t[2] > 6.5 && t[2] < 10.5), `no tree at s ${s}: ${trees.map((t) => t.map((x) => x.toFixed(1)))}`);
  const cars = parseParked(JSON.parse(read('traffic/parked.json'))).map((c) => [...at(c), c.heading]).filter(([s, e]) => s > -1 && s < 29 && e > -1.3 && e < 3); assert.ok(cars.length >= 2 && cars.length <= 3, `${cars.length} cars on the terrace`);
  for (const [s, e, h] of cars) assert.ok(e > -0.2 && e < 1.1 && s > 2 && s < 20 && Math.abs(Math.sin(h - (83.9 * Math.PI) / 180)) < 0.1, `a car at s ${s.toFixed(1)}, e ${e.toFixed(1)}, ${((h * 180) / Math.PI).toFixed(0)} degrees`);
});

test('nothing else is drawn there: no wall of the map, no railing of the rule', () => {
  const inside = (x, z) => { const [u, v] = fr.toLocal(x, z), s = 0.9478 * (u + 34.5) - 0.3189 * (v - 1.03), e = -0.3189 * (u + 34.5) - 0.9478 * (v - 1.03); return s > 1 && s < 27 && e > 0 && e < 3.6; }, bad = [];
  for (const w of parseWalls(JSON.parse(gunzipSync(read('walls/walls.json.gz'))))) if (!w.hero && w.pts.some((p) => inside(p.x, p.z))) bad.push(`wall ${w.id}`);
  const P = parseProps(JSON.parse(read('props/props.json'))); for (const [kind, L] of [['fence', P.fences], ['wall', P.walls]]) for (const e of L) for (let i = 0; i + 1 < e.pts.length; i++) { const [p, q] = [e.pts[i], e.pts[i + 1]]; for (const k of [0.1, 0.5, 0.9]) if (inside(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)) { bad.push(`${kind} at ${p.map((x) => x.toFixed(1))}`); break; } }
  assert.deepEqual(bad, []);
});

test('every face looks the way its corners run; none lies in another; few triangles', () => {
  for (const [name, m] of both) { assert.ok(m.L.length > 0, `${name}: nothing drawn`); for (const [k, p] of Object.entries(m.B.parts)) if (p.ni) assert.match(turned({ position: p.pos.subarray(0, 3 * p.n), normal: p.nrm.subarray(0, 3 * p.n), index: p.idx.subarray(0, p.ni) }, 3), /^0 of/, `${name} ${k}`); assert.deepEqual(flicker(m.B.parts, { ground: 441 }).slice(0, 6).map((f) => `${name} ${f.area.toFixed(2)} m2 ${f.parts.join('/')} at ${f.at.map((x) => x.toFixed(2)).join(' ')}`), []); }
  assert.ok(near.B.triangles > 2000 && near.B.triangles < 9000, `near ${near.B.triangles}`); assert.ok(far.B.triangles > 40 && far.B.triangles < 300, `far ${far.B.triangles}`);
});

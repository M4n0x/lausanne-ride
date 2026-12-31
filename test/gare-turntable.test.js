// The old railway turntable on the museums' square west of the station (w30), as it lay open in the spring of 2020: a bridge of two plate girders over a round pit 23 m across, behind a ring of flat iron
// bars, both its ends closed by chains. (The survey of the houses has a hall of the building years over it.) Where it lies and how wide it is: aerial photo of 2020; its parts: two free photos of
// December 2019, looked at only, whose cameras agree on the bridge within 5 cm, and one of 2020. s: metres along the bridge from its pivot to its eastern end, d: to the right of it, the south; heights
// over the asphalt and the head of the rails, 447.2 m above sea level.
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

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)), D = JSON.parse(read('hero-gare/gare.json')), fr = makeFrame(D.frame), Y = 447.2, RAD = Math.PI / 180;
const at = (s, d) => [-71.48 + 0.9383 * s + 0.3458 * d, -20.82 - 0.3458 * s + 0.9383 * d], to = (s, d) => { const [a, b] = [at(0, 0), at(s, d)]; return [b[0] - a[0], b[1] - a[1]]; };
const world2 = (s, d) => fr.toWorld(...at(s, d)), back = (x, z) => { const [u, v] = fr.toLocal(x, z), a = u + 71.48, b = v + 20.82; return [0.9383 * a - 0.3458 * b, 0.3458 * a + 0.9383 * b]; };
const { world, heightfield } = await loadWorld(), ground = (s, d) => heightfield.getHeight(...world2(s, d)) - Y;
const lib = await import('../src/world/hero-gare/turntable.js').catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return null; });
const model = (lod) => { const B = new Builder(); for (const t of lib?.turntableTasks(B, D, { ground: (u, v) => heightfield.getHeight(...fr.toWorld(u, v)) }, lod) ?? []) t(); return { B, L: Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const k = [0, 1, 2].map((q) => 3 * p.idx[3 * i + q]); return Object.assign(k.flatMap((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), { part, jt: p.jt[k[0] / 3], col: [...p.col.subarray(k[0], k[0] + 3)] }); })) }; };
const near = model('near'), far = model('far'), both = [['near', near], ['far', far]];
/** From (s, d) at height y along (ds, dd): { t: how far, y, part, col } or null; bars drawn by the shader do not count. */
const ray = (m, s, d, y, ds, dd, reach = 30) => { m.solid ??= m.L.filter((t) => !(t.part === 'sign' && t.jt > 1)); const [u, v] = at(s, d), [a, b] = to(ds, dd); return look(m.solid, [u, Y + y, v], [a, 0, b], reach); };
const down = (m, s, d, y = 3) => { m.solid ??= m.L.filter((t) => !(t.part === 'sign' && t.jt > 1)); const [u, v] = at(s, d), h = look(m.solid, [u, Y + y, v], [0, -1, 0], 8); return h ? y - h.t : NaN; };
const ring = (r, n = 24, from = 0) => Array.from({ length: n }, (_, k) => { const a = from + (2 * Math.PI * k) / n; return [r * Math.cos(a), r * Math.sin(a)]; });
/** Lower edge of the girders: straight towards both ends, curved in the middle. */
const EDGE = [[-8.45, -1.09], [-7.38, -1.3], [-6.29, -1.45], [-5.27, -1.57], [-4.06, -1.73], [-2.99, -1.89], [-1.74, -2.08], [-0.57, -2.13], [0.62, -2.12], [1.62, -2.07], [2.54, -1.99], [4.27, -1.7], [5.24, -1.56], [6.76, -1.35], [8.2, -1.13]];
/** Posts of the southern handrail; those of the northern one stand as if the bridge were turned round by half a circle. */
const POSTS = [-5.84, -4.36, -2.88, -1.39, -0.04, 1.44, 2.93, 4.41, 5.89, 7.38, 8.86];

test('the pit is round and 23 m across; its floor falls to the pivot, round it the asphalt lies level', () => {
  const bad = [], FLOOR = [[10, -1.4], [8, -1.7], [6, -2], [4, -2.3], [2, -2.5]];
  for (const [r, y] of FLOOR) for (const [s, d] of ring(r)) { const g = ground(s, d); if (Math.abs(g - y) > 0.08) bad.push(`floor r ${r} at ${s.toFixed(1)}, ${d.toFixed(1)}: ${g.toFixed(2)} for ${y}`); }
  for (const r of [11.6, 12.3, 13.3]) for (const [s, d] of ring(r, 48)) { const g = ground(s, d); if (Math.abs(g) > 0.16) bad.push(`asphalt r ${r} at ${s.toFixed(1)}, ${d.toFixed(1)}: ${g.toFixed(2)}`); }
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} places`);
  for (const [name, m] of both) for (const [s, d] of ring(1, 20, 0.6)) if (Math.abs(d) > 0.3) {
    for (const [r, y, tol] of [[8, -1.7, 0.05], [6.8, -1.88, 0.05], [10.7, -0.98, 0.02], [10.45, -1.14, 0.1]]) { const h = down(m, s * r, d * r, -0.36); if (Math.abs(d * r) > 3.4) assert.ok(Math.abs(h - y) < tol, `${name}: r ${r} at ${(s * r).toFixed(1)}, ${(d * r).toFixed(1)}: ${h.toFixed(2)} for ${y}`); }
    const w = ray(m, 9 * s, 9 * d, -0.7, s, d); assert.ok(w?.part === 'stone' && Math.abs(9 + w.t - 11.15) < 0.05, `${name}: wall of the pit at r ${(9 + (w?.t ?? NaN)).toFixed(2)}`);
  }
});

test('the bridge: two girders, deepest over the pivot, on them the rails, a plate between them and a walkway of gratings on both sides', () => {
  for (const [name, m] of both) for (const side of [1, -1]) {
    for (const [s, y] of EDGE) {
      const h = ray(m, s, 5 * side, y + 0.05, 0, -side); assert.ok(h?.part === 'metal' && h.t > 3.8 && h.t < 4.05, `${name}: girder at ${s}, ${(y + 0.05).toFixed(2)}: ${h ? (5 - h.t).toFixed(2) : 'nothing'}`);
      if (y > -2.05) { const u = ray(m, s, 3 * side, y - 0.09, 0, -side); assert.ok(!u || u.t > 5.5, `${name}: nothing under the girder at ${s}, ${(y - 0.09).toFixed(2)}: ${u && (3 - u.t).toFixed(2)}`); }
    }
    for (let s = -11.2; s < 11.2; s += 1.63) {
      assert.ok(Math.abs(down(m, s, 0.7525 * side, 0.5)) < 0.012, `${name}: rail at ${s.toFixed(1)}: ${down(m, s, 0.7525 * side, 0.5).toFixed(3)}`);
      if (Math.abs(s) > 0.8) { const y = down(m, s, 0.35 * side, 0.03); assert.ok(Math.abs(y + 0.1) < 0.02, `${name}: plate at ${s.toFixed(1)}: ${y.toFixed(2)}`); }
      const w = down(m, s, 1.35 * side, 0); assert.ok(Math.abs(w + 0.2) < 0.02, `${name}: walkway at ${s.toFixed(1)}: ${w.toFixed(2)}`);
    }
  }
});

test('handrails: a flat rail 81 cm over the asphalt on slim posts 1.5 m apart, the field over the pivot shorter', () => {
  for (const side of [1, -1]) for (const s of POSTS) { const p = ray(near, s * side, 4 * side, 0.55, 0, -side, 2.6); assert.ok(p?.part === 'metal' && Math.abs(4 - p.t - 2.12) < 0.06, `post at ${(s * side).toFixed(2)}`); assert.ok(ray(far, s * side, 4 * side, 0.55, 0, -side, 2.6), `far: post at ${(s * side).toFixed(2)}`); }
  for (const [name, m] of both) for (const side of [1, -1]) for (let k = 0; k + 1 < POSTS.length; k++) {
    const s = side * (POSTS[k] + 0.62), y = down(m, s, 2.12 * side, 1.3); assert.ok(Math.abs(y - 0.81) < 0.02, `${name}: rail at ${s.toFixed(1)}: ${y.toFixed(2)}`); assert.equal(ray(m, s, 4 * side, 0.55, 0, -side, 2.6), null, `${name}: one sees through at ${s.toFixed(1)}`);
  }
});

test('a ring of flat bars stands on the edge, 13 cm from one to the next, twice as deep as broad: from the side it looks closed; where the bridge ends it is open, there two chains hang', () => {
  for (const [name, m] of both) {
    const p = m.B.parts.sign, halves = [0, 0]; assert.ok(p, `${name}: no bars`); let n = 0;
    for (let i = 0; i < p.n; i += 4) if (p.jt[i] > 1) {
      const V = [0, 1, 2, 3].map((k) => { const [u, y, v] = p.pos.subarray(3 * (i + k)), a = u + 71.48, b = v + 20.82; return { s: 0.9383 * a - 0.3458 * b, d: 0.3458 * a + 0.9383 * b, y: y - Y, x: p.uv[2 * (i + k)], deep: p.uv[2 * (i + k) + 1] }; }), of = (k, f) => f(...V.map((q) => q[k]));
      const s = (of('s', Math.min) + of('s', Math.max)) / 2, d = (of('d', Math.min) + of('d', Math.max)) / 2, count = of('x', Math.max) - of('x', Math.min), wide = Math.hypot(of('s', Math.max) - of('s', Math.min), of('d', Math.max) - of('d', Math.min)) / count; n++;
      assert.ok(Math.abs(Math.hypot(s, d) - 11.42) < 0.08 && Math.abs(of('y', Math.min) + 0.36) < 0.02 && Math.abs(of('y', Math.max) - 1.04) < 0.02, `${name}: sheet at ${s.toFixed(1)}, ${d.toFixed(1)}, ${of('y', Math.min).toFixed(2)} to ${of('y', Math.max).toFixed(2)}`);
      assert.ok(Math.abs(wide - 0.1325) < 0.002 && Math.abs((p.jt[i] - 1) * wide - 0.02) < 1e-3 && V.every((q) => Math.abs(q.deep * wide - 0.04) < 2e-3), `${name}: a bar ${(100 * (p.jt[i] - 1) * wide).toFixed(1)} x ${(100 * V[0].deep * wide).toFixed(1)} cm every ${(100 * wide).toFixed(1)} cm`); halves[d > 0 ? 0 : 1] += count;
    }
    for (const h of halves) assert.ok(Math.abs(h - 231.5) < 1.6, `${name}: ${halves} bars on both sides`); assert.ok(n < 130, `${name}: ${n} sheets`);
    for (let a = 0; a < 360; a += 3.7) { const q = [a * RAD].map((x) => [11.42 * Math.cos(x), 11.42 * Math.sin(x)])[0], y = down(m, ...q, 1.4), open = a < 11.2 || a > 345.9 || (a > 165.9 && a < 191.2); if ((a > 12 && a < 165) || (a > 192 && a < 345)) assert.ok(Math.abs(y - 1.05) < 0.012, `${name}: top rail at ${a.toFixed(0)} degrees: ${y.toFixed(2)}`); else if (open) assert.ok(!(y > 1), `${name}: open at ${a.toFixed(0)} degrees: ${y.toFixed(2)}`); }
  }
  for (const e of [1, -1]) { const hit = []; for (let y = 0.1; y < 1.05; y += 0.004) if (ray(near, 13 * e, 0.42 * e, y, -e, 0, 2.2)) hit.push(y); let n = hit.length ? 1 : 0; for (let k = 1; k < hit.length; k++) if (hit[k] - hit[k - 1] > 0.05) n++; assert.equal(n, 2, `${e > 0 ? 'east' : 'west'}: ${n} chains, at ${hit.map((y) => y.toFixed(2)).slice(0, 5)}`); }
});

test('at each end a signal, the motor in its box, a hand wheel; at the western one the cabin of the man who turned it', () => {
  for (const [name, m] of both) for (const e of [-1, 1]) {
    const h = ray(m, 14 * e, 2.2 * e, 2.4, -e, 0, 6); assert.ok(h && Math.abs(14 - h.t - 10.65) < 0.35, `${name}: head of the signal at the ${e > 0 ? 'eastern' : 'western'} end`); assert.ok(!(ray(m, 14 * e, 2.2 * e, 2.95, -e, 0, 6)), `${name}: nothing over it`); assert.ok(ray(m, 14 * e, 2.2 * e, 1.5, -e, 0, 6), `${name}: its post`);
    const y = down(m, 9.95 * e, 1.96 * e, 1.4); assert.ok(Math.abs(y - 0.49) < 0.03, `${name}: lid of the box: ${y.toFixed(2)}`);
  }
  for (const e of [-1, 1]) { const w = (s, y) => ray(near, 11.1 * e + s, 0.6 * -e, y, 0, -e, 2.2); assert.ok(w(0, 0.8) && w(0, 1.25) && w(0, 0.35) && w(0.44, 0.8), `hand wheel at the ${e > 0 ? 'eastern' : 'western'} end`); let open = 0; for (let k = 0; k < 24; k++) if (!w(0.28 * Math.cos((k * Math.PI) / 12), 0.8 + 0.28 * Math.sin((k * Math.PI) / 12))) open++; assert.ok(open > 11 && open < 24, `one looks through between its spokes: ${open} of 24`); }
  for (const [name, m] of both) {
    for (const [d, y] of [[1.8, 1.88], [2.7, 1.81], [3.4, 1.74]]) assert.ok(Math.abs(down(m, -9.3, d, 2.6) - y) < 0.06, `${name}: roof of the cabin at ${d}: ${down(m, -9.3, d, 2.6).toFixed(2)} for ${y}`);
    const g = ray(m, -14, 2.7, 1.25, 1, 0, 6), s = ray(m, -14, 2.7, 0.45, 1, 0, 6); assert.ok(g?.part === 'glazing' && Math.abs(-14 + g.t + 10.33) < 0.08, `${name}: panes of its western side`); assert.ok(s?.part === 'metal' && Math.abs(-14 + s.t + 10.33) < 0.08, `${name}: sheet under them`);
    assert.ok(!(ray(m, 14, -2.7, 1.25, -1, 0, 6)), `${name}: no cabin at the other end`);
  }
});

test('beside it stand a dark box with flat panels, a small modern pavilion, where the houses layer had a wooden hut, and a pale electric cabinet', () => {
  const C = [[-549.07, -372.95], [-551.7, -367.44], [-545.86, -364.87], [-543.54, -370.38]].map((p) => fr.toLocal(...p)), c = [0, 1].map((k) => C.reduce((a, p) => a + p[k] / 4, 0)), tone = (q) => 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2];
  assert.ok(D.ids.includes(2839) && D.ids.includes(2838), 'the hut and the hall of the building years are taken away');
  for (const [name, m] of both) {
    const h = look(m.L, [c[0], 456, c[1]], [0, -1, 0], 12); assert.ok(h && Math.abs(456 - h.t - 451.2) < 0.3, `${name}: roof at ${(456 - (h?.t ?? NaN)).toFixed(2)}`);
    C.forEach((p, k) => { const q = C[(k + 1) % 4], a = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(a[0] - c[0], a[1] - c[1]), o = [(a[0] - c[0]) / l, (a[1] - c[1]) / l], w = look(m.L, [a[0] + 3 * o[0] + 0.35 * o[1], 449, a[1] + 3 * o[1] - 0.35 * o[0]], [-o[0], 0, -o[1]], 4); assert.ok(w && Math.abs(w.t - 3) < 0.12 && tone(w.col) < 0.05, `${name}: side ${k}: ${w?.t.toFixed(2)}, ${w && tone(w.col).toFixed(3)}`); });
  }
  { const q = fr.toLocal(-527.35, -375.05), z = [447.4, 449].map((y) => look(near.L, [q[0], 453, q[1]], [0, -1, 0], 8)); assert.ok(z[0] && Math.abs(453 - z[0].t - 449.4) < 0.08 && tone(z[0].col) > 0.4, `the cabinet's roof: ${z[0] && (453 - z[0].t).toFixed(2)}`); assert.ok(world.raycast(-520, -371, -7.35, -4.05, 9, 447.2)?.dist < 8, 'one rides into the cabinet'); }
  const [x, z] = fr.toWorld(...c); for (let a = 0; a < 360; a += 30) { const d = [Math.cos(a * RAD), Math.sin(a * RAD)], r = world.raycast(x + 7 * d[0], z + 7 * d[1], -d[0], -d[1], 7, 447.2); assert.ok(r && r.dist < 4.4, `one rides into it from ${a} degrees`); }
});

test('one rides round the pit, not into it and not onto the bridge', () => {
  const bad = [];
  for (let a = 0; a < 360; a += 2.5) { const [c, s] = [Math.cos(a * RAD), Math.sin(a * RAD)], [x, z] = world2(12.1 * c, 12.1 * s), [x1, z1] = world2(11.1 * c, 11.1 * s), r = world.raycast(x, z, x1 - x, z1 - z, 6, Y); if (!r || r.dist > 0.8 || r.dist < 0.5) bad.push(`at ${a} degrees: ${r ? `${r.dist.toFixed(2)} m (${r.id})` : 'nothing in the way'}`); }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} of 144`);
  const ride = rider(world, fr), arc = (from, to, r) => Array.from({ length: 1 + Math.round(Math.abs(to - from) / 12) }, (_, k, A) => { const a = (from + ((to - from) * k) / Math.round(Math.abs(to - from) / 12)) * RAD, s = r * Math.cos(a), d = r * Math.sin(a); return [...world2(s, d), Y + ground(s, d)]; });
  for (const [from, to] of [[178, 350], [350, 178]]) { const r = ride(arc(from, to, 13.1)); assert.ok(r.ok, `round the north from ${from} to ${to}: ${r.why}`); }
});

test('nothing else stands in it: no wall or railing of a rule, no tree, no car', () => {
  const inside = (x, z) => Math.hypot(...back(x, z)) < 12.2, bad = [];
  for (const w of parseWalls(JSON.parse(gunzipSync(read('walls/walls.json.gz'))))) if (!w.hero && w.pts.some((p) => inside(p.x, p.z))) bad.push(`wall ${w.id}`);
  const P = parseProps(JSON.parse(read('props/props.json'))); for (const [kind, L] of [['fence', P.fences], ['wall', P.walls]]) for (const e of L) for (let i = 0; i + 1 < e.pts.length; i++) { const [p, q] = [e.pts[i], e.pts[i + 1]]; for (const k of [0.1, 0.5, 0.9]) if (inside(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)) { bad.push(`${kind} at ${p.map((x) => x.toFixed(1))}`); break; } }
  for (const [kind, L] of Object.entries(P)) if (Array.isArray(L)) for (const it of L) if (Number.isFinite(it?.x) && Number.isFinite(it.z) && inside(it.x, it.z)) bad.push(`${kind} at ${it.x}, ${it.z}`);
  let b = read(TREES_FILE); if (b[0] === 0x1f) b = gunzipSync(b); for (const t of parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))) if (inside(t.x, t.z)) bad.push(`tree at ${t.x}, ${t.z}`);
  for (const c of parseParked(JSON.parse(read('traffic/parked.json')))) if (inside(c.x, c.z)) bad.push(`car at ${c.x}, ${c.z}`);
  assert.deepEqual(bad, []);
});

test('every face looks the way its corners run; none lies in another; few triangles', () => {
  for (const [name, m] of both) { assert.ok(m.L.length > 0, `${name}: nothing drawn`); for (const [k, p] of Object.entries(m.B.parts)) if (p.ni) assert.match(turned({ position: p.pos.subarray(0, 3 * p.n), normal: p.nrm.subarray(0, 3 * p.n), index: p.idx.subarray(0, p.ni) }, 3), /^0 of/, `${name} ${k}`); assert.deepEqual(flicker(m.B.parts, { ground: 444 }).slice(0, 8).map((f) => `${name} ${f.area.toFixed(2)} m2 ${f.parts.join('/')} at ${back(...fr.toWorld(f.at[0], f.at[2])).map((x) => x.toFixed(2)).join(' ')} ${(f.at[1] - Y).toFixed(2)}`), []); }
  assert.ok(near.B.triangles > 5000 && near.B.triangles < 20000, `near ${near.B.triangles}`); assert.ok(far.B.triangles > 300 && far.B.triangles < 2600, `far ${far.B.triangles}`);
});

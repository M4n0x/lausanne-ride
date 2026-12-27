// Tunnels with a round vault behind fronts of stone (w20): the Tunnel de la Barre as the laser and photographs have it, the Avenue William-Fraisse (report 137
// "not accurate", then "the sidewalk is inside the main tunnel, connected to the road": one arch over the street and both its pavements). The fronts of src/world/roads/arched.js and the mouths of pipeline/walls/vaults.py are the same things, one drawn, one cut and solid.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseWalls, vaulted } from '../src/world/walls/format.js';
import { FRONTS, CANOPIES, UNDER, at, before, circle, drawArched, underStreet } from '../src/world/roads/arched.js';
import { buildRoads } from '../src/world/roads/build.js';
import * as assets from '../src/core/assets.js';

const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))));
const wires = JSON.parse(fs.readFileSync(new URL('../public/data/traffic/wires.json', import.meta.url), 'utf8'));
const { world, roads, heightfield } = await loadWorld();
const F = (id) => FRONTS.find((q) => q.id === id), local = (f, x, z) => { const dx = x - f.o[0], dz = z - f.o[1]; return [dx * f.r[0] + dz * f.r[1], dx * f.n[0] + dz * f.n[1]]; };
const mouth = (f) => walls.filter((w) => w.kind === 'portal' && w.id === f.way).find((w) => Math.hypot((w.pts[0].x + w.pts.at(-1).x) / 2 - f.o[0], (w.pts[0].z + w.pts.at(-1).z) / 2 - f.o[1]) < 3);

test('each front stands where the data cut the hill open: same line, same street, same vault', () => {
  for (const f of FRONTS) {
    const w = mouth(f);
    assert.ok(w?.face && w.thru, `${f.id}: a mouth whose front is drawn elsewhere`);
    for (const p of w.pts) assert.ok(Math.abs(local(f, p.x, p.z)[1]) < 0.06, `${f.id}: its line ${local(f, p.x, p.z)[1].toFixed(2)} m off`);
    assert.ok(Math.abs(local(f, (w.pts[0].x + w.pts.at(-1).x) / 2, (w.pts[0].z + w.pts.at(-1).z) / 2)[0]) < 0.06, `${f.id}: its middle`);
    assert.ok(Math.abs(w.open[0] - 2 * f.half) < 0.03 && Math.abs(w.open[1] - f.high) < 0.01 && Math.abs(w.arch - f.rise) < 0.01, `${f.id}: ${w.open} ${w.arch}`);
    assert.ok(Math.abs(w.y0 - f.road) < 0.02, `${f.id}: the street at ${w.y0}`);
    const tube = walls.find((q) => q.kind === 'barrel' && q.id === `barrel-${f.way}`);
    assert.ok(tube && tube.arch === w.arch && tube.open[1] === w.open[1], `${f.id}: the vault behind it`);
  }
});

test('Tunnel de la Barre: a round arch on upright walls, 10.85 m high, as measured; a flat one under the railway', () => {
  const b = circle(F('barre-west')), r = circle(F('fraisse-south'));
  assert.ok(Math.abs(b.R - 4.47) < 1e-9 && Math.abs(b.spring - 514.75 - 6.38) < 0.01 && Math.abs(b.half - Math.PI / 2) < 1e-9);
  assert.ok(r.R > 9 && r.R < 9.5 && Math.abs(r.spring - 436.6 - 2.3) < 0.01);
  const v = vaulted(4.47, 4.47);
  assert.deepEqual([v[0][0], v.at(-1)[0]].map((l) => +l.toFixed(2)), [-4.47, 4.47]); assert.ok(Math.abs(v[0][1] - 4.47) < 0.01);
  for (const [l, d] of v) assert.ok(Math.abs(Math.hypot(l, 4.47 - d) - 4.47) < 1e-6, `${l} ${d}`);
});

test('a bicycle comes through both tunnels in both directions, on either side of the street, under the railway also on the pavements', () => {
  for (const [a, b, T] of [['barre-west', 'barre-east', [-2.5, 2.5]], ['fraisse-south', 'fraisse-north', [-6, -2.5, 2.5, 5.6]]]) for (const [p, q] of [[a, b], [b, a]]) for (const t of T) {
    const [x, z] = at(F(p), t, 7), [x1, z1] = at(F(q), -t, 9), y = world.groundAt(x, z, F(p).road + 0.6).y, s = createBikeState({ x, z, y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world);
    s.y = y; let far = -1e9;
    for (let i = 0; i < 120 * 40 && far < 1; i++) { stepBike(s, { throttle: 1, steer: 0, brake: 0, boost: false }, 1 / 120, world); far = local(F(q), s.x, s.z)[1]; }     // (9 % uphill from a standstill: with less one walks)
    assert.ok(far >= 1 && Math.abs(s.y - F(q).road) < 1, `${p} → ${q}, ${t} m beside the middle: ${far.toFixed(1)} m from the other front, at ${s.y.toFixed(1)}`);
  }
});

test('Avenue William-Fraisse: the street under the arch has a pavement along either wall, a hand higher, no way of its own beside it', async () => {
  const w = roads.ways.find((q) => q.id === UNDER.way), U = underStreet(w), n = w.pts.length, d = [w.pts[n - 2] - w.pts[0], w.pts[n - 1] - w.pts[1]], L = Math.hypot(...d);
  const along = (x, z) => ((x - w.pts[0]) * d[0] + (z - w.pts[1]) * d[1]) / L, off = (x, z) => ((z - w.pts[1]) * d[0] - (x - w.pts[0]) * d[1]) / L, mix = ([a, b], s) => a + ((b - a) * s) / L;
  // the carriageway between two kerbs, 2 to 4 m of pavement to the wall on either side (laser and aerial photo at both ends)
  for (const s of [0, L / 2, L]) {
    const [l, r] = UNDER.kerbs.map((k) => mix(k, s));
    assert.ok(r - l > 7.5 && r - l < 9.5 && l - UNDER.walls[0] > 1.9 && UNDER.walls[1] - r > 1.9 && mix(UNDER.line, s) > l + 3 && mix(UNDER.line, s) < r - 3, `${s.toFixed(0)} m: ${l} ${r}`);
  }
  // what the map has as footways of their own runs on these pavements and is not drawn a second time
  for (const id of UNDER.walks) {
    const f = roads.ways.find((q) => q.id === id), t = [0.1, 0.5, 0.9].map((k) => [0, 1].map((m) => f.pts[m] + (f.pts.at(m - 2) - f.pts[m]) * k));
    for (const [x, z] of t) {
      const o = off(x, z), s = along(x, z), k = UNDER.kerbs.map((q) => mix(q, s));
      assert.ok((o > UNDER.walls[0] + 0.3 && o < k[0] - 0.2) || (o < UNDER.walls[1] - 0.3 && o > k[1] + 0.2), `footway ${id}: ${o.toFixed(2)} m beside the street's line`);
      const y = mix([w.ys[0], w.ys.at(-1)], s), g = world.groundAt(x, z, y + 0.4).y, road = world.groundAt(x + (d[1] / L) * o, z - (d[0] / L) * o, y + 0.4).y;
      assert.ok(Math.abs(g - road - UNDER.up) < 0.05, `footway ${id}: ${(g - road).toFixed(2)} m over the street`);
    }
    assert.ok(f.ys && Math.abs(f.ys.reduce((a, b) => a + b, 0) / f.ys.length - (w.ys[0] + w.ys.at(-1)) / 2 - UNDER.up) < 0.1, `footway ${id}: people on it walk at ${f.ys}`);
  }
  assert.ok(!walls.some((q) => q.kind === 'portal' && q.id !== UNDER.way && ['fraisse-south', 'fraisse-north'].some((id) => Math.hypot(q.pts[0].x - F(id).o[0], q.pts[0].z - F(id).o[1]) < 14)), 'a second mouth beside the arch');
  // drawn: two kerbs from end to end, the asphalt a little way on under the street outside (edge to edge a crack of light showed)
  const render = await assets.loadJSON('roads/render.json'), only = roads.ways.filter((q) => q.id === UNDER.way || UNDER.walks.has(q.id));
  const { geos } = await buildRoads({ roads: { ways: only }, render: { ...render, corners: [], islands: [] }, bridges: { structures: [], decks: [] }, areaData: null, hf: heightfield });
  const K = geos.curb.arrays().position;
  UNDER.kerbs.forEach((k, side) => {
    const S = []; for (let i = 0; i < K.length; i += 3) { const s = along(K[i], K[i + 2]); if (Math.abs(off(K[i], K[i + 2]) - mix(k, s)) < 0.25) S.push(s); }
    assert.ok(S.length > 8 && Math.min(...S) < 0.3 && Math.max(...S) > L - 0.3, `kerb ${side}: ${S.length} corners from ${Math.min(...S)} to ${Math.max(...S)}`);
  });
  const P = geos.asphalt.arrays().position, S = []; for (let i = 0; i < P.length; i += 3) if (Math.abs(off(P[i], P[i + 2])) < 6) S.push(along(P[i], P[i + 2]));
  assert.ok(Math.min(...S) < -0.1 && Math.max(...S) > L + 0.1, `asphalt from ${Math.min(...S).toFixed(2)} to ${Math.max(...S).toFixed(2)} of ${L.toFixed(2)} m`);
  assert.ok(U.sides.every((q) => q.width > 1.9 && q.width < 4.5));
});

test('the pillars are solid where they are drawn, the pavement beside them is free', () => {
  for (const id of ['barre-west', 'barre-east']) {
    const f = F(id), [T0, T1] = f.pillar, u = before(f, f.road + 1);
    for (const s of [-1, 1]) {
      const [x, z] = at(f, (s * (T0 + T1)) / 2, u + 1.5), h = world.raycast(x, z, -f.n[0], -f.n[1], 3, f.road);
      assert.ok(h && Math.abs(h.dist - 1.5) < 0.12, `${id}: ${h?.dist}`);
      assert.ok(!world.collide(...at(f, s * (T0 - 1.2), u + 0.2), 0.4, f.road).hit, `${id}: something before the opening`); // (at the pillar's inner edge itself stands the post of the lights)
    }
  }
});

test('no wall of the ground stands in a front, before it or higher than its pillars beside it', () => {
  for (const f of FRONTS) for (const w of walls) {
    if (w.kind === 'portal' || w.kind === 'barrel' || w.pts[0].yt < f.road + 1.2 || w.pts[0].yb > f.road + 4) continue;
    for (let i = 0; i + 1 < w.pts.length; i++) for (let k = 0; k <= 10; k++) {
      const [t, u] = local(f, w.pts[i].x + ((w.pts[i + 1].x - w.pts[i].x) * k) / 10, w.pts[i].z + ((w.pts[i + 1].z - w.pts[i].z) * k) / 10);
      assert.ok(!(Math.abs(t) < f.half + 0.2 && u > -1 && u < 6), `${f.id}: wall ${w.id} at ${t.toFixed(1)}, ${u.toFixed(1)}`);     // (under the railway the street's own walls stand 0.3 to 0.4 m beside the opening)
    }
  }
});

test('trolley wires hang under the vault, never in it (0.3 m to either side of a pair\'s middle)', () => {
  const bad = [];
  for (const [a, b] of [['barre-west', 'barre-east'], ['fraisse-south', 'fraisse-north']]) {
    const p = F(a), q = F(b), c = circle(p), dx = q.o[0] - p.o[0], dz = q.o[1] - p.o[1], L = Math.hypot(dx, dz); let n = 0;
    for (const l of wires.pairs) for (let i = 0; i + 5 < l.length; i += 3) for (let k = 0; k <= 1; k += 1 / 32) {
      const [x, z, y] = [0, 1, 2].map((m) => l[i + m] + (l[i + 3 + m] - l[i + m]) * k), s = ((x - p.o[0]) * dx + (z - p.o[1]) * dz) / L, off = Math.abs((x - p.o[0]) * dz - (z - p.o[1]) * dx) / L + 0.3;
      if (s < 0.5 || s > L - 0.5 || off > p.half + 1.5) continue;
      const over = y - p.road - ((q.road - p.road) * s) / L, top = off < Math.min(c.R, p.half) ? c.yc - p.road + Math.sqrt(c.R ** 2 - off ** 2) : 0; n++;
      if (over > top - 0.1 || over < 3.9) bad.push([a, +s.toFixed(1), +off.toFixed(2), +over.toFixed(2), +top.toFixed(2)]);
    }
    assert.ok(n > 20, `${a}: ${n} places on the contact wires in the tunnel`);
  }
  assert.deepEqual(bad.slice(0, 6), []);
});

test('the fronts are closed on every side: from the street, from the ground up behind them, at their ends', () => {
  const tri = [], add = (a, b, c) => { const e = [0, 1, 2].map((i) => b[i] - a[i]), q = [0, 1, 2].map((i) => c[i] - a[i]), n = [e[1] * q[2] - e[2] * q[1], e[2] * q[0] - e[0] * q[2], e[0] * q[1] - e[1] * q[0]], l = Math.hypot(...n); if (l > 1e-9) tri.push({ p: [a, b, c], n: n.map((v) => v / l) }); };
  const geo = () => ({ seed: 0, off: 0, quad: (a, b, c, d) => { add(a, b, c); add(a, c, d); }, quadI: (a, b, c, d) => { add(a, b, c); add(a, c, d); } });
  drawArched({ ashlar: geo(), concrete: geo(), iron: { ...geo(), quad() {}, quadI() {} } });
  const open = []; let checked = 0;
  for (const f of FRONTS) {
    const [T0, T1] = f.pillar ? [-f.pillar[1], f.pillar[1]] : f.side, c = circle(f), up = (t, y) => Math.abs(t) < f.half + 0.04 && y < c.yc + Math.sqrt(Math.max(0, (c.R + 0.04) ** 2 - t * t)); // (the joints are open grooves 3 cm deep: at an edge one looks along them)
    const mine = tri.map(({ p, n }) => ({ p: p.map(([x, y, z]) => [...local(f, x, z), y]), n: [n[0] * f.r[0] + n[2] * f.r[1], n[0] * f.n[0] + n[2] * f.n[1]] })).filter(({ p }) => p.every(([t, u]) => t > T0 - 1.5 && t < T1 + 1.5 && Math.abs(u) < 3));
    /** Triangles that face the direction (along the front, out of it), as the flat pieces one sees from there: [across, up] */
    const seen = (a, b, across, keep = () => true) => mine.filter(({ p, n }) => n[0] * a + n[1] * b > 0.05 && keep(p)).map(({ p }) => p.map((q) => [q[across], q[2]]));
    const hit = (list, s, y) => list.some(([a, b, d]) => { const e = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (s - p[0]), k = [e(a, b), e(b, d), e(d, a)]; return k.every((v) => v >= -1e-6) || k.every((v) => v <= 1e-6); });
    const crest = (list, s) => { let y = -Infinity; for (const p of list) for (let i = 0; i < 3; i++) { const [a, b] = [p[i], p[(i + 1) % 3]]; if ((a[0] - s) * (b[0] - s) <= 0 && Math.abs(a[0] - b[0]) > 1e-9) y = Math.max(y, a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0])); } return y; };
    const look = (name, list, s, from, free) => { const to = crest(list, s); for (let y = from + 0.03; y < to - 0.03; y += 0.07) { checked++; if (!free?.(s, y) && !hit(list, s, y)) { open.push(`${f.id}, ${name}: ${s.toFixed(2)} m along, ${y.toFixed(2)} (ground ${from.toFixed(2)}, top ${to.toFixed(2)})`); break; } } };
    const ground = (t, u) => world.groundAt(...at(f, t, u), f.post ?? f.slab[1] + 1).y, front = seen(0, 1, 0), back = seen(0, -1, 0);
    for (let t = T0 + 0.05; t < T1 - 0.04; t += 0.17) {
      look('from the street', front, t, f.road + 0.1, (s, y) => up(s, y) || (f.tube && s > f.tube[0] - 0.02 && s < f.tube[1] + 0.02 && y < f.tube[3] + 0.02));
      look('from behind', back, t, Math.min(...[-0.6, -1, -1.5].map((u) => ground(t, u))));
    }
    // a front without pillars runs on into the walls beside it, at least as high; a pillar has its own outer side
    for (const s of [-1, 1]) if (!f.pillar) { const [x, z] = at(f, s < 0 ? T0 : T1, 0); assert.ok(walls.some((w) => w.kind === 'osm' && w.pts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.5 && p.yt > f.slab[0])), `${f.id}: no wall goes on at its end ${s}`); }
    else { const t = s < 0 ? T0 : T1, list = seen(s, 0, 1, (p) => p.every((q) => Math.abs(q[0] - t) < 0.4)); for (let u = -0.4; u < 0; u += 0.1) look(`from its end ${s}`, list, u, world.groundAt(...at(f, t + s * 0.12, u), f.road + 30).y); }
  }
  assert.ok(checked > 20000, `${checked} looks`);
  assert.deepEqual([open.length, ...open.slice(0, 8)], [0]);
});

test('the fronts cost little, and the passage\'s mouths have their concrete slab', () => {
  let n = 0; const geo = () => ({ seed: 0, off: 0, quad: () => { n += 2; }, quadI: () => { n += 2; } });
  drawArched({ ashlar: geo(), concrete: geo(), iron: geo() });
  assert.ok(n > 3000 && n < 14000, `${n} triangles`);
  for (const c of CANOPIES) for (const [x, z] of c.p) { const g = world.groundAt(x + (x < 150 ? -1 : 1), z, c.y[0] - 2).y; assert.ok(c.y[0] - g > 2.3, `a slab ${(c.y[0] - g).toFixed(2)} m over the pavement at ${x}, ${z}`); }
});

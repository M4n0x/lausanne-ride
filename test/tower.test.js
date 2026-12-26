// Noélie on the tower. Run: node --test test/tower.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createSight, createTower, createWatch, places } from '../src/world/noelie/tower.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { boxState } from '../src/world/noelie/box.js';
import { parseAvatars, clipLayout, bakeSkeleton, poseOf, SKELETONS } from '../src/world/people/avatars.js';

const all = places(), C = { x: all.reduce((s, p) => s + p.x, 0) / all.length, z: all.reduce((s, p) => s + p.z, 0) / all.length };
const at = (angle, d) => ({ x: C.x + Math.sin(angle) * d, z: C.z - Math.cos(angle) * d });
const run = (w, s, me, o) => { let her; for (let i = 0; i < s * 60; i++) her = w.update(1 / 60, me, o); return her; };

test('her places are at the rail inside the tower, one in each of the four openings of every side', () => {
  assert.equal(all.length, 16);
  for (const p of all) {
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-9);
    const out = (p.x - C.x) * p.nx + (p.z - C.z) * p.nz; assert.ok(out > 5 && out < 5.7, `${p.side} ${out}`);
  }
});

test('she stands on the side of the rider and looks at them, all round the tower', () => {
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 2 * Math.PI, me = at(a, 60), her = run(createWatch(), 3, me);
    const dx = me.x - her.x, dz = me.z - her.z, l = Math.hypot(dx, dz);
    assert.ok((Math.sin(her.h) * dx - Math.cos(her.h) * dz) / l > 0.99, `${i}: looks at the rider`);
    const p = all.find((q) => Math.hypot(q.x - her.x, q.z - her.z) < 0.01); assert.ok((dx * p.nx + dz * p.nz) / l > 0.6, `${i}: can be seen`);
  }
});

test('she stays while she can be seen, then comes from behind the corner and never jumps in sight', () => {
  const w = createWatch(); let last = null, sides = [], a = 0;
  run(w, 1, at(0, 70));
  for (; a < 2 * Math.PI; a += 0.0012) {
    const me = at(a, 70), her = w.update(1 / 60, me), now = { x: her.x, z: her.z, side: her.side };
    if (last && now.side === last.side) assert.ok(Math.hypot(now.x - last.x, now.z - last.z) < 0.06, 'walks');
    else { sides.push(now.side); assert.ok(her.wave < 0.02); }
    last = now;
  }
  assert.ok(sides.length >= 4 && sides.length <= 6, sides.join());
});

test('she waves now and then, all the time while she tells the story, and not at somebody far away', () => {
  const share = (d, o) => { const w = createWatch(); let n = 0; for (let i = 0; i < 60 * 48; i++) n += w.update(1 / 60, at(1, d), o).wave > 0.5; return n / (60 * 48); };
  assert.ok(share(80) > 0.3 && share(80) < 0.6, `${share(80)}`); assert.ok(share(80, { talking: true }) > 0.97); assert.equal(share(300), 0);
  assert.equal(createWatch().update(1 / 60, at(1, 500)), null);
});

test('the waving arm goes up over the head and swings, the loop closes, the other clips keep their place', () => {
  const A = parseAvatars(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/people/avatars.bin.gz', import.meta.url)))), L = clipLayout(A), table = new Float32Array(L.width * L.height * 4);
  bakeSkeleton(A, L, 'f', table);
  assert.equal(L.clips.sitTable.row, 412); assert.equal(L.clips.wave.row, 469);
  const b = (n) => A.bones.indexOf(n), rest = (n) => A.skeletons.f.restp.slice(b(n) * 3, b(n) * 3 + 3), where = (n, f) => poseOf(L, table, 'f', L.clips.wave.row + f, [[b(n), 1]], rest(n));
  const xs = []; for (let f = 0; f < L.clips.wave.frames; f++) { const h = where('R Hand', f), k = where('Head', f); assert.ok(h[1] > k[1] + 0.15, `${f}: hand ${h[1]}, head ${k[1]}`); assert.ok(h[0] > 0.1, `beside the head: ${h[0]}`); xs.push(h[0]); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 0.25, 'a wide wave');
  const z = where('R Hand', L.clips.wave.frames), o = where('R Hand', 0); assert.ok(Math.hypot(...z.map((v, k) => v - o[k])) < 1e-6);
  assert.ok(Math.abs(where('L Hand', 5)[1] - where('L Hand', 20)[1]) < 1e-6 && where('L Hand', 5)[1] < 1.1, 'the other arm rests');
  assert.ok(SKELETONS.includes('f'));
});

test('the dialog says how to look up only during the story of the cathedral', () => {
  const L = [{ id: 'cathedrale', name: 'Cathédrale' }, { id: 'gare', name: 'Gare' }];
  assert.equal(boxState({ line: 'cathedrale', caption: 'Look up', lost: true, landmarks: L }).up, true);
  assert.ok(!boxState({ line: 'cathedrale', caption: 'Look up', landmarks: L }).up);
  assert.ok(!boxState({ line: 'gare', caption: 'Look', lost: true, landmarks: L }).up);
});

test('a house, a hill or a tree between the rider and her hides her; the tower, low things and a trunk do not', () => {
  const see = (setup, hill = () => 500) => {
    const heightfield = { getHeight: hill, lakeLevel: 372 }, collision = new CollisionWorld(heightfield), me = { ...at(1, 80), y: 502 }, her = { x: C.x, y: 545, z: C.z };
    setup(collision, (k) => ({ x: me.x + (her.x - me.x) * k, z: me.z + (her.z - me.z) * k }));
    return createSight({ heightfield, collision })(me, her);
  };
  const box = ({ x, z }, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
  const tree = (w, p, crown) => { const k = w.addCircle(p.x, p.z, 0.4, { yMin: 499, yMax: 504, kind: 'tree' }); Object.assign(w.circles[k], crown); };
  assert.equal(see(() => {}), true);
  assert.equal(see((w, on) => w.addPolygon(box(on(0.4), 4), { yMin: 490, yMax: 530, kind: 'building' })), false);
  assert.equal(see((w, on) => w.addPolygon(box(on(0.4), 4), { yMin: 490, yMax: 508, kind: 'building' })), true, 'over the roof');
  assert.equal(see((w, on) => w.addPolygon(box(on(1), 6), { yMin: 490, yMax: 580, kind: 'building' })), true, 'the tower');
  assert.equal(see((w, on) => tree(w, on(0.25), { crownBase: 505, top: 520, crownR: 5 })), false);
  assert.equal(see((w, on) => tree(w, on(0.6), { crownBase: 503, top: 515, crownR: 5 })), true, 'over the tree');
  assert.equal(see(() => {}, (x, z) => (Math.hypot(x - C.x, z - C.z) < 50 && Math.hypot(x - C.x, z - C.z) > 30 ? 560 : 500)), false);
});

test('hidden by a buttress, she goes to an opening where the rider can see her: along the wall on the same side, and stays there', () => {
  const w = createWatch(), me = at(0.2, 60), first = run(w, 2, me), was = { side: first.side, x: first.x, z: first.z };
  const sees = (p) => Math.hypot(p.x - was.x, p.z - was.z) > 1; // that one opening is hidden
  let most = 0, last = { ...was }, sides = new Set();
  for (let i = 0; i < 60 * 6; i++) { const h = w.update(1 / 60, me, { sees }); most = Math.max(most, Math.hypot(h.x - last.x, h.z - last.z)); last = { x: h.x, z: h.z }; sides.add(h.side); }
  assert.ok(Math.hypot(last.x - was.x, last.z - was.z) > 1.5, 'moved on'); assert.deepEqual([...sides], [was.side]); assert.ok(most < 0.06, `walks: ${most}`);
  const there = { ...last }; const h = run(w, 5, me, { sees }); assert.ok(Math.hypot(h.x - there.x, h.z - there.z) < 1e-6); assert.equal(h.seen, true);
  const none = run(w, 5, me, { sees: () => false }); assert.ok(Math.hypot(none.x - there.x, none.z - there.z) < 1e-6, 'nowhere better: she stays'); assert.equal(none.seen, false);
});

test('the real tower: its buttresses hide some openings, and she finds a free one wherever there is one', () => {
  const clear = createTower(), head = (p) => ({ x: p.x, y: 556.22, z: p.z }); let hidden = 0, free = 0, possible = 0, n = 0;
  for (const d of [40, 60, 90]) for (let i = 0; i < 48; i++) {
    const me = { ...at((i / 48) * 2 * Math.PI, d), y: 527 }, her = run(createWatch(), 0.1, me); n++;
    hidden += !clear(me, head(her)); free += run(createWatch(), 4, me, { sees: (p) => clear(me, head(p)) }).seen;
    possible += all.some((p) => clear(me, head(p)) && (me.x - C.x) * p.nx + (me.z - C.z) * p.nz > 0.15 * d);
  }
  assert.equal(clear({ ...at(3, 19), y: 527 }, head(run(createWatch(), 0.1, at(3, 19)))), false, 'right under the tower');
  assert.ok(hidden > 10, `${hidden} of ${n}`); assert.equal(free, possible); assert.ok(free / n > 0.7, `${free} of ${n}`);
});

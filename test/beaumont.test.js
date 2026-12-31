// Avenue de Beaumont as rebuilt in 2023/24 (w20x): slanted and parallel places, a wall instead of the mapped pavement on its east side, the stone blocks that narrow
// the crossing, its signs; the gates of the 30 zones all over the city; and the sheet that carries all lettering, on which boards of many sizes now stand side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseProps } from '../src/world/props/format.js';
import { PARK } from '../src/world/props/parks.js';
import { parseParked } from '../src/world/traffic/format.js';
import { layout } from '../src/world/props/text.js';
import { boardsOf, hang, panelsOf } from '../src/world/props/panels.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url))), WAYS = [241343794, 44313607];
const props = parseProps(json('public/data/props/props.json')), { world, heightfield: hf } = await loadWorld();
// the middle of the avenue from its south end on: s metres along it, t metres to the right (east) of it
const LINE = [[965.5, -837.1], [961.6, -839.2], [958.2, -840.9], [952.3, -844.9], [948.3, -849.7], [931.6, -905], [927.8, -918.5], [908.5, -981.2], [893.5, -1029.9]];
const SUM = LINE.slice(1).reduce((a, p, i) => [...a, a[i] + Math.hypot(p[0] - LINE[i][0], p[1] - LINE[i][1])], [0]);
const at = (s, t) => { const i = Math.min(Math.max(SUM.findIndex((v) => v > s), 1), LINE.length - 1), [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], L = SUM[i] - SUM[i - 1], ux = (bx - ax) / L, uz = (bz - az) / L, d = s - SUM[i - 1]; return [ax + ux * d - uz * t, az + uz * d + ux * t]; };
const range = (a, b, d) => Array.from({ length: Math.floor((b - a) / d) + 1 }, (_, i) => a + i * d);
const far = (x, z, s) => Math.min(...s.pts.slice(1).map((b, i) => { const a = s.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - f * dx, z - a[1] - f * dz); }));

test('forty-six places and three of a house, fifteen of them slanted, and cars in most of them', () => {
  const places = json('pipeline/roads/street_survey.json').stalls.filter((v) => WAYS.includes(v[0])).flatMap(([, , L, W, ...q]) => range(0, q.length / 3 - 1, 1).map((i) => ({ L, W, x: q[3 * i], z: q[3 * i + 1], h: q[3 * i + 2] })));
  assert.equal(places.length, 49);
  const along = (Math.atan2(931.6 - 948.3, 905 - 849.7) * 180) / Math.PI, slant = places.filter((p) => { const d = (((p.h - along) % 180) + 180) % 180; return d > 20 && d < 160; });
  assert.equal(slant.length, 15);
  const cars = parseParked(json('public/data/traffic/parked.json')), taken = places.filter((p) => cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 1.4)).length;
  assert.ok(taken >= 34, `cars in ${taken} of 49`);
  const lost = cars.filter((c) => LINE.some(([x, z]) => Math.hypot(c.x - x, c.z - z) < 40) && range(12, 158, 1).some((s) => { const [x, z] = at(s, -0.8); return Math.hypot(c.x - x, c.z - z) < 1.5; }));
  assert.deepEqual(lost.map((c) => [c.x, c.z]), [], 'a car in the middle of the avenue');
});

test('on the east side a wall stands at the edge of the roadway, and the pavement of the map is gone', () => {
  const G = json('public/data/roads/roads.json').ways.filter((w) => !w.tunnel && !w.area).map((w) => ({ id: w.id, pts: range(0, w.pts.length / 2 - 1, 1).map((i) => [w.pts[2 * i], w.pts[2 * i + 1]]) }));
  for (const s of range(26, 150, 4)) { const [x, z] = at(s, 4.6); if (s > 84 && s < 98) continue; for (const w of G) assert.ok(far(x, z, w) > 2.5, `way ${w.id} runs behind the wall at ${s} m`); }
  // height of what stands there over the street: a low wall before the lawn; a wall with an iron fence on it farther up
  for (const [s, t, lo, hi] of [[20, 4.2, 0.5, 0.75], [40, 4.5, 0.5, 0.75], [58, 4.3, 0.55, 0.8], [70, 4.2, 0.65, 0.95], [86, 3.85, 0.75, 1.05], [108, 3.47, 0.85, 1.2], [130, 3.15, 0.85, 1.2], [154, 2.95, 0.85, 1.2]]) {
    const [x, z] = at(s, t), w = props.walls.filter((q) => far(x, z, q) < 0.3), fence = props.fences.filter((q) => q.base && far(x, z, q) < 0.3), top = Math.max(...w.map((q) => q.height)) + 0.1;
    assert.ok(w.length && top > lo && top < hi, `wall at ${s} m: ${top.toFixed(2)}`); assert.equal(fence.length > 0, s > 100, `fence at ${s} m`);
    if (s > 100) assert.ok(Math.abs(fence[0].base + fence[0].height - 2.05) < 0.1, `fence ${fence[0].base + fence[0].height}`);
  }
  // without a gap from the bend to the drive, and from the drive to the end
  for (const run of [[[17.7, 4.14], [20, 4.2], [24, 4.63], [30, 4.6], [46, 4.5], [54, 4.42], [60, 4.26], [72, 4.16], [82, 3.99], [88.6, 3.73]], [[97.5, 3.6], [106, 3.47], [118, 3.32], [124, 3.17], [138, 3.15], [150, 2.96], [158.4, 2.94]]]) {
    for (const s of range(run[0][0], run.at(-1)[0], 0.5)) {
      if (s > 20.4 && s < 22.6) continue;      // (the middle line bends there)
      const i = Math.max(1, run.findIndex((q) => q[0] >= s)), [a, b] = [run[i - 1], run[i]], [x, z] = at(s, a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]));
      assert.ok([...props.walls, ...props.fences.filter((q) => q.base)].some((q) => far(x, z, q) < 0.35) && world.collide(x, z, 0.3, hf.getHeight(x, z)).hit, `one walks through at ${s} m`);
    }
  }
});

const blocks = props.park.filter((p) => p.kind === 'washBlock');
/** Rides along the points and tells where it stopped, if it did. */
function ride(P) {
  const [[x, z], [a, b]] = P, s = createBikeState({ x, z, y: hf.getHeight(x, z), heading: Math.atan2(a - x, z - b) }, world); let i = 1;
  for (let n = 0; n < 120 * 90 && i < P.length; n++) {
    const [tx, tz] = P[i]; if (Math.hypot(tx - s.x, tz - s.z) < 1.2) { i++; continue; }
    let e = Math.atan2(tx - s.x, s.z - tz) - s.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(s, { throttle: s.speed > 5 ? 0 : 0.7, steer: Math.max(-1, Math.min(1, 2.5 * e)), brake: 0, boost: false }, 1 / 120, world);
    if (s.lastHit?.id) return `${s.lastHit.id} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
  }
  return i === P.length ? null : `gave up at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
}

test('nine blocks: they stop who rides into them, and leave the middle free', () => {
  assert.equal(blocks.length, 9);
  for (const b of blocks) assert.ok(world.collide(b.x, b.z, 0.3, hf.getHeight(b.x, b.z)).hit, `${b.x}, ${b.z}`);
  const low = blocks.filter((b) => b.sy < 0.7); assert.equal(low.length, 4);
  const middle = [...range(60, 130, 5)].map((s) => at(s, -1)); assert.equal(ride(middle), null, 'up the street'); assert.equal(ride([...middle].reverse()), null, 'down the street');
  // white and black plates sit on them, turned towards who comes
  const plates = props.park.filter((p) => p.kind.startsWith('stripes')); assert.ok(plates.length >= 10);
  for (const p of plates) assert.ok(blocks.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 0.02 && b.sy < 0.7 === p.kind.startsWith('stripesLow')), `${p.kind} at ${p.x}, ${p.z} on no block`);
});

const posts = props.park.filter((p) => PARK[p.kind].hangs);
test('every post carries boards, high enough to walk under or out of the way, none over another', () => {
  assert.equal(posts.length, 45); assert.ok(posts.every((p) => p.text && boardsOf(p.text).length));
  for (const p of posts) for (const side of panelsOf(p.text)) {
    const H = hang(side, PARK[p.kind].hangs[0] * p.sy); let under = Infinity;
    for (const [c, w, h, y] of H) { assert.ok(w > 0.1 && h > 0.1 && Number.isFinite(y), c); assert.ok(y + h / 2 <= under + 1e-9, `${c} over the one above`); under = y - h / 2; }
    if (H.length) assert.ok(under > (p.kind === 'signPole' ? 1.4 : 1.17), `${p.text}: down to ${under.toFixed(2)} m`);      // (in a gate down to the rail over its block)
  }
});

test('the sheet of all lettering: every board has its cell, none leaves the sheet or covers another', () => {
  const { cells, height } = layout(props), C = [...cells.entries()];
  assert.ok(height <= 4096 - 64, `${height}: room for a few more`);
  for (const p of posts) for (const c of boardsOf(p.text)) assert.ok(cells.has(`panel:${c}`) && cells.has(`back:${c}`), c);
  for (const [k, c] of C) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 2048 && c.y + c.h <= height, `${k} leaves the sheet`);
  for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const a = C[i][1], b = C[j][1]; assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${C[i][0]} and ${C[j][0]}`); }
  // three plates and flags the game had before still have a cell of the same size
  assert.deepEqual([cells.get('sign:3').w, [...cells].filter(([k]) => k.startsWith('plate:')).every(([, c]) => c.w === 168 && c.h === 77)], [186, true]);
  for (const s of props.roadsigns) assert.ok(cells.has(`sign:${s.kind}`) && cells.has(`signback:${s.kind}`), `sign ${s.kind}: no back with its outline`);
});

const gates = props.park.filter((p) => p.kind.startsWith('zoneGate'));
// one-way streets where the photo shows the board of the zone alone, no arrow with it
const BARE = [[555.07, -1075.46], [1116.89, -505.39]];
test('thirty-six gates of 30 zones: each looks at who rides in, beside the roadway, with the plate on the side one passes; what they show stands nowhere else', () => {
  assert.equal(gates.length, 36);
  const G = json('public/data/roads/roads.json').ways.filter((w) => !w.tunnel && !w.area && !['footway', 'path', 'steps', 'cycleway'].includes(w.kind)).map((w) => ({ ...w, pts: range(0, w.pts.length / 2 - 1, 1).map((i) => [w.pts[2 * i], w.pts[2 * i + 1]]) }));
  const words = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/roads/markings.json.gz', import.meta.url)))).glyphs.filter((q) => q[0] === 'ZONE' || q[0] === '30'); let painted = 0, exits = 0;
  for (const g of gates) {
    const at_ = `gate at ${g.x}, ${g.z}`, fx = Math.sin(g.heading), fz = -Math.cos(g.heading), w = G.reduce((a, b) => (far(g.x, g.z, b) < far(g.x, g.z, a) ? b : a)), d = far(g.x, g.z, w);
    assert.ok(d < 7, `${at_}: ${d.toFixed(1)} m from its street`);
    // the painted word nearest to it is read by the same who see its front
    const near = words.map((q) => [Math.hypot(q[1] - g.x, q[2] - g.z), q]).sort((a, b) => a[0] - b[0])[0]; if (near[0] < 16) { painted++; assert.ok(near[1][3] * fx + near[1][4] * fz < -0.7, `${at_} turns its back on who rides in`); }
    // the roadway lies on the side of the plate
    const left = far(g.x - fz * 0.5, g.z + fx * 0.5, w) < far(g.x + fz * 0.5, g.z - fx * 0.5, w); assert.ok(g.kind.endsWith(left ? 'L' : 'R'), at_);
    const [front, back] = panelsOf(g.text).map((c) => c.filter((q) => q[0] !== '-')), i = range(1, w.pts.length - 1, 1).reduce((a, b) => (far(g.x, g.z, { pts: w.pts.slice(b - 1, b + 1) }) < far(g.x, g.z, { pts: w.pts.slice(a - 1, a + 1) }) ? b : a)), [p, q] = [w.pts[i - 1], w.pts[i]];
    // two ways: the end of the zone on its back. One way, into the zone: the arrow with it. One way, out of the zone: nobody may ride in here
    const out = w.oneway && (q[0] - p[0]) * fx + (q[1] - p[1]) * fz > 0, arrow = front.includes('oneway') || front.includes('onewayvelo'); assert.match(front[0], /^zone30p?$/, at_);
    assert.equal(front.some((c) => c.split(':')[0] === 'noentry'), out, `${at_}: ${g.text}`); assert.equal(arrow, w.oneway && !out && !BARE.some(([x, z]) => Math.hypot(g.x - x, g.z - z) < 0.1), `${at_}: ${g.text}`); if (out) exits++;
    if (!w.oneway || out) assert.deepEqual(back, ['end30'], at_);
    assert.deepEqual(props.roadsigns.filter((s) => { const e = Math.hypot(s.x - g.x, s.z - g.z); return e < 30 && (s.kind === 3 || (s.kind === 0 && arrow) || (s.kind === 1 && out && e < 16)); }).map((s) => [s.x, s.z, s.kind]), [], `${at_}: a second sign beside it`);
    assert.ok(world.collide(g.x, g.z, 0.3, hf.getHeight(g.x, g.z)).hit, at_);
  }
  assert.equal(exits, 3); assert.ok(painted >= 17, `${painted} beside a painted word`);
  // measured on photos: who comes from there sees its front
  for (const [x, z, ox, oz] of [[951.2, -849.64, 962, -839], [873.42, -789.67, 876, -775], [287.3, -248.56, 278, -260]]) { const g = gates.find((q) => Math.hypot(q.x - x, q.z - z) < 0.6); assert.ok(g && Math.sin(g.heading) * (ox - x) - Math.cos(g.heading) * (oz - z) > 0, `${x}, ${z}`); }
});

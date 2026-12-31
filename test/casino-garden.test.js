// The garden before the Casino de Montbenon (w29): upright yews round the fountain, two long beds with a kerb of pale stone, and along the edge towards the lake a hedge cut square, with windows.
// Measured in the aerial photo of 2023 (10 cm: outlines, beds, seats) and the laser survey of 2025 (heights and widths).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { parseCover, classAt, inRing, KIND, BROKEN_SLABS } from '../src/world/terrain/cover.js';
import { parseTrees } from '../src/world/trees/format.js';
import { parseProps } from '../src/world/props/format.js';
import { PARK, parkSolids } from '../src/world/props/parks.js';
import { buildModel } from '../src/world/props/geometry.js';

const G = await import('../src/world/props/casino-garden.js').catch(() => ({}));
const at = (p) => new URL(`../${p}`, import.meta.url), gz = (p) => { const b = gunzipSync(fs.readFileSync(at(p))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const cover = parseCover(new Uint8Array(gz('public/data/terrain/cover.bin.gz'))), trees = parseTrees(gz('public/data/trees/trees.bin.gz')), props = parseProps(JSON.parse(fs.readFileSync(at('public/data/props/props.json'))));
const { world, heightfield: hf } = await loadWorld();

/** Laser of 2025: middle, height over the ground, width and depth of each plant. */
const YEWS = [[-698.84, -662.97, 4.1, 1.73, 1.69], [-695.23, -664.59, 5.12, 2.41, 2.28], [-689.92, -662.84, 4.48, 1.91, 2.01], [-688.14, -659.32, 3.49, 1.49, 1.77],
  [-689.67, -653.95, 4.35, 1.79, 1.48], [-693.59, -651.77, 4.72, 2.26, 2.04], [-698.72, -653.68, 5.12, 2.32, 2.31], [-700.57, -657.39, 4.41, 2.26, 2.17]];
const CONES = [[-710.79, -670.57, 6.97, 1.3], [-674.51, -658.15, 5.53, 2.0], [-677.77, -647.72, 5.22, 1.6], [-714.37, -659.91, 8.95, 2.3]];
/** The line of the hedge: s m along it from its western end, o m from its middle to the north; its top in m above sea level, every 4 m. */
const LINE = [-713.3, -649.71], DIR = [0.9642, 0.265], TOP = [488.65, 488.65, 488.83, 488.89, 488.82, 488.94, 488.98, 488.89, 488.92, 489.0, 489.04, 489.08];
const on = (s, o = 0) => [LINE[0] + DIR[0] * s + DIR[1] * o, LINE[1] + DIR[1] * s - DIR[0] * o], along = (x, z) => [(x - LINE[0]) * DIR[0] + (z - LINE[1]) * DIR[1], (x - LINE[0]) * DIR[1] - (z - LINE[1]) * DIR[0]];
const windows = Array.from({ length: 11 }, (_, k) => 0.9 + 3.9 * k + 1.95), posts = Array.from({ length: 12 }, (_, k) => 0.9 + 3.9 * k);
/** What of the hedge is at (s, o) in the height y: the leaves of the grass layer. */
const leaves = (s, o, y) => G.gardenHedges().find((r) => {
  const a = along(r.x0, r.z0), b = along(r.x1, r.z1), lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]), [x, z] = on(s, o), foot = r.base ? r.base[0] + ((r.base[1] - r.base[0]) * (s - lo)) / (hi - lo) : hf.getHeight(x, z);
  return s > lo - 1e-6 && s < hi + 1e-6 && Math.abs(o - (a[1] + b[1]) / 2) < r.width / 2 && y > foot && y < foot + r.height;
});

test('eight upright yews stand round the fountain, as high and as wide as the laser has them; four slim conifers at the corners of the lawns', () => {
  const S = G.gardenBushes(), far = S.filter((s) => !YEWS.some(([x, z, , w, d]) => Math.hypot(s.x0 - x, s.z0 - z) < Math.max(w, d) / 2));
  assert.deepEqual(far, [], 'every spire belongs to a yew');
  for (const [x, z, h, w, d] of YEWS) {
    const own = S.filter((s) => Math.hypot((s.x0 + s.x1) / 2 - x, (s.z0 + s.z1) / 2 - z) < Math.max(w, d) / 2), high = own.map((s) => s.height), out = Math.max(...own.map((s) => Math.hypot((s.x0 + s.x1) / 2 - x, (s.z0 + s.z1) / 2 - z) + s.width / 2));
    // (photo of about 2014: a sheaf of slim columns as thick as a thigh, eight to ten tips against the sky at different heights, a few shorter ones at its outside)
    assert.ok(own.length >= 11 && own.every((s) => s.width >= 0.3 && s.width <= 0.46 && s.kind === 8), `${own.length} columns at ${x}, ${z}, ${Math.min(...own.map((s) => s.width))} to ${Math.max(...own.map((s) => s.width))} m thick`);
    assert.ok(Math.abs(Math.max(...high) - h) < 0.1 && high.filter((v) => v > 0.78 * h).length >= 8 && high.some((v) => v < 0.72 * h) && Math.min(...high) > 0.4 * h, `heights ${high.map((v) => v.toFixed(1))}, measured ${h}`);
    assert.ok(Math.abs(out - (w + d) / 4) < 0.15, `reaches ${out.toFixed(2)} m out, measured ${((w + d) / 4).toFixed(2)}`);
  }
  for (const [x, z, h, w] of CONES) { const c = G.gardenHedges().find((r) => Math.hypot((r.x0 + r.x1) / 2 - x, (r.z0 + r.z1) / 2 - z) < 0.2); assert.ok(c && Math.abs(c.height - h) < 0.1 && Math.abs(c.width - w) < 0.2, `conifer at ${x}, ${z}`); }
});

test('the hedge towards the lake: 44 m long, 1.9 m wide, its top where the laser has it', () => {
  for (let s = 0.2; s <= 44; s += 0.5) {
    const top = TOP[Math.min(11, Math.floor(s / 4))] + ((TOP[Math.min(11, Math.floor(s / 4) + 1)] - TOP[Math.min(11, Math.floor(s / 4))]) * (s % 4)) / 4;
    assert.ok(leaves(s, 0, top - 0.12) && !leaves(s, 0, top + 0.12), `top at ${s}`);
    assert.ok(leaves(s, 0.8, top - 0.5) && leaves(s, -0.8, top - 0.5) && !leaves(s, 1.05, top - 0.5) && !leaves(s, -1.05, top - 0.5), `width at ${s}`);
  }
  assert.ok(!leaves(-0.5, 0, 488) && !leaves(44.8, 0, 488), 'its ends');
});

test('one looks out to the lake through its windows: open from breast height to 2.2 m between the posts, closed below by a low hedge', () => {
  for (const s of windows) {
    const g = hf.getHeight(...on(s, 1.2));
    for (const ds of [-1.2, 0, 1.2]) for (const o of [-0.7, 0, 0.7]) for (const y of [1.15, 1.6, 1.95]) assert.equal(leaves(s + ds, o, g + y), undefined, `window at ${s + ds}, ${o}: leaves ${y} m high`);
    assert.ok(leaves(s, 0, g + 0.6), `the low hedge under the window at ${s}`);
    assert.ok(leaves(s, 0, 487.9), `the beam over the window at ${s}`);
  }
  for (const s of posts) for (const y of [0.6, 1.2, 1.7, 2.1]) assert.ok(leaves(s, 0, hf.getHeight(...on(s, 1.2)) + y), `post at ${s}, ${y} m high`);
});

test('the hedge and the yews stop a rider; the ways between the beds are free, over the paved place and round the fountain', () => {
  for (let s = 0.5; s < 44; s += 0.9) { const [x, z] = on(s, 0.9), h = world.collide(x, z, 0.45, hf.getHeight(x, z), {}); assert.ok(h.hit, `one rides into the hedge at ${s}`); }
  for (const [x, z, h, w] of [...YEWS, ...CONES]) { const q = world.collide(x + w / 2 + 0.1, z, 0.4, hf.getHeight(x, z), {}); assert.ok(q.hit, `one rides into the plant at ${x}, ${z}`); }
  for (const [x, z] of [[-692.4, -665.5], [-692.3, -664], [-692.2, -662.9], [-690.8, -660.3], [-690.4, -658.5], [-690.6, -656.6], [-691.8, -654.9], [-694, -654.2], [-696.3, -653.4], [-696.8, -651.8], [-698.6, -656.3], [-698.7, -660], [-696.6, -662.1]])
    { const q = world.collide(x, z, 0.4, hf.getHeight(x, z), {}); assert.ok(!q.hit, `stopped by ${q.kind} ${q.id} at ${x}, ${z}`); }
});

test('paved with broken slabs round the fountain, lawns on both sides, the long beds in a kerb of stone, gravel outside', () => {
  const is = (kind, P) => { for (const [x, z] of P) assert.equal(Object.keys(KIND).find((k) => KIND[k] === classAt(cover, x, z)), kind, `at ${x}, ${z}`); };
  is('paving', [[-692.4, -663.5], [-698.8, -660], [-690.2, -657.6], [-691.6, -655], [-697, -653.8], [-699.2, -657.6]]);
  is('paving', [[-705, -663.4], [-705, -659.95], [-710.3, -663], [-683, -656.3], [-683, -652.7], [-678.65, -653.6]]);      // the kerbs
  is('soil', [[-703, -661.2], [-708, -662.6], [-685.5, -655.4], [-680.5, -653.6], [-697.2, -663.9], [-688.6, -661.4], [-700.8, -655.6], [-691.2, -652.7]]);
  is('grass', [[-704, -667], [-706, -657.6], [-684, -660.6], [-686, -650.6], [-677, -657]]);
  is('loose', [[-690, -667.5], [-696, -650.4], [-704, -651.6], [-703, -672.5], [-684, -646]]);
  is('loose', [1, 1.4, 1.9].flatMap((o) => Array.from({ length: 22 }, (_, k) => on(0.5 + 2 * k, o))));      // (up to the hedge, whose shadow lies there on the photo)
});

test('the place round the fountain is laid with broken slabs: what is paving in their box is that place and the kerbs, nothing else', () => {
  const [x0, z0, x1, z1] = BROKEN_SLABS ?? [0, 0, 0, 0], mine = JSON.parse(fs.readFileSync(at('pipeline/cover/montbenon.json'))).pieces.filter((p) => /broken slabs|kerb of stone|and in the east/.test(p.n) && p.k === 'paving').map((p) => p.p);
  assert.equal(mine.length, 3);
  for (const [x, z] of mine.flat()) assert.ok(x > x0 && x < x1 && z > z0 && z < z1, `${x}, ${z} lies outside`);
  let other = 0; const near = [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]];      // (the file rounds the outlines)
  for (let x = x0; x < x1; x += 0.25) for (let z = z0; z < z1; z += 0.25) if (classAt(cover, x, z) === KIND.paving && !mine.some((r) => near.some(([u, v]) => inRing(r.flat(), x + u, z + v)))) other++;
  assert.equal(other, 0, `${other / 16} square metres of other paving`);
});

test('flowers grow in the beds and nowhere else, low and close together (aerial photo: a dot of red, white or pink every hand)', () => {
  const F = G.gardenFlowers(), inBed = (x, z) => G.BEDS.some((r) => inRing(r.flat(), x, z));
  for (const f of F.filter((q) => q.kind === 11)) for (const [x, z] of [[f.x0, f.z0], [f.x1, f.z1]]) assert.ok(inBed(x, z) && f.height < 0.45, `flowers at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  // planted up to the kerb: no place of a bed two hands from its edge has bare soil
  const bare = [], half = (f) => (Math.hypot(f.x1 - f.x0, f.z1 - f.z0) + f.width) / 4;
  for (const R of G.BEDS) {
    const xs = R.map((p) => p[0]), zs = R.map((p) => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.2) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.2) {
      if (![[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([u, v]) => inRing(R.flat(), x + u, z + v)) || YEWS.some(([a, b, , w, d]) => Math.hypot(a - x, b - z) < Math.max(w, d) / 2)) continue;
      const d = Math.min(...F.map((f) => Math.hypot((f.x0 + f.x1) / 2 - x, (f.z0 + f.z1) / 2 - z) - half(f))); if (d > 0.22) bare.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${d.toFixed(2)} m`);
    }
  }
  assert.deepEqual(bare.slice(0, 8), [], `${bare.length} bare places`);
});

test('no tree of the survey stands where a yew or the hedge is', () => {
  const bad = trees.filter((t) => YEWS.some(([x, z, , w]) => Math.hypot(t.x - x, t.z - z) < w / 2 + 0.5) || CONES.some(([x, z, , w]) => Math.hypot(t.x - x, t.z - z) < w / 2 + 0.9) || (([s, o]) => s > -1 && s < 45 && Math.abs(o) < 1.4)(along(t.x, t.z)));
  assert.deepEqual(bad.map((t) => [t.x, t.z, t.height]), []);
});

test('eight deck chairs look out through the windows, and the benches of the map are not there twice', () => {
  const C = props.park.filter((p) => p.kind === 'deckChair' && Math.abs(p.x + 696) < 25 && Math.abs(p.z + 648) < 9);
  assert.equal(C.length, 8);
  for (const [x, z] of [[-712.3, -651.5], [-708, -650.8], [-700.55, -648.9], [-696.95, -647.85], [-696.15, -647.7], [-692.3, -646.85], [-685.3, -645], [-681.4, -644.1]]) assert.ok(C.some((p) => Math.hypot(p.x - x, p.z - z) < 0.4), `none at ${x}, ${z}`);
  assert.deepEqual(props.benches.filter((b) => C.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 1.6)).map((b) => [b.x, b.z]), []);
});

test('from afar plain bodies stand for the leaves of hedge and yews, a little smaller than these; both within their limit', () => {
  const chair = [true, false].map((hi) => buildModel('deckChair', hi).attributes.position.count / 3);
  assert.ok(chair[0] <= 500 && chair[1] <= 80, `a deck chair has ${chair} triangles`);
  const it = props.park.find((p) => p.kind === 'casinoGarden'); assert.ok(it, 'casinoGarden is in props.json');
  const [near, far] = [true, false].map((hi) => buildModel('casinoGarden', hi)), n = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3, base = PARK.casinoGarden.base, P = far.attributes.position;
  assert.ok(n(near) <= 900 && n(far) <= n(near) && n(far) > 150, `${n(near)} and ${n(far)} triangles`);
  for (let i = 0; i < P.count; i++) {
    const x = it.x + P.getX(i), z = it.z + P.getZ(i), y = base + P.getY(i), [s, o] = along(x, z);
    if (Math.abs(o) < 1.2 && s > -0.5 && s < 45) assert.ok(Math.abs(o) < 0.9 && y < 489.05, `the body of the hedge stands out at ${s.toFixed(1)}, ${o.toFixed(2)}, ${y.toFixed(2)}`);
    else assert.ok([...YEWS, ...CONES].some(([a, b, h, w]) => Math.hypot(a - x, b - z) < w / 2 && y < hf.getHeight(a, b) + h), `a body where nothing grows: ${x.toFixed(1)}, ${z.toFixed(1)}, ${y.toFixed(1)}`);
  }
  assert.ok(parkSolids(it).length > 20);
});

test('two lamps with five white globes each stand between the garden and the casino, no other lamp beside them', () => {
  // laser of 2025: the top of the highest globe 4.59 m over the gravel, the other four on a circle of 0.75 m, the highest place of them 3.94 m, the farthest 0.98 m out; aerial photo: five globes and their shadows
  const M = buildModel('fiveGlobe', true), P = M.attributes.position; M.computeBoundingBox();
  let out = 0, high = -Infinity; for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i), P.getZ(i)); out = Math.max(out, d); if (d > 0.6) high = Math.max(high, P.getY(i)); }
  assert.ok(Math.abs(M.boundingBox.max.y - 4.59) < 0.05 && Math.abs(out - 0.98) < 0.05 && Math.abs(high - 3.94) < 0.05, `top ${M.boundingBox.max.y.toFixed(2)}, ${out.toFixed(2)} m out, the four ${high.toFixed(2)}`);
  assert.ok(P.count / 3 <= 700 && buildModel('fiveGlobe', false).attributes.position.count / 3 <= 260, `${P.count / 3} triangles`);
  for (const [x, z, turn] of [[-705.53, -675.97, 24], [-675.05, -665.91, 15]]) {
    const L = props.park.filter((p) => p.kind === 'fiveGlobe' && Math.hypot(p.x - x, p.z - z) < 0.2); assert.equal(L.length, 1, `lamp at ${x}, ${z}`);
    const off = (((L[0].heading * 180) / Math.PI - turn) % 90 + 135) % 90 - 45; assert.ok(Math.abs(off) < 5, `its arms at ${x}, ${z}: ${off.toFixed(0)} degrees off`);
    assert.deepEqual(props.lamps.filter((l) => Math.hypot(l.x - x, l.z - z) < 4).map((l) => [l.x, l.z]), [], 'the lamp of the map beside it');
    assert.ok(world.collide(x + 0.2, z, 0.3, hf.getHeight(x, z), {}).hit, 'its mast is solid');
  }
});

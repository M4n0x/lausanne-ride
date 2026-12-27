// The forecourts of the Basilique Notre-Dame du Valentin (report 40) and of the Palais de Rumine (report 42), the Synagogue (report 53) and
// the Palais de justice de Montbenon (report 57): the levels of the laser
// survey, open to walk and to ride, drawn where they carry. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodeAreas, gridPaved, GRID_PAVING, HERO_SURFACES } from '../src/world/roads/build.js';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder, makeFrame } from '../src/world/hero-palud/geom.js';
import { buildPerron, perronAt, squareAt, PERRON } from '../src/world/hero-palud/perron.js';
import { buildRumine } from '../src/world/hero-palud/rumine.js';
import { PORTAL, SPHINX_U, SPHINX_C } from '../src/world/hero-palud/rumine-front.js';
import { buildNotreDame, ndFrame, flightU, ND } from '../src/world/hero-palud/notredame.js';
import { buildSynagogue, syFrame } from '../src/world/hero-palud/synagogue.js';
import { buildJustice, pjFrame } from '../src/world/hero-palud/justice.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf);
for (const m of ['buildings', 'walls', 'stairs', 'hero-palud', 'props']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const palud = await assets.loadJSON('hero-palud/palud.json');
const N = ndFrame(), R = makeFrame(palud.rumine.frame.o, palud.rumine.frame.t, palud.rumine.frame.n);
const at = (F, [u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; };

/** Rides along [u, c] points in steps of 0.15 m; → the heights at the points. Fails at a wall, a step over 0.35 m or a fall. */
function ride(F, pts, y, what) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
    for (let k = 0; k <= n; k++) {
      const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [x, z] = at(F, q), g = world.groundAt(x, z, y + 0.35).y, w = `${what} at u ${q[0].toFixed(1)}, c ${q[1].toFixed(1)}`;
      assert.ok(Math.abs(g - y) < 0.35, `${w}: from ${y.toFixed(2)} to ${g.toFixed(2)}`);
      assert.equal(world.collide(x, z, 0.3, g).hit, false, `${w}, ${g.toFixed(2)}: blocked`);
      y = g;
    }
    out.push(y);
  }
  return out;
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)}, measured ${b}`);

/** Highest triangle of the model at (x, z) below y. */
function drawn(B, x, z, y) {
  let best = -Infinity;
  for (const { pos } of Object.values(B.parts)) for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    const s = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, t = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    if (s < 0 || t < 0 || s + t > 1) continue;
    const h = s * ay + t * by + (1 - s - t) * cy;
    if (h <= y && h > best) best = h;
  }
  return best;
}

test('Notre-Dame: the placette is level up to the shop front, which stands', () => {
  for (const q of [[-12, 4], [-9, -2], [-9, 8], [-7, 3], [-7.5, 12], [-10, 15]]) {
    const [x, z] = at(N, q);
    near(world.groundAt(x, z, 505.2).y, 504.75, 0.2, `placette at ${q}`);
    assert.equal(world.collide(x, z, 0.3, 504.8).hit, false, `blocked at ${q}`);
  }
  assert.ok(world.collide(...at(N, [-5.2, 2]), 0.3, 504.8).hit, 'nobody rides into the shop');
});

test('Notre-Dame: up the wide flight, over the terrace and into the portico', () => {
  const [foot, landing, top] = ride(N, [[flightU(21), 21], [flightU(19.3), 19.3], [flightU(12.6), 12.6], [flightU(3), 3]], 505.2, 'flight');
  near(foot, 505.2, 0.2, 'foot'); near(landing, 507.87, 0.1, 'landing'); near(top, 511.15, 0.15, 'terrace');
  for (const s of [-3.3, 3.3]) ride(N, [[flightU(21) + s, 21], [flightU(12.6) + s, 12.6], [flightU(3) + s, 3]], 505.2, `flight ${s} m beside its middle`);
  ride(N, [[-1, 3], [8, 3], [14, 8], [14, 12]], 511.15, 'terraces');
  near(ride(N, [[0, 3], [0, -2]], 511.15, 'steps of the portico')[0], ND.floor, 0.1, 'portico');
});

test('Notre-Dame: the model keeps to 25,000 triangles', () => {
  const B = new Builder(); buildNotreDame(B, { lod: 'near' });
  assert.ok(B.triangles > 8000 && B.triangles <= 25_000, `${B.triangles}`);
});

test('Rumine: from the square up all three sides of the flight, to the portal and to both wings', () => {
  for (const u of [46, 50, 54, 58, 62]) near(ride(R, [[u, 27], [u, 18]], 501.0, `flight at u ${u}`)[0], 503.8, 0.06, 'terrace');
  near(ride(R, [[39.8, 20], [45, 18]], 502.1, 'north end')[0], 503.8, 0.06, 'terrace');
  near(ride(R, [[73, 20.5], [70, 20.5], [63.5, 18.1]], 501.2, 'south end').at(-1), 503.8, 0.06, 'terrace');
  near(ride(R, [[53.8, 18], [53.8, 13.8]], 503.8, 'portal')[0], 504.9, 0.05, 'portal');
  near(ride(R, [[47, 15], [37.6, 15], [38.4, 8], [36, 4]], 503.8, 'north side stairs')[0], 505.7, 0.06, 'north landing');
  near(ride(R, [[61, 15], [69.8, 15], [69.8, 8], [71.5, 4]], 503.8, 'south side stairs')[0], 505.7, 0.06, 'south landing');
});

test('Rumine: the ground stays under the steps, not under the square, and they are drawn where they carry', () => {
  const B = new Builder(); buildPerron(B, R, { near: true });
  let n = 0;
  for (let u = 36; u <= 72; u += 0.7) for (let c = 13.6; c <= 23; c += 0.45) {
    const y = perronAt(u, c); if (y === null) continue;
    const [x, z] = at(R, [u, c]), g = hf.getHeight(x, z), outside = u < 39.6 || u > 70;     // (there the ground swallows the last steps)
    if (!outside || c < 17) assert.ok(g < y + 0.05, `ground ${g.toFixed(2)} through the step ${y.toFixed(2)} at u ${u.toFixed(1)}, c ${c.toFixed(1)}`);
    assert.ok(g > squareAt(u) - 0.35, `ground ${g.toFixed(2)} deeper than the square at u ${u.toFixed(1)}, c ${c.toFixed(1)}`);
    if (c < PERRON.c1 - 0.1 || c > 17.7) { near(drawn(B, x, z, y + 0.3), y, 0.17, `drawn at u ${u.toFixed(1)}, c ${c.toFixed(1)}`); n++; }
  }
  assert.ok(n > 600, `${n} points`);
});

test('no stair is built twice: what a model draws is no flight of the stairs layer (w19, south end of the Rumine steps)', async () => {
  const { flights } = await assets.loadJSON('stairs/stairs.json');
  assert.ok(flights.length > 400);
  assert.deepEqual(flights.filter((f) => HERO_SURFACES.has(f.id)).map((f) => f.id), []);
});

test('Rumine: the front has the measures of the laser and the photos, and what stands on the ground stops the rider (report 69)', () => {
  const B = new Builder(); buildRumine(B, R, palud.rumine, { lod: 'near' });
  // furthest point of the model out of the wall (c) near u, between two heights
  const out = (u0, u1, y0, y1, c0, c1) => { let m = -Infinity; for (const { pos } of Object.values(B.parts)) for (let i = 0; i < pos.length; i += 3) { const [u, y, c] = R.inv([pos[i], pos[i + 1], pos[i + 2]]); if (u > u0 && u < u1 && y > y0 && y < y1 && c > c0 && c < c1) m = Math.max(m, c); } return m; };
  near(out(39.9, 67.7, 515.3, 516.0, 13.1, 14.5), 13.71, 0.12, 'ledge of the base (laser: 13.65 at 515.5-516)');
  assert.ok(out(39.9, 41.2, 517.0, 517.6, 13, 14.5) < 13.45, 'no ledge at 517.4, where the model had it');
  near(out(53, 54.6, 512.9, 514.6, 14, 16), 15.45, 0.12, 'gable of the portal (laser: 15.4)');
  for (const u of SPHINX_U) near(out(u - 1.2, u + 1.2, 508.6, 508.9, 12.6, 14) - SPHINX_C, 0.96, 0.05, 'the columns are 1.9 m thick');
  assert.ok(B.triangles < 69_300, `${B.triangles}`);
  const far = new Builder(); buildRumine(far, R, palud.rumine, { lod: 'far', hf }); assert.ok(far.triangles <= 5200, `from afar ${far.triangles}, 5196 before`);
  for (const [u, c] of [[53.8 - PORTAL.u, 14.1], [53.8 + PORTAL.u, 14.1], [34.4, 12.5], [73.2, 12.5], [39.5, 12.2], [68.1, 12.2]]) assert.ok(world.collide(...at(R, [u, c]), 0.3, c > 13.25 ? 504 : 505.8).hit, `free at u ${u}, c ${c}`);
  for (const u of [37.7, 69.9]) assert.equal(world.collide(...at(R, [u, 12.2]), 0.3, 505.8).hit, false, `the arch at u ${u} is open`);
});

test('Rumine: nothing carries or stops in front of the pavilion wall but its steps', () => {
  // ... and the two pedestals of the portal's columns (photos of 2005 and 2026), which nobody rides through
  const foot = (u) => Math.abs(Math.abs(u - 53.8) - PORTAL.u) < PORTAL.half + 0.3;
  for (let u = 45.5; u <= 62.5; u += 0.8) { const [x, z] = at(R, [u, 13.9]); assert.equal(world.collide(x, z, 0.3, perronAt(u, 13.9)).hit, foot(u), `at u ${u}`); }
  for (const u of [45, 54, 62]) assert.ok(world.collide(...at(R, [u, 13.0]), 0.3, 504).hit, `the wall holds at u ${u}`);
});

test('Place de la Riponne: laid in light pavers between bands, in the direction measured in the aerial photo (report 42)', async () => {
  const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/roads/areas.bin.gz', import.meta.url))), { slabs } = decodeAreas(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  let laid = 0, far = 0;
  for (let i = 0; i < slabs.angle.length; i++) if (gridPaved(slabs, i)) laid++; else if (Math.hypot(slabs.xz[2 * i] / 20 - GRID_PAVING.at[0], slabs.xz[2 * i + 1] / 20 - GRID_PAVING.at[1]) < 25) far++;
  assert.ok(laid > 1000, `${laid} vertices of the square carry its paving`);
  assert.equal(far, 0, 'vertices in the middle of the square without it');
});

/** Highest point of the model within r of (u, c). */
function peak(B, F, [u, c], r) {
  const [x, z] = at(F, [u, c]); let y = -Infinity;
  for (const { pos } of Object.values(B.parts)) for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i] - x, pos[i + 2] - z) < r) y = Math.max(y, pos[i + 1]);
  return y;
}

test('Synagogue: up the stairs on the left, over the terrace, down the flight beside the wall on the right', () => {
  const F = syFrame(), B = new Builder(); buildSynagogue(B, { lod: 'near' });
  const y = ride(F, [[-9.2, 3.5], [-3.6, 3.5], [0, 5], [6, 2.4], [9.7, 2.1], [9.7, -4.6]], world.groundAt(...at(F, [-9.2, 3.5]), 476.6).y, 'terrace');
  near(y[1], 477.85, 0.1, 'terrace'); near(y[3], 477.85, 0.1, 'landing'); near(y[4], 475.0, 0.25, 'yard behind the stairs');
  for (const q of [[-3, 6], [0, 2], [3, 5.5], [0, 7], [7, 3], [9.7, -1.5], [9.7, -3]]) {
    const [x, z] = at(F, q), g = world.groundAt(x, z, 478.2).y;
    assert.ok(Math.abs(drawn(B, x, z, g + 0.3) - g) < 0.25, `carries at ${g.toFixed(2)} but is drawn at ${drawn(B, x, z, g + 0.3).toFixed(2)} at ${q}`);
    const y0 = hf.getHeight(x, z); assert.ok(y0 < g && y0 < drawn(B, x, z, g + 0.3) - 0.05, `ground through the terrace at ${q}`); // never what one rides on, 5 cm under what one sees
  }
  assert.ok(world.collide(...at(F, [0, 7.5]), 0.3, 477.9).hit, 'the balustrade holds');
  assert.ok(world.collide(...at(F, [2, 1.4]), 0.3, 477.9).hit, 'the front is closed');
  // the laser: domes 493.9, gable with the tablets 499.4, ridge of the nave 494.5
  for (const s of [-1, 1]) near(peak(B, F, [s * 6.25, -0.7], 0.8), 493.9, 0.4, 'dome');
  near(peak(B, F, [0, 0.8], 1.5), 499.4, 0.3, 'tablets'); near(drawn(B, ...at(F, [0, -18]), 999), 494.5, 0.3, 'nave');
});

test('Palais de justice de Montbenon: the wide stairs go up to the landing at 493.5, the lions and Tell stand', () => {
  const F = pjFrame(), B = new Builder(); buildJustice(B, { lod: 'near' });
  for (const u of [-5.3, 0, 5.3]) {
    const y = ride(F, [[u, 14], [u, 5.4]], world.groundAt(...at(F, [u, 14]), 492).y, 'stairs');
    near(y[0], 493.5, 0.1, 'landing');
    for (const c of [6.5, 8, 10]) { const [x, z] = at(F, [u, c]), g = world.groundAt(x, z, 493.8).y; assert.ok(Math.abs(drawn(B, x, z, g + 0.3) - g) < 0.2 && hf.getHeight(x, z) < g, `stairs drawn where they carry at u ${u}, c ${c}`); }
  }
  for (const [q, what] of [[[6.1, 7.5], 'lion'], [[-6.1, 7.5], 'lion'], [[0, 25.4], 'Tell from the front'], [[0, 28.4], 'Tell from behind'], [[15, -0.1], 'wing'], [[0, 2.5], 'door']]) assert.ok(world.collide(...at(F, q), 0.3, 493.5).hit, what);
  // the laser: crest of the dome 522.0, wings 511…512, corner pavilions 515.6, chimneys 520.1
  near(peak(B, F, [3, -4], 1.5), 522.0, 0.3, 'crest of the dome'); near(peak(B, F, [0, -4], 1.5), 527.5, 0.5, 'its flagpole');
  for (const s of [-1, 1]) { near(drawn(B, ...at(F, [s * 15, -11.5]), 999), 512.1, 0.4, 'wing'); near(drawn(B, ...at(F, [s * 24.5, -13]), 999), 515.5, 0.4, 'pavilion'); near(peak(B, F, [s * 7.95, -16.5], 1.3), 520.1, 0.5, 'chimney'); }
});

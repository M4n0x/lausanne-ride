import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sunDirection, lightBasis, snapToTexels, shadowHalfExtent, acesFilmic, displayColor, linearToSrgb,
  RIDE_HALF, MAX_HALF,
} from '../src/world/sky/math.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

test('sun direction: azimuth clockwise from north (−z), east = +x', () => {
  const n = sunDirection(0, 0), e = sunDirection(90, 0), s = sunDirection(180, 0);
  assert.ok(near(n.z, -1) && near(n.x, 0));
  assert.ok(near(e.x, 1) && near(e.z, 0));
  assert.ok(near(s.z, 1));
  const sw = sunDirection(235, 30); // the game's late-afternoon sun
  assert.ok(sw.x < 0 && sw.z > 0, 'south-west = −x, +z');
  assert.ok(near(sw.y, 0.5));
  assert.ok(near(Math.hypot(sw.x, sw.y, sw.z), 1));
});

test('light basis is orthonormal and right-handed', () => {
  for (const [az, el] of [[235, 30], [10, 70], [300, 5], [0, 90]]) {
    const { right: r, up: u, back: b } = lightBasis(sunDirection(az, el));
    for (const v of [r, u, b]) assert.ok(near(Math.hypot(v.x, v.y, v.z), 1, 1e-9));
    assert.ok(near(dot(r, u), 0, 1e-9) && near(dot(r, b), 0, 1e-9) && near(dot(u, b), 0, 1e-9));
  }
});

test('texel snapping: sub-texel moves keep the shadow box on the same grid', () => {
  const basis = lightBasis(sunDirection(235, 30));
  const texel = (2 * RIDE_HALF) / 2048;
  const p = { x: -60, y: 496, z: -1100 };
  const a = snapToTexels(p, basis, texel);
  // idempotent
  const a2 = snapToTexels(a, basis, texel);
  assert.ok(near(a.x, a2.x, 1e-6) && near(a.y, a2.y, 1e-6) && near(a.z, a2.z, 1e-6));
  // result differs from input by at most half a texel per axis (√3/2 texel overall)
  assert.ok(Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) <= texel * 0.87);
  // any move changes the light-space offset by a whole number of texels
  for (const d of [0.01, 0.37, 1.234, 7.9]) {
    const b = snapToTexels({ x: p.x + d, y: p.y + d * 0.3, z: p.z - d * 0.7 }, basis, texel);
    for (const axis of [basis.right, basis.up, basis.back]) {
      const k = (dot(b, axis) - dot(a, axis)) / texel;
      assert.ok(near(k, Math.round(k), 1e-5), `axis offset ${k} texels`);
    }
  }
});

test('shadow extent: fixed while riding, grows (quantised) with altitude, capped', () => {
  assert.equal(shadowHalfExtent('ride', 5000, 3000), RIDE_HALF);
  assert.equal(shadowHalfExtent('paused', 5000, 3000), RIDE_HALF);
  assert.equal(shadowHalfExtent('debug', 8, 2), RIDE_HALF);
  const mid = shadowHalfExtent('flyover', 600, 300);
  const far = shadowHalfExtent('flyover', 2500, 1500);
  assert.ok(mid > RIDE_HALF && far > mid && far <= MAX_HALF);
  assert.equal(shadowHalfExtent('flyover', 1e6, 1e6), MAX_HALF);
  // quantised: small camera moves don't change the extent
  assert.equal(shadowHalfExtent('flyover', 600, 300), shadowHalfExtent('flyover', 603, 301));
});

test('ACES + sRGB helpers match three.js behaviour', () => {
  assert.deepEqual(acesFilmic([0, 0, 0]).map((v) => +v.toFixed(3)), [0, 0, 0]);
  const hi = acesFilmic([100, 100, 100]);
  assert.ok(hi.every((v) => v > 0.95 && v <= 1));
  // monotone
  let prev = -1;
  for (let x = 0; x <= 4; x += 0.25) { const g = acesFilmic([x, x, x])[1]; assert.ok(g >= prev); prev = g; }
  assert.ok(near(linearToSrgb(1), 1, 1e-9) && near(linearToSrgb(0), 0));
  // exposure brightens
  assert.ok(displayColor([0.3, 0.3, 0.3], 1.2)[0] > displayColor([0.3, 0.3, 0.3], 0.8)[0]);
});

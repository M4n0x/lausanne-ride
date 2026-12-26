// The sun's way through the afternoon (src/world/sky/day.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, SUN_START, SUN_END, sunAt, lateAfter, heldSun, through3, at3, skyKey, skyAt } from '../src/world/sky/day.js';

const deg = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;

test('the sun sinks steadily from the afternoon to the golden hour and never sets', () => {
  assert.ok(deg(sunAt(0), SUN_START) < 1e-4 && deg(sunAt(1), SUN_END) < 1e-4);
  let last = sunAt(0);
  for (let i = 1; i <= 100; i++) {
    const d = sunAt(i / 100);
    assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-12);
    assert.ok(d[1] < last[1], 'sinks');
    const step = deg(d, last);
    assert.ok(step > 0.3 && step < 0.6, `even steps: ${step.toFixed(3)}°`);
    last = d;
  }
  assert.ok(Math.asin(sunAt(1)[1]) * 180 / Math.PI > 10);
});

test('it takes the minutes set, never turns back, and arrives without a jolt', () => {
  const end = DAY.minutes * 60;
  assert.equal(lateAfter(0), 0);
  assert.equal(lateAfter(-5), 0);
  assert.equal(lateAfter(end), 1);
  assert.equal(lateAfter(end * 9), 1);
  for (let s = 1; s <= end; s++) assert.ok(lateAfter(s) >= lateAfter(s - 1));
  assert.ok(lateAfter(end) - lateAfter(end - 10) < 0.002);
});

test('?sun= holds it; without it, or with nonsense, it moves', () => {
  assert.equal(heldSun('golden'), 1);
  assert.equal(heldSun('start'), 0);
  assert.equal(heldSun('0.5'), 0.5);
  assert.equal(heldSun('7'), 1);
  for (const v of [null, undefined, '', 'moon']) assert.equal(heldSun(v), null);
});

test('the colour curve goes through its three points', () => {
  const a = [5, 4, 3], m = [4.5, 3.4, 2.4], b = [4, 2.5, 1], c = through3(a, m, b);
  for (const [t, want] of [[0, a], [0.5, m], [1, b]]) at3(c, t).forEach((x, i) => assert.ok(Math.abs(x - want[i]) < 1e-9));
});

test('a mixed sky is as good as a computed one; missing keys give null', async () => {
  const small = { viewerAltitude: 450, skyWidth: 48, skyHeight: 32 };
  const [a, b, real] = await Promise.all([skyKey(0.5, small), skyKey(0.75, small), skyKey(0.625, small)]);
  assert.equal(skyAt([a, b], 0.2), null);
  assert.equal(skyAt([a, b], 0.9), null);
  const mixed = skyAt([a, b], 0.625);
  const near = (p, q, tol, what) => p.forEach((x, i) => assert.ok(Math.abs(x - q[i]) <= tol * Math.max(...q), `${what} ${x} / ${q[i]}`));
  near(mixed.sunGround, real.sunGround, 0.02, 'sun');
  near(mixed.skyIrradiance, real.skyIrradiance, 0.02, 'sky light');
  for (const d of [[0, 1, 0], [real.sunDir[2], 0.05, -real.sunDir[0]], [-real.sunDir[0], 0.3, -real.sunDir[2]]]) {
    const l = Math.hypot(...d), u = d.map((x) => x / l);
    near(mixed.skyRadiance(u), real.skyRadiance(u), 0.05, 'sky');
  }
});

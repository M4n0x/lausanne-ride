// How often a picture is drawn (core/frame-rate.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameRate, createStillness } from '../src/core/frame-rate.js';

/** `s` seconds on a display of `hz`; `work` ms per picture (a refresh during it is missed). → the gaps between pictures in ms */
function pictures(hz, { s = 3, enough = 0, rate, work = 0, noise = 0 } = {}) {
  const f = createFrameRate({ rate }), at = [];
  let free = 0;
  for (let i = 0; i < hz * s; i++) {
    const t = 1000 + i * 1000 / hz + (noise ? Math.sin(i * 12.9) * noise : 0);
    if (t < free) continue;
    if (f.due(t, typeof enough === 'function' ? enough(t - 1000) : enough)) { at.push(t); free = t + work; }
  }
  return at.slice(1).map((t, i) => t - at[i]).slice(20);
}
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const fps = (...a) => Math.round(1000 / mean(pictures(...a)));

test('a 60 Hz display shows every picture, a 120 Hz one every second', () => {
  assert.equal(fps(60), 60);
  assert.equal(fps(120), 60);
  assert.equal(fps(240), 60);
  assert.equal(fps(60, { noise: 1 }), 60);
  assert.equal(fps(120, { noise: 0.8 }), 60);
});

test('about 60 a second at least in spite of the limit, and evenly spaced', () => {
  for (const hz of [50, 59.94, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360, 1000]) {
    const g = pictures(hz), n = 1000 / mean(g);
    assert.ok(n > Math.min(hz, 60 / 1.05) - 0.1 && n < 101, `${hz} Hz: ${n.toFixed(1)} fps`); // a refresh that ends 5 % late still counts
    assert.ok(Math.max(...g) - Math.min(...g) < 0.01, `${hz} Hz: uneven`);
  }
});

test('a picture that takes longer than a refresh is not punished twice', () => {
  assert.equal(fps(120, { work: 10 }), 60); // the refresh at 8.3 ms is missed, the one at 16.7 ms gets the next picture
  assert.equal(fps(120, { work: 20 }), 40); // drawn as soon as it can be
});

test('?fps=120 lifts the limit', () => assert.equal(fps(120, { rate: 120 }), 120));

test('fewer while paused or in the background, back at once', () => {
  assert.equal(fps(60, { enough: 30 }), 30);
  assert.equal(fps(120, { enough: 30 }), 30);
  assert.equal(fps(60, { enough: 8, s: 9 }), 9); // every seventh
  const f = createFrameRate(), at = [];
  for (let i = 0; i < 300; i++) if (f.due(i * 1000 / 60, i < 150 ? 8 : 0)) at.push(i);
  assert.ok(at.filter((i) => i < 150).length < 40);
  assert.equal(at.filter((i) => i >= 150).length, 150);
});

test('stillness: from the last move of the view or the last touch, and a slow drift is a move', () => {
  const s = createStillness(), view = (x) => Object.assign(new Float64Array(16), { 12: x });
  assert.equal(s.at(1000, view(5)), 0);
  assert.equal(s.at(4000, view(5)), 3000);
  s.touched(4500); assert.equal(s.at(5000, view(5)), 500);
  assert.equal(s.at(6000, view(5.2)), 0);
  let longest = 0; for (let t = 6000; t < 12000; t += 16) longest = Math.max(longest, s.at(t, view(5.2 + (t - 6000) * 1e-5)));
  assert.ok(longest < 200, `${longest} ms`);
});

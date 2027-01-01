// Two paths that ended at a wall (w31). (1) The ramp of concrete up to the lawn on the car park Mon-Repos: the path lay on the garden under it and ran against the car
// park's wall, 2.7 m under the terrace. (2) The Escaliers de Bel-Air: their lower flight ends under the terrace, at a covered stair the game does not have; drawn along the line of the map it went on through the terrace's
// wall, and its upper steps hung in the air. Heights: laser of 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';

const { world, heightfield: hf } = await loadWorld(), g = (x, z) => hf.getHeight(x, z);

/** Rides from a to b in steps of 0.1 m, `side` m left of the line: [m got, largest step, height at the end]. */
function ride([x, z], [p, q], y, side = 0) {
  const l = Math.hypot(p - x, q - z), u = [(p - x) / l, (q - z) / l]; let most = 0;
  for (let s = 0; s <= l; s += 0.1) { const at = [x + u[0] * s + u[1] * side, z + u[1] * s - u[0] * side], h = world.groundAt(...at, y).y; most = Math.max(most, Math.abs(h - y)); y = h; if (world.collide(...at, 0.3, y, {}).hit) return [s, most, y]; }
  return [l, most, y];
}
test('the ramp to the lawn on the car park Mon-Repos: a deck over the garden, one rides up it and on to the terrace', () => {
  const a = [418.6, -615.5], b = [432.8, -606.6], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (const side of [0, 0.3, -0.3]) { const [m, step, y] = ride(a, b, g(...a), side); assert.ok(m === l, `stopped after ${m.toFixed(1)} m of ${l.toFixed(1)}, ${side} m beside its middle, at ${y.toFixed(2)}`); assert.ok(step < 0.1, `a step of ${step.toFixed(2)} m`); assert.ok(Math.abs(y - 511.6) < 0.15, `ends at ${y.toFixed(2)}`); }
  const mid = [425.9, -610.9], top = world.groundAt(...mid, 511.2).y; assert.ok(Math.abs(top - 510.93) < 0.1, `half way up: ${top.toFixed(2)}`); assert.ok(top - g(...mid) > 1, `the garden under it: ${g(...mid).toFixed(2)}`);
  for (const s of [1, -1]) { const [m] = ride(mid, [mid[0] - 0.534 * 2 * s, mid[1] + 0.8455 * 2 * s], top); assert.ok(m > 0.3 && m < 0.8, `its parapet stops one after ${m.toFixed(1)} m`); }
});

test('Escaliers de Bel-Air: the lower flight has 16 steps, ends at the wall of the terrace and hangs nowhere', () => {
  const f = JSON.parse(fs.readFileSync(new URL('../public/data/stairs/stairs.json', import.meta.url))).flights.find((q) => q.id === 824827080); assert.ok(f, 'drawn along the line of the map');
  const y = f.y.filter((_, i) => i % 2); assert.ok(Math.abs(Math.max(...y) - 479.62) < 0.1 && Math.abs(Math.min(...y) - 476.85) < 0.1, `from ${Math.min(...y)} to ${Math.max(...y)}`); assert.equal(f.n.reduce((s, n) => s + n, 0), 16);
  for (const [x, z, h] of [[-739, -988, 476.9], [-738.95, -991, 477.57], [-738.8, -993, 478.5], [-738.75, -994.5, 479.24]]) { const y0 = g(x, z); assert.ok(Math.abs(y0 - h) < 0.3, `tread at ${z}: ${y0.toFixed(2)} instead of ${h}`); }
});

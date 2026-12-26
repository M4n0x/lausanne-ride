// w19: flights built by hand in pipeline/stairs/by_hand.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';

const W = await loadWorld();
for (const [id, name, steps, low, high] of [[316390413, 'Flon, beside the street over the passage', 26, 476.25, 479.8], [1338000728, 'Les Jordils, out of the subway', 17, 393.1, 396.05], [333344619, 'Bellefontaine, up to the square on the car park', 16, 483.2, 485.71]]) {
  test(`${name}: ${steps} steps, and nothing stands in the way`, () => {
    const f = W.heightfield.pits.flights.find((q) => q.id === id), g = {};
    assert.ok(f, 'the flight is there');
    assert.equal(f.n.reduce((a, b) => a + b, 0), steps);
    const at = (s) => { const p = f.at(s, 0, {}); return { ...p, y: W.world.groundAt(p.x, p.z, Infinity, g).y }; };
    const Y = [at(0.05).y, at(f.L - 0.05).y];
    assert.ok(Math.abs(Math.min(...Y) - low) < 0.1 && Math.abs(Math.max(...Y) - high) < 0.1, Y.map((y) => y.toFixed(2)).join(' to '));
    for (let s = 0.2; s < f.L - 0.5; s += 0.2) {
      const p = at(s), c = W.world.collide(p.x, p.z, 0.3, p.y, {});
      assert.ok(!c.hit || c.kind === 'tree', `${c.id} at ${s.toFixed(1)} m`);
      assert.ok(Math.abs(at(s + 0.2).y - p.y) < 0.25, `a ledge at ${s.toFixed(1)} m`);
    }
  });
}

test('Flon: at the foot of the 26 steps one turns left into the yard', () => {
  const f = W.heightfield.pits.flights.find((q) => q.id === 316390413);
  let y = f.height(9.6);
  for (let t = 0; t <= 2.6; t += 0.2) {
    const p = f.at(9.6, -t, {}), n = W.world.groundAt(p.x, p.z, y, {}).y;
    assert.ok(Math.abs(n - y) < 0.4 && !W.world.collide(p.x, p.z, 0.3, n, {}).hit, `${t.toFixed(1)} m out: from ${y.toFixed(2)} to ${n.toFixed(2)}`);
    y = n;
  }
});

test('Bellefontaine: the square is level right up to the last step, from the wall to the railing', () => {   // a cell the wall did not cross let the street's level in: a hole of 3 m
  const f = W.heightfield.pits.flights.find((q) => q.id === 333344619);
  for (const d of [0.15, 0.5, 0.9]) for (const t of [-0.6, 0, 0.8]) { const p = f.at(f.L + d, t, {}), y = W.world.groundAt(p.x, p.z, 486.6, {}).y; assert.ok(Math.abs(y - 485.71) < 0.15, `${d} m before it, ${t} m to the side: ${y.toFixed(2)}`); }
});

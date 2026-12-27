// w19: flights built by hand in pipeline/stairs/by_hand.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';

const W = await loadWorld();
for (const [id, name, steps, low, high] of [[316390413, 'Flon, beside the street over the passage', 26, 476.25, 479.8], [1338000728, 'Les Jordils, out of the subway', 17, 393.1, 396.05], [333344619, 'Bellefontaine, up to the square on the car park', 16, 483.2, 485.71],
  [120, 'Chemin des Falaises, the open upper part', 17, 588.9, 592.0], [303529829, 'Chemin de la Ficelle', 19, 416.95, 419.89], [1374931939, 'Vidy, down to the gallery', 20, 392.48, 395.49], [55419806, 'Ruelle du Grand-Pont', 34, 484.32, 492.4], [342363414, 'La Sallaz', 32, 576.04, 581.45],
  [411343384, 'La Borde, up from the path in the west', 50, 463.08, 471.6], [342150083, 'Escaliers des Grandes-Roches, the long one through the house', 58, 494.36, 504.03], [333880803, 'CHUV', 28, 519.85, 525.2], [130073013, 'Place Arlaud', 12, 498.04, 499.86]]) {
  test(`${name}: ${steps} steps, and nothing stands in the way`, () => {
    const f = W.heightfield.pits.flights.find((q) => q.id === id), g = {};
    assert.ok(f, 'the flight is there');
    assert.equal(f.n.reduce((a, b) => a + b, 0), steps);
    const at = (s) => { const p = f.at(s, 0, {}); return { ...p, y: W.world.groundAt(p.x, p.z, f.height(s) + 0.5, g).y }; };
    const Y = [f.height(0.05), f.height(f.L - 0.05)];      // (not the ground from above: a bridge lies over the foot at the Ruelle du Grand-Pont)
    assert.ok(Math.abs(Math.min(...Y) - low) < 0.1 && Math.abs(Math.max(...Y) - high) < 0.1, Y.map((y) => y.toFixed(2)).join(' to '));
    for (let s = 0.2; s < f.L - (f.shut ? 0.8 : 0.5); s += 0.2) {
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

// (w19, stairs2) the same eight: whoever comes to them or leaves them stands on level ground
for (const id of [303529829, 1374931939, 55419806, 342363414, 411343384, 342150083, 333880803, 130073013]) test(`flight ${id}: a level place before both ends`, () => {
  const f = W.heightfield.pits.flights.find((q) => q.id === id), low = f.height(0) < f.height(f.L) ? 1 : 2;
  for (const [end, s, d] of [[1, 0, -1], [2, f.L, 1]]) {
    if (f.shut & end) { assert.equal(end, low, 'only a gallery at the foot may be shut'); continue; }
    const y = f.height(s), a = f.at(s, 0, {}), b = f.at(s - d * 0.1, 0, {}), u = [(a.x - b.x) * 10, (a.z - b.z) * 10];
    for (let t = 0.2; t <= 1.01; t += 0.2) {
      const g = W.world.groundAt(a.x + u[0] * t, a.z + u[1] * t, y, {}).y;
      assert.ok(Math.abs(g - y) < 0.3, `${t.toFixed(1)} m before end ${end}: ${g.toFixed(2)}, the step ${y.toFixed(2)}`);
    }
  }
});

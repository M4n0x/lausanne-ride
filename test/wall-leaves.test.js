// Leaves on the walls (w36): the creepers before the Avenue Louis-Ruchonnet 3 stopped in straight upright lines, as high as the wall, where one entry of the list of walls ends and the next begins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, ShaderLib } from 'three';
import { buildWallArrays, leafEnds } from '../src/world/walls/index.js';
import { parseWalls } from '../src/world/walls/format.js';
import { THIN, weather } from '../src/world/walls/material.js';

/** A straight wall along x; `i`: tenths of its face under leaves, as photos show them. */
const wall = (x0, x1, more = {}) => ({ k: 'street', s: 1, m: 1, id: `w${x0}`, p: [x0, 0, 450, 456, x1, 0, 450, 456], ...more });
const parse = (...walls) => parseWalls({ walls });

test('leaves run on where two walls that have some meet; at every other end they stop', () => {
  assert.deepEqual(leafEnds(parse(wall(0, 10, { i: 6 }), wall(10, 20, { i: 4 }), wall(20, 30), wall(30, 40, { i: 9 }), wall(40.1, 50, { i: 2 }), wall(50, 60, { i: 0 }))),
    [[false, true], [true, false], [false, false], [false, true], [true, false], [false, false]]);
});

test('every corner of a wall\'s face knows how far it is to where its leaves stop', () => {
  for (const s of [1, -1]) {
    // the second one climbs over a metre at x = 14: it is drawn in two pieces (index.js stepped)
    const W = parse(wall(0, 10, { i: 6, s, p: [0, 0, 450, 456, 4, 0, 450, 456, 10, 0, 450, 456] }), wall(10, 20, { i: 3, s, p: [10, 0, 450, 456, 14, 0, 450, 456, 14.5, 0, 450, 458, 20, 0, 450, 458] })), a = buildWallArrays(W, () => 450.4), seen = new Set();
    for (let v = 0; v < a.position.length / 3; v++) {
      if (a.wall[3 * v + 1] < 0) continue; // (a coping, a cap, a back)
      const x = a.position[3 * v], first = a.wall[3 * v + 2] >= 8000, [from, to] = [a.ends[2 * v] / 100, a.ends[2 * v + 1] / 100]; seen.add(`${first ? 1 : 2}: ${x.toFixed(1)}`);
      if (first) { assert.ok(Math.abs(from - x) < 0.02, `side ${s}, at ${x}: ${from} m from the first end`); assert.ok(to > 50, `side ${s}, at ${x}: the leaves run on into the next wall`); }
      else { assert.ok(from > 50, `side ${s}, at ${x}: the leaves come out of the wall before`); assert.ok(Math.abs(to - (20 - x)) < 0.02, `side ${s}, at ${x}: ${to} m from the last end`); }
    }
    assert.deepEqual([...seen].sort(), ['1: 0.0', '1: 10.0', '1: 4.0', '2: 10.0', '2: 14.0', '2: 14.5', '2: 20.0']);
  }
});

test('leaves thin out over the last three metres and are gone at the end; farther in the wall looks as before', () => {
  const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, js = THIN.replace(/float (\w+)\(([^)]*)\) \{/g, (m, name, args) => `function ${name}(${args.replace(/float /g, '')}) {`);
  const { wThin, wCover } = new Function('smoothstep', `${js}\nreturn { wThin, wCover };`)(step), N = [0, 0.2, 0.5, 0.8, 1], rough = [-0.25, 0, 0.25];
  for (const n of N) {
    assert.equal(wThin(3.2, n), 1); assert.equal(wThin(90, n), 1); let last = 0; for (let far = 0; far <= 3.2; far += 0.1) { const t = wThin(far, n); assert.ok(t >= last); last = t; }
    for (const r of rough) for (const edge of [0, 0.5, 0.9, 1]) for (const reach of [0.1, 0.6, 1]) { assert.ok(wCover(edge, reach, wThin(0, n), r) <= 0.001, `a leaf at the very end (${edge}, ${reach}, ${r})`); assert.ok(Math.abs(wCover(edge, reach, 1, r) - (edge - (1 - reach) + r)) < 1e-9); }
  }
  // they do not stop on one upright line: where half of them are left moves by more than half a metre with the noise along the wall
  const half = N.map((n) => { let far = 0; while (wThin(far, n) < 0.5) far += 0.01; return far; }); assert.ok(Math.max(...half) - Math.min(...half) > 0.5, half.join(' '));
  const sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader }; weather(new MeshStandardMaterial(), { tile: 2.4, kind: 1 }).onBeforeCompile(sh);
  assert.match(sh.vertexShader, /attribute vec2 aEnds;[^]*vEnds = aEnds;/); assert.match(sh.fragmentShader, /wThin\(min\(vEnds\.x, vEnds\.y\)/); assert.match(sh.fragmentShader, /wCover\(edge, reach, thin,/);
});

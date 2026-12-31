// Window glass of the hero-palud models (w19, report 113, src/world/hero-palud/glass.js): every upright pane knows its own size, hotels have curtains, the far models keep their windows,
// and no pane is a black hole. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder, box, makeFrame, planeFan, archOutline } from '../src/world/hero-palud/geom.js';
import { panes, paneTone, glassShader } from '../src/world/hero-palud/glass.js';
import { flattenFar } from '../src/world/hero-palud/index.js';
import { KNOWN } from '../src/world/hero-palud/known.js';

const F = makeFrame([100, -50], [0.6, 0.8], [-0.8, 0.6]);
const make = (key, lod) => { const B = new Builder(); B.home = true; KNOWN[key].build(B, { lod }); B.F = null; return B; };

test('panes: two windows side by side are two panes, an arched one is one, a skylight is none', () => {
  const B = new Builder(); B.F = F; B.use('glass');
  box(B, F, 0, 1.2, 3, 5, 0, 0.02, [0, 0, 0], 'f'); B.pat = 2; box(B, F, 1.3, 2.5, 3, 5, 0, 0.02, [0, 0, 0], 'f'); B.pat = 1; planeFan(B, F, archOutline(4, 6, 1, 3, 10), 0, [0, 0, 0]); box(B, F, 0, 2, 9, 9.1, -3, 0, [0, 0, 0], 't');
  const { pane, room } = panes(B.parts.glass), at = (v) => [...pane.subarray(4 * v, 4 * v + 4)], near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} ${b}`);
  near(at(0)[2], 0.6); near(at(0)[3], 2); near(at(6)[2], 0.6); assert.equal(Math.floor(room[0]), 0); assert.equal(Math.floor(room[6]), 2); assert.notEqual(room[0], room[6] - 2);
  const arch = Array.from({ length: room.length - 18 }, (_, i) => i + 12); for (const v of arch) { near(at(v)[2], 1); near(at(v)[3], 3); assert.equal(room[v], room[12]); assert.ok(Math.abs(at(v)[0]) <= 1.0001 && at(v)[1] >= -1e-4 && at(v)[1] <= 3.0001); }
  for (let v = room.length - 6; v < room.length; v++) assert.equal(at(v)[3], 0, 'lies flat');
});

test('the shader finds its places in the standard material of this three.js', async () => {
  const THREE = await import('three'), m = new THREE.MeshStandardMaterial(), { vertexShader, fragmentShader } = THREE.ShaderLib.standard, sh = { vertexShader, fragmentShader, uniforms: {} };
  glassShader(m); m.onBeforeCompile(sh); assert.ok(/attribute vec4 pane/.test(sh.vertexShader) && /vGN = /.test(sh.vertexShader));
  for (const s of ['hgRoom(p, d, s, r)', 'vec3 tilt', 'material.specularColorBlended = vec3(', 'reflectedLight.indirectSpecular *=']) assert.ok(sh.fragmentShader.includes(s), s);
});

// (0.04 of the light in its weakest colour; the plain glass before w19 gave 0.02)
for (const key of Object.keys(KNOWN)) test(`${key}: no black pane near or far, the far windows are panes too`, () => {
  const M = make(key, 'near').parts, near = M.glass, w = near ? panes(near) : { room: [] }; let up = 0;
  if (!near) { // clear panes only (Rue du Grand-Pont 1): behind every one of them stands a lit room
    const P = M.pane.pos, back = M.paint, lit = []; for (let i = 0; i < back.pos.length; i += 9) if (Math.max(...back.col.slice(i, i + 3)) > 0.04) lit.push([0, 1, 2].map((k) => (back.pos[i + k] + back.pos[i + k + 3] + back.pos[i + k + 6]) / 3));
    for (let i = 0; i < P.length; i += 9) { up += 3; const c = [0, 1, 2].map((k) => (P[i + k] + P[i + k + 3] + P[i + k + 6]) / 3); assert.ok(lit.filter((q) => Math.hypot(q[0] - c[0], q[2] - c[2]) < 3.5 && Math.abs(q[1] - c[1]) < 1.6).length > 4, `nothing lit behind the pane at ${c.map((v) => v.toFixed(1))}`); }
  }
  for (let v = 0; v < w.room.length; v++) { if (w.pane[4 * v + 3] < 0.25) continue; up++; const t = paneTone([0, 1, 2].map((k) => near.col[3 * v + k])); assert.ok(t > 0.04, `tone ${t.toFixed(3)}`); }
  assert.ok(up > 12, `${up} corners of panes`);
  const B = make(key, 'far'), had = B.parts.glass ? panes(B.parts.glass).pane.filter((h, i) => i % 4 === 3 && h > 0.25).length : 0, S = flattenFar(B).parts.stone; let n = 0;
  S.pat.forEach((p, v) => { if (p !== 16) return; n++; const x = S.uv[2 * v] % 1, y = S.uv[2 * v + 1] % 2; assert.ok(x > 0 && x < 1 && y > -1e-4 && y < 1, `${x} ${y}`); });
  assert.equal(n, had); assert.equal(S.uv.length / 2, S.pat.length);
});

test('hotels have curtains, the opera has none', () => {
  const kinds = (key, home) => { const B = new Builder(); B.home = home; KNOWN[key].build(B, { lod: 'near' }); return new Set(Array.from(panes(B.parts.glass).room, Math.floor)); };
  assert.ok(kinds('savoy', true).has(1)); assert.ok(kinds('palace', true).has(1)); assert.deepEqual([...kinds('opera', false)], [0]);
});

// Ground PBR sets + shader contract (owner: terrain/ground agent). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GROUND_LAYERS, groundUniforms, patchGroundMaterial } from '../src/world/terrain/ground-shader.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'data', 'materials');

test('ground: every layer set exists, is CC0 and within budget', () => {
  assert.equal(GROUND_LAYERS.length, 7); // uPbrMean[7] / uPbrScale[7] / uPbrHue[7] in the shader
  let total = 0;
  for (const l of GROUND_LAYERS) {
    const dir = path.join(ROOT, l.set);
    for (const f of ['albedo.webp', 'normal.webp', 'orm.webp', 'source.json']) {
      assert.ok(fs.existsSync(path.join(dir, f)), `${l.set}/${f}`);
    }
    const src = JSON.parse(fs.readFileSync(path.join(dir, 'source.json'), 'utf8'));
    assert.equal(src.license, 'CC0-1.0', `${l.set} licence`);
    assert.ok(src.url && src.source, `${l.set} source`);
    assert.ok(src.sizeM > 0.5 && src.sizeM < 10, `${l.set} sizeM`);
    assert.equal(src.meanAlbedoLinear?.length, 3);
    const bytes = fs.readdirSync(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
    assert.ok(bytes <= 1.2 * 1024 * 1024, `${l.set} ${bytes} B > 1.2 MB`);
    total += bytes;
  }
  assert.ok(total <= 4 * 1024 * 1024, `ground sets ${total} B > 4 MB`);
});

test('ground: shader patch is well-formed and keyed per variant', () => {
  const THREE = { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } set() { return this; } },
    Vector4: class { constructor(...a) { this.a = a; } } };
  const u = groundUniforms(THREE);
  for (const k of ['uPbr', 'uPbrAlb', 'uPbrNrm', 'uPbrOrm', 'uPbrMean', 'uPbrScale', 'uPbrHue', 'uGround']) assert.ok(k in u, k);
  assert.equal(u.uPbr.value, 0, 'procedural until the sets load');
  const keys = new Set();
  for (const near of [true, false]) {
    const m = patchGroundMaterial({}, u, { near });
    keys.add(m.customProgramCacheKey());
    const sh = {
      uniforms: {}, defines: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>',
    };
    m.onBeforeCompile(sh);
    assert.ok(!sh.fragmentShader.includes('#include <map_fragment>\n#include <roughnessmap'), 'map body injected');
    assert.ok(sh.fragmentShader.includes('gTap('), 'PBR taps present');
    assert.ok(sh.fragmentShader.includes('roughnessFactor = mix(roughnessFactor, gRough, gRoughK)'));
    assert.equal('TERR_NEAR' in sh.defines, near);
    // GLSL sanity: balanced braces and parentheses
    for (const [a, b] of [['{', '}'], ['(', ')']]) {
      assert.equal(sh.fragmentShader.split(a).length, sh.fragmentShader.split(b).length, `unbalanced ${a}${b}`);
    }
  }
  assert.equal(keys.size, 2);
});

// Ground PBR sets + shader contract (owner: terrain/ground agent). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GROUND_LAYERS, groundTurns, groundUniforms, patchGroundMaterial } from '../src/world/terrain/ground-shader.js';
import { intoAlpha } from '../src/core/pbr-arrays.js';

const THREE = { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } set() { return this; } },
  Vector4: class { constructor(...a) { this.a = a; } } };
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
  const u = groundUniforms(THREE);
  for (const k of ['uPbr', 'uPbrAlb', 'uPbrNrm', 'uPbrTurn', 'uPbrMean', 'uPbrScale', 'uPbrHue', 'uGround']) assert.ok(k in u, k);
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

// The light preset compiles the shader without TERR_NEAR: names declared only inside that block drew no ground at all (w15).
test('ground: every shader variant declares the names it uses', () => {
  const preprocess = (src, defines) => {
    const out = [], on = [true];
    for (const line of src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n')) {
      const m = line.match(/^\s*#\s*(ifdef|ifndef|if|else|endif)\b\s*(\w*)(.*)/);
      if (!m) { if (on.every(Boolean)) out.push(line); continue; }
      if (m[1] === 'ifdef') on.push(m[2] in defines);
      else if (m[1] === 'ifndef') on.push(!(m[2] in defines));
      else if (m[1] === 'if') {
        const e = (m[2] + m[3]).replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, n) => String(n in defines))
          .replace(/\bNUM_DIR_LIGHTS\s*>\s*0\b/g, 'true'); // three.js puts the number in; the game always has its sun
        assert.match(e, /^[\s()!&|a-z]+$/, `a condition this test cannot read: ${line}`);
        on.push(e.split('||').some((o) => o.split('&&').every((x) => (x.includes('!') ? !x.includes('true') : x.includes('true')))));
      }
      else if (m[1] === 'else') on.push(!on.pop());
      else on.pop();
    }
    return out.join('\n');
  };
  const u = groundUniforms(THREE);
  for (const near of [true, false]) for (const holes of [true, false]) {
    const m = patchGroundMaterial({ userData: { holes } }, u, { near });
    const sh = { uniforms: {}, defines: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    m.onBeforeCompile(sh);
    const code = preprocess(sh.fragmentShader, sh.defines);
    const declared = [...code.matchAll(/^\s*uniform[^;]*;|#define\s+\w+/gm)].join('\n');
    const word = (n) => new RegExp(`\\b${n}\\b`);
    const missing = [...Object.keys(sh.uniforms), 'HOLE_MAX'].filter((n) => word(n).test(code) && !word(n).test(declared));
    assert.deepEqual(missing, [], `near=${near} holes=${holes}`);
  }
});

test('ground: every layer has its nine variations (rotation, offset), none like its neighbour', () => {
  const t = groundTurns(GROUND_LAYERS.length);
  assert.equal(t.length, 63);   // uPbrTurn[63] in the shader
  assert.equal(groundUniforms(THREE).uPbrTurn.value.length, 63 * 4);
  t.forEach(([c, s, x, z], i) => {
    assert.ok(Math.abs(c * c + s * s - 1) < 1e-9 && x >= 0 && x <= 9 && z >= 0 && z <= 9, `${i}`);
    if (i % 9) assert.ok(Math.hypot(x - t[i - 1][2], z - t[i - 1][3]) > 0.05, `${i} like ${i - 1}`);
  });
});

test('PBR arrays: a channel of one picture goes into the alpha of another', () => {
  assert.deepEqual([...intoAlpha(new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255]), [10, 20, 30, 255, 40, 50, 60, 255], 1)], [1, 2, 3, 20, 4, 5, 6, 50]);
});

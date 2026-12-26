// Sky visibility map (src/world/sky/visibility.js): the shader hook-up; the map itself is built on the GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { skyVisTexture, SKY_VIS_PARS, createSkyVisibility } from '../src/world/sky/visibility.js';
import { cityAmbient } from '../src/world/sky/chunks.js';

test('sky visibility: every standard material shares the one texture', () => {
  for (const k of ['standard', 'physical']) {
    const u = THREE.UniformsUtils.clone(THREE.ShaderLib[k].uniforms);
    assert.equal(u.uSkyVis.value, skyVisTexture, k); // a clone would never see the map
  }
  assert.equal(THREE.ShaderLib.lambert.uniforms.uSkyVis, undefined);
});

test('sky visibility: open sky everywhere until the map is built', () => {
  const [ground, ...open] = [...skyVisTexture.image.data].map((v) => THREE.DataUtils.fromHalfFloat(v));
  assert.equal(ground, 0);
  assert.deepEqual(open, [1, 1, 1]);
});

test('sky visibility: the light chunk scales sky, bounce and reflections with it', () => {
  const s = cityAmbient(THREE.ShaderChunk.lights_fragment_maps, { floor: 0.12, wall: 0.95, ground: 0.55 });
  assert.ok(s, 'three changed lights_fragment_maps');
  assert.match(s, /float skyV = skyVisibility\(/);
  assert.match(s, /radiance \+= iblRadiance \* skyOpen;/);
  assert.match(s, /skyIblIrr \* mix\( 0\.12\d*, 1\.0, skyV \)/);
  assert.match(s, /0\.95\d* \* skyWalls \+ 0\.55\d* \* skyFloor/);
  assert.match(SKY_VIS_PARS, /float skyVisibility\( vec3 wp, vec3 wn \)/);
  // only where the uniform exists and the fog chunk provides the world position
  assert.equal((s.match(/#if defined\( STANDARD \) && defined\( USE_FOG \)/g) || []).length, 1);
  assert.ok(SKY_VIS_PARS.trim().startsWith('#if defined( STANDARD ) && defined( USE_FOG )'));
});

test('the golden hour: a low sun in the west, and a weaker, warmer light from the town around', async () => {
  const plain = THREE.ShaderChunk.lights_fragment_maps; // the sky layer replaces it when it is imported
  const { SKY } = await import('../src/world/sky/index.js');
  const { BOUNCE_TINT } = await import('../src/world/sky/chunks.js');
  assert.ok(SKY.elevation > 8 && SKY.elevation < 18 && SKY.azimuth > 260 && SKY.azimuth < 300);
  const tint = (chunk) => /skyFloor \) \* vec3\(([^)]*)\)/.exec(chunk)[1].split(',').map(Number), at = { floor: 0.12, wall: 0.95, ground: 0.55 };
  assert.deepEqual(tint(cityAmbient(plain, at)), BOUNCE_TINT);
  const [r, , b] = tint(THREE.ShaderChunk.lights_fragment_maps); // as the game installed it
  assert.ok(r < BOUNCE_TINT[0] * 0.6 && r > BOUNCE_TINT[0] * 0.35, `red ${r}`);
  assert.ok(r / b > (BOUNCE_TINT[0] / BOUNCE_TINT[2]) * 1.3, `warmer: ${r} / ${b}`);
});

test('sky visibility: a failing GPU pass leaves the open sky and stops trying', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const next = createSkyVisibility({ renderer: { getRenderTarget: () => null, setRenderTarget() {}, autoClear: true }, scene: null });
    assert.equal(next(), true);
    assert.equal(next(), true);
  } finally { console.warn = warn; }
  assert.equal(skyVisTexture.image.width, 1);
});

test('sky visibility: when drawing the town from above fails, the shadow maps go on (w19: one mesh gone meanwhile, and there were no shadows any more)', async () => {
  const THREE = await import('three'), { createSkyVisibility } = await import('../src/world/sky/visibility.js');
  const scene = new THREE.Scene(), layer = new THREE.Group(); layer.name = 'layer:terrain'; layer.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial())); scene.add(layer);
  let drawn = 0;
  const renderer = { autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: false }, getRenderTarget: () => null, setRenderTarget() {}, getContext: () => ({ clearBufferfv() {} }), render() { drawn++; throw new Error('gone'); } };
  const warn = console.warn; let said = 0; console.warn = () => { said++; };
  try { const next = createSkyVisibility({ renderer, scene, layers: {} }); for (let k = 0; k < 40 && !next(); k++); } finally { console.warn = warn; }
  assert.ok(drawn > 0 && said === 1);
  assert.deepEqual([renderer.autoClear, renderer.shadowMap.autoUpdate], [true, true]);
});

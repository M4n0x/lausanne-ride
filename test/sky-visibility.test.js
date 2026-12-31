// Sky visibility map (src/world/sky/visibility.js): the shader hook-up; the map itself is built on the GPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { skyVisTexture, SKY_VIS_PARS, HORIZON_FRAG, createSkyVisibility } from '../src/world/sky/visibility.js';
import { roomEdges, roomLight, roomShare } from '../src/world/sky/rooms.js';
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
  assert.match(s, /radiance \+= mix\( iblRadiance \* skyOpen, /);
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

test('rooms: a hall that a layer names has a light of its own, inside of its four walls (w29: rider and people were black in the station)', () => {
  const ring = [[-400, -350], [-372, -344], [-376, -324], [-404, -330]], turned = [[10, 10], [10, 40], [30, 40], [30, 10]], R = roomEdges({ terrain: {}, none: null, gare: { rooms: [{ ring, light: 1 }] }, other: { rooms: [{ ring: turned, light: 0.4 }] } });
  assert.deepEqual(R.light, [1, 0.4]); assert.equal(R.edges.length, 8);
  const inside = (k, x, z) => Math.min(...R.edges.slice(4 * k, 4 * k + 4).map(([a, b, c]) => a * x + b * z - c));
  assert.ok(Math.abs(inside(1, 20, 15) - 5) < 1e-9 && Math.abs(inside(1, 20, 25) - 10) < 1e-9 && Math.abs(inside(1, 33, 25) + 3) < 1e-9, 'metres from the nearest wall'); assert.ok(inside(0, -388, -337) > 8 && inside(0, -388, -352) < 0 && inside(0, -370, -330) < 0);
  assert.throws(() => roomEdges({ a: { rooms: [{ ring: ring.slice(1), light: 1 }] } })); assert.deepEqual(roomEdges(undefined), { edges: [], light: [], tops: [] });
});

test('rooms: the map marks them with a minus, and there the light chunk takes their light instead of the sky\'s', () => {
  assert.match(HORIZON_FRAG, /vis\.xy = mix\( vis\.xy, vec2\( - uLight\[ r \] \)/); assert.ok(HORIZON_FRAG.indexOf('uLight[ r ]') < HORIZON_FRAG.indexOf('float hr = '), 'before the roof over them is worked out, which stays as bright as it was');
  assert.match(SKY_VIS_PARS, /if \( v < 0\.0 \) return max\( v, - 1\.0 \)/);
  const s = cityAmbient(THREE.ShaderChunk.lights_fragment_maps.includes('skyRoom') ? 'irradiance += getIBLIrradiance( geometryNormal );' : THREE.ShaderChunk.lights_fragment_maps, { floor: 0.12, wall: 0.95, ground: 0.55 }), m = /, vec3\( ([\d., ]+) \) \* \( ([\d.]+) \+ ([\d.]+) \* skyN\.y \), skyRoom \)/.exec(s); assert.ok(m, 'the light of the room in the chunk');
  const tint = m[1].split(',').map(Number); for (const n of [[0, 1, 0], [0.6, 0, 0.8], [0, -1, 0]]) roomLight(n).forEach((x, i) => assert.ok(Math.abs((tint[i] * (Number(m[2]) + Number(m[3]) * n[1])) / Math.PI - x) < 1e-3, 'the shader and hall-light.js speak of the same light')); assert.ok(s.indexOf('skyV = max( skyV, 0.0 )') > s.indexOf('skyRoom = clamp( - skyV, 0.0, 1.0 )'));
});

test('rooms: glass and steel in one mirror its walls, not the evening sky over the town (the panes round the stair of pavilion c glowed yellow)', () => {
  const plain = 'irradiance += getIBLIrradiance( geometryNormal );\n#endif\nradiance += iblRadiance;', s = cityAmbient(plain, { floor: 0.12, wall: 0.95, ground: 0.55 }), m = /radiance \+= mix\( iblRadiance \* skyOpen, vec3\( ?([\d., ]+?) ?\), skyRoom \);/.exec(s); assert.ok(m, 'the mirrored room in the chunk');
  m[1].split(',').map(Number).forEach((x, i) => { const wall = roomLight([1, 0, 0])[i]; assert.ok(x > 0.35 * wall && x < 0.8 * wall, `${x} beside a white wall of ${wall.toFixed(3)}`); });
  assert.ok(/^float skyOpen = 1\.0, skyRoom = 0\.0;/.test(s), 'known to both halves of the chunk, and nothing where there is no map');
});

test('rooms: the pass over the map gets them, and without any it runs as before', () => {
  const quiet = console.warn, run = (layers) => {
    const scene = new THREE.Scene(), layer = new THREE.Group(); layer.name = 'layer:terrain'; layer.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial())); scene.add(layer); const seen = [], said = []; let target = null; console.warn = (...a) => { said.push(a.join(' ')); };
    const renderer = { autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: false }, getRenderTarget: () => target, setRenderTarget(t) { target = t; }, getContext: () => ({ clearBufferfv() {} }), render(o) { o.traverse((m) => { if (m.material?.name === 'sky:horizon') seen.push(m.material); }); }, copyTextureToTexture() { seen.push('copy'); } };
    try { const next = createSkyVisibility({ renderer, scene, layers }); for (let k = 0; k < 40 && !next(); k++); } finally { console.warn = quiet; } assert.deepEqual(said, []); assert.equal(seen.at(-1), 'copy'); return seen[0];
  };
  const m = run({ gare: { rooms: [{ ring: [[0, 0], [9, 0], [9, 9], [0, 9]], light: 0.7 }] } }); assert.equal(m.defines.ROOMS, 1); assert.deepEqual(m.uniforms.uLight.value, [0.7]); assert.equal(m.uniforms.uEdges.value.length, 4); assert.equal(run({}).defines.ROOMS, 0);
});
test('rooms: how far the camera is in one, for the exposure: all of it a few metres behind the door, nothing in the street or over the roof (w29)', () => {
  const R = roomEdges({ gare: { rooms: [{ ring: [[0, 0], [30, 0], [30, 20], [0, 20]], light: 1, top: 470 }, { ring: [[80, 0], [90, 0], [90, 20], [80, 20]], light: 1, top: 460 }] } });
  assert.equal(roomShare(R, 15, 449, 10), 1); assert.equal(roomShare(R, 85, 449, 10), 1); for (const p of [[15, 449, -3], [50, 449, 10], [15, 480, 10], [85, 465, 10]]) assert.equal(roomShare(R, ...p), 0, `${p}`);
  const door = [0, 0.5, 1, 2, 3, 5].map((z) => roomShare(R, 15, 449, z)); assert.ok(door.every((v, k) => !k || v >= door[k - 1]) && door[0] === 0 && door[2] > 0 && door[2] < 1 && door[5] === 1, `${door.map((v) => v.toFixed(2))}`);
  assert.equal(roomShare(roomEdges({}), 0, 0, 0), 0);
});

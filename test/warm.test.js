// No shader program after start-up: core/pbr.js pbrMaps(), core/warm.js, core/upload.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { pbrMaps, PBR_SLOTS } from '../src/core/pbr.js';
import { depthFor, onePass, variantOf } from '../src/core/warm.js';
import { shareImage, turn } from '../src/core/upload.js';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const files = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => f.split(path.sep).join('/'));

test('no material gains its first map after start-up (use pbrMaps)', () => {
  // `Object.assign(material, set.maps)` or `m.normalMap = r.maps…` followed by needsUpdate links a second program while drawing
  const late = /Object\.assign\(\s*\w+\s*,\s*(?:\w+\.maps|\{\s*map\b|maps\b)|\.(?:map|normalMap|roughnessMap|metalnessMap|aoMap)\s*=\s*\w+\.maps\./;
  const bad = files.filter((f) => f !== 'core/pbr.js' && late.test(fs.readFileSync(SRC + f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('pbrMaps: every slot is filled at once and the material keeps its version', async () => {
  const m = new THREE.MeshStandardMaterial();
  const v = m.version;
  await pbrMaps(null, m, 'facade-molasse', { channel: { aoMap: 1 } }); // in Node the set never comes: neutral maps stay
  for (const k of PBR_SLOTS) assert.ok(m[k]?.isTexture, k);
  assert.equal(m.version, v);
  assert.equal(m.aoMap.channel, 1);
  assert.equal(m.map.channel, 0);
  assert.equal(m.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(m.normalMap.colorSpace, THREE.NoColorSpace);
  assert.deepEqual([...m.map.image.data], [255, 255, 255, 255]);
  assert.deepEqual([...m.normalMap.image.data], [128, 128, 255, 255]);
  const only = new THREE.MeshStandardMaterial();
  pbrMaps(null, only, 'x', { slots: ['normalMap'], start: false });
  assert.equal(only.map, null);
  assert.ok(only.normalMap);
});

test('shadow casters: architecture casts with both sides, the lit ones pushed back (w16)', () => {
  const g = new THREE.BoxGeometry(), layer = new THREE.Group(), std = (o) => new THREE.MeshStandardMaterial(o);
  layer.name = 'layer:buildings';
  const wall = new THREE.Mesh(g, std({ side: THREE.DoubleSide })), fence = new THREE.Mesh(g, std({ map: new THREE.Texture(), alphaTest: 0.5 }));
  layer.add(new THREE.Group().add(wall, fence));
  const d = depthFor(wall);
  assert.equal(d.side, THREE.DoubleSide);
  assert.equal(wall.material.shadowSide, THREE.DoubleSide); // three.js sets the side from here at every draw
  assert.ok(d.polygonOffset && d.polygonOffsetFactor > 0 && d.polygonOffsetUnits > 0);
  assert.equal(depthFor(fence).polygonOffset, false);
  assert.equal(depthFor(new THREE.Mesh(g, std({ side: THREE.DoubleSide }))).polygonOffset, false); // a person, a car
});

test('shadow casters: one depth material per kind, with the settings three.js would use', () => {
  const g = new THREE.BoxGeometry(), std = (o) => new THREE.MeshStandardMaterial(o);
  const a = depthFor(new THREE.Mesh(g, std({}))), b = depthFor(new THREE.Mesh(g, std({ color: 1 })));
  assert.equal(a, b);
  assert.equal(a.side, THREE.BackSide); // front faces cast with their back
  assert.equal(depthFor(new THREE.Mesh(g, std({ side: THREE.DoubleSide }))).side, THREE.DoubleSide);
  assert.equal(depthFor(new THREE.Mesh(g, std({ side: THREE.DoubleSide, shadowSide: THREE.BackSide }))).side, THREE.BackSide);
  assert.notEqual(depthFor(new THREE.InstancedMesh(g, std({}), 2)), a);
  const map = new THREE.Texture(), leaf = depthFor(new THREE.Mesh(g, std({ map, alphaTest: 0.4 })));
  assert.equal(leaf.map, map);
  assert.equal(leaf.alphaTest, 0.4);
  assert.notEqual(leaf, depthFor(new THREE.Mesh(g, std({ map, alphaTest: 0.4 })))); // cut-outs read their own map
  assert.equal(depthFor(new THREE.Mesh(g, [std({}), std({})])), null); // several materials: three.js handles them
});

test('variantOf: what changes the program', () => {
  const g = new THREE.BoxGeometry(), m = new THREE.MeshStandardMaterial(), im = new THREE.InstancedMesh(g, m, 1);
  const before = variantOf(im);
  im.setColorAt(0, new THREE.Color());
  assert.notEqual(variantOf(im), before);
  assert.notEqual(before, variantOf(new THREE.Mesh(g, m)));
});

test('one shader per material: two-sided glass in one pass, no clipping planes (w19)', () => {
  const m = (o) => { const x = new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, ...o }); onePass(x); return x.forceSinglePass; };
  assert.equal(m({}), true);
  assert.equal(m({ depthWrite: true }), false); // there one side would hide the other
  assert.equal(m({ side: THREE.FrontSide }), false);
  assert.equal(m({ userData: { twoPasses: true } }), false);
  // a renderer or a material with clipping planes gets a second program for everything it draws
  assert.deepEqual(files.filter((f) => /clippingPlanes\s*[=:]/.test(fs.readFileSync(SRC + f, 'utf8'))), []);
});

test('shareImage: a clone does not ask for a second upload', () => {
  const t = new THREE.Texture({ width: 1, height: 1 });
  t.needsUpdate = true;
  const v = t.source.version, c = shareImage(t);
  assert.equal(c.source, t.source);
  assert.equal(t.source.version, v);
  assert.ok(c.version > 0);
});

test('uploads: 8.5 MB per frame, urgent ones first, big ones alone', async () => {
  const frames = [];
  let cb = null;
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (f) => { cb = f; };
  try {
    const order = [];
    const all = [[4e6, 'a'], [4e6, 'b'], [4e6, 'c'], [30e6, 'big'], [4e6, 'street', { first: true }]].map(([n, k, o]) => turn(n, o).then(() => order.push(k)));
    for (let i = 0; i < 6 && cb; i++) { const f = cb; cb = null; f(); await new Promise((r) => setImmediate(r)); frames.push(order.splice(0).join()); }
    await Promise.all(all);
    assert.deepEqual(frames.filter(Boolean), ['street,a', 'b,c', 'big']);
  } finally { globalThis.requestAnimationFrame = raf; }
});

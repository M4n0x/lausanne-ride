// The small display on the stem of the e-bike (src/player/display.js). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createBikeModel } from '../src/player/bike-model.js';
import { createCameraRig } from '../src/player/camera-rig.js';
import { bars, createReadout } from '../src/player/display.js';
import { parseRider } from '../src/player/rider/data.js';
import { speedKmh } from '../src/ui/format.js';

const DT = 1 / 60, load = () => parseRider(gunzipSync(readFileSync(new URL('../public/data/rider/rider.bin.gz', import.meta.url))));

test('display: the number of the panel on the screen, a moment later, and no more than five new ones a second', () => {
  const r = createReadout(); let drawn = 0, late = 0;
  for (let t = 0; t < 4; t += DT) { // 0 → 80 km/h in 4 s: a new number every 0.05 s
    const speed = (t / 4) * (80 / 3.6);
    if (r.step({ speed }, DT)) drawn++;
    late = Math.max(late, speedKmh(speed) - r.kmh);
  }
  assert.ok(drawn >= 15 && drawn <= 21, `${drawn} drawings in 4 s`);
  assert.ok(late <= 5, `${late} km/h behind`);
  for (let i = 0; i < 15; i++) r.step({ speed: 0 }, DT);
  assert.equal(r.kmh, 0, 'standing still it says so');
  drawn = 0; for (let i = 0; i < 120; i++) if (r.step({ speed: 0.01 }, DT)) drawn++;
  assert.equal(drawn, 0, 'nothing new, nothing drawn');
  r.step({ speed: -1.4 }, 1); assert.equal(r.kmh, 5, 'backwards reads like forwards');
  r.step({ speed: NaN }, NaN); r.step({}, 1); assert.equal(r.kmh, 0);
});

test('display: ten digits out of seven bars, no two alike; a third digit does not fit', () => {
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => bars(n).join('')); assert.equal(new Set(all).size, 10);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => bars(n).reduce((a, b) => a + b)), [6, 2, 5, 5, 4, 5, 6, 3, 7, 6]);
  assert.ok(bars(-1).every((b) => !b));
  const r = createReadout(); r.step({ speed: 40 }, 1); assert.equal(r.kmh, 99);
});

test('display: the sign of the e-assist comes and goes at once', () => {
  const r = createReadout();
  r.step({ speed: 5 }, 1); assert.equal(r.assist, false);
  assert.ok(r.step({ speed: 5, boosting: true }, DT)); assert.equal(r.assist, true);
  assert.ok(!r.step({ speed: 5, boosting: true }, DT));
  assert.ok(r.step({ speed: 5, boosting: false }, DT)); assert.equal(r.assist, false);
});

test('display: one screen on the bike, it turns with the handlebar, and is gone with the bike', () => {
  const m = createBikeModel(THREE), screen = m.object3D.getObjectByName('bike-display'), at = () => { m.object3D.updateMatrixWorld(true); return screen.getWorldPosition(new THREE.Vector3()); };
  assert.ok(screen?.isMesh && !screen.castShadow);
  m.update({ speed: 0.5 }, DT); const a = at(), up = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld);
  assert.ok(Math.abs(a.x) < 0.002, 'in the middle'); assert.ok(up.y > 0.5 && up.z > 0.5, `it looks up and back to the rider, ${up.toArray().map((v) => v.toFixed(2))}`);
  const side = () => { at(); return new THREE.Vector3(1, 0, 0).transformDirection(screen.matrixWorld); }, was = side();
  for (let i = 0; i < 30; i++) m.update({ speed: 0.5, steer: 1 }, DT); assert.ok(side().angleTo(was) > 0.3, 'it turns with the bar');
  m.dispose(); assert.equal(m.object3D.getObjectByName('bike-display'), undefined);
});

test('display: through the rider\'s eyes it is whole in the picture and large enough to see its number, on the flat, uphill, downhill and in a turn', () => {
  for (const [name, s] of Object.entries({ flat: {}, fast: { speed: 12 }, stand: { speed: 0, stopTimer: 5 }, up: { pitch: 0.12, slope: 0.12, pedalling: true }, down: { pitch: -0.12, slope: -0.12 }, turn: { steer: 0.5, lean: 0.25 } })) {
    const m = createBikeModel(THREE); m.rider.setModel(load()); m.rider.show();
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.06, 1e4), st = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, lean: 0, steer: 0, speed: 5, ...s };
    const rig = createCameraRig({ THREE, camera, scene: new THREE.Scene(), player: { model: m }, heightfield: { getHeight: () => 0 }, events: { emit() {}, on() {} }, state: 'ride' });
    rig.setMode('first'); for (let i = 0; i < 180; i++) { m.update(st, DT); rig.update(DT, st); }
    m.object3D.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const screen = m.object3D.getObjectByName('bike-display'), { width: w, height: h } = screen.geometry.parameters;
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3((x * w) / 2, (y * h) / 2, 0).applyMatrix4(screen.matrixWorld).project(camera));
    assert.ok(c.every((p) => p.z < 1 && Math.abs(p.x) < 0.9 && p.y > -1 && p.y < -0.5), `${name}: ${c.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)}`);
    const edge = (a, b) => Math.hypot((a.x - b.x) * 640, (a.y - b.y) * 360), wide = Math.min(edge(c[0], c[1]), edge(c[2], c[3])), tall = Math.min(edge(c[0], c[3]), edge(c[1], c[2]));
    assert.ok(wide > 38 && tall > 26, `${name}: ${wide.toFixed(0)} × ${tall.toFixed(0)} of 1280 × 720`);
    rig.dispose(); m.dispose();
  }
});

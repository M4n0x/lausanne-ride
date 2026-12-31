// What nobody can see of a street model costs nothing (w20): a face that lies wholly inside another solid part of it is left out (geometry.js showing()). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { showing, buildModel } from '../src/world/props/geometry.js';

const flat = (g) => (g.index ? g.toNonIndexed() : g);
const box = (w, h, d, x = 0, y = 0, z = 0) => flat(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
const left = (...parts) => showing(parts).map((g) => (g ? g.attributes.position.count / 3 : 0));

test('hidden faces: what lies wholly inside a solid part goes, what comes out of it stays', () => {
  assert.deepEqual(left(box(1, 1, 1), box(0.4, 0.4, 0.4)), [12, 0], 'a box in a box');
  assert.deepEqual(left(box(1, 1, 1), box(0.1, 2, 0.1, 0, 1)), [12, 10], 'a post in its block: only its foot is hidden');
  assert.deepEqual(left(box(1, 1, 1), box(1, 1, 1, 0.5)), [12, 12], 'two boxes that overlap: their faces come out');
  assert.deepEqual(left(box(1, 1, 1), box(0.4, 0.4, 0.4, 0, 0.3)), [12, 12 - 2], 'its lid lies in the lid of the big one: that stays');
  const ball = flat(new THREE.SphereGeometry(0.5, 12, 6)), limb = flat(new THREE.CylinderGeometry(0.1, 0.1, 1, 8, 1).translate(0, 0.5, 0));
  assert.ok(left(ball, limb)[1] === limb.attributes.position.count / 3 - 8, 'a limb out of a body loses the end inside');
});

test('hidden faces: one can look into what is open, hollow or bent', () => {
  const inner = box(0.2, 0.2, 0.2);
  assert.equal(left(flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true)), inner)[1], 12, 'a pipe without ends');
  assert.equal(left(flat(new THREE.TorusGeometry(0.5, 0.1, 6, 16)), inner)[1], 12, 'the hole of a ring');
  assert.equal(left(box(1, 1, 1).clone().scale(-1, 1, 1), inner)[1], 12, 'a room seen from within');
  const L = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]].map((p) => new THREE.Vector2(...p))), { depth: 1, bevelEnabled: false });
  assert.equal(left(flat(L), box(0.2, 0.2, 0.2, 1.5, 1.5, 0.5))[1], 12, 'the corner of an angle');
});

test('hidden faces: the models keep every attribute and their outline', () => {
  for (const name of ['totemPole', 'bookBooth', 'infoBoard', 'zoneGateL']) {
    const g = buildModel(name, true), n = g.attributes.position.count;
    for (const [k, a] of Object.entries(g.attributes)) { assert.equal(a.count, n, `${name}: ${k}`); assert.ok(a.array.every(Number.isFinite), `${name}: ${k}`); }
  }
  assert.ok(buildModel('totemPole', true).attributes.position.count / 3 < 1500, 'the carved heads of the totem pole overlap: a third of its faces were inside');
});

// Step 3: the riding pose as bone matrices, from the game's own solver: fit.py shapes the body and fits helmet and
// backpack in it (README.md).   node pipeline/rider/bind.mjs <work dir>   → <work>/rider.bind.json
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { createBikeModel } from '../../src/player/bike-model.js';

const work = process.argv[2], json = (f) => JSON.parse(readFileSync(`${work}/${f}`, 'utf8'));
const rest = { ...json('rider.rest.json'), grip: json('rider.grip.json') };
const run = (state, n = 240) => {
  const m = createBikeModel(THREE), S = m.setRider(rest), solve = S.update;
  let hands;
  S.update = (T) => { hands = T.hands; solve(T); };
  for (let i = 0; i < n; i++) m.update(state, 1 / 60);
  const out = S.M.map((x) => x.toArray()), reach = [...S.reach], roll = S.side.map((s) => s.roll), bar = hands.map((h) => h.toArray());
  m.dispose();
  return { out, reach, roll, bar };
};
const ride = { speed: 5, pedalling: false, pedalPhase: Math.PI / 2 };
const bind = run(ride);
const fmt = (a) => a.map((v) => v.toFixed(3)).join(' ');
for (const [name, s] of Object.entries({
  ride, climb: { ...ride, speed: 2, pedalling: true, slope: 0.15, boosting: true }, brake: { ...ride, braking: true },
  left: { ...ride, speed: 0.6, steer: -1 }, right: { ...ride, speed: 0.6, steer: 1 }, stop: { speed: 0, stopTimer: 5 }, push: { speed: 1, pushing: true },
})) { const r = run(s); console.log(name.padEnd(6), 'arm reserve', fmt(r.reach), 'forearm roll', fmt(r.roll)); }

// what the fingers and the trousers touch: triangles of the bike's own meshes
function triangles(m, mesh, bone, frame, keep = () => true) {
  const o = m.object3D.getObjectByName(mesh), g = o.geometry, ix = g.index.array, k = o.skeleton.bones.findIndex((b) => b.name === bone), out = [], v = new THREE.Vector3();
  o.skeleton.bones[k].updateMatrix();
  const M = new THREE.Matrix4().copy(frame).invert().multiply(o.skeleton.bones[k].matrix).multiply(o.skeleton.boneInverses[k]);
  for (let i = 0; i < ix.length; i += 3) {
    if (g.attributes.skinIndex.getX(ix[i]) !== k || !keep(v.fromBufferAttribute(g.attributes.position, ix[i]))) continue;
    for (let j = 0; j < 3; j++) out.push(...v.fromBufferAttribute(g.attributes.position, ix[i + j]).applyMatrix4(M).toArray().map((x) => +x.toFixed(5)));
  }
  return out;
}
const m = createBikeModel(THREE), S = m.setRider(rest), solve = S.update, I4 = new THREE.Matrix4();
let T;
S.update = (t) => { T = t; solve(t); };
for (let i = 0; i < 200; i++) m.update(ride, 1 / 60);
const saddle = triangles(m, 'bike-rubber', 'frame', I4, (v) => v.y > 0.86 && v.y < 0.99 && v.z > 0.15 && v.z < 0.5);
const steps = [0, 0.25, 0.5, 0.75, 1], blade = { L: [], R: [] };
const travel = () => { const t = Math.min(1, Math.max(0, (T.pull - 0.4) / 0.6)); return t * t * (3 - 2 * t); }; // as in bike-model.js
for (let i = 0; i < 20000 && blade.L.length < steps.length; i++) {
  const goal = steps[blade.L.length];
  if (goal ? travel() >= goal - 1e-4 : true) ['L', 'R'].forEach((s, k) => blade[s].push(triangles(m, 'bike-metal', `lever${s}`, T.hands[k])));
  m.update({ ...ride, braking: true }, 1 / 900);
}
for (let i = 0; i < 300; i++) m.update({ speed: 1, pushing: true }, 1 / 60);
writeFileSync(`${work}/rider.bind.json`, JSON.stringify({ rest, bind: bind.out, bar: bind.bar, blade, saddle, onSaddle: T.hands[1].toArray() }));

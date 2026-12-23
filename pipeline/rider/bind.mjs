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
writeFileSync(`${work}/rider.bind.json`, JSON.stringify({ rest, bind: bind.out, bar: bind.bar }));

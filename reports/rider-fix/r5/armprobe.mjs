// Right-arm points (elbow, upper-arm and forearm midpoints) in the torso frame, scored against the torso
// ellipse (+ margin): score < 1 = inside. Usage: node armprobe.mjs [model.js]
import * as T from 'three';
import fs from 'node:fs';
const file = process.argv[2] || 'src/player/bike-model.js';
const src = fs.readFileSync(file, 'utf8').replace("import { loadPbrSet } from '../core/pbr.js';", 'const loadPbrSet = () => null;');
const m = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).createBikeModel(T);
const b = (n) => m.object3D.getObjectByName(n);
const prof = [[0.045, 0.165, 0.105, 0.115], [0.1, 0.16, 0.108, 0.106], [0.18, 0.152, 0.11, 0.1], [0.26, 0.162, 0.12, 0.105], [0.34, 0.17, 0.125, 0.11], [0.41, 0.178, 0.112, 0.106], [0.445, 0.176, 0.094, 0.092]];
const at = (y) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < y) i++; const [y0, ...a] = prof[i], [y1, ...c] = prof[i + 1], t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))); return a.map((v, k) => v + (c[k] - v) * t); };
const score = (p, mg) => { if (p.y < 0.05 || p.y > 0.44) return 9; const [w, df, db] = at(p.y); return (p.x / (w + mg)) ** 2 + (p.z / ((p.z < 0 ? df : db) + mg)) ** 2; };
const report = (tag) => {
  m.object3D.updateMatrixWorld(true);
  const inv = b('torso').matrixWorld.clone().invert();
  const sho = b('upperR').getWorldPosition(new T.Vector3()), el = b('foreR').getWorldPosition(new T.Vector3());
  const wr = new T.Vector3(0, 0.075, -0.018).applyMatrix4(b('handR').matrixWorld);
  const pts = { elbow: [el, 0.04], upper: [sho.clone().lerp(el, 0.5), 0.04], fore: [el.clone().lerp(wr, 0.5), 0.032] };
  return tag + ' ' + Object.entries(pts).map(([k, [p, mg]]) => { const q = p.clone().applyMatrix4(inv); return `${k} ${score(q, mg).toFixed(2)} (${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)})`; }).join('  ');
};
for (const [n, st] of Object.entries({ stop: { stopTimer: 1 }, ride: { speed: 4.5, pedalling: true }, lock: { speed: 1, steer: 1, braking: true }, lockL: { speed: 1, steer: -1, braking: true } })) {
  for (let k = 0; k < 120; k++) m.update(st, 1 / 60);
  console.log(report(n));
}
for (const steer of [0, 1, -1]) {
  for (let k = 0; k < 150; k++) m.update({ steer, stopTimer: 1 }, 1 / 60);
  let worst = 9, line = '';
  for (let f = 0; f < 40; f++) { m.update({ steer, pushing: true, speed: 0.5 }, 1 / 60); const r = report('f' + f); const s = Math.min(...[...r.matchAll(/ (\d+\.\d+) /g)].map((x) => +x[1])); if (s < worst) { worst = s; line = r; } }
  console.log('dismount steer', steer, 'worst', worst.toFixed(2), '|', line);
  for (let k = 0; k < 60; k++) m.update({ steer, pushing: true, speed: 0.5 }, 1 / 60);
  console.log(report('push steer ' + steer));
  worst = 9; line = '';
  for (let f = 0; f < 40; f++) { m.update({ steer, stopTimer: 1 }, 1 / 60); const r = report('f' + f); const s = Math.min(...[...r.matchAll(/ (\d+\.\d+) /g)].map((x) => +x[1])); if (s < worst) { worst = s; line = r; } }
  console.log('remount steer', steer, 'worst', worst.toFixed(2), '|', line);
}

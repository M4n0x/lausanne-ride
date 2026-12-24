// Run from repo root with node. Rider setup and skinned vertex sampling from test/rider.test.js.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { createBikeModel } from '../../src/player/bike-model.js';
import { parseRider } from '../../src/player/rider/data.js';

const FILE = new URL('../../public/data/rider/rider.bin.gz', import.meta.url);
const load = () => parseRider(gunzipSync(readFileSync(FILE)));
const R = load(), B = R.rest.bones, I = Object.fromEntries(B.map((n, i) => [n, i]));

const RIDE = { speed: 5, pedalPhase: Math.PI / 2 };
const STATES = {
  ride: RIDE, brake: { ...RIDE, braking: true }, climb: { ...RIDE, speed: 2, pedalling: true, slope: 0.15, boosting: true },
  left: { ...RIDE, speed: 0.6, steer: -1 }, right: { ...RIDE, speed: 0.6, steer: 1 }, lean: { ...RIDE, speed: 12, steer: 0.4, lean: 0.5 },
};
/** A model with the rider on it, settled in a state; T = the last input of the solver. */
function rider(state, n = 180) {
  const m = createBikeModel(THREE);
  m.rider.setModel(load()); m.rider.show();
  const S = m.setRider(R.rest), solve = S.update, o = { m, S, T: null };
  S.update = (T) => { o.T = T; solve(T); };
  o.run = (s, k = n, dt = 1 / 60) => { for (let i = 0; i < k; i++) m.update(s, dt); return o; };
  return state ? o.run(state) : o;
}
const inv = R.bind.map((a) => new THREE.Matrix4().fromArray(a).invert());
/** Skinned vertices of the body, only those that belong to `bones` (weight > min). */
function skinned(S, bones, min = 0.5) {
  const { position: [p], skinIndex: [si], skinWeight: [sw] } = R.body.attributes, set = new Set(bones.map((b) => I[b]));
  const mats = S.M.map((m, i) => m.clone().multiply(inv[i])), out = [], v = new THREE.Vector3();
  for (let i = 0; i < p.length / 3; i++) {
    let own = 0;
    for (let k = 0; k < 4; k++) if (set.has(si[i * 4 + k])) own += sw[i * 4 + k] / 255;
    if (own < min) continue;
    const q = new THREE.Vector3();
    for (let k = 0; k < 4; k++) if (sw[i * 4 + k]) q.addScaledVector(v.fromArray(p, i * 3).applyMatrix4(mats[si[i * 4 + k]]), sw[i * 4 + k] / 255);
    out.push(q);
  }
  return out;
}
const finger = (s, f) => [`${s} Finger${f}`, `${s} Finger${f}1`, `${s} Finger${f}2`];
const o=rider(RIDE),{m,S}=o,get=n=>m.object3D.getObjectByName(n),V=(...v)=>new THREE.Vector3(...v),p=n=>S.p[I[n]],vec=(a,b)=>p(b).clone().sub(p(a)),deg=(a,b)=>+(a.angleTo(b)*180/Math.PI).toFixed(1),mm=v=>+(v*1000).toFixed(2),min=(a,f)=>mm(Math.min(...a.map(f))),max=(a,f)=>mm(Math.max(...a.map(f)));
function step(state,n=180){o.run(state,n);m.object3D.updateMatrixWorld(true)}
function pose(name){
 const info={};
 for(const s of ['L','R']){
 const k=s==='R'?1:0,g=o.T.hands[k].clone().invert(),arm=vec(s+' UpperArm',s+' Forearm'),fore=vec(s+' Forearm',s+' Hand'),leg=vec(s+' Thigh',s+' Calf'),shin=vec(s+' Calf',s+' Foot'),palm=vec(s+' Hand',s+' Finger2'),shoe=skinned(S,[s+' Foot',s+' Toe0']),ped=get('pedal'+s).matrix.clone().invert(),M=get('frame').parent.matrixWorld;
 const sole=shoe.map(v=>v.clone().applyMatrix4(ped)).filter(v=>Math.abs(v.x-(k?.03:-.03))<.05&&Math.abs(v.z)<.0425);
 info[s]=[deg(arm,fore),deg(fore,palm),mm(fore.length()-S.side[k].FA),deg(leg,shin),mm(S.side[k].ankle.distanceTo(p(s+' Foot'))),min(shoe,v=>v.applyMatrix4(M).y),min(sole,v=>v.y-.01),p(s+' Foot').toArray().map(mm)];
 }
 console.log(name,JSON.stringify(info),'hip',p('Pelvis').toArray().map(mm),'head',p('Head').toArray().map(mm),'eye',m.getEye().toArray().map(mm));
}
step({speed:1.3,pitch:.562,pushing:true},350);pose('steps');
for(let x of [-1,-.35,0,.3,.6,.9])for(let z of [-.4,0,.4,.8,1.1]){
 S.side[0].pushHint.set(x,-.6,z);
 const a=[];for(let pitch of [0,.2,.43,.562]){
 step({speed:1.3,pushing:true,pitch},150);
 const s='L',fore=vec(s+' Forearm',s+' Hand'),palm=vec(s+' Hand',s+' Finger2');
 a.push([deg(fore,palm),mm(fore.length()-S.side[0].FA),p('L Forearm').toArray().map(mm)]);
 }
 console.log(x,z,a.map(q=>q[0]).join(','), a[3][2]);
}
step(RIDE,500);
console.log('eye error',V(0,.1009555,-.087586).applyQuaternion(S.q[I.Head]).add(p('Head')).sub(m.getEye()).toArray().map(mm));
console.log('forearm',mm(S.side[0].FA));

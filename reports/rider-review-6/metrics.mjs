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
console.log(R.rest.bones, R.rest.joints[I.Head],R.rest.grip.wrist);
console.log('state L/R elbow wrist(middle MCP) stretch knee ankleError ground pedalSole ankleXYZ');
for(const [name,state] of Object.entries({...STATES,stop:{speed:0,stopTimer:1},push:{speed:1.3,pushing:true},incline:{speed:1.3,pushing:true,pitch:.43}})){step(state,350);pose(name)}
for(let i=0;i<8;i++){step({...RIDE,pedalling:true,pedalPhase:i*Math.PI/4});pose('pedal'+i)}
step(RIDE);
for(let i=1;i<=22;i++){step({...RIDE,speed:1,pushing:true},1);pose('off'+i)}
step({speed:0,stopTimer:1},300);
for(let i=1;i<=20;i++){step({speed:1,pedalling:true},1);pose('start'+i)}
function tris(mesh,bone,filter=()=>true){
 const obj=get(mesh),g=obj.geometry,ix=g.index.array,out=[],mat=get(bone).matrix.clone().multiply(obj.skeleton.boneInverses[obj.skeleton.bones.indexOf(get(bone))]);
 for(let i=0;i<Math.min(g.drawRange.count,ix.length);i+=3){
 if(obj.skeleton.bones[g.attributes.skinIndex.getX(ix[i])].name!==bone)continue;
 const vs=[0,1,2].map(j=>V().fromBufferAttribute(g.attributes.position,ix[i+j]).applyMatrix4(mat));
 if(filter(vs[0]))out.push(new THREE.Triangle(...vs));
 }
 if(bone.startsWith("lever")) for(let j of [0,420]){
 let ring=Array.from({length:10},(_,i)=>j?out[j+i*2].b:out[i*2].a);
 for(let i=1;i<9;i++)out.push(new THREE.Triangle(ring[0],ring[i],ring[i+1]));
 }
 return out;
}
function sdf(ts){
 const a=V(),b=V(),ray=new THREE.Ray(V(),V(.93,.157,.069).normalize());
 return pt=>{let d=Infinity,c=0;ray.origin.copy(pt);for(const t of ts){d=Math.min(d,t.closestPointToPoint(pt,a).distanceToSquared(pt));if(ray.intersectTriangle(t.a,t.b,t.c,false,b))c++}
 return Math.sqrt(d)*(c%2?-1:1)};
}
step(RIDE,320);
for(let i=0;i<=14;i++){
 if(i)step({...RIDE,braking:true},i===14?160:1);
 for(let k=0;k<2;k++){
 let s=k?'R':'L',gr=o.T.hands[k].clone().invert();
 const blade=tris('bike-metal','lever'+s),dist=sdf(blade);
 let fingers=[-1,0,1,2,3,4].map(f=>skinned(S,f===-1?[s+' Hand']:finger(s,f)));
 console.log('br',i,s,+o.T.pull.toFixed(3),'blade',blade.length, fingers.slice(2,5).map(v=>min(v,dist)),'grip',fingers.map(v=>min(v,x=>{x.applyMatrix4(gr);return Math.hypot(x.y,x.z)-.0165})));
 }
}
const seat=tris('bike-rubber','frame',v=>v.y>.88&&v.y<.97&&v.z>.18&&v.z<.48),ds=sdf(seat);
console.log('seat tris',seat.length);
for(let i=0;i<=22;i++){
 if(!i)step(RIDE,300);else step({...RIDE,pushing:true,speed:1},1);
 let pant=skinned(S,['Pelvis','L Thigh','R Thigh']).filter(v=>v.y>.85&&v.y<1.12&&Math.abs(v.x)<.1);
 let toe=skinned(S,['R Foot','R Toe0','R Calf']);
 let st=new THREE.Line3(V(0,.28,.12),V(0,.78,.275));
 console.log('walk',i,'seat gap',min(pant,ds),'seat tube R',min(toe,v=>st.closestPointToPoint(v,true,V()).distanceTo(v)-.0175),'hand-saddle',[-1,0,1,2,3,4].map(f=>min(skinned(S,f===-1?['R Hand']:finger('R',f)),ds)).join(','));
}
step({speed:1.3,pushing:true},150);
const cloud=[-1,0,1,2,3,4].map(f=>skinned(S,f===-1?['R Hand']:finger('R',f)).map(v=>v.toArray()));
const hd=o.T.hands[1];
console.log('push hand gap',cloud.map(points=>min(points,v=>ds(V(...v)))),'hand frame',hd.elements)

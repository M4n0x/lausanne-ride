import * as T from 'three';
const {createBikeModel}=await import(process.argv[2] ? 'data:text/javascript;base64,'+Buffer.from((await import('node:fs')).readFileSync(new URL(process.argv[2],import.meta.url),'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'')).toString('base64') : '../../src/player/bike-model.js');
const m=createBikeModel(T), root=m.object3D, b=n=>root.getObjectByName(n), V=(...a)=>new T.Vector3(...a);
for(const [n,st] of Object.entries({reverse:{speed:1,steer:-1,braking:true},stop:{stopTimer:1},ride:{speed:4.5,pedalling:true,slope:.0214},turn:{speed:5.28,steer:.65,pedalling:true,slope:-.007},push:{speed:1.3,pushing:true,pitch:.43},brake:{speed:1,steer:1,braking:true}})){
 for(let k=0;k<180;k++)m.update(st,1/60);
 root.updateMatrixWorld(true);
 const row=[];
 for(let S of ['L','R']){
  const h=b('hand'+S),e=b('fore'+S),a=b('upper'+S),t=b('torso'),w=V(0,.075,-.018).applyMatrix4(h.matrix),u=w.clone().sub(e.position);
  console.log(n,S,"fore in hand frame",u.clone().negate().normalize().applyQuaternion(h.quaternion.clone().invert()).toArray().map(x=>+x.toFixed(3)),"shoulder in hand frame",a.position.clone().applyMatrix4(h.matrix.clone().invert()).toArray().map(x=>+x.toFixed(3)));
  const d=V(0,1,0).applyQuaternion(h.quaternion), j=w.clone().sub(a.position).normalize(),m=w.clone().addScaledVector(d,.255),pr=v=>v.clone().sub(a.position).projectOnPlane(j);console.log(n,S,"elb",e.position.toArray().map(v=>v.toFixed(2)),"target",m.toArray().map(v=>v.toFixed(2)),"rotate", (180/Math.PI*pr(m).angleTo(pr(e.position))).toFixed(1),"floor",(180/Math.PI*Math.abs(d.angleTo(j)-u.clone().negate().angleTo(j))).toFixed(1));
  row.push({side:S,bend:+(180/Math.PI*u.angleTo(V(0,-1,0).applyQuaternion(h.quaternion))).toFixed(1),forearm:+(1000*u.length()).toFixed(1),shoulderOffset:+(1000*a.position.distanceTo(V(S==='L'?-.18:.18,.45,0).applyQuaternion(t.quaternion).add(t.position))).toFixed(1)})
 }
 console.log(n,row);
}
const g=b('bike-skin').geometry;
for(let S of ['L','R']){
 const id=b('bike-skin').skeleton.bones.indexOf(b('hand'+S)); let opposed=0,faces=0;
 const v=(n,i)=>V().fromBufferAttribute(g.attributes[n],i);
 for(let k=0;k<g.index.count;k+=3){
  const ix=Array.from(g.index.array.slice(k,k+3));
  if(ix.some(i=>g.attributes.skinIndex.getX(i)!==id||g.attributes.skinWeight.getX(i)!==1)) continue;
  const [a,b,c]=ix.map(i=>v('position',i));
  const n=b.sub(a).cross(c.sub(a));if(n.lengthSq()<1e-22)continue;
  faces++;if(n.dot(ix.reduce((acc,i)=>acc.add(v('normal',i)),V()))<0)opposed++;
 }
 console.log(S,faces,opposed);
}

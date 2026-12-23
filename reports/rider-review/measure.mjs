import * as T from 'three';
const {createBikeModel}=await import(process.argv[2]||'../../src/player/bike-model.js');
const m=createBikeModel(T), root=m.object3D, b=n=>root.getObjectByName(n), V=(...a)=>new T.Vector3(...a);
console.log(m.stats);
const states={rest:{},stop:{stopTimer:1},straight:{speed:5,pedalling:true},steer:{speed:3,steer:1,pedalling:true},lock:{speed:0,steer:1},brake:{speed:1,braking:true,steer:1},walk:{speed:1,pitch:.32,pushing:true},walkL:{speed:1,pitch:.32,pushing:true,steer:-1},walkR:{speed:1,pitch:.32,pushing:true,steer:1}};
const round=x=>+x.toFixed(1);
for (const [name,state] of Object.entries(states)) {
 for(let i=0;i<180;i++)m.update(state,1/60);
 root.updateMatrixWorld(true);
 console.log(name);
 for(let S of ['L','R']){
  const h=b('hand'+S),e=b('fore'+S),a=b('upper'+S),w=V(0,.075,process.argv[2]?0:.012).applyMatrix4(h.matrix),u=w.clone().sub(e.position),t=b('shin'+S).position.distanceTo(b('foot'+S).position);
  console.log(S,'reach',round(1000*w.distanceTo(a.position)), 'forearm',round(1000*u.length()),'bend',round(180/Math.PI*u.angleTo(V(0,-1,0).applyQuaternion(h.quaternion))),'shin',round(t*1000),'elbow',e.position.toArray().map(x=>round(x*1000)));
 }
}
for(const state of [{speed:1,pedalling:true},{speed:1,pushing:true,pitch:.32},{speed:1,braking:true}]) {
 for(let i=0;i<100;i++)m.update({...state,steer:-1},1/60);
 let last={},max={};
 for(let i=0;i<=200;i++) {
  m.update({...state,steer:-1+i*.01},1/320);
  for(let n of ['foreL','foreR','upperL','upperR','handL','handR']){
   const q=b(n).quaternion;
   const ang=last[n]?q.angleTo(last[n])*180/Math.PI:0;
   if(!max[n]||max[n].angle<ang) max[n]={angle:round(ang),steer:Math.round(i-100)/100};
   last[n]=q.clone();
  }
 }
 console.log('sweep',state,max)
}
m.setFirstPerson(false);let eye=m.getEye();m.setFirstPerson(true);console.log('eye shift (mm)',m.getEye().sub(eye).multiplyScalar(1000).toArray().map(round));

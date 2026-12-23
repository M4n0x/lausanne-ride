import * as T from 'three';
const {createBikeModel}=await import(process.argv[2]||'../../src/player/bike-model.js');
const m=createBikeModel(T), root=m.object3D, b=n=>root.getObjectByName(n), V=(...a)=>new T.Vector3(...a);
let max={};
const peak=(key,value,info)=>{if(!max[key]||value>max[key].value)max[key]={value:+value.toFixed(3),...info}};
for(let steer=-1;steer<=1;steer+=.25)for(let pitch of [0,.25,.43,.6]){
 const state={pitch,steer,speed:1.3};
 for(let j=0;j<90;j++)m.update(state,1/60);
 let q={};
 for(let j=0;j<=36;j++){
  m.update({...state,pushing:j>0&&j<=18},1/60);
  for(let S of ['L','R']){
   const a=b('upper'+S),t=b('torso');
   peak('shoulder'+S,1000*a.position.distanceTo(V(S==='L'?-.18:.18,.45,0).applyQuaternion(t.quaternion).add(t.position)),{pitch,steer,j});
   for(let n of ['upper','fore','hand']){
    const cur=b(n+S).quaternion;
    if(j)peak(n+S,cur.angleTo(q[n+S])*180/Math.PI,{pitch,steer,j});
    q[n+S]=cur.clone();
   }
  }
 }
}
console.log(max);

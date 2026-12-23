import * as T from 'three';
import fs from 'node:fs';
const file=process.argv[2]||'src/player/bike-model.js';
const src=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).createBikeModel(T);
const b=n=>m.object3D.getObjectByName(n),shoe=b('bike-rubber'),frame=b('bike-paint'),v=()=>new T.Vector3();
const tri=(mesh,k)=>new T.Triangle(...Array.from(mesh.geometry.index.array.slice(k,k+3),a=>mesh.getVertexPosition(a,v())));
const ray=new T.Ray(),tmp=v();
function crossing(t,u){
 for(const [a,z] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
 ray.origin.copy(a);ray.direction.subVectors(z,a);const l=ray.direction.length();ray.direction.normalize();
 if(ray.intersectTriangle(u.a,u.b,u.c,false,tmp)&&tmp.distanceTo(a)<l)return true;
 }
 return false;
}
const bb=t=>new T.Box3().setFromPoints([t.a,t.b,t.c]);
function parts(mesh,bone){
 const id=mesh.skeleton.bones.indexOf(b(bone)),idx=mesh.geometry.index.array,arr=[];
 for(let j=0;j<idx.length;j+=3)if(mesh.geometry.attributes.skinIndex.getX(idx[j])===id){
   const t=tri(mesh,j);arr.push({t,box:bb(t)});
 }
 return arr;
}
for(const phase of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
 const st={speed:1,pedalPhase:phase,braking:false};
 for(let j=0;j<150;j++)m.update(st,1/60);
 m.object3D.updateMatrixWorld(true);
 const tubes=parts(frame,'frame');
 for(let f=1;f<=22;f++){
   m.update({...st,pushing:true},1/60);
   m.object3D.updateMatrixWorld(true);
   const foot=parts(shoe,'footR');
   let hits=0;
   for(const u of foot)if(tubes.some(t=>u.box.intersectsBox(t.box)&&(crossing(t.t,u.t)||crossing(u.t,t.t))))hits++;
   if(hits)console.log('phase',phase,'frame',f,'crossing shoe triangles',hits);
 }
}

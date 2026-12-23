import * as T from 'three';
import fs from 'node:fs';
const file=process.argv[2]||'src/player/bike-model.js';
const src=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).createBikeModel(T);
const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),rubber=b('bike-rubber'),v=()=>new T.Vector3(),n=229;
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
for(const pushing of [false,true]){
 for(let j=0;j<180;j++)m.update({speed:1.3,pushing,pitch:.43},1/60);
 m.object3D.updateMatrixWorld(true);
 for(const side of ['L','R']){
  if(pushing&&side==='L')continue;
  const id=rubber.skeleton.bones.indexOf(b(pushing?'frame':'steer')),near=b('hand'+side).getWorldPosition(v()).applyMatrix4(rubber.matrixWorld.clone().invert());
  const ridx=rubber.geometry.index.array,idx=skin.geometry.index.array, parts=[];
  for(let j=0;j<ridx.length;j+=3)if(rubber.geometry.attributes.skinIndex.getX(ridx[j])===id){
   const t=tri(rubber,j);if(t.a.distanceTo(near)<.22)parts.push({t,box:bb(t)});
  }
  const start=skin.geometry.attributes.position.count-(side==='L'?10:5)*n;
  for(let f=0;f<5;f++){
   let min=Infinity,hits=0;
   for(let j=0;j<idx.length;j+=3)if(idx[j]>=start+f*n&&idx[j]<start+(f+1)*n){
    const t=tri(skin,j),box=bb(t);
    let hit=false;
    for(const u of parts){
     if(box.intersectsBox(u.box)&&(crossing(t,u.t)||crossing(u.t,t)))hit=true;
     min=Math.min(min,t.a.distanceTo(u.t.closestPointToPoint(t.a,tmp)));
    }
    if(hit)hits++;
   }
   console.log(pushing?'saddle':'bar',side,['index','middle','ring','little','thumb'][f],'nearest vertex mm',+(min*1000).toFixed(3),'crossing triangles',hits)
  }
 }
}

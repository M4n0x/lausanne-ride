import * as T from 'three';
import fs from 'node:fs';
for(const file of ['src/player/bike-model.js','reports/rider-review-2/bike-model.js']){
const source=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).createBikeModel(T);
console.log(file);
const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),metal=b('bike-metal'),v=()=>new T.Vector3();
const ids=metal.geometry.attributes.skinIndex;
const n=19*12+1;
for(const [label,state] of Object.entries({straight:{speed:4},lock:{speed:1,steer:1},turn:{speed:5,steer:.65}})){
 for(let j=0;j<180;j++)m.update({...state,braking:true},1/60);
 m.object3D.updateMatrixWorld(true);
 for(const side of ['L','R']){
  const i=metal.skeleton.bones.indexOf(b('lever'+side));
  let tris=[];
  let ix=metal.geometry.index.array;
  for(let k=0;k<ix.length;k+=3)if(ids.getX(ix[k])===i)tris.push(new T.Triangle(...Array.from(ix.slice(k,k+3),a=>metal.getVertexPosition(a,v()))));
  const first=skin.geometry.attributes.position.count-(side==='R'?5:10)*n;
  const gap=[0,1].map(f=>{
   let min=Infinity;
   for(let q=0;q<n;q++){
    const p=skin.getVertexPosition(first+f*n+q,v());
    for(const t of tris)min=Math.min(min,t.closestPointToPoint(p,v()).distanceTo(p));
   }
   // Detect actual surface crossings, independently of nearest vertex distance.
   let hits=0;
   const idx=skin.geometry.index.array, start=first+f*n;
   for(let k=0;k<idx.length;k+=3)if(idx[k]>=start&&idx[k]<start+n){
    const pts=Array.from(idx.slice(k,k+3),a=>skin.getVertexPosition(a,v()));
    for(let j=0;j<3;j++){
     const a=pts[j],d=pts[(j+1)%3].clone().sub(a),len=d.length();
     const ray=new T.Ray(a,d.normalize());
     if(tris.some(t=>{const pt=ray.intersectTriangle(t.a,t.b,t.c,false,v());return pt&&pt.distanceTo(a)<len;})){hits++;break}
    }
   }
   return [(1000*min).toFixed(2),hits];

  });
  console.log(label,side,'nearest index / middle vertex to blade (mm), finger triangles crossing blade',gap);
 }
}
m.dispose()
}

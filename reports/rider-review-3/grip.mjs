import * as T from 'three';
import fs from 'node:fs';
const file=process.argv[2]||'src/player/bike-model.js';
const source=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).createBikeModel(T);
console.log(file,m.stats);
const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),metal=b('bike-metal'),v=()=>new T.Vector3(),ids=metal.geometry.attributes.skinIndex,n=229;
const tri=(mesh,k)=>new T.Triangle(...Array.from(mesh.geometry.index.array.slice(k,k+3),a=>mesh.getVertexPosition(a,v())));
for(const braking of [false,true]){
 for (let j=0;j<180;j++)m.update({speed:4,braking},1/60);
 m.object3D.updateMatrixWorld(true);
 const first=skin.geometry.attributes.position.count-5*n;
 const toHand=b('handR').matrixWorld.clone().invert().multiply(skin.matrixWorld);
 for (const [f,d] of ['index','middle','ring','little','thumb'].entries()){
 let min=Infinity,qmin=Infinity;
 for(let i=0;i<n;i++){
 const p=skin.getVertexPosition(first+f*n+i,v()).applyMatrix4(toHand);
 const gap=(Math.hypot(p.y,p.z)-.0165)*1000;
 if(Math.abs(p.x)<.06){min=Math.min(min,gap); if (i>=12*12)qmin=Math.min(qmin,gap)}
 }
 console.log(braking,d,'min mm',+min.toFixed(2),'distal',+qmin.toFixed(2))
 }
}

import * as T from 'three';
import fs from 'node:fs';
const file=process.argv[2]||'src/player/bike-model.js';
const source=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).createBikeModel(T);
console.log(file,m.stats);
const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),metal=b('bike-metal'),v=()=>new T.Vector3(),ids=metal.geometry.attributes.skinIndex,n=229;
const tri=(mesh,k)=>new T.Triangle(...Array.from(mesh.geometry.index.array.slice(k,k+3),a=>mesh.getVertexPosition(a,v())));
function list(mesh,fn){
 const idx=mesh.geometry.index.array,res=[];
 for(let k=0;k<idx.length;k+=3)if(fn(idx[k]))res.push(k);
 return res;
}
const lever=list(metal,i=>ids.getX(i)===metal.skeleton.bones.indexOf(b('leverL')));
const first=skin.geometry.attributes.position.count-10*n;
const fingers=[0,1].map(f=>list(skin,i=>i>=first+f*n&&i<first+(f+1)*n));
const ray=new T.Ray(),tmp=v();
function crossing(t,u){
 for(const [a,z] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
 ray.origin.copy(a);ray.direction.subVectors(z,a);const l=ray.direction.length();ray.direction.normalize();
 if(ray.intersectTriangle(u.a,u.b,u.c,false,tmp)&&tmp.distanceTo(a)<l)return true;
 }
 return false;
}
const bb=t=>new T.Box3().setFromPoints([t.a,t.b,t.c]);
for(let k=0;k<=450;k++){
 let speed=4;
 m.update({speed,braking:k>0&&k<=45},1/60);
 m.object3D.updateMatrixWorld(true);
 const blade=lever.map(i=>tri(metal,i)),boxes=blade.map(bb);
 const res=fingers.map(arr=>{
 let hits=0,dist=Infinity;
 for(const j of arr){
 const t=tri(skin,j),box=bb(t);
 if(blade.some((u,i)=>box.intersectsBox(boxes[i])&&(crossing(t,u)||crossing(u,t))))hits++;
 for(const u of blade)dist=Math.min(dist,t.a.distanceTo(u.closestPointToPoint(t.a,tmp)));
 }
 return [hits,(dist*1000).toFixed(2)];
 });
 console.log(k,skin.morphTargetInfluences.map(x=>+x.toFixed(3)),...res);
}

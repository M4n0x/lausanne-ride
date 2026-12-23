import * as T from 'three';
import fs from 'node:fs';
const file = process.argv[2] || 'src/player/bike-model.js';
const source=fs.readFileSync(file,'utf8').replace("import { loadPbrSet } from '../core/pbr.js';",'');
const m=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).createBikeModel(T);
const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),g=skin.geometry, start=g.attributes.position.count-10*229;
const ray=new T.Ray(),tmp=new T.Vector3();
function crossing(t,u){
 for(let i=0;i<3;i++){
 const a=t[i],z=t[(i+1)%3];ray.origin.copy(a);ray.direction.subVectors(z,a);const l=ray.direction.length();ray.direction.normalize();
 if(ray.intersectTriangle(...u,false,tmp)&&tmp.distanceTo(a)<l-1e-7&&tmp.distanceTo(z)<l-1e-7)return true;
 }
 return false;
}
console.log(file, m.stats);
for(const [state,p,n] of [['rest',g.attributes.position,g.attributes.normal],['pull',g.morphAttributes.position[1],g.morphAttributes.normal[1]],['saddle',g.morphAttributes.position[0],g.morphAttributes.normal[0]]]){
 const idx=g.index.array, groups=[[],[],[],[],[]];let bad=0;
 for(let k=0;k<idx.length;k+=3){
 const ix=Array.from(idx.slice(k,k+3)),f=Math.floor((Math.max(...ix)-start)/229);
 if(f<0||f>=5)continue;
 const tri=ix.map(i=>new T.Vector3().fromBufferAttribute(p,i));
 const N=new T.Triangle(...tri).getNormal(new T.Vector3());
 if (N.dot(ix.reduce((v,i)=>v.add(new T.Vector3().fromBufferAttribute(n,i)),new T.Vector3()))<0)bad++;
 if(Math.min(...ix)<start)continue;
 groups[f].push({ix,tri,bb:new T.Box3().setFromPoints(tri)});
 }
 console.log(state,'triangles opposing normals',bad);
 for(let i=0;i<5;i++)for(let j=i+1;j<5;j++){
 let count=0,rows=new Set();
 for(const a of groups[i])for(const b of groups[j])if(a.bb.intersectsBox(b.bb)&&!a.ix.some(k=>b.ix.includes(k))&&(crossing(a.tri,b.tri)||crossing(b.tri,a.tri))){count++;rows.add(Math.floor((a.ix[0]-start-i*229)/12))}
 if(count)console.log('crossing triangle pairs',i,j,count,'first digit rows',...rows);
 }
}

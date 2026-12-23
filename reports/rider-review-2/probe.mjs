import * as T from 'three';
import fs from 'node:fs';
for (const type of ['current','study']) {
 const source = file=>fs.readFileSync(type==='current'?'src/player/'+file:'reports/rider-review-2/'+file,'utf8');
 const load = file=>import('data:text/javascript;base64,'+Buffer.from(source(file).replace("import { loadPbrSet } from '../core/pbr.js';",'')).toString('base64'));
 const m=(await load('bike-model.js')).createBikeModel(T);
 const c=new T.PerspectiveCamera(60,16/9,.25,60000);
 const rig=(await load('camera-rig.js')).createCameraRig({THREE:T,player:{model:m},camera:c});
 const b=n=>m.object3D.getObjectByName(n),skin=b('bike-skin'),sk=skin.skeleton;
 const id=n=>sk.bones.indexOf(b(n));
 const V=(...a)=>new T.Vector3(...a),p=(g,i)=>V().fromBufferAttribute(g.attributes.position,i);
 console.log(type,m.stats);
 const head=b('bike-paint').geometry;
 let range=new T.Box3();
 for(let i=0;i<head.attributes.position.count;i++)if(head.attributes.skinIndex.getX(i)===id('head'))range.expandByPoint(p(head,i).applyMatrix4(sk.boneInverses[id('head')]));
 console.log('head paint extent (m)',range);
 const g=skin.geometry;
 const wstart=Array.from(g.attributes.skinIndex.array).findIndex((x,i)=>i%4===0&&x===id('handR'))/4;
 let avg=(a,fn)=>a.reduce((sum,i)=>sum+fn(i),0)/a.length;
 let ring=Array.from({length:26},(_,i)=>wstart+i);
 let center=i=>ring.reduce((v,j)=>v.add(p(g,j+i)),V()).divideScalar(26);
 let cf=center(-27),ch=center(0);
 console.log('mean radial agreement across wrist',avg(ring,i=>p(g,i).sub(ch).normalize().dot(p(g,i-27).sub(cf).normalize())));
 console.log('mean wrist edge length mm',1000*avg(ring,i=>p(g,i).distanceTo(p(g,i-27))));
 rig.setMode('first');
 for (const sp of [0,4.8,8.9,14]) {
 const st={x:0,y:0,z:0,heading:0,speed:sp,pedalling:sp>0,boosting:sp>6,stopTimer:1};
 for(let j=0;j<180;j++){st.z-=sp/60;m.object3D.position.z=st.z;m.update(st,1/60);rig.update(1/60,st);}
 m.object3D.updateMatrixWorld(true);
 console.log('m/s',sp,'lag cm',(c.position.z-m.getEye().z+.03)*100,'projected Ypx (900 high)', ['handL','handR','foreL','foreR'].map(n=>Math.round(450*(1-b(n).getWorldPosition(V()).project(c).y))));
 }
 m.dispose();
}

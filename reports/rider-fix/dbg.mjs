import * as T from 'three';
const {createBikeModel}=await import(process.cwd()+'/src/player/bike-model.js');
const m=createBikeModel(T); const b=n=>m.object3D.getObjectByName(n), skin=b('bike-skin'), metal=b('bike-metal');
const n=19*12+1, cnt=skin.geometry.attributes.position.count, li=metal.skeleton.bones.indexOf(b('leverR'));
const blade=[]; const si=metal.geometry.attributes.skinIndex; for(let k=0;k<si.count;k++) if(si.getX(k)===li) blade.push(k);
const run=(label,seq)=>{for(const [st,k] of seq)for(let j=0;j<k;j++)m.update(st,1/60); m.object3D.updateMatrixWorld(true);
 let best=1e9; for(let q=0;q<2*n;q++){const p=skin.getVertexPosition(cnt-5*n+q,new T.Vector3()); for(const k of blade) best=Math.min(best,p.distanceTo(metal.getVertexPosition(k,new T.Vector3())));}
 console.log(label,'min finger-vertex↔blade-vertex mm',(best*1000).toFixed(1),'morph',skin.morphTargetInfluences.map(x=>x.toFixed(2)).join(','));};
run('full',[[{speed:4,braking:true},120]]);
run('half',[[{speed:4},120],[{speed:4,braking:true},4]]);
run('release',[[{speed:4,braking:true},120],[{speed:4},8]]);

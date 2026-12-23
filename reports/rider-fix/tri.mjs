import * as T from 'three';
const {createBikeModel}=await import(process.cwd()+'/src/player/bike-model.js');
const m=createBikeModel(T);
m.object3D.traverse(o=>{if(o.isMesh)console.log(o.name,o.geometry.index.count/3)});
console.log(m.stats);

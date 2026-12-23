// run in a copy of the repo root (it writes test/_poke.mjs): node poke.mjs && node --test test/_poke.mjs
// area of road ribbons lying more than 4 / 8 / 15 cm below the terrain mesh, and the worst 15 m cells
import fs from 'node:fs';
let src=fs.readFileSync('test/roads.test.js','utf8');
const i=src.indexOf("\ntest(");
fs.writeFileSync('test/_poke.mjs', src.slice(0,i)+`
test('poke', async () => {
  const [render, bridges, ab, busStops, mb] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz'), assets.loadJSON('roads/busstops.json').catch(()=>null), assets.loadBinary('roads/markings.json.gz')]);
  const markings = JSON.parse(new TextDecoder().decode(mb));
  const { geos } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(ab), hf, busStops, markings });
  const out={};
  for (const g of ['asphalt','sidewalk','pavers','slabs']) {
    const a=geos[g].arrays(), P=a.position, I=a.index; let tot=0; const T=[0.04,0.08,0.15]; const m=[0,0,0]; const cell=new Map();
    for(let t=0;t<I.length;t+=3){ const v=[0,1,2].map(k=>I[t+k]*3); const [A,B,C]=v.map(j=>[P[j],P[j+1],P[j+2]]);
      const ar=Math.abs((B[0]-A[0])*(C[2]-A[2])-(C[0]-A[0])*(B[2]-A[2]))/2; tot+=ar; const n=Math.max(1,Math.ceil(Math.sqrt(ar/0.25)));
      let N=0,c=[0,0,0]; for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){const u=(i+1/3)/n,w=(j+1/3)/n;N++;const x=A[0]+u*(B[0]-A[0])+w*(C[0]-A[0]),y=A[1]+u*(B[1]-A[1])+w*(C[1]-A[1]),z=A[2]+u*(B[2]-A[2])+w*(C[2]-A[2]);const d=hf.getHeight(x,z)-y; if(d<0.6) T.forEach((q,k)=>{if(d>q)c[k]++;}); if(d>0.08&&d<0.6){const K=Math.round(x/15)*15+','+Math.round(z/15)*15;cell.set(K,(cell.get(K)||0)+ar/(n*(n+1)/2));}}
      c.forEach((q,k)=>m[k]+=ar*q/N);}
    out[g]={total:Math.round(tot),over4cm:Math.round(m[0]),over8cm:Math.round(m[1]),over15cm:Math.round(m[2]),cells:[...cell].filter(e=>e[1]>2).length,top:[...cell].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([k,v])=>k+':'+v.toFixed(0))};
  }
  console.log(JSON.stringify(out,null,0).replace(/"top"/g,'\\n"top"'));
});`);

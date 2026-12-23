import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-5/', run=process.argv[2]||'after';
const read=f=>fs.readFileSync(f,'utf8');
const views=JSON.parse(read('reports/rider-review/views.json'));
const extra=JSON.parse(read('reports/rider-review-3/extra.json'));
const detail=JSON.parse(read('reports/rider-review/detail.json'));
const shot=(name,code)=>({name,eval:code});
const runs=[views[0],detail[1],
shot('foot-start',"window.walk={steer:0,pushing:true,braking:false,pedalPhase:0};stepPose(150,{...walk,pushing:false});see('frame',.7,.74,.94,39,0,.49,.07)"),
...Array.from({length:7},(_,i)=>shot('foot-'+(i+5),'stepPose('+(i===0?5:1)+',walk)'))];
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
const page=await browser.newPage({viewport:{width:1600,height:900}});
page.on('pageerror',e=>console.log('ERROR',e));page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,500))});
if(run!=='before'){
const pbr=fs.readdirSync('/tmp/codex-r6/assets').find(f=>/^pbr-.*\.js$/.test(f));
await page.route('**/assets/bike-model-*.js',r=>{console.log('proposal');return r.fulfill({contentType:'application/javascript',body:read(dir+'bike-model.js').replace("import { loadPbrSet } from '../core/pbr.js';","import { n as loadPbrSet } from './"+pbr+"';")})});
}
await page.goto('http://127.0.0.1:4320/?skipIntro&nohud');
await page.waitForFunction(()=>window.__game?.ready,null,{timeout:90000});
for (const v of runs){
 if(v.teleport)await page.evaluate(t=>window.__game.teleport(...t),v.teleport);
 await page.evaluate(v.eval);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 if(v.wait>500)await page.waitForTimeout(v.wait);
 await page.screenshot({path:dir+run+'/'+v.name+'.png'});
 console.log(v.name,await page.evaluate(()=>p.model.stats));
}
}finally{await browser.close()}

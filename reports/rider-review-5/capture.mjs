import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-5/', run=process.argv[2]||'after';
const read=f=>fs.readFileSync(f,'utf8');
const views=JSON.parse(read('reports/rider-review/views.json'));
const extra=JSON.parse(read('reports/rider-review-3/extra.json'));
const detail=JSON.parse(read('reports/rider-review/detail.json'));
const shot=(name,code)=>({name,eval:code});
const runs=[...views.filter(x=>/^(01|02|03-stop-top|04)/.test(x.name)),
...detail.slice(1,3),extra[1],shot('lock-left', "stepPose(150,{steer:-1});see('handL',-.45,.41,-.18,25,0,.045,0)"),
extra[3],extra[6],shot('left-brake',"see('handL',-.36,-.22,-.33,19,0,0,0)"),
shot('ridge',"stepPose(180,{steer:0,speed:4,braking:false});see('handR',.04,.5,.16,33,0,.1,.05)"),
shot('left-rest',"see('handL',-.36,-.22,-.33,19,0,0,0)"),
...Array.from({length:8},(_,i)=>shot('pedal-'+i,`stepPose(60,{steer:0,speed:4,pedalling:true,pedalPhase:${i*Math.PI/4},braking:false});see('frame',2.05,.08,.41,36,0,.61,.16)`)),
...detail.slice(3,10),
shot('push',"stepPose(180,{pushing:true,steer:0,speed:1.3,pitch:.43,braking:false});see('frame',1.8,.4,.95,52,-.16,1,0)"),
shot('saddle',"see('handR',.52,.02,.04,25)"),shot('saddle-top',"see('handR',.04,.5,-.08,32,0,.04,0)"),extra[10],
shot('walk-back',"see('torso',0,.36,1.31,54,0,.28,-.13)")];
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

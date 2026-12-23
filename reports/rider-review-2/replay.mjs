import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-2/';
const read=f=>fs.readFileSync(f,'utf8');
const views=JSON.parse(read('reports/rider-review/views.json'));
const play=JSON.parse(read(dir+'play.json'));
const runs=[...play,...views.filter(x=>/^(07|08|09|10|12|13|14|15-turn-side|17)/.test(x.name)),{name:'full-lock',eval:JSON.parse(read('reports/rider-review/detail.json'))[1].eval+";see('handR',.37,.05,-.23,25)"},{name:'push',eval:"stepPose(150,{pushing:true,braking:false,steer:0});see('handR',.05,.54,-.045)"},{name:'push-side',eval:"see('handR',.5,.05,-.15,25)"}];
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
const page=await browser.newPage({viewport:{width:1600,height:900}});
page.on('pageerror',e=>console.log('ERROR',e));page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,500))});
const pbr=fs.readdirSync('/tmp/rr2-dist/assets').find(f=>/^pbr-.*\.js$/.test(f));
for(const name of ['camera-rig','bike-model'])await page.route('**/assets/'+name+'-*.js',r=>{console.log('proposal',name);return r.fulfill({contentType:'application/javascript',body:read(dir+name+'.js').replace("import { loadPbrSet } from '../core/pbr.js';","import { n as loadPbrSet } from './"+pbr+"';")})});
await page.goto('http://127.0.0.1:4195/?skipIntro&nohud');
await page.waitForFunction(()=>window.__game?.ready);
for (const v of runs){
 if(v.teleport)await page.evaluate(t=>window.__game.teleport(...t),v.teleport);
 await page.evaluate(v.eval);
 await page.waitForTimeout(v.wait??350);
 await page.screenshot({path:dir+'study/'+v.name+'.png'});
}
}finally{await browser.close()}

import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-4/';
const read=f=>fs.readFileSync(f,'utf8');
const views=JSON.parse(read('reports/rider-review/views.json'));
const play=JSON.parse(read('reports/rider-review-2/play.json'));
const extra=JSON.parse(read("reports/rider-review-3/extra.json"));
const runs=[...views.filter(x=>/^(01|02|03-stop-(top|front)|06|07|08|09-road-front|12)/.test(x.name)),...extra.filter(x=>/^(39|40|42|45|49|50|51)/.test(x.name)),{name:"53-saddle",eval:"stepPose(180,{pushing:true,steer:0,speed:1.3,pitch:.43,braking:false});see('handR',.52,.02,.04,25)"}];
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
const page=await browser.newPage({viewport:{width:1600,height:900}});
page.on('pageerror',e=>console.log('ERROR',e));page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,500))});
const pbr=fs.readdirSync('/tmp/ca-qa6/assets').find(f=>/^pbr-.*\.js$/.test(f));
for(const name of ['bike-model'])await page.route('**/assets/'+name+'-*.js',r=>{console.log('proposal',name);return r.fulfill({contentType:'application/javascript',body:read(dir+name+'.js').replace("import { loadPbrSet } from '../core/pbr.js';","import { n as loadPbrSet } from './"+pbr+"';")})});
await page.goto('http://127.0.0.1:4195/?skipIntro&nohud');
await page.waitForFunction(()=>window.__game?.ready);
for (const v of runs){
 if(v.teleport)await page.evaluate(t=>window.__game.teleport(...t),v.teleport);
 await page.evaluate(v.eval);
 await page.waitForTimeout(v.wait??350);
 await page.screenshot({path:dir+'study/'+v.name+'.png'});
}
}finally{await browser.close()}

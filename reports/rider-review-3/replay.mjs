import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-3/';
const read=f=>fs.readFileSync(f,'utf8');
const views=JSON.parse(read('reports/rider-review/views.json'));
const play=JSON.parse(read('reports/rider-review-2/play.json'));
const extra=JSON.parse(read(dir+'extra.json'));
const runs=[...play,...views.filter(x=>/^(03-stop-(top|quarter)|06|07|08|09|10|12|13|14|17)/.test(x.name)),...extra.filter(x=>!/^(47|48)/.test(x.name)),{name:"52-push",eval:"stepPose(180,{pushing:true,steer:0,speed:1.3,pitch:.43,braking:false});see('frame',-2.35,.1,-1,47,-.2,.9,0)"},{name:'53-saddle',eval:"see('handR',.52,.02,.04,25)"},{name:'54-bar',eval:"see('handL',0,.48,-.1,34,0,.03,.04)"}];
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
const page=await browser.newPage({viewport:{width:1600,height:900}});
page.on('pageerror',e=>console.log('ERROR',e));page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,500))});
const pbr=fs.readdirSync('/tmp/ca-qa5/assets').find(f=>/^pbr-.*\.js$/.test(f));
for(const name of ['bike-model'])await page.route('**/assets/'+name+'-*.js',r=>{console.log('proposal',name);return r.fulfill({contentType:'application/javascript',body:read(dir+name+'.js').replace("import { loadPbrSet } from '../core/pbr.js';","import { n as loadPbrSet } from './"+pbr+"';")})});
await page.goto('http://127.0.0.1:4194/?skipIntro&nohud');
await page.waitForFunction(()=>window.__game?.ready);
for (const v of runs){
 if(v.teleport)await page.evaluate(t=>window.__game.teleport(...t),v.teleport);
 await page.evaluate(v.eval);
 await page.waitForTimeout(v.wait??350);
 await page.screenshot({path:dir+'study/'+v.name+'.png'});
}
}finally{await browser.close()}

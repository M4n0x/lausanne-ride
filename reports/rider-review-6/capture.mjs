import fs from 'node:fs';
import {chromium} from 'playwright';
const dir='reports/rider-review-6/images/';
const views=JSON.parse(fs.readFileSync('reports/rider-review/views.json'));
const poses=[];
function add(name,evalCode,wait=0,teleport){poses.push({name,eval:evalCode,wait,teleport})}
poses.push(...views.slice(0,6));
add('stop', "see('frame',-2.5,.12,-.52,46,0,.89,0)");
add('sole', "see('frame',-.75,-.02,.35,39,-.21,.16,.08)");
add('init',"see('frame',0,0,-2);window.st=(s={},n=145)=>{for(let k=0;k<n;k++)p.model.update({...p.renderState,slope:0,pitch:0,lean:0,stopTimer:0,pushing:false,pedalling:false,speed:4,steer:0,pedalPhase:1.57,braking:false,...s},1/60)};st();see('frame',2.65,.11,.07,44,0,.9,0)");
add('back',"see('frame',.12,.33,1.25,39,0,1.17,.25)");
add('face',"see('frame',.37,.12,-.78,33,0,1.58,-.025)");
add('front',"see('frame',-.57,.36,-1.6,44,0,1.33,-.12)");
for(let s of ['L','R'])for(let k of [0,1,2,3,4,6,30]){
add(s+k,"st({braking:"+!!k+"},"+(k===0?150:k>4? k===6?2:24:1)+");see('hand"+s+"',"+(s==='L'?.31:-.31)+",-.26,-.39,18,0,.01,0)");
if(!k||k===30){add(s+'end'+k,"see('hand"+s+"',"+(s==='L'?-.47:.47)+",-.05,.03,23,0,.018,0)");add(s+'top'+k,"see('hand"+s+"',"+(s==='L'?-.08:.08)+",.47,-.12,32,0,.06,0)")}
}
for(let steer of [-1,1,.65]){
add('lock'+steer,"st({speed:1,steer:"+steer+",braking:true});see('frame',0,.32,-1.45,43,0,1.33,-.1)");
for(let s of ['L','R'])add(s+'wrist'+steer,"see('hand"+s+"',"+(s==='L'?-.46:.46)+",.26,-.2,35,0,.105,0)")
}
for(let i=0;i<8;i++)add("pedal"+i,"st({pedalPhase:"+i*Math.PI/4+",pedalling:true});see('frame',1.75,.01,.36,42,0,.59,.13)");
add("shoes","see('frame',.68,-.15,.15,32,.13,.41,.24)");
add("climb","st({pedalling:true,slope:.17,boosting:true,speed:2,pedalPhase:0});see('frame',1.91,.31,-1,50,0,.89,0)");
for(let i=0;i<=8;i++)add("off"+i,"st({speed:1,pushing:"+!!i+"},"+(i?3:120)+");see('frame',1.79,.31,.31,53,-.12,.89,0)");
add('saddle',"see('handR',.52,.02,.04,27)");add('saddleTop',"see('handR',.04,.5,-.08,34,0,.04,0)");add('pushBar',"see('handL',0,.48,-.1,34,0,.03,.04)");add('push',"st({pushing:true,speed:1.3,pitch:.43});see('frame',1.8,.4,.95,56,-.16,.98,0)");add('pack',"see('frame',-.71,.22,.94,46,-.32,1.34,.07)");
const find=n=>views.find(v=>v.name.startsWith(n));
const more=[views[0]];
more.push({name:'start',eval:"mode('chase',{throttle:1})",wait:180},{name:'metres',eval:'',wait:650});
for(const n of ['07-road','08-road','09-road-top','10-road','13-turn','14-turn','15-turn-top','18-stairs','19-push','20-push','23-push'])more.push(find(n));
more.push({name:'shade',eval:"mode('chase')",teleport:[-382,805,-1.745],wait:1400},{name:'shadow',eval:"see('frame',-.57,.36,-1.6,44,0,1.33,-.12)"},poses.find(v=>v.name==='init'),
{name:'gripShade',eval:"see('handR',.16,.37,-.16,32,0,.03,0)"},
{name:'heel',eval:"st({stopTimer:1,speed:0},300);see('frame',-.66,.05,.27,35,-.32,.09,.02)"},
{name:'elbow',eval:"st({pushing:true,speed:1.3});see('frame',.7,.48,.18,55,-.13,1.18,.22)"},
{name:'barPush',eval:"see('frame',.5,.61,-.55,46,-.27,1.13,-.18)"},
{name:'cross',eval:"st();st({speed:1,pushing:true},6);see('frame',.76,.02,.45,48,0,.37,.08)"},
{name:'seat',eval:"st();see('frame',.64,-.02,.48,38,0,.95,.33)"},
{name:'vents',eval:"see('frame',.39,.36,-.35,41,0,1.75,.02)"},
{name:'r9',eval:"st({braking:true},9);see('handR',-.31,-.26,-.39,18,0,.01,0)"},
{name:'r9side',eval:"see('handR',.45,-.1,-.16,22,0,.01,0)"});
if(process.argv[2])poses.splice(0,poses.length,...more);else poses.push(...more);
while(fs.existsSync('/tmp/gpu-bench.lock'))await new Promise(r=>setTimeout(r,1500));
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
const page=await browser.newPage({viewport:{width:1600,height:900}});
page.on('pageerror',e=>console.log('ERROR',e));
await page.goto('http://127.0.0.1:4301/?skipIntro&nohud');
await page.waitForFunction(()=>window.__game?.ready,null,{timeout:90000});
for(const v of poses){
 if(v.teleport)await page.evaluate(t=>window.__game.teleport(...t),v.teleport);
 if(v.eval)await page.evaluate(v.eval);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 if(v.wait>490||['start'].includes(v.name))await page.waitForTimeout(v.wait);
 await page.screenshot({type:'jpeg',quality:94,path:dir+v.name+'.jpg'});
 console.log(v.name,await page.evaluate(()=>[p.model.rider.stats.state,p.state.speed,p.state.pitch,p.state.steer,c.position.y-p.model.object3D.position.y]));
}
}finally{await browser.close()}

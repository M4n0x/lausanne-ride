import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}});
 page.on('pageerror',console.error);
 await page.goto('http://127.0.0.1:4195/?skipIntro&nohud');
 await page.waitForFunction(()=>window.__game?.ready);
 await page.evaluate(()=>{__game.teleport(-50,-1085,3.1);window.p=__game.ctx.player;p.inputOverride={throttle:1};p.cameraRig.setMode('first')});
 await page.waitForTimeout(4550);
 await page.evaluate(()=>{const c=__game.ctx.camera;__game.setCamera(...c.position.toArray(),...c.position.clone().add(c.getWorldDirection(c.position.clone())).toArray());p.model.setFirstPerson(true)});
 await page.waitForTimeout(400);
 const shot=name=>page.screenshot({path:'reports/rider-review-2/'+name+'.png'});
 await shot('lighting-base');
 await page.evaluate(()=>{const m=p.model.object3D.getObjectByName('bike-skin').material;const before=m.onBeforeCompile;
 m.onBeforeCompile=s=>{before(s);s.fragmentShader=s.fragmentShader.replace(/float wrapNL = saturate\( [^;]+;\s*vec3 irradiance = [^;]+;/,'vec3 irradiance = dotNL * directLight.color;')};
 m.customProgramCacheKey=()=>'no-wrap';
 m.needsUpdate=true;});
 await page.waitForTimeout(800);await shot('lighting-standard');
}finally{await browser.close()}

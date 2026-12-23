import { ShaderChunk } from 'three';
import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true,args:['--ignore-gpu-blocklist','--enable-gpu','--use-angle=metal','--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:900}});
 page.on('pageerror',console.error);
 await page.goto('http://127.0.0.1:4194/?skipIntro&nohud');
 await page.waitForFunction(()=>window.__game?.ready);
 await page.evaluate(()=>{window.p=__game.ctx.player;p.inputOverride={throttle:0};p.cameraRig.setMode('first')});
 await page.waitForTimeout(2600);
 await page.evaluate(()=>{const c=__game.ctx.camera;__game.setCamera(...c.position.toArray(),...c.position.clone().add(c.getWorldDirection(c.position.clone())).toArray());p.model.setFirstPerson(true)});
 await page.waitForTimeout(400);
 const shot=name=>page.screenshot({path:'reports/rider-review-3/'+name+'.png'});
 await shot('shade-base');
 await page.evaluate(shadows=>{const m=p.model.object3D.getObjectByName('bike-skin').material;const before=m.onBeforeCompile;
 m.onBeforeCompile=s=>{before(s);s.fragmentShader=s.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadows)};
 m.customProgramCacheKey=()=>'steady';
 m.needsUpdate=true;},ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )','0.4'));
 await page.waitForTimeout(800);await shot('shade-stable');
 await page.evaluate(()=>{p.model.object3D.getObjectByName('bike-skin').receiveShadow=false});
 await page.waitForTimeout(500);await shot('shade-none');
}finally{await browser.close()}

// GPU cost of the people layer: time renderOnce() (synced with readPixels) with the layer shown vs hidden.
//   node reports/people/gpucost.mjs <cam x,y,z,tx,ty,tz>
import { chromium } from 'playwright';
const cam = (process.argv[2] || '-600,376.5,845,-585,392,770').split(',').map(Number);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://127.0.0.1:5284/?skipIntro&nohud&fixedres');
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000 });
await page.evaluate((c) => window.__game.setCamera(...c), cam);
await page.waitForTimeout(5000);
const r = await page.evaluate(() => {
  const g = window.__game, gl = g.ctx.renderer.getContext(), px = new Uint8Array(4);
  const root = g.ctx.scene.getObjectByName('layer:people');
  const time = () => { for (let i = 0; i < 5; i++) g.renderOnce(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < 30; i++) { g.renderOnce(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / 30; };
  const on = time(); root.visible = false; const off = time(); root.visible = true; const on2 = time();
  return { withPeople: +((on + on2) / 2).toFixed(2), without: +off.toFixed(2), stats: g.ctx.layers.people.stats };
});
console.log(JSON.stringify(r));
await browser.close();

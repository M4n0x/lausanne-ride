// Wave 8 pin checks: flyover (hidden early, visible at the landing), from-lake (none), street (near pins), nohud.
import { chromium } from 'playwright';
const OUT = 'reports/docks/', U = 'http://127.0.0.1:5213/';
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const fades = () => p.evaluate(() => { const m = __game.ctx.scene.getObjectByName('docks:markers'); return Array.from(m.geometry.attributes.aFade.array).filter((a) => a > 0.01).length; });
const out = {};
await p.goto(U);
await p.waitForFunction(() => window.__game?.ready && (window.__fly = window.__game.ctx.flyover), null, { timeout: 180000 });
const dur = await p.evaluate(() => __fly.duration);
for (const dt of [15, 1.5]) {
  await p.evaluate((t) => { __fly.seek(t); __fly.hold = true; }, dur - dt);
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}pins-flyover-${dt}s.png` });
  out[`flyover-${dt}s visible pins`] = await fades();
}
await p.goto(`${U}?cam=-300,420,1500,-250,480,-400`);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${OUT}pins-fromlake.png` });
out['fromlake visible pins'] = await fades();
await p.goto(`${U}?skipIntro&spawn=dock:palud`);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await p.evaluate(() => __game.setCamera(-90, 520, -760, -55, 500, -860));
await p.waitForTimeout(1500);
await p.goto(`${U}?skipIntro&nohud&spawn=dock:palud`);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await p.evaluate(() => __game.setCamera(-90, 520, -760, -55, 500, -860));
await p.waitForTimeout(1500);
await p.screenshot({ path: `${OUT}pins-nohud.png` });
out['nohud visible pins'] = await fades();
out.errors = await p.evaluate(() => __game.errors);
console.log(JSON.stringify(out, null, 1));
await b.close();

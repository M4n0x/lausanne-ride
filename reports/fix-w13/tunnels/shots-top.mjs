// Teleport onto the hill over each tunnel, ride 4 s across it; the bike must stay on the hill. Chase shots.
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = process.argv[2], out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
// [name, x, z, heading]: across each barrel's axis at mid-length
const spots = [['barre-top-ruebarre', 155.4, -1253.3, 0.350], ['barre-top-placedunord', 162.5, -1257.6, 1.100], ['fraisse-top', -566, -323, 2.071], ['ouchy-top', -83.5, -133.1, 1.271]];
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${base}?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.state === 'ride', null, { timeout: 60000 });
await page.waitForTimeout(4000);
for (const [name, x, z, h] of spots) {
  const r = await page.evaluate(async ([x, z, h]) => {
    const g = window.__game, P = g.ctx.player; P.cameraRig.setMode('chase');
    g.teleport(x, z, h);
    await new Promise((r) => setTimeout(r, 1500));
    P.inputOverride = { throttle: 0.6, steer: 0, brake: false, boost: false };
    const rows = [];
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const s = P.state; rows.push([+s.x.toFixed(1), +s.z.toFixed(1), +s.y.toFixed(2), +(s.y - g.ctx.heightfield.getHeight(s.x, s.z)).toFixed(2)]);
    }
    P.inputOverride = { throttle: 0, steer: 0, brake: true, boost: false };
    await new Promise((r) => setTimeout(r, 1500));
    return rows;
  }, [x, z, h]);
  console.log(name, JSON.stringify(r));
  await page.screenshot({ path: `${out}/${name}.png` });
}
await browser.close();

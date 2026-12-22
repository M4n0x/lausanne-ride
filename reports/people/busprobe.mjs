// Finds stopped tl buses, puts the camera there and reports people boarding / alighting.
//   node reports/people/busprobe.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:5284/?skipIntro&nohud');
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000 });
await page.waitForTimeout(4000);
let shot = 0;
for (let k = 0; k < 14; k++) {
  const r = await page.evaluate(() => {
    const g = window.__game.ctx, t = g.layers.traffic, P = g.layers.people.crowd;
    const all = t?.busesNear?.(0, 0, 3000) || [];
    const st = all.filter((b) => b.stopped && b.doorsOpen);
    return { n: all.length, stopped: st.map((b) => [Math.round(b.x), Math.round(b.z), b.line]), counts: P && P.counts };
  });
  console.log(JSON.stringify(r).slice(0, 400));
  if (r.stopped.length) {
    const [x, z] = r.stopped[0];
    await page.evaluate(([x, z]) => { const h = window.__game.ctx.heightfield.getHeight(x, z); window.__game.setCamera(x + 14, h + 5, z + 14, x, h + 1, z); }, [x, z]);
    await page.waitForTimeout(2500);
    if (shot < 2) await page.screenshot({ path: `reports/people/bus-${shot++}.png` });
  }
  await page.waitForTimeout(3000);
}
await browser.close();

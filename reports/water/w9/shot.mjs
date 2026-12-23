// Robust single-view shooter (the dev server hot-reloads while other agents edit):
//   node reports/water/w9/shot.mjs <out.png> <url> [setupExpr] [waitMs]
// Retries up to 4 times when the page navigates / is still loading at capture time.
import { chromium } from 'playwright';
const [out, url, expr, wait = '3500'] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let ok = false;
for (let attempt = 0; attempt < 4 && !ok; attempt++) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  try {
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.ready && window.__game?.ctx?.state !== 'loading', null, { timeout: 240000, polling: 250 });
    await p.waitForTimeout(1500);
    if (expr) await p.evaluate(expr);
    await p.waitForTimeout(+wait);
    const state = await p.evaluate(() => window.__game?.ready && window.__game.ctx.state);
    if (!state || state === 'loading') throw new Error('not ready at capture');
    await p.screenshot({ path: out });
    console.log(out, state);
    ok = true;
  } catch (e) {
    console.warn(`retry ${attempt + 1}: ${String(e.message || e).slice(0, 120)}`);
  }
  await p.close();
}
await b.close();
process.exit(ok ? 0 : 1);

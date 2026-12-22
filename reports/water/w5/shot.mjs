// node reports/water/w5/shot.mjs <out.png> <url> [setupExpr] [waitMs]
import { chromium } from 'playwright';
const [out, url, expr, wait = '4000'] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(url);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
if (expr) await p.evaluate(expr);
await p.waitForTimeout(+wait);
await p.evaluate(() => document.querySelectorAll('.hud,#hud,.overlay,#loading').forEach((e) => (e.style.display = 'none'))).catch(() => {});
await p.screenshot({ path: out });
console.log(out, JSON.stringify(await p.evaluate(() => window.__game?.ctx?.layers?.water?.reflection?.stats ?? null)));
await b.close();

import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(process.argv[2]);
await page.waitForFunction(() => window.__game && window.__game.ready === true, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const r = await page.evaluate(process.argv[3]);
console.log(JSON.stringify(r, null, 1));
await browser.close();

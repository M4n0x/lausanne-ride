// Dev helper: run JS in the game page once ready and print the result.
// node pipeline/hero-ouchy/probe-browser.mjs <url> <js-expression>
import { chromium } from 'playwright';
const [url, js] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
await page.goto(url);
await page.waitForFunction(() => window.__game?.ready === true || window.__game?.state?.ready, null, { timeout: 180000 }).catch(() => {});
await page.waitForTimeout(4000);
console.log(JSON.stringify(await page.evaluate(js), null, 1));
console.log('console errors:', errs.length, JSON.stringify(errs.filter((e) => /hero-ouchy|ouchy/i.test(e))), JSON.stringify(errs.slice(0, 5)));
await browser.close();

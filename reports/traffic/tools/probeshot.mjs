// probe + screenshot: node probeshot.mjs url out.png waitMs "<async eval returning anything>"
import { chromium } from 'playwright';
const [url, out, wait, code] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(url); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.waitForTimeout(Number(wait || 3000));
const r = await p.evaluate(code);
console.log(JSON.stringify(r));
await p.waitForTimeout(800);
await p.screenshot({ path: out });
await b.close();

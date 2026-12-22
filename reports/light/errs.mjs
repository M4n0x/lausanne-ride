// Print full shader errors for a URL: node reports/light/errs.mjs "<url>"
import { chromium } from 'playwright';
const url = process.argv[2];
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const seen = new Set();
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !seen.has(t.slice(0, 200))) { seen.add(t.slice(0, 200)); console.log(t.split('\n').filter((l) => /ERROR|Material|^\s*>|vNormal/.test(l) || l.startsWith('>')).slice(0, 30).join('\n')); const m2 = t.match(/(\d+): .*?\n/); } });
await page.goto(url);
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await page.waitForTimeout(3000);
await browser.close();

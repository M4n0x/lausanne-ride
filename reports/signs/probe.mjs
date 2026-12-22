// Probe the signs layer: node reports/signs/probe.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:5283/?skipIntro&nohud&signsNow';
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
p.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`.slice(0, 300)));
p.on('pageerror', (e) => logs.push('pageerror ' + e.message));
await p.goto(url);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.waitForFunction(() => window.__game.ctx.layers.signs?.ready, null, { timeout: 30000 }).catch(() => logs.push('signs not ready'));
const r = await p.evaluate(() => {
  const L = window.__game.ctx.layers.signs;
  const t0 = performance.now();
  for (let i = 0; i < 100; i++) L.update(0.016, window.__game.ctx);
  return { stats: L.stats, state: window.__game.state, updateMs: (performance.now() - t0) / 100 };
});
console.log(JSON.stringify(r));
console.log(logs.filter((l) => /sign|error|pageerror/i.test(l)).slice(0, 15).join('\n'));
await b.close();

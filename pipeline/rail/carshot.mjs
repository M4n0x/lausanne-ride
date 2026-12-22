import { chromium } from 'playwright';
const [,, outDir, ...specs] = process.argv;
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 450 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('CERR', m.text()); });
for (const s of specs) {
  await p.goto(`http://127.0.0.1:5282/pipeline/rail/carview.html?${s}`);
  await p.waitForFunction(() => window.__done, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${outDir}/car-${s.replace(/[=&]/g, '_')}.png` });
}
await b.close();

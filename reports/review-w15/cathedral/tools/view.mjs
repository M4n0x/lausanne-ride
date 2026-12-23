// node view.mjs <outdir> [names,comma] [query] : pictures of the bare model from views.json (dev server on 4317)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out, names = '', query = ''] = process.argv.slice(2);
const all = JSON.parse(fs.readFileSync(process.env.VIEWS || new URL('../views.json', import.meta.url), 'utf8')).filter((v) => !names || names.split(',').some((n) => v.name.includes(n)));
while (fs.existsSync('/tmp/gpu-bench.lock')) await new Promise((r) => setTimeout(r, 1000));
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.goto(`http://127.0.0.1:4317/reports/review-w15/cathedral/tools/viewer.html?${query}`); await p.waitForFunction('window.ready', null, { timeout: 40000 });
fs.mkdirSync(out, { recursive: true });
for (const v of all) { const f = v.fov ?? Number(/fov=([\d.]+)/.exec(v.eval)[1]); await p.evaluate(([c, f]) => window.shot(c, f), [v.cam, f]); await p.screenshot({ path: `${out}/${v.name}.png` }); }
await b.close();

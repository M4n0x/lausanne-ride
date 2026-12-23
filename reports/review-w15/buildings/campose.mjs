// node campose.mjs <base url> <views.json> <out.json>: camera pose (matrixWorld, inverse projection) of each view
import { chromium } from 'playwright';
import fs from 'node:fs';
while (fs.existsSync('/tmp/gpu-bench.lock')) await new Promise((r) => setTimeout(r, 1000));
const [, , url, vf, of] = process.argv;
const V = JSON.parse(fs.readFileSync(vf));
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 600, height: 338 } });
await p.goto(`${url}?skipIntro&nohud`);
await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000 });
const out = {};
for (const v of V) {
  await p.evaluate((v) => (v.cam ? window.__game.setCamera(...v.cam) : window.__game.teleport(...v.teleport)), v).catch(() => {});
  await p.waitForTimeout(300);
  out[v.name] = await p.evaluate(() => { const c = window.__game.ctx.camera; c.updateMatrixWorld(); return { m: [...c.matrixWorld.elements], p: [...c.projectionMatrixInverse.elements] }; });
}
fs.writeFileSync(of, JSON.stringify(out));
await b.close();

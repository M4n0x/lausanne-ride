// Metro layer cost in the real game: draw calls / triangles with the layer shown vs hidden, update CPU ms.
// node pipeline/metro/bench.mjs [port]
import { chromium } from 'playwright';
const port = process.argv[2] || 5281;
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(`http://127.0.0.1:${port}/?skipIntro&nohud&metroNow&fixedres`);
await page.waitForFunction(() => window.__game?.ready && window.__game.ctx.layers.metro?.ready, null, { timeout: 240000 });
const out = await page.evaluate(async () => {
  const g = window.__game, m = g.ctx.layers.metro, R = g.ctx.renderer;
  const res = {};
  const views = { cutting: ['m2', -432, 105, [-445, 417.5, 150, -425, 418.5, 60]], viaduct: ['m1', -990, -858, [-985, 478, -905, -990, 470, -858]], tram: ['t5', -455, -868, [-420, 480, -852, -460, 479, -868]] };
  for (const [k, [line, x, z, cam]] of Object.entries(views)) {
    const f = m.findTime(line, x, z, { span: 2400 });
    m.setClock(f.t);
    g.setCamera(...cam);
    await new Promise((r) => setTimeout(r, 800));
    const root = m.object3D;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frame();
    const on = { calls: R.info.render.calls, tris: R.info.render.triangles };
    root.visible = false; await frame();
    const off = { calls: R.info.render.calls, tris: R.info.render.triangles };
    root.visible = true;
    // update cost: time 200 updates directly
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) m.update(1 / 60);
    const upd = (performance.now() - t0) / 200;
    res[k] = { calls: on.calls - off.calls, triangles: on.tris - off.tris, updateMs: +upd.toFixed(3), stats: m.stats };
  }
  res.timings = { metroBuild: g.timings.layers.metroBuild, metro: g.timings.layers.metro };
  return res;
});
console.log(JSON.stringify(out, null, 1));
await browser.close();

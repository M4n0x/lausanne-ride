// GPU cost of the sky layer's work: frame GPU time (EXT_disjoint_timer_query_webgl2 around post.render, which
// includes the shadow passes) with everything on, with the cascaded shadows off, and with the aerial perspective
// off (scene.fog = null → materials recompile without it). 1920×1080, real GPU.
//   node reports/light/cost.mjs [port]
import { chromium } from 'playwright';
const port = process.argv[2] || 5250;
const views = [
  { name: 'ouchy', teleport: [-402.9, 808, 4.33] },
  { name: 'palud', teleport: [-56, -838, -0.6] },
  { name: 'flon', teleport: [-507, -806, 1.9] },
  { name: 'aerial', cam: [-300, 1100, 2300, 0, 430, -600] },
];
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
const hook = () => page.evaluate(() => {
  const g = window.__game;
  if (g.__gpu) return;
  const gl = g.ctx.renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const post = g.post || g.ctx.post;
  const orig = post.render.bind(post);
  const pending = [];
  g.__gpu = [];
  post.render = (s, c) => {
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    orig(s, c);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    pending.push(q);
    while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const qq = pending.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) g.__gpu.push(gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(qq);
    }
  };
});
const sample = async () => {
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
  await hook();
  await page.waitForTimeout(4000);
  await page.evaluate(() => { window.__game.__gpu.length = 0; });
  await page.waitForTimeout(4000);
  return page.evaluate(() => {
    const a = window.__game.__gpu.slice().sort((x, y) => x - y);
    return { median: +a[Math.floor(a.length / 2)].toFixed(2), n: a.length };
  });
};
const out = {};
for (const v of views) {
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  await page.waitForTimeout(4000);
  const all1 = await sample();
  await page.evaluate(() => window.__game.ctx.atmosphere.cascades.setEnabled(false));
  const noShadow = await sample();
  await page.evaluate(() => window.__game.ctx.atmosphere.cascades.setEnabled(true));
  const all2 = await sample();
  await page.evaluate(() => { const s = window.__game.ctx.scene; window.__fog = s.fog; s.fog = null; });
  const noFog = await sample();
  await page.evaluate(() => { window.__game.ctx.scene.fog = window.__fog; });
  const all3 = await sample();
  const all = { median: (all1.median + all2.median) / 2, n: all1.n };
  const allB = { median: (all2.median + all3.median) / 2 };
  out[v.name] = { allMs: all.median, shadowsMs: +(all.median - noShadow.median).toFixed(2), aerialMs: +(allB.median - noFog.median).toFixed(2), runs: [all1.median, noShadow.median, all2.median, noFog.median, all3.median], frames: all.n };
}
console.log(JSON.stringify(out, null, 1));
await browser.close();

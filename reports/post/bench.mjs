// Frame-cost bench for the post chain: renders N frames back to back (synchronised with a 1-px readPixels)
// at one view, with and without post. Usage: node reports/post/bench.mjs [port] [size]
import { chromium } from 'playwright';
const port = process.argv[2] || 5251;
const [w, h] = (process.argv[3] || '1920x1080').split('x').map(Number);
const views = {
  palud: { teleport: [-56, -838, -0.6] },
  ouchy: { teleport: [-402.9, 808, 4.33] },
  aerial: { cam: [-300, 1100, 2300, 0, 430, -600] },
};
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const out = {};
for (const mode of ['nopost', 'post']) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/?skipIntro&nohud&fixedres${mode === 'nopost' ? '&nopost' : ''}&postprof`);
  await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000 });
  for (const [name, v] of Object.entries(views)) {
    const r = await page.evaluate(async (v) => {
      const g = window.__game;
      if (v.cam) g.setCamera(...v.cam); else g.teleport(...v.teleport);
      await new Promise((r) => setTimeout(r, 2500));
      g.ctx.renderer.setAnimationLoop(null); // stop the game loop; render the same frame N times
      const gl = g.ctx.renderer.getContext(), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const run = (n) => { sync(); const t = performance.now(); for (let i = 0; i < n; i++) { g.renderOnce(); sync(); } return (performance.now() - t) / n; };
      run(10);
      const ms = Math.min(run(40), run(40), run(40));
      g.ctx.renderer.setAnimationLoop(() => g.renderOnce());
      g.post.resetTimers?.();
      await new Promise((r) => setTimeout(r, 4000));
      g.ctx.renderer.setAnimationLoop(null);
      const res = { ms: +ms.toFixed(2), calls: g.ctx.renderer.info.render.calls, gpu: { ...g.post.stats.gpu } };
      // AO / bloom split (post only)
      if (g.post.enabled) {
        const L = g.post.look, ao = L.aoStrength, bl = L.bloomStrength;
        L.aoStrength = 0; res.noAO = +Math.min(run(40), run(40)).toFixed(2); L.aoStrength = ao;
        L.bloomStrength = 0; res.noBloom = +Math.min(run(40), run(40)).toFixed(2); L.bloomStrength = bl;
      }
      g.ctx.renderer.setAnimationLoop(() => {});
      return res;
    }, v);
    // let the timer queries resolve
    out[`${mode}:${name}`] = r;
    console.error(mode, name, JSON.stringify(r));
  }
  await page.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));

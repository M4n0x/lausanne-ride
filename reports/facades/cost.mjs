import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5236/?skipIntro&nohud');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
const views = { palud: [-56, 491.8, -838, -100, 492, -880], aerial: [-300, 1100, 2300, 0, 430, -600], gare: [-268, 451, -353, -330, 455, -330] };
for (const [n, c] of Object.entries(views)) {
  const r = await p.evaluate(async (c) => {
    const g = window.__game; g.setCamera(...c);
    await new Promise((r) => setTimeout(r, 2500));
    const R = g.ctx.renderer, root = g.ctx.scene.getObjectByName('layer:buildings');
    const t = []; for (const vis of [true, false]) { root.visible = vis; R.info.reset(); R.info.autoReset = false; g.renderOnce(); t.push([R.info.render.calls, R.info.render.triangles]); R.info.autoReset = true; }
    root.visible = true;
    const b = g.ctx.layers.buildings;
    const t0 = performance.now(); for (let i = 0; i < 20; i++) g.renderOnce(); R.getContext().finish(); const ms = (performance.now() - t0) / 20;
    return { calls: t[0][0] - t[1][0], tris: t[0][1] - t[1][1], frameMs: +ms.toFixed(2), stats: b?.stats };
  }, c);
  console.log(n, JSON.stringify(r));
}
await b.close();

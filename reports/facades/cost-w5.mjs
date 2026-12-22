// Wave 5 cost: buildings layer draw calls / tris and frame time with (a) everything, (b) PBR + details off,
// (c) buildings hidden. node reports/facades/cost-w5.mjs (dev server on 5236)
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5236/?skipIntro&nohud');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await p.waitForTimeout(9000);
const views = { palud: [-56, 491.8, -838, -100, 492, -880], aerial: [-300, 1100, 2300, 0, 430, -600], gare: [-268, 451, -353, -330, 455, -330], roofs: [-150, 600, -700, -60, 500, -850] };
for (const [n, c] of Object.entries(views)) {
  const r = await p.evaluate(async (c) => {
    const g = window.__game; g.setCamera(...c);
    await new Promise((r) => setTimeout(r, 3000));
    const R = g.ctx.renderer, root = g.ctx.scene.getObjectByName('layer:buildings'), L = g.ctx.layers.buildings;
    const det = L.details, sh = L.shared;
    const time = () => { for (let i = 0; i < 5; i++) g.renderOnce(); R.getContext().finish(); const t0 = performance.now(); for (let i = 0; i < 30; i++) g.renderOnce(); R.getContext().finish(); return +((performance.now() - t0) / 30).toFixed(2); };
    const count = () => { R.info.reset(); R.info.autoReset = false; g.renderOnce(); const v = [R.info.render.calls, R.info.render.triangles]; R.info.autoReset = true; return v; };
    const full = count(), tFull = time();
    const pbr = sh?.uBPbr?.value; if (sh) sh.uBPbr.value = 0; if (det?.root) det.root.visible = false;
    const lite = count(), tLite = time();
    if (sh) sh.uBPbr.value = pbr; if (det?.root) det.root.visible = true;
    root.visible = false; if (det?.root) det.root.visible = false; const none = count(), tNone = time(); root.visible = true; if (det?.root) det.root.visible = true;
    return { callsFull: full[0] - none[0], callsLite: lite[0] - none[0], trisFull: full[1] - none[1], ms: { full: tFull, noPbrNoDetails: tLite, noBuildings: tNone }, hasDetails: !!det, pbr };
  }, c);
  console.log(n, JSON.stringify(r));
}
await b.close();

import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:4309/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 240000 });
const r = await page.evaluate(() => {
  const g = window.__game.ctx, net = null; return 1; });
await page.evaluate(() => { const g = window.__game, h = g.ctx.heightfield.getHeight(-350, -868); g.setCamera(-320, h + 25, -840, -350, h, -868); });
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
const out = await page.evaluate(() => {
  const g = window.__game.ctx, c = g.layers.people.crowd, { nodes: N, edges: E } = c.net, hf = g.heightfield;
  const res = [];
  for (let e = 0; e < E.n; e++) {
    const ax = N.x[E.a[e]], az = N.z[E.a[e]], bx = N.x[E.b[e]], bz = N.z[E.b[e]];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (Math.hypot(mx + 352, mz + 867) < 8) res.push({ e, kind: E.kind[e], hw: E.hw[e], a: [ax.toFixed(1), az.toFixed(1), N.y[E.a[e]]], b: [bx.toFixed(1), bz.toFixed(1), N.y[E.b[e]]], ha: hf.getHeight(ax, az).toFixed(2), hb: hf.getHeight(bx, bz).toFixed(2) });
  }
  return res;
});
console.log(JSON.stringify(out, null, 0));
await browser.close();

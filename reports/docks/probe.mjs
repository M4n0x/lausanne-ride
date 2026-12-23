import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5213/?skipIntro&spawn=dock:navigation');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.waitForTimeout(4000);
const r = await p.evaluate(() => {
  const s = __game.ctx.scene;
  const out = {};
  for (const n of ['posts', 'bikes', 'bikes-far', 'terminals', 'markers', 'plates']) {
    const m = s.getObjectByName('docks:' + n);
    const tri = m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3;
    out[n] = { tri, count: m.count ?? 1, total: tri * (m.count ?? 1) };
  }
  const L = __game.ctx.layers.docks;
  const r = __game.ctx.renderer;
  const root = s.getObjectByName('layer:docks');
  const vis = s.children.map((c) => [c, c.visible]);
  s.children.forEach((c) => { if (c !== root && !c.isLight && !c.isCamera) c.visible = false; });
  r.info.autoReset = true; r.render(s, __game.ctx.camera);
  const calls = r.info.render.calls, tris = r.info.render.triangles;
  vis.forEach(([c, v]) => (c.visible = v));
  return { out, stats: L.stats, calls, tris, ls: localStorage.getItem('camonte:docks:visited') };
});
console.log(JSON.stringify(r, null, 1));
await b.close();

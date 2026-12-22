// Draw calls / triangles of each cascade's shadow pass, and the biggest casters: node reports/light/shadowload.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto('http://127.0.0.1:5250/?skipIntro&nohud');
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
for (const v of [{ n: 'ouchy', t: [-402.9, 808, 4.33] }, { n: 'flon', t: [-507, -806, 1.9] }, { n: 'aerial', c: [-300, 1100, 2300, 0, 430, -600] }]) {
  if (v.t) await page.evaluate((t) => window.__game.teleport(...t), v.t); else await page.evaluate((c) => window.__game.setCamera(...c), v.c);
  await page.waitForTimeout(5000);
  const r = await page.evaluate(() => {
    const g = window.__game, ctx = g.ctx, R = ctx.renderer, L = ctx.atmosphere.cascades.lights;
    R.setAnimationLoop(null);
    const out = {};
    const by = {};
    for (let k = 0; k < L.length; k++) {
      L.forEach((l) => { l.shadow.needsUpdate = false; });
      // count casters per layer root via onBeforeShadow
      const counts = {};
      ctx.scene.traverse((o) => { if (o.castShadow && o.isMesh) { o.__ob = o.onBeforeShadow; o.onBeforeShadow = () => { let p = o; while (p.parent && !String(p.name).startsWith('layer:')) p = p.parent; const key = p.name || o.name; const tri = (o.geometry.index ? (o.geometry.drawRange.count !== Infinity ? o.geometry.drawRange.count : o.geometry.index.count) : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); counts[key] = (counts[key] || 0) + tri; }; } });
      L[k].shadow.needsUpdate = true;
      R.info.autoReset = false; R.info.reset();
      R.render(ctx.scene, ctx.camera);
      const withS = { calls: R.info.render.calls, tris: R.info.render.triangles };
      R.info.reset();
      R.render(ctx.scene, ctx.camera);
      R.info.autoReset = true;
      out['c' + k] = { half: L[k].shadow.camera.right, calls: withS.calls - R.info.render.calls, tris: withS.tris - R.info.render.triangles, byLayer: Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, b]) => [a, Math.round(b)])) };
      ctx.scene.traverse((o) => { if ('__ob' in o) { o.onBeforeShadow = o.__ob; delete o.__ob; } });
    }
    return out;
  });
  console.log(v.n, JSON.stringify(r));
  await page.evaluate(() => location.reload());
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
}
await browser.close();

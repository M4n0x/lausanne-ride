// GPU cost of the clouds layer at 1920x1080: renders the cloud mesh alone (scene with only it,
// depth cleared, i.e. worst case: no occlusion) and the full scene with / without clouds,
// timed with EXT_disjoint_timer_query_webgl2 (falls back to gl.finish wall time).
//   node reports/clouds/bench.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:5252/?skipIntro&nohud';
const views = JSON.parse(process.argv[3] || '[["ouchy-alps",[-400,376,830,-300,700,9000]],["aerial",[-300,1100,2300,0,430,-600]],["up",[-400,376,830,-380,1500,600]],["toward-sun",[-400,376,830,-9000,1500,7000]]]');
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
// other agents edit files all the time: stub Vite's HMR socket so the page never reloads mid-run
await page.addInitScript(() => { window.WebSocket = class { constructor() {} addEventListener() {} removeEventListener() {} send() {} close() {} }; });
await page.goto(url);
await page.waitForFunction(() => window.__game && window.__game.ready === true, null, { timeout: 180000, polling: 250 });
await page.waitForTimeout(2000);
const out = [];
for (const [name, cam] of views) {
  await page.evaluate((c) => window.__game.setCamera(...c), cam);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const g = window.__game, ctx = g.ctx, renderer = ctx.renderer, gl = renderer.getContext();
    if (g.dynres) g.dynres.enabled = false;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const clouds = ctx.layers.clouds;
    const size = renderer.getDrawingBufferSize(new ctx.THREE.Vector2());
    // Throughput timing: the game loop is muted (renderer.render patched), then N back-to-back
    // renders end with a 1-pixel readPixels (GPU sync). Per-frame ms = GPU time when GPU-bound.
    const orig = renderer.render;
    let allow = false;
    renderer.render = function (...a) { if (allow) return orig.apply(this, a); };
    const px = new Uint8Array(4);
    const time = async (fn, n = 40) => {
      allow = true;
      fn(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) fn();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const ms = (performance.now() - t0) / n;
      allow = false;
      await new Promise((r) => setTimeout(r, 50));
      return +ms.toFixed(3);
    };
    const scene = ctx.scene, camera = ctx.camera;
    const full = await time(() => renderer.render(scene, camera));
    clouds.params.enabled = false; clouds.mesh.visible = false;
    const without = await time(() => renderer.render(scene, camera));
    clouds.params.enabled = true; clouds.mesh.visible = true;
    // clouds alone (no occluders)
    const solo = new ctx.THREE.Scene();
    const parent = clouds.root.parent;
    solo.add(clouds.root);
    const alone = await time(() => renderer.render(solo, camera));
    const byScale = {};
    for (const sc of [0.125, 0.25, 0.5, 1]) { clouds.params.scale = sc; byScale[sc] = await time(() => renderer.render(solo, camera)); }
    clouds.params.scale = 0.5;
    clouds.params.enabled = false;
    const compositeOnly = await time(() => renderer.render(solo, camera));
    clouds.params.enabled = true;
    const empty = new ctx.THREE.Scene();
    const emptyMs = await time(() => renderer.render(empty, camera));
    parent.add(clouds.root);
    renderer.render = orig;
    return { timer: !!ext, res: `${size.x}x${size.y}`, fullMs: full, withoutMs: without, deltaMs: +(full - without).toFixed(3), cloudsAloneMs: alone, byScale, emptyMs, compositeOnly };
  });
  out.push({ name, ...r });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();

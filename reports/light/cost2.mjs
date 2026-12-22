// GPU cost of sky work, robust to a shared GPU: the animation loop is stopped and each configuration is
// rendered N times back to back (timer query per frame); the MINIMUM is reported (contention only adds time).
//   node reports/light/cost2.mjs [port]
// Configurations per view:
//   base      shadows sampled, no shadow-map re-render, aerial perspective on (what a frame costs minus shadow passes)
//   c0/c1/c2  + re-render of that cascade's map
//   noShadow  cascades off (no sampling either)
//   noFog     scene.fog = null (no aerial perspective)
//   noSky     scene.background = null
import { chromium } from 'playwright';
const port = process.argv[2] || 5250;
const N = Number(process.argv[3] || 30);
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
const out = {};
for (const v of views) {
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  await page.waitForTimeout(6000); // streaming settles, shaders compiled
  out[v.name] = await page.evaluate(async (N) => {
    const g = window.__game, ctx = g.ctx, r = ctx.renderer, gl = r.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const post = g.post || ctx.post;
    const casc = ctx.atmosphere.cascades;
    const raf = () => new Promise((res) => requestAnimationFrame(res));
    r.setAnimationLoop(null);
    await raf();
    const B = 8; // renders per timer query (keeps the GPU clocked up, amortises contention)
    const L = casc.lights;
    const hold = () => L.forEach((l) => { l.shadow.needsUpdate = false; });
    const fog = ctx.scene.fog, bg = ctx.scene.background;
    const configs = {
      base: () => { hold(); },
      c0: () => { hold(); L[0].shadow.needsUpdate = true; },
      c1: () => { hold(); L[1].shadow.needsUpdate = true; },
      c2: () => { hold(); L[2].shadow.needsUpdate = true; },
      noFog: () => { hold(); ctx.scene.fog = null; },
      noSky: () => { hold(); ctx.scene.background = null; },
      noShadow: () => { hold(); casc.setEnabled(false); },
    };
    const restore = () => { ctx.scene.fog = fog; ctx.scene.background = bg; if (!casc.enabled) { casc.setEnabled(true); casc.update(); } };
    const times = Object.fromEntries(Object.keys(configs).map((k) => [k, []]));
    // warm-up: compile every variant
    for (const [k, set] of Object.entries(configs)) { set(); post.render(ctx.scene, ctx.camera); restore(); await raf(); }
    for (let round = 0; round < N; round++) {
      for (const [k, set] of Object.entries(configs)) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        for (let i = 0; i < B; i++) { set(); post.render(ctx.scene, ctx.camera); }
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        restore();
        times[k].push(q);
        await raf();
      }
    }
    for (let k = 0; k < 120; k++) await raf();
    const res = {};
    for (const [k, qs] of Object.entries(times)) {
      const t = qs.map((q) => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / B).sort((a, b) => a - b);
      res[k] = { min: +t[0].toFixed(3), p25: +t[Math.floor(t.length / 4)].toFixed(3) };
    }
    const d = (a, b) => +(a.min - b.min).toFixed(2);
    res.cost = {
      shadowSampling: d(res.base, res.noShadow),
      c0: d(res.c0, res.base), c1: d(res.c1, res.base), c2: d(res.c2, res.base),
      aerial: d(res.base, res.noFog), skyBackground: d(res.base, res.noSky),
    };
    res.cost.perFrame = +(res.cost.shadowSampling + res.cost.c0 + 0.5 * (res.cost.c1 + res.cost.c2) + res.cost.aerial + res.cost.skyBackground).toFixed(2);
    res.cost.frameMin = res.base.min;
    res.calls = r.info.render.calls;
    r.setAnimationLoop(null);
    return res;
  }, N);
  console.error(v.name, JSON.stringify(out[v.name].cost));
  await page.evaluate(() => window.location.reload());
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();

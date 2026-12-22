// Full ?robot=1 run: console errors / page errors / __game.errors over N seconds after ready.
//   node reports/perf-boot/robot-check.mjs http://127.0.0.1:4181/?robot=1 60
import { chromium } from 'playwright';
const [url, secs = '60'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const msgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') msgs.push(`${m.type()}: ${m.text()}`.slice(0, 300)); });
page.on('pageerror', (e) => msgs.push(`pageerror: ${String(e.stack || e).slice(0, 400)}`));
page.on('requestfailed', (r) => msgs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
await page.goto(url);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000 });
const p0 = await page.evaluate(() => ({ ...window.__game.ctx.player.state }));
await page.waitForTimeout(Number(secs) * 1000);
const out = await page.evaluate(() => {
  const g = window.__game, s = g.ctx.player.state, im = g.ctx.layers.terrain?.imagery?.stats, hz = g.ctx.layers.horizon?.timings;
  return { state: g.state, errors: g.errors, frames: g.frames, timings: g.timings, player: { x: s.x, z: s.z }, imagery: im, horizon: hz };
});
out.moved = Math.hypot(out.player.x - p0.x, out.player.z - p0.z);
out.console = msgs;
console.log(JSON.stringify(out, null, 1));
await browser.close();

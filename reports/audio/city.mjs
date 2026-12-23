// node reports/audio/city.mjs — ride spots in the full game with sound unlocked; dumps audio stats + output level.
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://127.0.0.1:5221/';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || /\[audio\]/.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)));
await page.routeWebSocket(/.*/, () => {}); // no HMR reloads while others edit
await page.goto(`${base}?skipIntro`);
await page.waitForFunction(() => window.__game?.ready && window.__game.teleport, null, { timeout: 180000 });
await page.waitForTimeout(3000);
await page.keyboard.press('KeyQ'); // unlock
const out = {};
const P = { stFrancois: [-50, -608], europe: [-300, -741], gare: [-369, -330], ouchy: [-500, 815], riponne: [-50, -1085], chauderon: [-579, -1043] };
for (const [name, [x, z]] of Object.entries(P)) {
  await page.evaluate(([x, z]) => window.__game.teleport(x, z, 0), [x, z]);
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(1000);
    seen.push(await page.evaluate(() => window.__game.ctx.layers.audio.stats()));
  }
  const last = seen.at(-1);
  out[name] = { ...last.city, oneShots: last.oneShots, nodes: last.persistentNodes, cpuAvgMs: last.cpuAvgMs, cpuMaxMs: last.cpuMaxMs };
}
out.gameErrors = await page.evaluate(() => window.__game.errors);
out.console = errors;
await browser.close();
console.log(JSON.stringify(out));

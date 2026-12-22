// Reload with stored dock/landmark progress → counters must show it (hud agent).
import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
await p.goto('http://127.0.0.1:5217/?skipIntro');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.evaluate(() => {
  const c = window.__game.ctx;
  localStorage.setItem('camonte:docks:visited', JSON.stringify(c.docks.map((d) => d.id)));
  const lm = c.landmarks.slice(0, 3).map((l) => l.id);
  localStorage.setItem('ca-monte:landmarks', JSON.stringify(lm));

});
await p.reload();
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(() => ({ hud: window.__game.ctx.hud.stats(), dom: [...document.querySelectorAll('.ct-val')].map((e) => e.textContent) }))));
await b.close();

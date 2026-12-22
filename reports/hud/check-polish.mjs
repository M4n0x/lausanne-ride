// nohud / debug-state / goal-toast check (hud agent).
import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const vis = (p) => p.evaluate(() => Object.fromEntries(['.hud-ride', '.hud-card', '.hud-toasts', '.hud-splash'].map((s) => {
  const e = document.querySelector(s); const cs = getComputedStyle(e); return [s, cs.display !== 'none' && cs.opacity !== '0'];
})));
const fire = (p) => p.evaluate(() => { const c = window.__game.ctx; c.events.emit('landmark:near', { landmark: { id: 'zz', name: 'Test' }, discovered: 1, total: 2 }); c.events.emit('toast', { text: 'x' }); c.events.emit('player:splash', {}); });
for (const url of ['/?skipIntro&nohud', '/?skipIntro']) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto('http://127.0.0.1:5217' + url);
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
  await p.waitForTimeout(2000);
  const toastText = await p.evaluate(() => document.querySelector('.hud-toasts').textContent);
  await fire(p); await p.waitForTimeout(400);
  console.log(url, 'ride', JSON.stringify(await vis(p)), 'goal toast:', JSON.stringify(toastText));
  if (!url.includes('nohud')) {
    await p.screenshot({ path: 'reports/hud/goal-toast-1280x720.png' });
    await p.evaluate(() => window.__game.setCamera(-300, 1100, 2300, 0, 430, -600)); await fire(p); await p.waitForTimeout(400);
    console.log(url, 'debug', JSON.stringify(await vis(p)));
    await p.evaluate(() => window.__game.teleport(-500, 800, 0)); await p.waitForTimeout(600);
    console.log(url, 'ride again', JSON.stringify(await vis(p)));
  }
  await p.close();
}
await b.close();

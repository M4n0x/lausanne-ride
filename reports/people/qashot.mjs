// QA repro shots: one fresh-ish page, each view waits until the game is out of 'loading', survives dev-server reloads.
//   node reports/people/qashot.mjs <views.json> <outdir> [only,names]
import { chromium } from 'playwright';
import fs from 'node:fs';
const [VIEWS, OUT, ONLY] = process.argv.slice(2);
const only = ONLY ? ONLY.split(',') : null;
const views = JSON.parse(fs.readFileSync(VIEWS, 'utf8')).filter((v) => !only || only.includes(v.name) || v.name === 'warm');
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const load = async () => {
  await page.goto('http://127.0.0.1:5284/?skipIntro' + (process.env.QS || ''));
  await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
};
await load();
let boot = await page.evaluate(() => performance.timeOrigin);
for (const v of views) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
      if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
      if (v.eval) await page.evaluate(v.eval);
      await page.waitForTimeout(800);
      await page.waitForFunction(() => window.__game?.state !== 'loading', null, { timeout: 90000, polling: 250 });
      await page.waitForTimeout(v.wait || 2500);
      if (v.eval && !v.teleport) await page.evaluate(v.eval);
      await page.evaluate(() => { if (window.__game?.ctx?.player) window.__game.ctx.player.inputOverride = null; }).catch(() => {});
      if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
      await page.waitForTimeout(300);
      const now = await page.evaluate(() => [performance.timeOrigin, window.__game?.state]);
      if (now[0] !== boot) { boot = now[0]; throw new Error('reloaded'); }
      if (v.name !== 'warm') await page.screenshot({ path: `${OUT}/${v.name}.png` });
      const info = await page.evaluate(() => { const g = window.__game.ctx, c = g.layers.people?.crowd; return { state: window.__game.state, live: c?.live, ms: g.layers.people?.stats?.().cpuMs }; }).catch(() => ({}));
      console.log(v.name, JSON.stringify(info));
      break;
    } catch (e) {
      console.log(v.name, 'retry', e.message.slice(0, 80));
      try { await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 240000 }); } catch { await load(); }
      boot = await page.evaluate(() => performance.timeOrigin);
      await page.waitForTimeout(4000);
    }
  }
}
await browser.close();

// Robust shooter: one page load per view, HMR socket stubbed (other agents edit files
// constantly), position check after the shot, retries. Usage:
//   node pipeline/hero-palud/shoot.mjs views.json outdir [port]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const [viewsFile, outdir, port = '5288'] = process.argv.slice(2);
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8'));
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
fs.mkdirSync(outdir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
for (const v of views) {
  if (only && !only.includes(v.name)) continue;
  let ok = false, note = '';
  for (let attempt = 0; attempt < 4 && !ok; attempt++) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await page.addInitScript(() => {
      const WS = window.WebSocket;
      window.WebSocket = function (url, proto) {
        if (proto === 'vite-hmr' || String(url).includes('token=')) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 0 };
        return new WS(url, proto);
      };
      window.WebSocket.prototype = WS.prototype; Object.assign(window.WebSocket, { OPEN: 1, CLOSED: 3, CONNECTING: 0, CLOSING: 2 });
    });
    try {
      await page.goto(`http://127.0.0.1:${port}/?skipIntro`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 150000, polling: 250 });
      if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
      if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
      if (v.eval) await page.evaluate(v.eval);
      await page.waitForTimeout(v.wait ?? 4000);
      const file = path.join(outdir, `${v.name}.png`);
      await page.screenshot({ path: file });
      const s = await page.evaluate(() => {
        const p = window.__game?.ctx?.player?.state;
        return { overlay: !!document.querySelector('vite-error-overlay'), state: window.__game?.state,
          x: p?.x, z: p?.z, calls: window.__game?.ctx?.renderer?.info?.render?.calls };
      });
      const posOk = !v.teleport || (Math.hypot(s.x - v.teleport[0], s.z - v.teleport[1]) < 8);
      ok = !s.overlay && posOk;
      note = `${v.name}: try ${attempt} overlay=${s.overlay} state=${s.state} pos=${s.x?.toFixed(1)},${s.z?.toFixed(1)} calls=${s.calls}`;
    } catch (e) { note = `${v.name}: try ${attempt} error ${String(e.message).slice(0, 120)}`; }
    await page.close();
  }
  console.log((ok ? 'OK  ' : 'FAIL ') + note);
}
await browser.close();

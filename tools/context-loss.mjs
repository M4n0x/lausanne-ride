// Lose the graphics context at a bad moment (WEBGL_lose_context) and see how the game ends up.
//   node tools/context-loss.mjs <url> [--case loading|flight|ride|gone|often] [--out dir]
// loading, flight, ride: lost and restored → the page must reload once and show a normal picture with a blue sky.
// gone: lost while riding, never restored → no errors in a loop, a message.  often: lost again after every reload → a message.
// Exit code 1 if a case fails. One browser, the cases one after another.
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const base = args.find((a) => /^https?:/.test(a)) || 'http://localhost:5173/', out = opt('out', null);
const cases = opt('case', 'loading,flight,ride,gone,often').split(',');
const url = (q) => base + (base.includes('?') ? '&' : '?') + 'nohud' + q;
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = 0;
for (const name of cases) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
  const errors = []; let loads = 0;
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('load', () => loads++);
  // the context as soon as three.js asks for it: window.__game.ctx comes later
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { const gl = get.call(this, type, ...a); if (type === 'webgl2' && gl && !window.__lose) window.__lose = gl.getExtension('WEBGL_lose_context'); return gl; }; });
  const lose = (back) => page.evaluate((b) => { window.__old = true; window.__lose.loseContext(); if (b) setTimeout(() => window.__lose.restoreContext(), 700); }, back);
  const ready = () => page.waitForFunction(() => !window.__old && window.__game?.ready === true, null, { timeout: 60000, polling: 50 });
  const message = () => page.waitForFunction(() => /graphics driver stopped/.test(document.getElementById('nogl')?.textContent || ''), null, { timeout: 20000 });
  let ok = true, what = '';
  try {
    await page.goto(url(name === 'flight' ? '' : '&skipIntro'), { waitUntil: 'commit' });
    if (name === 'loading' || name === 'often') {
      for (let i = 0; i < (name === 'often' ? 3 : 1); i++) {
        await page.waitForFunction(() => !window.__old && window.__lose && Object.keys(window.__game?.timings?.layers ?? {}).length > 5, null, { timeout: 60000, polling: 20 });
        await lose(true);
        await page.waitForTimeout(1500);
      }
    } else { await ready(); await page.waitForTimeout(1500); await lose(name !== 'gone'); }
    if (name === 'gone' || name === 'often') {
      const n0 = errors.length;
      await message(); await page.waitForTimeout(2000);
      const more = errors.length - n0;
      ok = more < 5; what = `message shown, ${more} errors meanwhile`;
    } else {
      await ready(); errors.length = 0; await page.waitForTimeout(2500);
      if (name !== 'flight') await page.evaluate(() => { const c = window.__game.ctx.camera.position; window.__game.setCamera(c.x, c.y + 150, c.z, c.x, c.y + 190, c.z - 300); }); // the sky fills the upper half
      await page.waitForTimeout(500);
      const png = await page.screenshot(out ? { path: `${out}/context-${name}.png` } : {});
      const [r, g, b] = await page.evaluate(async (s) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()); const c = new OffscreenCanvas(8, 8).getContext('2d'); c.drawImage(i, 300, 10, 700, 120, 0, 0, 8, 8); const d = c.getImageData(0, 0, 8, 8).data; const m = [0, 0, 0]; for (let k = 0; k < 256; k++) if (k % 4 < 3) m[k % 4] += d[k] / 64; return m.map(Math.round); }, png.toString('base64'));
      ok = b > 120 && b > r + 10 && !errors.length; what = `sky ${r},${g},${b}, page loaded ${loads}x${errors.length ? `, errors: ${[...new Set(errors)].slice(0, 3).join(' | ')}` : ''}`;
    }
  } catch (e) { ok = false; what = `${e.message.split('\n')[0]} ${[...new Set(errors)].slice(0, 3).join(' | ')}`; }
  if (out && (name === 'gone' || name === 'often')) { fs.mkdirSync(out, { recursive: true }); await page.screenshot({ path: `${out}/context-${name}.png` }); }
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${name}: ${what}`);
  if (!ok) failed++;
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);

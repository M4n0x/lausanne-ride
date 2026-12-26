#!/usr/bin/env node
// How one sees the ride, in the real game: the flight lands behind the rider and the view goes on into their eyes before Noélie asks for the bell,
// key C and what is remembered of it, the one hint about it, and that nothing of the rider hangs in the picture.
//   node tools/view-check.mjs --base http://127.0.0.1:4390 [--lang fr] [--shots dir] [--only opening|choice] (alone, `longest picture` says if the way in stutters)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { setLang, t } from '../src/lang/index.js';
import { RIDE } from '../src/world/ride.js';
import { VIEW } from '../src/player/view.js';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), shots = opt('shots', ''); setLang(lang); if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(`${lang} ${what}`, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const until = (p, f, arg, ms = 90000) => p.waitForFunction(f, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
const page = async (kept = {}) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
  await p.addInitScript((k) => { if (sessionStorage.once) return; sessionStorage.once = 1; for (const [a, b] of Object.entries(k)) localStorage.setItem(a, JSON.stringify(b)); }, kept); return p;
};
const start = async (p) => {
  await p.goto(`${base}/?start&noelie=${lang}&lang=${lang}`, { waitUntil: 'domcontentloaded' }); await until(p, () => document.querySelector('.ld-go')?.checkVisibility()); await p.keyboard.press('Enter');
};
const see = (p) => p.evaluate(() => { const { ctx } = window.__game, r = ctx.player.cameraRig, s = ctx.player.renderState, c = ctx.camera.position; return { mode: r.mode, inHead: r.inHead, away: +Math.hypot(c.x - s.x, c.z - s.z).toFixed(2), toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join('|') }; });
const kept = (p) => p.evaluate((k) => localStorage.getItem(k), VIEW), shot = (p, n) => shots && p.screenshot({ path: `${shots}/${lang}-${n}.png` });
const PLACE = { [RIDE]: { x: -51.6, y: 489.27, z: -825, heading: 0.15, greeted: [] } };

async function opening() {
  const p = await page(); await start(p); await until(p, () => window.__game?.ctx.state === 'flyover', null, 20000); await p.waitForTimeout(500);
  await p.evaluate(() => { // every picture from the landing to her question
    const { ctx } = window.__game, rig = ctx.player.cameraRig, L = (window.__log = { far: 0, step: 0, slow: 0, in: 0, ask: 0, toast: '' }); let was = null, t0 = 0, last = 0;
    const look = () => {
      const now = performance.now(), c = ctx.camera.position, s = ctx.player.renderState;
      if (ctx.state === 'ride') {
        t0 ||= now; const at = [c.x, c.y, c.z]; L.far = Math.max(L.far, Math.hypot(c.x - s.x, c.z - s.z));
        if (was) { L.step = Math.max(L.step, Math.hypot(...at.map((v, i) => v - was[i])) / Math.max(1, (now - last) / 16.7)); if (rig.mode === 'first' && !L.in) L.slow = Math.max(L.slow, Math.round(now - last)); }
        was = at; if (rig.inHead && !L.in) L.in = Math.round(now - t0); if (!L.ask && document.querySelector('.noelie').matches('.is-in.has-bell')) L.ask = Math.round(now - t0);
        L.toast += [...document.querySelectorAll('.toast')].map((e) => e.textContent).join('');
      }
      last = now; if (!L.ask || !L.in) requestAnimationFrame(look);
    }; look();
  });
  await p.keyboard.press('Space'); await until(p, () => window.__log.ask && window.__log.in, null, 30000); const L = await p.evaluate(() => window.__log);
  check('opening: one sees the rider first', L.far > 2.5, `${L.far.toFixed(1)} m behind`); check('opening: in their eyes when she asks for the bell', L.in > 2500 && L.in <= L.ask, `in ${L.in} ms, she asks ${L.ask} ms`);
  check('opening: a glide, no jump', L.step < 0.2, `${L.step.toFixed(2)} m a picture, longest picture ${L.slow} ms`); check('opening: without a message', !L.toast, L.toast); await p.waitForTimeout(900); await shot(p, 'bell');
  await p.keyboard.press('KeyB'); await p.waitForTimeout(400); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW');
  check('hint: comes once one rides', await until(p, (w) => document.querySelector('.hud-toasts').textContent.includes(w), t('cam.other'), 45000)); await p.waitForTimeout(400); await shot(p, 'hint');
  await start(p); await until(p, () => window.__game?.ctx.state === 'ride', null, 40000); check('back again: in their eyes at once', (await see(p)).mode === 'first' && (await see(p)).inHead);
  check('hint: only once', !(await until(p, (w) => document.querySelector('.hud-toasts').textContent.includes(w), t('cam.other'), 18000))); await p.close();
}
async function choice() {
  const p = await page(PLACE); await start(p); await until(p, () => window.__game?.ctx.state === 'ride', null, 40000); await p.waitForTimeout(600);
  let v = await see(p); check('an old ride goes on in their eyes', v.mode === 'first' && v.inHead, JSON.stringify(v));
  await p.keyboard.press('KeyC'); await p.waitForTimeout(1100); v = await see(p); check('C: behind the rider', v.mode === 'chase' && v.away > 2.5 && v.toast.includes(t('cam.chase')), JSON.stringify(v)); await shot(p, 'chase');
  await start(p); await until(p, () => window.__game?.ctx.state === 'ride', null, 40000); await p.waitForTimeout(600); v = await see(p); check('remembered: behind the rider', v.mode === 'chase' && v.away > 2.5, `${JSON.stringify(v)} ${await kept(p)}`);
  await p.keyboard.press('KeyC'); await p.waitForTimeout(300); check('the cinema is not remembered', JSON.parse(await kept(p)).mode === 'chase'); await p.keyboard.press('KeyC'); await p.waitForTimeout(1100);
  v = await see(p); check('C, C: in their eyes again, remembered', v.mode === 'first' && v.inHead && JSON.parse(await kept(p)).mode === 'first', JSON.stringify(v));
  // a new ride for somebody who rides behind the bike: the flight ends there and it stays so
  await p.evaluate(([r, k]) => { localStorage.removeItem(r); localStorage.setItem(k, JSON.stringify({ mode: 'chase', known: true })); }, [RIDE, VIEW]); await start(p);
  await until(p, () => window.__game?.ctx.state === 'flyover', null, 20000); await p.waitForTimeout(400); await p.keyboard.press('Space'); await until(p, () => window.__game.ctx.state === 'ride', null, 20000); await p.waitForTimeout(6500);
  v = await see(p); check('new ride, behind the bike: it stays so', v.mode === 'chase' && v.away > 2.5, JSON.stringify(v)); await p.close();
}
await Promise.all([opening, choice].filter((f) => !opt('only') || opt('only') === f.name).map((f) => f().catch((e) => check(f.name, false, e.message))));
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

#!/usr/bin/env node
// Noélie in the real game, with real keys and sound: greeting, bell, the way, sights, crash, menu, pause. Prints what she said and when.
//   node tools/noelie-ride.mjs --base http://127.0.0.1:4390 [--lang fr] [--outdir reports/noelie]
import { chromium } from 'playwright';
import fs from 'node:fs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), out = opt('outdir', 'reports/noelie');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), log = [];
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text().slice(0, 200)}`); });
await page.goto(`${base}/?skipIntro&noelie=${lang}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000, polling: 200 });
const T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(1);
const s = () => page.evaluate(() => { const n = window.__game.ctx.layers.noelie; const b = document.querySelector('.noelie'); return { ...n.stats(), caption: b.classList.contains('is-in') ? b.querySelector('p').textContent : '' }; });
const until = async (want, ms = 40000) => { const t = Date.now(); let v; do { v = await s(); if (want(v)) { console.log(at(), 'playing', v.playing, '|', v.caption); return v; } await page.waitForTimeout(100); } while (Date.now() - t < ms); console.log(at(), 'NOT REACHED', JSON.stringify(v)); process.exitCode = 1; return v; };
const shot = (n) => page.screenshot({ path: `${out}/${n}-${lang}.png` });
const quiet = () => until((v) => !v.playing);
await page.waitForTimeout(3500);
let v = await s(); console.log(at(), 'before any key:', v.playing, JSON.stringify(v.caption));
await page.keyboard.press('KeyC'); await until((x) => x.playing === 'hello' && x.caption); await shot('hello'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC');
await quiet(); await page.keyboard.press('KeyB'); await until((x) => x.playing === 'hello-bell' && x.caption); await quiet();
await page.waitForTimeout(500); await page.keyboard.press('KeyB'); await until((x) => /^bell-/.test(x.playing) && x.caption); await quiet();
await page.keyboard.press('KeyT'); await until((x) => /^way-/.test(x.playing) && x.caption); await quiet();
await page.evaluate(() => window.__game.teleport(-48.8, -815, 0)); // Place de la Palud
await until((x) => x.playing === 'palud' && x.caption); await page.waitForTimeout(6000); await shot('palud');
for (const how of ['window', 'tab']) { // another window in front, then another tab: silent at once, and on with the same line afterwards
  const r = await page.evaluate(async (tab) => {
    const n = window.__game.ctx.layers.noelie, sleep = (ms) => new Promise((f) => setTimeout(f, ms));
    document.hasFocus = () => false;
    if (tab) Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    if (tab) document.dispatchEvent(new Event('visibilitychange')); else window.dispatchEvent(new Event('blur'));
    await sleep(120);
    const soon = n.stats().sound, id = n.stats().playing, words = document.querySelector('.noelie p').textContent;
    await sleep(3000);
    const later = n.stats().sound, same = n.stats().playing === id && document.querySelector('.noelie p').textContent === words;
    delete document.hasFocus; delete document.hidden;
    await sleep(400);
    return { soon, later, same, back: n.stats().sound };
  }, how === 'tab');
  console.log(at(), `other ${how} in front:`, JSON.stringify(r));
  if (r.soon !== 'suspended' || r.later !== 'suspended' || !r.same || r.back !== 'running') process.exitCode = 1;
}
await page.keyboard.press('Escape'); await page.waitForTimeout(400); const a = await s(); await page.waitForTimeout(1500); const b = await s();
console.log(at(), 'paused:', a.playing, a.caption === '' && b.playing === a.playing ? 'held' : 'NOT HELD');
await page.click('[data-menu=noelie]'); await page.waitForTimeout(500); await shot('menu');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
v = await until((x) => x.playing === 'palud' && x.caption);
const timing = await page.evaluate(() => window.__game.timings.layers.noelie);
console.log('layer ms', timing, '| errors', JSON.stringify([...log, ...(await page.evaluate(() => window.__game.errors))]));
await browser.close();

#!/usr/bin/env node
// Welcome back, in the real game: each time one comes back she says another of her lines, all its words are on screen, and once every story is found the one for that.
//   node tools/hello-check.mjs --base http://127.0.0.1:4390 [--lang fr] [--shots dir]
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { RIDE } from '../src/world/ride.js';
import { STORAGE_KEY as STORIES } from '../src/world/landmarks/logic.js';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), shots = opt('shots', '');
const lines = JSON.parse(readFileSync(new URL(`../public/data/noelie/${lang}.json`, import.meta.url)));
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const p = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
await p.addInitScript(([k, v]) => { if (sessionStorage.once) return; sessionStorage.once = 1; localStorage.setItem(k, JSON.stringify(v)); }, [RIDE, { x: -51.6, y: 489.27, z: -825, heading: 0.15, greeted: [] }]);
const flat = (s) => s.replace(/\s+/g, ' ').trim();

/** Comes back once: what she says, and every caption seen until she is quiet */
async function back(n, want) {
  await p.goto(`${base}/?start&noelie=${lang}&lang=${lang}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelector('.ld-go')?.checkVisibility(), null, { timeout: 60000 });
  await p.keyboard.press('Enter');
  const id = await p.waitForFunction(() => window.__game?.ctx.state === 'ride' && window.__game.ctx.layers.noelie.stats().playing, null, { timeout: 60000, polling: 50 }).then((h) => h.jsonValue(), () => null);
  const seen = [], from = Date.now(); let sound = null, cut = false;
  for (let shot = false; Date.now() - from < 12000;) {
    const s = await p.evaluate(() => { const box = document.querySelector('.noelie'), { playing, sound } = window.__game.ctx.layers.noelie.stats(), r = box.getBoundingClientRect(); return { playing, sound, text: box.innerText, cut: r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight || box.scrollWidth > box.clientWidth + 1 }; });
    if (s.playing !== id) break;
    sound ??= s.sound; cut ||= s.cut; const text = flat(s.text); if (text && seen.at(-1) !== text) seen.push(text);
    if (shots && !shot && Date.now() - from > 900) { shot = true; await p.screenshot({ path: `${shots}/${lang}-${n}-${id}.png` }); }
    await p.waitForTimeout(60);
  }
  const took = (Date.now() - from) / 1000, words = (lines[id]?.c ?? []).map(([, w]) => flat(w)), missing = words.filter((w) => !seen.some((s) => s.includes(w)));
  check(`${lang} ${n}: ${want}`, id === want, id === want ? '' : `she said ${id}`);
  check(`${lang} ${n}: all its words, inside the picture`, words.length > 0 && !missing.length && !cut, JSON.stringify({ missing, cut, seen }));
  check(`${lang} ${n}: as long as the recording`, Math.abs(took - (lines[id]?.d ?? 0)) < 1.5, `${took.toFixed(1)} s of ${lines[id]?.d} s, sound ${JSON.stringify(sound)}`);
}
try {
  let n = 0; for (const want of ['hello-back-1', 'hello-back-2', 'bell-10', 'hello-back-1']) await back(++n, want);
  await p.evaluate((k) => localStorage.setItem(k, JSON.stringify(window.__game.ctx.landmarks.map((l) => l.id))), STORIES);
  await back(++n, 'hello-back-all');
} catch (e) { check('it ran', false, e.message); }
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

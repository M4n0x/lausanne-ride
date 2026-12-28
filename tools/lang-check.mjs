#!/usr/bin/env node
// Every screen of the real game in one language: nothing left in English, nothing cut off, and the switch (loading screen, pause menu, after a reload).
//   node tools/lang-check.mjs --base http://127.0.0.1:4390 --lang fr [--outdir reports/lang]
import { chromium } from 'playwright';
import fs from 'node:fs';
import en from '../src/lang/en.js';
import { LANGUAGES, setLang, t } from '../src/lang/index.js';
import { TOTAL } from './total.mjs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), out = opt('outdir', 'reports/lang');
fs.mkdirSync(out, { recursive: true });
const own = (await import(`../src/lang/${lang}.js`)).default, other = LANGUAGES.map(([l]) => l).find((l) => l !== lang && l !== 'en') ?? 'fr';
const same = new Set(Object.values(own)), foreign = lang === 'en' ? [] : Object.values(en).filter((s) => !same.has(s) && s.length > 2 && !s.includes('{'));
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', ok ? '' : more); if (!ok) bad++; };
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' }), page = await context.newPage();
page.on('pageerror', (e) => check(`page error ${e.message}`, false)); page.on('console', (m) => { if (m.type() === 'error') check(`console ${m.text().slice(0, 160)}`, false); });

/** Texts one can see, and those that don't fit their box. */
const read = () => page.evaluate(() => {
  const seen = [], cut = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const e = n.parentElement, s = n.data.trim(); if (!s || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (e.closest('script, style')) continue;
    seen.push(s);
    const range = document.createRange(); range.selectNodeContents(n); const r = range.getBoundingClientRect(); if (!r.width) continue;
    const scrolls = e.closest('.pm-panel, .help');
    if (r.right > innerWidth + 1 || r.left < -1 || (!scrolls && (r.bottom > innerHeight + 1 || r.top < -1))) cut.push(`off the screen: ${s}`);
    const box = e.closest('.panel, .ct, .pm-side, .pm-panel, .toast, .mm-legend, .hud-prompt, .hud-keyhint, .lang button, .q-seg button, .hud-card, .ld-tips li, .noelie');
    if (box) { const b = box.getBoundingClientRect(); if (r.right > b.right + 1 || r.left < b.left - 1) cut.push(`over the edge of ${box.className}: ${s}`); }
  }
  const boxes = (q) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility()).map((e) => [e.className, e.getBoundingClientRect()]);
  for (const q of ['.sp-row > *', '.ld-tips li > span:last-child, .ld-tips .ui-key', '.pm-side > *', '.ld-head > *']) { const all = boxes(q); all.forEach(([c, a], i) => all.slice(i + 1).forEach(([d, b]) => { if (a.width && b.width && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) cut.push(`${c} over ${d}`); })); }
  return { seen, cut: [...new Set(cut)] };
});
const look = async (what, wait = 350) => {
  await page.waitForTimeout(wait); const { seen, cut } = await read(), left = seen.filter((s) => foreign.includes(s));
  check(`${what}: no English`, !left.length, left.join(' | ')); check(`${what}: fits`, !cut.length, cut.join(' | ')); await page.screenshot({ path: `${out}/${what.replaceAll(' ', '-')}-${lang}.png` }); return seen;
};
setLang(lang);
// The loading screen, held still, starting in English: the switch turns everything at once.
let release; const held = new Promise((r) => { release = r; }); await page.route('**/data/people/**', async (r) => { await held; await r.continue(); });
await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.ld .lang');
await page.evaluate(() => { window.__labels = []; const e = document.querySelector('.ld-label'); new MutationObserver(() => window.__labels.push(e.textContent)).observe(e, { childList: true, characterData: true, subtree: true }); });
check('starts in the language of the browser', (await page.getAttribute('html', 'lang')) === 'en');
await page.click(`.ld [data-lang=${lang}]`); const start = await look('loading'); check('loading: its own words', start.includes(t('tip.steer')) && start.includes(`372 m · ${t('ld.lake')}`), start.join(' | '));
const from = await page.evaluate(() => window.__labels.length);
release(); await page.waitForFunction(() => window.__game?.state === 'flyover', null, { timeout: 90000, polling: 100 });
{ const names = new Set([...Object.entries(own).filter(([k]) => /^(load|ld)\./.test(k)).map(([, s]) => s), 'Ouchy', 'Gare', 'Saint-François', 'Palud', 'Flon', 'Galerie Saint-François', 'Chauderon', 'Riponne', 'Simplon', 'Sagrave', 'Noélie']);
  const labels = [...new Set((await page.evaluate(() => window.__labels)).slice(from))]; check(`loading: names what it loads (${labels.length})`, labels.length > 1 && labels.every((s) => names.has(s)), labels.filter((s) => !names.has(s)).join(' | ')); }
await page.waitForFunction(() => document.querySelector('.hud-caption.is-in .cap-title')?.textContent === 'Ouchy', null, { timeout: 30000, polling: 100 }); await look('flight', 900);
await page.keyboard.press('Space'); await page.waitForFunction(() => window.__game.ctx.state === 'ride', null, { timeout: 30000, polling: 100 });
const land = await look('landing', 2300); check('landing: first message', land.some((s) => s === t('first.alone', { n: TOTAL })), land.join(' | ')); // no Noélie under automation
await page.evaluate(() => { const d = window.__game.ctx.docks.find((k) => k.id === 'musee-olympique'); window.__game.teleport(d.spawn.x, d.spawn.z, d.spawn.heading); }); const dock = await look('station', 900); check('station discovered', dock.includes(t('docks.found', { name: 'Musée Olympique' })), dock.join(' | '));
await page.keyboard.press('KeyN'); await look('sound', 300); await page.keyboard.press('KeyN');
await page.evaluate(() => { const l = window.__game.ctx.landmarks.find((k) => k.id === 'palud'); window.__game.teleport(l.post[0] + 1.2, l.post[2] + 1.5, Math.atan2(l.look[0] - l.post[0], -(l.look[2] - l.post[2]))); }); await page.waitForSelector('.hud-card.is-in', { timeout: 15000 }); await look('card', 900);
await page.keyboard.press('KeyM'); await look('map', 700); await page.keyboard.press('KeyM'); await page.keyboard.press('KeyH'); await look('help'); await page.keyboard.press('KeyH');
await page.keyboard.press('Escape'); await page.waitForSelector('.pm:not([hidden])'); await look('pause');
for (const id of ['stories', 'controls', 'quality', 'teleport', 'new', 'credits']) { await page.click(`[data-menu=${id}]`); await look(`menu ${id}`, id === 'credits' ? 900 : 300); if (id !== 'credits') await page.click(`[data-menu=${id}]`); }
await page.click('[data-menu=credits]'); await page.click('[data-menu=stories]');
await page.click(`.pm [data-lang=${other}]`); await page.waitForTimeout(200); setLang(other); let now = (await read()).seen;
check('switched in the pause menu, with a panel open', now.includes(t('menu.resume')) && now.includes(t('st.lead', { n: 1, total: TOTAL })) && now.includes(t('hud.grade')) && now.includes(t('menu.count', { n: 1, total: TOTAL })), now.join(' | '));
check('the button keeps the focus', await page.evaluate((l) => document.activeElement?.dataset.lang === l, other)); check('html lang', (await page.getAttribute('html', 'lang')) === other);
await page.setViewportSize({ width: 910, height: 640 }); await page.click(`.pm [data-lang=${lang}]`); setLang(lang); await look('pause small'); await page.click('[data-menu=quality]'); await look('quality small');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await look('ride small', 500);
const again = await context.newPage(); await again.goto(`${base}/?skipIntro`, { waitUntil: 'domcontentloaded' }); await again.waitForSelector('.ld'); check('remembered', (await again.getAttribute('html', 'lang')) === lang);
await browser.close(); console.log(bad ? `${bad} WRONG` : 'all ok'); process.exit(bad ? 1 : 0);

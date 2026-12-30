#!/usr/bin/env node
// The page for phones (src/ui/phone.js) in a real browser: on small and large screens, in every language, with and without a share sheet, and the way from there into the game.
//   node tools/phone-check.mjs --base http://127.0.0.1:4173 [--outdir reports/phone]
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
import { setLang, t } from '../src/lang/index.js';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4173'), out = opt('outdir', 'reports/phone');
fs.mkdirSync(out, { recursive: true });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : `WRONG ${JSON.stringify(more)}`); if (!ok) bad++; };
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--mute-audio'] });
const SITE = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/rel="canonical" href="([^"]+)"/)[1];

/** A new visitor → { page, asked: what was loaded, errors, kb() } */
async function visit(device, locale, { share = false, path = '/?utm=x' } = {}) {
  const context = await browser.newContext({ ...device, locale, permissions: ['clipboard-read', 'clipboard-write'] }), page = await context.newPage(), asked = [], errors = [];
  let bytes = 0; const net = await context.newCDPSession(page); await net.send('Network.enable'); net.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => { asked.push(new URL(r.url()).pathname); if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.addInitScript((yes) => { if (yes) navigator.share = async (what) => { (window.shared ??= []).push(what); if (window.shared.length > 1) throw new DOMException('closed', 'AbortError'); }; else delete Navigator.prototype.share; }, share);
  await page.goto(base + path);
  return { page, asked, errors, kb: () => bytes / 1000 };
}
const word = (lang, key) => { setLang(lang); const s = t(key); setLang('en'); return s; };

await Promise.all([
  ['phone', devices['iPhone 14'], 'fr'], ['small', devices['iPhone SE'], 'de'], ['android', devices['Galaxy S9+'], 'en'], ['narrow', { ...devices['iPhone SE'], viewport: { width: 360, height: 640 }, screen: { width: 360, height: 640 } }, 'fr'],
  ['side', devices['iPhone 14 landscape'], 'de'], ['tablet', devices['iPad Mini'], 'fr'],
].flatMap(([name, device, lang]) => [true, false].map(async (share) => {
  const id = `${name}-${lang}-${share ? 'share' : 'copy'}`, v = await visit(device, `${lang}-CH`, { share }), { page } = v;
  await page.waitForSelector('.ph'); await page.waitForFunction(() => document.querySelector('.ph-img').naturalWidth > 0); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${id}.png` });
  const see = await page.evaluate(() => {
    const el = document.querySelector('.ph'), box = (q) => el.querySelector(q).getBoundingClientRect(), first = box('.ph-first'), title = box('.ph-title'), img = box('.ph-img');
    const size = Math.max(img.width, img.height), spare = size - img.height, at = parseFloat(getComputedStyle(el.querySelector('.ph-img')).objectPosition.split(' ')[1]) / 100;
    return { game: !!window.__game, wide: el.scrollWidth > innerWidth, first: first.bottom <= innerHeight, title: title.bottom, tower: img.top - spare * at + size * 0.385, words: [...el.querySelectorAll('h2, button.ph-first')].map((e) => e.textContent), url: el.querySelector('.ph-url').textContent };
  });
  check(`${id}: no game, ${Math.round(v.kb())} KB`, !see.game && v.kb() < 300 && !v.asked.some((a) => /\/data\/|main|three/.test(a)), v.asked);
  check(`${id}: its words`, see.words[0] === word(lang, 'phone.title') && see.words[1] === word(lang, share ? 'phone.send' : 'phone.copy') && SITE.includes(see.url), see);
  check(`${id}: fits, the red button in sight, the title clear of the tower`, !see.wide && see.first && see.title <= see.tower, see);
  if (share) {
    await page.click('.ph-first'); await page.click('.ph-first'); // the second time they close the sheet
    const got = await page.evaluate(() => ({ shared: window.shared, second: document.querySelector('.ph-second').textContent }));
    check(`${id}: shares the plain link`, got.shared.length === 2 && got.shared[0].url === SITE && got.second === word(lang, 'phone.copy'), got);
  }
  await page.click(share ? '.ph-second' : '.ph-first'); await page.waitForTimeout(100);
  check(`${id}: says that it is copied`, (await page.textContent(share ? '.ph-second' : '.ph-first')) === word(lang, 'phone.copied'));
  await page.click('.ph [data-lang=en]'); check(`${id}: changes the language`, (await page.textContent('.ph h2')) === word('en', 'phone.title'));
  check(`${id}: no errors`, !v.errors.length, v.errors);
  await page.context().close();
})));

// the clipboard holds one text for all pages: once, alone
{ const v = await visit(devices['iPhone 14'], 'fr-CH'); await v.page.click('.ph-first'); await v.page.waitForTimeout(100); const text = await v.page.evaluate(() => navigator.clipboard.readText()); check('the copied link', text === SITE, text); await v.page.context().close(); }

// into the game: "try it here anyway" on a phone, and at once on a computer
await Promise.all([['phone', devices['iPhone 14'], true], ['computer', { viewport: { width: 1280, height: 720 } }, false]].map(async ([name, device, page]) => {
  const v = await visit(device, 'fr-CH', { path: '/?start' });
  if (page) await v.page.click('.ph-try button');
  const ready = await v.page.waitForSelector('.ld-go', { timeout: 60000 }).then(() => true, () => false);
  const left = await v.page.evaluate(() => ({ page: !!document.querySelector('.ph'), errors: window.__game?.errors }));
  check(`${name}: the game starts`, ready && !left.page && !left.errors?.length && !v.errors.length, { ready, left, errors: v.errors });
  check(`${name}: ${page ? 'its own' : 'the first'} picture`, v.asked.some((a) => a.endsWith(page ? '/phone.webp' : '/data/opening.webp')) && (page || !v.asked.some((a) => a.endsWith('/phone.webp'))));
  await v.page.context().close();
}));
await browser.close();
console.log(bad ? `${bad} WRONG` : 'all ok'); process.exit(bad ? 1 : 0);

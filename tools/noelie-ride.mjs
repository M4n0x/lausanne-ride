#!/usr/bin/env node
// Noélie in the real game, with real keys and sound: greeting, bell, a newcomer's first story, T, a hint, a sight, the dialog's tiles, menu, pause, the list of stories. Prints what she said and when.
//   node tools/noelie-ride.mjs --base http://127.0.0.1:4390 [--lang fr] [--outdir reports/noelie]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { setLang, t } from '../src/lang/index.js';
import { TOTAL } from './total.mjs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), out = opt('outdir', 'reports/noelie');
fs.mkdirSync(out, { recursive: true });
setLang(lang); // the whole game speaks her language
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), log = [];
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text().slice(0, 200)}`); });
await page.addInitScript(() => { if (!localStorage.getItem('ca-monte:landmarks')) localStorage.setItem('ca-monte:landmarks', '["denantou"]'); }); // has been here before
await page.goto(`${base}/?skipIntro&noelie=${lang}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000, polling: 200 });
const T0 = Date.now(), at = () => ((Date.now() - T0) / 1000).toFixed(1);
const s = (p = page) => p.evaluate(() => { const n = window.__game.ctx.layers.noelie; const b = document.querySelector('.noelie'); return { ...n.stats(), caption: b.classList.contains('is-in') && !b.classList.contains('is-solo') ? b.querySelector('p').textContent : '' }; });
const until = async (want, ms = 40000, p = page) => { const t = Date.now(); let v; do { v = await s(p); if (want(v)) { console.log(at(), 'playing', v.playing, '|', v.caption); return v; } await p.waitForTimeout(100); } while (Date.now() - t < ms); console.log(at(), 'NOT REACHED', JSON.stringify(v)); process.exitCode = 1; return v; };
const shot = (n, p = page) => p.screenshot({ path: `${out}/${n}-${lang}.png` });
const quiet = () => until((v) => !v.playing);
await page.waitForTimeout(3500);
const check = (what, ok, more = '') => { console.log(at(), what, ok ? 'ok' : 'WRONG', more); if (!ok) process.exitCode = 1; };
const toast = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '));
const first = await toast(page); check('been here before: no first message', !first, first); await shot('landing');
let v = await s(); console.log(at(), 'before any key:', v.playing, JSON.stringify(v.caption));
/** The dialog and the map as they are drawn at this moment. */
const look = (p = page) => p.evaluate(() => {
  const q = (c) => document.querySelector(c), on = (c) => { const e = q(c), r = e.getBoundingClientRect(); return !!r.width && getComputedStyle(e).visibility === 'visible'; };
  const r = (c) => q(c).getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  return { target: window.__game.ctx.layers.noelie.target()?.id ?? null, way: on('.noelie-way') && q('.noelie-way span').textContent, story: on('.noelie-story'), words: on('.noelie-words'), bell: on('.noelie-bell'), press: on('.noelie-press') && q('.noelie-press').textContent, prompt: q('.hud-prompt').classList.contains('is-in'),
    right: !on('.noelie-words') || ['.noelie-way', '.noelie-story', '.noelie-bell'].every((c) => !on(c) || Math.abs(r(c).left - r('.noelie-words').right) < 1.5),
    name: q('.noelie-name b').textContent, covers: ['.hud-speed', '.hud-map', '.hud-prompt.is-in'].filter((c) => q(c) && hit(r('.noelie'), r(c))) };
});
const expect = async (what, want, p = page) => { const v = await look(p); const bad = Object.entries({ covers: [], right: true, bell: false, press: false, ...want }).filter(([k, x]) => (x instanceof RegExp ? !x.test(v[k]) : JSON.stringify(v[k]) !== JSON.stringify(x))); console.log(at(), what, bad.length ? 'WRONG' : 'ok', JSON.stringify(v)); if (bad.length) process.exitCode = 1; };
const PRESS = { en: 'PressBto ring your bell', fr: 'Appuyez surBpour sonner', de: 'Drücken SieBzum Klingeln' }[lang], ASKS = { bell: true, press: PRESS, words: true, prompt: false, way: false };
const asks = (p) => p.waitForFunction(() => document.querySelector('.noelie').matches('.is-in.has-bell'), null, { timeout: 30000, polling: 50 });
/** A first ride: the bike waits for the bell; the key is shown, and counts, once she asks for it; the red bar jumps when somebody pedals; the bell frees it; then the first story, once the rider rides. */
async function newcomer() {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => log.push(`newcomer: ${e.message}`));
  const lines = JSON.parse(fs.readFileSync(new URL(`../public/data/noelie/${lang}.json`, import.meta.url))).hello.c.map((c) => c[1]), last = lines.at(-1);
  await p.addInitScript((second) => { // what is on the screen, picture by picture; and a ring in the middle of her greeting
    const log = window.__log = [], jumps = window.__jumps = { bar: 0, words: 0 }, jump = Element.prototype.animate; let rang = false;
    Element.prototype.animate = function (...a) { if (this.matches('.noelie-press')) jumps.bar++; else if (this.matches('.noelie-words')) jumps.words++; return jump.apply(this, a); };
    const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyB', key: 'b', bubbles: true }));
    const tick = () => {
      const g = window.__game, b = document.querySelector('.noelie');
      if (g?.ready && b) {
        const now = { playing: g.ctx.layers.noelie.stats().playing ?? null, words: b.matches('.is-in:not(.is-solo)') ? b.querySelector('p').textContent : '', key: b.matches('.is-in.has-bell'), held: g.ctx.player.held?.() === true, rang }, was = log.at(-1);
        if (!was || Object.keys(now).some((k) => now[k] !== was[k])) log.push({ ...now, hops: jumps.words });
        if (!rang && now.words === second) { rang = true; key('keydown'); key('keyup'); }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, lines[1]);
  await p.goto(`${base}/?skipIntro&noelie=${lang}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__game?.ctx?.layers?.noelie?.stats, null, { timeout: 120000, polling: 100 }); await p.keyboard.press('KeyQ'); // any key: sound on
  await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000, polling: 100 });
  const bike = () => p.evaluate(() => { const { x, z, speed } = window.__game.ctx.player.state; return { x, z, speed, jumps: window.__jumps }; }), start = await bike(); await p.keyboard.down('KeyW');
  await until((x) => x.playing === 'hello' && x.caption, 15000, p); await shot('first-words', p); await p.waitForFunction(() => window.__log.some((e) => e.key), null, { timeout: 30000, polling: 50 });
  const seen = await p.evaluate(() => window.__log), first = seen.findIndex((e) => e.key), before = seen.slice(0, first), told = JSON.stringify(seen.slice(0, first + 1));
  check('newcomer: no key while she says hello', lines.slice(0, -1).every((c) => before.some((e) => e.words === c)), told);
  check('newcomer: a ring before she asks is just a ring', before.some((e) => e.rang) && before.every((e) => e.held || !e.rang), told);
  check('newcomer: the key comes with her question', seen[first].words === last && seen[first].playing === 'hello', seen[first].words); check('newcomer: her words hop when they pedal before that', seen[first].hops >= 1 && seen[first].hops <= 4, seen[first].hops);
  await expect('newcomer: she asks', ASKS, p); await shot('held', p);
  await until((x) => !x.playing, 15000, p); await p.waitForTimeout(10000); await expect('newcomer: she waits, her question stays', ASKS, p); await shot('bell', p);
  for (const width of [1000, 910]) { await p.setViewportSize({ width, height: 700 }); await p.waitForTimeout(250); await expect(`the bell, ${width} px wide`, ASKS, p); check('the bar holds its words', await p.evaluate(() => { const e = document.querySelector('.noelie-press'); return e.scrollWidth <= e.clientWidth; })); }
  await shot('bell-small', p); await p.setViewportSize({ width: 1280, height: 720 });
  const still = await bike(); check('newcomer: the bike waits', Math.hypot(still.x - start.x, still.z - start.z) < 0.05, JSON.stringify(still)); check('newcomer: the bar jumps', still.jumps.bar >= 5, JSON.stringify(still.jumps)); check('newcomer: no "ride anywhere" yet', !(await toast(p)), await toast(p));
  const gone = await p.evaluate(() => new Promise((done) => { // from the key to the first picture without the bar
    let t = 0; const box = document.querySelector('.noelie'), look = () => (box.matches('.is-in.has-bell') && performance.now() - t < 2000 ? requestAnimationFrame(look) : done(Math.round(performance.now() - t)));
    window.addEventListener('keydown', () => { t = performance.now(); look(); }, { once: true, capture: true }); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'b', bubbles: true })), 50);
  })); check('rang: the bar leaves at once', gone < 300, `${gone} ms`);
  await p.waitForTimeout(1200); const free = await bike(); check('newcomer: the bell frees the bike', free.speed > 1.5, JSON.stringify(free)); await until((x) => x.playing === 'hello-bell' && x.caption, 5000, p); await expect('newcomer: she answers while they ride', { words: true, prompt: false }, p);
  await p.keyboard.up('KeyW'); await p.waitForTimeout(800); check('newcomer: first message', (await toast(p)).includes(t('first.her', { n: TOTAL })), await toast(p)); await until((x) => !x.playing, 20000, p);
  await p.keyboard.down('KeyW'); await until((x) => x.playing === 'hint-ahead' && x.caption, 15000, p);
  await expect('newcomer: the first story', { target: 'chateau-ouchy', way: /m$/, words: true, name: '' }, p); await p.keyboard.up('KeyW'); await shot('first', p); await p.close();
}
const fresh = newcomer().catch((e) => check('newcomer', false, e.message));
await page.keyboard.press('KeyC'); await until((x) => /^(hello-back-|bell-10)/.test(x.playing) && x.caption); await expect('a short welcome back', { words: true, prompt: false, story: false, way: false }); await shot('back'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC');
check('been here before: free to go', await page.evaluate(() => !window.__game.ctx.player.held())); await quiet(); await page.waitForTimeout(600); await expect('and nothing more: no bell to ring', { words: false, prompt: false });
await page.waitForTimeout(500); await page.keyboard.press('KeyB'); await until((x) => /^bell-/.test(x.playing) && x.caption); await expect('not a newcomer: no first story', { target: null, prompt: false }); await quiet();
const set = (o) => page.evaluate((c) => window.__game.ctx.layers.noelie.set(c), o);
await page.keyboard.press('KeyT'); await until((x) => /^hint-/.test(x.playing) && x.caption);
await expect('T: arrow, distance and name', { target: /./, way: /\d.k?m$/, story: false, words: true, name: /./ }); await shot('ask'); await quiet();
await page.waitForTimeout(400); await expect('the arrow stays', { target: /./, way: /m$/, words: false, name: '' });
await page.evaluate(() => window.__game.teleport(-30.1, -582.2, 1.75)); // Place Saint-François: the post behind the church is on the left
await page.waitForTimeout(10500); // quiet for a hint, too short for small talk (here, not before: after 20 s on one spot she says something about it)
await page.keyboard.down('KeyW'); await until((x) => x.playing === 'hint-left' && x.caption); await page.keyboard.up('KeyW');
await page.waitForTimeout(300); await expect('a hint keeps the name to itself', { target: 'saint-francois', way: /m$/, story: false, words: true, name: '' }); await shot('hint');
const longest = await page.evaluate(async (l) => Object.values(await (await fetch(`data/noelie/${l}.json`)).json()).flatMap((v) => v.c.map((c) => c[1])).sort((a, b) => b.length - a.length)[0], lang);
for (const width of [1000, 910]) { // the longest words of this language, in small windows
  await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(250);
  const covers = await page.evaluate((words) => {
    const p = document.querySelector('.noelie p'), was = p.textContent; p.textContent = words;
    const r = (c) => document.querySelector(c).getBoundingClientRect(), b = r('.noelie'), out = ['.hud-speed', '.hud-map'].filter((c) => { const o = r(c); return b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top; });
    p.textContent = was; return out;
  }, longest);
  check(`long words, ${width} px wide`, !covers.length, JSON.stringify(covers));
}
await shot('hint-small'); await page.setViewportSize({ width: 1280, height: 720 });
await set({ subtitles: false }); await page.waitForTimeout(400); await expect('without subtitles', { target: 'saint-francois', way: /m$/, words: false }); await set({ subtitles: true });
await page.evaluate(() => { const l = window.__game.ctx.landmarks.find((k) => k.id === 'palud'); window.__game.teleport(l.post[0] + 1.2, l.post[2] + 1.5, Math.atan2(l.look[0] - l.post[0], -(l.look[2] - l.post[2]))); }); // in the ring of Place de la Palud, looking at the fountain
await until((x) => x.playing === 'palud' && x.caption); await page.waitForTimeout(6000); await expect('a story', { story: true, way: false, words: true, name: /Palud/ }); await shot('palud');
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
    let ms = 0; for (; ms < 2000 && n.stats().sound !== 'running'; ms += 50) await sleep(50); // the computer's sound takes a moment to wake
    return { soon, later, same, back: n.stats().sound, ms };
  }, how === 'tab');
  console.log(at(), `other ${how} in front:`, JSON.stringify(r));
  if (r.soon !== 'suspended' || r.later !== 'suspended' || !r.same || r.back !== 'running') process.exitCode = 1;
}
await page.keyboard.press('Escape'); await page.waitForTimeout(400); const a = await s(); await page.waitForTimeout(1500); const b = await s();
console.log(at(), 'paused:', a.playing, a.caption === '' && b.playing === a.playing ? 'held' : 'NOT HELD');
await page.click('[data-menu=noelie]'); await page.waitForTimeout(500); await shot('menu');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
v = await until((x) => x.playing === 'palud' && x.caption);
await page.keyboard.press('Escape'); await page.click('[data-menu=stories]'); await page.waitForTimeout(400); await shot('stories');
const list = () => page.evaluate(() => ({ lead: document.querySelector('.pm-panel .pm-lead').textContent, listen: [...document.querySelectorAll('[data-story]')].map((e) => e.dataset.story), open: document.querySelectorAll('.sl-open li').length, state: window.__game.ctx.state }));
v = await list(); check('the list', v.listen.includes('palud') && v.lead === t('st.lead', { n: TOTAL - v.open, total: TOTAL }), JSON.stringify(v));
await page.click('[data-story=palud]'); await until((x) => x.playing === 'palud' && x.caption); await expect('listen again', { story: true, name: /Palud/ }); check('riding on', (await list().catch(() => ({ state: 'ride' }))).state === 'ride');
// another language in the pause menu, while she is talking: she stops, and goes on in that one
const other = lang === 'de' ? 'fr' : 'de', theirs = JSON.parse(fs.readFileSync(new URL(`../public/data/noelie/${other}.json`, import.meta.url)));
await page.keyboard.press('Escape'); await page.click(`.pm [data-lang=${other}]`); await page.waitForFunction((l) => window.__game.ctx.layers.noelie.stats().lang === l, other, { timeout: 5000 });
await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('KeyT'); await until((x) => /^hint-/.test(x.playing) && x.caption); await page.keyboard.press('KeyB'); await quiet(); await page.waitForTimeout(300);
await page.keyboard.press('KeyB'); v = await until((x) => /^bell-/.test(x.playing) && x.caption); check(`she speaks ${other} now`, theirs[v.playing].c.some((c) => c[1] === v.caption), v.caption); await quiet();
await set({ voice: false }); await page.waitForTimeout(400); await expect('voice off', { target: null, words: false, way: false, story: false });
await page.keyboard.press('Escape'); await page.click('[data-menu=stories]'); v = await list(); check('voice off: nothing to listen to', !v.listen.length && v.open < TOTAL, JSON.stringify(v));
await fresh;
const alone = await browser.newPage({ viewport: { width: 1280, height: 720 } }); alone.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
await alone.goto(`${base}/?skipIntro&noelie=off&lang=${lang}`, { waitUntil: 'domcontentloaded' }); await alone.waitForSelector('.toast', { timeout: 60000 }); const second = await toast(alone); check('without her', second === t('first.alone', { n: TOTAL }), second);
await alone.keyboard.press('Escape'); await alone.click('[data-menu=stories]'); check('without her: the list', await alone.evaluate((n) => document.querySelectorAll('.sl-open li').length === n && !document.querySelector('[data-story]'), TOTAL));
const timing = await page.evaluate(() => window.__game.timings.layers.noelie);
console.log('layer ms', timing, '| errors', JSON.stringify([...log, ...(await page.evaluate(() => window.__game.errors))]));
await browser.close();

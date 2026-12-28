#!/usr/bin/env node
// Coming back to a ride, in the real game: under a bridge, an old save without a place, left before and after the bell, a place that is gone, her voice off.
//   node tools/continue-check.mjs --base http://127.0.0.1:4390 [--lang fr]
import { chromium } from 'playwright';
import { setLang, t } from '../src/lang/index.js';
import { RIDE } from '../src/world/ride.js';
import { STORAGE_KEY as STORIES } from '../src/world/landmarks/logic.js';
import { TOTAL } from './total.mjs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'); setLang(lang);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const until = (p, f, arg, ms = 90000) => p.waitForFunction(f, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
/** The start screen of a browser that remembers `kept` */
async function open(kept, p) {
  if (!p) {
    p = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
    await p.addInitScript((k) => { if (sessionStorage.once) return; sessionStorage.once = 1; for (const [a, b] of Object.entries(k)) localStorage.setItem(a, JSON.stringify(b)); }, kept);
  }
  await p.goto(`${base}/?start&noelie=${lang}&lang=${lang}`, { waitUntil: 'domcontentloaded' });
  await until(p, () => document.querySelector('.ld-go')?.checkVisibility());
  return { p, go: await p.textContent('.ld-go'), was: await p.evaluate(() => document.querySelector('.ld-was')?.textContent ?? null) };
}
const ride = async (p) => { await p.keyboard.press('Enter'); if (await until(p, () => window.__game.ctx.state === 'flyover', null, 700)) { await p.waitForTimeout(400); await p.keyboard.press('Space'); } return until(p, () => window.__game.ctx.state === 'ride', null, 20000); };
const at = (p) => p.evaluate(() => { const { x, y, z } = window.__game.ctx.player.state; return { x, y, z }; }), OUCHY = [-402, 806];
const near = (a, [x, z], m) => Math.hypot(a.x - x, a.z - z) < m;

const CASES = {
  async bridge() {
    const { p } = await open({ [STORIES]: ['gare'] }); // first: a spot under one
    const spot = await p.evaluate(() => { const c = window.__game.ctx.collision; for (const d of c.decks) { if (d.kind !== 'bridge' && !/bridge|pont/i.test(`${d.kind} ${d.id}`)) continue; const x = (d.x0 + d.x1) / 2, z = (d.z0 + d.z1) / 2, up = c.groundAt(x, z, Infinity, {}).y, low = c.groundAt(x, z, c.hf.getHeight(x, z) + 0.05, {}); if (up - low.y > 7 && low.kind !== 'water' && !c.insideSolid(x, z, low.y + 0.5) && !c.collide(x, z, 1.5, low.y, {}).hit) return { x, y: low.y, z, up }; } return null; });
    check('bridge: found one', !!spot, JSON.stringify(spot)); if (!spot) return;
    await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify({ x: s.x, y: s.y, z: s.z, heading: 1, greeted: [] })), [RIDE, spot]);
    await open(null, p); await ride(p); await p.waitForTimeout(500); const a = await at(p); check('bridge: back under it, not on it', near(a, [spot.x, spot.z], 1.5) && Math.abs(a.y - spot.y) < 0.6, JSON.stringify(a));
  },
  async old() {
    const { p, go, was } = await open({ [STORIES]: ['gare', 'palud'] }); check('old save: it goes on', go === t('ld.goon') && was.startsWith(`${t('ld.was', { n: 2, total: TOTAL })} · `), `${go} | ${was}`);
    await ride(p); check('old save: from the start', near(await at(p), OUCHY, 3), JSON.stringify(await at(p)));
  },
  async bell() {
    let { p, go, was } = await open({}); check('first ride: new', go === t('ld.go') && was === null, `${go} | ${was}`);
    await ride(p); await p.waitForTimeout(2500); ({ go, was } = await open(null, p)); check('left before the bell: still new', go === t('ld.go') && was === null, `${go} | ${was}`);
    await ride(p); await until(p, () => document.querySelector('.noelie').matches('.is-in.has-bell'), null, 20000); await p.keyboard.press('KeyB'); await p.waitForTimeout(2500);
    ({ go, was } = await open(null, p)); check('left after the bell: it goes on', go === t('ld.goon') && was.startsWith(`${t('ld.was', { n: 0, total: TOTAL })} · `), `${go} | ${was}`);
    await ride(p); check('left after the bell: free to go', await until(p, () => !window.__game.ctx.player.held() && /^(hello-back-|bell-10)/.test(window.__game.ctx.layers.noelie.stats().playing), null, 10000));
  },
  async gone() { // in the lake; in the air
    const { p, go } = await open({ [RIDE]: { x: -400, y: 372, z: 1100, heading: 0, greeted: [] } }); check('in the lake: it goes on', go === t('ld.goon'), go);
    await ride(p); check('in the lake: from the start', near(await at(p), OUCHY, 3), JSON.stringify(await at(p)));
  },
  async silent() {
    const { p } = await open({ [RIDE]: { x: -51.6, y: 489.27, z: -825, heading: 0.15, greeted: [] }, 'ca-monte:noelie': { voice: false } }); await ride(p); await p.waitForTimeout(3500); await until(p, () => !document.querySelector('.toast'), null, 2500); // the name of the station beside it
    const v = await p.evaluate(() => ({ words: document.querySelector('.noelie').matches('.is-in'), toast: document.querySelector('.toast')?.textContent ?? '', held: window.__game.ctx.player.held?.() === true })), a = await at(p);
    check('her voice off: on the bike, in silence', !v.words && !v.toast && !v.held && near(a, [-51.6, -825], 1), JSON.stringify({ ...v, ...a }));
  },
};
const names = Object.keys(CASES); // three at a time
await Promise.all([0, 1, 2].map(async () => { for (let n; (n = names.shift());) await CASES[n]().catch((e) => check(n, false, e.message)); }));
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

#!/usr/bin/env node
// The stations in the real game: at first only the one at the start; riding past discovers one, without a key; the menu starts again from
// the discovered ones only; the next visit knows them.
//   node tools/station-check.mjs --base http://127.0.0.1:4390 [--lang fr] [--shots folder]
import { chromium } from 'playwright';
import { setLang, t } from '../src/lang/index.js';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), shots = opt('shots', null); setLang(lang);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };
const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: lang })).newPage(); p.on('pageerror', (e) => check('error', false, e.message));
const boot = async () => { await p.goto(`${base}/?skipIntro`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 }); await p.waitForFunction(() => !document.querySelector('.ld')?.checkVisibility({ opacityProperty: true }), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200); };
const shot = (n) => shots && p.screenshot({ path: `${shots}/${n}-${lang}.png` });
const toasts = () => p.evaluate(() => [...document.querySelectorAll('.hud-toasts .toast')].map((e) => e.textContent));
const at = () => p.evaluate(() => { const g = window.__game, s = g.ctx.player.state; return { x: s.x, z: s.z, v: s.speed, state: g.ctx.state }; });
const open = async () => { await p.keyboard.press('Escape'); await p.waitForSelector('.pm:not([hidden])'); await p.click('[data-menu=teleport]'); await p.waitForTimeout(250);
  return p.evaluate(() => ({ label: document.querySelector('[data-menu=teleport] .pm-label').textContent, title: document.querySelector('.pm-ptitle').textContent, go: [...document.querySelectorAll('.pm-panel button[data-dock]')].map((b) => b.dataset.dock), closed: document.querySelectorAll('.pm-panel .sl-open li').length })); };
await boot();
check('start: no message, no key', !(await toasts()).some((s) => s.includes('Navigation')) && !(await p.evaluate(() => document.querySelector('.hud-prompt').classList.contains('is-in'))), (await toasts()).join(' | '));
let m = await open(); check('menu: its name', m.label === t('menu.docks') && m.title === m.label, m.label); check('menu: only the start', String(m.go) === 'navigation' && m.closed === 20, JSON.stringify(m)); await shot('menu-start');
const was = await at(); await p.click('.sl-open li:first-child .tp-item'); const still = await at(); check('menu: the others are no buttons', still.state === 'paused' && still.x === was.x, still.state);
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.ctx.state === 'ride');
await p.evaluate(() => window.__game.teleport(-86, 764.6, 1.856)); await p.waitForTimeout(500); // Quai d'Ouchy, 60 m before the Musée Olympique
await p.keyboard.down('w'); const text = t('docks.found', { name: 'Musée Olympique' });
const seen = await p.waitForFunction((s) => [...document.querySelectorAll('.hud-toasts .toast')].some((e) => e.textContent.includes(s)), text, { timeout: 12000, polling: 50 }).then(() => true, () => false);
const on = await at(); await p.waitForTimeout(350); await shot('found'); await p.keyboard.up('w'); check('riding past discovers it', seen && on.v > 2, `${(await toasts()).join(' | ')} at ${(on.v * 3.6).toFixed(0)} km/h, ${Math.hypot(on.x + 26, on.z - 767).toFixed(0)} m from it`);
await p.keyboard.down('Space'); await p.waitForTimeout(1500); await p.keyboard.up('Space');
m = await open(); check('menu: names on one line', await p.evaluate(() => [...document.querySelectorAll('.sl-item .sl-name')].every((e) => e.getClientRects().length === 1 && e.offsetHeight < 30)));
check('menu: now two', String(m.go) === 'musee-olympique,navigation' && m.closed === 19, JSON.stringify(m)); await shot('menu-two');
await p.click('[data-dock=navigation]'); await p.waitForTimeout(700); const back = await at(); check('and one starts again from there', back.state === 'ride' && Math.hypot(back.x + 392, back.z - 807) < 12, JSON.stringify(back));
await boot(); m = await open(); check('the next visit knows them', String([...m.go].sort()) === 'musee-olympique,navigation', String(m.go));
await p.evaluate(() => localStorage.setItem('camonte:docks:visited', JSON.stringify(window.__game.ctx.docks.map((d) => d.id)))); await boot(); m = await open(); check('all of them', m.go.length === 21 && m.closed === 0, `${m.go.length}`); await shot('menu-all');
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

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
const count = await p.evaluate(() => window.__game.ctx.docks.length);
let m = await open(); check('menu: its name', m.label === t('menu.docks') && m.title === m.label, m.label); check('menu: only the start', String(m.go) === 'navigation' && m.closed === count - 1, JSON.stringify(m)); await shot('menu-start');
const was = await at(); await p.click('.sl-open li:first-child .tp-item'); const still = await at(); check('menu: the others are no buttons', still.state === 'paused' && still.x === was.x, still.state);
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.ctx.state === 'ride');
await p.evaluate(() => window.__game.teleport(-86, 764.6, 1.856)); await p.waitForTimeout(500); // Quai d'Ouchy, 60 m before the Musée Olympique
await p.keyboard.down('w'); const text = t('docks.found', { name: 'Musée Olympique' });
const seen = await p.waitForFunction((s) => [...document.querySelectorAll('.hud-toasts .toast')].some((e) => e.textContent.includes(s)), text, { timeout: 12000, polling: 50 }).then(() => true, () => false);
const on = await at(); await p.waitForTimeout(350); await shot('found'); await p.keyboard.up('w'); check('riding past discovers it', seen && on.v > 2, `${(await toasts()).join(' | ')} at ${(on.v * 3.6).toFixed(0)} km/h, ${Math.hypot(on.x + 26, on.z - 767).toFixed(0)} m from it`);
await p.keyboard.down('Space'); await p.waitForTimeout(1500); await p.keyboard.up('Space');
m = await open(); check('menu: names on one line', await p.evaluate(() => [...document.querySelectorAll('.sl-item .sl-name')].every((e) => e.getClientRects().length === 1 && e.offsetHeight < 30)));
check('menu: now two', String(m.go) === 'musee-olympique,navigation' && m.closed === count - 2, JSON.stringify(m)); await shot('menu-two');
await p.click('[data-dock=navigation]'); await p.waitForTimeout(700); const back = await at(); check('and one starts again from there', back.state === 'ride' && Math.hypot(back.x + 392, back.z - 807) < 12, JSON.stringify(back));
await boot(); m = await open(); check('the next visit knows them', String([...m.go].sort()) === 'musee-olympique,navigation', String(m.go));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.ctx.state === 'ride');
// Map teleport: clicking small minimap opens the large map; discovered stations teleport, undiscovered do not.
await p.click('.mm'); await p.waitForSelector('.mm.is-large'); await p.waitForTimeout(450);
const goHint = await p.textContent('.mm-go');
check('map: opens by clicking small minimap with hint', goHint.includes(t('map.go')), goHint);
await p.hover('.mm-dock[data-dock=riponne]'); await p.waitForTimeout(150);
const lockedTip = await p.evaluate(() => ({ hidden: document.querySelector('.mm-tip').hidden, found: document.querySelector('.mm-tip').classList.contains('is-found'), text: document.querySelector('.mm-tip').textContent }));
check('map: undiscovered hover shows locked tooltip', !lockedTip.hidden && !lockedTip.found && lockedTip.text.includes('Riponne') && lockedTip.text.includes(t('map.locked')), JSON.stringify(lockedTip));
await shot('map-locked');
const beforeLocked = await at(); await p.click('.mm-dock[data-dock=riponne]'); await p.waitForTimeout(200);
const afterLocked = await at(); const stillLarge = await p.evaluate(() => document.querySelector('.mm').classList.contains('is-large'));
check('map: clicking undiscovered does not teleport or close', stillLarge && Math.hypot(afterLocked.x - beforeLocked.x, afterLocked.z - beforeLocked.z) < 0.5, JSON.stringify({ stillLarge, afterLocked }));
await p.hover('button.mm-dock[data-dock=musee-olympique]'); await p.waitForTimeout(150);
const foundTip = await p.evaluate(() => ({ hidden: document.querySelector('.mm-tip').hidden, found: document.querySelector('.mm-tip').classList.contains('is-found'), text: document.querySelector('.mm-tip').textContent }));
check('map: discovered hover shows go tooltip', !foundTip.hidden && foundTip.found && foundTip.text.includes('Musée Olympique') && foundTip.text.includes(t('docks.go')), JSON.stringify(foundTip));
await shot('map-hover');
await p.click('button.mm-dock[data-dock=musee-olympique]'); await p.waitForTimeout(600);
const atMuseum = await at();
const mapClosed = await p.evaluate(() => !document.querySelector('.mm').classList.contains('is-large'));
const cleanFocus = await p.evaluate(() => document.activeElement === document.body);
const mapToasts = await toasts();
check('map: clicking discovered station teleports, closes map, shows toast, clears focus',
  atMuseum.state === 'ride' && Math.hypot(atMuseum.x + 27, atMuseum.z - 772) < 12 && mapClosed && cleanFocus && mapToasts.some((s) => s.includes('Musée Olympique')),
  JSON.stringify({ atMuseum, mapClosed, cleanFocus, mapToasts }));
await shot('map-arrived');
await p.click('.mm-hint'); await p.waitForSelector('.mm.is-large'); await p.waitForTimeout(350);
await p.click('.mm-hint'); await p.waitForTimeout(350);
check('map: M button toggles open and closed', await p.evaluate(() => !document.querySelector('.mm').classList.contains('is-large')));
const yaw0 = await p.evaluate(() => window.__game.ctx.player.cameraRig.look.yaw);
await p.mouse.move(400, 360); await p.mouse.down(); await p.mouse.move(560, 360, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(80);
const yaw1 = await p.evaluate(() => window.__game.ctx.player.cameraRig.look.yaw);
check('map: mouse look outside map still works', Math.abs(yaw1 - yaw0) > 0.1, `${yaw0.toFixed(2)} -> ${yaw1.toFixed(2)}`);
await p.evaluate(() => localStorage.setItem('camonte:docks:visited', JSON.stringify(window.__game.ctx.docks.map((d) => d.id)))); await boot(); m = await open(); check('all of them', m.go.length === count && m.closed === 0, `${m.go.length}`); await shot('menu-all');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__game.ctx.state === 'ride');
await p.keyboard.press('KeyM'); await p.waitForSelector('.mm.is-large'); await p.waitForTimeout(450);
check(`map: all ${count} stations clickable`, (await p.locator('button.mm-dock.is-found').count()) === count, String(await p.locator('button.mm-dock.is-found').count()));
await p.hover('button.mm-dock[data-dock=nord]'); await p.waitForTimeout(150);
const nordTip = await p.evaluate(() => { const m = document.querySelector('.mm').getBoundingClientRect(), t = document.querySelector('.mm-tip').getBoundingClientRect(); return { topOk: t.top >= m.top + 30, leftOk: t.left >= m.left, rightOk: t.right <= m.right, bottomOk: t.bottom <= m.bottom }; });
check('map: northernmost station tooltip stays inside map below top bar', Object.values(nordTip).every(Boolean), JSON.stringify(nordTip));
await shot('map-all');
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

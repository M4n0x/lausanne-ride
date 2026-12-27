#!/usr/bin/env node
// The start screen, looking around with the mouse, Noélie on the cathedral tower, the knock of a hit and "New ride", in the real game with a real mouse and keys.
//   node tools/welcome-check.mjs --base http://127.0.0.1:4390 --lang fr [--outdir reports/welcome]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { LANGUAGES, setLang, t } from '../src/lang/index.js';
import { TOTAL } from './total.mjs';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), lang = opt('lang', 'fr'), out = opt('outdir', 'reports/welcome');
fs.mkdirSync(out, { recursive: true });
const other = LANGUAGES.map(([l]) => l).find((l) => l !== lang), errors = [];
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', ok ? '' : more); if (!ok) bad++; };
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 640 }, locale: other })).newPage();
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
const shot = (n) => page.screenshot({ path: `${out}/${n}-${lang}.png` }), wait = (ms) => page.waitForTimeout(ms);
const until = (f, arg, ms = 90000) => page.waitForFunction(f, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const see = () => page.evaluate(() => {
  const { ctx } = window.__game, l = ctx.player.cameraRig.look, a = ctx.layers.audio.stats(), q = (c) => { const e = document.querySelector(c); return e?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? e.textContent : ''; };
  const noelie = ctx.layers.noelie, m = noelie?.model;
  return { state: ctx.state, yaw: l.yaw, pitch: l.pitch, gaze: l.gaze, focus: !!l.focus, fov: ctx.camera.fov, speed: ctx.player.state.speed, hits: ctx.player.state.hits, sound: a.context, shots: a.oneShots, up: q('.noelie-up'), toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '), wave: noelie?.place?.wave ?? 0, modelReady: !!m?.ready, modelVisible: !!m?.object3D?.visible, handHeight: m?.handHeight ?? 0 };
});
setLang(lang);

// ---- the start screen: waits, in the language chosen on it, with sound from the first second
await page.goto(`${base}/?start&noelie=${lang}`, { waitUntil: 'domcontentloaded' });
check('start: the button comes', await until(() => document.querySelector('.ld-go')?.checkVisibility()));
await page.click(`.ld [data-lang=${lang}]`); await wait(1200); let v = await see();
check('start: waits', v.state === 'warmup', v.state); check('start: its word', (await page.textContent('.ld-go')) === t('ld.go'), await page.textContent('.ld-go'));
const fits = await page.evaluate(() => [...document.querySelectorAll('.ld-go, .ld-tips li, .ld .lang')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }));
check('start: fits the window', fits); await shot('start');
await (lang === 'fr' ? page.click('.ld-go') : page.keyboard.press(lang === 'de' ? 'Enter' : 'Space'));
check('start: the flight begins', await until(() => window.__game.ctx.state === 'flyover', null, 3000)); await wait(700); v = await see();
check('start: with sound', v.sound === 'running', v.sound); check('start: the press does not skip the flight', v.state === 'flyover', v.state);
await page.keyboard.press('Space'); check('ride', await until(() => window.__game.ctx.state === 'ride', null, 30000));

// ---- the mouse
const drag = async (dx, dy, hold = false) => { await page.mouse.move(640, 320); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(640 + (dx * i) / 8, 320 + (dy * i) / 8); await wait(16); } if (!hold) await page.mouse.up(); };
// a first ride begins with the bell; the rider may look around while they wait
const place = () => page.evaluate(() => { const { x, z } = window.__game.ctx.player.state; return [x, z]; }), held = () => page.evaluate(() => window.__game.ctx.player.held?.() === true);
const asked = () => page.evaluate(() => document.querySelector('.noelie').matches('.is-in.has-bell'));
await until(() => window.__game.ctx.layers.noelie.stats().playing === 'hello' && document.querySelector('.noelie').matches('.is-in'), null, 15000); check('first ride: no key while she says hello', !(await asked())); await page.keyboard.press('KeyB'); await wait(300); check('first ride: a ring before she asks is just a ring', (await held()) && !(await asked()));
check('first ride: she asks', await until(() => document.querySelector('.noelie').matches('.is-in.has-bell'), null, 15000)); const from = await place(); await page.keyboard.down('KeyW'); await wait(1300); await page.keyboard.up('KeyW');
const now0 = await place(); check('first ride: the bike waits for the bell', (await held()) && Math.hypot(now0[0] - from[0], now0[1] - from[1]) < 0.05, `${from} ${now0}`); await shot('held');
await drag(-150, 0); await wait(400); v = await see(); check('first ride: looking around while waiting', v.yaw < -0.5, `${v.yaw}`); await page.evaluate(() => window.__game.ctx.player.cameraRig.look.reset());
await page.keyboard.press('KeyB'); await wait(200); check('first ride: the bell frees the bike', !(await held())); await wait(1500);
await drag(200, 0); await wait(500); v = await see(); check('look: right', v.yaw > 0.8 && v.yaw < 1, `${v.yaw}`);
await wait(2500); v = await see(); check('look: standing, it stays', v.yaw > 0.8, `${v.yaw}`); await shot('look');
await page.keyboard.down('KeyW'); const back = await until(() => window.__game.ctx.player.cameraRig.look.yaw === 0, null, 12000); await page.keyboard.up('KeyW'); check('look: riding, it drifts back to the road', back);
for (const m of ['chase', 'cinematic', 'first']) { await page.keyboard.press('KeyC'); await wait(250); v = await see(); check(`camera message: ${m}`, v.toast.includes(t(`cam.${m}`)), v.toast); }

// ---- a hit makes a knock
await page.evaluate(() => window.__game.teleport(108, -906, 1.6)); await wait(500);
{ const spot = await page.evaluate(() => { const { ctx } = window.__game, s = ctx.player.state; let best = null; for (let i = 0; i < 72; i++) { const a = (i / 72) * 2 * Math.PI, r = ctx.collision.raycast(s.x, s.z, Math.sin(a), -Math.cos(a), 30, s.y + 0.5); if (r && r.dist > 7 && r.dist < 30) { const on = -(r.nx * Math.sin(a) - r.nz * Math.cos(a)); if (on > 0.8 && (!best || on > best[1])) best = [a, on, r.kind, r.dist]; } } return best; });
  check('a wall to hit', !!spot); await page.evaluate((a) => window.__game.teleport(108, -906, a), spot?.[0] ?? 0); await wait(400); const before = await see(); await page.keyboard.down('KeyW');
  const hit = await until((n) => window.__game.ctx.player.state.hits > n, before.hits, 9000), shots = (await see()).shots; await page.keyboard.up('KeyW'); await wait(120); v = await see(); check('hit: heard', hit && v.shots > before.shots, `${spot} ${hit} ${before.shots} ${shots} ${v.shots}`); }

// ---- Noélie on the tower
await page.evaluate(() => { const { ctx } = window.__game; window.__game.teleport(108, -906, 4.7); ctx.player.cameraRig.look.knows = false; }); await wait(600);
await page.evaluate(() => window.__game.ctx.layers.noelie.say('cathedrale'));
check('tower: how to look up', await until((s) => { const e = document.querySelector('.noelie-up'); return e.checkVisibility() && e.textContent === s; }, t('her.up'), 15000), (await see()).up); await wait(500); await shot('up');
const [dx, dy] = await page.evaluate(() => { const { layers, camera: { position: c, matrixWorld: { elements: e } } } = window.__game.ctx, g = layers.noelie.place, a = Math.atan2(g.x - c.x, -(g.z - c.z)) - Math.atan2(-e[8], e[10]); return [Math.atan2(Math.sin(a), Math.cos(a)) / 0.0045, -(Math.atan2(g.y + 1.42 - c.y, Math.hypot(g.x - c.x, g.z - c.z)) - Math.asin(-e[9])) / 0.0045]; });
await drag(dx, dy); await wait(3000); v = await see();
check('tower: the bar goes', !v.up, v.up); check('tower: the view settles on her', v.focus && v.gaze > 0.9 && v.fov < 25, JSON.stringify(v)); check('tower: her 3D model is loaded, visible and waving', v.modelReady && v.modelVisible && v.wave > 0.9 && v.handHeight > 1.5, JSON.stringify({ modelReady: v.modelReady, modelVisible: v.modelVisible, wave: v.wave, handHeight: v.handHeight })); await shot('tower');

// ---- back again: the button and the line below say so, no flight, the same place, a short welcome
await page.evaluate(() => { window.__game.teleport(-140, -806, 1.2); }); await page.keyboard.down('KeyW'); await wait(2500); await page.keyboard.up('KeyW'); await page.keyboard.down('Space'); await wait(2500); await page.keyboard.up('Space');
const left = await page.evaluate(() => ({ at: [window.__game.ctx.player.state.x, window.__game.ctx.player.state.z], sign: document.querySelector('.st-name').textContent, found: window.__game.ctx.layers.landmarks.discovered.size }));
await page.goto(`${base}/?start&noelie=${lang}`, { waitUntil: 'domcontentloaded' }); check('back: the button comes', await until(() => document.querySelector('.ld-go')?.checkVisibility()));
{ const go = await page.textContent('.ld-go'), was = await page.textContent('.ld-was'), want = `${t('ld.was', { n: left.found, total: TOTAL })} · ${left.sign}`; check('back: it says so', go === t('ld.goon') && was === want, `${go} | ${was} | ${want}`); }
check('back: fits the window', await page.evaluate(() => [...document.querySelectorAll('.ld-go, .ld-was, .ld-tips li, .ld-attrib')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }) && document.querySelector('.ld-was').getBoundingClientRect().bottom < document.querySelector('.ld-tips').getBoundingClientRect().top)); await shot('back');
await page.evaluate(() => { window.__states = []; window.__game.ctx.events.on('state', (e) => window.__states.push(e.to)); }); const pressed = Date.now(); await page.keyboard.press('Enter'); await wait(150); check('back: the press is seen', (await page.textContent('.ld-go')) === t('ld.start')); check('back: the ride opens', await until(() => window.__game.ctx.state === 'ride', null, 9000)); const waited = Date.now() - pressed; await wait(650); await shot('back-lift'); await wait(700); await shot('back-ride');
check('back: soon', waited < 6000, `${waited} ms`); console.log('waited', waited);
const again = await page.evaluate(() => ({ at: [window.__game.ctx.player.state.x, window.__game.ctx.player.state.z], states: window.__states.join(), held: window.__game.ctx.player.held?.() === true }));
check('back: no flight, free to go', again.states === 'ride' && !again.held, JSON.stringify(again)); check('back: the same place', Math.hypot(again.at[0] - left.at[0], again.at[1] - left.at[1]) < 6, `${left.at} ${again.at}`);
check('back: a short welcome', await until(() => /^(hello-back-|bell-10)/.test(window.__game.ctx.layers.noelie.stats().playing) && document.querySelector('.noelie').matches('.is-in:not(.has-bell)'), null, 15000)); await shot('back-hello');
check('back: then she is quiet', await until(() => { const s = window.__game.ctx.layers.noelie.stats(); return s.phase === 'ride' && !s.playing; }, null, 15000)); v = await see(); check('back: no first message', !v.toast, v.toast);

// ---- a new ride
await page.evaluate(() => { localStorage.setItem('camonte:docks:visited', '["navigation"]'); }); await page.keyboard.press('KeyN');
const kept = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !['ca-monte:landmarks', 'camonte:docks:visited', 'ca-monte:ride'].includes(k)))), before = await kept();
await page.keyboard.press('Escape'); await page.waitForSelector('.pm:not([hidden])'); await page.click('[data-menu=new]'); await wait(300); await shot('new');
const inside = await page.evaluate(() => { const r = document.querySelector('.pm-go').getBoundingClientRect(), s = [...document.querySelectorAll('.pm-side > *')].at(-1).getBoundingClientRect(); return [r.bottom <= innerHeight, s.bottom <= innerHeight, Math.round(s.bottom)]; }); check('new ride: fits the window', inside[0] && inside[1], inside.join());
check('new ride: its words', (await page.textContent('.pm-panel')).includes(t('new.lead', { n: TOTAL })) && (await page.textContent('.pm-go')) === t('new.go'));
await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click('.pm-go')]);
check('new ride: the start screen again', await until(() => document.querySelector('.ld-go')?.checkVisibility())); check('new ride: in the same language, and new', (await page.textContent('.ld-go')) === t('ld.go') && !(await page.$('.ld-was')));
const after = await page.evaluate(() => [localStorage.getItem('ca-monte:landmarks'), localStorage.getItem('camonte:docks:visited'), window.__game.ctx.layers.landmarks.discovered.size]), now = await kept();
check('new ride: nothing found yet', !after[2] && !JSON.parse(after[0] ?? '[]').length && !JSON.parse(after[1] ?? '[]').length, JSON.stringify(after)); check('new ride: settings stay', JSON.stringify(now) === JSON.stringify(before) && Object.keys(now).length > 0, `${JSON.stringify(before)} ${JSON.stringify(now)}`);
await page.keyboard.press('Enter'); await until(() => window.__game.ctx.state === 'flyover', null, 5000); await wait(500); await page.keyboard.press('Space'); await until(() => window.__game.ctx.state === 'ride', null, 30000); await wait(800); check('new ride: begins with the bell again', await held());
check('errors', !errors.length, errors.slice(0, 5).join(' | '));
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);

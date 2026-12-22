#!/usr/bin/env node
// HUD / UI screenshots (hud agent). Real GPU like tools/shot.mjs.
//   node tools/hud-shots.mjs [--base http://127.0.0.1:5217] [--size 1280x720] [--outdir reports/hud] [--only loading,ride,...]
// Shots: loading (mid-progress: data requests are throttled), loading-exit, flyover-caption, ride, minimap-large,
//        toast-landmark, splash, help, pause, pause-quality, teleport, credits.
// Docks/landmarks: when their layers are still stubs, a few fake ones are injected so the HUD has something to draw.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const BASE = opt('base', 'http://127.0.0.1:5217');
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const OUT = opt('outdir', 'reports/hud');
const ONLY = opt('only', null)?.split(',');
const want = (n) => !ONLY || ONLY.includes(n);
fs.mkdirSync(OUT, { recursive: true });
const suffix = `${W}x${H}`;
const file = (n) => path.join(OUT, `${n}-${suffix}.png`);

const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const log = [];
async function newPage() {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
  page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text().slice(0, 300)}`); });
  return page;
}
const ready = (page) => page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 200 });

// ---------------------------------------------------------------- loading screen mid-progress
if (want('loading')) {
  const page = await newPage();
  let hold = true;
  const held = async (route) => { while (hold) await new Promise((r) => setTimeout(r, 100)); route.continue().catch(() => {}); };
  for (const p of ['buildings', 'roads', 'trees', 'props']) await page.route(`**/data/${p}/**`, held);
  await page.goto(`${BASE}/?skipIntro`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Number(document.querySelector('.ld-pct')?.textContent) >= 30, null, { timeout: 60000, polling: 100 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: file('loading') });
  hold = false;
  await ready(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: file('loading-exit') });
  await page.close();
}

// ---------------------------------------------------------------- in-game shots
const INJECT = () => {
  const c = window.__game.ctx;
  if (!c.docks?.length) {
    c.docks = [
      { id: 'cathedrale', name: 'Cathédrale', x: 40, z: -880, spawn: { x: 40, z: -875, heading: 0 } },
      { id: 'riponne', name: 'Riponne', x: -60, z: -1080, spawn: { x: -60, z: -1075, heading: 3.14 } },
      { id: 'palud', name: 'Palud', x: -45, z: -835, spawn: { x: -45, z: -830, heading: 0 } },
      { id: 'st-francois', name: 'Saint-François', x: -50, z: -600, spawn: { x: -50, z: -595, heading: 0 } },
      { id: 'flon', name: 'Flon', x: -300, z: -735, spawn: { x: -300, z: -730, heading: 0 } },
      { id: 'gare', name: 'Gare', x: -369, z: -300, spawn: { x: -369, z: -295, heading: 0 } },
      { id: 'ouchy', name: 'Ouchy', x: -480, z: 800, spawn: { x: -480, z: 795, heading: 0 } },
      { id: 'olympique', name: 'Musée Olympique', x: 0, z: 600, spawn: { x: 0, z: 595, heading: 0 } },
    ];
    c.events.emit('docks:ready', {});
    window.__hudFakeDocks = true;
  }
  if (!c.landmarks?.length) {
    c.landmarks = [
      { id: 'cathedrale', name: 'Cathédrale de Lausanne', x: 61, z: -911, radius: 60, blurb: 'Gothic cathedral, consecrated 1275.' },
      { id: 'chateau', name: 'Château Saint-Maire', x: 137, z: -1173, radius: 50, blurb: 'Bishop’s castle, seat of the cantonal government.' },
      { id: 'grand-pont', name: 'Grand-Pont', x: -209, z: -714, radius: 40, blurb: 'Bridge over the Flon valley, 1844.' },
      { id: 'rumine', name: 'Palais de Rumine', x: -15, z: -1048, radius: 50, blurb: 'Florentine-style palace of museums, 1906.' },
      { id: 'ouchy', name: "Château d'Ouchy", x: -500, z: 823, radius: 50, blurb: 'Neo-Gothic hotel on the old harbour.' },
    ];
    window.__hudFakeLandmarks = true;
  }
};

const page = await newPage();
const intro = want('flyover-caption');
await page.goto(`${BASE}/${intro ? '' : '?skipIntro'}`, { waitUntil: 'domcontentloaded' });
await ready(page);
await page.evaluate(INJECT);

if (intro) {
  await page.evaluate(() => {
    window.__game.ctx.events.emit('caption', { title: 'Lausanne', subtitle: 'From the lake to the cathedral, 156 metres up', ms: 6000 });
    if (window.__game.state !== 'flyover') window.__game.ctx.setState('flyover');
  });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: file('flyover-caption') });
  await page.evaluate(() => window.__game.skipIntro());
}

async function shot(name, fn, wait = 900) {
  if (!want(name)) return;
  if (fn) await page.evaluate(fn);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: file(name) });
}
const key = (code) => page.keyboard.press(code);

// Ride at street level, rolling up Rue de Bourg-ish from Saint-François.
await page.evaluate(() => window.__game.teleport(-40, -640, 0.3));
await page.keyboard.down('KeyW');
await page.waitForTimeout(2500);
await page.keyboard.down('ShiftLeft');
await page.waitForTimeout(600);
await shot('ride', null, 200);
await page.keyboard.up('ShiftLeft');
await page.keyboard.up('KeyW');

if (want('minimap-large')) { await key('KeyM'); await shot('minimap-large', null, 600); await key('KeyM'); }

await shot('toast-landmark', () => {
  const c = window.__game.ctx;
  c.events.emit('dock:checkin', { dock: c.docks[0], visited: 3, total: c.docks.length });
  c.events.emit('landmark:near', { landmark: c.landmarks[0], discovered: 2, total: c.landmarks.length });
  c.events.emit('toast', { text: 'Checked in at Cathédrale — 3 of 8 docks', ms: 4000 });
  c.events.emit('dock:enter', { dock: c.docks[2] });
}, 700);

await shot('splash', () => { const c = window.__game.ctx; c.events.emit('dock:leave', {}); c.events.emit('player:splash', { x: 0, z: 0 }); }, 350);
await page.waitForTimeout(2500);

if (want('help')) { await key('KeyH'); await shot('help', null, 500); await key('KeyH'); }

if (want('pause') || want('pause-quality') || want('teleport') || want('credits')) {
  await page.keyboard.press('Escape');
  await shot('pause', null, 500);
  await shot('pause-quality', () => document.querySelector('[data-menu="quality"]')?.click(), 400);
  await shot('teleport', () => document.querySelector('[data-menu="teleport"]')?.click(), 400);
  await shot('credits', () => document.querySelector('[data-menu="credits"]')?.click(), 1500);
}

const info = await page.evaluate(() => ({ state: window.__game.state, errors: window.__game.errors, hud: window.__game.ctx.hud?.stats?.() }));
console.log(JSON.stringify({ size: suffix, info, log }, null, 1));
await browser.close();

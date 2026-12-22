#!/usr/bin/env node
// Visual-QA tour (visual-qa agent). Real GPU like tools/shot.mjs.
//   node tools/qa-tour.mjs --stage loading|opening|robot|street|aerial [--port 5232] [--size 1920x1080] [--outdir reports/visual-qa/shots]
// Each shot records fps (window.__game.frames over 1 s), draw calls, triangles, player pose → <outdir>/<stage>-<size>.json
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined ? d : args[i + 1]; };
const PORT = opt('port', '5232');
const BASE = `http://127.0.0.1:${PORT}`;
const STAGE = opt('stage', 'street');
const SIZE = opt('size', '1920x1080');
const [W, H] = SIZE.split('x').map(Number);
const OUT = opt('outdir', 'reports/visual-qa/shots');
const ONLY = opt('only', null)?.split(',');
const SECONDS = Number(opt('seconds', 90));
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const log = [];
page.on('pageerror', (e) => log.push(`pageerror: ${String(e.stack || e).slice(0, 400)}`));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
const ready = () => page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 200 });
const results = [];
const tag = W === 1920 ? '' : `-${SIZE}`;

async function shot(name, wait = 0) {
  if (wait) await page.waitForTimeout(wait);
  const f0 = await page.evaluate(() => [window.__game?.frames ?? 0, performance.now()]);
  await page.waitForTimeout(1000);
  const file = path.join(OUT, `${STAGE}-${name}${tag}.png`);
  await page.screenshot({ path: file });
  const s = await page.evaluate((f0) => {
    const g = window.__game, r = g?.ctx?.renderer?.info, p = g?.ctx?.player?.state, c = g?.ctx?.camera;
    return {
      fps: +(((g?.frames ?? 0) - f0[0]) / ((performance.now() - f0[1]) / 1000)).toFixed(1),
      calls: r?.render.calls, tris: r?.render.triangles, state: g?.state,
      player: p ? [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +p.heading.toFixed(2), +p.speed.toFixed(1)] : null,
      cam: c ? [c.position.x, c.position.y, c.position.z].map((v) => +v.toFixed(0)) : null,
    };
  }, f0).catch((e) => ({ err: e.message }));
  results.push({ name, file, ...s });
  console.log(name, JSON.stringify(s));
}
const want = (n) => !ONLY || ONLY.includes(n);
// The dev server full-reloads when other agents edit files: count navigations and redo a view if one happened.
let navs = 0;
page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
async function view(setup, name, wait, preReady) {
  for (let i = 0; i < 4; i++) {
    const n0 = navs;
    try {
      await setup();
      await shot(name, wait);
      if (navs === n0) return;
    } catch (e) { log.push(`retry ${name}: ${e.message.slice(0, 120)}`); }
    results.pop();
    console.log('reload during', name, '— retrying');
    await ready();
    if (preReady) await preReady();
  }
}

if (STAGE === 'loading') {
  let hold = true;
  const held = async (route) => { while (hold) await new Promise((r) => setTimeout(r, 100)); route.continue().catch(() => {}); };
  for (const p of ['buildings', 'roads', 'trees', 'props']) await page.route(`**/data/${p}/**`, held);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `loading-early${tag}.png`) });
  await page.waitForFunction(() => Number(document.querySelector('.ld-pct')?.textContent) >= 30, null, { timeout: 60000, polling: 100 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, `loading-mid${tag}.png`) });
  hold = false;
  await ready();
  await page.screenshot({ path: path.join(OUT, `loading-exit${tag}.png`) });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, `loading-exit2${tag}.png`) });
}

if (STAGE === 'opening') {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await ready();
  const dur = await page.evaluate(() => window.__game.ctx.flyover?.duration ?? 40);
  console.log('flyover duration', dur);
  for (let t = 0; t <= dur; t += 4) {
    await view(() => page.evaluate((t) => { const f = window.__game.ctx.flyover; f.hold = true; f.seek(t); }, t), `fly-${String(t).padStart(2, '0')}`, 2000);
  }
  // play the last 4 s live into the landing
  await page.evaluate((d) => { const f = window.__game.ctx.flyover; f.seek(Math.max(0, d - 4)); f.hold = false; }, dur);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(OUT, `opening-fly-live-end${tag}.png`) });
  await page.waitForFunction(() => window.__game.state === 'ride', null, { timeout: 20000 }).catch(() => log.push('never reached ride'));
  await shot('landing', 500);
  await page.evaluate(() => { window.__game.ctx.player.inputOverride = { throttle: 1, steer: 0 }; });
  for (const t of [2, 5, 10]) await shot(`ride-${t}s`, t === 2 ? 1000 : 2000);
}

if (STAGE === 'robot') {
  await page.goto(`${BASE}/?robot=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.ready === true && window.__game?.robot, null, { timeout: 180000, polling: 250 });
  const start = Date.now();
  for (let t = 15; t <= SECONDS; t += 15) {
    const left = start + (t - 1) * 1000 - Date.now();
    if (left > 0) await page.waitForTimeout(left);
    await shot(`t${t}`);
  }
  const sum = await page.evaluate(() => window.__game.robot.summary()).catch(() => null);
  console.log('robot summary', JSON.stringify(sum));
}

// [name, x, z, heading]
const STREET = [
  ['ouchy-quay', -520, 830, 1.57],
  ['navigation', -400, 800, -1.47],
  ['av-ouchy', -466, 513, -2.83 + Math.PI],
  ['gare', -362, -343, 1.79],
  ['petit-chene', -340, -419, -1.36],
  ['flon-esplanade', -475, -813, 0.15],
  ['europe-under-grandpont', -320, -735, 1.4],
  ['on-grandpont', -243, -767, -0.6],
  ['st-francois', -100, -615, 1.9],
  ['rue-de-bourg', 60, -640, 1.54],
  ['palud', -61, -847, 1.43],
  ['escaliers-marche', 0, -880, 0.6],
  ['cathedral-south-portal', 60, -870, 0],
  ['cathedral-terrace', 49, -892, -1.2],
  ['chateau', 150, -1140, 1.87 + Math.PI],
  ['riponne-rumine', -61, -1100, 2.8],
  ['bel-air', -360, -898, 2.11],
  ['pont-chauderon', -795, -850, -2.68],
  ['montbenon', -613, -669, -2.0],
  ['olympic-park', -26, 750, 0.4],
  ['edge-north', 252, -1294, 0],
  ['edge-east', 900, -400, 1.57],
  ['edge-west', -1100, -300, -1.57],
];
if (STAGE === 'street') {
  await page.goto(`${BASE}/?skipIntro`, { waitUntil: 'domcontentloaded' });
  await ready();
  for (const [name, x, z, h] of STREET) {
    if (!want(name)) continue;
    const go = (mode) => () => page.evaluate(([x, z, h, mode]) => { window.__game.teleport(x, z, h); window.__game.ctx.player.cameraRig.setMode(mode); }, [x, z, h, mode]);
    await view(go('chase'), `${name}-chase`, 3500);
    await view(go('first'), `${name}-first`, 3000);
    await page.evaluate(() => window.__game.ctx.player.cameraRig.setMode('chase'));
  }
}

const AERIAL = [
  ['city-from-lake', [-300, 1100, 2300, 0, 430, -600]],
  ['cathedral-spire-s', [61, 600, -780, 61, 520, -911]],
  ['cathedral-spire-e', [220, 590, -930, 61, 520, -911]],
  ['cathedral-spire-n', [80, 600, -1060, 61, 520, -911]],
  ['cathedral-spire-w', [-100, 590, -880, 61, 520, -911]],
  ['north-to-alps', [100, 800, -1700, 0, 380, 2000]],
  ['north-to-alps-low', [-100, 640, -1400, -200, 380, 1500]],
  ['ouchy-waterfront', [-450, 420, 1050, -500, 375, 820]],
  ['flon-grandpont', [-150, 520, -600, -260, 480, -740]],
];
if (STAGE === 'aerial') {
  await page.goto(`${BASE}/?skipIntro`, { waitUntil: 'domcontentloaded' });
  await ready();
  for (const [name, cam] of AERIAL) {
    if (!want(name)) continue;
    await view(() => page.evaluate((c) => window.__game.setCamera(...c), cam), name, 3000);
  }
}

fs.writeFileSync(path.join(OUT, `${STAGE}${tag}.json`), JSON.stringify({ size: SIZE, results, log: log.slice(0, 60) }, null, 1));
console.log('log', JSON.stringify(log.slice(0, 20), null, 1));
await browser.close();

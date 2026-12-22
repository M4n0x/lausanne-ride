// Functional check of HUD keys/menu (hud agent). node reports/hud/check-keys.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:5217/?skipIntro';
const b = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(url);
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.waitForTimeout(500);
const S = () => p.evaluate(() => ({ state: window.__game.state, help: !document.querySelector('.help').hidden, menu: !document.querySelector('.pm').hidden,
  sub: document.querySelector('.pm-panel')?.hidden === false, shadows: window.__game.ctx.renderer.shadowMap.enabled, map: window.__game.ctx.hud?.minimap?.large,
  pos: [Math.round(window.__game.ctx.player?.state.x), Math.round(window.__game.ctx.player?.state.z)], hud: window.__game.ctx.hud?.stats?.() }));
const out = [];
const step = async (name, fn) => { await fn(); await p.waitForTimeout(150); out.push([name, await S()]); };
await step('start', async () => {});
await step('H', () => p.keyboard.press('KeyH'));
await step('Esc closes help', () => p.keyboard.press('Escape'));
await step('M', () => p.keyboard.press('KeyM'));
await step('Esc pauses', () => p.keyboard.press('Escape'));
await step('H ignored while paused', () => p.keyboard.press('KeyH'));
await step('Quality', () => p.click('[data-menu="quality"]'));
await step('Shadows off', () => p.click('.q-seg button:has-text("Off")'));
await step('Esc closes panel', () => p.keyboard.press('Escape'));
await step('Teleport panel', async () => { if (await p.isVisible('[data-menu="teleport"]')) await p.click('[data-menu="teleport"]'); });
await step('Pick last dock', async () => { const n = await p.locator('.tp-item').count(); if (n) await p.locator('.tp-item').nth(n - 1).click(); else await p.keyboard.press('Escape'); });
await step('Esc pauses again', () => p.keyboard.press('Escape'));
await step('Resume', () => p.click('[data-menu="resume"]'));
for (const [n, s] of out) console.log(n.padEnd(24), JSON.stringify(s));
console.log('errors', errs);
await b.close();

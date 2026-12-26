// Persistent ride session: one browser, commands dropped as cmd.js in this folder.
// Rendering is gated off between commands to keep GPU load low (benchmarks share the machine).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'https://m4n0x.github.io/lausanne-ride/';
const CMD = path.join(DIR, 'cmd.js');
const OUT = path.join(DIR, 'out.txt');
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

const browser = await chromium.launch({
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const consoleLog = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consoleLog.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => consoleLog.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => consoleLog.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) consoleLog.push(`http ${r.status()}: ${r.url()}`); });
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  let held = [];
  window.__gate = true;
  window.requestAnimationFrame = (cb) => raf((t) => { if (window.__gate) cb(t); else held.push(cb); });
  window.__open = (v) => {
    window.__gate = v;
    if (v) { const q = held; held = []; for (const cb of q) window.requestAnimationFrame(cb); }
  };
});

let shots = 0;
const log = [];
const h = {
  BASE,
  get shots() { return shots; },
  consoleLog,
  sleep: (ms) => page.waitForTimeout(ms),
  async load(query = '?skipIntro') {
    await page.goto(BASE + query);
    await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 90000 });
    await page.waitForTimeout(3000);
  },
  async shot(name, note = '') {
    await page.screenshot({ path: path.join(DIR, `${name}.png`) });
    shots++;
    const s = await page.evaluate(() => {
      const g = window.__game, p = g.ctx.player?.state ?? {}, r = g.ctx.renderer.info.render, c = g.ctx.camera.position;
      const r1 = (v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v);
      return {
        x: r1(p.x), y: r1(p.y), z: r1(p.z), h: r1(p.heading), v: r1(p.speed), surf: p.surface, deck: p.onDeck, push: p.pushing, hit: p.lastHit && JSON.stringify(p.lastHit).slice(0, 80), rec: p.recovered,
        cam: [r1(c.x), r1(c.y), r1(c.z)], calls: r.calls, tris: r.triangles,
        hud: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
      };
    });
    log.push(`${name} ${note} ${JSON.stringify(s)}`);
    return s;
  },
  async tp(x, z, heading, wait = 2500) {
    await page.evaluate(([x, z, heading]) => window.__game.teleport(x, z, heading), [x, z, heading]);
    await page.waitForTimeout(wait);
  },
  async cam(c, wait = 2500) {
    await page.evaluate((c) => window.__game.setCamera(...c), c);
    await page.waitForTimeout(wait);
  },
  // aerial view looking at (x,z) from distance d along bearing `from` (rad, clockwise from north), height up
  async aerial(x, z, from, d, up, lift = 6, wait = 3000) {
    const gy = await h.gy(x, z);
    await h.cam([x + Math.sin(from) * d, gy + up, z - Math.cos(from) * d, x, gy + lift, z], wait);
  },
  gy: (x, z) => page.evaluate(([x, z]) => window.__game.ctx.heightfield.getHeight(x, z), [x, z]),
  async hold(keys, ms) {
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(ms);
    for (const k of keys) await page.keyboard.up(k);
  },
  async fps(ms = 2000) {
    const a = await page.evaluate(() => window.__game.frames);
    await page.waitForTimeout(ms);
    const b = await page.evaluate(() => window.__game.frames);
    return Math.round(((b - a) / ms) * 1000);
  },
  log: (...a) => log.push(a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')),
};

await h.load();
await page.evaluate(() => window.__open(false));
fs.writeFileSync(OUT, 'READY ' + JSON.stringify(consoleLog) + '\n');

let idle = Date.now();
for (;;) {
  if (fs.existsSync(CMD)) {
    const code = fs.readFileSync(CMD, 'utf8');
    fs.rmSync(CMD);
    log.length = 0;
    const before = consoleLog.length;
    let quit = false;
    try {
      await page.evaluate(() => window.__open(true));
      quit = (await new AsyncFunction('page', 'h', code)(page, h)) === 'quit';
      const errs = await page.evaluate(() => (window.__game?.errors ?? []).map(String));
      if (errs.length) log.push('game.errors ' + JSON.stringify(errs.slice(-5)));
    } catch (e) {
      log.push('CMD ERROR ' + e.message);
    }
    if (consoleLog.length > before) log.push('console ' + JSON.stringify(consoleLog.slice(before, before + 8)));
    await page.evaluate(() => window.__open(false)).catch(() => {});
    log.push(`shots=${shots}`);
    fs.writeFileSync(OUT, log.join('\n') + '\nDONE\n');
    if (quit) break;
    idle = Date.now();
  }
  if (Date.now() - idle > 8 * 60 * 1000) break; // safety: never leave a browser behind
  await new Promise((r) => setTimeout(r, 300));
}
await browser.close();

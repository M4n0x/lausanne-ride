#!/usr/bin/env node
// Watch the in-game autopilot (?robot=<seed>) headless for N seconds and save what it found.
//
//   node tools/robot-browser.mjs [--port 5223] [--seed 1] [--seconds 60] [--out reports/robot/autopilot-60s.json] [--shots 3]
//
// Samples window.__game.robot every 5 s (distance, time, problems), takes screenshots along the way
// (reports/robot/autopilot-<t>s.png) and writes the full problem list. Hardware GL like tools/shot.mjs.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined ? d : args[i + 1]; };
const PORT = opt('port', '5223');
const SEED = opt('seed', '1');
const SECONDS = Number(opt('seconds', 60));
const SHOTS = Number(opt('shots', 3));
const OUT = path.resolve(ROOT, opt('out', `reports/robot/autopilot-${SECONDS}s.json`));
const url = opt('url', `http://127.0.0.1:${PORT}/?robot=${SEED}`);

const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`.slice(0, 400)); });
page.on('pageerror', (e) => logs.push(`pageerror: ${String(e.stack || e).slice(0, 600)}`));
const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__game?.ready === true && window.__game?.robot, null, { timeout: 180000, polling: 250 });
const loadMs = Date.now() - t0;
const samples = [];
const shots = [];
const shotEvery = SHOTS > 0 ? SECONDS / SHOTS : Infinity;
let nextShot = shotEvery;
const sample = () => page.evaluate(() => {
  const g = window.__game, r = g.robot, s = g.ctx.player.state;
  return { ...r.summary(), status: r.status, route: r.route, state: g.state, frames: g.frames, x: +s.x.toFixed(1), z: +s.z.toFixed(1), y: +s.y.toFixed(1), kmh: +(s.speed * 3.6).toFixed(1) };
});
const start = Date.now();
samples.push({ t: 0, ...(await sample()) });
while ((Date.now() - start) / 1000 < SECONDS) {
  await page.waitForTimeout(5000);
  const t = Math.round((Date.now() - start) / 1000);
  samples.push({ t, ...(await sample()) });
  if (t >= nextShot - 0.5) {
    const file = path.join(path.dirname(OUT), `autopilot-${t}s.png`);
    await page.screenshot({ path: file });
    shots.push(path.relative(ROOT, file));
    nextShot += shotEvery;
  }
}
const result = await page.evaluate(() => {
  const g = window.__game, r = g.robot;
  return { summary: r.summary(), graphMs: r.graphMs, stuck: r.stuck, clusters: r.clusters().map((c) => ({ cat: c.cat, owner: c.owner, x: c.x, z: c.z, blocker: c.blocker, ways: c.ways, count: c.count })), errors: g.errors };
});
await browser.close();
const report = { url, seconds: SECONDS, loadMs, wallFps: +(samples[samples.length - 1].frames / ((Date.now() - start) / 1000)).toFixed(1), samples, shots, ...result, console: logs.slice(0, 60) };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
const s = result.summary;
console.log(`autopilot seed ${SEED}: ${s.distance} m in ${s.time} s riding (${SECONDS} s wall), ${s.routes} routes, ${s.hops} hops, ${s.problems} problems ${JSON.stringify(s.counts)}, errors ${result.errors.length} → ${path.relative(ROOT, OUT)}`);

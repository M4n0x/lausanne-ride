// Load the game headless (real GPU) and list failed requests (4xx/5xx), page errors and console errors/warnings.
// Optionally teleport through places so near-only LODs (hero models, streamed layers) build too.
//   node tools/console-check.mjs <url> [--wait 12000] [--visit start,gare,europe,cathedral,palud,riponne,ouchy]
// Exit code 1 if anything was found (handy before a commit/deploy).
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--')) || 'http://localhost:5173/?skipIntro&nohud';
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const wait = Number(opt('wait', 12000));
const PLACES = {
  start: [-382.1, 809, -1.745], ouchy: [-500, 823, 0], gare: [-369, -314, 0], europe: [-300, -741, 0],
  stfrancois: [-60, -620, 0], cathedral: [61, -911, 0], palud: [-50, -842, 0], riponne: [-50, -1085, 0],
  rumine: [60, -1060, 0], belair: [-420, -790, 0], lakeside: [-13, 767, 0],
};
const visit = (opt('visit', '') || '').split(',').filter(Boolean);

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const bad = [];
page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
page.on('pageerror', (e) => bad.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') bad.push(`${m.type()} ${m.text().slice(0, 300)}`); });
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
const readyMs = Date.now() - t0;
await page.waitForTimeout(wait);
for (const name of visit) {
  const p = PLACES[name];
  if (!p) { bad.push(`(unknown place ${name})`); continue; }
  await page.evaluate(([x, z, h]) => window.__game.teleport(x, z, h), p).catch((e) => bad.push(`teleport ${name}: ${e.message.split('\n')[0]}`));
  await page.waitForTimeout(4000);
}
const out = [...new Set(bad)];
console.log(`ready ${readyMs} ms; visited ${visit.join(', ') || '-'}`);
console.log(out.join('\n') || 'no errors');
await browser.close();
process.exit(out.length ? 1 : 0);

#!/usr/bin/env node
// Dock tester: every bike dock, headless physics checks + real browser run. Owner: dock-tester.
//
//   node tools/dock-tester.mjs                 node + browser checks, screenshots, README
//   node tools/dock-tester.mjs --report-only   rebuild README from results.json + visual-notes.json
//   options: --port 5224  --url http://127.0.0.1:5224/
//
// The node checks are exported and reused by test/dock-tester.test.js. Dock ids are never hardcoded.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assets from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { COLLIDERS } from '../src/world/layers.js';
import { dockLayout, dockCircles } from '../src/world/docks/layout.js';

export const NODE_CHECKS = ['solid', 'water', 'collide', 'ahead12', 'core', 'road', 'spacing', 'escape', 'ride'];

// Public carriageways fail the check; shared/access lanes (service, living street) are only noted.
const CARRIAGEWAY = new Set(['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link',
  'tertiary', 'tertiary_link', 'residential', 'unclassified', 'busway', 'bus_stop']);
const SHARED = new Set(['service', 'living_street']);

export async function loadWorld() {
  const data = await assets.loadJSON('docks/docks.json');
  const roads = await assets.loadJSON('roads/roads.json');
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const b = CONFIG.bounds; // same edge walls as main.js
  world.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });
  for (const c of COLLIDERS) {
    const mod = await c.load();
    await mod.registerColliders(world, { assets, heightfield: hf, config: CONFIG });
  }
  return { data, roads, hf, world };
}

/** Nearest carriageway edge to (x,z): {gap (negative = on it), way}. */
function roadGap(roads, kinds, x, z, y, hf) {
  let gap = Infinity, way = null;
  for (const w of roads.ways) {
    if (!kinds.has(w.kind) || w.tunnel || w.indoor || w.area) continue;
    const half = (w.width || 3) / 2;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) - half;
      if (d >= gap) continue;
      if (w.bridge && w.ys) { // a bridge far above/below the dock is not the dock's road
        const k = i / 2, ry = w.ys[k] + (w.ys[k + 1] - w.ys[k]) * t;
        if (Math.abs(ry - y) > 2.5) continue;
      }
      gap = d; way = w;
    }
  }
  return { gap, way };
}

// Ride-away: full throttle, a small search over steering programs (steer for `hold` s, then straight).
const PROGRAMS = [[0, 0]];
for (const s of [0.1, -0.1, 0.25, -0.25, 0.5, -0.5, 1, -1]) for (const hold of [0.5, 1, 2, 8]) PROGRAMS.push([s, hold]);

export function rideAway(world, spawn, { seconds = 8, goal = 25, boost = false } = {}) {
  let best = { dist: 0, program: null, event: null };
  let straight = null;
  for (const [steer, hold] of PROGRAMS) {
    const st = createBikeState(spawn, world);
    let event = null, far = 0;
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n && !event; i++) {
      event = stepBike(st, { throttle: 1, steer: i * STEP < hold ? steer : 0, boost }, STEP, world);
      far = Math.max(far, Math.hypot(st.x - spawn.x, st.z - spawn.z));
    }
    if (!straight) straight = { dist: far, event, hits: st.hits };
    if (!event && far > best.dist) best = { dist: far, program: [steer, hold], event: null };
    else if (event && !best.program) best.event = event;
    if (best.program && best.dist >= goal) break;
  }
  return { ...best, ok: !!best.program && best.dist >= goal, straight };
}

export function checkDock({ data, roads, hf, world }, dock) {
  const s = dock.spawn || dock;
  const res = {};
  const set = (k, ok, detail) => { res[k] = { ok, detail }; };
  const g = world.groundAt(s.x, s.z, Infinity);
  const solid = world.insideSolid(s.x, s.z, g.y);
  set('solid', !solid, solid ? `spawn inside ${solid.kind} ${solid.id}` : 'clear');
  set('water', g.kind !== 'water', `${g.kind} at ${g.y.toFixed(1)} m`);
  const c = world.collide(s.x, s.z, 0.6, g.y);
  set('collide', !c.hit, c.hit ? `hits ${c.kind} ${c.id}` : 'no hit (r 0.6)');
  const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
  const ray = world.raycast(s.x, s.z, dx, dz, 12, g.y);
  set('ahead12', !ray, ray ? `${ray.kind} ${ray.id ?? ''} ${ray.dist.toFixed(1)} m ahead` : '12 m clear');
  const b = CONFIG.bounds;
  const inCore = [[dock.x, dock.z], [s.x, s.z]].every(([x, z]) => x > b.xMin && x < b.xMax && z > b.zMin && z < b.zMax);
  set('core', inCore, `(${dock.x}, ${dock.z})`);

  // road: every post must be off public carriageways
  const L = dockLayout(dock);
  const posts = L.posts();
  let worst = { gap: Infinity }, shared = { gap: Infinity }, onRoad = 0;
  for (const p of posts) {
    const y = hf.getHeight(p.x, p.z);
    const r = roadGap(roads, CARRIAGEWAY, p.x, p.z, y, hf);
    if (r.gap < 0) onRoad++;
    if (r.gap < worst.gap) worst = r;
    const q = roadGap(roads, SHARED, p.x, p.z, y, hf);
    if (q.gap < shared.gap) shared = q;
  }
  const name = (w) => `${w.kind}${w.name ? ` “${w.name}”` : ''}`;
  let detail = onRoad
    ? `${onRoad}/${posts.length} posts on ${name(worst.way)} (${(-worst.gap).toFixed(1)} m inside)`
    : worst.way ? `nearest carriageway edge ${worst.gap.toFixed(1)} m` : 'no carriageway near';
  if (shared.gap < 0) detail += `; note: posts on ${name(shared.way)} (${(-shared.gap).toFixed(1)} m inside)`;
  // parked bikes / terminal sticking into the carriageway: noted only
  let bikes = { gap: 0 };
  for (const c2 of dockCircles(dock, dock.id === data.spawnId)) {
    const r = roadGap(roads, CARRIAGEWAY, c2.x, c2.z, hf.getHeight(c2.x, c2.z), hf);
    if (r.gap < bikes.gap) bikes = r;
  }
  if (!onRoad && bikes.way) detail += `; note: parked bikes reach ${(-bikes.gap).toFixed(1)} m into ${name(bikes.way)}`;
  set('road', onRoad === 0, detail);

  let near = { d: Infinity, id: null };
  for (const o of data.docks) {
    if (o === dock) continue;
    const d = Math.hypot(o.x - dock.x, o.z - dock.z);
    if (d < near.d) near = { d, id: o.id };
  }
  set('spacing', near.d >= 50, `nearest ${near.id} ${near.d.toFixed(0)} m`);

  const r = rideAway(world, s);
  const prog = r.program ? (r.program[0] === 0 ? 'straight' : `steer ${r.program[0]} for ${r.program[1]} s`) : 'none';
  let rd = `${r.dist.toFixed(1)} m, ${prog}`;
  if (!r.program) rd = `every program ends in ${r.event}`;
  if (r.ok && r.program[0] !== 0) rd += ` (straight: ${r.straight.dist.toFixed(1)} m${r.straight.event ? `, ${r.straight.event}` : ''})`;
  set('ride', r.ok, rd);
  // same ride with e-assist (Shift): tells a slow uphill start apart from a trapped spawn
  const e = r.ok ? r : rideAway(world, s, { boost: true });
  set('escape', e.ok, r.ok ? rd : `e-assist: ${e.dist.toFixed(1)} m`);
  if (!r.ok) {
    const flip = rideAway(world, { ...s, heading: s.heading + Math.PI });
    res.ride.detail += `; with e-assist ${e.dist.toFixed(1)} m (uphill start); spawn heading + π gives ${flip.dist.toFixed(1)} m`;
  }
  return res;
}

export async function nodeChecks() {
  const env = await loadWorld();
  return { spawnId: env.data.spawnId, docks: env.data.docks.map((d) => ({ id: d.id, name: d.name, node: checkDock(env, d) })) };
}

// ------------------------------------------------------------------ browser + report (CLI only)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'reports', 'dock-tester');

async function browserChecks(url, docks) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  // other people's edits to src/ must not hot-reload the page mid-run: swallow Vite's HMR socket
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.message).slice(0, 300)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  const boot = async (query) => {
    await page.goto(`${url}?${query}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(2000);
  };
  await boot('skipIntro');
  const live = await page.evaluate(() => window.__game.ctx.docks.map((d) => ({ id: d.id, x: d.x, z: d.z, y: d.y, heading: d.heading, spawn: d.spawn })));
  await page.evaluate(() => {
    window.__ev = [];
    for (const n of ['dock:enter', 'dock:leave', 'dock:checkin', 'toast']) {
      window.__game.ctx.events.on(n, (e) => window.__ev.push({ n, id: e?.dock?.id, visited: e?.visited, total: e?.total, text: e?.text }));
    }
  });
  const results = {};
  let count = 0;
  for (const d of live) {
    const r = (results[d.id] = {});
    // leave any current dock first so dock:enter fires again (the boot dock is already "entered")
    await page.evaluate(() => window.__game.teleport(0, 0, 0));
    await page.waitForFunction(() => !window.__game.ctx.layers.docks.current, null, { timeout: 5000 }).catch(() => {});
    await page.evaluate((s) => { window.__ev.length = 0; window.__game.teleport(s.x, s.z, s.heading); }, d.spawn);
    const entered = await page.waitForFunction((id) => window.__ev.some((e) => e.n === 'dock:enter' && e.id === id), d.id, { timeout: 4000 }).then(() => true).catch(() => false);
    const got = await page.evaluate(() => window.__ev.filter((e) => e.n === 'dock:enter').map((e) => e.id));
    r.enter = { ok: entered, detail: entered ? 'dock:enter' : `got [${got}]` };
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `${d.id}.png`) });
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(350);
    const after = await page.evaluate(() => ({
      checkin: window.__ev.find((e) => e.n === 'dock:checkin') || null,
      toasts: [...document.querySelectorAll('.hud-toasts .toast')].map((t) => t.textContent),
    }));
    const c = after.checkin;
    if (c) count++;
    const name = await page.evaluate((id) => window.__game.ctx.docks.find((k) => k.id === id).name, d.id);
    const toast = after.toasts.find((t) => t.includes(name));
    r.checkin = { ok: !!c && c.id === d.id && c.visited === count && c.total === live.length, detail: c ? `${c.id} ${c.visited}/${c.total}` : 'no dock:checkin' };
    r.toast = { ok: !!toast, detail: toast || `toasts: [${after.toasts}]` };
    const pos = await page.evaluate(() => { const s = window.__game.ctx.player.state; return { x: s.x, y: s.y, z: s.z, splashed: s.splashed }; });
    r.pose = { ok: Math.hypot(pos.x - d.spawn.x, pos.z - d.spawn.z) < 2 && !pos.splashed, detail: `moved ${Math.hypot(pos.x - d.spawn.x, pos.z - d.spawn.z).toFixed(2)} m after teleport` };

    // second view from the bikes' side, to judge the dock itself
    const L = dockLayout(d);
    await page.evaluate(({ d, n, u }) => {
      const hf = window.__game.ctx.heightfield, col = window.__game.ctx.collision;
      const y0 = hf.getHeight(d.x, d.z);
      let pick = null;
      for (const [side, dist] of [[1, 11], [-1, 11], [1, 6], [-1, 6]]) {
        const cx = d.x + n[0] * side * dist + u[0] * 4, cz = d.z + n[1] * side * dist + u[1] * 4;
        const hit = col.raycast(d.x + n[0] * side * 2, d.z + n[1] * side * 2, cx - d.x, cz - d.z, dist - 2, y0 + 1);
        pick = pick || [cx, cz];
        if (!hit && !col.insideSolid(cx, cz, y0 + 3)) { pick = [cx, cz]; break; }
      }
      window.__game.setCamera(pick[0], Math.max(y0, hf.getHeight(pick[0], pick[1])) + 4.5, pick[1], d.x, y0 + 0.6, d.z);
    }, { d, n: [L.nx, L.nz], u: [L.ux, L.uz] });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${d.id}-side.png`) });
    console.log(d.id, Object.entries(r).map(([k, v]) => `${k}:${v.ok ? 'ok' : 'FAIL ' + v.detail}`).join(' '));
  }

  // persistence across a reload
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('camonte:docks:visited') || '[]'));
  await boot('skipIntro');
  const after = await page.evaluate(() => ({
    stored: JSON.parse(localStorage.getItem('camonte:docks:visited') || '[]'),
    flagged: window.__game.ctx.docks.filter((d) => d.visited).length,
    hud: document.querySelector('.ct-docks .ct-val')?.textContent,
  }));
  const persist = {
    ok: before.length === live.length && after.stored.length === live.length && after.flagged === live.length,
    hudOk: after.hud === `${live.length}/${live.length}`,
    detail: `stored ${before.length} → ${after.stored.length} after reload, ${after.flagged}/${live.length} docks flagged visited, HUD counter “${after.hud}”`,
  };

  // ?spawn=dock:<id> on 3 samples (first, middle, last)
  const spawns = [];
  for (const d of [live[0], live[live.length >> 1], live[live.length - 1]]) {
    await boot(`skipIntro&spawn=dock:${d.id}`);
    const s = await page.evaluate(() => {
      const st = window.__game.ctx.player.state;
      return { x: st.x, z: st.z, current: window.__game.ctx.layers.docks.current?.id, errors: window.__game.errors };
    });
    const off = Math.hypot(s.x - d.spawn.x, s.z - d.spawn.z);
    spawns.push({ id: d.id, ok: off < 2 && s.current === d.id && !s.errors.length, detail: `${off.toFixed(2)} m from spawn pose, current dock ${s.current}${s.errors.length ? `, errors: ${s.errors[0]}` : ''}` });
  }
  await browser.close();
  return { results, persist, spawns, errors: [...new Set(errors)].slice(0, 20) };
}

async function contactSheets(ids, suffix, file) {
  const sharp = (await import('sharp')).default;
  const W = 426, H = 240, cols = 3, per = 12;
  const files = [];
  for (let p = 0; p * per < ids.length; p++) {
    const page = ids.slice(p * per, (p + 1) * per);
    const items = [];
    for (const [i, id] of page.entries()) {
      const label = Buffer.from(`<svg width="${W}" height="24"><rect width="${W}" height="24" fill="black" opacity="0.6"/><text x="6" y="17" font-family="Helvetica" font-size="15" fill="white">${id}</text></svg>`);
      const tile = await sharp(path.join(OUT, `${id}${suffix}.png`)).resize(W, H).composite([{ input: label, top: H - 24, left: 0 }]).png().toBuffer();
      items.push({ input: tile, left: (i % cols) * W, top: Math.floor(i / cols) * H });
    }
    const name = `${file}-${p + 1}.jpg`;
    await sharp({ create: { width: W * cols, height: H * Math.ceil(page.length / cols), channels: 3, background: '#000' } })
      .composite(items).jpeg({ quality: 88 }).toFile(path.join(OUT, name));
    files.push(name);
  }
  return files;
}

function writeReport(res) {
  const notesFile = path.join(OUT, 'visual-notes.json');
  const notes = fs.existsSync(notesFile) ? JSON.parse(fs.readFileSync(notesFile, 'utf8')) : {};
  const cols = [...NODE_CHECKS, 'enter', 'checkin', 'toast', 'pose'];
  const all = (d) => ({ ...d.node, ...(res.browser.results[d.id] || {}) });
  const cell = (c) => (c ? (c.ok ? 'pass' : '**FAIL**') : '–');
  const fails = res.docks.flatMap((d) => Object.entries(all(d)).filter(([, v]) => !v.ok).map(([k, v]) => `- \`${d.id}\` · ${k}: ${v.detail}`));
  const b = res.browser;
  if (!b.persist.ok) fails.push(`- persistence: ${b.persist.detail}`);
  if (!b.persist.hudOk) fails.push(`- HUD counter after reload: ${b.persist.detail}`);
  for (const s of b.spawns) if (!s.ok) fails.push(`- ?spawn=dock:${s.id}: ${s.detail}`);
  const lines = [
    '# Dock tester report', '',
    `Run ${res.date}. ${res.docks.length} docks, spawnId \`${res.spawnId}\`. Regenerate: \`node tools/dock-tester.mjs\` (dev server on 5224).`, '',
    '## Failures', '', ...(fails.length ? fails : ['None.']), '',
    '## Visual review', '', ...(notes.summary ? [notes.summary, ''] : []),
    ...res.docks.filter((d) => notes.docks?.[d.id]).map((d) => `- \`${d.id}\`: ${notes.docks[d.id]}`), '',
    '## Docks × checks', '',
    `| dock | ${cols.join(' | ')} |`, `|${'---|'.repeat(cols.length + 1)}`,
    ...res.docks.map((d) => `| ${d.id} | ${cols.map((k) => cell(all(d)[k])).join(' | ')} |`), '',
    '## Detail', '', '| dock | ride-away (8 s) | 12 m ahead | road | spacing |', '|---|---|---|---|---|',
    ...res.docks.map((d) => `| ${d.id} | ${d.node.ride.detail} | ${d.node.ahead12.detail} | ${d.node.road.detail} | ${d.node.spacing.detail} |`), '',
    '## Reload and boot', '', `- Persistence: ${b.persist.ok ? 'pass' : '**FAIL**'} — ${b.persist.detail}`,
    ...b.spawns.map((s) => `- \`?spawn=dock:${s.id}\`: ${s.ok ? 'pass' : '**FAIL**'} — ${s.detail}`),
    `- Browser errors: ${b.errors.length ? b.errors.join(' / ') : 'none'}`, '',
    '## Screenshots', '', 'Chase view `<id>.png`, side view `<id>-side.png`.', '',
    ...res.docks.map((d) => `- [${d.id}.png](${d.id}.png) · [side](${d.id}-side.png)`),
    `- Contact sheets: ${res.sheets.map((f) => `[${f}](${f})`).join(', ')}`, '',
  ];
  fs.writeFileSync(path.join(OUT, 'README.md'), lines.join('\n'));
  console.log(fails.length ? fails.join('\n') : 'all checks pass');
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
  const resultsFile = path.join(OUT, 'results.json');
  if (args.includes('--report-only')) return writeReport(JSON.parse(fs.readFileSync(resultsFile, 'utf8')));
  fs.mkdirSync(OUT, { recursive: true });
  const node = await nodeChecks();
  const browser = await browserChecks(opt('url', `http://127.0.0.1:${opt('port', 5224)}/`), node.docks);
  const ids = node.docks.map((d) => d.id);
  const sheets = [...(await contactSheets(ids, '', 'sheet-chase')), ...(await contactSheets(ids, '-side', 'sheet-side'))];
  const res = { date: new Date().toISOString(), ...node, browser, sheets };
  fs.writeFileSync(resultsFile, JSON.stringify(res, null, 1));
  writeReport(res);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();

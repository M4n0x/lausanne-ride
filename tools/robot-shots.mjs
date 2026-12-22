#!/usr/bin/env node
// Screenshots of the top robot spots (reports/robot/stuck.json) through tools/shot.mjs teleports:
// the bike is put a few metres before the blocker, facing it, with the chase camera behind.
//
//   node tools/robot-shots.mjs [--port 5223] [--top 12] [--in reports/robot/stuck.json] [--outdir reports/robot/shots]
//
// Writes <outdir>/views.json, <outdir>/index.json (shot name → cluster) and the PNGs.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../src/robot/load-world.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined ? d : args[i + 1]; };
const PORT = opt('port', '5223');
const TOP = Number(opt('top', 12));
const IN = path.resolve(ROOT, opt('in', 'reports/robot/stuck.json'));
const OUTDIR = path.resolve(ROOT, opt('outdir', 'reports/robot/shots'));
const WAIT = Number(opt('wait', 2500));

const rep = JSON.parse(fs.readFileSync(IN, 'utf8'));
const { world, heightfield } = await loadWorld();
const top = rep.clusters.filter((c) => c.actionable).slice(0, TOP);
const views = [], index = [];
for (const c of top) {
  const s = c.sample;
  // face the blocker: from the bike towards the blocker crossing point, else the bike's heading
  let h = s.heading;
  const bx = Number.isFinite(c.blocker?.x) ? c.blocker.x : c.x, bz = Number.isFinite(c.blocker?.z) ? c.blocker.z : c.z;
  if (Math.hypot(bx - s.x, bz - s.z) > 0.5) h = Math.atan2(bx - s.x, -(bz - s.z));
  const dx = Math.sin(h), dz = -Math.cos(h);
  let pose = null;
  for (const back of [6, 5, 4, 3, 2, 1, 0]) {
    const x = bx - dx * (back + 1), z = bz - dz * (back + 1);
    const g = world.groundAt(x, z, s.y + 0.5, {});
    if (g.kind === 'water' || world.insideSolid(x, z, g.y) || world.collide(x, z, 0.5, g.y, {}).hit) continue;
    pose = [+x.toFixed(2), +z.toFixed(2), +h.toFixed(3)];
    break;
  }
  pose ??= [s.x, s.z, h];
  const name = `${String(c.rank).padStart(2, '0')}-${c.cat}-${c.owner}`;
  views.push({ name, teleport: pose, wait: WAIT });
  // oblique view from above and behind the approach, looking at the blocker
  const gy = c.y;
  views.push({ name: `${name}-above`, cam: [+(bx - dx * 14 + dz * 6).toFixed(1), +(gy + 16).toFixed(1), +(bz - dz * 14 - dx * 6).toFixed(1), bx, gy + 1, bz], wait: 1200 });
  index.push({ name, file: `${name}.png`, above: `${name}-above.png`, rank: c.rank, cat: c.cat, owner: c.owner, x: c.x, z: c.z, y: c.y, teleport: pose, blocker: c.blocker, ways: c.ways });
}
fs.mkdirSync(OUTDIR, { recursive: true });
const viewsFile = path.join(OUTDIR, 'views.json');
fs.writeFileSync(viewsFile, JSON.stringify(views, null, 1));
fs.writeFileSync(path.join(OUTDIR, 'index.json'), JSON.stringify(index, null, 1));
const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/shot.mjs'), '--url', `http://127.0.0.1:${PORT}/?skipIntro`, '--views', viewsFile, '--outdir', OUTDIR],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
let summary = null;
try { summary = JSON.parse(r.stdout); } catch { /* print raw below */ }
if (!summary) { console.error(r.stdout?.slice(-2000), r.stderr?.slice(-2000)); process.exit(1); }
for (const s of summary.shots) console.log(path.relative(ROOT, s.file), JSON.stringify(s.player));
if (summary.errors?.length) console.log('errors', summary.errors);

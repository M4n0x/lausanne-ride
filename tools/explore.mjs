#!/usr/bin/env node
// npm run explore: builds the game when something in it is newer than dist/, then starts tools/explore-server.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startExploreServer } from './explore-server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist');
const newest = (p) => { const st = fs.statSync(p); return st.isDirectory() ? Math.max(0, ...fs.readdirSync(p).map((n) => newest(path.join(p, n)))) : st.mtimeMs; };
const built = fs.statSync(path.join(dist, 'build.json'), { throwIfNoEntry: false })?.mtimeMs ?? 0;
if (['src', 'public', 'index.html', 'vite.config.js'].some((p) => newest(path.join(root, p)) > built)) {
  console.log('Building the game…');
  execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'explore', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit' });
  let commit = '';
  try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { /* not a git copy */ }
  fs.writeFileSync(path.join(dist, 'build.json'), JSON.stringify({ commit }) + '\n');
}
const s = await startExploreServer({ root: dist, port: Number(process.env.PORT || 4400), notes: path.join(root, 'reports/notes') });
console.log(`Explore and report: ${s.url}?report\nReports: ${s.store.dir}`);

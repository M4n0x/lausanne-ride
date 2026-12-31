// Every module parses and finds what it imports. The game leaves a layer out when its module does not ("[main] layer rail failed"), so in w30 a name declared twice in src/world/rail/index.js,
// a file no other test reads, took all tracks and platforms away while every test was green.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// (runs in a node of its own: only with this flag does node:vm read modules without running them)
const READ = `
import vm from 'node:vm'; import { globSync, readFileSync } from 'node:fs'; import { dirname, resolve, relative } from 'node:path';
const files = ['src', 'pipeline', 'tools', 'test'].flatMap((d) => globSync(d + '/**/*.{js,mjs}')).filter((f) => !f.includes('node_modules')).map((f) => resolve(f)), known = new Map(), bad = new Set();
const say = (f, e) => bad.add(relative('.', f) + ': ' + e.message.split('\\n')[0]), names = (list) => new vm.SyntheticModule(list, () => {});
const own = (f) => { if (!known.has(f)) { let m = null; try { m = new vm.SourceTextModule(readFileSync(f, 'utf8'), { identifier: f }); } catch (e) { say(f, e); } known.set(f, m); } return known.get(f); };
const link = async (what, from) => {
  if (/^[./]/.test(what)) { const f = resolve(dirname(from.identifier), what); if (!/\\.m?js$/.test(f)) return names(['default']); const m = own(f); if (!m) throw new Error('imports ' + what + ', which does not parse'); return m; }
  if (!known.has(what)) known.set(what, names(Object.keys(await import(what)))); return known.get(what);
};
for (const f of files) own(f);
for (const f of files) { const m = own(f); if (m && m.status === 'unlinked') try { await m.link(link); } catch (e) { say(f, e); } }
console.log(JSON.stringify({ read: files.length, bad: [...bad] }));
`;

test('every module of the game, the pipeline, the tools and the tests parses and finds what it imports (w30)', () => {
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '--input-type=module', '-e', READ], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); const { read, bad } = JSON.parse(r.stdout);
  assert.ok(read > 500, `only ${read} files read`); assert.deepEqual(bad, []);
});

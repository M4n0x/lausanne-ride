// What goes online: the report tool is for those who build the town, the public site has nothing of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** A build without the data → { chunks: [{ name, modules, code }], css, left: files the build took away again } */
async function site(t, mode) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')), addresses = path.join(outDir, 'data/buildings/addresses.json.gz');
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
  fs.mkdirSync(path.dirname(addresses), { recursive: true });
  fs.writeFileSync(addresses, 'x'); // as if the data had been copied
  const { output } = await build({ root: ROOT, configFile: path.join(ROOT, 'vite.config.js'), mode, logLevel: 'silent', build: { outDir, emptyOutDir: false, write: false, copyPublicDir: false, minify: false, reportCompressedSize: false } });
  return {
    modules: output.flatMap((o) => o.moduleIds ?? []).map((m) => path.relative(ROOT, m).split(path.sep).join('/')),
    text: output.map((o) => String(o.code ?? o.source ?? '')).join('\n'),
    addresses: fs.existsSync(addresses),
  };
}
const tool = (s) => s.modules.filter((m) => m.startsWith('src/ui/report/'));

test('the public build has no report tool: no code, no styles, no addresses', async (t) => {
  const s = await site(t, 'production');
  assert.ok(s.modules.includes('src/main.js') && s.modules.length > 200, `${s.modules.length} modules`);
  assert.deepEqual(tool(s), []);
  assert.doesNotMatch(s.text, /__reports|rp-bar|rp-pin|ca-report/);
  assert.equal(s.addresses, false);
});

test('npm run explore builds it with the report tool', async (t) => {
  const s = await site(t, 'explore');
  assert.ok(tool(s).includes('src/ui/report/index.js'), 'the tool');
  assert.match(s.text, /rp-bar/);
  assert.equal(s.addresses, true);
  assert.match(fs.readFileSync(path.join(ROOT, 'tools/explore.mjs'), 'utf8'), /'--mode', 'explore'/);
});

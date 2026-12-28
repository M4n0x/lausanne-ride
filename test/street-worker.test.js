// The streets come from a worker (src/world/roads/street-worker.js): plain data in, plain data out. Run: npm test
import { availableParallelism } from 'node:os';
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { streetMeshes, streetHelp, streetFiles } from '../src/world/roads/street-mesh.js';
import { slowness } from './yardstick.js';

const hf = await Heightfield.load();
const files = await streetFiles(assets);

/** Runs f; adds [milliseconds, how slow the machine was meanwhile] to runs[k]. */
const runs = { alone: [], helper: [], main: [] };
async function timed(k, f) { const s = slowness(), t = performance.now(), o = await f(), d = performance.now() - t; runs[k].push([d, (s + slowness()) / 2]); return o; }
const halves = async () => {
  let ways = null;
  const rest = await timed('helper', () => streetHelp(files, hf, { ways: [], give: (o) => { ways = o; } })), sent = structuredClone({ ways, rest });
  return { ...sent, both: await timed('main', () => streetMeshes(files, hf, { share: { ways: Promise.resolve(sent.ways), rest: Promise.resolve(sent.rest) } })) };
};

let alone = null;
test('streets: tiles of bridges and railings, every number finite, everything that is sent is plain data', async () => {
  const m = alone = await timed('alone', () => streetMeshes(files, hf));
  structuredClone(m);
  assert.ok(m.body.filter(Boolean).length <= 9 && m.rails.filter(Boolean).length <= 9, 'draw calls: 9 + 9 tiles');
  let n = 0;
  for (const a of [...m.ground, ...m.body, ...m.rails]) if (a) { n += a.index.length / 3; for (const k of ['position', 'normal', 'color', 'info']) assert.ok(a[k].every(Number.isFinite), k); }
  assert.ok(n > 900000 && n <= 1115000, `${n} triangles`);       // (as in roads.test.js)
  const rails = m.rails.reduce((s, a) => s + (a ? a.index.length / 3 : 0), 0);
  assert.ok(rails > 20000, `${rails} triangles of railings are not drawn from afar`);
});

test('streets: two that share the work make the same, to the last bit and in the same order', async () => {
  const { ways, rest, both } = await halves();
  assert.ok(ways.geos.asphalt.n > 50000 && rest.bodies.rails.n > 10000, 'the helper has its share');
  const same = (a, b, at) => {
    if (ArrayBuffer.isView(a)) assert.ok(a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0, at);
    else if (a && typeof a === 'object') { assert.deepEqual(Object.keys(a), Object.keys(b), at); for (const k in a) if (typeof a[k] === 'object') same(a[k], b[k], `${at}.${k}`); else assert.equal(a[k], b[k], `${at}.${k}`); }
  };
  for (const k of ['ground', 'body', 'rails', 'iron', 'curbs', 'decals']) same(alone[k], both[k], k);
  assert.deepEqual(both.stats.triangles, alone.stats.triangles);
});

test('streets: built in time', async (t) => {
  // Two halves are built side by side here, with the other test files at work: on two cores (GitHub's runners for private repositories) that measures the queue, not the code.
  if (availableParallelism() < 4) return t.skip(`not judged: ${availableParallelism()} cores for two halves side by side`);
  // The player waits for the longer of the two halves. How much of the whole it is says the same on every machine, idle or busy: 0.64 to 0.67 on the
  // laptop with up to 30 other threads at work, about 0.61 on GitHub's runners. More means that one of the two has too much to do.
  // One run says little (another test file may start in the middle of it): the best of up to three counts.
  const last = (k) => runs[k].at(-1)[0], share = () => Math.max(last('helper'), last('main')) / last('alone'), shares = [share()];
  for (let i = 0; i < 2 && shares.at(-1) >= 0.72; i++) { await timed('alone', () => streetMeshes(files, hf)); await halves(); shares.push(share()); }
  // The whole takes 3,600 ms on the quiet laptop; a tenth more fails there. `slowness` follows another or a busy machine to within 45 % only
  // (GitHub's runners took 3,710 to 5,120 of the laptop's milliseconds for the same work), so there half as much again is allowed.
  const whole = () => Math.min(...runs.alone.map(([d, s]) => d / s / (s < 1.3 ? 1 : 1.5)));
  for (let i = 0; i < 2 && whole() >= 4000; i++) await timed('alone', () => streetMeshes(files, hf));
  t.diagnostic(`longer half ${shares.map((x) => x.toFixed(2)).join(' ')} of the whole; ${Object.entries(runs).map(([k, a]) => `${k} ${a.map(([d, s]) => `${d.toFixed(0)}/${s.toFixed(2)}`).join(' ')}`).join(', ')}`);
  assert.ok(Math.min(...shares) < 0.72, `the longer half takes ${Math.min(...shares).toFixed(2)} of the whole`);
  assert.ok(whole() < 4000, `the whole takes ${whole().toFixed(0)} ms`);
});

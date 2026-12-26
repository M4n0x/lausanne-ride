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

/** Runs f; adds its time, in the laptop's milliseconds, to ms[k]. */
const ms = { alone: [], helper: [], main: [] };
async function timed(k, f) { const s = slowness(), t = performance.now(), o = await f(), d = performance.now() - t; ms[k].push(d / ((s + slowness()) / 2)); return o; }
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
  assert.ok(n > 900000 && n <= 1100000, `${n} triangles`);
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
  // One run says little (the same work varies by 15 %): the best of up to three counts.
  const best = (k) => Math.min(...ms[k]), wait = () => Math.max(best('helper'), best('main'));
  for (let i = 0; i < 2 && wait() >= 2350; i++) await halves();
  for (let i = 0; i < 2 && best('alone') >= 4000; i++) await timed('alone', () => streetMeshes(files, hf));
  t.diagnostic(Object.entries(ms).map(([k, a]) => `${k} ${a.map((x) => x.toFixed(0)).join(' ')}`).join(', '));
  // The same work varies by 15 % on a steady machine. GitHub's small runners for private repositories took 1,640 to 2,710 ms for one and the same half:
  // there a limit says nothing about the code. Too slow every time, by about as much, still fails.
  const spread = Math.max(...Object.values(ms).map((a) => Math.max(...a) / Math.min(...a)));
  if (spread > 1.35 && (wait() >= 2350 || best('alone') >= 4000)) return t.skip(`not judged: the same work took up to ${spread.toFixed(2)} times as long on this machine`);
  // The player waits for the longer of the two halves: 1,900 ms on a quiet laptop; a quarter more fails.
  assert.ok(wait() < 2350, `halves ${best('helper').toFixed(0)} and ${best('main').toFixed(0)} ms`);
  // One thread alone does it all where the helper fails: 3,200 ms, rarely waited for, so the limit is softer.
  assert.ok(best('alone') < 4000, `alone ${best('alone').toFixed(0)} ms`);
});

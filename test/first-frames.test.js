// The wait behind the loading screen (core/first-frames.js), a second try for programs (core/warm.js) and a lost
// graphics context (core/context-loss.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { firstFrames, createCatchUp, createPacer, fence, LIMIT } from '../src/core/first-frames.js';
import { createWarmUp } from '../src/core/warm.js';
import { mayReload, watchContext } from '../src/core/context-loss.js';
import { progressLabel } from '../src/ui/format.js';

test('caught up: a few quick frames in a row, or equally slow ones', () => {
  const feed = (...ms) => { const f = createCatchUp(); return ms.map(f); };
  assert.deepEqual(feed(16, 17, 16), [false, false, true]);
  assert.deepEqual(feed(2200, 16, 17, 16), [false, false, false, true]);
  assert.deepEqual(feed(16, 90, 16, 17), [false, false, false, false]);
  assert.deepEqual(feed(100, 104, 98), [false, false, true]); // a slow computer, not a busy driver
  assert.deepEqual(feed(400, 200, 100), [false, false, false]);
});

test('pieces grow while the driver is quick and shrink when it is not', () => {
  const p = createPacer(8);
  p.took(5); assert.equal(p.n, 16);
  p.took(30); assert.equal(p.n, 16);
  for (let i = 0; i < 9; i++) p.took(200);
  assert.equal(p.n, 1);
});

/** A driver with a clock of its own: `cost` ms per first draw, `frame` ms per frame. */
function driver({ draws = 0, cost = 0, frame = 16, late = 0 }) {
  let t = 0, due = 0;
  const log = { progress: [], frames: 0, calm: 0, first: 0 };
  const pieces = { left: draws, draw(n) { n = Math.min(n, pieces.left); pieces.left -= n; due += n * cost; } };
  const run = firstFrames({
    pieces, now: () => t,
    frame(calm) { log.frames++; if (calm) log.calm++; else if (late > 0 && log.first) { late--; due += cost; } due += frame; },
    firstVisit() { log.first++; }, busy: () => late > 0,
    done: async (limit) => { const w = Math.min(due, limit); t += w; due -= w; },
    progress: (f) => log.progress.push(f),
  });
  return run.then((r) => ({ ...r, log }));
}

test('warm start: a few frames, no waiting for the late layers', async () => {
  const r = await driver({ draws: 24, cost: 0.3, late: 50 });
  assert.equal(r.caughtUp, true);
  assert.equal(r.log.first, 0);
  assert.equal(r.frames, 3);
  assert.ok(r.ms < 100, `${r.ms} ms`);
});

test('first visit: all first draws, the late ones too, and an honest bar', async () => {
  const r = await driver({ draws: 40, cost: 40, late: 10 });
  assert.equal(r.pieces, 40);
  assert.equal(r.log.first, 1);
  assert.equal(r.caughtUp, true);
  assert.ok(r.frames >= 10); // one new shader each
  assert.ok(r.ms >= 2000 && r.ms < LIMIT, `${r.ms} ms`);
  assert.ok(r.log.progress.length > 10);
  assert.equal(r.log.progress.at(-1), 1);
  assert.ok(r.log.progress.slice(0, -1).every((f) => f >= 0 && f < 1));
});

test('never longer than the limit, and quiet at the end', async () => {
  const slow = await driver({ draws: 1000, cost: 50 });
  assert.equal(slow.ms, LIMIT);
  assert.equal(slow.caughtUp, false);
  const many = await driver({ draws: 30, cost: 50, late: 1000 });
  assert.ok(many.ms <= LIMIT);
  assert.ok(many.log.calm >= 3);
  assert.equal(many.caughtUp, true);
});

test('a fence never waits for a lost context', async () => {
  const gl = { SYNC_STATUS: 1, SIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3, lost: false, status: 0, deleted: 0,
    fenceSync: () => ({}), flush() {}, isContextLost() { return this.lost; }, getSyncParameter() { return this.status; }, deleteSync() { this.deleted++; } };
  const a = fence(gl), b = fence(gl);
  assert.equal(a.passed(), false);
  gl.status = 2; assert.equal(a.passed(), true); assert.equal(a.passed(), true); assert.equal(gl.deleted, 1);
  gl.status = 0; gl.lost = true;
  await b.done(50); assert.equal(b.passed(), true);
});

test('the loading screen names it', () => assert.equal(progressLabel('warmup'), 'Warming up the graphics'));

// ------------------------------------------------------------------ programs that do not link
async function link({ fails, deleted = false }) {
  const gl = {
    LINK_STATUS: 1, COMPILE_STATUS: 2, compiled: 0, linked: 0,
    isContextLost: () => false, isShader: () => !deleted, getShaderSource: () => '#define SHADER_NAME test',
    getProgramParameter: () => fails === 0, getShaderParameter: (s) => s === 'v', getShaderInfoLog: () => '', getProgramInfoLog: () => 'no',
    compileShader() { this.compiled++; }, linkProgram() { this.linked++; fails--; }, fenceSync: () => null, flush() {},
  };
  const p = { program: {}, vertexShader: 'v', fragmentShader: 'f', type: 'T', usedTimes: 1, isReady: () => true, getUniforms() {}, getAttributes() {} };
  const renderer = { getContext: () => gl, info: { programs: [], autoReset: true }, shadowMap: { enabled: false }, properties: { get: () => ({}) }, getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  const warm = createWarmUp({ renderer, scene, camera: new THREE.PerspectiveCamera(), compile() { renderer.info.programs = [p]; }, compileCanvas() {} });
  const say = console.error; console.error = () => {};
  try { await warm.settle(500); } finally { console.error = say; warm.rehearsals(); }
  return { gl, stats: warm.stats };
}

test('a program that does not link is tried once more, then reported', async () => {
  const ok = await link({ fails: 1 });
  assert.deepEqual([ok.gl.compiled, ok.gl.linked, ok.stats.retried, ok.stats.failed.length], [1, 1, 1, 0]); // only the shader that failed
  const bad = await link({ fails: 5 });
  assert.deepEqual([bad.gl.linked, bad.stats.failed.length], [1, 1]);
  const gone = await link({ fails: 1, deleted: true });
  assert.equal(gone.gl.linked, 0);
  assert.match(gone.stats.failed[0], /not tried again/);
});

// ------------------------------------------------------------------ lost context
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('at most two reloads within a minute', () => {
  const s = store();
  assert.deepEqual([0, 5000, 10000, 50000].map((t) => mayReload(s, 1e6 + t)), [true, true, false, false]);
  assert.equal(mayReload(s, 1e6 + 61000), true);
  assert.equal(mayReload(null), false); // nothing to count in
  assert.equal(mayReload({ getItem: () => '{broken' }), false);
});

test('a lost context: reload when it is back, a message when it is not', async () => {
  const canvas = new EventTarget(), s = store(), log = [];
  const w = watchContext(canvas, { storage: s, patience: 20, stopped: () => log.push('message'), reload: () => log.push('reload') });
  const lose = () => { const e = new Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(e); return e; };
  const back = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(w.lost, false);
  assert.equal(lose().defaultPrevented, true);
  assert.equal(w.lost, true);
  back(); assert.deepEqual(log, ['reload']);
  await new Promise((r) => setTimeout(r, 40)); assert.deepEqual(log, ['reload']);
  assert.equal(w.lost, true); // until the page is new
  lose(); back(); lose(); back(); assert.deepEqual(log, ['reload', 'reload', 'message']);
  lose(); await new Promise((r) => setTimeout(r, 40)); assert.equal(log.at(-1), 'message'); assert.equal(log.length, 4);
});

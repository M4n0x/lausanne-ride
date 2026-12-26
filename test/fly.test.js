import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Vector3, PerspectiveCamera } from 'three';
import { Events } from '../src/core/events.js';

// The screens import their styles; node has none.
registerHooks({ load: (url, ctx, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });
const { createFly } = await import('../src/ui/fly/index.js');

const page = () => {
  const on = new Map(), el = () => ({ style: {}, dataset: {}, classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, v) { v ? this.set.add(c) : this.set.delete(c); } }, children: [], append(...a) { this.children.push(...a); }, appendChild(a) { this.children.push(a); return a; }, setAttribute() {}, addEventListener() {}, querySelector: () => null, requestPointerLock: () => null });
  const target = { addEventListener: (k, fn) => on.set(k, [...(on.get(k) ?? []), fn]), removeEventListener() {} };
  return { el, target, fire: (type, e) => { for (const fn of on.get(type) ?? []) fn({ preventDefault() {}, stopPropagation() {}, ...e }); } };
};

test('V takes off and lands in the nearest street; not while somebody types, reads the help or is in the menu', () => {
  const p = page(), body = p.el(), canvas = p.el();
  globalThis.Node ??= class {};
  Object.assign(globalThis, { window: p.target, document: { ...p.target, body, documentElement: p.el(), activeElement: null, createElement: p.el, createElementNS: p.el, createTextNode: (data) => ({ data }), pointerLockElement: null, exitPointerLock() {} } });
  const camera = new PerspectiveCamera(60), events = new Events(), said = [], calls = [];
  camera.position.set(20, 30, 40); camera.lookAt(100, 0, 40); camera.updateMatrixWorld();
  const ctx = {
    camera, events, state: 'ride', focus: new Vector3(), renderer: { domElement: canvas }, config: { bounds: null }, heightfield: { getHeight: () => 10 },
    collision: { tunnelAt: () => false, groundAt: () => ({ y: 10 }), insideSolid: () => false }, hud: { toast: (s) => said.push(s), help: { open: false } },
    roads: { ways: [{ id: 1, name: 'Rue A', kind: 'residential', width: 8, pts: [0, 0, 400, 0] }] },
    player: { setActive: (v) => calls.push(['active', v]), model: { setFirstPerson: (v) => calls.push(['first', v]) } },
    setState(to) { const from = this.state; this.state = to; events.emit('state', { from, to }); },
  };
  const mode = createFly(ctx, { teleport: (x, z, heading) => { calls.push(['at', x, z, heading]); ctx.setState('ride'); } });
  const bar = body.children[0], V = (o) => p.fire('keydown', { code: 'KeyV', ...o }), shown = () => bar.classList.set.has('is-in');
  assert.equal(said.length, 1, 'told once how to take off');
  ctx.hud.help.open = true; V(); ctx.hud.help.open = false;
  document.activeElement = { tagName: 'INPUT' }; V(); document.activeElement = null;
  ctx.state = 'paused'; V(); ctx.state = 'ride';
  V({ repeat: true }); V({ metaKey: true });
  assert.deepEqual([ctx.state, mode.fly.on, shown()], ['ride', false, false]);

  V();
  assert.deepEqual([ctx.state, mode.fly.on, shown(), calls], ['debug', true, true, [['active', false], ['first', false]]]);
  p.fire('keydown', { code: 'KeyW' });
  for (let i = 0; i < 120; i++) mode.update(1 / 60);
  p.fire('keyup', { code: 'KeyW' });
  assert.ok(camera.position.x > 40 && camera.position.y >= 10.3, `${camera.position.x}, ${camera.position.y}`);

  V();
  const [, x, z, heading] = calls.at(-1);
  assert.deepEqual([ctx.state, mode.fly.on, shown(), said.length], ['ride', false, false, 1]);
  assert.ok(Math.abs(x - camera.position.x) < 1 && z > 1 && z < 4 && Math.abs(heading - Math.PI / 2) < 1e-6, `${x}, ${z}, ${heading}`);

  V(); ctx.setState('ride'); // the menu puts the rider somewhere
  assert.deepEqual([mode.fly.on, shown()], [false, false]);
  ctx.roads = null; V(); V();
  assert.deepEqual([mode.fly.on, said.length], [true, 2], 'no street: it stays up and says so');
});

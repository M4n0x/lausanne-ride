// Explore and report (?report): ride or fly, press P where something looks wrong, draw, type, Enter. Loaded by main.js only with ?report.
//   P report   V fly / ride   G go to   L list
// createReport(ctx, game) → { update(dt), frozen }: main.js calls update() before every frame and draws nothing while `frozen`.
import '../base.css';
import './report.css';
import '../hud.js'; // nothing of it: the helpers both use then stay in the hud's own file, and the game without ?report loads what it did before
import { h, isTyping, key, setText, toggle } from '../dom.js';
import { QUARTERS } from '../street-index.js';
import { MAX } from './format.js';
import { openReports } from './store.js';
import { createProbe } from './probe.js';
import { createFly } from './fly.js';
import { createCompose } from './compose.js';
import { createGoto } from './goto.js';
import { createPins } from './pins.js';
import { createList } from './list.js';
import { HOUSES, addressList, beforeDoor, placeList, rideSpot, wayAt } from './places.js';


const WHERE = 'ca-report-where'; // where one was, for the reload after a new build

export async function createReport(ctx, game) {
  const { THREE, camera, renderer, heightfield: hf, collision } = ctx, bounds = ctx.config.bounds;
  const store = await openReports(), probe = createProbe(ctx), dir = new THREE.Vector3();
  const toast = (text, ms = 2500) => ctx.hud?.toast?.(text, ms);
  let frozen = false, wasLocked = false, places = null, metro = [], addresses = [];

  // ---------------------------------------------------------------- picture and point
  const camOf = () => { camera.getWorldDirection(dir); const p = camera.position; return [p.x, p.y, p.z, p.x + dir.x * 10, p.y + dir.y * 10, p.z + dir.z * 10]; };
  function freeze() {
    wasLocked = !!document.pointerLockElement;
    fly.clear(); fly.free();
    ctx.player?.keyboard?.clear?.();
    game.renderOnce(); // the drawing buffer is only readable right after a draw
    const src = renderer.domElement, k = Math.min(1, MAX.width / src.width), canvas = document.createElement('canvas');
    canvas.width = Math.round(src.width * k); canvas.height = Math.round(src.height * k);
    const c = canvas.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, 0, 0, canvas.width, canvas.height);
    frozen = true;
    document.documentElement.classList.add('rp-frozen');
    hush();
    return { canvas, cam: camOf(), fov: camera.fov };
  }
  function hush() { // the sound of a ride does not go on over a still picture
    const { state } = ctx;
    ctx.state = 'paused';
    try { ctx.layers.audio?.update?.(0.3); } finally { ctx.state = state; }
  }

  // ---------------------------------------------------------------- ride and fly
  const fly = createFly(ctx, { typing: isTyping });
  function toFly({ lock = true } = {}) {
    if (fly.on) return;
    ctx.player?.setActive?.(false);
    fly.start();
    ctx.setState('debug');
    if (lock) fly.lock();
    bar();
  }
  function toRide(x = camera.position.x, z = camera.position.z, yaw = fly.yaw) {
    const solid = (px, pz) => !!collision?.insideSolid?.(px, pz, hf.getHeight(px, pz));
    const s = ctx.roads?.ways && rideSpot(ctx.roads.ways, x, z, yaw, { blocked: solid, bounds });
    if (!s) { toast('No street near here'); return; }
    fly.stop();
    game.teleport(s.x, s.z, s.heading);
    bar();
  }
  function goThere(r) {
    toFly({ lock: false });
    const [x, y, z, tx, ty, tz] = r.cam;
    fly.place({ x, y, z }, { x: tx - x, y: ty - y, z: tz - z });
    if (camera.fov !== (r.fov ?? 60)) { camera.fov = r.fov ?? 60; camera.updateProjectionMatrix(); }
  }
  function goTo(p) {
    if (p.address && p.h !== null) {                     // before the door, on foot as it were
      const c = beforeDoor(p, (x, z) => hf.getHeight(x, z), (x, z) => !!collision?.insideSolid?.(x, z, hf.getHeight(x, z) + 1));
      goThere({ cam: [c.x, c.y, c.z, c.tx, c.ty, c.tz] });
      toast(p.name);
      return;
    }
    if (!fly.on) { toRide(p.x, p.z, ctx.player?.state?.heading ?? 0); toast(p.name); return; }
    const d = { x: Math.sin(fly.yaw), z: -Math.cos(fly.yaw) }, x = p.x - d.x * 45, z = p.z - d.z * 45, y = Math.max(hf.getHeight(x, z), hf.getHeight(p.x, p.z)) + 30;
    fly.place({ x, y, z }, { x: p.x - x, y: hf.getHeight(p.x, p.z) - y, z: p.z - z });
    toast(p.name);
  }

  // ---------------------------------------------------------------- screens
  const compose = createCompose(ctx, {
    probe: (u, v) => probe.at(u, v), freeze,
    save: (draft, images) => store.create({ ...draft, build: store.build }, images),
    closed(saved) {
      frozen = false;
      document.documentElement.classList.remove('rp-frozen');
      if (saved) toast(`Report ${saved.id} saved`);
      if (wasLocked && fly.on) fly.lock();
    },
  });
  const finder = createGoto({
    places: () => (places ??= [...placeList({ ways: ctx.roads?.ways, landmarks: ctx.landmarks ?? landmarks, venues, docks: ctx.docks, metro, quarters: QUARTERS, houses: HOUSES, bounds }), ...addresses]),
    go: goTo, closed() {},
  });
  const pins = createPins(ctx, { pick: (id) => list.pick(id) });
  const list = createList({ store, goThere, toast, changed() { pins.set(store.reports, list?.withDone); bar(); } });

  const count = h('b', ''), mode = h('span', ''), flight = h('div.rp-flight', ''), news = h('button.rp-news', { type: 'button', hidden: true, onclick: () => location.reload() }, 'New version ready. Reload');
  const item = (k, label) => h('span.rp-k', key(k), label);
  const hint = h('div.rp-bar', item('P', 'Report'), item('V', mode), item('G', 'Go to'), item('L', count));
  const flyKeys = h('div.rp-flykeys', item('W A S D', 'Move'), item('E Q', 'Up, down'), item('Shift', 'Fast'), item('Wheel', 'Speed'));
  const root = h('div.ui-root.rp', pins.el, flight, h('div.rp-bottom', news, flyKeys, hint), list.el, finder.el, compose.el);
  document.body.append(root);
  document.documentElement.classList.add('rp-on');

  function bar() {
    if (!root) return;
    const n = (s) => store.reports.filter((r) => r.status === s).length, check = n('check');
    setText(mode, fly.on ? 'Ride' : 'Fly');
    setText(count, check ? `List, ${check} to check` : 'List');
    toggle(root, 'is-fly', fly.on);
    toggle(root, 'has-check', check > 0);
    news.hidden = !(store.build && store.newest && store.newest !== store.build);
  }
  store.on(bar);
  list.render();
  bar();

  // ---------------------------------------------------------------- keys: ours first, so the game does not hear what is typed here
  window.addEventListener('keydown', (e) => {
    const screen = compose.open ? compose : finder.open ? finder : list.open && isTyping() && list.el.contains(document.activeElement) ? list : null;
    if (screen) { screen.onKey(e); e.stopPropagation(); return; }
    if (isTyping() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'Escape' && list.open && ctx.state !== 'paused') { list.set(false); e.stopPropagation(); return; }
    if (!['ride', 'debug'].includes(ctx.state) || ctx.hud?.help?.open) return;
    const act = { KeyP: () => compose.start(), KeyV: () => (fly.on ? toRide() : toFly()), KeyG: () => { fly.clear(); fly.free(); ctx.player?.keyboard?.clear?.(); finder.start(); }, KeyL: () => { fly.free(); list.set(!list.open); } }[e.code];
    if (!act) return;
    e.preventDefault(); e.stopPropagation();
    act();
  }, true);
  window.addEventListener('resize', () => { if (frozen) { game.renderOnce(); compose.redraw(); } });
  ctx.events.on('state', ({ to }) => { if (to === 'ride' && fly.on) { fly.stop(); bar(); } }); // the menu put the rider somewhere

  // ---------------------------------------------------------------- back where one was after a reload
  const params = new URLSearchParams(location.search);
  window.addEventListener('pagehide', () => {
    try { sessionStorage.setItem(WHERE, JSON.stringify(fly.on ? { cam: camOf() } : { x: ctx.player?.state.x, z: ctx.player?.state.z, heading: ctx.player?.state.heading })); } catch { /* blocked */ }
  });
  if (!params.has('spawn')) try {
    const w = JSON.parse(sessionStorage.getItem(WHERE) || 'null');
    if (w?.cam?.every(Number.isFinite)) goThere(w);
    else if (Number.isFinite(w?.x) && Number.isFinite(w?.z)) game.teleport(w.x, w.z, w.heading || 0);
  } catch { /* nothing kept */ }

  let landmarks = [], venues = [];
  setTimeout(() => {
    probe.warm();
    probe.metro.then((m) => { metro = m; places = null; });
    ctx.assets.loadJSON('landmarks/landmarks.json').then((j) => { landmarks = j.landmarks ?? []; places = null; }).catch(() => {});
    ctx.assets.loadJSON('buildings/addresses.json.gz').then((j) => { addresses = addressList(j); places = null; }).catch(() => {});
    ctx.assets.loadJSON('venues/venues.json').then((j) => { venues = j.venues ?? []; places = null; }).catch(() => {});
  }, 3000);

  let textAt = 0;
  return {
    get frozen() { return frozen; },
    store, probe, fly, // for tools
    update(dt) {
      if (fly.on) fly.update(dt);
      pins.update(ctx.time);
      if (fly.on && ctx.time - textAt > 0.2) {
        textAt = ctx.time;
        const p = camera.position, w = ctx.roads?.ways ? wayAt(ctx.roads.ways, p.x, hf.getHeight(p.x, p.z), p.z) : null;
        setText(flight, [w?.street, `${Math.max(0, fly.above).toFixed(fly.above < 10 ? 1 : 0)} m up`, `${Math.round(fly.speed * 3.6)} km/h`].filter(Boolean).join('   '));
      }
    },
  };
}

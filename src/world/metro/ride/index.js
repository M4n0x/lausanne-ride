// Take the m2 (w24): down at a station, onto the simulated train one saw from the street, up again where one likes. Owner: metro agent.
// Fetched by near.js when a station is near. What happens when: journey.js (pure). The rooms: line.js, tunnel.js, station.js, the trains: fleet.js, carriage.js. Words and keys: panel.js.
//
// Underground nothing of the town is drawn: the camera looks at a layer of its own (UNDER) and sees the town as well only near a mouth or in the open. Every lamp
// of the scene is on that layer too, so no shader changes when it switches. The state of the game stays 'ride': menu, map and settings work as on the street;
// the bike's own state waits at the entrance (that place is remembered), only what is drawn goes along (player.carried, player/bike.js).
import { run, slice } from '../../../core/slice.js';
import { isTyping } from '../../../ui/dom.js';
import { tellMoving } from '../../../render/moves.js';
import { stands } from '../../ride.js';
import { placeCars } from '../trains.js';
import { unitState } from '../sim.js';
import { STATIONS, BEYOND, waysDown, wayAt, placeOutside, EDGE, FLOOR } from './stations-plan.js';
import { createJourney } from './journey.js';
import { layLine, sideOf, trackAt } from './line.js';
import { buildTunnel } from './tunnel.js';
import { buildStation } from './station.js';
import { BOARD, STAND } from './carriage.js';
import { createFleet } from './fleet.js';
import { createSurfaces, lampLit } from './surface.js';
import { createTwins } from './twins.js';
import { createMouths, collars, ROOMS, NEAR } from './mouths.js';
import { createSheet, createBoard } from './signs.js';
import { createPanel } from './panel.js';
import { createRideSound } from './sound.js';
import { createPassengers } from './passengers.js';
import { VIEWS, saloonView, outsideView } from './views.js';
import { SHARE } from './kit.js';

const UNDER = 12;                 // the camera layer of everything down here
const PIECE = 48, SEE = 420, KEEP = 700; // m: a piece of tunnel; built this far ahead; thrown away beyond
const DAYLIGHT = 130;             // m from a mouth from which on the town is drawn as well
const OPEN_GAIN = 2.6;            // how much brighter the car is in the open
const CLOSE = 70;                 // m along the line: so near a train has its real saloon
const OWN = new Set(['KeyU', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyR', 'KeyC', 'KeyE', 'KeyT', 'ShiftLeft', 'ShiftRight']);

export async function createMetroRide(ctx, data, { trains, clock, through }) {
  const { THREE, scene, camera } = ctx, ways = waysDown(data), ln = trains.lines.find((l) => l.L.id === 'm2'), S = ln.S;
  const L = await run(layLine(S)), names = STATIONS.map((s) => s.name);
  const root = new THREE.Group(); root.name = 'metro-ride'; scene.add(root);
  const under = (o) => { o.traverse((m) => { m.layers.set(UNDER); }); return o; };
  const sheet = createSheet(THREE), board = createBoard(THREE);
  await slice();
  const { u, make } = createSurfaces(THREE, sheet.texture), gain = { value: 1 }, level = { value: SHARE }, hull = { value: SHARE }; // light: in the saloon, on the rider, on the trains
  const wall = make('room', { gate: true }), pane = make('pane', { gate: true, transparent: true, opacity: 0.16, depthWrite: false });
  const mesh = (a, mat, name) => {
    const g = new THREE.BufferGeometry();
    for (const [n, size] of [['position', 3], ['color', 3], ['aMat', 3], ['aSlide', 4]]) g.setAttribute(n, new THREE.BufferAttribute(a[n], size));
    g.setIndex(new THREE.BufferAttribute(a.index, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = `metro-ride:${name}`; m.matrixAutoUpdate = false; m.renderOrder = ROOMS;
    return under(m);
  };

  // ------------------------------------------------------------------ the car one stands in
  const line = sheet.tiles.line.r, car = new THREE.Group(); car.name = 'metro-ride:car'; car.rotation.order = 'YXZ';
  const lit = new THREE.BufferGeometry(); lit.setAttribute('position', new THREE.Float32BufferAttribute(BOARD.flat(), 3)); lit.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); lit.setIndex([0, 1, 2, 0, 2, 3]);
  const litMat = new THREE.MeshBasicMaterial({ map: board.texture, fog: false, side: THREE.DoubleSide, color: new THREE.Color(0.45, 0.45, 0.45) }); litMat.onBeforeCompile = tellMoving; litMat.customProgramCacheKey = () => 'metro-ride-board';
  board.show('m2', ''); car.add(under(new THREE.Mesh(lit, litMat))); root.add(car); car.visible = false; car.traverse((m) => { m.renderOrder = NEAR; });
  await slice();

  // ------------------------------------------------------------------ the trains, as far as they are underground, and the one that is ridden
  const fleet = createFleet(THREE, { make, level: hull, plan: line }); for (const m of fleet.meshes) root.add(under(m));
  await slice();

  // ------------------------------------------------------------------ who waits there: drawn by the renderer of the people in the streets
  const people = () => ctx.layers?.people, crowdLevel = { value: SHARE }, folk = people()?.hallMesh?.((m) => lampLit(m, crowdLevel));
  if (folk) { under(folk); folk.renderOrder = ROOMS; root.add(folk); }
  let passengers = null;
  const soft = (() => { // a dark patch under everybody's feet, and under the bike: nothing down here casts a shadow
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(0,0,0,.62)'); f.addColorStop(0.45, 'rgba(0,0,0,.34)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }), 97);
    m.name = 'metro-ride:patches'; m.frustumCulled = false; m.renderOrder = ROOMS; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(under(m)); return m;
  })();
  await slice();

  // ------------------------------------------------------------------ rooms and tunnels, built as they come near
  const pieces = L.rooms.map((r) => ({ s0: r.s0, s1: r.s1, room: r }));
  for (const [a, e] of L.tunnels) { const n = Math.max(1, Math.round((e - a) / PIECE)); for (let i = 0; i < n; i++) pieces.push({ s0: a + ((e - a) * i) / n, s1: a + ((e - a) * (i + 1)) / n, whole: [a, e] }); }
  let building = false, over = false;
  const far = (p, s) => (s < p.s0 ? p.s0 - s : s > p.s1 ? s - p.s1 : 0);
  function build(s, reach) { // → everything within reach is there
    const todo = pieces.filter((p) => !p.group && far(p, s) < reach).sort((x, y) => far(x, s) - far(y, s));
    if (todo.length && !building) {
      building = true;
      slice().then(() => {
        if (over) return;
        const p = todo[0], g = (p.group = new THREE.Group()), at = p.room ? buildStation(L, p.room, tiles) : { solid: buildTunnel(L, p.s0, p.s1, p.whole) };
        p.places = at.places;
        g.name = `metro-ride:${p.room ? names[p.room.i] : Math.round(p.s0)}`;
        g.add(mesh(at.solid.arrays(), wall, 'solid')); if (at.glass) { const m = mesh(at.glass.arrays(), pane, 'glass'); g.add(m); }
        root.add(g);
      }).catch((err) => { console.warn('[metro] ride', err); }).finally(() => { building = false; });
    }
    for (const p of pieces) if (p.group && far(p, s) > KEEP) { root.remove(p.group); p.group.traverse((m) => m.geometry?.dispose()); p.group = null; }
    return !todo.length;
  }
  const tiles = sheet.tiles;
  /** a new object is held back (its layers empty) until the driver has it ready (core/warm.js): the screen stays dark as long */
  const shown = (g) => (g.userData.asked = (g.userData.asked ?? 0) + 1) > 3 && g.children.every((m) => m.layers.mask); // (it is held back in the first frame, not at once)

  // ------------------------------------------------------------------ the journey
  const mouths = createMouths(THREE, L, { reversed: ctx.renderer.capabilities.reversedDepthBuffer }); under(mouths.object3D); root.add(mouths.object3D);
  const round = mesh(collars(L).arrays(), wall, 'collars'); round.renderOrder = 0; root.add(round); // (with the town: before the plates)
  const panel = createPanel(), sound = createRideSound(ctx);
  let still = null;
  const j = createJourney({
    S, names, time: () => still ?? clock() + ln.shift, push: (s) => { ln.shift += s; }, ready: (i) => build(L.rooms[i].mid, 240) && shown(pieces[i].group),
    on(what, i) {
      sound.on(what, i);
      if (what === 'platform') { look()?.reset(); inside(false); }
      else if (what === 'inside') { look()?.reset(); inside(true); }
      else if (what === 'out') out(i);
      else if (what === 'off') end();
    },
  });
  const look = () => ctx.player?.cameraRig?.look, model = () => ctx.player?.model, hud = () => document.getElementById('hud');
  let hush = 1, mask = 0, dressed = null, riding = false, seen = 0;   // seen: which of VIEWS, on board
  const me = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 }, cars = [], st = {}, p = {}, v = new THREE.Vector3();

  /** the rider and the bike in the light of down here (core/warm.js links and draws them beforehand) */
  const twins = createTwins({ layer: UNDER, order: NEAR, level }), pair = () => twins.of(model()?.object3D);
  function dress(on) {
    if (on === !!dressed) return;
    if (!on) { for (const [m, l, r] of dressed) { m.layers.mask = l; m.renderOrder = r; } dressed = null; return; }
    pair(); dressed = [];
    model()?.object3D.traverse((m) => { if (!m.isMesh || m.userData.twin) return; dressed.push([m, m.layers.mask, m.renderOrder]); if (twins.has(m)) m.layers.mask = 0; else { m.layers.enable(UNDER); m.renderOrder = NEAR; } });
  }
  function inside(on) { riding = on; seen = 0; through.value = 1; car.visible = on; ln.hidden = on ? j.unit : -1; ln.own = null; }
  function begin(i) {
    const pl = ctx.player, start = { ...pl.renderState };
    scene.traverse((o) => { if (o.isLight) o.layers.enable(UNDER); });
    let below = false;
    pl.carried = {
      stop() { j.stop(); },
      place(dt, rs) {
        j.update(dt);
        if (!pl.carried) return;
        if (!below && j.phase !== 'down' && j.phase !== 'off') { below = true; dress(true); for (const m of trains.meshes) m.renderOrder = ROOMS; // (after the plates in the mouths)
          mask = camera.layers.mask; const el = hud(); if (el) el.dataset.metro = ''; }
        if (!below) { Object.assign(rs, start, { speed: 0 }); return; }
        stand(); Object.assign(rs, me, { speed: 0, steer: 0, lean: 0, skid: 0, slide: 0, nose: 0, grounded: true, pushing: false, boosting: false });
      },
      look(dt, rs) {
        if (!below) { pl.cameraRig.update(dt, rs); return; }
        watch(dt, rs); rs.speed = riding ? j.speed : 0; // (the display at the lower left tells how fast the train is; the one on the bar counts turns of a wheel that stands)
      },
      get below() { return below; },
      get hush() { return below ? hush : 0; }, // how much of the street one does not hear (world/audio/)
    };
    j.enter(i);
  }
  /** where the bike stands now → me */
  function stand() {
    const path = L.paths[j.k];
    if (riding) {
      placeCars(path, 'm2', j.s, cars);
      const c = cars[0]; car.position.set(c.x, c.y, c.z); car.rotation.set(c.pitch, -c.h, 0); car.updateMatrixWorld(true);
      v.set(STAND.x, FLOOR, STAND.z).applyMatrix4(car.matrixWorld);
      Object.assign(me, { x: v.x, y: v.y, z: v.z, heading: c.h, pitch: c.pitch });
      return;
    }
    // on the platform, beside the front door, looking back along the train
    const up = j.k ? -1 : 1, s = L.wait(j.at, j.k), side = sideOf(j.at, j.k), at = L.point(s, trackAt(L, s, j.k) + side * (EDGE + 1.75), FLOOR);
    L.paths[0].at(s, p); const h = p.heading + (j.k ? 0 : Math.PI);
    L.paths[0].at(s + 4, p); const y1 = p.y; L.paths[0].at(s - 4, p);
    Object.assign(me, { x: at[0], y: at[1], z: at[2], heading: h + (side * up > 0 ? 1 : -1) * 0.16, pitch: Math.atan2(y1 - p.y, 8) * -up });
  }
  /** the eyes, the light, what of the world is drawn */
  function watch(dt, rs) {
    const how = riding ? VIEWS[seen] : 'eyes', up = j.k ? -1 : 1;
    let from = null; // where on the line the camera is, if not in the rider's head
    ctx.player.cameraRig.carry?.(dt, rs, how === 'eyes' ? null : { first: how === 'outside', at: (l) => (from = how === 'saloon' ? saloonView(cars[0], l) : outsideView(L, j.k, j.s, l)) });
    twins.follow();
    const s = riding ? L.along(j.k, j.s) : L.rooms[j.at].mid, open = L.toOpen(s), day = Math.max(0, Math.min(1, 1 - open / 10));
    const eyes = !riding ? L.wait(j.at, j.k) : from?.s ?? s - up * (how === 'saloon' ? 5.3 : 1.9);
    const view = mouths.at(eyes, DAYLIGHT, !riding);
    camera.layers.mask = view.town ? mask | (1 << UNDER) : 1 << UNDER;
    for (const q of pieces) if (q.group) q.group.visible = !view.end || ((q.s0 + q.s1) / 2 - view.end.s) * view.end.into > 0;
    gates(eyes); build(s, SEE);
    gain.value += ((riding ? 1 + ((how === 'outside' ? 1.15 : OPEN_GAIN) - 1) * day : 1) - gain.value) * (1 - Math.exp(-5 * dt));
    level.value = SHARE * (riding ? 1.05 * gain.value : STATIONS[j.at].bright);
    const i = nearest(s), lamps = i < 0 ? 0 : Math.max(0, 1 - far(L.rooms[i], eyes) / 12); hull.value = SHARE * (1.05 + (STATIONS[Math.max(0, i)].bright - 1.05) * lamps); others(s, view.end, i, how === 'outside', view.town); wait(dt, i >= 0 && view.end && (L.rooms[i].mid - view.end.s) * view.end.into < 0 ? -1 : i); // (a hall beyond the mouth that ends the view is not drawn, nor who is in it)
    const inHead = riding ? cars[0] : null;
    if (inHead) { const fx = Math.sin(inHead.h), fz = -Math.cos(inHead.h); u.uHead.value.set(inHead.x + fx * 7.6, inHead.y + 1, inHead.z + fz * 7.6, open > 0 ? 5 : 0); u.uAhead.value.set(fx, Math.sin(inHead.pitch), fz); }
    else if (j.s > -1e3 && !j.standing) { L.paths[j.k].at(Math.max(0, j.s), p); u.uHead.value.set(p.x, p.y + 1, p.z, 3); u.uAhead.value.set(Math.sin(p.heading), 0, -Math.cos(p.heading)); } else u.uHead.value.w = 0;
    board.show(`m2  ${j.k ? 'Ouchy' : BEYOND.at(-1)}`, j.standing ? names[j.next] : `Prochain arrêt : ${names[j.next]}`);
    hush = riding ? 1 - 0.3 * day : 1;
    heard.riding = riding; heard.speed = j.speed; heard.door = j.standing || riding ? j.door : 0; heard.day = day; heard.dark = j.dark;
    if (!riding && j.s > -1e3) place(L.paths[j.k], j.s, heard); else { heard.dist = Infinity; heard.pan = 0; }
    sound.update(dt, heard);
  }
  const heard = { other: null }, passing = { speed: 0, dist: 0, pan: 0 };
  /** how far and on which side of the eyes a train with its nose at s is → o */
  function place(path, s, o) {
    let d = Infinity;
    for (let k = 0; k <= 3; k++) { path.at(Math.max(0, s - (S.len * k) / 3), p); const e = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); if (e < d) { d = e; o.pan = ((p.x - camera.position.x) * Math.cos(yaw()) + (p.z - camera.position.z) * Math.sin(yaw())) / (e + 3) * 0.85; } }
    o.dist = d; return o;
  }
  const yaw = () => me.heading + (look()?.yaw ?? 0);
  /** the mouths near the eyes, for the test in the material of the rooms (surface.js) */
  function gates(s) {
    let n = 0;
    for (const m of mouths.list) if (n < 2 && Math.abs(m.s - s) < 320) {
      u.uGateA.value[n].copy(m.a); u.uGateU.value[n].copy(m.u).divideScalar(m.u.lengthSq()); u.uGateV.value[n].copy(m.v).divideScalar(m.v.lengthSq());
      L.paths[0].at(m.s, p); u.uGateN.value[n++].set(Math.sin(p.heading) * m.into, 0, -Math.cos(p.heading) * m.into);
    }
    u.uGates.value = n;
  }
  /** the hall one is in or comes to, or -1 */
  const nearest = (s) => { let i = 0; for (const q of L.rooms) if (Math.abs(q.mid - s) < Math.abs(L.rooms[i].mid - s)) i = q.i; return Math.abs(L.rooms[i].mid - s) < 150 ? i : -1; };
  /** the people of hall i, and the dark patches at their feet */
  function wait(dt, i) {
    const src = people()?.kit; if (!passengers && src) passengers = createPassengers(L, src);
    let n = 0; const e = soft.instanceMatrix.array, patch = (x, y, z, a, b, w, l) => { e.set([b[0] * w, b[1] * w, b[2] * w, 0, 0, 1, 0, 0, a[0] * l, a[1] * l, a[2] * l, 0, x, y + 0.012, z, 1], n++ * 16); };
    if (passengers && folk) {
      passengers.update(Math.min(dt, 0.1), i, pieces[i]?.places, [u.uDoors.value.x, u.uDoors.value.y], trainsHere); people().hall = passengers.crowd; if (i >= 0) crowdLevel.value = SHARE * STATIONS[i].bright;
      const c = passengers.crowd, f = c.floor; for (let k = 0; k < c.n; k++) if (c.active[k] && n < 96 && (f[k * 6] || f[k * 6 + 2])) patch(c.x[k], c.y[k], c.z[k], f.subarray(k * 6, k * 6 + 3), f.subarray(k * 6 + 3, k * 6 + 6), 0.85, 0.85);
    }
    if (!riding) { const h = me.heading, t = Math.tan(me.pitch); patch(me.x, me.y, me.z, [Math.sin(h), t, -Math.cos(h)], [Math.cos(h), 0, Math.sin(h)], 0.75, 2.2); }
    soft.count = n; soft.instanceMatrix.needsUpdate = true;
  }
  /** the trains near s, underground; the doors of hall i go with those of the train in it */
  function others(s, end, i0, outside, town) { // (none beyond a mouth that ends the view)
    const d = u.uDoors.value.set(0, 0); heard.other = null; fleet.begin(camera.position); trainsHere.length = 0;
    for (let i = 0; i < S.units; i++) {
      unitState(S, i, clock() + ln.shift, st);
      if (i === j.unit && riding && j.door > 0) { if (st.k === j.k || j.standing) { if (j.next === 0 || !j.k) d.x = Math.max(d.x, j.door); else d.y = Math.max(d.y, j.door); } }
      else if (st.door > 0) { if (st.k === 0 || st.stop === names[0]) d.x = Math.max(d.x, isAt(st, i0) * st.door); else d.y = Math.max(d.y, isAt(st, i0) * st.door); }
      if (i !== j.unit && near(st, s) && st.speed > 0.3) { place(L.paths[st.k], st.s, passing); if (!heard.other || passing.dist < heard.other.dist) heard.other = { ...passing, speed: st.speed }; }
      if (!near(st, s) || (riding && i === j.unit) || (end && beyond(st, end))) continue;
      placeCars(L.paths[st.k], 'm2', st.s, cars2);
      const close = Math.abs(L.along(st.k, Math.max(0, st.s - S.len / 2)) - s) < CLOSE;
      if (close) trainsHere.push({ unit: i, k: st.k, at: st.stop === null ? -1 : names.indexOf(st.stop), cars: cars2.map((c) => ({ ...c })), far: Math.abs(L.along(st.k, Math.max(0, st.s - S.len / 2)) - s) });
      cars2.forEach((c, k) => { if (c.visible) fleet.add(c, { door: st.door, lamps: k ? 4 : 2, unit: i + 0.3 * k, saloon: close }); });
    }
    // the one that is ridden: from outside its body too, underground; what is in the open the town draws, in its light (trains.js)
    if (riding) cars.forEach((c, k) => fleet.add(c, { door: j.door, lamps: k ? 4 : 2, unit: j.unit + 0.3 * k, body: outside && (!town || c.visible), saloon: true, gain: gain.value, clip: town ? c.clip : null, inside: null }));
    ln.own = outside && town ? { unit: j.unit, door: j.door, cars } : null;
    if (riding) trainsHere.push({ unit: j.unit, k: j.k, at: j.standing ? j.next : -1, cars, far: -1 }); trainsHere.sort((a, b) => a.far - b.far);
    fleet.end();
  }
  const trainsHere = []; // whose people one sees
  const cars2 = [];
  /** all of it past the mouth `m` (a train may stand with its nose out in the open: at Bessières) */
  const beyond = (x, m) => { const nose = L.along(x.k, x.s), tail = nose + (x.k ? S.len : -S.len); return (nose - m.s) * m.into < 0 && (tail - m.s) * m.into < 0; };
  const isAt = (x, i) => (x.stop === names[i] ? 1 : 0);
  const near = (x, s) => (Math.abs(L.along(x.k, Math.min(x.s, L.paths[x.k].length)) - s) < 330 ? 1 : 0);

  /** up on the street: a free place before the door, looking away from the house */
  function out(i) {
    const free = (o) => stands(ctx.collision, { ...o, y: ctx.collision.groundAt(o.x, o.z, 1e4, {}).y });
    const to = placeOutside(i, free), pl = ctx.player;
    lay(); pl.teleport(to.x, to.z, to.heading);
  }
  /** everything as it was before */
  function lay() {
    for (const m of trains.meshes) m.renderOrder = 0;
    const pl = ctx.player; if (pl?.carried) pl.carried = null;
    dress(false); inside(false); through.value = 0; fleet.begin(camera.position); fleet.end();
    if (people()) people().hall = null; passengers?.update(0, -1);
    if (mask) { camera.layers.mask = mask; mask = 0; }
    pl?.model?.setFirstPerson?.(!!pl.cameraRig?.inHead && ctx.state !== 'debug', camera, false); look()?.reset();
    const el = hud(); if (el) delete el.dataset.metro;
    sound.quiet();
  }
  function end() { lay(); panel.dark(0); panel.show(false); }

  const onKey = (e) => {
    if (isTyping() || e.ctrlKey || e.metaKey || e.altKey || ctx.state !== 'ride') return;
    if (j.phase === 'off') { if (e.code === 'KeyU' && !e.repeat && here !== null) { e.stopImmediatePropagation(); panel.hint(here = null); begin(at); } return; }
    if (!OWN.has(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'KeyU') { if (j.phase === 'ride') j.off(); else j.board(); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') j.choose(1); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') j.choose(-1);
    else if (e.code === 'KeyC') { if (riding) { seen = (seen + 1) % VIEWS.length; look()?.reset(); } } else if (e.code === 'Space') j.leap(); else if (e.code === 'KeyR') j.leave();
  };
  window.addEventListener('keydown', onKey, true);

  let here = null, at = 0;
  await slice();
  pair();

  return {
    journey: j, line: L, root,
    /** tools: go down at station i, on the way to station `to` */
    enter(i, to) { if (j.phase === 'off') { panel.hint(null); begin(i); if (to !== undefined) { j.to = to; j.k = to > i ? 0 : 1; } } },
    /** tools: the train one sits in at once with its nose at s of its track (null: goes on); time then stands still for the line */
    put(s) {
      if (s === null) { still = null; return; }
      let best = null; for (let t = 0; t < S.period; t += 0.05) { unitState(S, j.unit, t, st); if (st.k === j.k && (!best || Math.abs(st.s - s) < best.d)) best = { d: Math.abs(st.s - s), t }; }
      still = best.t;
    },
    update(dt) {
      if (j.phase !== 'off' && ctx.state !== 'ride' && ctx.state !== 'paused') j.stop(); // (somebody else has taken the camera)
      if (j.phase === 'off' || !ctx.player?.carried) {
        if (j.phase !== 'off') j.update(dt);
        const pos = ctx.player?.position, way = pos && ctx.state === 'ride' && j.phase === 'off' && !ctx.player.held?.() && !ctx.layers?.noelie?.greeting?.() ? wayAt(ways, pos.x, pos.y, pos.z) : null;
        if (way) at = way.i;
        here = way ? way.i : null; panel.hint(here);
        if (pos) { let best = null, d = 90; for (const w of ways) { const e = Math.hypot(w.x - pos.x, w.z - pos.z); if (e < d) { d = e; best = w; } } if (best) build(L.rooms[best.i].mid, 240); }
      }
      panel.dark(+j.dark.toFixed(3));
      const show = j.phase === 'platform' || j.phase === 'board' || j.phase === 'ride';
      panel.show(show); if (show) panel.draw(j);
    },
    dispose() {
      over = true; j.stop(); window.removeEventListener('keydown', onKey, true); panel.dispose(); sound.dispose(); mouths.dispose(); scene.remove(root);
      folk?.removeFromParent(); root.traverse((m) => m.geometry?.dispose()); for (const m of [wall, pane, litMat, folk?.material, soft.material]) m?.dispose(); fleet.dispose(); soft.material.map.dispose(); twins.dispose(); sheet.texture.dispose(); board.texture.dispose();
    },
  };
}

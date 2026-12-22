// Docks layer — generic bike-share stations (no real-world brand), check-ins, spawn. Owner: docks agent.
//
// Data: public/data/docks/docks.json (pipeline/docks/build.mjs), ARCHITECTURE §6.
// Sets ctx.docks (the docks.json entries, plus a live `visited` flag) and ctx.spawn (spawn dock pose).
// Events: 'dock:enter' / 'dock:leave' {dock}, 'dock:checkin' {dock, visited, total}, 'toast' {text, ms}.
// Key E (in range, riding) = check in; visited docks persist in localStorage ('camonte:docks:visited').
//
// Rendering: ≤ 5 draw calls — instanced docking posts, parked bikes (full near, low-poly far), terminal totems (one shared
// vertex-coloured material with a small canvas atlas for the totem panel) and billboard markers.
// Posts/bikes/totems are only drawn for docks within DRAW_DIST of the camera (instance ranges are
// repacked a few times per second); markers are visible from far away.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dockLayout, emptySlots, RANGE } from './layout.js';
import { DOCKS_FILE } from './colliders.js';

const RED = 0xe3262f, WHITE = 0xf4f2ee, DARK = 0x26282b, GREY = 0x8d9196, TYRE = 0x1c1c1e;
const DRAW_DIST = 650;
const BIKE_NEAR = 120; // m: full bikes nearer, low-poly bikes (≈ 1/4 of the triangles) up to DRAW_DIST
const STORE_KEY = 'camonte:docks:visited';

// ------------------------------------------------------------------ canvas art
function drawBike(g, cx, cy, s, color, lw) {
  // simple Swiss-pictogram bicycle (step-through), centred on (cx, cy), width ≈ 2.2 s
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
  const rw = 0.48 * s;
  const fx = cx + 0.62 * s, rx = cx - 0.62 * s, wy = cy + 0.25 * s;
  for (const x of [fx, rx]) { g.beginPath(); g.arc(x, wy, rw, 0, Math.PI * 2); g.stroke(); }
  const bb = [cx - 0.05 * s, wy];          // bottom bracket
  const seat = [cx - 0.3 * s, cy - 0.45 * s];
  const head = [cx + 0.42 * s, cy - 0.5 * s];
  g.beginPath();
  g.moveTo(rx, wy); g.lineTo(...bb); g.lineTo(...seat); g.lineTo(rx, wy); // rear triangle
  g.moveTo(...bb); g.quadraticCurveTo(cx + 0.3 * s, wy - 0.05 * s, head[0], head[1]); // step-through
  g.moveTo(head[0], head[1]); g.lineTo(fx, wy); // fork
  g.moveTo(head[0] - 0.12 * s, head[1] - 0.08 * s); g.lineTo(head[0] + 0.12 * s, head[1] - 0.12 * s); // bar
  g.moveTo(seat[0] - 0.14 * s, seat[1] - 0.04 * s); g.lineTo(seat[0] + 0.12 * s, seat[1] - 0.04 * s); // saddle
  g.stroke();
}

/** Atlas for the shared material: (0..16, 0..16) px pure white (for vertex-coloured parts), rest = totem panel. */
function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 512);
  // panel occupies x 0..128, y 32..512 (u 0..1, v 0..0.9375)
  g.fillStyle = '#e3262f'; g.fillRect(0, 32, 128, 480);
  // screen
  g.fillStyle = '#16191d'; g.fillRect(18, 60, 92, 70);
  g.fillStyle = '#7fd3c4'; g.fillRect(28, 74, 50, 6); g.fillRect(28, 88, 70, 4); g.fillRect(28, 98, 40, 4);
  g.fillStyle = '#f6f3ee'; g.fillRect(28, 112, 18, 8);
  // pictogram in a white square
  g.fillStyle = '#f6f3ee'; g.fillRect(14, 170, 100, 100);
  drawBike(g, 64, 214, 36, '#e3262f', 8);
  // card reader + slot
  g.fillStyle = '#f6f3ee'; g.fillRect(44, 300, 40, 40);
  g.fillStyle = '#16191d'; g.fillRect(52, 310, 24, 4);
  // white band at the bottom
  g.fillStyle = '#f6f3ee'; g.fillRect(0, 470, 128, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeMarkerTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 160;
  const g = c.getContext('2d');
  // pin: rounded square + pointer
  g.fillStyle = '#e3262f';
  g.beginPath();
  const r = 18;
  g.moveTo(8 + r, 8); g.lineTo(120 - r, 8); g.quadraticCurveTo(120, 8, 120, 8 + r);
  g.lineTo(120, 120 - r); g.quadraticCurveTo(120, 120, 120 - r, 120);
  g.lineTo(78, 120); g.lineTo(64, 150); g.lineTo(50, 120);
  g.lineTo(8 + r, 120); g.quadraticCurveTo(8, 120, 8, 120 - r);
  g.lineTo(8, 8 + r); g.quadraticCurveTo(8, 8, 8 + r, 8);
  g.closePath(); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#f6f3ee'; g.stroke();
  drawBike(g, 64, 62, 34, '#f6f3ee', 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------ geometry helpers
const WHITE_UV = 0.04; // texel inside the pure-white atlas corner (u, v measured from the bottom → use 1-…)

function paint(geo, color, uvMode = 'white') {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uvMode === 'white') {
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[2 * i] = WHITE_UV; uv[2 * i + 1] = 1 - WHITE_UV; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}

const _up = new THREE.Vector3(0, 1, 0);
let lowPoly = false; // bikeGeometry(true): fewer segments, no small parts
function tube(a, b, r, color, seg = 5) {
  if (lowPoly) seg = 3;
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, vb.clone().sub(va).normalize());
  g.applyQuaternion(q);
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2);
  return paint(g, color);
}
function box(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, color);
}
function wheel(x, y, z) {
  if (lowPoly) {
    const t = new THREE.TorusGeometry(0.31, 0.035, 3, 10);
    t.translate(x, y, z);
    return [paint(t, TYRE)];
  }
  const tyre = new THREE.TorusGeometry(0.31, 0.03, 4, 16);
  tyre.translate(x, y, z);
  const rim = new THREE.TorusGeometry(0.27, 0.012, 3, 16);
  rim.translate(x, y, z);
  const hub = new THREE.CylinderGeometry(0.04, 0.04, 0.08, 6);
  hub.rotateX(Math.PI / 2); hub.translate(x, y, z);
  return [paint(tyre, TYRE), paint(rim, GREY), paint(hub, GREY)];
}
function fender(x, y, a0, arc) {
  const g = new THREE.TorusGeometry(0.35, 0.035, 3, lowPoly ? 4 : 8, arc);
  g.rotateZ(a0);
  g.scale(1, 1, 1.6);
  g.translate(x, y, 0);
  return paint(g, RED);
}

/** Parked city bike: step-through frame, front basket. Local frame: +X from the post outwards, y up. */
function bikeGeometry(low = false) {
  lowPoly = low;
  try { return bikeParts(); } finally { lowPoly = false; }
}
function bikeParts() {
  const F = [0.38, 0.33, 0], R = [1.42, 0.33, 0];
  const HT = [0.56, 0.98, 0], HB = [0.52, 0.74, 0], BB = [0.98, 0.3, 0], ST = [1.12, 0.86, 0];
  const parts = [
    ...wheel(...F), ...wheel(...R),
    fender(F[0], F[1], Math.PI * 0.15, Math.PI * 0.65), fender(R[0], R[1], Math.PI * 0.2, Math.PI * 0.7),
    tube(HB, HT, 0.03, WHITE), // head tube
    tube([HB[0] - 0.01, HB[1], 0.045], [F[0], F[1], 0.045], 0.015, WHITE), // fork legs
    tube([HB[0] - 0.01, HB[1], -0.045], [F[0], F[1], -0.045], 0.015, WHITE),
    tube(HB, [0.78, 0.36, 0], 0.035, WHITE), tube([0.78, 0.36, 0], BB, 0.035, WHITE), // step-through
    tube(BB, ST, 0.028, WHITE), // seat tube
    tube([BB[0], BB[1], 0.05], [R[0], R[1], 0.05], 0.014, WHITE), tube([BB[0], BB[1], -0.05], [R[0], R[1], -0.05], 0.014, WHITE),
    tube([ST[0] - 0.02, ST[1] - 0.06, 0.04], [R[0], R[1], 0.05], 0.013, WHITE), tube([ST[0] - 0.02, ST[1] - 0.06, -0.04], [R[0], R[1], -0.05], 0.013, WHITE),
    tube(ST, [1.14, 0.98, 0], 0.014, GREY), // seat post
    box(0.26, 0.06, 0.15, 1.16, 1.0, 0, DARK), // saddle
    tube(HT, [0.6, 1.1, 0], 0.016, GREY), // stem
    tube([0.66, 1.1, -0.29], [0.62, 1.1, 0.29], 0.013, DARK), // bar
    ...(lowPoly ? [] : [
      box(0.06, 0.04, 0.1, 0.66, 1.1, 0.27, DARK), box(0.06, 0.04, 0.1, 0.66, 1.1, -0.27, DARK), // grips
      box(0.22, 0.06, 0.04, 0.98, 0.3, 0.09, GREY), // chain guard (crank)
    ]),
    tube([1.0, 0.75, 0], [1.42, 0.68, 0], 0.012, GREY), // rear rack rail
    box(0.38, 0.025, 0.2, 1.38, 0.7, 0, DARK), // rack plate
    // front basket: red frame, white wire panels
    box(0.34, 0.22, 0.36, 0.3, 0.98, 0, WHITE),
    box(0.35, 0.03, 0.37, 0.3, 1.1, 0, RED),
    box(0.02, 0.2, 0.37, 0.12, 0.98, 0, RED),
    // plate with number (white) behind saddle
    box(0.02, 0.1, 0.16, 1.6, 0.68, 0, WHITE),
  ];
  return mergeGeometries(parts);
}

/** Docking post: base plate, white body, red head with a dark lock facing the bike. Post at origin. */
function postGeometry() {
  return mergeGeometries([
    box(0.42, 0.05, 0.3, 0.08, 0.025, 0, GREY),
    box(0.13, 0.82, 0.13, 0, 0.44, 0, WHITE),
    box(0.17, 0.16, 0.16, 0.01, 0.92, 0, RED),
    box(0.08, 0.08, 0.07, 0.11, 0.9, 0, DARK),
    box(0.04, 0.025, 0.1, 0.095, 0.99, 0, 0x55e08a), // status light
    box(0.1, 0.1, 0.06, 0.09, 0.42, 0, DARK), // wheel clamp
  ]);
}

/** Terminal totem: red body, textured front panel on +X (facing the bikes' side), small roof. */
function terminalGeometry() {
  const W = 0.56, D = 0.26, H = 2.15;
  const body = box(D, H, W, 0, H / 2, 0, RED);
  const roof = box(D + 0.12, 0.06, W + 0.12, 0, H + 0.03, 0, WHITE);
  const foot = box(D + 0.1, 0.08, W + 0.1, 0, 0.04, 0, DARK);
  const panel = new THREE.PlaneGeometry(W - 0.04, H - 0.2);
  panel.rotateY(Math.PI / 2);
  panel.translate(D / 2 + 0.003, (H - 0.2) / 2 + 0.1, 0);
  // remap uv into the panel region of the atlas (v 0..0.9375)
  const uv = panel.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.9375);
  const p = paint(panel, 0xffffff, 'keep');
  // back panel: plain white band with the pictogram is enough from behind — keep red body
  return mergeGeometries([body, roof, foot, p]);
}

// ------------------------------------------------------------------ layer
function loadVisited() {
  try { return new Set(JSON.parse(localStorage.getItem(STORE_KEY) || '[]')); } catch { return new Set(); }
}
function saveVisited(set) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify([...set])); } catch { /* private mode */ }
}

export default {
  name: 'docks',
  async load(ctx) {
    const data = await ctx.assets.loadJSON(DOCKS_FILE);
    const docks = data.docks;
    const visited = loadVisited();
    for (const d of docks) d.visited = visited.has(d.id);
    ctx.docks = docks;
    const sd = docks.find((d) => d.id === data.spawnId) || docks[0];
    if (sd) ctx.spawn = { x: sd.spawn?.x ?? sd.x, z: sd.spawn?.z ?? sd.z, heading: sd.spawn?.heading ?? sd.heading, label: sd.name, dockId: sd.id };

    const hf = ctx.heightfield;
    const ground = (x, z) => (hf ? hf.getHeight(x, z) : 0);
    const root = new THREE.Group();
    root.name = 'layer:docks';
    ctx.scene.add(root);

    // --- per-dock instance matrices (precomputed; repacked by distance)
    const m = new THREE.Matrix4(), rot = new THREE.Matrix4(), pitch = new THREE.Matrix4();
    const perDock = docks.map((dock) => {
      const L = dockLayout(dock);
      const empty = emptySlots(dock, dock.id === data.spawnId);
      const posts = [], bikes = [];
      rot.makeRotationY(-dock.heading);
      for (const p of L.posts()) {
        m.copy(rot).setPosition(p.x, ground(p.x, p.z) - 0.02, p.z);
        posts.push(m.clone());
        if (empty.has(p.i)) continue;
        const [fx, fz] = L.at(p.u, 0.38), [rx, rz] = L.at(p.u, 1.42);
        const hF = ground(fx, fz), hR = ground(rx, rz);
        pitch.makeRotationZ(Math.atan2(hR - hF, 1.04));
        // slight per-bike jitter so the row doesn't look stamped
        const j = ((p.i * 7 + dock.id.length) % 5 - 2) * 0.012;
        m.copy(rot).multiply(new THREE.Matrix4().makeRotationY(j)).multiply(pitch);
        // pitch pivots at the post: lift so the front tyre (0.38 m out) sits on the ground
        m.setPosition(p.x, hF - 0.38 * Math.sin(Math.atan2(hR - hF, 1.04)) - 0.01, p.z);
        bikes.push(m.clone());
      }
      const t = L.terminal();
      m.copy(rot).setPosition(t.x, ground(t.x, t.z) - 0.04, t.z);
      return { dock, L, posts, bikes, terminal: m.clone(), y: ground(dock.x, dock.z) };
    });

    const atlas = makeAtlas();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.55, metalness: 0.05 });
    const nPosts = perDock.reduce((s, d) => s + d.posts.length, 0);
    const nBikes = perDock.reduce((s, d) => s + d.bikes.length, 0);
    const mk = (geo, n, name) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.name = `docks:${name}`;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = !!ctx.quality?.shadows;
      im.receiveShadow = false;
      im.frustumCulled = false; // only nearby docks are packed in; bounds change every repack
      im.count = 0;
      root.add(im);
      return im;
    };
    const postMesh = mk(postGeometry(), nPosts, 'posts');
    const bikeMesh = mk(bikeGeometry(), nBikes, 'bikes');
    const bikeLoMesh = mk(bikeGeometry(true), nBikes, 'bikes-far');
    const termMesh = mk(terminalGeometry(), docks.length, 'terminals');

    // --- markers (billboards)
    const markerTex = makeMarkerTexture();
    const markerGeo = new THREE.PlaneGeometry(1, 1.25);
    markerGeo.translate(0, 0.625, 0); // pivot at the pin's tip
    const markerMat = new THREE.MeshBasicMaterial({ map: markerTex, transparent: true, alphaTest: 0.3, depthWrite: false, fog: false, toneMapped: false });
    const markers = new THREE.InstancedMesh(markerGeo, markerMat, docks.length);
    markers.name = 'docks:markers';
    markers.frustumCulled = false;
    markers.renderOrder = 5;
    const cVisited = new THREE.Color(0.42, 0.42, 0.42), cNew = new THREE.Color(1, 1, 1);
    docks.forEach((d, i) => markers.setColorAt(i, d.visited ? cVisited : cNew));
    root.add(markers);

    // --- interaction
    let current = null;
    const events = ctx.events;
    const checkin = (dock) => {
      if (!dock) return;
      const total = docks.length;
      if (dock.visited) {
        events.emit('toast', { text: `${dock.name} — already checked in (${visited.size}/${total})`, ms: 2200 });
        return;
      }
      dock.visited = true;
      visited.add(dock.id);
      saveVisited(visited);
      markers.setColorAt(docks.indexOf(dock), cVisited);
      markers.instanceColor.needsUpdate = true;
      events.emit('dock:checkin', { dock, visited: visited.size, total });
      events.emit('toast', { text: `Checked in: ${dock.name} · ${visited.size}/${total} docks`, ms: 3000 });
      events.emit('bell', { source: 'docks' });
    };
    const onKey = (e) => {
      if (e.code !== 'KeyE' || e.repeat) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) return;
      if (ctx.state !== 'ride' || !current) return;
      checkin(current);
    };
    window.addEventListener('keydown', onKey);

    // --- per-frame
    const camPos = new THREE.Vector3();
    const tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
    let repackT = 0;
    const repack = () => {
      let ip = 0, ib = 0, il = 0, it = 0;
      for (const d of perDock) {
        const dist = Math.hypot(d.dock.x - camPos.x, d.dock.z - camPos.z, d.y - camPos.y);
        if (dist > DRAW_DIST) continue;
        for (const mm of d.posts) postMesh.setMatrixAt(ip++, mm);
        if (dist < BIKE_NEAR) for (const mm of d.bikes) bikeMesh.setMatrixAt(ib++, mm);
        else for (const mm of d.bikes) bikeLoMesh.setMatrixAt(il++, mm);
        termMesh.setMatrixAt(it++, d.terminal);
      }
      postMesh.count = ip; bikeMesh.count = ib; bikeLoMesh.count = il; termMesh.count = it;
      for (const o of [postMesh, bikeMesh, bikeLoMesh, termMesh]) { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; }
      // aerial shadow box (texel ≥ 0.2 m): bikes/posts shadows are sub-texel, skip them in the shadow pass
      const sh = !!ctx.quality?.shadows && (ctx.state === 'ride' || ctx.state === 'paused');
      postMesh.castShadow = bikeMesh.castShadow = bikeLoMesh.castShadow = sh;
    };
    ctx.camera.getWorldPosition(camPos);
    repack();

    const update = (dt, c) => {
      const cam = c.camera;
      cam.getWorldPosition(camPos);
      repackT -= dt;
      if (repackT <= 0) { repackT = 0.25; repack(); }
      // markers face the camera, size grows with distance (clamped), hidden when you're right there
      perDock.forEach((d, i) => {
        const top = d.y + 3.4;
        const dist = Math.hypot(d.dock.x - camPos.x, top - camPos.y, d.dock.z - camPos.z);
        let s = Math.min(22, Math.max(1.1, dist * 0.022));
        if (dist < 14) s *= Math.max(0, (dist - 8) / 6);
        tmpP.set(d.dock.x, top, d.dock.z);
        tmpS.set(s, s, s);
        tmpM.compose(tmpP, cam.quaternion, tmpS);
        markers.setMatrixAt(i, tmpM);
      });
      markers.instanceMatrix.needsUpdate = true;

      // proximity
      const st = c.player?.state;
      let near = null;
      if (st && (c.state === 'ride')) {
        let bd = RANGE;
        for (const d of perDock) {
          const dd = d.L.distance(st.x, st.z);
          if (dd < bd && Math.abs((st.y ?? d.y) - d.y) < 4) { bd = dd; near = d.dock; }
        }
      }
      if (near !== current) {
        if (current) events.emit('dock:leave', { dock: current });
        current = near;
        if (current) {
          events.emit('dock:enter', { dock: current }); // the HUD shows the "E — check in" prompt
        }
      }
    };

    return {
      docks,
      get current() { return current; },
      checkin: (id) => checkin(docks.find((d) => d.id === id) || current),
      resetVisited() { visited.clear(); saveVisited(visited); docks.forEach((d, i) => { d.visited = false; markers.setColorAt(i, cNew); }); markers.instanceColor.needsUpdate = true; },
      stats: { docks: docks.length, posts: nPosts, bikes: nBikes },
      update,
      dispose() {
        window.removeEventListener('keydown', onKey);
        ctx.scene.remove(root);
        for (const o of [postMesh, bikeMesh, bikeLoMesh, termMesh, markers]) { o.geometry.dispose(); o.dispose?.(); }
        mat.dispose(); markerMat.dispose(); atlas.dispose(); markerTex.dispose();
      },
    };
  },
};

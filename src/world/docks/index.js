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
// repacked a few times per second); markers fade out with distance (gone beyond 250 m).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dockLayout, emptySlots, RANGE, BIKE_LENGTH } from './layout.js';
import { DOCKS_FILE } from './colliders.js';
import { castFirst, nearSunLine } from '../sky/casters.js';

// Station palette: anthracite powder-coat, deep (not toy) red accents, brushed aluminium.
const ANTH = 0x33363a, RED = 0x8a1f24, ALU = 0xa9adb1, DARK = 0x1c1e21, TYRE = 0x161617;
const FRAME = 0xd6d4cf, LED = 0x5cc79a;
// per-part [roughness, metalness]
const RM = { coat: [0.62, 0.25], alu: [0.38, 0.75], rubber: [0.92, 0], plastic: [0.55, 0], screen: [0.18, 0.1], paint: [0.48, 0.15] };
const DRAW_DIST = 650;
const BIKE_NEAR = 120; // m: full bikes nearer, low-poly bikes (≈ 1/4 of the triangles) up to DRAW_DIST
const STORE_KEY = 'camonte:docks:visited';
const MARKER_FADE = [150, 250]; // m: pins fully visible below, gone beyond
const LANDING_SHOW = 6;         // s before the flyover ends: pins fade in for the landing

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

/**
 * Atlas for the shared station material (256 × 512):
 *   (0..16, 0..16) px  pure white → vertex-coloured parts sample it (WHITE_UV)
 *   x 32..256, y 0..512 terminal front: deep-red head with pictogram, screen, map panel, card reader
 *   x 0..32, y 32..512  fine powder-coat grain (parts that want a little surface life sample this strip)
 */
function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 512);
  // powder-coat grain strip (neutral ~0.92 grey with fine noise)
  const img = g.createImageData(32, 480);
  let seed = 7;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = 228 + ((seed >>> 24) % 22);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 32);
  // --- terminal front (x 32..256 → u 0.125..1)
  const X = 32, W = 224;
  g.fillStyle = '#34373b'; g.fillRect(X, 0, W, 512);                   // anthracite face
  g.fillStyle = '#8a1f24'; g.fillRect(X, 0, W, 92);                    // deep-red head
  drawBike(g, X + W / 2, 40, 30, '#efece6', 7);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(X, 90, W, 2);
  // screen (glossy dark, simple generic UI: dock count, slots, button bar)
  g.fillStyle = '#0d0f12'; g.fillRect(X + 22, 112, W - 44, 120);
  g.fillStyle = '#16303a'; g.fillRect(X + 28, 118, W - 56, 108);
  g.fillStyle = '#e8f1f2'; g.fillRect(X + 40, 130, 70, 10); g.fillRect(X + 40, 148, 110, 5); g.fillRect(X + 40, 160, 90, 5);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 3 === 1 ? '#3c4b52' : '#5cc79a'; g.fillRect(X + 40 + i * 18, 180, 12, 22); }
  g.fillStyle = '#c94a4f'; g.fillRect(X + 40, 210, 50, 8);
  // map panel (lake, streets, "you are here")
  const my = 252;
  g.fillStyle = '#e9e5dc'; g.fillRect(X + 22, my, W - 44, 130);
  g.fillStyle = '#9cc3d3'; g.beginPath(); g.moveTo(X + 22, my + 95); g.quadraticCurveTo(X + 110, my + 80, X + W - 22, my + 102); g.lineTo(X + W - 22, my + 130); g.lineTo(X + 22, my + 130); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(X + 40, my + 10); g.lineTo(X + 90, my + 85); g.moveTo(X + 150, my + 5); g.lineTo(X + 120, my + 88); g.moveTo(X + 22, my + 50); g.lineTo(X + W - 22, my + 40); g.stroke();
  g.strokeStyle = '#c9c2b4'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(X + 60, my + 20); g.lineTo(X + 180, my + 70); g.moveTo(X + 30, my + 75); g.lineTo(X + 190, my + 20); g.stroke();
  g.fillStyle = '#8a1f24'; g.beginPath(); g.arc(X + 105, my + 70, 7, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8a1f24'; g.lineWidth = 2; g.strokeRect(X + 22, my, W - 44, 130);
  // card reader (contactless) + slot
  g.fillStyle = '#1b1d20'; g.fillRect(X + W / 2 - 38, 404, 76, 60);
  g.strokeStyle = '#9fa4a8'; g.lineWidth = 3;
  for (const r of [8, 15, 22]) { g.beginPath(); g.arc(X + W / 2 - 8, 434, r, -0.7, 0.7); g.stroke(); }
  g.fillStyle = '#5cc79a'; g.fillRect(X + W / 2 + 22, 412, 8, 8);
  g.fillStyle = '#0b0c0e'; g.fillRect(X + W / 2 - 30, 476, 60, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Paving plate under a station: light concrete slabs with a thin painted border and slot ticks. */
function makePlateTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8b84'; g.fillRect(0, 0, 512, 128);
  let seed = 3;
  for (let i = 0; i < 3000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = 140 + ((seed >>> 20) % 50);
    g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.25)`;
    g.fillRect((seed >>> 8) % 512, (seed >>> 3) % 128, 2, 2);
  }
  g.strokeStyle = 'rgba(70,66,60,0.55)'; g.lineWidth = 1.5;
  for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  g.beginPath(); g.moveTo(0, 64); g.lineTo(512, 64); g.stroke();
  g.strokeStyle = 'rgba(214,210,200,0.85)'; g.lineWidth = 3; g.strokeRect(2.5, 4, 507, 120);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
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

const GRAIN_U = 16 / 256; // u of the powder-coat grain strip (v spans 0 .. 480/512)
function paint(geo, color, uvMode = 'white', rm = RM.coat) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3), rmA = new Float32Array(n * 2);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
    rmA[2 * i] = rm[0]; rmA[2 * i + 1] = rm[1];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('rm', new THREE.BufferAttribute(rmA, 2));
  if (uvMode === 'white' || uvMode === 'grain') {
    const uv = new Float32Array(n * 2);
    const pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      if (uvMode === 'white') { uv[2 * i] = WHITE_UV; uv[2 * i + 1] = 1 - WHITE_UV; continue; }
      // grain: vertical position picks a row of the noise strip (subtle speckle on large coated faces)
      uv[2 * i] = GRAIN_U + (pos.getX(i) + pos.getZ(i)) * 0.02;
      uv[2 * i + 1] = 0.05 + ((pos.getY(i) * 0.35) % 0.85);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'rm'].includes(k)) g.deleteAttribute(k);
  return g;
}

const _up = new THREE.Vector3(0, 1, 0);
let lowPoly = false; // bikeGeometry(true): fewer segments, no small parts
function tube(a, b, r, color, seg = 6, rm = RM.coat) {
  if (lowPoly) seg = 3;
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, vb.clone().sub(va).normalize());
  g.applyQuaternion(q);
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2);
  return paint(g, color, 'white', rm);
}
function box(w, h, d, x, y, z, color, rm = RM.coat) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, color, 'white', rm);
}
/** Rounded (bevelled) box — catches highlights on its edges like a real folded/powder-coated part. */
function rbox(w, h, d, x, y, z, color, rm = RM.coat, r = 0.02, uvMode = 'grain') {
  const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  g.translate(x, y, z);
  return paint(g, color, uvMode, rm);
}
function wheel(x, y, z) {
  if (lowPoly) {
    const t = new THREE.TorusGeometry(0.31, 0.04, 3, 10);
    t.translate(x, y, z);
    return [paint(t, TYRE, 'white', RM.rubber)];
  }
  const tyre = new THREE.TorusGeometry(0.305, 0.038, 5, 20);
  tyre.translate(x, y, z);
  const rim = new THREE.TorusGeometry(0.265, 0.014, 3, 20);
  rim.translate(x, y, z);
  const disc = new THREE.CylinderGeometry(0.255, 0.255, 0.012, 16); // closed wheel covers, like fleet e-bikes
  disc.rotateX(Math.PI / 2); disc.translate(x, y, z);
  const hub = new THREE.CylinderGeometry(0.06, 0.06, 0.09, 10);
  hub.rotateX(Math.PI / 2); hub.translate(x, y, z);
  return [paint(tyre, TYRE, 'white', RM.rubber), paint(rim, ALU, 'white', RM.alu), paint(disc, 0x4a4d52, 'white', RM.plastic), paint(hub, DARK, 'white', RM.alu)];
}
function fender(x, y, a0, arc) {
  const g = new THREE.TorusGeometry(0.36, 0.03, 3, lowPoly ? 4 : 10, arc);
  g.rotateZ(a0);
  g.scale(1, 1, 1.9);
  g.translate(x, y, 0);
  return paint(g, ANTH, 'white', RM.paint);
}

/** Parked city bike: step-through frame, front basket. Local frame: +X from the post outwards, y up. */
function bikeGeometry(low = false) {
  lowPoly = low;
  try { return bikeParts(); } finally { lowPoly = false; }
}
function bikeParts() {
  // generic fleet e-bike: light-grey step-through frame, battery on the down tube, front hub motor,
  // anthracite mudguards, black front carrier with a deep-red name plate (no brand)
  const F = [0.38, 0.33, 0], R = [1.42, 0.33, 0];
  const HT = [0.56, 0.98, 0], HB = [0.52, 0.74, 0], BB = [0.98, 0.3, 0], ST = [1.12, 0.86, 0];
  const parts = [
    ...wheel(...F), ...wheel(...R),
    fender(F[0], F[1], Math.PI * 0.12, Math.PI * 0.7), fender(R[0], R[1], Math.PI * 0.15, Math.PI * 0.75),
    tube(HB, HT, 0.034, FRAME, 8, RM.paint), // head tube
    tube([HB[0] - 0.01, HB[1], 0.05], [F[0], F[1], 0.05], 0.017, FRAME, 6, RM.paint), // fork legs
    tube([HB[0] - 0.01, HB[1], -0.05], [F[0], F[1], -0.05], 0.017, FRAME, 6, RM.paint),
    tube(HB, [0.78, 0.36, 0], 0.045, FRAME, 8, RM.paint), tube([0.78, 0.36, 0], BB, 0.045, FRAME, 8, RM.paint), // oversize step-through
    tube(BB, ST, 0.032, FRAME, 8, RM.paint), // seat tube
    tube([BB[0], BB[1], 0.05], [R[0], R[1], 0.05], 0.016, FRAME, 6, RM.paint), tube([BB[0], BB[1], -0.05], [R[0], R[1], -0.05], 0.016, FRAME, 6, RM.paint),
    tube([ST[0] - 0.02, ST[1] - 0.06, 0.04], [R[0], R[1], 0.05], 0.014, FRAME, 6, RM.paint), tube([ST[0] - 0.02, ST[1] - 0.06, -0.04], [R[0], R[1], -0.05], 0.014, FRAME, 6, RM.paint),
    tube(ST, [1.15, 1.0, 0], 0.016, ALU, 6, RM.alu), // seat post
    rbox(0.27, 0.07, 0.16, 1.17, 1.03, 0, DARK, RM.rubber, 0.03, 'white'), // saddle
    tube(HT, [0.6, 1.12, 0], 0.018, DARK, 6, RM.alu), // stem
    tube([0.66, 1.12, -0.3], [0.62, 1.12, 0.3], 0.014, DARK, 6, RM.alu), // bar
    ...(lowPoly ? [] : [
      box(0.07, 0.045, 0.11, 0.66, 1.12, 0.28, DARK, RM.rubber), box(0.07, 0.045, 0.11, 0.66, 1.12, -0.28, DARK, RM.rubber), // grips
      rbox(0.26, 0.1, 0.03, 0.98, 0.32, 0.1, ANTH, RM.plastic, 0.01, 'white'), // chain cover
      rbox(0.08, 0.05, 0.06, 0.6, 1.16, 0, DARK, RM.screen, 0.01, 'white'), // little display
      tube([F[0] - 0.02, F[1] + 0.06, 0], [0.33, 0.78, 0], 0.012, DARK, 4, RM.alu), // carrier stay
      box(0.02, 0.06, 0.07, 0.02, 0.92, 0, 0xf1e6b8, RM.screen), // headlight
    ]),
    // battery pack along the down tube
    rbox(0.32, 0.09, 0.1, 0.74, 0.47, 0, 0x2a2c30, RM.plastic, 0.025, 'white'),
    tube([1.0, 0.76, 0], [1.45, 0.7, 0], 0.013, DARK, 5, RM.alu), // rear rack rail
    box(0.4, 0.025, 0.2, 1.38, 0.71, 0, DARK, RM.coat), // rack plate
    // front carrier: black tray + deep-red plate (fleet number area)
    rbox(0.36, 0.05, 0.38, 0.3, 0.86, 0, DARK, RM.plastic, 0.015, 'white'),
    rbox(0.03, 0.17, 0.36, 0.12, 0.96, 0, RED, RM.paint, 0.01, 'white'),
    box(0.02, 0.1, 0.16, 1.6, 0.68, 0, 0xe9e6df, RM.plastic), // rear plate
    box(0.03, 0.03, 0.08, 1.6, 0.6, 0, 0x9a2027, RM.screen), // rear light
  ];
  return mergeGeometries(parts);
}

/** Docking post: slim anthracite column on a base plate, aluminium lock head facing the bike, LED, wheel guide. */
function postGeometry() {
  return mergeGeometries([
    box(0.3, 0.04, 0.24, 0.05, 0.02, 0, ALU, RM.alu),                         // anchor plate
    rbox(0.11, 0.86, 0.1, 0, 0.47, 0, ANTH, RM.coat, 0.025),                  // column
    rbox(0.15, 0.2, 0.13, 0.03, 0.93, 0, ANTH, RM.coat, 0.035),               // head
    box(0.1, 0.12, 0.1, 0.12, 0.9, 0, ALU, RM.alu),                           // lock housing
    box(0.04, 0.05, 0.06, 0.18, 0.88, 0, DARK, RM.alu),                       // lock jaw
    box(0.012, 0.06, 0.06, 0.106, 0.98, 0, RED, RM.paint),                    // deep-red tag
    box(0.02, 0.012, 0.05, 0.1, 1.035, 0, LED, RM.screen),                    // status LED
    tube([0.06, 0.06, 0.07], [0.32, 0.06, 0.07], 0.012, ALU, 4, RM.alu),      // wheel guide rails
    tube([0.06, 0.06, -0.07], [0.32, 0.06, -0.07], 0.012, ALU, 4, RM.alu),
    tube([0.32, 0.06, 0.07], [0.32, 0.22, 0.07], 0.012, ALU, 4, RM.alu),
    tube([0.32, 0.06, -0.07], [0.32, 0.22, -0.07], 0.012, ALU, 4, RM.alu),
  ]);
}

/** Terminal: slim anthracite column, textured front (+X, facing the bikes' side), deep-red head, little canopy. */
function terminalGeometry() {
  const W = 0.38, D = 0.2, H = 1.85;
  const body = rbox(D, H, W, 0, H / 2 + 0.06, 0, ANTH, RM.coat, 0.04);
  const cap = rbox(D + 0.08, 0.05, W + 0.06, 0.02, H + 0.085, 0, ANTH, RM.coat, 0.02);
  const foot = rbox(D + 0.14, 0.06, W + 0.12, 0, 0.03, 0, ALU, RM.alu, 0.02, 'white');
  const side = rbox(0.012, H - 0.3, 0.02, 0, H / 2 + 0.1, W / 2 + 0.004, RED, RM.paint, 0.005, 'white');
  const side2 = rbox(0.012, H - 0.3, 0.02, 0, H / 2 + 0.1, -W / 2 - 0.004, RED, RM.paint, 0.005, 'white');
  const panel = new THREE.PlaneGeometry(W - 0.06, H - 0.16);
  panel.rotateY(Math.PI / 2);
  panel.translate(D / 2 + 0.004, (H - 0.16) / 2 + 0.12, 0);
  // atlas: u 0.125..1 (terminal face), v 0..1
  const uv = panel.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 0.125 + uv.getX(i) * 0.875);
  const p = paint(panel, 0xffffff, 'keep', RM.screen);
  return mergeGeometries([body, cap, foot, side, side2, p]);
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
    // one material for posts, bikes and terminals: per-vertex roughness/metalness ('rm' attribute)
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.6, metalness: 0.2 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', 'attribute vec2 rm;\nvarying vec2 vRM;\n#include <common>')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', 'varying vec2 vRM;\n#include <common>')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
    };
    mat.customProgramCacheKey = () => 'docks-rm';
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
      castFirst(ctx, im);
      root.add(im);
      return im;
    };
    const postMesh = mk(postGeometry(), nPosts, 'posts');
    const bikeMesh = mk(bikeGeometry(), nBikes, 'bikes');
    const bikeLoMesh = mk(bikeGeometry(true), nBikes, 'bikes-far');
    const termMesh = mk(terminalGeometry(), docks.length, 'terminals');

    // --- paving plates: one draped mesh for all stations (1 draw call)
    const plateTex = makePlateTexture();
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const plate = (() => {
      const pos = [], uv = [], idx = [];
      for (const { L } of perDock) {
        const u0 = L.terminalU - 0.7, u1 = L.half + 0.7, n0 = -0.6, n1 = BIKE_LENGTH + 0.35;
        const nu = Math.max(2, Math.ceil((u1 - u0) / 0.5)), nn = Math.max(2, Math.ceil((n1 - n0) / 0.5));
        const base = pos.length / 3;
        for (let j = 0; j <= nn; j++) for (let i = 0; i <= nu; i++) {
          const u = u0 + ((u1 - u0) * i) / nu, n = n0 + ((n1 - n0) * j) / nn;
          const [x, z] = L.at(u, n);
          pos.push(x, ground(x, z) + 0.025, z);
          uv.push(i / nu, j / nn);
        }
        for (let j = 0; j < nn; j++) for (let i = 0; i < nu; i++) {
          const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      // winding check: normals must face up
      if (g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
      const mesh = new THREE.Mesh(g, plateMat);
      mesh.name = 'docks:plates';
      mesh.receiveShadow = !!ctx.quality?.shadows;
      mesh.renderOrder = 1;
      root.add(mesh);
      return mesh;
    })();

    // --- markers (billboards)
    const markerTex = makeMarkerTexture();
    const markerGeo = new THREE.PlaneGeometry(1, 1.25);
    markerGeo.translate(0, 0.625, 0); // pivot at the pin's tip
    // per-instance fade (distance / flyover): aFade multiplies the pin's alpha
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(docks.length), 1);
    fade.setUsage(THREE.DynamicDrawUsage);
    markerGeo.setAttribute('aFade', fade);
    const markerMat = new THREE.MeshBasicMaterial({ map: markerTex, transparent: true, alphaTest: 0.02, depthWrite: false, fog: false, toneMapped: false });
    markerMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', 'attribute float aFade;\nvarying float vFade;\n#include <common>')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', 'varying float vFade;\n#include <common>')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a *= vFade;\n#include <alphatest_fragment>');
    };
    const markers = new THREE.InstancedMesh(markerGeo, markerMat, docks.length);
    const hideAll = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nohud');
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
      const all = [postMesh, bikeMesh, bikeLoMesh, termMesh], first = ctx.sunDir ?? ctx.layers?.sky?.sunDir, near = first ? nearSunLine(first, camPos, 8, 25) : () => true;
      for (const pass of [0, 1]) { for (const d of perDock) {   // those that may reach the finest shadow map come first (sky/casters.js)
        const dist = Math.hypot(d.dock.x - camPos.x, d.dock.z - camPos.z, d.y - camPos.y);
        if (dist > DRAW_DIST || near(d.dock.x, d.y, d.dock.z) !== (pass === 0)) continue;
        for (const mm of d.posts) postMesh.setMatrixAt(ip++, mm);
        if (dist < BIKE_NEAR) for (const mm of d.bikes) bikeMesh.setMatrixAt(ib++, mm);
        else for (const mm of d.bikes) bikeLoMesh.setMatrixAt(il++, mm);
        termMesh.setMatrixAt(it++, d.terminal);
      }
      [ip, ib, il, it].forEach((n, k) => { all[k].userData[pass ? 'all' : 'first'] = n; });
      }
      postMesh.count = ip; bikeMesh.count = ib; bikeLoMesh.count = il; termMesh.count = it;
      for (const o of all) { o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; }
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
      // markers face the camera, size grows a little with distance; they fade out between
      // MARKER_FADE[0] and MARKER_FADE[1] m (no red squares over the city from the lake), are hidden
      // during the flyover until its last LANDING_SHOW s, with ?nohud, and when you're right there.
      let global = 1;
      if (hideAll) global = 0;
      else if (c.state === 'flyover' || c.state === 'loading') {
        const f = c.flyover;
        global = f && Number.isFinite(f.duration) ? Math.max(0, Math.min(1, (f.time - (f.duration - LANDING_SHOW)) / 2)) : 0;
      }
      perDock.forEach((d, i) => {
        const top = d.y + 3.4;
        const dist = Math.hypot(d.dock.x - camPos.x, top - camPos.y, d.dock.z - camPos.z);
        let s = Math.min(6, Math.max(1.3, dist * 0.035)); // ≈ 20 px tall from 40 m to the fade-out
        if (dist < 14) s *= Math.max(0, (dist - 8) / 6);
        const a = global * Math.max(0, Math.min(1, (MARKER_FADE[1] - dist) / (MARKER_FADE[1] - MARKER_FADE[0])));
        fade.setX(i, a);
        if (a <= 0) s = 0;
        tmpP.set(d.dock.x, top, d.dock.z);
        tmpS.set(s, s, s);
        tmpM.compose(tmpP, cam.quaternion, tmpS);
        markers.setMatrixAt(i, tmpM);
      });
      markers.instanceMatrix.needsUpdate = true;
      fade.needsUpdate = true;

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
        plate.geometry.dispose(); plateMat.dispose(); plateTex.dispose();
      },
    };
  },
};

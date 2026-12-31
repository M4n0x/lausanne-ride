// Everything with lettering: street-name plates, tl stop flags and road signs. Drawn by us on one canvas
// atlas (system fonts, no logo files) and shown as merged quads: one draw call.
// Reference: Lausanne plates are blue enamel, white condensed serif capitals, white rim (reports/props/ref).
import * as THREE from 'three';
import { PARK } from './parks.js';
import { shelterFloor, shelterSigns } from './shelter-plan.js';
import { boardsOf, drawBack, drawPanel, hang, panelSize, panelsOf, PX } from './panels.js';

const W = 2048, H = 4096;
// cell sizes in the atlas; the drawing functions work at DRAW size and are scaled down
const DRAW = { plate: [192, 88], flag: [96, 512], sign: [256, 256], strip: [96, 768], band: [504, 74], times: [192, 296], banner: [96, 512], board: [192, 192], wide: [192, 80], tall: [192, 260] };
const PLATE = [168, 77], FLAG = [64, 340], SIGN = 186, PANEL = 210;      // PANEL: pixels to the metre of what hangs on posts
const STRIP = [36, 288], BAND = [233, 34], TIMES = [96, 148], BANNER = [32, 170], BOARD = { board: [96, 96], wide: [96, 40], tall: [128, 172] };
export const SIGN_KINDS = 10; // one-way, no entry, pedestrian, zone 30, parking, give way, priority, stop, meeting zone, roundabout (with give way over it)

const BLUE = '#1b4fb4', RED = '#c8101a', WHITE = '#f4f4f0';
const SANS = "bold %px 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "bold %px Rockwell, 'Roboto Slab', 'Zilla Slab', Georgia, serif";

/** Text centred at (x, y), squeezed to fit maxW. */
function text(g, str, x, y, size, maxW, colour, font = SANS) {
  g.font = font.replace('%', size);
  g.fillStyle = colour;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(str, x, y, maxW);
}

/** Split a street name over at most two balanced lines. */
export function wrap(name) {
  const words = name.split(' ');
  if (words.length < 2 || name.length <= 11) return [name];
  let best = 1, score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const s = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length);
    if (s < score) { score = s; best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function drawPlate(g, name) {
  const [w, h] = DRAW.plate;
  g.fillStyle = WHITE; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 9); g.fill();
  g.fillStyle = '#1747ad'; g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 6); g.fill();
  const lines = wrap(name.toLocaleUpperCase('fr-CH'));
  lines.forEach((l, i) => text(g, l, w / 2, h / 2 + (lines.length === 1 ? 0 : i ? 18 : -18), 31, w - 24, WHITE, SERIF));
}

/** tl totem face: name running bottom to top, bus pictogram and line numbers below, a red accent. */
function drawFlag(g, name, lines) {
  const [w, h] = DRAW.flag;
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h);
  g.fillStyle = RED; g.fillRect(0, 318, 7, 44);
  g.save();
  g.translate(w / 2 + 2, 166);
  g.rotate(-Math.PI / 2);
  text(g, name, 0, 0, 46, 296, '#1d2b6b');
  g.restore();
  // bus pictogram
  g.fillStyle = '#23262c'; g.beginPath(); g.roundRect(30, 340, 36, 34, 6); g.fill();
  g.fillStyle = WHITE; g.fillRect(34, 346, 28, 14);
  g.fillStyle = '#23262c'; g.fillRect(34, 372, 7, 7); g.fillRect(55, 372, 7, 7);
  (lines ? lines.split(' ') : []).slice(0, 4).forEach((n, i) => {
    if (n.startsWith('N')) { g.fillStyle = '#f5d000'; g.fillRect(20, 386 + i * 31, 56, 28); }
    text(g, n, w / 2, 401 + i * 31, 30, 80, '#16181d');
  });
}

const LABEL = "500 %px 'Helvetica Neue', Helvetica, Arial, sans-serif";
/** The name that stands on a shelter: black, its first letter underlined in red; text runs from (x, y) on, y the middle of the letters. */
function label(g, str, x, y, size, maxW) {
  g.font = LABEL.replace('%', size); g.fillStyle = '#16181d'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(str, x, y, maxW);
}
function hand(g, x, y, s) { // somebody presses for a ticket on a phone
  g.strokeStyle = '#16181d'; g.lineWidth = s * 0.09; g.strokeRect(x, y, s * 0.72, s * 0.62);
  g.fillStyle = '#16181d'; g.beginPath(); g.ellipse(x + s * 0.62, y + s * 0.6, s * 0.2, s * 0.26, -0.5, 0, 7); g.fill(); g.fillRect(x + s * 0.4, y + s * 0.2, s * 0.09, s * 0.34);
}
const numbers = (lines, n) => (lines ? lines.split(' ') : []).slice(0, n);
/** On the back glass of a shelter: its name, the lines at the end. */
function drawBand(g, spec) {
  const [w, h] = DRAW.band, [name, lines] = spec.split('|'), nums = numbers(lines, 4).join('  ');
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h);
  g.font = LABEL.replace('%', 34); const m = nums ? Math.min(150, g.measureText(nums).width) : 0;
  label(g, name, 14, h / 2 - 3, 42, w - m - 78); g.fillStyle = RED; g.fillRect(6, h - 17, 30, 13);
  if (nums) { hand(g, w - m - 52, h / 2 - 16, 34); label(g, nums, w - m - 10, h / 2, 34, m); }
}
/** Upright at the front of its end wall: the name from below upwards, the lines at its foot. */
function drawStrip(g, spec) {
  const [w, h] = DRAW.strip, [name, lines] = spec.split('|'), nums = numbers(lines, 4);
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h);
  g.save(); g.translate(w / 2 + 2, 400); g.rotate(-Math.PI / 2); label(g, name, 0, 0, 62, 384); g.restore();
  g.fillStyle = RED; g.fillRect(w / 2 - 8, 406, w / 2 + 2, 17);
  const y = h - 34 - nums.length * 46; hand(g, w / 2 - 14, y - 62, 38);
  nums.forEach((n, i) => { if (n.startsWith('N')) { g.fillStyle = '#f5d000'; g.fillRect(14, y + i * 46 - 22, w - 28, 44); } text(g, n, w / 2 + 4, y + i * 46, 46, w - 16, '#16181d', LABEL); });
}

/** Timetable poster: hours with minutes (made up, not tl's real times), one for each number of lines. */
const timesCell = (s) => `times:${numbers(s.lines, 5).length}`;
function drawTimes(g, count) {
  const [w, h] = DRAW.times;
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1d2b6b'; g.fillRect(0, 0, w, 40);
  text(g, 'Horaire', w / 2, 21, 24, w - 16, WHITE);
  for (let i = 0; i < 16; i++) {
    const y = 56 + i * 15;
    if (i % 2 === 0) { g.fillStyle = '#e3e6ea'; g.fillRect(6, y - 7, w - 12, 15); }
    text(g, String(5 + i).padStart(2, '0'), 22, y, 12, 24, '#16181d');
    const m = (i * 7 + count * 3) % 10;
    text(g, [m, m + 12, m + 24, m + 36, m + 48].map((v) => String(v).padStart(2, '0')).join('  '), 114, y, 11, 140, '#3a3d44');
  }
}

/** Lettering on the quay banners. */
function drawBanner(g, spec) { // white lettering for wine cloth, navy for white cloth
  const [label, dark] = spec.split(':');
  const [w, h] = DRAW.banner;
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(-Math.PI / 2);
  text(g, label, 0, 0, 62, h - 30, dark || label === 'LAUSANNE' ? '#1d2b6b' : WHITE);
  g.restore();
}

/** Boards of the small things: TAXI, WC, Mobility (plain letters, no logo), P|name of the car park|highest car. */
const boardCell = (t) => (t === 'TAXI' ? `wide:${t}` : t.startsWith('P|') ? `tall:${t}` : `board:${t}`);
function drawBoard(g, [w, h], t) {
  const [head, name, top] = t.split('|');
  g.fillStyle = { TAXI: '#f3c21a', Mobility: '#c4161c' }[head] ?? BLUE; g.fillRect(0, 0, w, h);
  if (head !== 'P') { text(g, head, w / 2, h / 2 + 3, { TAXI: 66, WC: 104 }[head] ?? 42, w - 20, head === 'TAXI' ? '#16181d' : WHITE); return; }
  text(g, 'P', w / 2, 74, 138, w, WHITE); text(g, name, w / 2, 172, 36, w - 14, WHITE);
  if (!top) return;
  g.fillStyle = RED; g.beginPath(); g.arc(w / 2, 224, 32, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(w / 2, 224, 25, 0, 7); g.fill();
  text(g, `${top} m`, w / 2, 225, 17, 46, '#16181d');
}

function disc(g, r, colour) { g.fillStyle = colour; g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.fill(); }
function poly(g, pts, colour) { g.fillStyle = colour; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function walker(g, x, y, s, colour) {
  g.fillStyle = g.strokeStyle = colour;
  g.beginPath(); g.arc(x, y - 30 * s, 8 * s, 0, 7); g.fill();
  g.lineWidth = 8 * s; g.lineCap = 'round';
  for (const [a, b, c, d] of [[0, -20, -3, 6], [-3, 6, -14, 30], [-3, 6, 12, 28], [-1, -14, 15, -2], [-1, -14, -14, -1]]) {
    g.beginPath(); g.moveTo(x + a * s, y + b * s); g.lineTo(x + c * s, y + d * s); g.stroke();
  }
}

/** Swiss road signs, each on a transparent 256 px cell. */
function drawSign(g, kind) {
  const zone = (inner) => {
    g.fillStyle = WHITE; g.fillRect(28, 4, 200, 248);
    g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(34, 10, 188, 236);
    text(g, 'ZONE', 128, 40, 40, 170, '#111');
    inner();
  };
  if (kind === 0) { // one way: blue square, white arrow
    g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232);
    poly(g, [[128, 34], [186, 108], [148, 108], [148, 224], [108, 224], [108, 108], [70, 108]], WHITE);
  } else if (kind === 1) {
    disc(g, 124, WHITE); disc(g, 118, RED); g.fillStyle = WHITE; g.fillRect(50, 108, 156, 40);
  } else if (kind === 2) zone(() => { g.fillStyle = BLUE; g.beginPath(); g.arc(128, 152, 82, 0, 7); g.fill(); walker(g, 108, 160, 1.45, WHITE); walker(g, 160, 170, 1.05, WHITE); });
  else if (kind === 3) zone(() => { g.fillStyle = RED; g.beginPath(); g.arc(128, 152, 82, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(128, 152, 64, 0, 7); g.fill(); text(g, '30', 128, 156, 76, 110, '#111'); });
  else if (kind === 4) { g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232); text(g, 'P', 128, 136, 190, 200, WHITE); }
  else if (kind === 5) { poly(g, [[4, 24], [252, 24], [128, 244]], RED); poly(g, [[46, 49], [210, 49], [128, 194]], WHITE); }
  else if (kind === 6) { poly(g, [[128, 4], [252, 128], [128, 252], [4, 128]], WHITE); poly(g, [[128, 20], [236, 128], [128, 236], [20, 128]], '#222'); poly(g, [[128, 30], [226, 128], [128, 226], [30, 128]], '#f3c316'); }
  else if (kind === 7) {
    const oct = (r) => Array.from({ length: 8 }, (_, i) => [128 + r * Math.cos((i + 0.5) * Math.PI / 4), 128 + r * Math.sin((i + 0.5) * Math.PI / 4)]);
    poly(g, oct(132), WHITE); poly(g, oct(124), RED); text(g, 'STOP', 128, 132, 78, 200, WHITE);
  } else if (kind === 9) {      // three white arrows round a ring, against the clock
    disc(g, 124, WHITE); disc(g, 117, BLUE);
    const at = (r, a) => [128 + r * Math.cos(a), 128 - r * Math.sin(a)];
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + (k * 2 * Math.PI) / 3 - 0.75, bend = Array.from({ length: 9 }, (_, i) => a + (i / 8) * 1.05);
      poly(g, [...bend.map((w) => at(84, w)), ...bend.reverse().map((w) => at(58, w))], WHITE);
      poly(g, [at(105, a + 1.02), at(71, a + 1.62), at(37, a + 1.02)], WHITE);
    }
  } else {
    g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232);
    walker(g, 80, 120, 1.7, WHITE); walker(g, 140, 150, 1.1, WHITE);
    g.fillStyle = WHITE; g.fillRect(150, 70, 70, 80); g.fillStyle = BLUE; g.fillRect(162, 82, 46, 30);
    text(g, '20', 128, 212, 52, 110, WHITE);
  }
}

/** The boards that hang on posts and in gates, by their place on both sides. */
const posts = (data) => (data.park || []).filter((p) => p.text && PARK[p.kind].hangs);
/** Where each thing sits in the atlas: {x, y, w, h} in pixels. Side by side on shelves, the high ones first (w20x: a row of its own for each kind left no room). */
export function layout(data) {
  const plateNames = [...new Set(data.plates.map((p) => p.name))];
  const flags = [...new Set(data.stops.map((s) => `${s.name}|${s.lines}`))];
  const cells = new Map(), all = [];
  const grid = (keys, [w, h]) => { for (const k of keys) all.push([k, w, h]); };
  grid(Array.from({ length: SIGN_KINDS }, (_, k) => `sign:${k}`), [SIGN, SIGN]); grid(Array.from({ length: SIGN_KINDS }, (_, k) => `signback:${k}`), [SIGN / 2, SIGN / 2]);
  grid(flags.map((f) => `flag:${f}`), FLAG);
  const at = data.shelters.filter((s) => s.name), of = (what) => at.filter((s) => shelterSigns(s).some((q) => q.what === what));
  grid([...new Set(of('strip').map((s) => `strip:${s.name}|${s.lines}`))], STRIP); grid([...new Set(of('band').map((s) => `band:${s.name}|${s.lines}`))], BAND);
  grid([...new Set(of('times').map(timesCell))], TIMES);
  grid(['banner:LAUSANNE', 'banner:OUCHY', 'banner:OUCHY:dark'], BANNER);
  const boards = [...new Set((data.park || []).filter((p) => p.text && !PARK[p.kind].hangs).map((p) => boardCell(p.text)))];
  for (const k of ['tall', 'board', 'wide']) grid(boards.filter((b) => b.startsWith(`${k}:`)), BOARD[k]);
  for (const c of new Set(posts(data).flatMap((p) => [...boardsOf(p.text), ...(PARK[p.kind].mark ? [PARK[p.kind].mark[0]] : [])]))) {
    const size = (px) => panelSize(c).map((v) => Math.round(v * px));
    grid([`panel:${c}`], size(PANEL)); grid([`back:${c}`], size(PANEL / 2));
  }
  grid(plateNames.map((n) => `plate:${n}`), PLATE);
  let x = 0, y = 0, shelf = 0;
  for (const [k, w, h] of all.sort((a, b) => b[2] - a[2])) {
    if (x + w > W) { y += shelf; x = shelf = 0; }
    shelf ||= h; cells.set(k, { x, y, w, h }); x += w;
  }
  return { cells, height: y + shelf, plateNames, flags };
}

export function createText(data, ground) {
  const { cells } = layout(data);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  for (const [key, c] of cells) {
    g.save();
    g.translate(c.x, c.y);
    const [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (DRAW[kind]) g.scale(c.w / DRAW[kind][0], c.h / DRAW[kind][1]);
    if (kind === 'sign') drawSign(g, +rest);
    else if (kind === 'signback') { g.scale(c.w / 256, c.h / 256); drawBack(g, 256, 256, (q) => drawSign(q, +rest)); }
    else if (kind === 'panel' || kind === 'back') { const [w, h] = panelSize(rest); g.scale(c.w / (w * PX), c.w / (w * PX)); if (kind === 'panel') drawPanel(g, rest); else drawBack(g, w * PX, h * PX, (q) => drawPanel(q, rest)); }
    else if (kind === 'flag') drawFlag(g, ...rest.split('|'));
    else if (kind === 'plate') drawPlate(g, rest);
    else if (kind === 'band') drawBand(g, rest);
    else if (kind === 'strip') drawStrip(g, rest);
    else if (kind === 'times') drawTimes(g, +rest);
    else if (kind === 'banner') drawBanner(g, rest);
    else drawBoard(g, DRAW[kind], rest);
    g.restore();
  }

  const pos = [], nor = [], uv = [];
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** quad of size w×h at local (lx, y, lz) facing local yaw (0 = -z) of an item at heading; it.y: its floor, else the ground there. */
  const quad = (it, key, w, h, lx, y, lz, yaw = 0, mirrorShape = false) => {
    const c = cells.get(key), a = -it.heading, gy = it.y ?? ground(it.x, it.z) - 0.03;
    const centre = new THREE.Vector3(lx, y, lz).applyAxisAngle(up, a).add(v.set(it.x, gy, it.z));
    const right = new THREE.Vector3(-1, 0, 0).applyAxisAngle(up, a + yaw), n = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, a + yaw);
    let u0 = c.x / W, u1 = (c.x + c.w) / W;
    if (mirrorShape) [u0, u1] = [u1, u0];
    const v0 = 1 - (c.y + c.h) / H, v1 = 1 - c.y / H;
    const corner = (sx, sy) => centre.clone().addScaledVector(right, (sx * w) / 2).addScaledVector(up, (sy * h) / 2);
    const P = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const T = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i].toArray()); nor.push(...n.toArray()); uv.push(...T[i]); }
  };
  for (const p of data.plates) quad(p, `plate:${p.name}`, 0.62, 0.28, 0, 2.75, -0.02);
  for (const s of data.stops) {
    const key = `flag:${s.name}|${s.lines}`;
    // the totem stands across the pavement so it reads for people walking along the street
    quad(s, key, 0.31, 1.65, -0.046, 1.82, 0, Math.PI / 2);
    quad(s, key, 0.31, 1.65, 0.046, 1.82, 0, -Math.PI / 2);
  }
  for (const s of data.shelters) {
    if (!s.name) continue;
    const it = { x: s.x, z: s.z, heading: s.heading, y: shelterFloor(s, ground) };
    for (const { what, w, h, u, y, v, yaw } of shelterSigns(s)) quad(it, what === 'times' ? timesCell(s) : `${what}:${s.name}|${s.lines}`, w, h, u, y, v, yaw);
  }
  for (const p of posts(data)) {      // each side its boards from the top down, each with its bare back
    const [top, z] = PARK[p.kind].hangs;
    panelsOf(p.text).forEach((codes, side) => {
      const f = side ? -1 : 1, yaw = side ? Math.PI : 0;
      for (const [c, w, h, y] of hang(codes, top * p.sy)) { quad(p, `panel:${c}`, w, h, 0, y, -f * z, yaw); quad(p, `back:${c}`, w, h, 0, y, -f * (z - 0.012), yaw + Math.PI); }
    });
    const mark = PARK[p.kind].mark; if (mark) quad(p, `panel:${mark[0]}`, ...panelSize(mark[0]), 0, mark[1] * p.sy, -mark[2]);
  }
  for (const p of (data.park || []).filter((q) => q.text && !PARK[q.kind].hangs)) {
    const [w, h, y, z, both] = PARK[p.kind].t;
    quad(p, boardCell(p.text), w, h, 0, y, z);
    if (both) quad(p, boardCell(p.text), w, h, 0, y, -z, Math.PI);
  }
  data.flags.forEach((f, i) => {
    const key = f.red ? 'banner:OUCHY' : i % 2 ? 'banner:OUCHY:dark' : 'banner:LAUSANNE';
    for (const [lz, yaw] of [[-0.1, 0], [0.1, Math.PI]]) quad(f, key, 0.6, 3.2, 0.44, 6.3, lz, yaw);
  });
  for (const s of data.roadsigns) {
    if (s.kind === 9) {          // two on one pole
      for (const [k, size, y] of [[5, 0.64, 2.66], [9, 0.6, 2.03]]) { quad(s, `sign:${k}`, size, size, 0, y, -0.045); quad(s, `signback:${k}`, size, size, 0, y, -0.03, Math.PI); }
      continue;
    }
    const size = s.kind === 2 || s.kind === 3 ? 0.8 : 0.64;
    quad(s, `sign:${s.kind}`, size, size, 0, 2.42, -0.045); quad(s, `signback:${s.kind}`, size, size, 0, 2.42, -0.03, Math.PI);      // (w20x: its back has its outline; it was a small grey square)
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.35, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'props:text';
  return { mesh, dispose() { geo.dispose(); map.dispose(); material.dispose(); } };
}

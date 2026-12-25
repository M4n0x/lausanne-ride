// The Olympic countdown clock on the Place de la Navigation in Ouchy (report 65): what is written on its blocks of limestone, and its red
// digits, which count for real: days, hours, minutes and seconds to the next Summer Games (side of the town) and Winter Games (side of the lake).
// The blocks and the steps are a park model (park-models.js countdownClock). Two draw calls near by, none from afar. The figures are drawn by us.
// Sources: photo of the opening in 2013 (Europa Star), street photos of 2023 (Panoramax), laser scan of 2025 for the steps.
import * as THREE from 'three';

/** The stack in the model's own metres (+x: end towards the west, +z: side of the town). Every block is L long, ROW high, 2 * HALF deep. */
export const CLOCK = { base: 0.44, L: 1.3, ROW: 0.7, HALF: 0.35, odd: [-1.6, -0.3], even: [-1.0, 0.3] };
const { base, L, ROW, HALF, odd, even } = CLOCK;
/** Blocks: [left end, foot, height]; the tall one with the clock is the seventh, the one with the rings the eighth. */
export const BLOCKS = [[odd, 0], [even, 1], [odd, 2], [even, 3]].flatMap(([xs, r]) => xs.map((x, i) => [x, base + r * ROW, r === 3 && !i ? 2 * ROW : ROW]));

/** Opening ceremonies, UTC. LA 2028: 14 July, 5 pm there. Alps 2030: 1 February, the hour is not known yet (8 pm assumed, as in 2026). */
export const GAMES = {
  summer: [{ name: ['LA', '28'], at: Date.UTC(2028, 6, 15, 0) }, { name: ['BRISBANE', '2032'], at: Date.UTC(2032, 6, 23, 10) }],
  winter: [{ name: ['ALPES', 'FRANÇAISES', '2030'], at: Date.UTC(2030, 1, 1, 19) }, { name: ['UTAH', '2034'], at: Date.UTC(2034, 1, 11, 1) }],
};
export const nextGames = (list, now) => list.find((g) => g.at > now) ?? list.at(-1);
/** [days, hours, minutes, seconds] left, never below nought. */
export function timeLeft(at, now) { const s = Math.max(0, Math.floor((at - now) / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]; }

// ---- digits: seven bars of two rows of dots each, 8 x 14 dots
const BARS = [[1, 0, 6, 2], [6, 1, 2, 6], [6, 7, 2, 6], [1, 12, 6, 2], [0, 7, 2, 6], [0, 1, 2, 6], [1, 6, 6, 2]];
const LIT = [0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110, 0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111];
/** The bars (bits, top first, clockwise, the middle one last) of a number in so many places; places in front of it stay dark. */
export function bars(value, places) { const s = String(Math.min(value, 10 ** places - 1)); return [...s.padStart(places)].map((c) => (c === ' ' ? 0 : LIT[+c])); }

// ---- the clock's side of the tall block, in shares of its width and height (from the photo of 2013): plate, windows of the digits
const PLATE = [0.055, 0.05, 0.87, 0.335], DAYS = [0.47, 0.43, 0.42, 0.165];
const WINDOWS = [DAYS, [0.1, 0.64, 0.225, 0.15], [0.385, 0.64, 0.225, 0.15], [0.67, 0.64, 0.225, 0.15]], PLACES = [4, 2, 2, 2];
const DOT = 4, PAD = 10, CELL = 42, LED = [512, 128];
const windowPx = (row, i) => [[0, 192, 292, 392][i], row * 64, PLACES[i] * CELL + 2 * PAD - 10, 64];

// ---- engraved figures on a unit square, y up: a head and lines
const FIGURES = {
  run: [[0.66, 0.9], [[0.58, 0.76], [0.46, 0.48], [0.68, 0.34], [0.58, 0.08]], [[0.46, 0.48], [0.34, 0.26], [0.1, 0.24]], [[0.3, 0.62], [0.42, 0.76], [0.6, 0.74], [0.72, 0.58], [0.88, 0.64]]],
  jump: [[0.5, 0.94], [[0.5, 0.8], [0.5, 0.5], [0.24, 0.26], [0.06, 0.34]], [[0.5, 0.5], [0.78, 0.36], [0.94, 0.2]], [[0.2, 0.98], [0.42, 0.76], [0.58, 0.76], [0.84, 0.94]]],
  archer: [[0.4, 0.88], [[0.4, 0.74], [0.4, 0.44], [0.26, 0.06]], [[0.4, 0.44], [0.54, 0.06]], [[0.16, 0.7], [0.4, 0.72], [0.8, 0.72]], [[0.72, 0.98], [0.86, 0.84], [0.86, 0.6], [0.72, 0.46]]],
  lift: [[0.5, 0.76], [[0.5, 0.64], [0.5, 0.4], [0.3, 0.3], [0.32, 0.06]], [[0.5, 0.4], [0.7, 0.3], [0.68, 0.06]], [[0.22, 0.94], [0.34, 0.66], [0.66, 0.66], [0.78, 0.94]], [[0.02, 0.94], [0.98, 0.94]], [[0.06, 0.82], [0.06, 1.04]], [[0.94, 0.82], [0.94, 1.04]]],
  row: [[0.46, 0.72], [[0.44, 0.58], [0.36, 0.32], [0.62, 0.34]], [[0.42, 0.54], [0.66, 0.46]], [[0.5, 0.52], [0.9, 0.12]], [[0.04, 0.24], [0.14, 0.14], [0.86, 0.14], [0.98, 0.24]]],
  swim: [[0.7, 0.58], [[0.1, 0.42], [0.56, 0.5], [0.44, 0.76], [0.66, 0.84]], [[0.04, 0.24], [0.2, 0.32], [0.36, 0.24], [0.52, 0.32], [0.68, 0.24], [0.84, 0.32], [0.98, 0.24]]],
  sail: [null, [[0.08, 0.2], [0.24, 0.06], [0.8, 0.06], [0.94, 0.2], [0.08, 0.2]], [[0.5, 0.2], [0.5, 0.98], [0.86, 0.3], [0.5, 0.3]], [[0.42, 0.86], [0.16, 0.3], [0.42, 0.3], [0.42, 0.86]]],
  bike: [[0.66, 0.88], [[0.56, 0.78], [0.32, 0.6], [0.5, 0.42], [0.46, 0.2]], [[0.56, 0.74], [0.76, 0.52]], [[0.22, 0.2], [0.44, 0.44], [0.74, 0.46], [0.8, 0.2]], { o: [0.2, 0.2, 0.18] }, { o: [0.8, 0.2, 0.18] }],
  ball: [[0.42, 0.86], [[0.42, 0.72], [0.4, 0.44], [0.24, 0.26], [0.28, 0.04]], [[0.4, 0.44], [0.62, 0.32], [0.82, 0.4]], [[0.16, 0.58], [0.34, 0.7], [0.5, 0.7], [0.7, 0.6]], { o: [0.92, 0.22, 0.07] }],
  box: [[0.4, 0.88], [[0.4, 0.74], [0.38, 0.44], [0.2, 0.06]], [[0.38, 0.44], [0.6, 0.3], [0.62, 0.06]], [[0.3, 0.7], [0.62, 0.62], [0.96, 0.72]], [[0.46, 0.68], [0.62, 0.52], [0.72, 0.62]]],
  fence: [[0.36, 0.86], [[0.36, 0.72], [0.36, 0.44], [0.14, 0.3], [0.06, 0.06]], [[0.36, 0.44], [0.64, 0.34], [0.66, 0.06]], [[0.1, 0.84], [0.22, 0.68], [0.4, 0.68], [0.66, 0.66], [1.02, 0.72]]],
  judo: [[0.34, 0.86], [[0.34, 0.72], [0.28, 0.42], [0.1, 0.06]], [[0.28, 0.42], [0.42, 0.06]], [[0.34, 0.66], [0.64, 0.6]], [[0.7, 0.7], [0.74, 0.42], [0.6, 0.06]], [[0.74, 0.42], [0.94, 0.06]], [[0.7, 0.64], [0.4, 0.58]], { o: [0.68, 0.84, 0.08] }],
};
// per block, from below: figure, middle and foot in metres from its lower left corner, size
const CARVED = [
  [['run', 0.06, 0.07, 0.27], ['jump', 0.33, 0.35, 0.28], ['ball', 0.6, 0.06, 0.26], ['sail', 0.88, 0.2, 0.36]],
  [['bike', 0.08, 0.06, 0.34], ['archer', 0.42, 0.34, 0.29], ['lift', 0.68, 0.08, 0.28], ['run', 1.0, 0.32, 0.25]],
  [['box', 0.06, 0.33, 0.29], ['swim', 0.36, 0.3, 0.3], ['archer', 0.3, 0.05, 0.25], ['fence', 0.72, 0.36, 0.28], ['ball', 0.98, 0.06, 0.26]],
  [['judo', 0.1, 0.34, 0.31], ['bike', 0.3, 0.05, 0.31], ['jump', 0.56, 0.22, 0.31], ['row', 0.8, 0.05, 0.3], ['fence', 0.94, 0.36, 0.28]],
  [['ball', 0.06, 0.34, 0.29], ['row', 0.24, 0.05, 0.27], ['swim', 0.52, 0.08, 0.27], ['jump', 0.64, 0.36, 0.28], ['run', 0.96, 0.07, 0.28]],
  [['run', 0.1, 0.34, 0.29], ['row', 0.2, 0.05, 0.3], ['swim', 0.52, 0.36, 0.28], ['lift', 0.64, 0.06, 0.28], ['archer', 0.96, 0.3, 0.32]],
];

const PX = 256, CW = Math.round(L * PX), CH = Math.round(ROW * PX), SIZE = 1024;
const SANS = '"Gill Sans", "Optima", Candara, "Helvetica Neue", Arial, sans-serif', BOLD = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const CARVE = '#f3efe2', INK = '#3a3128';

function carve(g, name, x, y, size) {
  const [head, ...lines] = FIGURES[name], X = (u) => x + u * size, Y = (v) => y - v * size;
  g.lineWidth = size * 0.06; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = CARVE;
  if (head) { g.beginPath(); g.arc(X(head[0]), Y(head[1]), size * 0.085, 0, 7); g.fill(); }
  for (const l of lines) { g.beginPath(); if (l.o) g.arc(X(l.o[0]), Y(l.o[1]), l.o[2] * size, 0, 7); else l.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](X(u), Y(v))); g.stroke(); }
}
function rings(g, x, y, r, colours) {
  g.lineWidth = r * 0.17; [[-2.2, 0], [0, 0], [2.2, 0], [-1.1, 1], [1.1, 1]].forEach(([u, v], i) => { g.strokeStyle = colours[i % colours.length]; g.beginPath(); g.arc(x + u * r, y + v * r, r, 0, 7); g.stroke(); });
}
function write(g, s, x, y, font, colour, wide, align = 'center') { g.font = font; g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y, wide); }

/** All that stands still, on one canvas: six blocks of figures, the block with the rings, the two sides of the clock. */
function engraving(games) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d');
  const cell = (i) => [(i % 3) * (CW + 6), Math.floor(i / 3) * (CH + 6)];
  CARVED.forEach((list, i) => { const [x, y] = cell(i); for (const [name, u, v, s] of list) carve(g, name, x + u * PX, y + CH - v * PX, s * PX); });
  { // the rings, the canton and the town
    const [x, y] = cell(6); rings(g, x + CW * 0.5, y + CH * 0.27, CH * 0.145, [CARVE]);
    g.fillStyle = CARVE; g.beginPath(); g.moveTo(x + 40, y + 122); g.lineTo(x + 70, y + 122); g.lineTo(x + 55, y + 154); g.fill();
    write(g, 'canton de', x + 78, y + 130, `500 15px ${SANS}`, CARVE, 90, 'left'); write(g, 'vaud', x + 78, y + 154, `700 28px ${SANS}`, CARVE, 90, 'left');
    write(g, 'VILLE DE', x + CW - 34, y + 130, `500 15px ${SANS}`, CARVE, 120, 'right'); write(g, 'LAUSANNE', x + CW - 34, y + 152, `700 23px ${SANS}`, CARVE, 130, 'right');
  }
  const sides = games.map(({ name }, i) => {
    const x = i * (CW + 6), y = 3 * (CH + 6), H = 2 * CH, [px, py, pw, ph] = [x + PLATE[0] * CW, y + PLATE[1] * H, PLATE[2] * CW, PLATE[3] * H];
    g.fillStyle = '#4b4a49'; g.fillRect(px, py, pw, ph); g.fillStyle = '#151515'; g.fillRect(px + pw / 2 - 2, py + 10, 4, ph - 20);
    const lx = px + pw * 0.25, rx = px + pw * 0.75, two = name.length === 2 && name[0].length < 3, size = two ? 46 : name.length > 2 ? 21 : 24;
    name.forEach((s, k) => write(g, s, lx, py + (two ? 42 + k * 39 : (name.length > 2 ? 28 : 42) + k * (size + 1)), `900 ${size}px ${BOLD}`, '#f2f1ee', pw * 0.43));
    rings(g, lx, py + ph - 24, 8, ['#3f8fd0', '#1c1c1c', '#d8343f', '#e9b32c', '#2f9e57']);
    write(g, 'Ω', rx, py + 52, `700 44px ${SANS}`, '#d5202c', pw * 0.4); write(g, 'OMEGA', rx, py + 82, `700 29px ${SANS}`, '#d5202c', pw * 0.42); write(g, 'OFFICIAL TIMEKEEPER', rx, py + 97, `500 9px ${SANS}`, '#161616', pw * 0.42);
    const label = (s, u, v) => write(g, s, x + u * CW, y + v * H, `500 23px ${SANS}`, INK, 90);
    label('Days', 0.35, 0.565); label('Hours', 0.21, 0.865); label('Mins', 0.5, 0.865); label('Secs', 0.785, 0.865);
    write(g, 'To the Opening Ceremony of the Olympic Games', x + CW / 2, y + 0.945 * H, `500 14px ${SANS}`, INK, CW * 0.86);
    return [x, y, CW, H];
  });
  return { canvas: c, cells: [...CARVED.map((_, i) => [...cell(i), CW, CH]), [...cell(6), CW, CH]], sides };
}

/** Rectangles standing on the two sides of the stack: [side (1 town, -1 lake), left end seen from there, foot, width, height, source in px]. */
function mesh(rects, texture, W, H, off, material, name) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [s, x, y, w, h, [px, py, pw, ph]] of rects) {
    const k = pos.length / 3, z = s * (HALF + off);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(s * (x + u * w), y + v * h, z); nor.push(0, 0, s); uv.push((px + u * pw) / W, 1 - (py + (1 - v) * ph) / H); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.setIndex(idx);
  const m = new THREE.Mesh(b, material); material.map = texture; m.name = name; return m;
}

/** Rectangles of the letters and of the digits' windows; a pure list, so that a test can look at it. */
export function layout(cells, sides) {
  const carved = [], digits = [];
  for (const s of [1, -1]) {
    // seen from the lake the stack is mirrored: its left end there is the other end of the block
    const left = (x) => (s > 0 ? x : -x - L);
    BLOCKS.forEach(([x, y, h], i) => {
      if (i !== 6) { carved.push([s, left(x), y, L, h, cells[i === 7 ? 6 : i]]); return; }
      const side = s > 0 ? 0 : 1; carved.push([s, left(x), y, L, h, sides[side]]);
      WINDOWS.forEach(([u, v, w, t], n) => digits.push([s, left(x) + u * L, y + (1 - v - t) * h, w * L, t * h, windowPx(side, n)]));
    });
  }
  return { carved, digits };
}

export function createCountdown(it, ground, { near = 150 } = {}) {
  const root = new THREE.Group(); root.name = 'props:countdown'; root.visible = false;
  let made = null, second = -1;
  const build = () => {
    const now = Date.now(), games = [nextGames(GAMES.summer, now), nextGames(GAMES.winter, now)], E = engraving(games), { carved, digits } = layout(E.cells, E.sides);
    const map = new THREE.CanvasTexture(E.canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const led = document.createElement('canvas'); [led.width, led.height] = LED; const dots = new THREE.CanvasTexture(led); dots.colorSpace = THREE.SRGBColorSpace; dots.anisotropy = 4;
    const stone = mesh(carved, map, SIZE, SIZE, 0.004, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.8, metalness: 0 }), 'props:countdown-letters');
    const light = mesh(digits, dots, ...LED, 0.008, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.5, 1.5) }), 'props:countdown-digits');
    root.position.set(it.x, ground, it.z); root.rotation.y = -it.heading; root.add(stone, light); root.updateMatrixWorld(true);
    for (const m of root.children) { m.matrixAutoUpdate = false; m.receiveShadow = m === stone; m.geometry.computeBoundingSphere(); }
    made = { games, g: led.getContext('2d'), dots, stone, light, map };
  };
  const tick = (now) => {
    const { g, games, dots } = made; g.fillStyle = '#0b0a0a'; g.fillRect(0, 0, ...LED);
    games.forEach(({ at }, row) => timeLeft(at, now).forEach((v, i) => {
      const [x, y] = windowPx(row, i);
      bars(v, PLACES[i]).forEach((bits, n) => BARS.forEach(([bx, by, bw, bh], b) => {
        g.fillStyle = (bits >> b) & 1 ? '#ff2d22' : '#221010';
        for (let q = 0; q < bw; q++) for (let r = 0; r < bh; r++) g.fillRect(x + PAD + n * CELL + (bx + q) * DOT, y + 4 + (by + r) * DOT, DOT - 1, DOT - 1);
      }));
    }));
    dots.needsUpdate = true;
  };
  return {
    object3D: root,
    update(camera) {
      root.visible = Math.hypot(camera.position.x - it.x, camera.position.y - ground, camera.position.z - it.z) < near;
      if (!root.visible) return;
      if (!made) build();
      const now = Date.now(), s = Math.floor(now / 1000);
      if (s !== second) { second = s; tick(now); }
    },
    dispose() { if (made) for (const o of [made.map, made.dots, made.stone.geometry, made.light.geometry, made.stone.material, made.light.material]) o.dispose(); },
  };
}

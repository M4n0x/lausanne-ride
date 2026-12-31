// Names and directions as plain lettering, no logo (browser only, but for the list TILES). One sheet for all stations, and the lit board in the train.
import { STATIONS, BEYOND } from './stations-plan.js';

const W = 2048, GAP = 2, FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif', PINK = '#c2186a', NAVY = '#1f2f78', BLUE = '#1b4aa0', RED = '#d3122e';
/** as it is written on the doors */
const onDoor = (s) => (s.name.startsWith('Riponne') ? 'Riponne - M. Béjart' : s.name);
const STOPS = [...STATIONS.map((s) => (s.name.startsWith('Riponne') ? 'Riponne-M. Béjart' : s.name)), ...BEYOND];

function text(g, t, x, y, size, ink, { wide = 1e4, weight = 700, align = 'left' } = {}) { g.font = `${weight} ${size}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = align; g.fillStyle = ink; g.fillText(t, x, y, wide); }
const plain = (t, back, ink, h = 64) => ({ w: Math.min(620, Math.round(44 + t.length * h * 0.34)), h, draw(g, w) { g.fillStyle = back; g.fillRect(0, 0, w, h); text(g, t, w / 2, h * 0.53, h * 0.6, ink, { wide: w - 24, align: 'center' }); } });
/** the plan of the line over a door: what lies behind is white, what comes is dark, this stop red (photos: white panel, names aslant under the stops) */
const plan = (i, k) => ({ w: 676, h: 168, draw(g, w, h) {
  g.fillStyle = '#efeeea'; g.fillRect(0, 0, w, h); g.fillStyle = PINK; g.fillRect(20, 18, 42, 26); text(g, 'm2', 41, 32, 20, '#fff', { align: 'center' });
  text(g, 'direction', 20, 62, 12, '#777', { weight: 400 }); text(g, k ? 'Ouchy' : BEYOND.at(-1), 20, 80, 21, '#1c1e22');
  const n = STOPS.length, at = (j) => 212 + (j * (w - 250)) / (n - 1), y = 46, here = k ? n - 1 - i : i;
  g.fillStyle = '#9aa'; g.fillRect(at(0), y - 1, at(n - 1) - at(0), 2);
  for (let j = 0; j < n; j++) {
    const x = at(j), name = STOPS[k ? n - 1 - j : j];
    g.save(); g.translate(x, y); g.transform(1, 0, -0.5, 1, 0, 0); g.fillStyle = j === here ? RED : j < here ? '#efeeea' : NAVY; g.strokeStyle = j === here ? RED : NAVY; g.lineWidth = 1.5; g.fillRect(-8, -5, 16, 10); g.strokeRect(-8, -5, 16, 10); g.restore();
    g.save(); g.translate(x - 1, y + 13); g.rotate(-Math.PI / 4); text(g, name, 0, 0, 13.5, j === here ? RED : '#2a2c31', { align: 'right', weight: j === here || !j || j === n - 1 ? 700 : 500 }); g.restore();
  }
} });
const board = (to) => ({ w: 384, h: 112, draw(g, w, h) { g.fillStyle = '#0e1013'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9d7cf'; g.fillRect(14, 12, 150, 22); text(g, 'Prochain départ', 20, 24, 16, '#1c1e22'); text(g, to, 16, 72, 42, '#ffb21a'); text(g, 'm2', w - 16, 72, 42, '#ffb21a', { align: 'right' }); } });
const exit = (back) => ({ w: 256, h: 64, draw(g, w, h) { g.fillStyle = back; g.fillRect(0, 0, w, h); text(g, 'Sortie', 78, h * 0.53, 38, '#fff'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(40, 50); g.lineTo(40, 16); g.moveTo(25, 30); g.lineTo(40, 15); g.lineTo(55, 30); g.stroke(); } });

const LIST = [
  ...STATIONS.flatMap((s, i) => [0, 1].map((k) => [`plan:${s.name}:${k}`, plan(i, k)])),
  ['map', { w: 320, h: 232, draw(g, w, h) { // a net of lines round the lake, made up
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = BLUE; g.fillRect(0, 0, w, 26); text(g, 'Plan du réseau', 12, 14, 16, '#fff'); g.fillStyle = '#bcd8ea'; g.beginPath(); g.moveTo(0, 190); g.quadraticCurveTo(150, 165, w, 205); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    ['#c2186a', '#2a8a4a', '#e0901c', '#2a62b8', '#7a4a9c', '#c23a2a', '#4aa6b0'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = i ? 2.5 : 5; g.beginPath(); g.moveTo(10 + i * 14, i % 2 ? 40 : 175 - i * 9); g.lineTo(90 + i * 22, 120 - (i % 3) * 22); g.lineTo(170 + i * 9, 110 + (i % 2) * 30); g.lineTo(w - 12, 45 + i * 20); g.stroke(); });
    g.fillStyle = '#333'; for (let i = 0; i < 46; i++) g.fillRect(18 + ((i * 67) % 285), 38 + ((i * 41) % 130), 9 + (i % 4) * 4, 2);
  } }],
  ['help', { w: 128, h: 232, draw(g, w, h) { g.fillStyle = '#e9e8e4'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2cf1d'; g.fillRect(0, 0, w, 92); text(g, 'SOS', 64, 36, 36, '#1c1e22', { align: 'center' }); text(g, 'info', 64, 68, 24, '#1c1e22', { align: 'center' }); g.fillStyle = '#33363a'; g.fillRect(38, 112, 52, 40); g.fillStyle = '#bfc1c2'; for (let i = 0; i < 5; i++) g.fillRect(43, 118 + i * 6, 42, 2); g.fillStyle = RED; g.beginPath(); g.arc(44, 176, 10, 0, 7); g.fill(); g.fillStyle = BLUE; g.beginPath(); g.arc(84, 176, 10, 0, 7); g.fill(); } }],
  ['stop', { w: 112, h: 112, draw(g) { g.fillStyle = '#c9162a'; g.beginPath(); g.arc(56, 56, 54, 0, 7); g.fill(); g.translate(56, 56); g.rotate(-0.6); g.fillStyle = '#fff'; g.fillRect(-44, -9, 88, 18); } }],
  ['>Croisettes', board('Croisettes')], ['>Ouchy', board('Ouchy')],
  ...STATIONS.map((s) => [s.name, plain(s.name, PINK, '#fff')]),
  ...STATIONS.map((s) => [`door:${s.name}`, { w: 300, h: 64, draw(g, w, h) { g.fillStyle = PINK; g.fillRect(0, 0, w, h); text(g, onDoor(s), w / 2, h * 0.53, 38, '#fff', { wide: w - 20, align: 'center' }); } }]),
  ['Sortie', exit(BLUE)], ['Sortie:orange', exit('#e2701a')],
  ['door', { w: 48, h: 64, draw(g, w, h) { g.fillStyle = '#1f56c0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(10, 9, 28, 32); g.fillRect(22, 9, 4, 32); g.beginPath(); g.moveTo(24, 10); g.lineTo(24, 40); g.stroke(); g.fillStyle = '#fff'; g.fillRect(10, 49, 28, 3); } }],
  ['lift', { w: 64, h: 64, draw(g, w, h) { g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(12, 20, 40, 34); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(20, 15); g.lineTo(27, 6); g.lineTo(34, 15); g.fill(); g.beginPath(); g.moveTo(34, 6); g.lineTo(41, 15); g.lineTo(48, 6); g.fill(); g.fillRect(24, 30, 5, 18); g.fillRect(35, 30, 5, 18); } }],
  ['line', { w: 380, h: 64, draw(g, w, h) { // the line with its stops, over the doors of the train
    g.fillStyle = '#44474a'; g.fillRect(0, 0, w, h); g.beginPath(); g.moveTo(26, 8); g.lineTo(w - 6, 8); g.lineTo(w - 26, h - 8); g.lineTo(6, h - 8); g.fillStyle = '#fff'; g.fill();
    g.fillStyle = PINK; g.fillRect(34, 38, w - 76, 5); for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(38 + k * ((w - 84) / 13), 40, 6, 0, 7); g.fill(); }
    g.fillStyle = '#444'; for (let k = 0; k < 14; k++) g.fillRect(34 + k * ((w - 84) / 13), 20, 14, 3);
  } }],
];
/** the names of all the signs there are */
export const TILES = LIST.map(([n]) => n);

/** → { texture, tiles: name → { r: [u0, v0, u1, v1], ratio } } */
export function createSheet(THREE) {
  let x = 0, y = 0, row = 0; const put = [];
  for (const [n, t] of LIST) { if (x + t.w > W) { x = 0; y += row + GAP; row = 0; } put.push([n, t, x, y]); x += t.w + GAP; row = Math.max(row, t.h); }
  const c = document.createElement('canvas'), H = y + row; c.width = W; c.height = H;
  const g = c.getContext('2d'), tiles = {};
  for (const [n, t, a, b] of put) {
    g.save(); g.beginPath(); g.rect(a, b, t.w, t.h); g.clip(); g.translate(a, b); t.draw(g, t.w, t.h); g.restore();
    tiles[n] = { r: [(a + 1) / W, 1 - (b + t.h - 1) / H, (a + t.w - 1) / W, 1 - (b + 1) / H], ratio: t.w / t.h };
  }
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, tiles };
}

/** The board over the front window: direction and next stop, in French as in the real train */
export function createBoard(THREE) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 112;
  const g = c.getContext('2d'), texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  let last = '';
  return {
    texture,
    show(a, b) {
      if (last === (last = `${a}|${b}`)) return;
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 768, 112); g.fillStyle = '#ffae1c'; g.textBaseline = 'middle';
      g.font = `700 44px ${FONT}`; g.fillText(a, 18, 32, 730); g.font = `700 40px ${FONT}`; g.fillText(b, 18, 82, 730);
      texture.needsUpdate = true;
    },
  };
}

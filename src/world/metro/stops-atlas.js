// Pictures of the tram stops, drawn at load: columns, screens, ticket machine, posters of plain colour fields (no real advertisement), the warnings painted on
// the slab. Layout Node-safe, painting browser only. Owner: metro agent.
import { NAVY } from './signs.js';
const SIZE = 1024;
/** Pixels of each picture [x, y, w, h], y down */
export const TILES = {
  'column|0|0': [0, 0, 160, 640], 'column|0|1': [160, 0, 160, 640], 'column|1|0': [320, 0, 160, 640], 'column|1|1': [480, 0, 160, 640],
  'poster|0': [640, 0, 384, 224], 'poster|1': [640, 224, 384, 224], map: [640, 448, 128, 192], ticket: [768, 448, 128, 192],
  'screen|0': [896, 448, 128, 48], 'screen|1': [896, 498, 128, 48], info: [896, 548, 60, 92],
  tactile: [0, 640, 192, 192], ceiling: [192, 640, 192, 192], tram: [384, 640, 256, 256], left: [640, 640, 384, 160], right: [640, 800, 384, 160],
  stand: [0, 832, 128, 192], wood: [128, 832, 192, 96],
};
/** uv of the corners [bottom left, bottom right, top right, top left] */
export function uvOf(name) {
  const [x, y, w, h] = TILES[name], u0 = (x + 1.5) / SIZE, u1 = (x + w - 1.5) / SIZE, v0 = 1 - (y + h - 1.5) / SIZE, v1 = 1 - (y + 1.5) / SIZE;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

export function createStopsAtlas(THREE, stops) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'); let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const inside = (name, draw) => { const [x, y, w, h] = TILES[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); };
  const fill = (s, ...r) => { g.fillStyle = s; g.fillRect(...r); };
  const text = (t, x, y, px, col, align = 'left', w = 700, max) => { g.font = `${w} ${px}px "Frutiger", "Helvetica Neue", Helvetica, Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y, max); };
  const tram = (x, y, s, col, bg) => { g.save(); g.translate(x, y); g.scale(s, s); fill(col, -30, -12, 60, 22); for (const k of [-26, -9, 8]) fill(bg, k, -7, 15, 9); for (const k of [-20, 10]) fill(col, k, 10, 10, 5); g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(-10, -12); g.lineTo(0, -22); g.lineTo(10, -12); g.stroke(); g.restore(); };
  fill('#fff', 0, 0, SIZE, SIZE);
  stops.forEach((S, i) => S.sides.forEach((q, k) => inside(`column|${i}|${k}`, (w, h) => {
    fill('#f3f4f3', 0, 0, w, h);
    g.strokeStyle = NAVY; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, 56, 36, 0, 7); g.stroke(); fill(NAVY, w / 2 - 20, 40, 40, 8); fill(NAVY, w / 2 - 4, 40, 8, 36);
    fill(NAVY, 8, 236, w - 16, 42); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(15, 244, 26, 26); text(q.quay, 28, 258, 20, '#fff', 'center'); text('Lausanne,', 50, 248, 11, '#fff', 'left', 400); text(S.name, 50, 264, 18, '#fff');
    fill('#e6e9ef', 8, 280, w - 16, 34); fill(NAVY, 15, 286, 22, 22); tram(26, 298, 0.3, '#fff', NAVY); fill('#3b8fd0', 42, 286, 22, 22); text('5', 53, 298, 16, '#fff', 'center'); text(q.to[0], 72, 291, 10, NAVY, 'left', 400); text(q.to[1], 72, 304, 14, NAVY);
    text('Bon voyage !', w / 2, h - 118, 15, NAVY, 'center');
    g.fillStyle = NAVY; g.beginPath(); g.moveTo(0, h - 52); g.lineTo(w, h - 98); g.lineTo(w, h); g.lineTo(0, h); g.fill(); text('tl', w - 34, h - 36, 34, '#fff', 'center');
  })));
  [['#5d7f94', '#8fa9b5', '#d7d2c4', '#3d5566'], ['#8a6f5a', '#b59b80', '#e0d6c5', '#5a4638']].forEach((p, i) => inside(`poster|${i}`, (w, h) => {
    fill(p[0], 0, 0, w, h); fill(p[1], 0, h * 0.58, w, h); g.fillStyle = p[2]; g.beginPath(); g.arc(w * (0.3 + 0.35 * i), h * 0.5, h * 0.3, 0, 7); g.fill(); fill(p[3], w * 0.72 - w * 0.5 * i, 0, w * 0.1, h);
  }));
  inside('stand', (w, h) => { fill('#7c8a72', 0, 0, w, h); fill('#a9b39b', 0, h * 0.55, w, h); fill('#dcdccd', 24, 30, w - 48, 58); });
  inside('map', (w, h) => { fill('#26282b', 0, 0, w, h); fill('#f2f1ec', 7, 7, w - 14, h - 14); fill('#dfe6e0', 14, 26, w - 28, 78); g.lineWidth = 2; for (const s of ['#d8358c', '#2b39c4', '#d8a13a', '#53a45c']) { g.strokeStyle = s; g.beginPath(); g.moveTo(16, 34 + rnd() * 60); for (let x = 36; x < w - 14; x += 22) g.lineTo(x, 32 + rnd() * 64); g.stroke(); } for (let y = 114; y < h - 14; y += 6) fill('#8b93ad', 14, y, 40 + rnd() * 55, 2); });
  inside('ticket', (w, h) => { fill('#1b3f9e', 0, 0, w, h); fill('#e9ebee', 16, 14, w - 32, 50); fill('#b5bac0', 14, 72, w - 28, 80); fill('#f4f2dd', 24, 78, w - 48, 38); fill('#c8322f', 76, 122, 22, 12); fill('#22262a', 24, 124, 18, 10); fill('#22262a', 40, 162, 48, 14); });
  [['Renens VD, gare', '4 min', '14 min'], ['Lausanne, Flon', '2 min', '12 min']].forEach(([to, a, b], i) => inside(`screen|${i}`, (w, h) => { fill('#0d1420', 0, 0, w, h); fill('#1d49b8', 4, 4, w - 8, 26); for (const [y, t] of [[11, a], [23, b]]) { fill('#8cc4ff', 8, y - 4, 9, 8); text(to, 21, y, 9, '#fff', 'left', 700, 68); text(t, w - 8, y, 9, '#fff', 'right'); } text('Information voyageurs', 8, 39, 8, '#f0dc50', 'left', 400); }));
  inside('info', (w, h) => { fill('#121417', 0, 0, w, h); fill('#1f6fd6', 4, 5, w - 8, h - 14); for (let y = 14; y < h - 14; y += 8) { fill('#eaf4ff', 9, y, 8, 4); fill('#cfe4ff', 21, y, 14 + rnd() * 16, 3); } });
  // five white bars on a dark band, along the kerb (the kerb is at the bottom of the picture)
  inside('tactile', (w, h) => { fill('#34383c', 0, 0, w, h); for (let i = 0; i < 5; i++) fill('#eeeeea', 3, 17 + i * 34, w - 6, 19); });
  inside('ceiling', (w, h) => { fill('#3c3d3f', 0, 0, w, h); for (let i = 0; i < 900; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate((rnd() - 0.5) * 1.4); fill(rnd() < 0.5 ? '#17181a' : '#26272a', -3, -1.4, 5 + rnd() * 4, 2.6); g.restore(); } });
  inside('tram', (w, h) => { fill('#4f4c47', 0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 20); g.lineTo(w - 14, h - 18); g.lineTo(14, h - 18); g.closePath(); g.fillStyle = '#efeeea'; g.fill(); g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#bf2530'; g.stroke(); tram(w / 2, h - 78, 1.5, '#1d1d1f', '#efeeea'); });
  for (const [name, a] of [['left', 'à gauche !'], ['right', 'à droite !']]) inside(name, (w, h) => { fill('#e9e9e6', 0, 0, w, h); const x = name === 'left' ? 250 : 134, y = name === 'left' ? 64 : 320; text('Regardez', x, 54, 46, '#2c2c2c', 'center'); text(a, x, 110, 46, '#2c2c2c', 'center'); g.beginPath(); g.moveTo(y, 34); g.lineTo(y + 44, 122); g.lineTo(y - 44, 122); g.closePath(); g.fillStyle = '#efeeea'; g.fill(); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#bf2530'; g.stroke(); tram(y, 102, 0.6, '#1d1d1f', '#efeeea'); });
  inside('wood', (w, h) => { fill('#2a2320', 0, 0, w, h); for (let i = 0; i < 4; i++) { const y = 2 + i * 24; fill(['#b98a55', '#c0935d', '#b08250', '#bb8d5a'][i], 0, y, w, 21); for (let k = 0; k < 9; k++) fill('rgba(90,55,25,.25)', rnd() * w, y + rnd() * 19, 20 + rnd() * 50, 1); } });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

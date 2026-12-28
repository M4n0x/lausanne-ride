// Pictures of the Place de l'Europe, drawn at load: plain colours and letters like the real ones, no logo artwork (ARCHITECTURE.md section 11).
import { ATLAS, REGION } from './kit.js';

export function paintEurope() {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS;
  const g = c.getContext('2d'); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const inside = (name, draw) => { const [x0, y0, x1, y1] = REGION[name]; g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.translate(x0, y0); draw(x1 - x0, y1 - y0); g.restore(); };
  const fill = (s, ...r) => { g.fillStyle = s; g.fillRect(...r); }, text = (t, x, y, px, col, align = 'left', face = 'Helvetica, Arial, sans-serif', w = 'bold') => { g.font = `${w} ${px}px ${face}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y); };
  const specks = (n, cols, w, h, a, b) => { for (let i = 0; i < n; i++) { const r = a + rnd() * (b - a); fill(cols[Math.floor(rnd() * cols.length)], rnd() * w - r, rnd() * h - r, 2 * r, 2 * r * (0.6 + 0.6 * rnd())); } };
  inside('white', (w, h) => fill('#fff', 0, 0, w, h));
  // open parts stay transparent (alpha test)
  inside('red', (w, h) => { for (let y = 3; y < h; y += 16) { fill('#b5202f', 0, y, w, 11.5); for (let x = 0; x < w; x += 6) if (rnd() < 0.3) g.clearRect(x, y + 9, 5, 3); } });
  inside('mesh', (w, h) => { for (let y = 0; y < h; y += 14) fill('#8b9396', 0, y, w, 6); for (let x = 0; x < w; x += 51) fill('#7b8386', x, 0, 4, h); });
  inside('louvre', (w, h) => { fill('#4c5153', 0, 0, w, h); for (let y = 0; y < h; y += 8) { fill('#9ba0a1', 0, y, w, 4); fill('#7f8486', 0, y + 4, w, 1.5); } });
  inside('gold', (w, h) => { fill('#96938d', 0, 0, w, h); for (let i = 0; i < 560; i++) { g.save(); g.translate(rnd() * w, rnd() * h); g.rotate((rnd() - 0.5) * 1.2); fill(rnd() < 0.6 ? '#d9b765' : '#bb9240', -5, -1.6, 6 + rnd() * 7, 2.5 + rnd() * 2); g.restore(); } g.strokeStyle = '#55534f'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); });
  inside('words', (w, h) => {
    fill('#e9e9e6', 0, 0, w, h); const serif = 'Georgia, "Times New Roman", serif';
    text('Regardez', 150, 62, 50, '#2c2c2c', 'center', serif); text('à gauche!', 150, 128, 50, '#2c2c2c', 'center', serif);
    text('Regardez', 610, 62, 50, '#2c2c2c', 'center', serif); text('à droite!', 610, 128, 50, '#2c2c2c', 'center', serif);
    g.beginPath(); g.moveTo(380, 14); g.lineTo(474, 176); g.lineTo(286, 176); g.closePath(); g.fillStyle = '#e9e9e6'; g.fill(); g.lineJoin = 'round'; g.lineWidth = 17; g.strokeStyle = '#b32a33'; g.stroke();
    fill('#2c2c2c', 340, 108, 80, 36); fill('#e9e9e6', 346, 114, 18, 13); fill('#e9e9e6', 370, 114, 18, 13); fill('#e9e9e6', 394, 114, 20, 13); fill('#2c2c2c', 350, 144, 14, 8); fill('#2c2c2c', 396, 144, 14, 8);
    g.lineWidth = 4; g.strokeStyle = '#2c2c2c'; g.beginPath(); g.moveTo(364, 107); g.lineTo(380, 90); g.lineTo(396, 107); g.stroke();
  });
  inside('sedum', (w, h) => { fill('#7d4130', 0, 0, w, h); specks(5200, ['#8f4a35', '#6b3527', '#9c5a40', '#a4664a', '#5c3a2a', '#74503a'], w, h, 1, 2.6); specks(160, ['#6d7348', '#878a55'], w, h, 1, 2); });
  inside('tee', (w, h) => {
    fill('#f1f2f1', 0, 0, w, h); g.strokeStyle = '#3a3f44'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, 62, 38, 0, 7); g.stroke(); fill('#3a3f44', w / 2 - 22, 45, 44, 8); fill('#3a3f44', w / 2 - 4, 45, 8, 38);
    fill('#1f3a9a', 0, 236, w, 62); text('Lausanne-', 12, 254, 19, '#fff'); text('Flon', 12, 279, 23, '#fff'); fill('#15161a', 26, 318, 76, 140); fill('#2f86d6', 32, 326, 64, 116); for (let y = 340; y < 432; y += 13) fill('#cfe6ff', 38, y, 30 + rnd() * 20, 4);
  });
  inside('map', (w, h) => { fill('#26282b', 0, 0, w, h); fill('#f2f1ec', 12, 12, w - 24, h - 24); fill('#dfe6e0', 20, 38, w - 40, 118); fill('#9cc7e6', 20, 128, w - 40, 28); g.lineWidth = 2.5; for (const s of ['#d8358c', '#2b39c4', '#d8a13a', '#53a45c', '#c33']) { g.strokeStyle = s; g.beginPath(); g.moveTo(24, 50 + rnd() * 70); for (let x = 60; x < w - 20; x += 40) g.lineTo(x, 48 + rnd() * 76); g.stroke(); } text('Bienvenue!', w / 2, 25, 15, '#26282b', 'center'); for (const x of [20, 96, 172]) { fill('#ffffff', x, 166, 66, 70); for (let y = 172; y < 230; y += 7) fill('#8b93ad', x + 5, y, 30 + rnd() * 26, 2.5); } });
  inside('screen', (w, h) => { fill('#121417', 0, 0, w, h); fill('#1f9f98', 10, 8, w - 20, h - 22); text('LAUSANNE-FLON', 18, 20, 11, '#fff'); for (let y = 36; y < h - 20; y += 12) { fill('#e8fffd', 18, y - 4, 14, 7); text('Renens, Gare', 40, y, 9, '#fff'); fill('#e8fffd', w - 60, y - 3, 38, 5); } });
  inside('ticket', (w, h) => { fill('#1b3f9e', 0, 0, w, h); fill('#e9ebee', 16, 22, w - 32, 66); fill('#b5bac0', 14, 100, w - 28, 98); fill('#f4f2dd', 26, 106, w - 52, 48); fill('#c8322f', 74, 134, 24, 15); fill('#22262a', 24, 166, 18, 12); fill('#22262a', 82, 162, 18, 26); fill('#b5bac0', 100, 216, 10, 26); });
  inside('stop', (w, h) => { g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fillStyle = '#c9252c'; g.fill(); fill('#f2f2f0', w / 2 - 9, 24, 18, h - 48); });
  inside('ballast', (w, h) => { fill('#5d5b57', 0, 0, w, h); specks(4200, ['#85827c', '#6c6964', '#4a4845', '#9a968e', '#77736b', '#35342f'], w, h, 2, 5); });
  inside('paving', (w, h) => { fill('#7f796f', 0, 0, w, h); const r = h / 15, s = w / 9; for (let i = 0; i < 15; i++) for (let k = -1; k < 9; k++) { const x = (k + (i % 2) / 2) * s, c = Math.floor(rnd() * 5), t = ['#a9a295', '#a39c8f', '#b0a99c', '#9c9589', '#aba598'][c]; for (const o of k < 0 ? [x, x + w] : [x]) fill(t, o + 0.6, i * r + 0.6, s - 1.2, r - 1.2); } });
  inside('tactile', (w, h) => { fill('#b9b4a8', 0, 0, w, h); for (let x = 8; x < w; x += 32) fill('#f0efea', x, 0, 17, h); });
  inside('stakes', (w, h) => { for (let x = 2; x < w; x += 16) { const t = rnd() * 22, k = 9 + rnd() * 4; fill(['#d6b483', '#c9a373', '#e0c294', '#b8946a', '#cfac7c'][Math.floor(rnd() * 5)], x + rnd() * 2, t, k, h - t); fill('rgba(70,45,25,.35)', x + k - 2, t + 3, 2, h); } for (const y of [58, 190]) fill('#6b5a48', 0, y, w, 3); });
  for (const [n, cols] of [['leaf', ['#4d6b2c', '#5f7f36', '#3d5724', '#7a9444', '#45622a']], ['brown', ['#96603f', '#a8714c', '#7f5236', '#b58259', '#6f5a45']]]) inside(n, (w, h) => {
    g.strokeStyle = '#4b3a2a'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w / 2 + (rnd() - 0.5) * 10, h); g.quadraticCurveTo(w / 2, h * 0.6, w * (0.15 + 0.7 * rnd()), h * (0.08 + 0.4 * rnd())); g.stroke(); }
    for (let i = 0; i < (n === 'leaf' ? 260 : 150); i++) { const v = rnd(), r = (0.12 + 0.36 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.12))) * w, a = (rnd() * 2 - 1) * r; g.save(); g.translate(w / 2 + a, 6 + v * (h - 14)); g.rotate(rnd() * 6.3); g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.beginPath(); g.ellipse(0, 0, 3 + rnd() * 3.5, 1.8 + rnd() * 1.6, 0, 0, 7); g.fill(); g.restore(); }
  });
  inside('name', (w, h) => { fill('#17245f', 0, 0, w, h); fill('#fff', w * 0.66, 0, w * 0.34, h); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(14, 12, 40, 40); text('A', 34, 33, 30, '#fff', 'center'); text('Lausanne-', 70, 20, 17, '#fff'); text('Flon', 70, 43, 26, '#fff'); fill('#17245f', w * 0.7, 14, 36, 36); fill('#2f7ac4', w * 0.79, 14, 36, 36); });
  return c;
}

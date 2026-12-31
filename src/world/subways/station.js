// What the passages under the station are fitted out with (w30). A photo of 2020 shows the central one (looked at only): red panels on the walls between the arms, with lit pictures in black frames, a strip of
// light at their feet and trays for cables over them; the numbers of the platforms on the walls of the arms; boards with the next trains under the ceiling. Where it does not show one, the places are made up.
// Pictures: our own drawings, one small canvas, no names of firms. Places are Node-safe, stationAtlas() needs a browser.
import { shaftOf } from './layout.js';

const F12 = [2.685, 1.28];                                    // m: the size of a large Swiss poster
/** By hand: pieces of the hall's walls, m along its southern part (the first line: it begins at the foot of the stair from the hall over it, the arms leave it at 23.7, 39 and 52.6): [from, to, pictures]. */
const PANELS = { gare: [[3, 10.2, 2], [13.2, 20.4, 2], [27.8, 35, 2], [42.3, 49.5, 2]] };
const ALONE = { gare: [[8, -1, 10], [14.5, 1, 10], [21, -1, 10], [27.5, 1, 10], [34, -1, 10], [40.5, 1, 10], [47, -1, 10], [8, -1, 11]] };      // a picture on the bare wall: [m along, side, line], in its northern part and beside the stair
const BOARDS = { gare: [4.1, 21.3, 36.6, 41.4] };
const LIFTS = { gare: [[10, -1.3]] };                        // the doors of a lift in the end wall of a line: [line, m right of its middle]

/** Pixels of the canvas: [x0, y0, x1, y1] from the top left. */
export const PICTURES = {
  lake: [0, 0, 320, 152], cup: [320, 0, 640, 152], trip: [640, 0, 960, 152], hills: [0, 152, 320, 304], bread: [320, 152, 640, 304], snow: [640, 152, 960, 304], bill: [960, 0, 1024, 192],
  1: [0, 304, 64, 368], '3-4': [64, 304, 192, 368], '5-6': [192, 304, 320, 368], '7-8': [320, 304, 448, 368], next: [448, 304, 832, 400], plan: [832, 304, 1024, 432], doors: [0, 368, 128, 512],
};
const SIZE = [1024, 512], TURN = ['lake', 'cup', 'trip', 'hills', 'bread', 'snow'];
/** uv of a point of a picture: x from 0 (left) to 1, y from 0 (foot) to 1. */
export const pictureAt = (key, x, y) => { const [a, t, b, f] = PICTURES[key]; return [(a + (b - a) * x) / SIZE[0], 1 - (f - (f - t) * y) / SIZE[1]]; };

/** The two corners of an arm's mouth in the wall of the passage it leaves: [{ side: of the arm, m: along the arm, line: of the passage, on: which wall of it, s: m along it, away: from the arm, +1 or -1 }] */
export function mouthOf(s, a) {
  const Q = {}, end = a.at(a.L, 0, {}), line = s.lines.findIndex((o) => o !== a && !o.to && (o.locate(end.x, end.z, Q), Q.over < 0.5 && Q.d < o.half + 0.1)), hall = s.lines[line];
  const M = [-1, 1].map((side) => { let m = a.L; for (; m > 0; m -= 0.02) { const p = a.at(m, side * a.half, {}); hall.locate(p.x, p.z, Q); if (Q.d > hall.half) break; } return { side, m, line, on: Q.t > 0 ? 1 : -1, s: Q.s }; });
  return M.map((e, k) => ({ ...e, away: Math.sign(e.s - M[1 - k].s) }));
}

/** → { panels, boxes: lit pictures [{ side, s0, s1, y0, y1, key, out: m off the wall }], signs: [{ arm, line, side, s0, s1, y0, y1, to }], bills, boards: [{ s, w, y0, y1 }], doors: [{ a, b: foot of the
 *  two leaves [x, z], nx, nz: into the room, y }] }; s0, s1: m along the line (the first one, if none is named: `line`), side: 1 right of it, -1 left, heights over the floor. */
export function fittingsOf(s) {
  const out = { panels: [], boxes: [], signs: [], bills: [], boards: [], doors: [] }, l = s.lines[0]; let k = 0;
  const picture = (side, m, off, line = 0) => out.boxes.push({ line, side, s0: m - F12[0] / 2, s1: m + F12[0] / 2, y0: 0.8, y1: 0.8 + F12[1], key: TURN[(k++ * 5 + (side > 0 ? 3 : 0)) % 6], out: off });
  for (const [a, b, n] of PANELS[s.id] ?? []) for (const side of [-1, 1]) { out.panels.push({ side, s0: a, s1: b }); for (let i = 0; i < n; i++) picture(side, a + ((b - a) * (2 * i + 1)) / (2 * n), 0.14); }
  for (const [m, side, line] of ALONE[s.id] ?? []) picture(side, m, 0.03, line);
  for (const m of BOARDS[s.id] ?? []) out.boards.push({ s: m, w: 1.5, y0: s.h - 0.37, y1: s.h - 0.02 });
  s.lines.forEach((a, arm) => {
    if (!a.to) return;
    // on both walls of the arm, near its mouth; where the foot of the stair lies too close behind that, on the wall of the passage beside it (past its granite corner)
    const M = mouthOf(s, a), w = a.to.length > 1 ? 0.42 : 0.21, at = { arm, y0: 1.86, y1: 2.07, to: a.to };
    for (const { side, m, line, on, s: c, away } of M) { const e = m - 0.12 - w; if (e > 0.15) out.signs.push({ ...at, line: arm, side, s0: e, s1: e + w }); else { const [p, q] = [c + away * 0.42, c + away * (0.42 + w)]; out.signs.push({ ...at, line, side: on, s0: Math.min(p, q), s1: Math.max(p, q) }); } }
  });
  if (s.look === 'station') for (const b of out.panels) if (b.s0 > 22) out.bills.push({ side: b.side, s0: b.s0 - 0.75, s1: b.s0 - 0.25, y0: 0.7, y1: 2.05, key: 'bill' });
  for (const f of s.lifts) { const [a, b] = shaftOf(f, 0.012), nx = (a[0] + b[0]) / 2 - f[0], nz = (a[1] + b[1]) / 2 - f[1], g = Math.hypot(nx, nz), c = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out.doors.push({ a: c(0.5 + 0.047 - 0.178), b: c(0.5 + 0.047 + 0.178), nx: nx / g, nz: nz / g, y: f[2] }); }
  for (const [line, t] of LIFTS[s.id] ?? []) { const o = s.lines[line], [a, b] = [-0.47, 0.47].map((d) => { const p = o.at(o.L, t + d, {}); return [p.x, p.z]; }), q = o.at(o.L, 0, {}); out.doors.push({ a, b, nx: -q.tx, nz: -q.tz, y: o.height(o.L) }); }
  return out;
}

/** The canvas with all pictures. */
export function stationAtlas() {
  const [S, T] = SIZE, cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, T) : Object.assign(document.createElement('canvas'), { width: S, height: T }), c = cv.getContext('2d');
  const box = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, sky = (x, y, w, h, a, b) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, y, w, h); };
  const text = (t, x, y, size, col, align = 'left', max) => { c.fillStyle = col; c.font = `bold ${size}px Helvetica, Arial, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y, max); };
  const shape = (col, ...P) => { c.fillStyle = col; c.beginPath(); P.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); }, round = (col, x, y, a, b = a, r = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, r, 0, 7); c.fill(); };
  const clip = (k, draw) => { const [x, y, X, Y] = PICTURES[k]; c.save(); c.beginPath(); c.rect(x, y, X - x, Y - y); c.clip(); draw(x, y, X - x, Y - y); c.restore(); };
  box(0, 0, S, T, '#14161a');
  clip('lake', (x, y, w, h) => { sky(x, y, w, h, '#8cc4ee', '#e6f3fb'); shape('#6f8fb0', [x, y + 86], [x + 50, y + 44], [x + 88, y + 70], [x + 140, y + 26], [x + 190, y + 66], [x + 236, y + 38], [x + 320, y + 84]); shape('#dfe9f2', [x + 122, y + 41], [x + 140, y + 26], [x + 161, y + 43], [x + 146, y + 40], [x + 136, y + 47]); sky(x, y + 84, w, h - 84, '#4d8fc4', '#2e6ca3'); for (let k = 0; k < 26; k++) box(x + ((k * 97) % 320), y + 90 + ((k * 37) % 58), 26, 1.5, 'rgba(255,255,255,0.35)'); shape('#ffffff', [x + 232, y + 100], [x + 232, y + 46], [x + 262, y + 98]); shape('#e9563b', [x + 228, y + 100], [x + 228, y + 56], [x + 208, y + 98]); shape('#27303b', [x + 204, y + 103], [x + 266, y + 103], [x + 256, y + 111], [x + 212, y + 111]); text('Au bord du lac', x + 14, y + 20, 19, '#1d3c5c'); });
  clip('cup', (x, y, w, h) => { sky(x, y, w, h, '#f7e8cf', '#e9c994'); box(x, y + 116, w, 36, '#8a5a35'); round('#cfd3d2', x + 236, y + 118, 58, 9); round('#ffffff', x + 236, y + 84, 40, 34); box(x + 190, y + 50, 92, 34, '#ecd2a4'); round('#ffffff', x + 236, y + 72, 41, 12); round('#5a3420', x + 236, y + 72, 34, 9); c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.beginPath(); c.arc(x + 280, y + 86, 13, -1.4, 1.4); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 4; for (const q of [222, 238, 254]) { c.beginPath(); c.moveTo(x + q, y + 56); c.bezierCurveTo(x + q - 9, y + 42, x + q + 9, y + 32, x + q, y + 16); c.stroke(); } text('Un café', x + 18, y + 44, 30, '#5a3420'); text('avant le train ?', x + 18, y + 78, 21, '#5a3420'); });
  clip('trip', (x, y, w, h) => { sky(x, y, w, h, '#f4f1ea', '#e3ded2'); round('#f3c02c', x + 262, y + 46, 27); box(x, y + 108, w, 5, '#4f5862'); for (let k = 0; k < 14; k++) box(x + k * 24, y + 113, 12, 5, '#8b8478'); box(x + 96, y + 74, 206, 32, '#d23b2f'); shape('#d23b2f', [x + 96, y + 74], [x + 96, y + 106], [x + 70, y + 106]); for (let k = 0; k < 9; k++) box(x + 108 + k * 21, y + 80, 15, 11, '#26303a'); box(x + 78, y + 97, 224, 3, '#f4f1ea'); text('Bon voyage !', x + 16, y + 34, 29, '#28415f'); });
  clip('hills', (x, y, w, h) => { sky(x, y, w, h, '#f9d9a0', '#fbeccb'); round('#fff6dc', x + 80, y + 52, 21); shape('#8fae6a', [x, y + 84], [x + 90, y + 58], [x + 200, y + 88], [x + 320, y + 60], [x + 320, y + 152], [x, y + 152]); shape('#6c9150', [x, y + 112], [x + 130, y + 86], [x + 320, y + 116], [x + 320, y + 152], [x, y + 152]); c.strokeStyle = 'rgba(48,78,34,0.55)'; c.lineWidth = 2.5; for (let k = 0; k < 12; k++) { c.beginPath(); c.moveTo(x + 116 + k * 3, y + 90); c.lineTo(x - 40 + k * 40, y + 152); c.stroke(); } text('Les vignes à vélo', x + 128, y + 28, 21, '#4d4a22'); });
  clip('bread', (x, y, w, h) => { sky(x, y, w, h, '#ffffff', '#e8eef0'); box(x, y + 118, w, 34, '#d5b48a'); for (const [q, a] of [[60, 0.15], [112, -0.1], [168, 0.05]]) { round('#b9762f', x + q, y + 104, 40, 17, a); round('#dba35a', x + q, y + 99, 35, 11, a); for (let i = -1; i < 2; i++) box(x + q + i * 17 - 2, y + 91, 4, 13, '#f1d3a0'); } round('#c8442f', x + 228, y + 106, 14); round('#cf5138', x + 252, y + 108, 13); box(x + 226, y + 88, 2, 8, '#4d6a33'); text('Du pain frais', x + 18, y + 32, 27, '#7a4a1c'); text('chaque matin', x + 18, y + 60, 19, '#7a4a1c'); });
  clip('snow', (x, y, w, h) => { sky(x, y, w, h, '#2f6fb5', '#9fcaea'); shape('#ffffff', [x, y + 152], [x + 40, y + 96], [x + 86, y + 112], [x + 170, y + 30], [x + 226, y + 88], [x + 258, y + 66], [x + 320, y + 122], [x + 320, y + 152]); shape('#c5d9ea', [x + 170, y + 30], [x + 226, y + 88], [x + 200, y + 152], [x + 150, y + 152], [x + 176, y + 92]); for (let k = 0; k < 6; k++) shape('#2c5a45', [x + 18 + k * 16, y + 150], [x + 26 + k * 16, y + 118 + (k % 3) * 6], [x + 34 + k * 16, y + 150]); text('Premières neiges', x + 16, y + 26, 21, '#ffffff'); });
  clip('bill', (x, y, w, h) => { sky(x, y, w, h, '#2b5fb0', '#173f80'); round('rgba(255,255,255,0.85)', x + 32, y + 64, 18); shape('#f0b62f', [x + 8, y + 150], [x + 32, y + 104], [x + 56, y + 150]); for (let k = 0; k < 3; k++) box(x + 10, y + 162 + k * 8, 44 - k * 9, 3, '#dfe8f4'); });
  // the numbers: white on blue in a white line, "Voie" over each (two of them side by side)
  for (const key of ['1', '3-4', '5-6', '7-8']) clip(key, (x, y) => key.split('-').forEach((t, i) => { const q = x + i * 64; box(q, y, 64, 64, '#0f2a63'); box(q + 2, y + 2, 60, 60, '#ffffff'); box(q + 5, y + 5, 54, 54, '#1c4191'); text('Voie', q + 11, y + 15, 11, '#ffffff'); text(t, q + 32, y + 40, 37, '#ffffff', 'center'); }));
  clip('next', (x, y, w, h) => { box(x, y, w, h, '#0c1c4e'); box(x + 6, y + 6, w - 12, h - 12, '#1638ae'); [['14:10', 'Genève-Aéroport', '1'], ['14:12', 'Vevey  Montreux  Sion', '3'], ['14:15', 'Morges  Allaman', '6'], ['14:18', 'Yverdon-les-Bains', '7']].forEach(([a, b, d], k) => { const q = y + 19 + k * 20; text(a, x + 16, q, 16, '#ffffff'); text(b, x + 84, q, 16, '#ffffff'); text(d, x + w - 26, q, 16, '#ffffff', 'center'); }); });
  clip('plan', (x, y, w, h) => { box(x, y, w, h, '#f2f1ec'); box(x, y, w, 20, '#1c4191'); text('Plan de la gare', x + 8, y + 11, 12, '#ffffff'); box(x + 20, y + 34, 150, 18, '#c9b98e'); for (let k = 0; k < 4; k++) box(x + 12, y + 62 + k * 15, 168, 6, '#9ab4d4'); box(x + 58, y + 30, 6, 90, '#e59f3c'); box(x + 122, y + 30, 9, 90, '#e59f3c'); });
  clip('doors', (x, y, w, h) => { box(x, y, w, h, '#858c8e'); for (const q of [0, 65]) { box(x + q, y, 63, h, '#aeb4b6'); box(x + q + 8, y + 8, 47, h - 14, '#33403f'); shape('rgba(190,214,214,0.3)', [x + q + 8, y + 90], [x + q + 55, y + 30], [x + q + 55, y + 60], [x + q + 8, y + 120]); } box(x + 63, y, 2, h, '#3a3f41'); });
  return cv;
}

// What hangs on the posts of street signs and in the gates of the 30 zones: each board drawn by us on a cell of the lettering atlas (text.js), as street photos
// show it; plain shapes, no copied picture. Node-safe.
// The text of a post is 'front;back', each side what hangs there from the top down, joined by '+'. A round sign may have its words on one board with it:
// 'noentry:@velo|exceptés' (lines parted by '|'; @velo: a bicycle). '-25': 25 cm left free.
export const PX = 320;                   // drawing pixels to the metre
const BLUE = '#1b4fb4', RED = '#c8101a', WHITE = '#f4f4f0', INK = '#15171a', RIM = '#3c4044', PALE = '#8b9094', GREEN = '#2f9b67';
const ROUND = 0.4, LINE = 0.076, GAP = 0.03;      // (the small format, as in most side streets)

/** 'front;back' as two lists of boards. */
export const panelsOf = (text) => { const [a = '', b = ''] = text.split(';'); return [a, b].map((s) => s.split('+').filter(Boolean)); };
/** The boards alone, of both sides. */
export const boardsOf = (text) => panelsOf(text).flat().filter((c) => c[0] !== '-');
// thirty: what is painted on the green square of a gate (parks.js mark), no board
const BOARDS = { twoway: [0.48, 0.424], collectif: [0.44, 0.6], pdisc: [0.42, 0.84], crossing: [0.47, 0.7], zone30: [0.5, 0.7], zone30p: [0.5, 0.76], bumps: [0.47, 0.42], times: [0.47, 0.19], end30: [0.42, 0.59], oneway: [0.42, 0.42], onewayvelo: [0.42, 0.6], thirty: [0.34, 0.26] };
/** Width and height of a board in metres. */
export function panelSize(code) {
  const [kind, words] = code.split(':');
  return BOARDS[kind] ?? (words ? [ROUND + 0.04, ROUND + 0.05 + LINE * words.split('|').length] : [ROUND, ROUND]);
}
/** Where the boards of one side hang when the uppermost reaches up to `top`: [code, width, height, height of its middle]. */
export function hang(codes, top) {
  let y = top;
  return codes.flatMap((c) => { if (c[0] === '-') { y -= +c.slice(1) / 100; return []; } const [w, h] = panelSize(c), m = y - h / 2; y -= h + GAP; return [[c, w, h, m]]; });
}

const font = (g, px) => { g.font = `bold ${px}px 'Helvetica Neue', Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };
const word = (g, s, x, y, px, maxW, ink) => { font(g, px); g.fillStyle = ink; g.fillText(s, x, y, maxW); };
const dot = (g, x, y, r, ink) => { g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const poly = (g, p, ink) => { g.fillStyle = ink; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const stroke = (g, p, w, ink) => { g.strokeStyle = ink; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
/** A board with its corners rounded off, a dark rim round it. */
function board(g, w, h, face, top = 9, foot = 9, rim = RIM) {
  for (const [d, ink] of [[0, rim], [4, face]]) {
    const a = Math.max(top - d, 1), b = Math.max(foot - d, 1); g.fillStyle = ink; g.beginPath();
    g.moveTo(d, h - d - b); g.lineTo(d, d + a); g.arc(d + a, d + a, a, Math.PI, 1.5 * Math.PI); g.lineTo(w - d - a, d); g.arc(w - d - a, d + a, a, 1.5 * Math.PI, 2 * Math.PI);
    g.lineTo(w - d, h - d - b); g.arc(w - d - b, h - d - b, b, 0, 0.5 * Math.PI); g.lineTo(d + b, h - d); g.arc(d + b, h - d - b, b, 0.5 * Math.PI, Math.PI); g.closePath(); g.fill();
  }
}
function bicycle(g, x, y, s) { // side view, two wheels and a frame
  g.strokeStyle = INK; g.lineWidth = 2.6; for (const d of [-1, 1]) { g.beginPath(); g.arc(x + d * 17 * s, y + 5 * s, 10 * s, 0, 7); g.stroke(); }
  stroke(g, [[x - 17 * s, y + 5 * s], [x - 7 * s, y - 9 * s], [x + 10 * s, y - 9 * s], [x - 1 * s, y + 5 * s], [x - 17 * s, y + 5 * s]], 2.6, INK);
  stroke(g, [[x + 17 * s, y + 5 * s], [x + 8 * s, y - 15 * s], [x + 13 * s, y - 16 * s]], 2.6, INK); stroke(g, [[x - 1 * s, y + 5 * s], [x - 9 * s, y - 14 * s]], 2.6, INK); stroke(g, [[x - 14 * s, y - 14 * s], [x - 4 * s, y - 14 * s]], 3.4, INK);
}
/** The round signs, middle (x, y), radius r. */
const DISC = {
  noentry(g, x, y, r) { dot(g, x, y, r, WHITE); dot(g, x, y, r * 0.95, RED); g.fillStyle = WHITE; g.fillRect(x - r * 0.62, y - r * 0.16, r * 1.24, r * 0.32); },
  noright(g, x, y, r, s = 1) { // an arrow round the corner, struck out
    dot(g, x, y, r, WHITE); dot(g, x, y, r * 0.96, RED); dot(g, x, y, r * 0.76, WHITE);
    const p = (u, v) => [x + s * u * r, y + v * r];
    stroke(g, [p(-0.3, 0.52), p(-0.3, -0.06), p(-0.22, -0.2), p(-0.06, -0.26), p(0.16, -0.26)], r * 0.19, INK); poly(g, [p(0.12, -0.52), p(0.5, -0.26), p(0.12, 0)], INK);
    stroke(g, [p(-0.56, 0.56), p(0.56, -0.56)], r * 0.13, RED);
  },
  noleft(g, x, y, r) { DISC.noright(g, x, y, r, -1); },
  nopark(g, x, y, r) { dot(g, x, y, r, RED); dot(g, x, y, r * 0.78, BLUE); stroke(g, [[x - r * 0.6, y - r * 0.6], [x + r * 0.6, y + r * 0.6]], r * 0.2, RED); },
};
const DRAW = {
  twoway(g, w, h) { // danger: traffic both ways
    const tri = (k) => { const c = [w / 2, h * 0.66]; return [[w / 2, 0], [w, h], [0, h]].map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]); };
    poly(g, tri(1), WHITE); poly(g, tri(0.96), RED); poly(g, tri(0.68), WHITE);
    for (const s of [-1, 1]) { const x = w / 2 + s * 15, a = h * 0.44, b = h * 0.84, [tip, tail] = s < 0 ? [b, a] : [a, b], d = Math.sign(tail - tip); stroke(g, [[x, tail], [x, tip + d * 16]], 8, INK); poly(g, [[x, tip], [x - 11, tip + d * 20], [x + 11, tip + d * 20]], INK); }
  },
  collectif(g, w, h) { // the machine for a whole street: a disc in a frame, its name, an arrow down to it
    board(g, w, h, WHITE, 14, 14, PALE); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(w / 2 - 32, 22, 64, 74);
    poly(g, [[w / 2 - 22, 42], [w / 2 + 22, 42], [w / 2 + 3, 88], [w / 2 - 3, 88]], INK); g.fillStyle = INK; g.fillRect(w / 2 - 22, 32, 44, 5);
    word(g, 'Collectif', w / 2, 128, 33, w - 26, '#6a6e72'); stroke(g, [[w / 2, 158], [w / 2, 206]], 9, INK); stroke(g, [[w / 2 - 19, 190], [w / 2, 212], [w / 2 + 19, 190]], 9, INK);
  },
  pdisc(g, w, h) { // a blue P with the disc, "Collectif", under it the hours on white
    const m = h * 0.47; board(g, w, h, WHITE, 9, 9, PALE); g.fillStyle = BLUE; g.fillRect(4, 4, w - 8, m);
    word(g, 'P', w * 0.36, m * 0.43, 104, w, WHITE); g.fillStyle = WHITE; g.fillRect(w * 0.64, m * 0.36, 34, 34); poly(g, [[w * 0.64 + 8, m * 0.36 + 9], [w * 0.64 + 26, m * 0.36 + 9], [w * 0.64 + 19, m * 0.36 + 27], [w * 0.64 + 15, m * 0.36 + 27]], BLUE);
    word(g, 'Collectif', w / 2, m * 0.87, 26, w - 20, WHITE); word(g, 'Max. 2h', w / 2, m + 28, 29, w - 20, INK);
    g.fillStyle = PALE; for (const [k, v] of [[0, 0.74], [1, 0.8], [2, 0.7], [3, 0.8]]) g.fillRect((w - w * v) / 2, m + 56 + k * 21, w * v, 5); g.fillStyle = INK; g.fillRect(w / 2 - 4, h - 26, 8, 13);
  },
  crossing(g, w, h) { // people cross here: one who walks over stripes, in a white triangle on blue
    board(g, w, h, BLUE, 9, 9, WHITE); const y = h * 0.6; poly(g, [[w / 2, h * 0.09], [w * 0.92, y], [w * 0.08, y]], WHITE);
    for (let i = -3; i < 4; i++) { const x = w / 2 + i * 19; stroke(g, [[x + i * 1.6, y - 7], [x - i * 0.6, y - 30]], 8, INK); }
    const c = w / 2; dot(g, c, h * 0.235, 9, INK); for (const [a, b, d, e, k] of [[c, h * 0.27, c - 2, h * 0.42, 14], [c - 3, h * 0.41, c - 14, h * 0.56, 8], [c - 1, h * 0.41, c + 12, h * 0.56, 8], [c + 2, h * 0.29, c + 17, h * 0.38, 6], [c - 2, h * 0.29, c - 15, h * 0.39, 6]]) stroke(g, [[a, b], [d, e]], k, INK);
  },
  zone30(g, w, h) { // a thin line round the board, set in from its edge
    board(g, w, h, WHITE, 8, 8, PALE); g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.roundRect(9, 13, w - 18, h - 26, 7); g.stroke();
    const y = h * 0.51, r = w * 0.335; word(g, 'ZONE', w / 2, h * 0.19, 28, w - 24, INK); dot(g, w / 2, y, r, RED); dot(g, w / 2, y, r * 0.68, WHITE); word(g, '30', w / 2, y + 3, 50, r * 1.3, INK);
  },
  zone30p(g, w, h) { // the same, and parking in the marked bays only; the badge of the quarter in its corner
    board(g, w, h, WHITE, 8, 8, PALE); g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.roundRect(9, 16, w - 18, h - 32, 7); g.stroke();
    const y = h * 0.475, r = w * 0.335; word(g, 'ZONE', w * 0.44, h * 0.17, 27, w * 0.5, INK); dot(g, w / 2, y, r, RED); dot(g, w / 2, y, r * 0.68, WHITE); word(g, '30', w / 2, y + 3, 50, r * 1.3, INK);
    DISC.nopark(g, w * 0.235, h * 0.835, w * 0.1); word(g, 'Hors cases', w * 0.63, h * 0.84, 20, w * 0.52, INK);
    dot(g, w * 0.84, h * 0.15, w * 0.075, '#4f9fbf'); dot(g, w * 0.84, h * 0.15, w * 0.058, '#dfeef2'); poly(g, [[w * 0.8, h * 0.145], [w * 0.84, h * 0.115], [w * 0.89, h * 0.15]], INK);
  },
  bumps(g, w, h) { // danger: an uneven road
    const c = [w / 2, h * 0.66], tri = (k) => [[w / 2, 0], [w, h], [0, h]].map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]); poly(g, tri(1), WHITE); poly(g, tri(0.97), RED); poly(g, tri(0.66), WHITE);
    const b = h * 0.8, l = w * 0.21; g.fillStyle = INK; g.fillRect(c[0] - l, b - h * 0.05, 2 * l, h * 0.05); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(c[0] + s * l * 0.52, b - h * 0.045, l * 0.48, h * 0.09, 0, Math.PI, 2 * Math.PI); g.fill(); }
  },
  times(g, w, h) { board(g, w, h, WHITE, 3, 3, PALE); word(g, '2 x', w / 2, h * 0.53, 44, w - 20, INK); },      // twice, one after the other
  end30(g, w, h) {
    board(g, w, h, WHITE, 8, 8, PALE); const y = h * 0.52, r = w * 0.38; word(g, 'ZONE', w / 2, h * 0.14, 30, w - 24, INK); dot(g, w / 2, y, r, '#a4a8aa'); dot(g, w / 2, y, r * 0.66, WHITE); word(g, '30', w / 2, y + 3, 48, r * 1.3, INK);
    stroke(g, [[w * 0.07, h * 0.965], [w * 0.93, h * 0.035]], 15, '#43474b');
  },
  oneway(g, w, h) { // a white arrow, its shaft wider at the foot
    board(g, w, h, BLUE, 8, 8, WHITE); const c = w / 2, p = (x, y) => [c + x * w, y * w]; poly(g, [p(0, 0.09), p(0.175, 0.37), p(0.045, 0.35), p(0.085, 0.89), p(-0.085, 0.89), p(-0.045, 0.35), p(-0.175, 0.37)], WHITE);
  },
  onewayvelo(g, w, h) { // the same, and that two-wheelers come the other way: traffic both ways, a bicycle, a moped
    board(g, w, h, WHITE, 8, 8, PALE); g.save(); g.beginPath(); g.rect(0, 0, w, w * 0.97); g.clip(); DRAW.oneway(g, w, w * 1.04); g.restore();
    const y = h - 31, x = w * 0.22, tri = (k) => [[x, y + 4 - 27 * k], [x + 24 * k, y + 4 + 15 * k], [x - 24 * k, y + 4 + 15 * k]]; poly(g, tri(1), RED); poly(g, tri(0.68), WHITE);
    stroke(g, [[x - 3.5, y - 5], [x - 3.5, y + 11]], 2.6, INK); stroke(g, [[x + 3.5, y - 5], [x + 3.5, y + 11]], 2.6, INK); poly(g, [[x - 3.5, y + 13], [x - 7, y + 7], [x, y + 7]], INK); poly(g, [[x + 3.5, y - 7], [x, y - 1], [x + 7, y - 1]], INK);
    bicycle(g, w * 0.54, y + 2, 0.62); bicycle(g, w * 0.84, y + 2, 0.6); g.fillStyle = INK; g.fillRect(w * 0.84 - 8, y - 5, 15, 10);
  },
  thirty(g, w, h) { // brushed on: a pale 3, a dark ring for the 0
    g.strokeStyle = '#bfd3c5'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.17, h * 0.24); g.bezierCurveTo(w * 0.42, h * 0.02, w * 0.54, h * 0.28, w * 0.3, h * 0.47); g.bezierCurveTo(w * 0.62, h * 0.4, w * 0.5, h * 0.86, w * 0.04, h * 0.84); g.stroke();
    dot(g, w * 0.74, h * 0.44, w * 0.23, '#25393a'); dot(g, w * 0.74, h * 0.44, w * 0.11, GREEN); dot(g, w * 0.74, h * 0.44, w * 0.03, '#25393a');
  },
};
const DRAWN = { twoway: 0.8, collectif: 0.8, pdisc: 0.84, crossing: 0.783 };      // (drawn at the size of the normal format, shown at that of the small one)
/** The back of a sign, w × h: its outline alone, dark grey with a bright rim, as street photos show them. face(g): draws its front. */
export function drawBack(g, w, h, face) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), rim = Math.max(w, h) * 0.022; c.width = Math.ceil(w); c.height = Math.ceil(h); face(q); q.globalCompositeOperation = 'source-in';
  q.fillStyle = '#979da0'; q.fillRect(0, 0, w, h); g.drawImage(c, 0, 0); q.fillStyle = '#4d5357'; q.fillRect(0, 0, w, h); g.drawImage(c, rim, rim, c.width - 2 * rim, c.height - 2 * rim);
}
/** One board, drawn at PX to the metre from the origin. */
export function drawPanel(g, code) {
  const [w, h] = panelSize(code).map((v) => v * PX), [kind, words] = code.split(':');
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  if (DRAW[kind]) { const k = DRAWN[kind] ?? 1; g.scale(k, k); DRAW[kind](g, w / k, h / k); g.scale(1 / k, 1 / k); }
  else {
    const r = (ROUND * PX) / 2;
    if (words) board(g, w, h, WHITE, w / 2 - 5, 8);
    DISC[kind](g, w / 2, words ? r + 5 : r, words ? r - 4 : r);
    (words ? words.split('|') : []).forEach((s, i) => { const y = ROUND * PX + 8 + (i + 0.5) * LINE * PX; if (s === '@velo') bicycle(g, w / 2, y, 0.84); else word(g, s, w / 2, y, 22, w - 16, INK); });
  }
  g.restore();
}

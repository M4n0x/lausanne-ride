// Bus close-up texture (our drawing; layout BUS_TEX in format.js): panel seams and grime, the interior behind the side
// windows, the bumper and the tail with their lamps, the driver's cab, the door leaves. 1024² canvas, drawn once.
import { BUS_TEX } from './format.js';

export function createBusDetailTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const px = (m) => (m / BUS_TEX.LEN) * S;                            // metres along the bus → px
  const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  /** clips to a region and gives its canvas box; yv: height (m) → canvas y */
  const region = (B, draw) => {
    const x0 = (B.u0 ?? 0) * S, x1 = (B.u1 ?? 1) * S, top = (1 - B.v1) * S, bot = (1 - B.v0) * S;
    g.save(); g.beginPath(); g.rect(x0, top, x1 - x0, bot - top); g.clip();
    draw({ x0, x1, top, bot, w: x1 - x0, h: bot - top, yv: (y) => bot - ((y - B.y0) / (B.y1 - B.y0)) * (bot - top) });
    g.restore();
  };
  const grad = (y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, col] of stops) q.addColorStop(t, col); return q; };
  fill('#fff', 0, 0, S, S);

  region(BUS_TEX.body, ({ yv, bot, top }) => {
    fill('#ffffff', 0, top, S, bot - top);
    // road film: warm grey towards the skirt and the wheels, a little under the roof edge
    fill(grad(yv(0.3), yv(1.2), [[0, 'rgba(112,102,88,0.55)'], [0.3, 'rgba(136,126,112,0.24)'], [1, 'rgba(160,150,140,0.03)']]), 0, yv(1.2), S, yv(0.3) - yv(1.2));
    fill(grad(yv(3.2), yv(2.95), [[0, 'rgba(110,110,110,0.35)'], [1, 'rgba(110,110,110,0)']]), 0, yv(3.2), S, yv(2.95) - yv(3.2));
    for (let k = 0; k < 1400; k++) fill(`rgba(${90 + rnd() * 40},${80 + rnd() * 30},${70 + rnd() * 20},${0.03 + rnd() * 0.08})`, rnd() * S, yv(0.3 + rnd() * rnd() * 1.2), 1 + rnd() * 2, 1 + rnd() * 1.5);
    for (let k = 0; k < 110; k++) {                                   // rain streaks from the fairing and the sill
      const x = rnd() * S, y = rnd() < 0.5 ? 1.3 : 3.02, len = 0.15 + rnd() * 0.5;
      fill(grad(yv(y), yv(y - len), [[0, 'rgba(96,94,88,0.13)'], [1, 'rgba(96,94,88,0)']]), x, yv(y), 1 + rnd(), yv(y - len) - yv(y));
    }
    for (let m = BUS_TEX.SEAM; m < BUS_TEX.LEN; m += BUS_TEX.SEAM) {
      fill('rgba(40,40,44,0.7)', px(m), yv(1.3), 1, yv(0.3) - yv(1.3));
      fill('rgba(60,60,64,0.45)', px(m * 1.5), yv(3.05), 1, yv(2.46) - yv(3.05));
    }
    for (const y of [0.6, 2.72]) fill('rgba(40,40,44,0.6)', 0, yv(y), S, 1);
    g.strokeStyle = 'rgba(40,40,44,0.6)'; g.lineWidth = 1;
    for (let m = 0.7; m < BUS_TEX.LEN; m += 2.9) g.strokeRect(px(m), yv(0.56), px(0.5), yv(0.38) - yv(0.56));
  });

  // ---- behind the side windows: far-side windows, ceiling, backrests, passengers, stanchions
  const SKIN = [[150, 112, 88], [118, 84, 64], [184, 146, 120], [86, 62, 48], [200, 162, 136]];
  const HAIR = [[28, 22, 18], [70, 52, 36], [120, 116, 110], [40, 30, 24], [96, 70, 40]];
  const CLOTH = [[40, 36, 34], [52, 62, 80], [88, 66, 50], [70, 70, 72], [104, 88, 70], [96, 40, 40], [36, 52, 44]];
  const rgb = (q, k) => `rgb(${q.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const person = (x, yv, sx, yS, yBot, hair = pick(HAIR), cloth = pick(CLOTH)) => {  // yS: shoulder height (m), sx: px per metre across
    const sw = sx * 0.21, skin = pick(SKIN), yH = yS + 0.2, rx = sx * 0.078, ry = yv(yH - 0.11) - yv(yH);
    fill(grad(yv(yS + 0.03), yv(yBot), [[0, rgb(cloth, 1.35)], [0.25, rgb(cloth, 1)], [1, rgb(cloth, 0.5)]]), 0, 0, 0, 0);
    g.beginPath(); g.moveTo(x - sw, yv(yBot)); g.lineTo(x - sw, yv(yS - 0.08));
    g.quadraticCurveTo(x - sw, yv(yS + 0.02), x - sw * 0.45, yv(yS + 0.03)); g.lineTo(x + sw * 0.45, yv(yS + 0.03));
    g.quadraticCurveTo(x + sw, yv(yS + 0.02), x + sw, yv(yS - 0.08)); g.lineTo(x + sw, yv(yBot)); g.closePath(); g.fill();
    fill(rgb(cloth, 0.7), x - sw * 0.15, yv(yS - 0.06), sw * 0.3, yv(yBot) - yv(yS - 0.06));
    fill(rgb(skin, 0.7), x - rx * 0.45, yv(yS + 0.1), rx * 0.9, yv(yS) - yv(yS + 0.1));
    const q = g.createRadialGradient(x - rx * 0.35, yv(yH + 0.04), 1, x, yv(yH), rx * 1.25);
    q.addColorStop(0, rgb(skin, 1.15)); q.addColorStop(0.6, rgb(skin, 0.95)); q.addColorStop(1, rgb(skin, 0.6));
    g.fillStyle = q; g.beginPath(); g.ellipse(x, yv(yH), rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = rgb(hair, 1); g.beginPath(); g.ellipse(x + rx * 0.08, yv(yH + 0.015), rx * 1.04, ry * 1.02, 0, Math.PI * 1.05, Math.PI * 2.5); g.fill();
  };
  region(BUS_TEX.interior, ({ yv, top, bot, h }) => {
    fill(grad(top, bot, [[0, '#74777a'], [0.15, '#85888a'], [0.17, '#4b565d'], [0.6, '#5f6a70'], [0.68, '#2e3235'], [1, '#1b1d1f']]), 0, top, S, h);
    g.filter = 'blur(3px)';
    for (let k = 0; k < 90; k++) { const l = 60 + rnd() * 80; fill(`rgba(${l + rnd() * 25},${l + rnd() * 20},${l},0.45)`, rnd() * S, yv(2.24 - rnd() * 0.3), 8 + rnd() * 50, yv(1.7) - yv(2.2)); }
    g.filter = 'none';
    for (let m = 0.9; m < BUS_TEX.LEN; m += 1.55) fill('rgba(18,19,21,0.95)', px(m), yv(2.27), px(0.09), yv(1.66) - yv(2.27));
    fill('#e6e4da', 0, yv(2.4), S, yv(2.36) - yv(2.4));               // light strip
    fill('rgba(170,170,170,0.8)', 0, yv(2.1), S, 2);                   // grab rail
    const free = [[0.2, 1.7], [4.6, 6.4], [9.7, 11.3]], isFree = (m) => free.some(([a, b]) => m > a && m < b);
    const seat = (m, y1, w, col) => { const x = px(m); g.fillStyle = col; g.beginPath(); g.moveTo(x, yv(1.3)); g.lineTo(x, yv(y1 - 0.06)); g.quadraticCurveTo(x + w * 0.5, yv(y1 + 0.03), x + w, yv(y1 - 0.06)); g.lineTo(x + w * 1.1, yv(1.3)); g.closePath(); g.fill(); };
    for (let m = 0.35; m < BUS_TEX.LEN; m += 0.8) if (!isFree(m)) seat(m + 0.25, 1.5, px(0.1), '#1d2a60');
    for (let m = 0.75; m < BUS_TEX.LEN; m += 0.8) if (!isFree(m) && rnd() > 0.5) person(px(m), yv, px(1), 1.36 + rnd() * 0.06, 1.3);
    for (let m = 0.35; m < BUS_TEX.LEN; m += 0.8) if (!isFree(m)) seat(m, 1.6, px(0.14), '#18224a');
    const pole = (m) => { fill('#a9adb0', px(m), yv(2.4), 3, yv(1.3) - yv(2.4)); fill('#b0202a', px(m) - 1, yv(1.98), 5, 5); };
    for (let m = 0.8; m < BUS_TEX.LEN; m += 1.64) pole(m);
    for (const [a, b] of free) { pole((a + b) / 2); if (rnd() < 0.6) person(px(a + 0.3 + rnd() * (b - a - 0.6)), yv, px(1), 1.5 + rnd() * 0.08, 1.3); }
  });

  // ---- faces: paint, lamps with their reflectors, joints; x in metres to the right as seen from outside
  const BLUE = '#1f3fa8', WHITE = '#e4e5e4';
  const lamp = (x, y, r, inner, ringCol = '#8d9194') => {
    fill(ringCol, 0, 0, 0, 0); g.beginPath(); g.arc(x, y, r * 1.18, 0, 7); g.fillStyle = '#26282a'; g.fill();
    const q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r);
    for (const [t, col] of inner) q.addColorStop(t, col);
    g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  const CHROME = [[0, '#ffffff'], [0.3, '#c9ced2'], [0.55, '#6c7378'], [0.8, '#b9bfc3'], [1, '#3b3f42']], AMBER = [[0, '#ffc070'], [0.6, '#c86a12'], [1, '#6b3405']], RED = [[0, '#ff7a6a'], [0.5, '#b3140f'], [1, '#4d0503']];
  region(BUS_TEX.front, ({ x0, w, yv, top, h }) => {
    const B = BUS_TEX.front, X = (x) => x0 + ((x + B.hw) / (2 * B.hw)) * w, m = w / (2 * B.hw);
    fill(WHITE, x0, top, w, h);
    fill(BLUE, X(0.18), top, w, yv(0.62) - top); fill(BLUE, X(0.18), yv(0.605), w, yv(0.5) - yv(0.605));
    // joints: flap above the bumper, bumper edge, slanted lamp housings
    g.strokeStyle = 'rgba(20,22,26,0.8)'; g.lineWidth = 2;
    const line = (...p) => { g.beginPath(); p.forEach(([x, y], k) => (k ? g.lineTo(X(x), yv(y)) : g.moveTo(X(x), yv(y)))); g.stroke(); };
    line([-1.28, 0.62], [1.28, 0.62]); for (const s of [-1, 1]) line([s * 1.27, 1.36], [s * 0.86, 0.8], [s * 0.86, 0.62]);
    for (const s of [-1, 1]) {
      lamp(X(s * 1.2), yv(1.1), m * 0.036, AMBER);
      lamp(X(s * 1.12), yv(1.0), m * 0.056, CHROME); lamp(X(s * 0.98), yv(0.83), m * 0.05, CHROME);
      g.fillStyle = '#17191b'; g.beginPath(); g.ellipse(X(s * 0.92), yv(0.43), m * 0.11, m * 0.036, 0, 0, 7); g.fill();
      g.fillStyle = '#c9ced2'; g.beginPath(); g.ellipse(X(s * 0.92), yv(0.43), m * 0.075, m * 0.022, 0, 0, 7); g.fill();
    }
    fill(BLUE, X(-0.78), yv(0.98), m * 0.2, m * 0.2);                 // wheelchair sign
    g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.beginPath(); g.arc(X(-0.68), yv(0.86), m * 0.05, 0.2, 4.4); g.stroke();
    g.beginPath(); g.moveTo(X(-0.69), yv(0.95)); g.lineTo(X(-0.68), yv(0.88)); g.lineTo(X(-0.62), yv(0.87)); g.lineTo(X(-0.6), yv(0.81)); g.stroke();
    fill(BLUE, X(-1.12), yv(0.585), m * 0.42, m * 0.14);              // fleet number
    g.fillStyle = '#fff'; g.font = `bold ${m * 0.13}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('854', X(-0.91), yv(0.51));
    fill(grad(yv(0.28), yv(0.75), [[0, 'rgba(70,62,52,0.6)'], [0.4, 'rgba(110,100,86,0.2)'], [1, 'rgba(120,112,100,0)']]), x0, yv(0.75), w, yv(0.28) - yv(0.75));
  });
  region(BUS_TEX.rear, ({ x0, w, yv, top, h }) => {
    const B = BUS_TEX.rear, X = (x) => x0 + ((x + B.hw) / (2 * B.hw)) * w, m = w / (2 * B.hw);
    fill(WHITE, x0, top, w, h);
    g.strokeStyle = 'rgba(20,22,26,0.75)'; g.lineWidth = 1.5; g.strokeRect(X(-1.0), yv(1.38), 2 * m, yv(0.7) - yv(1.38));
    fill('#26282a', X(-0.8), yv(0.86), 1.6 * m, yv(0.74) - yv(0.86));
    for (let k = 0; k < 5; k++) fill('#6b6f72', X(-0.8), yv(0.85 - k * 0.022), 1.6 * m, 1.4);
    fill('#1a1b1d', X(-0.32), yv(0.65), 0.64 * m, yv(0.46) - yv(0.65));
    for (const s of [-1, 1]) {
      lamp(X(s * 1.15), yv(1.12), m * 0.056, RED); lamp(X(s * 1.15), yv(0.96), m * 0.05, AMBER); lamp(X(s * 1.15), yv(0.8), m * 0.05, RED);
      lamp(X(s * 0.97), yv(0.56), m * 0.04, CHROME);
    }
    fill(BLUE, X(0.72), yv(0.62), m * 0.4, m * 0.13);
    g.fillStyle = '#fff'; g.font = `bold ${m * 0.12}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('854', X(0.92), yv(0.55));
    fill(grad(yv(0.28), yv(1.4), [[0, 'rgba(60,54,46,0.72)'], [0.4, 'rgba(100,92,80,0.36)'], [1, 'rgba(120,112,100,0.12)']]), x0, top, w, h);
  });

  // ---- the cab from the front (u along x: the bus's left, where the driver sits, is at the left of the picture)
  region(BUS_TEX.cab, ({ x0, w, yv, top, bot, h }) => {
    const B = BUS_TEX.cab, X = (x) => x0 + ((x + B.hw) / (2 * B.hw)) * w, m = w / (2 * B.hw), cx = X(0);
    fill(grad(top, bot, [[0, '#4a4d50'], [0.25, '#3f4346'], [0.6, '#24272a'], [1, '#121315']]), x0, top, w, h);
    g.filter = 'blur(2px)';
    for (const s of [-1, 1]) {                                        // side windows running back, light strips
      g.fillStyle = '#6d777d'; g.beginPath(); g.moveTo(X(s * 1.25), yv(2.5)); g.lineTo(X(s * 0.3), yv(2.12)); g.lineTo(X(s * 0.3), yv(1.78)); g.lineTo(X(s * 1.25), yv(1.45)); g.fill();
      for (const [a, b] of [[1.0, 0.92], [0.66, 0.61], [0.46, 0.43]]) fill('#24272a', Math.min(X(s * a), X(s * b)), yv(2.45), m * (a - b), yv(1.5) - yv(2.45));
      g.strokeStyle = '#cfcdc2'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(s * 0.7), top); g.lineTo(X(s * 0.14), yv(2.2)); g.stroke();
      for (let k = 5; k >= 0; k--) { const t = k / 6, sw = m * (0.46 - 0.3 * t); fill(k % 2 ? '#1c2754' : '#18214a', s < 0 ? X(-0.3 + 0.1 * t) - sw : X(0.3 - 0.1 * t), yv(1.62 + 0.1 * t), sw, m * (0.42 - 0.2 * t)); }
    }
    fill('#8b969d', cx - m * 0.13, yv(2.08), m * 0.26, m * 0.3);
    g.filter = 'none';
    for (const x of [-0.36, 0.34]) fill('#8d9194', X(x), top, 4, yv(1.3) - top);
    person(X(0.5), yv, m, 1.62, 1.1);
    fill('#1a1c1e', X(-1.06), yv(2.0), m * 0.52, yv(1.2) - yv(2.0));   // driver's seat, driver, wheel
    person(X(-0.8), yv, m * 1.1, 1.72, 1.1, HAIR[1], [34, 44, 74]);
    g.strokeStyle = '#0b0c0d'; g.lineWidth = 7; g.beginPath(); g.ellipse(X(-0.8), yv(1.32), m * 0.24, m * 0.09, 0, 0, 7); g.stroke();
    fill('#0c0d0e', x0, yv(1.24), w, bot - yv(1.24)); fill('#2a2d30', x0, yv(1.25), w, 2);
    fill('#d8d2bf', X(0.72), yv(1.42), m * 0.22, m * 0.15);           // a notice behind the glass
  });

  // ---- door: two leaves with black frames, handrails, a yellow edge on the sill; lying in the texture
  {
    const D = BUS_TEX.door, x0 = D.u0 * S, w = (D.u1 - D.u0) * S, top = (1 - D.v1) * S, h = (D.v1 - D.v0) * S;
    g.save(); g.beginPath(); g.rect(x0, top, w, h); g.clip();
    const X = (y) => x0 + ((y - D.y0) / (D.y1 - D.y0)) * w;
    fill('#08090a', x0, top, w, h);
    for (const k of [0, 1]) {
      const a = top + h * (0.045 + k * 0.48), hh = h * 0.43, q = g.createLinearGradient(X(0.45), 0, X(2.38), 0);
      for (const [t, col] of [[0, '#1c1e20'], [0.3, '#2b2f32'], [0.55, '#59646a'], [0.85, '#4c565c'], [0.9, '#7b7e80'], [1, '#6a6d70']]) q.addColorStop(t, col);
      g.fillStyle = q; g.fillRect(X(0.46), a, X(2.36) - X(0.46), hh);
      g.filter = 'blur(3px)'; for (let j = 0; j < 7; j++) { const l = 60 + rnd() * 60; fill(`rgba(${l},${l},${l},0.4)`, X(1.2 + rnd() * 0.6), a + rnd() * hh, X(0.3 + D.y0) - x0, 6 + rnd() * 24); } g.filter = 'none';
      fill('#a9adb0', X(0.9), a + (k ? 10 : hh - 14), X(1.9) - X(0.9), 4);
    }
    fill('#c9a21a', x0, top, X(0.42) - x0, h);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

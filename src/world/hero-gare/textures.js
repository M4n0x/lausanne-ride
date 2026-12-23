// Canvas textures for the Gare hero (browser only, drawn at load: no download).
//   glazingAtlas(): 1024² colour + roughness + glow atlases for every window type (regions: facade.js GLASS_REGIONS);
//     glow = lit interiors behind the doors and shopfronts (emissive map)
//   glazingTile(): roof glazing (wired glass between bars) with alpha, repeated in metres
//   metalTile(): painted / galvanised sheet: standing seams every 0.5 m, rain streaks, rust spots (4 × 4 m tile)
//   signAtlas(): station clock face (redrawn every 30 s), the lettering on the main hall and the SBB CFF FFS signs
//     (our own drawing: plain sans-serif letters in the brand colours, no logo artwork; ARCHITECTURE §11)
import { GLASS_REGIONS } from './facade.js';

function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

/** Draw into both the colour (c) and roughness (r) contexts. */
function both(c, r, fn) { fn(c, 'c'); fn(r, 'r'); }

export function glazingAtlas() {
  const S = 1024;
  const cc = canvas(S, S), rc = canvas(S, S), gc = canvas(S, S);
  const c = cc.getContext('2d'), r = rc.getContext('2d'), e = gc.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  c.fillStyle = '#20282e'; c.fillRect(0, 0, S, S);
  r.fillStyle = 'rgb(0,18,0)'; r.fillRect(0, 0, S, S);
  const R = GLASS_REGIONS;
  const reg = (k) => { const [x0, y0, x1, y1] = R[k]; return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  // glass base: dark blue-grey with a soft vertical sky gradient and per-pane variation
  const glass = (x, y, w, h, tint = [32, 41, 48]) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `rgb(${tint[0] + 22},${tint[1] + 26},${tint[2] + 30})`);
    g.addColorStop(0.55, `rgb(${tint[0]},${tint[1]},${tint[2]})`);
    g.addColorStop(1, `rgb(${tint[0] - 8},${tint[1] - 8},${tint[2] - 6})`);
    c.fillStyle = g; c.fillRect(x, y, w, h);
    r.fillStyle = 'rgb(0,14,0)'; r.fillRect(x, y, w, h);
  };
  const bar = (x, y, w, h, col, rough = 150) => { c.fillStyle = col; c.fillRect(x, y, w, h); r.fillStyle = `rgb(0,${rough},0)`; r.fillRect(x, y, w, h); };
  const stroke = (path, col, lw, rough = 120) => {
    both(c, r, (g, k) => { g.strokeStyle = k === 'c' ? col : `rgb(0,${rough},0)`; g.lineWidth = lw; g.beginPath(); path(g); g.stroke(); });
  };

  // --- lattice: tall leaded lights (Art Nouveau fish-scale arcs, light lead in the sun) ---
  {
    const { x, y, w, h } = reg('lattice');
    glass(x, y, w, h, [30, 40, 50]);
    // pane tint variation
    for (let j = 0; j < 16; j++) for (let i = 0; i < 4; i++) {
      c.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rnd() * 0.05})`;
      c.fillRect(x + (i * w) / 4, y + (j * h) / 16, w / 4, h / 16);
    }
    const cw = w / 4, rh = h / 16;
    stroke((g) => { for (let i = 1; i < 4; i++) { g.moveTo(x + i * cw, y); g.lineTo(x + i * cw, y + h); } }, '#8f969a', 3);
    stroke((g) => {
      for (let j = 0; j < 16; j++) for (let i = 0; i < 4; i++) {
        const cx = x + (i + 0.5) * cw, cy = y + (j + 1) * rh;
        g.moveTo(cx - cw / 2, cy); g.ellipse(cx, cy, cw / 2, rh * 0.85, 0, Math.PI, 0);
      }
    }, '#9aa1a5', 2.5);
    bar(x, y, w, 10, '#3a3b39'); bar(x, y + h - 10, w, 10, '#3a3b39'); bar(x, y, 10, h, '#3a3b39'); bar(x + w - 10, y, 10, h, '#3a3b39');
    bar(x, y + h * 0.5 - 4, w, 8, '#3a3b39');
  }
  // --- latticeTop: upper lights (2 lights, arcs) ---
  {
    const { x, y, w, h } = reg('latticeTop');
    glass(x, y, w, h, [30, 40, 50]);
    const cw = w / 4, rh = h / 5;
    stroke((g) => { for (let i = 1; i < 4; i++) { g.moveTo(x + i * cw, y); g.lineTo(x + i * cw, y + h); } }, '#8f969a', 3);
    stroke((g) => { for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { const cx = x + (i + 0.5) * cw, cy = y + (j + 1) * rh; g.moveTo(cx - cw / 2, cy); g.ellipse(cx, cy, cw / 2, rh * 0.8, 0, Math.PI, 0); } }, '#9aa1a5', 2.5);
    bar(x, y, w, 12, '#3a3b39'); bar(x, y + h - 12, w, 12, '#3a3b39'); bar(x, y, 12, h, '#3a3b39'); bar(x + w - 12, y, 12, h, '#3a3b39');
    bar(x + w / 2 - 8, y, 16, h, '#9a8f7a', 200); // stone mullion
  }
  // --- sash: painted timber casement windows, transom light (1.3 × 2.5 m) ---
  {
    const { x, y, w, h } = reg('sash');
    glass(x, y, w, h, [28, 35, 41]);
    // some drawn blinds / curtains (lower half lighter fabric)
    c.fillStyle = 'rgba(190,178,150,0.55)'; c.fillRect(x, y + h * 0.26, w, h * 0.16);
    const fr = '#d9d4c8';
    const f = 14, tr = h * 0.24;
    bar(x, y, w, f, fr); bar(x, y + h - f, w, f, fr); bar(x, y, f, h, fr); bar(x + w - f, y, f, h, fr);
    bar(x, y + tr, w, f, fr); bar(x + w / 2 - f / 2, y + tr, f, h - tr, fr);
    for (const k of [1, 2]) { bar(x, y + tr + ((h - tr) * k) / 3, w, 6, fr); }
    bar(x + w / 4 - 3, y + tr, 6, h - tr, fr); bar(x + (3 * w) / 4 - 3, y + tr, 6, h - tr, fr);
    bar(x + w / 2 - 3, y, 6, tr, fr);
  }
  // --- shop: dark metal shopfront, transom band, warm interior ---
  {
    const { x, y, w, h } = reg('shop');
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#4a4036'); g.addColorStop(0.5, '#3a3129'); g.addColorStop(1, '#26211c');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    r.fillStyle = 'rgb(0,20,0)'; r.fillRect(x, y, w, h);
    // interior: shelves, lights, people silhouettes (soft)
    for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(${200 + rnd() * 55},${170 + rnd() * 50},${110 + rnd() * 40},${0.12 + rnd() * 0.15})`; c.fillRect(x + rnd() * w, y + h * (0.3 + rnd() * 0.45), 20 + rnd() * 60, 8 + rnd() * 30); }
    for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(255,240,210,0.6)'; c.fillRect(x + 20 + rnd() * (w - 40), y + h * 0.27, 18, 4); }
    // lit shop interior (emissive): warm, brighter under the ceiling lights
    const ge = e.createLinearGradient(0, y + h * 0.22, 0, y + h);
    ge.addColorStop(0, 'rgb(104,84,56)'); ge.addColorStop(0.5, 'rgb(70,56,38)'); ge.addColorStop(1, 'rgb(34,28,20)');
    e.fillStyle = ge; e.fillRect(x, y + h * 0.22, w, h * 0.78);
    for (let k = 0; k < 5; k++) { e.fillStyle = 'rgb(255,226,170)'; e.fillRect(x + 12 + (k + 0.3) * (w - 24) / 5, y + h * 0.25, 22, 5); }
    // shelves / displays and shoppers against the lit interior (both maps)
    for (let k = 0; k < 7; k++) {
      const sx = x + 8 + rnd() * (w - 40), sw = 14 + rnd() * 36, sy = y + h * (0.45 + rnd() * 0.15), shh = h * 0.3;
      e.fillStyle = 'rgba(0,0,0,0.55)'; e.fillRect(sx, sy, sw, shh);
      c.fillStyle = 'rgba(20,16,12,0.35)'; c.fillRect(sx, sy, sw, shh);
    }
    for (let k = 0; k < 3; k++) { const px = x + 20 + rnd() * (w - 40); e.fillStyle = 'rgba(0,0,0,0.7)'; e.fillRect(px, y + h * 0.5, 9, h * 0.36); e.beginPath(); e.arc(px + 4.5, y + h * 0.48, 6, 0, Math.PI * 2); e.fill(); }
    const fr = '#2c2b29', f = 10;
    const fb = (fx, fy, fw, fh, col = fr) => { bar(fx, fy, fw, fh, col); e.fillStyle = '#000'; e.fillRect(fx, fy, fw, fh); };
    fb(x, y, w, f); fb(x, y + h - f, w, f); fb(x, y, f, h); fb(x + w - f, y, f, h);
    fb(x, y + h * 0.22, w, 8); fb(x + w * 0.5 - 4, y, 8, h); fb(x + w * 0.25 - 3, y + h * 0.22, 6, h * 0.78); fb(x + w * 0.75 - 3, y + h * 0.22, 6, h * 0.78);
    for (let i = 1; i < 6; i++) fb(x + (i * w) / 6 - 2, y, 4, h * 0.22);
    fb(x, y + h - 26, w, 26, '#3b3a37');
  }
  // --- oval oculus: cross mullion ---
  {
    const { x, y, w, h } = reg('oval');
    glass(x, y, w, h, [26, 32, 38]);
    bar(x + w / 2 - 5, y, 10, h, '#c9c4b8'); bar(x, y + h / 2 - 5, w, 10, '#c9c4b8');
  }
  // --- skylight grid ---
  {
    const { x, y, w, h } = reg('skylight');
    glass(x, y, w, h, [70, 82, 88]);
    for (let i = 0; i <= 8; i++) bar(x + (i * w) / 8 - 3, y, 6, h, '#5b6264');
  }
  // --- door: glazed double doors (4 leaves + transom) in bronze frames, the lit concourse behind ---
  {
    const { x, y, w, h } = reg('door');
    // concourse seen through the glass: ceiling with lamps, back wall with a departures board, floor
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#5a5248'); g.addColorStop(0.35, '#7a6a54'); g.addColorStop(0.75, '#5e5040'); g.addColorStop(1, '#3a332b');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(30,34,40,0.9)'; c.fillRect(x + w * 0.3, y + h * 0.36, w * 0.4, h * 0.07); // board
    c.fillStyle = 'rgba(255,200,90,0.9)'; for (let k = 0; k < 4; k++) c.fillRect(x + w * 0.32, y + h * (0.37 + k * 0.015), w * (0.2 + rnd() * 0.15), 3);
    for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(40,36,32,0.55)'; const px = x + 20 + rnd() * (w - 40); c.fillRect(px, y + h * 0.55, 10, h * 0.2); c.beginPath(); c.arc(px + 5, y + h * 0.54, 6, 0, Math.PI * 2); c.fill(); }
    // sky reflection: two soft diagonal sheens
    for (const [a, b] of [[0.1, 0.35], [0.55, 0.72]]) {
      const sg = c.createLinearGradient(x + w * a, y, x + w * b, y + h * 0.5);
      sg.addColorStop(0, 'rgba(200,215,230,0)'); sg.addColorStop(0.5, 'rgba(200,215,230,0.22)'); sg.addColorStop(1, 'rgba(200,215,230,0)');
      c.fillStyle = sg; c.fillRect(x, y, w, h);
    }
    r.fillStyle = 'rgb(0,16,0)'; r.fillRect(x, y, w, h);
    // emissive: the lit hall behind the glass
    const ge = e.createLinearGradient(0, y, 0, y + h);
    ge.addColorStop(0, 'rgb(70,60,46)'); ge.addColorStop(0.35, 'rgb(130,108,76)'); ge.addColorStop(0.8, 'rgb(96,78,54)'); ge.addColorStop(1, 'rgb(46,38,28)');
    e.fillStyle = ge; e.fillRect(x, y, w, h);
    for (let k = 0; k < 4; k++) { e.fillStyle = 'rgb(255,230,180)'; e.fillRect(x + (k + 0.5) * w / 4 - 10, y + h * 0.24, 20, 6); }
    e.fillStyle = 'rgb(255,190,80)'; e.fillRect(x + w * 0.32, y + h * 0.37, w * 0.34, h * 0.05);
    // bronze frames: outer frame, 4 leaves, transom, kick plates, push bars
    const fr = '#6b5638', f = 14;
    const frame = (fx, fy, fw, fh) => { bar(fx, fy, fw, fh, fr, 110); e.fillStyle = '#000'; e.fillRect(fx, fy, fw, fh); };
    frame(x, y, w, f); frame(x, y + h - f, w, f); frame(x, y, f, h); frame(x + w - f, y, f, h);
    for (const k of [1, 2, 3]) frame(x + (k * w) / 4 - (k === 2 ? 9 : 5), y + h * 0.2, k === 2 ? 18 : 10, h * 0.8);
    frame(x, y + h * 0.2 - 8, w, 16); // transom bar
    for (const k of [1, 2]) frame(x + (k * w) / 3 - 4, y, 8, h * 0.2); // transom mullions
    for (let k = 0; k < 4; k++) {
      const lx = x + (k * w) / 4;
      frame(lx, y + h - 70, w / 4, 56); // kick plate
      bar(lx + (k % 2 ? 14 : w / 4 - 22), y + h * 0.58, 8, h * 0.12, '#c8b48a', 60); // push bar (brass)
    }
  }
  // --- glazing (lantern / marquee glass seen opaque): wired glass with bars ---
  {
    const { x, y, w, h } = reg('glazing');
    glass(x, y, w, h, [110, 118, 116]);
    for (let i = 0; i <= 6; i++) bar(x + (i * w) / 6 - 3, y, 6, h, '#4b524f');
  }
  return { color: cc, rough: rc, glow: gc };
}

/** Metal tile (4 × 4 m, 256²): mid-grey so the vertex colours keep their tone; seams along V (down the slope). */
export function metalTile() {
  const W = 256, cv = canvas(W, W), c = cv.getContext('2d');
  c.fillStyle = 'rgb(214,214,214)'; c.fillRect(0, 0, W, W);
  // panel tone (each 0.5 m tray slightly different)
  for (let i = 0; i < 8; i++) { const t = 200 + Math.round(rnd() * 28); c.fillStyle = `rgb(${t},${t},${t})`; c.fillRect(i * 32, 0, 32, W); }
  // rain streaks down the slope and dirt
  for (let k = 0; k < 70; k++) {
    const x = rnd() * W, y = rnd() * W, len = 30 + rnd() * 160, a = 0.05 + rnd() * 0.12;
    const g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(40,36,30,${a})`); g.addColorStop(1, 'rgba(40,36,30,0)');
    c.fillStyle = g; c.fillRect(x, y, 1 + rnd() * 3, len);
    if (y + len > W) { c.fillStyle = g; c.fillRect(x, y - W, 1 + rnd() * 3, len); }
  }
  for (let k = 0; k < 10; k++) { c.fillStyle = `rgba(120,70,40,${0.06 + rnd() * 0.08})`; c.beginPath(); c.arc(rnd() * W, rnd() * W, 3 + rnd() * 9, 0, Math.PI * 2); c.fill(); }
  // standing seams: a light ridge with a dark shadow line
  for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(i * 32, 0, 2, W); c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(i * 32 + 2, 0, 2, W); }
  return cv;
}

/** Roof glazing tile (one bay 0.6 m between bars; alpha: glass 0.4, bars 1). */
export function glazingTile() {
  const W = 64, H = 64, cv = canvas(W, H), c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  c.fillStyle = 'rgba(92,106,110,0.4)'; c.fillRect(0, 0, W, H); // dark translucent wired glass
  for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(80,86,82,${0.05 + rnd() * 0.12})`; c.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 8, 1 + rnd() * 3); } // grime
  c.fillStyle = 'rgba(56,62,60,1)'; c.fillRect(0, 0, 6, H); c.fillRect(W - 2, 0, 2, H);
  return cv;
}

export const SIGN_REGIONS = {
  clock: [0, 0, 256, 256], sbbBox: [256, 0, 384, 128], sbbText: [384, 0, 1024, 128], hallText: [0, 256, 1024, 352],
};
/** Sign atlas 1024 × 512 (alpha-tested). drawClock(date) refreshes the clock face. */
export function signAtlas() {
  const cv = canvas(1024, 512), c = cv.getContext('2d');
  c.clearRect(0, 0, 1024, 512);
  // SBB red box (plain: we do not draw the logo)
  c.fillStyle = '#d6171f'; c.fillRect(260, 4, 120, 120);
  c.fillStyle = '#ffffff'; c.fillRect(290, 58, 60, 12);
  // white letters
  c.fillStyle = '#f4f4f2';
  c.font = 'bold 104px Helvetica, Arial, sans-serif'; c.textBaseline = 'middle';
  c.fillText('SBB CFF FFS', 392, 66, 624);
  c.font = '80px Helvetica, Arial, sans-serif';
  // applied letters: light metal with a dark cast-shadow edge so they read against the sandstone
  c.textAlign = 'center';
  c.fillStyle = 'rgba(40,34,26,0.85)'; c.fillText('Lausanne Capitale Olympique', 516, 309, 1000);
  c.fillStyle = '#f4f2ec'; c.fillText('Lausanne Capitale Olympique', 512, 304, 1000);
  c.textAlign = 'left';
  const drawClock = (date) => {
    const cx = 128, cy = 128, R = 124;
    c.clearRect(0, 0, 256, 256);
    c.fillStyle = '#2b2b2b'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f7f6f2'; c.beginPath(); c.arc(cx, cy, R - 9, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1b1b1b';
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 2, big = k % 5 === 0;
      c.save(); c.translate(cx, cy); c.rotate(a);
      if (big) c.fillRect(-4, -(R - 14), 8, 26); else c.fillRect(-1.5, -(R - 14), 3, 8);
      c.restore();
    }
    const h = date.getHours() % 12, m = date.getMinutes();
    const hand = (a, len, w) => { c.save(); c.translate(cx, cy); c.rotate(a); c.fillRect(-w / 2, -len, w, len + 18); c.restore(); };
    hand(((h + m / 60) / 12) * Math.PI * 2, 66, 11);
    hand((m / 60) * Math.PI * 2, 98, 8);
  };
  return { canvas: cv, drawClock };
}

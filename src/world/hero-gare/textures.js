// Canvas textures for the Gare hero (browser only, drawn at load: no download).
//   glazingAtlas(): 1024² colour + roughness + glow atlases for every window type (regions: facade.js GLASS_REGIONS);
//     glow = lit interiors behind the doors and shopfronts (emissive map)
//   glazingTile(): roof glazing (wired glass between bars) with alpha, repeated in metres
//   metalTile(): painted / galvanised sheet: standing seams every 0.5 m, rain streaks, rust spots (4 × 4 m tile)
//   signAtlas(): station clock face (redrawn every 30 s), the lettering on the main hall and the SBB CFF FFS signs
//     (our own drawing: plain sans-serif letters in the brand colours, no logo artwork; ARCHITECTURE §11)
import { GLASS_REGIONS, SIGN_REGIONS, SIGN_SIZE } from './facade.js';
import { drawQuays } from './quay-pictures.js';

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

  // --- lattice: the tall leaded lights of the hall and of pavilion c (four rows of 0.52 m, a heavy bar on top): a strip of oblong panes on both sides, between them in every row
  // an arch and half a scale in each upper corner ---
  const LEAD = '#22262a', panes = (x, y, w, h, m, n, lo = 0.03, hi = 0.06) => { for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '190,215,245' : '0,0,0'},${lo + rnd() * hi})`; c.fillRect(x + (i * w) / m, y + (j * h) / n, w / m, h / n); } };
  {
    const { x, y, w, h } = reg('lattice'), rh = h / 4, k = w / 256, a = 42 * k, m = x + w / 2, r0 = 43 * k;
    for (let j = 0; j < 4; j++) { glass(x, y + j * rh, w, rh, [70, 88, 112]); panes(x, y + j * rh, w, rh, 3, 2); }
    stroke((g) => {
      for (const q of [x + a, x + w - a]) { g.moveTo(q, y); g.lineTo(q, y + h); }
      for (let j = 0; j < 4; j++) {
        const t = y + j * rh, f = t + rh, c0 = t + rh * 0.6;
        g.moveTo(x + a, t); g.lineTo(x + w - a, t); g.moveTo(x, t + rh * 0.5); g.lineTo(x + a, t + rh * 0.5); g.moveTo(x + w - a, t + rh * 0.5); g.lineTo(x + w, t + rh * 0.5);
        g.moveTo(m - r0, f); g.lineTo(m - r0, c0); g.ellipse(m, c0, r0, rh * 0.4 - 3, 0, Math.PI, 2 * Math.PI); g.lineTo(m + r0, f);
        g.moveTo(x + a, t); g.ellipse(x + a, c0, m - r0 - x - a, rh * 0.6, 0, -Math.PI / 2, 0); g.moveTo(x + w - a, t); g.ellipse(x + w - a, c0, m - r0 - x - a, rh * 0.6, 0, -Math.PI / 2, -Math.PI, true);
      }
    }, LEAD, 5.5);
    bar(x, y, w, 7, LEAD); bar(x, y + h - 7, w, 7, LEAD); bar(x, y, 7, h, LEAD); bar(x + w - 7, y, 7, h, LEAD);
  }
  // --- latticeTop: one light of the upper row (0.5 × 2.3 m): scales and straight panes in turn ---
  {
    const { x, y, w, h } = reg('latticeTop'), rh = h / 5, m = x + w / 2;
    glass(x, y, w, h, [66, 84, 108]); panes(x, y, w, h, 2, 5);
    stroke((g) => {
      for (let j = 0; j < 5; j++) { const t = y + j * rh, f = t + rh; g.moveTo(x, t); g.lineTo(x + w, t); if (j % 2) { g.moveTo(m, t); g.lineTo(m, f); continue; }
        for (const q of [-1, 1]) { g.moveTo(m + q * 18, f); g.lineTo(m + q * 18, t + rh * 0.62); g.ellipse(m + q * (18 + 88), t + rh * 0.62, 88, rh * 0.58, 0, q > 0 ? Math.PI : 0, q > 0 ? 1.5 * Math.PI : -0.5 * Math.PI, q < 0); } }
    }, LEAD, 11);
    bar(x, y, w, 12, LEAD); bar(x, y + h - 12, w, 12, LEAD); bar(x, y, 16, h, LEAD); bar(x + w - 16, y, 16, h, LEAD);
  }
  // --- grid: windows of the two western pavilions (1.1 × 2.25 m of them): fine dark iron, a stout bar on top ---
  {
    const { x, y, w, h } = reg('grid'), n = 4, m = 6;
    glass(x, y, w, h, [58, 68, 74]); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const t = rnd(); c.fillStyle = t < 0.45 ? `rgba(150,158,155,${0.08 + rnd() * 0.16})` : `rgba(8,12,16,${0.05 + rnd() * 0.25})`; c.fillRect(x + (i * w) / n, y + (j * h) / m, w / n, h / m); }
    for (let i = 1; i < n; i++) bar(x + (i * w) / n - 3, y, 6, h, '#26282a'); for (let j = 1; j < m; j++) bar(x, y + (j * h) / m - 3, w, 6, '#26282a');
    bar(x, y, w, 15, '#232527'); bar(x, y + h - 5, w, 5, '#232527'); bar(x, y, 12, h, '#232527'); bar(x + w - 12, y, 12, h, '#232527');
  }
  // --- casement: wooden windows of the main floor and the mezzanine (1.1 × 1.4 m): two leaves with a cross bar, thin curtains ---
  {
    const { x, y, w, h } = reg('casement'), fr = '#7a563b', dark = '#553a27', f = 15;
    glass(x, y, w, h, [48, 58, 66]); c.fillStyle = 'rgba(205,198,180,0.32)'; c.fillRect(x, y + h * 0.36, w * 0.5, h * 0.64); c.fillStyle = 'rgba(205,198,180,0.2)'; c.fillRect(x + w * 0.5, y + h * 0.3, w * 0.5, h * 0.7);
    for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(60,56,48,${0.05 + rnd() * 0.09})`; c.fillRect(x + (i * w) / 14, y + h * 0.33, 5, h * 0.67); }
    const wood = (a, b, p, q) => { bar(a, b, p, q, fr, 170); c.fillStyle = dark; if (p > q) c.fillRect(a, b + q - 3, p, 3); else c.fillRect(a + p - 3, b, 3, q); };
    wood(x, y, w, f); wood(x, y + h - f - 4, w, f + 4); wood(x, y, f, h); wood(x + w - f, y, f, h); wood(x + w / 2 - 13, y, 26, h); wood(x + f, y + h * 0.36, w / 2 - f - 13, 8); wood(x + w / 2 + 13, y + h * 0.36, w / 2 - f - 13, 8);
  }
  // --- fan: small panes in dark wood under the vault of the middle arch (5.6 × 2.6 m) ---
  {
    const { x, y, w, h } = reg('fan'), fr = '#46301f';
    glass(x, y, w, h, [44, 46, 44]); panes(x, y, w, h, 12, 6, 0.04, 0.12);
    const ge = e.createLinearGradient(0, y, 0, y + h); ge.addColorStop(0, 'rgb(40,33,22)'); ge.addColorStop(1, 'rgb(92,74,48)'); e.fillStyle = ge; e.fillRect(x, y, w, h);
    const wood = (a, b, p, q) => { bar(a, b, p, q, fr, 170); e.fillStyle = '#000'; e.fillRect(a, b, p, q); };
    for (let i = 0; i <= 12; i++) wood(x + (i * w) / 12 - (i % 4 ? 2 : 4), y, i % 4 ? 4 : 8, h); for (let j = 0; j <= 6; j++) wood(x, y + (j * h) / 6 - (j % 3 ? 2 : 4), w, j % 3 ? 4 : 8);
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
  // --- shop: wooden shopfront with a band of small panes on top, warm inside ---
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
    const fr = '#4a3020', f = 10;
    const fb = (fx, fy, fw, fh, col = fr) => { bar(fx, fy, fw, fh, col); e.fillStyle = '#000'; e.fillRect(fx, fy, fw, fh); };
    fb(x, y, w, f); fb(x, y + h - f, w, f); fb(x, y, f, h); fb(x + w - f, y, f, h);
    fb(x, y + h * 0.22, w, 8); fb(x + w * 0.5 - 4, y, 8, h); fb(x + w * 0.25 - 3, y + h * 0.22, 6, h * 0.78); fb(x + w * 0.75 - 3, y + h * 0.22, 6, h * 0.78);
    for (let i = 1; i < 6; i++) fb(x + (i * w) / 6 - 2, y, 4, h * 0.22);
    fb(x, y + h - 26, w, 26, '#3d281b');
  }
  // --- oval oculus: cross mullion ---
  {
    const { x, y, w, h } = reg('oval');
    glass(x, y, w, h, [92, 108, 120]);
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

/** Signs, notices and posters of the entrance halls and the platform: our own drawings, no names of firms. */
function smallSigns(c) {
  const reg = (k) => { const [x, y, X, Y] = SIGN_REGIONS[k]; return [x, y, X - x, Y - y]; }, fill = (k, col) => { const r = reg(k); c.fillStyle = col; c.fillRect(...r); return r; };
  const text = (t, x, y, size, col, { bold = true, align = 'left' } = {}) => { c.fillStyle = col; c.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); c.textAlign = 'left'; };
  const arrow = (x, y, l, dx, dy) => { c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(x - dx * l, y - dy * l); c.lineTo(x + dx * l, y + dy * l); for (const k of [-1, 1]) { c.moveTo(x + dx * l, y + dy * l); c.lineTo(x + dx * l * 0.15 + k * dy * l * 0.75, y + dy * l * 0.15 + k * dx * l * 0.75); } c.stroke(); };
  const box = (x, y, w, t) => { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.strokeRect(x, y - w / 2, w, w); text(t, x + w / 2, y + 2, w * 0.72, '#fff', { align: 'center' }); };
  const NAVY = '#2a3170'; let r = fill('track', NAVY);                                                                          // straight on: tracks 1 and 70
  arrow(r[0] + 36, r[1] + 36, 20, 0, -1); box(r[0] + 86, r[1] + 36, 46, '1'); box(r[0] + 142, r[1] + 36, 46, '70');
  r = fill('services', NAVY); { const y = r[1] + 36, x = r[0]; c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 50, y, 21, 0, 7); c.fill(); text('i', x + 50, y + 2, 34, NAVY, { align: 'center' });      // information, lockers, meeting point, tickets, track 9
    c.fillStyle = '#fff'; c.fillRect(x + 100, y - 12, 44, 30); c.fillRect(x + 114, y - 20, 16, 4); c.fillRect(x + 114, y - 20, 4, 9); c.fillRect(x + 126, y - 20, 4, 9);
    for (const [q, z] of [[186, -8], [206, -8]]) { c.beginPath(); c.arc(x + q, y + z - 6, 6, 0, 7); c.fill(); c.fillRect(x + q - 6, y + z + 2, 12, 20); } c.fillRect(x + 252, y - 20, 24, 32); c.fillRect(x + 268, y - 10, 24, 32);
    box(x + 330, y, 44, '9'); arrow(x + 416, y, 18, 1, 0); }
  r = fill('visitor', '#ecebe6'); text('VISITOR CENTER', r[0] + r[2] / 2, r[1] + 21, 28, '#4a4a48', { align: 'center' });
  r = fill('info', NAVY); c.fillStyle = '#fff'; c.beginPath(); c.arc(r[0] + 20, r[1] + 20, 13, 0, 7); c.fill(); text('i', r[0] + 20, r[1] + 21, 21, NAVY, { align: 'center' });
  r = fill('cafe', '#3a2a20'); text('CAFÉ · BAR', r[0] + r[2] / 2, r[1] + 19, 25, '#f2e6cf', { align: 'center' });
  r = fill('station', NAVY); text('Lausanne', r[0] + r[2] / 2, r[1] + 19, 28, '#fff', { align: 'center' });
  r = fill('flowers', '#f1efe8'); text('FLEURS', r[0] + r[2] / 2, r[1] + 19, 26, '#3f7a3a', { align: 'center' });
  r = fill('bakery', '#7a1f22'); text('BOULANGERIE', r[0] + r[2] / 2, r[1] + 19, 25, '#f6ead2', { align: 'center' });
  // yellow sheet of the departures: heads of the hours and their lines
  r = fill('departures', '#f2cf2b'); c.fillStyle = '#1d1d1b'; c.fillRect(r[0] + 6, r[1] + 5, 46, 7); for (let k = 0; k < 4; k++) { const x = r[0] + 6 + k * 23; for (let j = 0; j < 26; j++) { const y = r[1] + 18 + j * 4.1; if (j % 7 === 0) { c.fillStyle = '#1d1d1b'; c.fillRect(x, y, 20, 3); } else { c.fillStyle = 'rgba(29,29,27,0.62)'; c.fillRect(x, y, 5, 1.6); c.fillRect(x + 7, y, 6 + rnd() * 8, 1.6); } } }
  // plan of the town: pale ground, streets, the lake at the bottom
  r = fill('map', '#ebe7d8'); c.save(); c.beginPath(); c.rect(...r); c.clip(); c.fillStyle = '#9cc4dd'; c.beginPath(); c.moveTo(r[0], r[1] + 104); c.quadraticCurveTo(r[0] + 50, r[1] + 92, r[0] + 100, r[1] + 110); c.lineTo(r[0] + 100, r[1] + 128); c.lineTo(r[0], r[1] + 128); c.fill();
  for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(132,170,104,0.75)'; c.fillRect(r[0] + rnd() * 88, r[1] + 8 + rnd() * 80, 5 + rnd() * 12, 4 + rnd() * 9); } c.strokeStyle = '#fff'; for (let k = 0; k < 16; k++) { c.lineWidth = 1 + rnd() * 2; c.beginPath(); const y = r[1] + rnd() * 100; c.moveTo(r[0], y); c.bezierCurveTo(r[0] + 30, y + rnd() * 40 - 20, r[0] + 60, y + rnd() * 40 - 20, r[0] + 100, y + rnd() * 50 - 25); c.stroke(); } c.strokeStyle = '#c8372f'; c.lineWidth = 2; c.beginPath(); c.moveTo(r[0], r[1] + 70); c.quadraticCurveTo(r[0] + 50, r[1] + 58, r[0] + 100, r[1] + 66); c.stroke(); c.restore(); c.fillStyle = '#b3282d'; c.fillRect(r[0], r[1], 100, 7);
  // two posters: a sail on the lake in the evening, mountains with a small red train
  r = reg('lake'); { const g = c.createLinearGradient(0, r[1], 0, r[1] + 128); g.addColorStop(0, '#f0b56a'); g.addColorStop(0.5, '#f4dcb0'); g.addColorStop(0.52, '#4f86a8'); g.addColorStop(1, '#1f4a6e'); c.fillStyle = g; c.fillRect(...r); c.fillStyle = '#5b6f8c'; c.beginPath(); c.moveTo(r[0], r[1] + 66); c.lineTo(r[0] + 24, r[1] + 44); c.lineTo(r[0] + 44, r[1] + 58); c.lineTo(r[0] + 72, r[1] + 38); c.lineTo(r[0] + 108, r[1] + 62); c.lineTo(r[0] + 108, r[1] + 66); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(r[0] + 56, r[1] + 56); c.lineTo(r[0] + 56, r[1] + 92); c.lineTo(r[0] + 34, r[1] + 92); c.fill(); c.fillRect(r[0] + 32, r[1] + 94, 34, 4); }
  r = reg('alps'); { const g = c.createLinearGradient(0, r[1], 0, r[1] + 160); g.addColorStop(0, '#2f6fa8'); g.addColorStop(0.6, '#bcd9ea'); c.fillStyle = g; c.fillRect(...r); c.fillStyle = '#e9eef0'; c.beginPath(); c.moveTo(r[0], r[1] + 96); c.lineTo(r[0] + 34, r[1] + 34); c.lineTo(r[0] + 52, r[1] + 64); c.lineTo(r[0] + 72, r[1] + 44); c.lineTo(r[0] + 102, r[1] + 92); c.lineTo(r[0] + 102, r[1] + 110); c.lineTo(r[0], r[1] + 110); c.fill(); c.fillStyle = '#46713f'; c.fillRect(r[0], r[1] + 104, 102, 56); c.fillStyle = '#c4221f'; c.fillRect(r[0] + 14, r[1] + 122, 66, 11); c.fillStyle = '#f3f1ea'; for (let k = 0; k < 6; k++) c.fillRect(r[0] + 18 + k * 10, r[1] + 124, 6, 4); }
  // front of a ticket machine: lit strip, screen, keys, slots
  r = fill('ticket', '#c9cdd0'); c.fillStyle = '#2a3170'; c.fillRect(r[0], r[1], 100, 16); c.fillStyle = '#f5f6f4'; c.fillRect(r[0] + 6, r[1] + 4, 88, 8); c.fillStyle = '#c4221f'; c.fillRect(r[0] + 8, r[1] + 24, 84, 60); c.fillStyle = '#dfe9f2'; c.fillRect(r[0] + 14, r[1] + 32, 56, 42); c.fillStyle = '#6d86a8'; for (let k = 0; k < 4; k++) c.fillRect(r[0] + 18, r[1] + 37 + k * 9, 48, 5); c.fillStyle = '#26292c'; c.fillRect(r[0] + 76, r[1] + 34, 12, 18); c.fillRect(r[0] + 76, r[1] + 58, 12, 5); c.fillRect(r[0] + 14, r[1] + 94, 30, 6); c.fillRect(r[0] + 56, r[1] + 92, 28, 18); c.fillRect(r[0] + 14, r[1] + 108, 26, 4); c.fillStyle = '#8b9094'; c.fillRect(r[0], r[1] + 128, 100, 32);
}
/** Sign atlas (alpha-tested). Its lower two thirds, the signs of the platforms, are drawn with quays() before one can read them; drawClock(date) refreshes the clock face, drawn on a canvas of its own (`dial`). */
export function signAtlas() {
  const cv = canvas(...SIGN_SIZE), c = cv.getContext('2d'), dial = canvas(256, 256), q = dial.getContext('2d');
  c.clearRect(0, 0, ...SIGN_SIZE);
  // SBB: red panel (plain: we do not draw the logo)
  c.fillStyle = '#d6171f'; c.fillRect(256, 0, 308, 128);
  c.fillStyle = '#ffffff'; c.fillRect(350, 58, 120, 13);
  // white letters standing on the glass roof of the wings
  c.fillStyle = '#f4f4f2';
  c.font = 'bold 124px Helvetica, Arial, sans-serif'; c.textBaseline = 'middle';
  c.fillText('SBB CFF FFS', 8, 452, 1008);
  c.font = 'bold 92px Helvetica, Arial, sans-serif';
  // applied letters: white with a dark cast-shadow edge so they read against the sandstone
  c.textAlign = 'center';
  c.fillStyle = 'rgba(40,34,26,0.85)'; c.fillText('Lausanne Capitale Olympique', 515, 308, 1008);
  c.fillStyle = '#fbfaf5'; c.fillText('Lausanne Capitale Olympique', 512, 304, 1008);
  c.textAlign = 'left';
  smallSigns(c);
  const drawClock = (date) => {
    const cx = 128, cy = 128, R = 135;                 // (radius of a face without a rim: the ring of metal round it is part of the building)
    q.clearRect(0, 0, 256, 256);
    q.fillStyle = '#f7f6f2'; q.beginPath(); q.arc(cx, cy, 127, 0, Math.PI * 2); q.fill();
    q.fillStyle = '#1b1b1b';
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * Math.PI * 2, big = k % 5 === 0;
      q.save(); q.translate(cx, cy); q.rotate(a);
      if (big) q.fillRect(-4, -(R - 14), 8, 26); else q.fillRect(-1.5, -(R - 14), 3, 8);
      q.restore();
    }
    const h = date.getHours() % 12, m = date.getMinutes();
    const hand = (a, len, w) => { q.save(); q.translate(cx, cy); q.rotate(a); q.fillRect(-w / 2, -len, w, len + 18); q.restore(); };
    hand(((h + m / 60) / 12) * Math.PI * 2, 66, 11);
    hand((m / 60) * Math.PI * 2, 98, 8);
    c.clearRect(0, 0, 256, 256); c.drawImage(dial, 0, 0);
  };
  return { canvas: cv, dial, drawClock, quays: () => drawQuays(c) };
}

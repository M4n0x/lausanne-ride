// hero-flon textures drawn at load time (browser only, canvas 2D) — our own drawings after the reference photos:
//   paintAtlas(): the MAD murals (south, east, west, north façades), the MAD canopy fascia, "Port Franc"
//                 lettering, the "QUARTIER DU FLON" strip and a white block for plain painted surfaces
//   laceTile():   the Pépinières aluminium lace (tileable Voronoi web, alpha = metal), 3 m per tile
// Owner: hero-flon agent. Layout in layout.js (REGION); the white texel is kit.js WHITE_UV.
import { ATLAS, REGION } from './layout.js';
import { logo as metroLogo, NAVY as METRO_NAVY } from '../metro/signs.js';

/** Small seeded PRNG */
function prng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Region drawing context: metres → canvas px. Wall u ∈ [0, L] (left → right as seen), y ∈ [0, H] up. */
function wallCtx(g, r, L, H) {
  const sx = (r[2] - r[0]) / L, sy = (r[3] - r[1]) / H;
  return {
    X: (u) => r[0] + u * sx, Y: (y) => r[3] - y * sy, sx, sy,
    clip() { g.save(); g.beginPath(); g.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]); g.clip(); },
    unclip() { g.restore(); },
  };
}

function dots(g, W, rand, n, u0, u1, y0, y1, rmin, rmax, cols) {
  for (let i = 0; i < n; i++) {
    const u = u0 + rand() * (u1 - u0), y = y0 + rand() * (y1 - y0), r = rmin + rand() * (rmax - rmin);
    g.fillStyle = cols[Math.floor(rand() * cols.length)];
    g.beginPath(); g.ellipse(W.X(u), W.Y(y), r * W.sx, r * W.sy * (0.8 + rand() * 0.4), rand() * 3, 0, Math.PI * 2); g.fill();
  }
}

/** Vertical lettering reading bottom → top, centred on u, from y0 over a length len (metres). */
function vText(g, W, text, u, y0, len, cap, col, font = '900') {
  g.save();
  g.translate(W.X(u), W.Y(y0));
  g.rotate(-Math.PI / 2);
  g.scale(1, W.sx / W.sy); // keep glyph proportions in metres
  const px = cap * W.sy * 1.35;
  g.font = `${font} ${px}px "Helvetica Neue", Arial, sans-serif`;
  g.textBaseline = 'middle';
  g.fillStyle = col;
  const w = g.measureText(text).width;
  const sp = Math.max(0, (len * W.sy - w) / Math.max(1, text.length - 1));
  let x = 0;
  for (const ch of text) { g.fillText(ch, x, 0); x += g.measureText(ch).width + sp; }
  g.restore();
}

/** Soft vertical grime streaks + base dirt over a wall region. */
function weather(g, W, L, H, rand, k = 1) {
  for (let i = 0; i < 40 * k; i++) {
    const u = rand() * L, y = H * (0.2 + rand() * 0.8), len = 0.8 + rand() * 3;
    const grd = g.createLinearGradient(0, W.Y(y), 0, W.Y(y - len));
    grd.addColorStop(0, 'rgba(70,64,60,0.10)'); grd.addColorStop(1, 'rgba(70,64,60,0)');
    g.fillStyle = grd; g.fillRect(W.X(u), W.Y(y), Math.max(1, (0.05 + rand() * 0.2) * W.sx), len * W.sy);
  }
  const grd = g.createLinearGradient(0, W.Y(0), 0, W.Y(1.2));
  grd.addColorStop(0, 'rgba(60,55,50,0.28)'); grd.addColorStop(1, 'rgba(60,55,50,0)');
  g.fillStyle = grd; g.fillRect(W.X(0), W.Y(1.2), L * W.sx, 1.2 * W.sy);
}

function madSouth(g) {
  const L = 15.5, H = 14.5, W = wallCtx(g, REGION.madS, L, H), rand = prng(11);
  W.clip();
  const bg = g.createLinearGradient(W.X(0), 0, W.X(L), 0);
  bg.addColorStop(0, '#f6f2f2'); bg.addColorStop(0.55, '#f2e6ea'); bg.addColorStop(1, '#eed9e1');
  g.fillStyle = bg; g.fillRect(W.X(0), W.Y(H), L * W.sx, H * W.sy);
  // pale pink washes
  g.fillStyle = 'rgba(232,170,196,0.35)';
  g.beginPath(); g.ellipse(W.X(12.5), W.Y(9.5), 3.5 * W.sx, 5 * W.sy, 0.3, 0, Math.PI * 2); g.fill();
  // pink circle with a dotted ring (right of centre)
  g.fillStyle = '#f2c4d5'; g.beginPath(); g.ellipse(W.X(10.6), W.Y(7.0), 2.1 * W.sx, 2.1 * W.sy, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#e597b8'; g.lineWidth = 0.12 * W.sx; g.stroke();
  g.fillStyle = '#d97aa3';
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; g.beginPath(); g.arc(W.X(10.6 + Math.cos(a) * 1.6), W.Y(7.0 + Math.sin(a) * 1.6), 0.09 * W.sx, 0, Math.PI * 2); g.fill(); }
  // purple and brown dots (left)
  dots(g, W, rand, 34, 0.6, 5.0, 6.5, 12.5, 0.14, 0.36, ['#8a62a6', '#9d79b8', '#6f4a8e']);
  dots(g, W, rand, 9, 1.4, 4.6, 7.5, 11.0, 0.2, 0.42, ['#7b5b45', '#8b6a4f']);
  // the big blue shape (top, centre-left)
  g.fillStyle = '#23408e';
  g.beginPath();
  g.moveTo(W.X(3.6), W.Y(14.6));
  g.bezierCurveTo(W.X(5.5), W.Y(14.9), W.X(8.0), W.Y(14.8), W.X(8.6), W.Y(13.2));
  g.bezierCurveTo(W.X(9.2), W.Y(11.6), W.X(8.4), W.Y(9.6), W.X(6.9), W.Y(9.2));
  g.bezierCurveTo(W.X(5.4), W.Y(8.8), W.X(4.0), W.Y(9.9), W.X(3.9), W.Y(11.2));
  g.bezierCurveTo(W.X(3.8), W.Y(12.3), W.X(3.0), W.Y(13.4), W.X(3.6), W.Y(14.6));
  g.fill();
  // ring of white dots inside its lower edge, white "beans" on top
  g.fillStyle = '#f1f3f8';
  for (let i = 0; i < 14; i++) { const a = -0.3 - (i / 13) * 2.4; g.beginPath(); g.arc(W.X(6.4 + Math.cos(a) * 1.85), W.Y(11.6 + Math.sin(a) * 1.85), 0.13 * W.sx, 0, Math.PI * 2); g.fill(); }
  for (const [u, y, a] of [[4.7, 13.6, 0.4], [5.8, 14.0, -0.2], [7.4, 13.9, 0.6], [4.6, 12.4, 1.2]]) { g.beginPath(); g.ellipse(W.X(u), W.Y(y), 0.42 * W.sx, 0.22 * W.sy, a, 0, Math.PI * 2); g.fill(); }
  // light blue and yellow strokes low in the middle
  g.lineCap = 'round';
  for (const [c, pts] of [['#8cc4e6', [[5.6, 4.0], [6.6, 5.0], [7.7, 4.4], [8.7, 5.4]]], ['#e8c64a', [[6.2, 3.8], [7.3, 4.3]]], ['#6aa9d8', [[9.0, 4.0], [9.6, 5.6]]]]) {
    g.strokeStyle = c; g.lineWidth = 0.28 * W.sx; g.beginPath(); g.moveTo(W.X(pts[0][0]), W.Y(pts[0][1]));
    for (const p of pts.slice(1)) g.lineTo(W.X(p[0]), W.Y(p[1]));
    g.stroke();
  }
  // "STOP SIDA" (grey-blue), vertical "POUR LA VIE" on the east edge, "TOUJOURS DEBOUT" on the west edge
  g.fillStyle = '#5c6477';
  g.font = `600 ${0.62 * W.sy * 1.35}px "Helvetica Neue", Arial, sans-serif`;
  g.textBaseline = 'alphabetic';
  g.save(); g.translate(W.X(8.9), W.Y(12.05)); g.scale(W.sx / W.sy, 1);
  const t = 'STOP SIDA'; let x = 0; for (const ch of t) { g.fillText(ch, x, 0); x += g.measureText(ch).width + 0.25 * W.sy; }
  g.restore();
  vText(g, W, 'POUR LA VIE', 14.55, 3.9, 10.2, 0.95, '#2b4c9f');
  vText(g, W, 'TOUJOURS DEBOUT', 0.5, 3.9, 9.2, 0.55, '#2b4c9f', '700');
  // MAD in red brush lettering
  g.save(); g.translate(W.X(5.3), W.Y(6.3)); g.rotate(-0.12); g.scale(W.sx / W.sy, 1);
  g.font = `italic 900 ${1.9 * W.sy}px "Brush Script MT", "Marker Felt", Impact, sans-serif`;
  g.fillStyle = '#c9182b'; g.fillText('MAD', 0, 0);
  g.restore();
  // ground floor: plain render band
  g.fillStyle = '#f1eded'; g.fillRect(W.X(0), W.Y(3.6), L * W.sx, 3.6 * W.sy);
  weather(g, W, L, H, rand);
  W.unclip();
}

function madEast(g) {
  const L = 42.1, H = 14.5, W = wallCtx(g, REGION.madE, L, H), rand = prng(23);
  W.clip();
  const bg = g.createLinearGradient(W.X(0), 0, W.X(L), 0);
  bg.addColorStop(0, '#f2e7eb'); bg.addColorStop(1, '#f0e4e8');
  g.fillStyle = bg; g.fillRect(W.X(0), W.Y(H), L * W.sx, H * W.sy);
  // big pink/magenta waves on the upper floors, from the middle northwards (flon-1)
  for (const [col, off, amp] of [['#f2b3cf', 0, 1.0], ['#e46aa5', 0.9, 0.8], ['#d94f92', 1.7, 0.55]]) {
    g.fillStyle = col; g.beginPath(); g.moveTo(W.X(13), W.Y(H));
    for (let u = 13; u <= L + 0.5; u += 0.5) g.lineTo(W.X(u), W.Y(8.0 + off + amp * 2.2 * Math.sin(u * 0.55 + off) + 1.2 * Math.sin(u * 0.17)));
    g.lineTo(W.X(L), W.Y(H)); g.closePath(); g.fill();
  }
  // large circles and purple dots
  for (const [u, y, r, c] of [[18, 10.5, 1.8, '#f6d2e1'], [27, 11.8, 2.3, '#f3c0d6'], [36, 9.6, 1.5, '#b388c9']]) { g.fillStyle = c; g.beginPath(); g.ellipse(W.X(u), W.Y(y), r * W.sx, r * W.sy, 0, 0, Math.PI * 2); g.fill(); }
  dots(g, W, rand, 70, 4, L - 1, 5, 13.8, 0.12, 0.32, ['#8a62a6', '#9d79b8', '#c25b97']);
  // ground floor: yellow band with stencil "ENTREPÔT" and a pink MAD tag (flon-1, under the canopy)
  g.fillStyle = '#d9c24d'; g.fillRect(W.X(1.2), W.Y(3.2), 14 * W.sx, 2.9 * W.sy);
  g.fillStyle = '#1d1d1d';
  g.save(); g.translate(W.X(2.0), W.Y(0.9)); g.scale(W.sx / W.sy, 1);
  g.font = `700 ${1.55 * W.sy}px "DIN Condensed", "Arial Narrow", Arial, sans-serif`;
  let x = 0; for (const ch of 'ENTREPÔT') { g.fillText(ch, x, 0); x += g.measureText(ch).width + 0.18 * W.sy; }
  g.restore();
  g.save(); g.translate(W.X(9.5), W.Y(0.5)); g.rotate(-0.08); g.scale(W.sx / W.sy, 1);
  g.font = `italic 900 ${3.0 * W.sy}px "Brush Script MT", "Marker Felt", Impact, sans-serif`;
  g.fillStyle = '#e0559a'; g.fillText('MAD', 0, 0); g.restore();
  weather(g, W, L, H, rand, 2);
  W.unclip();
}

function madWest(g) {
  const L = 42.1, H = 14.5, W = wallCtx(g, REGION.madW, L, H), rand = prng(37);
  W.clip();
  const bg = g.createLinearGradient(W.X(0), 0, W.X(L), 0);
  bg.addColorStop(0, '#efe6d2'); bg.addColorStop(0.75, '#f1e8d6'); bg.addColorStop(1, '#f1e4e7');
  g.fillStyle = bg; g.fillRect(W.X(0), W.Y(H), L * W.sx, H * W.sy);
  // colourful rounds and a red-white ring (Esplanade du Flon-04)
  for (const [u, y, r, c] of [[6, 9, 2.2, '#f0c64f'], [12, 11.5, 1.6, '#7cc3c0'], [19, 8.4, 2.6, '#f2b3cf'], [25.5, 11, 1.4, '#e5823a'], [31, 9.5, 2.0, '#b5d17b'], [37.5, 7.2, 1.2, '#6d9fd6']]) {
    g.fillStyle = c; g.beginPath(); g.ellipse(W.X(u), W.Y(y), r * W.sx, r * W.sy, 0, 0, Math.PI * 2); g.fill();
  }
  g.lineWidth = 0.35 * W.sx; g.strokeStyle = '#d23a32'; g.beginPath(); g.ellipse(W.X(34.5), W.Y(5.2), 1.1 * W.sx, 1.1 * W.sy, 0, 0, Math.PI * 2); g.stroke();
  dots(g, W, rand, 60, 1, L - 1, 4.5, 13.8, 0.1, 0.3, ['#8a62a6', '#e46aa5', '#3e6bb5', '#f0a03a']);
  weather(g, W, L, H, rand, 2);
  W.unclip();
}

function madNorth(g) {
  const L = 15.5, H = 14.5, W = wallCtx(g, REGION.madN, L, H), rand = prng(41);
  W.clip();
  g.fillStyle = '#f1e7ea'; g.fillRect(W.X(0), W.Y(H), L * W.sx, H * W.sy);
  g.fillStyle = 'rgba(228,150,186,0.45)'; g.beginPath(); g.ellipse(W.X(4), W.Y(10), 3.5 * W.sx, 3 * W.sy, 0.4, 0, Math.PI * 2); g.fill();
  dots(g, W, rand, 25, 1, L - 1, 4.5, 13.5, 0.1, 0.3, ['#8a62a6', '#9d79b8']);
  weather(g, W, L, H, rand);
  W.unclip();
}

function strips(g) {
  // MAD canopy fascia: black with white MAD scripts every 5 m (10 m segment)
  let r = REGION.fasciaMad, w = r[2] - r[0], h = r[3] - r[1];
  g.fillStyle = '#121213'; g.fillRect(r[0], r[1], w, h);
  g.fillStyle = '#f4f4f2'; g.font = `italic 900 ${h * 0.62}px "Brush Script MT", "Marker Felt", Impact, sans-serif`; g.textBaseline = 'middle';
  for (const s of [0.2, 0.7]) g.fillText('MAD', r[0] + s * w, r[1] + h * 0.52);
  // "Port Franc" lettering on cream (Jumeaux west, south ground floor; Entrepôt Port Franc photo)
  r = REGION.portFranc; w = r[2] - r[0]; h = r[3] - r[1];
  g.fillStyle = '#f1e6c6'; g.fillRect(r[0], r[1], w, h);
  g.save(); g.translate(r[0] + w * 0.62, r[1] + h * 0.62); g.rotate(-0.1); g.scale(0.55, 1);
  g.font = `italic 700 ${h * 0.42}px "Brush Script MT", "Marker Felt", cursive`;
  g.fillStyle = '#c23a4a'; g.fillText('Port Franc', 0, 0); g.restore();
  // "QUARTIER DU FLON" strip (read bottom → top on the façade)
  r = REGION.quartier; w = r[2] - r[0]; h = r[3] - r[1];
  g.fillStyle = '#dfe5d3'; g.fillRect(r[0], r[1], w, h);
  g.fillStyle = '#3d4246'; g.font = `500 ${h * 0.5}px "Helvetica Neue", Arial, sans-serif`; g.textBaseline = 'middle';
  let x = r[0] + w * 0.08; for (const ch of 'QUARTIER DU FLON') { g.fillText(ch, x, r[1] + h * 0.52); x += g.measureText(ch).width + w * 0.012; }
  // Tour Bel-Air portico lintel: "BEL+AIR" (Art Déco capitals, the plus as a small diamond) over "LAUSANNE"
  r = REGION.belair; w = r[2] - r[0]; h = r[3] - r[1];
  g.fillStyle = '#d2c39f'; g.fillRect(r[0], r[1], w, h);
  g.fillStyle = 'rgba(120,100,70,0.25)'; for (let i = 1; i < 8; i++) g.fillRect(r[0] + (w * i) / 8, r[1], 1, h);
  g.fillStyle = '#26221d'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `600 ${h * 0.5}px Futura, "Century Gothic", "Avenir Next", Arial, sans-serif`;
  g.fillText('BEL', r[0] + w * 0.5 - h * 0.62, r[1] + h * 0.6); g.fillText('AIR', r[0] + w * 0.5 + h * 0.64, r[1] + h * 0.6);
  g.save(); g.translate(r[0] + w * 0.5, r[1] + h * 0.42); g.rotate(Math.PI / 4); g.fillRect(-h * 0.06, -h * 0.06, h * 0.12, h * 0.12); g.restore();
  g.font = `500 ${h * 0.16}px Futura, "Century Gothic", Arial, sans-serif`;
  let lx = r[0] + w * 0.5 - h * 0.62; for (const ch of 'LAUSANNE') { g.fillText(ch, lx, r[1] + h * 0.86); lx += h * 0.18; }
  g.textAlign = 'start';
  // "métro" sign (Interface Flon): white panel, the tl metro disc, navy lettering (as on the station signs)
  r = REGION.metro; w = r[2] - r[0]; h = r[3] - r[1];
  g.fillStyle = '#f2f2ef'; g.fillRect(r[0], r[1], w, h);
  metroLogo(g, r[0] + w * 0.08 + h * 0.36, r[1] + h * 0.5, h * 0.36);
  g.fillStyle = METRO_NAVY; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${h * 0.5}px "Frutiger", "Helvetica Neue", Arial, sans-serif`; g.fillText('métro', r[0] + w * 0.62, r[1] + h * 0.52);
  g.textAlign = 'start'; g.textBaseline = 'alphabetic';
  // ENTREPÔT band (spare, used on the far LOD only through the MAD east mural)
  r = REGION.entrepot; g.fillStyle = '#d9c24d'; g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
}

/** Membrane cushion (one X-lattice cell: s across, t up): bright centre, vertical fabric seams, soft edges. */
function cushion(g) {
  const r = REGION.cushion, w = r[2] - r[0], h = r[3] - r[1];
  const grd = g.createRadialGradient(r[0] + w / 2, r[1] + h / 2, 10, r[0] + w / 2, r[1] + h / 2, w * 0.62);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.7, '#f1f0ec'); grd.addColorStop(1, '#d9d8d3');
  g.fillStyle = grd; g.fillRect(r[0], r[1], w, h);
  g.strokeStyle = 'rgba(150,150,146,0.35)'; g.lineWidth = 2;
  for (let i = 1; i < 10; i++) { const x = r[0] + (w * i) / 10; g.beginPath(); g.moveTo(x, r[1]); g.lineTo(x, r[3]); g.stroke(); }
}

/** → HTMLCanvasElement 2048² */
/** Terrasse Jean-Monnet, cut out: tufts of grass, a tuft with white and yellow flowers, tall dry stems with umbels; the bars of the railing. */
function terrace(g) {
  REGION.plants.forEach(([x0, y0, x1, y1], tile) => {
    const W = x1 - x0, H = y1 - y0, rand = prng(41 + tile);
    g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.clearRect(x0, y0, W, H); g.lineCap = 'round';
    const GREEN = tile === 2 ? ['#6d7a3c', '#8a8a4c', '#5a6b34', '#a39a62'] : ['#4d6a2c', '#5f7e35', '#3d5824', '#75893f', '#86994e'], tips = [];
    for (let i = 0; i < (tile === 2 ? 150 : 210); i++) {
      const x = x0 + W * (0.06 + 0.88 * rand()), mid = 1 - Math.abs((x - x0) / W - 0.5) * 1.3, h = H * Math.min(0.95, (0.28 + 0.62 * rand()) * (0.55 + 0.6 * mid)), bend = (rand() - 0.5) * W * 0.22;
      g.strokeStyle = GREEN[Math.floor(rand() * GREEN.length)]; g.lineWidth = 1.6 + rand() * 2.4;
      g.beginPath(); g.moveTo(x, y1 + 2); g.quadraticCurveTo(x + bend * 0.2, y1 - h * 0.6, x + bend, y1 - h); g.stroke();
      if (h > H * 0.4) tips.push([x + bend, y1 - h]);
    }
    for (let i = 0; i < 90; i++) { // leaves of the herbs between the grass
      const x = x0 + W * (0.08 + 0.84 * rand()), y = y1 - H * 0.5 * rand(); g.fillStyle = GREEN[Math.floor(rand() * GREEN.length)];
      g.beginPath(); g.ellipse(x, y, 3 + rand() * 5, 1.5 + rand() * 2.5, rand() * 3, 0, 7); g.fill();
    }
    const HEADS = [['#8f9a55', '#a5a566'], ['#f4f2e6', '#f4f2e6', '#e8c840', '#f0d24a', '#b98ac0'], ['#c9b98c', '#b59b6c', '#e6dcc0', '#d9762e']][tile];
    tips.sort(() => rand() - 0.5);
    for (const [x, y] of tips.slice(0, [14, 34, 24][tile])) {
      const c = HEADS[Math.floor(rand() * HEADS.length)], r = tile === 0 ? 1.8 : 3 + rand() * 2.2; g.fillStyle = c;
      g.beginPath(); g.ellipse(x, Math.max(y0 + 5, y), r * (tile === 2 ? 1.7 : 1), tile === 0 ? r * 3 : r * 0.75, 0, 0, 7); g.fill();
      if (c === '#f4f2e6') { g.fillStyle = '#d9b23a'; g.beginPath(); g.ellipse(x, Math.max(y0 + 5, y), r * 0.35, r * 0.3, 0, 0, 7); g.fill(); }
    }
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(86,108,52,0.14)'; g.fillRect(x0, y0, W, H);   // (the smaller mip levels keep the colour at the edges)
    g.restore();
  });
  const [x0, y0, x1, y1] = REGION.bars, W = x1 - x0, H = y1 - y0;
  g.save(); g.clearRect(x0, y0, W, H); g.fillStyle = '#4a4d50';
  for (let i = 0; i < 16; i++) g.fillRect(x0 + (i + 0.5) * (W / 16) - 2, y0, 4, H);
  g.fillRect(x0, y0 + H - 12, W, 5); g.fillRect(x0, y0 + 8, W, 5);
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(74,77,80,0.12)'; g.fillRect(x0, y0, W, H); g.restore();
}

export function paintAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, ATLAS, ATLAS);
  madSouth(g); madEast(g); madWest(g); madNorth(g); strips(g); cushion(g); terrace(g);
  g.fillStyle = '#ffffff'; g.fillRect(1536, 1536, 512, 512); // white block (kit.js WHITE_UV)
  const r = REGION.roofs; g.fillStyle = '#8f8b7c'; g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); // until roofs.webp is in
  return c;
}

/**
 * Lace tile: 384² RGBA, 4 m. Two tileable Voronoi webs: fine cells (~0.35 m) with thin metal, coarse cells (~1.2 m)
 * with thicker "branches" (Esplanade du Flon-02/05). Alpha = metal.
 */
export function laceTile(N = 384) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  const web = (G, seed) => {
    const rand = prng(seed), pts = new Float32Array(G * G * 2);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { pts[2 * (j * G + i)] = (i + 0.1 + rand() * 0.8) / G; pts[2 * (j * G + i) + 1] = (j + 0.1 + rand() * 0.8) / G; }
    return (x, y) => { // → F2 − F1 (tile units)
      const ci = Math.floor(x * G), cj = Math.floor(y * G);
      let d1 = 9, d2 = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        let i = ci + di, j = cj + dj, ox = 0, oy = 0;
        if (i < 0) { i += G; ox = -1; } else if (i >= G) { i -= G; ox = 1; }
        if (j < 0) { j += G; oy = -1; } else if (j >= G) { j -= G; oy = 1; }
        const px = pts[2 * (j * G + i)] + ox - x, py = pts[2 * (j * G + i) + 1] + oy - y;
        const d = px * px + py * py;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      return Math.sqrt(d2) - Math.sqrt(d1);
    };
  };
  const fine = web(7, 5), coarse = web(3, 9); // 4 m tile: ~0.57 m and ~1.3 m cells
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N;
    const a = fine(u, v), b = coarse(u, v);
    // edge widths in tile units (3 m tile): fine 4.5 cm, coarse 9 cm
    const m = Math.max(1 - Math.min(1, Math.max(0, (a - 0.026) / 0.006)), 1 - Math.min(1, Math.max(0, (b - 0.042) / 0.008)));
    const k = 4 * (y * N + x);
    const shade = 236 + Math.round(14 * (b < 0.04 ? 1 : 0.3));
    img.data[k] = shade; img.data[k + 1] = shade; img.data[k + 2] = shade - 4; img.data[k + 3] = Math.round(m * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Draw the roof orthophoto strip (ImageBitmap/Image, 1536 × 512) into the atlas canvas. */
export function drawRoofs(canvas, img) {
  const r = REGION.roofs;
  canvas.getContext('2d').drawImage(img, r[0], r[1], r[2] - r[0], r[3] - r[1]);
}

/**
 * Ashlar tile (Tour Bel-Air): 512², 4 m × 4 m of limestone courses (0.42–0.58 m) with blocks of 0.7–1.8 m,
 * each block a slightly different warm tone, fine darker joints. Tileable; a ~1.0 multiplier on the vertex colour.
 */
export function ashlarTile(N = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), rand = prng(1931), px = N / 4;
  g.fillStyle = '#7d7466'; g.fillRect(0, 0, N, N);
  const courses = [0.5, 0.46, 0.56, 0.48, 0.52, 0.44, 0.58, 0.46]; // sum 4.0 m
  let y = 0;
  for (const ch of courses) {
    let x = -rand() * 1.2;
    while (x < 4) {
      const len = 0.7 + rand() * 1.1, k = 0.9 + rand() * 0.12, warm = (rand() - 0.5) * 10;
      const r = Math.round(250 * k + warm), gg = Math.round(246 * k), b = Math.round(236 * k - warm);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      for (const dx of [0, 4, -4]) g.fillRect((x + dx) * px + 1, y * px + 1, len * px - 2, ch * px - 2);
      // faint fossil speckle / weathering inside the block
      g.fillStyle = 'rgba(150,130,100,0.08)';
      for (let i = 0; i < 6; i++) { const sx = x + rand() * len, sy = y + rand() * ch; for (const dx of [0, 4, -4]) g.fillRect((sx + dx) * px, sy * px, 2 + rand() * 5, 1 + rand() * 3); }
      x += len;
    }
    y += ch;
  }
  return c;
}

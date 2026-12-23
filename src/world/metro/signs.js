// Station sign atlas (canvas, drawn by us; no logo files). Owner: metro agent.
// Tile = one totem panel, 256 × 384 px: the tl metro mark (white lower-case "m" on a red square), the line
// badges (white "m1"/"m2" on the line colour) and the station name in black on white, as on the real
// totems and lift signs (photos Lausanne-Bessières-métro-a.jpg, Entree-metro-lausanne-flon.jpg). Tram
// stops: a white "5" on the line's ultramarine.
export const TILE_W = 256, TILE_H = 384, COLS = 8, ROWS = 3;
const RED = '#d8232a', LINE = { m1: '#e2007a', m2: '#e2007a', 5: '#2b39c4' };

export function signKey(name, lines) { return `${name}|${lines.join(',')}`; }

/** uv rect [u0, v0, u1, v1] (three.js flipY convention: v = 1 at the top of the canvas) */
export function tileUv(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  const W = COLS * TILE_W, H = ROWS * TILE_H;
  const pad = 2;
  return [(c * TILE_W + pad) / W, 1 - ((r + 1) * TILE_H - pad) / H, ((c + 1) * TILE_W - pad) / W, 1 - (r * TILE_H + pad) / H];
}

export function createSignAtlas(THREE, keys) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = COLS * TILE_W; cv.height = ROWS * TILE_H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  const font = (w, px) => `${w} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  keys.forEach((key, i) => {
    const [name, ls, mode] = key.split('|');
    const lines = ls ? ls.split(',') : [];
    const x0 = (i % COLS) * TILE_W, y0 = Math.floor(i / COLS) * TILE_H;
    if (mode === 'wide') { wideBand(g, x0, y0, name, lines, font); return; }
    g.save();
    g.translate(x0, y0);
    g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, TILE_W, TILE_H);
    const tram = lines.includes('5');
    // mark
    g.fillStyle = tram ? LINE[5] : RED;
    g.fillRect(14, 14, 228, 200);
    g.fillStyle = '#fff';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (tram) {
      g.font = font(800, 170); g.fillText('5', 128, 182);
    } else {
      g.font = font(700, 190); g.fillText('m', 128, 178);
    }
    // line badges
    let bx = 128 - (lines.length * 74 - 10) / 2;
    if (!tram) for (const l of lines) {
      g.fillStyle = LINE[l] || RED;
      roundRect(g, bx, 226, 64, 40, 8); g.fill();
      g.fillStyle = '#fff'; g.font = font(700, 30); g.fillText(l, bx + 32, 257);
      bx += 74;
    }
    // name, up to two lines
    g.fillStyle = '#111';
    const words = name.replace(' - ', ' – ').split(' ');
    const rows = [];
    let cur = '';
    g.font = font(700, 34);
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (g.measureText(t).width > 228 && cur) { rows.push(cur); cur = w; } else cur = t;
    }
    if (cur) rows.push(cur);
    const size = rows.length > 2 ? 26 : 34;
    g.font = font(700, size);
    rows.slice(0, 3).forEach((t, k) => g.fillText(t, 128, (tram ? 262 : 306) + k * (size + 6), 236));
    g.restore();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

/**
 * Sign band over a station door (white on anthracite: red "m", line badge, station name), drawn rotated by 90°
 * down the left WIDE_H px of a tile so it gets the tile's full 384 px length. See wideUv().
 */
export const WIDE_H = 46;
function wideBand(g, x0, y0, name, lines, font) {
  g.save();
  g.translate(x0 + WIDE_H, y0);
  g.rotate(Math.PI / 2); // local u → canvas +y, local v → canvas −x
  const L = TILE_H, Hh = WIDE_H;
  g.fillStyle = '#1d1f22'; g.fillRect(0, 0, L, Hh);
  g.fillStyle = RED; g.fillRect(6, 5, 40, Hh - 10);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = font(700, 38); g.fillText('m', 26, Hh - 13);
  let bx = 54;
  for (const l of lines) {
    g.fillStyle = LINE[l] || RED; roundRect(g, bx, 11, 40, Hh - 22, 5); g.fill();
    g.fillStyle = '#fff'; g.font = font(700, 18); g.fillText(l, bx + 20, Hh - 17);
    bx += 46;
  }
  g.fillStyle = '#f2f2f0'; g.textAlign = 'left'; g.font = font(700, 25);
  g.fillText(name, bx + 6, Hh - 15, L - bx - 12);
  g.restore();
}

/** uv of the four corners of a wide band [bottom-left, bottom-right, top-right, top-left] as seen from the front */
export function wideUv(i) {
  const c = i % COLS, r = Math.floor(i / COLS);
  const W = COLS * TILE_W, H = ROWS * TILE_H, x0 = c * TILE_W, y0 = r * TILE_H;
  const U = (x) => x / W, V = (y) => 1 - y / H;
  return [[U(x0 + 1), V(y0 + 1)], [U(x0 + 1), V(y0 + TILE_H - 1)], [U(x0 + WIDE_H - 1), V(y0 + TILE_H - 1)], [U(x0 + WIDE_H - 1), V(y0 + 1)]];
}

/** uv rect of the red "m" square of a totem tile (for projecting box signs) */
export function markUv(i) {
  const c = i % COLS, r = Math.floor(i / COLS), W = COLS * TILE_W, H = ROWS * TILE_H;
  const x0 = c * TILE_W, y0 = r * TILE_H;
  return [(x0 + 16) / W, 1 - (y0 + 212) / H, (x0 + 240) / W, 1 - (y0 + 16) / H];
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

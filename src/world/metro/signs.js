// Station sign atlas (canvas, drawn by us; no logo files). Owner: metro agent.
// The tl metro signs as on the photos Lausanne-Riponne-métro-a/b/d and Lausanne-Bessières-métro-a: a red disc with
// three slanted white strokes (the "m"), "métro" in navy, white columns with the name written upwards and the blue
// "tl" tag at the foot, white bands with the disc, the line number in a circle and the station name.
//   column faces: COLS tiles of 146 × 820 px in the top row;  bands: 3 × 4 tiles of 680 × 80 px below
const W = 2048, H = 1152, COL_W = 146, COL_H = 820, BAND_W = 680, BAND_H = 80;
const RED = '#c8102e', PAPER = '#f4f4f1', INK = '#22252b';
export const NAVY = '#1d2f7e';

export function signKey(name, lines) { return `${name}|${lines.join(',')}`; }
/** key of the band over an entrance (its `sign` = a special one: 'metro', 'ouchy'), null where there is none */
export function bandKey(e) { return e.underpass || e.kind === 'totem' || e.kind === 'station' ? null : `${e.sign ?? signKey(e.name, e.lines)}|wide`; }
/** every tile the data needs, in atlas order */
export function signKeys(data) {
  const S = new Set();
  for (const e of [...(data.entrances || []), ...(data.stairwells || [])]) { if (e.underpass) continue; S.add(signKey(e.name, e.lines)); const b = bandKey(e); if (b) S.add(b); if (e.canopy?.length) S.add('metro|wide'); }
  return [...S];
}
const isBand = (key) => key.endsWith('|wide');

/** key → pixel rect of its tile */
export function signSlots(keys) {
  const m = new Map();
  let c = 0, b = 0;
  for (const k of keys) {
    if (isBand(k)) { m.set(k, [(b % 3) * BAND_W, COL_H + 4 + Math.floor(b / 3) * (BAND_H + 2), BAND_W, BAND_H]); b++; }
    else { m.set(k, [c * COL_W, 0, COL_W, COL_H]); c++; }
  }
  if (c > 14 || b > 12) throw new Error(`metro signs: ${c} columns, ${b} bands do not fit the atlas`);
  return m;
}

/** uv rect [u0, v0, u1, v1] of a column face (three.js flipY convention: v = 1 at the top of the canvas) */
export function tileUv([x, y, w, h]) { return [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H]; }
/** uv of the corners of a band [bottom-left, bottom-right, top-right, top-left] as seen from the front */
export function wideUv(r) { const [u0, v0, u1, v1] = tileUv(r); return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; }

/** the disc: three slanted strokes, the outer two shorter, on red (also painted by hero-flon) */
export function logo(g, cx, cy, r) {
  g.fillStyle = RED; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = r * 0.25;
  const s = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(cx + x0 * r, cy + y0 * r); g.lineTo(cx + x1 * r, cy + y1 * r); g.stroke(); };
  s(-0.62, 0.22, -0.1, -0.42);
  s(-0.3, 0.5, 0.34, -0.42);
  s(0.12, 0.5, 0.64, -0.2);
}
function lineBadge(g, x, y, r, l) {
  g.strokeStyle = INK; g.lineWidth = r * 0.14; g.fillStyle = '#fff';
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font(700, r * 1.35); g.fillText(l.replace('m', ''), x, y + r * 0.08);
}
const font = (w, px) => `${w} ${Math.round(px)}px "Frutiger", "Helvetica Neue", Helvetica, Arial, sans-serif`;
const label = (name) => name.replace('Riponne - Maurice Béjart', 'Riponne - M. Béjart');

function column(g, name, lines) {
  g.fillStyle = PAPER; g.fillRect(0, 0, COL_W, COL_H);
  logo(g, 73, 76, 54);
  g.fillStyle = NAVY; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = font(700, 38); g.fillText('métro', 73, 172);
  lines.forEach((l, i) => lineBadge(g, 73 + (i - (lines.length - 1) / 2) * 52, 208, 20, l));
  g.save();
  g.translate(73, 690); g.rotate(-Math.PI / 2);
  g.fillStyle = NAVY; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(700, 58);
  g.fillText(label(name), 0, 4, 430);
  g.restore();
  g.fillStyle = NAVY; g.fillRect(14, 722, 44, 60);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = font(700, 38); g.fillText('tl', 36, 766);
}

function band(g, key) {
  const [name, ls] = key.split('|');
  g.fillStyle = PAPER; g.fillRect(0, 0, BAND_W, BAND_H);
  g.textBaseline = 'middle';
  if (name === 'metro') { // the wide edge of the Riponne portico and the Flon door: disc left, word right
    logo(g, 52, 40, 35);
    g.fillStyle = NAVY; g.textAlign = 'right'; g.font = font(700, 72); g.fillText('métro', BAND_W - 18, 38);
    return;
  }
  if (name === 'ouchy') { // photo Ouchy_Eingang: slab serif, the M on a red bar
    g.fillStyle = INK; g.textAlign = 'center'; g.font = '700 62px "Rockwell", "Roboto Slab", "Courier New", serif';
    const w = g.measureText('Métro-Ouchy').width, wm = g.measureText('M').width;
    g.fillStyle = RED; g.fillRect(BAND_W / 2 - w / 2, 62, wm, 13);
    g.fillStyle = INK; g.fillText('Métro-Ouchy', BAND_W / 2, 38);
    return;
  }
  logo(g, 46, 40, 30);
  const lines = ls.split(',');
  lines.forEach((l, i) => lineBadge(g, 112 + i * 60, 40, 24, l));
  g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(700, 48);
  const x = 96 + lines.length * 60;
  g.fillText(label(name), x, 42, BAND_W - x - 14);
}

export function createSignAtlas(THREE, keys) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  for (const [key, [x, y, w, h]] of signSlots(keys)) {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.translate(x, y);
    if (isBand(key)) band(g, key);
    else { const [name, ls] = key.split('|'); column(g, name, ls.split(',')); }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

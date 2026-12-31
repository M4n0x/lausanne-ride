// Names and directions as plain lettering, no logo (browser only). One sheet for all stations, and the lit board in the train.
import { STATIONS } from './stations-plan.js';

const W = 1024, ROW = 64, FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif', PINK = '#c2186a';

/** → { texture, tiles: name → { r: [u0, v0, u1, v1], ratio } } */
export function createSheet(THREE) {
  const words = [...STATIONS.map((s) => [s.name, PINK, '#fff']), ['Sortie', '#e8861a', '#fff'], ['>Croisettes', '#14161a', '#ffb21a'], ['>Ouchy', '#14161a', '#ffb21a'], ['line', '#44474a', '#fff']];
  const c = document.createElement('canvas'); c.width = W; c.height = ROW * words.length;
  const g = c.getContext('2d'), tiles = {};
  words.forEach(([w, back, ink], i) => {
    const y = i * ROW; let wide = 380;
    g.font = `700 ${ROW * 0.6}px ${FONT}`; g.textBaseline = 'middle';
    if (w === 'line') { // the line with its stops
      g.fillStyle = back; g.fillRect(0, y, wide, ROW); g.save(); g.beginPath(); g.moveTo(26, y + 8); g.lineTo(wide - 6, y + 8); g.lineTo(wide - 26, y + ROW - 8); g.lineTo(6, y + ROW - 8); g.fillStyle = ink; g.fill(); g.restore();
      g.fillStyle = PINK; g.fillRect(34, y + 38, wide - 76, 5); for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(38 + k * ((wide - 84) / 13), y + 40, 6, 0, 7); g.fill(); }
      g.fillStyle = '#444'; for (let k = 0; k < 14; k++) g.fillRect(34 + k * ((wide - 84) / 13), y + 20, 14, 3);
    } else {
      const text = w[0] === '>' ? `m2  ${w.slice(1)}` : w;
      wide = Math.min(W, Math.ceil(g.measureText(text).width + 44)); g.fillStyle = back; g.fillRect(0, y, wide, ROW); g.fillStyle = ink; g.fillText(text, 22, y + ROW * 0.53);
    }
    tiles[w] = { r: [1 / W, 1 - (y + ROW - 1) / c.height, (wide - 1) / W, 1 - (y + 1) / c.height], ratio: wide / ROW };
  });
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { texture, tiles };
}

/** The board over the front window: direction and next stop, in French as in the real train */
export function createBoard(THREE) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 112;
  const g = c.getContext('2d'), texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  let last = '';
  return {
    texture,
    show(a, b) {
      if (last === (last = `${a}|${b}`)) return;
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 768, 112); g.fillStyle = '#ffae1c'; g.textBaseline = 'middle';
      g.font = `700 44px ${FONT}`; g.fillText(a, 18, 32, 730); g.font = `700 40px ${FONT}`; g.fillText(b, 18, 82, 730);
      texture.needsUpdate = true;
    },
  };
}

// The small display on the stem of the e-bike, a plain LCD like that of an old digital watch: the speed, and E+ while the e-assist helps.
// It is there because a real one has it: the panel of the HUD stays the one to read, and Noélie's words may cover it.
// Owner: bike-model agent. Test: test/display.test.js.
import { speedKmh } from '../ui/format.js';

export const DISPLAY = { w: 0.074, d: 0.058, h: 0.015, tilt: 0.75, glass: { w: 0.056, d: 0.037, deep: 0.0022 } }; // m, rad: the case, its far edge up, to the rider; the glass lies deeper
const EVERY = 0.2;       // s between two numbers: as unhurried as a real one, and the picture goes to the graphics card only then
const W = 336, H = 222;  // px

/** What is on it. step() → true when it has to be drawn again. */
export function createReadout() {
  let kmh = 0, assist = false, wait = 0;
  return {
    get kmh() { return kmh; }, get assist() { return assist; },
    step(state, dt) {
      wait -= Number.isFinite(dt) ? dt : 0;
      const on = !!state.boosting, now = Math.min(99, speedKmh(state.speed)), number = now !== kmh && wait <= 0;
      if (!number && on === assist) return false;
      if (number) { kmh = now; wait = EVERY; }
      assist = on;
      return true;
    },
  };
}

/** The bars that are dark for a digit; null = none of them. Order: top, upper right, lower right, bottom, lower left, upper left, middle. */
const BARS = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
export const bars = (digit) => [...(BARS[digit] ?? '0000000')].map(Number);

const CELL = { w: 100, h: 152, t: 22, gap: 3 };
const SHAPES = (() => { // seven bars in a cell
  const { w, h, t, gap: e } = CELL, m = h / 2, top = [[1.5 * e, 0], [w - 1.5 * e, 0], [w - t - e / 2, t], [t + e / 2, t]], left = [[0, 1.5 * e], [t, t + e / 2], [t, m - t / 2 - e / 2], [t / 2, m - e], [0, m - t / 2]];
  const over = (p) => p.map(([x, y]) => [w - x, y]), down = (p) => p.map(([x, y]) => [x, h - y]);
  return [top, over(left), over(down(left)), down(top), down(left), left, [[t / 2 + e, m], [t + e / 2, m - t / 2], [w - t - e / 2, m - t / 2], [w - t / 2 - e, m], [w - t - e / 2, m + t / 2], [t + e / 2, m + t / 2]]];
})();

const INK = '20,25,20', GHOST = 0.05, SHADOW = 0.15; // the liquid crystal: never quite invisible, and it throws a shadow on the mirror behind it
function draw(g, { kmh, assist }) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const back = g.createLinearGradient(0, 0, W, H); back.addColorStop(0, '#aeb7a1'); back.addColorStop(1, '#9ba590');
  g.fillStyle = back; g.fillRect(0, 0, W, H);
  const ink = (on, shape) => { // a dark one with its shadow, or the ghost of it
    for (const [a, d] of on ? [[SHADOW, 5], [0.92, 0]] : [[GHOST, 0]]) { g.save(); g.translate(d, d); g.fillStyle = `rgba(${INK},${a})`; shape(); g.restore(); }
  };
  const text = (s, x, y, px, align) => () => { g.font = `700 ${px}px "Arial Narrow", "Helvetica Neue", Helvetica, Arial, sans-serif`; g.textAlign = align; g.fillText(s, x, y); };
  ink(true, text('km/h', 22, 42, 28, 'left')); ink(assist, text('E+', W - 22, 42, 32, 'right'));
  const tens = Math.floor(kmh / 10);
  [tens || null, kmh % 10].forEach((n, i) => {
    const dark = n === null ? bars(-1) : bars(n);
    SHAPES.forEach((p, k) => ink(dark[k], () => { g.transform(1, 0, -0.09, 1, 64 + i * 126, 54); g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); }));
  });
}

/** The outline of the case, corners cut, with the window for the glass (xy-plane, m). */
export function caseShape(THREE) {
  const { w, d, glass } = DISPLAY, x = w / 2, y = d / 2, c = 0.009, s = new THREE.Shape(), hole = new THREE.Path(), gx = glass.w / 2, gy = glass.d / 2, r = 0.003;
  [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]].forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); s.closePath();
  [[-gx + r, -gy], [-gx, -gy + r], [-gx, gy - r], [-gx + r, gy], [gx - r, gy], [gx, gy - r], [gx, -gy + r], [gx - r, -gy]].forEach(([a, b], i) => (i ? hole.lineTo(a, b) : hole.moveTo(a, b))); hole.closePath();
  s.holes.push(hole);
  return s;
}

/** The glass (the case is part of the bike): lies in the xy-plane of its mesh, looks along +z. Lit like everything else: it shines in the sun and is dim in the shade. */
export function createDisplay(THREE) {
  const readout = createReadout(), g = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d');
  const map = g ? new THREE.CanvasTexture(g.canvas) : null;
  if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; draw(g, readout); }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(DISPLAY.glass.w, DISPLAY.glass.d), new THREE.MeshStandardMaterial({ map, roughness: 0.22, metalness: 0 }));
  mesh.name = 'bike-display'; mesh.receiveShadow = true;
  return {
    mesh,
    update(state, dt) { if (readout.step(state, dt) && map) { draw(g, readout); map.needsUpdate = true; } },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); map?.dispose(); },
  };
}

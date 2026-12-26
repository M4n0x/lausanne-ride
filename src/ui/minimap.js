// Minimap: north-up aerial overview (imagery service overview.webp) + player arrow, docks, landmarks.
// Small = 600 m window centred on the player; large (KeyM) = the whole playable area with labels.
// Falls back to a line drawing of ctx.roads if the overview image is missing. Owner: hud agent.
import { h, tr } from './dom.js';
import { dataUrl } from '../core/assets.js';
import { foot } from '../world/landmarks/spot.js';

const INK = '#111111', PAPER = '#f6f3ee', RED = '#e3262f';
const SMALL_SPAN = 600; // metres across in small mode

export function createMinimap(ctx, { getDocks, getLandmarks, getGoal, isVisited, isDiscovered }) {
  const canvas = h('canvas.mm-canvas');
  const scale = h('div.mm-scale', h('i'), h('span', '100 m'));
  const north = h('div.mm-north', 'N');
  const hint = h('div.mm-hint', h('span.ui-key', 'M'));
  const legend = h('div.mm-legend',
    h('span', h('i.mm-lg-you'), tr('map.you')), h('span', h('i.mm-lg-dock'), tr('map.dock')),
    h('span', h('i.mm-lg-lm'), tr('story')));
  const el = h('div.mm', canvas, north, scale, hint, legend);
  const g = canvas.getContext('2d');

  const imagery = ctx.layers?.terrain?.imagery;
  const b = ctx.config.bounds;
  const rect = imagery?.overviewRect || { x0: b.xMin, z0: b.zMin, x1: b.xMax, z1: b.zMax };
  let base = null;       // canvas with the (graded) overview
  let ppm = 1;           // base pixels per metre
  let large = false;
  let cw = 0, ch = 0, dpr = 1;

  function bake(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const cg = c.getContext('2d');
    // Quieter photo so the red/black symbols read: lower saturation, a touch lighter.
    cg.filter = 'saturate(0.5) contrast(0.9) brightness(1.14)';
    cg.drawImage(img, 0, 0);
    cg.filter = 'none';
    base = c; ppm = c.width / (rect.x1 - rect.x0);
    dirty = true;
  }

  function bakeRoads() {
    const roads = ctx.roads;
    const c = document.createElement('canvas');
    ppm = 0.64;
    c.width = Math.round((rect.x1 - rect.x0) * ppm); c.height = Math.round((rect.z1 - rect.z0) * ppm);
    const cg = c.getContext('2d');
    cg.fillStyle = '#e4ded3'; cg.fillRect(0, 0, c.width, c.height);
    // lake: below the lake level
    const hf = ctx.heightfield;
    if (hf?.isLake) {
      cg.fillStyle = '#b9cbd3';
      const step = 8;
      for (let z = rect.z0; z < rect.z1; z += step) for (let x = rect.x0; x < rect.x1; x += step) {
        if (hf.isLake(x, z)) cg.fillRect((x - rect.x0) * ppm, (z - rect.z0) * ppm, step * ppm + 0.5, step * ppm + 0.5);
      }
    }
    cg.strokeStyle = '#8f877b'; cg.lineCap = 'round'; cg.lineJoin = 'round';
    for (const w of roads?.ways ?? []) {
      if (w.tunnel || !w.pts || w.pts.length < 4) continue;
      const major = /primary|secondary|tertiary|residential|living|pedestrian|unclassified/.test(w.kind);
      cg.lineWidth = major ? 2 : 0.8;
      cg.beginPath();
      for (let i = 0; i < w.pts.length; i += 2) {
        const px = (w.pts[i] - rect.x0) * ppm, pz = (w.pts[i + 1] - rect.z0) * ppm;
        if (i === 0) cg.moveTo(px, pz); else cg.lineTo(px, pz);
      }
      cg.stroke();
    }
    base = c; dirty = true;
  }

  const url = imagery?.overviewUrl ?? (imagery ? null : dataUrl('imagery/overview.webp'));
  if (url) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => bake(img);
    img.onerror = () => bakeRoads();
    img.src = url;
  } else {
    bakeRoads();
  }

  let dirty = true;
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), hh = Math.max(1, Math.round(r.height * dpr));
    if (w !== canvas.width || hh !== canvas.height) { canvas.width = w; canvas.height = hh; }
    cw = r.width; ch = r.height;
    dirty = true;
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  ro?.observe(canvas);

  const drawn = { x: NaN, z: NaN, h: NaN, mpp: 1 };
  /** Has the player moved on the map by what one could see since it was drawn? (a fifth of a pixel, half a degree) */
  const stale = (s) => !(Math.abs(s.x - drawn.x) < 0.2 * drawn.mpp && Math.abs(s.z - drawn.z) < 0.2 * drawn.mpp && Math.abs(s.heading - drawn.h) < 0.01);

  function draw(state) {
    if (!cw) resize();
    if (!cw || !ch) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = PAPER;
    g.fillRect(0, 0, cw, ch);
    // View: metres → css px.
    let cx, cz, mpp; // centre + metres per css pixel
    if (large) {
      mpp = Math.max((rect.x1 - rect.x0) / cw, (rect.z1 - rect.z0) / ch);
      cx = (rect.x0 + rect.x1) / 2; cz = (rect.z0 + rect.z1) / 2;
    } else {
      mpp = SMALL_SPAN / Math.max(cw, ch);
      cx = state ? state.x : 0; cz = state ? state.z : 0;
    }
    if (state) { drawn.x = state.x; drawn.z = state.z; drawn.h = state.heading; drawn.mpp = mpp; }
    const sx = (x) => cw / 2 + (x - cx) / mpp;
    const sz = (z) => ch / 2 + (z - cz) / mpp;
    if (base) {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      // source rect (base pixels) for the visible metres
      const mx0 = cx - (cw / 2) * mpp, mz0 = cz - (ch / 2) * mpp;
      g.drawImage(base, (mx0 - rect.x0) * ppm, (mz0 - rect.z0) * ppm, cw * mpp * ppm, ch * mpp * ppm, 0, 0, cw, ch);
    }
    // Outside the playable area: paper.
    g.fillStyle = PAPER;
    const ax0 = sx(rect.x0), ax1 = sx(rect.x1), az0 = sz(rect.z0), az1 = sz(rect.z1);
    if (ax0 > 0) g.fillRect(0, 0, ax0, ch);
    if (ax1 < cw) g.fillRect(ax1, 0, cw - ax1, ch);
    if (az0 > 0) g.fillRect(0, 0, cw, az0);
    if (az1 < ch) g.fillRect(0, az1, cw, ch - az1);

    const inView = (x, y, m = 12) => x > -m && y > -m && x < cw + m && y < ch + m;

    // Landmarks: ink ring (discovered: filled ink with paper dot).
    const lms = getLandmarks();
    const labels = [];
    for (const lm of lms) {
      const at = foot(lm), x = sx(at.x), y = sz(at.z); // where its story is told
      if (!inView(x, y)) continue;
      const done = isDiscovered(lm);
      g.beginPath(); g.arc(x, y, large ? 6 : 5.5, 0, Math.PI * 2);
      g.fillStyle = done ? INK : PAPER; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke();
      if (done) { g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fillStyle = PAPER; g.fill(); }
      if (large) labels.push({ x, y, text: shortName(lm.name), done });
    }
    // Goal: a thin red target ring around the sight Noélie points to.
    const goal = getGoal();
    if (goal) {
      const at = foot(goal), x = sx(at.x), y = sz(at.z);
      if (inView(x, y, 16)) {
        g.beginPath(); g.arc(x, y, large ? 11 : 12, 0, Math.PI * 2);
        g.lineWidth = 2.5; g.strokeStyle = RED; g.stroke();
      }
    }
    // Docks: ink squares with a paper edge (visited: red).
    for (const d of getDocks()) {
      const x = sx(d.x), y = sz(d.z);
      if (!inView(x, y)) continue;
      const s = large ? 9 : 10;
      g.fillStyle = PAPER; g.fillRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4);
      g.fillStyle = isVisited(d) ? RED : INK; g.fillRect(x - s / 2, y - s / 2, s, s);
    }
    if (labels.length) {
      // Greedy placement: right of the symbol, else left; skip labels that would collide.
      g.font = '700 11px "Helvetica Neue", Helvetica, Arial, sans-serif';
      const placed = [];
      const hit = (r) => placed.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0);
      labels.sort((a, b) => (b.done - a.done) || (a.y - b.y));
      for (const l of labels) {
        const w = g.measureText(l.text).width + 6;
        const tries = [[l.x + 9, l.y - 7], [l.x - 9 - w, l.y - 7], [l.x - w / 2, l.y + 9], [l.x - w / 2, l.y - 23]];
        for (const [x0, y0] of tries) {
          const r = { x0, y0, x1: x0 + w, y1: y0 + 14 };
          if (x0 < 2 || r.x1 > cw - 2 || y0 < 2 || r.y1 > ch - 30 || hit(r)) continue;
          placed.push(r);
          g.fillStyle = PAPER; g.fillRect(r.x0, r.y0, w, 14);
          g.fillStyle = INK; g.fillText(l.text, r.x0 + 3, r.y0 + 11);
          break;
        }
      }
    }
    // Player arrow.
    if (state) {
      const x = sx(state.x), y = sz(state.z);
      g.save();
      g.translate(Math.max(8, Math.min(cw - 8, x)), Math.max(8, Math.min(ch - 8, y)));
      g.rotate(state.heading || 0);
      const s = large ? 1 : 1.15;
      g.beginPath();
      g.moveTo(0, -10 * s); g.lineTo(7 * s, 8 * s); g.lineTo(0, 4 * s); g.lineTo(-7 * s, 8 * s); g.closePath();
      g.lineJoin = 'miter';
      g.lineWidth = 3; g.strokeStyle = PAPER; g.stroke();
      g.fillStyle = RED; g.fill();
      g.restore();
    }
    // Scale bar: 100 m (small) / 500 m (large).
    const m = large ? 500 : 100;
    scale.firstChild.style.width = `${Math.round(m / mpp)}px`;
    if (scale.lastChild.textContent !== `${m} m`) scale.lastChild.textContent = `${m} m`;
    dirty = false;
  }

  return {
    el,
    get large() { return large; },
    setLarge(v) { large = !!v; el.classList.toggle('is-large', large); dirty = true; requestAnimationFrame(resize); },
    toggle() { this.setLarge(!large); },
    draw,
    get dirty() { return dirty; },
    stale,
    dispose() { ro?.disconnect(); },
  };
}

function shortName(n) {
  return String(n || '').replace(/^Cathédrale de Lausanne$/, 'Cathédrale').replace(/^Gare de Lausanne$/, 'Gare');
}

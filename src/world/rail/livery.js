// Livery atlas, drawn by us on a canvas at runtime (no logo files): SBB red/white, IC2000, FV-Dosto,
// Regio-Dosto, FLIRT, TGV Lyria — colours and layouts read off Commons photos (reports/rail/ref/). Text is
// plain sans-serif in the operators' colours. RGB = sRGB albedo, A = 1 paint / ~0.3 glass (the material
// turns low alpha into glossy dark glass). Owner: rail agent.
import { ATLAS, SIDE_SLOT, FRONT_SLOT, DECAL_SLOT, SWATCH, SWATCHES, TYPES, TYPE_KEYS, FRONT_KEYS, profileParams } from './cars.js';

const COL = {
  sbbRed: '#c8161d', doorRed: '#cf1b23', white: '#e9ebea', silver: '#d6dadb', lightGrey: '#b7bcbf', midGrey: '#7c8285',
  darkGrey: '#3b4044', band: '#1d2226', glass: '#26323a', roof: '#8d9295', roofDark: '#5f6467', black: '#121416',
  lyriaRed: '#b3121d', lyriaDark: '#7a0d16', yellow: '#e8b10e', skirt: '#2c3033',
};

/** Decals: index = DECAL_SLOT; { text, fg, bg, font } */
export const DECALS = [
  { text: 'SBB CFF FFS', fg: '#151515', bg: COL.white, weight: 'bold', cross: true },
  { text: 'SBB CFF FFS', fg: '#f4f4f4', bg: COL.sbbRed, weight: 'bold', cross: true, crossWhite: true },
  { text: 'TGV Lyria', fg: '#ffffff', bg: COL.lyriaRed, weight: 'bold' },
  { text: 'TGV Lyria', fg: COL.lyriaRed, bg: COL.white, weight: 'bold' },
  { text: 'SBB CFF FFS', fg: '#151515', bg: COL.silver, weight: 'bold', cross: true },
];

/** Decal placements per type: { slot, z, y, w, h } (car frame). */
export const TYPE_DECALS = {
  re460: [{ slot: 1, z: 0, y: 1.75, w: 3.4, h: 0.42 }],
  ic2a: [{ slot: 0, z: 7.6, y: 2.36, w: 2.3, h: 0.3 }],
  ic2b: [{ slot: 0, z: 7.6, y: 2.36, w: 2.3, h: 0.3 }],
  ic2bt: [{ slot: 0, z: -7.6, y: 2.36, w: 2.3, h: 0.3 }],
  d502e: [{ slot: 4, z: 3.5, y: 2.38, w: 2.3, h: 0.3 }],
  d502m: [],
  k511e: [{ slot: 0, z: 4.0, y: 2.36, w: 2.3, h: 0.3 }],
  k511m: [],
  f523e: [{ slot: 0, z: 1.0, y: 2.72, w: 2.2, h: 0.28 }],
  f523m: [],
  tgvp: [{ slot: 2, z: -3.0, y: 2.0, w: 3.4, h: 0.5 }],
  tgvt: [{ slot: 3, z: 0, y: 2.45, w: 2.8, h: 0.38 }],
};

/** Paint the whole atlas → HTMLCanvasElement | OffscreenCanvas. */
export function paintAtlas(makeCanvas) {
  const cv = makeCanvas(ATLAS.W, ATLAS.H);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = COL.white;
  ctx.fillRect(0, 0, ATLAS.W, ATLAS.H);
  for (const key of TYPE_KEYS) paintSide(ctx, key);
  for (const key of FRONT_KEYS) paintFront(ctx, key);
  DECALS.forEach((d, i) => paintDecal(ctx, i, d));
  paintSwatches(ctx);
  return cv;
}

function painter(ctx, key) {
  const t = TYPES[key];
  const r = SIDE_SLOT(TYPE_KEYS.indexOf(key));
  const { vOfY } = profileParams(t);
  const L = t.L;
  // the panel is drawn with the car front on the LEFT (the right side's view); the left side reuses it
  // mirrored in u, which only matters for text — that lives on separate decal quads.
  const X = (z) => r.x + ((L / 2 - z) / L) * r.w;
  const Y = (y) => r.y + (1 - vOfY(y)) * r.h;
  const ppm = r.w / L;
  const rect = (z0, z1, y0, y1, col) => {
    const xa = X(Math.max(z0, z1)), xb = X(Math.min(z0, z1));
    const ya = Y(Math.max(y0, y1)), yb = Y(Math.min(y0, y1));
    ctx.fillStyle = col; ctx.fillRect(xa, ya, xb - xa, yb - ya);
  };
  const rrect = (z0, z1, y0, y1, rad, col) => {
    const xa = X(Math.max(z0, z1)), xb = X(Math.min(z0, z1));
    const ya = Y(Math.max(y0, y1)), yb = Y(Math.min(y0, y1));
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(xa, ya, xb - xa, yb - ya, rad * ppm); ctx.fill();
  };
  const glass = (z0, z1, y0, y1, rad = 0.12) => {
    rrect(z0, z1, y0, y1, rad, COL.glass);
    const xa = X(Math.max(z0, z1)), xb = X(Math.min(z0, z1));
    const ya = Y(Math.max(y0, y1)), yb = Y(Math.min(y0, y1));
    // sky reflection gradient baked lightly into the albedo (the material adds the real reflection)
    const gr = ctx.createLinearGradient(0, ya, 0, yb);
    gr.addColorStop(0, 'rgba(120,135,150,0.25)'); gr.addColorStop(1, 'rgba(10,14,18,0.0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(xa, ya, xb - xa, yb - ya, rad * ppm); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath(); ctx.roundRect(xa + 1, ya + 1, xb - xa - 2, yb - ya - 2, rad * ppm); ctx.fill(); ctx.restore();
  };
  const line = (z0, z1, y0, y1, col, w = 1.5) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(X(z0), Y(y0)); ctx.lineTo(X(z1), Y(y1)); ctx.stroke(); };
  const door = (zc, w, y0, y1, col = COL.doorRed, win = true) => {
    rect(zc - w / 2, zc + w / 2, y0, y1, col);
    line(zc, zc, y0 + 0.05, y1 - 0.05, 'rgba(0,0,0,0.55)', 2);           // leaf joint
    line(zc - w / 2, zc - w / 2, y0, y1, 'rgba(0,0,0,0.5)', 2); line(zc + w / 2, zc + w / 2, y0, y1, 'rgba(0,0,0,0.5)', 2);
    if (win) { glass(zc - w / 2 + 0.12, zc - 0.07, y0 + (y1 - y0) * 0.42, y1 - 0.18, 0.08); glass(zc + 0.07, zc + w / 2 - 0.12, y0 + (y1 - y0) * 0.42, y1 - 0.18, 0.08); }
    rrect(zc - 0.09, zc + 0.09, y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.3 + 0.18, 0.09, '#2a2a2a'); // push button
  };
  const grime = () => {
    // soft dirt towards the bottom and on the roof edge, a few streaks
    const g1 = ctx.createLinearGradient(0, Y(1.6), 0, Y(0));
    g1.addColorStop(0, 'rgba(60,50,40,0)'); g1.addColorStop(1, 'rgba(60,50,40,0.28)');
    ctx.fillStyle = g1; ctx.fillRect(r.x, Y(1.6), r.w, Y(0) - Y(1.6));
    const g2 = ctx.createLinearGradient(0, r.y, 0, Y(t.H - 0.6));
    g2.addColorStop(0, 'rgba(50,45,40,0.35)'); g2.addColorStop(1, 'rgba(50,45,40,0)');
    ctx.fillStyle = g2; ctx.fillRect(r.x, r.y, r.w, Y(t.H - 0.6) - r.y);
  };
  return { t, r, L, X, Y, rect, rrect, glass, line, door, grime, ppm };
}

function paintSide(ctx, key) {
  const p = painter(ctx, key);
  const { t, L, rect, glass, line, door, grime } = p;
  const H = t.H;
  ctx.save();
  ctx.beginPath(); ctx.rect(p.r.x, p.r.y, p.r.w, p.r.h); ctx.clip();
  const nose = t.nose;
  const nz = nose ? L / 2 - nose.len : L / 2;
  if (key === 're460') {
    rect(-L / 2, L / 2, 0, H + 1, COL.sbbRed);
    rect(-L / 2, L / 2, 3.72, H + 1, COL.roofDark);
    rect(-L / 2, L / 2, 0, 1.3, COL.skirt);
    for (const e of [1, -1]) {
      // windscreen wraps round the nose, side cab window, cab door
      rect(e * (L / 2 - nose.len * 0.92), e * (L / 2 + 0.1), 2.3, H + 1, COL.band);
      glass(e * (L / 2 - nose.len * 0.85), e * (L / 2), 2.4, 3.6, 0.05);
      glass(e * (L / 2 - 2.6), e * (L / 2 - 1.85), 2.35, 3.25, 0.1);
      line(e * (L / 2 - 2.75), e * (L / 2 - 2.75), 1.35, 3.45, 'rgba(0,0,0,0.6)', 2);
      line(e * (L / 2 - 1.7), e * (L / 2 - 1.7), 1.35, 3.45, 'rgba(0,0,0,0.6)', 2);
      rect(e * (L / 2 - 2.35), e * (L / 2 - 2.15), 1.4, 1.95, '#2a2a2a');
    }
    // ventilation grilles (vertical louvres)
    for (const zc of [-4.2, 0, 4.2]) {
      rect(zc - 1.6, zc + 1.6, 2.55, 3.45, '#9e1218');
      for (let z = zc - 1.55; z < zc + 1.55; z += 0.06) line(z, z, 2.58, 3.42, 'rgba(0,0,0,0.35)', 1.2);
    }
    line(-L / 2, L / 2, 1.32, 1.32, 'rgba(0,0,0,0.5)', 2);
  } else if (t.fam === 'dosto') {
    const lyria = key === 'tgvt';
    const body = key.startsWith('d502') ? COL.silver : COL.white;
    rect(-L / 2, L / 2, 0, H + 1, body);
    rect(-L / 2, L / 2, H - 0.42, H + 1, COL.roof);
    rect(-L / 2, L / 2, 0, 0.95, lyria ? COL.lyriaRed : COL.darkGrey);
    const inner = L / 2 - 5.3;
    const z0 = -inner, z1 = nose ? Math.min(inner, nz - 1.2) : inner;
    // lower and upper deck window bands
    const lw = lyria ? [1.05, 1.9] : [1.08, 2.08], uw = lyria ? [2.95, 3.75] : [2.78, 3.88];
    rect(z0, z1, lw[0] - 0.05, lw[1] + 0.05, COL.band);
    rect(z0, z1, uw[0] - 0.05, uw[1] + 0.05, COL.band);
    const pane = lyria ? 1.25 : 1.75;
    for (let z = z0 + 0.1; z + pane <= z1; z += pane + 0.18) { glass(z, z + pane, lw[0], lw[1]); glass(z, z + pane, uw[0], uw[1], 0.16); }
    // vestibules over the bogies: small windows; doors at the transition
    for (const e of [1, -1]) {
      if (nose && e === 1) continue;
      glass(e * (L / 2 - 3.3), e * (L / 2 - 1.6), 1.75, 2.55, 0.1);
      door(e * (L / 2 - 4.55), 1.35, lyria ? 1.0 : 0.5, 2.62, lyria ? COL.lyriaRed : COL.doorRed);
    }
    if (key === 'ic2a') {
      rect(z0, z1, uw[1] + 0.07, uw[1] + 0.16, COL.yellow);
      ctx.fillStyle = '#111'; ctx.font = `bold ${Math.round(0.45 * p.ppm)}px Helvetica, Arial, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('1', p.X(L / 2 - 6.2), p.Y(2.15));
    }
    if (lyria) { rect(-L / 2, L / 2, uw[1] + 0.12, uw[1] + 0.2, COL.lyriaRed); }
    if (nose) {
      // cab: red nose, black wrap-round windscreen, side cab window, cab door
      const nb = key === 'ic2bt' ? COL.sbbRed : COL.sbbRed;
      if (key === 'd502e') {
        // FV-Dosto: red nose sweeping back along the lower body
        ctx.fillStyle = nb; ctx.beginPath();
        ctx.moveTo(p.X(L / 2 + 0.1), p.Y(0)); ctx.lineTo(p.X(nz - 2.5), p.Y(0)); ctx.lineTo(p.X(nz - 0.6), p.Y(1.0));
        ctx.lineTo(p.X(nz + 0.2), p.Y(H + 1)); ctx.lineTo(p.X(L / 2 + 0.1), p.Y(H + 1)); ctx.fill();
        rect(nz + 0.5, L / 2 + 0.1, 0, 0.75, COL.darkGrey);
      } else if (key === 'k511e') {
        rect(nz - 0.4, L / 2 + 0.1, 1.55, H + 1, nb);
        rect(nz - 0.4, L / 2 + 0.1, 0, 1.55, COL.lightGrey);
        rect(nz - 0.4, L / 2 + 0.1, 0, 0.7, COL.skirt);
      } else {
        rect(nz - 0.6, L / 2 + 0.1, 1.15, H + 1, nb);
      }
      rect(nz + nose.len * 0.18, L / 2 + 0.1, key === 'ic2bt' ? 2.75 : 2.25, H + 1, COL.band);
      glass(nz + nose.len * 0.25, L / 2, key === 'ic2bt' ? 2.85 : 2.35, H - 0.1, 0.05);
      glass(nz - 0.9, nz - 0.15, 2.35, 3.2, 0.1);
      line(nz - 1.05, nz - 1.05, 0.9, 3.4, 'rgba(0,0,0,0.6)', 2);
    }
    // body panel joints
    for (let z = -L / 2 + 2.0; z < L / 2; z += 4.0) line(z, z, 0.95, 1.05, 'rgba(0,0,0,0.25)', 1);
  } else if (t.fam === 'single') {
    rect(-L / 2, L / 2, 0, H + 1, COL.white);
    rect(-L / 2, L / 2, H - 0.35, H + 1, COL.roof);
    rect(-L / 2, L / 2, 0, 0.82, COL.darkGrey);
    const z1 = nose ? nz - 0.2 : L / 2 - 0.2;
    rect(-L / 2 + 0.2, z1, 1.2, 2.5, COL.band);
    const doors = nose ? [nz - 2.2, -L / 2 + 3.4] : [L / 2 - 2.6, -L / 2 + 2.6];
    for (let z = -L / 2 + 0.4; z + 1.5 <= z1; z += 1.72) {
      if (doors.some((d) => Math.abs(z + 0.75 - d) < 1.25)) continue;
      glass(z, z + 1.5, 1.28, 2.42, 0.1);
    }
    for (const d of doors) door(d, 1.3, 0.62, 2.55);
    if (nose) {
      rect(nz - 0.3, L / 2 + 0.1, 0, H + 1, COL.sbbRed);
      rect(nz - 0.3, L / 2 + 0.1, 0, 1.0, COL.lightGrey);
      rect(nz - 0.3, L / 2 + 0.1, 0, 0.6, COL.skirt);
      rect(nz + nose.len * 0.15, L / 2 + 0.1, 1.95, H + 1, COL.band);
      glass(nz + nose.len * 0.22, L / 2, 2.05, H - 0.1, 0.05);
      glass(nz - 0.2 - 0.7, nz - 0.25, 1.45, 2.4, 0.08);
    }
  } else if (key === 'tgvp') {
    rect(-L / 2, L / 2, 0, H + 1, COL.silver);
    rect(-L / 2, L / 2, 3.65, H + 1, COL.roof);
    rect(-L / 2, L / 2, 0, 1.25, COL.skirt);
    rect(-L / 2, nz + 1.0, 1.25, 1.55, COL.lyriaRed);
    // red nose
    ctx.fillStyle = COL.lyriaRed; ctx.beginPath();
    ctx.moveTo(p.X(L / 2 + 0.1), p.Y(0)); ctx.lineTo(p.X(nz - 1.0), p.Y(1.25)); ctx.lineTo(p.X(nz + 1.5), p.Y(H + 1)); ctx.lineTo(p.X(L / 2 + 0.1), p.Y(H + 1)); ctx.fill();
    rect(nz + nose.len * 0.35, L / 2 + 0.1, 1.95, H + 1, COL.band);
    glass(nz + nose.len * 0.4, L / 2, 2.05, H - 0.1, 0.05);
    glass(nz - 0.2, nz + 0.6, 2.2, 3.0, 0.1);
    for (const zc of [-6.5, -3.5, 0.5]) { rect(zc - 1.2, zc + 1.2, 2.3, 3.3, '#9fa4a7'); for (let z = zc - 1.15; z < zc + 1.15; z += 0.07) line(z, z, 2.33, 3.27, 'rgba(0,0,0,0.3)', 1.2); }
  }
  grime();
  ctx.restore();
}

function paintFront(ctx, key) {
  const t = TYPES[key];
  const r = FRONT_SLOT(FRONT_KEYS.indexOf(key));
  const X = (x) => r.x + (0.5 + x / t.W) * r.w;
  const Y = (y) => r.y + (1 - y / t.H) * r.h;
  const red = key === 'tgvp' ? COL.lyriaRed : COL.sbbRed;
  ctx.fillStyle = red; ctx.fillRect(r.x, r.y, r.w, r.h);
  // lower part: skirt / bumper
  ctx.fillStyle = key === 'k511e' || key === 'f523e' ? COL.lightGrey : COL.skirt;
  ctx.fillRect(r.x, Y(1.0), r.w, Y(0) - Y(1.0));
  ctx.fillStyle = COL.skirt; ctx.fillRect(r.x, Y(0.6), r.w, Y(0) - Y(0.6));
  // windscreen band at the top of the tip face
  const top = t.nose.top;
  ctx.fillStyle = COL.band; ctx.fillRect(r.x, Y(top + 0.2), r.w, Y(Math.max(0, top - 0.35)) - Y(top + 0.2));
  // headlights (white, 3-light Swiss pattern: two low, one high) and small red tail lights
  const hl = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(X(x - w / 2), Y(y + h / 2), (w / t.W) * r.w, (h / t.H) * r.h, 4); ctx.fill(); };
  const yl = key === 're460' ? 1.75 : key === 'tgvp' ? 1.0 : 1.25;
  for (const s of [-1, 1]) {
    hl(s * t.W * t.nose.w * 0.32, yl, 0.34, 0.16, '#f2f2ea');
    hl(s * t.W * t.nose.w * 0.32 + s * 0.22, yl, 0.1, 0.1, '#8b0b0b');
  }
  if (key === 're460' || key === 'ic2bt') hl(0, top - 0.55, 0.3, 0.14, '#f2f2ea');
  // a little dirt
  const g = ctx.createLinearGradient(0, Y(1.2), 0, Y(0));
  g.addColorStop(0, 'rgba(40,30,20,0)'); g.addColorStop(1, 'rgba(40,30,20,0.35)');
  ctx.fillStyle = g; ctx.fillRect(r.x, Y(1.2), r.w, Y(0) - Y(1.2));
}

function paintDecal(ctx, i, d) {
  const r = DECAL_SLOT(i);
  ctx.fillStyle = d.bg; ctx.fillRect(r.x, r.y, r.w, r.h);
  let x = r.x + r.w / 2;
  ctx.font = `${d.weight} ${Math.round(r.h * 0.62)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (d.cross) {
    // a red square with a white cross (the Swiss flag), then the text — our own mark, not the SBB logo
    const s = r.h * 0.62, cx = r.x + r.w * 0.12, cy = r.y + r.h / 2;
    ctx.fillStyle = d.crossWhite ? '#ffffff' : '#d8232a'; ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
    ctx.fillStyle = d.crossWhite ? '#d8232a' : '#ffffff';
    ctx.fillRect(cx - s * 0.1, cy - s * 0.32, s * 0.2, s * 0.64); ctx.fillRect(cx - s * 0.32, cy - s * 0.1, s * 0.64, s * 0.2);
    x = r.x + r.w * 0.58;
  }
  ctx.fillStyle = d.fg;
  ctx.fillText(d.text, x, r.y + r.h / 2 + 1);
}

function paintSwatches(ctx) {
  const c = {
    bogie: '#2b2d2e', black: '#101112', roofgrey: '#6f7476', steel: '#8b8f91', bellows: '#1b1c1d', underfloor: '#353839',
    wheel: '#4a4644', insul: '#6b3a22', red: COL.sbbRed, white: COL.white, lightgrey: '#c9cdcf', skirt: COL.skirt,
    pantograph: '#55595b', glassdark: COL.glass, yellow: COL.yellow, darkred: COL.lyriaDark,
  };
  SWATCHES.forEach((n, i) => { ctx.fillStyle = c[n]; ctx.fillRect(SWATCH.x + i * 32, SWATCH.y, 32, 32); });
}

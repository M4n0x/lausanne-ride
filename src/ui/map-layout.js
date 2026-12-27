// Pure geometry for the minimap: projection, label placement avoiding stations, tooltip clamping, and dock hit testing.
// Pure (no DOM / Three): test/minimap.test.js.

export const SMALL_SPAN = 600; // metres across in small mode

/** Map projection: world metres (x, z) → CSS pixels inside the canvas (cw × ch). */
export function mapTransform(rect, cw, ch, large, state) {
  let cx, cz, mpp;
  if (large) {
    mpp = Math.max((rect.x1 - rect.x0) / cw, (rect.z1 - rect.z0) / ch);
    cx = (rect.x0 + rect.x1) / 2;
    cz = (rect.z0 + rect.z1) / 2;
  } else {
    mpp = SMALL_SPAN / Math.max(cw, ch);
    cx = state ? state.x : 0;
    cz = state ? state.z : 0;
  }
  return {
    cx, cz, mpp,
    sx: (x) => cw / 2 + (x - cx) / mpp,
    sz: (z) => ch / 2 + (z - cz) / mpp,
  };
}

const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Greedy label placement on the large map: avoids previously placed labels and any obstacle boxes
 * (such as bike station squares so stations stay clearly visible and clickable).
 * Each item in `labels` has { x, y, text, w, done? }; returns placed boxes { ...label, x0, y0, x1, y1 }.
 */
export function placeLabels(labels, obstacles, cw, ch, { top = 32, bottom = 30, margin = 2, h = 14 } = {}) {
  const placed = [];
  const blocked = (r) => obstacles.some((o) => overlaps(r, o)) || placed.some((q) => overlaps(r, q));
  const sorted = [...labels].sort((a, b) => ((b.done ? 1 : 0) - (a.done ? 1 : 0)) || (a.y - b.y));
  for (const l of sorted) {
    const w = l.w;
    const tries = [
      [l.x + 9, l.y - h / 2],
      [l.x - 9 - w, l.y - h / 2],
      [l.x - w / 2, l.y + 9],
      [l.x - w / 2, l.y - 9 - h],
      [l.x + 14, l.y - h / 2],
      [l.x - 14 - w, l.y - h / 2],
      [l.x - w / 2, l.y + 14],
      [l.x - w / 2, l.y - 14 - h],
      [l.x + 19, l.y - h / 2],
      [l.x - 19 - w, l.y - h / 2],
      [l.x + 11, l.y + 9],
      [l.x - 11 - w, l.y + 9],
      [l.x + 11, l.y - 9 - h],
      [l.x - 11 - w, l.y - 9 - h],
    ];
    for (const [x0, y0] of tries) {
      const r = { ...l, x0, y0, x1: x0 + w, y1: y0 + h };
      if (r.x0 < margin || r.x1 > cw - margin || r.y0 < top || r.y1 > ch - bottom || blocked(r)) continue;
      placed.push(r);
      break;
    }
  }
  return placed;
}

/** Position a station tooltip near (x, y) inside (cw × ch): above by default, flipped below near the top bar. */
export function tipPosition(x, y, tipW, tipH, cw, ch, { top = 34, bottom = 34, pad = 8, gap = 14 } = {}) {
  const aboveY = y - gap - tipH;
  const belowY = y + gap;
  let ty;
  if (aboveY >= top) ty = aboveY;
  else if (belowY + tipH <= ch - bottom) ty = belowY;
  else ty = Math.max(top, Math.min(ch - bottom - tipH, aboveY));
  const tx = Math.max(pad, Math.min(cw - tipW - pad, x - tipW / 2));
  return { x: Math.round(tx), y: Math.round(ty), below: ty > y };
}

/** Pick the best station near pixel (px, py) within `radius`; discovered stations win near-ties. */
export function pickDock(docks, px, py, sx, sz, radius = 16, isVisited = (d) => d.visited === true) {
  let best = null, bestScore = Infinity;
  for (const d of docks) {
    const dist = Math.hypot(sx(d.x) - px, sz(d.z) - py);
    if (dist > radius) continue;
    const score = dist - (isVisited(d) ? 4 : 0);
    if (score < bestScore) { bestScore = score; best = d; }
  }
  return best;
}

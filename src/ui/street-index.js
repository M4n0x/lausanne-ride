// Street-name lookup for the HUD: uniform grid over named road segments (roads.json, ARCHITECTURE §6).
// Pure & Node-safe. Owner: hud agent.
//
//   const idx = buildStreetIndex(roads);           // once (≈ 10 ms for 6.7k ways)
//   idx.nearest(x, z, { radius: 15, y })            // → { name, kind, dist } | null
//   idx.candidates(x, z, { radius, y })             // → [{ name, kind, dist }] best per name, nearest first
//   const tracker = createStreetTracker(idx);       // adds hysteresis so the label doesn't flicker at junctions
//   tracker.update(x, z, y)                         // → name | null

const SKIP_KINDS = new Set(['elevator', 'platform', 'corridor', 'bus_stop', 'proposed', 'construction']);

export function buildStreetIndex(roads, { cell = 32 } = {}) {
  const ways = roads?.ways ?? [];
  const names = [];
  const kinds = [];
  const nameId = new Map();
  let nSeg = 0;
  const usable = [];
  const areas = []; // named squares: inside the polygon = distance 0
  for (const w of ways) {
    if (!w || !w.name || w.tunnel || w.indoor || SKIP_KINDS.has(w.kind)) continue;
    const pts = w.pts;
    if (!pts || pts.length < 4) continue;
    usable.push(w);
    nSeg += pts.length / 2 - 1;
    if (w.area && pts.length >= 6) {
      let ax0 = Infinity, az0 = Infinity, ax1 = -Infinity, az1 = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        ax0 = Math.min(ax0, pts[i]); ax1 = Math.max(ax1, pts[i]);
        az0 = Math.min(az0, pts[i + 1]); az1 = Math.max(az1, pts[i + 1]);
      }
      areas.push({ w, pts, ax0, az0, ax1, az1 });
    }
  }
  const seg = new Float32Array(nSeg * 4);
  const segY = new Float32Array(nSeg); // deck height for bridges, NaN otherwise
  const segWay = new Int32Array(nSeg);
  let xMin = Infinity, zMin = Infinity, xMax = -Infinity, zMax = -Infinity;
  let s = 0;
  for (const w of usable) {
    let id = nameId.get(w.name);
    if (id === undefined) { id = names.length; nameId.set(w.name, id); names.push(w.name); kinds.push(w.kind); }
    const p = w.pts;
    const bridgeY = w.bridge && Array.isArray(w.ys) && w.ys.length ? w.ys : null;
    for (let i = 0; i + 3 < p.length; i += 2) {
      seg[s * 4] = p[i]; seg[s * 4 + 1] = p[i + 1]; seg[s * 4 + 2] = p[i + 2]; seg[s * 4 + 3] = p[i + 3];
      const k = i / 2;
      segY[s] = bridgeY ? Math.min(bridgeY[k] ?? bridgeY[0], bridgeY[k + 1] ?? bridgeY[k] ?? bridgeY[0]) : NaN;
      segWay[s] = id;
      xMin = Math.min(xMin, p[i], p[i + 2]); xMax = Math.max(xMax, p[i], p[i + 2]);
      zMin = Math.min(zMin, p[i + 1], p[i + 3]); zMax = Math.max(zMax, p[i + 1], p[i + 3]);
      s++;
    }
  }
  if (!nSeg) {
    return { size: 0, names, nearest: () => null, candidates: () => [] };
  }
  const cols = Math.max(1, Math.ceil((xMax - xMin) / cell) + 1);
  const rows = Math.max(1, Math.ceil((zMax - zMin) / cell) + 1);
  // CSR layout: count → offsets → fill.
  const counts = new Uint32Array(cols * rows + 1);
  const cellRange = (a, b, lo) => [Math.floor((Math.min(a, b) - lo) / cell), Math.floor((Math.max(a, b) - lo) / cell)];
  const forCells = (i, fn) => {
    const [c0, c1] = cellRange(seg[i * 4], seg[i * 4 + 2], xMin);
    const [r0, r1] = cellRange(seg[i * 4 + 1], seg[i * 4 + 3], zMin);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * cols + c);
  };
  for (let i = 0; i < nSeg; i++) forCells(i, (k) => counts[k + 1]++);
  for (let k = 0; k < cols * rows; k++) counts[k + 1] += counts[k];
  const fill = counts.slice(0, cols * rows);
  const items = new Uint32Array(counts[cols * rows]);
  for (let i = 0; i < nSeg; i++) forCells(i, (k) => { items[fill[k]++] = i; });

  const best = new Float64Array(names.length).fill(Infinity);
  const touched = [];

  function scan(x, z, radius, y) {
    const c0 = Math.max(0, Math.floor((x - radius - xMin) / cell)), c1 = Math.min(cols - 1, Math.floor((x + radius - xMin) / cell));
    const r0 = Math.max(0, Math.floor((z - radius - zMin) / cell)), r1 = Math.min(rows - 1, Math.floor((z + radius - zMin) / cell));
    const r2 = radius * radius;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const k = r * cols + c;
        for (let j = counts[k]; j < counts[k + 1]; j++) {
          const i = items[j];
          // Under a bridge (well below its deck)? Then that bridge isn't "your" street.
          if (Number.isFinite(y) && Number.isFinite(segY[i]) && y < segY[i] - 3) continue;
          const ax = seg[i * 4], az = seg[i * 4 + 1], bx = seg[i * 4 + 2], bz = seg[i * 4 + 3];
          const dx = bx - ax, dz = bz - az;
          const L = dx * dx + dz * dz;
          let t = L > 0 ? ((x - ax) * dx + (z - az) * dz) / L : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = ax + dx * t - x, ez = az + dz * t - z;
          const d2 = ex * ex + ez * ez;
          if (d2 > r2) continue;
          const id = segWay[i];
          if (best[id] === Infinity) touched.push(id);
          if (d2 < best[id]) best[id] = d2;
        }
      }
    }
  }

  function candidates(x, z, { radius = 15, y } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return [];
    scan(x, z, radius, y);
    for (const a of areas) {
      if (x < a.ax0 || x > a.ax1 || z < a.az0 || z > a.az1 || !pointInRing(a.pts, x, z)) continue;
      const id = nameId.get(a.w.name);
      if (best[id] === Infinity) touched.push(id);
      best[id] = 0;
    }
    const out = touched.map((id) => ({ name: names[id], kind: kinds[id], dist: Math.sqrt(best[id]) }));
    for (const id of touched) best[id] = Infinity;
    touched.length = 0;
    out.sort((a, b) => a.dist - b.dist);
    return out;
  }

  return {
    size: nSeg,
    names,
    candidates,
    nearest(x, z, o) { return candidates(x, z, o)[0] ?? null; },
  };
}

function pointInRing(p, x, z) {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Hysteresis wrapper: keep the current street while it stays within `radius`, unless another
 * street is closer by more than `margin` metres. Avoids flicker at crossings.
 */
export function createStreetTracker(index, { radius = 15, margin = 3, keepRadius = 20 } = {}) {
  let current = null;
  return {
    get current() { return current; },
    reset() { current = null; },
    update(x, z, y) {
      const list = index.candidates(x, z, { radius: Math.max(radius, keepRadius), y });
      const best = list[0] && list[0].dist <= radius ? list[0] : null;
      const cur = current ? list.find((c) => c.name === current) : null;
      if (cur && cur.dist <= keepRadius && (!best || best.name === current || best.dist > cur.dist - margin)) return current;
      current = best ? best.name : null;
      return current;
    },
  };
}

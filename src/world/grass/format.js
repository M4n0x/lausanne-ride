// Grass data + pure helpers — Node-safe (no three.js, no DOM). Owner: grass agent.
//
// public/data/grass/ (pipeline/grass/build_mask.py):
//   meta.json        { cols, rows, res, x0, z0, lengthMax, mask, hedges, ... }
//   tiles.bin.gz     what the game loads (meta.tiles): the same as mask.bin.gz in cells of 4 m and 8 m
//   mask.bin.gz      u8 density 0..3 per 1 m cell (cols × rows, row 0 = north), then
//                    u8 length 0..7 per 2 m cell ((cols/2) × (rows/2)), length = v / 7 × lengthMax
//   hedges.bin.gz    10 B per segment: i16 x0, z0, x1, z1 (dm), u8 height (× 0.02 m), u8 width (× 0.01 m)

export const GRASS_META = 'grass/meta.json';

/** Tile edge (m) of the recycled grass patches. */
export const TILE = 4;
/** Rings (m, 3D distance camera → tile centre): near = full patch, far = sparse prefix of the same patch. */
export const NEAR_R = 24;
export const FAR_R = 78;
/** Fraction of the patch's blades drawn by the far ring. */
export const FAR_FRACTION = 0.16;
/** No grass at all when the camera is this high above the ground (flyover). */
export const MAX_CAM_AGL = 150;

/** Parse mask.bin(.gz, already inflated) → { density: Uint8Array(cols*rows, 0..3), length: Uint8Array, ... }. */
export function parseMask(buf, meta) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const n1 = meta.cols * meta.rows;
  const lc = meta.cols >> 1, lr = meta.rows >> 1;
  if (u8.length !== n1 + lc * lr) throw new Error(`grass mask size ${u8.length} != ${n1 + lc * lr}`);
  return {
    cols: meta.cols, rows: meta.rows, res: meta.res, x0: meta.x0, z0: meta.z0,
    lengthMax: meta.lengthMax ?? 0.6,
    density: u8.subarray(0, n1),
    length: u8.subarray(n1),
    lcols: lc, lrows: lr,
  };
}

/** Nearest-cell density 0..1 at (x, z); 0 outside. */
export function densityAt(mask, x, z) {
  const i = Math.floor((x - mask.x0) / mask.res), j = Math.floor((z - mask.z0) / mask.res);
  if (i < 0 || j < 0 || i >= mask.cols || j >= mask.rows) return 0;
  return mask.density[j * mask.cols + i] / 3;
}

/** Nearest-cell blade length (m) at (x, z). */
export function lengthAt(mask, x, z) {
  const i = Math.floor((x - mask.x0) / (mask.res * 2)), j = Math.floor((z - mask.z0) / (mask.res * 2));
  if (i < 0 || j < 0 || i >= mask.lcols || j >= mask.lrows) return 0;
  return (mask.length[j * mask.lcols + i] / 7) * mask.lengthMax;
}

/**
 * Per-tile summary, computed lazily and cached: max density (0..3) and max length (m) inside the tile
 * (+ 1 cell border). → { tileMax(ti, tj) → [dens, len] | null, tx0, tz0, ncx, ncz }
 */
export function createTileIndex(mask, tile = TILE) {
  const ncx = Math.ceil((mask.cols * mask.res) / tile), ncz = Math.ceil((mask.rows * mask.res) / tile);
  const dens = new Int8Array(ncx * ncz).fill(-1);
  const len = new Float32Array(ncx * ncz);
  const per = Math.round(tile / mask.res);
  function compute(ti, tj) {
    let d = 0, l = 0;
    const i0 = Math.max(0, ti * per - 1), i1 = Math.min(mask.cols - 1, ti * per + per);
    const j0 = Math.max(0, tj * per - 1), j1 = Math.min(mask.rows - 1, tj * per + per);
    for (let j = j0; j <= j1; j++) {
      const row = j * mask.cols;
      for (let i = i0; i <= i1; i++) if (mask.density[row + i] > d) d = mask.density[row + i];
    }
    if (d > 0) {
      for (let j = j0 >> 1; j <= j1 >> 1; j++) for (let i = i0 >> 1; i <= i1 >> 1; i++) {
        const v = mask.length[j * mask.lcols + i];
        if (v > l) l = v;
      }
    }
    const k = tj * ncx + ti;
    dens[k] = d; len[k] = (l / 7) * mask.lengthMax;
  }
  return {
    ncx, ncz, tile, x0: mask.x0, z0: mask.z0,
    /** → [maxDensity 0..3, maxLength m] or null outside / empty. */
    tileMax(ti, tj) {
      if (ti < 0 || tj < 0 || ti >= ncx || tj >= ncz) return null;
      const k = tj * ncx + ti;
      if (dens[k] < 0) compute(ti, tj);
      return dens[k] > 0 ? [dens[k], len[k]] : null;
    },
  };
}

/** Kept fraction of the patch's blades at distance d (m): full near, thinning to a sparse far field, 0 at FAR_R. */
export function keepAt(d) {
  if (d <= 8) return 1;
  if (d <= NEAR_R) return 1 - (1 - FAR_FRACTION) * smooth((d - 8) / (NEAR_R - 8));
  if (d >= FAR_R) return 0;
  return FAR_FRACTION * (1 - smooth((d - NEAR_R - 30) / (FAR_R - NEAR_R - 30)));
}
const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

/** Halton(b) radical inverse — prefixes of the sequence are evenly spread (drawRange LOD). */
export function halton(i, b) {
  let f = 1, r = 0;
  for (let k = i; k > 0; k = Math.floor(k / b)) { f /= b; r += f * (k % b); }
  return r;
}

/**
 * Blade layout of one tile patch: count blades, positions in [0, tile)², ordered so every prefix is
 * evenly spread. → Float32Array(count * 4): x, z, rank (0..1, = index / count), random 0..1.
 */
export function bladeLayout(count, tile = TILE, seed = 1) {
  const out = new Float32Array(count * 4);
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const jx = (rnd() - 0.5) * 0.35 / Math.sqrt(count), jz = (rnd() - 0.5) * 0.35 / Math.sqrt(count);
    let x = halton(i + 17, 2) + jx, z = halton(i + 17, 3) + jz;
    x -= Math.floor(x); z -= Math.floor(z);
    out.set([x * tile, z * tile, i / count, rnd()], i * 4);
  }
  return out;
}

/**
 * Tiles to draw this frame. cam = {x, y, z}, ground = camera ground height, frustum(minX, minY, minZ,
 * maxX, maxY, maxZ) → bool (optional), heightAt(x, z) (for the tile box), out arrays reused.
 * Writes (x0, z0, seed, groundY) per tile into `near` / `far` (Float32Array, stride 4) → { nNear, nFar }.
 */
export function selectTiles(index, cam, groundY, heightAt, frustum, near, far, maxNear, maxFar) {
  let nn = 0, nf = 0;
  if (cam.y - groundY > MAX_CAM_AGL) return { nNear: 0, nFar: 0 };
  const T = index.tile;
  const h = cam.y - groundY;
  const reach = Math.sqrt(Math.max(FAR_R * FAR_R - h * h, 0));
  if (reach <= 0) return { nNear: 0, nFar: 0 };
  const ti0 = Math.floor((cam.x - reach - index.x0) / T), ti1 = Math.floor((cam.x + reach - index.x0) / T);
  const tj0 = Math.floor((cam.z - reach - index.z0) / T), tj1 = Math.floor((cam.z + reach - index.z0) / T);
  for (let tj = tj0; tj <= tj1; tj++) {
    for (let ti = ti0; ti <= ti1; ti++) {
      const m = index.tileMax(ti, tj);
      if (!m) continue;
      const x0 = index.x0 + ti * T, z0 = index.z0 + tj * T;
      const cx = x0 + T / 2, cz = z0 + T / 2;
      const gy = heightAt(cx, cz);
      // nearest point of the tile box to the camera (3D)
      const dx = Math.max(x0 - cam.x, 0, cam.x - x0 - T), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - T);
      const dy = Math.max(Math.abs(cam.y - gy) - T * 0.8, 0);
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= FAR_R) continue;
      if (frustum && !frustum(x0, gy - T * 0.8 - 0.5, z0, x0 + T, gy + T * 0.8 + m[1] + 0.5, z0 + T)) continue;
      const seed = ((ti * 73856093) ^ (tj * 19349663)) & 7;
      if (d < NEAR_R) {
        if (nn < maxNear) { near[nn * 4] = x0; near[nn * 4 + 1] = z0; near[nn * 4 + 2] = seed; near[nn * 4 + 3] = gy; nn++; }
      } else if (nf < maxFar) {
        far[nf * 4] = x0; far[nf * 4 + 1] = z0; far[nf * 4 + 2] = seed; far[nf * 4 + 3] = gy; nf++;
      }
    }
  }
  return { nNear: nn, nFar: nf };
}

/** Parse gardens.bin(.gz, inflated): the plants of the gardens measured by hand, 11 B each: a hedge record and its kind (1 box, 2 rose). */
export function parsePlants(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), n = Math.floor(u8.length / 11), a = new Uint8Array(n * 10), kind = new Uint8Array(n);
  for (let k = 0; k < n; k++) { a.set(u8.subarray(k * 11, k * 11 + 10), k * 10); kind[k] = u8[k * 11 + 10]; }
  return parseHedges(a).map((s, k) => ({ ...s, kind: kind[k] }));
}

/**
 * Shrubs of the planted beds in one square of the ground cover (terrain/cover.js): one per GAP m, a hand away from the bed's edge and clear
 * of what `taken(x, z)` says. Same place, same shrub.
 */
const SHRUB_GAP = 1.15;
/** The place of a shrub in the grid of all of them: what bushes.bin.gz lists as bare (parseBare). */
export const shrubKey = (x, z) => (Math.floor(z / SHRUB_GAP) + 2048) * 4096 + Math.floor(x / SHRUB_GAP) + 2048;
export function shrubsOf(pieces, inRing, taken = () => false, GAP = SHRUB_GAP) {
  const out = [];
  for (const [at, p] of pieces.entries()) {
    if (p.kind !== 2) continue;
    const over = pieces.slice(at + 1);                       // an outline drawn by hand on top (pipeline/cover/drawn.mjs): nothing grows through it
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const r = p.rings[0];
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    const inside = (x, z) => inRing(r, x, z) && !p.rings.slice(1).some((h) => inRing(h, x, z));
    for (let j = Math.floor(z0 / GAP); j <= z1 / GAP; j++) for (let i = Math.floor(x0 / GAP); i <= x1 / GAP; i++) {
      const h = (k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
      const x = (i + 0.3 + 0.4 * h(1)) * GAP, z = (j + 0.3 + 0.4 * h(2)) * GAP, a = h(3) * Math.PI, R = 0.5;
      if (![[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].every(([u, v]) => inside(x + u, z + v)) || taken(x, z) || over.some((q) => inRing(q.rings[0], x, z))) continue;
      out.push({ x0: x - 0.2 * Math.cos(a), z0: z - 0.2 * Math.sin(a), x1: x + 0.2 * Math.cos(a), z1: z + 0.2 * Math.sin(a), height: 0.5 + 0.5 * h(4), width: 0.75 + 0.2 * h(5), kind: 3 });
    }
  }
  return out;
}

/**
 * bushes.bin.gz (pipeline/trees/bushes.mjs; w19): what grows between knee and head height in the whole city, 5 B each. u16 count per square of 64 m (BUSH_GRID,
 * rows from north), then per field for all of them: x (0.25 m, from the one before in its square), z (0.25 m), angle (pi / 256), length (0.3 m) + 16 x width
 * (0.6 m + 0.2 m), height (0.1 m) + 128 when clipped. After them the places where no shrub of a bed grows, because a street, a pavement or a square is drawn
 * over the bed: their shrubKeys, sorted, each as the step from the one before, 7 bits a byte.
 */
export const BUSH_GRID = { x0: -1280, z0: -1536, cell: 64, cols: 40, rows: 48 };
export const BUSHES = 'grass/bushes.bin.gz';
export function encodeBushes(list, bare = []) {
  const { x0, z0, cell, cols, rows } = BUSH_GRID, squares = Array.from({ length: cols * rows }, () => []);
  for (const b of list) {
    const i = Math.floor((b.x - x0) / cell), j = Math.floor((b.z - z0) / cell);
    squares[j * cols + i].push([Math.floor((b.x - x0 - i * cell) * 4), Math.floor((b.z - z0 - j * cell) * 4), Math.round(((b.angle % Math.PI) + Math.PI) % Math.PI / Math.PI * 256) & 255,
      Math.min(15, Math.round(b.length / 0.3)) | (Math.max(0, Math.min(15, Math.round((b.width - 0.6) / 0.2))) << 4), Math.min(127, Math.round(b.height * 10)) | (b.clipped ? 128 : 0)]);
  }
  const all = squares.flatMap((q) => { q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); return q.map((r, k) => [k ? r[0] - q[k - 1][0] : r[0], ...r.slice(1)]); });
  const steps = [], keys = [...new Set(bare)].sort((a, b) => a - b);
  keys.forEach((k, i) => { let d = k - (i ? keys[i - 1] : 0); while (d > 127) { steps.push(d & 127 | 128); d = Math.floor(d / 128); } steps.push(d); });
  const out = new Uint8Array(cols * rows * 2 + all.length * 5 + steps.length);
  out.set(steps, cols * rows * 2 + all.length * 5);
  squares.forEach((q, k) => { out[2 * k] = q.length & 255; out[2 * k + 1] = q.length >> 8; });
  all.forEach((r, k) => r.forEach((v, f) => { out[cols * rows * 2 + f * all.length + k] = v; }));
  return out;
}
/** Points on the drawn outline of a bush (hedge.js: a free one is round and reaches 0.3 of its width past its axis, a clipped one a hand). */
export function bushOutline(b) {
  const ex = b.x1 - b.x0, ez = b.z1 - b.z0, l = Math.hypot(ex, ez) || 1, ux = ex / l, uz = ez / l, over = b.kind === 1 ? 0.25 : 0.3 * b.width, out = [], n = Math.max(1, Math.ceil(l / 0.45));
  const at = (u, v) => out.push([b.x0 + ux * u - uz * v, b.z0 + uz * u + ux * v]);
  for (let i = 0; i <= n; i++) for (const v of [-0.5, -0.25, 0, 0.25, 0.5]) at(l * i / n, v * b.width * (b.kind !== 1 && (i === 0 || i === n) ? 0.9 : 1));
  for (const u of [-over, l + over]) for (const v of b.kind === 1 ? [-0.4, 0, 0.4] : [-0.15, 0, 0.15]) at(u, v * b.width);
  return out;
}
const bushCount = (u8) => { let n = 0; for (let k = 0; k < BUSH_GRID.cols * BUSH_GRID.rows; k++) n += u8[2 * k] | (u8[2 * k + 1] << 8); return n; };
export function parseBare(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), bare = new Set();
  let key = 0, d = 0, unit = 1;
  for (let at = 2 * BUSH_GRID.cols * BUSH_GRID.rows + 5 * bushCount(u8); at < u8.length; at++) { d += (u8[at] & 127) * unit; if (u8[at] & 128) unit *= 128; else { bare.add(key += d); d = 0; unit = 1; } }
  return bare;
}
export function parseBushes(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), { x0, z0, cell, cols, rows } = BUSH_GRID, head = cols * rows * 2, n = bushCount(u8), out = new Array(n);
  for (let s = 0, k = 0; s < cols * rows; s++) for (let c = u8[2 * s] | (u8[2 * s + 1] << 8), x = 0; c > 0; c--, k++) {
    const f = (i) => u8[head + i * n + k]; x += f(0);
    const mx = x0 + (s % cols) * cell + (x + 0.5) / 4, mz = z0 + Math.floor(s / cols) * cell + (f(1) + 0.5) / 4, a = f(2) * Math.PI / 256, width = 0.6 + 0.2 * (f(3) >> 4);
    const h = Math.max(0.2, (f(3) & 15) * 0.3 + (f(4) > 127 ? 0 : width * 0.35)) / 2, ex = Math.cos(a) * h, ez = Math.sin(a) * h;   // a free bush is round: its body runs on into the ends
    out[k] = { x0: mx - ex, z0: mz - ez, x1: mx + ex, z1: mz + ez, height: (f(4) & 127) / 10, width, kind: f(4) > 127 ? 1 : 3 };
  }
  return out;
}

/** Parse hedges.bin(.gz, inflated) → Array<{x0, z0, x1, z1, height, width}>. */
export function parseHedges(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = Math.floor(u8.length / 10);
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    const o = k * 10;
    out[k] = {
      x0: dv.getInt16(o, true) / 10, z0: dv.getInt16(o + 2, true) / 10,
      x1: dv.getInt16(o + 4, true) / 10, z1: dv.getInt16(o + 6, true) / 10,
      height: u8[o + 8] * 0.02, width: u8[o + 9] * 0.01,
    };
  }
  return out;
}

/**
 * Leaf cards over a unit hedge (x 0..1 along, profile = [[z, y], ...] across, outward normals pn [[nz, ny]]).
 * Cards are spread by surface area (sides, top, 24 % on the end caps), stratified along x so no stretch is
 * bare. → Float32Array(count * 11): x, y, z, nx, ny, nz, size m, roll rad, tilt, push-out m, tile 0..1.
 */
export function cardLayout(count, prof, pn, seed = 1, size = [0.5, 0.85], caps = 0.24) {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const segs = [];
  let total = 0;
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1];
    const len = Math.hypot(z1 - z0, y1 - y0);
    segs.push([total, len, i]); total += len;
  }
  const out = new Float32Array(count * 11);
  for (let k = 0; k < count; k++) {
    let x, y, z, nx = 0, ny, nz;
    if (rnd() < caps) {
      // end cap: a point inside the profile, facing out of the end (and a little sideways)
      x = rnd() < 0.5 ? 0 : 1; nx = x ? 1 : -1;
      y = 0.12 + 0.82 * rnd(); z = (rnd() - 0.5) * 0.95; ny = 0.15; nz = z * 0.8;
    } else {
      x = (k + rnd()) / count;                               // stratified along the hedge
      let t = rnd() * total, i = 0;
      while (i < segs.length - 1 && t > segs[i][0] + segs[i][1]) i++;
      const [start, len, j] = segs[i];
      const f = Math.min(1, Math.max(0, (t - start) / len));
      const [z0, y0] = prof[j], [z1, y1] = prof[j + 1];
      z = z0 + (z1 - z0) * f; y = y0 + (y1 - y0) * f;
      nz = pn[j][0] + (pn[j + 1][0] - pn[j][0]) * f; ny = pn[j][1] + (pn[j + 1][1] - pn[j][1]) * f;
      if (y < 0.08) { y = 0.08 + rnd() * 0.1; }               // no cards dragging on the ground
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    out.set([x, y, z, nx / l, ny / l, nz / l, size[0] + (size[1] - size[0]) * rnd(), rnd() * Math.PI * 2, 0.15 + 0.75 * rnd(), rnd() * 0.12, rnd()], k * 11);
  }
  return out;
}

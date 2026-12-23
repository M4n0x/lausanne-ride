// Grass data + pure helpers — Node-safe (no three.js, no DOM). Owner: grass agent.
//
// public/data/grass/ (pipeline/grass/build_mask.py):
//   meta.json        { cols, rows, res, x0, z0, lengthMax, mask, hedges, ... }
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
 * (+ 1 m border, the runtime filters bilinearly). → { tileMax(ti, tj) → [dens, len] | null, tx0, tz0, ncx, ncz }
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
 * Cards are spread by surface area (sides, top, 16 % on the end caps), stratified along x so no stretch is
 * bare. → Float32Array(count * 11): x, y, z, nx, ny, nz, size m, roll rad, tilt, push-out m, tile 0..1.
 */
export function cardLayout(count, prof, pn, seed = 1, size = [0.5, 0.85]) {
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
    if (rnd() < 0.16) {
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

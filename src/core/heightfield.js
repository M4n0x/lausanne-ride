// Terrain heightfield from swissALTI3D (2 m). Pure JS — used by rendering, physics and the
// headless robot, so ground height is identical everywhere.
//
// Grid: vertex (i, j) at x = x0 + i*res, z = z0 + j*res  (i west->east, j north->south).
// Each cell is split into two triangles along the NE–SW diagonal, exactly like the terrain
// mesh must be built:  A=(i,j) NW, B=(i+1,j) NE, C=(i,j+1) SW, D=(i+1,j+1) SE
//   triangles (A, C, B) and (B, C, D)   <- index order with an upward (+y) normal
// getHeight() interpolates on those triangles, so physics matches the rendered surface.
import { CONFIG } from './config.js';
import { loadBinary, loadJSON } from './assets.js';

const IS_NODE = typeof window === 'undefined';

// ---- compact encoding (pipeline/terrain/encode_height.mjs writes it, meta.encoded describes it)
// Lossless: per vertex the MED (LOCO-I) predictor from the west, north and north-west neighbours,
// residual r = (v - pred) mod 2^16 as int16, zigzag -> u16; stored as two byte planes (all low bytes,
// then all high bytes, which are almost all 0) and gzipped. assets.loadBinary gunzips `.gz`.
export const HEIGHT_ENCODING = 'med-zigzag-planes/u16';

/** FNV-1a 32 over the u16 values (as 'xxxxxxxx' hex). Checks the decoded grid against meta.encoded. */
export function heightChecksum(u16) {
  let h = 0x811c9dc5;
  for (let k = 0; k < u16.length; k++) {
    const v = u16[k];
    h = Math.imul(h ^ (v & 0xff), 0x01000193);
    h = Math.imul(h ^ (v >>> 8), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Values the encoder copies from meta: if the terrain pipeline rewrites height.bin + meta.json
 *  (min/max/corridors change) without re-encoding, the stamp no longer matches -> height.bin is used. */
export function heightStamp(meta) {
  return `${meta.cols}x${meta.rows}|${meta.offset}|${meta.scale}|${meta.min}|${meta.max}|${meta.corridors?.cellsChanged ?? ''}`;
}

/** meta.encoded if it is a known format for this grid and not stale, else null. */
export function usableEncoding(meta) {
  const e = meta?.encoded;
  if (!e || e.format !== HEIGHT_ENCODING || !e.file || !e.checksum) return null;
  if (e.cols !== meta.cols || e.rows !== meta.rows || e.stamp !== heightStamp(meta)) return null;
  return e;
}

/** The heights file the browser loads first (the compact encoding when usable). */
export function heightFile(meta) {
  return usableEncoding(meta)?.file || meta.file || 'height.bin';
}

/** Inverse of the encoder: gunzipped byte planes -> Uint16Array of grid values (~10 ms for 1.9 M cells). */
export function decodeHeights(buf, { cols, rows }) {
  const n = cols * rows;
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length !== 2 * n) throw new Error(`encoded heights: ${b.length} bytes, expected ${2 * n}`);
  const out = new Uint16Array(n);
  const unzig = (k) => {
    const z = b[k] | (b[n + k] << 8);
    return (z >>> 1) ^ -(z & 1);
  };
  // first row: predictor = west neighbour (0 for the first cell)
  let prev = 0;
  for (let i = 0; i < cols; i++) { prev = (prev + unzig(i)) & 0xffff; out[i] = prev; }
  for (let j = 1; j < rows; j++) {
    const r = j * cols;
    // first column: predictor = north neighbour
    let a = (out[r - cols] + unzig(r)) & 0xffff;
    out[r] = a;
    for (let k = r + 1, end = r + cols; k < end; k++) {
      const bN = out[k - cols], c = out[k - cols - 1];
      let p;
      if (a >= bN) p = c >= a ? bN : c <= bN ? a : a + bN - c;
      else p = c >= bN ? a : c <= a ? bN : a + bN - c;
      const z = b[k] | (b[n + k] << 8);
      a = (p + ((z >>> 1) ^ -(z & 1))) & 0xffff;
      out[k] = a;
    }
  }
  return out;
}

/** Encoder (used by pipeline/terrain/encode_height.mjs and the test). u16 grid -> byte planes (not gzipped). */
export function encodeHeightPlanes(u16, cols, rows) {
  const n = cols * rows;
  const out = new Uint8Array(2 * n);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      let p;
      if (j === 0) p = i ? u16[k - 1] : 0;
      else if (i === 0) p = u16[k - cols];
      else {
        const a = u16[k - 1], bN = u16[k - cols], c = u16[k - cols - 1];
        const mx = a > bN ? a : bN, mn = a > bN ? bN : a;
        p = c >= mx ? mn : c <= mn ? mx : a + bN - c;
      }
      const d = ((u16[k] - p) << 16) >> 16; // wrap to int16
      const z = ((d << 1) ^ (d >> 31)) & 0xffff;
      out[k] = z & 0xff;
      out[n + k] = z >>> 8;
    }
  }
  return out;
}

export class Heightfield {
  constructor(meta, heights) {
    this.meta = meta;
    this.cols = meta.cols;
    this.rows = meta.rows;
    this.res = meta.res;
    this.x0 = meta.x0;
    this.z0 = meta.z0;
    this.x1 = this.x0 + (this.cols - 1) * this.res;
    this.z1 = this.z0 + (this.rows - 1) * this.res;
    this.data = heights; // Float32Array, length cols*rows, row-major (j * cols + i)
    this.lakeLevel = meta.lakeLevel ?? CONFIG.lakeLevel;
    this.min = meta.min;
    this.max = meta.max;
  }

  /**
   * Browser: the compact encoding (meta.encoded, ~1.1 MB instead of 3.75 MB) when it is present and
   * matches; otherwise height.bin. Node (tests, robot, pipelines): always height.bin, the source of truth.
   */
  static async load(path = 'terrain/') {
    const meta = await loadJSON(`${path}meta.json`);
    const enc = IS_NODE ? null : usableEncoding(meta); // same choice as heightFile() (preload)
    if (enc) {
      try {
        const u16 = decodeHeights(await loadBinary(`${path}${enc.file}`), enc);
        if (heightChecksum(u16) === enc.checksum) return Heightfield.fromU16(meta, u16.buffer);
        console.warn('[heightfield] encoded heights fail their checksum; loading height.bin');
      } catch (err) {
        console.warn('[heightfield] encoded heights unusable; loading height.bin', err);
      }
    }
    const raw = await loadBinary(`${path}${meta.file || 'height.bin'}`);
    return Heightfield.fromU16(meta, raw);
  }

  static fromU16(meta, arrayBuffer) {
    const u16 = new Uint16Array(arrayBuffer);
    if (u16.length !== meta.cols * meta.rows) {
      throw new Error(`heightfield size mismatch: ${u16.length} vs ${meta.cols}x${meta.rows}`);
    }
    const h = new Float32Array(u16.length);
    const { offset, scale } = meta;
    for (let k = 0; k < u16.length; k++) h[k] = offset + u16[k] * scale;
    return new Heightfield(meta, h);
  }

  /** Height of grid vertex (i, j), clamped to the grid. */
  heightAt(i, j) {
    if (i < 0) i = 0; else if (i >= this.cols) i = this.cols - 1;
    if (j < 0) j = 0; else if (j >= this.rows) j = this.rows - 1;
    return this.data[j * this.cols + i];
  }

  /** Ground height at local (x, z), triangle-interpolated (matches the terrain mesh). */
  getHeight(x, z) {
    let gx = (x - this.x0) / this.res;
    let gz = (z - this.z0) / this.res;
    const maxI = this.cols - 1;
    const maxJ = this.rows - 1;
    if (gx < 0) gx = 0; else if (gx > maxI) gx = maxI;
    if (gz < 0) gz = 0; else if (gz > maxJ) gz = maxJ;
    let i = Math.floor(gx);
    let j = Math.floor(gz);
    if (i >= maxI) i = maxI - 1;
    if (j >= maxJ) j = maxJ - 1;
    const fx = gx - i;
    const fz = gz - j;
    const c = this.cols;
    const d = this.data;
    const k = j * c + i;
    const hA = d[k];
    const hB = d[k + 1];
    const hC = d[k + c];
    if (fx + fz <= 1) return hA + (hB - hA) * fx + (hC - hA) * fz;
    const hD = d[k + c + 1];
    return hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz);
  }

  /** Unit surface normal at (x, z) via central differences over one cell. */
  getNormal(x, z, out = { x: 0, y: 1, z: 0 }) {
    const e = this.res;
    const dx = this.getHeight(x + e, z) - this.getHeight(x - e, z);
    const dz = this.getHeight(x, z + e) - this.getHeight(x, z - e);
    let nx = -dx, ny = 2 * e, nz = -dz;
    const len = Math.hypot(nx, ny, nz);
    out.x = nx / len; out.y = ny / len; out.z = nz / len;
    return out;
  }

  /** Slope angle (radians) at (x, z). */
  slopeAt(x, z) {
    const n = this.getNormal(x, z);
    return Math.acos(Math.min(1, n.y));
  }

  /** True where the terrain is the lake surface (or below it, e.g. harbour basins). */
  isLake(x, z) {
    return this.getHeight(x, z) <= this.lakeLevel + 0.05;
  }

  contains(x, z) {
    return x >= this.x0 && x <= this.x1 && z >= this.z0 && z <= this.z1;
  }
}

export async function loadHeightfield() {
  return Heightfield.load();
}

export default Heightfield;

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

  static async load(path = 'terrain/') {
    const meta = await loadJSON(`${path}meta.json`);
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

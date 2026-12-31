// trees.bin: 'CMT3' | u32 count | byte by byte for all trees (all low bytes of x, all high bytes of x, …: a tenth smaller once packed): count × { i16 x*10, i16 z*10, u8 height*4, u8 crownRadius*10, u8 species, u8 seed,
// u8 r, u8 g, u8 b (crown colour in SWISSIMAGE), u8 lowest leaf (1/100 of the height; 0: as the model has it) }, then { u16 tree, i16 cm } for each tree on a slope that stands lower than the ground at its stem,
// so that its downhill roots don't hang in the air, or (below 0: i16) higher: on a deck over the ground (w19). Ground y comes from the heightfield at load. Node-safe.
export const TYPE = { PLANE: 0, LIME: 1, CHESTNUT: 2, MAPLE: 3, BIRCH: 4, POPLAR: 5, SPRUCE: 6, PINE: 7, CEDAR: 8, YOUNG: 9, CYPRESS: 10, YEW: 11 };
export const SPECIES_COUNT = 12;
export const CROWN_BASE = [0.4, 0.2, 0.22, 0.24, 0.3, 0.08, 0.1, 0.52, 0.18, 0.36, 0.04, 0.03]; // crown bottom / tree height, per species
/** Lowest leaf of a tree over its foot, m. */
export const crownBase = (t) => t.height * (t.low || CROWN_BASE[t.type]);
// (w23) Every crown begins where the laser saw the lowest boughs, or as high as a bus or a rider under it needs: one model per kind, raised (or let down) by a value per
// tree in the vertex shader. Heights here are in tree heights; low: the model's own lowest leaf, base: where it shall be. The crown keeps its top. A bough goes up as a
// whole (stretched like the stem, the lowest one of a cedar hung from the foot of the trunk like a hammock); the stem is drawn out, but for the flare at its foot.
export const FOOT = 0.055;
export const raised = (y, rise, base, kind = Math.floor(rise), low = rise - kind) => (!base ? y : y > low ? base + (y - low) * (1 - base) / (1 - low) : kind > 1 ? base : kind ? Math.max(FOOT, base - low + y) : y > FOOT ? FOOT + (y - FOOT) * (base - FOOT) / (low - FOOT) : y);
/** The same in GLSL. rise = low, + 1 for boughs and twigs, + 2 for leaves (attribute of the models). */
export const RAISED = /* glsl */`
float raised(float y, float rise, float base) {
  if (base < 0.002) return y;
  float kind = floor(rise), low = rise - kind;
  if (y > low) return base + (y - low) * (1.0 - base) / (1.0 - low);
  if (kind > 0.5) return kind > 1.5 ? base : max(${FOOT}, base - low + y);
  return y > ${FOOT} ? ${FOOT} + (y - ${FOOT}) * (base - ${FOOT}) / (low - ${FOOT}) : y;
}`;
export const TREES_FILE = 'trees/trees.bin.gz';
const STRIDE = 12;

export const MEAN_RGB = [66, 82, 58]; // average crown colour in the orthophoto (pipeline/trees/build.mjs)
/** Tint toward the colour this crown has in the photo, so the city matches from above. seed 0..255 */
export function crownTint(rgb, seed) {
  const jitter = 0.95 + ((seed * 73) % 97) / 97 * 0.3;
  // (w19) copper beeches and purple plums are red in the photo: they take its colour in full
  const red = rgb[0] > rgb[1], full = red ? 1.1 : 0.6;
  return rgb.map((v, k) => jitter * Math.min(1.45, Math.max(red ? 0.35 : 0.65, 1 + (v / MEAN_RGB[k] - 1) * full)));
}

export function encodeTrees(trees) {
  const sunk = trees.map((t, i) => [i, Math.round((t.sunk || 0) * 100)]).filter((q) => q[1] !== 0);
  const out = new Uint8Array(8 + trees.length * STRIDE + sunk.length * 4);
  const dv = new DataView(out.buffer);
  out.set([67, 77, 84, 51]);
  dv.setUint32(4, trees.length, true);
  const col = (k, i, v) => { out[8 + k * trees.length + i] = v; };
  trees.forEach((t, i) => {
    const x = Math.round(t.x * 10), z = Math.round(t.z * 10);
    [x & 255, x >> 8, z & 255, z >> 8, Math.min(255, Math.round(t.height * 4)), Math.min(255, Math.round(t.radius * 10)), t.type, t.seed, ...t.rgb, Math.ceil((t.low || 0) * 100 - 0.01)].forEach((v, k) => col(k, i, v));
  });
  sunk.forEach(([i, cm], k) => { dv.setUint16(8 + trees.length * STRIDE + k * 4, i, true); dv.setInt16(10 + trees.length * STRIDE + k * 4, cm, true); });
  return out;
}

export function parseTrees(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x33544d43) throw new Error('trees: bad magic');
  const n = dv.getUint32(4, true);
  const out = new Array(n);
  const col = (k, i) => dv.getUint8(8 + k * n + i), i16 = (k, i) => ((col(k, i) | (col(k + 1, i) << 8)) << 16) >> 16;
  for (let i = 0; i < n; i++) {
    out[i] = {
      x: i16(0, i) / 10, z: i16(2, i) / 10, y: 0, height: col(4, i) / 4, radius: col(5, i) / 10, type: col(6, i), seed: col(7, i),
      rgb: [col(8, i), col(9, i), col(10, i)], low: col(11, i) / 100, sunk: 0,
    };
  }
  for (let o = 8 + n * STRIDE; o < dv.byteLength; o += 4) out[dv.getUint16(o, true)].sunk = dv.getInt16(o + 2, true) / 100;
  return out;
}

// trees.bin: 'CMT2' | u32 count | count × { i16 x*10, i16 z*10, u8 height*4, u8 crownRadius*10, u8 species (+16*lift, +64: gravel pit, +128: grate), u8 seed,
// u8 r, u8 g, u8 b (crown colour in SWISSIMAGE) }, then { u16 tree, i16 cm } for each tree on a slope that stands lower than the ground at its stem,
// so that its downhill roots don't hang in the air, or (below 0: i16) higher: on a deck over the ground (w19). Ground y comes from the heightfield at load. Node-safe.
export const TYPE = { PLANE: 0, LIME: 1, CHESTNUT: 2, MAPLE: 3, BIRCH: 4, POPLAR: 5, SPRUCE: 6, PINE: 7, CEDAR: 8, YOUNG: 9, CYPRESS: 10 };
export const SPECIES_COUNT = 11;
export const CROWN_BASE = [0.4, 0.2, 0.22, 0.24, 0.3, 0.08, 0.1, 0.52, 0.18, 0.36, 0.04]; // crown bottom / tree height, per species
// lift level: lowest leaf raised to this fraction of the height, so crowns over traffic clear buses
export const LIFT = [0, 0.3, 0.48, 0.68];
export const TREES_FILE = 'trees/trees.bin.gz';
const STRIDE = 11;

export function encodeTrees(trees) {
  const sunk = trees.map((t, i) => [i, Math.round((t.sunk || 0) * 100)]).filter((q) => q[1] !== 0);
  const out = new Uint8Array(8 + trees.length * STRIDE + sunk.length * 4);
  const dv = new DataView(out.buffer);
  out.set([67, 77, 84, 50]);
  dv.setUint32(4, trees.length, true);
  trees.forEach((t, i) => {
    const o = 8 + i * STRIDE;
    dv.setInt16(o, Math.round(t.x * 10), true);
    dv.setInt16(o + 2, Math.round(t.z * 10), true);
    out.set([Math.min(255, Math.round(t.height * 4)), Math.min(255, Math.round(t.radius * 10)), t.type | ((t.lift || 0) << 4) | (t.pit ? 64 : 0) | (t.paved ? 128 : 0), t.seed, ...t.rgb], o + 4);
  });
  sunk.forEach(([i, cm], k) => { dv.setUint16(8 + trees.length * STRIDE + k * 4, i, true); dv.setInt16(10 + trees.length * STRIDE + k * 4, cm, true); });
  return out;
}

export function parseTrees(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x32544d43) throw new Error('trees: bad magic');
  const n = dv.getUint32(4, true);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const o = 8 + i * STRIDE;
    out[i] = {
      x: dv.getInt16(o, true) / 10, z: dv.getInt16(o + 2, true) / 10, y: 0,
      height: dv.getUint8(o + 4) / 4, radius: dv.getUint8(o + 5) / 10, type: dv.getUint8(o + 6) & 15, lift: (dv.getUint8(o + 6) >> 4) & 3, pit: (dv.getUint8(o + 6) & 64) > 0, paved: dv.getUint8(o + 6) > 127, seed: dv.getUint8(o + 7),
      rgb: [dv.getUint8(o + 8), dv.getUint8(o + 9), dv.getUint8(o + 10)], sunk: 0,
    };
  }
  for (let o = 8 + n * STRIDE; o < dv.byteLength; o += 4) out[dv.getUint16(o, true)].sunk = dv.getInt16(o + 2, true) / 100;
  return out;
}

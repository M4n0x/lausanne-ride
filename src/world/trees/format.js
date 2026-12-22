// trees.bin: 'CMT1' | u32 count | count × { i16 x*10, i16 z*10, u16 (y-300)*100, u8 height*4, u8 type, u8 seed, u8 0 }
// Node-safe.
export const TYPE = { ROUND: 0, CONIFER: 1, POPLAR: 2, ORNAMENTAL: 3, PLANE: 4, LIME: 5 };
export const TREES_FILE = 'trees/trees.bin.gz';

export function encodeTrees(trees) {
  const out = new Uint8Array(8 + trees.length * 10);
  const dv = new DataView(out.buffer);
  out.set([67, 77, 84, 49]);
  dv.setUint32(4, trees.length, true);
  trees.forEach((t, i) => {
    const o = 8 + i * 10;
    dv.setInt16(o, Math.round(t.x * 10), true);
    dv.setInt16(o + 2, Math.round(t.z * 10), true);
    dv.setUint16(o + 4, Math.round((t.y - 300) * 100), true);
    dv.setUint8(o + 6, Math.min(255, Math.round(t.height * 4)));
    dv.setUint8(o + 7, t.type);
    dv.setUint8(o + 8, t.seed);
  });
  return out;
}

export function parseTrees(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x31544d43) throw new Error('trees: bad magic');
  const n = dv.getUint32(4, true);
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const o = 8 + i * 10;
    out[i] = {
      x: dv.getInt16(o, true) / 10, z: dv.getInt16(o + 2, true) / 10, y: 300 + dv.getUint16(o + 4, true) / 100,
      height: dv.getUint8(o + 6) / 4, type: dv.getUint8(o + 7), seed: dv.getUint8(o + 8),
    };
  }
  return out;
}

// Reads public/data/rider/rider.bin.gz (pipeline/rider/pack.mjs). Owner: people agent. Node-safe.

const unzig = (z) => (z >>> 1) ^ -(z & 1);
/** Byte planes of zigzag deltas to the previous row. */
function planes(u8, at, n, k) {
  const o = new Int32Array(n * k);
  for (let c = 0; c < k; c++) {
    const lo = at + c * 2 * n, hi = lo + n;
    for (let i = 0, prev = 0; i < n; i++) { prev = ((prev + unzig(u8[lo + i] | (u8[hi + i] << 8))) << 16) >> 16; o[i * k + c] = prev; }
  }
  return o;
}

/** → { rest, bind [[16] …], body / pack / helmet: { attributes: { name: [array, size, normalized] }, index }, images: { color, normal } } */
export function parseRider(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'RID1') throw new Error('rider.bin: bad magic');
  const hl = new DataView(u8.buffer, u8.byteOffset, 8).getUint32(4, true), base = 8 + hl;
  const H = JSON.parse(new TextDecoder().decode(u8.subarray(8, base)));
  const out = { rest: H.rest, bind: H.bind, images: Object.fromEntries(Object.entries(H.images).map(([k, [at, len]]) => [k, u8.subarray(base + at, base + at + len)])) };
  for (const key of ['body', 'pack', 'helmet']) {
    const G = H[key], attributes = {};
    for (const [name, a] of Object.entries(G.attributes)) {
      const v = planes(u8, base + a.at, G.verts, a.size), T = { f: Float32Array, u8: Uint8Array, i8: Int8Array, u16: Uint16Array }[a.type];
      const o = new T(v.length);
      if (a.type === 'f') for (let i = 0; i < v.length; i++) o[i] = v[i] * a.unit;
      else if (a.type === 'u16') for (let i = 0; i < v.length; i++) o[i] = v[i] & 0xffff;
      else o.set(v);
      attributes[name] = [o, a.size, a.type !== 'f' && name !== 'skinIndex'];
    }
    const d = planes(u8, base + G.index.at, G.index.count / 3, 3), index = new Uint16Array(G.index.count);
    for (let i = 0; i < d.length; i++) index[i] = d[i] & 0xffff;
    out[key] = { attributes, index, armsOnly: G.armsOnly };
  }
  return out;
}

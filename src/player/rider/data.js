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

const TORSO = /Spine|Head|Lid/, UPPER = /Clavicle|UpperArm|UpperTwist/;
/**
 * What one sees of oneself: the forearms, hands and legs. The camera looks ahead over the bar from a little behind the eyes, where the
 * upper arms would fill the picture. Their share of the sleeve hangs on two more bones (left, right; after the others) that
 * draw it together at the elbow: a closed end. → { index, skinIndex }
 */
function ownView(G, count, bones) {
  const [si] = G.attributes.skinIndex, [sw] = G.attributes.skinWeight, torso = bones.map((b) => TORSO.test(b)), upper = bones.map((b) => UPPER.test(b));
  const share = (v, set) => { let w = 0, all = 0; for (let k = v * 4; k < v * 4 + 4; k++) { all += sw[k]; if (set[si[k]]) w += sw[k]; } return w / all; };
  const index = [], gone = (v) => share(v, torso) + share(v, upper) > 0.999;
  for (let i = 0; i < count; i += 3) {
    const t = [G.index[i], G.index[i + 1], G.index[i + 2]];
    if (!t.every(gone) && t.reduce((a, v) => a + share(v, torso), 0) < 1.5) index.push(...t);
  }
  return { index: new Uint16Array(index), skinIndex: si.map((b) => (upper[b] ? bones.length + (bones[b].startsWith('R') ? 1 : 0) : b)) };
}

/** → { rest, bind [[16] …], body / pack / helmet: { attributes: { name: [array, size, normalized] }, index }, body.own, images: { color, normal } } */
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
    out[key] = { attributes, index };
  }
  out.body.own = ownView(out.body, H.body.armsOnly, H.rest.bones);
  return out;
}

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

/**
 * The body's triangles with head and neck last → { attributes, index, headless }: the first `headless` indices are the person without them, what their own eyes see (w20).
 * The hole in the collar is closed there by a flat plate, dark like the trousers, out of sight inside the neck when the head is on.
 */
export function headLast({ attributes, index }, bones) {
  const H = bones.map((n) => /^(Head|Neck|[LR] Lid)$/.test(n)), [si] = attributes.skinIndex, [sw] = attributes.skinWeight, [P] = attributes.position;
  const own = (v) => { let w = 0; for (let k = 4 * v; k < 4 * v + 4; k++) if (H[si[k]]) w += sw[k]; return w > 127; };
  const at = (v) => `${Math.round(P[3 * v] * 2e3)},${Math.round(P[3 * v + 1] * 2e3)},${Math.round(P[3 * v + 2] * 2e3)}`;   // (a corner on a seam of the texture is there twice)
  const body = [], head = [];
  for (let t = 0; t < index.length; t += 3) (own(index[t]) || own(index[t + 1]) || own(index[t + 2]) ? head : body).push(index[t], index[t + 1], index[t + 2]);
  const edges = (list, f) => { for (let t = 0; t < list.length; t += 3) for (let k = 0; k < 3; k++) f(list[t + k], list[t + (k + 1) % 3]); };
  const above = new Set(), next = new Map(), ring = [];
  edges(head, (a, b) => above.add(`${at(b)}|${at(a)}`));
  edges(body, (a, b) => { if (above.has(`${at(a)}|${at(b)}`)) next.set(at(b), a); });     // round the hole, against the triangles beside it
  for (let k = next.keys().next().value; next.has(k);) { const v = next.get(k); next.delete(k); ring.push(v); k = at(v); }
  const n = P.length / 3, legs = bones.map((b) => / Thigh$/.test(b)); let dark = 0; while (dark < n - 1 && !(legs[si[4 * dark]] && sw[4 * dark] > 250)) dark++;
  const more = {};
  for (const [name, [a, size, norm]] of Object.entries(attributes)) {
    const o = new a.constructor(a.length + ring.length * size); o.set(a);
    ring.forEach((v, i) => { for (let k = 0; k < size; k++) o[(n + i) * size + k] = name === 'normal' ? (k === 1 ? 127 : 0) : a[(name === 'uv' ? dark : v) * size + k]; });
    more[name] = [o, size, norm];
  }
  for (let i = 1; i < ring.length - 1; i++) body.push(n, n + i, n + i + 1);
  return { attributes: more, index: Uint16Array.from([...body, ...head]), headless: body.length };
}

const TORSO = /Spine|Head|Lid/, UPPER = /Clavicle|UpperArm|UpperTwist/;
/**
 * What one sees of oneself looking ahead: the forearms, hands and legs. The camera then looks over the bar from a little behind the eyes, in
 * the chest, and the upper arms would fill the picture. Their share of the sleeve hangs on two more bones (left, right; after the
 * others) that draw it together at the elbow: a closed end. `near`: the triangles of arms and legs. → { index, skinIndex }
 */
function ownView(G, near, bones) {
  const [si] = G.attributes.skinIndex, [sw] = G.attributes.skinWeight, torso = bones.map((b) => TORSO.test(b)), upper = bones.map((b) => UPPER.test(b));
  const share = (v, set) => { let w = 0, all = 0; for (let k = v * 4; k < v * 4 + 4; k++) { all += sw[k]; if (set[si[k]]) w += sw[k]; } return w / all; };
  const index = [], gone = (v) => share(v, torso) + share(v, upper) > 0.999;
  for (let i = 0; i < near.length; i += 3) {
    const t = [near[i], near[i + 1], near[i + 2]];
    if (!t.every(gone) && t.reduce((a, v) => a + share(v, torso), 0) < 1.5) index.push(...t);
  }
  return { index: new Uint16Array(index), skinIndex: si.map((b) => (upper[b] ? bones.length + (bones[b].startsWith('R') ? 1 : 0) : b)) };
}

/** → { rest, bind [[16] …], body / pack / helmet: { attributes: { name: [array, size, normalized] }, index }, images: { color, normal } }; body.headless: see headLast, body.own: see ownView */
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
  const near = out.body.index.subarray(0, H.body.armsOnly); // the file has arms and legs first
  Object.assign(out.body, headLast(out.body, H.rest.bones));
  out.body.own = ownView(out.body, near, H.rest.bones);
  return out;
}

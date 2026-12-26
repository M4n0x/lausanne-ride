// Reads public/data/people/avatars.bin.gz (pipeline/people/avatars/): the Rocketbox people as one shared vertex / index
// buffer with four levels of detail each, and their library clips baked into one table of bone matrices.
// Owner: people agent. Node-safe (no three, no DOM).

/** Origin of the skinning space (m): keeps the translations small, so half floats are exact to about 0.5 mm. */
export const CENTRE = [0, 0.95, 0];
/** Extra bones at the end of every row: things people carry hang on these (accessories.js). */
export const SOCKETS = ['phone', 'bag'];
export const CLIP_NAMES = ['walk', 'walk2', 'stroll', 'idle', 'phone', 'chat', 'listen', 'sit', 'sitTable', 'wave'];
/** Clips that are not in the file: one picture of another clip with the right arm raised and swinging. */
const MADE = { wave: { of: 'idle', frames: 32, seconds: 1.1 } };
export const WALKS = ['walk', 'walk2', 'stroll'];
export const SKELETONS = ['f', 'm', 'cf', 'cm'];
export const KIND = { BODY: 0, HEAD: 1, CARD: 2, THING: 3 };

const unzig = (z) => (z >>> 1) ^ -(z & 1);
/** Undo pack.mjs planes(): byte planes of zigzag values, optionally deltas to the previous row. */
function planes(u8, at, len, k, delta = true) {
  const n = len / 2 / k, o = new Int32Array(n * k);
  for (let c = 0; c < k; c++) {
    const lo = at + c * 2 * n, hi = lo + n;
    for (let i = 0, prev = 0; i < n; i++) {
      const v = unzig(u8[lo + i] | (u8[hi + i] << 8));
      prev = delta ? ((prev + v) << 16) >> 16 : v;
      o[i * k + c] = prev;
    }
  }
  return o;
}

export function parseAvatars(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'PAV1') throw new Error('avatars.bin: bad magic');
  const hl = new DataView(u8.buffer, u8.byteOffset, 8).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
  const base = 8 + hl;
  return { ...head, u8, base, get: ([at, len], k, delta) => planes(u8, base + at, len, k, delta), bytes: ([at, len]) => u8.subarray(base + at, base + at + len) };
}

/**
 * One vertex / index buffer for everybody. extra = [{ name, position (m), normal, index, bone (socket: position in its space) | skin (4 bones + 4 weights per
 * vertex: position on the rest pose) }] (things carried).
 * → { position Int16×4, normal Int8×4, uv Uint16×2, bone Uint8×4 (kind × 32 added to the 4th), weight Uint8×4, index Uint32,
 *     entries: [{ name, lods: [{ start, count }] }] (avatars first, then the extras) }
 */
export function buildGeometry(A, extra = []) {
  let nv = 0, ni = 0;
  for (const a of A.avatars) { nv += a.verts; for (const l of a.lods) ni += l.n; }
  for (const e of extra) { nv += e.position.length / 3; ni += e.index.length; }
  const g = {
    position: new Int16Array(nv * 4), normal: new Int8Array(nv * 4), uv: new Uint16Array(nv * 2), bone: new Uint8Array(nv * 4), weight: new Uint8Array(nv * 4),
    index: new Uint32Array(ni), entries: [], vertices: nv,
  };
  let v0 = 0, i0 = 0;
  for (const a of A.avatars) {
    const p = A.get(a.p, 3), n = A.get(a.n, 3), u = A.get(a.u, 2), b = A.get(a.b, 4), w = A.get(a.w, 4), k = A.bytes(a.k);
    for (let i = 0; i < a.verts; i++) {
      const v = v0 + i;
      for (let c = 0; c < 3; c++) { g.position[v * 4 + c] = p[i * 3 + c]; g.normal[v * 4 + c] = n[i * 3 + c]; }
      g.uv[v * 2] = u[i * 2] << 3; g.uv[v * 2 + 1] = u[i * 2 + 1] << 3;
      for (let c = 0; c < 4; c++) { g.bone[v * 4 + c] = b[i * 4 + c]; g.weight[v * 4 + c] = w[i * 4 + c]; }
      g.bone[v * 4 + 3] += k[i] * 32;
    }
    const lods = [];
    a.lods.forEach((l, j) => {
      const d = j ? A.get(l.d, 3) : A.get(l.d, 1, false); // LOD 0: distance below the highest index so far
      let hi = 0;
      for (let q = 0; q < l.n; q++) { let i = d[q]; if (!j) { i = hi - i; if (i >= hi) hi = i + 1; } g.index[i0 + q] = v0 + i; }
      lods.push({ start: i0, count: l.n });
      i0 += l.n;
    });
    g.entries.push({ name: a.name, lods, v0, verts: a.verts });
    v0 += a.verts;
  }
  const S = 1 / A.unit;
  for (const e of extra) {
    const n = e.position.length / 3;
    for (let i = 0; i < n; i++) {
      const v = v0 + i;
      for (let c = 0; c < 3; c++) { g.position[v * 4 + c] = Math.round((e.position[i * 3 + c] + (e.skin ? 0 : CENTRE[c])) * S); g.normal[v * 4 + c] = Math.round(e.normal[i * 3 + c] * 127); }
      g.uv[v * 2] = (e.shade?.[i] ?? 1) * 65535;
      if (e.skin) { for (let c = 0; c < 4; c++) { g.bone[v * 4 + c] = e.skin[i * 8 + c]; g.weight[v * 4 + c] = e.skin[i * 8 + 4 + c]; } g.bone[v * 4 + 3] += KIND.THING * 32; } else { g.bone.set([e.bone, 0, 0, KIND.THING * 32], v * 4); g.weight[v * 4] = 255; }
    }
    for (let q = 0; q < e.index.length; q++) g.index[i0 + q] = v0 + e.index[q];
    g.entries.push({ name: e.name, lods: [{ start: i0, count: e.index.length }], v0, verts: n });
    v0 += n; i0 += e.index.length;
  }
  return g;
}

// ------------------------------------------------------------------ clips
function rotOf(q, o, m) { // quaternion → row-major 3×3
  const l = 1 / Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]);
  const x = q[o] * l, y = q[o + 1] * l, z = q[o + 2] * l, w = q[o + 3] * l;
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
  m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
  m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y);
  return m;
}
const mul = (a, b, o) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };

/** Where each clip of each skeleton lies in the table, its loop time and (walks) the distance of one cycle in metres. */
export function clipLayout(A) {
  const nb = A.bones.length + SOCKETS.length;
  const source = (name) => MADE[name] ?? A.clips.find((c) => c.sex === 'f' && c.name === name);
  const perSkeleton = CLIP_NAMES.map((name) => source(name).frames);
  const rows = perSkeleton.reduce((s, f) => s + f + 1, 0); // + 1: the first frame again, so linear filtering wraps
  const clips = {};
  let row = 0;
  CLIP_NAMES.forEach((name, i) => { clips[name] = { id: i, row, frames: perSkeleton[i], seconds: source(name).seconds }; row += perSkeleton[i] + 1; });
  const legs = (s) => A.skeletons[s].restp[1]; // hip height
  const travel = {};
  for (const s of SKELETONS) {
    const sex = s.at(-1);
    travel[s] = Object.fromEntries(WALKS.map((n) => [n, A.clips.find((c) => c.sex === sex && c.name === n).travel * (legs(s) / legs(sex))]));
  }
  return { nb, stride: nb * 3, width: nb * 3 * SKELETONS.length, height: rows, clips, travel };
}

/** Turn the rotation W (row-major) so that its direction d comes to lie along `to`, by the shortest way. */
function aim(W, d, to) {
  const n = Math.hypot(...d), m = Math.hypot(...to), a = d.map((v) => v / n), b = to.map((v) => v / m);
  const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], k = 1 / (1 + Math.max(c, -0.999));
  W.set(mul([v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c], W, new Float64Array(9)));
}
/** Where the bones of the waving arm point at the share f of the clip (people face −z, their right is +x). */
const WAVE = {
  'R Clavicle': () => [0.9, 0.42, 0],
  'R UpperArm': (f) => [0.62 + 0.1 * Math.sin(2 * Math.PI * f), 0.78, -0.18],
  'R Forearm': (f) => [0.08 + 0.62 * Math.sin(2 * Math.PI * f), 0.95, -0.12],
  'R Hand': (f) => [0.08 + 0.72 * Math.sin(2 * Math.PI * f - 0.5), 0.95, -0.1],
};

/**
 * Bake one skeleton's clips into `out` (Float32Array width × height × 4): per bone the 3 rows of its skin matrix
 * (rest pose → pose, both relative to CENTRE), per socket the pose itself. Children use the adults' joint angles on
 * their own bones, the pelvis lowered by the ratio of the hip heights.
 */
export function bakeSkeleton(A, L, s, out) {
  const sex = s.at(-1), K = A.skeletons[s], nB = A.bones.length, col0 = SKELETONS.indexOf(s) * L.stride;
  const ratio = K.restp[1] / A.skeletons[sex].restp[1];
  const restR = Array.from({ length: nB }, (_, b) => rotOf(K.restq, b * 4, new Float64Array(9)));
  const W = Array.from({ length: nB }, () => new Float64Array(9)), P = new Float64Array(nB * 3), loc = new Float64Array(9), S = new Float64Array(9);
  const hand = { L: A.bones.indexOf('L Hand'), R: A.bones.indexOf('R Hand') };
  const put = (row, b, R, tx, ty, tz) => {
    for (let r = 0; r < 3; r++) { const o = (row * L.width + col0 + b * 3 + r) * 4; out[o] = R[r * 3]; out[o + 1] = R[r * 3 + 1]; out[o + 2] = R[r * 3 + 2]; out[o + 3] = r === 0 ? tx : r === 1 ? ty : tz; }
  };
  for (const name of CLIP_NAMES) {
    const made = MADE[name], c = A.clips.find((x) => x.sex === sex && x.name === (made?.of ?? name)), C = L.clips[name];
    const q = A.get(c.q, nB * 4), p = A.get(c.p, 3);
    for (let f = 0; f <= C.frames; f++) {
      const src = made ? 0 : f % C.frames, row = C.row + f;
      for (let b = 0; b < nB; b++) {
        const pa = A.parents[b];
        rotOf(q, (src * nB + b) * 4, loc);
        if (pa < 0) { W[b].set(loc); for (let k = 0; k < 3; k++) P[k] = (p[src * 3 + k] / 10000) * ratio; } else {
          mul(W[pa], loc, W[b]);
          for (let k = 0; k < 3; k++) P[b * 3 + k] = P[pa * 3 + k] + W[pa][k * 3] * K.off[b * 3] + W[pa][k * 3 + 1] * K.off[b * 3 + 1] + W[pa][k * 3 + 2] * K.off[b * 3 + 2];
        }
        const arm = made && WAVE[A.bones[b]];
        if (arm) { const next = A.parents.indexOf(b), o = next < 0 ? [1, 0, 0] : [0, 1, 2].map((k) => K.off[next * 3 + k]), w = W[b]; aim(w, [0, 1, 2].map((r) => w[r * 3] * o[0] + w[r * 3 + 1] * o[1] + w[r * 3 + 2] * o[2]), arm((f % C.frames) / C.frames)); }
        // S = W · rest⁻¹, translation relative to CENTRE
        const R = restR[b], w = W[b];
        for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) S[r * 3 + k] = w[r * 3] * R[k * 3] + w[r * 3 + 1] * R[k * 3 + 1] + w[r * 3 + 2] * R[k * 3 + 2];
        const d = [CENTRE[0] - K.restp[b * 3], CENTRE[1] - K.restp[b * 3 + 1], CENTRE[2] - K.restp[b * 3 + 2]];
        const t = [0, 1, 2].map((r) => P[b * 3 + r] + S[r * 3] * d[0] + S[r * 3 + 1] * d[1] + S[r * 3 + 2] * d[2] - CENTRE[r]);
        put(row, b, S, t[0], t[1], t[2]);
      }
      // phone: fixed in the right palm; bag: hangs straight down from the left fingers, turned with the forearm
      const H = W[hand.R], h = hand.R * 3, along = ratio < 0.9 ? 0.07 : 0.085;
      put(row, nB, H, ...[0, 1, 2].map((r) => P[h + r] + H[r * 3] * along - CENTRE[r]));
      const HL = W[hand.L], l = hand.L * 3, fx = HL[2], fz = HL[8], n = Math.hypot(fx, fz) || 1;
      put(row, nB + 1, [fz / n, 0, fx / n, 0, 1, 0, -fx / n, 0, fz / n], ...[0, 1, 2].map((r) => P[l + r] + HL[r * 3] * 0.09 - CENTRE[r]));
    }
  }
  return out;
}

/** Skin a point of the rest pose with the table (tests, line-up tools). weights: [[bone, weight] …] */
export function poseOf(L, data, s, row, weights, p) {
  const o = [0, 0, 0], q = [p[0] - CENTRE[0], p[1] - CENTRE[1], p[2] - CENTRE[2]];
  for (const [b, w] of weights) for (let r = 0; r < 3; r++) {
    const a = (row * L.width + SKELETONS.indexOf(s) * L.stride + b * 3 + r) * 4;
    o[r] += w * (data[a] * q[0] + data[a + 1] * q[1] + data[a + 2] * q[2] + data[a + 3]);
  }
  return [o[0] + CENTRE[0], o[1] + CENTRE[1], o[2] + CENTRE[2]];
}

const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
/** Float → half float (three's DataUtils without the dependency). */
export function toHalf(v) {
  f32[0] = v; const x = i32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | (((m | 0x800000) >> (1 - e)) + 0x1000) >> 13;
  if (e >= 31) return s | 0x7bff;
  return (s | (e << 10) | (m >> 13)) + ((m >> 12) & 1);
}

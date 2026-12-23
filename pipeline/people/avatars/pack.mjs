// Step 4: work/<avatar>.geo.npz etc. → public/data/people/avatars.bin.gz (one file: geometry with four levels of detail,
// clips, colour and mask images). Layout: read by src/world/people/avatars.js.
//   node pipeline/people/avatars/pack.mjs <work dir> <out file>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const [work, out] = process.argv.slice(2);
const QUALITY = Number(process.env.Q || 70);
export const LODS = [5200, 2400, 900, 320]; // triangles
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

// ---- minimal .npz (stored zip of .npy) reader
function npz(file) {
  const b = fs.readFileSync(file), r = {};
  let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  let p = b.readUInt32LE(e + 16);
  for (let i = b.readUInt16LE(e + 10); i--;) {
    let size = b.readUInt32LE(p + 24); const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), lo = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nl).replace(/\.npy$/, '');
    const d = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28);
    const hl = b.readUInt16LE(d + 8), h = b.toString('latin1', d + 10, d + 10 + hl);
    const type = /'descr': '(.*?)'/.exec(h)[1], shape = /'shape': \((.*?)\)/.exec(h)[1].split(',').filter((s) => s.trim()).map(Number);
    const T = { '<f4': Float32Array, '<f8': Float64Array, '<i4': Int32Array, '<i8': BigInt64Array, '|b1': Uint8Array, '|u1': Uint8Array }[type];
    if (T) { const n = shape.reduce((x, y) => x * y, 1); const c = Buffer.from(b.subarray(d + 10 + hl, d + 10 + hl + n * T.BYTES_PER_ELEMENT)); r[name] = { shape, data: new T(c.buffer, c.byteOffset, n) }; if (T === BigInt64Array) r[name].data = Int32Array.from(r[name].data, Number); }
    p += 46 + nl + xl + cl; void size;
  }
  return r;
}

function cacheOrder(r) { // triangle order for the vertex cache, indices unchanged
  const w = r.slice(), [m] = MeshoptEncoder.reorderMesh(w, true, false), back = new Uint32Array(r.length); m.forEach((n, o) => { if (n !== 0xffffffff) back[n] = o; });
  return w.map((i) => back[i]);
}
const zig = (v) => (v << 1) ^ (v >> 31);
/** Integers (stride k) → zigzag delta to the previous row, low and high bytes in separate planes. */
function planes(a, k, delta = true) {
  const n = a.length / k, o = new Uint8Array(a.length * 2);
  for (let c = 0; c < k; c++) for (let i = 0, prev = 0; i < n; i++) {
    const v = a[i * k + c]; let d = (delta ? v - prev : v) & 0xffff; if (d > 32767) d -= 65536; prev = v;
    const z = zig(d) & 0xffff; o[(c * 2) * n + i] = z & 255; o[(c * 2 + 1) * n + i] = z >> 8;
  }
  return o;
}

/** Without the parts a player cannot see from 50 m (lashes, single strands, buttons): connected pieces under 60 cm². */
function largeParts(idx, pos) {
  const n = pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map();
  const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${pos[i * 3]},${pos[i * 3 + 1]},${pos[i * 3 + 2]}`; if (at.has(k)) up[find(i)] = find(at.get(k)); else at.set(k, i); }
  for (let t = 0; t < idx.length; t += 3) { up[find(idx[t + 1])] = find(idx[t]); up[find(idx[t + 2])] = find(idx[t]); }
  const area = new Float64Array(n), v = (i, k) => pos[i * 3 + k];
  const tri = (t) => { const [a, b, c] = idx.subarray(t, t + 3), u = [0, 1, 2].map((k) => v(b, k) - v(a, k)), w = [0, 1, 2].map((k) => v(c, k) - v(a, k));
    return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
  for (let t = 0; t < idx.length; t += 3) area[find(idx[t])] += tri(t);
  const o = []; for (let t = 0; t < idx.length; t += 3) if (area[find(idx[t])] > 0.006) o.push(idx[t], idx[t + 1], idx[t + 2]);
  return Uint32Array.from(o);
}
/** Triangle list in vertex-cache order → how far below the highest index so far each corner is (0 = a new vertex). */
function watermark(a) { let hi = 0; return Int32Array.from(a, (i) => { const c = hi - i; if (i >= hi) hi = i + 1; return c; }); }

const parts = []; let offset = 0;
const put = (u8) => { const at = offset; const b = Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength); parts.push(b); offset += b.length; return [at, b.length]; };

const meta = JSON.parse(fs.readFileSync(path.join(work, 'clips.json'), 'utf8'));
const C = npz(path.join(work, 'clips.npz'));
const head = { version: 1, bones: meta.bones, parents: meta.parents, unit: 1 / 16000, skeletons: {}, clips: [], avatars: [], lods: LODS };
for (const s of ['f', 'm', 'cf', 'cm']) head.skeletons[s] = { restq: [...C[`${s}_restq`].data].map((v) => +v.toFixed(6)), restp: [...C[`${s}_restp`].data].map((v) => +v.toFixed(5)), off: [...C[`${s}_off`].data].map((v) => +v.toFixed(5)) };
for (const c of meta.clips) {
  const q = C[`${c.sex}_${c.name}_q`], p = C[`${c.sex}_${c.name}_p`];
  // smallest useful precision: 13 bits (0.01°), pelvis in 0.1 mm
  head.clips.push({ ...c, q: put(planes(Int32Array.from(q.data, (v) => Math.round(v * 8191)), meta.bones.length * 4)), p: put(planes(Int32Array.from(p.data, (v) => Math.round(v * 10000)), 3)) });
}
const clipBytes = offset;

const names = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'people.py'), 'utf8').match(/^    '(\w+)': dict\(cls='(\w+)'/gm).map((l) => /'(\w+)': dict\(cls='(\w+)'/.exec(l).slice(1));
let geoBytes = 0, texBytes = 0;
for (const [name, cls] of names) {
  const g = npz(path.join(work, `${name}.geo.npz`)), info = JSON.parse(fs.readFileSync(path.join(work, `${name}.json`), 'utf8'));
  const nt = g.tri.shape[0], nb = g.weight.shape[1];
  // one vertex per (position, uv), normals averaged
  const map = new Map(), idx = new Uint32Array(nt * 3), P = [], N = [], U = [], K = [], src = [];
  for (let c = 0; c < nt * 3; c++) {
    const v = g.tri.data[c], u = Math.round(g.uv.data[c * 2] * 65535), w = Math.round(g.uv.data[c * 2 + 1] * 65535), card = g.card.data[(c / 3) | 0], hd = g.head.data[(c / 3) | 0];
    const key = `${v},${u >> 1},${w >> 1},${card}`;
    let i = map.get(key);
    if (i === undefined) { i = src.length; map.set(key, i); src.push(v); P.push(g.pos.data[v * 3], g.pos.data[v * 3 + 1], g.pos.data[v * 3 + 2]); N.push(0, 0, 0); U.push(u, w); K.push(card ? 2 : hd ? 1 : 0); }
    if (N[i * 3] * g.nor.data[c * 3] + N[i * 3 + 1] * g.nor.data[c * 3 + 1] + N[i * 3 + 2] * g.nor.data[c * 3 + 2] > -0.5) for (let k = 0; k < 3; k++) N[i * 3 + k] += g.nor.data[c * 3 + k]; // both sides of a thin sheet must not cancel out
    idx[c] = i;
  }
  const nv = src.length;
  for (let c = 0; c < nt * 3; c++) { // a few corners come without a normal: take the triangle's
    const i = idx[c]; if (Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) > 0.1) continue;
    const [a, b, d] = [0, 1, 2].map((k) => { const v = src[idx[c - (c % 3) + k]] * 3; return [g.pos.data[v], g.pos.data[v + 1], g.pos.data[v + 2]]; }), e = b.map((x, k) => x - a[k]), f = d.map((x, k) => x - a[k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n);
    for (let k = 0; k < 3; k++) N[i * 3 + k] = l > 1e-12 ? n[k] / l : k === 1 ? 1 : 0;
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
  // levels of detail: index lists into the same vertices (the simplifier keeps UV seams and shape by position + normal + uv)
  const attr = new Float32Array(nv * 5);
  for (let i = 0; i < nv; i++) attr.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2] / 65535, U[i * 2 + 1] / 65535], i * 5);
  const pos = Float32Array.from(P), lods = [];
  const big = largeParts(idx, pos);
  const errs = [];
  for (const [l, target] of LODS.entries()) {
    if (idx.length / 3 <= target) { lods.push(idx.slice()); errs.push(0); continue; }
    const w = l < 2 ? [0.35, 0.35, 0.35, 1.2, 1.2] : [0.12, 0.12, 0.12, 0.5, 0.5];
    let [r, e] = MeshoptSimplifier.simplifyWithAttributes(l === 3 ? big : idx, pos, 3, attr, 5, w, null, target * 3, l === 3 ? 0.06 : 1, []);
    lods.push(r); errs.push(e);
  }
  // The coarsest level gets vertices of its own: with the normal of whichever fold they came from, a shirt turned patchy.
  // Normal = the triangles of this level, evened out with the detailed surface within 7 cm.
  {
    const l = lods[3], face = new Map(), own = new Map(), at = (i) => P.slice(i * 3, i * 3 + 3);
    for (let t = 0; t < l.length; t += 3) {
      const [a, b, c] = [at(l[t]), at(l[t + 1]), at(l[t + 2])], e = b.map((x, k) => x - a[k]), f = c.map((x, k) => x - a[k]);
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (let k = 0; k < 3; k++) { const v = src[l[t + k]], q = face.get(v) || face.set(v, [0, 0, 0]).get(v); for (let j = 0; j < 3; j++) q[j] += n[j]; }
    }
    lods[3] = l.map((i) => {
      if (own.has(i)) return own.get(i);
      const f = face.get(src[i]), fl = Math.hypot(...f) || 1, n = [0, 0, 0], p = at(i);
      for (let j = 0; j < nv; j++) {
        const d2 = (P[j * 3] - p[0]) ** 2 + (P[j * 3 + 1] - p[1]) ** 2 + (P[j * 3 + 2] - p[2]) ** 2;
        if (d2 > 0.0049 || (N[j * 3] * f[0] + N[j * 3 + 1] * f[1] + N[j * 3 + 2] * f[2]) / fl < 0.2) continue;
        for (let k = 0; k < 3; k++) n[k] += N[j * 3 + k] * (1 - d2 / 0.0049);
      }
      const nl = Math.hypot(...n) || 1, m = n.map((x, k) => x / nl + f[k] / fl), ml = Math.hypot(...m), id = src.length;
      if (ml < 0.1) return i;
      P.push(...p); N.push(...m.map((x) => x / ml)); U.push(U[i * 2], U[i * 2 + 1]); K.push(K[i]); src.push(src[i]); own.set(i, id);
      return id;
    });
  }
  // LOD 0 decides which vertices exist (the coarser lists only use a subset of the originals: keep the union)
  const all = new Uint32Array(lods.reduce((n, l) => n + l.length, 0)); { let o = 0; for (const l of lods) { all.set(l, o); o += l.length; } }
  const work2 = all.slice(0, lods[0].length), [rm0, used0] = MeshoptEncoder.reorderMesh(work2, true, true), order = work2;
  // vertices in the order LOD 0 first needs them, then the few only coarser levels use
  const remap = Uint32Array.from({ length: src.length }, (_, i) => (i < rm0.length ? rm0[i] : 0xffffffff)); let used = used0;
  for (const i of all) if (remap[i] === 0xffffffff) remap[i] = used++;
  const inv = new Uint32Array(used); remap.forEach((n, o) => { if (n !== 0xffffffff) inv[n] = o; });
  const vtx = { p: new Int32Array(used * 3), n: new Int32Array(used * 3), u: new Int32Array(used * 2), b: new Int32Array(used * 4), w: new Int32Array(used * 4), k: new Uint8Array(used) };
  for (let i = 0; i < used; i++) {
    const o = inv[i], v = src[o];
    for (let k = 0; k < 3; k++) { vtx.p[i * 3 + k] = Math.round(P[o * 3 + k] * 16000); vtx.n[i * 3 + k] = Math.round(N[o * 3 + k] * 127); }
    vtx.u[i * 2] = U[o * 2] >> 3; vtx.u[i * 2 + 1] = U[o * 2 + 1] >> 3; // 13 bits: an eighth of a texel
    vtx.k[i] = K[o];
    const ws = []; for (let b = 0; b < nb; b++) { const x = g.weight.data[v * nb + b]; if (x > 0.01) ws.push([x, b]); }
    ws.sort((x, y) => y[0] - x[0]); ws.length = Math.min(4, ws.length);
    const s = ws.reduce((t, x) => t + x[0], 0); let left = 255;
    ws.forEach(([x, b], j) => { const q = j === ws.length - 1 ? left : Math.min(left, Math.round((x / s) * 255)); left -= q; vtx.b[i * 4 + j] = b; vtx.w[i * 4 + j] = q; });
  }
  const at0 = offset, L = [];
  for (const l of lods) {
    const r = lods[0] === l ? order : cacheOrder(Uint32Array.from(l, (i) => remap[i]));
    L.push({ n: r.length, d: put(planes(L.length ? Int32Array.from(r) : watermark(r), L.length ? 3 : 1, L.length > 0)) });
  }
  const geo = { p: put(planes(vtx.p, 3)), n: put(planes(vtx.n, 3)), u: put(planes(vtx.u, 2)), b: put(planes(vtx.b, 4)), w: put(planes(vtx.w, 4)), k: put(vtx.k) };
  geoBytes += zlib.gzipSync(Buffer.concat(parts.slice(-10)), { level: 9 }).length;
  const col = await sharp(path.join(work, `${name}.color.png`)).webp({ quality: QUALITY, effort: 6, smartSubsample: true }).toBuffer();
  const msk = await sharp(path.join(work, `${name}.mask.png`)).resize(1024).toColourspace('b-w').webp({ quality: 45, effort: 6 }).toBuffer();
  texBytes += col.length + msk.length;
  head.avatars.push({ name, cls, verts: used, lods: L, ...geo, color: put(col), mask: put(msk), top: info.top, bottom: info.bottom });
  console.log(`${name}: ${used} vertices, triangles ${lods.map((l) => l.length / 3).join(' / ')}, error ${errs.map((e) => (e * 1000).toFixed(0)).join('/')} ‰, geometry ${((offset - at0) / 1024).toFixed(0)} kB raw incl. images ${(col.length / 1024).toFixed(0)} + ${(msk.length / 1024).toFixed(0)} kB`);
}
const h = Buffer.from(JSON.stringify(head)); const pad = (4 - (h.length % 4)) % 4;
const top = Buffer.alloc(8); top.write('PAV1', 0); top.writeUInt32LE(h.length + pad, 4);
const file = zlib.gzipSync(Buffer.concat([top, h, Buffer.alloc(pad, 32), ...parts]), { level: 9 });
fs.writeFileSync(out, file);
console.log(`${out}: ${(file.length / 1e6).toFixed(2)} MB (clips ${(clipBytes / 1024).toFixed(0)} kB raw, geometry ${(geoBytes / 1024).toFixed(0)} kB, images ${(texBytes / 1024).toFixed(0)} kB)`);

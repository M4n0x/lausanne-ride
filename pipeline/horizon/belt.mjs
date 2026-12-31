// The land round the map as measured (pipeline/horizon/belt/) -> public/data/horizon: node pipeline/horizon/belt.mjs   (about 5 s, after build_mesh.mjs)
//   trees.bin.gz   trees outside the map (belt_trees.py), put on the ground of the ring as it is drawn
//   cover.webp     streets, lawns, paving and water of the first 800 m (belt_cover.py)
//   houses.json.gz roof and wall colour of every block (belt_houses.py), painted into buildings.bin.gz
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { parseTrees, TREES_FILE } from '../../src/world/trees/format.js';
import { BELT, decodeBelt, encodeBelt } from '../../src/world/horizon/belt-format.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, 'belt'), OUT = path.join(HERE, '..', '..', 'public', 'data', 'horizon');
const read = (f) => zlib.gunzipSync(fs.readFileSync(f)), metaFile = path.join(OUT, 'horizon.json');

export async function decodeBlocks(m = JSON.parse(fs.readFileSync(metaFile, 'utf8')).buildings) {
  await MeshoptDecoder.ready;
  const buf = new Uint8Array(read(path.join(OUT, m.file))), V = new Uint8Array(m.vertexCount * 12), I = new Uint32Array(m.indexCount);
  MeshoptDecoder.decodeVertexBuffer(V, m.vertexCount, 12, buf.subarray(0, m.vertexBytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), m.indexCount, 4, buf.subarray(m.vertexBytes, m.vertexBytes + m.indexBytes));
  return { V, I, m };
}

/** The houses of the mesh: { from, to: vertices, flat, eaves: [x, z] x 4 }. Walls have a normal that lies (n.y = 0), roofs one that stands. */
export function houses(V) {
  const dv = new DataView(V.buffer, V.byteOffset, V.byteLength), n = V.length / 12, wall = (v) => Math.hypot(dv.getInt8(v * 12 + 6), dv.getInt8(v * 12 + 7)) > 120;
  const at = (v) => [dv.getInt16(v * 12, true) / 4, dv.getInt16(v * 12 + 2, true) / 4], out = [];
  for (let v = 0; v < n;) {
    const from = v; while (v < n && wall(v)) v++;
    const roof = v; while (v < n && !wall(v)) v++;
    out.push({ from, roof, to: v, flat: v - roof === 4, eaves: v - roof === 4 ? [0, 1, 2, 3].map((k) => at(roof + k)) : [at(from), at(from + 1), at(from + 8), at(from + 9)] });
  }
  return out;
}

/** Is a point in a block, or closer to it than `by`? */
export const inBlock = (e, x, z, by = 0) => [0, 1].every((k) => { const [ax, az] = e[k], ux = e[k + 1][0] - ax, uz = e[k + 1][1] - az, L = Math.hypot(ux, uz), t = ((x - ax) * ux + (z - az) * uz) / L; return t > -by && t < L + by; });

/** Height of the ring as drawn at any point: its triangles, found by squares of 40 m. */
export async function ringGround(m) {
  await MeshoptDecoder.ready;
  const buf = new Uint8Array(read(path.join(OUT, m.file))), V = new Uint8Array(m.vertexCount * 8), I = new Uint32Array(m.indexCount);
  MeshoptDecoder.decodeVertexBuffer(V, m.vertexCount, 8, buf.subarray(0, m.vertexBytes));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), m.indexCount, 4, buf.subarray(m.vertexBytes, m.vertexBytes + m.indexBytes));
  const dv = new DataView(V.buffer), X = (v) => m.x0 + dv.getUint16(v * 8, true) * m.res, Z = (v) => m.z0 + dv.getUint16(v * 8 + 2, true) * m.res, Y = (v) => m.hOff + dv.getUint16(v * 8 + 4, true) * m.hScale;
  const S = 40, grid = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const x = [0, 1, 2].map((k) => X(I[t + k])), z = [0, 1, 2].map((k) => Z(I[t + k]));
    for (let i = Math.floor(Math.min(...x) / S); i <= Math.floor(Math.max(...x) / S); i++) for (let j = Math.floor(Math.min(...z) / S); j <= Math.floor(Math.max(...z) / S); j++) {
      const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t);
    }
  }
  return (x, z) => {
    for (const t of grid.get(Math.floor(x / S) * 4096 + Math.floor(z / S)) ?? []) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]], ax = X(a), az = Z(a), bx = X(b) - ax, bz = Z(b) - az, cx = X(c) - ax, cz = Z(c) - az, d = bx * cz - bz * cx, px = x - ax, pz = z - az;
      const u = (px * cz - pz * cx) / d, w = (bx * pz - bz * px) / d;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) return Y(a) + u * (Y(b) - Y(a)) + w * (Y(c) - Y(a));
    }
    return null;
  };
}

async function main() {
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')), kb = (f) => `${Math.round(fs.statSync(path.join(OUT, f)).size / 1000)} KB`;
  // trees
  const { V, I, m } = await decodeBlocks(meta.buildings), H = houses(V), at = new Map();      // (a block is the rectangle of a house, not its outline: a stem can stand in it)
  H.forEach((h) => { const xs = h.eaves.map((p) => p[0]), zs = h.eaves.map((p) => p[1]); for (let i = Math.floor((Math.min(...xs) - 1) / 50); i <= Math.floor((Math.max(...xs) + 1) / 50); i++) for (let j = Math.floor((Math.min(...zs) - 1) / 50); j <= Math.floor((Math.max(...zs) + 1) / 50); j++) { const k = i * 4096 + j; if (!at.has(k)) at.set(k, []); at.get(k).push(h.eaves); } });
  const housed = (t) => (at.get(Math.floor(t.x / 50) * 4096 + Math.floor(t.z / 50)) ?? []).some((e) => inBlock(e, t.x, t.z, 0.4));
  const ground = await ringGround(meta.ring), all = decodeBelt(read(path.join(SRC, 'trees.bin.gz'))), kept = [];
  const raw = read(path.join(OUT, '..', TREES_FILE)), own = parseTrees(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)).filter((t) => Math.abs(t.x) > 1235 || Math.abs(t.z) > 1485);   // the game's trees at the edge: not twice
  for (const t of all) { const y = ground(t.x, t.z); if (y !== null && y > meta.lakeLevel && !housed(t) && !own.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 0.7 * (o.radius + t.radius))) kept.push({ ...t, y }); }
  fs.writeFileSync(path.join(OUT, BELT.trees), zlib.gzipSync(encodeBelt(kept), { level: 9 }));
  // cover
  fs.copyFileSync(path.join(SRC, 'cover.webp'), path.join(OUT, BELT.cover));
  meta.belt = { trees: BELT.trees, count: kept.length, cover: BELT.cover };
  // colours of the houses
  await MeshoptEncoder.ready;
  const looks = JSON.parse(read(path.join(SRC, 'houses.json.gz')));
  if (H.length !== looks.look.length) throw new Error(`${H.length} houses, ${looks.look.length} looks: run belt_blocks.mjs and belt_houses.py again`);
  H.forEach((h, i) => { const [w, r] = looks.look[i]; for (let v = h.from; v < h.to; v++) V.set(v < h.roof ? looks.walls[w] : looks.roofs[r], v * 12 + 8); });
  const ev = MeshoptEncoder.encodeVertexBuffer(V, m.vertexCount, 12), ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4);
  fs.writeFileSync(path.join(OUT, m.file), zlib.gzipSync(Buffer.concat([ev, ei]), { level: 9 }));
  meta.buildings = { ...m, vertexBytes: ev.length, indexBytes: ei.length };
  if (!meta.sources.some((s) => s.includes('trees round the map'))) meta.sources.push('swissSURFACE3D Raster and SWISSIMAGE © swisstopo — trees round the map', 'OpenStreetMap contributors (ODbL) — streets round the map');
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1));
  console.log(`trees ${kept.length} of ${all.length} (${kb(BELT.trees)}), cover ${kb(BELT.cover)}, houses ${H.length} (${kb(m.file)})`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

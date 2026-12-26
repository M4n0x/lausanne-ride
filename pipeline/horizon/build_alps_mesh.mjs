// Encode lightweight 3D projection meshes (alps_front.bin.gz, alps_back.bin.gz) with meshopt + gzip
// and attach the `alps` block to public/data/horizon/horizon.json.
// Vertex (8 bytes): i16 x/2 (m), i16 z/2 (m), u16 y*10 (0..6553.5 m), u16 pad (0) -> 2 m XY, 0.1 m Y precision!
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALPS_DIR = path.join(ROOT, 'data-raw', 'horizon', 'alps');
const OUT = path.join(ROOT, 'public', 'data', 'horizon');

async function encodeLayer(name) {
  await MeshoptEncoder.ready;
  const pBuf = fs.readFileSync(path.join(ALPS_DIR, `${name}_pos.f32`));
  const iBuf = fs.readFileSync(path.join(ALPS_DIR, `${name}_idx.u32`));
  const pos = new Float32Array(pBuf.buffer, pBuf.byteOffset, pBuf.byteLength / 4);
  const idx = new Uint32Array(iBuf.buffer, iBuf.byteOffset, iBuf.byteLength / 4);
  const vCount = pos.length / 3;

  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  const xyScale = 2.0; // ±65534 m range at 2 m precision (exact for 10-65 km Alps!)
  const hScale = 0.1;  // 0..6553.5 m at 0.1 m precision
  const vb = new ArrayBuffer(unique * 8);
  const dv = new DataView(vb);
  for (let v = 0; v < vCount; v++) {
    const o = remap[v] * 8;
    const xq = Math.max(-32767, Math.min(32767, Math.round(pos[v * 3] / xyScale)));
    const yq = Math.max(0, Math.min(65535, Math.round(pos[v * 3 + 1] / hScale)));
    const zq = Math.max(-32767, Math.min(32767, Math.round(pos[v * 3 + 2] / xyScale)));
    dv.setInt16(o, xq, true);
    dv.setInt16(o + 2, zq, true);
    dv.setUint16(o + 4, yq, true);
    dv.setUint16(o + 6, 0, true);
  }
  const ev = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(vb), unique, 8);
  const ei = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 4);
  const gz = zlib.gzipSync(Buffer.concat([Buffer.from(ev), Buffer.from(ei)]), { level: 9 });
  const file = `alps_${name}.bin.gz`;
  fs.writeFileSync(path.join(OUT, file), gz);
  console.log(`${file}: ${unique} verts, ${idx.length / 3} tris, gz ${(gz.length / 1024).toFixed(1)} KB`);
  return { file, vertexCount: unique, indexCount: idx.length, vertexBytes: ev.length, indexBytes: ei.length, xyScale, hOff: 0, hScale };
}

const info = JSON.parse(fs.readFileSync(path.join(ALPS_DIR, 'alps_build.json'), 'utf8'));
const front = await encodeLayer('front');
const back = await encodeLayer('back');

const metaPath = path.join(OUT, 'horizon.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
meta.alps = {
  origin: info.pano.origin,
  azMin: info.pano.az_min,
  azMax: info.pano.az_max,
  elMin: info.pano.el_min,
  elMax: info.pano.el_max,
  rMin: info.pano.r_min,
  rSplit: info.pano.r_split,
  hdrScale: info.hdrScale || 2.0,
  front: { ...front, texture: 'alps_front.webp' },
  back: { ...back, texture: 'alps_back.webp' },
};
const ignCredit = 'IGN France (RGE ALTI, MNS, BD ORTHO — Licence Ouverte Etalab 2.0) — Chablais Alps';
if (!meta.sources.includes(ignCredit)) meta.sources.push(ignCredit);
const chDsmCredit = 'swissSURFACE3D Raster © swisstopo — Alpine forest canopy';
if (!meta.sources.includes(chDsmCredit)) meta.sources.push(chDsmCredit);

fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
console.log('Updated public/data/horizon/horizon.json with alps Giga-Panorama metadata');

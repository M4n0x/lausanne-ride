// How pale the asphalt lies, street by street: public/data/roads/tones.bin.gz, measured on the aerial photo by pipeline/roads/tones.py. One byte for each
// 2 m cell of the terrain's grid: 100 x the median of all carriageways (no meaning where no asphalt is near). The street shader looks it up by place, so a junction, a
// corner and the two ways that meet there have one tone. It comes after the first frame: until then every street has the usual grey.
export const TONES_FILE = 'roads/tones.bin.gz';

/** The file's bytes (int32 columns, int32 rows, then each row as difference to the one above) -> { cols, rows, tones } */
export function unpackTones(buf) {
  const [cols, rows] = new Int32Array(buf, 0, 2), tones = new Uint8Array(buf, 8, cols * rows).slice();
  for (let i = cols; i < tones.length; i++) tones[i] += tones[i - cols];
  return { cols, rows, tones };
}

/** The shader's uniforms; the picture fills itself when the file is in. */
export function streetTones({ THREE, assets, heightfield }) {
  const picture = (data, w, h) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  const tones = { value: picture(new Uint8Array([100]), 1, 1) }, at = { value: new THREE.Vector4(0, 0, 0, 0) };
  assets.loadBinary(TONES_FILE).then((buf) => {
    const f = unpackTones(buf), { x0, z0, res } = heightfield.meta;
    tones.value.dispose();
    tones.value = picture(f.tones, f.cols, f.rows);
    at.value.set(x0 - res / 2, z0 - res / 2, 1 / (f.cols * res), 1 / (f.rows * res));
  }).catch(() => { /* (the usual grey) */ });
  return { uRoadTones: tones, uRoadTonesAt: at };
}

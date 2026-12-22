// Roads: packs the road PBR sets into texture-array layers off the main thread.
// In:  { sets: [{ albedo, normal, orm }] (ImageBitmaps, transferred), alb, nrm (sizes), rough: [default per set] }
// Out: { alb: Uint8Array (RGB albedo + A roughness, layer after layer), nrm: Uint8Array (RG normal, B AO),
//        means: [[r, g, b] linear mean albedo per set] }
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function pixels(img, n) {
  const c = new OffscreenCanvas(n, n);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (img) g.drawImage(img, 0, 0, n, n);
  return g.getImageData(0, 0, n, n).data;
}

self.onmessage = ({ data }) => {
  const { sets, alb: A, nrm: N, rough } = data;
  const alb = new Uint8Array(A * A * 4 * sets.length);
  const nrm = new Uint8Array(N * N * 4 * sets.length);
  const means = [];
  sets.forEach((s, k) => {
    const a = pixels(s.albedo, A), o = s.orm ? pixels(s.orm, A) : null;
    const base = k * A * A * 4, sum = [0, 0, 0];
    for (let i = 0; i < A * A; i++) {
      const j = i * 4;
      alb[base + j] = a[j]; alb[base + j + 1] = a[j + 1]; alb[base + j + 2] = a[j + 2];
      alb[base + j + 3] = o ? o[j + 1] : Math.round(rough[k] * 255);
      if ((i & 15) === 0) for (let c = 0; c < 3; c++) sum[c] += lin(a[j + c] / 255);
    }
    means.push(sum.map((v) => v / (A * A / 16)));
    const nm = s.normal ? pixels(s.normal, N) : null, om = s.orm ? pixels(s.orm, N) : null;
    const nb = k * N * N * 4;
    for (let i = 0; i < N * N; i++) {
      const j = i * 4;
      nrm[nb + j] = nm ? nm[j] : 128; nrm[nb + j + 1] = nm ? nm[j + 1] : 128;
      nrm[nb + j + 2] = om ? om[j] : 255; nrm[nb + j + 3] = 255;
    }
    for (const b of [s.albedo, s.normal, s.orm]) b?.close?.();
  });
  self.postMessage({ alb, nrm, means }, [alb.buffer, nrm.buffer]);
};

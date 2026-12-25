// Parking bays under the parked cars that stand in OSM parking areas the roads layer does not pave
// (street-side strips behind the kerb, lay-bys in verges: parked.json `bays`, chosen by the validator).
// One merged mesh: an asphalt patch per car (terrain-draped, 5 × 3 vertices) with Lausanne's blue
// "zone bleue" bay lines painted in its texture. One draw call; the patch is a little larger than the car.

export const BAY_PAD_L = 0.45, BAY_W = 2.35, BAY_LIFT = 0.03;

/**
 * cars: [{ x, z, heading, type }], idx: indices of the cars that get a bay, lengths: car length per type,
 * heightAt(x, z). Returns { position, normal, uv, index } typed arrays (index uint32).
 */
export function buildBayGeometry(cars, idx, lengths, heightAt) {
  const NU = 5, NV = 3;
  const pos = new Float32Array(idx.length * NU * NV * 3), nor = new Float32Array(pos.length), uv = new Float32Array(idx.length * NU * NV * 2);
  const index = new Uint32Array(idx.length * (NU - 1) * (NV - 1) * 6);
  let v = 0, t = 0;
  for (const i of idx) {
    const c = cars[i];
    const L = (lengths[c.slot ?? c.type] ?? 4.5) + 2 * BAY_PAD_L;
    const dx = Math.sin(c.heading), dz = -Math.cos(c.heading), rx = -dz, rz = dx;
    const base = v;
    for (let a = 0; a < NU; a++) {
      for (let b = 0; b < NV; b++) {
        const f = (a / (NU - 1) - 0.5) * L, r = (b / (NV - 1) - 0.5) * BAY_W;
        const x = c.x + dx * f + rx * r, z = c.z + dz * f + rz * r;
        pos[3 * v] = x; pos[3 * v + 1] = heightAt(x, z) + BAY_LIFT; pos[3 * v + 2] = z;
        nor[3 * v + 1] = 1;
        uv[2 * v] = a / (NU - 1); uv[2 * v + 1] = b / (NV - 1);
        v++;
      }
    }
    for (let a = 0; a < NU - 1; a++) {
      for (let b = 0; b < NV - 1; b++) {
        const p = base + a * NV + b, q = p + NV;
        index.set([p, p + 1, q, q, p + 1, q + 1], t);
        t += 6;
      }
    }
  }
  // winding: make the faces point up whatever the car heading
  for (let k = 0; k < index.length; k += 3) {
    const a = index[k], b = index[k + 1], c = index[k + 2];
    const ux = pos[3 * b] - pos[3 * a], uz = pos[3 * b + 2] - pos[3 * a + 2], wx = pos[3 * c] - pos[3 * a], wz = pos[3 * c + 2] - pos[3 * a + 2];
    if (uz * wx - ux * wz < 0) { index[k + 1] = c; index[k + 2] = b; }
  }
  return { position: pos, normal: nor, uv, index };
}

/** asphalt with blue bay lines on the long sides and the ends (canvas; browser only) */
export function createBayTexture(THREE) {
  const W = 128, H = 64, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a3b3d'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 900; k++) { const l = 40 + Math.random() * 30; g.fillStyle = `rgba(${l},${l},${l + 2},0.5)`; g.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
  g.fillStyle = '#2f5fae';
  // u (canvas x) runs along the car, v (canvas y) across: ~0.11 m lines round the bay
  g.fillRect(0, 0, 3, H); g.fillRect(W - 3, 0, 3, H);
  g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

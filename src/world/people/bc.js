// Block compression of the people's textures in the browser: WebP is small to download but would take 4 bytes per texel on
// the graphics card; BC3 (colour + one mask channel) takes 1. Runs in textures-worker.js. Node-safe.

/** Half the size, box filter; the mask of hair cards keeps its coverage by a small push (alpha tests thin out otherwise). */
export function halve(src, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (y * 2 * w + x * 2) * 4, b = a + (w > 1 ? 4 : 0), c = a + (h > 1 ? w * 4 : 0), d = c + (w > 1 ? 4 : 0), q = (y * W + x) * 4;
    for (let k = 0; k < 4; k++) o[q + k] = (src[a + k] + src[b + k] + src[c + k] + src[d + k] + 2) >> 2;
  }
  return o;
}

/** RGBA8 → BC3 (DXT5) blocks. Endpoints along the block's main colour axis, then one least-squares refinement. */
export function encodeBC3(src, w, h) {
  const bw = Math.max(1, (w + 3) >> 2), bh = Math.max(1, (h + 3) >> 2), out = new Uint8Array(bw * bh * 16);
  const R = new Float64Array(16), G = new Float64Array(16), B = new Float64Array(16), A = new Uint8Array(16), I = new Uint8Array(16);
  const q565 = (r, g, b) => (Math.max(0, Math.min(31, Math.round(r * 31 / 255))) << 11) | (Math.max(0, Math.min(63, Math.round(g * 63 / 255))) << 5) | Math.max(0, Math.min(31, Math.round(b * 31 / 255)));
  let o = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, o += 16) {
    let mr = 0, mg = 0, mb = 0, a0 = 0, a1 = 255;
    for (let i = 0; i < 16; i++) {
      const x = Math.min(w - 1, bx * 4 + (i & 3)), y = Math.min(h - 1, by * 4 + (i >> 2)), p = (y * w + x) * 4;
      mr += R[i] = src[p]; mg += G[i] = src[p + 1]; mb += B[i] = src[p + 2];
      const a = A[i] = src[p + 3]; if (a > a0) a0 = a; if (a < a1) a1 = a;
    }
    // mask: 8 levels between the block's extremes
    out[o] = a0; out[o + 1] = a1;
    if (a0 > a1) {
      let lo = 0, hi = 0; const s = 7 / (a0 - a1);
      for (let i = 0; i < 16; i++) { const t = Math.round((a0 - A[i]) * s), c = t === 0 ? 0 : t === 7 ? 1 : t + 1; if (i < 8) lo |= c << (i * 3); else hi |= c << ((i - 8) * 3); }
      out[o + 2] = lo; out[o + 3] = lo >> 8; out[o + 4] = lo >> 16; out[o + 5] = hi; out[o + 6] = hi >> 8; out[o + 7] = hi >> 16;
    }
    mr /= 16; mg /= 16; mb /= 16;
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (let i = 0; i < 16; i++) { const r = R[i] - mr, g = G[i] - mg, b = B[i] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; }
    let vx = rr + rg + rb, vy = rg + gg + gb, vz = rb + gb + bb;
    if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 1e-3) { vx = 1; vy = 1; vz = 1; }
    for (let k = 0; k < 3; k++) { const x = rr * vx + rg * vy + rb * vz, y = rg * vx + gg * vy + gb * vz, z = rb * vx + gb * vy + bb * vz, m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (m < 1e-6) break; vx = x / m; vy = y / m; vz = z / m; }
    const vl = 1 / (vx * vx + vy * vy + vz * vz);
    let t0 = -1e9, t1 = 1e9;
    for (let i = 0; i < 16; i++) { const t = ((R[i] - mr) * vx + (G[i] - mg) * vy + (B[i] - mb) * vz) * vl; if (t > t0) t0 = t; if (t < t1) t1 = t; }
    const inset = (t0 - t1) / 32; t0 -= inset; t1 += inset;
    let c0 = q565(mr + vx * t0, mg + vy * t0, mb + vz * t0), c1 = q565(mr + vx * t1, mg + vy * t1, mb + vz * t1);
    for (let pass = 0; ; pass++) {
      const r0 = (c0 >> 11) * 255 / 31, g0 = ((c0 >> 5) & 63) * 255 / 63, b0 = (c0 & 31) * 255 / 31;
      const dr = (c1 >> 11) * 255 / 31 - r0, dg = ((c1 >> 5) & 63) * 255 / 63 - g0, db = (c1 & 31) * 255 / 31 - b0, l = dr * dr + dg * dg + db * db, s = l > 0 ? 3 / l : 0;
      for (let i = 0; i < 16; i++) I[i] = Math.max(0, Math.min(3, Math.round(((R[i] - r0) * dr + (G[i] - g0) * dg + (B[i] - b0) * db) * s)));
      if (pass || l === 0) break;
      // best endpoints for these indices
      let aa = 0, ab = 0, b2 = 0, xr = 0, xg = 0, xb = 0, yr = 0, yg = 0, yb = 0;
      for (let i = 0; i < 16; i++) { const u = I[i] / 3, v = 1 - u; aa += v * v; ab += u * v; b2 += u * u; xr += v * R[i]; xg += v * G[i]; xb += v * B[i]; yr += u * R[i]; yg += u * G[i]; yb += u * B[i]; }
      const det = aa * b2 - ab * ab; if (Math.abs(det) < 1e-6) break;
      c0 = q565((xr * b2 - yr * ab) / det, (xg * b2 - yg * ab) / det, (xb * b2 - yb * ab) / det);
      c1 = q565((yr * aa - xr * ab) / det, (yg * aa - xg * ab) / det, (yb * aa - xb * ab) / det);
    }
    let bits = 0;
    const swap = c0 < c1; // BC3 always decodes four colours, but keep the usual order
    for (let i = 0; i < 16; i++) { const k = swap ? 3 - I[i] : I[i]; bits |= (k === 0 ? 0 : k === 3 ? 1 : k + 1) << (i * 2); }
    if (swap) { const t = c0; c0 = c1; c1 = t; }
    if (c0 === c1) bits = 0;
    out[o + 8] = c0; out[o + 9] = c0 >> 8; out[o + 10] = c1; out[o + 11] = c1 >> 8;
    out[o + 12] = bits; out[o + 13] = bits >> 8; out[o + 14] = bits >> 16; out[o + 15] = bits >>> 24;
  }
  return out;
}

/** Full mip chain of an RGBA image, block-compressed or plain. */
export function mipChain(rgba, size, compress) {
  const out = [];
  for (let s = size, px = rgba; ; s >>= 1) { out.push(compress ? encodeBC3(px, s, s) : px); if (s === 1) break; px = halve(px, s, s); }
  return out;
}

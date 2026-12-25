// Smooth bodies for figures and carved ornament (Node-safe, no three.js): rings of points joined to a skin with normals that run over the
// edges. Everything is placed by a map M(x, y, z) → world, so the same body serves as a statue and, flattened, as a relief.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Skin over closed rings of equally many points (local coordinates). col: a colour or (ring, k) → colour. */
export function skin(B, M, rings, col, { cap = true } = {}) {
  const n = rings[0].length, m = rings.length, W = rings.map((r) => r.map((p) => M(p[0], p[1], p[2])));
  const mid = W.map((r) => r.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]));
  let turn = 0;                                                       // which way round the rings run
  const N = W.map((r, i) => r.map((p, k) => {
    const along = sub(W[Math.min(m - 1, i + 1)][k], W[Math.max(0, i - 1)][k]), round = sub(r[(k + 1) % n], r[(k + n - 1) % n]);
    const v = unit(cross(round, along)); turn += dot(v, sub(p, mid[i])); return v;
  }));
  if (turn < 0) for (const r of N) for (const v of r) { v[0] = -v[0]; v[1] = -v[1]; v[2] = -v[2]; }
  const np = B.np, of = typeof col === 'function' ? col : () => col, nrm = new Map(); B.np = (p) => nrm.get(p);
  const tri = (a, b, c, na, nb, nc, cl) => {
    nrm.clear(); nrm.set(a, na); nrm.set(b, nb); nrm.set(c, nc);
    if (dot(cross(sub(b, a), sub(c, a)), [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) >= 0) B.tri(a, b, c, cl); else B.tri(a, c, b, cl);
  };
  for (let i = 0; i + 1 < m; i++) for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, c = of(i, k);
    tri(W[i][k], W[i][j], W[i + 1][j], N[i][k], N[i][j], N[i + 1][j], c); tri(W[i][k], W[i + 1][j], W[i + 1][k], N[i][k], N[i + 1][j], N[i + 1][k], c);
  }
  if (cap) for (const [i, j] of [[0, 1], [m - 1, m - 2]]) {
    const v = unit(sub(mid[i], mid[j])); if (!Number.isFinite(v[0])) continue;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n, nk = unit([v[0] + N[i][k][0], v[1] + N[i][k][1], v[2] + N[i][k][2]]), nl = unit([v[0] + N[i][l][0], v[1] + N[i][l][1], v[2] + N[i][l][2]]); tri(mid[i], W[i][k], W[i][l], v, nk, nl, of(Math.min(i, m - 2), k)); }
  }
  B.np = np;
}

/** Limb along a line: stations [x, y, z, a, b = a]: half widths a (towards `side`) and b (across). A smooth curve is laid through them. */
export function limb(B, M, st, seg, col, { side = [0, 0, 1], fine = 1 } = {}) {
  const P = st.map((s) => [s[0], s[1], s[2], s[3], s[4] ?? s[3]]), Q = [];
  for (let i = 0; i + 1 < P.length; i++) for (let f = 0; f < fine; f++) {
    const t = f / fine, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    Q.push(b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  Q.push(P.at(-1));
  skin(B, M, Q.map((p, i) => {
    const d = unit(sub(Q[Math.min(Q.length - 1, i + 1)], Q[Math.max(0, i - 1)]));
    let s = sub(side, d.map((v) => v * dot(side, d))); s = Math.hypot(...s) < 0.05 ? unit(cross(d, [0.3, 0.9, 0.3])) : unit(s);
    const u = cross(d, s);
    return Array.from({ length: seg }, (_, k) => { const a = (2 * Math.PI * k) / seg, x = Math.cos(a) * Math.max(1e-3, p[3]), y = Math.sin(a) * Math.max(1e-3, p[4]); return [p[0] + s[0] * x + u[0] * y, p[1] + s[1] * x + u[1] * y, p[2] + s[2] * x + u[2] * y]; });
  }), col);
}

/** Ellipsoid at [x, y, z] with half axes [rx, ry, rz]. */
export function blob(B, M, [x, y, z], [rx, ry, rz], col, seg = 8, rows = 5) {
  skin(B, M, Array.from({ length: rows }, (_, i) => {
    const e = -Math.PI / 2 + (Math.PI * (i + 0.35)) / (rows - 0.3), r = Math.cos(e);
    return Array.from({ length: seg }, (_, k) => { const a = (2 * Math.PI * k) / seg; return [x + rx * r * Math.cos(a), y + ry * Math.sin(e), z + rz * r * Math.sin(a)]; });
  }), col);
}

/** Winged horse-like beast with a beak and a long tail, walking towards +x, standing on y = 0; about 3.4 m to the tips of the wings. */
export function griffin(B, M, col, dark, { seg = 8, fine = 2, feathers = 7 } = {}) {
  const L = (st, c = col, o) => limb(B, M, st, seg, c, o);
  L([[-1.12, 1.42, 0, 0.12], [-0.98, 1.42, 0, 0.32, 0.36], [-0.6, 1.38, 0, 0.36, 0.42], [-0.1, 1.38, 0, 0.32, 0.36], [0.35, 1.5, 0, 0.36, 0.46], [0.62, 1.62, 0, 0.26, 0.36], [0.72, 1.7, 0, 0.1]], col, { fine });
  L([[0.3, 1.6, 0, 0.26, 0.4], [0.62, 1.98, 0, 0.2, 0.32], [0.78, 2.36, 0, 0.16, 0.23], [0.86, 2.62, 0, 0.14, 0.18], [0.9, 2.74, 0, 0.05]], col, { fine });        // neck
  L([[0.72, 2.62, 0, 0.1], [0.92, 2.6, 0, 0.16, 0.17], [1.14, 2.52, 0, 0.12, 0.13], [1.32, 2.42, 0, 0.07, 0.08], [1.4, 2.3, 0, 0.02]]);                              // head, beak
  for (const s of [-1, 1]) {
    L([[0.76, 2.7, s * 0.1, 0.05], [0.7, 2.86, s * 0.13, 0.04], [0.66, 3.0, s * 0.14, 0.01]]);                                                                       // ears
    const lift = s > 0;                                                                                                                                              // one forefoot raised
    L(lift ? [[0.42, 1.45, 0.2, 0.17, 0.2], [0.82, 1.12, 0.24, 0.12], [1.12, 1.0, 0.24, 0.09], [1.16, 0.7, 0.24, 0.07], [1.26, 0.52, 0.24, 0.09], [1.36, 0.5, 0.24, 0.03]]
      : [[0.42, 1.45, -0.2, 0.17, 0.2], [0.46, 0.95, -0.22, 0.12], [0.42, 0.62, -0.22, 0.09], [0.4, 0.2, -0.22, 0.07], [0.46, 0.08, -0.22, 0.1], [0.62, 0.05, -0.22, 0.04]]);
    L([[-0.8, 1.42, s * 0.2, 0.2, 0.28], [-0.72, 1.0, s * 0.25, 0.15, 0.2], [-0.95 + 0.25 * s, 0.68, s * 0.25, 0.09], [-1.0 + 0.25 * s, 0.24, s * 0.25, 0.07], [-0.92 + 0.25 * s, 0.08, s * 0.25, 0.1], [-0.76 + 0.25 * s, 0.05, s * 0.25, 0.04]]);
    // wing: a row of feathers fanned out from the shoulder, each a flat blade
    L([[0.4, 1.62, s * 0.26, 0.08, 0.22], [0.42, 2.1, s * 0.42, 0.07, 0.24], [0.22, 2.55, s * 0.56, 0.06, 0.2], [-0.1, 2.9, s * 0.66, 0.05, 0.12], [-0.3, 3.02, s * 0.7, 0.02]], dark, { fine });
    for (let k = 0; k < feathers; k++) {
      const f = k / (feathers - 1), a = 0.35 + 0.75 * f, l = 1.35 - 0.45 * f, x = 0.38 - 0.42 * (1 - f), y = 2.75 - 0.85 * f, z = s * (0.62 - 0.26 * f);
      limb(B, M, [[x, y, z, 0.03, 0.09], [x - 0.5 * l * Math.cos(a - 0.35), y + 0.5 * l * Math.sin(0.95 - a), z + s * 0.1, 0.025, 0.13], [x - l * Math.cos(a - 0.35), y + l * Math.sin(0.95 - a) * 0.8, z + s * 0.16, 0.01, 0.03]], feathers > 4 ? 5 : 4, k % 2 ? dark : col);
    }
  }
  L([[-1.02, 1.55, 0, 0.09], [-1.4, 1.5, 0, 0.075], [-1.75, 1.1, 0, 0.07], [-2.1, 0.75, 0, 0.06], [-2.55, 0.62, 0, 0.05], [-2.75, 0.66, 0, 0.1], [-2.98, 0.72, 0, 0.01]], col, { fine });
}

/** Standing nude or draped small figure (caryatid, putto) of height h facing +z; arm: -1 | 1 raises that arm. */
export function smallFigure(B, M, h, col, { arm = 1, seg = 6, drape = null } = {}) {
  const S = (x, y, z) => M(x * h, y * h, z * h), L = (st, c = col) => limb(B, S, st, seg, c);
  for (const s of [-1, 1]) L([[s * 0.06, 0.52, 0, 0.075], [s * 0.07, 0.38, 0.03, 0.062], [s * 0.065, 0.27, 0.035, 0.043], [s * 0.065, 0.17, 0, 0.045], [s * 0.065, 0.05, 0, 0.026], [s * 0.07, 0.02, 0.05, 0.03]]);
  limb(B, S, [[0, 0.46, 0, 0.09, 0.05], [0, 0.52, 0, 0.09, 0.125], [0, 0.62, 0.02, 0.078, 0.098], [0, 0.73, 0.02, 0.09, 0.125], [0, 0.8, 0, 0.07, 0.13], [0, 0.83, 0, 0.045, 0.05], [0, 0.87, 0, 0.04, 0.04]], seg + 1, drape ?? col);
  blob(B, S, [0, 0.93, 0.015], [0.062, 0.075, 0.07], col, seg, 5);
  for (const s of [-1, 1]) L(s === arm ? [[s * 0.13, 0.78, 0, 0.04], [s * 0.22, 0.86, 0.02, 0.034], [s * 0.2, 1.0, 0.03, 0.025], [s * 0.17, 1.04, 0.03, 0.025]] : [[s * 0.13, 0.78, 0, 0.04], [s * 0.18, 0.66, 0.02, 0.034], [s * 0.13, 0.55, 0.07, 0.026], [s * 0.1, 0.52, 0.08, 0.022]]);
}

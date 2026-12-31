/** Triangles wound against the normals stored with them. A FrontSide material leaves out the side one looks at and shows the inside of the far one, as at every
 *  rail of the game until w30. position, normal: flat arrays; index: flat, or none for a list of triangles. → '0 of 1234', or how many and where the first ones are. */
export function turned({ position: P, normal: N, index: I = null }, first = 1) {
  const at = [], n = [0, 0, 0], count = I ? I.length : P.length / 3; let all = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * (I ? I[i + k] : i + k)), u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    n[0] = u[1] * v[2] - u[2] * v[1]; n[1] = u[2] * v[0] - u[0] * v[2]; n[2] = u[0] * v[1] - u[1] * v[0];
    const L = Math.hypot(...n); if (L < 1e-5) continue; all++;
    let d = 0; for (let k = 0; k < 3; k++) d += (n[k] / L) * (N[a + k] + N[b + k] + N[c + k]);
    if (d < -0.05) at.push([P[a], P[a + 1], P[a + 2]].map((q) => +q.toFixed(2)).join(' '));
  }
  return `${at.length} of ${all}${at.length ? ', first at ' + at.slice(0, first).join('; ') : ''}`;
}

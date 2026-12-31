// The inside of a train as one sees it from the platform, through its open doors and its windows (browser only). Up in the town a dark opening does; from two metres
// away it does not. No geometry: every ray through a door or a window is followed to the floor, the ceiling or the far wall of a lit saloon.
// Seen in photos (Commons): grey speckled floor, white ceiling with two rows of light, blue seats along the windows, poles of bare steel at the doors.
const SALOON = /* glsl */`
  varying vec3 vSeen;
  vec3 saloon(vec3 p, vec3 eye, float L) {
    vec3 d = normalize(p - eye), a = vec3(1.12, 0.95, L * 0.5 - 0.35), b = vec3(-1.12, 2.92, -a.z);
    vec3 t = max((a - p) / d, (b - p) / d); // m to the walls the ray runs towards
    float m = min(t.x, min(t.y, t.z)); vec3 q = p + d * m, c;
    float dz = q.z - doorCentre(q.z, L), deep = 1.0 - 0.25 * smoothstep(0.0, 5.0, m);
    if (m == t.y && d.y < 0.0) { c = vec3(0.34, 0.33, 0.3) * (0.9 + 0.2 * mhash(floor(q.x * 60.0) * 7.0 + floor(q.z * 60.0))) * mix(0.55, 1.0, smoothstep(0.0, 0.35, 1.12 - abs(q.x))); }
    else if (m == t.y) { float r = 1.0 - smoothstep(0.07, 0.09, abs(abs(q.x) - 0.62)); c = mix(vec3(0.62, 0.62, 0.6), vec3(4.2, 4.0, 3.6), r); }
    else if (m == t.x) {
      bool way = abs(dz) < DW; float w = fract((q.z + 0.4) / 1.45), y = q.y;
      c = vec3(0.5, 0.5, 0.48) * mix(0.75, 1.1, smoothstep(1.0, 2.8, y));
      if (way ? (abs(dz) < DW - 0.08 && y > 1.1 && y < 2.62 && abs(dz) > 0.04) : (y > WB0 && y < WB1 && w > 0.05 && w < 0.95)) c = vec3(0.05, 0.06, 0.075) + 0.05 * smoothstep(1.4, 2.6, y);
      if (!way && y < 1.86) { float s = fract(q.z / 0.5); c = y < 1.36 ? vec3(0.05, 0.07, 0.3) : (s > 0.06 && s < 0.94 ? vec3(0.035, 0.06, 0.34) : c); }
    }
    else c = vec3(0.4, 0.4, 0.39);
    c *= deep;
    vec2 h = normalize(d.xz + 1e-5), e = vec2(0.0, doorCentre(p.z, L)) - p.xz; float k = dot(e, h), off = abs(e.x * h.y - e.y * h.x);
    if (k > 0.0 && k < length((q - p).xz)) c = mix(c, vec3(0.62) + 0.5 * smoothstep(0.012, 0.0, off), 1.0 - smoothstep(0.018, 0.022, off));
    return c * 0.3;
  }`;
export const HOOKS = { door: 'S.emit += interiorLit * inside * uInterior * 0.8;', glass: 'S.emit += glass * cabin * uInterior * (part == 4 ? 3.5 : 1.0);', col: 'S.col = mix(S.col, vec3(0.05), interiorLit);' }; // (metro/material.js)

/** m: the material of the trains, or one made from it → the same with a saloon behind doors and windows */
export function withSaloon(m) {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    old.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vSeen;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeen = transpose(mat3(instanceMatrix)) * (cameraPosition - instanceMatrix[3].xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('float mhash(float n)', 'float mhash(float n);\nfloat mhash(float n)').replace('struct Surf {', `${SALOON}\nstruct Surf {`)
      .replace(HOOKS.col, 'S.col *= 1.0 - interiorLit;').replace(HOOKS.door, 'S.emit += interiorLit * saloon(p, vSeen, L);')
      .replace(HOOKS.glass, 'S.emit += glass * (part == 4 ? cabin * uInterior * 3.5 : saloon(p, vSeen, L) * 0.42);');
  };
  m.customProgramCacheKey = () => `${key}:saloon`;
  return m;
}

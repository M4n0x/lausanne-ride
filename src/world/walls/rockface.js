// Surfaces of old walls without geometry (report 155): squared stone with rough faces in pale mortar, old render that has come off in patches, stained concrete, washed concrete of steps.
// GLSL, used by the stone of src/world/hero-palud (roches.js) and by the piers of the bridges (src/world/roads). Owner: walls.

/** p: metres along and up a face (or across and along a step), pw: metres per pixel there. What is finer than a pixel goes over into its mean. */
export const ROCKFACE = /* glsl */ `
float rfH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rfN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rfH(i), rfH(i + vec2(1, 0)), f.x), mix(rfH(i + vec2(0, 1)), rfH(i + vec2(1, 1)), f.x), f.y);
}
// light on the face of a stone (mean 1). rough 1: broken into facets, below its ridges and at its foot it lies in its own shade; rough 0: flat, only mottled. up: from its foot to its top, h: how far it stands out there
float rfLight(float rough, float up, float h, float crease, float big, float mid, float fine, float grain) {
  float broken = 0.9 + 0.19 * h - 0.34 * crease * (1.0 - smoothstep(0.4, 0.8, up)) - 0.2 * (1.0 - smoothstep(0.0, 0.2, up)) + 0.07 * smoothstep(0.7, 1.0, up);
  float flat_ = 1.005 + 0.22 * (big - 0.5) + 0.24 * (mid - 0.5) + 0.18 * (fine - 0.5) + 0.12 * (grain - 0.5) - 0.1 * (1.0 - smoothstep(0.0, 0.12, up));
  return mix(flat_, broken, rough);
}
// size: height of a course, length of a stone, how far a face stands out, width of a joint; loose: how far the joints wander, in courses. → x: number of the stone 0..1, y: share of mortar, z: height (m), w: light on the rough face (mean 1)
vec4 rockFace(vec2 p, float pw, vec4 size, float loose) {
  float ends = 0.35 + 0.35 * loose / 0.45;
  float v = p.y / size.x, k = floor(v), lo = k + (rfH(vec2(k, 7.3)) - 0.5) * loose, hi = k + 1.0 + (rfH(vec2(k + 1.0, 7.3)) - 0.5) * loose;
  if (v < lo) { k -= 1.0; hi = lo; lo = k + (rfH(vec2(k, 7.3)) - 0.5) * loose; } else if (v > hi) { k += 1.0; lo = hi; hi = k + 1.0 + (rfH(vec2(k + 1.0, 7.3)) - 0.5) * loose; }
  float L = size.y * (0.85 + 0.35 * rfH(vec2(k, 2.1))), u = p.x / L + rfH(vec2(k, 5.7)) * 9.0, i = floor(u), s = k * 3.1 + 0.7, a = i + (rfH(vec2(i, s)) - 0.5) * ends, b = i + 1.0 + (rfH(vec2(i + 1.0, s)) - 0.5) * ends;
  if (u < a) { i -= 1.0; b = a; a = i + (rfH(vec2(i, s)) - 0.5) * ends; } else if (u > b) { i += 1.0; a = b; b = i + 1.0 + (rfH(vec2(i + 1.0, s)) - 0.5) * ends; }
  vec2 d = vec2(min(u - a, b - u) * L, min(v - lo, hi - v) * size.x);
  float id = rfH(vec2(i, k * 1.7 + 0.3)), see = 1.0 - smoothstep(0.02, 0.09, pw);
  vec2 q = p + vec2(id * 31.0, id * 17.0);
  float big = rfN(q * vec2(4.0, 6.0)), mid = rfN(q * vec2(11.0, 15.0)), fine = rfN(q * 34.0);
  float edge = min(d.x, d.y) + (mid - 0.5) * 0.016, w = max(pw * 0.6, 0.004), joint = 1.0 - smoothstep(size.w * 0.5 - w, size.w * 0.5 + w, edge);
  joint = mix(size.w * (1.0 / size.x + 1.0 / size.y) * 0.9, joint, 1.0 - smoothstep(0.05, 0.16, pw));
  // the face: round at its edges, broken into facets
  float round_ = smoothstep(size.w * 0.4, size.w * 0.4 + 0.05, edge), h = round_ * (0.35 + 0.9 * big + 0.42 * (abs(mid - 0.5) * 2.0) + 0.14 * fine * (1.0 - smoothstep(0.004, 0.015, pw)));
  float up = (v - lo) / max(hi - lo, 0.2), crease = 1.0 - smoothstep(0.015, 0.1, abs(rfN(q * vec2(5.0, 8.5) + 50.0) - 0.5));
  float light = rfLight(smoothstep(0.1, 0.4, loose), up, h, crease, big, mid, fine, mix(rfN(q * 90.0), 0.5, smoothstep(0.004, 0.012, pw)));
  return vec4(id, joint, h * size.z * see, mix(1.0, light, see));
}
vec4 rockFace(vec2 p, float pw, vec4 size) { return rockFace(p, pw, size, 0.45); }
// colour of a wall of such stones. base: their mean, differ: how much lighter or darker they are (x) and how many of them brownish or bluish (y), mortar: the joints.
// (photographs of May 2020 in full resolution: nine in ten stones lie within 5 % of the wall's own ratio of red to blue, the light differs by 13 % at the pier and 36 % at the terrace)
vec3 rockColour(vec3 base, vec4 r, vec2 differ, vec3 mortar) {
  float t = r.x, g = fract(t * 7.77), k = fract(t * 23.3);
  vec3 c = base * (1.0 + differ.x * (2.0 * t - 1.0)) * mix(vec3(1.0), g < 0.09 ? mix(vec3(1.06, 1.0, 0.9), vec3(1.17, 0.98, 0.76), k) : g > 0.9 ? vec3(0.95, 1.0, 1.05) : vec3(0.985 + 0.03 * k, 1.0, 1.02 - 0.04 * k), differ.y);
  return mix(c * r.w, mortar, r.y * 0.92);
}
// old render: patches where it came off, streaks from above, a darker foot
vec3 oldRender(vec3 base, vec2 p, float pw) {
  float a = rfN(p * vec2(0.55, 0.42) + 3.0) * 0.55 + rfN(p * vec2(1.7, 1.25) + 9.0) * 0.3 + rfN(p * 5.3) * 0.15, e = max(pw, 0.03);
  float off = smoothstep(0.6 - e, 0.6 + e, a), grey = smoothstep(0.4, 0.75, rfN(p * vec2(0.9, 0.35) + 21.0)), run = smoothstep(0.45, 0.95, rfN(vec2(p.x * 2.6, p.y * 0.22) + 40.0));
  vec3 c = base * mix(vec3(1.0), vec3(0.84, 0.86, 0.87), grey * 0.8) * (1.0 - 0.2 * run) * (0.94 + 0.12 * rfN(p * 9.0));
  vec3 under_ = base * mix(vec3(0.72, 0.68, 0.6), vec3(0.72, 0.6, 0.47), 0.8 * smoothstep(0.6, 0.85, rfN(p * 2.3 + 60.0))) * (0.92 + 0.16 * rfN(p * 13.0));
  return mix(c, under_, off);
}
// concrete of the 1950s: faint clouds, streaks of rain from its top, traces of the boards
vec3 oldConcrete(vec3 base, vec2 p, float pw) {
  float cloud = rfN(p * 0.55 + 5.0) * 0.6 + rfN(p * 1.9) * 0.4, run = rfN(vec2(p.x * 2.6, p.y * 0.2) + 11.0), line = rfN(vec2(p.x * 11.0, p.y * 0.7) + 3.0);
  return base * (0.88 + 0.22 * cloud) * (1.0 - 0.15 * smoothstep(0.5, 0.95, run)) * (1.03 - 0.07 * line * (1.0 - smoothstep(0.02, 0.08, pw))) * (1.0 + 0.1 * (rfN(p * 60.0) - 0.5) * (1.0 - smoothstep(0.004, 0.02, pw)));
}
// washed concrete: grains of gravel of many colours
vec3 washed(vec3 base, vec2 p, float pw) {
  vec2 g = p * 70.0; float a = rfH(floor(g)), b = rfN(p * 38.0), see = 1.0 - smoothstep(0.004, 0.018, pw);
  return base * (0.9 + 0.2 * rfN(p * 1.3 + 7.0)) * mix(1.0, 0.72 + 0.4 * a + 0.16 * b, see);
}
`;

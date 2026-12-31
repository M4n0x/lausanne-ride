// Fronts drawn by the stone material (w19): panels, rows of windows and curtain walls of large modern buildings as single quads, near and far. Owner: hero-palud.
// Pattern codes `pat` above 5.5; `uv` is set by facade.js. Every line is as wide as it is or as a pixel, and gives way to its share of the surface when it is narrower.
//   6 exposed aggregate concrete: uv metres, a joint every 7.38 m; 6.3 roughcast: finer and quieter, no joints      7 metal panels: uv metres, a joint every 1.16 m
//   8 windows with roller blinds: uv.x counts windows, uv.y 0 sill … 1 head      9 curtain wall: uv.x counts panes, uv.y 0 … 1
//   10 dark strip of windows: as 8, without blinds      11 white slabs: uv metres      12 louvres: uv metres      13 beds of a roof garden: uv metres
//   16 windows of the far models: uv.x number of the pane + share of its width, uv.y 2 x kind (glass.js) + share of its height
//   17 rough limestone, blocks of all sizes with thin joints of their own tone: uv metres
//   18 white steel grid with blue mirror glass (Tour Edipresse, far): uv.x counts fields, uv.y storeys, the lower 0.295 of each is the white band
//   19 planted roof (moss, stonecrop, bare soil between): uv metres
//   21 steel skin (Opéra, back): uv.x counts panels, uv.y 10 x sort + row + share of its height; sort 0 panels, 1 strips of the tower, 2 pane with round holes, 3 clear glass, 4 door.
//      The colour is that of what stands opposite, as the polished panels show it: houses, or trees and lawn where it is green (hpBefore)
//   14 dressed ashlar with thin joints: uv metres      14.3 the same stone in one piece (mouldings, smooth walls)      15 banded rustication, deep level grooves: uv metres
export const FACADE_PARS = /* glsl */`
float hpGlass = 0.0;
// steel skin: place, ray thrown back and normal in the world (set before hpFacade); then what it throws back by itself, and how sharply
vec3 hpP = vec3(0.0), hpR = vec3(0.0, 1.0, 0.0), hpN = vec3(1.0, 0.0, 0.0); float hpF0 = -1.0, hpRough = 0.9;
// share of a pixel covered by lines at every whole number of x, half as wide as h
float hpLine(float x, float h) {
  float w = max(fwidth(x), 1e-5), d = abs(fract(x + 0.5) - 0.5);
  return mix(clamp((h - d) / w + 0.5, 0.0, 1.0), min(1.0, 2.0 * h), smoothstep(0.35, 1.0, w));
}
float hpEdge(float y, float e) { float w = max(fwidth(y), 1e-5); return clamp((e - min(y, 1.0 - y)) / w + 0.5, 0.0, 1.0); }
// What stands before a mirror: houses 14 m away with rows of windows, or (green) trees behind a lawn; a = share of the open sky. soft: how much the steel blurs it, m
vec4 hpBefore(vec3 tint, vec3 R, float soft) {
  bool green = tint.g > tint.r; float t = (green ? 11.0 : 14.0) / max(dot(R, hpN), 0.15); vec3 H = hpP + R * t;
  float s = dot(H.xz, vec2(hpN.z, -hpN.x)), foot = green ? 479.6 : 477.3, r = hpH21(vec2(floor(s / 16.0 + 0.5), 4.1));
  float top = green ? 487.0 + 4.5 * hpNoise(vec2(s * 0.16, 2.0)) + 1.6 * hpNoise(vec2(s * 0.9, 5.0)) : foot + 16.5 + 3.5 * r;
  float sky = smoothstep(-soft, soft, H.y - top), low = 1.0 - smoothstep(-soft, soft, H.y - foot); vec3 c;
  if (green) c = tint * mix(1.0, 0.35 + 1.3 * hpNoise(vec2(s, H.y) * 1.9), 1.0 / (1.0 + soft));
  else {
    vec2 g = vec2(s / 2.7, (H.y - foot) / 3.45), f = fract(g), w = clamp(fwidth(g), vec2(0.01), vec2(0.4)) + soft * 0.3, a = abs(f - vec2(0.5, 0.52));
    float win = smoothstep(-w.x, w.x, 0.17 - a.x) * smoothstep(-w.y, w.y, 0.29 - a.y), frame = smoothstep(-w.x, w.x, 0.33 - a.x) * smoothstep(-w.y, w.y, 0.32 - a.y);
    vec3 wall = mix(tint * mix(vec3(0.95, 1.0, 1.0), vec3(1.08, 0.94, 0.88), r), vec3(0.34, 0.31, 0.25), max(step(g.y, 1.0), smoothstep(0.93, 0.97, f.y)) * 0.8);
    c = mix(mix(wall, vec3(0.44, 0.43, 0.4), frame * 0.8), vec3(0.035, 0.042, 0.05), win * 0.92) * vec3(0.72, 0.86, 1.02);
  }
  return vec4(mix(c, green ? vec3(0.1, 0.17, 0.035) : vec3(0.085), low), sky);
}
vec3 hpFacade(vec2 q, float pat, vec3 col) {
  vec2 w = max(fwidth(q), vec2(1e-5));
  float far = smoothstep(0.5, 1.6, max(w.x, w.y * 0.5));
  vec3 c = col;
  if (pat < 6.5) {
    bool rough = pat > 6.15; float z = rough ? 1.8 : 1.0, k = rough ? 0.65 : 1.0;
    float f = 1.0 - smoothstep(0.02, 0.12, max(w.x, w.y) * z);
    float g = mix(0.5, hpNoise(q * 34.0 * z) * 0.6 + hpNoise(q * 71.0 * z) * 0.4, f);
    float s = hpNoise(vec2(q.x * 1.7, q.y * 0.35)), m = hpNoise(q * vec2(0.45, 0.8));
    c *= (1.0 + k * (0.76 * g - 0.38)) * mix(1.0, 1.0 - 0.28 * k, smoothstep(0.5, 0.95, s) * 0.8) * (0.9 + 0.2 * m);
    if (!rough) c *= 1.0 - 0.75 * hpLine(q.x / 7.38, 0.008);
  } else if (pat < 7.5) {
    float cell = hpH21(vec2(floor(q.x / 1.16), 3.0));
    c *= (0.96 + 0.08 * cell) * (1.0 - 0.5 * hpLine(q.x / 1.16, 0.014)) * mix(1.03, 0.9, smoothstep(0.4, 0.95, hpNoise(vec2(q.x * 0.9, q.y * 0.12))));
  } else if (pat < 8.5 || (pat > 9.5 && pat < 10.5)) {
    bool dark = pat > 9.5;
    vec2 id = floor(q); float r = hpH21(id + 0.37), t = fract(q.y), e = dark ? 0.03 : 0.045;
    vec3 gl = mix(vec3(0.022, 0.028, 0.034), vec3(0.075, 0.085, 0.09), hpH21(id + 5.1) * hpH21(id + 9.3));
    float drop = dark ? (r > 0.82 ? 0.35 : 0.0) : (r < 0.24 ? 0.0 : (r < 0.72 ? 1.0 : 0.3 + 0.6 * fract(r * 17.0)));
    float b = clamp((t - (1.0 - drop)) / w.y + 0.5, 0.0, 1.0) * step(0.01, drop);
    vec3 bl = col * (dark ? 0.8 : 1.12) * (0.9 + 0.2 * fract(r * 31.0)) * (1.0 - 0.28 * hpLine(t * 17.0, 0.16));
    c = mix(gl, bl, b); hpGlass = 1.0 - b;
    float fr = max(max(hpLine(q.x, e), hpEdge(t, dark ? 0.04 : 0.05)), dark ? 0.0 : hpLine(q.x - 0.5, 0.018) * (1.0 - b));
    vec3 fc = dark ? vec3(0.06, 0.065, 0.07) : col * 0.86;
    c = mix(c, fc, fr); hpGlass *= 1.0 - fr;
    vec3 mean = dark ? vec3(0.05, 0.056, 0.062) : mix(vec3(0.05, 0.055, 0.06), col, 0.6);
    c = mix(c, mean, far); hpGlass = mix(hpGlass, dark ? 0.8 : 0.4, far);
  } else if (pat < 9.5) {
    vec2 id = floor(q); float r = hpH21(vec2(id.x, 2.7)), t = fract(q.y);
    vec3 gl = col * mix(0.55, 1.15, r); // curtains and rooms behind blue glass
    float open = step(0.72, fract(r * 13.0));
    float ln = max(max(hpLine(q.x, 0.03), hpEdge(t, 0.02)), clamp((0.012 - abs(t - 0.27)) / w.y + 0.5, 0.0, 1.0));
    ln = max(ln, open * step(0.27, t) * max(hpLine(q.x, 0.075), clamp((0.045 - abs(t - 0.31)) / w.y + 0.5, 0.0, 1.0)));
    c = mix(gl, vec3(0.36, 0.41, 0.44), ln); hpGlass = 1.0 - ln;
    c = mix(c, col * 0.9, far); hpGlass = mix(hpGlass, 0.8, far);
  } else if (pat < 11.5) {
    float row = floor(q.y / 0.62), u = q.x / 1.24 + 0.5 * mod(row, 2.0);
    c *= (0.95 + 0.1 * hpH21(vec2(floor(u), row))) * (1.0 - 0.22 * max(hpLine(u, 0.006), hpLine(q.y / 0.62, 0.012)));
    c *= mix(1.02, 0.88, smoothstep(0.45, 0.95, hpNoise(vec2(q.x * 1.1, q.y * 0.1))));
  } else if (pat < 12.5) {
    c *= 1.0 - 0.6 * hpLine(q.y / 0.22, 0.2); c *= 1.0 - 0.35 * hpLine(q.x / 1.5, 0.02);
  } else if (pat > 20.5) { // steel skin
    float sort = floor(q.y / 10.0), row = floor(q.y) - 10.0 * sort, x = fract(q.x), t = fract(q.y); vec2 id = floor(q); bool strip = sort > 0.5 && sort < 1.5;
    float r = hpH21(id + 0.37), r2 = fract(r * 41.0), many = smoothstep(0.35, 1.0, w.x);
    // every other panel is a pale, brushed one; of the rest more are polished near the street than under the sky
    float share = strip ? mix(0.34, 0.05, row / 6.0) : (row < 3.5 ? 0.4 : (row < 4.5 ? 0.14 : 0.03)), pale = mod(id.x + id.y, 2.0) > 0.5 ? 0.78 : 0.18, k = (r - pale) / (1.0 - pale);
    // no two hang quite alike, and polished steel is never flat: what it shows is bent
    vec3 R = normalize(hpR + (vec3(r, r2, fract(r * 97.0)) - 0.5) * 0.04 + vec3(0.016 * sin(t * 5.0 + r * 40.0), 0.024 * (t - 0.5) + 0.006 * sin(x * 6.0 + r * 20.0), 0.016 * cos(t * 4.0 + r2 * 40.0)));
    vec3 brushed = vec3(0.335, 0.362, 0.398) * (0.92 + 0.16 * r2) * (0.95 + 0.1 * abs(t - fract(r * 7.0))), blasted = vec3(0.128, 0.152, 0.188) * (0.88 + 0.24 * r2);
    if (sort > 1.5) {
      vec4 b = hpBefore(col, R, 0.12); bool door = sort > 3.5, holed = sort < 2.5;
      if (door) { c = brushed * 0.85; hpF0 = 0.14; hpRough = 0.45; }
      else {
        c = b.rgb * 0.4 * (1.0 - b.a) + (holed ? vec3(0.012, 0.02, 0.024) : vec3(0.03, 0.028, 0.024) * (0.6 + 0.8 * t)); hpF0 = mix(0.05, holed ? 0.34 : 0.26, b.a); hpRough = 0.06;
        if (holed) { vec2 g = vec2(x * 3.0, t * 7.0), gi = floor(g); float h = hpH21(gi + id * 3.7), a = 0.09 + 0.2 * h * h; vec2 f = fract(g) - 0.5 - (vec2(h, fract(h * 17.0)) - 0.5) * 0.5; float o = step(0.42, fract(h * 9.0)) * (1.0 - smoothstep(a - 0.03, a + 0.03, length(f))) * (1.0 - many); c = mix(c, vec3(0.008, 0.011, 0.014), 0.8 * o); hpF0 *= 1.0 - 0.8 * o; }
      }
      float ln = max(hpLine(q.x, 0.02), hpEdge(t, 0.01)); c = mix(c, door ? vec3(0.05) : vec3(0.03, 0.032, 0.034), ln); hpF0 = mix(hpF0, 0.04, ln);
    } else {
      float kind = k < 0.0 ? 0.0 : (k < share * 1.13 ? 2.0 : 1.0), soft = kind > 1.5 ? 0.1 : (kind > 0.5 ? 2.4 : 4.0); vec4 b = hpBefore(col, R, soft); b.rgb = mix(b.rgb, vec3(dot(b.rgb, vec3(0.3, 0.5, 0.2))) * vec3(0.94, 1.0, 1.08), kind > 1.5 ? 0.0 : 0.65);
      if (kind > 1.5) { c = b.rgb * 0.62 * (1.0 - b.a) + 0.012; hpF0 = mix(0.05, 0.6, b.a); hpRough = 0.05; }
      else if (kind > 0.5) { c = mix(b.rgb * 0.45 + blasted * 0.42, blasted, b.a); hpF0 = mix(0.05, 0.3, b.a); hpRough = 0.36; }
      else { c = mix(b.rgb * 0.22 + brushed * 0.68, brushed, b.a); hpF0 = mix(0.05, 0.17, b.a); hpRough = 0.5; }
      // far away the panels run into one another
      c = mix(c, mix(b.rgb * 0.2 + 0.2, vec3(0.3, 0.3, 0.3), b.a), many); hpF0 = mix(hpF0, mix(0.05, 0.25, b.a), many); hpRough = mix(hpRough, 0.4, many);
      float ln = max(hpLine(q.x, strip ? 0.02 : 0.009), hpLine(q.y, 0.004)); c = mix(c, vec3(0.012), ln * 0.9); hpF0 *= 1.0 - 0.9 * ln;
    }
  } else if (pat > 18.5) {
    float px = max(w.x, w.y), f = 1.0 - smoothstep(0.03, 0.16, px), g = 1.0 - smoothstep(0.2, 1.1, px);
    float big = hpNoise(q * 0.21) * 0.6 + hpNoise(q * 0.63 + 7.0) * 0.4, mid = mix(0.5, hpNoise(q * 2.1 + 3.0) * 0.6 + hpNoise(q * 5.3) * 0.4, g), fine = mix(0.5, hpNoise(q * 13.0) * 0.55 + hpNoise(q * 31.0) * 0.45, f);
    c = mix(col, col * vec3(0.74, 1.12, 0.62), smoothstep(0.42, 0.72, big * 0.7 + mid * 0.3)); // greener where it is moist
    c = mix(c, col * vec3(1.28, 1.14, 1.02), 0.6 * smoothstep(0.56, 0.8, hpNoise(q * 0.47 + 19.0) * 0.6 + mid * 0.4)); // dry and bare
    c *= (0.6 + 0.8 * fine) * (0.8 + 0.4 * mid);
  } else if (pat > 17.5) {
    float t = fract(q.y), b = mix(clamp((0.295 - t) / w.y + 0.5, 0.0, 1.0) + clamp((t - 1.0) / w.y + 0.5, 0.0, 1.0), 0.295, smoothstep(0.3, 0.9, w.y));
    float ln = max(b, mix(hpLine(q.x, 0.05), 0.1, smoothstep(0.3, 0.9, w.x))), r = hpH21(floor(q) + 0.21), near = 1.0 - smoothstep(0.25, 0.8, max(w.x, w.y));
    c = mix(vec3(0.028, 0.07, 0.155) * (1.0 + near * (0.5 * r - 0.25)), col, ln); hpGlass = 1.0 - ln;
  } else if (pat > 16.5) {
    vec2 p = q + (vec2(hpNoise(q * 2.7), hpNoise(q * 2.7 + 31.0)) - 0.5) * 0.07; float px = max(w.x, w.y), f = 1.0 - smoothstep(0.03, 0.14, px);
    float row = floor(p.y / 0.58), u = p.x / 1.2 + hpH21(vec2(row, 7.7)), id = floor(u), x = fract(u) * 1.2, y = fract(p.y / 0.58) * 0.58, s = 0.42 + 0.36 * hpH21(vec2(id, row));
    float side = step(s, x), x0 = side * s, x1 = mix(s, 1.2, side), k = hpH21(vec2(id * 2.0 + side, row + 0.5)), h = 0.2 + 0.18 * fract(k * 9.0), up = step(0.45, k) * step(h, y), y0 = up * h, y1 = k < 0.45 ? 0.58 : mix(h, 0.58, up);
    float d = min(min(x - x0, x1 - x), min(y - y0, y1 - y)), b = hpH21(vec2(id * 2.0 + side + 0.3, row * 2.0 + up)), g = hpNoise(q * 8.0) * 0.55 + hpNoise(q * 23.0) * 0.45;
    c *= mix(0.97, 0.8 + 0.34 * b, mix(0.35, 1.0, f)) * mix(vec3(0.96, 1.0, 1.05), vec3(1.07, 1.0, 0.88), hpH21(vec2(b * 91.0, 3.0)));
    c *= 1.0 + f * (0.42 * (g - 0.5) + 0.16 * (smoothstep(0.0, 0.07, y - y0) - smoothstep(0.07, 0.0, y1 - y) * -0.6 - 1.0));
    c *= 1.0 - 0.3 * f * (1.0 - smoothstep(0.007, 0.012 + px, d));
  } else if (pat > 15.5) {
    float r = hpH21(vec2(floor(q.x), 1.3)), x = abs(fract(q.x) - 0.5) * 2.0, t = fract(q.y), kind = floor(q.y * 0.5);
    vec3 room = mix(vec3(0.035, 0.037, 0.04), vec3(0.075, 0.07, 0.062), fract(r * 7.0)), cloth = vec3(0.24, 0.225, 0.195);
    if (kind > 1.5) room = cloth; else if (kind > 0.5) room = mix(room, cloth, r < 0.18 ? step(0.5, t) : (r < 0.72 ? 0.55 : 0.0) + (r > 0.4 ? 0.45 * step(0.62, x) : 0.0));
    c = room * mix(1.0, 0.5, smoothstep(0.86, 1.0, t)) + mix(vec3(0.005), vec3(0.028, 0.038, 0.055), t) + col * 0.35; hpGlass = 1.0;
    float pale = smoothstep(0.08, 0.16, dot(col, vec3(0.333))); c = mix(c, col, pale); hpGlass = 1.0 - pale;
  } else if (pat > 13.5) {
    bool band = pat > 14.5, one = pat > 14.1 && !band; float h = band ? 0.5 : 0.36, row = floor(q.y / h), u = q.x / (band ? 1.5 : 0.95) + 0.5 * mod(row, 2.0) + 0.12 * hpH21(vec2(row, 5.3)), t = fract(q.y / h);
    float f = 1.0 - smoothstep(0.02, 0.1, max(w.x, w.y)), k = hpH21(vec2(floor(u), row));
    if (!one) c *= (0.93 + 0.14 * k) * mix(vec3(1.0), vec3(1.03, 0.985, 0.92), hpH21(vec2(floor(u) + 9.0, row)));
    c *= 1.0 + 0.1 * (hpNoise(q * 26.0) - 0.5) * f;
    c *= band ? (0.95 + 0.09 * t) * (1.0 - 0.62 * hpLine(q.y / h, 0.055)) * (1.0 - 0.3 * hpLine(u, 0.006)) : one ? 1.0 : 1.0 - 0.52 * max(hpLine(q.y / h, 0.028), 0.62 * hpLine(u, 0.008));
    c *= mix(1.02, 0.88, smoothstep(0.45, 0.95, hpNoise(vec2(q.x * 1.1, q.y * 0.12))));
  } else {
    float l = hpLine(q.x / 1.35, 0.27), n = hpNoise(q * 1.7) * 0.6 + hpNoise(q * 6.0) * 0.4;
    c = mix(col * (0.85 + 0.3 * n), mix(vec3(0.05, 0.1, 0.022), vec3(0.13, 0.19, 0.06), hpH21(vec2(floor(q.x / 1.35 + 0.5), floor(q.y / 9.0)))) * (0.55 + 0.9 * n), l);
  }
  return c;
}
`;

// Fronts drawn by the stone material (w19): panels, rows of windows and curtain walls of large modern buildings as single quads, near and far. Owner: hero-palud.
// Pattern codes `pat` above 5.5; `uv` is set by facade.js. Every line is as wide as it is or as a pixel, and gives way to its share of the surface when it is narrower.
//   6 exposed aggregate concrete: uv metres, a joint every 7.38 m      7 metal panels: uv metres, a joint every 1.16 m
//   8 windows with roller blinds: uv.x counts windows, uv.y 0 sill … 1 head      9 curtain wall: uv.x counts panes, uv.y 0 … 1
//   10 dark strip of windows: as 8, without blinds      11 white slabs: uv metres      12 louvres: uv metres      13 beds of a roof garden: uv metres
//   14 dressed ashlar with thin joints: uv metres      15 banded rustication, deep level grooves: uv metres
export const FACADE_PARS = /* glsl */`
float hpGlass = 0.0;
// share of a pixel covered by lines at every whole number of x, half as wide as h
float hpLine(float x, float h) {
  float w = max(fwidth(x), 1e-5), d = abs(fract(x + 0.5) - 0.5);
  return mix(clamp((h - d) / w + 0.5, 0.0, 1.0), min(1.0, 2.0 * h), smoothstep(0.35, 1.0, w));
}
float hpEdge(float y, float e) { float w = max(fwidth(y), 1e-5); return clamp((e - min(y, 1.0 - y)) / w + 0.5, 0.0, 1.0); }
vec3 hpFacade(vec2 q, float pat, vec3 col) {
  vec2 w = max(fwidth(q), vec2(1e-5));
  float far = smoothstep(0.5, 1.6, max(w.x, w.y * 0.5));
  vec3 c = col;
  if (pat < 6.5) {
    float f = 1.0 - smoothstep(0.02, 0.12, max(w.x, w.y));
    float g = mix(0.5, hpNoise(q * 34.0) * 0.6 + hpNoise(q * 71.0) * 0.4, f);
    float s = hpNoise(vec2(q.x * 1.7, q.y * 0.35)), m = hpNoise(q * vec2(0.45, 0.8));
    c *= (0.62 + 0.76 * g) * mix(1.0, 0.72, smoothstep(0.5, 0.95, s) * 0.8) * (0.9 + 0.2 * m);
    c *= 1.0 - 0.75 * hpLine(q.x / 7.38, 0.008);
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
  } else if (pat > 13.5) {
    bool band = pat > 14.5; float h = band ? 0.5 : 0.36, row = floor(q.y / h), u = q.x / (band ? 1.5 : 0.95) + 0.5 * mod(row, 2.0) + 0.12 * hpH21(vec2(row, 5.3)), t = fract(q.y / h);
    float f = 1.0 - smoothstep(0.02, 0.1, max(w.x, w.y)), k = hpH21(vec2(floor(u), row));
    c *= (0.93 + 0.14 * k) * mix(vec3(1.0), vec3(1.03, 0.985, 0.92), hpH21(vec2(floor(u) + 9.0, row)));
    c *= 1.0 + 0.1 * (hpNoise(q * 26.0) - 0.5) * f;
    c *= band ? (0.95 + 0.09 * t) * (1.0 - 0.62 * hpLine(q.y / h, 0.055)) * (1.0 - 0.3 * hpLine(u, 0.006)) : 1.0 - 0.52 * max(hpLine(q.y / h, 0.028), 0.62 * hpLine(u, 0.008));
    c *= mix(1.02, 0.88, smoothstep(0.45, 0.95, hpNoise(vec2(q.x * 1.1, q.y * 0.12))));
  } else {
    float l = hpLine(q.x / 1.35, 0.27), n = hpNoise(q * 1.7) * 0.6 + hpNoise(q * 6.0) * 0.4;
    c = mix(col * (0.85 + 0.3 * n), mix(vec3(0.05, 0.1, 0.022), vec3(0.13, 0.19, 0.06), hpH21(vec2(floor(q.x / 1.35 + 0.5), floor(q.y / 9.0)))) * (0.55 + 0.9 * n), l);
  }
  return c;
}
`;

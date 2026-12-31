// Railings and fences one looks through, on one sheet per straight piece instead of a box per bar. No imports. Owner: core.

/** (w30) A fence of upright bars drawn on one sheet (terrace.js, turntable.js of src/world/hero-gare; arcades.js of src/world/hero-palud): where the attribute
 *  `code` is over 1 the material shows no picture but one bar in the middle of every unit of uv.x, `code` - 1 of the unit broad,
 *  uv.y of it deep, in the colour of the corners. Bars of a thin box each are finer than a pixel from twenty metres on and then make waves across the fence; here every pixel knows
 *  how much of it they cover. Who looks along the fence sees their sides, and the gaps close. */
/*  ornament (w35): the text of a function `float ironwork(vec2 p, float kind, float px)` (src/world/walls/ironwork.js): share of iron in a pixel px metres wide. Where `code` is over 2.5 the sheet shows that pattern, `code` = kind, uv in metres. */
export function barsShader(m, { code = 'jt', key = 'hero-gare-sign-v2', ornament = null } = {}) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float ${code};\nattribute vec3 color;\nvarying float vJt;\nvarying vec2 vSt;\nvarying vec3 vBar;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n  vJt = ${code}; vSt = uv; vBar = color;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vJt;\nvarying vec2 vSt;\nvarying vec3 vBar;${ornament ? `\n${ornament}` : ''}`)
      .replace('#include <alphatest_fragment>', `
  vec3 gbN = normalize(vNormal), gbV = normalize(vViewPosition), gbT = normalize(cross((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, gbN) + vec3(1e-6));
  float gbAl = dot(vViewPosition, gbT), gbPx = max(length(vec2(dFdx(vSt.x), dFdy(vSt.x))), 1e-5), gbFront = 1.0;
  if (dFdx(gbAl) * dFdx(vSt.x) + dFdy(gbAl) * dFdy(vSt.x) > 0.0) gbT = -gbT;                    // (along the fence, the way uv.x grows; vViewPosition points back to the eye)
  if (dot(gbV, gbN) < 0.0) gbN = -gbN;
  float a = 1.0;
  ${ornament ? `if (vJt > 2.5) {
    float ioPx = 0.5 * (gbPx + max(length(vec2(dFdx(vSt.y), dFdy(vSt.y))), 1e-5)), ioC = ironwork(vSt, vJt, ioPx);
    a = ioPx < 0.005 ? 0.25 * floor(4.0 * ioC + 0.5) : 0.5 * floor(2.0 * ioC + 0.01 + 0.98 * fract(dot(gl_FragCoord.xy, vec2(0.7548777, 0.5698403))));
  } else ` : ''}if (vJt > 1.0) {
    float share = vJt - 1.0, slip = vSt.y * dot(gbV, gbT) / max(dot(gbV, gbN), 0.02), hw = 0.5 * (share + abs(slip)), d = fract(vSt.x) - 0.5;      // (slip: how far a look moves along the fence on its way through a bar)
    float cov = max(min(hw, d + 0.5 * gbPx) - max(-hw, d - 0.5 * gbPx), 0.0) / gbPx;
    cov = mix(cov, min(2.0 * hw, 1.0), smoothstep(0.3, 0.8, gbPx));
    gbFront = mix(step(abs(d + 0.5 * slip), 0.5 * share), min(share / (2.0 * hw), 1.0), smoothstep(0.02, 0.1, gbPx));
    // a bar three pixels wide or more: its edges in quarters of a pixel, as MSAA has them; a finer one: halves and whole pixels, the same share of them in every column
    a = gbPx < 0.7 * hw ? 0.25 * floor(4.0 * cov + 0.5) : 0.5 * floor(2.0 * cov + 0.01 + 0.98 * fract(dot(gl_FragCoord.xy, vec2(0.7548777, 0.5698403))));
  }
  if (vJt > 1.0) {
    if (a < 0.1) discard;                                                                         // (once: src/render/temporal.js puts its own line in place of the first it finds)
    diffuseColor = vec4(vBar, a);
  } else {
#include <alphatest_fragment>
  }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (vJt > 1.0) normal = normalize(mix(gbT * sign(dot(gbV, gbT)), gbN, clamp(gbFront, 0.05, 1.0)));');
  };
  m.customProgramCacheKey = () => key;
}

// Shallow water of basins and fountains, and their jets (w19). Used by the shore layer (Place de la Navigation, fountains with an
// outline) and by the props layer (round fountains, troughs).
//
// poolMaterial(ctx): one opaque surface at the water level. What a pixel shows is worked out from the ripples:
//   floor       `depth` below the surface, seen along the ray that the water bends, shaken by the ripples; darkened and tinted by
//               the way the light takes through the water; the sun lights it as a level floor, broken into the moving net the ripples throw (caustics)
//   reflection  three's own lighting with the ripples' normal: sky, sun glints; what is finer than a pixel comes back as roughness
// jetMesh(ctx, jets): frothy water columns that turn to the viewer, each with a ring of foam where it falls back. One draw call.
// The ripples are the lake's (ripples.js), published by the water layer as ctx.rippleTexture; without it the water lies still.

/** Layers of the ripple tile on a basin: size (m), rms slope per axis, direction (rad), speed (m/s). */
export const POOL_LAYERS = [
  { tile: 5.3, slope: 0.034, turn: 0.64, speed: 0.55 },
  { tile: 2.3, slope: 0.046, turn: 2.15, speed: 0.42 },
  { tile: 0.94, slope: 0.036, turn: -1.47, speed: 0.30 },
];
export const REFRACTION = 1.333;
const f = (v) => { const t = String(v); return /[.e]/.test(t) ? t : `${t}.0`; };
const time = { value: 0 }, still = { value: null };

/** Where the ray that meets the water at a height angle ends on the floor: shift per metre of depth, away from the viewer. */
export function bend(sinHeight) {
  const c = Math.sqrt(Math.max(0, 1 - sinHeight * sinHeight)) / REFRACTION;
  return c / Math.sqrt(1 - c * c);
}

/** How far the ripples gather the sun on a floor `depth` under them: all they can from 20 cm on, hardly in a film of water on a slab (w28). */
export const netOf = (depth) => 0.42 * Math.min(1, depth / 0.2);

const PARS = /* glsl */ `
varying vec3 vPool;
uniform float uPoolTime, uPoolRepeat, uPoolNet;
#ifdef POOL_DEEP
varying float vPoolDepth;
#define uPoolDepth vPoolDepth
#else
uniform float uPoolDepth;
#endif
uniform sampler2D uPoolRipples;
uniform vec3 uPoolClear, uPoolBody, uPoolMean;
float poolVar, poolPx; vec2 poolS; vec3 poolV;
// slope of the water at p; var = variance per axis of what is finer than the pixel
vec2 poolSlope(vec2 p, inout float var) {
  vec2 s = vec2(0.0);
  ${POOL_LAYERS.map((L, i) => `{ const vec2 d = vec2(${f(+Math.cos(L.turn).toFixed(5))}, ${f(+Math.sin(L.turn).toFixed(5))});
    vec3 m = texture2D(uPoolRipples, vec2(dot(p, d) - ${f(L.speed)} * uPoolTime, dot(p, vec2(-d.y, d.x))) * ${f(+(1 / L.tile).toFixed(6))} + ${f(+(0.31 * i).toFixed(2))}).xyz;
    s += (d * m.x + vec2(-d.y, d.x) * m.y) * ${f(L.slope)}; var += max(m.z - dot(m.xy, m.xy), 0.0) * ${f(+(0.5 * L.slope ** 2).toExponential(4))}; }`).join('\n  ')}
  return s;
}
`;

const MAP = /* glsl */ `
  poolV = normalize(cameraPosition - vPool);
  poolPx = max(length(dFdx(vPool.xz)), length(dFdy(vPool.xz)));
  poolVar = 2e-5;
  poolS = poolSlope(vPool.xz, poolVar);
  float poolSin = length(poolV.xz) / ${f(REFRACTION)}, poolCos = sqrt(1.0 - poolSin * poolSin);
  vec2 poolF = vPool.xz - poolV.xz / ${f(REFRACTION)} / poolCos * uPoolDepth + poolS * uPoolDepth * 0.55;
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, poolF * uPoolRepeat);
  diffuseColor.rgb *= mix(sampledDiffuseColor.rgb, uPoolMean, 0.45);         // (algae and silt even the stones out)
#endif
`;

const COLOUR = /* glsl */ `
  // light goes down through the water and comes up along the bent ray
  vec3 poolT = exp(-uPoolClear * uPoolDepth * (1.15 + 1.0 / poolCos));
  diffuseColor.rgb = diffuseColor.rgb * poolT + uPoolBody * (1.0 - poolT);
`;

const LIGHT = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
  {   // three lit the floor on the normal of the ripple over it: with a low sun every ripple looked like a pebble
    float nl = saturate(dot(normal, directionalLights[0].direction)), up = saturate(dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, directionalLights[0].direction));
    reflectedLight.directDiffuse *= clamp(up / max(nl, 0.02), 0.0, 12.0);   // the floor itself is level
  }
#endif
  // the net of light on the floor: bright where the ripples above bend the sun together
  float poolNear = 1.0 - smoothstep(0.012, 0.05, poolPx);
  if (poolNear > 0.0) {
    float e = 0.045, v0 = 0.0; vec2 q = poolF * 0.97;
    float div = (poolSlope(q + vec2(e, 0.0), v0).x - poolSlope(q - vec2(e, 0.0), v0).x + poolSlope(q + vec2(0.0, e), v0).y - poolSlope(q - vec2(0.0, e), v0).y) / (2.0 * e);
    float net = 1.0 / max(0.32, 1.0 + div * uPoolNet);
    reflectedLight.directDiffuse *= mix(1.0, clamp(net, 0.55, 2.4), 0.75 * poolNear);
  }
`;

/** Dark lines of the lanes on the floor of a basin, with a bar at both ends and one across; seen through the water like the floor. */
const laneFloor = (L) => /* glsl */ `
  {
    vec2 r = poolF - vec2(${f(L.o[0])}, ${f(L.o[1])}), q = vec2(dot(r, vec2(${f(+L.t[0].toFixed(6))}, ${f(+L.t[1].toFixed(6))})), dot(r, vec2(${f(+L.n[0].toFixed(6))}, ${f(+L.n[1].toFixed(6))})));
    if (q.x > ${f(L.basin[0])} && q.x < ${f(L.basin[1])} && q.y > ${f(L.basin[2])} && q.y < ${f(L.basin[3])}) {
      float e = max(poolPx, 0.02), c = abs(mod(q.y - ${f(L.at[0])} + ${f(+((L.at[1] - L.at[0]) / 2).toFixed(4))}, ${f(+(L.at[1] - L.at[0]).toFixed(4))}) - ${f(+((L.at[1] - L.at[0]) / 2).toFixed(4))});
      float along = smoothstep(${f(L.w)} + e, ${f(L.w)} - e, c) * step(${f(L.u[0])}, q.x) * step(q.x, ${f(L.u[1])});
      float ends = smoothstep(${f(L.w)} + e, ${f(L.w)} - e, min(abs(q.x - ${f(L.u[0])}), abs(q.x - ${f(L.u[1])}))) * step(c, 0.5);
      float across = smoothstep(${f(L.w)} + e, ${f(L.w)} - e, abs(q.x - ${f(L.cross)}));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.03, 0.06), max(max(along, ends), across) * min(1.0, ${f(L.w)} / e));
    }
  }
`;
/** Ropes with floats on the water between the lanes: white, red towards both ends. */
const laneRopes = (L) => /* glsl */ `
  {
    vec2 r = vPool.xz - vec2(${f(L.o[0])}, ${f(L.o[1])}), q = vec2(dot(r, vec2(${f(+L.t[0].toFixed(6))}, ${f(+L.t[1].toFixed(6))})), dot(r, vec2(${f(+L.n[0].toFixed(6))}, ${f(+L.n[1].toFixed(6))})));
    if (q.x > ${f(L.basin[0])} && q.x < ${f(L.basin[1])} && q.y > ${f(L.basin[2])} && q.y < ${f(L.basin[3])}) {
      float e = max(poolPx, 0.01), c = min(min(abs(q.y - ${f(L.ropes[0])}), abs(q.y - ${f(L.ropes[1])})), abs(q.y - ${f(L.ropes[2])}));
      float a = smoothstep(0.06 + e, 0.06 - e, c) * min(1.0, 0.06 / e) * mix(step(0.35, fract(q.x * 1.6)), 0.65, smoothstep(0.05, 0.3, poolPx));
      vec3 k = q.x < ${f(L.basin[0] + 5)} || q.x > ${f(L.basin[1] - 5)} ? vec3(0.55, 0.05, 0.05) : vec3(0.75);
      diffuseColor.rgb = mix(diffuseColor.rgb, k, a);
    }
  }
`;

/**
 * depth: water over the floor (m); clear: absorption per metre and channel; body: colour of the water itself (linear).
 * deep (w24): the depth comes with each vertex (attribute aDepth). lanes: dark lines on the floor and ropes on the water of one basin, in its frame { o, t, n }.
 * The vertex colour is the floor's albedo; put the floor's texture into `map`, one repeat every `tile` metres; mean: its mean colour (linear).
 */
export function poolMaterial(ctx, { name = 'pool', depth = 0.3, tile = 1.2, clear = [0.9, 0.28, 0.42], body = [0.02, 0.05, 0.05], mean = [0.302, 0.276, 0.231], deep = false, lanes = null } = {}) {
  const { THREE } = ctx, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 });
  m.name = name;
  if (deep) m.defines.POOL_DEEP = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPoolTime: time, uPoolDepth: { value: depth }, uPoolNet: { value: netOf(depth) }, uPoolRepeat: { value: 1 / tile }, uPoolClear: { value: new THREE.Vector3(...clear) }, uPoolBody: { value: new THREE.Vector3(...body) }, uPoolMean: { value: new THREE.Vector3(...mean) },
      uPoolRipples: { value: ctx.rippleTexture ?? (still.value ??= flat(THREE)) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPool;${deep ? '\nattribute float aDepth; varying float vPoolDepth;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0);
#ifdef USE_BATCHING
    q = batchingMatrix * q;
#endif
    vPool = (modelMatrix * q).xyz;${deep ? ' vPoolDepth = aDepth;' : ''} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${lanes ? laneFloor(lanes) : ''}${COLOUR}${lanes ? laneRopes(lanes) : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(sqrt(1.4142 * sqrt(poolVar)), 0.05, 0.24);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(-poolS.x, 1.0, -poolS.y, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.021);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
  };
  m.customProgramCacheKey = () => `pool-v4${deep ? '-deep' : ''}${lanes ? '-lanes' : ''}`;
  return m;
}

function flat(THREE) {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/** Call once per frame with ctx.time from every layer that draws water (they share the clock). */
export function poolTick(t) { time.value = t % 3600; }

// ------------------------------------------------------------------ jets
/** jets: [{ x, y, z, h, w?, ring?, low?, wave? }] (y = foot, h = height of the column, w = its width, ring = water level where the foot is higher; low: it falls to that height and rises
 *  again, wave: when, rad) → arrays. */
export function jetArrays(jets) {
  const pos = [], corner = [], data = [], wave = [], idx = [];
  jets.forEach((j, i) => {
    const w = j.w ?? 0.16 + 0.1 * j.h, seed = (i * 0.61803) % 1, r = 0.34 + 0.24 * j.h + w * 0.5;
    for (const [kind, size] of [[1, r], [0, w]]) {        // the ring first: the column stands in front of it
      const o = pos.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(j.x, kind ? j.ring ?? j.y : j.y, j.z); corner.push(u, kind ? v * 2 - 1 : v); data.push(j.h, size, seed, kind); wave.push(j.low ?? j.h, j.wave ?? 0); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  });
  return { pos, corner, data, wave, idx };
}

const JET_PARS = /* glsl */ `
varying vec4 vJet; varying vec2 vCorner;
uniform float uPoolTime;
float jH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float jN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(jH(i), jH(i + vec2(1, 0)), f.x), mix(jH(i + vec2(0, 1)), jH(i + vec2(1, 1)), f.x), f.y); }
`;
const JET_VERTEX = /* glsl */ `
  float jetH = mix(aWave.x, aJet.x, 0.5 + 0.5 * sin(uPoolTime * 1.3 - aWave.y));
  vJet = vec4(jetH, aJet.yzw); vCorner = aCorner;
  {
    vec3 to = cameraPosition - position;
    vec2 side = normalize(vec2(-to.z, to.x) + 1e-5);
    if (aJet.w > 0.5) transformed += vec3(aCorner.x * aJet.y, 0.012, aCorner.y * aJet.y);
    else transformed += vec3(side.x, 0.0, side.y) * aCorner.x * aJet.y * 1.5 + vec3(0.0, aCorner.y * jetH * 1.2, 0.0);
  }
`;
const JET_ALPHA = /* glsl */ `
  float jA;
  {
    float h = vJet.x, w = vJet.y, seed = vJet.z * 91.7, t = uPoolTime;
    if (vJet.w > 0.5) {                       // foam where the water falls back, rings running out from it
      vec2 p = vCorner * w; float r = length(p), px = length(fwidth(p));
      if (r > w) discard;
      float n = mix(jN(p * 13.0 + vec2(seed, t * 1.9)) * 0.6 + jN(p * 29.0 - vec2(t * 2.7, seed)) * 0.4, 0.5, smoothstep(0.02, 0.09, px));
      float core = smoothstep(0.30 + 0.16 * h, 0.05, r + (n - 0.5) * 0.22);
      float ring = pow(0.5 + 0.5 * cos(6.2832 * (r * 5.5 - t * 1.7 + seed)), 3.0) * (1.0 - smoothstep(0.02, 0.07, px));
      jA = clamp(core * (0.35 + 0.65 * n) + 0.20 * ring * smoothstep(w, w * 0.35, r), 0.0, 0.85);
    } else {
      float y = vCorner.y * h * 1.2, x = vCorner.x * w * 1.5, px = fwidth(y) + fwidth(x);
      float soft = 1.0 - smoothstep(0.02, 0.10, px);                     // far away the froth is one soft shape
      float top = h * (0.93 + 0.13 * jN(vec2(t * 2.6, seed)));          // the head bobs
      float up = jN(vec2(x * 24.0 + seed, y * 7.0 - t * 17.0)), dn = jN(vec2(x * 30.0 - seed, y * 9.0 + t * 11.0)), dr = jN(vec2(x * 62.0 + seed, y * 31.0 + t * 34.0));
      float k = clamp(y / top, 0.0, 1.0);
      float big = smoothstep(1.4, 2.2, h);                               // a tall one is a thick white plume that tapers
      float sway = (jN(vec2(y * 2.2 - t * 3.0, seed + 7.0)) - 0.5) * 0.10 * h * k * (1.0 - 0.75 * big);
      float rise = w * mix(0.20 + 0.16 * k, 0.52 - 0.24 * k, big);       // what goes up: narrow, opaque
      float fall = w * (0.95 - 0.55 * k) * smoothstep(1.02, 0.80, k);    // what comes down around it: wide at the foot, ragged
      float ax = abs(x - sway);
      float a = smoothstep(rise, rise * 0.35, ax) * mix(0.75, 0.55 + 0.5 * up, soft) * smoothstep(top, top * 0.9, y + (up - 0.5) * 0.16 * h * soft);
      float b = smoothstep(fall, fall * 0.25, ax) * mix(0.32, smoothstep(0.38, 0.72, dn * 0.55 + dr * 0.45), soft);
      jA = clamp(max(a, b * 0.8), 0.0, 0.94);
    }
    if (jA < 0.01) discard;
  }
  diffuseColor.a *= jA;
`;

export function jetMesh(ctx, jets) {
  const { THREE } = ctx, a = jetArrays(jets), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(a.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(a.corner, 2));
  g.setAttribute('aJet', new THREE.Float32BufferAttribute(a.data, 4));
  g.setAttribute('aWave', new THREE.Float32BufferAttribute(a.wave, 2));
  g.setIndex(a.idx);
  g.computeBoundingSphere();
  g.boundingSphere.radius += 4;
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.80, 0.86, 0.88), roughness: 0.9, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.name = 'pool:jets';
  m.onBeforeCompile = (s) => {
    s.uniforms.uPoolTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aJet; attribute vec2 aCorner, aWave; uniform float uPoolTime; varying vec4 vJet; varying vec2 vCorner;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${JET_VERTEX}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${JET_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${JET_ALPHA}`)
      // drops face every way: light from the sky and from the side of the sun alike
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(0.0, 0.0, 0.35));');
  };
  m.customProgramCacheKey = () => 'pool-jets-v3';
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'pool:jets';
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1;
  mesh.receiveShadow = false;
  return mesh;
}

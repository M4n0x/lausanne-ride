import { tellMoving } from '../../render/moves.js';
// Materials (browser only). Owner: metro agent.
//
// Vehicles: MeshStandardMaterial + a per-pixel livery drawn from the object-space position (vehicles.js frame:
// x lateral, y up from rail top, z along the car, cab at −z). Liveries from the reference photos
// (reports/metro/ref/): m2 Be 8/8 brushed silver, black window band, ultramarine cap on the cab and a blue
// apron; m1 Bem 4/6 white with blue doors and a blue front apron; tram 5 Tramlink ultramarine cab ends,
// light-grey body, blue doors and a green pixel fade behind the cab. Windows are dark glossy glass lit
// from inside (warm LED strips); doors slide open at stops (per-instance door state); head and tail lamps
// follow the direction of travel. Per instance: iInfo = (length scale, door 0..1, flags, seed) with flags
// 1 = flat-ended module (tram middle), 2 = cab leads (headlights), 4 = cab trails (tail lights);
// iClip = visible z range in the car frame (the part inside a tunnel portal is discarded).

const LIVERY = {
  m2: /* glsl */`
    const float HW = 1.225;
    const float WB0 = 1.52; const float WB1 = 2.62;    // side window band
    const float DY0 = 0.92; const float DY1 = 2.84;    // door
    const float DW = 0.65;                              // half width of a double door
    float doorCentre(float z, float L) { float c = z < -2.3 ? -4.55 : (z < 2.3 ? 0.05 : 4.65); return c; }
    const vec3 BASE = vec3(0.70, 0.69, 0.65);
    const vec3 BLUE = vec3(0.03, 0.05, 0.36);
  `,
  m1: /* glsl */`
    const float HW = 1.325;
    const float WB0 = 1.62; const float WB1 = 2.72;
    const float DY0 = 0.98; const float DY1 = 2.92;
    const float DW = 0.66;
    float doorCentre(float z, float L) { return z < 0.6 ? -3.3 : 4.5; }
    const vec3 BASE = vec3(0.80, 0.81, 0.80);
    const vec3 BLUE = vec3(0.03, 0.06, 0.32);
  `,
  tram: /* glsl */`
    const float HW = 1.325;
    const float WB0 = 1.02; const float WB1 = 2.46;
    const float DY0 = 0.30; const float DY1 = 2.42;
    const float DW = 0.65;
    float doorCentre(float z, float L) { return L > 7.3 ? 1.3 : (L > 6.0 ? 0.0 : 0.0); }
    const vec3 BASE = vec3(0.74, 0.75, 0.76);
    const vec3 BLUE = vec3(0.032, 0.045, 0.40);
  `,
};

export function createVehicleMaterial(THREE, type, { interior }) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.0 });
  mat.name = `metro:${type}`;
  const T = type === 'm2' ? 0 : type === 'm1' ? 1 : 2;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uInterior = interior;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute float aZFlat; attribute vec3 aNormalFlat; attribute float aPart;
        attribute vec4 iInfo; attribute vec2 iClip;
        varying vec3 vObj; varying float vPart; varying vec4 vInfo; varying vec2 vClip;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
        float isMid = mod(iInfo.z, 2.0);
        if (isMid > 0.5) objectNormal = aNormalFlat;`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        if (isMid > 0.5) transformed.z = aZFlat;
        vObj = vec3(transformed.xy, transformed.z * iInfo.x);
        vPart = aPart; vInfo = iInfo; vClip = iClip;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        #define VTYPE ${T}
        uniform float uInterior;
        varying vec3 vObj; varying float vPart; varying vec4 vInfo; varying vec2 vClip;
        ${LIVERY[type]}
        float mhash(float n) { return fract(sin(n) * 43758.5453); }
        float box2(vec2 p, vec2 a, vec2 b, float e) {
          vec2 s = smoothstep(a - e, a + e, p) * (1.0 - smoothstep(b - e, b + e, p));
          return s.x * s.y;
        }
        struct Surf { vec3 col; float rough; float metal; vec3 emit; };
      `)
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
        if (vObj.z < vClip.x || vObj.z > vClip.y) discard;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        Surf S;
        {
          float L = 7.6 * vInfo.x;
          ${type === 'm2' ? 'L = 15.34;' : type === 'm1' ? 'L = 15.45;' : ''}
          float flags = vInfo.z;
          float isMid = mod(flags, 2.0);
          float head = step(0.5, mod(floor(flags / 2.0), 2.0));
          float tail = step(0.5, mod(floor(flags / 4.0), 2.0));
          float door = vInfo.y;
          float seed = vInfo.w;
          vec3 p = vObj;
          float zc = p.z + L * 0.5;                 // distance from the cab end
          float ax = abs(p.x);
          float fw = fwidth(p.z) + fwidth(p.y) + 0.002;
          S.col = BASE; S.rough = 0.42; S.metal = 0.0; S.emit = vec3(0.0);
          int part = int(vPart + 0.5);
          float glass = 0.0; float interiorLit = 0.0;
          if (part == 1) { S.col = vec3(0.05, 0.048, 0.045); S.rough = 0.8; S.metal = 0.1; }
          else if (part == 5) { S.col = vec3(0.04, 0.04, 0.04); S.rough = 0.6; S.metal = 0.2; }
          else if (part == 2) { S.col = vec3(0.22, 0.23, 0.24); S.rough = 0.5; S.metal = 0.6; }
          else if (part == 3) { S.col = vec3(0.045, 0.045, 0.048); S.rough = 0.85; float rib = step(0.5, fract(p.z * 14.0)); S.col *= 0.75 + 0.5 * rib; }
          else if (part == 4 && isMid < 0.5) {
            // ---------------- cab front
            #if VTYPE == 0
              // Be 8/8: white front, windscreen with rounded corners, blue band with the lamps, blue cap
              S.col = BASE;
              if (p.y > 2.92) S.col = BLUE;
              float band = box2(vec2(p.x, p.y), vec2(-2.0, 0.7), vec2(2.0, 1.08), fw);
              S.col = mix(S.col, BLUE, band);
              if (p.y < 0.7) S.col = BASE * 0.85;
              vec2 wq = vec2(ax, p.y - 2.12);
              vec2 wd = max(abs(wq) - vec2(HW - 0.32, 0.6), 0.0);
              float ws = 1.0 - smoothstep(0.17 - fw, 0.17 + fw, length(wd));
              glass = ws;
              float lb = box2(vec2(ax, p.y), vec2(0.45, 0.8), vec2(1.0, 0.98), fw);
              S.col = mix(S.col, vec3(0.02), lb);
              float hl = box2(vec2(ax, p.y), vec2(0.66, 0.84), vec2(0.92, 0.94), fw * 0.5);
              S.emit += hl * (head * vec3(2.4, 2.3, 2.1) + tail * vec3(2.6, 0.05, 0.03));
              // the number on the apron (small dark digits block)
              S.col = mix(S.col, vec3(0.9), box2(vec2(p.x, p.y), vec2(-0.95, 0.72), vec2(-0.7, 0.8), fw) * 0.6);
            #elif VTYPE == 1
              S.col = BASE;
              float apron = box2(vec2(p.x, p.y), vec2(-2.0, 0.6), vec2(2.0, 1.14), fw);
              S.col = mix(S.col, BLUE, apron);
              float ws = box2(vec2(p.x, p.y), vec2(-HW + 0.14, 1.42), vec2(HW - 0.14, 3.08), fw);
              glass = ws;
              // LED destination display behind the top of the windscreen
              float disp = box2(vec2(p.x, p.y), vec2(-0.85, 2.8), vec2(0.85, 3.0), fw);
              float hl = box2(vec2(ax, p.y), vec2(0.78, 1.18), vec2(1.02, 1.32), fw * 0.5);
              S.emit += hl * (head * vec3(2.4, 2.3, 2.1) + tail * vec3(2.6, 0.05, 0.03));
              S.emit += disp * head * vec3(1.6, 0.55, 0.05) * step(0.45, fract(p.x * 9.0)) * step(0.3, fract(p.y * 30.0));
            #else
              S.col = BLUE;
              float ws = box2(vec2(p.x, p.y), vec2(-HW + 0.16, 1.22), vec2(HW - 0.16, 3.05), fw);
              glass = ws;
              float disp = box2(vec2(p.x, p.y), vec2(-0.8, 2.78), vec2(0.8, 3.0), fw);
              float hl = box2(vec2(ax, p.y), vec2(0.55, 0.78), vec2(1.0, 0.86), fw * 0.5);
              S.emit += hl * (head * vec3(2.4, 2.3, 2.1) + tail * vec3(2.6, 0.05, 0.03));
              S.emit += disp * head * vec3(1.5, 0.6, 0.05) * step(0.45, fract(p.x * 9.0)) * step(0.3, fract(p.y * 30.0));
            #endif
            S.rough = 0.32;
          } else {
            // ---------------- body sides, roof, flat ends
            bool side = ax > HW - 0.06 && p.y < 2.9;
            #if VTYPE == 0
              // brushed aluminium: faint vertical grain
              // blue cap over the cab running back along the cantrail, blue band low on the cab side
              float cap = step(2.78 + 0.12 * smoothstep(0.0, 4.0, zc), p.y) * step(zc, 4.2 - 1.5 * step(3.1, p.y));
              if (isMid < 0.5 && cap > 0.5) S.col = BLUE;
              if (zc < 2.2 && isMid < 0.5 && p.y > 0.7 && p.y < 1.08) S.col = BLUE;
              if (p.y < 0.7) S.col *= 0.8;
              if (p.y > 3.25) S.col *= 0.9;
            #elif VTYPE == 1
              if (zc < 1.1 && p.y > 0.6 && p.y < 1.14) S.col = BLUE;
              if (p.y < 0.85) S.col *= 0.9;
            #else
              if (isMid < 0.5 && zc < 3.0) S.col = BLUE;
              if (isMid < 0.5 && zc >= 3.0 && zc < 5.0) {
                // pixel fade (squares) from the blue cab into the grey body, a band of green
                vec2 c = floor(vec2(p.z, p.y) / 0.22);
                float h = mhash(c.x * 17.1 + c.y * 3.7);
                float f = (zc - 3.0) / 2.0;
                if (h > f && p.y > 0.6) S.col = mix(BLUE, vec3(0.18, 0.55, 0.22), step(0.5, mhash(c.x + c.y * 9.0)) * step(0.35, f));
              }
            #endif
            if (side) {
              // window band with pillars (pitch ~1.45 m)
              float wz = fract((p.z + 0.4) / 1.45);
              float win = box2(vec2(wz, p.y), vec2(0.06, WB0), vec2(0.94, WB1), fw / 1.45 + fw);
              float endCab = (isMid < 0.5) ? step(zc, ${type === 'tram' ? '1.7' : '1.3'}) : 0.0;
              float endRear = step(L - 0.5, zc);
              win *= (1.0 - endCab) * (1.0 - endRear);
              // doors
              float dc = doorCentre(p.z, L);
              float dz = p.z - dc;
              float inDoor = box2(vec2(dz, p.y), vec2(-DW, DY0), vec2(DW, DY1), fw);
              float opening = door * (DW - 0.05);
              // each leaf slides outward by "opening"; the gap shows the lit interior
              float gap = box2(vec2(dz, p.y), vec2(-opening, DY0 + 0.02), vec2(opening, DY1 - 0.02), fw);
              float leafWin = box2(vec2(abs(dz) - opening, p.y), vec2(0.1, WB0 - 0.05), vec2(DW - 0.12, WB1), fw);
              float seam = (1.0 - smoothstep(0.0, 0.02, abs(abs(dz) - DW))) * step(DY0, p.y) * step(p.y, DY1);
              seam += (1.0 - smoothstep(0.0, 0.015, abs(dz - 0.0 - sign(dz) * opening))) * step(DY0, p.y) * step(p.y, DY1) * step(0.01, 1.0 - door);
              #if VTYPE == 0
                vec3 dcol = BASE * 0.97;
              #else
                vec3 dcol = BLUE;
              #endif
              S.col = mix(S.col, dcol, inDoor);
              win = max(win * (1.0 - inDoor), leafWin * inDoor);
              S.col = mix(S.col, vec3(0.02), clamp(seam, 0.0, 1.0) * 0.8);
              glass = max(glass, win);
              interiorLit = gap * inDoor;
              // grime toward the bottom
              S.col *= mix(0.72, 1.0, smoothstep(${type === 'tram' ? '0.3' : '0.5'}, 1.3, p.y));
            }
          }
          if (glass > 0.0) {
            // dark glazing with the lit cabin behind it (LED strips at the top, passengers as darker blobs)
            float pz = floor(p.z / 0.55 + seed * 13.0);
            float pax = step(0.62, mhash(pz * 1.7 + seed * 5.3)) * smoothstep(${type === 'tram' ? '1.9' : '2.45'}, 1.9, p.y);
            vec3 cabin = vec3(1.0, 0.93, 0.82) * (0.004 + 0.018 * smoothstep(WB1 - 0.45, WB1, p.y));
            cabin *= 1.0 - 0.7 * pax;
            S.col = mix(S.col, vec3(0.012, 0.014, 0.016), glass);
            S.rough = mix(S.rough, 0.04, glass);
            S.metal = mix(S.metal, 0.0, glass);
            // through the windscreen the cabin is seen against its far windows: brighter than from the side
            S.emit += glass * cabin * uInterior * (part == 4 ? 3.5 : 1.0);
          }
          if (interiorLit > 0.0) {
            vec3 inside = mix(vec3(0.006, 0.006, 0.005), vec3(0.025, 0.023, 0.02), smoothstep(DY0, DY1, p.y));
            S.col = mix(S.col, vec3(0.05), interiorLit);
            S.emit += interiorLit * inside * uInterior * 0.8;
            S.rough = mix(S.rough, 0.9, interiorLit);
          }
        }
        diffuseColor.rgb = S.col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = S.rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += S.emit;');
    tellMoving(shader);
  };
  mat.customProgramCacheKey = () => `metro-vehicle-${type}-v1`;
  return mat;
}

/** What the roads layer gives its uppermost marks (level 7: BIAS, BIAS_PER_LEVEL and GROUND_OFFSET in roads/index.js; test/metro.test.js compares). */
export const ROAD_PULL = 0.0011 * (1 + 0.6 * 7), ROAD_OFFSET = -5;

/**
 * Static structures: one opaque PBR material. Per vertex: `color` (albedo), `aRM` = (roughness, metalness,
 * grime, emissive). Concrete gets world-space stains and rain streaks so walls are never perfectly clean.
 * Sign faces sample the sign atlas (uv ≥ 0), everything else has uv = (−1, −1).
 * onRoad: for rails in a street. The street is pulled toward the camera so that the ground never shows through it (roads/index.js): what lies on it
 * is pulled as far as its uppermost marks, or it vanishes under the asphalt from some 15 m on.
 */
export function createStaticMaterial(THREE, atlas, onRoad = false) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, metalness: 0 });
  mat.name = onRoad ? 'metro:track' : 'metro:static';
  if (onRoad) Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: ROAD_OFFSET, polygonOffsetUnits: ROAD_OFFSET });
  const uAtlas = { value: atlas }, uThrough = (mat.userData.through = { value: 0 }); // 1: one rides through the tunnels (ride/): their mouths are no longer closed
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAtlas = uAtlas; shader.uniforms.uThrough = uThrough;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aRM; attribute vec2 aUv;
        varying vec4 vRM; varying vec2 vSUv; varying vec3 vWPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRM = aRM; vSUv = aUv;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    if (onRoad) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        mvPosition.xyz *= 1.0 - ${ROAD_PULL.toFixed(5)}; gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform float uThrough;
        varying vec4 vRM; varying vec2 vSUv; varying vec3 vWPos;
        float sh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float sn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vRM.z < -0.5 && uThrough > 0.5) discard;
        vec3 signEmit = vec3(0.0);
        if (vSUv.x >= 0.0) {
          vec4 t = texture2D(uAtlas, vSUv);
          diffuseColor.rgb = t.rgb;
          signEmit = t.rgb * vRM.w;
        } else if (${onRoad ? 'true' : 'false'}) {
          // lying flat: washed concrete and gravel, grains of 2 to 5 cm that fade out before they flicker
          float far = clamp(fwidth(vWPos.x) + fwidth(vWPos.z), 0.0, 1.0), k = vRM.z;
          float fine = (sh(floor(mod(vWPos.xz * 45.0, 256.0))) - 0.5) * (1.0 - smoothstep(0.01, 0.04, far)), stone = (sn(mod(vWPos.xz * 21.0, 256.0)) - 0.5) * (1.0 - smoothstep(0.02, 0.09, far));
          diffuseColor.rgb *= 1.0 + k * (0.75 * fine + 0.9 * stone * k) + min(k, 0.3) * (sn(vWPos.xz * 0.45) - 0.5) * 0.7;
        } else if (vRM.z > 0.0) {
          // weathering: blotches + vertical streaks (concrete, stone)
          vec2 q = vec2(vWPos.x + vWPos.z, vWPos.y);
          float b = sn(q * 0.35) * 0.6 + sn(q * 1.7) * 0.4;
          float streak = sn(vec2(q.x * 3.1, q.y * 0.15));
          float g = vRM.z * (0.22 * b + 0.18 * streak);
          diffuseColor.rgb *= 1.0 - g;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.15) * diffuseColor.rgb * 3.0, 0.08 * vRM.z * sn(q * 0.08));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += signEmit + (vSUv.x < 0.0 ? diffuseColor.rgb * vRM.w : vec3(0.0));');
  };
  mat.customProgramCacheKey = () => (onRoad ? 'metro-track-v2' : 'metro-static-v1');
  return mat;
}

/** Glass (canopies, lift shafts, screens): transparent, glossy, slightly green. */
export function createGlassMaterial(THREE) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xb9cbc4, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.28,
    depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2,
  });
  m.name = 'metro:glass';
  return m;
}

/**
 * Wires (contact wire, messenger, droppers): camera-facing ribbons, at least WIRE_PX pixels wide, the
 * uncovered part of that width becomes alpha (a 12 mm wire stays a faint stable line far away).
 */
export function createWireMaterial(THREE) {
  const uPx = { value: 1.0 };
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx, uColor: { value: new THREE.Color(0.06, 0.055, 0.05) }, uViewH: { value: 1000 } },
    vertexShader: /* glsl */`
      attribute vec4 aWire; // tangent xyz, ±radius
      uniform float uViewH;
      varying float vCov; varying float vSide;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 toCam = normalize(cameraPosition - wp.xyz);
        vec3 side = normalize(cross(aWire.xyz, toCam));
        float dist = length(cameraPosition - wp.xyz);
        float pxm = dist * 2.0 / (uViewH * projectionMatrix[1][1]);  // metres per pixel at this distance
        float r = abs(aWire.w);
        float hw = max(r, pxm * 0.75);
        vCov = clamp(r / hw, 0.0, 1.0);
        vSide = sign(aWire.w);
        wp.xyz += side * hw * sign(aWire.w);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      varying float vCov; varying float vSide;
      void main() {
        float a = min(1.0, vCov * 1.6) * (1.0 - smoothstep(0.6, 1.0, abs(vSide)) * 0.0);
        if (a < 0.02) discard;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
  m.name = 'metro:wires';
  m.userData.uViewH = m.uniforms.uViewH;
  return m;
}

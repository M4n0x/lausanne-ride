// The "fast" picture of the menu: fewer pixels, nearly the same picture. The scene is drawn at a part of the size and shifted by a part of a pixel every time;
// here the pictures are laid over one another at full size. Owner: post agent.
//
//   scene (small, no MSAA, camera shifted by jitter) → AO on it (MERGE_FRAG) → RESOLVE_FRAG at full size → final pass
//
// What stands still is found again in the picture before by its depth; the rider and the bike move with their own body (a box around
// them); walkers and vehicles say themselves how far they went (moves.js); whatever
// else moves is held to the colours around it in the new picture (variance clipping), so it leaves no trail.
// Everything in here is a matter of the post chain alone: the layers do not know of it.
// Colours are squashed to 0..1 while pictures are mixed, or one glint would outweigh all the others.

import { Material } from 'three';
import { UNPACK } from './moves.js';

/** Side of the scene's picture as a share of the canvas's, when the player chooses "fast" (URL ?ts= starts with any other). */
export const SCALE = 0.667;
/** The final pass sharpens by this much more: laying pictures over one another softens them a little. */
export const SHARPER = 1.6;
const FINER = -0.5; // level of detail of the textures beyond what the size asks for: they are averaged over many pictures

const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** Shift of picture n in pixels of the small picture, -0.5..0.5 each way. */
export const jitter = (n, scale = SCALE) => { const i = (n % Math.ceil(8 / (scale * scale))) + 1; return [halton(i, 2) - 0.5, halton(i, 3) - 0.5]; };

/** Adds a level of detail to every plain texture read of a shader: `texture(map, uv)` → `texture(map, uv, bias)`. */
export function biased(src, bias) {
  let out = '', at = 0;
  for (const m of src.matchAll(/\b(texture|texture2D)\s*\(/g)) {
    if (m.index < at) continue; // inside one that is done
    let depth = 1, commas = 0, i = m.index + m[0].length;
    const from = i;
    for (; i < src.length && depth; i++) { const c = src[i]; if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; else if (c === ',' && depth === 1) commas++; }
    if (commas !== 1 || /shadow/i.test(src.slice(from, i).split(',')[0])) continue;
    out += `${src.slice(at, m.index)}${m[0]}${biased(src.slice(from, i - 1), bias)}, ${bias.toFixed(3)})`;
    at = i;
  }
  return out + src.slice(at);
}

const NOISE = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uShot, vec2(0.06711056, 0.00583715))))'; // another one in every picture
/**
 * The fragment shader of a material for the small picture: textures and patterns as fine as the full one shows them; the edge of a leaf or a
 * letter is there in a part of the pictures, as MSAA covered a part of the samples; soft shadows look at other points every time.
 */
export function forSmall(src, scale, bias = Math.log2(scale) + FINER) {
  const at = src.indexOf('#define varying in');
  if (at < 0) return src.replace('#define varying out', '#define varying out\n#define SMALL'); // a vertex shader, or none of three's materials
  const k = (2 ** bias).toFixed(4);
  return biased(src, bias)
    .replace('#define varying in', `#define varying in\n#define SMALL\nuniform highp float uShot;\n#define dFdx(x) (dFdx(x) * ${k})\n#define dFdy(x) (dFdy(x) * ${k})\n#define fwidth(x) (fwidth(x) * ${k})`)
    .replace('if ( diffuseColor.a == 0.0 ) discard;', `if ( diffuseColor.a <= ${NOISE} ) discard;`)
    .replace('if (a < 0.1) discard;', `if (a <= ${NOISE}) discard;`) // (signs/index.js)
    .replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + 5.588238 * uShot )');
}

// Which programs are for the small picture is part of every material's key, whoever made the material and whenever: so three.js links
// the other kind when the player switches (ui/menu.js setFast), and has the first kind still there on the way back.
let now = 0;
const plainKey = Material.prototype.customProgramCacheKey;
Object.defineProperty(Material.prototype, 'customProgramCacheKey', {
  configurable: true,
  get() { const key = this._programKey ?? plainKey; return now && !this.isRawShaderMaterial ? () => `small ${now} ${key.call(this)}` : key; },
  set(key) { this._programKey = key; },
});

/**
 * Teaches a WebGL context the small picture, while it is on: shaders as above, uShot in every program that has it, and what is pulled towards
 * the camera by its slope (paint, paving) by as much as before, though a pixel is larger now. Off: the context as it was.
 * → { set(scale, 0: off), shot(n) }
 */
export function createSmall(gl, reversed) {
  const known = new WeakMap(), own = {};
  let shot = 0;
  const ways = {
    shaderSource(shader, src) { own.shaderSource.call(gl, shader, forSmall(src, now)); },
    useProgram(p) {
      own.useProgram.call(gl, p);
      if (!p) return;
      let k = known.get(p);
      if (!k) known.set(p, (k = { at: gl.getUniformLocation(p, 'uShot'), shot: -1 }));
      if (k.at && k.shot !== shot) { k.shot = shot; gl.uniform1f(k.at, shot); }
    },
    polygonOffset(factor, units) { own.polygonOffset.call(gl, (reversed() ? factor > 0 : factor < 0) ? factor * now : factor, units); }, // (shadow casters are pushed away)
  };
  return {
    set(scale) {
      for (const k in ways) if (scale && !now) { own[k] = gl[k]; gl[k] = ways[k]; } else if (now && !scale) gl[k] = own[k];
      now = scale;
    },
    shot(n) { shot = n; },
  };
}

const SQUASH = /* glsl */`
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 expand(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 2.5e-4); }
`;
export { SQUASH };

/** Small picture × ambient occlusion, squashed; alpha: view depth. `DEPTH`, `AO`: GLSL of shaders.js (depth helpers, upsampleAO) */
export const mergeFrag = (DEPTH, AO) => /* glsl */`
precision highp float;
${DEPTH}
uniform sampler2D tColor;
uniform sampler2D tAO;
uniform vec2 uHalf;
uniform vec4 uAO;        // strength, lit protect, enabled, exposure
out highp vec4 fragColor;
${SQUASH}
${AO}
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy);
  vec3 col = texelFetch(tColor, fp, 0).rgb;
  col = any(isnan(col)) ? vec3(0.0) : clamp(col, vec3(0.0), vec3(4096.0));
  float d = texelFetch(tDepth, fp, 0).r, Z = 60000.0;
  if (!isSky(d)) {
    Z = min(viewZ(d), 60000.0);
    if (uAO.z > 0.5) {
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)) * uAO.w;
      col *= mix(1.0, upsampleAO(fp, Z), uAO.x * (1.0 - uAO.y * smoothstep(0.2, 1.4, lum)));
    }
  }
  fragColor = vec4(squash(col), Z);
}`;

export const RESOLVE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tSmall;    // squashed colour, view depth
uniform sampler2D tScene;    // its alpha: who moves (moves.js)
uniform sampler2D tHistory;  // squashed colour, how much it rests on
uniform vec4 uSize;          // small, full
uniform vec4 uProj;          // P00, P11, P20, P21 of the shifted camera
uniform vec2 uJitter;
uniform mat4 uPrev;          // view space now → clip space of the picture before, for what stands still
uniform mat4 uOwn, uPrevOwn; // … → the rider's own space; … → the picture before, for what moves with the rider
uniform vec4 uKeep;          // most weight of the history: at rest, in motion;  width of the clip box: at rest, in motion
uniform float uFirst, uFocus;
out highp vec4 fragColor;
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }

${UNPACK}
// Catmull-Rom with five filtered reads (the corners left out)
vec4 history(vec2 uv) {
  vec2 p = uv * uSize.zw, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, p0 = (c - 1.0) / uSize.zw, p3 = (c + 2.0) / uSize.zw, p12 = (c + w2 / w12) / uSize.zw;
  vec4 m = textureLod(tHistory, p12, 0.0);
  vec4 s = m * (w12.x * w12.y) + textureLod(tHistory, vec2(p12.x, p0.y), 0.0) * (w12.x * w0.y) + textureLod(tHistory, vec2(p0.x, p12.y), 0.0) * (w0.x * w12.y)
    + textureLod(tHistory, vec2(p3.x, p12.y), 0.0) * (w3.x * w12.y) + textureLod(tHistory, vec2(p12.x, p3.y), 0.0) * (w12.x * w3.y);
  return vec4(max(s.rgb / (w12.x * w12.y + w12.x * w0.y + w0.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0), m.a);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize.zw, q = uv * uSize.xy;
  ivec2 k = ivec2(floor(q + uJitter)), hi = ivec2(uSize.xy) - 1;
  float K = uSize.z / uSize.x; // pixels of the full picture per pixel of the small one
  vec3 sum = vec3(0.0), soft = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), top = vec3(-9.0);
  float w = 0.0, ws = 0.0, Z = 1e9;
  vec2 at = vec2(k) + 0.5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 p = clamp(k + ivec2(x, y), ivec2(0), hi);
    vec4 s = texelFetch(tSmall, p, 0);
    vec3 c = toY(s.rgb);
    vec2 d = (vec2(k + ivec2(x, y)) + 0.5 - uJitter - q) * K;
    float g = exp(-uFocus * dot(d, d));
    sum += c * g; w += g;
    g = exp(-0.5 * dot(d, d)); soft += c * g; ws += g;
    m1 += c; m2 += c * c; lo = min(lo, c); top = max(top, c);
    if (s.a < Z) { Z = s.a; at = vec2(p) + 0.5; } // the nearest one says how it moved: an edge goes with what is in front
  }
  vec3 cur = sum / max(w, 1e-5); soft /= ws;
  // where was it?
  vec2 ndc = at / uSize.xy * 2.0 - 1.0;
  vec4 view = vec4((ndc + uProj.zw) * Z / uProj.xy, -Z, 1.0);
  vec3 own = (uOwn * view).xyz;
  float tag = texelFetch(tScene, ivec2(at), 0).a;
  bool mine = tag < 1.2 && all(lessThan(abs(own - vec3(0.0, 1.02, 0.0)), vec3(0.55, 1.0, 1.15)));
  vec4 was = mine ? uPrevOwn * view : uPrev * view;
  vec2 move = was.xy / was.w * 0.5 + 0.5 - (at - uJitter) / uSize.xy - unpackMoves(tag), then = uv + move;
  float still = tag > 1.2 && tag < 2.0 ? 0.0 : 1.0 - smoothstep(0.02, 0.6, length(move * uSize.zw));
  if (uFirst > 0.5 || was.w <= 0.0 || any(greaterThan(abs(then - 0.5), vec2(0.5)))) { fragColor = vec4(clamp(fromY(soft), 0.0, 1.0), 0.5); return; }
  vec4 h = history(then);
  vec3 old = toY(h.rgb), mean = m1 / 9.0, dev = sqrt(max(m2 / 9.0 - mean * mean, 0.0)) * mix(uKeep.w, uKeep.z, still) + 1e-4;
  vec3 a = min(mean, cur) - dev, b = max(mean, cur) + dev;
  a = mix(max(a, lo), a, still); b = mix(min(b, top), b, still); // at rest a line thinner than a pixel may be in no sample of this picture
  vec3 c = 0.5 * (a + b), e = max(0.5 * (b - a), 1e-4), v = (old - c) / e;
  float out_ = max(abs(v.x), max(abs(v.y), abs(v.z)));
  if (out_ > 1.0) old = c + (old - c) / out_; // towards the middle of the box, not to its nearest face: keeps the hue
  float rest = min(h.a, mix(uKeep.y, uKeep.x, still));
  if (tag > 1.2) { cur = soft; w = 1.0; rest = min(rest, 1.5); } // arms and legs go their own way: an even picture, mostly this one
  float lost = smoothstep(1.0, 2.5, out_) * (1.0 - 0.7 * still * smoothstep(4.0, 9.0, h.a)); // something else was here: rather a soft picture than a wrong one
  rest *= 1.0 - lost;
  vec3 res = (old * rest + cur * w + soft * lost) / max(rest + w + lost, 1e-5);
  fragColor = vec4(clamp(fromY(res), 0.0, 1.0), rest + w + 0.5 * lost);
}`;

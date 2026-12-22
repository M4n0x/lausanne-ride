// One physically based material for every vehicle part (so all cars fit in one BatchedMesh draw call).
// Per-vertex attributes choose the surface: `color` (base colour, or AO/dirt for paint) and
// `pbr` = (roughness, metalness, paintMask, lampCode). Per-instance batching colour = paint:
//   rgb = paint colour (r + 2 when metallic), a = state: 1 parked (lamps off), 0.66 driving (DRL on),
//   0.33 braking (DRL + brake lights). Paint gets a clear coat; glass is dark and glossy and gets its look
//   from the sky reflection (scene.environment, set by the sky layer).
// pbr.z: 1 = paint (instance colour × AO, clear coat), 0.5 = fixed colour with clear coat (bus livery), 0 = plain.
// Buses: alpha = 2 × displayRow + state; pbr.w = 4 marks the LED destination display, lit from the display
// atlas row of that bus (createDisplayTexture).
import { ShaderChunk } from 'three';

export const STATE_PARKED = 1, STATE_DRIVING = 0.66, STATE_BRAKING = 0.33;

export function createVehicleMaterial(THREE, plateTexture, display = null) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.035, map: plateTexture || null,
  });
  mat.name = 'traffic:vehicle';
  const uDisplay = { value: display?.texture ?? null }, uRows = { value: display?.rows ?? 1 };
  mat.userData.display = { uDisplay, uRows };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDisplay = uDisplay;
    shader.uniforms.uRows = uRows;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;\nvarying float vState;\nvarying float vRow;')
      .replace('#include <color_vertex>', /* glsl */`
        vec4 bc = vec4(1.0);
        #ifdef USE_BATCHING_COLOR
          bc = getBatchingColor( getIndirectIndex( gl_DrawID ) );
        #endif
        float metalFlag = step(1.5, bc.r);
        vec3 paint = vec3(bc.r - 2.0 * metalFlag, bc.g, bc.b);
        // paint vertices carry (ao, dirt) in color.rg
        vec3 painted = mix(paint * color.r, vec3(0.16, 0.14, 0.11), color.g);
        float paintMix = step(0.75, pbr.z);
        vColor = vec4(mix(color, painted, paintMix), 1.0);
        vPbr = pbr;
        vPbr.x = mix(pbr.x, mix(0.42, 0.33, metalFlag), paintMix * step(0.5, color.r));
        // metallic flakes only in mid/light paints: a metallic base would drop a dark paint's F0 below the
        // clear coat's 4 % and kill its reflections (black cars from above read as holes/shadows)
        float paintLum = dot(paint, vec3(0.2126, 0.7152, 0.0722));
        vPbr.y = mix(pbr.y, 0.45 * metalFlag * smoothstep(0.04, 0.2, paintLum), paintMix);
        vRow = floor((bc.a + 0.1) * 0.5);
        vState = bc.a - 2.0 * vRow;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vPbr;\nvarying float vState;\nvarying float vRow;\nuniform sampler2D uDisplay;\nuniform float uRows;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        {
          float driving = step(vState, 0.8);
          float braking = step(vState, 0.5);
          float code = vPbr.w;
          if (code > 0.5 && code < 1.5) totalEmissiveRadiance += vec3(1.0, 0.96, 0.9) * 2.2 * driving;
          else if (code > 1.5 && code < 2.5) totalEmissiveRadiance += vec3(1.0, 0.02, 0.01) * (0.25 * driving + 2.6 * braking);
          #ifdef USE_MAP
          else if (code > 3.5 && code < 4.5) {
            vec2 duv = vec2(vMapUv.x, (vRow + clamp(vMapUv.y, 0.02, 0.98)) / uRows);
            totalEmissiveRadiance += texture2D(uDisplay, duv).rgb * 2.4;
          }
          #endif
        }
      `)
      .replace('#include <lights_physical_fragment>', ShaderChunk.lights_physical_fragment
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * step(0.25, vPbr.z);'));
  };
  mat.customProgramCacheKey = () => 'traffic-vehicle-v3';
  return mat;
}

/**
 * Swiss number plates atlas (canvas): rear wide 500 × 110 at uv (0..0.62, 0.5..0.75), front 300 × 80 at
 * (0..0.62, 0.1..0.35), rear tall 300 × 160 at (0.64..0.96, 0.5..0.85); the rest is white (uv 0.98, 0.98).
 * White reflective background, black characters, Swiss and Vaud shields on the rear plates.
 */
export function createPlateTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  const rect = (u0, v0, u1, v1) => [u0 * S, (1 - v1) * S, (u1 - u0) * S, (v1 - v0) * S];
  const plate = (u0, v0, u1, v1, lines, shields) => {
    const [x, y, w, h] = rect(u0, v0, u1, v1);
    g.fillStyle = '#f4f4f0'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#111'; g.lineWidth = Math.max(2, h * 0.05); g.strokeRect(x + g.lineWidth, y + g.lineWidth, w - 2 * g.lineWidth, h - 2 * g.lineWidth);
    g.fillStyle = '#121212';
    const fs = (h * 0.72) / lines.length;
    g.font = `bold ${fs}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((t, i) => g.fillText(t, x + w / 2 + (shields ? w * 0.02 : 0), y + h * (0.5 + (i - (lines.length - 1) / 2) * 0.42)));
    if (shields) {
      const sh = h * 0.5, sw = sh * 0.8, sy = y + (h - sh) / 2;
      // Swiss shield (left)
      g.fillStyle = '#d52b1e'; g.fillRect(x + w * 0.035, sy, sw, sh);
      g.fillStyle = '#fff'; g.fillRect(x + w * 0.035 + sw * 0.4, sy + sh * 0.2, sw * 0.2, sh * 0.6); g.fillRect(x + w * 0.035 + sw * 0.2, sy + sh * 0.4, sw * 0.6, sh * 0.2);
      // Vaud shield (right): white over green
      const vx = x + w * 0.965 - sw;
      g.fillStyle = '#fff'; g.fillRect(vx, sy, sw, sh / 2);
      g.fillStyle = '#1f7a3a'; g.fillRect(vx, sy + sh / 2, sw, sh / 2);
      g.strokeStyle = '#111'; g.lineWidth = 1.5; g.strokeRect(vx, sy, sw, sh);
    }
  };
  plate(0, 0.5, 0.62, 0.75, ['VD 418 273'], true);
  plate(0, 0.1, 0.62, 0.35, ['VD 418 273'], false);
  plate(0.64, 0.5, 0.96, 0.85, ['VD', '561 904'], true);
  // tl mark (our drawing: lowercase "tl" in white on the tl blue) for the bus sides, uv (0.64..0.96, 0.1..0.3)
  {
    const [x, y, w, h] = rect(0.64, 0.1, 0.96, 0.3);
    g.fillStyle = '#1f3fa8'; g.fillRect(x, y, w, h);
    g.fillStyle = '#ffffff';
    g.font = `bold ${Math.round(h * 0.95)}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText('tl', x + w * 0.5, y + h * 0.86);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  return t;
}

/**
 * LED destination displays (our drawing of tl's amber dot-matrix): one row per entry, entries = [{ key, ref, lines }].
 * Row r spans v = r / rows .. (r + 1) / rows (row 0 at the bottom). Returns { texture, rows, index: Map(key -> row) }.
 */
export function createDisplayTexture(THREE, entries) {
  if (typeof document === 'undefined') return null;
  const RW = 512, RH = 72, rows = Math.max(1, entries.length);
  const c = document.createElement('canvas');
  c.width = RW; c.height = RH * rows;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  const index = new Map();
  entries.forEach((e, r) => {
    const y0 = (rows - 1 - r) * RH; // canvas y down; texture v up (flipY)
    g.fillStyle = '#ffa21f';
    g.textBaseline = 'middle';
    g.font = `bold ${RH * 0.62}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'left';
    g.fillText(e.ref, 10, y0 + RH * 0.52);
    const nw = g.measureText(e.ref).width + 26;
    const lines = e.lines.filter(Boolean).slice(0, 2);
    const fs = lines.length > 1 ? RH * 0.4 : RH * 0.56;
    g.font = `bold ${fs}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    const avail = RW - nw - 10;
    lines.forEach((t, k) => {
      const w = g.measureText(t).width, sx = Math.min(1, avail / w);
      g.save();
      g.translate(nw + avail / 2, y0 + RH * (lines.length > 1 ? 0.29 + 0.44 * k : 0.53));
      g.scale(sx, 1);
      g.fillText(t, 0, 0);
      g.restore();
    });
    index.set(e.key, r);
  });
  // dot matrix: dark grid between the LEDs
  g.fillStyle = 'rgba(0,0,0,0.55)';
  for (let x = 0; x < c.width; x += 4) g.fillRect(x, 0, 1, c.height);
  for (let y = 0; y < c.height; y += 4) g.fillRect(0, y, c.width, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { texture: t, rows, index };
}

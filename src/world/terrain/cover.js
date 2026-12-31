// What covers the ground off the streets, as clean outlines: lawn, planted bed, gravel, earth, asphalt, paving. Owner: terrain agent (w19).
//
// public/data/terrain/cover.bin.gz (pipeline/cover/, measured on the 10 cm photo of 2023 and the laser survey of 2025) holds the
// outlines per 125 m square; neighbours share their edges, and every piece carries its own colour in the photo.
// At runtime they are painted, seen from above, into two small pictures round the camera (WINDOW m wide, TEXELS across: 16 cm), again only
// after the camera has moved SHIFT m. The ground shader and the blades of grass read those, so an edge is as sharp as its outline and
// costs one texture read, not a search. The streets' own meshes are painted over the lawns there: no blade grows through a street.
//
// parseCover, classAt and piecesNear are plain JS (Node-safe: tests and pipelines use them).

export const KIND = { none: 0, grass: 1, bed: 2, loose: 3, soil: 4, asphalt: 5, paving: 6 };
export const TILE_M = 125;
/** Meshes of the roads layer that take the blades away: the streets, and (w19) the bodies built of stone and concrete: the treads and landings of the stairs. */
export const WIPES = /^roads:(tile|structures)/;
export const WINDOW = 245.76, TEXELS = 1536, SHIFT = 12.8;    // m, texels, m (a whole number of texels: edges stand still)
const X0 = -1250, Z0 = -1500, COLS = 20, ROWS = 24, STEP = 0.1;

/** cover.bin (inflated) -> { tiles: Map tile -> [{ kind, rgb: [r, g, b] 0..255, rings: [Float32Array x, z, x, z …] (outline first, then holes) }] } */
export function parseCover(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'CVR3') throw new Error('not a ground cover file');
  const [P, R, F, A, D] = [4, 8, 12, 16, 20].map((o) => dv.getUint32(o, true));
  let o = 24;
  const two = (n) => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = u8[o + i] | (u8[o + n + i] << 8); o += 2 * n; return a; };
  const bytes = (n) => u8.subarray(o, (o += n));
  const tile = two(P), kind = bytes(P), red = bytes(P), green = bytes(P), blue = bytes(P), nRings = two(P), nRefs = two(R), sx = two(R), sz = two(R), refs = two(F), nSteps = two(A), dx = two(D), dz = two(D);
  const at = new Uint32Array(A + 1), pts = new Uint16Array(2 * (D + A));      // corners of every arc, its last one included
  const un = (z) => (z & 1 ? -((z + 1) >> 1) : z >> 1);
  const tiles = new Map();
  for (let k = 0, r = 0, f = 0, arcs = 0, q = 0; k < P; k++) {
    const t = tile[k], x0 = X0 + (t % COLS) * TILE_M, z0 = Z0 + Math.floor(t / COLS) * TILE_M, rings = [];
    for (let i = 0; i < nRings[k]; i++, r++) {
      const ring = [];
      let x = sx[r], z = sz[r];
      for (let j = 0; j < nRefs[r]; j++, f++) {
        if (refs[f]) {                                         // the neighbour's arc, backwards
          const a = arcs - refs[f];
          for (let p = at[a + 1] - 1; p > at[a]; p--) ring.push(x0 + pts[2 * p] * STEP, z0 + pts[2 * p + 1] * STEP);
          x = pts[2 * at[a]]; z = pts[2 * at[a] + 1];
          continue;
        }
        let p = at[arcs];
        pts[2 * p] = x; pts[2 * p + 1] = z;
        for (let s = nSteps[arcs]; s > 0; s--, q++) {
          ring.push(x0 + x * STEP, z0 + z * STEP);
          x += un(dx[q]); z += un(dz[q]); p++;
          pts[2 * p] = x; pts[2 * p + 1] = z;
        }
        at[++arcs] = p + 1;
      }
      rings.push(Float32Array.from(ring));
    }
    if (!tiles.has(t)) tiles.set(t, []);
    tiles.get(t).push({ kind: kind[k], rgb: [red[k], green[k], blue[k]], rings });
  }
  return { tiles, pieces: P, points: D };
}

export const tileOf = (x, z) => (x < X0 || z < Z0 || x >= X0 + COLS * TILE_M || z >= Z0 + ROWS * TILE_M ? -1
  : Math.floor((z - Z0) / TILE_M) * COLS + Math.floor((x - X0) / TILE_M));

export function inRing(r, x, z) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + ((z - r[i + 1]) * (r[j] - r[i])) / (r[j + 1] - r[i + 1])) inside = !inside;
  }
  return inside;
}

/** The piece at x, z, or null (streets, houses and water go on for 2 m from the nearest piece). The last one wins: outlines drawn by hand lie on top. */
export function pieceAt(cover, x, z) {
  for (const p of (cover.tiles.get(tileOf(x, z)) || []).toReversed()) if (inRing(p.rings[0], x, z) && !p.rings.slice(1).some((r) => inRing(r, x, z))) return p;
  return null;
}
export const classAt = (cover, x, z) => pieceAt(cover, x, z)?.kind ?? KIND.none;

// grass, loose, earth, hard: the four channels. Hard ground is told apart by its strength: asphalt 1, paving 0.4.
const CHANNEL = { 1: [255, 0, 0, 0], 2: [0, 0, 255, 0], 3: [0, 255, 0, 0], 4: [0, 0, 255, 0], 5: [0, 0, 0, 255], 6: [0, 0, 0, 102] };

/** Triangles of one square: x, z per corner, its channels and its colour (alpha: 1 = grass grows here). */
export function tileMesh(pieces, earcut) {
  const pos = [], kind = [], col = [], idx = [];
  for (const p of pieces) {
    const flat = [], holes = [], base = pos.length / 2;
    p.rings.forEach((r, k) => { if (k) holes.push(flat.length / 2); for (const v of r) flat.push(v); });
    for (const t of earcut(flat, holes)) idx.push(base + t);
    for (let i = 0; i < flat.length; i += 2) { pos.push(flat[i], flat[i + 1]); kind.push(...CHANNEL[p.kind]); col.push(...p.rgb, p.kind === KIND.grass ? 255 : 0); }
  }
  return { pos: new Float32Array(pos), kind: new Uint8Array(kind), col: new Uint8Array(col), idx: new Uint32Array(idx) };
}

const VERT = (from) => /* glsl */ `
precision highp float;
uniform vec4 uWin;            // middle x, z, 2 / width, -
in ${from === 'road' ? 'vec3 position' : 'vec2 xz'};
${from === 'road' ? '' : 'in vec4 paint; out vec4 vPaint;'}
out float vY; out vec2 vXZ;
void main() {
  vec2 p = ${from === 'road' ? 'position.xz' : 'xz'};
  ${from === 'road' ? 'vY = position.y;' : 'vPaint = paint; vY = 0.0;'} vXZ = p;
  gl_Position = vec4((p - uWin.xy) * uWin.z, 0.0, 1.0);
}`;
const FRAG = 'precision mediump float;\nin vec4 vPaint; out vec4 c;\nvoid main() { c = vPaint; }';
const ROAD = 'precision highp float;\nuniform sampler2D uHeight; uniform vec3 uHf; in float vY; in vec2 vXZ; out vec4 c;\n'
  + 'void main() { if (vY > texelFetch(uHeight, ivec2(clamp((vXZ - uHf.xy) / uHf.z + 0.5, vec2(0.0), vec2(textureSize(uHeight, 0) - 1))), 0).r + 1.2) discard; c = vec4(0.0); }';

/** The colour picture and its window as shared uniforms: the ground reads them, and the paving of the Place de la Riponne (roads layer) takes its painting from them. */
export const coverPicture = (ctx) => (ctx.coverPicture ??= { uCovCol: { value: null }, uCovWin: { value: new ctx.THREE.Vector4(0, 0, 1, 0) } });

/** (w19) The colours of ground painted by hand: the bands and circles on the Place de la Riponne (pipeline/cover/riponne.json), sRGB. */
export const PAINTS = [[38, 134, 190], [92, 184, 224], [146, 214, 190], [198, 208, 146], [224, 233, 192]];
/** (report 113) Warm grey-brown asphalt: the colour that marks its pieces (sRGB), what it throws back, the same for the flush stone lines in it (`line`, `stone`), where such pieces lie (x0, z0, x1, z1: the street shader looks nowhere else). */
export const WARM_ASPHALT = { rgb: [150, 132, 112], albedo: [0.42, 0.342, 0.262], line: [214, 200, 172], stone: [0.66, 0.6, 0.49], box: [-465, 262, -378, 345] };
/** (w29) What is paving in this box (x0, z0, x1, z1) is laid with broken slabs, grass in their joints: the place round the fountain before the Casino de Montbenon and the kerbs of its beds. */
export const BROKEN_SLABS = [-710.9, -665.8, -678.1, -651.2];
const paint3 = (c) => `vec3(${c.map((v) => (v / 255).toFixed(4)).join(', ')})`;
/** coverPaint(cs, px): colour of the paint (sRGB) and how much of it lies here, from a colour of that picture and the metres per pixel. The picture has
 *  16 cm texels: close by, its soft edges are read as so much paint on so much stone and cut where half is paint, as sharp as the screen shows it. */
export const PAINT_GLSL = /* glsl */`
// (report 113) asphalt mixed with brown stone: the drive of the Royal Savoy (pipeline/cover/savoy.json has pieces of exactly this colour). How much of it lies here; its albedo.
const vec3 WARM_ASPHALT = vec3(${WARM_ASPHALT.albedo.map((v) => v.toFixed(3)).join(', ')});
const vec3 WARM_STONE = vec3(${WARM_ASPHALT.stone.map((v) => v.toFixed(3)).join(', ')});
// how far cs is on the way from that asphalt to the stone lines in it (0 to 1), and how much of either lies here
float warmStep(vec3 cs) { const vec3 a = ${paint3(WARM_ASPHALT.rgb)}, d = ${paint3(WARM_ASPHALT.line)} - a; return clamp(dot(cs - a, d) / dot(d, d), 0.0, 1.0); }
float coverWarm(vec3 cs) { const vec3 a = ${paint3(WARM_ASPHALT.rgb)}, d = ${paint3(WARM_ASPHALT.line)} - a; return 1.0 - smoothstep(0.012, 0.024, distance(cs, a + d * warmStep(cs))); }
vec3 warmGround(vec3 cs, float px) { float e = clamp(px * 3.0, 0.08, 0.4); return mix(WARM_ASPHALT, WARM_STONE, smoothstep(0.6 - e, 0.6 + e, warmStep(cs))); }
vec4 coverPaint(vec3 cs, float px) {
  float hi = max(max(cs.r, cs.g), cs.b), sat = (hi - min(min(cs.r, cs.g), cs.b)) / max(hi, 1e-3);
  if (sat < 0.09 || cs.g + 0.004 < cs.r || hi < 0.6) return vec4(0.0);   // stone, brick, asphalt: nearly everywhere
  const vec3 stone = ${paint3([161, 160, 157])};
  vec3 pal[5] = vec3[5](${PAINTS.map(paint3).join(', ')});
  vec3 ca = stone, cb = stone; float ra = 9.0, rb = 9.0, t = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 d = pal[i] - stone; float u = clamp(dot(cs - stone, d) / dot(d, d), 0.0, 1.0), r = distance(cs, stone + u * d);
    if (r < ra) { rb = ra; cb = ca; ra = r; ca = pal[i]; t = u; } else if (r < rb) { rb = r; cb = pal[i]; }
  }
  float k = 0.5 + 0.5 * clamp((rb - ra) / max(5.0 * px * distance(ca, cb), 1e-3), 0.0, 1.0);
  vec4 near = vec4(mix(cb, ca, t > 0.75 ? k : 1.0), clamp((t - 0.5) / max(5.0 * px, 0.02) + 0.5, 0.0, 1.0));
  return mix(near, vec4(cs, smoothstep(0.08, 0.2, sat)), smoothstep(0.08, 0.25, px));
}`;

/** The two pictures round the camera. `uniforms` = the ground's: uCov (classes), uCovCol (colour, alpha = blades), uCovWin (x0, z0, 1 / width, on). */
export class GroundCover {
  constructor(ctx, uniforms, cover, earcut) {
    const { THREE } = ctx;
    Object.assign(this, { ctx, uniforms, cover, earcut, meshes: new Map(), x: Infinity, z: Infinity, paints: 0, roads: null });
    const target = (aniso) => {
      const t = new THREE.WebGLRenderTarget(TEXELS, TEXELS, { depthBuffer: false, stencilBuffer: false, samples: 4, generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, anisotropy: aniso });
      t.texture.colorSpace = THREE.NoColorSpace;
      return t;
    };
    this.targets = [target(4), target(4)];
    this.win = { value: new THREE.Vector4(0, 0, 2 / WINDOW, 0) };
    const raw = (vs, fs, extra) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { uWin: this.win }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...extra });
    this.paint = raw(VERT(''), FRAG, { blending: THREE.NoBlending });
    // the streets take the blades away (alpha) and leave the colour
    this.wipe = raw(VERT('road'), ROAD, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor, transparent: true });
    const hf = ctx.heightfield;
    this.height = new THREE.DataTexture(hf.data, hf.cols, hf.rows, THREE.RedFormat, THREE.FloatType);
    this.height.unpackAlignment = 1; this.height.needsUpdate = true;
    Object.assign(this.wipe.uniforms, { uHeight: { value: this.height }, uHf: { value: new THREE.Vector3(hf.x0, hf.z0, hf.res) } });
    this.scenes = [new THREE.Scene(), new THREE.Scene()];
    for (const s of this.scenes) s.matrixWorldAutoUpdate = false;
    // (w20) where no piece lies the colour picture holds a middling grey-brown (no blades): out of black, its soft edges drew a dark line round every yard
    this.bare = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('xz', new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2)).setIndex([0, 1, 2]),
      raw('in vec2 xz; void main() { gl_Position = vec4(xz, 0.0, 1.0); }', 'precision highp float; out vec4 c; void main() { c = vec4(0.45, 0.43, 0.40, 0.0); }', { blending: THREE.NoBlending }));
    this.bare.frustumCulled = false; this.bare.renderOrder = -1;
    this.scenes[1].add(this.bare);
    this.camera = new THREE.OrthographicCamera();                 // (the shaders place everything themselves)
  }

  /** The square's meshes, one per picture (built when the camera first comes near). */
  tile(k) {
    if (this.meshes.has(k)) return this.meshes.get(k);
    const pieces = this.cover.tiles.get(k);
    if (!pieces) { this.meshes.set(k, null); return null; }
    const { THREE } = this.ctx, m = tileMesh(pieces, this.earcut), index = new THREE.BufferAttribute(m.idx, 1), xz = new THREE.BufferAttribute(m.pos, 2);
    const pair = [m.kind, m.col].map((paint, i) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(index); g.setAttribute('xz', xz); g.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
      const mesh = new THREE.Mesh(g, this.paint);
      mesh.frustumCulled = false; mesh.visible = false;
      this.scenes[i].add(mesh);
      return mesh;
    });
    this.meshes.set(k, pair);
    return pair;
  }

  streets() { return this.ctx.layers?.roads ? this.ctx.scene.getObjectByName('layer:roads') : null; }

  /** The streets' meshes (roads layer) once they are there: drawn over the lawns in the colour picture's alpha. */
  addRoads() {
    const root = this.roads ? null : this.streets();
    if (!root) return;
    this.roads = [];
    root.traverse((o) => {
      if (!o.isMesh || !WIPES.test(o.name)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();      // (only what lies in the picture is drawn)
      const m = new this.ctx.THREE.Mesh(o.geometry, this.wipe);
      m.frustumCulled = false; m.renderOrder = 1; m.userData.box = o.geometry.boundingBox;
      this.scenes[1].add(m); this.roads.push(m);
    });
  }

  /** Every frame: paints when the camera has moved on. Squares are cut into triangles one per frame, ahead of need. */
  update(cam) {
    if (Math.abs(cam.x - this.x) < SHIFT && Math.abs(cam.z - this.z) < SHIFT && (this.roads || !this.streets())) return false;
    const h = WINDOW / 2, need = [];
    const cx = Math.round(cam.x / SHIFT) * SHIFT, cz = Math.round(cam.z / SHIFT) * SHIFT;
    for (let z = Math.floor((cz - h - Z0) / TILE_M); z <= Math.floor((cz + h - Z0) / TILE_M); z++) {
      for (let x = Math.floor((cx - h - X0) / TILE_M); x <= Math.floor((cx + h - X0) / TILE_M); x++) if (x >= 0 && z >= 0 && x < COLS && z < ROWS) need.push(z * COLS + x);
    }
    const missing = need.filter((k) => !this.meshes.has(k));
    if (missing.length) {
      this.tile(missing[0]);
      // on the way there the old picture still covers everything near; the first time there is none
      if (missing.length > 1) return false;
    }
    this.addRoads();
    for (const [k, pair] of this.meshes) if (pair) for (const m of pair) m.visible = need.includes(k);
    for (const m of this.roads || []) { const b = m.userData.box; m.visible = !b || (b.max.x > cx - h && b.min.x < cx + h && b.max.z > cz - h && b.min.z < cz + h); }
    this.x = cx; this.z = cz;
    this.win.value.set(cx, cz, 2 / WINDOW, 0);
    this.draw();
    const u = this.uniforms;
    u.uCov.value = this.targets[0].texture; u.uCovCol.value = this.targets[1].texture;
    u.uCovWin.value.set(cx - h, cz - h, 1 / WINDOW, 1);
    this.paints++;
    return true;
  }

  draw() {
    const r = this.ctx.renderer, was = r.getRenderTarget(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate, tone = r.toneMapping, info = r.info.autoReset;
    const color = r.getClearColor(new this.ctx.THREE.Color()), alpha = r.getClearAlpha();
    r.autoClear = false; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.setClearColor(0, 0);
    for (let i = 0; i < 2; i++) { r.setRenderTarget(this.targets[i]); r.clear(true, false, false); r.render(this.scenes[i], this.camera); }
    r.setRenderTarget(was);
    r.setClearColor(color, alpha); r.autoClear = auto; r.shadowMap.autoUpdate = shadows; r.toneMapping = tone; r.info.autoReset = info;
  }

  dispose() {
    for (const t of this.targets) t.dispose();
    for (const pair of this.meshes.values()) for (const m of pair || []) m.geometry.dispose();
    this.paint.dispose(); this.wipe.dispose(); this.height.dispose(); this.bare.geometry.dispose(); this.bare.material.dispose();
  }
}

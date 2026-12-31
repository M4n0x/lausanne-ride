// Sky visibility: how much of the sky each point of the city sees. Owner: sky agent.
// The image-based light only knows the open sky, so without this a passage, an arch or the foot of a narrow street
// gets as much skylight as an open square. Built once on the GPU when the layers are up (no download, no read-back):
//   1. the city from above, 2 m texels: ground, thin decks (bridges, tracks), solid blocks (buildings), tree crowns
//   2. per texel the horizon in 12 directions → cos²-weighted visibility at three heights above the ground
//   3. copied into one RGBA16F texture shared by every standard material (read by lights_fragment_maps, chunks.js):
//      R ground height − Y0, G/B/A visibility at +0.5 / +6 / +18 m; roofs and decks: B and A are chosen so that the
//      interpolated value is right on the roof or the deck itself. In a room (rooms.js) G and B are −1: the light of the room instead of the sky's
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { roomEdges } from './rooms.js';

const HX = 1250, HZ = 1500, W = 1250, H = 1500; // half extents (m), texels; row 0 = south
const Y0 = 450, NONE = -999; // heights are stored minus Y0 (half floats: ≤ 0.125 m steps)
const STRIPS = 10; // the horizon pass is spread over this many frames

const placeholder = new Uint16Array([0, 1, 1, 1].map((v) => THREE.DataUtils.toHalfFloat(v))); // open sky everywhere
export const skyVisTexture = new THREE.DataTexture(placeholder, 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
skyVisTexture.name = 'sky-visibility';
skyVisTexture.clone = function () { return this; }; // cloneUniforms() must hand out this very object
skyVisTexture.magFilter = skyVisTexture.minFilter = THREE.LinearFilter;
skyVisTexture.needsUpdate = true;
for (const k of ['standard', 'physical']) THREE.ShaderLib[k].uniforms.uSkyVis = { value: skyVisTexture };

export const SKY_VIS_PARS = /* glsl */`
#if defined( STANDARD ) && defined( USE_FOG )
uniform sampler2D uSkyVis;
float skyVisibility( vec3 wp, vec3 wn ) { // < 0: in a room, −1 all of its light
	vec2 q = wp.xz + wn.xz * 2.4; // walls: look at the street in front, not into the building
	vec4 s = texture2D( uSkyVis, vec2( q.x + ${HX}.0, ${HZ}.0 - q.y ) / vec2( ${2 * HX}.0, ${2 * HZ}.0 ) );
	float h = wp.y - ${Y0}.0 - s.r;
	float v = h < 6.0 ? mix( s.g, s.b, max( h, 0.0 ) / 6.0 ) : h < 18.0 ? mix( s.b, s.a, ( h - 6.0 ) / 12.0 ) : mix( s.a, 1.0, min( ( h - 18.0 ) / 20.0, 1.0 ) );
	if ( v < 0.0 ) return max( v, - 1.0 ) * ( 1.0 - smoothstep( 0.5, 1.5, - h ) ); // (not what lies under its floor)
	v = clamp( v * 1.08, 0.0, 1.0 ) * ( 1.0 - 0.7 * smoothstep( 2.0, 4.5, - h ) ); // below the ground: tunnels
	vec2 e = smoothstep( vec2( ${HX}.0, ${HZ}.0 ), vec2( ${HX - 50}.0, ${HZ - 50}.0 ), abs( wp.xz ) );
	return mix( 1.0, v, e.x * e.y );
}
#endif
`;

// what the top-down passes draw, one channel each (MAX blending keeps the highest surface, no depth buffer needed)
const PASSES = [
  { re: /^layer:terrain$/, mask: [1, 0, 0, 0] },
  { re: /^layer:(roads|rail|metro)$/, mask: [0, 1, 0, 0] },
  { re: /^layer:(buildings|walls|hero.*|landmarks)$/, mask: [0, 0, 1, 0] },
];
const MAX_BLEND = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false };
const CAM_Y = 900;

const HEIGHT_VERT = /* glsl */`
#include <common>
#include <batching_pars_vertex>
varying float vH;
void main() {
	#include <batching_vertex>
	#include <begin_vertex>
	#include <project_vertex>
	vH = ${CAM_Y - Y0}.0 + mvPosition.z; // the camera looks straight down
}`;
const HEIGHT_FRAG = /* glsl */`
uniform vec4 uMask;
varying float vH;
void main() { gl_FragColor = mix( vec4( ${NONE}.0 ), vec4( vH ), uMask ); }`;

// a crown from above: a dome over the disc
const CROWN_VERT = /* glsl */`
attribute vec4 aCrown; // x, z, radius, height
attribute float aBase;
varying vec2 vP;
varying vec2 vY;
void main() {
	vP = position.xy;
	vY = vec2( aBase - ${Y0}.0, aCrown.w );
	gl_Position = vec4( ( aCrown.x + position.x * aCrown.z ) / ${HX}.0, - ( aCrown.y + position.y * aCrown.z ) / ${HZ}.0, 0.0, 1.0 );
}`;
const CROWN_FRAG = /* glsl */`
varying vec2 vP;
varying vec2 vY;
void main() {
	float r2 = dot( vP, vP );
	if ( r2 > 1.0 ) discard;
	gl_FragColor = vec4( vec3( ${NONE}.0 ), vY.x + vY.y * ( 0.55 + 0.4 * sqrt( 1.0 - r2 ) ) );
}`;

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
export const HORIZON_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tTop;
#if ROOMS > 0
uniform vec3 uEdges[ ROOMS * 4 ];
uniform float uLight[ ROOMS ];
#endif
varying vec2 vUv;
const float LEAF = 0.55; // share of the skylight a crown lets through
float cos2( float t ) { return 1.0 / ( 1.0 + t * t ); }
void main() {
	vec4 c0 = texture2D( tTop, vUv );
	float g = c0.r > -500.0 ? c0.r : max( c0.g, ${(372 - Y0).toFixed(1)} );
	bool deck = c0.g > g + 1.5;
	float roof = max( c0.b, deck ? c0.g : ${NONE}.0 ); // the surface above the ground at this texel, if any
	vec4 y = vec4( g + 0.5, g + 6.0, g + 18.0, max( roof, g ) + 0.5 );
	vec4 vis = vec4( 0.0 );
	for ( int a = 0; a < 12; a ++ ) {
		float ph = ( float( a ) + 0.5 ) * 0.5235988;
		vec2 dir = vec2( cos( ph ), sin( ph ) ) / vec2( ${2 * HX}.0, ${2 * HZ}.0 );
		vec4 t = vec4( 0.0 ), k = vec4( 0.0 ), lid = vec4( 1e4 );
		vec4 under = deck ? step( y, vec4( c0.g - 0.6 ) ) : vec4( 0.0 ); // still under the deck in this direction
		float d = 2.0;
		for ( int i = 0; i < 14; i ++ ) {
			vec4 c = texture2D( tTop, vUv + dir * d );
			t = max( t, ( max( c.r, c.b ) - y ) / d );
			k = max( k, ( c.a - y ) / d );
			under *= step( y, vec4( c.g - 0.6 ) );
			lid = mix( lid, min( lid, ( c.g - y ) / d ), under );
			d *= 1.32;
		}
		for ( int j = 0; j < 4; j ++ ) {
			float solid = cos2( t[ j ] ), leaf = cos2( max( t[ j ], k[ j ] ) );
			float v = mix( leaf, solid, LEAF );
			if ( deck && y[ j ] < c0.g - 0.6 ) v = max( v - cos2( lid[ j ] ), 0.0 ); // a deck overhead: light comes in under its edge
			vis[ j ] += v;
		}
	}
	vis /= 12.0;
	#if ROOMS > 0
	vec3 at = vec3( ( vUv.x * 2.0 - 1.0 ) * ${HX}.0, ( 1.0 - vUv.y * 2.0 ) * ${HZ}.0, - 1.0 );
	for ( int r = 0; r < ROOMS; r ++ ) {
		float m = 1e3; // metres inside
		for ( int e = 0; e < 4; e ++ ) m = min( m, dot( uEdges[ r * 4 + e ], at ) );
		vis.xy = mix( vis.xy, vec2( - uLight[ r ] ), clamp( m * 0.5 + 0.5, 0.0, 1.0 ) );
	}
	#endif
	float hr = roof - g;
	if ( hr > 1.0 ) { // on the roof or deck the interpolation must give its own visibility
		if ( hr < 9.0 ) { vis.y = mix( vis.w, vis.y, smoothstep( 7.0, 9.0, hr ) ); vis.z = 1.0; if ( hr < 6.0 ) vis.y = max( vis.y, ( vis.w - vis.x * ( 1.0 - hr / 6.0 ) ) * 6.0 / hr ); }
		else if ( hr < 18.0 ) { float f = ( hr - 6.0 ) / 12.0; vis.z = max( vis.z, ( vis.w - vis.y * ( 1.0 - f ) ) / f ); }
		else { float f = min( ( hr - 18.0 ) / 20.0, 0.95 ); vis.z = max( vis.z, ( vis.w - f ) / ( 1.0 - f ) ); }
	}
	gl_FragColor = vec4( g, min( vis.xyz, vec3( 8.0 ) ) );
}`;

/**
 * Draw the city from above into an RGBA16F target: ground, decks, blocks, crowns (heights − Y0). Returns a function to
 * call once per frame; it gives the target when done. A frame draws at most BATCH bytes of vertices: nearly all of them
 * reach the GPU here for the first time, and the whole city at once is a 200-1000 ms freeze.
 */
const BATCH = 8e6, BATCH_MESHES = 60, ONLY = 30; // a layer nobody else uses
function renderTops({ renderer, scene, layers, warm }) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
  const cam = new THREE.OrthographicCamera(-HX, HX, HZ, -HZ, 1, CAM_Y - 200);
  cam.position.set(0, CAM_Y, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const mat = new THREE.ShaderMaterial({ vertexShader: HEIGHT_VERT, fragmentShader: HEIGHT_FRAG, uniforms: { uMask: { value: new THREE.Vector4() } }, side: THREE.DoubleSide, ...MAX_BLEND });
  mat.name = 'sky:tops';
  // the meshes of each pass, cut into batches
  const batches = [];
  const sizeOf = (g) => [...Object.values(g.attributes), g.index].reduce((n, a) => n + (a?.array?.byteLength ?? 0), 0);
  for (const { re, mask } of PASSES) {
    let batch = null, bytes = 0;
    for (const root of scene.children) {
      if (!root.visible || !re.test(root.name)) continue;
      root.traverseVisible((o) => {
        if (!o.isMesh || !o.geometry || !(cam.layers.mask & (warm?.maskOf(o) ?? o.layers.mask))) return;
        const n = sizeOf(o.geometry);
        if (!batch || bytes + n > BATCH || batch.meshes.length >= BATCH_MESHES) { batches.push((batch = { mask, meshes: [], geometries: [], ranges: [] })); bytes = 0; }
        batch.meshes.push(o); batch.geometries.push(o.geometry); batch.ranges.push({ ...o.geometry.drawRange }); bytes += n;
      });
    }
  }
  cam.layers.set(ONLY);
  const trees = layers?.trees?.list;
  let crowns = null;
  if (trees?.length) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(new Float32Array(trees.flatMap((t) => [t.x, t.z, Math.max(t.radius, 1.2), t.height])), 4));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(trees.map((t) => t.y)), 1));
    geo.instanceCount = trees.length;
    crowns = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: CROWN_VERT, fragmentShader: CROWN_FRAG, side: THREE.DoubleSide, ...MAX_BLEND }));
    crowns.material.name = 'sky:crowns';
    crowns.frustumCulled = false;
  }
  const where = new THREE.Scene(); // the lights are on other layers: these passes see none
  where.fog = scene.fog;
  const linked = warm ? [warm.precompile(batches.flatMap((b) => b.meshes), { material: mat, target: rt, where }), crowns && warm.precompile([crowns], { target: rt, where: new THREE.Scene() })] : [];
  // a scene of its own: rendering the real one without its lights would leave the next shadow pass with other programs
  const own = new THREE.Scene();
  own.fog = scene.fog;
  own.overrideMaterial = mat;
  own.matrixWorldAutoUpdate = false;
  let step = 0;
  return () => {
    if (linked.some((l) => l && !l.ready)) return null;
    const { autoClear } = renderer, sm = renderer.shadowMap, shadow = [sm.autoUpdate, sm.needsUpdate];
    sm.autoUpdate = sm.needsUpdate = false;
    try {
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      if (step === 0) { const gl = renderer.getContext(); gl.clearBufferfv(gl.COLOR, 0, [NONE, NONE, NONE, NONE]); } // (setClearColor would multiply by alpha)
      const batch = batches[step++];
      if (batch) {
        const masks = batch.meshes.map((o) => o.layers.mask), geometries = batch.meshes.map((o) => o.geometry), ranges = batch.geometries.map((g) => ({ ...g.drawRange })), shown = batch.meshes.map((o) => o.visible), culled = batch.meshes.map((o) => o.frustumCulled);
        batch.meshes.forEach((o, i) => { o.visible = true; o.frustumCulled = false; o.layers.set(ONLY); o.geometry = batch.geometries[i]; Object.assign(o.geometry.drawRange, batch.ranges[i]); }); // all of each mesh; terrain and roads change their detail meanwhile
        own.children = batch.meshes; // not add(): they stay where they are
        mat.uniforms.uMask.value.fromArray(batch.mask);
        mat.uniformsNeedUpdate = true;
        try { renderer.render(own, cam); } finally {
          batch.meshes.forEach((o, i) => { o.layers.mask = masks[i]; Object.assign(o.geometry.drawRange, ranges[i]); o.geometry = geometries[i]; o.visible = shown[i]; o.frustumCulled = culled[i]; });
          own.children = [];
        }
      } else if (crowns) {
        const one = new THREE.Scene();
        one.add(crowns);
        cam.layers.set(0);
        renderer.render(one, cam);
      }
    } finally { // whatever happens in there: without this the town had no shadows from then on
      renderer.autoClear = autoClear;
      [sm.autoUpdate, sm.needsUpdate] = shadow;
    }
    if (step <= batches.length) return null;
    mat.dispose(); crowns?.geometry.dispose(); crowns?.material.dispose();
    return rt;
  };
}

/**
 * Build the map over a few frames: call the returned function once per frame until it says true.
 * Until then every material sees the open sky.
 */
export function createSkyVisibility(ctx) {
  const { renderer } = ctx;
  let step = 0, city = null, tops = null, out = null, quad = null, mat = null, linked = null;
  const free = () => { tops?.dispose(); out?.dispose(); mat?.dispose(); quad?.dispose(); tops = out = mat = quad = null; };
  /** Before the layers' first update: list what is there now (they change their detail with the camera from then on). */
  next.prepare = () => { city ??= renderTops(ctx); };
  return next;
  function next() {
    if (step > STRIPS) return true;
    const target = renderer.getRenderTarget(), { autoClear } = renderer;
    try {
      if (step === 0) {
        city ??= renderTops(ctx);
        tops ??= city();
        if (!tops) return false;
        out = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false });
        const rooms = roomEdges(ctx.layers);
        mat = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: HORIZON_FRAG, defines: { ROOMS: rooms.light.length }, uniforms: { tTop: { value: tops.texture }, uEdges: { value: rooms.edges.map((e) => new THREE.Vector3(...e)) }, uLight: { value: rooms.light } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
        mat.name = 'sky:horizon';
        quad = new FullScreenQuad(mat);
        linked = ctx.warm?.precompile([quad._mesh], { target: out, where: new THREE.Scene() });
      } else if (linked && !linked.ready) {
        return false;
      } else {
        const rows = H / STRIPS;
        out.scissor.set(0, (step - 1) * rows, W, rows);
        out.scissorTest = true;
        renderer.autoClear = false;
        renderer.setRenderTarget(out);
        quad.render(renderer);
        if (step === STRIPS) {
          skyVisTexture.dispose();
          skyVisTexture.image = { data: null, width: W, height: H };
          skyVisTexture.source.dataReady = false; // allocate only: the pixels come from the render target
          skyVisTexture.needsUpdate = true;
          renderer.copyTextureToTexture(out.texture, skyVisTexture);
          free();
        }
      }
      step++;
    } catch (err) {
      console.warn('[sky] no sky visibility map', err);
      free();
      step = STRIPS + 1;
    } finally {
      renderer.setRenderTarget(target);
      renderer.autoClear = autoClear;
    }
    return step > STRIPS;
  };
}

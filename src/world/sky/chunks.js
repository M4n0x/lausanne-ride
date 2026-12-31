// Global shader chunks owned by the sky layer: aerial perspective (replaces three's fog) and the cascaded sun.
// Owner: sky agent. Node-safe (strings only); `installSkyChunks(THREE, …)` patches THREE.ShaderChunk.
//
// Aerial perspective — every material that includes the fog chunks shares one atmosphere:
//   fog_pars_vertex / fog_vertex     vFogDepth (kept for custom code) + vFogRay = world-space camera→vertex vector
//   tonemapping_fragment             remembers the linear HDR colour (skyApHdr) before tone mapping
//   fog_pars_fragment                constants of the scattering model + skyAerial()
//   fog_fragment                     colour·T + Lin in linear HDR, then tone mapping + output encoding again
// so the haze is applied in scene-referred light whether the frame goes straight to the canvas (tone mapping in
// the material) or into a post-processing target (linear, OutputPass tone maps). Shaders that include
// fog_fragment without tonemapping_fragment (custom ShaderMaterials) get the haze on their output colour.
// `scene.fog` must stay a THREE.FogExp2: its `density` is the lake-haze extinction at the water (1/m) and is
// read at runtime; its colour is the display-space horizon colour (legacy consumers).
//
// Cascaded sun — the sky layer adds SKY_CASCADES DirectionalLights with identical colour/direction and nested
// shadow boxes. lights_fragment_begin treats them as ONE sun: per fragment the finest cascade whose box contains
// the point is sampled (blended into the next one near its border), then RE_Direct runs once.

import { SKY_VIS_PARS } from './visibility.js';
import { ROOM_MIRROR, roomGlsl } from './rooms.js';
export const SKY_CASCADES = 3;

const f = (x) => {
  const s = Number(x).toPrecision(7);
  return s.includes('.') || s.includes('e') ? s : `${s}.0`;
};
const vec3 = (a) => `vec3(${f(a[0])}, ${f(a[1])}, ${f(a[2])})`;

/**
 * GLSL of the aerial-perspective model. `c` = { sunDir, sunE (light units), msE (light units), A (ATMO) }.
 * Defines skyAerial(color, ray) (ray = world camera→point vector, metres) and skyAerialParts(ray, out T, out L).
 * No dependency on three's <common> (custom shaders may include the fog chunks without it).
 */
export function aerialGlsl(c) {
  const A = c.A;
  return /* glsl */`
const vec3 SKY_BR = ${vec3(A.rayleigh.map((v) => v / 1000))};
const float SKY_HR = ${f(A.rayleighH * 1000)};
const float SKY_BMS = ${f(A.mieScattering / 1000)};
const float SKY_BME = ${f(A.mieExtinction / 1000)};
const float SKY_HM = ${f(A.mieH * 1000)};
const float SKY_G = ${f(A.mieG)};
const float SKY_HH = ${f(A.lakeHazeH)};
const float SKY_H0 = ${f(A.lakeHazeBase)};
const float SKY_HALB = ${f(A.lakeHazeAlbedo)};
const float SKY_HAZE_DEFAULT = ${f(A.lakeHaze)};
const vec3 SKY_SUN_DIR = ${vec3(c.sunDir)};
const vec3 SKY_SUN_E = ${vec3(c.sunE)};
const vec3 SKY_MS_E = ${vec3(c.msE)};
float skyLayer( float h0, float h1, float d, float H, float base ) {
  float lo = min( h0, h1 ), hi = max( h0, h1 );
  float x = ( hi - lo ) / H;
  float a = exp( min( 30.0, - ( lo - base ) / H ) );
  return d * a * ( x < 1e-4 ? 1.0 - 0.5 * x : ( 1.0 - exp( - x ) ) / x );
}
void skyAerialParts( vec3 ray, float haze, out vec3 T, out vec3 L ) {
  float d = length( ray );
  T = vec3( 1.0 ); L = vec3( 0.0 );
  if ( d < 0.5 ) return;
  vec3 v = ray / d;
  float h0 = cameraPosition.y, h1 = cameraPosition.y + ray.y;
  vec3 tR = SKY_BR * skyLayer( h0, h1, d, SKY_HR, 0.0 );
  float iM = skyLayer( h0, h1, d, SKY_HM, 0.0 );
  float iH = skyLayer( h0, h1, d, SKY_HH, SKY_H0 );
  float tMs = SKY_BMS * iM + haze * iH * SKY_HALB;
  float tMe = SKY_BME * iM + haze * iH;
  vec3 tau = tR + tMe;
  T = exp( - tau );
  float nu = dot( v, SKY_SUN_DIR );
  float pR = 0.05968310 * ( 1.0 + nu * nu );
  float g2 = SKY_G * SKY_G;
  float pM = 0.1193662 * ( 1.0 - g2 ) / ( 2.0 + g2 ) * ( 1.0 + nu * nu ) / pow( max( 1e-6, 1.0 + g2 - 2.0 * SKY_G * nu ), 1.5 );
  vec3 S = ( tR * pR + tMs * pM ) * SKY_SUN_E + ( tR + tMs ) * SKY_MS_E;
  L = S * ( 1.0 - T ) / max( tau, vec3( 1e-9 ) );
}
vec3 skyAerial( vec3 color, vec3 ray, float haze ) {
  vec3 T, L;
  skyAerialParts( ray, haze, T, L );
  return color * T + L;
}`;
}

const FOG_PARS_VERTEX = /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogRay;
#endif
`;

const FOG_VERTEX = /* glsl */`
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif
`;

function fogParsFragment(c) {
  return /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
		#define SKY_HAZE fogDensity
	#else
		uniform float fogNear;
		uniform float fogFar;
		#define SKY_HAZE SKY_HAZE_DEFAULT
	#endif
	${aerialGlsl(c)}
#endif
`;
}

const FOG_FRAGMENT = /* glsl */`
#ifdef USE_FOG
	#ifdef SKY_AP_HDR
		vec4 skyApOut = vec4( skyAerial( skyApHdr, vFogRay, SKY_HAZE ), gl_FragColor.a );
		#if defined( TONE_MAPPING )
			skyApOut.rgb = toneMapping( skyApOut.rgb );
		#endif
		gl_FragColor = linearToOutputTexel( skyApOut );
	#else
		gl_FragColor.rgb = skyAerial( gl_FragColor.rgb, vFogRay, SKY_HAZE );
	#endif
#endif
`;

const TONEMAPPING_FRAGMENT = /* glsl */`
#if defined( USE_FOG ) && ! defined( SKY_AP_HDR )
	#define SKY_AP_HDR
	vec3 skyApHdr = gl_FragColor.rgb;
#endif
#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif
`;

/** Directional-light block of lights_fragment_begin with the cascaded sun (lights 0..n-1 = one sun). */
function cascadedDirectional(original, n) {
  // body of three's per-light loop, reused for any extra directional light (index ≥ n)
  const loopStart = original.indexOf('#pragma unroll_loop_start');
  const loopEnd = original.indexOf('#pragma unroll_loop_end');
  const loop = original.slice(loopStart, loopEnd + '#pragma unroll_loop_end'.length);
  const extraLoop = loop.replace(/for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \)/, `for ( int i = ${n}; i < NUM_DIR_LIGHTS; i ++ )`);
  if (extraLoop === loop) return null;
  return /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )

	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif

	#if NUM_DIR_LIGHT_SHADOWS >= ${n}

		// sky: cascaded sun — lights 0..${n - 1} share colour and direction, each has its own shadow box
		directionalLight = directionalLights[ 0 ];
		getDirectionalLightInfo( directionalLight, directLight );

		#if defined( USE_SHADOWMAP )
		if ( directLight.visible && receiveShadow ) {
			float skyRem = 1.0;
			float skyAcc = 0.0;
			vec3 skySc;
			vec2 skyEd;
			float skyW;
			#pragma unroll_loop_start
			for ( int i = 0; i < ${n}; i ++ ) {
				skySc = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
				skyEd = min( skySc.xy, 1.0 - skySc.xy );
				skyW = smoothstep( 0.0, 0.08, min( skyEd.x, skyEd.y ) ) * step( skySc.z, 1.0 );
				if ( skyRem > 0.001 && skyW > 0.0 ) {
					directionalLightShadow = directionalLightShadows[ i ];
					skyAcc += skyRem * skyW * getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
					skyRem *= 1.0 - skyW;
				}
			}
			#pragma unroll_loop_end
			directLight.color *= skyAcc + skyRem;
		}
		#endif

		#ifdef SKY_FACE
			directLight.color *= smoothstep( - 0.2, 0.0, dot( SKY_FACE, directLight.direction ) );
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );

		${extraLoop}

	#else

		${loop}

	#endif

#endif
`;
}

/** GLSL of the camera curve (math.js cameraCurve) as three's CustomToneMapping. */
export function cameraCurveGlsl(P) {
  return /* glsl */`vec3 CustomToneMapping( vec3 color ) {
	// sky layer: camera curve — hue-preserving contrast + saturation, PBR Neutral shoulder without its toe
	color = max( color * toneMappingExposure, vec3( 0.0 ) );
	float L = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	float Lc = 0.18 * pow( max( L, 1e-6 ) / 0.18, ${f(P.contrast)} );
	color *= Lc / max( L, 1e-6 );
	color = max( vec3( Lc ) + ( color - vec3( Lc ) ) * ${f(P.saturation)}, vec3( 0.0 ) );
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < ${f(P.shoulderStart)} ) return color;
	float d = 1.0 - ${f(P.shoulderStart)};
	float t = ( peak - ${f(P.shoulderStart)} ) / d;
	float newPeak = ${f(P.shoulderStart)} + d * t / pow( 1.0 + pow( t, ${f(P.shoulderPower ?? 1)} ), ${f(1 / (P.shoulderPower ?? 1))} );
	color *= newPeak / peak;
	float g = 1.0 - 1.0 / ( ${f(P.desaturation)} * ( peak - newPeak ) + 1.0 );
	return min( mix( color, vec3( newPeak ), g ), vec3( 1.0 ) );
}`;
}

let installed = null;

/**
 * Ambient light in the city. The environment map only knows the open sky (blue) and an average sunlit ground, so per
 * fragment:
 *   skylight × sky visibility (visibility.js): a road in shade is lit by the blue zenith and turns blue, as in photos;
 *   + sunlight bounced off the ground (walls, soffits) and off the façades around (streets): warm-neutral. That is why
 *     a shaded wall stays neutral next to a blue road.
 * `bounce` = { floor, wall, ground }: skylight left where no sky is visible; light of the sunlit town in light units.
 * `bounce.low`: the share of it left under a lower sun (per channel).
 * Fitted to sun/shade pairs measured in 20 photos of Lausanne (w15). Returns null when three's chunk changed shape.
 */
export function cityAmbient(original, bounce) {
  const re = /irradiance \+= getIBLIrradiance\( geometryNormal \);/;
  if (!re.test(original)) return null;
  return ('float skyOpen = 1.0, skyRoom = 0.0;\n' + original).replace(/radiance \+= iblRadiance;/, `radiance += mix( iblRadiance * skyOpen, ${vec3(ROOM_MIRROR)}, skyRoom );`).replace(re, `vec3 skyIblIrr = getIBLIrradiance( geometryNormal );
			#if defined( STANDARD ) && defined( USE_FOG )
			vec3 skyN = inverseTransformDirection( geometryNormal, viewMatrix );
			float skyV = skyVisibility( cameraPosition + vFogRay, skyN );
			#else
			vec3 skyN = vec3( 0.0, 1.0, 0.0 );
			float skyV = 1.0;
			#endif
			skyRoom = clamp( - skyV, 0.0, 1.0 ); // in a room (rooms.js): its light instead of all this
			skyV = max( skyV, 0.0 );
			skyOpen = mix( 0.35, 1.0, skyV );
			float skyWalls = ( 1.0 - skyV ) * mix( 0.3, 1.0, skyV ); // façades around: none on a wide square, unlit in an alley
			float skyFloor = ( 0.5 - 0.5 * skyN.y ) * mix( 0.45, 1.0, skyV ); // the ground, as walls and soffits see it
			irradiance += mix( skyIblIrr * mix( ${f(bounce.floor)}, 1.0, skyV ) + ( ${f(bounce.wall)} * skyWalls + ${f(bounce.ground)} * skyFloor ) * ${vec3(BOUNCE_TINT.map((t, i) => t * (bounce.low?.[i] ?? 1)))}, ${roomGlsl('skyN')}, skyRoom );`);
}

/** Thin sheets one sees from either side (a material with `defines.THIN`): before the map is asked for a shadow three.js takes a step off the face, along its normal. On the back of a sheet
 *  that step leads through it, into its own shadow; here it goes towards the sun on both sides (the first two rows of the shadow's matrix are its right and its up, their cross product points
 *  to the sun, whichever way the depth is counted). What looks down keeps its step: the sun never comes from below, and above the roof it would find light. Rounded bodies keep their normal:
 *  where it turns away from the sun, the two steps would cancel each other out. */
export function thinShadow(original) {
  const step = (k) => `shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * ${k}directionalLightShadows[ i ].shadowNormalBias, 0 );`, row = (c) => `vec3( ${[0, 1, 2].map((q) => `directionalShadowMatrix[ i ][ ${q} ].${c}`).join(', ')} )`;
  if (!original.includes(step(''))) return null;
  return original.replace(step(''), `#ifdef THIN\n\t\t\t${step(`( shadowWorldNormal.y > - 0.5 && dot( shadowWorldNormal, cross( ${row('x')}, ${row('y')} ) ) < 0.0 ? - 1.0 : 1.0 ) * `)}\n\t\t\t#else\n\t\t\t${step('')}\n\t\t\t#endif`);
}

/** Colour of the town's bounce light (luminance 1): sunlight off molasse, limestone and cream plaster. */
export const BOUNCE_TINT = [1.1, 0.99, 0.86];

/**
 * Patch THREE.ShaderChunk. Call before any material compiles. Returns the original chunks (for tests/dispose).
 * `c` = aerial constants (see aerialGlsl).
 */
export function installSkyChunks(THREE, c, { cascades = SKY_CASCADES, curve = null, bounce = { floor: 0.12, wall: 0.95, ground: 0.55 } } = {}) {
  const SC = THREE.ShaderChunk;
  if (!installed) {
    installed = {};
    for (const k of ['fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment', 'tonemapping_fragment', 'tonemapping_pars_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'shadowmap_vertex', 'normal_fragment_begin']) installed[k] = SC[k];
  }
  if (curve) {
    const tp = installed.tonemapping_pars_fragment;
    const re = /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/;
    if (re.test(tp)) SC.tonemapping_pars_fragment = tp.replace(re, cameraCurveGlsl(curve));
  }
  SC.fog_pars_vertex = FOG_PARS_VERTEX;
  SC.fog_vertex = FOG_VERTEX;
  SC.fog_pars_fragment = fogParsFragment(c) + SKY_VIS_PARS;
  SC.fog_fragment = FOG_FRAGMENT;
  SC.tonemapping_fragment = TONEMAPPING_FRAGMENT;
  const ambient = cityAmbient(installed.lights_fragment_maps, bounce);
  SC.lights_fragment_maps = ambient ?? installed.lights_fragment_maps;
  const thin = thinShadow(installed.shadowmap_vertex);
  SC.shadowmap_vertex = thin ?? installed.shadowmap_vertex;
  // a face turned away from the sun has no sunlit bumps: at the corner of a wall the shadow map lets a few centimetres of light through, and every joint of the brick there glittered
  SC.normal_fragment_begin = installed.normal_fragment_begin.replace(/vec3 nonPerturbedNormal = normal;/, '$&\n#ifdef USE_NORMALMAP_TANGENTSPACE\n#define SKY_FACE nonPerturbedNormal\n#endif\n');
  let csm = false;
  const orig = installed.lights_fragment_begin;
  const a = orig.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = orig.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a >= 0 && b > a) {
    const block = orig.slice(a, b);
    const repl = cascadedDirectional(block, cascades);
    if (repl) { SC.lights_fragment_begin = orig.slice(0, a) + repl + '\n' + orig.slice(b); csm = true; }
  }
  return { csm, ambient: !!ambient, thin: !!thin, originals: installed };
}

export { FOG_PARS_VERTEX, FOG_VERTEX, FOG_FRAGMENT, TONEMAPPING_FRAGMENT, fogParsFragment, cascadedDirectional };

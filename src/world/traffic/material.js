// One physically based material for every vehicle part (so all cars fit in one BatchedMesh draw call).
// Per-vertex attributes choose the surface: `color` (base colour, or AO/dirt for paint) and
// `pbr` = (roughness, metalness, paintMask, lampCode). Per-instance batching colour = paint:
//   rgb = paint colour (r + 2 when metallic), a = state: 1 parked (lamps off), 0.66 driving (DRL on),
//   0.33 braking (DRL + brake lights). Paint gets a clear coat; glass is dark and glossy and gets its look
//   from the sky reflection (scene.environment, set by the sky layer).
// pbr.z: 1 = paint (instance colour × AO, clear coat), 0.5 = fixed colour with clear coat (bus livery), 0 = plain.
// Buses: alpha = 2 × displayRow + state; pbr.w = 4 marks the LED destination display, lit from the display
// atlas row of that bus (createDisplayTexture). Close-up bus detail (createBusDetailTexture, layout BUS_TEX):
// pbr.w = 5 → window: dark glass + clear coat, the interior behind it emissive from the detail texture;
// pbr.w = 6 → body panel: paint / livery × detail texture (seams, grime).
import { ShaderChunk } from 'three';
import { BUS_TEX, PLATE_UV } from './format.js';
import { panelData, PANEL_VEC4 } from './models.js';

export const STATE_PARKED = 1, STATE_DRIVING = 0.66, STATE_BRAKING = 0.33;

/**
 * What a car's paint and glass reflect in a street (replaces the sky-only IBL lookup of this material): the sky
 * above a skyline of facades (the env map's horizon colour, darker, with sky-reflecting window rows), asphalt
 * below the horizon. Gives painted panels the dark-lower / bright-upper split and the horizon line of real cars.
 * The skyline is fixed in world azimuth, so reflections slide over the body as the car turns.
 */
/** panel gaps of the car types (models.js panelData), 4 vec4 per type, drawn anti-aliased in model space */
const PANEL_GLSL = /* glsl */`
#define PV ${PANEL_VEC4}
float pline( float d, float w ) {
  float aa = max( fwidth( d ), 1e-5 );
  return clamp( w / aa, 0.0, 1.0 ) * ( 1.0 - smoothstep( w, w + aa, abs( d ) ) );
}
float vehiclePanels( vec3 p, float code ) {
  int t = clamp( int( floor( code * 10.0 + 0.5 ) ) - 1, 0, 4 );
  vec4 A = uPanels[ t * PV ], B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  float x = abs( p.x ), y = p.y, z = p.z;
  const float G = 0.0032; // half gap (m)
  float m = 0.0;
  float flank = step( B.w - 0.17, x );
  float door = flank * step( B.z, y ) * step( y, B.y );
  m = max( m, door * pline( z - A.x, G ) );                                // front door, front edge
  m = max( m, door * pline( z - A.y, G ) );                                // B pillar
  m = max( m, door * pline( z - ( y < B.x ? A.w : A.z ), G ) );            // rear door, around the arch
  m = max( m, flank * step( B.z, y ) * pline( y - B.x, G ) * step( min( A.z, A.w ), z ) * step( z, max( A.z, A.w ) ) );
  float hy = B.y - 0.1;                                                    // door handle pockets
  float hz = max( step( A.y - 0.29, z ) * step( z, A.y - 0.09 ), step( A.z - 0.27, z ) * step( z, A.z - 0.07 ) );
  m = max( m, flank * 0.5 * hz * step( hy - 0.032, y ) * step( y, hy ) );
  m = max( m, flank * hz * pline( y - hy, G ) );
  float hoodX = B.w - 0.2;                                                 // bonnet shut lines
  m = max( m, step( C.y + 0.03, y ) * step( z, C.x ) * pline( x - hoodX, G ) );
  m = max( m, step( z, E.x + 0.45 ) * step( x, hoodX ) * pline( y - C.y, G ) );
  float tx = B.w - 0.17;                                                   // tailgate / boot lid
  m = max( m, step( min( E.w, C.z - 0.3 ), z ) * step( C.w, y ) * pline( x - tx, G ) );
  m = max( m, step( C.z - 0.25, z ) * step( x, tx ) * pline( y - C.w, G ) );
  m = max( m, E.y * step( C.z - 0.12, z ) * step( C.w, y ) * pline( p.x, G ) ); // van: rear door split
  m = max( m, ( 1.0 - E.y ) * flank * step( 0.0, p.x ) * pline( max( abs( z - E.z ) - 0.085, abs( y - B.x - 0.21 ) - 0.06 ), G * 0.8 ) ); // fuel flap
  return m * step( 0.05, code );
}
// lamps on car paint: x = lens coverage, y = 1 head / 0 tail, z = LED strip (lit part), w unused
float rbox( vec2 p, vec2 lo, vec2 hi, float r ) {           // signed distance to a rounded rectangle
  vec2 c = ( lo + hi ) * 0.5, h = ( hi - lo ) * 0.5 - r;
  vec2 q = abs( p - c ) - h;
  return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r;
}
float cover( float d ) { float aa = max( fwidth( d ), 1e-4 ); return 1.0 - smoothstep( -aa, aa, d ); }
// black trim on car paint: x = coverage, y = luminance, z = roughness, w = clear coat kept (glass) —
// grille with horizontal slats in a satin frame, a diamond mesh in the lower intake, black lower bumpers,
// and on vans the rear doors: two glazed windows with rubber seals, a handle and hinges
vec4 vehicleTrim( vec3 p, float code ) {
  int t = clamp( int( floor( code * 10.0 + 0.5 ) ) - 1, 0, 4 );
  vec4 B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ], F = uPanels[ t * PV + 4 ], H = uPanels[ t * PV + 6 ];
  float x = abs( p.x ), y = p.y, z = p.z;
  float on = step( 0.05, code );
  float ends = max( cover( z - ( E.x + 0.3 ) ), cover( ( C.z - 0.3 ) - z ) );
  float bumper = ends * cover( y - H.z );
  float nose = cover( z - ( E.x + 0.12 ) );
  float dG = rbox( vec2( x, y ), vec2( -H.x, F.x - 0.15 ), vec2( H.x, F.y - 0.04 ), 0.04 );
  float grille = nose * cover( dG );
  float dI = rbox( vec2( x, y ), vec2( -0.6, H.y - 0.17 ), vec2( 0.6, H.y - 0.04 ), 0.05 );
  float intake = nose * cover( dI );
  // slats (38 mm pitch) and mesh (30 mm), averaged out where they would alias
  float aa = clamp( fwidth( y ) * 30.0, 0.0, 1.0 );
  float fy = fract( ( y - F.x ) / 0.038 );
  float slat = mix( smoothstep( 0.08, 0.22, fy ) * ( 1.0 - smoothstep( 0.5, 0.64, fy ) ), 0.42, aa );
  vec2 mq = abs( fract( vec2( p.x + y, p.x - y ) / 0.03 ) - 0.5 );
  float mesh = mix( smoothstep( 0.32, 0.4, max( mq.x, mq.y ) ), 0.3, aa );
  float frame = grille * ( 1.0 - cover( dG + 0.014 ) );
  float lum = 0.028, rough = 0.72, keep = 0.0;
  lum = mix( lum, mix( 0.006, 0.055, slat ), grille ); rough = mix( rough, mix( 0.8, 0.38, slat ), grille );
  lum = mix( lum, 0.16, frame ); rough = mix( rough, 0.3, frame );
  lum = mix( lum, mix( 0.006, 0.04, mesh ), intake * ( 1.0 - grille ) );
  float cov = max( bumper, max( grille, intake ) );
  // van rear doors (E.y = van): windows, seals, handle, hinges
  float vanRear = E.y * step( C.z - 0.1, z );
  float dW = rbox( vec2( x, y ), vec2( 0.07, 1.22 ), vec2( B.w - 0.22, 1.76 ), 0.06 );
  float win = vanRear * cover( dW );
  float seal = vanRear * cover( dW - 0.018 ) * ( 1.0 - win );
  float handle = vanRear * cover( rbox( vec2( p.x, y ), vec2( 0.03, 1.0 ), vec2( 0.19, 1.05 ), 0.015 ) );
  float hinge = vanRear * max( cover( rbox( vec2( x, y ), vec2( B.w - 0.16, 0.55 ), vec2( B.w - 0.09, 0.64 ), 0.01 ) ),
                               cover( rbox( vec2( x, y ), vec2( B.w - 0.16, 1.5 ), vec2( B.w - 0.09, 1.59 ), 0.01 ) ) );
  float hw = max( handle, hinge );
  lum = mix( lum, 0.03, hw ); rough = mix( rough, 0.5, hw );
  lum = mix( lum, 0.01, seal ); rough = mix( rough, 0.85, seal );
  lum = mix( lum, 0.014, win ); rough = mix( rough, 0.04, win ); keep = max( keep, win );
  cov = max( cov, max( max( win, seal ), hw ) );
  return vec4( cov, lum, rough, keep ) * on;
}
// cabin seen through car glass (code 7 + 0.1 × type): light from the far windows, seat backs and headrests
// as silhouettes on two planes (front seats at the B pillar, rear bench ahead of the rear axle)
float seatMask( vec2 h, float yb ) {
  float x = abs( h.x );
  float rest = 1.0 - smoothstep( 0.0, 0.015, rbox( vec2( x, h.y ), vec2( 0.24, yb + 0.17 ), vec2( 0.5, yb + 0.38 ), 0.06 ) );
  float back = 1.0 - smoothstep( 0.0, 0.02, rbox( vec2( x, h.y ), vec2( 0.1, yb - 0.6 ), vec2( 0.66, yb + 0.12 ), 0.1 ) );
  return max( rest, back );
}
vec3 carInterior( vec3 p, vec3 d, float code ) {
  int t = clamp( int( floor( ( code - 7.0 ) * 10.0 + 0.5 ) ), 0, 4 );
  vec4 A = uPanels[ t * PV ], B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  float yb = B.y, hw = B.w - 0.12;
  // far side: where the ray leaves the cabin (side wall or rear / front glass), lit if above the belt line
  float tx = d.x != 0.0 ? ( sign( d.x ) * hw - p.x ) / d.x : 1e3;
  float tFar = max( 0.0, tx );
  float yFar = p.y + d.y * tFar;
  float far = smoothstep( yb - 0.05, yb + 0.12, yFar ) * ( 1.0 - smoothstep( yb + 0.75, yb + 0.95, yFar ) );
  float seat = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float zs = k == 0 ? A.y + 0.05 : E.z - 0.12;
    float ts = ( zs - p.z ) / ( abs( d.z ) > 1e-4 ? d.z : 1e-4 );
    if ( ts > 0.02 && ts < tFar + 0.5 ) {
      vec3 h = p + d * ts;
      if ( abs( h.x ) < hw ) seat = max( seat, seatMask( h.xy, yb ) );
    }
  }
  // dashboard top (a dark shelf from the windscreen base back ~0.55 m) and the steering wheel on the left
  float dash = 0.0;
  float yd = yb + 0.06;
  float td = ( yd - p.y ) / ( abs( d.y ) > 1e-4 ? d.y : -1e-4 );
  if ( td > 0.0 && td < tFar + 0.5 ) {
    vec3 h = p + d * td;
    dash = step( abs( h.x ), hw ) * step( C.x - 0.15, h.z ) * step( h.z, C.x + 0.55 );
  }
  float zw = C.x + 0.62;
  float tw = ( zw - p.z ) / ( abs( d.z ) > 1e-4 ? d.z : 1e-4 );
  if ( tw > 0.02 && tw < tFar + 0.5 ) {
    vec3 h = p + d * tw;
    float r = length( h.xy - vec2( -0.37, yb + 0.16 ) );
    dash = max( dash, 1.0 - smoothstep( 0.018, 0.026, abs( r - 0.17 ) ) );
  }
  float occ = max( seat, dash );
  return vec3( 0.045, 0.046, 0.048 ) * far * ( 1.0 - 0.85 * occ ) + vec3( 0.006 ) * occ + vec3( 0.002 );
}
vec4 vehicleLamps( vec3 p, float code, out vec2 lensDetail ) {
  int t = clamp( int( floor( code * 10.0 + 0.5 ) ) - 1, 0, 4 );
  vec4 B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  vec4 F = uPanels[ t * PV + 4 ], G = uPanels[ t * PV + 5 ];
  float x = abs( p.x ), y = p.y, z = p.z, hw = B.w;
  // tail: a lens across the rear corner, wrapping G.z m onto the flank; LED light guide below its top edge
  float dT = max( rbox( vec2( x, y ), vec2( G.y, F.z ), vec2( hw + 0.3, F.w ), 0.035 ), ( C.z - G.z ) - z );
  float tail = cover( dT ) * step( 0.05, code );
  float ledT = tail * ( 1.0 - smoothstep( 0.007, 0.015, abs( y - ( F.w - mix( 0.045, 0.14, G.w ) ) ) ) );
  // clear reverse-light chamber at the inner lower end of the tail lens, smoked border round the lens
  float rev = tail * cover( rbox( vec2( x, y ), vec2( G.y - 0.1, F.z - 0.1 ), mix( vec2( G.y + 0.11, F.z + 0.4 * ( F.w - F.z ) ), vec2( hw + 0.3, F.z + 0.22 * ( F.w - F.z ) ), G.w ), 0.02 ) );
  float rim = tail * ( 1.0 - cover( dT + 0.022 ) );
  // head: lens over the front corner (chrome reflector behind clear glass), DRL strip along its upper edge
  float dH = max( rbox( vec2( x, y ), vec2( G.x, F.x ), vec2( hw + 0.3, F.y ), 0.03 ), z - ( E.x + 0.3 ) );
  float head = cover( dH ) * step( 0.05, code );
  float ledH = head * ( 1.0 - smoothstep( 0.006, 0.013, abs( y - ( F.y - 0.028 ) ) ) );
  float isHead = step( 0.5, head );
  lensDetail = vec2( rev * ( 1.0 - ledT ), rim ) * ( 1.0 - isHead );
  return vec4( max( head, tail ), isHead, max( ledH, ledT ), 0.0 );
}
`;

const STREET_ENV = /* glsl */`
#ifdef ENVMAP_TYPE_PMREM
float vhash( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); }
vec3 streetReflection( vec3 dir, float rough ) {
  float mip = roughnessToMip( rough );
  vec3 sky = textureLod( envMap, envMapRotation * dir, mip ).rgb;
  vec3 hz = textureLod( envMap, envMapRotation * normalize( vec3( dir.x, 0.1, dir.z ) + 1e-4 ), roughnessToMip( max( rough, 0.55 ) ) ).rgb;
  float w = 0.008 + 0.7 * rough * rough;
  // skyline: ~30 buildings around, 6–28° high, soft edges between them
  float a = ( atan( dir.z, dir.x ) / 6.2831853 + 0.5 ) * 30.0;
  float i0 = floor( a ), f = fract( a );
  float e = clamp( w * 6.0, 0.03, 0.5 );
  float k = smoothstep( 1.0 - e, 1.0, f );
  float hA = vhash( i0 ), hB = vhash( mod( i0 + 1.0, 30.0 ) );
  float top = mix( 0.1 + 0.37 * hA * hA, 0.1 + 0.37 * hB * hB, k );
  float shade = mix( 0.2 + 0.22 * vhash( i0 + 7.1 ), 0.2 + 0.22 * vhash( mod( i0 + 1.0, 30.0 ) + 7.1 ), k );
  // window rows: glass in the facades reflects the sky
  float rows = smoothstep( 0.35, 0.65, fract( dir.y * 34.0 ) ) * smoothstep( 0.25, 0.5, fract( a * 4.0 ) ) * ( 1.0 - smoothstep( 0.0, 0.08, w ) );
  vec3 facade = hz * shade + sky * 0.22 * rows;
  vec3 ground = hz * 0.075;
  vec3 c = mix( ground, facade, smoothstep( -w, w, dir.y + 0.015 ) );
  c = mix( c, sky, smoothstep( top - w, top + w, dir.y ) );
  // street trees: dark green crowns over part of the skyline (what windscreens and bonnets catch most)
  float a2 = a * 0.6, j = floor( a2 ), fr = fract( a2 );
  float tree = step( 0.45, vhash( j + 13.7 ) );
  float crown = top + tree * ( 0.1 + 0.22 * vhash( j + 5.3 ) ) * sqrt( max( 0.0, sin( 3.14159 * fr ) ) );
  float inCrown = tree * smoothstep( top - w - 0.02, top + w, dir.y ) * ( 1.0 - smoothstep( crown - w - 0.03, crown + w + 0.03, dir.y ) );
  c = mix( c, hz * vec3( 0.2, 0.25, 0.17 ) + sky * 0.05, inCrown );
  return c * envMapIntensity;
}
#endif
`;

export function createVehicleMaterial(THREE, plateTexture, display = null, busTexture = null) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.035, map: plateTexture || null,
  });
  mat.name = 'traffic:vehicle';
  const uDisplay = { value: display?.texture ?? null }, uRows = { value: display?.rows ?? 1 };
  const uBusTex = { value: busTexture }, uInterior = { value: 0.55 };
  const panels = panelData(), uPanels = { value: Array.from({ length: panels.length / 4 }, (_, i) => new THREE.Vector4().fromArray(panels, 4 * i)) };
  mat.userData.display = { uDisplay, uRows };
  mat.userData.bus = { uBusTex, uInterior };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDisplay = uDisplay;
    shader.uniforms.uRows = uRows;
    shader.uniforms.uBusTex = uBusTex;
    shader.uniforms.uInterior = uInterior;
    shader.uniforms.uPanels = uPanels;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;\nvarying float vState;\nvarying float vRow;\nvarying vec3 vObj;\nvarying float vPanel;\nvarying vec3 vCamObj;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat4 mw = modelMatrix;
          #ifdef USE_BATCHING
          mw = mw * batchingMatrix;
          #endif
          // camera seen from the vehicle (model space; instance matrices are rotation + translation)
          vCamObj = transpose( mat3( mw ) ) * ( cameraPosition - ( mw * vec4( transformed, 1.0 ) ).xyz );
        }`)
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
        vObj = position;                       // model space: panel gaps are drawn from it
        vPanel = paintMix * color.b;           // 0.1 × (car type + 1) on body paint, 0 elsewhere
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
      .replace('#include <common>', `#include <common>
varying vec4 vPbr;
varying float vState;
varying float vRow;
varying vec3 vObj;
varying float vPanel;
varying vec3 vCamObj;
uniform sampler2D uDisplay;
uniform float uRows;
uniform sampler2D uBusTex;
uniform float uInterior;
uniform vec4 uPanels[${uPanels.value.length}];
${PANEL_GLSL}`)
      .replace('#include <envmap_physical_pars_fragment>', ShaderChunk.envmap_physical_pars_fragment
        .replace('vec3 getIBLRadiance(', `${STREET_ENV}\nvec3 getIBLRadiance(`)
        .replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
          'return streetReflection( reflectVec, roughness );\n\t\t\tvec4 envMapColor = vec4( 0.0 );'))
      .replace('#include <map_fragment>', /* glsl */`
        // panel gaps on car paint (computed for every fragment: derivatives need uniform control flow)
        vec2 lens;
        vec4 lamp = vehicleLamps(vObj, vPanel, lens);
        vec4 trim = vehicleTrim(vObj, vPanel);
        trim.x *= 1.0 - lamp.x;
        float panelMask = vehiclePanels(vObj, vPanel) * (1.0 - lamp.x) * (1.0 - trim.x);
        diffuseColor.rgb *= 1.0 - 0.82 * panelMask;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(trim.y), trim.x);
        // lamp lenses: deep red tail glass with a smoked rim and a clear reverse chamber, dark chrome head
        // reflector (all under the clear coat)
        vec3 tailCol = mix(vec3(0.11, 0.004, 0.004), vec3(0.2, 0.2, 0.21), lens.x) * (1.0 - 0.6 * lens.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(tailCol, vec3(0.3, 0.31, 0.32), lamp.y), lamp.x);
        #ifdef USE_MAP
        {
          float mcode = vPbr.w;
          vec2 puv = vMapUv;
          puv.y += step(puv.y, ${PLATE_UV.rows * PLATE_UV.rowH - 0.001}) * ${PLATE_UV.rowH} * mod(vRow, ${PLATE_UV.rows}.0); // plate number variant
          if (mcode > 5.5 && mcode < 6.5) diffuseColor *= texture2D(uBusTex, vMapUv);       // bus body detail
          else if (mcode < 4.5) diffuseColor *= texture2D(map, puv);                         // plates, decals (car glass uses uv for its frit)
        }
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(vPbr.x, trim.z, trim.x), 0.1, lamp.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vPbr.y, lamp.y, lamp.x);')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        {
          float driving = step(vState, 0.8);
          float braking = step(vState, 0.5);
          float code = vPbr.w;
          // car lamps (drawn on the paint): DRL strip when driving; tail glass glows a little, the LED guide more, all on braking
          totalEmissiveRadiance += lamp.y * lamp.z * vec3(1.0, 0.97, 0.93) * 1.6 * driving;
          totalEmissiveRadiance += (1.0 - lamp.y) * lamp.x * (1.0 - lens.x) * vec3(1.0, 0.012, 0.004) * ((0.015 + 0.3 * lamp.z) * driving + 0.75 * braking);
          // car glass: the cabin behind it, dim at the seats, brighter where the far windows let the street through
          #ifdef USE_ENVMAP
          if (code > 6.5 && code < 7.5) {
            float frit = 0.0;
            #ifdef USE_MAP
            frit = smoothstep(0.78, 0.95, vMapUv.x);   // black ceramic band round each pane (models.js glass uv)
            #endif
            vec3 irr = getIBLIrradiance(normal);
            totalEmissiveRadiance += carInterior(vObj, normalize(-vCamObj), code) * irr * (1.0 - frit);
            // glass: a stronger Fresnel street / sky reflection than the dielectric default (windscreens are raked
            // and catch the sky and the trees; read as glass, not matte paint)
            vec3 V = normalize(vViewPosition);
            float F = pow(1.0 - saturate(dot(normal, V)), 3.0);
            totalEmissiveRadiance += getIBLRadiance(V, normal, 0.03) * (0.2 + 0.65 * F) * (1.0 - 0.3 * frit);
          }
          #endif
          if (code > 0.5 && code < 1.5) totalEmissiveRadiance += vec3(1.0, 0.97, 0.93) * 1.6 * driving;
          else if (code > 1.5 && code < 2.5) totalEmissiveRadiance += vec3(1.0, 0.012, 0.004) * (0.1 * driving + 0.8 * braking); // kept low: brighter red desaturates to pink under the tone curve
          #ifdef USE_MAP
          else if (code > 3.5 && code < 4.5) {
            vec2 duv = vec2(vMapUv.x, (vRow + clamp(vMapUv.y, 0.02, 0.98)) / uRows);
            totalEmissiveRadiance += texture2D(uDisplay, duv).rgb * 2.4;
          }
          else if (code > 4.5 && code < 5.5) {
            // bus interior seen through tinted glass: lit by its own lights and the far windows, not by the sun
            totalEmissiveRadiance += texture2D(uBusTex, vMapUv).rgb * uInterior;
          }
          #endif
        }
      `)
      .replace('#include <lights_physical_fragment>', ShaderChunk.lights_physical_fragment
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * step(0.25, vPbr.z) * (1.0 - 0.9 * panelMask) * (1.0 - trim.x * (1.0 - trim.w));'));
  };
  mat.customProgramCacheKey = () => 'traffic-vehicle-v9';
  return mat;
}

/**
 * Swiss number plates atlas (canvas, layout format.js PLATE_UV): PLATE_UV.rows rows of numbers, each with a rear
 * wide 500 × 110 plate, a front 300 × 80 plate and a rear tall 300 × 160 plate; the tl decal on top; the rest white.
 * Our drawing of the Swiss format: white reflective plate, thin black border, black characters "VD 123 456"
 * (text fitted to the plate), the Swiss shield on the left and the Vaud shield (white over green, drawn as
 * plain shapes) on the right of the rear plates; the front plate carries no shields.
 */
const PLATE_NUMBERS = ['VD 418 273', 'VD 52 618', 'VD 307 941', 'VD 1 286', 'VD 664 015', 'VD 239 870', 'VD 75 432', 'VD 590 128'];

export function createPlateTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  const rect = ([u0, v0, u1, v1], dv = 0) => [u0 * S, (1 - v1 - dv) * S, (u1 - u0) * S, (v1 - v0) * S];
  const shield = (x, y, h, vaud) => {
    const w = h * 0.82;
    g.beginPath();
    g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h * 0.62);
    g.quadraticCurveTo(x + w, y + h * 0.9, x + w / 2, y + h);
    g.quadraticCurveTo(x, y + h * 0.9, x, y + h * 0.62);
    g.closePath();
    g.save(); g.clip();
    if (vaud) {
      g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h * 0.5);
      g.fillStyle = '#1d8a3c'; g.fillRect(x, y + h * 0.5, w, h * 0.5);
      g.fillStyle = '#8a8a8a'; g.fillRect(x + w * 0.18, y + h * 0.24, w * 0.64, h * 0.05); // the motto, as a grey line
    } else {
      g.fillStyle = '#d52b1e'; g.fillRect(x, y, w, h);
      g.fillStyle = '#ffffff';
      g.fillRect(x + w * 0.4, y + h * 0.2, w * 0.2, h * 0.52); g.fillRect(x + w * 0.2, y + h * 0.36, w * 0.6, h * 0.2);
    }
    g.restore();
    g.strokeStyle = '#222'; g.lineWidth = Math.max(1, h * 0.03); g.stroke();
    return w;
  };
  const text = (t, cx, cy, maxW, size) => {
    g.font = `600 ${size}px "Helvetica Neue", Arial, sans-serif`;
    const w = g.measureText(t).width, k = Math.min(1, maxW / w);
    g.save(); g.translate(cx, cy); g.scale(k, 1); g.fillText(t, 0, 0); g.restore();
  };
  const plate = (r, lines, shields) => {
    const [x, y, w, h] = r;
    g.fillStyle = '#f6f6f2'; g.fillRect(x, y, w, h);
    const lw = Math.max(1.5, h * 0.035);
    g.strokeStyle = '#141414'; g.lineWidth = lw; g.strokeRect(x + lw * 1.5, y + lw * 1.5, w - 3 * lw, h - 3 * lw);
    g.fillStyle = '#101010'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let x0 = x + w * 0.05, x1 = x + w * 0.95;
    if (shields) {
      const sh = h * (lines.length > 1 ? 0.34 : 0.56);
      const sy = lines.length > 1 ? y + h * 0.11 : y + (h - sh) / 2;
      const sw = shield(x + w * 0.05, sy, sh, false);
      shield(x + w * 0.95 - sw, sy, sh, true);
      if (lines.length === 1) { x0 += sw + w * 0.025; x1 -= sw + w * 0.025; }
    }
    const fs = lines.length > 1 ? h * 0.36 : h * 0.66;
    lines.forEach((t, i) => text(t, (x0 + x1) / 2, y + h * (lines.length > 1 ? (i === 0 ? 0.3 : 0.72) : 0.54), x1 - x0, fs));
  };
  for (let k = 0; k < PLATE_UV.rows; k++) {
    const dv = k * PLATE_UV.rowH, n = PLATE_NUMBERS[k % PLATE_NUMBERS.length];
    plate(rect(PLATE_UV.rear, dv), [n], true);
    plate(rect(PLATE_UV.front, dv), [n], false);
    plate(rect(PLATE_UV.tall, dv), ['VD', n.slice(3)], true);
  }
  // tl mark (our drawing: lowercase "tl" in white on the tl blue) for the bus sides
  {
    const [x, y, w, h] = rect(PLATE_UV.decal);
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

/**
 * Bus close-up detail (our drawing, BUS_TEX layout): body panels (seams, grime gradient, rain streaks; a
 * multiplier near 1), the interior behind the side windows (seat rows in tl blue moquette, yellow stanchions,
 * ceiling light strip, far-side windows) and the cab behind the windscreen. 1024² canvas, drawn once.
 */
export function createBusDetailTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const X = (u) => u * S, Y = (v) => (1 - v) * S;                    // texture v up, canvas y down
  const px = (m) => (m / BUS_TEX.LEN) * S;                            // metres along the bus → px
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);

  // ---- body panels
  {
    const B = BUS_TEX.body, top = Y(B.v1), bot = Y(B.v0), h = bot - top;
    const yv = (y) => bot - ((y - B.y0) / (B.y1 - B.y0)) * h;          // height (m) → canvas y
    g.fillStyle = '#ffffff'; g.fillRect(0, top, S, h);
    // grime: warm grey towards the sills and wheels, a little on the roof edge
    let gr = g.createLinearGradient(0, yv(0.3), 0, yv(1.15));
    gr.addColorStop(0, 'rgba(120,108,92,0.45)'); gr.addColorStop(0.35, 'rgba(140,130,116,0.15)'); gr.addColorStop(1, 'rgba(160,150,140,0)');
    g.fillStyle = gr; g.fillRect(0, yv(1.15), S, yv(0.3) - yv(1.15));
    gr = g.createLinearGradient(0, yv(3.1), 0, yv(2.85));
    gr.addColorStop(0, 'rgba(110,110,110,0.35)'); gr.addColorStop(1, 'rgba(110,110,110,0)');
    g.fillStyle = gr; g.fillRect(0, yv(3.1), S, yv(2.85) - yv(3.1));
    // speckle and rain streaks running down from the window line
    for (let k = 0; k < 1400; k++) {
      const x = rnd() * S, y = yv(0.3 + rnd() * rnd() * 1.2);
      g.fillStyle = `rgba(${90 + rnd() * 40},${80 + rnd() * 30},${70 + rnd() * 20},${0.03 + rnd() * 0.07})`;
      g.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    for (let k = 0; k < 60; k++) {
      const x = rnd() * S, y0 = yv(1.24 - rnd() * 0.05), len = (0.15 + rnd() * 0.6) * (h / (B.y1 - B.y0));
      gr = g.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, 'rgba(100,100,96,0.09)'); gr.addColorStop(1, 'rgba(100,100,96,0)');
      g.fillStyle = gr; g.fillRect(x, y0, 1 + rnd() * 1.5, len);
    }
    // panel seams: vertical joints every SEAM metres below the windows, horizontal joints, roof edge
    const seam = (x0, y0, x1, y1, w = 2) => {
      g.strokeStyle = 'rgba(40,40,44,0.75)'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + w * 0.8, y0); g.lineTo(x1 + w * 0.8, y1); g.stroke();
    };
    for (let m = BUS_TEX.SEAM; m < BUS_TEX.LEN; m += BUS_TEX.SEAM) seam(px(m), yv(1.22), px(m), yv(0.34));
    for (const y of [0.62, 1.22]) { g.strokeStyle = 'rgba(40,40,44,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, yv(y)); g.lineTo(S, yv(y)); g.stroke(); }
    for (const y of [2.7, 2.98]) { g.strokeStyle = 'rgba(60,60,64,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, yv(y)); g.lineTo(S, yv(y)); g.stroke(); }
    // service flaps low on the panels (fuel / battery / sockets), small rectangles with a seam outline
    for (let m = 0.7; m < BUS_TEX.LEN; m += 2.9) {
      g.strokeStyle = 'rgba(40,40,44,0.6)'; g.lineWidth = 1.5;
      g.strokeRect(px(m), yv(0.58), px(0.5), yv(0.4) - yv(0.58));
    }
  }

  // ---- interior behind the side windows (seen from outside, looking across the bus). The window band starts
  // above the seat cushions: what shows is the far-side windows, the ceiling, backrest tops in profile,
  // heads of seated passengers and the stanchions. Kept dim: it is lit from inside, behind tinted glass.
  {
    const I = BUS_TEX.interior, top = Y(I.v1), bot = Y(I.v0), h = bot - top;
    const yv = (y) => bot - ((y - I.y0) / (I.y1 - I.y0)) * h;
    let gr = g.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, '#6c6e70'); gr.addColorStop(0.17, '#7d7f80');            // ceiling panels
    gr.addColorStop(0.19, '#4f5a61'); gr.addColorStop(0.55, '#5d676d');        // far-side windows (street, muted)
    gr.addColorStop(0.62, '#34383b'); gr.addColorStop(1, '#202224');           // far-side wall, seats
    g.fillStyle = gr; g.fillRect(0, top, S, h);
    g.filter = 'blur(3px)';
    for (let k = 0; k < 70; k++) {                                // the street through the far windows (soft)
      const x = rnd() * S, w = 12 + rnd() * 70, y0 = yv(2.36 - rnd() * 0.3), y1 = yv(1.78);
      const l = 70 + rnd() * 50;
      g.fillStyle = `rgba(${l + rnd() * 25},${l + rnd() * 20},${l},0.35)`;
      g.fillRect(x, y0, w, y1 - y0);
    }
    g.filter = 'none';
    for (let m = 0.9; m < BUS_TEX.LEN; m += 1.55) {               // far-side window pillars
      g.fillStyle = 'rgba(22,23,25,0.9)'; g.fillRect(px(m), yv(2.36), px(0.06), yv(1.74) - yv(2.36));
    }
    g.fillStyle = '#d9d8cf'; g.fillRect(0, yv(2.5), S, yv(2.46) - yv(2.5));      // ceiling light strip
    g.fillStyle = 'rgba(150,150,150,0.8)'; g.fillRect(0, yv(2.14), S, 2);       // grab rail
    // far-side backrest tops (small, in profile) and near-side ones (larger, darker)
    const free = [[0.2, 1.7], [4.6, 6.4], [9.7, 11.3]];
    const seatRow = (m, y0, y1, w, col) => {
      const x = px(m);
      g.fillStyle = col;
      g.beginPath(); g.moveTo(x, yv(y0)); g.lineTo(x, yv(y1 - 0.06)); g.quadraticCurveTo(x + w * 0.5, yv(y1 + 0.03), x + w, yv(y1 - 0.06));
      g.lineTo(x + w * 1.1, yv(y0)); g.closePath(); g.fill();
    };
    for (let m = 0.35; m < BUS_TEX.LEN; m += 0.8) if (!free.some(([a, b]) => m > a && m < b)) seatRow(m + 0.25, 1.26, 1.5, px(0.1), '#1a2450');
    // passengers in profile (facing the front, which is −u on this side): shaded shoulders, neck, a head with
    // its light from above and the far windows, hair over the crown and the back of the head
    const SKIN = [[150, 112, 88], [118, 84, 64], [184, 146, 120], [86, 62, 48], [200, 162, 136]];
    const HAIR = [[28, 22, 18], [70, 52, 36], [120, 116, 110], [40, 30, 24], [96, 70, 40]];
    const CLOTH = [[40, 36, 34], [52, 62, 80], [88, 66, 50], [70, 70, 72], [104, 88, 70], [96, 40, 40], [36, 52, 44]];
    const rgb = (c, k, a = 1) => `rgba(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)},${a})`;
    const person = (m, yS, yBot) => {                     // yS: shoulder height (m), yBot: where the body leaves the band
      const x = px(m), sw = px(0.21), cloth = CLOTH[Math.floor(rnd() * CLOTH.length)];
      const skin = SKIN[Math.floor(rnd() * SKIN.length)], hair = HAIR[Math.floor(rnd() * HAIR.length)];
      const yH = yS + 0.2, rx = px(0.078), ry = yv(yH - 0.11) - yv(yH);
      // soft shadow on what is behind
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x + px(0.05), yv(yS - 0.02), sw * 1.05, yv(yS - 0.2) - yv(yS), 0, Math.PI, 0); g.fill();
      // torso: rounded shoulders, lit from above
      let gr = g.createLinearGradient(0, yv(yS + 0.03), 0, yv(yBot));
      gr.addColorStop(0, rgb(cloth, 1.35)); gr.addColorStop(0.25, rgb(cloth, 1)); gr.addColorStop(1, rgb(cloth, 0.55));
      g.fillStyle = gr; g.beginPath();
      g.moveTo(x - sw, yv(yBot)); g.lineTo(x - sw, yv(yS - 0.08));
      g.quadraticCurveTo(x - sw, yv(yS + 0.02), x - sw * 0.45, yv(yS + 0.03));
      g.lineTo(x + sw * 0.45, yv(yS + 0.03)); g.quadraticCurveTo(x + sw, yv(yS + 0.02), x + sw, yv(yS - 0.08));
      g.lineTo(x + sw, yv(yBot)); g.closePath(); g.fill();
      // arm: a darker fold down the side towards the viewer
      g.fillStyle = rgb(cloth, 0.7); g.fillRect(x - sw * 0.15, yv(yS - 0.06), sw * 0.3, yv(yBot) - yv(yS - 0.06));
      // neck
      g.fillStyle = rgb(skin, 0.7); g.fillRect(x - rx * 0.45, yv(yS + 0.1), rx * 0.9, yv(yS) - yv(yS + 0.1));
      // head: shaded oval, the face side (−u) a little lighter
      gr = g.createRadialGradient(x - rx * 0.35, yv(yH + 0.04), 1, x, yv(yH), rx * 1.25);
      gr.addColorStop(0, rgb(skin, 1.15)); gr.addColorStop(0.6, rgb(skin, 0.95)); gr.addColorStop(1, rgb(skin, 0.6));
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, yv(yH), rx, ry, 0, 0, Math.PI * 2); g.fill();
      // nose bump on the face side, ear in the middle
      g.fillStyle = rgb(skin, 0.95); g.beginPath(); g.ellipse(x - rx * 0.95, yv(yH - 0.01), rx * 0.2, ry * 0.18, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgb(skin, 0.7); g.beginPath(); g.ellipse(x + rx * 0.12, yv(yH), rx * 0.18, ry * 0.22, 0, 0, Math.PI * 2); g.fill();
      // hair: crown and back of the head
      g.fillStyle = rgb(hair, 1); g.beginPath();
      g.ellipse(x + rx * 0.08, yv(yH + 0.015), rx * 1.04, ry * 1.02, 0, Math.PI * 1.05, Math.PI * 2.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(x - rx * 0.1, yv(yH + 0.085), rx * 0.5, ry * 0.18, 0, 0, Math.PI * 2); g.fill();
    };
    for (let m = 0.75; m < BUS_TEX.LEN; m += 0.8) {
      if (free.some(([a, b]) => m > a && m < b) || rnd() < 0.55) continue;
      person(m, 1.33 + rnd() * 0.06, 1.26);
    }
    for (let m = 0.35; m < BUS_TEX.LEN; m += 0.8) if (!free.some(([a, b]) => m > a && m < b)) seatRow(m, 1.26, 1.58, px(0.14), '#151d40');
    // stanchions (tl yellow, a little dulled by the glass) with red stop-request buttons
    const pole = (m) => {
      const x = px(m);
      g.fillStyle = '#b8901a'; g.fillRect(x, yv(2.46), 4, yv(1.26) - yv(2.46));
      g.fillStyle = 'rgba(255,240,190,0.35)'; g.fillRect(x + 1, yv(2.46), 1, yv(1.26) - yv(2.46));
      g.fillStyle = '#9c1c22'; g.fillRect(x - 1, yv(1.98), 6, 5);
    };
    for (let m = 0.8; m < BUS_TEX.LEN; m += 1.64) pole(m);
    for (const [a, b] of free) { pole(a + 0.35); pole((a + b) / 2); }
    // standing passengers in the standing areas
    for (const [a, b] of free) {
      if (rnd() < 0.45) continue;
      person(a + 0.3 + rnd() * (b - a - 0.6), 1.5 + rnd() * 0.08, 1.26);
    }
    // black frit borders at the top and bottom of the glass
    g.fillStyle = '#0c0d0e'; g.fillRect(0, top, S, h * 0.05); g.fillRect(0, bot - h * 0.06, S, h * 0.06);
    for (let x = 0; x < S; x += 6) for (const yy of [top + h * 0.05, bot - h * 0.06 - 3]) { g.fillStyle = '#0c0d0e'; g.fillRect(x, yy, 3, 3); }
  }

  // ---- cab behind the windscreen (seen from the front; texture u runs from the bus's left to its right)
  {
    const C = BUS_TEX.cab, x0 = X(C.u0), x1 = X(C.u1), top = Y(C.v1), bot = Y(C.v0), w = x1 - x0, h = bot - top;
    const cx = x0 + w / 2;
    let gr = g.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, '#6a6c6e'); gr.addColorStop(0.3, '#55595c'); gr.addColorStop(0.65, '#3a3d40'); gr.addColorStop(1, '#1c1d1f');
    g.fillStyle = gr; g.fillRect(x0, top, w, h);
    g.filter = 'blur(2px)';
    // the aisle to the rear window (muted daylight), converging light strips
    g.fillStyle = '#8b9196'; g.fillRect(cx - w * 0.07, top + h * 0.24, w * 0.14, h * 0.16);
    g.strokeStyle = '#bdbcb4'; g.lineWidth = 2;
    for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(cx + s2 * w * 0.42, top + 3); g.lineTo(cx + s2 * w * 0.08, top + h * 0.24); g.stroke(); }
    // seat backs receding on both sides, side windows as lighter bands
    for (const s2 of [-1, 1]) { g.fillStyle = 'rgba(120,128,134,0.5)'; g.beginPath(); g.moveTo(cx + s2 * w * 0.5, top + h * 0.12); g.lineTo(cx + s2 * w * 0.1, top + h * 0.26); g.lineTo(cx + s2 * w * 0.1, top + h * 0.38); g.lineTo(cx + s2 * w * 0.5, top + h * 0.55); g.fill(); }
    for (let k = 0; k < 6; k++) {
      const t = k / 6, sw = w * (0.22 - 0.15 * t), sy = top + h * (0.6 - 0.22 * t), sh = h * (0.12 - 0.06 * t);
      for (const s2 of [-1, 1]) { g.fillStyle = k % 2 ? '#1a2246' : '#161d3c'; g.fillRect(cx + s2 * w * (0.14 - 0.05 * t) - (s2 < 0 ? sw : 0), sy, sw, sh); }
    }
    for (const xx of [0.32, 0.68]) { g.fillStyle = '#9c7d1c'; g.fillRect(x0 + w * xx, top + h * 0.08, 3, h * 0.66); }
    g.filter = 'none';
    // driver's seat and steering wheel (bus left = texture left), dashboard
    g.fillStyle = '#121315'; g.fillRect(x0 + w * 0.1, top + h * 0.5, w * 0.17, h * 0.34);
    g.strokeStyle = '#0d0d0e'; g.lineWidth = 5; g.beginPath(); g.ellipse(x0 + w * 0.2, top + h * 0.74, w * 0.07, h * 0.045, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#111214'; g.fillRect(x0, top + h * 0.8, w, h * 0.2);
    g.fillStyle = '#0c0d0e'; g.fillRect(x0, top, w, h * 0.04);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

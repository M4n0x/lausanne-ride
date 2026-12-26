// One physically based material for every vehicle part (so all cars fit in one BatchedMesh draw call).
// Per-vertex attributes choose the surface: `color` (base colour, or AO/dirt for paint) and
// `pbr` = (roughness, metalness, paintMask, lampCode). Per-instance batching colour = paint:
//   rgb = paint colour (r + 2 when metallic), a = state bits (STATE_*) + STATE_ROW × row. Paint gets a clear coat;
//   glass is dark and glossy and gets its look from the sky reflection (scene.environment, set by the sky layer).
//   Buses are always white; near ones carry in r, g, b = 10 + wheel angle, 10 + pitch, 10 + yaw (rad): of the section
//   ahead for the bellows (code 9) of a trailing section, the steering angle for the wheels (code 10) of the first.
// pbr.z: 1 = paint (instance colour × AO, clear coat), 0.5 = fixed colour with clear coat (bus livery), 0 = plain.
// Buses: row = display row; pbr.w = 4 marks the LED destination display, lit from the display
// atlas row of that bus (createDisplayTexture). Close-up bus detail (createBusDetailTexture, layout BUS_TEX):
// pbr.w = 5 → window: dark glass, behind it the drawn interior with parallax (5.25 door leaf without, 5.4 open doorway);
// pbr.w = 6 → body panel: paint / livery × detail texture (seams, grime); 8 → front / rear face (busFace); 9 → bellows.
import { ShaderChunk } from 'three';
import { BUS_TEX, PLATE_UV, CARS } from './format.js';
import { tellMoves } from '../../render/moves.js';
import { panelData, PANEL_VEC4 } from './models.js';

/** Vehicle state, bits of the instance colour's alpha (+ STATE_ROW × plate or display row): lamps on, brake lights, indicators lit. */
export const STATE_PARKED = 0, STATE_DRIVING = 1, STATE_BRAKING = 2, STATE_LEFT = 4, STATE_RIGHT = 8, STATE_ROW = 16;

const WAS = /* glsl */`
uniform highp sampler2D uWas;
vec3 wasThere( vec3 now, vec3 p, float id, float drives ) {
  int size = textureSize( uWas, 0 ).x, j = int( id ) * 4, x = j % size, y = j / size;
  if ( drives < 0.5 || y >= textureSize( uWas, 0 ).y ) return now;
  vec3 was = ( mat4( texelFetch( uWas, ivec2( x, y ), 0 ), texelFetch( uWas, ivec2( x + 1, y ), 0 ), texelFetch( uWas, ivec2( x + 2, y ), 0 ), texelFetch( uWas, ivec2( x + 3, y ), 0 ) ) * vec4( p, 1.0 ) ).xyz;
  return distance( was, now ) < 2.0 ? was : now; // (or another one had its place)
}
#ifdef USE_BATCHING
#define WAS_THERE wasThere( ( modelMatrix * batchingMatrix * vec4( transformed, 1.0 ) ).xyz, transformed, getIndirectIndex( gl_DrawID ), vState.x )
#else
#define WAS_THERE ( modelMatrix * vec4( transformed, 1.0 ) ).xyz
#endif`;

/**
 * What a car's paint and glass reflect in a street (replaces the sky-only IBL lookup of this material): the sky
 * above a skyline of facades (the env map's horizon colour, darker, with sky-reflecting window rows), asphalt
 * below the horizon. Gives painted panels the dark-lower / bright-upper split and the horizon line of real cars.
 * The skyline is fixed in world azimuth, so reflections slide over the body as the car turns.
 */
/** panel gaps of the car types (models.js panelData), 4 vec4 per type, drawn anti-aliased in model space */
const PANEL_GLSL = /* glsl */`
#define PV ${PANEL_VEC4}
int bodyOf( float code ) { return clamp( int( floor( code * 10.0 + 0.5 ) ) - 1, 0, ${CARS.length - 1} ); }
float pline( float d, float w ) {
  float aa = max( fwidth( d ), 1e-5 );
  return clamp( w / aa, 0.0, 1.0 ) * ( 1.0 - smoothstep( w, w + aa, abs( d ) ) );
}
float vehiclePanels( vec3 p, float code ) {
  int t = bodyOf( code );
  vec4 A = uPanels[ t * PV ], B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  float x = abs( p.x ), y = p.y, z = p.z;
  const float G = 0.0038; // half gap (m)
  float m = 0.0;
  float flank = step( B.w - 0.17, x );
  float door = flank * step( B.z, y ) * step( y, mix( B.y, 1.95, E.y ) );
  m = max( m, door * pline( z - A.x, G ) );                                // front door, front edge
  m = max( m, door * pline( z - A.y, G ) );                                // B pillar
  m = max( m, door * pline( z - ( y < B.x ? A.w : A.z ), G ) );            // rear door, around the arch
  m = max( m, flank * step( B.z, y ) * pline( y - B.x, G ) * step( min( A.z, A.w ), z ) * step( z, max( A.z, A.w ) ) );
  m = max( m, flank * pline( y - B.z, G ) * step( A.x, z ) * step( z, max( A.z, A.w ) ) );       // sill under the doors
  float hy = B.y - 0.13;                                                   // door handles: a pocket and its upper edge
  float hz = max( step( A.y - 0.29, z ) * step( z, A.y - 0.09 ), step( A.z - 0.27, z ) * step( z, A.z - 0.07 ) );
  m = max( m, flank * 0.6 * hz * step( hy - 0.034, y ) * step( y, hy ) );
  m = max( m, flank * hz * pline( y - hy, G ) );
  float hoodX = B.w - 0.19;                                                // bonnet shut lines
  m = max( m, step( C.y + 0.03, y ) * step( z, C.x ) * pline( x - hoodX, G ) );
  m = max( m, step( z, E.x + 0.45 ) * step( x, hoodX ) * pline( y - C.y, G ) );
  float tx = B.w - 0.16;                                                   // tailgate / boot lid
  m = max( m, step( min( E.w, C.z - 0.25 ), z ) * step( C.w, y ) * pline( x - tx, G ) );
  m = max( m, step( C.z - 0.25, z ) * step( x, tx ) * pline( y - C.w, G ) );
  m = max( m, E.y * step( C.z - 0.12, z ) * step( C.w, y ) * pline( p.x, G ) );                  // van: rear door split
  m = max( m, max( step( z, E.x + 0.4 ), step( C.z - 0.35, z ) ) * flank * step( y, B.y - 0.2 ) * step( 0.4, y )
    * max( pline( z - E.x - 0.38, G * 0.8 ), pline( z - C.z + 0.33, G * 0.8 ) ) );               // bumper joints on the flanks
  m = max( m, ( 1.0 - E.y ) * flank * step( 0.0, p.x ) * pline( max( abs( z - E.z ) - 0.085, abs( y - B.x - 0.2 ) - 0.075 ), G * 0.8 ) ); // fuel flap
  return m * step( 0.05, code );
}
float rbox( vec2 p, vec2 lo, vec2 hi, float r ) {           // signed distance to a rounded rectangle
  vec2 c = ( lo + hi ) * 0.5, h = ( hi - lo ) * 0.5 - r;
  vec2 q = abs( p - c ) - h;
  return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r;
}
float cover( float d ) { float aa = max( fwidth( d ), 1e-4 ); return 1.0 - smoothstep( -aa, aa, d ); }
// black trim on car paint: x = coverage, y = luminance, z = roughness, w = clear coat kept (glass) —
// grille with slats in a satin frame, mesh in the lower intake, black lower bumpers and sills, cladding round the
// arches of SUVs, a dark edge in the arch of the others; on vans the rear doors: windows, seals, a handle and hinges
vec4 vehicleTrim( vec3 p, float code ) {
  int t = bodyOf( code );
  vec4 B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  vec4 H = uPanels[ t * PV + 6 ], I = uPanels[ t * PV + 7 ], K = uPanels[ t * PV + 8 ];
  float x = abs( p.x ), y = p.y, z = p.z, on = step( 0.05, code );
  float nose = step( z, E.x + 0.3 ), ends = max( nose, step( C.z - 0.3, z ) );
  float low = cover( y - mix( B.z - 0.03, H.w, max( ends, K.y ) ) );
  float ra = length( vec2( abs( z ) - K.x, y - K.z ) ) - I.w;               // distance outside the wheel arch
  float arch = cover( ra - mix( 0.012, 0.065, K.y ) ) * step( B.w - 0.3, x );
  float dG = max( rbox( vec2( x, y ), vec2( -H.x, H.y ), vec2( H.x, H.z ), 0.03 ), 1.0 - 2.0 * step( 0.01, H.x ) );
  float grille = nose * cover( dG );
  float dI = rbox( vec2( x, y ), vec2( -B.w + 0.32, I.x ), vec2( B.w - 0.32, I.y ), 0.045 );
  float side = rbox( vec2( x, y ), vec2( B.w - 0.26, I.x + 0.02 ), vec2( B.w - 0.1, I.y + 0.03 ), 0.03 );  // outer vents
  float intake = nose * cover( min( dI, side ) );
  // slats (34 mm pitch) and mesh (30 mm), averaged out where they would alias
  float aa = clamp( fwidth( y ) * 30.0, 0.0, 1.0 );
  float fy = fract( ( y - H.y ) / 0.034 );
  float slat = mix( smoothstep( 0.08, 0.22, fy ) * ( 1.0 - smoothstep( 0.5, 0.64, fy ) ), 0.42, aa );
  vec2 mq = abs( fract( vec2( p.x + y, p.x - y ) / 0.03 ) - 0.5 );
  float mesh = mix( smoothstep( 0.32, 0.4, max( mq.x, mq.y ) ), 0.3, aa );
  float frame = grille * ( 1.0 - cover( dG + 0.01 ) );
  float lum = mix( 0.03, 0.018, step( B.w - 0.3, x ) * ( 1.0 - K.y ) * arch ), rough = 0.75, keep = 0.0;
  lum = mix( lum, mix( 0.005, 0.045, slat ), grille ); rough = mix( rough, mix( 0.8, 0.35, slat ), grille );
  lum = mix( lum, 0.3, frame ); rough = mix( rough, 0.25, frame );
  lum = mix( lum, mix( 0.005, 0.032, mesh ), intake * ( 1.0 - grille ) );
  float cov = max( max( low, arch ), max( grille, intake ) );
  float vanRear = E.y * step( C.z - 0.13, z );
  float top = mix( 1.76, 2.2, step( 3.2, C.z ) );
  float dW = rbox( vec2( x, y ), vec2( 0.07, B.y + 0.12 ), vec2( B.w - 0.2, top ), 0.05 );
  float win = vanRear * cover( dW );
  float seal = vanRear * cover( dW - 0.018 ) * ( 1.0 - win );
  float handle = vanRear * cover( rbox( vec2( p.x, y ), vec2( 0.03, 1.0 ), vec2( 0.19, 1.05 ), 0.015 ) );
  float hinge = vanRear * max( cover( rbox( vec2( x, y ), vec2( B.w - 0.16, 0.6 ), vec2( B.w - 0.07, 0.68 ), 0.01 ) ),
                               cover( rbox( vec2( x, y ), vec2( B.w - 0.16, top - 0.2 ), vec2( B.w - 0.07, top - 0.12 ), 0.01 ) ) );
  // sliding door rail on the flank of a van
  float railV = E.y * cover( abs( y - B.y - 0.03 ) - 0.012 ) * step( uPanels[ t * PV ].z, z ) * step( z, C.z - 0.35 ) * step( B.w - 0.2, x );
  float hw = max( max( handle, hinge ), railV );
  lum = mix( lum, 0.03, hw ); rough = mix( rough, 0.5, hw );
  lum = mix( lum, 0.01, seal ); rough = mix( rough, 0.85, seal );
  lum = mix( lum, 0.014, win ); rough = mix( rough, 0.04, win ); keep = max( keep, win );
  cov = max( cov, max( max( win, seal ), hw ) );
  return vec4( cov, lum, rough, keep ) * on;
}
// cabin seen through car glass: seat backs and headrests on two planes (front seats at the B pillar, rear bench), the
// dashboard and the wheel, light from the far windows, and a driver when the car is on the road
float seatMask( vec2 h, float yb ) {
  float x = abs( h.x );
  float rest = 1.0 - smoothstep( 0.0, 0.015, rbox( vec2( x, h.y ), vec2( 0.24, yb + 0.1 ), vec2( 0.5, yb + 0.29 ), 0.06 ) );
  float back = 1.0 - smoothstep( 0.0, 0.02, rbox( vec2( x, h.y ), vec2( 0.12, yb - 0.6 ), vec2( 0.62, yb + 0.06 ), 0.1 ) );
  return max( rest, back );
}
vec3 carInterior( vec3 p, vec3 d, float code, float driven, float look ) {
  int t = clamp( int( floor( code - 19.5 ) ), 0, ${CARS.length - 1} );
  vec4 A = uPanels[ t * PV ], B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  float yb = B.y, hw = B.w - 0.12, van = E.y;
  float tx = abs( d.x ) > 1e-4 ? ( sign( d.x ) * hw - p.x ) / d.x : 1e3;
  float tFar = max( 0.0, tx );
  // light from the far side: its glass above the belt line, or the rear window; vans have a bulkhead behind the seats
  float tz = ( ( d.z > 0.0 ? mix( C.z - 0.5, A.y + 0.35, van ) : C.x + 0.3 ) - p.z ) / ( abs( d.z ) > 1e-4 ? d.z : 1e-4 );
  tFar = min( tFar, max( tz, 0.0 ) );
  vec3 q = p + d * tFar;
  float far = smoothstep( yb - 0.02, yb + 0.06, q.y ) * ( 1.0 - smoothstep( yb + 0.34, yb + 0.42, q.y ) );
  far *= 1.0 - van * step( A.y + 0.1, q.z );
  float post = step( tx, max( tz, 0.0 ) ) * max( smoothstep( 0.07, 0.05, abs( q.z - A.y ) ), smoothstep( 0.07, 0.05, abs( q.z - E.z + 0.25 ) ) );
  vec3 c = vec3( 0.13, 0.135, 0.14 ) * far * ( 1.0 - post ) + vec3( 0.014 );
  float seat = 0.0;
  vec3 who = vec3( 0.0 ); float person = 0.0;
  for ( int k = 0; k < 3; k++ ) {
    float zs = k == 0 ? A.y + 0.02 : k == 1 ? min( E.z - 0.2, C.z - 0.95 ) : uPanels[ t * PV + 8 ].w + 0.12;
    if ( k == 1 && van > 0.5 ) continue;
    float ts = ( zs - p.z ) / ( abs( d.z ) > 1e-4 ? d.z : 1e-4 );
    if ( ts > 0.02 && ts < tFar + 0.3 ) {
      vec3 h = p + d * ts;
      if ( abs( h.x ) < hw ) {
        if ( k < 2 ) seat = max( seat, seatMask( h.xy, yb ) );
        else if ( driven > 0.5 ) {                                          // on the left: shoulders, head, hair
          vec2 e = h.xy - vec2( -0.37, yb + 0.21 );
          float head = 1.0 - smoothstep( 0.9, 1.05, length( e / vec2( 0.085, 0.115 ) ) );
          float body = 1.0 - smoothstep( 0.0, 0.02, rbox( e, vec2( -0.22, -0.7 ), vec2( 0.22, -0.13 ), 0.1 ) );
          vec3 skin = mix( vec3( 0.32, 0.2, 0.14 ), vec3( 0.11, 0.06, 0.04 ), step( 0.75, fract( look * 0.37 ) ) );
          who = mix( mix( vec3( 0.03, 0.04, 0.07 ), vec3( 0.16, 0.15, 0.14 ), step( 0.5, fract( look * 0.61 ) ) ), mix( skin, vec3( 0.03, 0.022, 0.018 ), step( 0.03, e.y ) ), head );
          person = max( head, body );
        }
      }
    }
  }
  float dash = 0.0, yd = yb + 0.03;
  float td = ( yd - p.y ) / ( abs( d.y ) > 1e-4 ? d.y : -1e-4 );
  if ( td > 0.0 && td < tFar + 0.5 ) {
    vec3 h = p + d * td;
    dash = step( abs( h.x ), hw ) * step( C.x - 0.15, h.z ) * step( h.z, C.x + 0.62 );
  }
  float zw = C.x + 0.68;
  float tw = ( zw - p.z ) / ( abs( d.z ) > 1e-4 ? d.z : 1e-4 );
  if ( tw > 0.02 && tw < tFar + 0.5 ) {
    vec3 h = p + d * tw;
    float r = length( ( h.xy - vec2( -0.37, yb + 0.06 ) ) * vec2( 1.0, 1.15 ) );
    dash = max( dash, 1.0 - smoothstep( 0.018, 0.026, abs( r - 0.17 ) ) );
  }
  c = mix( c, vec3( 0.02, 0.021, 0.023 ), seat );
  c = mix( c, who * 0.55, person );
  return mix( c, vec3( 0.011 ), dash );
}
// lamps on car paint: x = lens coverage, y = 1 head / 0 tail, z = lit guide, w = main beam (head) / indicator field (tail);
// detail: x = pale parts (reflectors, reversing light), y = dark parts (housing, smoked rim)
vec4 vehicleLamps( vec3 p, float code, out vec2 lensDetail ) {
  int t = bodyOf( code );
  vec4 B = uPanels[ t * PV + 1 ], C = uPanels[ t * PV + 2 ], E = uPanels[ t * PV + 3 ];
  vec4 F = uPanels[ t * PV + 4 ], G = uPanels[ t * PV + 5 ], I = uPanels[ t * PV + 7 ];
  float x = abs( p.x ), y = p.y, z = p.z, hw = B.w, on = step( 0.05, code );
  // tail: across the rear corner, G.z m round onto the flank; the light guide is a strip, a ring or a bar right across
  float bar = step( 1.5, G.w ), ringed = step( 0.5, G.w ) * ( 1.0 - bar );
  float dT0 = rbox( vec2( x, y ), vec2( G.y, F.z ), vec2( hw + 0.3, F.w ), 0.03 );
  dT0 = min( dT0, mix( 1.0, rbox( vec2( x, y ), vec2( -0.1, F.w - 0.055 ), vec2( hw, F.w - 0.01 ), 0.02 ), bar ) );
  float dT = max( dT0, ( C.z - G.z ) - z );
  float tail = cover( dT ) * on;
  float strip = 1.0 - smoothstep( 0.007, 0.015, abs( y - ( F.w - 0.035 ) ) );
  float ring = 1.0 - smoothstep( 0.006, 0.013, abs( dT + 0.026 ) );
  float ledT = tail * mix( strip, ring, ringed );
  float mid = mix( F.z, F.w, 0.42 );
  float amber = tail * cover( rbox( vec2( x, y ), vec2( G.y + 0.1, F.z + 0.015 ), vec2( hw - 0.05, mid ), 0.012 ) );
  float rev = tail * cover( rbox( vec2( x, y ), vec2( G.y + 0.015, F.z + 0.015 ), vec2( G.y + 0.085, mid ), 0.012 ) );
  float rim = tail * ( 1.0 - cover( dT + 0.01 ) );
  // head: a dark housing under clear glass, two round reflectors, daylight guide along the lower or upper edge
  float yh = y - I.z * smoothstep( G.x, hw, x );
  float dH = max( rbox( vec2( x, yh ), vec2( G.x, F.x ), vec2( hw + 0.3, F.y ), 0.028 ), z - ( E.x + 0.42 ) );
  float head = cover( dH ) * on;
  float h = F.y - F.x, r = min( h * 0.36, 0.055 ), yc = F.x + h * 0.52;
  vec2 c1 = vec2( mix( G.x, hw, 0.42 ), yc ), c2 = vec2( mix( G.x, hw, 0.72 ), yc );
  float l1 = length( vec2( x, yh ) - c1 ), l2 = length( vec2( x, yh ) - c2 );
  float bulb = max( cover( l1 - r * 0.42 ), cover( l2 - r * 0.42 ) );
  float shell = max( cover( l1 - r ), cover( l2 - r ) );
  float ledH = head * ( 1.0 - smoothstep( 0.005, 0.011, abs( mix( yh - ( F.x + 0.02 ), yh - ( F.y - 0.02 ), step( 0.5, fract( float( t ) * 0.5 ) ) ) ) ) );
  float isHead = step( 0.5, head );
  lensDetail = mix( vec2( rev, rim ), vec2( shell * ( 1.0 - 0.5 * bulb ), 1.0 - shell ), isHead );
  return vec4( max( head, tail ), isHead, mix( ledT * ( 1.0 - rev ), ledH, isHead ), mix( amber, bulb * head, isHead ) );
}
`;

/** Bus faces in model space (metres): the curved glass masks, the livery, wipers and lamps. The bumper itself is drawn in BUS_TEX. */
const F = (v) => Number(v).toFixed(4);
const rectUv = (B, u, v) => `vec2( mix( ${F(B.u0)}, ${F(B.u1)}, clamp( ${u}, 0.004, 0.996 ) ), mix( ${F(B.v0)}, ${F(B.v1)}, clamp( ${v}, 0.006, 0.994 ) ) )`;
const inY = (B, y) => `( ( ${y} ) - ${F(B.y0)} ) / ${F(B.y1 - B.y0)}`;
const BUS_GLSL = /* glsl */`
float seg( vec2 p, vec2 a, vec2 b ) { vec2 q = p - a, e = b - a; return length( q - e * clamp( dot( q, e ) / dot( e, e ), 0.0, 1.0 ) ); }
float disc( vec2 p, vec2 c, float r ) { return cover( length( p - c ) - r ); }
// x = glass (1 inside the mask), y = black on the glass (frame, lower band, wipers), z = 1 front / 0 rear
vec3 busMask( vec3 p ) {
  float front = step( p.z, 0.0 ), x = abs( p.x );
  float dF = max( rbox( p.xy, vec2( -1.25, 0.8 ), vec2( 1.25, 2.9 ), 0.1 ), 1.0 + 0.32 * p.x * p.x / 1.5 - p.y );
  float dR = rbox( p.xy, vec2( -1.08, 1.5 ), vec2( 1.08, 2.94 ), 0.08 );
  float inF = rbox( p.xy, vec2( -1.17, 1.24 ), vec2( 1.17, 2.86 ), 0.12 );
  float wipe = min( seg( p.xy, vec2( 0.12, 1.2 ), vec2( 1.0, 1.36 ) ), seg( p.xy, vec2( -0.98, 1.24 ), vec2( -0.08, 1.4 ) ) );
  float black = max( 1.0 - cover( inF ), cover( wipe - 0.013 ) );
  float blackR = 1.0 - cover( rbox( p.xy, vec2( -0.98, 1.6 ), vec2( 0.98, 2.42 ), 0.06 ) );
  return vec3( mix( cover( dR ), cover( dF ), front ), mix( blackR, black, front ), front );
}
// lit parts of the lamps: x = main beam and daylight, y = tail, z = indicator, w = brake
vec4 busLamps( vec3 p ) {
  float front = step( p.z, 0.0 ); vec2 q = vec2( abs( p.x ), p.y );
  float head = max( max( disc( q, vec2( 1.12, 1.0 ), 0.046 ), disc( q, vec2( 0.98, 0.83 ), 0.04 ) * 0.5 ), disc( q, vec2( 0.92, 0.43 ), 0.03 ) );
  float up = disc( q, vec2( 1.15, 1.12 ), 0.05 ), low = disc( q, vec2( 1.15, 0.8 ), 0.045 );
  float amber = mix( disc( q, vec2( 1.15, 0.96 ), 0.045 ), disc( q, vec2( 1.2, 1.1 ), 0.034 ), front );
  return vec4( head * front, ( 1.0 - front ) * low, amber, ( 1.0 - front ) * max( up, low ) );
}
vec4 busDisplay( vec3 p, float front ) {         // uv within the display's row, w = 1 on it
  vec2 hw = mix( vec2( 0.62, 0.13 ), vec2( 0.98, 0.17 ), front ), q = vec2( p.x * mix( 1.0, -1.0, front ), p.y - mix( 2.66, 2.62, front ) );
  return vec4( q / hw * 0.5 + 0.5, 0.0, step( abs( q.x ), hw.x ) * step( abs( q.y ), hw.y ) );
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
  float shade = mix( 0.26 + 0.28 * vhash( i0 + 7.1 ), 0.26 + 0.28 * vhash( mod( i0 + 1.0, 30.0 ) + 7.1 ), k );
  // window rows: glass in the facades reflects the sky
  float rows = smoothstep( 0.35, 0.65, fract( dir.y * 34.0 ) ) * smoothstep( 0.25, 0.5, fract( a * 4.0 ) ) * ( 1.0 - smoothstep( 0.0, 0.08, w ) );
  vec3 facade = hz * shade + sky * 0.22 * rows;
  vec3 ground = hz * 0.14;                                                  // asphalt in daylight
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
  mat.userData.was = { value: null };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDisplay = uDisplay;
    shader.uniforms.uRows = uRows;
    shader.uniforms.uBusTex = uBusTex;
    shader.uniforms.uInterior = uInterior;
    shader.uniforms.uPanels = uPanels;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;\nvarying vec4 vState;\nvarying float vRow;\nvarying vec3 vObj;\nvarying float vPanel;\nvarying vec3 vCamObj;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat4 mw = modelMatrix;
          #ifdef USE_BATCHING
          mw = mw * batchingMatrix;
          #endif
          // camera seen from the vehicle (model space; instance matrices are rotation + translation)
          vCamObj = transpose( mat3( mw ) ) * ( cameraPosition - ( mw * vec4( transformed, 1.0 ) ).xyz );
        }`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
        // bellows: skinned between this section (uv.x = 0) and the one ahead (1), turned about the hinge at z = uv.y
        float foldOn = step( 8.5, pbr.w ) * step( pbr.w, 9.5 );
        float posed = step( 5.0, bc.b ), rollOn = posed * step( 9.5, pbr.w ) * step( pbr.w, 10.5 );
        vec2 bend = foldOn * posed * ( bc.gb - 10.0 );                // pitch, yaw of the section ahead
        float spin = rollOn * ( 10.0 - bc.r ), turn = rollOn * step( 0.01, abs( uv.y ) ) * ( 10.0 - bc.b );
        mat3 wheelM = mat3( cos( turn ), 0.0, -sin( turn ), 0.0, 1.0, 0.0, sin( turn ), 0.0, cos( turn ) )
          * mat3( 1.0, 0.0, 0.0, 0.0, cos( spin ), sin( spin ), 0.0, -sin( spin ), cos( spin ) );
        mat3 foldM = mat3( cos( bend.y ), 0.0, sin( bend.y ), 0.0, 1.0, 0.0, -sin( bend.y ), 0.0, cos( bend.y ) )
          * mat3( 1.0, 0.0, 0.0, 0.0, cos( bend.x ), sin( bend.x ), 0.0, -sin( bend.x ), cos( bend.x ) );
        objectNormal = rollOn > 0.5 ? wheelM * objectNormal : mix( objectNormal, foldM * objectNormal, foldOn * uv.x );`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        { vec3 hinge = vec3( 0.0, 0.0, uv.y ); transformed = mix( transformed, foldM * ( transformed - hinge ) + hinge, foldOn * uv.x );
          vec3 hub = vec3( uv.y, 0.5, uv.x ); if ( rollOn > 0.5 ) transformed = wheelM * ( transformed - hub ) + hub; }`)
      .replace('#include <color_vertex>', /* glsl */`
        vec4 bc = vec4(1.0);
        #ifdef USE_BATCHING_COLOR
          bc = getBatchingColor( getIndirectIndex( gl_DrawID ) );
        #endif
        float metalFlag = step(1.5, bc.r) * step(bc.b, 5.0);
        vec3 paint = bc.b > 5.0 ? vec3( 0.8, 0.81, 0.82 ) : vec3(bc.r - 2.0 * metalFlag, bc.g, bc.b);
        // paint vertices carry (ao, dirt) in color.rg
        float paintMix = step(0.75, pbr.z);
        vRow = floor((bc.a + 0.5) / 16.0);
        // road film on the paint, from the sills up, and some cars washed less than others (by their plate row)
        float film = color.b > 0.05 ? clamp(color.g * (0.35 + 1.1 * fract(vRow * 0.38)) + 0.02 * fract(vRow * 0.62), 0.0, 1.0) : color.g;
        vec3 painted = mix(paint * color.r, vec3(0.11, 0.1, 0.086), film);
        vColor = vec4(mix(color, painted, paintMix), 1.0);
        vObj = position;                       // model space: panel gaps are drawn from it
        vPanel = paintMix * color.b;           // 0.1 × (car type + 1) on body paint, 0 elsewhere
        vPbr = pbr;
        vPbr.x = mix(pbr.x, mix(0.42, 0.33, metalFlag) + 0.8 * film, paintMix * step(0.5, color.r));
        // metallic flakes only in mid/light paints: a metallic base would drop a dark paint's F0 below the
        // clear coat's 4 % and kill its reflections (black cars from above read as holes/shadows)
        float paintLum = dot(paint, vec3(0.2126, 0.7152, 0.0722));
        vPbr.y = mix(pbr.y, 0.45 * metalFlag * smoothstep(0.04, 0.2, paintLum), paintMix);
        vState = mod(floor((bc.a - 16.0 * vRow + 0.5) / vec4(1.0, 2.0, 4.0, 8.0)), 2.0);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vPbr;
varying vec4 vState; // driving, braking, left, right indicator lit
varying float vRow;
varying vec3 vObj;
varying float vPanel;
varying vec3 vCamObj;
uniform sampler2D uDisplay;
uniform float uRows;
uniform sampler2D uBusTex;
uniform float uInterior;
uniform vec4 uPanels[${uPanels.value.length}];
${PANEL_GLSL}${BUS_GLSL}`)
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
        // lamp lenses: deep red tail glass with a smoked rim, amber and clear chambers; dark head lamp housings with
        // chrome reflectors in them (all under the clear coat)
        vec3 tailCol = mix(mix(vec3(0.14, 0.005, 0.005), vec3(0.2, 0.06, 0.012), lamp.w), vec3(0.24, 0.24, 0.25), lens.x) * (1.0 - 0.75 * lens.y);
        vec3 headCol = mix(vec3(0.02, 0.021, 0.023), vec3(0.62, 0.63, 0.65), lens.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(tailCol, headCol, lamp.y), lamp.x);
        float busGlass = 0.0, busBlack = 0.0, busFront = 0.0;
        #ifdef USE_MAP
        {
          float mcode = vPbr.w;
          vec2 puv = vMapUv;
          puv.y += step(puv.y, ${PLATE_UV.rows * PLATE_UV.rowH - 0.001}) * ${PLATE_UV.rowH} * mod(vRow, ${PLATE_UV.rows}.0); // plate number variant
          if (mcode > 5.5 && mcode < 6.5) diffuseColor *= texture2D(uBusTex, vMapUv);       // bus body detail
          else if (mcode > 7.5 && mcode < 8.5) {                                            // bus front / rear
            vec3 bm = busMask(vObj);
            busGlass = bm.x; busBlack = bm.y; busFront = bm.z;
            float ux = vObj.x * mix(1.0, -1.0, bm.z);                                       // to the right as seen from outside
            vec2 fuv = mix(${rectUv(BUS_TEX.rear, `ux / ${F(2 * BUS_TEX.rear.hw)} + 0.5`, inY(BUS_TEX.rear, 'vObj.y'))},
              ${rectUv(BUS_TEX.front, `ux / ${F(2 * BUS_TEX.front.hw)} + 0.5`, inY(BUS_TEX.front, 'vObj.y'))}, bm.z);
            vec3 low = texture2D(uBusTex, fuv).rgb;
            // over the bumper: white; the right half of the roof cap blue, at the rear a blue mark on each corner
            float blue = mix(cover(abs(vObj.y - 1.62) - 0.14) * step(1.12, abs(ux)), cover(ux - 0.25) * step(2.6, vObj.y), bm.z);
            vec3 up = mix(vec3(0.77, 0.78, 0.78), vec3(0.0137, 0.0497, 0.392), blue);
            diffuseColor.rgb *= mix(mix(low, up, step(1.43, vObj.y)), vec3(0.012), busGlass);
          }
          else if (mcode < 4.5) diffuseColor *= texture2D(map, puv);                         // plates, decals (car glass uses uv for its frit)
        }
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(vPbr.x, trim.z, trim.x), 0.1, lamp.x), 0.04, busGlass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vPbr.y, lamp.y * lens.x, lamp.x);')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        {
          float driving = vState.x, braking = vState.y;
          float code = vPbr.w;
          // car lamps (drawn on the paint): daylight guide and main beam when driving, tail guide, brake lights, indicators
          float blink = vObj.x < 0.0 ? vState.z : vState.w;
          totalEmissiveRadiance += lamp.y * (lamp.z * mix(vec3(1.0, 0.97, 0.93) * 1.5 * driving, vec3(1.0, 0.36, 0.01) * 2.0, blink) + lamp.w * vec3(1.0, 0.96, 0.88) * 0.55 * driving);
          totalEmissiveRadiance += (1.0 - lamp.y) * lamp.x * (1.0 - lens.x) * vec3(1.0, 0.012, 0.004) * ((0.01 + 0.34 * lamp.z) * driving + (0.12 + 0.8 * lamp.z + 0.3 * (1.0 - lamp.w)) * braking);
          totalEmissiveRadiance += (1.0 - lamp.y) * lamp.x * lamp.w * vec3(1.0, 0.3, 0.01) * 1.6 * blink;
          // car glass: the cabin behind it, dim at the seats, brighter where the far windows let the street through
          #ifdef USE_ENVMAP
          if (code > 19.5) {
            float frit = 0.0;
            #ifdef USE_MAP
            frit = smoothstep(0.78, 0.95, vMapUv.x);   // black ceramic band round each pane (models.js glass uv)
            #endif
            vec3 irr = getIBLIrradiance(normal);
            totalEmissiveRadiance += carInterior(vObj, normalize(-vCamObj), code, driving, vRow) * irr * (1.0 - frit);
            // glass: a stronger Fresnel street / sky reflection than the dielectric default (windscreens are raked
            // and catch the sky and the trees; read as glass, not matte paint)
            vec3 V = normalize(vViewPosition);
            float F = pow(1.0 - saturate(dot(normal, V)), 3.0);
            totalEmissiveRadiance += getIBLRadiance(V, normal, 0.03) * (0.09 + 0.75 * F) * (1.0 - 0.3 * frit);
          }
          #endif
          if (code > 1.5 && code < 2.5) totalEmissiveRadiance += vec3(1.0, 0.012, 0.004) * (0.1 * driving + 0.8 * braking); // kept low: brighter red desaturates to pink under the tone curve
          #ifdef USE_MAP
          else if (code > 3.5 && code < 4.5) {
            vec2 duv = vec2(vMapUv.x, (vRow + clamp(vMapUv.y, 0.02, 0.98)) / uRows);
            totalEmissiveRadiance += texture2D(uDisplay, duv).rgb * 2.4;
          }
          else if (code > 4.5 && code < 8.5 && (code < 5.5 || code > 7.5)) {
            // bus: the interior behind tinted glass, lit by its own lights and the far windows, not by the sun; the picture
            // stands behind the pane (parallax), so it slides behind the pillars as the bus passes
            vec3 d = normalize(-vCamObj);
            vec2 iuv = vMapUv;
            float show = 1.0, pane = step(code, 5.3), door = pane * step(5.1, code);
            if (code > 7.5) {
              vec2 q = vObj.xy + d.xy * (${F(BUS_TEX.CAB_DEPTH)} / max(abs(d.z), 0.4));
              iuv = ${rectUv(BUS_TEX.cab, `q.x / ${F(2 * BUS_TEX.cab.hw)} + 0.5`, inY(BUS_TEX.cab, 'q.y'))};
              show = busGlass * (1.0 - busBlack); pane = busGlass;
              vec4 L = busLamps(vObj);
              totalEmissiveRadiance += (1.0 - busGlass) * (L.x * vec3(1.0, 0.96, 0.88) * 2.2 * driving + vec3(1.0, 0.012, 0.004) * (0.25 * L.y * driving + 0.9 * L.w * braking)
                + L.z * vec3(1.0, 0.3, 0.01) * 1.6 * (vObj.x < 0.0 ? vState.z : vState.w));
              vec4 D = busDisplay(vObj, busFront);
              if (D.w > 0.5) { show = 0.0; totalEmissiveRadiance += texture2D(uDisplay, vec2(D.x, (vRow + clamp(D.y, 0.02, 0.98)) / uRows)).rgb * 2.4; }
            } else if (door < 0.5) {
              float k = ${F(BUS_TEX.DEPTH)} / max(abs(d.x), 0.4);
              iuv.x += d.z * k / ${F(BUS_TEX.LEN)};
              iuv.y = clamp(iuv.y + d.y * k * ${F((BUS_TEX.interior.v1 - BUS_TEX.interior.v0) / (BUS_TEX.interior.y1 - BUS_TEX.interior.y0))}, ${F(BUS_TEX.interior.v0 + 0.004)}, ${F(BUS_TEX.interior.v1 - 0.004)});
              show = mix(1.0, smoothstep(0.02, 0.035, vObj.y - 1.345) * (1.0 - smoothstep(-0.05, -0.035, vObj.y - 2.43)), pane); // black print round the pane
            }
            totalEmissiveRadiance += textureGrad(uBusTex, iuv, dFdx(vMapUv) * step(code, 7.5) + dFdx(vObj.xy) * step(7.5, code) * 0.2, dFdy(vMapUv) * step(code, 7.5) + dFdy(vObj.xy) * step(7.5, code) * 0.2).rgb * uInterior * show;
            #ifdef USE_ENVMAP
            vec3 V = normalize(vViewPosition);
            totalEmissiveRadiance += pane * getIBLRadiance(V, normal, 0.03) * (0.1 + 0.7 * pow(1.0 - saturate(dot(normal, V)), 3.0));
            #endif
          }
          #endif
        }
      `)
      .replace('#include <lights_physical_fragment>', ShaderChunk.lights_physical_fragment
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * step(0.25, vPbr.z) * (1.0 - 0.9 * panelMask) * (1.0 - trim.x * (1.0 - trim.w));'));
    // parked ones share the material: they are not driving
    shader.uniforms.uWas = mat.userData.was;
    tellMoves(shader, 'WAS_THERE', WAS);
  };
  mat.customProgramCacheKey = () => 'traffic-vehicle-v14';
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

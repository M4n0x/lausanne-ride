// Who moves on their own tells the post chain by how much, or temporal.js would look for them in the wrong place of the picture before
// (blocky walkers in front of a camera at rest). The way of a surface over the screen goes into the alpha of the scene's picture, which
// nothing else reads: 1 stands still, 1.5 moves somehow, from 2 on: half-float code of (x, y). Owner: post agent.
// All of it is behind SMALL, which temporal.js defines: without it the shaders are as they were (alpha is coverage for MSAA there).

const N = 61, REACH = 0.12; // 2N + 1 steps each way up to REACH (share of half the picture's width and height), finer near 0

/** GLSL: vec2 (NDC) → alpha */
const PACK = /* glsl */`
float packMoves( vec2 m ) {
  vec2 k = floor( sign( m ) * sqrt( min( abs( m ) / ${REACH}, 1.0 ) ) * ${N}.0 + 0.5 ) + ${N}.0;
  return unpackHalf2x16( 16384u + uint( k.x ) + ${2 * N + 1}u * uint( k.y ) ).x;
}
`;
/** GLSL: alpha → vec2 (share of the picture) */
export const UNPACK = /* glsl */`
vec2 unpackMoves( float a ) {
  if ( a < 2.0 ) return vec2( 0.0 );
  uint c = packHalf2x16( vec2( a, 0.0 ) ) - 16384u;
  vec2 k = ( vec2( float( c % ${2 * N + 1}u ), float( c / ${2 * N + 1}u ) ) - ${N}.0 ) / ${N}.0;
  return k * abs( k ) * ${REACH / 2};
}
`;

/** Adds it to the shaders of a three material (in onBeforeCompile). `was`: GLSL in the vertex shader, vec3: world position in the picture before */
export function tellMoves(sh, was, pars = '') {
  sh.vertexShader = `#ifdef SMALL\nvarying vec2 vMoves;\n${pars}\n#endif\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  #ifdef SMALL
  {
    vec4 pWas = projectionMatrix * ( viewMatrix * vec4( ${was}, 1.0 ) );
    vMoves = pWas.w > 0.1 && gl_Position.w > 0.1 ? gl_Position.xy / gl_Position.w - pWas.xy / pWas.w : vec2( 0.0 );
  }
  #endif`)}`;
  sh.fragmentShader = `#ifdef SMALL\nvarying vec2 vMoves;\n${PACK}#endif\n${sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
  #ifdef SMALL
  gl_FragColor.a = packMoves( vMoves );
  #endif`)}`;
}

/** The same for what does not know by how much. */
export function tellMoving(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  #ifdef SMALL\n  gl_FragColor.a = 1.5;\n  #endif');
}

import * as THREE from 'three'

/**
 * The air over the bay: a haze that thickens with distance and near the water,
 * and glows towards the sun. It replaces the plain fog of every material, so
 * land, characters, sea and sky all fade into the same horizon.
 *
 * One Float32Array feeds every shader. Three.js copies typed arrays between
 * materials by reference, which keeps all of them in step without a loop.
 *
 *   0  haze colour, density per metre
 *   1  glow colour towards the sun, tightness of the glow
 *   2  direction to the sun, how fast the haze thins with height
 *   3  height of the thickest haze, clear distance, strongest haze, time
 */
export const AIR = new Float32Array(16)
AIR.set([0.8, 0.7, 0.5, 0.01, 0.6, 0.4, 0.2, 6, 0, 0.5, -0.86, 0.06, 0, 10, 0.94, 0])

export const airUniform = { value: AIR }

export const AIR_GLSL = /* glsl */ `
uniform vec4 uAir[4];
vec3 airColor(vec3 dir) {
  float s = max(dot(dir, uAir[2].xyz), 0.);
  return uAir[0].rgb + uAir[1].rgb * (.68 * pow(s, uAir[1].w) + .15 * s * s);
}
float airAmount(vec3 ray) {
  float far = length(ray);
  float rise = ray.y;
  float k = uAir[2].w;
  float start = exp(-k * max(cameraPosition.y - uAir[3].x, -4.));
  float along = abs(rise * k) > .002 ? start * (1. - exp(-rise * k)) / (rise * k) : start;
  float depth = uAir[0].w * max(far - uAir[3].y, 0.) * along;
  return min(1. - exp(-depth), uAir[3].z);
}
vec3 applyAir(vec3 color, vec3 ray) {
  return mix(color, airColor(normalize(ray)), airAmount(ray));
}
`

let installed = false

/** Swaps the built-in fog for the haze. Must run before the first material compiles. */
export function installAir() {
  if (installed) return
  installed = true
  const chunk = THREE.ShaderChunk as Record<string, string>
  // Lit materials already carry the way to the camera; only the others need their own.
  const own = 'defined( USE_FOG ) && ! ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON ) )'
  chunk.fog_pars_vertex = /* glsl */ `
#if ${own}
  varying vec3 vAirRay;
#endif`
  chunk.fog_vertex = /* glsl */ `
#if ${own}
  vAirRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`
  chunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  #if ${own}
    varying vec3 vAirRay;
  #else
    #define vAirRay ( ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz )
  #endif
  ${AIR_GLSL}
#endif`
  chunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vAirRay);
#endif`
  for (const shader of Object.values(THREE.ShaderLib)) {
    if (shader.uniforms && 'fogColor' in shader.uniforms) shader.uniforms.uAir = airUniform
  }
}

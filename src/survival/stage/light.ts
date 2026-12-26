import * as THREE from 'three'

/** Small savings in the library's own light and shadow. What only the island needs is in `land.ts`. */

let installed = false

/** Lets all materials skip the flash lamps while they are dark. Runs before the first material compiles. */
export function installLights() {
  if (installed) return
  installed = true
  const chunk = THREE.ShaderChunk as Record<string, string>
  chunk.lights_pars_begin = `/** The directional lamp being worked out: 0 is the sun, -1 a flash. */\nint lampAt = -1;\n${chunk.lights_pars_begin}`
  chunk.lights_fragment_begin = chunk.lights_fragment_begin
    .replace(
      'getPointLightInfo( pointLight, geometryPosition, directLight );',
      `directLight.visible = pointLight.color != vec3( 0.0 );
      if ( directLight.visible ) getPointLightInfo( pointLight, geometryPosition, directLight );`,
    )
    // The first use belongs to the point lamps.
    .replace('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,')
    .replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'lampAt = UNROLLED_LOOP_INDEX;\n\t\tgetDirectionalLightInfo( directionalLight, directLight );',
    )
  // A shadow only needs the shape. Cloth with holes in it brings its own: see `gear/cloth.ts`.
  Object.assign(THREE.ShaderLib.depth, {
    vertexShader: /* glsl */ `
void main() {
  vec4 at = vec4(position, 1.);
  #ifdef USE_INSTANCING
    at = instanceMatrix * at;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * at;
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
  })
}

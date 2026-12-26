import * as THREE from 'three'
import { ARENA_SEA_LEVEL } from '../arena.ts'
import type { DetailTextures } from './bake.ts'
import type { Mood } from './moods.ts'
import { SKY_GLSL, skyUniforms } from './sky.ts'

const VERTEX = /* glsl */ `
varying vec3 vAt;
void main() {
  vAt = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`

/**
 * The sea is one flat, opaque sheet: waves, the sandy bottom seen through it,
 * the mirrored sky and the surf are all worked out per pixel, so nothing is
 * recomputed on the processor.
 */
const FRAGMENT = /* glsl */ `
varying vec3 vAt;
${SKY_GLSL}
uniform sampler2D uWaves, uSandMap;
uniform vec3 uDeep, uSandColor, uLight;
/** Direction of the great coral and its light. */
uniform vec4 uCoral;
uniform vec3 uCoralColor;

float shoreRadius(vec2 p) {
  float a = atan(p.y, p.x);
  return 21.5 + .85 * sin(a * 3. + .4) + .55 * cos(a * 5. - .8) + .3 * sin(a * 7. + 1.2);
}
void main() {
  vec2 p = vAt.xz;
  float time = uAir[3].w;
  vec3 ray = vAt - cameraPosition;
  float far = length(ray);
  vec3 v = ray / far;

  // Three sets of waves; the small ones melt away with distance.
  vec4 a = texture2D(uWaves, p * .043 + time * vec2(.011, .006));
  vec4 b = texture2D(uWaves, p.yx * .127 + time * vec2(-.017, .012));
  vec4 c = texture2D(uWaves, p * .39 + time * vec2(.03, -.021));
  float near = exp(-far * .035), middle = exp(-far * .008);
  vec2 slope = (a.xy * 2. - 1.) * (.2 + .18 * middle) + (b.xy * 2. - 1.) * .26 * middle + (c.xy * 2. - 1.) * .2 * near;
  float calm = mix(.55, 1., smoothstep(0., 9., length(p) - 23.));
  vec3 n = normalize(vec3(-slope.x * calm, 1., -slope.y * calm));

  // How deep it is: the beach slopes down from the shoreline.
  float off = length(p) - shoreRadius(p);
  float depth = clamp(off * .34 - .04, 0., 9.);
  float path = depth / max(-v.y, .22);

  // Sandy bottom, bent by the waves and lit by moving caustics.
  vec2 bed = p + slope * min(depth, 1.5) * .9;
  vec4 sand = texture2D(uSandMap, bed * .135);
  vec2 cs = bed * .19 + slope * .2;
  float ca = texture2D(uWaves, cs + time * .013).b, cb = texture2D(uWaves, cs.yx * 1.31 - time * .017).b;
  float caustic = smoothstep(.62, .98, ca * cb * 1.75);
  vec3 bottom = uSandColor * mix(.5, .95, sand.z) * .8 * (uLight * .55 + .3) * (1. + caustic * 2.2 * exp(-depth * .8));
  vec3 clear = exp(-path * vec3(1.05, .42, .34));
  vec3 water = uDeep * (.3 + .35 * uLight) + uDeep * uAir[0].rgb * .35;
  // Light shines through the crests towards the sun.
  vec3 sun = uAir[2].xyz;
  float through = pow(max(dot(v, sun), 0.), 3.) * smoothstep(.35, .9, a.b * .6 + b.b * .5);
  water += uDeep * uSun * through * .9;
  vec3 color = mix(water, bottom, clear);

  vec3 r = reflect(v, n);
  r.y = abs(r.y) + .02;
  r = normalize(r);
  float fresnel = .02 + .98 * pow(1. - max(dot(n, -v), 0.), 5.);
  vec3 mirror = skyGradient(r);
  float s = max(dot(r, sun), 0.);
  mirror += uSun * (1. - uWeather.z * .7) * (.55 * pow(s, 18.) + 2.6 * pow(s, 160.));
  // Broken glints near the sun's path.
  float glint = pow(s, 900.) * 34. * middle;
  // The coral throws a golden pillar on the water.
  vec2 flat_ = normalize(r.xz + 1e-4);
  float pillar = pow(max(dot(flat_, uCoral.xz), 0.), 420.) * (1. - smoothstep(.1, .52, r.y));
  mirror += uCoralColor * pillar * uCoral.w;
  color = mix(color, mirror, clamp(fresnel, 0., 1.)) + uSun * glint * fresnel * 2.;

  // Foam: lace drifting around the shore, rings of surf, and a few whitecaps.
  float lace = texture2D(uWaves, p * .21 + slope * .12 - time * .006).w;
  float wave = fract(off * .23 + time * .075 + lace * .16);
  float surf = smoothstep(.78, .97, wave) * smoothstep(1., .985, wave) * (1. - smoothstep(1.5, 9.5, off));
  float edge = 1. - smoothstep(-.1, .75 + .35 * sin(time * .55 + p.x * .2), off);
  float foam = clamp((surf * 1.15 + edge) * smoothstep(.2, .72, lace + edge * .35), 0., 1.);
  float caps = smoothstep(.86, .99, a.b * .55 + b.b * .5) * smoothstep(.45, .8, c.w) * middle * smoothstep(6., 20., off) * .5;
  foam = max(foam, caps);
  color = mix(color, (uLight * .7 + uAir[0].rgb * .45) * .92, foam * .85);

  gl_FragColor = vec4(applyAir(color, ray), 1.);
}`

export interface Sea {
  mesh: THREE.Mesh
  setMood(mood: Mood, coral: THREE.Vector3): void
}

export function createSea(textures: DetailTextures): Sea {
  const uniforms = {
    ...skyUniforms,
    uWaves: { value: textures.waves },
    uSandMap: { value: textures.sand },
    uDeep: { value: new THREE.Color() },
    uSandColor: { value: new THREE.Color() },
    uLight: { value: new THREE.Color() },
    uCoral: { value: new THREE.Vector4() },
    uCoralColor: { value: new THREE.Color() },
  }
  // A ring: under the island there is nothing to see.
  const geometry = new THREE.RingGeometry(19.5, 850, 96, 10)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    // Rings close together near the beach, wide apart far away.
    const x = position.getX(i)
    const z = position.getZ(i)
    const r = Math.hypot(x, z)
    const t = (r - 19.5) / (850 - 19.5)
    const next = 19.5 + (850 - 19.5) * t * t
    position.setXYZ(i, (x / r) * next, 0, (z / r) * next)
  }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: false }))
  mesh.name = 'Sea'
  mesh.position.y = ARENA_SEA_LEVEL
  mesh.frustumCulled = false
  mesh.renderOrder = 400
  mesh.userData.noOcclude = true
  return {
    mesh,
    setMood(mood, coral) {
      uniforms.uDeep.value.setHex(mood.sea)
      uniforms.uSandColor.value.setHex(mood.sand)
      uniforms.uLight.value.setHex(mood.sun).multiplyScalar(mood.sunPower * 0.22)
      const length = Math.hypot(coral.x, coral.z)
      uniforms.uCoral.value.set(coral.x / length, 0, coral.z / length, 0.55 * mood.coralPower)
      uniforms.uCoralColor.value.setHex(mood.coral)
    },
  }
}

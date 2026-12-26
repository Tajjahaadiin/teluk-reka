import * as THREE from 'three'
import { AIR_GLSL, airUniform } from './air.ts'
import type { Mood } from './moods.ts'

/** Uniforms shared by the sky dome and everything that mirrors it, such as the sea. */
export const skyUniforms = {
  uAir: airUniform,
  uZenith: { value: new THREE.Color() },
  uSky: { value: new THREE.Color() },
  uSun: { value: new THREE.Color() },
  uCloud: { value: new THREE.Color() },
  /** Cloud cover, stars, eclipse, spare. */
  uWeather: { value: new THREE.Vector4() },
  uNoise: { value: null as THREE.Texture | null },
}

/** `skylight.ts` works out the same gradient for the light on every surface; change both together. */
export const SKY_GLSL = /* glsl */ `
${AIR_GLSL}
uniform vec3 uZenith, uSky, uSun, uCloud;
uniform vec4 uWeather;
uniform sampler2D uNoise;

vec3 skyGradient(vec3 d) {
  float h = max(d.y, 0.);
  vec3 c = mix(uSky, uZenith, smoothstep(.1, .78, h));
  return mix(airColor(normalize(vec3(d.x, h * .35, d.z))), c, smoothstep(.0, .34, h));
}
`

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.);
  // Always behind everything, and only shaded where nothing covers it.
  gl_Position.z = gl_Position.w;
}`

const FRAGMENT = /* glsl */ `
varying vec3 vDir;
${SKY_GLSL}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

/** Stars on two grids wrapped around the dome: many faint ones, and a few that stand out. */
vec3 night(vec3 d, float time) {
  vec2 dome = vec2(atan(d.x, -d.z), asin(d.y));
  // The river of light: pale clouds of far stars, split by lanes of dust.
  float off = dot(d, vec3(.5, -.62, .604));
  float shore = exp(-off * off * 17.);
  vec2 river = vec2(atan(dot(d, vec3(-.396, -.784, -.477)), dot(d, vec3(-.77, 0., .638))), off);
  vec4 far = texture2D(uNoise, river * .23 + .37);
  vec4 fine = texture2D(uNoise, river * .74 + far.rg * .16);
  float lane = smoothstep(.02, .17, abs(off + (far.g - .5) * .5 + (fine.r - .5) * .16));
  float glow = shore * (.35 + .65 * lane) * smoothstep(.2, .85, far.r * .55 + fine.g * .55);
  vec3 light = mix(vec3(.18, .3, .72), vec3(.74, .7, .86), glow) * glow * .15;
  for (int i = 0; i < 2; i++) {
    bool faint = i == 0;
    vec2 cell = dome * (faint ? vec2(92., 100.) : vec2(33., 37.));
    vec2 id = floor(cell) + float(i) * 37.;
    float pick = hash21(id);
    float other = hash21(id + 11.3);
    vec2 at = vec2(hash21(id + 7.1), hash21(id + 3.7)) * .7 + .15;
    float size = faint ? .1 : .035 + .05 * other * other;
    float star = 1. - smoothstep(size * .15, size, length(fract(cell) - at));
    star *= faint ? step(.64 - glow * .55, pick) * (.18 + .4 * other) : step(.8, pick) * (.9 + other);
    star *= .72 + .28 * sin(time * (1.2 + other * 4.) + pick * 40.);
    light += mix(vec3(1., .84, .7), vec3(.72, .86, 1.), smoothstep(.1, .6, fract(other * 7.))) * star;
  }
  return light;
}

void main() {
  vec3 d = normalize(vDir);
  vec3 sun = uAir[2].xyz;
  float s = dot(d, sun);
  float time = uAir[3].w;
  vec3 color = skyGradient(d);
  float above = smoothstep(0., .1, d.y);

  if (uWeather.y > .01 && d.y > 0.) color += night(d, time) * uWeather.y * smoothstep(.04, .3, d.y);

  // The sun, or the ring of light around an eclipse.
  float disc = smoothstep(.99955, .9998, s);
  float corona = pow(max(s, 0.), 900.);
  float dark = smoothstep(.99915, .9993, s) * uWeather.z;
  color += uSun * (disc * 22. * (1. - uWeather.z) + corona * 3.2) * (1. - dark);
  color += uSun * uWeather.z * 2.6 * smoothstep(.9958, .9993, s) * (1. - dark);
  color = mix(color, vec3(.004), dark);

  // Two drifting cloud layers, lit from the side of the sun.
  if (d.y > .005) {
    vec2 plane = d.xz / (d.y + .14);
    vec2 wind = vec2(time * .0016, time * .0007);
    vec2 toSun = normalize(sun.xz + 1e-4) * .035;
    float bend = texture2D(uNoise, plane * .016 + wind * .4).r;
    vec2 uv = plane * vec2(.052, .066) + wind + bend * .12;
    vec4 a = texture2D(uNoise, uv);
    vec4 b = texture2D(uNoise, uv * 2.7 + wind * 2.);
    vec4 lit = texture2D(uNoise, uv + toSun);
    float body = a.r * .66 + a.g * .2 + b.r * .22;
    float bodySun = lit.r * .66 + lit.g * .2 + b.r * .22;
    float edge = 1.06 - uWeather.x * .72;
    float thick = smoothstep(edge - .2, edge + .16, body);
    float light = clamp(.55 + (body - bodySun) * 5., 0., 1.);
    vec3 shade = mix(uZenith, uAir[0].rgb, .45) * .62 + uCloud * .1;
    vec3 bright = uCloud * (.72 + .5 * max(s, 0.)) + uSun * .55 * pow(max(s, 0.), 7.);
    vec3 cloud = mix(shade, bright, light);
    // Thin edges in front of the sun catch fire.
    cloud += uSun * 1.5 * pow(max(s, 0.), 22.) * (1. - thick);
    float fade = smoothstep(.015, .2, d.y);
    color = mix(color, cloud, thick * fade * .94);

    // High, wind-combed veil.
    vec2 veilUv = plane * vec2(.018, .075) + wind * 1.7 + bend * .07;
    float veil = texture2D(uNoise, veilUv).b;
    color += uCloud * .13 * smoothstep(.42, .85, veil) * fade * (1. - thick);
  }
  // Everything sinks into the haze towards the horizon.
  color = mix(airColor(d), color, above * .92 + .08 * step(0., d.y));
  gl_FragColor = vec4(color, 1.);
}`

export function createSky(noise: THREE.Texture) {
  skyUniforms.uNoise.value = noise
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  )
  dome.name = 'Sky'
  dome.frustumCulled = false
  // Drawn after the solid world, so hidden pixels cost nothing.
  dome.renderOrder = 500

  function setMood(mood: Mood) {
    skyUniforms.uZenith.value.setHex(mood.zenith)
    skyUniforms.uSky.value.setHex(mood.sky)
    skyUniforms.uSun.value.setHex(mood.sun)
    skyUniforms.uCloud.value.setHex(mood.cloud)
    skyUniforms.uWeather.value.set(mood.cover, mood.stars, mood.eclipse, 0)
  }

  return { dome, setMood }
}

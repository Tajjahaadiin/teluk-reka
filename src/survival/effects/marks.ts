import * as THREE from 'three'
import type { DetailTextures } from '../stage/bake.ts'

/** Marks that attacks leave on the ground. */
export const CRACK = 0
export const WAVE = 1
export const SCORCH = 2
export const LIGHT = 3
export const GASH = 4
export const RIPPLE = 5
export const SEAL = 6

export type MarkKind = 0 | 1 | 2 | 3 | 4 | 5 | 6

const CAPACITY = 48

const VERTEX = /* glsl */ `
attribute vec4 aSpot; // x, y, z, turn
attribute vec4 aShape; // radius, kind, born, life
attribute vec4 aTint; // colour, power
uniform float uNow;
varying vec2 vQ;
varying vec4 vState; // kind, share of life, seed, seconds
varying vec4 vTint;
varying vec2 vAt;
void main() {
  float age = uNow - aShape.z;
  float t = age / aShape.w;
  if (t < 0. || t >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec2 q = position.xz;
  vec2 r = mat2(c, -s, s, c) * q * aShape.x;
  vec3 at = vec3(aSpot.x + r.x, aSpot.y, aSpot.z + r.y);
  vQ = q;
  vAt = at.xz;
  vState = vec4(aShape.y, t, fract(aSpot.w * 7.31 + aSpot.x), age);
  vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`

const FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vState;
varying vec4 vTint;
varying vec2 vAt;
uniform sampler2D uNoise, uWaves;

void main() {
  float d = length(vQ);
  if (d > 1.) discard;
  float kind = vState.x, t = vState.y, seed = vState.z, age = vState.w;
  float angle = atan(vQ.y, vQ.x);
  vec3 light = vec3(0.);
  float dark = 0.;
  if (kind == 0.) {
    // Broken stone: a net of cracks, glowing at first, then cold.
    vec2 q = vQ * (.42 + .2 * d) + seed * 3.;
    float net = texture2D(uWaves, q * .62).w;
    float fine = texture2D(uWaves, q * 1.7 + .4).w;
    float ray = pow(abs(sin(angle * 4.5 + seed * 20. + texture2D(uNoise, vQ * .2 + seed).r * 5.)), 26.) * smoothstep(1., .1, d);
    float reach = smoothstep(1., .25, d + (texture2D(uNoise, vQ * .35 + seed).r - .5) * .6);
    float line = clamp(smoothstep(.58, .9, net) + smoothstep(.8, 1., fine) * .5 + ray, 0., 1.) * reach;
    float cool = exp(-age * 2.3);
    light = vTint.rgb * line * cool * 2.6 + vTint.rgb * reach * reach * cool * cool * .22;
    dark = (line * .75 + reach * reach * .3) * (1. - smoothstep(.55, 1., t));
  } else if (kind == 1.) {
    // Expanding wave of air and dust.
    float front = 1. - pow(1. - t, 2.6);
    float n = texture2D(uNoise, vec2(angle * .32 + seed, d * .22)).r;
    float r = d - (n - .5) * .09;
    float band = smoothstep(front - .3 * (1. - t) - .03, front, r) * smoothstep(front + .025, front, r);
    float rim = exp(-pow((r - front + .015) * 42., 2.));
    light = vTint.rgb * (band * .75 + rim * 1.5) * pow(1. - t, 1.4);
  } else if (kind == 2.) {
    float n = texture2D(uNoise, vQ * .3 + seed).r;
    float body = smoothstep(1., .2, d + (n - .5) * .9);
    float ember = smoothstep(.62, .9, texture2D(uNoise, vQ * .7 + seed * 2.).g) * body;
    light = vTint.rgb * ember * exp(-age * 1.6) * 1.8;
    dark = body * .62 * (1. - smoothstep(.5, 1., t));
  } else if (kind == 3.) {
    // Light thrown on the floor by a flash.
    float body = pow(max(1. - d, 0.), 2.2);
    light = vTint.rgb * body * (1. - t) * (1. - t);
  } else if (kind == 4.) {
    // Long gash along the local z axis.
    float n = texture2D(uNoise, vec2(vQ.y * .7 + seed, seed)).a - .5;
    float across = abs(vQ.x + n * .05) * 26.;
    float body = smoothstep(1., .55, across + pow(abs(vQ.y), 3.) * .9) * smoothstep(1., .8, abs(vQ.y));
    float glow = exp(-across * .5) * smoothstep(1., .5, abs(vQ.y));
    light = vTint.rgb * (body * 2.4 + glow * .5) * exp(-age * 3.4);
    dark = body * .8 * (1. - smoothstep(.5, 1., t));
  } else if (kind == 5.) {
    float front = 1. - pow(1. - t, 2.);
    float rings = 0.;
    for (int i = 0; i < 3; i++) {
      float r = front - float(i) * .2;
      rings += r > 0. ? exp(-pow((d - r) * 30., 2.)) * (1. - float(i) * .3) : 0.;
    }
    light = vTint.rgb * rings * (1. - t) * (1. - t);
  } else {
    // A seal of light: two circles and turning signs.
    float show = smoothstep(0., .12, t) * (1. - smoothstep(.6, 1., t));
    float r = d;
    float line = exp(-pow((r - .93) * 60., 2.)) + exp(-pow((r - .72) * 70., 2.)) * .8 + exp(-pow((r - .3) * 60., 2.)) * .5;
    float turn = angle + age * .9;
    float teeth = step(.72, r) * step(r, .93) * smoothstep(.72, .9, abs(sin(turn * 9.))) * smoothstep(.3, .7, texture2D(uNoise, vec2(floor(turn * 2.86) * .37, .2)).a + .15);
    float star = max(0., 1. - abs(r * cos(mod(turn * -.6, 1.0472) - .5236) - .52) * 40.) * step(r, .72);
    light = vTint.rgb * (line + teeth * .7 + star * .7 + smoothstep(1., 0., r) * .1) * show;
  }
  light *= vTint.w;
  if (max(light.r + light.g + light.b, dark) < .004) discard;
  gl_FragColor = vec4(light, clamp(dark, 0., 1.));
}`

export interface Marks {
  mesh: THREE.Mesh
  add(kind: MarkKind, x: number, y: number, z: number, radius: number, color: number, life: number, power?: number, turn?: number): void
  update(dt: number): void
  clear(): void
}

export function createMarks(textures: DetailTextures): Marks {
  const quad = new THREE.PlaneGeometry(2, 2)
  quad.rotateX(-Math.PI / 2)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.instanceCount = CAPACITY
  const buffer = (name: string) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return attribute
  }
  const spot = buffer('aSpot')
  const shape = buffer('aShape')
  const tint = buffer('aTint')
  const empty = () => {
    for (let i = 0; i < CAPACITY; i++) shape.setXYZW(i, 0, 0, -1e3, 0.001)
    // Named in full: a mark added in the same picture would otherwise send only itself.
    shape.addUpdateRange(0, CAPACITY * 4)
    shape.needsUpdate = true
  }
  empty()
  const uniforms = { uNow: { value: 0 }, uNoise: { value: textures.noise }, uWaves: { value: textures.waves } }
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  )
  mesh.name = 'GroundMarks'
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  mesh.matrixAutoUpdate = false
  const color = new THREE.Color()
  let now = 0
  let cursor = 0
  let busyUntil = -1
  return {
    mesh,
    add(kind, x, y, z, radius, hex, life, power = 1, turn = Math.random() * Math.PI * 2) {
      color.setHex(hex)
      // Every newer mark lies a hair higher, so overlapping ones do not flicker.
      spot.setXYZW(cursor, x, y + 0.035 + cursor * 0.0004, z, turn)
      shape.setXYZW(cursor, radius, kind, now, life)
      tint.setXYZW(cursor, color.r, color.g, color.b, power)
      for (const attribute of [spot, shape, tint]) {
        attribute.addUpdateRange(cursor * 4, 4)
        attribute.needsUpdate = true
      }
      busyUntil = Math.max(busyUntil, now + life)
      cursor = (cursor + 1) % CAPACITY
    },
    update(dt) {
      now += dt
      uniforms.uNow.value = now
      mesh.visible = busyUntil > now
    },
    clear() {
      for (const attribute of [spot, shape, tint]) attribute.clearUpdateRanges()
      empty()
      busyUntil = -1
    },
  }
}

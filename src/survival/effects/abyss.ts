import * as THREE from 'three'
import { Craft, craftMaterial, ease, finish, put, sweep, v3 } from '../gear/craft.ts'
import { TIDE_WIDTH } from '../abyssSkills.ts'
import type { Projectile } from '../types.ts'

/** What only the rulers of the deep throw at the hero: walls of water, lightning and coral. */

const WATER_VERTEX = /* glsl */ `
uniform vec4 uTide; // radius, share of life, seed, seconds
uniform float uWay; // 1 runs outwards, -1 closes in
varying vec3 vTide; // round, up the wave, height
varying vec3 vRay;
varying vec3 vN;
varying vec2 vPlace;
uniform sampler2D uNoise;
void main() {
  float a = position.x, up = position.y;
  vec2 way = vec2(cos(a), sin(a));
  // Uneven crests that close after a full turn: long hills, and torn water on top of them.
  float turn = a / 6.28319;
  float hills = .5 + .3 * sin(a * 5. + uTide.z * 9. + uTide.w * 1.6) + .2 * sin(a * 11. - uTide.w * 2.3 + uTide.z);
  float torn = texture2D(uNoise, vec2(turn * 13. + uTide.z, uTide.w * .35)).r + .6 * texture2D(uNoise, vec2(turn * 37. - uTide.z, uTide.w * .6)).a - .8;
  float grow = smoothstep(0., 1.6, uTide.x - 2.) * (1. - smoothstep(.55, 1., uTide.y));
  float tall = (.66 + .5 * hills) * grow;
  // Profile: a long back, a lip that hangs over, and a hollow front below it.
  float back = smoothstep(.0, .66, up), front = smoothstep(.66, 1., up);
  float peak = smoothstep(.4, .66, up) * (1. - front);
  float along = mix(-2.7, .2, up < .66 ? up / .66 : 1.) + (.34 + .3 * hills) * smoothstep(.44, .66, up) * pow(1. - front, 1.8) + .5 * torn * peak;
  float high = max(0., pow(back, 2.1) * (1. - pow(front, 1.2)) + .62 * torn * peak);
  along *= uWay;
  vec3 at = vec3(way.x * max(0., uTide.x + along), high * tall, way.y * max(0., uTide.x + along));
  vTide = vec3(a, up, high * tall);
  vPlace = way * (uTide.x * .35 + along + (1. - high) * front * 1.3);
  vN = normalize(vec3(uWay * way.x * mix(-.5, 1., front), mix(.8, .3, front), uWay * way.y * mix(-.5, 1., front)));
  vec4 world = modelMatrix * vec4(at, 1.);
  vRay = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

const WATER_FRAGMENT = /* glsl */ `
uniform vec4 uTide;
uniform vec3 uColor;
uniform vec3 uSky;
uniform sampler2D uNoise;
varying vec3 vTide;
varying vec3 vRay;
varying vec3 vN;
varying vec2 vPlace;
void main() {
  float up = vTide.y;
  // Foam lies on the water like lace: thin walls between holes, bent by the current.
  vec2 bend = texture2D(uNoise, vPlace * .21 + uTide.z).ra - .5;
  float n = texture2D(uNoise, vPlace * .3 + bend * .3 - uTide.w * .05).r;
  float m = texture2D(uNoise, vPlace * .62 - bend * .4 + uTide.z).a;
  float fine = texture2D(uNoise, vPlace * 1.7 + bend * .5 - uTide.w * .12).r;
  float web = 1. - smoothstep(0., .13, abs(n - .5 + (m - .5) * .35));
  float lace = clamp(web * (.45 + fine) - .12, 0., 1.);
  // It breaks along the lip and thins out down the long back.
  float crest = smoothstep(.5, .64, up) * smoothstep(.76, .66, up);
  float churn = smoothstep(.42, .7, fine * .6 + m * .35 + crest * .22);
  float foam = max(lace * smoothstep(.02, .3, up) * smoothstep(.97, .8, up) * .7, churn * crest);
  // The foot of the wave boils.
  foam = max(foam, smoothstep(.86, 1., up) * smoothstep(.3, .56, fine * .6 + m * .4));
  float glance = pow(1. - abs(dot(normalize(vN), normalize(vRay))), 3.);
  float light = smoothstep(0., .8, vTide.z);
  // Light falls through the thin lip; below it the water is deep.
  float thin = smoothstep(.36, .62, up) * smoothstep(.92, .68, up);
  vec3 water = mix(uColor * .025, uColor * .2, light * (.2 + n * .9)) + uSky * glance * .55;
  water += uColor * thin * (.2 + 1.1 * n * n) * .85;
  vec3 color = mix(water, vec3(.8, .95, .92) * (.5 + uSky * .9), foam);
  float gone = smoothstep(.62, 1., uTide.y);
  // The back ends in rags of foam, not in a line.
  float rag = smoothstep(0., .34, up - .16 * m);
  float body = rag * smoothstep(gone * 1.05, gone * 1.05 + .3, n + .32);
  float alpha = body * mix(.42 + .3 * smoothstep(.2, .6, up), .95, max(foam, light * .8));
  if (alpha < .01) discard;
  gl_FragColor = vec4(color * alpha, alpha);
}`

const BOLT_VERTEX = /* glsl */ `
attribute vec3 aBolt; // height 0..1, side, strand
uniform vec3 uBolt; // seconds since the strike, seed, height
varying vec2 vBolt; // side, strand
varying float vHigh;
float dice(float n) { return fract(sin(n * 78.233 + uBolt.y * 13.7) * 43758.5453) * 2. - 1.; }
vec2 path(float t, float strand) {
  // Jumps from joint to joint; the foot of the main stroke stands still.
  float joints = 13., i = floor(t * joints), f = fract(t * joints);
  float beat = floor(uBolt.x * 22.);
  vec2 a = vec2(dice(i + strand * 31. + beat), dice(i + 50. + strand * 17. + beat));
  vec2 b = vec2(dice(i + 1. + strand * 31. + beat), dice(i + 51. + strand * 17. + beat));
  return mix(a, b, f) * (.12 + .5 * t) * smoothstep(0., .1, t);
}
void main() {
  float t = aBolt.x, strand = aBolt.z;
  vec2 way = path(t, 0.);
  if (strand > .5) {
    // Branches leave the main stroke half way up.
    float root = .35 + .25 * fract(strand * .618 + uBolt.y);
    float down = root * (1. - t * .8);
    way = path(down, 0.) + vec2(dice(strand), dice(strand + 7.)) * t * 2.6 + path(t, strand) * .7;
    t = down + t * .02;
  }
  vec4 eye = viewMatrix * modelMatrix * vec4(way.x, t * uBolt.z, way.y, 1.);
  eye.x += aBolt.y * (strand > .5 ? .16 : .34);
  vBolt = vec2(aBolt.y, strand);
  vHigh = aBolt.x;
  gl_Position = projectionMatrix * eye;
}`

const BOLT_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBolt;
varying vec2 vBolt;
varying float vHigh;
void main() {
  float x = abs(vBolt.x);
  float age = uBolt.x;
  // Strikes twice, then burns out.
  float power = exp(-age * 13.) + .8 * exp(-abs(age - .13) * 26.) * step(.1, age);
  float core = smoothstep(.2, .05, x), glow = pow(max(1. - x, 0.), 2.6);
  float end = vBolt.y > .5 ? 1. - vHigh : smoothstep(1., .7, vHigh);
  vec3 color = (uColor * glow * 1.7 + vec3(1.9, 1.8, 2.1) * core) * power * end * (vBolt.y > .5 ? .6 : 1.);
  if (color.r + color.g + color.b < .004) discard;
  gl_FragColor = vec4(color, 0.);
}`

const TIDES = 7
const BOLTS = 6
const SPIKES = 128
const SPIKE_LIFE = 1.25

interface Spike {
  x: number
  y: number
  z: number
  turn: number
  lean: number
  size: number
  born: number
}

export interface AbyssEffects {
  root: THREE.Group
  setNoise(noise: THREE.Texture): void
  /** Light of the sky on water. */
  setSky(color: THREE.Color): void
  strike(x: number, y: number, z: number, color: number): void
  /** One horn of coral breaks out of the ground after `delay` seconds. */
  spike(x: number, y: number, z: number, turn: number, size: number, delay: number): void
  tides(projectiles: readonly Projectile[], time: number): void
  update(dt: number): void
  clear(): void
}

function tideGeometry(): THREE.BufferGeometry {
  const around = 216
  const rows = 20
  const position = new Float32Array((around + 1) * (rows + 1) * 3)
  const index: number[] = []
  for (let i = 0; i <= around; i++) {
    for (let j = 0; j <= rows; j++) {
      const at = (i * (rows + 1) + j) * 3
      position[at] = (i / around) * Math.PI * 2
      position[at + 1] = j / rows
      if (i === around || j === rows) continue
      const a = i * (rows + 1) + j
      index.push(a, a + 1, a + rows + 1, a + 1, a + rows + 2, a + rows + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setIndex(index)
  return geometry
}

function boltGeometry(): THREE.BufferGeometry {
  const strands = 5
  const steps = 26
  const bolt: number[] = []
  const index: number[] = []
  for (let k = 0; k < strands; k++) {
    for (let i = 0; i <= steps; i++) {
      const row = bolt.length / 3
      bolt.push(i / steps, -1, k, i / steps, 1, k)
      if (i < steps) index.push(row, row + 1, row + 2, row + 1, row + 3, row + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(bolt.length), 3))
  geometry.setAttribute('aBolt', new THREE.Float32BufferAttribute(bolt, 3))
  geometry.setIndex(index)
  return geometry
}

/** A cluster of twisted horns, two metres high, foot in the origin. */
function spikeMesh(): THREE.Mesh {
  const craft = new Craft()
  const wine = new THREE.Color(0x4d101c)
  const ember = new THREE.Color(0xffa27a)
  const horn = (lean: number, turn: number, tall: number, wide: number) => {
    const x = Math.sin(turn) * lean
    const z = Math.cos(turn) * lean
    craft.add(
      sweep({
        path: [v3(x * 0.1, -0.35, z * 0.1), v3(x * 0.3, tall * 0.35, z * 0.3), v3(x * 0.72, tall * 0.72, z * 0.72), v3(x * 1.25, tall, z * 1.25)],
        width: t => wide * (1 - t) ** 0.85 * (1 + 0.12 * Math.sin(t * 40)) + 0.004, steps: 18,
      }),
      finish(0xd9452f, 0.05, 0.36), put(0, 0, 0),
      (skin, u, v) => {
        const ridge = 0.5 + 0.5 * Math.sin((u + v * 2.2) * Math.PI * 6)
        skin.color.lerp(wine, 0.75 * ease(0.55, 0, v) + 0.25 * (1 - ridge)).lerp(ember, ease(0.6, 1, v) * 0.85)
        skin.glow = ease(0.55, 1, v) * 1.1
      },
    )
  }
  horn(0.18, 0.4, 2.0, 0.27)
  horn(0.62, 1.9, 1.25, 0.18)
  horn(0.58, 3.7, 1.4, 0.19)
  horn(0.66, 5.3, 0.95, 0.15)
  return craft.mesh('Tombak karang', craftMaterial())
}

export function createAbyssEffects(): AbyssEffects {
  const root = new THREE.Group()
  root.name = 'AbyssEffects'
  const noise = { value: null as THREE.Texture | null }
  const sky = { value: new THREE.Color(0.4, 0.5, 0.6) }

  const water = tideGeometry()
  const walls = Array.from({ length: TIDES }, () => {
    const uniforms = { uTide: { value: new THREE.Vector4() }, uWay: { value: 1 }, uColor: { value: new THREE.Color() }, uSky: sky, uNoise: noise }
    const mesh = new THREE.Mesh(
      water,
      new THREE.ShaderMaterial({
        uniforms, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }),
    )
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.renderOrder = 13
    root.add(mesh)
    return { mesh, uniforms }
  })

  const flash = boltGeometry()
  const bolts = Array.from({ length: BOLTS }, () => {
    const uniforms = { uColor: { value: new THREE.Color() }, uBolt: { value: new THREE.Vector3(9, 0, 17) } }
    const mesh = new THREE.Mesh(
      flash,
      new THREE.ShaderMaterial({
        uniforms, vertexShader: BOLT_VERTEX, fragmentShader: BOLT_FRAGMENT, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      }),
    )
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.renderOrder = 17
    root.add(mesh)
    return { mesh, uniforms }
  })

  const model = spikeMesh()
  const forest = new THREE.InstancedMesh(model.geometry, model.material, SPIKES)
  forest.name = 'Hutan karang'
  forest.count = 0
  forest.visible = false
  forest.frustumCulled = false
  forest.castShadow = false
  forest.receiveShadow = true
  root.add(forest)

  const spikes: Spike[] = []
  const matrix = new THREE.Matrix4()
  const spot = new THREE.Vector3()
  const size = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  let now = 0
  let next = 0

  return {
    root,
    setNoise(texture) {
      noise.value = texture
    },
    setSky(color) {
      sky.value.copy(color)
    },
    strike(x, y, z, color) {
      const { mesh, uniforms } = bolts[next++ % BOLTS]
      mesh.visible = true
      mesh.position.set(x, y, z)
      uniforms.uColor.value.setHex(color)
      uniforms.uBolt.value.set(0, (next * 0.618) % 1, 17)
    },
    spike(x, y, z, heading, scale, delay) {
      if (spikes.length >= SPIKES) spikes.shift()
      spikes.push({ x, y, z, turn: heading, lean: 0.16 + 0.12 * Math.abs(Math.sin(x * 3 + z)), size: scale, born: now + delay })
    },
    tides(projectiles, time) {
      let used = 0
      for (const p of projectiles) {
        if (p.behavior !== 'tide_ring' || used >= TIDES) continue
        const { mesh, uniforms } = walls[used++]
        mesh.visible = true
        mesh.position.set(p.x, p.y - 0.08, p.z)
        const way = (p.speed ?? 1) < 0 ? -1 : 1
        // A ring that closes in keeps its height until it meets itself.
        const share = way > 0 ? 1 - p.life / 3.2 : 0.55 * Math.max(0, 1 - p.life / 0.3)
        uniforms.uWay.value = way
        uniforms.uTide.value.set(p.radius + TIDE_WIDTH * 0.4 * way, share, (p.id * 0.37) % 1, time)
        uniforms.uColor.value.setHex(p.color)
      }
      for (let i = used; i < TIDES; i++) walls[i].mesh.visible = false
    },
    update(dt) {
      now += dt
      for (const { mesh, uniforms } of bolts) {
        if (!mesh.visible) continue
        uniforms.uBolt.value.x += dt
        if (uniforms.uBolt.value.x > 0.42) mesh.visible = false
      }
      while (spikes.length > 0 && now - spikes[0].born > SPIKE_LIFE + 0.3) spikes.shift()
      let count = 0
      for (const spike of spikes) {
        const age = now - spike.born
        if (age < 0 || age > SPIKE_LIFE) continue
        // Shoots up past its height, stands, and sinks back.
        const up = age < 0.07 ? age / 0.07 * 1.12 : age < 0.16 ? 1.12 - 0.12 * ((age - 0.07) / 0.09) : 1 - ease(0.72, 1, age / SPIKE_LIFE)
        euler.set(spike.lean, spike.turn, 0, 'YXZ')
        const wide = spike.size * (0.7 + 0.3 * Math.min(1, up))
        matrix.compose(spot.set(spike.x, spike.y - (1 - Math.min(1, up)) * spike.size * 1.5, spike.z), turn.setFromEuler(euler), size.set(wide, spike.size * Math.max(0.05, up), wide))
        forest.setMatrixAt(count++, matrix)
      }
      forest.count = count
      forest.visible = count > 0
      if (count > 0) forest.instanceMatrix.needsUpdate = true
    },
    clear() {
      spikes.length = 0
      forest.count = 0
      forest.visible = false
      for (const { mesh } of [...walls, ...bolts]) mesh.visible = false
    },
  }
}

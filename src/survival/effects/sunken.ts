import * as THREE from 'three'
import { arenaHeight } from '../arena.ts'
import { Craft, craftMaterial, ease, finish, lathe, line, put, sweep, v3, LENS, type Paint } from '../gear/craft.ts'
import { ANCHOR_FALL } from '../kingSkills.ts'
import type { Projectile } from '../types.ts'

/** What Samorg calls up from the sea bed: mines, anchors and their chains, and the sea itself. */

const MINES = 26
const ANCHORS = 14
const LINKS = 420
const CHAIN_LIFE = 1.15
const BUBBLES = 3
/** Anchors fall from here. */
const SKY = 24

const BLEND = {
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const

const AIR_VERTEX = /* glsl */ `
uniform vec4 uAir; // radius, share of life, seconds, seed
varying vec3 vAt;
varying float vRim;
void main() {
  vAt = position;
  float wobble = 1. + .012 * sin(position.y * 9. + uAir.z * 3.1) + .012 * sin(position.x * 7. - uAir.z * 2.3);
  vec4 view = modelViewMatrix * vec4(position * wobble, 1.);
  vRim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
  gl_Position = projectionMatrix * view;
}`

const AIR_FRAGMENT = /* glsl */ `
uniform vec4 uAir;
uniform sampler2D uNoise;
varying vec3 vAt;
varying float vRim;
void main() {
  float n = texture2D(uNoise, vAt.xz * .4 + vAt.y * .3 + uAir.z * .06).r;
  float rim = clamp(vRim, 0., 1.);
  float film = pow(rim, 2.6), foot = smoothstep(.16, 0., vAt.y);
  // Warm light in a cold flood: this is where to go. It trembles before it bursts.
  float shake = smoothstep(.72, 1., uAir.y) * (.5 + .5 * sin(uAir.z * 46.));
  vec3 color = mix(vec3(1., .82, .5), vec3(.7, 1., .95), n) * (film * 1.25 + foot * .8) + vec3(1., .7, .35) * .05;
  color += vec3(1.) * pow(rim, 9.) * .8 + vec3(1., .5, .3) * shake * film;
  float shine = smoothstep(.965, .99, dot(normalize(vAt), normalize(vec3(-.4, .75, .5))));
  gl_FragColor = vec4((color * .8 + shine) * smoothstep(0., .12, uAir.y), .03 + .12 * film);
}`

const SEA_VERTEX = /* glsl */ `
uniform vec4 uSea; // height, strength, seconds, surge
uniform sampler2D uNoise;
varying vec3 vAt;
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  float swell = sin(world.x * .5 + uSea.z * 1.7) * cos(world.z * .43 - uSea.z * 1.3);
  world.y = uSea.x + swell * (.05 + .3 * uSea.w) + .5 * uSea.w * (texture2D(uNoise, world.xz * .04 + uSea.z * .1).r - .5);
  vAt = world.xyz;
  vRay = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

const SEA_FRAGMENT = /* glsl */ `
uniform vec4 uSea;
uniform vec3 uColor;
uniform vec3 uHoles[${BUBBLES}]; // x, z, radius
uniform sampler2D uNoise;
varying vec3 vAt;
varying vec3 vRay;
void main() {
  float gap = 9.;
  for (int i = 0; i < ${BUBBLES}; i++) if (uHoles[i].z > 0.) gap = min(gap, length(vAt.xz - uHoles[i].xy) - uHoles[i].z);
  if (gap < 0.) discard;
  vec2 bend = texture2D(uNoise, vAt.xz * .05 + uSea.z * .03).ra - .5;
  float n = texture2D(uNoise, vAt.xz * .07 + bend * .3 - uSea.z * .04).b;
  float m = texture2D(uNoise, vAt.xz * .16 - bend * .35 + uSea.z * .03).b;
  float fine = texture2D(uNoise, vAt.xz * .5 + bend + uSea.z * .06).a;
  // Foam in long threads, torn up by the finer waves.
  float lace = smoothstep(.3, .95, n * .62 + m * .55) * (.45 + fine);
  float edge = smoothstep(.7, 0., gap);
  float shore = smoothstep(26., 20., length(vAt.xz));
  float glance = pow(1. - abs(normalize(vRay).y), 3.);
  vec3 color = uColor * (.05 + .2 * n + .3 * glance) + vec3(.75, .88, 1.) * (lace * (.16 + .7 * uSea.w) + edge * .8) + uColor * uSea.w * .6;
  float alpha = uSea.y * shore * clamp(.42 + .35 * lace + .5 * edge + .3 * uSea.w, 0., .94);
  gl_FragColor = vec4(color * uSea.y * shore, alpha);
}`

const FAN_VERTEX = /* glsl */ `
varying vec2 vFan;
void main() {
  vFan = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

const FAN_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec2 uFan; // strength, seconds
uniform sampler2D uNoise;
varying vec2 vFan;
void main() {
  // Dust and spray drift through the light.
  float n = texture2D(uNoise, vec2(vFan.x * .9 - uFan.y * .25, vFan.y * .5)).r, m = texture2D(uNoise, vFan * vec2(2.2, 1.1) + uFan.y * .1).a;
  float body = smoothstep(0., .25, vFan.y) * (1. - vFan.y * .35) * pow(1. - vFan.x, 1.3);
  float line = smoothstep(.86, 1., vFan.y);
  gl_FragColor = vec4(mix(uColor, vec3(1.), .35) * (body * (.1 + .34 * n * m) + line * .25 * (1. - vFan.x)) * uFan.x, 0.);
}`

const iron = finish(0x6d7883, 0.7, 0.44)
const rusty: Paint = (paint, u, v, at) => {
  const n = 0.5 + 0.5 * Math.sin(at.x * 9 + 2 * Math.sin(at.y * 7)) * Math.sin(at.z * 8 + at.y * 5)
  paint.color.lerp(new THREE.Color(0x9a5830), 0.75 * ease(0.45, 0.85, n)).multiplyScalar(0.75 + 0.35 * Math.sin(u * 6.28 + v * 5) ** 2)
  paint.rough = 0.4 + 0.35 * n
}

function mineShape(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  craft.add(new THREE.SphereGeometry(0.36, 34, 24), iron, null, (paint, u, v, at, normal) => {
    rusty(paint, u, v, at, normal)
    // A seam of light around its belly.
    const seam = line(v - 0.5, 0.05)
    const slot = line(Math.abs(v - 0.5) - 0.09, 0.02)
    paint.color.multiplyScalar(1 - 0.6 * slot).lerp(new THREE.Color(0xffb070), seam)
    paint.glow = seam * 2.4
  })
  const up = v3(0, 1, 0)
  const turn = new THREE.Quaternion()
  for (let i = 0; i < 11; i++) {
    const y = 0.92 - (i / 10) * 1.75
    const a = i * 2.39996
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const out = v3(Math.cos(a) * r, y, Math.sin(a) * r)
    if (Math.abs(y) < 0.14) continue
    craft.add(
      lathe([[0.075, 0], [0.066, 0.03], [0.04, 0.045], [0.034, 0.13], [0.046, 0.14], [0.044, 0.18], [0, 0.2]], 16),
      finish(0xb88a42, 0.9, 0.36), new THREE.Matrix4().compose(out.clone().multiplyScalar(0.335), turn.setFromUnitVectors(up, out), v3(1, 1, 1)),
      (paint, _u, v) => { paint.color.multiplyScalar(0.55 + 0.6 * v) },
    )
  }
  return craft.mesh('Ranjau', material)
}

/** Three metres of iron; its crown lies in the origin, the shackle above. */
function anchorShape(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  const add = (shape: THREE.BufferGeometry, place?: THREE.Matrix4) => craft.add(shape, iron, place, rusty)
  add(sweep({ path: [v3(0, 0, 0), v3(0, 1.4, 0), v3(0, 2.7, 0)], width: t => 0.17 - 0.06 * t, steps: 24, lids: true }))
  add(new THREE.TorusGeometry(0.24, 0.06, 12, 30).translate(0, 2.94, 0))
  add(sweep({ path: [v3(0, 2.36, -0.95), v3(0, 2.36, 0), v3(0, 2.36, 0.95)], width: t => 0.055 + 0.06 * Math.sin(Math.PI * t), steps: 24, lids: true }))
  for (const end of [1, -1]) add(new THREE.SphereGeometry(0.1, 16, 12).translate(0, 2.36, end * 0.95))
  add(sweep({ path: [v3(-1.25, 0.95, 0), v3(-0.95, 0.28, 0), v3(0, -0.12, 0), v3(0.95, 0.28, 0), v3(1.25, 0.95, 0)], width: t => 0.05 + 0.15 * Math.sin(Math.PI * t), height: t => 0.05 + 0.1 * Math.sin(Math.PI * t), steps: 50, section: LENS }))
  for (const side of [1, -1]) {
    add(sweep({ path: [v3(side * 0.84, 0.5, 0), v3(side * 1.16, 0.88, 0), v3(side * 1.4, 1.42, 0)], width: t => 0.36 * Math.sin(Math.PI * (0.3 + 0.7 * t)) + 0.002, height: () => 0.05, up: v3(-side * 0.8, 0.6, 0), section: LENS, steps: 20 }))
  }
  // Its chain runs up to a ship that nobody sees.
  for (let i = 0; i < 46; i++) {
    add(new THREE.TorusGeometry(0.13, 0.036, 6, 12).applyMatrix4(put(0, 3.26 + i * 0.31, 0, 0, (i % 2) * Math.PI / 2 + 0.2, 0, 0.8, 1.45, 1)))
  }
  return craft.mesh('Jangkar', material)
}

export interface SunkenEffects {
  root: THREE.Group
  setNoise(noise: THREE.Texture): void
  /** Mines and anchors on their way, and those that lie there. */
  sync(projectiles: readonly Projectile[], time: number): void
  chain(x: number, z: number, toX: number, toZ: number): void
  bubble(x: number, z: number, radius: number, duration: number): void
  flood(): void
  /** The light that falls from his helmet onto the sweeping beam. */
  fan(x: number, y: number, z: number, angle: number, length: number, color: number): void
  update(dt: number): void
  clear(): void
}

export function createSunkenEffects(): SunkenEffects {
  const root = new THREE.Group()
  root.name = 'SunkenEffects'
  const noise = { value: null as THREE.Texture | null }
  const material = craftMaterial()
  const herd = (model: THREE.Mesh, count: number) => {
    const mesh = new THREE.InstancedMesh(model.geometry, model.material, count)
    mesh.name = model.name
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const mines = herd(mineShape(material), MINES)
  const anchors = herd(anchorShape(material), ANCHORS)
  const link = new Craft()
  link.add(new THREE.TorusGeometry(0.15, 0.045, 8, 18).scale(0.85, 1, 1.5).rotateY(Math.PI / 2).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), iron, null, rusty)
  const links = herd(link.mesh('Rantai', material), LINKS)
  links.castShadow = false

  const holes = Array.from({ length: BUBBLES }, () => new THREE.Vector3())
  const domes = holes.map(() => {
    const uniforms = { uAir: { value: new THREE.Vector4() }, uNoise: noise }
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({ ...BLEND, uniforms, vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT }))
    mesh.visible = false
    mesh.renderOrder = 14
    root.add(mesh)
    return { mesh, uniforms, age: 0, life: 1, radius: 1 }
  })
  const seaUniforms = { uSea: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color(0x3f78d8) }, uHoles: { value: holes }, uNoise: noise }
  const sea = new THREE.Mesh(new THREE.RingGeometry(0.01, 26, 72, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...BLEND, uniforms: seaUniforms, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT }))
  sea.visible = false
  sea.frustumCulled = false
  sea.renderOrder = 12
  root.add(sea)
  let surge = 0
  let level = 0
  let next = 0

  const fanUniforms = { uColor: { value: new THREE.Color() }, uFan: { value: new THREE.Vector2() }, uNoise: noise }
  const fanShape = new THREE.BufferGeometry()
  fanShape.setAttribute('position', new THREE.Float32BufferAttribute([1, -1].flatMap(way => [0, 0, 0, 0, -0.4, way * 0.02, 0, -1, way, 0, 0, 0]), 3))
  fanShape.setAttribute('uv', new THREE.Float32BufferAttribute([1, -1].flatMap(() => [0, 0, 0, 1, 1, 1, 1, 0]), 2))
  fanShape.setIndex([0, 1, 2, 4, 5, 6])
  const fan = new THREE.Mesh(fanShape, new THREE.ShaderMaterial({ ...BLEND, uniforms: fanUniforms, vertexShader: FAN_VERTEX, fragmentShader: FAN_FRAGMENT }))
  fan.visible = false
  fan.frustumCulled = false
  fan.renderOrder = 15
  root.add(fan)
  let lit = 0

  const chains: { x: number; z: number; toX: number; toZ: number; age: number }[] = []
  const matrix = new THREE.Matrix4()
  const spot = new THREE.Vector3()
  const size = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const tint = new THREE.Color()

  return {
    root,
    setNoise(texture) {
      noise.value = texture
    },
    sync(projectiles, time) {
      let bombs = 0
      let irons = 0
      for (const p of projectiles) {
        if ((p.behavior === 'mine' || p.shape === 'mine') && bombs < MINES) {
          const left = p.behavior === 'mine' ? p.detonateAt ?? 0 : 1
          const flying = p.vx !== 0 || p.vz !== 0
          euler.set(flying ? time * 7 : 0.3 * Math.sin(p.id), p.id * 1.7, flying ? time * 5 : 0.3 * Math.cos(p.id * 2))
          // It swells before it bursts, and blinks faster and faster.
          const near = ease(0.72, 0, left)
          matrix.compose(spot.set(p.x, p.y, p.z), turn.setFromEuler(euler), size.setScalar(1.15 + 0.4 * near ** 3))
          mines.setMatrixAt(bombs, matrix)
          const blink = near > 0 ? 0.5 + 0.5 * Math.sin(40 * near ** 2) : 0
          mines.setColorAt(bombs++, tint.setRGB(1 + 2.6 * blink, 1 + 0.5 * blink, 1 + 0.2 * blink))
        } else if (p.behavior === 'anchor' && irons < ANCHORS) {
          const left = Math.max(0, p.detonateAt ?? 0) / ANCHOR_FALL
          const floor = arenaHeight(p.x, p.z)
          const down = (p.detonateAt ?? 0) > 0
          // Half buried and leaning; at the end of its life the sand takes it.
          const sink = ease(0.5, 0, p.life) * 3
          euler.set(0.24 * Math.sin(p.id * 2.1), p.id * 1.3, 0.26 * Math.cos(p.id * 1.7), 'YXZ')
          matrix.compose(spot.set(p.x, floor + (down ? SKY * (1 - (1 - left) ** 2) : 0) + 0.05 - sink, p.z), turn.setFromEuler(euler), size.setScalar(0.92))
          anchors.setMatrixAt(irons++, matrix)
        }
      }
      for (const [mesh, count] of [[mines, bombs], [anchors, irons]] as const) {
        mesh.count = count
        mesh.visible = count > 0
        if (count === 0) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
    chain(x, z, toX, toZ) {
      chains.push({ x, z, toX, toZ, age: 0 })
    },
    bubble(x, z, radius, duration) {
      const i = next++ % BUBBLES
      const dome = domes[i]
      Object.assign(dome, { age: 0, life: duration, radius })
      dome.mesh.visible = true
      dome.mesh.position.set(x, arenaHeight(x, z) - 0.02, z)
      holes[i].set(x, z, 0)
    },
    flood() {
      surge = 1
      next = 0
    },
    fan(x, y, z, angle, length, color) {
      fan.position.set(x, y, z)
      fan.rotation.y = angle
      fan.scale.set(1, Math.max(0.5, y - arenaHeight(x, z) - 0.9), length)
      fanUniforms.uColor.value.setHex(color)
      lit = 0.14
    },
    update(dt) {
      let wet = 0
      domes.forEach((dome, i) => {
        if (!dome.mesh.visible) return
        dome.age += dt
        const share = dome.age / dome.life
        if (share >= 1.06) {
          dome.mesh.visible = false
          holes[i].z = 0
          return
        }
        const grow = 1 - (1 - Math.min(1, dome.age / 0.45)) ** 3
        dome.mesh.scale.setScalar(Math.max(0.01, dome.radius * grow))
        holes[i].z = dome.radius * grow * 0.99
        dome.uniforms.uAir.value.set(dome.radius, share, dome.uniforms.uAir.value.z + dt, i)
        wet = Math.max(wet, Math.min(1, share))
      })
      surge = Math.max(0, surge - dt * 1.7)
      const goal = wet > 0 ? 0.12 + 0.75 * wet ** 2 : -0.3
      level += ((surge > 0 ? Math.max(goal, 1.9 * surge) : goal) - level) * Math.min(1, dt * (surge > 0.8 ? 26 : 5))
      const { uSea } = seaUniforms
      const power = Math.min(1, Math.max(wet > 0 ? 0.35 + 0.65 * wet : 0, surge))
      uSea.value.set(level, uSea.value.y + (power - uSea.value.y) * Math.min(1, dt * 7), uSea.value.z + dt, surge)
      sea.visible = uSea.value.y > 0.02

      lit = Math.max(0, lit - dt)
      const { uFan } = fanUniforms
      uFan.value.set(uFan.value.x + ((lit > 0 ? 1 : 0) - uFan.value.x) * Math.min(1, dt * 12), uFan.value.y + dt)
      fan.visible = uFan.value.x > 0.02

      while (chains.length > 0 && chains[0].age > CHAIN_LIFE) chains.shift()
      let count = 0
      for (const chain of chains) {
        chain.age += dt
        const { x, z, toX, toZ, age } = chain
        const length = Math.hypot(toX - x, toZ - z)
        const many = Math.max(2, Math.round(length / 0.36))
        const heading = Math.atan2(toX - x, toZ - z)
        // Torn out of the sand, it rings like a string and falls back.
        const up = Math.min(1, age / 0.05) * (1 - ease(CHAIN_LIFE * 0.6, CHAIN_LIFE, age))
        const ring = 0.5 * Math.exp(-age * 5) * Math.sin(age * 60)
        const heat = Math.exp(-age * 4)
        for (let i = 0; i < many && count < LINKS; i++) {
          const t = (i + 0.5) / many
          const px = x + (toX - x) * t
          const pz = z + (toZ - z) * t
          euler.set(0, heading, (i % 2) * Math.PI / 2 + 0.3, 'YXZ')
          matrix.compose(spot.set(px, arenaHeight(px, pz) - 0.25 + up * (0.78 + ring * Math.sin(Math.PI * t)), pz), turn.setFromEuler(euler), size.setScalar(1))
          links.setMatrixAt(count, matrix)
          links.setColorAt(count++, tint.setRGB(1 + 3 * heat, 1 + 4 * heat, 1 + 7 * heat))
        }
      }
      links.count = count
      links.visible = count > 0
      if (count > 0) {
        links.instanceMatrix.needsUpdate = true
        links.instanceColor!.needsUpdate = true
      }
    },
    clear() {
      chains.length = 0
      surge = lit = next = 0
      level = -0.3
      seaUniforms.uSea.value.y = 0
      fanUniforms.uFan.value.x = 0
      for (const mesh of [mines, anchors, links, sea, fan]) mesh.visible = false
      domes.forEach((dome, i) => {
        dome.mesh.visible = false
        holes[i].z = 0
      })
    },
  }
}

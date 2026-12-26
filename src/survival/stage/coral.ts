import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { AIR_GLSL, airUniform } from './air.ts'
import type { Mood } from './moods.ts'
import type { Painter } from './painter.ts'
import { seeded } from './shapes.ts'

/** Where the great coral rises from the sea. */
export const CORAL_AT = new THREE.Vector3(-82, -3, -238)
const HEIGHT = 150
/** Keeps the crown inside the picture from the starting position. */
const SCALE = 0.5
/** The painted sheet: metres wide, from just under the water to the top of the glow. */
const SHEET = { width: 166, low: -4, high: 123, pixels: 1024 }
/** Eye height in the middle of the arena, from where the coral is painted. */
const EYE = 2.5

interface Grown {
  wood: THREE.BufferGeometry
  polyps: THREE.BufferGeometry
}

/** Grows a sea fan: every branch forks inside a slightly bent sheet. */
function grow(): Grown {
  const random = seeded(4107)
  const parts: THREE.BufferGeometry[] = []
  const at: number[] = []
  const dice: number[] = []
  const up = new THREE.Vector3(0, 1, 0)

  const tube = (points: THREE.Vector3[], from: number, to: number, level: number, sides: number) => {
    const curve = new THREE.CatmullRomCurve3(points)
    const steps = level < 2 ? 14 : level < 4 ? 7 : 4
    const geometry = new THREE.TubeGeometry(curve, steps, 1, sides, false)
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const age = new Float32Array(position.count)
    const centre = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / (sides + 1)) / steps
      curve.getPointAt(t, centre)
      let radius = from + (to - from) * t
      if (level === 0) {
        // Roots flare out over the water.
        radius *= 1 + 1.5 * Math.pow(1 - t, 6)
        const a = Math.atan2(normal.getZ(i), normal.getX(i))
        radius *= 1 + 0.17 * Math.sin(a * 5 + t * 3) * (1 - t * 0.6)
      }
      position.setXYZ(i, centre.x + normal.getX(i) * radius, centre.y + normal.getY(i) * radius, centre.z + normal.getZ(i) * radius)
      age[i] = level + t
    }
    geometry.setAttribute('aAge', new THREE.BufferAttribute(age, 1))
    geometry.deleteAttribute('uv')
    parts.push(geometry)
  }

  const branch = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, level: number) => {
    const bend = new THREE.Vector3((random() - 0.5) * 0.5, 0.34 * (random() - 0.1), (random() - 0.5) * 0.3)
    const middle = start.clone().addScaledVector(direction, length * 0.5).addScaledVector(bend, length * 0.28)
    const next = direction.clone().addScaledVector(bend, 0.75).normalize()
    const end = middle.clone().addScaledVector(next, length * 0.52)
    const thin = radius * (level === 0 ? 0.6 : 0.62)
    tube([start, middle, end], radius, thin, level, level < 2 ? 12 : level < 4 ? 7 : 5)

    if (level >= 3) {
      const count = level >= 6 ? 16 : level === 5 ? 9 : 5
      const spread = level >= 6 ? 6.4 : 5
      for (let i = 0; i < count; i++) {
        const t = random()
        const p = start.clone().lerp(end, t)
        at.push(p.x + (random() - 0.5) * spread, p.y + (random() - 0.4) * spread, p.z + (random() - 0.5) * spread * 1.2)
        dice.push(random(), random())
      }
    }
    if (level >= 7) return
    const forks = level === 0 ? 6 : level < 3 ? 3 : 2
    for (let i = 0; i < forks; i++) {
      const spread = level === 0 ? 1.28 : 0.74 - level * 0.03
      const side = ((i + 0.5) / forks - 0.5) * 2 * spread + (random() - 0.5) * (level === 0 ? 0.08 : 0.26)
      const turn = next.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), -side)
      turn.applyAxisAngle(up, (random() - 0.5) * 1.25)
      turn.y += 0.1 - level * 0.012
      turn.normalize()
      const from = forks === 2 ? end : end.clone().lerp(middle, random() * 0.3)
      branch(from, turn, length * (0.72 + random() * 0.16) * (level === 0 ? 0.72 : 1), thin * (0.74 + random() * 0.12), level + 1)
    }
  }
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1, 0), HEIGHT * 0.34, 7.6, 0)

  const wood = mergeGeometries(parts, false)
  wood?.computeBoundingBox()
  for (const part of parts) part.dispose()
  if (!wood) throw new Error('Failed to merge the coral.')
  const polyps = new THREE.BufferGeometry()
  polyps.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  polyps.setAttribute('aDice', new THREE.Float32BufferAttribute(dice, 2))
  return { wood, polyps }
}

const WOOD_VERTEX = /* glsl */ `
attribute float aAge;
varying vec3 vAt;
varying vec3 vN;
varying float vAge;
void main() {
  vAt = (modelMatrix * vec4(position, 1.)).xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vAge = aAge;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`

const WOOD_FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying vec3 vN;
varying float vAge;
uniform vec4 uAir[4];
uniform vec3 uGold;
uniform float uPower;
void main() {
  vec3 v = normalize(vAt - cameraPosition), n = normalize(vN);
  float young = smoothstep(0., 6., vAge);
  float rim = pow(1. - abs(dot(v, n)), 2.);
  // Sap glows through cracks that wind up the trunk.
  float along = (vAt.x + vAt.z) * .9 + sin(vAt.y * .37) * 1.3 + sin(vAt.y * .13 + vAt.x * .6) * 2.1;
  float veins = pow(.5 + .5 * sin(along), 9.) * (.55 + .45 * sin(vAt.y * .23 + along * .4));
  vec3 bark = uGold * vec3(.34, .24, .16) * (.6 + .18 * sin(along * .5 + vAt.y * .4)) + uAir[1].rgb * .12 * max(dot(n, uAir[2].xyz), 0.);
  vec3 lit = uGold * (.34 + .95 * young + rim * (.55 + .5 * young) + veins * .68);
  gl_FragColor = vec4(mix(bark, lit, .32 + .6 * young) * uPower, 1.);
}`

const POLYP_VERTEX = /* glsl */ `
attribute vec2 aDice;
uniform float uPixels;
varying vec2 vDice;
void main() {
  vDice = aDice;
  vec4 eye = viewMatrix * modelMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * eye;
  gl_PointSize = clamp(uPixels * (1.7 + 3.4 * aDice.x * aDice.x) / -eye.z, 1., 90.);
}`

const POLYP_FRAGMENT = /* glsl */ `
varying vec2 vDice;
uniform vec3 uGold;
uniform float uPower;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float d = dot(q, q);
  if (d > 1.) discard;
  float bright = .7 + .3 * sin(vDice.x * 50.);
  float body = (1. - d) * (1. - d);
  vec3 tint = mix(uGold * vec3(1., .74, .42), uGold * vec3(1.05, 1.02, .86) + .06, vDice.y);
  gl_FragColor = vec4(tint * uPower * bright * .8, body * .115);
}`

const SHEET_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vAt;
void main() {
  vUv = uv;
  vAt = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
}`

const SHEET_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vAt;
${AIR_GLSL}
uniform sampler2D uWood, uLight;
uniform vec3 uGold;
uniform float uPower;
void main() {
  vec3 ray = vAt - cameraPosition;
  float time = uAir[3].w;
  // The crown drifts like something under water and glitters.
  vec2 drift = vec2(sin(time * .31 + vUv.y * 11. + vUv.x * 5.), cos(time * .24 + vUv.x * 13.)) * .0016 * smoothstep(.2, .7, vUv.y);
  vec4 wood = texture2D(uWood, vUv);
  vec3 light = texture2D(uLight, vUv + drift).rgb;
  // A soft glow around the crown, behind the trunk.
  float halo = max(1. - length((vUv - vec2(.5, .305)) * vec2(2.07, 1.66)), 0.);
  light += uGold * uPower * .5 * pow(halo, 2.6) * (1. - wood.a);
  light *= 1. + .13 * sin(time * .9 + vUv.x * 61. + vUv.y * 23.) * sin(time * .67 - vUv.y * 53.);
  // Light climbs through the trunk.
  wood.rgb *= .95 + .1 * sin(vUv.y * 21. - time * .7);
  // Shines through more haze than plain rock would.
  float haze = airAmount(ray) * .66;
  gl_FragColor = vec4(mix(wood.rgb, airColor(normalize(ray)) * wood.a, haze) + light, wood.a);
}`

export interface Coral {
  root: THREE.Object3D
  setMood(mood: Mood): void
  /** Paints the coral again if its colours changed. */
  update(): void
}

/**
 * The great golden coral on the horizon, seen from every territory. Tens of thousands
 * of glowing polyps are painted once per territory; after that it is a single picture,
 * far enough away that nobody can walk around it.
 */
export function createCoral(renderer: THREE.WebGLRenderer, painter: Painter): Coral {
  const model = new THREE.Group()
  model.position.copy(CORAL_AT)
  model.scale.setScalar(SCALE)
  // Broad side towards the arena.
  const facing = Math.atan2(-CORAL_AT.x, -CORAL_AT.z)
  model.rotation.y = facing
  const { wood, polyps } = grow()
  const distance = Math.hypot(CORAL_AT.x, CORAL_AT.z)
  const tall = SHEET.high - SHEET.low
  const uniforms = {
    uAir: airUniform,
    uGold: { value: new THREE.Color() },
    uPower: { value: 1 },
    uPixels: { value: (0.93 * SHEET.pixels * distance) / tall },
  }
  const trunk = new THREE.Mesh(
    wood,
    new THREE.ShaderMaterial({ uniforms, vertexShader: WOOD_VERTEX, fragmentShader: WOOD_FRAGMENT, fog: false }),
  )
  const cloud = new THREE.Points(
    polyps,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: POLYP_VERTEX,
      fragmentShader: POLYP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  )
  model.add(trunk, cloud)
  const studio = new THREE.Scene()
  studio.add(model)
  studio.traverse(node => {
    node.frustumCulled = false
  })

  // Looks from the middle of the arena through a window as large as the sheet.
  const easel = new THREE.PerspectiveCamera()
  easel.position.set(0, EYE, 0)
  easel.lookAt(CORAL_AT.x, EYE, CORAL_AT.z)
  const near = 20
  const k = near / distance
  easel.projectionMatrix.makePerspective((-SHEET.width / 2) * k, (SHEET.width / 2) * k, (SHEET.high - EYE) * k, (SHEET.low - EYE) * k, near, 900)
  easel.projectionMatrixInverse.copy(easel.projectionMatrix).invert()

  const paper = () =>
    new THREE.WebGLRenderTarget(Math.round((SHEET.pixels * SHEET.width) / tall), SHEET.pixels, {
      type: THREE.HalfFloatType,
      samples: 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    })
  const woodPaper = paper()
  const lightPaper = paper()

  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET.width, tall),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uWood: { value: woodPaper.texture }, uLight: { value: lightPaper.texture } },
      vertexShader: SHEET_VERTEX,
      fragmentShader: SHEET_FRAGMENT,
      transparent: true,
      depthWrite: false,
      // The sheet brings its own coverage; the glow only adds.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      fog: false,
    }),
  )
  sheet.name = 'GoldenCoral'
  sheet.position.set(CORAL_AT.x, (SHEET.low + SHEET.high) / 2, CORAL_AT.z)
  sheet.rotation.y = facing
  sheet.renderOrder = -3
  sheet.userData.noOcclude = true

  let stale = false

  function paint() {
    const target = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    const color = renderer.getClearColor(new THREE.Color())
    renderer.setClearColor(0x000000, 0)
    trunk.material.colorWrite = true
    cloud.visible = false
    renderer.setRenderTarget(woodPaper)
    renderer.render(studio, easel)
    // The trunk still hides the polyps behind it.
    trunk.material.colorWrite = false
    cloud.visible = true
    renderer.setRenderTarget(lightPaper)
    renderer.render(studio, easel)
    renderer.setRenderTarget(target)
    renderer.setClearColor(color, alpha)
  }

  renderer.setRenderTarget(woodPaper)
  painter.queue(renderer.compile(studio, easel), paint)
  renderer.setRenderTarget(null)

  return {
    root: sheet,
    setMood(mood) {
      uniforms.uGold.value.setHex(mood.coral)
      uniforms.uPower.value = mood.coralPower
      stale = true
    },
    update() {
      if (stale) paint()
      stale = false
    },
  }
}

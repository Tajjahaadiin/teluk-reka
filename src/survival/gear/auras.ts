import * as THREE from 'three'
import { seeded } from '../stage/shapes.ts'
import {
  Craft, GOLD, RIDGED, craftMaterial, ease, finish, gem, hoop, lightMaterial, line, put, sweep, v3,
} from './craft.ts'
import { onBody, piece, type Piece } from './piece.ts'

const TAU = Math.PI * 2
const rad = THREE.MathUtils.degToRad
const VIOLET = new THREE.Color(0x9a4dff)
const PINK = new THREE.Color(0xff6ad8)
const AQUA = new THREE.Color(0x49ecff)

/** Each facet of a prism throws back another colour. */
function prism(color: THREE.Color, normal: THREE.Vector3, shift: number) {
  const a = 0.5 + 0.5 * Math.sin(normal.x * 3.1 + normal.y * 2.3 + shift)
  const b = 0.5 + 0.5 * Math.sin(normal.y * 3.7 - normal.x * 1.9 + normal.z * 2 + shift * 2.1)
  color.copy(VIOLET).lerp(AQUA, a * 0.85).lerp(PINK, b * 0.5)
}

/** A cut five-pointed star with a ridge along every arm. */
function star(reach: number, waist: number, depth: number): THREE.BufferGeometry {
  const rim = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU + Math.PI / 2
    const r = i % 2 ? waist : reach
    return v3(Math.cos(a) * r, Math.sin(a) * r, 0)
  })
  const positions: number[] = []
  for (let i = 0; i < 10; i++) {
    const a = rim[i]
    const b = rim[(i + 1) % 10]
    positions.push(0, 0, depth, a.x, a.y, 0, b.x, b.y, 0)
    positions.push(0, 0, -depth, b.x, b.y, 0, a.x, a.y, 0)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

// --- Bintang Prisma -----------------------------------------------------------

const TRAIL = /* glsl */ `
varying vec2 vUv;
uniform float uTurn;
void main() {
  vec3 color = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float behind = fract(vUv.y - uTurn + float(i) / 3.);
    vec3 tint = i == 1 ? vec3(.2, 1.2, 1.6) : vec3(1.05, .38, 1.7);
    color += tint * exp(-behind * 9.) * .9;
  }
  gl_FragColor = vec4(color + vec3(.10, .05, .16), 0.);
}`

/** Three cut stars circle the wearer and leave threads of light. */
export function prismStars(): Piece {
  const material = craftMaterial()
  const radius = 1.3
  const orbit = piece('Orbit')
  const stars = [0, 1, 2].map(i => {
    const craft = new Craft()
    craft.add(star(0.27, 0.115, 0.1), finish(0x9a4dff, 0.1, 0.08), null, (skin, _u, _v, _at, normal) => {
      prism(skin.color, normal, i * 1.7)
      skin.glow = 0.95
    })
    craft.add(star(0.12, 0.052, 0.128), finish(0xfff2ff, 0, 0.1, 1.4))
    const mesh = craft.mesh('Bintang', material)
    orbit.add(mesh)
    return mesh
  })
  const uniforms = { uTurn: { value: 0 } }
  const trail = new THREE.Mesh(hoop(radius, 0.013, 0.013, 128), lightMaterial(TRAIL, uniforms))
  trail.renderOrder = 5
  orbit.add(trail)
  // Low in front of the window, high behind the helmet.
  orbit.position.set(0, 1.98, 0)
  orbit.rotation.set(rad(25), 0, rad(-7))
  return {
    root: onBody('aura', 'Bintang Prisma', orbit),
    update({ time }) {
      const turn = time * 0.21
      uniforms.uTurn.value = -turn
      stars.forEach((mesh, i) => {
        const a = (-turn + i / 3) * TAU
        mesh.position.set(Math.cos(a) * radius, Math.sin(time * 2.1 + i * 2.1) * 0.05, Math.sin(a) * radius)
        mesh.rotation.set(0.3 * Math.sin(time * 1.3 + i), time * 1.8 + i * 2, 0.4 * Math.sin(time * 0.9 + i * 1.3))
        mesh.scale.setScalar(1 + 0.08 * Math.sin(time * 3.1 + i * 2))
      })
      material.light.y = time
    },
  }
}

// --- Halo Prisma Supernova ----------------------------------------------------

const NIMBUS = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
void main() {
  vec2 p = (vUv * 2. - 1.) * 1.6;
  float r = length(p), a = atan(p.y, p.x);
  if (r > 1.6) discard;
  float rays = pow(.5 + .5 * sin(a * 24. + sin(a * 5. + uTime * .5) * 2.), 6.) * .7 + pow(.5 + .5 * sin(a * 60. - uTime * .8), 12.) * .5;
  float band = smoothstep(.72, .98, r) * smoothstep(1.02, 1., r);
  float glow = exp(-abs(r - 1.) * 9.) * .5;
  float beyond = step(1., r) * smoothstep(1.55, 1.02, r) * rays * .5;
  vec3 hue = .5 + .5 * cos(6.2832 * (a / 6.2832 * 2. + r * .7 + uTime * .06) + vec3(0., 2.2, 4.1));
  hue = mix(vec3(.62, .3, 1.5), hue * vec3(1.1, .9, 1.6), .55);
  gl_FragColor = vec4(hue * (band * (.12 + rays * .5) + glow * .55 + beyond) * .62, 0.);
}`

/** A nimbus of crystal rays behind the helmet. */
export function supernovaHalo(): Piece {
  const material = craftMaterial()
  const frame = new Craft()
  const metal = finish(0xb9a6f2, 1, 0.22)
  const flat = new THREE.Matrix4().makeRotationX(Math.PI / 2)
  frame.add(hoop(1, 0.017, 0.026, 140, RIDGED), metal, flat, (skin, u) => {
    const edge = ease(0.14, 0.02, Math.min(u, 1 - u, Math.abs(u - 0.5)))
    skin.color.lerp(AQUA, edge * 0.7)
    skin.glow = edge * 1.2
  })
  frame.add(hoop(0.87, 0.009, 0.013, 120), finish(0xc9a0ff, 0.2, 0.2, 1.1), flat)
  // Rays: long and short crystals; none where the back is.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    const down = Math.cos(a)
    if (down < -0.72) continue
    const long = i % 2 === 0 ? (i % 6 === 0 ? 0.56 : 0.4) : 0.19
    const wide = i % 2 === 0 ? 0.05 : 0.03
    frame.add(
      gem([[0, 0], [wide, long * 0.24], [0, long]], 4),
      finish(0x9a4dff, 0.1, 0.08),
      new THREE.Matrix4().makeRotationZ(-a).multiply(put(0, 1.035, 0, 0, 0, 0, 1, 1, 0.55)),
      (skin, _u, _v, at, normal) => {
        prism(skin.color, normal, a * 1.5)
        skin.glow = 0.65 + 1.1 * ease(1.05, 1.5, Math.hypot(at.x, at.y))
      },
    )
  }
  const nimbus = frame.mesh('Halo', material)
  const satellites = new Craft()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    satellites.add(
      gem([[0, -0.055], [0.034, 0], [0, 0.055]], 4), finish(0x7af4ff, 0.1, 0.08, 1.2),
      new THREE.Matrix4().makeRotationZ(-a).multiply(put(0, 0.935, 0, 0, 0, 0, 1, 1, 0.7)),
    )
  }
  const ring = satellites.mesh('Satelit', material)
  const uniforms = { uTime: { value: 0 } }
  const light = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), lightMaterial(NIMBUS, uniforms))
  light.renderOrder = 5
  const disc = piece('Cakram', nimbus, ring, light)
  disc.position.set(0, 2.24, -1.08)
  return {
    root: onBody('aura', 'Halo Prisma Supernova', disc),
    update({ time, ahead }) {
      ring.rotation.z = time * 0.55
      disc.position.y = 2.24 + 0.025 * Math.sin(time * 1.5)
      disc.rotation.set(-0.05 * Math.min(1, Math.max(0, ahead / 8)), 0, Math.sin(time * 0.35) * 0.05)
      uniforms.uTime.value = time
      material.light.set(0.95 + 0.2 * Math.sin(time * 1.7), time)
    },
  }
}

// --- Overclock Jurang ---------------------------------------------------------

/** A band of invented letters, as on the arena floor. */
function runeBand(signs: number): THREE.CanvasTexture {
  const surface = document.createElement('canvas')
  surface.width = 2048
  surface.height = 128
  const ctx = surface.getContext('2d', { willReadFrequently: true })!
  const random = seeded(77)
  ctx.strokeStyle = ctx.fillStyle = '#fff'
  ctx.lineWidth = 7
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.fillRect(0, 6, surface.width, 5)
  ctx.fillRect(0, 117, surface.width, 5)
  const step = surface.width / signs
  for (let i = 0; i < signs; i++) {
    const x = (i + 0.5) * step
    const w = step * 0.27
    ctx.beginPath()
    ctx.moveTo(x, 28)
    ctx.lineTo(x, 100)
    const strokes = 2 + Math.floor(random() * 2)
    for (let k = 0; k < strokes; k++) {
      const y = 32 + random() * 60
      const side = random() < 0.5 ? -1 : 1
      const kind = random()
      if (kind < 0.4) {
        ctx.moveTo(x, y)
        ctx.lineTo(x + side * w, y + (random() - 0.5) * 46)
      } else if (kind < 0.75) {
        ctx.moveTo(x - w, y)
        ctx.lineTo(x + w, y + (random() - 0.5) * 34)
      } else {
        ctx.moveTo(x + 15, y)
        ctx.arc(x, y, 15, 0, TAU)
      }
    }
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(surface)
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

const RUNES = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uSigns;
uniform vec3 uColor;
uniform vec2 uRun; // seconds, direction
void main() {
  float sign_ = texture2D(uSigns, vUv).r;
  // A pulse runs along the writing.
  float at = fract(vUv.x - uRun.x * .16 * uRun.y);
  float pulse = pow(at, 14.) + pow(fract(at + .5), 22.) * .6;
  vec3 hot = mix(uColor, vec3(1.), .5);
  vec3 color = uColor * sign_ * (.75 + .25 * sin(uRun.x * 3. + vUv.x * 40.)) + hot * sign_ * pulse * 2.2 + uColor * .09;
  gl_FragColor = vec4(color, 0.);
}`

/** A flat band standing upright on a circle. */
function band(radius: number, height: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(radius, radius, height, 128, 1, true)
}

/** Rings of writing and a broken crown of thorns around whoever broke the abyss. */
export function abyssRings(): Piece {
  const material = craftMaterial()
  const crimson = new THREE.Color(0xff1d42)
  const signs = runeBand(22)
  const red = { uSigns: { value: signs }, uColor: { value: new THREE.Color(2.1, 0.14, 0.3) }, uRun: { value: new THREE.Vector2(0, 1) } }
  const gold = { uSigns: { value: signs }, uColor: { value: new THREE.Color(1.7, 0.98, 0.24) }, uRun: { value: new THREE.Vector2(0, -1) } }
  const outer = piece('Cincin luar', new THREE.Mesh(band(1.38, 0.23), lightMaterial(RUNES, red)))
  const inner = piece('Cincin dalam', new THREE.Mesh(band(1.2, 0.15), lightMaterial(RUNES, gold)))
  for (const ring of [outer, inner]) {
    ring.position.set(0, 2.05, 0)
    ring.children[0].renderOrder = 5
  }
  outer.children[0].addEventListener('removed', () => signs.dispose())

  const thorns = new Craft()
  const plan = [
    { a: 0, long: 0.95 }, { a: 31, long: 0.72 }, { a: -31, long: 0.72 }, { a: 60, long: 0.5 }, { a: -60, long: 0.5 },
  ]
  for (const { a, long } of plan) {
    const t = rad(a)
    const out = v3(Math.sin(t), Math.cos(t), 0)
    const side = v3(Math.cos(t), -Math.sin(t), 0)
    const at = (r: number, s: number, z: number) => v3(0, 2.18, -0.98).addScaledVector(out, r).addScaledVector(side, s * Math.sign(a)).add(v3(0, 0, z))
    thorns.add(
      sweep({
        path: [at(1.02, 0, 0), at(1.02 + long * 0.35, 0.05, -0.06), at(1.02 + long * 0.7, 0.03, -0.03), at(1.02 + long, -0.1, 0.1)],
        section: RIDGED,
        width: s => 0.085 * Math.sin(Math.PI * Math.min(1, 0.16 + s * 0.84)) ** 0.8 + 0.001,
        height: s => 0.05 * (1 - s) ** 0.7 + 0.001,
        up: v3(0, 0, 1),
        steps: 40,
      }),
      finish(0x1b1420, 0.7, 0.28), null,
      (skin, u, v) => {
        const ridge = line(((u + 0.25) % 0.5) - 0.25, 0.05) * ease(0.02, 0.15, v) * ease(1, 0.8, v)
        const edge = ease(0.09, 0.01, Math.min(u, 1 - u, Math.abs(u - 0.5)))
        skin.color.lerp(crimson, Math.max(ridge, edge * 0.8))
        skin.glow = Math.max(ridge, edge * 0.7) * 1.7
        skin.metal *= 1 - Math.max(ridge, edge)
      },
    )
    // Golden clasp at the root.
    thorns.add(new THREE.SphereGeometry(0.05, 18, 12), GOLD, put(...at(1.02, 0, 0).toArray(), 0, 0, -t, 1.25, 0.8, 0.9))
  }
  const crown = thorns.mesh('Duri', material)
  return {
    root: onBody('aura', 'Overclock Jurang', crown, outer, inner),
    update({ time, ahead }) {
      const lean = Math.min(1, Math.max(0, ahead / 8))
      outer.rotation.set(rad(21) + 0.05 * Math.sin(time * 0.7) + 0.1 * lean, 0, rad(-9))
      inner.rotation.set(rad(-13) + 0.05 * Math.sin(time * 0.9 + 2), 0, rad(16))
      outer.children[0].rotation.y = time * 0.34
      inner.children[0].rotation.y = -time * 0.5
      red.uRun.value.x = gold.uRun.value.x = time
      crown.position.y = 0.03 * Math.sin(time * 1.3)
      material.light.set(0.9 + 0.28 * Math.sin(time * 2.1), time)
    },
  }
}

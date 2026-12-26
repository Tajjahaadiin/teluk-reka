import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { bodyBumps, fabric } from './cape.ts'
import { createCloth } from './cloth.ts'
import {
  Craft, GOLD, LEATHER, PLATE, RIDGED, RUBBER, STEEL, craftMaterial, ease, finish, gem, hoop, lathe,
  lightMaterial, line, lump, put, sheet, sweep, v3,
} from './craft.ts'
import { koiTexture } from './patterns.ts'
import { createSway, onBody, piece, type Piece, type Rig } from './piece.ts'

const TAU = Math.PI * 2
const rad = THREE.MathUtils.degToRad

// The suit is an upright barrel, a little flatter from front to back.
const BARREL = 0.82

/** A belt laid around the suit. */
function belt(y: number, radius: number, thickness: number, height: number): THREE.BufferGeometry {
  return hoop(radius, thickness, height, 80, PLATE).applyMatrix4(put(0, y, 0, 0, 0, 0, 1, 1, BARREL))
}

// --- Pita Arus Emas -----------------------------------------------------------

/** A silk sash tied at the back; four tails swim behind the wearer like koi fins. */
export function koiRibbons(rig: Rig): Piece {
  const craft = new Craft()
  const metal = craftMaterial()
  const silk = finish(0xff7a24, 0, 0.5)
  craft.add(belt(1.02, 0.53, 0.02, 0.105), silk, null, (skin, u, v) => {
    const edge = Math.abs(((u * 2 + 0.25) % 1) - 0.5) * 2
    skin.color.multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(v * 90))).lerp(new THREE.Color(0xe0a53f), ease(0.8, 0.9, edge))
  })
  craft.add(belt(1.02, 0.552, 0.016, 0.016), GOLD)
  // Two loops and a wrapped knot.
  const loop = [
    v3(0.02, 1.08, -0.58), v3(0.22, 1.24, -0.7), v3(0.5, 1.29, -0.79), v3(0.64, 1.1, -0.8), v3(0.5, 0.93, -0.76), v3(0.22, 0.99, -0.67), v3(0.02, 1.06, -0.57),
  ]
  const cream = new THREE.Color(0xfff0d6)
  craft.add(
    sweep({ path: loop, section: PLATE, width: t => 0.13 + 0.07 * Math.sin(Math.PI * t), height: () => 0.014, steps: 72 }),
    silk, null,
    (skin, u, _v, at) => {
      const edge = Math.abs(((u * 2 + 0.25) % 1) - 0.5) * 2
      const patch = Math.sin(at.x * 11 + 1) + Math.sin(at.y * 13 - at.z * 9) + 0.5 * Math.sin(at.x * 23)
      skin.color.lerp(cream, ease(0.15, 0.4, patch)).lerp(new THREE.Color(0xe0a53f), ease(0.76, 0.88, edge))
      // Light falls through thin silk.
      skin.glow = 0.16
    },
    true,
  )
  craft.add(lump(d => 0.125 + 0.013 * Math.sin(d.y * 22 + d.x * 5), 20), finish(0xfff0d8, 0, 0.5, 0.1), put(0, 1.08, -0.64, 0, 0, 0, 0.95, 1.1, 0.75))
  craft.add(hoop(0.115, 0.028, 0.032, 40), GOLD, put(0, 1.08, -0.64, 0, 0, Math.PI / 2, 1, 1, 0.8))
  craft.add(new THREE.SphereGeometry(0.056, 20, 14), finish(0xffb52e, 0, 0.12, 0.9), put(0, 1.08, -0.745, 0, 0, 0, 1, 1, 0.6))
  const knot = craft.mesh('Simpul', metal)

  const warm = fabric(koiTexture(true), 0xffd9a0, 0.5)
  const pale = fabric(koiTexture(false), 0xff9a4a, 0.5)
  const tails = [
    { side: 1, spread: 0.4, length: 1.42, width: 0.27, material: warm, depth: 0 },
    { side: -1, spread: 0.4, length: 1.42, width: 0.27, material: pale, depth: 0 },
    { side: 1, spread: 0.12, length: 1.05, width: 0.21, material: pale, depth: 0.07 },
    { side: -1, spread: 0.12, length: 1.05, width: 0.21, material: warm, depth: 0.07 },
  ].map(({ side, spread, length, width, material, depth }) =>
    createCloth({
      name: 'Pita',
      node: rig.chest,
      across: 5,
      down: 13,
      material,
      weight: 8,
      drag: 1.7,
      sail: 0.9,
      stiff: 2,
      cut(u, v, out) {
        const wide = width * (0.5 + 1.2 * ease(0, 0.85, v))
        const middle = side * (depth ? 0.05 + spread * v : 0.19 + spread * v ** 0.8)
        // Slightly hollow, which keeps the ribbon from rolling up.
        out.set(middle - (u - 0.5) * wide, 1.04 - length * v, -0.68 - depth - 0.12 * v + 0.22 * wide * (2 * u - 1) ** 2)
      },
      bumps: bodyBumps(rig),
    }))
  return {
    root: onBody('back', 'Pita Arus Emas', knot, ...tails.map(tail => tail.mesh)),
    update(wear) {
      metal.light.y = wear.time
      for (const tail of tails) tail.update(wear.dt, wear.time, wear.tumble * 0.3)
    },
    dispose() {
      for (const tail of tails) tail.dispose()
    },
  }
}

// --- Mini-Tempurung Aegis -----------------------------------------------------

/** Distance to the edge of the six-sided cell around a point, and that cell's middle. */
function cell(x: number, y: number, size: number): { edge: number; cx: number; cy: number } {
  const q = ((2 / 3) * x) / size
  const r = (-x / 3 + (Math.sqrt(3) / 3) * y) / size
  let rq = Math.round(q)
  let rr = Math.round(r)
  const rs = Math.round(-q - r)
  const dq = Math.abs(rq - q)
  const dr = Math.abs(rr - r)
  const ds = Math.abs(rs + q + r)
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  const cx = size * 1.5 * rq
  const cy = size * Math.sqrt(3) * (rr + rq / 2)
  const inner = (Math.sqrt(3) / 2) * size
  const dx = x - cx
  const dy = y - cy
  let far = 0
  for (const a of [Math.PI / 2, Math.PI / 6, -Math.PI / 6]) far = Math.max(far, Math.abs(dx * Math.cos(a) + dy * Math.sin(a)))
  return { edge: inner - far, cx, cy }
}

/** A dome over an oval outline; `raise` adds relief, seen from outside along +z. */
function shield(
  wide: number, tall: number, deep: number, rings: number, sides: number,
  raise: (x: number, y: number, rim: number) => number,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rings; j++) {
    const rho = (j / rings) ** 0.9
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * TAU
      const y = Math.sin(a) * rho * tall
      // Broad shoulders, narrow tail.
      const x = Math.cos(a) * rho * wide * (1 + 0.16 * Math.sin(a))
      const z = deep * Math.max(0, 1 - rho ** 2.5) ** 0.55
      positions.push(x, y, z + raise(x, y, rho))
      uvs.push(i / sides, rho)
    }
  }
  const row = sides + 1
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      if (j > 0) index.push(a, a + row, a + 1)
      index.push(a + 1, a + row, a + row + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function turtleShell(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const place = put(0, 0.84, -0.44, 0.06, Math.PI, 0)
  const on = (m: THREE.Matrix4) => place.clone().multiply(m)
  const size = 0.205
  const emerald = new THREE.Color(0x2dffa0)
  const deepGreen = new THREE.Color(0x0d3a31)
  const jade = new THREE.Color(0x3f9c72)
  craft.add(
    shield(0.55, 0.62, 0.36, 72, 176, (x, y, rho) => {
      if (rho > 0.86) return 0
      return 0.036 * ease(0.004, 0.04, cell(x, y, size).edge) * ease(0.86, 0.8, rho)
    }),
    finish(0x1c5a48, 0.2, 0.26),
    place,
    (skin, u, rho, at) => {
      const x = -at.x
      const y = at.y - 0.84
      const { edge } = cell(x, y, size)
      if (rho > 0.865) {
        // Plates around the edge.
        const seam = line((((u * 22) % 1) + 1) % 1 - 0.5, 0.08)
        skin.color.copy(deepGreen).lerp(jade, 0.35 + 0.35 * Math.abs(Math.sin(u * 22 * Math.PI))).multiplyScalar(1 - 0.7 * seam)
        return
      }
      const groove = Math.max(ease(0.02, 0.004, edge), ease(0.832, 0.855, rho))
      // Every plate grew ring by ring.
      const ring = 0.5 + 0.5 * Math.sin(edge * 150)
      skin.color.copy(deepGreen).lerp(jade, ease(0.02, size * 0.85, edge) * 0.85).multiplyScalar(0.82 + 0.18 * ring)
      skin.color.lerp(emerald, groove)
      skin.glow = groove * 1.25
      skin.metal = 0.2 * (1 - groove)
    },
  )
  // Rim of old bronze and the leather side against the back.
  const outline = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * TAU
    return v3(Math.cos(a) * 0.555 * (1 + 0.16 * Math.sin(a)), Math.sin(a) * 0.625, 0)
  })
  craft.add(
    sweep({ path: new THREE.CatmullRomCurve3(outline, true), width: () => 0.036, height: () => 0.05, up: v3(0, 0, 1), steps: 180 }),
    finish(0xb98a45, 1, 0.34), place,
  )
  craft.add(shield(0.54, 0.61, 0.05, 6, 48, () => 0), LEATHER, on(put(0, 0, 0, 0, Math.PI, 0)))
  // The boss of the shield.
  craft.add(lathe([[0, 0.05], [0.055, 0.046], [0.085, 0.028], [0.098, 0], [0.098, -0.02]], 6 * 8), GOLD, on(put(0, 0, 0.385, Math.PI / 2, 0, 0)))
  craft.add(gem([[0, 0.05], [0.034, 0.038], [0.052, 0.01], [0.052, 0]], 6), finish(0x38ffa8, 0, 0.1, 1.5), on(put(0, 0, 0.415, Math.PI / 2, 0, 0)))
  for (const [x, y] of [[0.52, 0.42], [0.5, -0.36]] as const) {
    craft.add(new THREE.SphereGeometry(0.03, 14, 10), GOLD, on(put(x, y, 0.03)))
    craft.add(new THREE.SphereGeometry(0.03, 14, 10), GOLD, on(put(-x, y, 0.03)))
  }
  const mesh = craft.mesh('Tempurung', material)
  return {
    root: onBody('back', 'Tempurung Aegis', mesh),
    update(wear) {
      material.light.set(0.8 + 0.35 * Math.sin(wear.time * 1.6), wear.time)
    },
  }
}

// --- Sayap Pari Malam ---------------------------------------------------------

/** A manta ray that rides on the back; its fins beat slowly and spread at speed. */
export function mantaWings(): Piece {
  const material = craftMaterial()
  material.ripple.set(0, 0, 0.17)
  material.wave.set(3.4, 3.2)
  const night = new THREE.Color(0x101f3f)
  const dusk = new THREE.Color(0x24497c)
  const pale = new THREE.Color(0xc9dcea)
  const cyan = new THREE.Color(0x45e2ff)
  const wing = new Craft()
  wing.add(
    sheet(
      (s, c, out) => {
        const lead = 0.46 + 0.16 * Math.sin(Math.PI * Math.min(1, s * 1.25)) - 0.62 * s ** 1.7
        const chord = 0.98 * (1 - s) ** 0.72 * (1 - 0.22 * Math.sin(Math.PI * s))
        out.set(0.02 + 1.34 * s - 0.1 * c * s, lead - chord * c, -0.05 - 0.3 * s * s - 0.05 * Math.sin(Math.PI * c) * (1 - s))
      },
      44, 40,
      (s, c) => 0.012 + 0.13 * (1 - s) ** 1.3 * Math.sin(Math.PI * Math.min(1, 0.06 + c * 0.9)) ** 0.7,
    ),
    finish(0x101f3f, 0.1, 0.3),
    null,
    (skin, s, c, _at, normal) => {
      if (normal.z > 0.05) {
        // Pale belly.
        skin.color.copy(pale).lerp(dusk, 0.35 + 0.5 * ease(0.5, 1, s))
        skin.rough = 0.45
      } else {
        const chevron = Math.exp(-(((c - 0.24 - 0.3 * s) / 0.075) ** 2)) * ease(0.62, 0.3, s)
        skin.color.copy(night).lerp(dusk, ease(0.35, 1, s) * 0.7 + 0.25 * c).lerp(pale, chevron * 0.75)
        // Lights under the skin, denser towards the hem.
        const vein = line((((c * 7 + s * 1.4) % 1) + 1) % 1 - 0.5, 0.16) * ease(0.3, 0.75, c) * ease(1, 0.8, s) * ease(0.06, 0.2, s)
        const dot = Math.sin(s * 74) > 0.55 ? 1 : 0.18
        skin.color.lerp(cyan, vein * dot * 0.9)
        skin.glow = vein * dot * 1.5
      }
      const hem = Math.max(ease(0.93, 0.985, c), ease(0.955, 0.99, s))
      skin.color.lerp(cyan, hem)
      skin.glow = Math.max(skin.glow, hem * 1.35)
      skin.flex = s
    },
  )
  const shape = wing.mesh('Sirip pari', material)
  shape.frustumCulled = false
  const wings = [1, -1].map(side => {
    const pivot = piece('Sayap')
    pivot.position.set(side * 0.1, 0.94, -0.6)
    pivot.scale.set(side * 0.94, 0.94, 0.94)
    const mesh = side > 0 ? shape : shape.clone()
    pivot.add(mesh)
    return pivot
  })

  const body = new Craft()
  body.add(
    lump(d => 1 / Math.sqrt((d.x / 0.24) ** 2 + (d.y / 0.53) ** 2 + (d.z / 0.125) ** 2), 26),
    finish(0x101f3f, 0.1, 0.3), put(0, 0.92, -0.62),
    (skin, _u, _v, at) => {
      const y = at.y - 0.92
      skin.color.copy(night).lerp(dusk, 0.35 * ease(0.5, -0.4, y))
      // Gills.
      const gill = line((((y * 13) % 1) + 1) % 1 - 0.5, 0.2) * ease(0.05, 0.08, Math.abs(at.x)) * ease(0.17, 0.13, Math.abs(at.x)) * ease(0.02, 0.06, y) * ease(0.36, 0.3, y)
      skin.color.lerp(cyan, gill)
      skin.glow = gill * 1.1
    },
  )
  // Horn-like fins beside the mouth and the eyes.
  body.add(
    sweep({
      path: [v3(0.13, 1.3, -0.68), v3(0.19, 1.45, -0.78), v3(0.17, 1.58, -0.86), v3(0.1, 1.63, -0.86)],
      width: t => 0.06 * (1 - t) ** 0.6 + 0.006, height: t => 0.03 * (1 - t) ** 0.6 + 0.004, steps: 26,
    }),
    finish(0x16294d, 0.1, 0.3), null, null, true,
  )
  body.add(new THREE.SphereGeometry(0.03, 16, 12), finish(0x7ff0ff, 0, 0.1, 2), put(0.2, 1.2, -0.7), null, true)
  // Whip tail.
  body.add(
    sweep({
      path: [v3(0, 0.44, -0.62), v3(0, 0.3, -0.76), v3(0, 0.24, -1.1), v3(0.03, 0.3, -1.5), v3(0, 0.46, -1.95)],
      width: t => 0.045 * (1 - t) ** 1.4 + 0.007, steps: 60, up: v3(1, 0, 0),
    }),
    finish(0x101f3f, 0.1, 0.3), null,
    (skin, _u, v) => {
      const band = line((((v * 14) % 1) + 1) % 1 - 0.5, 0.16) * ease(0.15, 0.4, v)
      skin.color.lerp(cyan, band)
      skin.glow = band * 1.4
      skin.flex = v
    },
  )
  const trunkMaterial = craftMaterial()
  trunkMaterial.ripple.set(0.09, 0.02, 0)
  trunkMaterial.wave.set(5, 3.6)
  const trunk = body.mesh('Pari', trunkMaterial)
  trunk.frustumCulled = false
  const sway = createSway(1.5)
  const pose = { open: 0.4, sweep: 0.5 }
  return {
    root: onBody('back', 'Sayap Pari Malam', trunk, ...wings),
    update(wear) {
      const { dt, time, ahead, aside, rise } = wear
      const pace = Math.min(1, Math.hypot(ahead, aside) / 7.5)
      // Folded like a cloak at rest, gliding at speed.
      pose.open = THREE.MathUtils.damp(pose.open, 0.25 + 0.75 * Math.max(pace, Math.min(1, Math.abs(rise) / 5)), 5, dt)
      pose.sweep = THREE.MathUtils.damp(pose.sweep, 0.95 - 0.35 * pose.open + 0.25 * pace, 6, dt)
      const beat = Math.sin(time * (2.1 + pace * 2.6))
      wings.forEach((wing, i) => {
        const side = i ? -1 : 1
        wing.rotation.set(-0.12 * pace, side * (pose.sweep + 0.12 * beat), side * (-0.62 + 0.64 * pose.open + 0.1 * beat))
      })
      sway.follow(wear, trunkMaterial.bend)
      material.light.y = trunkMaterial.light.y = time
      material.light.x = 0.9 + 0.25 * Math.sin(time * 1.4)
    },
  }
}

// --- Reaktor Emerald ----------------------------------------------------------

const FLAME = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform vec2 uFire; // seconds, strength
float n2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(n2(i), n2(i + vec2(1, 0)), f.x), mix(n2(i + vec2(0, 1)), n2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float down = 1. - vUv.y; // 0 at the nozzle, 1 at the tip
  float n = noise(vec2(vUv.x * 8., down * 5. - uFire.x * 9.)) * .6 + noise(vec2(vUv.x * 16., down * 11. - uFire.x * 15.)) * .4;
  float body = smoothstep(1., .1, down + (n - .5) * .7) * smoothstep(0., .04, down);
  float core = smoothstep(.55, 0., down + (n - .5) * .3);
  vec3 color = uColor * body * 1.1 + mix(uColor, vec3(1.), .7) * core * 1.2;
  gl_FragColor = vec4(color * uFire.y, 0.);
}`

export function reactorPack(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const emerald = finish(0x25ff96, 0, 0.1, 1.7)
  const armour = finish(0x33494a, 0.75, 0.34)
  const dark = finish(0x1a2628, 0.7, 0.4)
  const back = (x: number, y: number, z: number, m?: THREE.Matrix4) => {
    const at = put(x, y, z, 0, Math.PI, 0)
    return m ? at.multiply(m) : at
  }
  // Housing in two layers, bent around the back.
  craft.add(new RoundedBoxGeometry(0.72, 0.78, 0.26, 6, 0.1), dark, back(0, 0.9, -0.54))
  craft.add(new RoundedBoxGeometry(0.58, 0.64, 0.16, 6, 0.07), armour, back(0, 0.92, -0.69), (skin, _u, _v, at) => {
    skin.color.multiplyScalar(0.82 + 0.3 * ease(0.62, 1.2, at.y))
  })
  // Core: glass in a six-sided bronze nut.
  craft.add(gem([[0.15, -0.05], [0.235, -0.05], [0.262, -0.02], [0.262, 0.028], [0.235, 0.055], [0.165, 0.055], [0.15, 0.03]], 6), finish(0xb98a45, 1, 0.3), back(0, 0.95, -0.79, put(0, 0, 0, Math.PI / 2, 0, 0)))
  craft.add(new THREE.SphereGeometry(0.158, 32, 20), emerald, back(0, 0.95, -0.79, put(0, 0, 0, 0, 0, 0, 1, 1, 0.5)), (skin, _u, _v, at) => {
    // Swirling plasma, darker in the middle.
    const x = at.x
    const y = at.y - 0.95
    const r = Math.hypot(x, y) / 0.158
    const swirl = 0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 3 + r * 9)
    skin.glow = 0.7 + 1.7 * swirl * ease(0.05, 0.5, r)
  })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    craft.add(new THREE.SphereGeometry(0.022, 12, 8), STEEL, back(Math.cos(a) * 0.21, 0.95 + Math.sin(a) * 0.21, -0.835))
  }
  // Side tanks with sight glasses.
  for (const side of [1, -1]) {
    craft.add(new THREE.CapsuleGeometry(0.125, 0.42, 10, 28), dark, put(side * 0.44, 0.94, -0.56))
    for (const y of [0.72, 1.16]) craft.add(hoop(0.13, 0.022, 0.03, 40), finish(0xb98a45, 1, 0.3), put(side * 0.44, y, -0.56))
    craft.add(new THREE.CapsuleGeometry(0.036, 0.26, 8, 16), emerald, put(side * 0.47, 0.94, -0.665))
    // Hoses to the collar.
    craft.add(
      sweep({ path: [v3(side * 0.44, 1.2, -0.56), v3(side * 0.43, 1.33, -0.68), v3(side * 0.34, 1.42, -0.76), v3(side * 0.24, 1.4, -0.7)], width: t => 0.045 + 0.006 * Math.sin(t * 70), steps: 60 }),
      RUBBER,
    )
    // Exhaust bells.
    craft.add(lathe([[0.045, 0.1], [0.085, 0.09], [0.088, 0.03], [0.07, 0], [0.1, -0.06], [0.145, -0.16], [0.15, -0.18], [0.136, -0.178], [0.09, -0.06], [0.05, 0]], 40), STEEL, put(side * 0.2, 0.5, -0.64, 0.24, 0, 0))
    craft.add(new THREE.SphereGeometry(0.075, 20, 12), emerald, put(side * 0.2, 0.44, -0.655, 0, 0, 0, 1, 0.5, 1))
    // Cooling slots.
    for (let i = 0; i < 4; i++) {
      craft.add(new RoundedBoxGeometry(0.15, 0.018, 0.03, 2, 0.008), emerald, back(side * 0.16, 0.7 - i * 0.035, -0.768))
    }
  }
  craft.add(sweep({ path: [v3(-0.2, 1.24, -0.72), v3(-0.13, 1.3, -0.78), v3(0.13, 1.3, -0.78), v3(0.2, 1.24, -0.72)], width: () => 0.022, steps: 24 }), STEEL)
  const mesh = craft.mesh('Reaktor', material)

  const fire = new THREE.Vector2(0, 1)
  const flame = lightMaterial(FLAME, { uColor: { value: new THREE.Color(0.16, 1.5, 0.75) }, uFire: { value: fire } })
  const cone = lathe([[0.004, -1], [0.05, -0.72], [0.09, -0.35], [0.105, -0.12], [0.085, 0]], 24)
  const flames = [1, -1].map(side => {
    const jet = new THREE.Mesh(cone, flame)
    jet.position.set(side * 0.2, 0.36, -0.68)
    jet.rotation.x = 0.3
    jet.renderOrder = 5
    return jet
  })
  let push = 0.3
  return {
    root: onBody('back', 'Reaktor Emerald', mesh, ...flames),
    update({ dt, time, ahead, aside, rise }) {
      const effort = Math.min(1, Math.hypot(ahead, aside) / 8 + Math.max(0, rise) / 6)
      push = THREE.MathUtils.damp(push, 0.24 + 0.62 * effort, 9, dt)
      fire.set(time, 0.75 + 0.6 * effort)
      for (const jet of flames) jet.scale.set(1, push * (0.94 + 0.08 * Math.sin(time * 41 + jet.position.x * 9)), 1)
      material.light.set(0.8 + 0.25 * Math.sin(time * 2.6) + 0.5 * effort, time)
    },
  }
}

// --- Sayap Sabit Gerhana ------------------------------------------------------

const CORONA = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
float n2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(n2(i), n2(i + vec2(1, 0)), f.x), mix(n2(i + vec2(0, 1)), n2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = length(p), a = atan(p.y, p.x);
  if (r > 1.) discard;
  // Rays of different length; sampled on a circle so there is no seam.
  vec2 c = vec2(cos(a), sin(a));
  float ray = noise(c * 5. + uTime * .25) * .55 + noise(c * 13. - uTime * .4) * .45;
  float out_ = max(r - .44, 0.);
  float corona = exp(-out_ * mix(13., 4.5, ray)) * smoothstep(.41, .45, r) * smoothstep(1., .7, r);
  float limb = exp(-pow((r - .45) * 38., 2.));
  vec3 cyan = vec3(.16, 1.15, 1.6), magenta = vec3(1.5, .16, .95);
  vec3 color = mix(cyan, magenta, .5 + .5 * sin(a * 2. + uTime * .6)) * corona * .8 + vec3(1.2, 1.5, 1.7) * limb;
  gl_FragColor = vec4(color, 0.);
}`

export function eclipseWings(): Piece {
  const material = craftMaterial()
  const cyan = new THREE.Color(0x35e6ff)
  const magenta = new THREE.Color(0xff3cba)
  // One sickle from (0, 0) to (1, 0) that arches upwards.
  const half = rad(66)
  const r = 0.5 / Math.sin(half)
  const sickle = new Craft()
  sickle.add(
    sweep({
      path: Array.from({ length: 25 }, (_, i) => {
        const a = Math.PI / 2 + half - (i / 24) * half * 2
        return v3(0.5 + Math.cos(a) * r, Math.sin(a) * r - Math.cos(half) * r, 0)
      }),
      section: RIDGED,
      width: t => 0.115 * Math.sin(Math.PI * t ** 0.8) ** 0.85 + 0.002,
      height: t => 0.026 * Math.sin(Math.PI * t) ** 0.6 + 0.002,
      up: v3(0, 0, 1),
      steps: 64,
    }),
    finish(0x141a30, 0.65, 0.22), null,
    (skin, u, v) => {
      // u = 0 and 1 lie on one edge, 0.5 on the other.
      const outer = ease(0.17, 0.02, Math.min(u, 1 - u))
      const inner = ease(0.17, 0.02, Math.abs(u - 0.5))
      const fade = ease(0, 0.12, v) * ease(1, 0.9, v)
      skin.color.lerp(cyan, outer).lerp(magenta, inner)
      skin.glow = (outer * 1.7 + inner * 1.5) * (0.45 + 0.55 * fade)
      skin.metal *= 1 - Math.max(outer, inner)
    },
  )
  const blade = sickle.mesh('Sabit', material)
  /** Reach, start, angle and depth of the three blades on one side. */
  const plan = [
    { size: 1.36, x: 0.16, y: 1.06, z: -0.8, tilt: 0.52 },
    { size: 1.1, x: 0.21, y: 0.9, z: -0.76, tilt: 0.04 },
    { size: 0.8, x: 0.17, y: 0.74, z: -0.72, tilt: -0.5 },
  ]
  const blades: { node: THREE.Mesh; side: number; order: number; plan: (typeof plan)[number] }[] = []
  const sides = [1, -1].map(side => {
    const wing = piece('Sayap')
    wing.scale.x = side
    plan.forEach((entry, order) => {
      const node = side > 0 && order === 0 ? blade : blade.clone()
      node.scale.setScalar(entry.size)
      wing.add(node)
      blades.push({ node, side, order, plan: entry })
    })
    return wing
  })

  const mount = new Craft()
  mount.add(lathe([[0, 0.09], [0.12, 0.085], [0.2, 0.05], [0.225, 0], [0.2, -0.12], [0, -0.14]], 48), finish(0x141a30, 0.7, 0.3), put(0, 0.9, -0.55, -Math.PI / 2, 0, 0))
  mount.add(new THREE.SphereGeometry(0.2, 40, 24), finish(0x04050a, 0.1, 0.5), put(0, 0.9, -0.72, 0.18, 0, 0, 1, 1, 0.5))
  mount.add(hoop(0.226, 0.014, 0.02, 64), finish(0x5f6c8c, 1, 0.25), put(0, 0.9, -0.69, Math.PI / 2 + 0.18, 0, 0))
  const hub = mount.mesh('Gerhana', material)
  const coronaUniforms = { uTime: { value: 0 } }
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), lightMaterial(CORONA, coronaUniforms))
  corona.position.set(0, 0.92, -0.835)
  corona.rotation.set(-0.18, Math.PI, 0)
  corona.renderOrder = 5
  let open = 0.5
  return {
    root: onBody('back', 'Sayap Sabit Gerhana', hub, corona, ...sides),
    update({ dt, time, ahead, aside, rise }) {
      const pace = Math.min(1, Math.hypot(ahead, aside) / 7.5)
      const lift = Math.min(1, Math.abs(rise) / 5)
      open = THREE.MathUtils.damp(open, 0.62 + 0.38 * Math.max(lift, pace * 0.7), 6, dt)
      for (const { node, side, order, plan: at } of blades) {
        // Every blade floats on its own, a moment after the one above it.
        const drift = Math.sin(time * 1.9 - order * 0.9 + (side > 0 ? 0 : 0.35))
        node.position.set(at.x + 0.03 * drift, at.y + 0.035 * drift, at.z - 0.05 * order)
        node.rotation.set(0, 0.32 + 0.42 * pace - 0.12 * open + 0.06 * drift, at.tilt * (0.55 + 0.6 * open) + 0.12 + 0.05 * drift)
      }
      coronaUniforms.uTime.value = time
      material.light.set(0.9 + 0.2 * Math.sin(time * 2.1) + 0.3 * pace, time)
    },
  }
}

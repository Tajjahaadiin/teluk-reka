import * as THREE from 'three'
import {
  Craft, GOLD, LENS, PLATE, ease, finish, gem, hoop, lathe, lightMaterial, line, lump, put, sheet, sweep, v3, type Paint, type Skin,
} from '../survival/gear/craft.ts'
import {
  ANSWER_AT, ANSWER_FROM, type BlowKind, CAUGHT_AT, COMBOS, CRACK, FALL, FLOOD_EVERY, PLUNGE_EVERY, PLUNGE_HIT, PLUNGE_LOCK, RECALL_AT, SEAS, SHADE_RUN, SHADE_TELL, SHADE_WAY, STANCE_FOR, STUCK_AT, THROWN_AT, chainsAt, kingTime, lastFall, shadeEvery,
} from '../survival/kingSkills.ts'
import type { BossState } from '../survival/types.ts'
import { barnacles, chain, chase, clamp, createDriver, mix, reach, skinMaterial, smooth, swell, type DeepRig } from './deep.ts'

const TAU = Math.PI * 2

const COPPER = new THREE.Color(0x8a5034)
const VERDIGRIS = new THREE.Color(0x3c6a64)
const SOOT = new THREE.Color(0x10151c)
const CANVAS = new THREE.Color(0x1d2733)
const AGED = new THREE.Color(0xc79a4e)
const MOON = new THREE.Color(0xa9caff)
const BONE = new THREE.Color(0xd9d2be)

/** Seconds he lies still before the light breaks out of his helmet. */

function cloud(x: number, y: number, z: number): number {
  const a = Math.sin(x * 5.1 + 1.7 * Math.sin(y * 3.3 + z * 2.1)) * Math.sin(y * 4.7 + 1.9 * Math.sin(z * 3.9 - x * 1.3))
  const b = Math.sin(x * 13.7 + y * 9.1) * Math.sin(z * 12.3 - y * 7.7)
  return 0.5 + 0.36 * a + 0.14 * b
}

/** Old copper: bright where it is rubbed, green where water stood in it. */
function weather(paint: Skin, at: THREE.Vector3, normal: THREE.Vector3, worn = 0) {
  const n = 0.6 * cloud(at.x * 1.6, at.y * 1.6, at.z * 1.6) + 0.4 * cloud(at.x * 4.7 + 2, at.y * 4.7, at.z * 4.7)
  // Water runs down: the green stands in streaks.
  const streak = 0.5 + 0.5 * Math.sin(at.x * 31 + at.z * 23 + 2 * Math.sin(at.y * 3))
  const green = clamp(smooth(0.4, 0.78, n + 0.14 * normal.y + 0.1 * streak - 0.05) - worn, 0, 1)
  paint.color.copy(COPPER).lerp(SOOT, 0.72 * smooth(0.62, 0.22, n + 0.12 * streak)).lerp(VERDIGRIS, green * 0.78)
  paint.metal = mix(0.95, 0.4, green)
  paint.rough = mix(0.32, 0.7, green)
  paint.grain.set(at.x * 4.4 + at.z * 2.6, at.y * 4.4)
}

/** Gold through and through, worn smooth. */
const gilded = (turns: number): Paint => (paint, u, v, at) => {
  paint.color.copy(AGED).multiplyScalar((0.62 + 0.42 * Math.abs(Math.sin(u * TAU * turns)) * (0.5 + v)) * (0.72 + 0.4 * cloud(at.x * 3, at.y * 3, at.z * 3)))
}

const copper: Paint = (paint, _u, _v, at, normal) => weather(paint, at, normal)

function gild(paint: Skin, share: number, shade = 1) {
  paint.color.lerp(AGED, share).multiplyScalar(mix(1, shade, share))
  paint.metal = mix(paint.metal, 1, share)
  paint.rough = mix(paint.rough, 0.3, share)
}

/** Heavy oiled canvas, creased where it bends. */
const canvas: Paint = (paint, u, v, at) => {
  const crease = Math.sin(v * 46 + 2.2 * Math.sin(u * TAU * 2 + v * 9))
  paint.color.copy(CANVAS).multiplyScalar(0.72 + 0.34 * crease * crease + 0.3 * cloud(at.x * 3, at.y * 3, at.z * 3))
  paint.metal = 0
  paint.rough = 0.66
  paint.grain.set(u * 6, v * 5)
}

const BOLT = [[0, 0.5], [0.55, 0.42], [0.95, 0.1], [1, -0.3]] as const

/** Bolts in a ring around Y. */
function bolts(craft: Craft, count: number, radius: number, y: number, size: number, place = put(0, 0, 0), sx = 1, sz = 1) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU
    craft.add(lathe(BOLT, 10), GOLD, place.clone().multiply(put(Math.sin(a) * radius * sx, y, Math.cos(a) * radius * sz, 0, 0, 0, size)), (paint, _u, v) => paint.color.copy(AGED).multiplyScalar(0.6 + 0.5 * v))
  }
}

/** An old stocked anchor: shackle in the origin, flukes below. */
function anchor(craft: Craft, place: THREE.Matrix4, size: number, paint: Paint, glow = 0) {
  const iron = finish(0x39434d, 0.8, 0.45, glow)
  const at = (x: number, y: number, z: number) => v3(x * size, y * size, z * size)
  const add = (shape: THREE.BufferGeometry) => craft.add(shape, iron, place.clone(), paint)
  add(sweep({ path: [at(0, 0, 0), at(0, -0.5, 0), at(0, -1, 0)], steps: 14, width: t => size * (0.05 + 0.025 * t), lids: true }))
  add(new THREE.TorusGeometry(size * 0.09, size * 0.025, 8, 20).translate(0, size * 0.08, 0))
  add(sweep({ path: [at(0, -0.14, -0.34), at(0, -0.14, 0), at(0, -0.14, 0.34)], steps: 12, width: t => size * (0.024 + 0.022 * Math.sin(Math.PI * t)), lids: true }))
  add(sweep({ path: [at(-0.5, -0.62, 0), at(-0.36, -0.88, 0), at(0, -1.02, 0), at(0.36, -0.88, 0), at(0.5, -0.62, 0)], steps: 34, width: t => size * (0.02 + 0.055 * Math.sin(Math.PI * t)), section: LENS }))
  for (const side of [1, -1]) {
    add(sweep({ path: [at(side * 0.33, -0.84, 0), at(side * 0.46, -0.66, 0), at(side * 0.55, -0.46, 0)], steps: 12, section: LENS, up: v3(0, 0, 1), width: t => size * 0.15 * Math.sin(Math.PI * (0.3 + 0.7 * t)) + 0.001, height: () => size * 0.022 }))
  }
}

const rust: Paint = (paint, u, v, at) => {
  const n = cloud(at.x * 3, at.y * 3, at.z * 3)
  paint.color.setHex(0x2c343d).lerp(new THREE.Color(0x7a4527), 0.65 * smooth(0.5, 0.8, n)).multiplyScalar(0.8 + 0.3 * Math.sin(u * TAU) + 0.1 * v)
  paint.rough = 0.4 + 0.3 * n
}

// --- Body ------------------------------------------------------------------------------

const HIP = 1.6
const THIGH = 0.74
const SHIN = 0.7
const ANKLE = 0.2
const UPPER = 0.6
const FORE = 0.58
/** Waist joint above the hips; shoulders and neck above the waist. */
const WAIST = 0.12
const SHOULDER = v3(0.61, 0.86, -0.03)
const NECK = 1.08

function makeHips(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe([[0.02, -0.3], [0.2, -0.28], [0.33, -0.16], [0.38, 0], [0.37, 0.12], [0.33, 0.26], [0.1, 0.3]], 48), finish(0x1d2733, 0, 0.66), put(0, 0, 0, 0, 0, 0, 1.08, 1, 0.86), canvas)
  // A belt of lead weights with a great buckle.
  craft.add(lathe([[0.39, -0.02], [0.42, 0], [0.425, 0.06], [0.425, 0.12], [0.41, 0.15], [0.38, 0.16]], 60), finish(0x4b2b1c, 0, 0.6), put(0, 0, 0, 0, 0, 0, 1.08, 1, 0.88), (paint, _u, v) => paint.color.multiplyScalar(0.6 + 0.5 * line(v - 0.5, 0.42)))
  for (let i = 0; i < 9; i++) {
    const a = 0.62 + (i / 8) * (TAU - 1.24)
    craft.add(
      sweep({ path: [v3(0, 0.16, 0), v3(0, -0.12, 0)], section: PLATE, steps: 14, width: t => 0.082 - 0.012 * Math.abs(2 * t - 1) ** 6, height: t => 0.05 - 0.012 * Math.abs(2 * t - 1) ** 6, up: v3(0, 0, 1), lids: true }),
      finish(0x5b646d, 0.55, 0.55), put(Math.sin(a) * 0.475, 0.04, Math.cos(a) * 0.395, 0, a, 0),
      (paint, _u, v, at) => paint.color.multiplyScalar(0.6 + 0.7 * cloud(at.x * 4, at.y * 4, at.z * 4) - 0.25 * line(v - 0.5, 0.06)),
    )
  }
  craft.add(lathe([[0.0, 0.05], [0.09, 0.045], [0.13, 0.02], [0.15, 0.03], [0.165, 0.0], [0.15, -0.03]], 48), GOLD, put(0, 0.06, 0.4, Math.PI / 2, 0, 0), (paint, u, v) => {
    gild(paint, 1, 0.62 + 0.4 * Math.abs(Math.sin(u * TAU * 4)) * v)
  })
  // Torn tassets: ship's plating on both hips, mail in front.
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const a = side * (1.05 + i * 0.52)
      craft.add(
        sheet((u, v, p) => {
          const x = u * 2 - 1
          const wide = 0.17 * (1 + 0.16 * v) * (1 - 0.35 * smooth(0.82, 1, v) * Math.abs(x))
          p.set(x * wide, -v * (0.5 - 0.05 * i + 0.035 * Math.sin(x * 7 + i * 2)), 0.05 * (1 - x * x) + 0.12 * Math.sin(v * 1.6))
        }, 22, 26, (u, v) => 0.028 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.25, (1 - v) * 14 + 0.25)),
        finish(0xa85f36, 0.9, 0.35), put(Math.sin(a) * 0.44, 0.0, Math.cos(a) * 0.36, 0, a, 0),
        (paint, u, v, at, normal) => {
          weather(paint, at, normal)
          const x = Math.abs(u * 2 - 1)
          gild(paint, Math.max(ease(0.86, 0.92, x), ease(0.93, 0.96, v), line(v - 0.18, 0.03)), 0.85)
          paint.flex = v * 0.1
        },
      )
    }
  }
  for (const [x, long] of [[-0.12, 0.62], [0, 0.74], [0.12, 0.6]] as const) {
    craft.add(
      sheet((u, v, p) => p.set(x + (u - 0.5) * 0.15 * (1 - 0.25 * v), -0.08 - v * long * (1 - 0.1 * Math.abs(Math.sin(u * 9))), 0.38 + 0.05 * Math.sin(v * 2.4)), 10, 26, () => 0.016),
      finish(0x24402f, 0, 0.6), null, (paint, u, v) => {
        paint.color.lerp(new THREE.Color(0x0d1512), 0.7 * Math.abs(u * 2 - 1)).lerp(AGED, line(v - 0.9, 0.05) * 0.8)
        paint.flex = v * 0.9
      },
    )
  }
  return craft.mesh('Pinggul Samorg', material)
}

function makeChest(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const wide = put(0, 0, 0, 0, 0, 0, 1.2, 1, 0.92)
  craft.add(lathe([[0.3, -0.06], [0.35, 0.04], [0.375, 0.2], [0.42, 0.42], [0.43, 0.6], [0.36, 0.86], [0.24, 0.98], [0.1, 1]], 56), finish(0x1d2733, 0, 0.66), wide, canvas)
  // Corselet: beaten copper over chest, back and shoulders, bolted together.
  craft.add(
    loftUp((t, a) => {
      const front = Math.cos(a)
      const y = mix(0.3 + 0.12 * Math.abs(Math.sin(a)) ** 3 - 0.05 * Math.max(0, front) ** 6, 1.02, t)
      const r = (0.46 + 0.05 * t) * (1 - 0.52 * smooth(0.58, 1, t)) + 0.045 * Math.max(0, front) * smooth(0.75, 0.3, t) + 0.014 * smooth(0.09, 0.02, t)
      return [Math.sin(a) * r * 1.2, y, Math.cos(a) * r * 0.94]
    }, 40, 96),
    finish(0xa85f36, 0.9, 0.35), null,
    (paint, u, v, at, normal) => {
      weather(paint, at, normal)
      const front = Math.cos(u * TAU)
      const rim = Math.max(ease(0.06, 0.03, v), ease(0.93, 0.96, v))
      // Waves chased into the metal.
      const wave = line(Math.sin(u * TAU * 7 + 1.4 * Math.sin(v * 9)) * 0.5 + (v * 9 - Math.floor(v * 9) - 0.5), 0.1) * ease(0.1, 0.2, v) * ease(0.6, 0.5, v) * ease(0.1, 0.5, front)
      const seam = line(Math.abs(Math.sin(u * TAU)) - 0.995, 0.006)
      gild(paint, Math.max(rim, wave * 0.85, seam * 0.7), 0.9)
    },
  )
  bolts(craft, 20, 0.482, 0.42, 0.024, put(0, 0, 0), 1.2, 0.94)
  // Collar the helmet is screwed onto.
  craft.add(lathe([[0.3, 0.95], [0.35, 0.97], [0.36, 1.02], [0.33, 1.05], [0.3, 1.05], [0.3, 1.1], [0.26, 1.12]], 64), GOLD, null, gilded(16))
  bolts(craft, 12, 0.335, 1.05, 0.024)
  // The dead weight on his heart: a lead plate with the mark of a drowned guild.
  craft.add(sheet((u, v, p) => {
    const x = u * 2 - 1
    p.set(x * 0.2 * (1 - 0.35 * v * v), 0.74 - v * 0.36, 0.475 + 0.03 * (1 - x * x) + 0.025 * Math.sin(Math.PI * v))
  }, 40, 40, (u, v) => 0.05 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.2, Math.min(v, 1 - v) * 14 + 0.2)), finish(0x4a525b, 0.6, 0.5), null, (paint, u, v, at) => {
    const x = u * 2 - 1
    const y = v * 2 - 1
    const ring = line(Math.hypot(x, y) - 0.62, 0.07)
    const mark = Math.max(line(x, 0.06) * ease(0.5, 0.44, Math.abs(y)), line(y - 0.24 + 0.5 * x * x, 0.07) * ease(0.44, 0.38, Math.abs(x)), line(y + 0.26, 0.05) * ease(0.24, 0.2, Math.abs(x)))
    paint.color.multiplyScalar(0.55 + 0.7 * cloud(at.x * 5, at.y * 5, at.z * 5))
    gild(paint, Math.max(ring, line(Math.max(Math.abs(x), Math.abs(y)) - 0.93, 0.05)), 0.9)
    paint.color.lerp(MOON, mark)
    paint.glow = mark * 1.5
  })
  // Chain across the chest and over the shoulder.
  chain(craft, new THREE.CatmullRomCurve3([
    v3(-0.5, 0.93, 0.02), v3(-0.44, 0.84, 0.36), v3(-0.16, 0.56, 0.52), v3(0.18, 0.34, 0.52), v3(0.46, 0.2, 0.34), v3(0.54, 0.14, 0),
    v3(0.42, 0.24, -0.36), v3(0.08, 0.52, -0.5), v3(-0.3, 0.84, -0.4), v3(-0.5, 0.94, -0.12),
  ], true, 'centripetal'), 0.062, 0.017, finish(0x59636d, 0.95, 0.38), rust)
  // Torn air hoses fall down his back.
  for (const [x, long, seed] of [[0.13, 0.7, 1], [-0.12, 0.95, 4]] as const) {
    craft.add(sweep({ path: [v3(x, 1.18, -0.3), v3(x * 1.6, 1.1, -0.47), v3(x * 2.2, 0.72, -0.52), v3(x * 2 + 0.05 * Math.sin(seed), 0.98 - long, -0.56), v3(x * 2.6, 0.86 - long, -0.66)], steps: 90, width: t => 0.036 + 0.006 * Math.sin(t * 260) }), finish(0x181d26, 0.1, 0.5), null, (paint, _u, v) => {
      gild(paint, ease(0.05, 0.04, v), 0.8)
      paint.flex = smooth(0.35, 1, v) * 0.25
    })
  }
  barnacles(craft, 34, 0.034, (a, b, at, out) => {
    const turn = 0.5 + 1.5 * a
    const y = mix(0.62, 0.98, b)
    const r = (0.49 - 0.02 * b) * (1 - 0.46 * smooth(0.58, 1, (y - 0.4) / 0.62))
    at.set(Math.sin(turn) * r * 1.2, y, Math.cos(turn) * r * 0.94)
    out.set(at.x, 0.25, at.z)
  })
  return craft.mesh('Dada Samorg', material)
}

/** A closed skin that climbs: `at` gives its outline for height `t` and angle `a` (0 = front). */
function loftUp(at: (t: number, a: number) => readonly [number, number, number], rows: number, sides: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, sides, rows, true)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...at(uv.getY(i), uv.getX(i) * TAU))
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal')
  const p = new THREE.Vector3()
  for (let j = 0; j <= rows; j++) {
    const a = j * (sides + 1)
    const b = a + sides
    p.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize()
    normals.setXYZ(a, p.x, p.y, p.z)
    normals.setXYZ(b, p.x, p.y, p.z)
  }
  return geometry
}

const HELM = 0.43
const HEAD = 0.84

const WOUND = v3(0.16, -0.06, 0.95).normalize()
const WOUND_SIDE = v3(0, 1, 0).cross(WOUND).normalize()
const WOUND_UP = new THREE.Vector3().crossVectors(WOUND, WOUND_SIDE)

/** How far the helmet is torn open after his first death, in every direction around the wound. */
const tear = (a: number) => 0.8 - 0.1 * Math.max(0, Math.sin(a)) + 0.13 * Math.sin(a * 3 + 0.8) + 0.1 * Math.abs(Math.sin(a * 4.5 + 1)) + 0.07 * Math.sin(a * 13)

function onTear(a: number, out: THREE.Vector3): THREE.Vector3 {
  const angle = tear(a)
  return out.copy(WOUND).multiplyScalar(Math.cos(angle)).addScaledVector(WOUND_SIDE, Math.sin(angle) * Math.cos(a)).addScaledVector(WOUND_UP, Math.sin(angle) * Math.sin(a))
}

function porthole(craft: Craft, place: THREE.Matrix4, size: number, bars: number) {
  const on = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => place.clone().multiply(put(x, y, z, rx, ry, rz))
  craft.add(lathe([[1.0, -0.4], [1.26, -0.3], [1.34, 0], [1.24, 0.24], [1.1, 0.3], [1.0, 0.22], [0.98, 0]].map(([r, y]) => [r * size, y * size] as const), 60), GOLD, on(0, 0, 0, Math.PI / 2), gilded(8))
  bolts(craft, 8, size * 1.19, size * 0.24, size * 0.11, on(0, 0, 0, Math.PI / 2))
  // Cracked glass with a light behind it.
  craft.add(new THREE.SphereGeometry(size * 1.06, 40, 20, 0, TAU, 0, 1.1), finish(0x9fc4ff, 0, 0.08, 1), on(0, 0, -size * 0.5, Math.PI / 2), (paint, u, v) => {
    const far = v < 0 ? 0 : 1 - v
    const crack = Math.min(Math.abs(Math.sin(u * TAU * 1.5 + far * 3)), Math.abs(Math.sin(u * TAU * 2.5 + 1.2 - far * 5)))
    const eye = ease(0.75, 0.05, far)
    paint.color.setHex(0x16283f).lerp(MOON, eye)
    paint.glow = 0.35 + 2.6 * eye
    const broken = ease(0.06, 0.02, crack * (0.3 + far)) * ease(0.12, 0.3, far)
    paint.color.lerp(BONE, broken)
    paint.glow *= 1 - 0.6 * broken
  })
  for (let i = 0; i < bars; i++) {
    const x = ((i + 0.5) / bars - 0.5) * 1.9 * size
    const h = Math.sqrt(Math.max(0, 1.1 - (x / size) ** 2)) * size
    for (const flat of [false, true]) {
      const path = flat ? [v3(-h, x, size * 0.16), v3(0, x, size * 0.62), v3(h, x, size * 0.16)] : [v3(x, -h, size * 0.2), v3(x, 0, size * 0.66), v3(x, h, size * 0.2)]
      craft.add(sweep({ path, steps: 18, width: () => size * 0.062 }), finish(0x39434d, 0.9, 0.36), on(0, 0, 0), rust)
    }
  }
}

function makeHelmet(material: THREE.Material, broken: boolean): THREE.Mesh {
  const craft = new Craft(true)
  const dome = lump(d => HELM * (1 + 0.03 * Math.max(0, d.y) - 0.05 * Math.max(0, -d.y)), 60)
  if (broken) openUp(dome)
  craft.add(dome, finish(0xa85f36, 0.9, 0.35), null, (paint, _u, _v, at, normal) => {
    weather(paint, at, normal)
    const d = at.clone().normalize()
    const seam = Math.max(line(d.x, 0.035), line(d.y - 0.55, 0.03)) * (d.z < 0.7 || d.y > 0.5 ? 1 : 0)
    gild(paint, seam * 0.8, 0.85)
  })
  if (broken) {
    // The inside, black with soot.
    const lining = lump(() => HELM * 0.965, 40)
    openUp(lining)
    const index = lining.index!
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i)
      index.setX(i, index.getX(i + 1))
      index.setX(i + 1, a)
    }
    lining.computeVertexNormals()
    craft.add(lining, finish(0x0c1016, 0.4, 0.6))
    // The metal is bent outwards and still glows where it tore.
    const rim = new THREE.CatmullRomCurve3(Array.from({ length: 150 }, (_, i) => {
      const a = (i / 150) * TAU
      return onTear(a, new THREE.Vector3()).multiplyScalar(HELM * (1.005 + 0.035 * Math.abs(Math.sin(a * 4.5 + 1))))
    }), true)
    craft.add(sweep({ path: rim, steps: 420, width: () => 0.014 }), finish(0xffd9a0, 0.4, 0.4, 0.9), null, (paint, u) => {
      const inner = 0.5 + 0.5 * Math.cos(u * TAU)
      paint.color.lerp(MOON, 0.6 * inner)
      paint.glow = 0.25 + 1.3 * inner
    })
    for (let i = 0; i < 9; i++) {
      // Splinters that never fell.
      const a = i * 0.698 + 0.2
      const at = onTear(a, new THREE.Vector3())
      const out = at.clone().addScaledVector(WOUND, 0.7 + 0.3 * Math.sin(i * 5)).normalize()
      craft.add(gem([[0, 0.1], [0.035, 0.01], [0.02, -0.03], [0, -0.05]], 5), finish(0x8a5034, 0.9, 0.35), new THREE.Matrix4().compose(at.multiplyScalar(HELM * 1.12).addScaledVector(WOUND, 0.05 + 0.05 * Math.sin(i * 3)), new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), out), v3(1, 0.8 + 0.5 * Math.sin(i * 7) ** 2, 0.5)), copper)
    }
  } else {
    porthole(craft, put(0, -0.02, HELM * 0.97, 0.06), 0.225, 4)
  }
  for (const side of [1, -1]) porthole(craft, put(side * HELM * 0.94, 0.02, 0.04, 0, side * Math.PI / 2, 0), 0.13, 3)
  porthole(craft, put(0, HELM * 0.78, HELM * 0.6, -0.92), 0.095, 2)
  // Valve and hose sockets behind, the ring he is screwed in by.
  craft.add(lathe([[0.36, -0.36], [0.39, -0.33], [0.39, -0.27], [0.36, -0.24], [0.33, -0.22]], 64), GOLD, null, gilded(14))
  for (const side of [1, -1]) craft.add(lathe([[0.03, 0.12], [0.07, 0.11], [0.075, 0.05], [0.058, 0.04], [0.06, -0.05]], 20), GOLD, put(side * 0.16, -0.06, -HELM * 0.93, -Math.PI / 2 - 0.2, 0, 0), copper)
  // Crown: a hoop of ship's iron, the stumps of masts, golden flukes and pale coral.
  const tilt = put(0, HELM * 0.62, -0.03, -0.12, 0, 0)
  const on = (m: THREE.Matrix4) => tilt.clone().multiply(m)
  craft.add(hoop(0.36, 0.03, 0.07, 72, PLATE), GOLD, on(put(0, 0, 0)), gilded(10))
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    const high = 0.42 + 0.24 * Math.max(0, Math.cos(a)) + 0.09 * Math.sin(i * 4.1)
    const root = on(put(Math.sin(a) * 0.36, 0.02, Math.cos(a) * 0.36, 0, a, 0).multiply(put(0, 0, 0, 0.2 + 0.05 * Math.sin(i * 2.3), 0, 0)))
    if (i % 2 === 0) {
      // A broken mast with its yard and a splintered head.
      craft.add(sweep({ path: [v3(0, -0.04, 0), v3(0.01, high * 0.5, 0.01), v3(0.0, high, 0.03)], steps: 34, width: t => 0.042 * (1 - 0.3 * t) * (1 - 0.5 * smooth(0.8, 0.9, t) - 0.45 * smooth(0.9, 1, t)) }), finish(0x3a3028, 0, 0.74), root.clone(), (paint, u, v) => {
        paint.color.multiplyScalar(0.55 + 0.5 * Math.abs(Math.sin(u * TAU * 3 + v * 8)))
        gild(paint, Math.max(line(v - 0.3, 0.035), line(v - 0.62, 0.03)), 0.85)
      })
      const yard = 0.13 - 0.015 * (i % 4)
      craft.add(sweep({ path: [v3(-yard, high * 0.66 - 0.015, 0.03), v3(0, high * 0.66, 0.045), v3(yard * 0.8, high * 0.66 + 0.02, 0.03)], steps: 14, width: t => 0.014 * Math.sin(Math.PI * (0.18 + 0.64 * t)), lids: true }), finish(0x4a3a2c, 0, 0.74), root.clone())
    } else {
      craft.add(sweep({ path: [v3(0, -0.02, 0), v3(0, high * 0.45, 0.05), v3(0, high * 0.86, -0.01)], steps: 26, section: LENS, up: v3(0, 0, 1), width: t => 0.066 * Math.sin(Math.PI * (0.34 + 0.66 * t)) ** 0.8 + 0.001, height: () => 0.018 }), GOLD, root.clone(), (paint, u, v, at) => {
        paint.color.copy(AGED).multiplyScalar((0.45 + 0.6 * v) * (0.7 + 0.4 * line(u - 0.25, 0.05)) * (0.7 + 0.5 * cloud(at.x * 4, at.y * 4, at.z * 4)))
      })
    }
    const coral = finish(0xd9d2be, 0, 0.5)
    for (const lean of [1, -1]) {
      craft.add(sweep({ path: [v3(0.06 * lean, 0, 0.01), v3(0.09 * lean, 0.05, 0.03), v3((0.08 + 0.03 * Math.sin(i)) * lean, 0.11 + 0.03 * Math.sin(i * 3 + lean), 0.02)], steps: 12, width: t => 0.017 * (1 - 0.6 * t) }), coral, root.clone(), (paint, _u, v) => {
        paint.color.multiplyScalar(0.5 + 0.4 * v)
        paint.glow = 0.5 * v ** 4
      })
    }
  }
  barnacles(craft, 26, 0.03, (a, b, at, out) => {
    const turn = 2 + 2.6 * a
    const up = -0.3 + 0.8 * b
    out.set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up))
    at.copy(out).multiplyScalar(HELM)
  })
  return craft.mesh(broken ? 'Helm Pecah' : 'Helm Samorg', material)
}

/** Cuts the wound out of a dome; corners beside the cut move onto it, so that its edge is clean. */
function openUp(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position')
  const index = geometry.index!
  const d = new THREE.Vector3()
  const around = (i: number) => {
    d.fromBufferAttribute(position, i).normalize()
    const a = Math.atan2(d.dot(WOUND_UP), d.dot(WOUND_SIDE))
    return [a, Math.acos(clamp(d.dot(WOUND), -1, 1)) - tear(a)] as const
  }
  const whole = Array.from({ length: position.count }, (_, i) => around(i)[1])
  const kept: number[] = []
  const edge = new Set<number>()
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (face.every(k => whole[k] < 0)) continue
    kept.push(...face)
    for (const k of face) if (whole[k] < 0) edge.add(k)
  }
  for (const k of edge) {
    const far = Math.hypot(position.getX(k), position.getY(k), position.getZ(k))
    onTear(around(k)[0], d).multiplyScalar(far)
    position.setXYZ(k, d.x, d.y, d.z)
  }
  geometry.setIndex(kept)
  geometry.computeVertexNormals()
}

function makeUpperArm(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe(Array.from({ length: 26 }, (_, i) => {
    const t = i / 25
    return [0.155 - 0.03 * t + 0.012 * Math.sin(t * 30), 0.06 - (UPPER + 0.06) * t] as const
  }), 30), finish(0x1d2733, 0, 0.66), null, canvas)
  craft.add(new THREE.SphereGeometry(0.15, 26, 18), finish(0xa85f36, 0.9, 0.35), put(0, -UPPER, 0), copper)
  craft.add(hoop(0.15, 0.02, 0.03, 36), GOLD, put(0, -UPPER + 0.1, 0), (paint, _u, _v, at, normal) => { weather(paint, at, normal, 0.3); gild(paint, 0.7, 0.8) })
  return craft.mesh('Lengan Atas', material)
}

function makePauldron(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  // Shoulder of three overlapping hull plates.
  for (let i = 0; i < 3; i++) {
    const r = 0.36 - i * 0.045
    craft.add(
      sheet((u, v, p) => {
        const a = (u * 2 - 1) * 1.5
        const b = mix(0.05, 1.18, v)
        p.set(side * Math.sin(b) * Math.cos(a) * r * 1.05, Math.cos(b) * r * 0.86 - i * 0.13, Math.sin(b) * Math.sin(a) * r * 1.12)
      }, 44, 22, (u, v) => 0.03 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.25, (1 - v) * 10 + 0.25)),
      finish(0xa85f36, 0.9, 0.35), put(0, 0.02, 0),
      (paint, u, v, at, normal) => {
        weather(paint, at, normal)
        gild(paint, Math.max(ease(0.88, 0.93, v), ease(0.95, 0.98, Math.abs(u * 2 - 1)), i === 0 ? line(Math.sin(u * TAU * 3 + v * 5), 0.16) * ease(0.3, 0.5, v) * 0.8 : 0), 0.88)
      },
    )
  }
  if (side > 0) {
    // On his left shoulder an anchor has grown fast.
    anchor(craft, put(0.02, 0.68, -0.2, 0.32, 0.55, -0.3), 0.62, rust)
    barnacles(craft, 16, 0.032, (a, b, at, out) => {
      const turn = -1.2 + 2.4 * a
      const down = 0.2 + 0.9 * b
      out.set(Math.sin(down) * Math.cos(turn), Math.cos(down), Math.sin(down) * Math.sin(turn))
      at.set(out.x * 0.38, out.y * 0.31 + 0.02, out.z * 0.4)
    })
  } else {
    for (let i = 0; i < 3; i++) craft.add(gem([[0, 0.24], [0.026, 0.06], [0.045, 0], [0, -0.03]], 8), GOLD, put(-0.2 - i * 0.05, 0.26 - i * 0.08, -0.12 + i * 0.12, 0, 0, 0.6 + i * 0.25), (paint, _u, _v, at, normal) => { weather(paint, at, normal, 0.5); gild(paint, 0.6, 0.8) })
  }
  return craft.mesh('Pelindung Bahu', material)
}

function makeForearm(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe([[0.08, 0.04], [0.13, -0.02], [0.17, -0.12], [0.175, -0.24], [0.14, -0.38], [0.125, -0.44], [0.16, -0.47], [0.155, -0.5], [0.09, -0.51]], 40), finish(0xa85f36, 0.9, 0.35), null, (paint, u, v, at, normal) => {
    weather(paint, at, normal)
    gild(paint, Math.max(ease(0.8, 0.84, v), ease(0.16, 0.1, v), line(((u * 5) % 1) - 0.5, 0.06) * ease(0.2, 0.3, v)), 0.85)
  })
  // Leather glove of a diver, closed to a fist.
  craft.add(new THREE.SphereGeometry(0.118, 26, 18), finish(0x3a2318, 0, 0.62), put(0, -FORE, 0.01, 0, 0, 0, 1, 1, 1.12), (paint, _u, _v, at) => paint.color.multiplyScalar(0.7 + 0.6 * cloud(at.x * 8, at.y * 8, at.z * 8)))
  for (let i = 0; i < 4; i++) craft.add(new THREE.CapsuleGeometry(0.037, 0.09, 8, 14), finish(0x452a1c, 0, 0.6), put(0.06 * -side, -FORE - 0.075 + i * 0.05, 0.1, 0, side * -0.6, Math.PI / 2))
  if (side > 0) {
    chain(craft, new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, i) => {
      const a = (i / 21) * TAU * 2.6
      return v3(Math.sin(a) * 0.185, -0.1 - (i / 21) * 0.24, Math.cos(a) * 0.185)
    })), 0.046, 0.013, finish(0x59636d, 0.95, 0.38), rust)
  }
  return craft.mesh('Lengan Bawah', material)
}

function makeThigh(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe(Array.from({ length: 28 }, (_, i) => {
    const t = i / 27
    return [0.21 - 0.055 * t + 0.014 * Math.sin(t * 26), 0.08 - (THIGH + 0.08) * t] as const
  }), 34), finish(0x1d2733, 0, 0.66), null, canvas)
  craft.add(sheet((u, v, p) => {
    const a = (u * 2 - 1) * 1.15
    p.set(Math.sin(a) * (0.215 - 0.04 * v), -0.1 - 0.4 * v, Math.cos(a) * (0.23 - 0.045 * v))
  }, 28, 20, (u, v) => 0.028 * Math.min(1, Math.min(u, 1 - u) * 12 + 0.25, Math.min(v, 1 - v) * 10 + 0.25)), finish(0xa85f36, 0.9, 0.35), null, (paint, u, v, at, normal) => {
    weather(paint, at, normal)
    gild(paint, Math.max(ease(0.9, 0.95, Math.abs(u * 2 - 1)), ease(0.92, 0.95, v), ease(0.08, 0.05, v)), 0.85)
  })
  return craft.mesh('Paha', material)
}

function makeShin(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe([[0.1, 0.1], [0.165, 0.06], [0.175, -0.02], [0.155, -0.1], [0.165, -0.2], [0.15, -0.36], [0.12, -0.5], [0.13, -0.6]], 34), finish(0x1d2733, 0, 0.66), null, canvas)
  // Knee cap and greave.
  craft.add(new THREE.SphereGeometry(0.165, 28, 18, 0, TAU, 0, 1.25), finish(0xa85f36, 0.9, 0.35), put(0, 0, 0.055, Math.PI / 2, 0, 0), (paint, _u, v, at, normal) => { weather(paint, at, normal); gild(paint, Math.max(ease(0.12, 0.04, v), ease(0.93, 0.98, v)), 0.9) })
  craft.add(sheet((u, v, p) => {
    const a = (u * 2 - 1) * 1.7
    const r = 0.185 - 0.03 * v + 0.03 * Math.max(0, Math.cos(a)) * (1 - v)
    p.set(Math.sin(a) * r, -0.11 - 0.42 * v, Math.cos(a) * r * 1.06)
  }, 34, 22, (u, v) => 0.03 * Math.min(1, Math.min(u, 1 - u) * 12 + 0.25, Math.min(v, 1 - v) * 10 + 0.25)), finish(0xa85f36, 0.9, 0.35), null, (paint, u, v, at, normal) => {
    weather(paint, at, normal)
    gild(paint, Math.max(line(u - 0.5, 0.025), ease(0.92, 0.96, Math.abs(u * 2 - 1)), ease(0.92, 0.96, v), ease(0.09, 0.05, v)), 0.85)
  })
  return craft.mesh('Tulang Kering', material)
}

/** Lead-soled boot; ankle in the origin. */
function makeBoot(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const outline = (grow: number) => (t: number) => (0.13 + 0.03 * smooth(0.35, 0.7, t)) * Math.sin(Math.PI * clamp(t, 0.004, 0.996)) ** 0.36 * grow
  craft.add(sweep({ path: [v3(0, -0.075, -0.2), v3(0, -0.06, 0), v3(0, -0.075, 0.2), v3(0, -0.095, 0.36)], section: PLATE, up: v3(0, 1, 0), steps: 30, width: outline(1), height: t => mix(0.12, 0.085, smooth(0.35, 0.8, t)) * Math.sin(Math.PI * clamp(t, 0.004, 0.996)) ** 0.3, lids: true }), finish(0x2c1d17, 0, 0.6), null, (paint, _u, v, at, normal) => {
    paint.color.multiplyScalar(0.65 + 0.6 * cloud(at.x * 6, at.y * 6, at.z * 6))
    const cap = ease(0.68, 0.72, v)
    if (cap > 0) weather(paint, at, normal)
    gild(paint, line(v - 0.7, 0.03), 0.9)
  })
  craft.add(sweep({ path: [v3(0, -0.17, -0.24), v3(0, -0.17, 0), v3(0, -0.17, 0.4)], section: PLATE, up: v3(0, 1, 0), steps: 26, width: outline(1.12), height: () => 0.032, lids: true }), finish(0x4d555e, 0.6, 0.5), null, rust)
  craft.add(lathe([[0.125, 0.12], [0.15, 0.1], [0.155, 0.02], [0.14, -0.04]], 32), finish(0x4b2b1c, 0, 0.6))
  craft.add(hoop(0.158, 0.014, 0.02, 32), GOLD, put(0, 0.07, 0), (paint) => gild(paint, 1, 0.8))
  return craft.mesh('Sepatu Timbal', material)
}

const POINT = 2.35
const BUTT = 1.35

/** Grip in the origin, points ahead on +Y. */
export function forgeTrident(craft: Craft, all = new THREE.Matrix4()) {
  const scale = all.getMaxScaleOnAxis()
  const on = (m = put(0, 0, 0)) => all.clone().multiply(m)
  craft.add(sweep({ path: [v3(0, -BUTT, 0), v3(0, 0, 0), v3(0, 1.3, 0)], steps: 150, width: t => 0.034 + 0.006 * Math.sin(t * 9) }), finish(0x24303c, 0.8, 0.38), on(), (paint, u, v) => {
    // Old rope around the grip, a line of light winding along the shaft.
    const rope = ease(0.24, 0.26, v) * ease(0.62, 0.6, v)
    paint.color.multiplyScalar(0.7 + 0.5 * Math.abs(Math.sin(u * TAU * 2 + v * 90)))
    paint.color.lerp(new THREE.Color(0x6a543a).multiplyScalar(0.6 + 0.6 * Math.abs(Math.sin(v * 420 + u * TAU))), rope)
    paint.metal = mix(0.8, 0, rope)
    paint.rough = mix(0.38, 0.8, rope)
    const vein = line(((u + v * 5) % 1) - 0.5, 0.07) * ease(0.64, 0.7, v)
    paint.color.lerp(MOON, vein)
    paint.glow = vein * 1.5
  })
  craft.add(lathe([[0, -0.16], [0.03, -0.1], [0.07, 0], [0.05, 0.06], [0.06, 0.1], [0.036, 0.14]], 24), GOLD, on(put(0, -BUTT, 0)), (paint, u) => gild(paint, 1, 0.65 + 0.4 * Math.abs(Math.sin(u * TAU * 4))))
  for (const y of [-0.52, 0.32, 1.02]) craft.add(lathe([[0.036, -0.05], [0.055, -0.035], [0.062, 0], [0.055, 0.035], [0.036, 0.05]], 28), GOLD, on(put(0, y, 0)), (paint, u) => gild(paint, 1, 0.65 + 0.4 * Math.abs(Math.sin(u * TAU * 5))))
  // Head: a socket like a breaking wave carries three points.
  craft.add(lathe([[0.04, 1.08], [0.075, 1.12], [0.095, 1.2], [0.08, 1.28], [0.055, 1.34], [0.075, 1.4], [0.05, 1.46]], 36), GOLD, on(), (paint, u, v, at, normal) => {
    weather(paint, at, normal, 0.4)
    gild(paint, 0.8, 0.6 + 0.45 * Math.abs(Math.sin(u * TAU * 6 + v * 7)))
  })
  const blade: Paint = (paint, u, v) => {
    const edge = Math.min(Math.abs(u - 0), Math.abs(u - 0.5), Math.abs(u - 1))
    paint.color.setHex(0x5d6a78).lerp(BONE, ease(0.09, 0.03, edge) * 0.8)
    const rune = line(Math.abs(((u * 2) % 1) - 0.5), 0.03) * ease(0.12, 0.2, v) * ease(0.8, 0.6, v)
    paint.color.lerp(MOON, rune)
    paint.glow = rune * 2.2 + 0.35 * ease(0.8, 1, v)
    paint.metal = 1
    paint.rough = 0.24
  }
  craft.add(sweep({ path: [v3(0, 1.36, 0), v3(0, 1.9, 0), v3(0, POINT, 0)], section: LENS, up: v3(0, 0, 1), steps: 44, width: t => (0.045 + 0.06 * swell(t, 0.05, 0.3, 0.42, 1)) * (1 - smooth(0.7, 1, t)) + 0.002, height: t => 0.03 * (1 - 0.9 * t) + 0.001 }), finish(0x8d9aa8, 1, 0.24), on(), blade)
  for (const side of [1, -1]) {
    craft.add(sweep({ path: [v3(0, 1.3, 0), v3(side * 0.17, 1.27, 0), v3(side * 0.31, 1.4, 0), v3(side * 0.34, 1.68, 0), v3(side * 0.27, 2.14, 0)], section: LENS, up: v3(0, 0, 1), steps: 56, width: t => (0.04 + 0.045 * swell(t, 0.35, 0.6, 0.7, 1)) * (1 - smooth(0.8, 1, t)) + 0.002, height: t => 0.032 * (1 - 0.85 * t) + 0.001 }), finish(0x8d9aa8, 1, 0.24), on(), (paint, u, v, at, normal) => {
      blade(paint, u, v, at, normal)
      gild(paint, ease(0.36, 0.3, v), 0.8)
      if (v < 0.33) paint.glow = 0
    })
    // Barbs that point back.
    craft.add(sweep({ path: [v3(side * 0.31, 1.88, 0), v3(side * 0.4, 1.78, 0), v3(side * 0.43, 1.62, 0)], section: LENS, up: v3(0, 0, 1), steps: 12, width: t => 0.04 * (1 - t) + 0.001, height: t => 0.016 * (1 - t) + 0.001 }), finish(0x8d9aa8, 1, 0.24), on())
  }
  craft.add(gem([[0, 0.07], [0.045, 0.02], [0.05, 0], [0, -0.07]], 8), finish(0x9fc4ff, 0, 0.06, 2.4), on(put(0, 1.2, 0.09, 0, 0, 0)))
  chain(craft, new THREE.CatmullRomCurve3([v3(0.05, 1.05, 0), v3(0.13, 0.86, 0.02), v3(0.1, 0.66, 0.03), v3(0.05, 0.34, 0)].map(p => p.applyMatrix4(all))), 0.03 * scale, 0.008 * scale, finish(0x59636d, 0.95, 0.38), rust)
}

// --- Cape ---------------------------------------------------------------------------------

const COLUMNS = 7
const ROWS = 8
const FINE_X = 30
const FINE_Y = 34
const DROP = 0.3

/** A cape hung from the shoulders: a small net of points that carries a finer cloth. */
function createCape(material: THREE.Material) {
  const cut = (u: number) => 1 - 0.07 * Math.abs(Math.sin(u * 23)) - 0.1 * Math.abs(Math.sin(u * 9.4 + 1))
  const craft = new Craft(true)
  craft.add(sheet((u, v, p) => p.set((u - 0.5) * 1.3, -v * 2, 0), FINE_X, FINE_Y, () => 0.02), finish(0x1b2c26, 0, 0.58), null, (paint, u, v) => {
    const strand = Math.sin(u * TAU * 11 + 1.5 * Math.sin(v * 7))
    paint.color.setHex(0x16241f).lerp(new THREE.Color(0x3f5a34), 0.5 * strand * strand * (0.4 + 0.6 * v))
    paint.color.lerp(AGED, line(v - 0.045, 0.03) * 0.8 + line(v - 0.9, 0.012) * 0.6)
    paint.color.lerp(MOON, ease(0.94, 1, v) * 0.35)
    paint.glow = ease(0.94, 1, v) * 0.6
    paint.grain.set(u, v)
  })
  const cloth = craft.mesh('Jubah Samorg', material)
  cloth.frustumCulled = false
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 } }
  const water = new THREE.Mesh(cloth.geometry, lightMaterial(
    /* glsl */ `
uniform float uTime, uPower;
varying vec2 vUv;
varying float vEdge;
void main() {
  vec2 p = vec2(vUv.x * 5., vUv.y * 3.2 - uTime * .9);
  float a = sin(p.x * 2.1 + sin(p.y * 3. + p.x) * 1.4), b = sin(p.y * 5. + sin(p.x * 3.4 - uTime) * 1.6);
  float caustic = pow(1. - abs(a * b), 7.), veil = .1 + .16 * vEdge;
  float foam = smoothstep(.86, 1., vUv.y) * (.6 + .4 * sin(vUv.x * 60. + uTime * 3.));
  float fade = smoothstep(0., .06, vUv.y) * (1. - .35 * vUv.y);
  vec3 color = mix(vec3(.16, .36, .85), vec3(.8, .92, 1.), caustic) * (veil + caustic * .5) + vec3(.7, .75, .8) * foam * .3;
  gl_FragColor = vec4(color * fade * uPower, 1.);
}`,
    uniforms,
    /* glsl */ `
varying vec2 vUv;
varying float vEdge;
void main() {
  vUv = uv;
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vEdge = 1. - abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
  gl_Position = projectionMatrix * view;
}`,
  ))
  water.name = 'Jubah Air'
  water.frustumCulled = false
  water.visible = false

  const net = Array.from({ length: COLUMNS * ROWS }, () => new THREE.Vector3())
  const old = net.map(p => p.clone())
  const root = Array.from({ length: COLUMNS }, () => new THREE.Vector3())
  const position = cloth.geometry.getAttribute('position') as THREE.BufferAttribute
  const normal = cloth.geometry.getAttribute('normal') as THREE.BufferAttribute
  position.setUsage(THREE.DynamicDrawUsage)
  normal.setUsage(THREE.DynamicDrawUsage)
  const wide = FINE_X + 1
  const total = wide * (FINE_Y + 1)
  const skin = new Float32Array(total * 3)
  const facing = new Float32Array(total * 3)
  /** Weights of the four net points around every fine line, along and across. */
  const weights = (count: number, knots: number, bend: (t: number) => number = t => t) => Array.from({ length: count + 1 }, (_, i) => {
    const x = bend(i / count) * (knots - 1)
    const k = Math.min(knots - 2, Math.floor(x))
    const s = x - k
    const w = [-0.5 * s + s * s - 0.5 * s ** 3, 1 - 2.5 * s * s + 1.5 * s ** 3, 0.5 * s + 2 * s * s - 1.5 * s ** 3, -0.5 * s * s + 0.5 * s ** 3]
    return [0, 1, 2, 3].map(j => [clamp(k - 1 + j, 0, knots - 1), w[j]] as const)
  })
  const across = weights(FINE_X, COLUMNS)
  const down = Array.from({ length: FINE_X + 1 }, (_, i) => weights(FINE_Y, ROWS, t => t * cut(i / FINE_X)))
  const to = new THREE.Vector3()
  let fresh = true

  return {
    cloth, water,
    settle() { fresh = true },
    /** `pins` places the upper edge; `push` is wind and inertia in m/s². */
    update(pins: (u: number, out: THREE.Vector3) => void, push: THREE.Vector3, floor: number, dt: number, time: number, flow: number) {
      for (let i = 0; i < COLUMNS; i++) pins(i / (COLUMNS - 1), root[i])
      if (fresh || root[3].distanceToSquared(net[3]) > 4) {
        fresh = false
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLUMNS; i++) old[j * COLUMNS + i].copy(net[j * COLUMNS + i].copy(root[i]).add(to.set(0, -j * DROP, -0.1 * j ** 0.7)))
      }
      const rounds = dt > 0 ? 2 : 0
      const step = dt / 2
      const keep = Math.exp(-2.6 * step)
      for (let round = 0; round < rounds; round++) {
        for (let j = 1; j < ROWS; j++) {
          for (let i = 0; i < COLUMNS; i++) {
            const k = j * COLUMNS + i
            const p = net[k]
            const q = old[k]
            const gust = Math.sin(time * 2.3 + i * 0.9 + j * 0.7) * (0.9 + 2.2 * flow)
            const x = p.x + (p.x - q.x) * keep + (push.x + gust * 0.5) * step * step
            const y = p.y + (p.y - q.y) * keep + (push.y - 9 + 3.5 * flow) * step * step
            const z = p.z + (p.z - q.z) * keep + (push.z - 1.6 - 1.2 * flow + gust) * step * step
            q.copy(p)
            p.set(x, y, z)
          }
        }
        for (let i = 0; i < COLUMNS; i++) net[i].copy(root[i])
        for (let loop = 0; loop < 3; loop++) {
          for (let j = 1; j < ROWS; j++) {
            for (let i = 0; i < COLUMNS; i++) {
              const p = net[j * COLUMNS + i]
              const above = net[(j - 1) * COLUMNS + i]
              to.subVectors(p, above)
              const far = to.length() || 1e-6
              p.addScaledVector(to, -(far - DROP) / far)
              if (i > 0) {
                const beside = net[j * COLUMNS + i - 1]
                const gap = 0.185 + 0.03 * j
                to.subVectors(p, beside)
                const off = to.length() || 1e-6
                const by = (0.42 * (off - gap)) / off
                p.addScaledVector(to, -by)
                beside.addScaledVector(to, by)
              }
              // It lies on his back and on the ground, never inside them.
              const body = Math.hypot(p.x / 0.62, p.z / 0.47)
              if (body < 1 && p.y > 0.4) p.z = -0.47 * Math.sqrt(Math.max(0.02, 1 - (p.x / 0.62) ** 2))
              if (p.y < floor) p.y = floor
            }
          }
        }
      }
      for (let i = 0; i <= FINE_X; i++) {
        for (let j = 0; j <= FINE_Y; j++) {
          let x = 0
          let y = 0
          let z = 0
          for (const [row, a] of down[i][j]) {
            for (const [column, b] of across[i]) {
              const p = net[row * COLUMNS + column]
              const w = a * b
              x += p.x * w
              y += p.y * w
              z += p.z * w
            }
          }
          const k = (j * wide + i) * 3
          skin[k] = x
          skin[k + 1] = y
          skin[k + 2] = z
        }
      }
      for (let j = 0; j <= FINE_Y; j++) {
        for (let i = 0; i <= FINE_X; i++) {
          const k = (j * wide + i) * 3
          const l = (j * wide + Math.max(0, i - 1)) * 3
          const r = (j * wide + Math.min(FINE_X, i + 1)) * 3
          const u = (Math.max(0, j - 1) * wide + i) * 3
          const d = (Math.min(FINE_Y, j + 1) * wide + i) * 3
          const ax = skin[r] - skin[l], ay = skin[r + 1] - skin[l + 1], az = skin[r + 2] - skin[l + 2]
          const bx = skin[d] - skin[u], by = skin[d + 1] - skin[u + 1], bz = skin[d + 2] - skin[u + 2]
          const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
          const n = 1 / (Math.hypot(nx, ny, nz) || 1)
          facing[k] = nx * n
          facing[k + 1] = ny * n
          facing[k + 2] = nz * n
        }
      }
      const out = position.array as Float32Array
      const outNormals = normal.array as Float32Array
      for (let k = 0; k < total * 3; k++) {
        out[k] = skin[k] + facing[k] * 0.01
        out[k + total * 3] = skin[k] - facing[k] * 0.01
        outNormals[k] = facing[k]
        outNormals[k + total * 3] = -facing[k]
      }
      position.needsUpdate = normal.needsUpdate = true
      uniforms.uTime.value = time % 200
      uniforms.uPower.value = flow
      water.visible = flow > 0.02
      cloth.visible = flow < 0.5
    },
  }
}

/** The fire that burns where his head was. */
function createFlame() {
  const uniforms = { uTime: { value: 0 }, uPower: { value: 0 } }
  const group = new THREE.Group()
  for (let i = 0; i < 2; i++) {
    const shape = lathe(Array.from({ length: 30 }, (_, k) => {
      const t = k / 29
      return [(0.3 - 0.09 * i) * Math.sin(Math.PI * t ** 0.62) ** 0.8 + 0.001, -0.3 + (1.25 - 0.35 * i) * t] as const
    }), 40)
    const mesh = new THREE.Mesh(shape, lightMaterial(
      /* glsl */ `
uniform float uTime, uPower;
varying vec2 vUv;
varying float vFace;
void main() {
  float up = vUv.y;
  float lick = sin(vUv.x * 25.13 + sin(up * 9. - uTime * 5.) * 1.8) * sin(vUv.x * 12.57 - up * 14. + uTime * 7.);
  float body = smoothstep(1., .25, up + lick * .28) * smoothstep(0., .1, up);
  vec3 color = mix(vec3(.12, .3, .95), vec3(.3, .42, .62), smoothstep(.5, .1, up)) * body * (.1 + .5 * vFace * vFace);
  gl_FragColor = vec4(color * uPower, 1.);
}`,
      uniforms,
      /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vFace;
void main() {
  vUv = uv;
  vec3 at = position;
  float up = uv.y * uv.y;
  at.x += sin(uTime * 4.1 + uv.y * 6.) * .09 * up;
  at.z += cos(uTime * 3.3 + uv.y * 5.) * .08 * up - .3 * up;
  vec4 view = modelViewMatrix * vec4(at, 1.);
  vFace = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
  gl_Position = projectionMatrix * view;
}`,
    ))
    mesh.name = 'Api Samorg'
    mesh.frustumCulled = false
    group.add(mesh)
  }
  // Two eyes, looking out of the fire.
  const eyes = new THREE.BufferGeometry()
  eyes.setAttribute('position', new THREE.Float32BufferAttribute([-1, 1].flatMap(side => [0, 1, 2, 3].flatMap(() => [0.07 + side * 0.12, 0.0, 0.36])), 3))
  eyes.setAttribute('uv', new THREE.Float32BufferAttribute([-1, 1].flatMap(() => [-1, -1, 1, -1, -1, 1, 1, 1]), 2))
  eyes.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6])
  const look = new THREE.Mesh(eyes, lightMaterial(
    /* glsl */ `
uniform float uPower;
varying vec2 vUv;
varying float vTilt;
void main() {
  float d = length(vUv * vec2(1., 2.4) + vec2(0., vUv.x * vTilt * 1.1)), core = smoothstep(.34, .12, d), halo = pow(max(0., 1. - length(vUv)), 3.);
  gl_FragColor = vec4((vec3(1.6, 1.5, 1.3) * core * 2.4 + vec3(.5, .7, 1.2) * halo) * uPower, 1.);
}`,
    uniforms,
    /* glsl */ `
varying vec2 vUv;
varying float vTilt;
void main() {
  vUv = uv;
  vTilt = position.x > .07 ? -1. : 1.;
  vec4 view = modelViewMatrix * vec4(position, 1.);
  view.xy += uv * .17;
  gl_Position = projectionMatrix * view;
}`,
  ))
  look.name = 'Mata Samorg'
  look.frustumCulled = false
  group.add(look)
  return {
    group,
    set(power: number, time: number) {
      uniforms.uPower.value = power
      uniforms.uTime.value = time % 200
      group.traverse(part => { if (part !== group) part.visible = power > 0.02 })
    },
  }
}

const SPIRIT = /* glsl */ `
uniform vec3 uColor;
uniform vec4 uState; // strength, seconds, dissolved, unused
varying vec3 vAt;
varying float vRim;
void main() {
  float grain = sin(vAt.x * 9. + uState.y * 3.) * sin(vAt.y * 7. - uState.y * 5.) * sin(vAt.z * 8. + 1.) * .5 + .5;
  if (grain < uState.z) discard;
  float edge = smoothstep(uState.z + .22, uState.z, grain) * step(.01, uState.z);
  float scan = .75 + .25 * sin(vAt.y * 26. - uState.y * 9.);
  gl_FragColor = vec4(uColor * (pow(max(0., vRim), 2.4) * .62 * scan + .008 + edge * .5) * uState.x, 1.);
}`

/** The drowned: his own shape, frozen in the lunge and made of moonlight. */
function createDrowned(shape: THREE.BufferGeometry, count: number) {
  return Array.from({ length: count }, () => {
    const uniforms = { uColor: { value: new THREE.Color(0x8fb8ff) }, uState: { value: new THREE.Vector4(0, 0, 0, 0) } }
    const mesh = new THREE.Mesh(shape, lightMaterial(SPIRIT, uniforms, /* glsl */ `
varying vec3 vAt;
varying float vRim;
void main() {
  vAt = position;
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vRim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
  gl_Position = projectionMatrix * view;
}`))
    mesh.name = 'Yang Tenggelam'
    mesh.frustumCulled = false
    mesh.visible = false
    return { mesh, state: uniforms.uState.value }
  })
}

const UP = new THREE.Vector3(0, 1, 0)
const AHEAD = new THREE.Vector3(0, 0, 1)
const goal = new THREE.Vector3()
const aim = new THREE.Vector3()
const off = new THREE.Vector3()
const spot = new THREE.Vector3()
const pole = new THREE.Vector3()
const push = new THREE.Vector3()
const wrist = new THREE.Vector3()

/** Samorg, the first diver: once a man in a suit, now the king of everything that sank. */
export function createSamorg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Samorg'
  const king = new THREE.Group()
  root.add(king)
  const material = skinMaterial('hide', 0.45)
  material.wave.set(5, 4)

  const hips = new THREE.Group()
  hips.add(makeHips(material))
  const chest = new THREE.Group()
  chest.rotation.order = 'YXZ'
  chest.add(makeChest(material))
  const head = new THREE.Group()
  head.position.set(0, NECK + 0.27, 0.05)
  head.scale.setScalar(HEAD)
  head.rotation.order = 'YXZ'
  const whole = makeHelmet(material, false)
  const broken = makeHelmet(material, true)
  const flame = createFlame()
  head.add(whole, broken, flame.group)
  chest.add(head)
  king.add(hips, chest)

  // A ring of drowned anchors that circles behind the risen king.
  const halo = new THREE.Group()
  const ring = new Craft(true)
  const pale: Paint = (paint, _u, _v, at) => {
    paint.color.copy(AGED).lerp(MOON, 0.2 + 0.2 * Math.sin(at.x * 6 + at.y * 5))
    paint.glow = 0.5
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    anchor(ring, put(Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0, 0, 0, Math.PI - a), 0.4, pale, 0.7)
  }
  ring.add(new THREE.TorusGeometry(0.72, 0.014, 8, 120), finish(0xd9ad66, 0.8, 0.3, 0.8))
  halo.add(ring.mesh('Lingkar Jangkar', material))
  halo.position.set(0, NECK + 0.38, -0.5)
  chest.add(halo)

  const trident = new THREE.Group()
  const forge = new Craft(true)
  forgeTrident(forge)
  trident.add(forge.mesh('Trisula Samorg', material))
  king.add(trident)

  const thigh = makeThigh(material)
  const shin = makeShin(material)
  const boot = makeBoot(material)
  const limbs = [1, -1].map(side => {
    const upper = new THREE.Group()
    upper.add(makeUpperArm(side, material))
    const lower = new THREE.Group()
    lower.add(makeForearm(side, material))
    const pad = new THREE.Group()
    pad.add(makePauldron(side, material))
    king.add(pad)
    const leg = new THREE.Group()
    leg.add(side > 0 ? thigh : thigh.clone())
    const calf = new THREE.Group()
    calf.add(side > 0 ? shin : shin.clone())
    const foot = new THREE.Group()
    foot.add(side > 0 ? boot : boot.clone())
    king.add(upper, lower, leg, calf, foot)
    return { side, upper, lower, pad, leg, calf, foot, shoulder: new THREE.Vector3(), step: new THREE.Vector3(side * 0.3, ANKLE, 0) }
  })
  const cape = createCape(material)
  king.add(cape.cloth, cape.water)

  const read = createDriver()
  const grip = new THREE.Vector3(-0.72, 1.7, 0.4)
  const point = new THREE.Vector3(0, 1, 0.1)
  const left = new THREE.Vector3(0.7, 1.5, 0.3)
  let twist = 0
  let lean = 0
  let nod = 0
  let low = 0
  let stride = 0
  let spread = 0
  let water = 0
  let open = 0
  let blaze = 1
  let whirl = 0
  /** Where the trident was let go, in the space of the island. */
  const gone = new THREE.Vector3()
  let away = false

  /** The trident swung around him: 0 straight ahead, positive to his left. */
  const swing = (angle: number, height: number, tilt: number) => {
    goal.set(Math.sin(angle) * 0.72 - 0.12, height, Math.cos(angle) * 0.6 + 0.16)
    aim.set(Math.sin(angle * 1.12), tilt, Math.cos(angle * 1.12))
  }

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, striking, windup } = s
    const breath = Math.sin(time * 1.7)
    // Seconds before (below zero) or after the skill itself began.
    const at = boss && striking ? kingTime(boss) : (windup - 1) * (boss?.telegraphDuration ?? 0.7)
    let rate = 9
    let turn = clamp(s.yaw * 0.05, -0.25, 0.25)
    let tip = clamp(s.ahead * 0.03, -0.1, 0.24)
    let crouch = 0.03 + 0.012 * breath
    let kneel = 0
    let look = 0
    let both = 0
    let light = 1 + 0.35 * s.rage + 0.12 * Math.sin(time * 2.1)
    let spin = 0
    let stance = 0.3
    let hidden = false
    let gale = 0

    // At rest the trident stands beside him; on the move he carries it low.
    const ready = clamp(Math.abs(s.ahead) / 3, 0, 1)
    goal.set(-0.74, 1.62 + 0.02 * breath, mix(0.42, 0.3, ready))
    aim.set(mix(-0.05, 0.12, ready), mix(1, 0.32, ready), mix(0.1, 1, ready))
    off.set(0.74, 1.3 + 0.03 * breath, 0.22 - 0.15 * ready)

    /** One blow of the trident, `x` seconds after it lands. */
    const strike = (kind: BlowKind, x: number, tell: number) => {
      const back = smooth(-tell, -0.13, x)
      const hit = 1 - (1 - smooth(-0.1, 0.1, x)) ** 2
      rate = x > -0.13 && x < 0.16 ? 34 : 12
      light += 0.9 * back * (1 - smooth(0.05, 0.3, x))
      stance = 0.42
      if (kind === 'right') {
        swing(mix(-0.4 - 1.9 * back, 1.75, hit), mix(1.75, 1.42, hit), -0.12 * hit)
        turn = mix(-0.85 * back, 0.85, hit)
        tip = 0.22 * hit
      } else if (kind === 'left') {
        swing(mix(0.4 + 1.8 * back, -1.75, hit), mix(1.95, 1.4, hit), 0.1 - 0.2 * hit)
        turn = mix(0.9 * back, -0.75, hit)
        tip = 0.22 * hit
      } else if (kind === 'thrust') {
        const drive = smooth(-0.03, 0.06, x) * (1 - smooth(0.24, 0.45, x))
        goal.set(mix(-0.55, -0.36, drive), 1.52, mix(0.1 - 0.6 * back, 1.12, drive))
        aim.set(0.1 * (1 - drive), 0.0, 1)
        turn = mix(-0.8 * back, 0.55, drive)
        tip = mix(-0.08, 0.42, drive)
        both = 1 - drive
        crouch = 0.14
      } else if (kind === 'spin') {
        const round = smooth(-0.26, 0.16, x)
        spin = -TAU * round
        swing(mix(-1.5 * back, -1.1, round), 1.4, -0.05)
        turn = -0.5 * back + 0.4 * round
        tip = 0.16
        crouch = 0.16
        rate = 26
        gale = swell(x, -0.3, -0.1, 0.1, 0.3)
      } else {
        const down = smooth(-0.1, 0.02, x)
        goal.set(mix(-0.3, -0.12, down), mix(1.7 + 1.15 * back, 1.12, down), mix(0.5 - 0.35 * back, 1.05, down))
        aim.set(0.03, mix(1 - 0.35 * back, -0.32, down), mix(-0.75 * back, 1, down))
        tip = mix(-0.28 * back, 0.55, down)
        crouch = mix(-0.1 * back, 0.3, down)
        both = 1
        rate = x > -0.12 && x < 0.2 ? 40 : 10
      }
    }

    if (act === 'king_combo' || (act === 'attack' && !boss)) {
      const combo = COMBOS[boss?.pattern ?? 0] ?? COMBOS[0]
      const t = boss ? at : (time % 2.4) - 0.6
      let i = 0
      while (i < combo.length - 1 && t > combo[i].at + 0.2 && t > combo[i + 1].at - combo[i + 1].tell - 0.05) i++
      strike(combo[i].kind, t - combo[i].at, i === 0 ? boss?.telegraphDuration ?? 0.6 : combo[i].tell)
    } else if (act === 'trident_storm') {
      light += 0.8 * windup
      if (at < THROWN_AT) {
        goal.set(-0.7, 1.7 + 0.75 * windup, 0.1 - 0.5 * windup)
        aim.set(0.05, 0.05 * windup, 1)
        turn = -0.75 * windup
        tip = -0.2 * windup
        off.set(0.5, 1.9, 0.8 * windup)
        stance = 0.5
      } else {
        // The hand stays open towards the trident, calls the lightning and pulls it back.
        const call = swell(at, 0.5, 0.95, 1.8, 2.2)
        const pull = smooth(RECALL_AT - 0.1, CAUGHT_AT, at)
        goal.set(mix(-0.4, -0.85, pull), mix(1.6, 2.5, call), mix(1.05, 0.2, pull))
        aim.set(0, 0.1, 1)
        turn = mix(0.55 - 0.5 * call, -0.6, pull)
        tip = mix(0.32 * (1 - call), -0.1, pull)
        off.set(0.8, 1.35, -0.1)
        look = -0.25 * call
        light += 1.2 * call
        stance = 0.46
        rate = at < 0.2 || pull > 0 ? 26 : 9
      }
    } else if (act === 'lighthouse') {
      goal.set(-0.86, 1.72, 0.12)
      aim.set(-0.1, 1, 0)
      off.set(0.95, 1.55 + 0.2 * windup, -0.05)
      crouch = striking ? 0.04 : 0.2 * Math.sin(Math.PI * windup)
      look = striking ? -0.06 : 0.35 * (1 - windup)
      tip = -0.12 * windup
      light += 2.4 * windup * windup
    } else if (act === 'depth_charges') {
      const throwing = striking ? smooth(0, 0.14, at) : 0
      off.set(0.75, mix(1.1 - 0.35 * windup, 2.7, throwing), mix(0.1 - 0.55 * windup, 0.6, throwing))
      turn = mix(0.8 * windup, -0.45, throwing)
      crouch = mix(0.34 * windup, 0, throwing)
      tip = mix(0.3 * windup, -0.2, throwing)
      rate = striking ? 24 : 10
    } else if (act === 'anchor_chains') {
      const taut = boss ? chainsAt(boss) + 0.8 : 9
      const yank = striking ? smooth(taut - 0.12, taut, at) : 0
      const gather = striking ? smooth(taut - 0.75, taut - 0.15, at) : 0
      goal.set(mix(-0.34, -0.5, yank), mix(2.0 + 0.75 * windup, 1.1, yank) - 0.1 * gather, mix(0.45, 0.3, yank))
      aim.set(mix(-0.05, -0.9, yank), mix(1, 0.4, yank), mix(0.1, -0.5, yank))
      both = 1
      turn = mix(0.5 * gather, -0.9, yank)
      crouch = mix(0.02, 0.3, yank)
      look = -0.3 * windup * (1 - gather)
      light += windup + gather
      rate = yank > 0 ? 34 : 9
    } else if (act === 'closing_sea') {
      const seas = SEAS[(boss?.fury ?? 1) - 1]
      // Arms open before a wave and close with it; thrown back, it is the other way round.
      let wide = 0.6 * windup
      for (const [when, way] of seas) {
        const x = at - when
        if (x < -0.7 || x > 0.6) continue
        wide = way < 0 ? mix(1, 0, smooth(-0.1, 0.3, x)) : mix(0, 1, smooth(-0.08, 0.06, x))
        if (way > 0) crouch = 0.3 * swell(x, -0.5, -0.1, -0.05, 0.06)
      }
      goal.set(mix(-0.42, -1.05, wide), mix(1.55, 2.15, wide), mix(0.72, 0.1, wide))
      aim.set(-0.25 * wide, 1, 0.05)
      off.set(mix(0.4, 1.05, wide), mix(1.6, 2.1, wide), mix(0.75, 0.1, wide))
      look = -0.28 * wide
      light += 1.1
      rate = 15
    } else if (act === 'riposte') {
      const x = at - ANSWER_AT
      if (at < ANSWER_FROM) {
        const still = boss?.stance ? 1 : windup
        goal.set(-0.44, 1.62, 0.72)
        aim.set(1, 0.24, 0.12)
        off.set(0.42, 1.8, 0.78)
        crouch = 0.2 * still
        stance = 0.5
        turn = -0.2
        light = 0.35 + 0.9 * (0.5 + 0.5 * Math.sin(time * 14)) * still
        if (at > STANCE_FOR) crouch = 0.1
      } else if (at < 2.42) {
        strike('spin', x, 0.42)
      } else {
        strike('thrust', at - 2.8, 0.4)
      }
    } else if (act === 'drowned_shades') {
      const falls = boss ? lastFall(boss) : 9
      if (!striking) {
        kneel = windup
        goal.set(-0.4, mix(1.6, 1.35, windup), 0.7)
        aim.set(0, 1, 0)
        both = windup
        look = 0.4 * windup
        light += windup
      } else {
        hidden = boss?.veiled ?? false
        const down = smooth(falls + FALL * 0.4, falls + FALL, at)
        plunge(down, smooth(falls + FALL - 0.02, falls + FALL + 0.05, at))
      }
    } else if (act === 'sky_plunge') {
      if (!striking) {
        crouch = 0.42 * smooth(0, 0.8, windup)
        tip = 0.35 * windup
        goal.set(-0.5, 1.25, 0.5)
        aim.set(-0.2, 1, 0.2)
        light += windup
      } else {
        const round = at % PLUNGE_EVERY
        const x = Math.floor(at / PLUNGE_EVERY) >= (boss?.fury ?? 1) ? round + PLUNGE_EVERY : round
        if (x < 0.4 && at < PLUNGE_EVERY) {
          goal.set(-0.3, 2.5, 0.35)
          aim.set(0, 1, 0)
          crouch = -0.08
          both = 1
          rate = 24
        } else if (x < 0.12) {
          plunge(1, 1)
        } else {
          plunge(smooth(PLUNGE_LOCK - 0.2, PLUNGE_LOCK, x), smooth(PLUNGE_HIT - 0.02, PLUNGE_HIT + 0.04, x))
        }
      }
    } else if (act === 'no_surface') {
      const beat = striking ? (at % FLOOD_EVERY) / FLOOD_EVERY : 0
      const fall = striking && at > 0.3 ? swell(at % FLOOD_EVERY, FLOOD_EVERY - 0.12, FLOOD_EVERY, FLOOD_EVERY + 1, FLOOD_EVERY + 2) + (at > FLOOD_EVERY ? 1 - smooth(0, 0.35, at % FLOOD_EVERY) : 0) : 0
      const wide = clamp(windup * (0.4 + 0.6 * beat) - fall, 0, 1)
      goal.set(mix(-0.7, -1.1, wide), mix(1.25, 2.45, wide), mix(0.4, -0.05, wide))
      aim.set(-0.35 * wide, 1, 0.1)
      off.set(mix(0.7, 1.12, wide), mix(1.2, 2.45, wide), mix(0.4, -0.05, wide))
      look = -0.5 * wide + 0.3 * clamp(fall, 0, 1)
      tip = -0.2 * wide + 0.2 * clamp(fall, 0, 1)
      crouch = -0.05
      stance = 0.14
      light += 1.6 * windup
      gale = windup
      rate = 8
    } else if (act === 'storm_rain') {
      goal.set(-0.55, 1.7 + 0.85 * windup, 0.25)
      aim.set(-0.08, 1, 0.05)
      off.set(0.85, 1.7, 0.35)
      look = -0.4 * windup
      light += 1.3 * windup
    } else if (act === 'coral_lances' || act === 'slam' || act === 'dash' || act === 'barrage') {
      const down = striking ? smooth(0, 0.08, at) : 0
      goal.set(-0.14, mix(1.7 + 1.15 * windup, 1.55, down), 0.75)
      aim.set(0.02, mix(0.2 - windup, -1, down), 0.2)
      both = 1
      tip = mix(-0.2 * windup, 0.4, down)
      crouch = mix(0, 0.34, down)
      rate = striking ? 36 : 10
    } else if (act === 'intro' && s.roar > 0.05) {
      goal.set(-0.95, mix(1.6, 2.35, s.roar), 0.2)
      aim.set(-0.2, 1, 0.1)
      off.set(1, mix(1.3, 2.1, s.roar), 0.1)
      tip = -0.22 * s.roar
      look = -0.4 * s.roar
      light += 2 * s.roar
    }

    /** Both hands on the shaft, the points straight down. */
    function plunge(turned: number, landed: number) {
      goal.set(-0.1, mix(mix(2.45, 2.3, turned), 1.5, landed), mix(0.35, 0.62, landed))
      aim.set(0.02, mix(1, -1, turned), mix(0, 0.12, landed))
      both = 1
      tip = mix(0.18, 0.5, landed)
      crouch = mix(-0.05, 0.42, landed)
      kneel = 0.6 * landed
      light += 1.2 * (1 - landed)
      gale = 1 - landed
      rate = 26
    }

    // --- Falling, and standing again ---
    const rising = boss?.state === 'rise' ? s.since : 9
    const second = boss ? boss.risen : mode === 'enraged'
    if (s.stunned > 0.4) {
      kneel = 1
      goal.set(-0.5, 1.2, 0.72)
      aim.set(-0.12, 1, 0.1)
      off.set(0.5, 0.75, 0.55)
      tip = 0.4 + 0.03 * Math.sin(time * 5)
      look = 0.5
      light = 0.45
      rate = 8
    }
    if (boss?.state === 'rise') {
      const burst = smooth(CRACK, CRACK + 0.25, rising)
      const stand = smooth(2.3, 3.3, rising)
      const shiver = smooth(0.5, CRACK, rising) * (1 - burst) * Math.sin(time * 41) * 0.05
      kneel = 1 - stand
      goal.set(mix(-0.42, -1.05, burst), mix(1.05, mix(1.5, 2.35, stand), burst), mix(0.72, 0.1, burst))
      aim.set(mix(0, -0.25, burst), 1, mix(0.12, 0, burst))
      off.set(mix(0.3, 1.05, burst), mix(1.05, mix(1.35, 2.2, stand), burst), mix(0.72, 0.05, burst))
      tip = mix(0.6, -0.35, burst) + shiver + 0.3 * stand * smooth(3.3, 3.7, rising)
      look = mix(0.6, -0.7, burst) + 0.6 * smooth(3.3, 3.7, rising)
      turn = shiver
      light = mix(0.12 + 0.8 * smooth(0.6, CRACK, rising) * Math.abs(Math.sin(time * 17)), 2.6, burst)
      gale = burst
      rate = burst > 0 && burst < 1 ? 20 : 7
    }
    const splash = second ? smooth(CRACK, CRACK + 0.3, rising) : 0
    open = splash
    if (s.dead > 0.02) {
      kneel = Math.max(kneel, s.dead)
      goal.set(-0.45, 1.05, 0.7)
      off.set(0.4, 0.7, 0.5)
      tip = 0.62 * s.dead
      look = 0.6 * s.dead
      light *= 1 - s.dead
    }

    aim.normalize()
    if (dt === 0) rate = 1e6
    const step = dt === 0 ? 1 : dt
    grip.set(chase(grip.x, goal.x, rate, step), chase(grip.y, goal.y, rate, step), chase(grip.z, goal.z, rate, step))
    point.set(chase(point.x, aim.x, rate, step), chase(point.y, aim.y, rate, step), chase(point.z, aim.z, rate, step))
    if (point.lengthSq() < 0.05) point.copy(aim)
    left.set(chase(left.x, off.x, rate, step), chase(left.y, off.y, rate, step), chase(left.z, off.z, rate, step))
    twist = chase(twist, turn, Math.min(rate, 24), step)
    lean = chase(lean, tip, 12, step)
    nod = chase(nod, look, 9, step)
    low = chase(low, crouch + 0.62 * kneel, 11, step)
    spread = chase(spread, stance, 9, step)
    blaze = chase(blaze, light, 14, step)
    water = chase(water, splash, 4, step)
    whirl += dt * (0.5 + 0.6 * gale)

    king.visible = !hidden
    king.rotation.y = spin
    const flying = s.lift > 0.4 ? smooth(0.4, 2, s.lift) : 0
    const hip = HIP - low
    hips.position.set(0, hip, 0)
    hips.rotation.set(lean * 0.3, twist * 0.35, clamp(-s.aside * 0.02, -0.1, 0.1))
    chest.position.set(0, hip + WAIST, 0)
    chest.rotation.set(lean + 0.02 * breath, twist, clamp(-s.aside * 0.025, -0.14, 0.14))
    head.rotation.set(nod - lean * 0.55 + 0.02 * Math.sin(time * 1.3), -twist * 0.6 + 0.06 * Math.sin(time * 0.6), 0.03 * Math.sin(time * 0.9))
    chest.updateMatrix()

    whole.visible = open < 0.5
    broken.visible = !whole.visible
    flame.set(open * (0.85 + 0.25 * Math.sin(time * 9) * Math.sin(time * 5.3)) * (1 - s.dead), time)
    halo.scale.setScalar(Math.max(0.001, smooth(0, 1, second ? smooth(CRACK + 0.7, CRACK + 1.9, rising) : 0) * (1 + 0.02 * breath) * (1 - 0.99 * s.dead)))
    halo.visible = second && rising > CRACK + 0.7
    halo.rotation.z = whirl
    material.light.set(blaze, time)
    material.bend.set(clamp(-s.aside * 0.05, -0.3, 0.3), 0.25 * flying, clamp(-s.ahead * 0.05, -0.4, 0.4))
    material.ripple.x = 0.03 + 0.05 * gale

    // --- Legs: a heavy walk in lead shoes; in the air they trail ---
    const pace = Math.hypot(s.ahead, s.aside)
    const walk = clamp(pace / 2.6, 0, 1) * (1 - flying) * (1 - clamp(kneel, 0, 1))
    stride += dt * mix(3.2, 6.6, clamp(pace / 9, 0, 1))
    const [wx, wz] = pace > 0.1 ? [s.aside / pace, s.ahead / pace] : [0, 1]
    for (const { side, leg, calf, foot, step: place } of limbs) {
      const phase = stride + (side > 0 ? 0 : Math.PI)
      const run = Math.sin(phase) * 0.42 * walk
      const lift = Math.max(0, Math.cos(phase)) * 0.3 * walk
      const back = side > 0 ? 0.5 * kneel : -0.52 * kneel
      const ground = side > 0 ? 0 : 0.03 * kneel
      off.set(side * spread + wx * run, ANKLE + lift + ground, wz * run + back + (spread - 0.3) * -side * 0.9)
      if (flying > 0) off.lerp(pole.set(side * 0.22, hip - 1.12 + 0.12 * side, -0.3 - 0.12 * side), flying)
      place.set(chase(place.x, off.x, 18, step), chase(place.y, off.y, 18, step), chase(place.z, off.z, 18, step))
      spot.set(side * 0.2, 0, 0).applyEuler(hips.rotation).add(hips.position)
      reach(leg, calf, spot, place, THIGH, SHIN, pole.set(side * 0.25, 0.1, 1))
      face(leg)
      face(calf)
      foot.position.copy(place)
      foot.rotation.set(0.5 * lift / 0.3 * walk + (side < 0 ? 1.15 * smooth(0.3, 1, kneel) : 0) + 0.9 * flying, side * 0.3, 0)
      // The knee of a kneeling king rests on the ground.
      if (side < 0 && kneel > 0.3) foot.position.y += 0.06 * kneel
    }

    // --- Arms and trident ---
    aim.copy(point).normalize()
    const thrown = act === 'trident_storm' && striking && at >= THROWN_AT && at < CAUGHT_AT && boss
    for (const { side, upper, lower, pad, shoulder } of limbs) {
      shoulder.set(SHOULDER.x * side, SHOULDER.y, SHOULDER.z).applyMatrix4(chest.matrix)
      if (side < 0) {
        wrist.copy(grip)
      } else if (both > 0.01) {
        // The second hand lies further up the shaft, or below when the points look down.
        const up = aim.y < -0.3 ? -0.42 : 0.46
        wrist.copy(grip).addScaledVector(aim, up)
        wrist.lerpVectors(left, wrist, clamp(both, 0, 1))
      } else {
        wrist.copy(left)
      }
      // An arm has its length: the weapon gives way, not the elbow.
      pole.subVectors(wrist, shoulder)
      const far = pole.length()
      if (far > UPPER + FORE - 0.02) wrist.copy(shoulder).addScaledVector(pole, (UPPER + FORE - 0.02) / far)
      if (side < 0) grip.lerp(wrist, thrown ? 0 : 1)
      reach(upper, lower, shoulder, wrist, UPPER, FORE, pole.set(side * 0.9, -0.55, -0.6))
      face(upper)
      face(lower)
      // The plates give way to the arm, but lie on the shoulder.
      pad.position.copy(shoulder)
      pad.quaternion.copy(chest.quaternion).slerp(upper.quaternion, 0.38)
    }
    if (thrown) {
      if (!away) {
        away = true
        gone.copy(grip)
      }
      // From his hand to where it sticks, and home again.
      const dx = boss.targetX - boss.x
      const dz = boss.targetZ - boss.z
      const cos = Math.cos(boss.yaw)
      const sin = Math.sin(boss.yaw)
      spot.set(dx * cos - dz * sin, 0, dx * sin + dz * cos)
      const out = clamp((at - THROWN_AT) / (STUCK_AT - THROWN_AT), 0, 1)
      const home = clamp((at - RECALL_AT) / (CAUGHT_AT - RECALL_AT), 0, 1)
      const travel = smooth(0, 1, home) * home
      pole.set(spot.x, 0, spot.z).normalize()
      // Stuck in the ground up to its head, leaning back to him.
      aim.copy(pole).multiplyScalar(0.62).setY(-1).normalize()
      wrist.copy(spot).addScaledVector(aim, -POINT + 0.62)
      wrist.y -= s.lift
      trident.position.lerpVectors(gone, wrist, out)
      trident.position.y += Math.sin(Math.PI * out) * 0.7 * (1 - out)
      aim.lerpVectors(pole, aim, out ** 2)
      if (home > 0) {
        trident.position.lerp(grip, travel)
        trident.position.y += Math.sin(Math.PI * travel) * 0.6
        aim.lerp(pole.negate(), smooth(0, 0.35, home)).normalize()
      }
      const quiver = home === 0 && out === 1 ? Math.exp(-(at - STUCK_AT) * 5) * 0.09 * Math.sin(at * 70) : 0
      aim.x += quiver
      trident.quaternion.setFromUnitVectors(UP, aim.normalize())
    } else {
      away = false
      trident.position.copy(grip)
      trident.quaternion.setFromUnitVectors(UP, aim)
    }

    push.set(-s.aside * 2.2, 5 * flying + 3 * gale * open, -s.ahead * 2 - 3 * gale).addScaledVector(spot.set(0, 0, -1), Math.abs(s.yaw) * 0.6)
    push.x += clamp(s.yaw, -6, 6) * 1.6
    cape.update((u, out) => {
      const a = (u - 0.5) * 2
      out.set(a * 0.56, 0.95 - 0.06 * a * a, -0.36 + 0.2 * a * a).applyMatrix4(chest.matrix)
    }, push, 0.03 - Math.max(0, s.lift), dt, time, water * (1 - s.dead))

    // --- The drowned who run in his place ---
    for (let i = 0; i < drowned.length; i++) {
      const { mesh, state } = drowned[i]
      const mark = act === 'drowned_shades' && striking && boss ? boss.marks[i] : undefined
      const x = mark ? at - 0.02 - i * shadeEvery(boss!) : -1
      mesh.visible = x >= 0 && x < SHADE_TELL + SHADE_RUN + 0.35
      if (!mesh.visible || !mark || !boss) continue
      const run = clamp((x - SHADE_TELL) / SHADE_RUN, 0, 1) * SHADE_WAY - 0.4 * smooth(0.2, SHADE_TELL, x)
      const wx2 = mark.x + Math.sin(mark.yaw) * run - boss.x
      const wz2 = mark.z + Math.cos(mark.yaw) * run - boss.z
      const cos = Math.cos(boss.yaw)
      const sin = Math.sin(boss.yaw)
      mesh.position.set(wx2 * cos - wz2 * sin, -s.lift, wx2 * sin + wz2 * cos)
      mesh.rotation.y = mark.yaw - boss.yaw
      const leaving = smooth(SHADE_TELL + SHADE_RUN * 0.7, SHADE_TELL + SHADE_RUN + 0.35, x)
      state.set(0.55 * smooth(0, 0.2, x) + 1.1 * smooth(SHADE_TELL - 0.25, SHADE_TELL, x), time % 100, Math.max(1 - smooth(0, 0.34, x), leaving), 0)
    }
  }

  /** Limbs are modelled facing ahead; `reach` only cares where they point. */
  function face(limb: THREE.Object3D) {
    pole.copy(AHEAD).applyQuaternion(limb.quaternion)
    spot.set(0, -1, 0).applyQuaternion(limb.quaternion)
    wrist.copy(AHEAD).addScaledVector(spot, -spot.dot(AHEAD))
    if (wrist.lengthSq() < 0.02) return
    wrist.normalize()
    const angle = Math.atan2(pole.cross(wrist).dot(spot), pole.copy(AHEAD).applyQuaternion(limb.quaternion).dot(wrist))
    limb.rotateY(-angle)
  }

  // The drowned are cast from his own lunge.
  const drowned: ReturnType<typeof createDrowned> = []
  pose('still', 0)
  drowned.push(...createDrowned(castLunge(root, pose), 5))
  for (const { mesh } of drowned) root.add(mesh)
  cape.settle()

  return { root, lively: true, pose }
}

/** Joins everything that is visible in the middle of a thrust into one light shape. */
function castLunge(root: THREE.Group, pose: (mode: string, time: number) => void): THREE.BufferGeometry {
  for (let i = 0; i < 40; i++) pose('attack', 0.55 + i / 600)
  root.updateMatrixWorld(true)
  const positions: number[] = []
  const normals: number[] = []
  const index: number[] = []
  const p = new THREE.Vector3()
  const turn = new THREE.Matrix3()
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial) || !seen(part)) return
    const { position, normal } = part.geometry.attributes
    const first = positions.length / 3
    turn.getNormalMatrix(part.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld)
      positions.push(p.x, p.y, p.z)
      p.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()
      normals.push(p.x, p.y, p.z)
    }
    for (let i = 0; i < part.geometry.index!.count; i++) index.push(first + part.geometry.index!.getX(i))
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setIndex(index)
  return geometry
}

function seen(part: THREE.Object3D | null): boolean {
  for (; part; part = part.parent) if (!part.visible) return false
  return true
}

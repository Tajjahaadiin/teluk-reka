import * as THREE from 'three'
import type { BossState } from '../survival/types.ts'
import {
  Craft, IRON, LENS, PEARL, ROUND, STEEL, ease, finish, gem, hoop, lathe, line, put, sheet, sweep, v3, type Paint,
} from '../survival/gear/craft.ts'
import { FlexBody, barnacles, chain, chase, clamp, createDriver, fin, loft, mix, skinMaterial, smooth, swell, type DeepRig } from './deep.ts'

/** Height of the spine above the ground, and the ends of the body along it. */
const SPINE = 1.3
const NOSE = 1.62
const TAIL = -2.75

const TAU = Math.PI * 2

const SLATE = new THREE.Color(0x3a6070)
const BACK = new THREE.Color(0x1a3340)
const INK = new THREE.Color(0x0a1419)
const FLESH = new THREE.Color(0x9a3a40)
const MAW = new THREE.Color(0x2a080d)
const TRIM = new THREE.Color(0xd49a45)
const BELLY = new THREE.Color(0xdfe2d5)
const GILL = new THREE.Color(0x4fd6ff)
const RUST = new THREE.Color(0x7a4526)

/** Half width, and half height above and below the spine. */
function girth(t: number): [number, number, number] {
  const front = Math.sin(Math.PI * 0.5 * clamp((t + 0.06) / 0.36, 0, 1)) ** 0.72
  const back = 1 - smooth(0.3, 1, t) ** 0.86 * 0.9
  const deep = front * back
  // In front of the hinge the underside makes room for the mouth.
  return [0.6 * deep + 0.02, 0.64 * deep + 0.02, (0.56 * deep + 0.02) * mix(0.12, 1, smooth(0.1, 0.24, t))]
}

function skin(t: number, a: number, out: THREE.Vector3, grow = 1) {
  const [wide, high, low] = girth(t)
  const c = Math.cos(a)
  const s = Math.sin(a)
  out.x = Math.sign(c) * Math.abs(c) ** 0.92 * wide * grow
  // A keel along the back, a flat belly.
  out.y = (s > 0 ? high * (s + 0.05 * s ** 8) : low * s * (1 - 0.1 * s * s)) * grow
}

/** Place on the skin and the way out of it. */
function onSkin(t: number, a: number, at: THREE.Vector3, out: THREE.Vector3, grow = 1) {
  at.set(0, 0, mix(NOSE, TAIL, t))
  skin(t, a, at, grow)
  out.set(Math.cos(a), Math.sin(a), 0)
}

/** Dark back, pale belly, a torn border between them, and gills that glow. */
const hide: Paint = (paint, u, v, at) => {
  const a = u * TAU
  const height = Math.sin(a)
  const border = -0.24 + 0.09 * Math.sin(v * 31) + 0.05 * Math.sin(v * 73 + 1) + 0.16 * smooth(0.55, 1, v)
  const pale = ease(border + 0.07, border - 0.06, height)
  paint.color.copy(SLATE).lerp(BACK, ease(0.2, 0.9, height))
  // Tiger stripes that fade towards the belly.
  const stripe = ease(0.35, 0.8, Math.sin(v * 92 + 2.4 * Math.sin(height * 3.2 + v * 9)) + 0.25 * Math.sin(v * 211)) * ease(border, 0.35, height)
  paint.color.lerp(INK, stripe * 0.72)
  paint.color.lerp(BELLY, pale)
  const dirt = Math.sin(at.x * 17 + 2) * Math.sin(at.z * 13) * Math.sin(at.y * 15 + at.z * 5)
  paint.color.multiplyScalar(1 - 0.2 * ease(0.2, 0.7, dirt))
  paint.rough = mix(0.36, 0.5, pale)
  paint.grain.set(u * 6, v * 9)
  // Claw marks across one flank.
  for (let i = 0; i < 4; i++) {
    const scar = line(v - (0.47 + i * 0.028 + 0.05 * (height - 0.2)), 0.006) * ease(-0.1, 0.05, height) * ease(0.8, 0.62, height) * (Math.cos(a) > 0 ? 1 : 0)
    paint.color.lerp(FLESH, scar * 0.7)
    paint.rough += scar * 0.2
  }
  const flank = ease(0.62, 0.3, Math.abs(height + 0.02))
  for (let i = 0; i < 5; i++) {
    const place = v - (0.232 + i * 0.024 + 0.02 * height * height)
    const gill = line(place, 0.0085) * flank
    paint.color.lerp(INK, line(place, 0.013) * flank)
    paint.color.lerp(GILL, gill)
    paint.glow += gill * 1.9
  }
  // The throat behind the open mouth.
  const throat = ease(0.2, 0.15, v) * ease(0.1, -0.2, height)
  paint.color.lerp(MAW, throat)
}

/** A bent iron plate that lies on the skin between two places along the body and two angles around it. */
function plate(craft: Craft, t0: number, t1: number, a0: number, a1: number, grow: number) {
  craft.add(
    sheet((u, v, out) => {
      const point = 0.02 * (1 - Math.abs(u * 2 - 1))
      const t = mix(t0, t1 + point, v)
      out.set(0, 0, mix(NOSE, TAIL, t))
      skin(t, mix(a0, a1, u), out, grow + 0.035 * Math.sin(Math.PI * Math.min(1, v * 0.7 + 0.1)))
    }, 30, 10, (u, v) => 0.03 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.25, Math.min(v, 1 - v) * 8 + 0.25)),
    finish(0x6d7a88, 1, 0.36), null,
    (paint, u, v, at) => {
      const rim = Math.max(ease(0.075, 0.045, Math.min(u, 1 - u)), ease(0.84, 0.9, v))
      const rust = ease(0.15, 0.75, Math.sin(at.x * 23 + at.z * 9) * Math.sin(at.z * 31 + at.y * 17) + 0.35 * Math.sin(at.x * 71))
      paint.color.lerp(RUST, rust * 0.75 * (1 - rim))
      paint.metal -= rust * 0.5 * (1 - rim)
      paint.rough += rust * 0.3 * (1 - rim)
      paint.color.lerp(TRIM, rim)
      paint.rough -= rim * 0.08
    },
  )
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = 0; i < 9; i++) {
    onSkin(mix(t0, t1, 0.9) + 0.02 * (1 - Math.abs((i / 8) * 2 - 1)), mix(a0, a1, 0.04 + 0.92 * (i / 8)), at, out, grow + 0.055)
    craft.add(new THREE.SphereGeometry(0.02, 10, 7), finish(0xf0c070, 1, 0.24), put(at.x, at.y, at.z))
  }
}

function makeBody(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(loft(NOSE, TAIL, 170, 72, (t, a, out) => skin(t, a, out)), finish(0x2b4552, 0.05, 0.36), null, hide)

  // Plates of a sunken warship, riveted over the back; each one covers the next.
  for (const [from, to, wide, grow] of [[0.62, 0.715, 0.95, 1.05], [0.53, 0.635, 1.02, 1.06], [0.44, 0.545, 1.08, 1.07], [0.2, 0.27, 0.92, 1.08]] as const) {
    plate(craft, from, to, Math.PI / 2 - wide, Math.PI / 2 + wide, grow)
  }
  // Blades of lost swords stand up between them.
  for (const [t, size, lean] of [[0.735, 0.2, 0.5], [0.79, 0.17, 0.6], [0.84, 0.13, 0.7], [0.885, 0.1, 0.8]] as const) {
    const [, high] = girth(t)
    craft.add(
      sweep({ path: [v3(0, 0, 0), v3(0, size * 0.6, -size * 0.12 * lean), v3(0, size, -size * lean)], section: LENS, steps: 14, up: v3(0, 0, 1), width: k => size * 0.4 * (1 - k) ** 0.7 + 0.002, height: k => 0.022 * (1 - 0.8 * k), turn: () => Math.PI / 2 }),
      STEEL, put(0, high - 0.02, mix(NOSE, TAIL, t)),
      (paint, _u, v) => { paint.color.lerp(RUST, (1 - v) * 0.7); paint.rough += (1 - v) * 0.2 },
    )
  }

  // Fins that move with the spine: back, belly and the great tail.
  const web = (dark: number): Paint => (paint, u, v) => {
    const rays = 0.5 + 0.5 * Math.cos((u * 9 + v * 0.8) * TAU)
    paint.color.copy(SLATE).lerp(BACK, dark * (0.4 + 0.6 * v)).multiplyScalar(0.8 + 0.22 * rays)
    paint.color.lerp(INK, ease(0.72, 0.98, v) * 0.7)
    paint.rough = 0.44
    paint.flex = v * 0.4
    paint.grain.set(u * 4, v * 5)
  }
  const flesh = finish(0x2b4552, 0.05, 0.4)
  // The tall fin that stays above the sand; something once took a bite out of it.
  craft.add(
    fin([v3(0, 0.5, 0.42), v3(0, 0.52, -0.72)], [v3(0, 0.5, 0.42), v3(0, 0.98, 0.18), v3(0, 1.42, -0.22), v3(0, 1.66, -0.62), v3(0, 1.6, -0.8), v3(0, 1.36, -0.68), v3(0, 1.22, -0.52), v3(0, 1.06, -0.62), v3(0, 0.8, -0.6), v3(0, 0.52, -0.72)], 0.18, 0, 84, 26),
    flesh, null, web(0.8),
  )
  // A blade bolted to its front edge cuts the sand open.
  craft.add(
    sweep({ path: [v3(0, 0.62, 0.42), v3(0, 0.99, 0.21), v3(0, 1.42, -0.19), v3(0, 1.74, -0.66)], section: LENS, steps: 50, up: v3(1, 0, 0), width: t => 0.1 * Math.sin(Math.PI * clamp(t * 0.8 + 0.2, 0, 1)) ** 0.6 + 0.004, height: () => 0.034, turn: () => 0 }),
    finish(0x8d9aa8, 1, 0.26), null,
    (paint, u, v) => {
      const edge = Math.abs(Math.cos(u * TAU))
      paint.color.lerp(RUST, ease(0.7, 0.2, edge) * 0.55 * Math.abs(Math.sin(v * 23)))
    },
  )
  for (const [y, z] of [[0.86, 0.2], [1.12, 0.0], [1.36, -0.24]] as const) craft.add(new THREE.SphereGeometry(0.03, 12, 8), finish(0xf0c070, 1, 0.24), put(0, y, z, 0, 0, 0, 1.9, 1, 1))
  craft.add(fin([v3(0, 0.2, -1.62), v3(0, 0.18, -1.98)], [v3(0, 0.2, -1.62), v3(0, 0.42, -1.84), v3(0, 0.44, -2.02), v3(0, 0.18, -1.98)], 0.05), flesh, null, web(0.6))
  craft.add(fin([v3(0, -0.2, -1.5), v3(0, -0.18, -1.86)], [v3(0, -0.2, -1.5), v3(0, -0.44, -1.76), v3(0, -0.42, -1.96), v3(0, -0.18, -1.86)], 0.05), flesh, null, web(0.6))
  craft.add(
    fin([v3(0, 0.07, -2.42), v3(0, -0.07, -2.42)], [v3(0, 0.07, -2.42), v3(0, 0.5, -2.78), v3(0, 1.02, -3.3), v3(0, 1.12, -3.46), v3(0, 0.7, -3.16), v3(0, 0.2, -2.92), v3(0, -0.02, -2.9), v3(0, -0.3, -3.0), v3(0, -0.62, -3.2), v3(0, -0.5, -2.92), v3(0, -0.07, -2.42)], 0.13, 0, 96, 24),
    flesh, null, web(0.9),
  )
  for (const side of [1, -1]) {
    craft.add(fin([v3(side * 0.24, -0.34, -1.02), v3(side * 0.2, -0.3, -1.4)], [v3(side * 0.24, -0.34, -1.02), v3(side * 0.44, -0.54, -1.28), v3(side * 0.46, -0.56, -1.52), v3(side * 0.2, -0.3, -1.4)], 0.05), flesh, null, web(0.5))
  }

  // Harpoons of those who came before.
  for (const [x, z, lean, tilt, length] of [[0.34, -0.22, -0.5, 0.62, 0.95], [-0.36, -0.86, -0.72, -0.6, 0.72], [0.14, -1.5, -0.95, 0.26, 0.5]] as const) {
    const place = put(x, 0.24, z, lean, 0, -tilt)
    craft.add(lathe([[0.026, 0], [0.024, length * 0.5], [0.022, length], [0.012, length + 0.02], [0.016, length + 0.05], [0, length + 0.03]], 14), finish(0x6b4a2c, 0, 0.74), place, (paint, u, v) => paint.color.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(u * 19 + v * 4))))
    craft.add(lathe([[0.034, 0.2], [0.04, 0.22], [0.04, 0.32], [0.03, 0.34]], 18), finish(0x59636e, 1, 0.42), place)
    craft.add(hoop(0.03, 0.011, 0.011, 20), finish(0xb59a68, 0, 0.8), place.clone().multiply(put(0, 0.42, 0)))
  }
  // The anchor chain he tore loose is still wound around him; its end hangs free.
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  const wound = Array.from({ length: 40 }, (_, i) => {
    const k = i / 39
    onSkin(mix(0.355, 0.5, k) + 0.012 * Math.sin(k * 9), Math.PI * (0.75 - k * 3.6), at, out, 1.075)
    return at.clone().addScaledVector(out, 0.025)
  })
  const end = wound[wound.length - 1]
  wound.push(v3(end.x * 1.05, end.y - 0.2, end.z - 0.12), v3(end.x, end.y - 0.42, end.z - 0.3))
  chain(craft, new THREE.CatmullRomCurve3(wound, false, 'centripetal'), 0.074, 0.018, finish(0x5b6673, 1, 0.36), (paint, u, v) => {
    paint.color.lerp(RUST, 0.55 * ease(0, 0.8, Math.sin(u * 19 + v * 7)))
  })
  // Barnacles where he never scrubs himself clean.
  barnacles(craft, 34, 0.034, (a, b, place, away) => onSkin(0.3 + a * 0.44, (a * 7 % 1 > 0.5 ? 0.28 : Math.PI - 0.28) - 0.4 + b * 0.42, place, away, 0.995))
  return craft.mesh('Badan Hiorg', material)
}

/** The hammer with the skull behind it; eyes at both ends, the mouth below. */
function makeHead(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const path = [v3(-1.22, 0.0, -0.04), v3(-0.9, 0.05, 0.24), v3(-0.46, 0.08, 0.45), v3(0, 0.09, 0.52), v3(0.46, 0.08, 0.45), v3(0.9, 0.05, 0.24), v3(1.22, 0.0, -0.04)]
  const face: Paint = (paint, u, v, at, normal) => {
    const pale = ease(-0.1, -0.5, normal.y)
    paint.color.copy(SLATE).lerp(BACK, ease(0.2, 0.9, normal.y))
    const stripe = ease(0.4, 0.8, Math.sin(at.x * 21 + 1.2 * Math.sin(at.z * 9))) * ease(0, 0.6, normal.y)
    paint.color.lerp(INK, stripe * 0.6).lerp(BELLY, pale)
    // Sense pores along the front edge.
    const pores = ease(0.55, 0.85, Math.sin(at.x * 46) * Math.sin(at.y * 60 + 1)) * ease(0.3, 0.75, normal.z)
    paint.color.lerp(INK, pores * 0.85)
    paint.grain.set(u * 2, v * 6)
  }
  craft.add(
    sweep({
      path, section: ROUND, steps: 130, lids: true, up: v3(0, 1, 0),
      width: t => (0.24 + 0.22 * Math.sin(Math.PI * t) ** 2.2) * (0.42 + 0.58 * Math.min(1, Math.sin(Math.PI * clamp(t, 0.02, 0.98)) * 4) ** 0.5),
      height: t => 0.115 + 0.13 * Math.sin(Math.PI * t) ** 3 + 0.012 * Math.sin(t * 47),
    }),
    finish(0x2b4552, 0.05, 0.36), null, face,
  )
  // Skull: flat below, where the teeth sit, and wide enough to run into the neck.
  craft.add(
    loft(0.5, -0.62, 50, 56, (t, a, out) => {
      const wide = mix(0.27, 0.53, smooth(0, 0.8, t)) * Math.sin(Math.PI * 0.5 * Math.min(1, t * 5)) ** 0.5
      const c = Math.cos(a)
      const s = Math.sin(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.7 * wide
      out.y = s > 0 ? 0.08 + s * mix(0.18, 0.42, t) : 0.08 + Math.sign(s) * Math.abs(s) ** 0.55 * 0.25
    }),
    finish(0x2b4552, 0.05, 0.36), null,
    (paint, u, v, at, normal) => {
      face(paint, u * 2, v, at, normal)
      // Red gums inside the lip.
      const [x, z] = [at.x / 0.4, (at.z + 0.12) / 0.56]
      const gum = ease(-0.5, -0.8, normal.y) * ease(1.02, 0.94, Math.hypot(x, z))
      paint.color.lerp(FLESH, gum).lerp(MAW, gum * ease(0.8, 0.45, Math.hypot(x, z)))
      paint.rough = mix(paint.rough, 0.4, gum)
    },
  )
  // A split war mask over the brow; the crack in it glows.
  craft.add(
    sheet((u, v, out) => {
      const x = (u * 2 - 1) * mix(0.62, 0.3, v ** 0.8)
      const z = mix(0.5, -0.5, v) - 0.5 * x * x * (1 - v) - 0.1 * (1 - Math.abs(u * 2 - 1)) * v
      out.set(x, 0.345 - 0.36 * x * x + 0.13 * Math.sin(Math.PI * v * 0.9) - 0.13 * (1 - v) ** 3, z)
    }, 44, 30, (u, v) => 0.05 * Math.min(1, Math.min(u, 1 - u) * 16 + 0.2, Math.min(v, 1 - v) * 14 + 0.2)),
    finish(0x7a8794, 1, 0.32), null,
    (paint, u, v, at) => {
      const rim = Math.max(ease(0.07, 0.04, Math.min(u, 1 - u)), ease(0.09, 0.06, v), ease(0.93, 0.96, v))
      const rust = ease(0.2, 0.8, Math.sin(at.x * 19 + 2) * Math.sin(at.z * 23) + 0.3 * Math.sin(at.x * 61))
      paint.color.lerp(RUST, rust * 0.6 * (1 - rim)).lerp(TRIM, rim)
      paint.metal -= rust * 0.4 * (1 - rim)
      const crack = line(u - 0.5 - 0.05 * Math.sin(v * 13) - 0.025 * Math.sin(v * 37), 0.014 + 0.02 * v) * ease(0.1, 0.16, v)
      const side = line(u - 0.5 - (v - 0.5) * 0.5, 0.012) * ease(0.5, 0.54, v) * ease(0.86, 0.8, v)
      const glow = Math.max(crack, side)
      paint.color.lerp(GILL, glow)
      paint.glow = glow * 2.1
      paint.metal *= 1 - glow
    },
  )
  // Two horns of iron, the flukes of an old anchor.
  for (const side of [1, -1]) {
    craft.add(
      sweep({ path: [v3(side * 0.42, 0.24, 0.12), v3(side * 0.56, 0.42, -0.02), v3(side * 0.62, 0.62, -0.26), v3(side * 0.56, 0.74, -0.56)], section: LENS, steps: 30, width: t => 0.085 * (1 - t) ** 0.6 + 0.003, height: t => 0.05 * (1 - t) ** 0.5 + 0.003 }),
      finish(0x55606d, 1, 0.34), null,
      (paint, _u, v) => { paint.color.lerp(RUST, ease(0.7, 0.1, v) * 0.5).lerp(new THREE.Color(0xc9d6e2), ease(0.7, 1, v) * 0.7) },
    )
    const eye = put(side * 1.19, 0.01, -0.02, 0, 0, -side * Math.PI / 2)
    craft.add(lathe([[0.13, -0.09], [0.168, -0.04], [0.176, 0.02], [0.15, 0.06], [0.112, 0.055]], 44), finish(0xd49a45, 1, 0.28), eye, (paint, u) => {
      paint.color.multiplyScalar(0.8 + 0.25 * Math.abs(Math.sin(u * TAU * 5)))
    })
    for (let i = 0; i < 6; i++) craft.add(new THREE.SphereGeometry(0.018, 10, 7), STEEL, eye.clone().multiply(put(Math.cos(i * TAU / 6) * 0.163, 0.034, Math.sin(i * TAU / 6) * 0.163)))
    craft.add(new THREE.SphereGeometry(0.122, 40, 26), finish(0xffa63a, 0, 0.06, 1.7), new THREE.Matrix4().makeTranslation(side * 1.185, 0.01, -0.02), (paint, _u, _v, at) => {
      // A slit pupil, looking ahead.
      const z = at.z + 0.02
      const slit = line(z - 0.05, 0.034 * (1 - Math.min(1, Math.abs(at.y - 0.01) / 0.1) ** 2) + 0.0001)
      const ring = ease(0.05, 0.11, Math.hypot(z - 0.05, at.y - 0.01))
      paint.color.lerp(new THREE.Color(0xff4a10), ring * 0.8)
      paint.color.lerp(new THREE.Color(0x120804), slit)
      paint.glow *= 1 - slit
    })
  }
  teeth(craft, 1)
  return craft.mesh('Kepala Hiorg', material)
}

/** Three rows of hooked blades along the arch of a jaw; `down` 1 hangs, -1 stands. */
function teeth(craft: Craft, down: 1 | -1) {
  for (const [count, size, inset] of [[15, 1, 0], [14, 0.74, 0.055], [11, 0.5, 0.1]] as const) {
    for (let i = 0; i < count; i++) {
      const a = mix(-1.36, 1.36, i / (count - 1))
      const jag = Math.sin(i * 5.1 + size * 9)
      const long = (0.215 - 0.075 * Math.abs(a)) * size * (0.86 + 0.16 * jag)
      const x = Math.sin(a) * (0.37 - inset)
      const z = Math.cos(a) * (0.52 - inset) - 0.12
      craft.add(
        sweep({
          path: [v3(0, 0.03, 0), v3(0.004 * jag, -long * 0.5, 0.022), v3(0.012 * jag, -long, -0.03)], section: LENS, steps: 12, up: v3(0, 0, 1),
          width: t => 0.056 * size * (1 - t) ** 0.85 + 0.0008, height: t => 0.018 * size * (1 - 0.8 * t),
        }),
        PEARL, down > 0 ? put(x, -0.165, z, 0.1, a, 0) : put(x, 0.0, z + 0.32, Math.PI + 0.12, -a, 0),
        (paint, _u, v) => { paint.color.lerp(new THREE.Color(0x8a4a34), 1 - ease(0.02, 0.4, v)) },
      )
    }
  }
}

/** Its origin lies in the hinge. */
function makeJaw(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    loft(0.78, -0.16, 46, 56, (t, a, out) => {
      const reach = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 1.5)) ** 2))
      const wide = 0.425 * reach ** 0.9 + 0.05 * t
      const c = Math.cos(a)
      const s = Math.sin(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.7 * wide
      // The floor of the mouth sinks behind a raised lip.
      const bowl = 0.09 * smooth(1, 0.55, Math.abs(c) ** 0.7) * smooth(0, 0.16, t)
      out.y = s > 0 ? 0.03 * Math.min(1, s * 3) - bowl * Math.min(1, s * 2) : -(Math.abs(s) ** 0.8) * mix(0.1, 0.24, smooth(0, 0.9, t)) * reach ** 0.6
    }),
    finish(0xdfe2d5, 0.02, 0.46), null,
    (paint, u, v, at, normal) => {
      const inside = ease(0.35, 0.7, normal.y)
      paint.color.lerp(SLATE, 0.5 * ease(0.1, 0.5, Math.sin(at.z * 31) * Math.sin(at.x * 27)) * (1 - inside))
      paint.color.lerp(FLESH, inside).lerp(MAW, inside * smooth(0.3, 0.9, v))
      paint.rough = mix(0.46, 0.42, inside)
      paint.grain.set(u * 5, v * 3)
    },
  )
  // Tongue with a hook through it.
  craft.add(sweep({ path: [v3(0, -0.02, -0.1), v3(0, 0.0, 0.2), v3(0, 0.02, 0.46), v3(0, 0.0, 0.58)], steps: 26, width: t => 0.17 * (1 - t ** 3) + 0.01, height: t => 0.045 * (1 - t * 0.6), up: v3(0, 1, 0) }), finish(0x9c3b45, 0, 0.18), null, (paint, u) => paint.color.multiplyScalar(0.8 + 0.3 * Math.abs(Math.sin(u * TAU))))
  // An iron chin that took the place of the one he lost.
  craft.add(
    sheet((u, v, out) => {
      const a = mix(-1.15, 1.15, u)
      const low = v * 1.25
      const r = 1.05 - 0.28 * low ** 2
      out.set(Math.sin(a) * 0.43 * r, 0.0 - 0.15 * Math.sin(low * 1.2), 0.3 + Math.cos(a) * 0.5 * r)
    }, 50, 12, (u, v) => 0.04 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.2, Math.min(v, 1 - v) * 6 + 0.2)),
    finish(0x7a8794, 1, 0.32), null,
    (paint, u, v, at) => {
      const rim = Math.max(ease(0.05, 0.03, Math.min(u, 1 - u)), ease(0.16, 0.1, v), ease(0.86, 0.92, v))
      const rust = ease(0.2, 0.8, Math.sin(at.x * 29) * Math.sin(at.y * 41 + 1) + 0.4 * Math.sin(at.x * 63))
      paint.color.lerp(RUST, rust * 0.6 * (1 - rim)).lerp(TRIM, rim)
    },
  )
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.42
    craft.add(gem([[0, 0.11], [0.028, 0.02], [0.036, 0]], 8), finish(0x8d9aa8, 1, 0.3), put(Math.sin(a) * 0.46, -0.08, 0.3 + Math.cos(a) * 0.53, 1.75, 0, -a))
  }
  // Steel hinge and piston on both cheeks.
  for (const side of [1, -1]) {
    craft.add(lathe([[0, -0.05], [0.1, -0.05], [0.118, -0.025], [0.118, 0.025], [0.1, 0.05], [0, 0.05]], 36), STEEL, put(side * 0.5, 0.02, 0, 0, 0, Math.PI / 2))
    craft.add(gem([[0, 0.05], [0.05, 0.035], [0.058, 0]], 6), finish(0xd49a45, 1, 0.26), put(side * 0.55, 0.02, 0, 0, 0, -side * Math.PI / 2))
    craft.add(sweep({ path: [v3(side * 0.51, 0.0, 0.0), v3(side * 0.49, -0.04, 0.2), v3(side * 0.44, -0.06, 0.4)], width: () => 0.034, steps: 14 }), IRON)
  }
  teeth(craft, -1)
  return craft.mesh('Rahang Hiorg', material)
}

function makeWing(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    fin([v3(0, 0, 0.3), v3(0, -0.02, -0.34)], [v3(0, 0, 0.3), v3(side * 0.5, -0.05, 0.18), v3(side * 1.02, -0.12, -0.18), v3(side * 1.24, -0.16, -0.5), v3(side * 1.1, -0.14, -0.56), v3(side * 0.6, -0.06, -0.4), v3(side * 0.26, -0.02, -0.38), v3(0, -0.02, -0.34)], 0.13, 0, 70, 24),
    finish(0x2b4552, 0.05, 0.38), null,
    (paint, u, v, _at, normal) => {
      const under = ease(0.1, -0.4, normal.y)
      paint.color.copy(SLATE).lerp(BACK, 0.35 + 0.5 * v).multiplyScalar(0.88 + 0.16 * Math.cos(u * 60)).lerp(BELLY, under * (1 - 0.5 * v))
      paint.color.lerp(INK, ease(0.7, 0.98, v) * 0.6)
      paint.flex = v * 0.5
      paint.grain.set(u * 5, v * 6)
    },
  )
  craft.add(lathe([[0.13, -0.04], [0.16, 0], [0.13, 0.05], [0.06, 0.08], [0, 0.085]], 32), finish(0x59636e, 1, 0.36), put(side * 0.03, 0, 0, 0, 0, -side * Math.PI / 2))
  return craft.mesh(side > 0 ? 'Sirip Kiri' : 'Sirip Kanan', material)
}

/** Hiorg: an old hammerhead, half hunter, half shipwreck. */
export function createHiorg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Hiorg'
  const fish = new THREE.Group()
  fish.position.y = SPINE
  root.add(fish)

  const material = skinMaterial('hide', 0.8)
  material.ripple.set(0.05, 0, 0)
  const spine = new FlexBody(makeBody(material), NOSE, TAIL, 30)
  fish.add(spine.mesh)
  const neck = new THREE.Group()
  const head = new THREE.Group()
  head.position.set(0, 0.04, 1.24)
  head.add(makeHead(material))
  const jaw = new THREE.Group()
  jaw.position.set(0, -0.2, -0.44)
  jaw.add(makeJaw(material))
  head.add(jaw)
  neck.add(head)
  fish.add(neck)
  const wings = [1, -1].map(side => {
    const wing = new THREE.Group()
    const joint = new THREE.Group()
    joint.position.set(side * 0.5, -0.24, 0.36)
    joint.add(makeWing(side, material))
    wing.add(joint)
    fish.add(wing)
    return { wing, joint, side }
  })

  const read = createDriver()
  let beat = 0
  let speed = 1
  let gape = 0.1
  let nod = 0
  let steer = 0
  let twist = 0

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, since, windup, striking } = s
    const biting = act === 'jaw_snap' || act === 'dash' || act === 'attack'
    const hunting = act === 'sand_ambush'
    const rushing = striking && (act === 'dash' || hunting)

    // The faster it swims, the faster the tail beats; under the sand it never rests.
    const pace = clamp(Math.abs(s.ahead) / 5, 0, 2)
    speed = chase(speed, hunting ? 2.2 : rushing ? 2.4 : 0.55 + pace * 0.75 + s.rage * 0.2, 5, dt)
    beat += dt * speed * 6.4
    const sway = (0.036 + 0.026 * pace + (rushing ? 0.03 : 0)) * (1 - 0.7 * s.stunned)
    steer = chase(steer, clamp(s.yaw * 0.02, -0.075, 0.075), 6, dt)
    const coil = biting ? swell(since, 0, 0.35, striking ? 0 : 9, striking ? 0.18 : 10) : 0

    spine.curl(0.3, (t, out) => {
      const back = smooth(0.24, 1, t)
      out.y = Math.sin(beat - t * 5.4) * sway * (0.25 + 1.5 * back) - steer * (t > 0.3 ? 1 : 0.4) + coil * 0.055 * Math.sin(t * 7)
      out.x = -0.012 * back * (1 - s.stunned) + (hunting ? 0.01 * back : 0) + 0.03 * s.stunned * back
      // It arches out of the sand and folds back in.
      if (hunting && striking) out.x -= clamp(s.lift, -1, 2) * 0.012
    })
    spine.update()
    spine.carry(neck, 0.2)
    // The head was modelled on the straight body: shift it back by its own place there.
    head.position.set(0, 0.04, 1.24 - mix(NOSE, TAIL, 0.2))

    // Jaws: hang open before a bite, shut with it.
    let open = 0.1 + 0.04 * Math.sin(time * 1.7) + s.rage * 0.1 + s.roar * 0.85 + s.stunned * 0.4
    let lift = 0.02 * Math.sin(time * 1.3)
    if (act === 'jaw_snap') {
      const bites = [0.02, 0.5, 1.2]
      const next = striking ? bites.find(at => at > since) : undefined
      open = !striking ? smooth(0, 0.7, windup) * 0.95 : next === undefined ? 0.15 : smooth(next - 0.36, next - 0.1, since) * 0.95 * (1 - smooth(next - 0.05, next + 0.01, since))
      lift = open * 0.34
    } else if (act === 'dash' || act === 'attack') {
      open = 0.2 + 0.7 * (striking ? 1 - smooth(0.2, 0.32, since) : windup)
      lift = open * 0.2
    } else if (hunting && striking) {
      open = s.lift > -1.2 ? 1.05 : 0.15
      lift = s.lift > -1.2 ? 0.4 : 0
    } else if (act === 'slam' || act === 'barrage') {
      open = 0.15 + 0.75 * windup * (striking ? 1 - smooth(0.1, 0.3, since) : 1)
      lift = -0.1 + 0.4 * windup
    }
    gape = chase(gape, open, 26, dt)
    nod = chase(nod, lift + s.roar * 0.42 - s.stunned * 0.3, 14, dt)
    jaw.rotation.x = gape * 0.86
    head.rotation.set(-nod, Math.sin(beat + 0.4) * -sway * 1.5, act === 'jaw_snap' && striking ? Math.sin(since * 30) * 0.05 : 0)

    // The whole animal: rears before a slam, rolls into a turn, noses up out of the ground.
    let pitch = Math.sin(time * 1.1) * 0.03
    let height = Math.sin(time * 1.6) * 0.05
    if (act === 'slam') {
      pitch = striking ? 0.34 * (1 - smooth(0.12, 0.36, since)) : -0.62 * windup
      height += striking ? -0.3 : 0.75 * windup
    } else if (hunting) {
      if (!striking) pitch = 0.75 * smooth(0.2, 0.6, windup) * (1 - smooth(0.8, 1, windup))
      else pitch = s.lift > -1.4 ? (s.lift > 1.9 ? 0 : since % 1.62 < 1.24 ? -1.15 : 0.8) : 0
    } else if (act === 'dash') {
      pitch = striking ? 0.06 : -0.12 * windup
    }
    pitch += 0.24 * s.stunned - 0.36 * s.roar + 0.12 * s.dead
    fish.rotation.x = chase(fish.rotation.x, pitch, hunting ? 16 : 9, dt)
    fish.position.y = chase(fish.position.y, SPINE + height - 0.55 * s.stunned, 9, dt)
    fish.position.z = chase(fish.position.z, act === 'jaw_snap' || act === 'dash' ? (striking ? 0.35 : -0.5 * windup) : 0, 12, dt)
    twist = chase(twist, clamp(-s.yaw * 0.1 - s.aside * 0.05, -0.5, 0.5) + s.stunned * (0.5 + 0.08 * Math.sin(time * 9)), 7, dt)
    fish.rotation.z = twist

    for (const { wing, joint, side } of wings) {
      spine.carry(wing, 0.28)
      joint.position.set(side * 0.5, -0.24, 0.36 - mix(NOSE, TAIL, 0.28))
      const flap = Math.sin(beat * 0.5 + side * 0.5) * 0.12
      const spread = rushing ? -0.35 : act === 'slam' ? 0.4 * windup : 0
      joint.rotation.set(0.1 * Math.sin(time * 2), side * (rushing ? -0.5 : 0), side * (-0.2 + flap + spread + steer * side * 3) - twist * 0.4)
    }
    material.light.set(1 + s.rage * 0.7 + windup * 0.9 + s.roar, time)
    material.bend.set(-s.aside * 0.012, 0, -s.ahead * 0.008)
  }

  pose('still', 0)
  return { root, lively: true, pose }
}

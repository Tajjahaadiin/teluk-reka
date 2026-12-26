import * as THREE from 'three'
import {
  Craft, GOLD, LENS, PLATE, ROUND, STEEL, ease, finish, gem, hoop, lathe, line, put, sheet, sweep, v3, type Paint,
} from '../survival/gear/craft.ts'
import type { BossState } from '../survival/types.ts'
import { FlexBody, chase, clamp, createDriver, loft, mix, reach, skinMaterial, smooth, swell, webbed, type DeepRig } from './deep.ts'

const TAU = Math.PI * 2

const CORAL = new THREE.Color(0xc23a2c)
const WINE = new THREE.Color(0x3d0c17)
const IVORY = new THREE.Color(0xf0dcc0)
const EMBER = new THREE.Color(0xff8a4c)
const GILT = new THREE.Color(0xe2ab4c)

/** The body from the neck down over the chest into the curled tail; it looks towards +Z. */
const LINE = new THREE.CatmullRomCurve3([
  v3(0, 2.62, -0.06), v3(0, 2.32, 0.04), v3(0, 1.92, 0.16), v3(0, 1.5, 0.12), v3(0, 1.1, -0.08), v3(0, 0.72, -0.24), v3(0, 0.38, -0.16),
  v3(0, 0.2, 0.14), v3(0, 0.26, 0.5), v3(0, 0.54, 0.68), v3(0, 0.82, 0.56), v3(0, 0.86, 0.3), v3(0, 0.66, 0.2), v3(0, 0.5, 0.34), v3(0, 0.6, 0.46),
], false, 'centripetal')
const LONG = LINE.getLength()
const POINTS = 30
const REST = LINE.getSpacedPoints(POINTS)
const RINGS = 34

function girth(t: number): number {
  const chest = 0.16 + 0.21 * swell(t, 0, 0.17, 0.2, 0.5)
  return chest * (1 - 0.5 * smooth(0.25, 0.46, t)) * (1 - 0.17 * swell(t, 0.16, 0.265, 0.27, 0.36)) * (1 - smooth(0.42, 1, t) * 0.84) + 0.012
}

/** Bony rings with ridges along their corners. */
function skin(t: number, a: number, out: THREE.Vector3, grow = 1) {
  const k = (t * RINGS) % 1
  const ring = 1 + 0.12 * smooth(0, 0.7, k) * (1 - smooth(0.88, 1, k))
  const corner = 1 + 0.07 * Math.max(0, Math.cos(a * 7)) ** 3 * ring
  const r = girth(t) * ring * corner * grow
  out.x = Math.cos(a) * r * 0.96
  // Up is the back; the chest bulges forward.
  out.y = Math.sin(a) * r * (Math.sin(a) < 0 ? 1.14 : 0.94)
}

function onSkin(t: number, a: number, at: THREE.Vector3, out: THREE.Vector3, grow = 1) {
  const r = girth(t) * grow
  at.set(Math.cos(a) * r * 0.96, Math.sin(a) * r * (Math.sin(a) < 0 ? 1.14 : 0.94), -LONG * t)
  out.set(Math.cos(a), Math.sin(a), 0)
}

const shell: Paint = (paint, u, v) => {
  const k = (v * RINGS) % 1
  const edge = ease(0.55, 0.86, k)
  const front = ease(0.2, -0.7, Math.sin(u * TAU))
  paint.color.copy(WINE).lerp(CORAL, 0.3 + 0.7 * edge).lerp(IVORY, front * 0.75)
  paint.color.multiplyScalar(1 - 0.6 * ease(0.1, 0, k) - 0.6 * ease(0.95, 1, k))
  paint.rough = 0.34 + 0.12 * front
  paint.grain.set(u * 3, v * 9)
}

const fan: Paint = (paint, u, v) => {
  paint.color.copy(WINE).lerp(CORAL, ease(0.05, 0.6, v)).lerp(EMBER, ease(0.62, 1, v))
  paint.color.multiplyScalar(0.8 + 0.2 * Math.cos(u * TAU * 36))
  paint.glow = ease(0.72, 1, v) * 0.75
  paint.rough = 0.36
  paint.flex = v
}

/** A plate over the rings between two places along the body. */
function plate(craft: Craft, t0: number, t1: number, wide: number, grow: number, point: number) {
  craft.add(
    sheet((u, v, out) => {
      const x = Math.abs(u * 2 - 1)
      const t = mix(t0, t1 + point * (1 - x) ** 1.2, v)
      const a = -Math.PI / 2 + (u * 2 - 1) * wide
      const r = girth(t) * grow * (1 + 0.1 * (1 - x) ** 2)
      out.set(Math.cos(a) * r * 0.98, Math.sin(a) * r * 1.16, -LONG * t)
    }, 88, 32, (u, v) => 0.04 * Math.min(1, Math.min(u, 1 - u) * 16 + 0.2, Math.min(v, 1 - v) * 9 + 0.2)),
    finish(0x2a0b14, 0.35, 0.2), null,
    (paint, u, v) => {
      const x = Math.abs(u * 2 - 1)
      const rim = Math.max(ease(0.9, 0.94, x), ease(0.09, 0.05, v), ease(0.9, 0.94, v))
      const spine = line(x, 0.03) * ease(0.1, 0.16, v)
      const curl = line(Math.sin(x * 11 + v * 7) * 0.5 + Math.cos(v * 12 - x * 4) * 0.5, 0.17) * ease(0.85, 0.75, x) * ease(0.1, 0.2, v) * ease(0.88, 0.8, v)
      const gold = Math.max(rim, spine, curl * 0.9)
      paint.color.lerp(GILT, gold)
      paint.metal = mix(0.35, 1, gold)
      paint.rough = mix(0.2, 0.3, gold)
    },
  )
}

function makeBody(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(loft(0, -LONG, RINGS * 9, 56, (t, a, out) => skin(t, a, out)), finish(0xc23a2c, 0.1, 0.34), null, shell)
  // Thorns at the corners of the rings, longest at the shoulders.
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  for (let i = 3; i < RINGS - 3; i += 1) {
    const t = (i + 0.72) / RINGS
    for (const a of [0.45, Math.PI - 0.45, 1.35, Math.PI - 1.35]) {
      onSkin(t, a, at, out, 1.1)
      const size = girth(t) * (0.34 + 0.2 * (i % 2))
      craft.add(gem([[0, 1], [0.12, 0.42], [0.26, 0], [0, -0.2]], 10), finish(0xf0dcc0, 0.05, 0.3), new THREE.Matrix4().compose(at, turn.setFromUnitVectors(v3(0, 1, 0), out.setZ(-0.4).normalize()), v3(size, size, size)), (paint, _u, v) => paint.color.lerp(CORAL, 1 - v))
    }
  }
  plate(craft, 0.045, 0.15, 1.35, 1.2, 0.035)
  plate(craft, 0.155, 0.225, 1.2, 1.17, 0.03)
  plate(craft, 0.23, 0.29, 1.1, 1.19, 0.03)
  // Heart of the reef, set into the breastplate.
  const heart = put(0, -girth(0.1) * 1.55, -LONG * 0.1, Math.PI, 0, 0)
  craft.add(gem([[0, 0.09], [0.06, 0.07], [0.09, 0.02], [0.09, 0]], 8), finish(0xff6a3c, 0, 0.06, 1.8), heart)
  craft.add(hoop(0.105, 0.02, 0.024, 40), GOLD, heart)
  // Belt with a clasp, gorget below the helmet.
  for (const [t, grow] of [[0.315, 1.3], [0.022, 1.42]] as const) {
    craft.add(loft(-LONG * (t - 0.012), -LONG * (t + 0.014), 8, 56, (k, a, p) => {
      const r = girth(t) * grow * (1 + 0.05 * Math.sin(Math.PI * k))
      p.x = Math.cos(a) * r * 0.98
      p.y = Math.sin(a) * r * (Math.sin(a) < 0 ? 1.12 : 0.96)
    }), GOLD, null, (paint, u) => paint.color.multiplyScalar(0.72 + 0.32 * Math.abs(Math.sin(u * TAU * 12))))
  }
  // The great fin on his back is his cape.
  craft.add(
    webbed(Array.from({ length: 13 }, (_, i) => {
      const k = i / 12
      const t = mix(0.055, 0.5, k)
      const long = 0.34 + 0.78 * Math.sin(Math.PI * (0.18 + 0.74 * k)) ** 1.3
      return [v3(0, girth(t) * 0.8, -LONG * t), v3(0, girth(t) + long, -LONG * (t + 0.02 + 0.1 * k))] as const
    }), { cut: 0.2, thick: 0.045, rows: 22 }),
    finish(0xc23a2c, 0, 0.36), null, fan,
  )
  craft.add(webbed([0, 1, 2, 3].map(i => [v3(0, girth(0.6 + i * 0.03), -LONG * (0.6 + i * 0.03)), v3(0, girth(0.6) + 0.2 - i * 0.03, -LONG * (0.64 + i * 0.035))] as const), { cut: 0.2, thick: 0.025 }), finish(0xc23a2c, 0, 0.36), null, fan)
  // Loin guard: three tongues of shell on each hip.
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const a = side > 0 ? -0.9 + i * 0.62 : Math.PI + 0.9 - i * 0.62
      onSkin(0.325, a, at, out, 1.25)
      craft.add(
        sheet((u, v, p) => {
          const x = u * 2 - 1
          const wide = 0.12 * Math.sqrt(Math.max(0, 1 - (v * 0.96) ** 3))
          p.set(x * wide, -v * 0.44, 0.03 * (1 - x * x) + 0.1 * v * v)
        }, 14, 20, () => 0.022),
        finish(0xf0dcc0, 0.2, 0.28), new THREE.Matrix4().makeBasis(v3(-out.y, out.x, 0), v3(0, 0, 1), out.clone()).setPosition(at),
        (paint, u, v) => {
          const rim = Math.max(ease(0.78, 0.9, Math.abs(u * 2 - 1)), ease(0.9, 0.95, v))
          paint.color.copy(CORAL).lerp(IVORY, 0.5 + 0.5 * Math.cos(u * TAU * 3)).lerp(GILT, rim)
          paint.metal = rim
          paint.flex = v * 0.35
        },
      )
    }
  }
  return craft.mesh('Badan Kudorg', material)
}

/** Helmet and head in one: a long snout, a visor, a crown of living coral. */
function makeHead(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const radius = (t: number) => 0.085 + 0.045 * swell(t, -0.1, 0.03, 0.05, 0.14) + 0.2 * smooth(0.36, 0.62, t) - 0.1 * smooth(0.8, 1, t)
  craft.add(
    loft(1.02, -0.38, 80, 48, (t, a, out) => {
      const r = radius(t) * (t === 0 ? 0 : t < 0.02 ? 0.62 : 1) * (1 - 0.6 * smooth(0.94, 1, t))
      out.x = Math.cos(a) * r * 0.82
      out.y = Math.sin(a) * r * (Math.sin(a) > 0 ? 1.1 : 1) + 0.1 * smooth(0.4, 0.8, t) - 0.03 * swell(t, 0.05, 0.2, 0.25, 0.42)
    }),
    finish(0xc23a2c, 0.1, 0.34), null,
    (paint, u, v) => {
      const ring = 0.5 + 0.5 * Math.cos(v * 95)
      paint.color.copy(CORAL).lerp(WINE, ring * 0.45 * ease(0.55, 0.4, v)).lerp(IVORY, ease(-0.2, -0.9, Math.sin(u * TAU)) * 0.8)
      paint.color.lerp(new THREE.Color(0x14060a), ease(0.02, 0.006, v))
      paint.grain.set(u * 3, v * 4)
    },
  )
  // Visor of ivory shell with golden seams and a burning slit.
  craft.add(
    sheet((u, v, out) => {
      const a = Math.PI / 2 + (u * 2 - 1) * 2.05
      const t = mix(0.26, 0.93, v)
      const point = 0.09 * (1 - Math.abs(u * 2 - 1)) * (1 - v)
      const r = radius(Math.min(0.88, t)) + 0.035 + 0.02 * Math.sin(Math.PI * v)
      out.set(Math.cos(a) * r * 0.86, Math.sin(a) * r * 1.12 + 0.1 * smooth(0.4, 0.8, t) - 0.012, mix(1.02, -0.38, t - point))
    }, 104, 66, (u, v) => 0.03 * Math.min(1, Math.min(u, 1 - u) * 16 + 0.2, Math.min(v, 1 - v) * 12 + 0.2)),
    finish(0xf0dcc0, 0.25, 0.24), null,
    (paint, u, v) => {
      const x = u * 2 - 1
      const ax = Math.abs(x)
      const rim = Math.max(ease(0.93, 0.96, ax), ease(0.05, 0.03, v), ease(0.95, 0.97, v), line(ax, 0.02) * ease(0.86, 0.8, v))
      paint.color.lerp(GILT, rim)
      paint.metal = mix(0.25, 1, rim)
      // Narrow and slanted: low towards the snout, high towards the crown.
      const lid = ax - 0.47 + (v - 0.5) * 0.62
      const slit = line(lid, 0.055 * ease(0.68, 0.5, v) + 0.004) * ease(0.34, 0.4, v) * ease(0.7, 0.66, v)
      const groove = line(lid, 0.12) * ease(0.28, 0.36, v) * ease(0.78, 0.68, v)
      // A dark crest down the middle, blushing cheeks.
      const crest = ease(0.21, 0.19, ax)
      paint.color.lerp(CORAL, (1 - rim) * ease(0.7, 0.95, v) * 0.7 + (1 - rim) * ease(0.7, 0.92, ax) * 0.4).lerp(WINE, crest * (1 - rim) * 0.92)
      const seam = line(ax - 0.21, 0.02) * (1 - groove)
      paint.color.lerp(GILT, seam)
      paint.metal = Math.max(paint.metal, seam)
      paint.color.lerp(new THREE.Color(0x1a0508), groove).lerp(EMBER, slit)
      paint.glow = slit * 3.6
      for (const y of [0.68, 0.75, 0.82]) paint.color.lerp(new THREE.Color(0x2a0a10), line(v - y - 0.06, 0.012) * ease(0.5, 0.56, ax) * ease(0.86, 0.8, ax))
    },
  )
  // Cheek guards sweep back into spikes.
  for (const [y, z, long] of [[0.0, 0.1, 0.42], [0.13, -0.02, 0.5], [0.24, -0.14, 0.4]] as const) {
    craft.add(sweep({ path: [v3(0.2, y, z), v3(0.33, y + 0.05, z - long * 0.4), v3(0.35, y + 0.16, z - long)], section: LENS, steps: 20, width: t => 0.055 * (1 - t) ** 0.7 + 0.002, height: t => 0.03 * (1 - t) + 0.002 }), finish(0xf0dcc0, 0.1, 0.28), null, (paint, _u, v) => paint.color.lerp(CORAL, 1 - v).lerp(GILT, ease(0.2, 0.05, v)), true)
  }
  // Crown: a golden circlet out of which red coral grows.
  craft.add(hoop(0.2, 0.026, 0.05, 60, PLATE), GOLD, put(0, 0.37, -0.12, -0.18, 0, 0), (paint, u) => paint.color.multiplyScalar(0.75 + 0.3 * Math.abs(Math.sin(u * TAU * 9))))
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, size: number, depth: number, seed: number) => {
    const bend = v3(Math.sin(seed * 5.3), 0.35, Math.cos(seed * 3.7)).multiplyScalar(0.3)
    const middle = from.clone().addScaledVector(dir, size * 0.5)
    const end = from.clone().addScaledVector(dir.clone().add(bend).normalize(), size)
    const thick = 0.012 + size * 0.085
    craft.add(sweep({ path: [from, middle, end], steps: 10, width: t => thick * (1 - 0.45 * t) }), finish(0xe0402e, 0, 0.42), null, (paint, _u, v) => {
      paint.color.lerp(EMBER, (depth === 0 ? v : 0) * 0.9)
      paint.glow = depth === 0 ? v * 0.9 : 0
    })
    if (depth === 0) {
      craft.add(new THREE.SphereGeometry(thick * 0.75, 12, 8), finish(0xffa066, 0, 0.3, 1.2), put(end.x, end.y, end.z))
      return
    }
    for (const side of [1, -1]) branch(end, dir.clone().add(v3(side * (0.55 + 0.2 * Math.sin(seed)), 0.2, side * 0.4 * Math.cos(seed * 2))).normalize(), size * 0.72, depth - 1, seed * 1.7 + side)
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2
    branch(v3(Math.sin(a) * 0.19, 0.4, -0.12 + Math.cos(a) * 0.19), v3(Math.sin(a) * 0.34, 1, Math.cos(a) * 0.34 - 0.2).normalize(), 0.24 - 0.03 * Math.cos(a), 2, i + 1)
  }
  craft.add(webbed([0, 1, 2, 3, 4, 5].map(i => [v3(0, 0.36 - i * 0.075, -0.24 - i * 0.022), v3(0, 0.62 - i * 0.12, -0.56 - 0.12 * Math.sin(i * 0.7))] as const), { cut: 0.22, thick: 0.03 }), finish(0xc23a2c, 0, 0.36), null, fan)
  return craft.mesh('Kepala Kudorg', material)
}

const UPPER = 0.56
const FORE = 0.54

/** Scalloped shell on the shoulder and rings down to the elbow. */
function makeUpperArm(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe(Array.from({ length: 34 }, (_, i) => {
    const t = i / 33
    const k = (t * 6) % 1
    return [(0.115 - 0.03 * t) * (1 + 0.14 * smooth(0, 0.7, k) * (1 - smooth(0.85, 1, k))), -UPPER * t] as const
  }), 28), finish(0xc23a2c, 0.1, 0.34), null, (paint, u, v) => {
    paint.color.lerp(WINE, 0.6 * (1 - ((v * 6) % 1)))
    paint.grain.set(u * 2, v * 3)
  })
  craft.add(new THREE.SphereGeometry(0.105, 24, 16), GOLD, put(0, -UPPER, 0))
  for (let i = 0; i < 3; i++) {
    craft.add(scallop(0.5 - i * 0.07, 9), finish(0xf0dcc0, 0.2, 0.26), put(side * (0.0 + i * 0.03), 0.1 - i * 0.13, 0, 0.0, side * Math.PI / 2, 0).multiply(put(0, 0, 0, 0.95 - i * 0.22, 0, 0)), scallopPaint)
  }
  return craft.mesh('Lengan Atas', material)
}

function makeForearm(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe([[0.06, 0.02], [0.088, -0.04], [0.128, -0.14], [0.13, -0.24], [0.1, -0.36], [0.086, -0.42], [0.11, -0.45], [0.1, -0.48], [0.05, -0.49]], 32), finish(0xf0dcc0, 0.25, 0.26), null, (paint, u, v) => {
    const gold = Math.max(ease(0.76, 0.8, v), ease(0.2, 0.16, v), line(((u * 4) % 1) - 0.5, 0.09))
    paint.color.setHex(0x2a0b14).lerp(GILT, gold)
    paint.metal = mix(0.35, 1, gold)
  })
  for (let i = 0; i < 3; i++) craft.add(sweep({ path: [v3(0, -0.14 - i * 0.1, -0.11), v3(0, -0.1 - i * 0.1, -0.22), v3(0, 0.0 - i * 0.1, -0.3)], section: LENS, steps: 12, width: t => 0.035 * (1 - t) + 0.001, height: t => 0.02 * (1 - t) + 0.001 }), finish(0xf0dcc0, 0.1, 0.28), null, (paint, _u, v) => paint.color.lerp(CORAL, 1 - v))
  // Closed gauntlet.
  craft.add(new THREE.SphereGeometry(0.092, 22, 16), finish(0x8a2a24, 0.3, 0.34), put(0, -FORE, 0, 0, 0, 0, 1, 0.95, 1.1))
  for (let i = 0; i < 4; i++) craft.add(new THREE.CapsuleGeometry(0.028, 0.07, 6, 12), GOLD, put(0.055, -FORE - 0.055 + i * 0.038, 0.075, 0, 0.6, Math.PI / 2))
  return craft.mesh('Lengan Bawah', material)
}

/** A scallop: hinge at the origin, opening along +Y, bulging towards +Z. */
export function scallop(size: number, ribs: number): THREE.BufferGeometry {
  return sheet((u, v, out) => {
    const a = mix(-1.3, 1.3, u)
    const rib = Math.cos(u * ribs * TAU)
    const r = size * v * (1 - 0.12 * Math.abs(a / 1.3) ** 3) * (1 + 0.035 * rib * v)
    out.set(Math.sin(a) * r, Math.cos(a) * r, size * (0.34 * Math.sin(Math.PI * Math.min(1, v * 0.62 + 0.06)) + 0.028 * rib * v) - size * 0.1 * v ** 3)
  }, ribs * 10, 26, (_u, v) => size * 0.05 * (1 - 0.6 * v))
}

export const scallopPaint: Paint = (paint, u, v) => {
  const band = 0.5 + 0.5 * Math.sin(v * 26)
  paint.color.copy(IVORY).lerp(CORAL, 0.25 + 0.5 * band * ease(0.2, 0.9, v)).lerp(GILT, ease(0.92, 0.96, v))
  paint.metal = ease(0.92, 0.96, v)
  paint.rough = 0.22 + 0.1 * band
  paint.color.multiplyScalar(0.86 + 0.14 * Math.cos(u * 9 * TAU))
}

/** Grip in the origin, face towards +Z. */
function makeShield(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const place = put(0, -0.62, 0.05)
  craft.add(scallop(1.42, 13), finish(0xf0dcc0, 0.15, 0.24), place, (paint, u, v) => {
    const band = 0.5 + 0.5 * Math.sin(v * 21 + 0.4 * Math.cos(u * 13 * TAU))
    paint.color.copy(IVORY).lerp(CORAL, 0.75 * band * ease(0.15, 0.9, v)).lerp(WINE, 0.6 * band * ease(0.7, 1, v))
    paint.rough = 0.2 + 0.1 * band
    paint.color.multiplyScalar(0.84 + 0.16 * Math.cos(u * 13 * TAU))
  })
  // Golden rim and hinge, a pearl as boss.
  const rim = Array.from({ length: 66 }, (_, i) => {
    const u = i / 65
    const a = mix(-1.3, 1.3, u)
    const rib = Math.cos(u * 13 * TAU)
    const r = 1.42 * (1 - 0.12 * Math.abs(a / 1.3) ** 3) * (1 + 0.035 * rib)
    return v3(Math.sin(a) * r, Math.cos(a) * r, 1.42 * (0.34 * Math.sin(Math.PI * 0.68) + 0.028 * rib) - 0.142)
  })
  craft.add(sweep({ path: rim, steps: 260, width: () => 0.034, lids: true }), GOLD, place)
  craft.add(sweep({ path: [v3(-0.4, 0.12, 0.06), v3(-0.2, -0.02, 0.1), v3(0, -0.06, 0.12), v3(0.2, -0.02, 0.1), v3(0.4, 0.12, 0.06)], section: ROUND, steps: 30, width: t => 0.05 + 0.04 * Math.sin(Math.PI * t), lids: true }), GOLD, place)
  const boss = put(0, -0.12, 0.54, Math.PI / 2, 0, 0)
  craft.add(lathe([[0.25, -0.1], [0.24, -0.02], [0.2, 0.03], [0.15, 0.04]], 48), GOLD, boss, (paint, u) => paint.color.multiplyScalar(0.72 + 0.32 * Math.abs(Math.sin(u * TAU * 8))))
  craft.add(new THREE.SphereGeometry(0.155, 36, 24), finish(0xffe6d8, 0.1, 0.08, 0.45), put(0, -0.12, 0.56), (paint, _u, _v, at) => paint.color.lerp(new THREE.Color(0xffb0a8), 0.5 + 0.5 * Math.sin(at.x * 18 + at.y * 13)))
  for (let i = -2; i <= 2; i++) if (i) craft.add(gem([[0, 0.24], [0.03, 0.05], [0.05, 0], [0, -0.03]], 9), GOLD, put(Math.sin(i * 0.42) * 0.72, -0.62 + Math.cos(i * 0.42) * 0.78, 0.5, Math.PI / 2 - 0.25, 0, -i * 0.12))
  return craft.mesh('Perisai Kudorg', material)
}

const LANCE = 2.75

/** Twisted coral and gold; the grip lies in the origin, the point ahead on +Y. */
function makeLance(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(lathe([[0, -0.98], [0.05, -0.94], [0.075, -0.86], [0.04, -0.78], [0.05, -0.72], [0.036, -0.66], [0.036, 0.2]], 26), finish(0x5a1a1c, 0, 0.5), null, (paint, u, v) => {
    paint.color.lerp(GILT, ease(0.42, 0.38, v))
    paint.metal = ease(0.42, 0.38, v)
    paint.rough = mix(0.5, 0.3, paint.metal)
    paint.color.multiplyScalar(0.8 + 0.25 * Math.sin(u * TAU * 2 + v * 60))
  })
  // Hand guard: a shell turned forward.
  craft.add(lathe([[0.05, 0.16], [0.14, 0.17], [0.24, 0.24], [0.3, 0.36], [0.29, 0.37], [0.22, 0.27], [0.12, 0.22], [0.05, 0.22]], 60), GOLD, null, (paint, u, v) => {
    paint.color.multiplyScalar(0.72 + 0.32 * Math.abs(Math.sin(u * TAU * 8)))
    paint.color.lerp(IVORY, ease(0.25, 0.3, v) * ease(0.5, 0.45, v) * 0.8)
  })
  // Three strands of coral wind into one point.
  for (let k = 0; k < 3; k++) {
    const path = Array.from({ length: 60 }, (_, i) => {
      const t = i / 59
      const a = t * 13 + (k * TAU) / 3
      const r = 0.075 * (1 - t) ** 0.8
      return v3(Math.cos(a) * r, 0.24 + (LANCE - 0.24) * t, Math.sin(a) * r)
    })
    craft.add(sweep({ path, steps: 170, width: t => 0.066 * (1 - t) ** 0.72 + 0.002 }), finish(0xd8402c, 0.05, 0.28), null, (paint, u, v) => {
      paint.color.lerp(WINE, 0.5 * (1 - v) * (0.5 + 0.5 * Math.sin(u * TAU)))
      paint.color.lerp(IVORY, ease(0.7, 1, v))
      const seam = ease(0.6, 0.95, Math.cos(u * TAU + 2.4))
      paint.color.lerp(EMBER, seam * 0.8)
      paint.glow = seam * 0.9 + ease(0.85, 1, v) * 0.8
    })
  }
  craft.add(sweep({ path: [v3(0, LANCE - 0.42, 0), v3(0, LANCE + 0.22, 0)], section: LENS, steps: 20, width: t => 0.085 * Math.sin(Math.PI * (0.16 + 0.84 * t)) ** 0.9 + 0.001, height: t => 0.032 * (1 - t) + 0.001, up: v3(0, 0, 1) }), STEEL, null, (paint, _u, v) => { paint.glow = 0; paint.color.lerp(IVORY, v * 0.5) })
  craft.add(sweep({ path: [v3(0, LANCE - 0.42, 0), v3(0, LANCE + 0.22, 0)], section: LENS, steps: 20, width: t => 0.085 * Math.sin(Math.PI * (0.16 + 0.84 * t)) ** 0.9 + 0.001, height: t => 0.032 * (1 - t) + 0.001, up: v3(1, 0, 0) }), STEEL, null, (paint, _u, v) => paint.color.lerp(IVORY, v * 0.5))
  // Offshoots of living coral.
  for (let i = 0; i < 7; i++) {
    const y = 0.55 + i * 0.24
    const a = i * 2.3
    const long = 0.2 - i * 0.017
    craft.add(sweep({ path: [v3(0.04, 0, 0), v3(0.09, long * 0.5, 0.01), v3(0.1 + long * 0.35, long, 0.03)], steps: 12, width: t => 0.022 * (1 - 0.6 * t) }), finish(0xe0402e, 0, 0.42), new THREE.Matrix4().makeRotationY(a).setPosition(0, y, 0), (paint, _u, v) => { paint.color.lerp(EMBER, v * 0.8); paint.glow = v * 0.7 })
  }
  return craft.mesh('Tombak Kudorg', material)
}

const UP = new THREE.Vector3(0, 1, 0)
const goal = new THREE.Vector3()
const aim = new THREE.Vector3()
const hold = new THREE.Vector3()
const spot = new THREE.Vector3()
const pole = new THREE.Vector3()

/** Kudorg: a seahorse in armour, the last knight of a drowned court. */
export function createKudorg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Kudorg'
  const knight = new THREE.Group()
  root.add(knight)
  const material = skinMaterial('shell', 0.9)
  material.wave.set(9, 13)
  const body = new FlexBody(makeBody(material), 0, -LONG, 44)
  knight.add(body.mesh)
  const head = new THREE.Group()
  const skull = new THREE.Group()
  skull.position.set(0, 0.12, 0.06)
  skull.add(makeHead(material))
  head.add(skull)
  knight.add(head)
  const lance = new THREE.Group()
  lance.add(makeLance(material))
  knight.add(lance)
  const shield = new THREE.Group()
  shield.add(makeShield(material))
  shield.scale.setScalar(0.74)
  knight.add(shield)
  const fore = makeForearm(material)
  const arms = [1, -1].map(side => {
    const upper = new THREE.Group()
    upper.add(makeUpperArm(side, material))
    const lower = new THREE.Group()
    lower.add(side > 0 ? fore : fore.clone())
    knight.add(upper, lower)
    return { side, upper, lower, shoulder: new THREE.Vector3() }
  })
  const points = REST.map(p => p.clone())

  const read = createDriver()
  const grip = new THREE.Vector3(-0.62, 1.6, 0.35)
  const point = new THREE.Vector3(0.05, 0.95, 0.3)
  const guard = new THREE.Vector3(0.62, 1.55, 0.6)
  let guardTurn = 0.35
  let twist = 0
  let lean = 0
  let coil = 0

  /** Lance swung around the body: 0 straight ahead, positive to his left. */
  const sweepAt = (angle: number, height: number, tilt: number) => {
    goal.set(Math.sin(angle) * 0.78 - 0.1, height, Math.cos(angle) * 0.62 + 0.12)
    aim.set(Math.sin(angle * 1.12), tilt, Math.cos(angle * 1.12))
  }

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, since, windup, striking } = s
    let rate = 9
    let turn = clamp(s.yaw * 0.05, -0.25, 0.25)
    let tip = clamp(s.ahead * 0.035, -0.12, 0.3)
    let height = 0.12 + 0.07 * Math.sin(time * 1.9)
    let curl = 0
    let block = 0

    // At rest the lance stands beside him; on the move it is couched.
    const ready = clamp(s.ahead / 3, 0, 1)
    goal.set(-0.66, 1.62 + 0.03 * Math.sin(time * 1.9), 0.42)
    aim.set(0.1 * Math.sin(time * 0.8), mix(1, 0.35, ready), mix(0.32, 1, ready))
    if (act === 'lance_waltz') {
      rate = 30
      if (!striking) {
        sweepAt(-0.4 - 1.9 * smooth(0, 0.7, windup), 1.75, 0.12)
        turn = -0.75 * smooth(0, 0.7, windup)
        rate = 11
      } else if (since < 0.34) {
        const k = 1 - (1 - smooth(0, 0.16, since)) ** 2
        sweepAt(mix(-2.3, 1.7, k), 1.5, -0.12)
        turn = mix(-0.75, 0.75, k)
        tip = 0.2
      } else if (since < 0.98) {
        const k = 1 - (1 - smooth(0.58, 0.76, since)) ** 2
        sweepAt(mix(2.1, -1.8, k), mix(1.85, 1.4, k), -0.1)
        turn = mix(0.85, -0.7, k)
        tip = 0.2
        rate = since < 0.56 ? 14 : 34
      } else if (since < 1.95) {
        const k = smooth(1.42, 1.5, since) * (1 - smooth(1.74, 1.92, since))
        goal.set(-0.42, 1.55 - 0.1 * k, mix(-0.55, 1.35, k))
        aim.set(0.1 * (1 - k), 0.03, 1)
        turn = mix(-0.7, 0.35, k)
        tip = mix(-0.14, 0.42, k)
        rate = k > 0 ? 36 : 10
      } else {
        const k = smooth(1.95, 2.3, since)
        goal.set(-0.3, mix(2.7, 1.15, smooth(2.55, 2.7, since)), 0.85)
        aim.set(0.05, mix(0.4, -1, k), 0.35)
        tip = mix(-0.25, 0.4, k)
        curl = 0.7 * (1 - smooth(2.6, 2.72, since))
        rate = 18
      }
    } else if (act === 'coral_lances') {
      const down = striking ? smooth(0, 0.08, since) : 0
      goal.set(-0.12, mix(1.7 + 1.2 * smooth(0, 0.6, windup), 1.32, down), 0.95)
      aim.set(0.02, mix(0.5, -1, smooth(0, 0.5, windup)), 0.18)
      height += 0.35 * windup * (1 - down)
      tip = mix(-0.2 * windup, 0.34, down)
      rate = striking ? 40 : 10
    } else if (act === 'dash' || act === 'attack') {
      goal.set(-0.5, 1.5, striking ? 0.75 : 0.42 - 0.7 * windup)
      aim.set(0.12, 0.02, 1)
      tip = striking ? 0.55 : -0.2 * windup
      turn = striking ? 0.2 : -0.45 * windup
      block = 0.6
      rate = striking ? 30 : 10
    } else if (act === 'slam') {
      const k = striking ? smooth(0, 0.12, since) : 0
      goal.set(mix(-0.5, -0.2, k), mix(1.6 + 1.15 * windup, 1.25, k), mix(0.3 - 0.4 * windup, 1.0, k))
      aim.set(0.1, mix(1, -0.18, k), mix(-0.55 * windup, 1, k))
      height += striking ? 0 : 0.5 * windup
      tip = striking ? 0.42 : -0.26 * windup
      rate = striking ? 40 : 10
    } else if (act === 'barrage') {
      goal.set(-0.52, 1.7, 0.55 - (striking ? 0.12 * Math.abs(Math.sin(since * 16)) : 0.3 * windup))
      aim.set(0.12, 0.1, 1)
      block = 0.4
      turn = -0.25 * windup
    }
    if (boss?.armored) block = 1
    if (s.stunned > 0.4) {
      goal.set(-0.62, 1.15, 0.55)
      aim.set(-0.35, -0.55, 0.8)
      rate = 8
    }
    if (s.roar > 0.05) {
      goal.set(-0.62, mix(1.6, 2.5, s.roar), 0.3)
      aim.set(-0.12, 1, 0.12)
      tip = -0.24 * s.roar
    }
    aim.normalize()
    if (dt === 0) rate = 1e6
    const step = dt === 0 ? 1 : dt
    // The way of the grip is an arc around the body, never through it.
    grip.set(chase(grip.x, goal.x, rate, step), chase(grip.y, goal.y, rate, step), chase(grip.z, goal.z, rate, step))
    point.set(chase(point.x, aim.x, rate, step), chase(point.y, aim.y, rate, step), chase(point.z, aim.z, rate, step))
    if (point.lengthSq() < 0.05) point.copy(aim)

    twist = chase(twist, turn, rate, step)
    lean = chase(lean, tip + 0.3 * s.stunned + 0.35 * s.dead, 12, step)
    coil = chase(coil, curl + 0.25 * Math.max(0, windup) * (striking ? 0 : 1), 8, step)
    knight.position.y = chase(knight.position.y, height - 0.3 * s.stunned - 0.35 * s.dead, 9, step)
    knight.rotation.z = chase(knight.rotation.z, clamp(-s.aside * 0.045, -0.22, 0.22) + 0.14 * s.stunned * Math.sin(time * 8), 7, step)

    // Chest turns and leans from the hips up, the tail winds and unwinds below them.
    const lean0 = lean
    for (let i = 0; i <= POINTS; i++) {
      const t = i / POINTS
      const p = points[i].copy(REST[i])
      const above = 1 - smooth(0.02, 0.42, t)
      p.z += lean0 * 1.25 * above ** 1.3
      p.y -= Math.abs(lean0) * 0.32 * above
      p.x += -0.03 * Math.sin(time * 1.9 + 1) * above
      const below = smooth(0.42, 1, t)
      p.x += 0.09 * Math.sin(time * 1.6 - t * 7) * below - clamp(s.aside, -6, 6) * 0.03 * below
      p.z -= clamp(s.ahead, -6, 9) * 0.05 * below
      p.y += 0.04 * Math.sin(time * 1.6 - t * 5) * below + coil * 0.35 * below
      p.z += coil * -0.25 * below
    }
    body.lay(points, (t, out) => {
      const a = twist * (1 - smooth(0.12, 0.45, t))
      out.set(-Math.sin(a), 0, -Math.cos(a))
      // In the coil the back is on the outside.
      if (t > 0.5) out.set(0, -0.6 * smooth(0.5, 0.6, t), -1).applyAxisAngle(pole.set(1, 0, 0), -smooth(0.52, 0.95, t) * 5.6)
    })
    body.update()

    spot.copy(body.frames[0].at)
    head.position.copy(spot)
    head.rotation.y = twist * 0.3
    skull.rotation.set(
      0.34 + 0.05 * Math.sin(time * 1.9 + 0.6) - lean * 0.45 + (act === 'dash' && striking ? 0.25 : 0) + 0.4 * s.stunned - 0.5 * s.roar,
      0.1 * Math.sin(time * 0.7) - twist * 0.35, 0.05 * Math.sin(time * 1.1),
    )

    // Shield: at his side, in front when he charges or stands firm.
    hold.set(mix(0.88, 0.4, block), mix(1.4, 1.62, block) + 0.03 * Math.sin(time * 1.9 + 0.8), mix(0.34, 0.86, block)).applyAxisAngle(UP, twist * 0.8)
    hold.z += lean * 0.6
    if (s.stunned > 0.4) hold.set(0.85, 1.05, 0.3)
    guard.set(chase(guard.x, hold.x, 10, step), chase(guard.y, hold.y, 10, step), chase(guard.z, hold.z, 10, step))
    guardTurn = chase(guardTurn, mix(0.95, 0.05, block) + twist * 0.8 + 0.4 * s.stunned, 9, step)
    shield.position.copy(guard)
    shield.rotation.set(-0.08 + 0.25 * s.stunned, guardTurn, 0)

    lance.position.copy(grip)
    lance.quaternion.setFromUnitVectors(UP, aim.copy(point).normalize())
    for (const { side, upper, lower, shoulder } of arms) {
      const k = Math.round(0.085 * body.joints)
      const frame = body.frames[k]
      shoulder.copy(frame.at).addScaledVector(frame.right, side * 0.4).addScaledVector(frame.up, -0.02)
      if (side > 0) spot.copy(guard).addScaledVector(pole.set(Math.sin(guardTurn), 0, Math.cos(guardTurn)), 0.02)
      else spot.copy(grip)
      // An arm has its length: the weapon gives way, not the elbow.
      pole.subVectors(spot, shoulder)
      const far = pole.length()
      const longest = UPPER + FORE - 0.03
      if (far > longest) {
        spot.copy(shoulder).addScaledVector(pole, longest / far)
        if (side > 0) shield.position.copy(spot)
        else lance.position.copy(spot)
      }
      reach(upper, lower, shoulder, spot, UPPER, FORE, pole.set(side * 0.9, -0.7, -0.6))
    }

    material.ripple.set(0.05 + 0.03 * windup, 0, 0)
    material.bend.set(-s.aside * 0.02 - s.yaw * 0.03, 0, -clamp(s.ahead, -4, 10) * 0.022)
    material.light.set((1 + s.rage * 0.5 + windup * 1.0 + s.roar) * (1 - s.dead) * (1 - 0.5 * s.stunned), time)
  }

  pose('still', 0)
  return { root, lively: true, pose }
}

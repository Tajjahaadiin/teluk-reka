import * as THREE from 'three'
import type { WeaponSkinId } from '../types.ts'
import {
  Craft, GOLD, IRON, LENS, PEARL, craftMaterial, ease, finish, gem, hoop, lathe, line, put, sheet, sweep, v3, type CraftMaterial, type Finish, type Paint,
} from './craft.ts'
import { KEEN, litEdge, type Held } from './held.ts'
import { piece } from './piece.ts'

const TAU = Math.PI * 2
const UP = v3(0, 1, 0)

/** A pair: the right one in `root`, its mirror image for the other glove in `other`. */
function pair(name: string, color: number, build: (craft: Craft) => void, material: CraftMaterial = craftMaterial()): Held {
  const [right, left] = [1, -1].map(side => {
    const craft = new Craft()
    build(craft)
    const mesh = craft.mesh(name, material)
    if (side < 0) mirror(mesh.geometry)
    return piece(name, mesh)
  })
  return {
    root: right,
    other: left,
    color: new THREE.Color(color),
    update: (_dt, time, heat) => { material.light.set(heat, time) },
  }
}

/** Mirrors left to right and keeps the outside outside. */
function mirror(geometry: THREE.BufferGeometry) {
  geometry.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
}

/** Short grip with a knuckle bow and a ring. */
function grip(craft: Craft, trim: Finish, cord: Finish) {
  craft.add(sweep({ path: [v3(0, 0, -0.2), v3(0, 0, 0), v3(0, 0, 0.2)], width: t => 0.038 * (1 + 0.08 * Math.abs(Math.sin(t * 34))), steps: 60, up: UP }), cord, null, (skin, u, v) => skin.color.multiplyScalar(0.6 + 0.55 * Math.abs(Math.sin((v * 9 + u) * Math.PI))))
  craft.add(new THREE.TorusGeometry(0.066, 0.016, 12, 32), trim, put(0, 0, -0.27, Math.PI / 2, 0, 0))
  craft.add(sweep({ path: [v3(0, 0, -0.2), v3(-0.17, 0, -0.16), v3(-0.225, 0, 0.02), v3(-0.16, 0, 0.19), v3(0, 0, 0.22)], section: LENS, width: t => 0.03 * (0.5 + Math.sin(Math.PI * t) * 0.6), height: () => 0.018, up: UP, steps: 36 }), trim)
  craft.add(lathe([[0.03, -0.03], [0.07, -0.02], [0.082, 0.005], [0.07, 0.03], [0.045, 0.05]], 32), trim, put(0, 0, 0.21, Math.PI / 2, 0, 0))
}

/** The curve both blades follow. */
const CRESCENT = [v3(0, 0, 0.22), v3(-0.13, 0, 0.46), v3(-0.17, 0, 0.76), v3(-0.08, 0, 1.06), v3(0.14, 0, 1.3), v3(0.32, 0, 1.36)]

/** Sabit Kembar: two crescents of sea glass and silver. */
function tideBlades(): Held {
  const silver = finish(0xc3d3da, 1, 0.22)
  const material = craftMaterial()
  material.ripple.set(0.04, 0.03, 0)
  const edge = litEdge(0x8df0e4, 1.6)
  return pair('Sabit Kembar', 0x8df0e4, craft => {
    grip(craft, silver, finish(0x17484c, 0, 0.66))
    craft.add(
      sweep({ path: CRESCENT, section: KEEN, steps: 100, up: UP, width: t => 0.088 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8 + 0.0015, height: t => 0.026 * (1 - 0.7 * t) + 0.0015 }),
      finish(0x9fc4cc, 1, 0.18), null,
      (skin, u, v, at, normal) => {
        const wave = 0.5 + 0.5 * Math.sin(v * 60 + 4 * Math.sin(u * TAU * 2))
        skin.color.multiplyScalar(0.72 + 0.4 * wave)
        edge(skin, u, v, at, normal)
      },
    )
    // A crest breaks off the back of the blade.
    for (const [at, size] of [[0.3, 0.17], [0.47, 0.14], [0.64, 0.1]] as const) {
      const p = new THREE.CatmullRomCurve3(CRESCENT, false, 'centripetal').getPointAt(at)
      craft.add(sweep({ path: [v3(p.x - 0.02, 0, p.z - 0.05), v3(p.x - size * 0.8, 0, p.z + size * 0.1), v3(p.x - size * 0.95, 0, p.z + size * 0.95)], section: KEEN, steps: 22, up: UP, width: t => size * 0.3 * (1 - t) ** 0.7 + 0.001, height: t => 0.016 * (1 - t) + 0.001 }), silver, null, litEdge(0x8df0e4, 1.2, 0.2))
    }
    craft.add(gem([[0, -0.05], [0.034, -0.01], [0.04, 0.02], [0, 0.07]], 7), finish(0x8df0e4, 0, 0.06, 1.8), put(0, 0, 0.26, Math.PI / 2, 0, 0))
    // Ribbon in the ring.
    craft.add(sheet((u, v, out) => out.set((u - 0.5) * 0.05 * (1 + v), -0.05 - 0.36 * v, -0.3 - 0.12 * v + 0.03 * Math.sin(v * 9)), 4, 24, () => 0.006), finish(0x2fb8ac, 0, 0.6), null, (skin, _u, v) => { skin.flex = v; skin.color.multiplyScalar(0.7 + 0.4 * v) })
  }, material)
}

/** Sabit Gigi Hiu: two halves of a jaw, still hungry. */
function sharkBlades(): Held {
  const cyan = new THREE.Color(0x4fd6ff)
  return pair('Sabit Gigi Hiu', 0x4fc3e8, craft => {
    grip(craft, IRON, finish(0x2b4552, 0, 0.7))
    const curve = new THREE.CatmullRomCurve3(CRESCENT, false, 'centripetal')
    // Jaw bone with an iron back.
    craft.add(sweep({ path: curve, steps: 90, up: UP, width: t => 0.056 * (1 - 0.6 * t), height: t => 0.042 * (1 - 0.6 * t), lids: true }), finish(0xe6d9bd, 0.02, 0.42), null, (skin, u, v) => {
      const back = ease(0.2, 0.8, -Math.cos(u * TAU))
      skin.color.multiplyScalar(0.8 + 0.2 * Math.sin(v * 40 + u * 11)).lerp(new THREE.Color(0x55606d), back)
      skin.metal = back
      const seam = line(back - 0.5, 0.35)
      skin.color.lerp(cyan, seam)
      skin.glow = seam * 1.3
    })
    const tangent = new THREE.Vector3()
    for (const [count, size, lift] of [[13, 1, 0], [11, 0.66, 0.022]] as const) {
      for (let i = 0; i < count; i++) {
        const t = 0.1 + (0.88 * i) / (count - 1)
        const p = curve.getPointAt(t)
        curve.getTangentAt(t, tangent)
        // Teeth stand on the outside of the bow... and point a little backwards.
        const out = v3(tangent.z, 0, -tangent.x)
        const long = 0.15 * size * (1 - 0.42 * t)
        const foot = p.clone().addScaledVector(out, 0.03 * (1 - 0.5 * t))
        craft.add(
          sweep({ path: [foot, foot.clone().addScaledVector(out, long * 0.6).addScaledVector(tangent, 0.006), foot.clone().addScaledVector(out, long).addScaledVector(tangent, -0.045)], section: LENS, steps: 10, up: UP, width: k => 0.044 * size * (1 - k) ** 0.8 + 0.001, height: k => 0.015 * (1 - 0.7 * k) }),
          PEARL, put(0, lift, 0), (skin, _u, v) => { skin.color.lerp(new THREE.Color(0x8a5a3c), 1 - ease(0, 0.4, v)).lerp(cyan, ease(0.7, 1, v) * 0.5); skin.glow = ease(0.75, 1, v) * 0.5 },
        )
      }
    }
    for (const t of [0.22, 0.42, 0.62, 0.82]) {
      const p = curve.getPointAt(t)
      curve.getTangentAt(t, tangent)
      craft.add(new THREE.SphereGeometry(0.016, 10, 7), finish(0xf0c070, 1, 0.24), put(p.x - tangent.z * 0.03, 0.036 * (1 - 0.5 * t), p.z + tangent.x * 0.03))
    }
  })
}

/** Sabit Karang Merah: living coral that was taught to cut. */
function coralBlades(): Held {
  const ember = new THREE.Color(0xff8a4c)
  const wine = new THREE.Color(0x5a141c)
  return pair('Sabit Karang Merah', 0xff7a5c, craft => {
    grip(craft, GOLD, finish(0x3d0c17, 0, 0.6))
    const curve = new THREE.CatmullRomCurve3(CRESCENT, false, 'centripetal')
    craft.add(sweep({ path: curve, section: KEEN, steps: 90, up: UP, width: t => 0.066 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75)) ** 0.8 + 0.0015, height: t => 0.022 * (1 - 0.7 * t) + 0.0015 }), finish(0xf0dcc0, 0.15, 0.22), null, litEdge(0xff7a5c, 1.7))
    // Three stems wind around the ivory.
    for (let k = 0; k < 2; k++) {
      const path = Array.from({ length: 40 }, (_, i) => {
        const t = 0.02 + 0.8 * (i / 39)
        const p = curve.getPointAt(t)
        const a = t * 17 + k * Math.PI
        const r = 0.062 * (1 - 0.6 * t)
        return v3(p.x + Math.cos(a) * r, Math.sin(a) * r * 0.75, p.z)
      })
      craft.add(sweep({ path, steps: 130, width: t => 0.021 * (1 - 0.65 * t) }), finish(0xd8402c, 0, 0.36), null, (skin, u, v) => {
        skin.color.lerp(wine, 0.5 * (1 - v)).lerp(ember, ease(0.6, 1, v) * 0.8)
        skin.glow = ease(0.55, 1, v) * 0.8
        void u
      })
    }
    // Twigs on the back.
    const twig: Paint = (skin, _u, v) => { skin.color.lerp(ember, v); skin.glow = v * 1.0 }
    for (const [t, long] of [[0.2, 0.2], [0.34, 0.24], [0.48, 0.2], [0.62, 0.15], [0.76, 0.1]] as const) {
      const p = curve.getPointAt(t)
      const end = v3(p.x - long * 0.75, 0.03 * Math.sin(t * 20), p.z + long * 0.62)
      craft.add(sweep({ path: [v3(p.x, 0, p.z), v3(p.x - long * 0.5, 0, p.z + long * 0.12), end], width: k => 0.019 * (1 - 0.5 * k), steps: 14 }), finish(0xe0402e, 0, 0.4), null, twig)
      craft.add(sweep({ path: [v3(p.x - long * 0.5, 0, p.z + long * 0.12), v3(p.x - long * 0.85, 0.02, p.z + long * 0.05), v3(p.x - long * 1.05, 0.02, p.z + long * 0.3)], width: k => 0.013 * (1 - 0.5 * k), steps: 12 }), finish(0xe0402e, 0, 0.4), null, twig)
      for (const q of [end, v3(p.x - long * 1.05, 0.02, p.z + long * 0.3)]) craft.add(new THREE.SphereGeometry(0.013, 10, 7), finish(0xffb07a, 0, 0.3, 1.5), put(q.x, q.y, q.z))
    }
    craft.add(new THREE.SphereGeometry(0.045, 22, 16), finish(0xffe6d8, 0.1, 0.08, 0.6), put(0, 0, 0.27))
    craft.add(hoop(0.052, 0.012, 0.016, 32), GOLD, put(0, 0, 0.25, Math.PI / 2, 0, 0))
  })
}

export function makeBlades(skin: WeaponSkinId | undefined): Held {
  switch (skin) {
    case 'skin_hiorg_blades': return sharkBlades()
    case 'skin_kudorg_blades': return coralBlades()
    default: return tideBlades()
  }
}

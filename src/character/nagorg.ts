import * as THREE from 'three'
import {
  Craft, GOLD, LENS, PEARL, PLATE, craftMaterial, ease, finish, gem, hoop, lathe, line, lump, put, sheet, sweep, v3, type Paint,
} from '../survival/gear/craft.ts'
import type { BossState } from '../survival/types.ts'
import { FlexBody, Strand, chase, clamp, createDriver, loft, mix, skinMaterial, smooth, swell, webbed, type DeepRig } from './deep.ts'

const TAU = Math.PI * 2
const LONG = 14.5
const JOINTS = 64

const ABYSS = new THREE.Color(0x06202c)
const TEAL = new THREE.Color(0x0f6a6c)
const JADE = new THREE.Color(0x2fb39a)
const SAND = new THREE.Color(0xe7cf96)
const LIGHT = new THREE.Color(0x46ffd8)
const GILT = new THREE.Color(0xe6b04c)
const FLESH = new THREE.Color(0x8e2f45)
const MAW = new THREE.Color(0x1a0612)

function girth(t: number): number {
  return mix(0.33, 0.6, smooth(0.02, 0.36, t)) * (1 - smooth(0.42, 1, t) * 0.93)
}

function skin(t: number, a: number, out: THREE.Vector3, grow = 1) {
  const r = girth(t) * grow
  const s = Math.sin(a)
  const c = Math.cos(a)
  // Broad scutes overlap along the belly.
  const k = (t * 96) % 1
  const scute = ease(-0.45, -0.75, s) * (0.07 * smooth(0, 0.8, k) * (1 - smooth(0.9, 1, k)) - 0.02)
  out.x = c * r * (0.94 + scute)
  out.y = s * r * (s > 0 ? 1.06 : 0.95) * (1 + scute)
}

const scales: Paint = (paint, u, v, at) => {
  const a = u * TAU
  const s = Math.sin(a)
  const belly = ease(-0.42, -0.6, s)
  const band = 0.5 + 0.5 * Math.sin(v * 74 + Math.sin(s * 3) * 1.4)
  paint.color.copy(TEAL).lerp(JADE, ease(0.5, 0.95, band) * 0.55 * (1 - Math.abs(s))).lerp(ABYSS, ease(0.15, 0.9, s))
  paint.color.lerp(SAND, belly)
  const k = (v * 96) % 1
  paint.color.multiplyScalar(1 - 0.5 * belly * Math.max(ease(0.12, 0, k), ease(0.92, 1, k)))
  paint.rough = mix(0.26, 0.36, belly)
  paint.metal = 0.3 * (1 - belly)
  if (belly < 0.5) paint.grain.set(u * 6, v * 21)
  // A line of cold light on each flank, broken into signs.
  const flank = line(s - 0.02 + 0.05 * Math.sin(v * 150), 0.05) * ease(0.1, 0.35, Math.abs(Math.sin(v * 190)))
  const eyes = ease(0.085, 0.05, Math.hypot((((v * 34) % 1) - 0.5) * 0.43, (s - 0.32) * 0.5)) * ease(0.95, 0.6, v)
  const glow = Math.max(flank, eyes) * ease(0.02, 0.06, v)
  paint.color.lerp(LIGHT, glow)
  paint.glow = glow * 1.7
  paint.metal *= 1 - glow
  void at
}

const fan: Paint = (paint, u, v) => {
  paint.color.copy(ABYSS).lerp(TEAL, ease(0, 0.4, v)).lerp(JADE, ease(0.4, 0.8, v)).lerp(LIGHT, ease(0.8, 1, v))
  paint.color.multiplyScalar(0.78 + 0.22 * Math.cos(u * TAU * 40))
  paint.glow = ease(0.7, 1, v) * 1.0
  paint.rough = 0.32
  paint.flex = v
}

const gilded: Paint = (paint, u, v) => paint.color.multiplyScalar(0.74 + 0.3 * Math.abs(Math.sin(u * TAU * 6 + v * 9)))

function makeBody(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(loft(0, -LONG, 420, 52, (t, a, out) => skin(t, a, out)), finish(0x0f6a6c, 0.3, 0.26), null, scales)
  // The crest: long rays at the neck and shoulders, a low comb behind, a great fan at the tail.
  const crest = (from: number, to: number, count: number, tall: (k: number) => number) =>
    craft.add(webbed(Array.from({ length: count }, (_, i) => {
      const k = i / (count - 1)
      const t = mix(from, to, k)
      const h = tall(k) * (0.86 + 0.14 * Math.sin(i * 2.4))
      return [v3(0, girth(t) * 0.92, -LONG * t), v3(0, girth(t) + h, -LONG * t - h * 0.62)] as const
    }), { cut: 0.34, thick: 0.05, rows: 9, each: 5 }), finish(0x0f6a6c, 0, 0.32), null, fan)
  crest(0.035, 0.4, 24, k => 0.3 + 0.62 * Math.sin(Math.PI * (0.15 + 0.7 * k)))
  crest(0.41, 0.9, 30, k => 0.34 * (1 - k * 0.6))
  for (const [y, z] of [[1, 0], [-1, 0]] as const) {
    void z
    craft.add(webbed(Array.from({ length: 7 }, (_, i) => {
      const k = i / 6
      const t = mix(0.9, 0.992, k)
      const h = 0.25 + 0.85 * Math.sin(Math.PI * (0.1 + 0.62 * k))
      return [v3(0, y * girth(t) * 0.8, -LONG * t), v3(0, y * (girth(t) + h * 0.8), -LONG * t - h * 0.9)] as const
    }), { cut: 0.3, thick: 0.045, rows: 12, each: 8 }), finish(0x0f6a6c, 0, 0.32), null, fan)
  }
  // Royal rings on the neck, each with a stone in front.
  for (const [t, wide] of [[0.05, 0.012], [0.078, 0.009], [0.103, 0.007]] as const) {
    craft.add(loft(-LONG * (t - wide), -LONG * (t + wide), 10, 56, (k, a, out) => skin(t, a, out, 1.1 + 0.07 * Math.sin(Math.PI * k))), GOLD, null, gilded)
    const r = girth(t) * 1.13
    const place = put(0, -r, -LONG * t, Math.PI, 0, 0)
    craft.add(gem([[0, 0.12], [0.07, 0.07], [0.1, 0.02], [0.1, -0.02]], 6), finish(0x46ffd8, 0, 0.05, 1.5), place)
    for (const side of [1, -1]) craft.add(gem([[0, 0.08], [0.05, 0.04], [0.065, 0]], 6), finish(0xff5a5a, 0, 0.06, 0.8), put(side * r * 0.72, -r * 0.66, -LONG * t, 0, 0, side > 0 ? -2.3 : 2.3))
  }
  // Collar plates hang from the lowest ring.
  for (let i = -3; i <= 3; i++) {
    const a = -Math.PI / 2 + i * 0.36
    const t = 0.112
    const r = girth(t) * 1.14
    craft.add(
      sheet((u, v, out) => {
        const x = u * 2 - 1
        const wide = 0.1 * Math.sqrt(Math.max(0, 1 - v ** 2.4)) + 0.004
        const b = a + (x * wide) / r
        out.set(Math.cos(b) * r, Math.sin(b) * r, -LONG * t - v * (0.62 - 0.09 * Math.abs(i)))
      }, 12, 22, () => 0.03),
      GOLD, null,
      (paint, u, v) => {
        const stone = ease(0.16, 0.1, Math.hypot((u - 0.5) * 0.9, (v - 0.45) * 1.6))
        paint.color.multiplyScalar(0.8 + 0.25 * Math.abs(Math.sin(v * 26))).lerp(LIGHT, stone)
        paint.glow = stone * 1.3
        paint.metal = 1 - stone
      },
    )
  }
  return craft.mesh('Badan Nagorg', material)
}

/** Skull seen from above: narrow snout, wide cheeks. */
function skull(t: number): [number, number] {
  const wide = mix(0.17, 0.4, smooth(0.35, 0.78, t)) + 0.05 * swell(t, 0, 0.07, 0.1, 0.25)
  const tall = mix(0.17, 0.36, smooth(0.42, 0.72, t)) + 0.05 * swell(t, 0, 0.08, 0.1, 0.24)
  const close = Math.sqrt(Math.min(1, t * 12)) * (1 - 0.45 * smooth(0.88, 1, t))
  return [wide * close, tall * close]
}

function makeHead(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const hide: Paint = (paint, u, v, at, normal) => {
    paint.color.copy(TEAL).lerp(ABYSS, ease(0.1, 0.9, normal.y)).lerp(JADE, ease(0.4, 0.9, Math.abs(normal.x)) * 0.45)
    paint.rough = 0.28
    paint.metal = 0.25
    paint.grain.set(u * 4, v * 2.6)
    void at
  }
  craft.add(
    loft(1.36, -0.52, 84, 64, (t, a, out) => {
      const [wide, tall] = skull(t)
      const s = Math.sin(a)
      const c = Math.cos(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.8 * wide
      const brow = 0.11 * Math.exp(-(((Math.abs(out.x) - 0.24) / 0.08) ** 2) - ((t - 0.6) / 0.12) ** 2)
      out.y = s > 0 ? 0.04 + s ** 0.9 * tall + brow : 0.04 - Math.abs(s) ** 0.5 * 0.1
    }),
    finish(0x0f6a6c, 0.25, 0.28), null,
    (paint, u, v, at, normal) => {
      hide(paint, u, v, at, normal)
      const [wide] = skull(v)
      const gum = ease(-0.45, -0.8, normal.y) * ease(0.95, 0.85, Math.abs(at.x) / Math.max(0.05, wide)) * ease(0.92, 0.8, v)
      paint.color.lerp(FLESH, gum).lerp(MAW, gum * ease(0.2, 0.7, v))
      if (gum > 0.4) paint.grain.set(0, 0)
      paint.metal *= 1 - gum
      // Pale lips.
      const lip = ease(0.035, 0.0, Math.abs(at.y + 0.02)) * ease(0.3, 0.7, Math.abs(normal.x))
      paint.color.lerp(SAND, lip * 0.8)
    },
  )
  for (const side of [1, -1]) {
    // Eyes below heavy brows.
    craft.add(lump(d => (d.y > 0.34 - 0.3 * d.z ? 0.12 : 0.09), 20), finish(0x0f6a6c, 0.25, 0.3), put(side * 0.262, 0.262, 0.33, -0.25, 0, side * 0.45), hide)
    craft.add(new THREE.SphereGeometry(0.107, 32, 22), finish(0xffe08a, 0, 0.05, 1.8), put(side * 0.268, 0.25, 0.34), (paint, _u, _v, at) => {
      const x = (Math.abs(at.x) - 0.268) / 0.107
      const z = at.z - 0.38
      const slit = line(z - 0.02, 0.02) * ease(0, 0.4, x)
      paint.color.lerp(new THREE.Color(0xff8a20), ease(0.02, 0.09, Math.hypot(z, at.y - 0.25)))
      paint.color.lerp(new THREE.Color(0x050208), slit)
      paint.glow *= 1 - slit
    })
    craft.add(sweep({ path: [v3(side * 0.2, 0.32, 0.56), v3(side * 0.33, 0.4, 0.36), v3(side * 0.4, 0.46, 0.1), v3(side * 0.46, 0.62, -0.24)], steps: 26, section: LENS, width: t => 0.075 * (1 - t) ** 0.6 + 0.002, height: t => 0.05 * (1 - t) ** 0.6 + 0.002 }), GOLD, null, gilded)
    // Nostrils that breathe.
    craft.add(new THREE.TorusGeometry(0.052, 0.024, 12, 26), finish(0x0f6a6c, 0.25, 0.3), put(side * 0.13, 0.19, 1.16, -0.9, side * 0.7, 0), hide)
    craft.add(new THREE.SphereGeometry(0.04, 14, 10), finish(0x46ffd8, 0, 0.2, 1.1), put(side * 0.125, 0.175, 1.15))
    // Antlers: driftwood and pearl, their ends alight.
    const beam = new THREE.CatmullRomCurve3([v3(side * 0.24, 0.42, -0.08), v3(side * 0.44, 0.78, -0.34), v3(side * 0.6, 1.1, -0.78), v3(side * 0.52, 1.42, -1.26), v3(side * 0.7, 1.72, -1.6)])
    const horn: Paint = (paint, u, v) => {
      paint.color.lerp(new THREE.Color(0x5b4a38), 0.6 * (1 - v) + 0.2 * Math.abs(Math.sin(u * 19 + v * 30))).lerp(LIGHT, ease(0.72, 1, v))
      paint.glow = ease(0.75, 1, v) * 1.3
    }
    craft.add(sweep({ path: beam, steps: 50, width: t => 0.085 * (1 - t) ** 0.7 + 0.004 }), finish(0xe9dcc0, 0.05, 0.4), null, horn)
    for (const [at, dx, dy, dz] of [[0.26, 0.2, 0.2, 0.34], [0.5, 0.32, 0.26, 0.12], [0.7, -0.1, 0.42, 0.06]] as const) {
      const p = beam.getPointAt(at)
      craft.add(sweep({ path: [p, v3(p.x + side * dx * 0.6, p.y + dy * 0.35, p.z + dz * 0.6), v3(p.x + side * dx, p.y + dy, p.z + dz)], steps: 20, width: t => 0.052 * (1 - at * 0.4) * (1 - t) ** 0.7 + 0.003 }), finish(0xe9dcc0, 0.05, 0.4), null, horn)
    }
    craft.add(hoop(0.09, 0.025, 0.05, 30, PLATE), GOLD, put(side * 0.27, 0.48, -0.12, -0.5, 0, -side * 0.45), gilded)
    // Golden wings behind the ears.
    craft.add(webbed([0, 1, 2, 3, 4].map(i => {
      const a = mix(0.25, 1.75, i / 4)
      const long = [0.36, 0.52, 0.6, 0.5, 0.34][i]
      return [v3(side * (0.38 + 0.01 * i), 0.16 + 0.06 * i, -0.16 - 0.03 * i), v3(side * (0.42 + 0.3 * long), 0.16 + Math.sin(a) * long, -0.2 - Math.cos(a - 0.9) * long)] as const
    }), { cut: 0.3, thick: 0.05, rows: 12, each: 8 }), GOLD, null, (paint, u, v) => {
      paint.color.multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(v * 16 - 3 * Math.abs(Math.sin(u * Math.PI * 4)))))
    })
  }
  // Crown in tiers, as the kings of the old temples wore it.
  const crown = put(0, 0.36, -0.12, -0.3, 0, 0)
  craft.add(lathe([[0.27, 0], [0.31, 0.03], [0.3, 0.09], [0.24, 0.11], [0.25, 0.15], [0.28, 0.17], [0.27, 0.23], [0.19, 0.27], [0.2, 0.31], [0.22, 0.33], [0.2, 0.39], [0.13, 0.43], [0.14, 0.47], [0.15, 0.5], [0.12, 0.56], [0.07, 0.61], [0.09, 0.66], [0.06, 0.72], [0.03, 0.86], [0, 0.98]], 72), GOLD, crown, gilded)
  for (const [r, y, count, size] of [[0.3, 0.1, 11, 0.17], [0.27, 0.24, 9, 0.13], [0.21, 0.39, 7, 0.1]] as const) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU
      const cusp = crown.clone().multiply(new THREE.Matrix4().makeRotationY(a)).multiply(put(0, y - 0.05, r - 0.01, 0.22, 0, 0))
      craft.add(sheet((u, v, out) => {
        const x = u * 2 - 1
        out.set(x * size * 0.52 * Math.sqrt(Math.max(0, 1 - v ** 1.7)), v * size * (i === 0 ? 1.5 : 1), 0.02 * (1 - x * x))
      }, 10, 12, () => 0.02), GOLD, cusp, gilded)
      craft.add(gem([[0, 0.03], [0.022, 0.012], [0.026, 0]], 6), finish(i % 2 ? 0xff5a5a : 0x46ffd8, 0, 0.05, 1.2), cusp.clone().multiply(put(0, size * 0.36, 0.03, Math.PI / 2, 0, 0)))
    }
  }
  craft.add(gem([[0, 0.17], [0.06, 0.06], [0.07, 0], [0, -0.1]], 8), finish(0x46ffd8, 0, 0.04, 2), crown.clone().multiply(put(0, 1.06, 0)))
  fangs(craft, 1)
  return craft.mesh('Kepala Nagorg', material)
}

function fangs(craft: Craft, down: 1 | -1) {
  for (const side of [1, -1]) {
    for (let i = 0; i < 9; i++) {
      const k = i / 8
      const long = (i === 1 ? 0.3 : 0.13 + 0.05 * Math.sin(i * 2.6) ** 2) * (down > 0 ? 1 : 0.86)
      const z = mix(1.28, 0.34, k)
      const [wide] = skull(clamp((1.36 - z) / 1.88, 0, 1))
      const x = side * (wide - 0.045) * (i === 0 ? 0.45 : 1)
      craft.add(
        sweep({ path: [v3(0, 0.03, 0), v3(0, -long * 0.55, 0.02), v3(-side * 0.01, -long, -0.05)], steps: 12, width: t => (i === 1 ? 0.045 : 0.032) * (1 - t) ** 0.75 + 0.001 }),
        PEARL, down > 0 ? put(x, -0.03, z) : put(x * 0.9, 0.03, z - 0.62 * 0.7 - 0.02, Math.PI, 0, 0),
        (paint, _u, v) => paint.color.lerp(new THREE.Color(0x8a5a3c), 1 - ease(0, 0.35, v)),
      )
    }
  }
}

/** Hinge at the origin. */
function makeJaw(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    loft(1.02, -0.18, 56, 56, (t, a, out) => {
      const wide = mix(0.15, 0.34, smooth(0.3, 0.9, t)) * Math.sqrt(Math.min(1, t * 10))
      const s = Math.sin(a)
      const c = Math.cos(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.75 * wide
      out.y = s > 0 ? 0.03 * Math.min(1, s * 3) - 0.06 * smooth(1, 0.5, Math.abs(c)) * smooth(0, 0.15, t) : -Math.abs(s) * mix(0.09, 0.22, t) * Math.sqrt(Math.min(1, t * 10))
    }),
    finish(0xe7cf96, 0.05, 0.36), null,
    (paint, u, v, _at, normal) => {
      const inside = ease(0.35, 0.7, normal.y)
      paint.color.lerp(JADE, ease(0.5, 0.95, Math.abs(normal.x)) * 0.8).lerp(FLESH, inside).lerp(MAW, inside * smooth(0.4, 0.9, v))
      if (inside < 0.4) paint.grain.set(u * 3, v * 2)
    },
  )
  craft.add(sweep({ path: [v3(0, 0.0, 0.0), v3(0, 0.02, 0.4), v3(0, 0.07, 0.74), v3(0, 0.05, 0.92)], steps: 28, width: t => 0.12 * (1 - t ** 2.4) + 0.006, height: t => 0.035 * (1 - 0.5 * t), up: v3(0, 1, 0) }), finish(0xb23a58, 0, 0.2))
  // A beard of fins.
  for (const side of [1, -1]) {
    craft.add(webbed([0, 1, 2, 3, 4].map(i => [v3(side * (0.08 + 0.05 * i), -0.12, 0.62 - 0.17 * i), v3(side * (0.12 + 0.13 * i), -0.42 - 0.12 * Math.sin(i * 0.9), 0.42 - 0.3 * i)] as const), { cut: 0.36, thick: 0.03, rows: 10, each: 6 }), finish(0x0f6a6c, 0, 0.32), null, fan)
  }
  fangs(craft, -1)
  return craft.mesh('Rahang Nagorg', material)
}

/** One half of the frill behind the head; it opens around the Y axis. */
function makeFrill(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const rays = Array.from({ length: 9 }, (_, i) => {
    const a = mix(-1.25, 1.42, i / 8)
    const long = 0.7 + 0.75 * Math.sin(Math.PI * (0.16 + 0.62 * (i / 8)))
    return [v3(side * 0.24, Math.sin(a) * 0.26, 0), v3(side * (0.26 + Math.cos(a) * long), Math.sin(a) * long, -0.3 * long)] as const
  })
  craft.add(webbed(rays, { cut: 0.3, thick: 0.06, bow: side * 0.14, rows: 16, each: 9 }), finish(0x0f6a6c, 0, 0.32), null, (paint, u, v) => {
    fan(paint, u, v, v3(0, 0, 0), v3(0, 1, 0))
    // Eyes on the skin, to frighten.
    const f = Math.abs(((u * 8) % 1) - 0.5)
    const eye = ease(0.16, 0.1, Math.hypot(f * 0.6, (v - 0.52) * 0.9))
    paint.color.lerp(GILT, eye).lerp(ABYSS, ease(0.08, 0.05, Math.hypot(f * 0.6, (v - 0.52) * 0.9)))
    paint.flex = v * 0.55
  })
  return craft.mesh(side > 0 ? 'Kerah Kiri' : 'Kerah Kanan', material)
}

/** The jewel of the tides. */
function makePearl(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  craft.add(new THREE.SphereGeometry(0.27, 48, 32), finish(0xb8fff0, 0.1, 0.06, 1.3), null, (paint, _u, _v, at) => {
    const swirl = 0.5 + 0.5 * Math.sin(at.x * 14 + 3 * Math.sin(at.y * 9 + at.z * 7))
    paint.color.lerp(new THREE.Color(0x3fe0d0), swirl)
    paint.glow = 0.7 + 1.1 * swirl
  })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    craft.add(sweep({ path: [v3(0.3, -0.06, 0), v3(0.39, 0.12, 0.05), v3(0.33, 0.34, 0), v3(0.44, 0.6, -0.05)], section: LENS, steps: 22, width: t => 0.055 * Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.001, height: t => 0.02 * (1 - t) + 0.001 }), GOLD, new THREE.Matrix4().makeRotationY(a), gilded)
  }
  craft.add(hoop(0.3, 0.024, 0.045, 70, PLATE), GOLD, put(0, -0.06, 0), gilded)
  return craft.mesh('Mustika Nagorg', material)
}

const WHISKER = 15
const WHISKER_LINK = 0.17
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const DENSE = 150

/** Where the coils lie at rest, and where they trail when he hurries: both from the chest backwards. */
const COILED = [v3(0, 0.56, -0.1), v3(-0.35, 0.52, -1.0), v3(-1.25, 0.5, -1.7), v3(-1.4, 0.5, -2.7), v3(-0.5, 0.5, -3.4), v3(0.75, 0.52, -3.1), v3(1.25, 0.72, -2.1), v3(0.6, 1.12, -1.35), v3(-0.45, 1.24, -1.75), v3(-1.0, 0.98, -2.9), v3(-0.4, 0.5, -4.1), v3(0.9, 0.3, -4.5), v3(1.9, 0.5, -3.8), v3(2.1, 1.2, -3.0), v3(1.8, 1.9, -2.6)]
const TRAILING = [v3(0, 0.62, -0.1), v3(0.4, 0.58, -1.1), v3(0.8, 0.55, -2.1), v3(0.5, 0.55, -3.1), v3(-0.3, 0.52, -4.0), v3(-0.8, 0.5, -4.9), v3(-0.5, 0.48, -5.9), v3(0.3, 0.45, -6.8), v3(0.8, 0.42, -7.7), v3(0.5, 0.4, -8.6), v3(-0.2, 0.42, -9.4), v3(-0.6, 0.5, -10.2), v3(-0.3, 0.7, -11), v3(0.1, 1.0, -11.7), v3(0.3, 1.4, -12.3)]

const inverse = new THREE.Matrix4()
const spot = new THREE.Vector3()
const look = new THREE.Vector3()
const basis = new THREE.Matrix4()

/** Nagorg: the crowned serpent that holds the sea in its coils. */
export function createNagorg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Nagorg'
  const material = skinMaterial('scales', 2.4)
  material.wave.set(7, 3.4)
  const body = new FlexBody(makeBody(material), 0, -LONG, JOINTS)
  root.add(body.mesh)
  const head = new THREE.Group()
  const face = new THREE.Group()
  face.position.z = 0.3
  face.add(makeHead(material))
  const jaw = new THREE.Group()
  jaw.position.set(0, -0.06, 0.3)
  jaw.add(makeJaw(material))
  face.add(jaw)
  head.add(face)
  root.add(head)
  const frills = [1, -1].map(side => {
    const part = new THREE.Group()
    part.add(makeFrill(side, material))
    part.position.z = -0.28
    head.add(part)
    return { part, side }
  })
  const glowing = craftMaterial()
  const pearl = new THREE.Group()
  pearl.add(makePearl(glowing))
  root.add(pearl)

  // Whiskers float as if the air were water.
  const craft = new Craft(true)
  const ranges: [number, number][] = []
  for (let i = 0; i < 2; i++) {
    const first = craft.size
    craft.add(loft(0, -WHISKER * WHISKER_LINK, 60, 8, (t, a, out) => {
      const r = 0.034 * (1 - 0.8 * t)
      out.x = Math.cos(a) * r
      out.y = Math.sin(a) * r
    }), finish(0x2fb39a, 0.1, 0.3), null, (paint, _u, v) => {
      paint.color.lerp(LIGHT, ease(0.5, 1, v))
      paint.glow = ease(0.55, 1, v) * 1.2
    })
    ranges.push([first, craft.size])
  }
  const strings = craft.mesh('Kumis Nagorg', material)
  root.add(strings)
  const whiskers = [1, -1].map((side, i) => ({
    side,
    body: new FlexBody(strings, 0, -WHISKER * WHISKER_LINK, 16, ranges[i]),
    strand: new Strand(WHISKER + 1, WHISKER_LINK),
    local: Array.from({ length: WHISKER + 1 }, () => new THREE.Vector3()),
  }))

  const read = createDriver()
  const at = new THREE.Vector3(0, 3.7, 1.2)
  const goal = new THREE.Vector3()
  const guide = Array.from({ length: 5 + COILED.length }, () => new THREE.Vector3())
  const curve = new THREE.CatmullRomCurve3(guide, false, 'centripetal')
  const dense = Array.from({ length: DENSE + 1 }, () => new THREE.Vector3())
  const points = Array.from({ length: JOINTS + 1 }, () => new THREE.Vector3())
  let dip = 0.2
  let gape = 0.1
  let flare = 0.3
  let run = 0
  let trail = 0
  let slip = 0
  let roll = 0
  let glow = 1

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, since, windup, striking } = s
    let rate = 7
    // `pitch` looks up when positive.
    let pitch = -0.16 + 0.05 * Math.sin(time * 1.1)
    let open = 0.08 + 0.05 * Math.sin(time * 1.3)
    let spread = 0.35 + 0.12 * Math.sin(time * 1.6) + 0.25 * s.rage
    goal.set(0.28 * Math.sin(time * 0.7), 3.65 + 0.14 * Math.sin(time * 1.4), 1.25 + 0.16 * Math.sin(time * 0.9))
    if (act === 'tide_call') {
      if (!striking) {
        goal.set(0, mix(3.7, 5.3, smooth(0, 0.7, windup)), mix(1.2, 0.1, windup))
        pitch = 0.75 * windup
        open = 0.7 * windup
        spread = 0.4 + 0.6 * windup
      } else {
        // Every beat drives the head into the ground and calls one wave.
        const beats = boss?.phase === 2 ? [0.05, 0.85, 1.65, 2.05] : [0.05, 0.85, 1.65]
        const next = beats.find(b => b > since - 0.02) ?? 99
        const low = next - since < 0.13 || beats.some(b => since - b >= -0.02 && since - b < 0.16)
        goal.set(0, low ? 1.1 : 4.5, low ? 2.3 : 0.7)
        pitch = low ? -0.7 : 0.35
        open = low ? 0.35 : 0.75
        spread = 1
        rate = low ? 26 : 9
      }
    } else if (act === 'dragon_breath') {
      const out = striking ? 1 : 0
      goal.set(0, mix(3.7 + 0.8 * windup, 2.95, out), mix(1.2 - 1.3 * windup, 1.5, out))
      pitch = mix(0.35 * windup, -0.34, out)
      open = striking ? 1 : 0.15 + 0.35 * windup
      spread = 0.4 + 0.6 * windup
      rate = striking ? 15 : 7
    } else if (act === 'dash' || act === 'attack') {
      goal.set(0, striking ? 1.55 : 3.4 + 0.4 * windup, striking ? 2.5 : 1.2 - 1.5 * windup)
      pitch = striking ? -0.05 : -0.1
      open = striking ? 0.9 * (1 - smooth(0.22, 0.34, since)) : 0.6 * windup
      spread = striking ? -0.2 : 0.7
      rate = striking ? 24 : 8
    } else if (act === 'slam') {
      goal.set(0, striking ? 0.95 : 3.7 + 1.5 * windup, striking ? 2.4 : 1.2 - 0.9 * windup)
      pitch = striking ? -0.5 : 0.35 * windup
      open = 0.5 * windup
      spread = 0.4 + 0.5 * windup
      rate = striking ? 28 : 7
    } else if (act === 'barrage') {
      goal.set(0.5 * Math.sin(since * 5), 3.6 + 0.3 * windup, striking ? 1.6 + 0.2 * Math.sin(since * 20) : 1.2 - 0.6 * windup)
      pitch = -0.25
      open = striking ? 0.75 : 0.4 * windup
      spread = 0.8
      rate = 12
    }
    if (s.stunned > 0.3) {
      goal.set(0.7 + 0.1 * Math.sin(time * 5), 1.35, 2.0)
      pitch = -0.45
      open = 0.5
      spread = -0.1
      rate = 6
    }
    if (s.dead > 0.02) goal.set(0.8, 0.7, 2.1)
    if (s.roar > 0.02) {
      goal.set(0, mix(3.7, 4.9, s.roar), 0.9)
      pitch = 0.5 * s.roar
      open = 1.05 * s.roar
      spread = 1
      rate = 14
    }
    const step = dt === 0 ? 1e6 : dt
    at.set(chase(at.x, goal.x, rate, step), chase(at.y, goal.y, rate, step), chase(at.z, goal.z, rate, step))
    dip = chase(dip, pitch, rate * 1.1, step)
    gape = chase(gape, open, 22, step)
    flare = chase(flare, spread, striking ? 16 : 7, step)
    run = chase(run, clamp((Math.abs(s.ahead) - 2.2) / 4, 0, 1), 1.8, step)
    trail = chase(trail, clamp(-s.yaw * 0.22, -1.1, 1.1), 2.6, step)
    slip += dt * (0.5 + Math.abs(s.ahead) * 0.32)
    roll = chase(roll, clamp(-s.yaw * 0.05, -0.2, 0.2) + 0.4 * s.stunned, 6, step)

    // The line of the body: head, a proud neck, the chest on the ground, then the coils.
    look.set(0, Math.sin(dip), Math.cos(dip))
    guide[0].copy(at)
    guide[1].copy(at).addScaledVector(look, -0.55)
    const rise = clamp((at.y - 0.6) / 3.1, 0, 1.6)
    guide[2].set(at.x * 0.8, mix(1.0, at.y * 0.8, clamp(rise, 0, 1)), at.z * 0.5 - 0.95 * clamp(rise, 0, 1))
    guide[3].set(at.x * 0.3, mix(0.8, 1.75, clamp(rise, 0, 1)), mix(0.7, -0.35, clamp(rise, 0, 1)) + 0.1)
    guide[4].set(0, 0.8, mix(0.5, 0.42, rise))
    for (let i = 0; i < COILED.length; i++) {
      const k = i / (COILED.length - 1)
      const p = guide[5 + i].lerpVectors(COILED[i], TRAILING[i], run)
      const wave = Math.sin(slip * 2.4 - i * 0.95)
      p.x += wave * mix(0.06, 0.42, run) * smooth(0, 0.2, k)
      p.y += 0.05 * Math.sin(time * 1.3 - i * 0.8) * smooth(0, 0.3, k) + 0.15 * smooth(0.8, 1, k) * Math.sin(time * 2.1)
      // The tail follows late when he turns.
      p.applyAxisAngle(Y, trail * k * mix(0.5, 1, run))
    }
    // Even steps along that line keep the body as long as it is.
    curve.updateArcLengths()
    let length = 0
    for (let i = 0; i <= DENSE; i++) curve.getPoint(i / DENSE, dense[i])
    points[0].copy(dense[0])
    const link = LONG / JOINTS
    let filled = 1
    for (let i = 1; i <= DENSE && filled <= JOINTS; i++) {
      const a = dense[i - 1]
      const b = dense[i]
      const gap = a.distanceTo(b)
      while (filled <= JOINTS && length + gap >= filled * link) {
        points[filled].lerpVectors(a, b, (filled * link - length) / gap)
        filled++
      }
      length += gap
    }
    // Longer than its path: the tip runs on straight.
    for (; filled <= JOINTS; filled++) points[filled].copy(points[filled - 1]).multiplyScalar(2).sub(points[filled - 2])
    body.lay(points, (t, out, ahead) => {
      const neck = 1 - smooth(0.26, 0.34, t)
      out.crossVectors(ahead, X)
      if (out.lengthSq() < 1e-4) out.copy(Y)
      out.normalize().multiplyScalar(neck)
      out.y += 1 - neck
      if (neck > 0.5) out.x += Math.sin(roll) * neck
    })
    body.breathe(t => 1 + 0.03 * Math.sin(time * 1.6 - t * 12) * smooth(0.05, 0.2, t) + (act === 'dragon_breath' ? 0.35 * windup * Math.exp(-(((t - (striking ? 0.05 + 0.03 * Math.sin(since * 26) : 0.3 - 0.22 * windup)) / 0.05) ** 2)) : 0))
    body.update()

    const frame = body.frames[0]
    head.position.copy(at)
    basis.makeBasis(X, spot.crossVectors(look, X), look)
    head.quaternion.setFromRotationMatrix(basis)
    head.rotateZ(roll)
    void frame
    face.rotation.set(-0.02 - 0.22 * gape + 0.12 * (act === 'chase' ? 1 : 0), clamp(s.yaw * 0.05, -0.3, 0.3) + 0.06 * Math.sin(time * 0.8), 0.04 * Math.sin(time * 1.2))
    jaw.rotation.x = gape * 0.72
    for (const { part, side } of frills) part.rotation.y = side * mix(1.15, 0.05, clamp(flare, -0.2, 1.1)) + side * 0.03 * Math.sin(time * 23) * windup

    // The jewel hovers before his chest and climbs above him when he calls the sea.
    const called = act === 'tide_call' ? (striking ? 0.7 : windup) : 0
    spot.set(0.05 * Math.sin(time), mix(2.0, 7.2, called) + 0.09 * Math.sin(time * 1.7), mix(1.35, -0.5, called))
    if (s.stunned > 0.3) spot.set(-0.7, 0.45, 1.6)
    pearl.position.set(chase(pearl.position.x, spot.x, 6, step), chase(pearl.position.y, spot.y, 6, step), chase(pearl.position.z, spot.z, 6, step))
    pearl.rotation.y = time * (0.6 + 2 * windup)
    pearl.scale.setScalar(1 + 0.35 * called)

    root.updateWorldMatrix(true, false)
    head.updateMatrix()
    face.updateMatrix()
    inverse.copy(root.matrixWorld).invert()
    const ground = root.matrixWorld.elements[13]
    const yaw = Math.atan2(root.matrixWorld.elements[8], root.matrixWorld.elements[10])
    for (const { side, body: string, strand, local } of whiskers) {
      spot.set(side * 0.19, 0.08, 1.12).applyMatrix4(face.matrix).applyMatrix4(head.matrix).applyMatrix4(root.matrixWorld)
      strand.update(spot, (t, out) => {
        const swim = Math.sin(time * 1.9 - t * 5 + side)
        const wide = side * (6 * (1 - t) + 2.4 * swim)
        const back = -3 - 9 * t
        out.set(Math.cos(yaw) * wide + Math.sin(yaw) * back, 4.5 * Math.cos(time * 1.4 - t * 4) - 2.2, -Math.sin(yaw) * wide + Math.cos(yaw) * back)
      }, dt, 3.2, ground + 0.05)
      strand.points.forEach((p, i) => local[i].copy(p).applyMatrix4(inverse))
      string.lay(local, (_t, out) => out.copy(Y))
      string.update()
    }

    const power = act === 'dragon_breath' ? 1.6 * windup : act === 'tide_call' ? 1.2 * windup : 0.7 * windup
    glow = chase(glow, (0.9 + s.rage * 0.7 + power + s.roar * 1.2) * (1 - 0.6 * s.stunned) * (1 - s.dead), 8, step)
    material.light.set(glow, time)
    glowing.light.set(glow * (1 + 0.6 * called), time)
    material.ripple.set(0.07 + 0.05 * windup, 0.02, 0)
    material.bend.set(-s.aside * 0.02 - s.yaw * 0.03, 0, -clamp(s.ahead, -4, 10) * 0.02)
  }

  pose('still', 0)
  return { root, lively: true, pose }
}

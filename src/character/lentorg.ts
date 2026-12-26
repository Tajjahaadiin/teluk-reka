import * as THREE from 'three'
import {
  BRASS, Craft, GOLD, IRON, LENS, PLATE, ROUND, ease, finish, gem, hoop, lathe, line, lump, put, sheet, sweep, v3, type Paint,
} from '../survival/gear/craft.ts'
import type { BossState } from '../survival/types.ts'
import { FlexBody, barnacles, chain, chase, clamp, createDriver, loft, mix, skinMaterial, smooth, swell, webbed, type DeepRig } from './deep.ts'

const TAU = Math.PI * 2
const SPINE = 1.42
const NOSE = 0.95
const TAIL = -2.35

const MUD = new THREE.Color(0x4a3a30)
const BOG = new THREE.Color(0x191a1c)
const PALE = new THREE.Color(0xa58d72)
const GUM = new THREE.Color(0x7a2430)
const MAW = new THREE.Color(0x1c0506)
const FIRE = new THREE.Color(0xff9a2e)
const RUST = new THREE.Color(0x7d4122)
const TRIM = new THREE.Color(0xc98f42)
const WOOD = new THREE.Color(0x5a3b24)

/** Half width, height above and depth below the spine. */
function girth(t: number): [number, number, number] {
  const front = mix(0.86, 1, smooth(0, 0.22, t))
  const back = 1 - smooth(0.2, 1, t) ** 0.78 * 0.9
  const deep = front * back
  return [1.04 * deep, 1.0 * deep, 0.78 * deep]
}

function skin(t: number, a: number, out: THREE.Vector3, grow = 1) {
  const [wide, high, low] = girth(t)
  const c = Math.cos(a)
  const s = Math.sin(a)
  const lumps = 1 + 0.03 * Math.sin(a * 5 + t * 14) * Math.sin(t * 23 + 1)
  out.x = Math.sign(c) * Math.abs(c) ** 0.86 * wide * grow * lumps
  out.y = (s > 0 ? high : low) * Math.sign(s) * Math.abs(s) ** 0.9 * grow * lumps
}

function onSkin(t: number, a: number, at: THREE.Vector3, out: THREE.Vector3, grow = 1) {
  at.set(0, 0, mix(NOSE, TAIL, t))
  skin(t, a, at, grow)
  out.set(Math.cos(a), Math.sin(a), 0)
}

const hide: Paint = (paint, u, v, at, normal) => {
  const mottled = Math.sin(at.x * 7 + 1) * Math.sin(at.y * 9 + at.z * 3) * Math.sin(at.z * 8)
  paint.color.copy(MUD).lerp(BOG, ease(-0.35, 0.45, mottled + normal.y * 0.35)).lerp(PALE, ease(-0.35, -0.95, normal.y) * 0.6)
  paint.rough = 0.44 - 0.1 * ease(0, 0.6, mottled)
  paint.grain.set(u * 6, v * 6)
}

const rusty = (paint: Parameters<Paint>[0], at: THREE.Vector3, amount: number) => {
  const rust = ease(0, 0.75, Math.sin(at.x * 13 + at.z * 5) * Math.sin(at.z * 17 + at.y * 11) + 0.4 * Math.sin(at.x * 47 + at.y * 31)) * amount
  paint.color.lerp(RUST, rust)
  paint.metal -= rust * 0.55
  paint.rough += rust * 0.3
}

/** One strake of the hull he crawled into and never left. */
function strake(craft: Craft, t0: number, t1: number, a0: number, a1: number, grow: number) {
  craft.add(
    sheet((u, v, out) => {
      const t = mix(t0, t1, u)
      out.set(0, 0, mix(NOSE, TAIL, t))
      skin(t, mix(a0, a1, v), out, grow + 0.03 * v)
    }, 36, 8, (u, v) => 0.05 * Math.min(1, Math.min(u, 1 - u) * 16 + 0.2, Math.min(v, 1 - v) * 6 + 0.2)),
    finish(0x5c6b70, 0.95, 0.42), null,
    (paint, u, v, at) => {
      // Red lead below the old waterline.
      const low = ease(0.55, 0.45, Math.sin(mix(a0, a1, v)))
      paint.color.lerp(new THREE.Color(0x7c2a22), low * 0.85)
      paint.metal -= low * 0.4
      rusty(paint, at, 0.85)
      const seam = Math.max(ease(0.05, 0.02, Math.min(u, 1 - u)), ease(0.14, 0.06, Math.min(v, 1 - v)))
      paint.color.multiplyScalar(1 - 0.45 * seam)
    },
  )
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = 0; i < 9; i++) {
    onSkin(mix(t0, t1, 0.04 + 0.92 * (i / 8)), mix(a0, a1, 0.12), at, out, grow + 0.03)
    craft.add(new THREE.SphereGeometry(0.02, 8, 6), finish(0x8a6a4a, 0.9, 0.4), put(at.x, at.y, at.z))
  }
}

function porthole(craft: Craft, place: THREE.Matrix4, size: number) {
  craft.add(lathe([[size * 0.74, -0.05], [size, -0.03], [size * 1.04, 0.02], [size * 0.96, 0.06], [size * 0.76, 0.055], [size * 0.7, 0.01]], 40), BRASS, place, (paint, u) => paint.color.multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(u * 40))))
  craft.add(lathe([[0, 0.045], [size * 0.4, 0.038], [size * 0.74, 0.012]], 32), finish(0xffa63a, 0, 0.08, 1.35), place, (paint, u, _v, at) => {
    paint.glow *= 0.75 + 0.35 * Math.sin(at.y * 40 + u * 9)
  })
  for (let i = 0; i < 8; i++) craft.add(new THREE.SphereGeometry(size * 0.1, 8, 6), GOLD, place.clone().multiply(put(Math.cos((i * TAU) / 8) * size * 0.88, 0.058, Math.sin((i * TAU) / 8) * size * 0.88)))
  for (const turn of [0, Math.PI / 2]) craft.add(sweep({ path: [v3(-size * 0.8, 0.055, 0), v3(0, 0.075, 0), v3(size * 0.8, 0.055, 0)], width: () => size * 0.05, steps: 8 }), BRASS, place.clone().multiply(put(0, 0, 0, 0, turn, 0)))
}

/** A frame that looks away from the skin. */
function outward(t: number, a: number, grow: number): THREE.Matrix4 {
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  onSkin(t, a, at, out, grow)
  return new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out), new THREE.Vector3(1, 1, 1))
}

const torn: Paint = (paint, u, v) => {
  const rib = Math.abs(Math.sin(u * Math.PI * 6))
  paint.color.copy(BOG).lerp(MUD, 0.35 + 0.5 * v).lerp(FIRE, ease(0.7, 1, v) * 0.35)
  paint.color.multiplyScalar(0.75 + 0.35 * (1 - rib))
  paint.rough = 0.46
  paint.flex = v * 0.6
  paint.grain.set(u * 4, v * 3)
}

function makeBody(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(loft(NOSE, TAIL, 110, 84, (t, a, out) => skin(t, a, out)), finish(0x4a3a30, 0, 0.44), null, hide)
  // Lights along the flank, as deep fish carry them.
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (const side of [1, -1]) {
    for (let i = 0; i < 11; i++) {
      const t = 0.2 + i * 0.062
      onSkin(t, side > 0 ? -0.32 - 0.12 * Math.sin(i) : Math.PI + 0.32 + 0.12 * Math.sin(i), at, out, 0.995)
      craft.add(new THREE.SphereGeometry(0.034 - i * 0.0016, 14, 10), finish(0xffb04a, 0, 0.1, 1.7), put(at.x, at.y, at.z))
    }
  }

  // The wreck on his back: strakes from the ridge down to the flanks.
  for (let row = 0; row < 4; row++) {
    const low = 1.62 - row * 0.36
    for (const side of [1, -1]) {
      const a0 = Math.PI / 2 - side * (low - 0.42)
      const a1 = Math.PI / 2 - side * low
      strake(craft, 0.3 + row * 0.012 + (row % 2) * 0.03, 0.56, a0, a1, 1.075 - row * 0.012)
      strake(craft, 0.565, 0.8 - (3 - row) * 0.05, a0, a1, 1.085 - row * 0.012)
    }
  }
  // Ribs of the hull stand open where the planks are gone.
  for (const t of [0.31, 0.44, 0.565, 0.69]) {
    const path = Array.from({ length: 25 }, (_, i) => {
      onSkin(t, mix(-0.22, Math.PI + 0.22, i / 24), at, out, 1.12)
      return at.clone()
    })
    craft.add(sweep({ path, section: PLATE, steps: 60, width: () => 0.045, height: () => 0.04, up: v3(0, 0, 1), lids: true }), finish(0x59443a, 0.9, 0.46), null, (paint, _u, _v, p) => rusty(paint, p, 0.7))
  }
  for (const side of [1, -1]) {
    for (const [t, a, size] of [[0.375, 0.5, 0.15], [0.5, 0.47, 0.14], [0.63, 0.45, 0.115]] as const) porthole(craft, outward(t, side > 0 ? a : Math.PI - a, 1.11), size)
  }
  // The keel bent upwards like a comb.
  const crest = Array.from({ length: 20 }, (_, i) => {
    onSkin(mix(0.26, 0.83, i / 19), Math.PI / 2, at, out, 1.1)
    return at.clone()
  })
  craft.add(sweep({ path: crest, section: PLATE, steps: 50, width: () => 0.06, height: () => 0.07, up: v3(0, 1, 0), lids: true }), finish(0x59443a, 0.9, 0.46), null, (paint, _u, _v, p) => rusty(paint, p, 0.7))

  // A broken mast with what is left of its sail.
  const mast = put(0, 0.8, -0.6, -0.34, 0, 0.1)
  const planks: Paint = (paint, u, v) => {
    paint.color.multiplyScalar(0.6 + 0.5 * Math.abs(Math.sin(u * 23 + 2 * Math.sin(v * 9))))
    paint.grain.set(u * 2, v * 3)
  }
  craft.add(lathe([[0.1, 0], [0.095, 0.5], [0.085, 1.0], [0.075, 1.5], [0.05, 1.56], [0.066, 1.63], [0.03, 1.62], [0.04, 1.78], [0, 1.66]], 22), finish(0x5a3b24, 0, 0.78), mast, planks)
  craft.add(hoop(0.105, 0.016, 0.035, 30, PLATE), IRON, mast.clone().multiply(put(0, 0.52, 0)))
  craft.add(hoop(0.098, 0.016, 0.035, 30, PLATE), IRON, mast.clone().multiply(put(0, 1.22, 0)))
  craft.add(sweep({ path: [v3(-0.95, 1.3, 0.06), v3(-0.4, 1.24, 0.08), v3(0.3, 1.26, 0.08), v3(0.72, 1.3, 0.06)], steps: 24, width: t => 0.035 + 0.02 * Math.sin(Math.PI * t), lids: true }), finish(0x5a3b24, 0, 0.78), mast, planks)
  craft.add(
    webbed([0, 1, 2, 3, 4, 5, 6].map(i => {
      const x = mix(-0.9, 0.64, i / 6)
      return [v3(x, 1.24, 0.06), v3(x * 0.92 + 0.05, 1.24 - [0.86, 0.6, 0.98, 0.52, 0.8, 0.42, 0.6][i], -0.12)] as const
    }), { cut: 0.42, thick: 0.02, bow: -0.2, rows: 20 }),
    finish(0x8c7a5e, 0, 0.9), mast,
    (paint, u, v) => {
      const weave = 0.85 + 0.15 * Math.sin(u * 160)
      paint.color.multiplyScalar(weave * (1 - 0.35 * v)).lerp(new THREE.Color(0x7c2a22), line(((u * 3) % 1) - 0.5, 0.24) * 0.7)
      paint.flex = v * 0.9
    },
  )
  // The ship's wheel, still turning when nobody looks: here it hangs at the stern.
  const helm = put(0, 0.66, -1.62, 0.5, 0, 0)
  craft.add(new THREE.TorusGeometry(0.3, 0.032, 12, 48), finish(0x6a4326, 0, 0.6), helm, planks)
  craft.add(new THREE.TorusGeometry(0.235, 0.012, 8, 40), BRASS, helm)
  craft.add(lathe([[0, 0.06], [0.055, 0.05], [0.07, 0], [0.055, -0.05], [0, -0.06]], 24), BRASS, helm.clone().multiply(put(0, 0, 0, Math.PI / 2, 0, 0)))
  for (let i = 0; i < 8; i++) {
    const spoke = helm.clone().multiply(put(0, 0, 0, 0, 0, (i * TAU) / 8))
    craft.add(lathe([[0.02, 0.05], [0.016, 0.2], [0.026, 0.3], [0.018, 0.34], [0.03, 0.4], [0.026, 0.47], [0, 0.49]], 14), finish(0x6a4326, 0, 0.6), spoke, planks)
  }
  // Chain from the bow to the anchor that drags beside him.
  const run = [[0.33, 0.9], [0.4, 0.35], [0.5, -0.1], [0.6, -0.5]].map(([t, a]) => {
    onSkin(t, a, at, out, 1.17)
    return at.clone()
  })
  chain(craft, new THREE.CatmullRomCurve3(run), 0.08, 0.02, finish(0x4d5157, 1, 0.4), (paint, u, v) => paint.color.lerp(RUST, 0.6 * Math.abs(Math.sin(u * 13 + v * 5))))
  const hook = new THREE.Matrix4().makeTranslation(run[3].x + 0.05, run[3].y - 0.1, run[3].z).multiply(put(0, 0, 0, 0.5, 0.4, 0.2))
  craft.add(sweep({ path: [v3(0, 0.06, 0), v3(0, -0.6, 0)], width: () => 0.04, steps: 6, lids: true }), IRON, hook, (paint, _u, _v, p) => rusty(paint, p, 0.8))
  craft.add(sweep({ path: [v3(-0.3, -0.3, 0), v3(-0.2, -0.54, 0), v3(0, -0.64, 0), v3(0.2, -0.54, 0), v3(0.3, -0.3, 0)], width: t => 0.05 * (0.25 + Math.sin(Math.PI * t)), steps: 30, lids: true }), IRON, hook, (paint, _u, _v, p) => rusty(paint, p, 0.8))
  for (const side of [1, -1]) craft.add(gem([[0, 0.16], [0.09, 0], [0, -0.03]], 3), IRON, hook.clone().multiply(put(side * 0.31, -0.3, 0, 0, 0, side * 0.35)))
  craft.add(sweep({ path: [v3(-0.16, -0.03, 0), v3(0.16, -0.03, 0)], width: () => 0.028, steps: 4, lids: true }), finish(0x5a3b24, 0, 0.78), hook)

  // Ragged fins: tail, belly.
  craft.add(webbed(Array.from({ length: 8 }, (_, i) => {
    const a = mix(1.25, -1.25, i / 7)
    const long = [0.95, 1.12, 0.98, 1.2, 0.9, 1.1, 0.92, 0.7][i]
    return [v3(0, Math.sin(a) * 0.12, TAIL + 0.12), v3(0.03 * Math.sin(i * 3), Math.sin(a) * long * 0.92, TAIL - Math.cos(a) * long * 0.85)] as const
  }), { cut: 0.4, thick: 0.05 }), finish(0x4a3a30, 0, 0.46), null, torn)
  for (const side of [1, -1]) {
    craft.add(webbed([0, 1, 2, 3].map(i => [v3(side * 0.3, -0.5, -1.0 - i * 0.12), v3(side * (0.5 + i * 0.06), -0.86 - 0.06 * Math.sin(i * 4), -1.22 - i * 0.24)] as const), { cut: 0.35, thick: 0.04 }), finish(0x4a3a30, 0, 0.46), null, torn)
  }
  barnacles(craft, 64, 0.045, (a, b, place, away) => onSkin(0.27 + a * 0.6, (b > 0.5 ? 0 : Math.PI) + (b > 0.5 ? 1 : -1) * (((b * 2) % 1) * 1.9 - 0.7), place, away, 1.0 + (Math.abs(((b * 2) % 1) - 0.4) < 0.3 ? 0.08 : 0)))
  return craft.mesh('Badan Lentorg', material)
}

/** Upper jaw and skull; belongs to the front end of the body. */
function makeHead(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    loft(1.52, -0.1, 60, 84, (t, a, out) => {
      const reach = Math.sin(Math.PI * 0.5 * Math.min(1, t * 2.2)) ** 0.62
      const c = Math.cos(a)
      const s = Math.sin(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.72 * mix(0.6, 0.98, smooth(0, 0.9, t)) * reach
      const brow = 0.13 * Math.exp(-(((Math.abs(out.x) - 0.5) / 0.2) ** 2) - ((t - 0.5) / 0.2) ** 2)
      out.y = s > 0 ? 0.12 + s ** 0.85 * mix(0.34, 0.86, smooth(0, 0.9, t)) * reach + brow : 0.12 - Math.abs(s) ** 0.5 * 0.13
    }),
    finish(0x4a3a30, 0, 0.44), null,
    (paint, u, v, at, normal) => {
      hide(paint, u, v * 0.6, at, normal)
      const [x, z] = [at.x / 0.8, (at.z - 0.35) / 1.02]
      const rim = Math.hypot(x, z)
      const gum = ease(-0.45, -0.75, normal.y) * ease(1.04, 0.96, rim)
      paint.color.lerp(GUM, gum).lerp(MAW, gum * ease(0.85, 0.5, rim))
      paint.rough = mix(paint.rough, 0.36, gum)
    },
  )
  // One eye, long blind; where the other was, he set a porthole.
  const socket = put(0.55, 0.62, 0.94, 0.85, 0.45, -0.42)
  craft.add(lump(d => 0.24 + 0.02 * Math.sin(d.x * 9) * Math.sin(d.z * 7), 26), finish(0x33271f, 0, 0.5), put(0.52, 0.56, 0.88), hide)
  craft.add(new THREE.SphereGeometry(0.175, 40, 26), finish(0xdfe6d8, 0, 0.08, 0.35), socket.clone().multiply(put(0, 0.11, 0)), (paint, _u, _v, at) => {
    const d = Math.hypot(at.x - 0.62, at.y - 0.68, at.z - 1.1)
    paint.color.lerp(new THREE.Color(0x7f9aa0), ease(0.12, 0.06, d)).lerp(new THREE.Color(0xf5f7ec), ease(0.06, 0.02, d))
    paint.color.lerp(new THREE.Color(0x8c3030), 0.35 * ease(0.6, 0.95, Math.abs(Math.sin(at.x * 60 + 3 * Math.sin(at.y * 40)))) * ease(0.1, 0.16, d))
  })
  craft.add(new THREE.TorusGeometry(0.17, 0.045, 14, 40), finish(0x33271f, 0, 0.5), socket.clone().multiply(put(0, 0.13, 0, Math.PI / 2, 0, 0)), hide)
  porthole(craft, put(-0.56, 0.66, 0.96, 0.85, -0.45, 0.42), 0.21)
  // Spines and warts.
  for (let i = 0; i < 26; i++) {
    const a = mix(0.3, Math.PI - 0.3, (i * 0.618) % 1)
    const t = 0.25 + 0.65 * ((i * 0.37) % 1)
    const wide = mix(0.6, 0.98, smooth(0, 0.9, t))
    const at = v3(Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72 * wide, 0.12 + Math.sin(a) ** 0.85 * mix(0.34, 0.86, smooth(0, 0.9, t)), mix(1.52, -0.1, t))
    craft.add(gem([[0, 0.13], [0.022, 0.06], [0.05, 0], [0, -0.04]], 9), finish(0x6d5a48, 0, 0.5), new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), v3(Math.cos(a), Math.sin(a), -0.5).normalize()), v3(1, 1, 1).multiplyScalar(0.7 + 0.7 * ((i * 0.77) % 1))))
  }
  fangs(craft, 1)
  // The furnace far back in his throat.
  craft.add(lump(() => 1, 24), finish(0xff8a24, 0, 0.6, 1.5), put(0, -0.12, 0.12, 0, 0, 0, 0.62, 0.36, 0.12), (paint, _u, _v, at) => {
    const d = Math.hypot(at.x / 0.62, (at.y + 0.12) / 0.36)
    paint.color.lerp(MAW, ease(0.35, 1, d + 0.2 * Math.sin(at.x * 23) * Math.sin(at.y * 31)))
    paint.glow *= ease(1, 0.3, d)
  })
  return craft.mesh('Kepala Lentorg', material)
}

/** Long glassy needles that never fit between each other. */
function fangs(craft: Craft, down: 1 | -1) {
  const count = down > 0 ? 15 : 17
  for (let i = 0; i < count; i++) {
    const a = mix(-1.42, 1.42, i / (count - 1))
    const jag = Math.sin(i * 4.3 + down)
    const long = (down > 0 ? 0.34 : 0.52) * (0.62 + 0.38 * Math.abs(jag)) * (1 - 0.32 * Math.abs(a) / 1.42)
    const x = Math.sin(a) * (down > 0 ? 0.72 : 0.84)
    const z = down > 0 ? 0.36 + Math.cos(a) * 1.0 : 0.28 + Math.cos(a) * 1.28
    craft.add(
      sweep({
        path: [v3(0, 0.05, 0), v3(0.02 * jag, -long * 0.45, 0.05), v3(0.05 * jag, -long, -0.05)], steps: 18, up: v3(0, 0, 1),
        width: t => 0.048 * (1 - t) ** 0.75 + 0.0008, height: t => 0.04 * (1 - t) ** 0.75 + 0.0008,
      }),
      finish(0xe9dcc0, 0.05, 0.12), down > 0 ? put(x, 0.02, z, 0.08, a, 0) : put(x, 0.02, z, Math.PI + 0.1, -a, 0.12 * jag),
      (paint, _u, v) => {
        paint.color.lerp(new THREE.Color(0x7a4a2c), 1 - ease(0, 0.4, v)).lerp(new THREE.Color(0xffd9a0), ease(0.5, 1, v) * 0.6)
        paint.glow = ease(0.6, 1, v) * 0.25
      },
    )
  }
}

/** Underbite like a drawbridge. The origin lies in the hinge. */
function makeJaw(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    loft(1.66, -0.2, 60, 84, (t, a, out) => {
      const reach = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 1.7)) ** 2))
      const c = Math.cos(a)
      const s = Math.sin(a)
      out.x = Math.sign(c) * Math.abs(c) ** 0.7 * 0.97 * reach ** 0.85
      const bowl = 0.26 * smooth(1, 0.5, Math.abs(c) ** 0.7) * smooth(0, 0.2, t)
      out.y = s > 0 ? 0.07 * Math.min(1, s * 3) - bowl * Math.min(1, s * 2) : -(Math.abs(s) ** 0.8) * mix(0.2, 0.56, smooth(0, 0.8, t)) * reach ** 0.6
    }),
    finish(0x4a3a30, 0, 0.44), null,
    (paint, u, v, at, normal) => {
      hide(paint, u, v * 0.7, at, normal)
      const inside = ease(0.3, 0.7, normal.y)
      paint.color.lerp(GUM, inside).lerp(MAW, inside * smooth(0.25, 0.8, v))
      paint.glow = inside * smooth(0.6, 1, v) * 0.0
      paint.rough = mix(paint.rough, 0.36, inside)
    },
  )
  // Hull plate riveted under the chin, a tow ring in front.
  craft.add(
    sheet((u, v, out) => {
      const a = mix(-1.05, 1.05, u)
      const low = v * 1.3
      const r = 1.05 - 0.3 * low ** 2
      out.set(Math.sin(a) * 0.97 * r, -0.05 - 0.36 * Math.sin(low * 1.1), 0.36 + Math.cos(a) * 1.3 * r)
    }, 56, 14, (u, v) => 0.06 * Math.min(1, Math.min(u, 1 - u) * 14 + 0.2, Math.min(v, 1 - v) * 6 + 0.2)),
    finish(0x5c6b70, 0.95, 0.4), null,
    (paint, u, v, at) => {
      rusty(paint, at, 0.8)
      const rim = Math.max(ease(0.04, 0.025, Math.min(u, 1 - u)), ease(0.13, 0.08, v), ease(0.88, 0.93, v))
      paint.color.lerp(TRIM, rim)
      paint.metal = Math.max(paint.metal, rim)
    },
  )
  craft.add(new THREE.TorusGeometry(0.13, 0.028, 12, 36), IRON, put(0, -0.32, 1.68, 0.5, 0, 0))
  for (const side of [1, -1]) {
    craft.add(lathe([[0, -0.07], [0.17, -0.07], [0.2, -0.03], [0.2, 0.03], [0.17, 0.07], [0, 0.07]], 40), IRON, put(side * 1.02, 0, 0, 0, 0, Math.PI / 2), (paint, _u, _v, at) => rusty(paint, at, 0.8))
    craft.add(gem([[0, 0.07], [0.08, 0.045], [0.09, 0]], 6), BRASS, put(side * 1.09, 0, 0, 0, 0, -side * Math.PI / 2))
  }
  // Tongue.
  craft.add(sweep({ path: [v3(0, -0.12, 0), v3(0, -0.14, 0.6), v3(0, -0.06, 1.05), v3(0, 0.02, 1.25)], steps: 30, width: t => 0.34 * (1 - t ** 2.6) + 0.02, height: t => 0.09 * (1 - t * 0.6), up: v3(0, 1, 0) }), finish(0x7a2a38, 0, 0.3), null, (paint, u, v) => {
    paint.color.multiplyScalar(0.7 + 0.4 * Math.abs(Math.sin(u * TAU)))
    paint.grain.set(u * 2, v * 3)
  })
  fangs(craft, -1)
  return craft.mesh('Rahang Lentorg', material)
}

const STALK = 2.3

/** The angler's rod: modelled straight along Z, root at 0. */
function makeStalk(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    loft(0, -STALK, 60, 16, (t, a, out) => {
      const r = 0.095 * (1 - 0.72 * t) * (1 + 0.07 * Math.sin(t * 70))
      out.x = Math.cos(a) * r
      out.y = Math.sin(a) * r
    }),
    finish(0x4a3a30, 0, 0.44), null, hide,
  )
  for (const t of [0.16, 0.42, 0.66, 0.88]) craft.add(hoop(0.1 * (1 - 0.72 * t) + 0.012, 0.014, 0.034, 28, PLATE), BRASS, put(0, 0, -STALK * t, Math.PI / 2, 0, 0))
  return craft.mesh('Joran Lentorg', material)
}

/** Ship's lantern; hangs from its ring at the origin. */
function makeLantern(material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  const metal: Paint = (paint, u, v) => paint.color.multiplyScalar(0.78 + 0.26 * Math.abs(Math.sin(u * 17 + v * 11)))
  craft.add(new THREE.TorusGeometry(0.07, 0.014, 10, 30), BRASS, put(0, -0.06, 0))
  craft.add(lathe([[0, -0.12], [0.05, -0.13], [0.06, -0.17], [0.09, -0.19], [0.2, -0.27], [0.24, -0.31], [0.235, -0.34], [0.17, -0.34], [0, -0.33]], 44), BRASS, null, metal)
  craft.add(lathe([[0, -0.71], [0.2, -0.71], [0.225, -0.74], [0.21, -0.79], [0.12, -0.82], [0.05, -0.86], [0.035, -0.92], [0, -0.94]], 44), BRASS, null, metal)
  craft.add(lathe([[0.13, -0.34], [0.165, -0.42], [0.175, -0.53], [0.16, -0.64], [0.13, -0.71]], 40), finish(0xffc25a, 0, 0.06, 2.3), null, (paint, u, v) => {
    paint.color.lerp(new THREE.Color(0xff7a1a), Math.abs(v - 0.45) * 1.4)
    paint.glow *= 0.85 + 0.25 * Math.sin(u * 30 + v * 13)
  })
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    craft.add(sweep({ path: [v3(0.17, -0.33, 0), v3(0.205, -0.45, 0), v3(0.205, -0.6, 0), v3(0.175, -0.72, 0)], width: () => 0.013, steps: 14 }), BRASS, new THREE.Matrix4().makeRotationY(a), metal)
  }
  craft.add(hoop(0.21, 0.012, 0.018, 50), BRASS, put(0, -0.525, 0), metal)
  return craft.mesh('Lentera Lentorg', material)
}

/** A fin he walks on: shoulder at the origin, webbed claws at the end. */
function makePaw(side: number, material: THREE.Material): THREE.Mesh {
  const craft = new Craft(true)
  craft.add(
    sweep({ path: [v3(-side * 0.16, 0.1, 0), v3(side * 0.18, 0.0, 0.02), v3(side * 0.42, -0.26, 0.06), v3(side * 0.5, -0.56, 0.12)], steps: 34, width: t => 0.25 - 0.13 * t, height: t => 0.21 - 0.11 * t, lids: true }),
    finish(0x4a3a30, 0, 0.44), null, (paint, u, v, at, normal) => hide(paint, u, v * 0.5, at, normal),
  )
  const rays = [-0.75, -0.3, 0.15, 0.6, 1.05].map((a, i) => {
    const long = [0.46, 0.6, 0.66, 0.6, 0.44][i]
    const yaw = a
    return [v3(side * 0.48, -0.5, 0.1), v3(side * (0.5 + Math.sin(yaw) * long * 0.8), -0.78, 0.14 + Math.cos(yaw) * long)] as const
  })
  craft.add(webbed(rays, { cut: 0.34, thick: 0.06, rows: 14 }), finish(0x4a3a30, 0, 0.46), null, torn)
  for (const [, tip] of rays) {
    craft.add(sweep({ path: [v3(0, 0.02, -0.06), v3(0, 0.03, 0.04), v3(0, -0.05, 0.13)], section: ROUND, steps: 10, width: t => 0.034 * (1 - t) + 0.001 }), finish(0xcdb68c, 0.05, 0.3), new THREE.Matrix4().makeRotationY(Math.atan2(tip.x - side * 0.48, tip.z - 0.1)).setPosition(tip))
  }
  craft.add(hoop(0.2, 0.024, 0.06, 40, PLATE), IRON, put(side * 0.36, -0.16, 0.04, 0, 0, side * 0.72), (paint, _u, _v, at) => rusty(paint, at, 0.8))
  return craft.mesh(side > 0 ? 'Kaki Kiri' : 'Kaki Kanan', material)
}

const tip = new THREE.Vector3()
const lead = new THREE.Vector3()

/** Lentorg: an anglerfish grown into the wreck he sank, fishing with its lantern. */
export function createLentorg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Lentorg'
  const fish = new THREE.Group()
  fish.position.y = SPINE
  root.add(fish)
  const material = skinMaterial('hide', 1.5)
  material.ripple.set(0.05, 0, 0.05)
  const spine = new FlexBody(makeBody(material), NOSE, TAIL, 24)
  fish.add(spine.mesh)
  const head = new THREE.Group()
  head.position.z = 0.42
  head.add(makeHead(material))
  const jaw = new THREE.Group()
  jaw.position.set(0, -0.1, 0.0)
  jaw.add(makeJaw(material))
  head.add(jaw)
  fish.add(head)
  const rod = new THREE.Group()
  rod.position.set(0, 0.86, 0.5)
  const stalk = new FlexBody(makeStalk(material), 0, -STALK, 18)
  rod.add(stalk.mesh)
  head.add(rod)
  const lantern = new THREE.Group()
  lantern.add(makeLantern(material))
  root.add(lantern)
  const paws = [1, -1].map(side => {
    const paw = new THREE.Group()
    paw.position.set(side * 0.74, -0.42, 0.18)
    paw.add(makePaw(side, material))
    fish.add(paw)
    return { paw, side }
  })

  const read = createDriver()
  let walk = 0
  let gape = 0.12
  let nod = 0
  let cast = 0
  let speed = 0
  const swing = new THREE.Vector2()
  const swinging = new THREE.Vector2()
  const before = new THREE.Vector3()
  let hung = false

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, since, windup, striking } = s
    const devour = act === 'maw_devour'
    const luring = act === 'lure_swarm'
    speed = chase(speed, Math.hypot(s.ahead, s.aside), 6, dt)
    walk += dt * (1.6 + speed * 1.7) * (s.stunned > 0.5 ? 0.3 : 1)
    const stride = clamp(speed / 3, 0.12, 1)

    spine.curl(0.2, (t, out) => {
      const back = smooth(0.35, 1, t)
      out.y = Math.sin(walk * 1.1 - t * 4) * (0.02 + 0.03 * stride) * back - clamp(s.yaw * 0.016, -0.06, 0.06) * back
      out.x = 0.012 * back * Math.sin(time * 1.4) + 0.03 * s.stunned * back
    })
    spine.update()

    let open = 0.16 + 0.05 * Math.sin(time * 1.2) + 0.08 * s.rage + 0.85 * s.roar + 0.4 * s.stunned
    let lift = 0.03 * Math.sin(time * 1.2)
    let pitch = 0.02 * Math.sin(time * 1.1)
    let height = -0.04 + 0.05 * Math.sin(time * 1.5) + 0.05 * Math.abs(Math.sin(walk)) * stride
    let thrust = 0
    if (devour) {
      const shut = striking ? smooth(0.05, 0.13, since) : 0
      open = mix(0.16 + 1.05 * smooth(0, 0.45, windup), 0.0, shut)
      lift = 0.42 * smooth(0, 0.5, windup) * (1 - shut)
      pitch = -0.12 * windup * (1 - shut) + 0.14 * shut * (1 - smooth(0.2, 0.5, since))
      thrust = striking ? 0.5 * (1 - smooth(0.2, 0.5, since)) : -0.35 * windup + 0.02 * Math.sin(time * 40) * windup
    } else if (luring) {
      open = 0.3 + 0.35 * windup
      lift = 0.12 * windup
      pitch = -0.12 * windup
    } else if (act === 'dash' || act === 'attack') {
      open = striking ? 0.9 * (1 - smooth(0.16, 0.3, since)) + 0.1 : 0.2 + 0.7 * windup
      lift = open * 0.25
      pitch = striking ? 0.1 : -0.2 * windup
      thrust = striking ? 0.3 : -0.45 * windup
    } else if (act === 'slam') {
      pitch = striking ? 0.24 * (1 - smooth(0.12, 0.4, since)) : -0.5 * windup
      height += striking ? -0.32 * (1 - smooth(0.15, 0.5, since)) : 0.62 * windup
      open = 0.2 + 0.5 * windup
    } else if (act === 'barrage') {
      open = 0.2 + 0.7 * windup
      lift = 0.2 * windup
      pitch = striking ? -0.06 + 0.05 * Math.sin(time * 26) : -0.1 * windup
    }
    pitch += 0.2 * s.stunned - 0.24 * s.roar
    gape = chase(gape, open, devour && striking ? 60 : 16, dt)
    nod = chase(nod, lift + 0.24 * s.roar - 0.2 * s.stunned, devour && striking ? 40 : 12, dt)
    jaw.rotation.x = gape * 0.8
    head.rotation.set(-nod * 0.8, 0.05 * Math.sin(time * 0.7) + clamp(s.yaw * 0.04, -0.16, 0.16), 0)
    fish.rotation.x = chase(fish.rotation.x, pitch, striking ? 18 : 8, dt)
    fish.rotation.z = chase(fish.rotation.z, 0.05 * Math.sin(walk) * stride + 0.24 * s.stunned + 0.06 * Math.sin(time * 9) * s.stunned, 8, dt)
    fish.position.y = chase(fish.position.y, SPINE + height - 0.42 * s.stunned - 0.35 * s.dead, striking ? 18 : 9, dt)
    fish.position.z = chase(fish.position.z, thrust, striking ? 24 : 8, dt)

    for (const { paw, side } of paws) {
      const step = walk + (side > 0 ? 0 : Math.PI)
      const raised = act === 'slam' ? (striking ? -0.2 : 1.0 * windup) : 0
      paw.rotation.set(-Math.sin(step) * 0.4 * stride - fish.rotation.x, side * (0.2 + 0.25 * Math.cos(step) * stride), side * (Math.max(0, Math.cos(step)) * 0.3 * stride + raised + 0.05 * Math.sin(time * 1.5)))
      paw.position.y = -0.42 - (fish.position.y - SPINE) * 0.7
    }

    // The rod: bends over his face, dips with every step, is cast out to call the little lights.
    cast = chase(cast, luring ? (striking ? 0.5 + 0.4 * Math.sin(since * 14) : -0.5 * windup) : devour ? -0.55 * windup * (striking ? 0 : 1) : s.stunned * 0.7, 9, dt)
    rod.rotation.set(1.75 + 0.06 * Math.sin(time * 1.3) + 0.35 * cast, 0.08 * Math.sin(time * 0.9), 0)
    stalk.curl(0, (t, out) => {
      out.x = (0.104 + 0.03 * cast + 0.006 * Math.sin(time * 1.6 - t * 2)) * (0.25 + t)
      out.y = 0.012 * Math.sin(time * 1.1 - t * 2)
    })
    stalk.update()

    // The lantern hangs from the tip and swings with every movement.
    root.updateWorldMatrix(true, true)
    tip.copy(stalk.frames[stalk.joints].at).applyMatrix4(rod.matrixWorld)
    if (dt > 0 && hung) {
      lead.subVectors(tip, before).divideScalar(dt)
      const yaw = Math.atan2(root.matrixWorld.elements[8], root.matrixWorld.elements[10])
      const along = lead.x * Math.sin(yaw) + lead.z * Math.cos(yaw)
      const beside = lead.x * Math.cos(yaw) - lead.z * Math.sin(yaw)
      swinging.x += (-swing.x * 26 + clamp(along, -12, 12) * 3.2) * dt
      swinging.y += (-swing.y * 26 - clamp(beside, -12, 12) * 3.2) * dt
      swinging.multiplyScalar(Math.exp(-2.2 * dt))
      swing.addScaledVector(swinging, dt).clampLength(0, 1.1)
    }
    before.copy(tip)
    hung = true
    lantern.position.copy(root.worldToLocal(tip))
    lantern.rotation.set(swing.x, time * 0.2, swing.y)

    const breath = devour ? 1.4 * windup : act === 'barrage' ? windup : luring ? 1.1 * windup : 0
    material.light.set((1 + s.rage * 0.5 + breath + s.roar + 0.1 * Math.sin(time * 11) * Math.sin(time * 7)) * (1 - 0.6 * s.stunned) * (1 - s.dead), time)
    material.bend.set(-s.aside * 0.012, 0, clamp(-s.ahead, -8, 4) * 0.016 + swell(windup, 0, 0.6, 1, 2) * (devour && !striking ? 0.1 : 0))
  }

  pose('still', 0)
  return { root, lively: true, pose }
}

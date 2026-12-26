import * as THREE from 'three'
import type { WeaponSkinId } from '../types.ts'
import {
  Craft, GOLD, IRON, LEATHER, LENS, PLATE, STEEL, craftMaterial, ease, finish, gem, hoop, lathe, lightMaterial, line,
  put, sheet, sweep, v3, type Finish, type Paint,
} from './craft.ts'
import { KEEN, finishHeld, litEdge, type Held } from './held.ts'

/** The two weapons that need both arms: the greatsword of the trench and the anchor hammer. */

const TAU = Math.PI * 2
const UP = v3(0, 1, 0)
/** Turns shapes made around Y so that they point forward. */
const ahead = (z: number, scale = 1) => put(0, 0, z, Math.PI / 2, 0, 0, scale)

/** Straight handle with wound cord between two collars and a pommel at its end. */
function handle(craft: Craft, from: number, to: number, radius: number, body: Finish, trim: Finish, grip: Finish = LEATHER) {
  craft.add(sweep({ path: [v3(0, 0, from), v3(0, 0, (from + to) / 2), v3(0, 0, to)], width: () => radius, steps: 24, up: UP }), body)
  craft.add(
    sweep({ path: [v3(0, 0, from + 0.05), v3(0, 0, 0), v3(0, 0, Math.min(to, 0.42))], width: t => radius * (1.16 + 0.07 * Math.abs(Math.sin(t * 52))), steps: 110, up: UP }),
    grip, null,
    (skin, u, v) => skin.color.multiplyScalar(0.6 + 0.55 * Math.abs(Math.sin((v * 16 + u) * Math.PI))),
  )
  for (const z of [from + 0.05, Math.min(to, 0.42)]) craft.add(hoop(radius * 1.32, 0.014, 0.024, 36), trim, ahead(z))
}

/** Broad blade along +Z with a slit through its middle, from one outline; `short` makes the left half end earlier. */
function broad(from: number, to: number, half: (t: number) => number, thick: number, hole: (t: number) => number, paint: Paint, body: Finish, craft: Craft, short = 0) {
  // Two halves leave the slit open; each has a cutting edge outside and a soft one inside.
  for (const side of [1, -1]) {
    craft.add(
      sweep({
        path: Array.from({ length: 25 }, (_, i) => {
          const t = i / 24
          return v3(side * (half(t) + hole(t)) / 2, 0, from + (to - (side < 0 ? short : 0) - from) * t)
        }),
        section: KEEN, steps: 90, up: UP,
        width: t => Math.max(0.0015, (half(t) - hole(t)) / 2),
        height: t => thick * Math.min(1, (half(t) - hole(t)) * 9) * (1 - 0.45 * t) + 0.0015,
      }),
      body, null, paint,
    )
  }
}

/** Pedang Palung: a slab of night steel with the light of the deep caught in its middle. */
function abyssSword(): Held {
  const craft = new Craft()
  const deep = new THREE.Color(0x6fa0ff)
  const silver = finish(0xb9c6dc, 1, 0.24)
  handle(craft, -0.52, 0.46, 0.042, finish(0x1a2238, 0.6, 0.3), silver, finish(0x1d2c55, 0, 0.66))
  // A pearl in a claw ends the handle.
  craft.add(new THREE.SphereGeometry(0.072, 28, 20), finish(0xdfe9ff, 0.1, 0.08, 0.7), put(0, 0, -0.62))
  for (let i = 0; i < 4; i++) craft.add(sweep({ path: [v3(0.03, 0, 0.1), v3(0.082, 0, 0.04), v3(0.078, 0, -0.04), v3(0.03, 0, -0.085)], width: t => 0.016 * (1 - 0.6 * t), steps: 14 }), silver, new THREE.Matrix4().makeRotationZ((i * TAU) / 4 + TAU / 8).setPosition(0, 0, -0.62))
  // Guard: two breaking waves.
  craft.add(sweep({ path: [v3(0, 0, 0.5), v3(0.14, 0, 0.49), v3(0.28, 0, 0.55), v3(0.36, 0, 0.68), v3(0.3, 0, 0.76), v3(0.23, 0, 0.7), v3(0.26, 0, 0.64)], width: t => 0.05 * (1 - t) ** 0.6 + 0.006, height: t => 0.042 * (1 - t) ** 0.5 + 0.005, up: UP, steps: 50 }), silver, null, null, true)
  craft.add(gem([[0, -0.07], [0.05, -0.02], [0.062, 0.02], [0.04, 0.06], [0, 0.08]], 8), finish(0x6fa0ff, 0, 0.06, 1.8), ahead(0.53))
  // The blade forks: two prongs with the captured light standing between them.
  const half = (t: number) => 0.165 + 0.045 * ease(0, 0.12, t) - 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + 0.022 * ease(0.6, 0.82, t) - 0.07 * ease(0.84, 1, t) ** 1.5
  const hole = (t: number) => 0.036 * ease(0.06, 0.2, t) + 0.02 * ease(0.4, 0.8, t) + 0.083 * ease(0.8, 1, t) ** 1.6
  const edge = litEdge(0x8fb4ff, 1.5)
  broad(0.56, 2.42, half, 0.04, hole, (skin, u, v, at, normal) => {
    // Folded steel shows as currents running along the blade.
    const current = 0.5 + 0.5 * Math.sin(at.x * 46 + 5 * Math.sin(at.z * 5) + at.z * 7)
    skin.color.multiplyScalar(0.75 + 0.5 * current)
    edge(skin, u, v, at, normal)
  }, finish(0x33456e, 1, 0.24), craft, 0.24)
  // Barbs on the outside.
  for (const [z, long] of [[1.5, 0.2], [1.72, 0.16], [1.92, 0.12]] as const) for (const side of [1, -1]) {
    const x = side * 0.135
    craft.add(sweep({ path: [v3(x, 0, z), v3(x + side * long * 0.42, 0, z + long * 0.1), v3(x + side * long * 0.62, 0, z - long * 0.75)], section: KEEN, width: t => long * 0.26 * (1 - t) ** 0.7 + 0.001, height: t => 0.022 * (1 - t) + 0.001, up: UP, steps: 18 }), silver, null, litEdge(0x8fb4ff, 1.2, 0.2))
  }
  // The light itself.
  craft.add(sweep({ path: [v3(0, 0, 0.7), v3(0, 0, 1.3), v3(0, 0, 2.16)], section: LENS, width: t => 0.03 * Math.sin(Math.PI * (0.1 + 0.85 * t)) + 0.001, height: () => 0.012, up: UP, steps: 40 }), finish(0x9fc4ff, 0, 0.1, 2), null, (skin, _u, v) => { skin.glow = 1.2 + 1.2 * Math.abs(Math.sin(v * 17)); skin.color.lerp(deep, v) })
  for (let i = 0; i < 5; i++) for (const side of [1, -1]) craft.add(gem([[0, 0.013], [0.014, 0.004], [0.016, 0]], 6), finish(0xa9c8ff, 0, 0.1, 1.5), put(side * 0.088, 0.027 - i * 0.002, 0.82 + i * 0.24))
  return finishHeld('Pedang Palung', craft, 0x8fb4ff)
}

/** Pedang Lunas Karam: a piece of a wreck's keel, too heavy for anyone who has not carried it far. */
function keelSword(): Held {
  const craft = new Craft()
  const rust = new THREE.Color(0x8a4a24)
  const lead = new THREE.Color(0x7c2a22)
  const worn: Paint = (skin, _u, _v, at) => {
    const patch = ease(0, 0.8, Math.sin(at.x * 31 + at.z * 7) * Math.sin(at.z * 13 + 2) + 0.4 * Math.sin(at.x * 83 + at.z * 41))
    skin.color.lerp(rust, patch * 0.8)
    skin.metal -= patch * 0.5
    skin.rough += patch * 0.3
  }
  handle(craft, -0.54, 0.46, 0.046, finish(0x5a3b24, 0, 0.7), IRON, finish(0x3a2a1c, 0, 0.8))
  craft.add(new THREE.TorusGeometry(0.09, 0.022, 12, 32), IRON, put(0, 0, -0.63, 0, Math.PI / 2, 0), worn)
  // Cross-piece bolted on from a deck beam.
  craft.add(sweep({ path: [v3(-0.36, 0, 0.52), v3(0, 0, 0.5), v3(0.36, 0, 0.52)], section: PLATE, width: () => 0.055, height: () => 0.05, up: UP, steps: 20, lids: true }), finish(0x59443a, 0.9, 0.46), null, worn)
  for (const side of [1, -1]) craft.add(gem([[0, 0.05], [0.036, 0.03], [0.042, 0]], 6), finish(0xc98f42, 1, 0.32), put(side * 0.28, 0.05, 0.515))
  // Hull plate: straight, blunt, torn off at the end.
  const tear = (x: number) => 2.36 + 0.09 * Math.sin(x * 40) + 0.05 * Math.sin(x * 97 + 1) - 0.5 * Math.max(0, x)
  craft.add(
    sheet((u, v, out) => {
      const x = (u * 2 - 1) * (0.2 + 0.015 * Math.sin(v * 21))
      out.set(x, 0, 0.56 + (tear(x) - 0.56) * v)
    }, 40, 90, (u, v) => 0.075 * Math.min(1, Math.min(u, 1 - u) * 5 + 0.06) * Math.min(1, (1 - v) * 14 + 0.12)),
    finish(0x5c6b70, 0.95, 0.4), null,
    (skin, u, v, at, normal) => {
      const low = ease(0.02, -0.02, at.x)
      skin.color.lerp(lead, low * 0.85)
      skin.metal -= low * 0.4
      worn(skin, u, v, at, normal)
      const edge = ease(0.05, 0.012, Math.min(u, 1 - u))
      skin.color.lerp(new THREE.Color(0xffb04a), edge)
      skin.glow = edge * 1.3
      skin.metal *= 1 - edge
      for (const z of [0.98, 1.42, 1.86]) skin.color.multiplyScalar(1 - 0.5 * line(at.z - z, 0.014))
    },
  )
  for (const z of [0.93, 1.03, 1.37, 1.47, 1.81, 1.91]) for (const x of [-0.13, -0.045, 0.045, 0.13]) for (const side of [1, -1]) craft.add(new THREE.SphereGeometry(0.014, 10, 7), finish(0xb98a55, 0.95, 0.34), put(x, side * 0.037, z))
  // Portholes with somebody's light still burning behind them.
  for (const z of [1.2, 1.64]) {
    for (const side of [1, -1]) {
      craft.add(lathe([[0.066, 0], [0.088, 0.008], [0.09, 0.02], [0.07, 0.026], [0.062, 0.012]], 36), finish(0xf0ad55, 0.7, 0.3), put(0, side * 0.034, z, side > 0 ? 0 : Math.PI, 0, 0))
      craft.add(lathe([[0, 0.018], [0.04, 0.014], [0.064, 0.006]], 28), finish(0xffb04a, 0, 0.08, 1.9), put(0, side * 0.034, z, side > 0 ? 0 : Math.PI, 0, 0))
    }
  }
  // Chain around the neck.
  for (let i = 0; i < 18; i++) {
    const a = i * 0.72
    craft.add(new THREE.TorusGeometry(0.036, 0.011, 8, 16), IRON, put(Math.cos(a) * 0.08, Math.sin(a) * 0.075, 0.36 + i * 0.011, (i % 2) * 1.3, a, 0.4), worn)
  }
  return finishHeld('Pedang Lunas Karam', craft, 0xffb04a)
}

/** Pedang Taring Naga: one tooth of the dragon, set in gold by those who worshipped it. */
function fangSword(): Held {
  const craft = new Craft()
  const jade = new THREE.Color(0x46ffd8)
  const ivory = finish(0xd9c49a, 0.08, 0.24)
  handle(craft, -0.54, 0.44, 0.042, finish(0x0f5a5c, 0.3, 0.3), GOLD, finish(0x0c3c40, 0, 0.6))
  craft.add(gem([[0, -0.1], [0.05, -0.05], [0.066, 0], [0.04, 0.06], [0, 0.08]], 8), finish(0x46ffd8, 0, 0.06, 1.6), ahead(-0.64))
  craft.add(hoop(0.066, 0.014, 0.024, 36), GOLD, ahead(-0.6))
  // Guard: the crown and the antlers.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    craft.add(sheet((u, v, out) => {
      const x = u * 2 - 1
      out.set(x * 0.045 * Math.sqrt(Math.max(0, 1 - v ** 1.7)), 0.085 + 0.02 * v + 0.012 * (1 - x * x), 0.5 + v * 0.19)
    }, 10, 12, () => 0.014), GOLD, new THREE.Matrix4().makeRotationZ(a))
  }
  craft.add(lathe([[0.05, 0.4], [0.09, 0.42], [0.1, 0.46], [0.086, 0.5], [0.092, 0.54], [0.06, 0.56]], 44), GOLD, put(0, 0, 0, Math.PI / 2, 0, 0))
  craft.add(sweep({ path: [v3(0.07, 0, 0.48), v3(0.22, 0.01, 0.46), v3(0.36, 0.02, 0.56), v3(0.44, 0.02, 0.76)], width: t => 0.036 * (1 - t) ** 0.7 + 0.002, steps: 30 }), finish(0xe9dcc0, 0.05, 0.36), null, (skin, _u, v) => { skin.color.lerp(jade, ease(0.7, 1, v)); skin.glow = ease(0.7, 1, v) * 1.3 }, true)
  craft.add(sweep({ path: [v3(0.28, 0.015, 0.49), v3(0.38, 0.02, 0.46), v3(0.46, 0.02, 0.5)], width: t => 0.024 * (1 - t) ** 0.7 + 0.002, steps: 16 }), finish(0xe9dcc0, 0.05, 0.36), null, (skin, _u, v) => { skin.color.lerp(jade, ease(0.5, 1, v)); skin.glow = ease(0.6, 1, v) * 1.2 }, true)
  // The tooth: thick root in scales, long curve, serrated belly.
  craft.add(
    sweep({
      path: [v3(0, 0, 0.56), v3(-0.05, 0, 0.95), v3(-0.075, 0, 1.4), v3(-0.02, 0, 1.9), v3(0.13, 0, 2.38)],
      section: KEEN, steps: 150, up: UP,
      width: t => (0.115 + 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.5 + 0.1)) + 0.008 * Math.abs(Math.sin(t * 74)) * ease(0.06, 0.16, t)) * (1 - ease(0.62, 1, t) ** 1.5) + 0.0015,
      height: t => 0.062 * (1 - t) ** 0.6 + 0.0015,
    }),
    ivory, null,
    (skin, u, v, at) => {
      const root = ease(0.3, 0.05, v + 0.05 * Math.sin(at.x * 60))
      const scale = Math.max(0, Math.sin(at.z * 78 + Math.PI * Math.round(at.x * 24))) ** 0.6
      skin.color.lerp(new THREE.Color(0x0f6a6c), root).multiplyScalar(1 - root * 0.4 * (1 - scale)).lerp(new THREE.Color(0xb99a6a), 0.35 * ease(0.8, 0.3, v) * (1 - root))
      // Old signs run down the ridge.
      const ridge = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75))
      const sign = Math.max(line(ridge - 0.05, 0.02) * ease(0.2, 0.45, Math.abs(Math.sin(v * 58))), line(ridge, 0.012), line(Math.sin(v * 58), 0.22) * ease(0.07, 0.05, ridge)) * ease(0.24, 0.3, v) * ease(0.86, 0.78, v)
      const edge = ease(0.05, 0.005, Math.min(u, 1 - u, Math.abs(u - 0.5)))
      const glow = Math.max(sign * 1.5, edge * 1.1)
      skin.color.lerp(jade, Math.min(1, glow))
      skin.glow = glow
    },
  )
  return finishHeld('Pedang Taring Naga', craft, 0x46ffd8)
}

/** Palu Jangkar: an anchor on a shaft, its flukes still hot from the forge. */
function anchorHammer(): Held {
  const craft = new Craft()
  const ember = new THREE.Color(0xff9a3a)
  const black = finish(0x3b424d, 1, 0.36)
  handle(craft, -0.6, 1.5, 0.045, finish(0x33271f, 0, 0.6), finish(0xf0ad55, 0.7, 0.3))
  craft.add(new THREE.TorusGeometry(0.095, 0.022, 12, 36), black, put(0, 0, -0.7, 0, Math.PI / 2, 0))
  craft.add(lathe([[0, -0.09], [0.05, -0.08], [0.064, -0.03], [0.05, 0.03]], 30), finish(0xf0ad55, 0.7, 0.3), ahead(-0.56))
  for (const z of [0.62, 0.86, 1.1]) craft.add(hoop(0.052, 0.014, 0.03, 36, PLATE), finish(0xf0ad55, 0.7, 0.3), ahead(z))
  const hot: Paint = (skin, _u, v, at) => {
    const tip = Math.max(ease(0.72, 1, v), ease(0.28, 0, v))
    skin.color.multiplyScalar(0.85 + 0.2 * Math.sin(at.y * 30 + at.z * 21)).lerp(ember, tip)
    skin.glow = tip * 1.5
    skin.metal *= 1 - tip
  }
  // Shank and arms: the crown strikes first, the flukes curve back.
  craft.add(sweep({ path: [v3(0, 0, 1.2), v3(0, 0, 1.6), v3(0, 0, 1.84)], section: PLATE, width: t => 0.066 + 0.05 * t, height: t => 0.066 + 0.05 * t, up: UP, steps: 24, lids: true }), black)
  craft.add(
    sweep({ path: [v3(0, 0.6, 1.3), v3(0, 0.55, 1.52), v3(0, 0.36, 1.76), v3(0, 0, 1.88), v3(0, -0.36, 1.76), v3(0, -0.55, 1.52), v3(0, -0.6, 1.3)], section: PLATE, width: t => 0.045 + 0.075 * Math.sin(Math.PI * t), height: t => 0.035 + 0.075 * Math.sin(Math.PI * t), up: v3(1, 0, 0), steps: 80, lids: true }),
    black, null, hot,
  )
  for (const side of [1, -1]) {
    // Broad flukes.
    craft.add(
      sweep({ path: [v3(0, side * 0.5, 1.62), v3(0, side * 0.62, 1.38), v3(0, side * 0.66, 1.1)], section: KEEN, width: t => 0.17 * Math.sin(Math.PI * Math.min(1, 0.32 + 0.68 * t)) ** 0.9 + 0.002, height: t => 0.05 * (1 - t) + 0.004, up: v3(0, side, 0.35), steps: 40 }),
      black, null, (skin, u, v) => {
        const edge = Math.max(ease(0.12, 0.02, Math.min(u, 1 - u, Math.abs(u - 0.5))), ease(0.7, 1, v))
        skin.color.lerp(ember, edge)
        skin.glow = edge * 1.6
        skin.metal *= 1 - edge
      },
    )
  }
  // Striking face with a compass rose.
  craft.add(lathe([[0, 0.05], [0.12, 0.045], [0.15, 0.02], [0.155, -0.05], [0.12, -0.1]], 8), black, ahead(1.92))
  craft.add(gem([[0, 0.07], [0.05, 0.05], [0.07, 0]], 8), finish(0xffa24a, 0, 0.1, 2), ahead(1.95))
  // Wooden stock, bound in brass.
  craft.add(sweep({ path: [v3(-0.34, 0, 1.24), v3(0, 0, 1.24), v3(0.34, 0, 1.24)], width: t => 0.036 + 0.018 * Math.sin(Math.PI * t), steps: 24, lids: true }), finish(0x6a4326, 0, 0.6), null, (skin, u, v) => skin.color.multiplyScalar(0.65 + 0.45 * Math.abs(Math.sin(u * 23 + v * 7))))
  for (const x of [-0.33, -0.12, 0.12, 0.33]) craft.add(hoop(0.05, 0.012, 0.02, 30), finish(0xf0ad55, 0.7, 0.3), put(x, 0, 1.24, 0, 0, Math.PI / 2))
  // Chain wound down the shaft.
  for (let i = 0; i < 26; i++) {
    const a = i * 0.7
    craft.add(new THREE.TorusGeometry(0.034, 0.0105, 8, 16), STEEL, put(Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.66 + i * 0.017, (i % 2) * 1.4, a, 0.35))
  }
  return finishHeld('Palu Jangkar', craft, 0xffa24a)
}

const STORM = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform vec2 uState; // seconds, power
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float light = 0.;
  for (int k = 0; k < 4; k++) {
    float beat = floor(uState.x * (11. + float(k) * 4.)), seed = beat * 5.7 + float(k) * 19.;
    float x = vUv.x * 7., i = floor(x), f = fract(x);
    float path = mix(hash(i + seed), hash(mod(i + 1., 7.) + seed), f);
    float d = abs(vUv.y - path);
    light += step(hash(seed), .5) * (.012 / (d + .012) + smoothstep(.03, 0., d) * 1.6);
  }
  light *= smoothstep(0., .12, vUv.y) * smoothstep(1., .88, vUv.y);
  gl_FragColor = vec4((uColor * light + vec3(.4) * smoothstep(1.4, 2.4, light)) * uState.y, 0.);
}`

/** Palu Lonceng Badai: a temple bell with a thunderstorm shut up inside. */
function bellHammer(): Held {
  const craft = new Craft()
  const rose = new THREE.Color(0xff8fd0)
  const gold = finish(0xe6ac45, 1, 0.24)
  handle(craft, -0.6, 1.5, 0.045, finish(0x2a1348, 0.2, 0.26), gold, finish(0x4a1f6a, 0, 0.6))
  craft.add(gem([[0, -0.12], [0.05, -0.05], [0.066, 0], [0.04, 0.05], [0, 0.07]], 8), finish(0xff9ad4, 0, 0.06, 1.7), ahead(-0.66))
  for (const z of [0.66, 0.92, 1.18]) craft.add(hoop(0.054, 0.016, 0.022, 36), gold, ahead(z))
  // Two bells back to back, mouths outwards.
  const profile = [[0.05, 0.02], [0.13, 0.03], [0.17, 0.08], [0.18, 0.18], [0.2, 0.28], [0.25, 0.38], [0.3, 0.43], [0.31, 0.46], [0.27, 0.46], [0.22, 0.36], [0.17, 0.26], [0.14, 0.12]] as const
  const cast: Paint = (skin, u, v, at) => {
    const band = Math.max(line(v - 0.2, 0.018), line(v - 0.42, 0.018))
    const knob = ease(0.45, 0.9, Math.abs(Math.sin(u * TAU * 8))) * line(v - 0.3, 0.06)
    skin.color.multiplyScalar(0.72 + 0.4 * Math.max(band, knob) + 0.1 * Math.sin(at.x * 50))
    const lip = line(v - 0.6, 0.05)
    skin.color.lerp(rose, lip)
    skin.glow = lip * 1.5
    skin.metal *= 1 - lip
  }
  for (const side of [1, -1]) {
    const place = put(0, 0, 1.62, side > 0 ? 0 : Math.PI, 0, 0)
    craft.add(lathe(profile, 60), gold, place, cast)
    craft.add(new THREE.SphereGeometry(0.075, 22, 16), finish(0xffc0ea, 0, 0.1, 1.9), put(0, side * 0.4, 1.62))
    craft.add(sweep({ path: [v3(0, side * 0.1, 1.62), v3(0, side * 0.36, 1.62)], width: () => 0.016, steps: 4 }), gold)
    // Little stingers hang from the rims.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU
      craft.add(sweep({ path: [v3(Math.cos(a) * 0.29, side * 0.44, 1.62 + Math.sin(a) * 0.29), v3(Math.cos(a) * 0.33, side * 0.54, 1.62 + Math.sin(a) * 0.33), v3(Math.cos(a) * 0.3, side * 0.68, 1.62 + Math.sin(a) * 0.3)], width: t => 0.014 * (1 - 0.7 * t), steps: 16 }), finish(0x6a35b0, 0, 0.26), null, (skin, _u, v) => { skin.color.lerp(rose, v); skin.glow = v * 1.2; skin.flex = v })
    }
  }
  craft.add(hoop(0.15, 0.036, 0.05, 48, PLATE), gold, put(0, 0, 1.62), (skin, u) => skin.color.multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(u * TAU * 5))))
  // Crown at the tip.
  for (let i = 0; i < 6; i++) craft.add(sweep({ path: [v3(0.09, 0, 1.76), v3(0.15, 0, 1.84), v3(0.12, 0, 1.94), v3(0.16, 0, 2.05)], section: LENS, width: t => 0.03 * Math.sin(Math.PI * (0.25 + 0.75 * t)) + 0.001, height: t => 0.012 * (1 - t) + 0.001, steps: 18 }), gold, new THREE.Matrix4().makeRotationZ((i * TAU) / 6))
  craft.add(gem([[0, 0.12], [0.045, 0.02], [0, -0.06]], 8), finish(0xffa6dc, 0, 0.05, 2), ahead(1.94))
  const state = new THREE.Vector2(0, 1)
  const storm = lightMaterial(STORM, { uColor: { value: new THREE.Color(1.3, 0.45, 1.0) }, uState: { value: state } })
  const cages = [1, -1].map(side => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.2, 0.42, 40, 1, true), storm)
    mesh.rotation.x = side > 0 ? 0 : Math.PI
    mesh.position.set(0, side * 0.26, 1.62)
    mesh.renderOrder = 6
    return mesh
  })
  const material = craftMaterial()
  material.ripple.set(0.03, 0, 0.03)
  return finishHeld('Palu Lonceng Badai', craft, 0xff8fd0, { objects: cages, update: (_dt, time, heat) => state.set(time, Math.min(1.5, 0.3 + 0.5 * heat)) }, material)
}

export function makeSword(skin: WeaponSkinId | undefined): Held {
  switch (skin) {
    case 'skin_lentorg_sword': return keelSword()
    case 'skin_nagorg_sword': return fangSword()
    default: return abyssSword()
  }
}

export function makeHammer(skin: WeaponSkinId | undefined): Held {
  return skin === 'skin_uborg_hammer' ? bellHammer() : anchorHammer()
}

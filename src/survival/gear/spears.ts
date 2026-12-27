import * as THREE from 'three'
import { forgeTrident } from '../../character/samorg.ts'
import type { WeaponSkinId } from '../types.ts'
import {
  Craft, GOLD, LEATHER, LENS, PLATE, ROUND, SABRE, STEEL, craftMaterial, ease, finish, gem, hoop, lathe, lightMaterial, line,
  put, sheet, sweep, v3, type Finish,
} from './craft.ts'
import { KEEN, finishHeld, litEdge, type Held } from './held.ts'

const TAU = Math.PI * 2
const UP = v3(0, 1, 0)
/** Turns shapes made around Y so that they point forward. */
const ahead = (z: number, scale = 1) => put(0, 0, z, Math.PI / 2, 0, 0, scale)

interface ShaftPlan {
  body: Finish
  trim: Finish
  grip?: Finish
  /** Where the head of the weapon begins. */
  neck?: number
  radius?: number
}

/** Shaft with a wrapped grip, collars and a counterweight. */
function shaft(craft: Craft, { body, trim, grip = LEATHER, neck = 1.36, radius = 0.04 }: ShaftPlan) {
  craft.add(
    sweep({ path: [v3(0, 0, -0.66), v3(0, 0, 0.3), v3(0, 0, neck)], width: t => radius * (1 + 0.12 * Math.sin(t * Math.PI)), steps: 40, up: UP }),
    body, null,
    (skin, _u, v) => skin.color.multiplyScalar(0.85 + 0.15 * Math.sin(v * 7)),
  )
  // Cord wound around both places where the hands hold it.
  for (const [from, to] of [[-0.3, 0.26], [0.5, 0.86]] as const) {
    craft.add(
      sweep({ path: [v3(0, 0, from), v3(0, 0, (from + to) / 2), v3(0, 0, to)], width: t => radius * (1.16 + 0.05 * Math.abs(Math.sin(t * 46))) * (ease(0, 0.02, t) * ease(1, 0.98, t) * 0.2 + 0.8), steps: 92, up: UP }),
      grip, null,
      (skin, u, v) => skin.color.multiplyScalar(0.62 + 0.55 * Math.abs(Math.sin((v * 14 + u) * Math.PI))),
    )
    for (const z of [from, to]) craft.add(hoop(radius * 1.24, 0.013, 0.02, 36), trim, ahead(z))
  }
  craft.add(
    lathe([[0, -0.15], [0.012, -0.135], [0.034, -0.09], [0.058, -0.05], [0.066, -0.02], [0.058, 0.012], [0.046, 0.03], [0.054, 0.045], [0.054, 0.06], [0.044, 0.075]], 36),
    trim, ahead(-0.66),
  )
}

/** Turned socket between shaft and blade. */
function socket(craft: Craft, trim: Finish, z: number, scale = 1) {
  craft.add(
    lathe([[0.046, -0.13], [0.056, -0.125], [0.06, -0.1], [0.05, -0.085], [0.05, -0.02], [0.068, 0], [0.082, 0.02], [0.082, 0.045], [0.062, 0.06], [0.05, 0.13], [0.03, 0.2]], 40),
    trim, ahead(z, scale),
  )
}

/** A straight blade along +Z. */
function blade(from: number, to: number, half: number, thick: number, shape: (t: number) => number, steps = 48): THREE.BufferGeometry {
  return sweep({
    path: [v3(0, 0, from), v3(0, 0, (from + to) / 2), v3(0, 0, to)],
    section: KEEN,
    width: t => half * shape(t) + 0.0015,
    height: t => thick * Math.min(1, shape(t) * 1.2) * (1 - 0.55 * t) + 0.0015,
    up: UP,
    steps,
  })
}

const leaf = (t: number) => (t < 0.26 ? 0.34 + 0.66 * ease(0, 0.26, t) : (1 - ((t - 0.26) / 0.74) ** 1.7))

/** Tombak Pulsa: the plain spear, dark steel with a living edge. */
function pulseSpear(): Held {
  const craft = new Craft()
  const cyan = 0x57f7e4
  shaft(craft, { body: finish(0x22304c, 0.55, 0.3), trim: GOLD, grip: finish(0x24454f, 0, 0.7) })
  socket(craft, GOLD, 1.42)
  craft.add(blade(1.5, 2.28, 0.135, 0.036, leaf), finish(0x7f93a8, 1, 0.26), null, litEdge(cyan, 1.7))
  craft.add(gem([[0, -0.2], [0.02, -0.11], [0.026, 0], [0.017, 0.16], [0, 0.3]], 6), finish(cyan, 0, 0.1, 2), ahead(1.72))
  // Swept wings below the blade.
  craft.add(
    sweep({ path: [v3(0.05, 0, 1.46), v3(0.15, 0, 1.52), v3(0.21, 0, 1.64), v3(0.19, 0, 1.78)], section: KEEN, width: t => 0.036 * (1 - t) ** 0.7 + 0.002, height: t => 0.018 * (1 - t) + 0.002, up: UP, steps: 26 }),
    finish(0x1e8b9c, 0.5, 0.28), null, litEdge(cyan, 1, 0.3), true,
  )
  craft.add(hoop(0.105, 0.009, 0.012, 48), finish(cyan, 0, 0.15, 1.8), ahead(1.455))
  return finishHeld('Tombak Pulsa', craft, 0x2ef2d8)
}

/** Tombak Sirip Emas: a koi's tail in gold on red lacquer. */
function koiSpear(): Held {
  const craft = new Craft()
  const material = craftMaterial()
  const amber = new THREE.Color(0xffd25a)
  shaft(craft, { body: finish(0xb4231b, 0.05, 0.18), trim: GOLD, grip: finish(0x5c1512, 0, 0.62) })
  socket(craft, GOLD, 1.42)
  craft.add(blade(1.52, 2.26, 0.085, 0.034, leaf), finish(0xf0c35a, 1, 0.2), null, litEdge(0xffe27a, 1.5))
  // Tail fins: rays with thin gold between them.
  const rays = 7
  const ray = (u: number) => 0.5 + 0.5 * Math.cos(u * rays * TAU)
  craft.add(
    sheet(
      (u, v, out) => {
        const a = 0.42 + 1.62 * u
        const reach = (0.42 - 0.19 * u) * (v - 0.07 * v ** 3 * (1 - ray(u)))
        out.set(0.028 + Math.sin(a) * reach, 0.05 * Math.sin(v * Math.PI) * (u - 0.4), 1.56 + Math.cos(a) * reach)
      },
      rays * 9, 16,
      (u, v) => 0.024 * (1 - v) + 0.004 + 0.012 * ray(u) ** 4 * (1 - v * 0.6),
    ),
    finish(0xe9a93a, 0.85, 0.26), null,
    (skin, u, v) => {
      const skinHere = 1 - ray(u)
      skin.color.lerp(new THREE.Color(0xff7a2a), skinHere * 0.55 * ease(0.1, 0.7, v)).lerp(amber, ease(0.9, 0.97, v))
      skin.metal *= 1 - 0.6 * skinHere
      skin.glow = 0.3 * skinHere * v + 1.1 * ease(0.9, 0.97, v)
      skin.flex = v * 0.35
    },
    true,
  )
  // Red tassel.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    craft.add(
      sweep({
        path: [v3(0, -0.075, 1.3), v3(Math.cos(a) * 0.016, -0.16, 1.3 + Math.sin(a) * 0.016), v3(Math.cos(a) * 0.036, -0.27, 1.3 + Math.sin(a) * 0.036), v3(Math.cos(a) * 0.03, -0.4 - 0.03 * (i % 3), 1.3 + Math.sin(a) * 0.03)],
        width: t => 0.016 * (1 - 0.35 * t), steps: 14,
      }),
      finish(0xd8261f, 0, 0.7), null,
      (skin, _u, v) => {
        skin.flex = v
        skin.color.multiplyScalar(0.75 + 0.35 * v)
      },
    )
  }
  craft.add(new THREE.SphereGeometry(0.036, 18, 14), GOLD, put(0, -0.075, 1.3))
  material.ripple.set(0.035, 0, 0.02)
  return finishHeld('Tombak Sirip Emas', craft, 0xffc13a, {}, material)
}

/** Tombak Benteng Aegis: a blade of hexagon plates behind an emerald light. */
function aegisSpear(): Held {
  const craft = new Craft()
  const emerald = new THREE.Color(0x3ef2a8)
  const plate = finish(0x9fb0b8, 1, 0.28)
  shaft(craft, { body: finish(0x1f4c41, 0.5, 0.3), trim: finish(0x9aa8b6, 1, 0.3), grip: finish(0x17342d, 0, 0.66) })
  socket(craft, finish(0x9aa8b6, 1, 0.3), 1.4)
  const hexagon = (radius: number, thick: number) =>
    gem([[0, -thick], [radius * 0.72, -thick], [radius * 0.94, -thick * 0.45], [radius, 0], [radius * 0.94, thick * 0.45], [radius * 0.72, thick], [0, thick]], 6)
  for (const [z, r, t] of [[1.62, 0.185, 0.03], [1.86, 0.145, 0.026], [2.05, 0.105, 0.022]] as const) {
    craft.add(hexagon(r, t), plate, put(0, 0, z, 0, Math.PI / 6, 0), (skin, _u, _v, at) => {
      const d = Math.hypot(at.x, at.z - z) / r
      const rim = ease(0.86, 0.96, d)
      skin.color.lerp(emerald, rim)
      skin.glow = rim * 1.6
      skin.metal *= 1 - rim
    })
    for (const side of [1, -1]) craft.add(gem([[0, 0.016], [r * 0.3, 0.01], [r * 0.36, 0]], 6), finish(0x1f4c41, 0.6, 0.24), put(0, side * t, z, side > 0 ? 0 : Math.PI, Math.PI / 6, 0))
    for (const side of [1, -1]) craft.add(new THREE.SphereGeometry(r * 0.13, 16, 10), finish(0x3ef2a8, 0, 0.1, 1.8), put(0, side * (t + 0.014), z))
  }
  craft.add(blade(2.06, 2.36, 0.07, 0.026, t => (1 - t) ** 0.8), plate, null, litEdge(0x3ef2a8, 1.7))
  // Little shields guard the neck.
  for (const side of [1, -1]) {
    craft.add(hexagon(0.075, 0.014), plate, put(side * 0.2, 0, 1.76, 0, Math.PI / 6, 0), (skin, _u, _v, at) => {
      const rim = ease(0.84, 0.96, Math.hypot(at.x - side * 0.2, at.z - 1.76) / 0.075)
      skin.color.lerp(emerald, rim)
      skin.glow = rim * 1.4
    })
  }
  return finishHeld('Tombak Benteng Aegis', craft, 0x3ef2a8)
}

/** Trisula Raja Teluk: three barbed points that grow from a crown. */
function kingTrident(): Held {
  const craft = new Craft()
  const gold = finish(0xe6ac45, 1, 0.24)
  shaft(craft, { body: finish(0x7e1428, 0.1, 0.22), trim: gold, grip: finish(0x3d0d18, 0, 0.6) })
  socket(craft, gold, 1.36, 1.15)
  // An arm of gold winds around the neck.
  craft.add(
    sweep({
      path: Array.from({ length: 36 }, (_, i) => {
        const t = i / 35
        const a = t * TAU * 2.4
        const r = 0.052 + 0.02 * t
        return v3(Math.cos(a) * r, Math.sin(a) * r, 0.94 + t * 0.44)
      }),
      width: t => 0.008 + 0.016 * t, steps: 120,
    }),
    gold,
  )
  const crimson = litEdge(0xff4a68, 1.6, 0.42)
  // Middle point.
  craft.add(blade(1.48, 2.36, 0.074, 0.034, t => (t < 0.5 ? 0.42 : t < 0.62 ? 0.42 + 0.58 * ease(0.5, 0.6, t) : 1 - ((t - 0.62) / 0.38) ** 1.3)), gold, null, crimson)
  // Outer points swing out and forward, with a barb on the inside.
  craft.add(
    sweep({
      path: [v3(0.03, 0, 1.44), v3(0.15, 0, 1.46), v3(0.235, 0, 1.58), v3(0.235, 0, 1.8), v3(0.2, 0, 2.02), v3(0.185, 0, 2.2)],
      section: KEEN,
      width: t => (t < 0.6 ? 0.036 : 0.036 + 0.034 * ease(0.6, 0.68, t)) * (1 - ease(0.68, 1, t)) + 0.0015,
      height: t => 0.032 * (1 - 0.75 * t) + 0.0015, up: UP, steps: 60,
    }),
    gold, null, crimson, true,
  )
  craft.add(sweep({ path: [v3(0.18, 0, 1.98), v3(0.13, 0, 1.9), v3(0.115, 0, 1.83)], section: LENS, width: t => 0.02 * (1 - t) + 0.001, height: t => 0.014 * (1 - t) + 0.001, up: UP, steps: 10 }), gold, null, null, true)
  // Crown around the great ruby.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6
    craft.add(sweep({ path: [v3(0.075, 0, 0), v3(0.105, 0, 0.05), v3(0.1, 0, 0.12), v3(0.075, 0, 0.16)], width: t => 0.014 * (1 - t) + 0.004, steps: 12 }), gold, new THREE.Matrix4().makeRotationZ(a).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 1.4)))
  }
  craft.add(gem([[0, -0.085], [0.045, -0.05], [0.062, 0], [0.045, 0.055], [0, 0.1]], 8), finish(0xff2b4e, 0, 0.08, 1.7), ahead(1.5))
  return finishHeld('Trisula Raja Teluk', craft, 0xff3b5c)
}

const ARC = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform vec2 uState; // seconds, power
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float jag(float x, float seed) {
  float i = floor(x), f = fract(x);
  return mix(hash(i + seed), hash(i + 1. + seed), f) - .5;
}
void main() {
  float x = vUv.x, y = vUv.y - .5;
  vec3 color = vec3(0.);
  for (int k = 0; k < 3; k++) {
    // A new path twenty times a second; every arc strikes at its own moments.
    float beat = floor(uState.x * (15. + float(k) * 5.));
    float seed = beat * 7.13 + float(k) * 31.7;
    float on = step(hash(seed), .4 + .35 * uState.y);
    float path = jag(x * 9., seed) * .55 + jag(x * 23., seed + 9.) * .22;
    path *= smoothstep(0., .1, x) * smoothstep(1., .85, x);
    float d = abs(y - path);
    color += on * (uColor * .011 / (d + .012) + vec3(1.) * smoothstep(.014, .0, d) * 1.4);
  }
  color *= smoothstep(.5, .3, abs(y)) * smoothstep(0., .06, x) * smoothstep(1., .94, x);
  gl_FragColor = vec4(color * uState.y, 0.);
}`

/** Lightning that crawls along a blade; crossed planes, visible from any side. */
function arcs(from: number, to: number, wide: number, color: THREE.Color, bend = 0) {
  const state = new THREE.Vector2(0, 1)
  const material = lightMaterial(ARC, { uColor: { value: color }, uState: { value: state } })
  const meshes = [0, Math.PI / 2].map(turn => {
    const plane = new THREE.PlaneGeometry(to - from, wide, 24, 1)
    plane.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).applyMatrix4(new THREE.Matrix4().makeRotationZ(turn))
    const position = plane.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      const t = position.getZ(i) / (to - from) + 0.5
      position.setY(i, position.getY(i) + bend * t * t)
    }
    plane.translate(0, 0, (from + to) / 2)
    const mesh = new THREE.Mesh(plane, material)
    mesh.renderOrder = 6
    return mesh
  })
  return { meshes, state }
}

/** Naginata Petir Shogun: a long curved blade that never stops sparking. */
function shogunNaginata(): Held {
  const craft = new Craft()
  const gold = finish(0xe6ac45, 1, 0.22)
  shaft(craft, { body: finish(0x14161e, 0.15, 0.16), trim: gold, grip: finish(0x7a1f16, 0, 0.62) })
  // Collar, guard and the mount of the blade.
  craft.add(lathe([[0.044, 0], [0.058, 0.004], [0.06, 0.05], [0.05, 0.06], [0.05, 0.12], [0.06, 0.13], [0.06, 0.15], [0.03, 0.155]], 40), gold, ahead(1.24))
  craft.add(lathe([[0, -0.012], [0.12, -0.012], [0.132, 0], [0.12, 0.012], [0, 0.012]], 64), finish(0x1b1d26, 0.7, 0.26), put(0, 0, 1.415, Math.PI / 2, 0, 0, 0.82, 1, 1.12), (skin, _u, _v, at) => {
    const rim = ease(0.092, 0.104, Math.hypot(at.x / 0.82, at.y / 1.12))
    skin.color.lerp(new THREE.Color(gold.color), rim)
    skin.metal = Math.max(skin.metal, rim)
  })
  const path = [v3(0, 0.01, 1.42), v3(0, 0.012, 1.7), v3(0, 0.045, 2.0), v3(0, 0.125, 2.27), v3(0, 0.2, 2.42)]
  const lightning = new THREE.Color(0xffdf6a)
  craft.add(
    sweep({
      path, section: SABRE,
      width: t => 0.068 * (0.86 + 0.26 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (1 - ease(0.84, 1, t)) + 0.002,
      height: t => 0.019 * (1 - 0.5 * t) + 0.001,
      // The cutting edge looks down and forward.
      up: v3(1, 0, 0), steps: 80,
    }),
    finish(0x232733, 0.95, 0.2), null,
    (skin, u, v) => {
      // The temper line: a wavy border between dark body and bright edge.
      const across = Math.min(u, 1 - u) * 2
      const wave = 0.17 + 0.05 * Math.sin(v * 58) + 0.025 * Math.sin(v * 133)
      const bright = ease(wave + 0.05, wave - 0.03, across)
      const edge = ease(0.07, 0, across)
      skin.color.lerp(new THREE.Color(0xf4d48a), bright * 0.9).lerp(lightning, edge)
      skin.glow = edge * 1.9 + bright * 0.18
      skin.metal *= 1 - edge
      skin.rough = 0.22 - 0.04 * bright
    },
  )
  // Gold inlay near the guard.
  craft.add(sweep({ path: [v3(0, 0.035, 1.46), v3(0, 0.035, 1.62), v3(0, 0.04, 1.76)], section: LENS, width: t => 0.014 * (1 - t) + 0.002, height: () => 0.021, up: v3(1, 0, 0), steps: 14 }), gold)
  for (const [z, y] of [[1.34, -0.075], [1.3, -0.07]] as const) {
    craft.add(sweep({ path: [v3(0, -0.05, z), v3(0.02, y - 0.05, z), v3(-0.01, y - 0.16, z - 0.01), v3(0.015, y - 0.25, z)], width: t => 0.013 - 0.004 * t, steps: 18 }), finish(0xd8261f, 0, 0.6), null, (skin, _u, v) => { skin.flex = v })
  }
  const bolt = arcs(1.5, 2.44, 0.42, new THREE.Color(1.35, 0.95, 0.3), 0.18)
  return finishHeld('Naginata Petir Shogun', craft, 0xffd24c, {
    objects: bolt.meshes,
    update: (_dt, time, heat) => bolt.state.set(time, Math.min(1.6, 0.35 + 0.5 * heat)),
  })
}

/** Sabit Gerhana: a new moon carried on a pole, with the eclipse between its horns. */
function eclipseGlaive(): Held {
  const craft = new Craft()
  const cyan = new THREE.Color(0x35e6ff)
  const magenta = new THREE.Color(0xff3cba)
  const night = finish(0x161d33, 0.75, 0.24)
  shaft(craft, { body: finish(0x18233a, 0.6, 0.28), trim: finish(0x5f6c8c, 1, 0.25), grip: finish(0x10182a, 0, 0.6) })
  socket(craft, finish(0x5f6c8c, 1, 0.25), 1.4)
  const moon = (radius: number, open: number, half: number, z: number, flip: number) => {
    const span = Math.PI - open
    return sweep({
      path: Array.from({ length: 41 }, (_, i) => {
        const a = -span + (i / 40) * span * 2
        return v3(Math.sin(a) * radius, 0, z - Math.cos(a) * radius * flip)
      }),
      section: KEEN,
      width: t => half * Math.sin(Math.PI * t) ** 0.8 + 0.0015,
      height: t => 0.027 * Math.sin(Math.PI * t) ** 0.6 + 0.0015,
      up: UP, steps: 110,
    })
  }
  const paint = (skin: { color: THREE.Color; glow: number; metal: number }, u: number, v: number) => {
    const one = ease(0.1, 0.01, Math.min(u, 1 - u))
    const two = ease(0.1, 0.01, Math.abs(u - 0.5))
    const fade = 0.5 + 0.5 * Math.sin(Math.PI * v)
    skin.color.lerp(cyan, one).lerp(magenta, two)
    skin.glow = (one * 1.8 + two * 1.6) * fade
    skin.metal *= 1 - Math.max(one, two)
  }
  craft.add(moon(0.31, 0.62, 0.088, 1.9, 1), night, null, paint)
  craft.add(moon(0.15, 1.35, 0.036, 1.5, -1), night, null, paint)
  craft.add(blade(1.5, 1.76, 0.045, 0.026, t => 1 - 0.5 * t), night, null, paint)
  // The covered sun hangs between the horns.
  const orb = new Craft()
  orb.add(new THREE.SphereGeometry(0.082, 32, 20), finish(0x05060b, 0.1, 0.5))
  orb.add(hoop(0.105, 0.006, 0.006, 64), finish(0xd9f6ff, 0, 0.1, 2.2))
  const material = craftMaterial()
  const sun = orb.mesh('Gerhana', material)
  sun.position.set(0, 0, 1.93)
  return finishHeld('Sabit Gerhana Eclipse', craft, 0x2ee6ff, {
    objects: [sun],
    update(_dt, time, heat) {
      material.light.set(heat, time)
      sun.rotation.set(0.5 + 0.3 * Math.sin(time * 1.1), 0, time * 0.7)
      sun.position.z = 1.93 + 0.012 * Math.sin(time * 2.3)
    },
  })
}

/** Tombak Overlord: two black arms twist around a burning heart. */
function overlordLance(): Held {
  const craft = new Craft()
  const gold = finish(0xe6ac45, 1, 0.24)
  const crimson = new THREE.Color(0xff2448)
  const abyss = finish(0x1d1522, 0.55, 0.26)
  shaft(craft, { body: finish(0x1c1824, 0.45, 0.28), trim: gold, grip: finish(0x47101c, 0, 0.6) })
  socket(craft, gold, 1.36, 1.1)
  for (const start of [0, Math.PI]) {
    craft.add(
      sweep({
        path: Array.from({ length: 56 }, (_, i) => {
          const t = i / 55
          const a = start + t * TAU * 1.65
          const r = 0.105 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.9 + 0.004
          return v3(Math.cos(a) * r, Math.sin(a) * r, 1.42 + t * 0.92)
        }),
        width: t => 0.052 * (1 - t) ** 0.8 + 0.003, steps: 150,
      }),
      abyss, null,
      (skin, u, v) => {
        // Suckers glow on the inner side.
        const cup = ease(0.35, 0.75, Math.sin(v * 92)) * line(u - 0.5, 0.17) * ease(0.95, 0.75, v)
        skin.color.multiplyScalar(0.8 + 0.5 * v).lerp(crimson, Math.max(cup, ease(0.8, 1, v) * 0.7))
        skin.glow = cup * 1.7 + ease(0.8, 1, v) * 0.9
        skin.metal *= 1 - cup
      },
    )
  }
  craft.add(gem([[0, -0.3], [0.03, -0.18], [0.052, 0], [0.03, 0.28], [0, 0.5]], 6), finish(0xff2448, 0, 0.08, 2), ahead(1.84))
  // Crown of thorns below the blade.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU
    craft.add(
      sweep({ path: [v3(0.065, 0, 0), v3(0.135, 0, 0.015), v3(0.18, 0, 0.09), v3(0.17, 0, 0.19)], width: t => 0.02 * (1 - t) + 0.002, steps: 20 }),
      i % 2 ? abyss : gold, new THREE.Matrix4().makeRotationZ(a).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 1.37)),
    )
  }
  craft.add(hoop(0.075, 0.02, 0.026, 48, PLATE), gold, ahead(1.39))
  for (const z of [1.02, 1.12]) craft.add(hoop(0.05, 0.012, 0.016, 40, ROUND), STEEL, ahead(z))
  return finishHeld('Tombak Overlord Abyssal', craft, 0xff224b)
}

/** Trisula Samorg: the king's own weapon, forged down to the size of a diver. */
function drownedTrident(): Held {
  const craft = new Craft()
  forgeTrident(craft, put(0, 0, 0.02, Math.PI / 2, 0, 0, 0.96))
  // The water it lay in has not let go of it.
  for (const [z, r] of [[1.0, 0.1], [1.12, 0.13]] as const) craft.add(hoop(r, 0.006, 0.01, 48), finish(0x9fc4ff, 0, 0.15, 1.9), ahead(z))
  return finishHeld('Trisula Samorg', craft, 0x9fc4ff)
}

export function makeSpear(skin: WeaponSkinId | undefined): Held {
  switch (skin) {
    case 'skin_koiorg_spear': return koiSpear()
    case 'skin_penyorg_spear': return aegisSpear()
    case 'skin_gurtorg_spear': return kingTrident()
    case 'skin_rage_koiorg_spear': return shogunNaginata()
    case 'skin_rage_mantorg_spear': return eclipseGlaive()
    case 'skin_rage_gurtorg_spear': return overlordLance()
    case 'skin_samorg_spear': return drownedTrident()
    default: return pulseSpear()
  }
}

import * as THREE from 'three'
import { chain, glassMaterial } from '../../character/deep.ts'
import { scallop, scallopPaint } from '../../character/kudorg.ts'
import {
  BRASS, Craft, GOLD, IRON, LENS, PEARL, PLATE, craftMaterial, ease, finish, gem, hoop, lathe, line, put, sheet, sweep, v3, type Paint,
} from './craft.ts'
import { createSway, onBody, piece, type Piece } from './piece.ts'

/** What the rulers of the trench leave behind. */

const TAU = Math.PI * 2
const rad = THREE.MathUtils.degToRad
/** Radius of the helmet, and where its middle lies below the head's socket. */
const HELMET = 0.91

function onHelmet(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const inner = piece(name, ...children)
  inner.position.set(0, -0.86, -0.04)
  return piece(`${name}-socket`, inner)
}

// --- Bahu Rahang Hiorg ----------------------------------------------------------

/** A shark's jaws, wired open over an iron shoulder plate. */
export function sharkPauldron(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const seat = put(0.27, -0.02, 0.02, 0, 0, -0.14)
  const on = (m: THREE.Matrix4) => seat.clone().multiply(m)
  const hide = new THREE.Color(0x3d6478)
  const pale = new THREE.Color(0xd9e4e2)
  const cyan = new THREE.Color(0x4fd6ff)
  for (const [r, from, to, reach, y] of [[0.3, 84, 128, 60, -0.12], [0.33, 58, 106, 70, -0.06], [0.355, 4, 82, 86, 0]] as const) {
    craft.add(
      sheet((u, v, out) => {
        const round = rad(-reach + 2 * reach * u)
        const a = rad(from + (to - from) * v)
        out.set(Math.sin(a) * Math.cos(round) * r, Math.cos(a) * r, Math.sin(round) * Math.sin(a) * r * 1.08)
      }, 40, 16, (u, v) => 0.03 * ease(0, 0.05, u) * ease(1, 0.95, u) * ease(0, 0.06, v) + 0.006),
      finish(0x4a5866, 0.9, 0.36), on(put(0, y, 0)),
      (skin, u, v) => {
        const stripe = ease(0.45, 0.75, Math.abs(Math.sin(u * 13 + Math.sin(v * 5) * 0.7)))
        const rim = Math.max(ease(0.9, 0.95, v), ease(0.03, 0.015, u), ease(0.97, 0.985, u))
        skin.color.lerp(hide, 0.75).multiplyScalar(1 - 0.5 * stripe).multiplyScalar(0.45 + 0.55 * ease(0, 0.3, v)).lerp(new THREE.Color(0xc9a05a), rim)
        skin.metal = 0.45 + 0.5 * rim
      },
    )
  }
  // Two jaws gape outwards from the shoulder.
  const tangent = new THREE.Vector3()
  for (const upper of [true, false]) {
    const side = upper ? 1 : -1
    const size = upper ? 1 : 0.86
    const bow = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
      const a = rad(-112 + (224 * i) / 12)
      return v3(0.2 + Math.cos(a) * 0.28 * size, 0.13 + side * (0.05 + 0.2 * Math.max(0, Math.cos(a) + 0.4)), Math.sin(a) * 0.27 * size)
    }))
    craft.add(sweep({ path: bow, steps: 70, up: v3(0, 1, 0), width: t => 0.045 + 0.018 * Math.sin(Math.PI * t), height: t => 0.04 + 0.018 * Math.sin(Math.PI * t), lids: true }), finish(0xe8dcc2, 0.02, 0.4), on(put(0, 0.06, 0)), (skin, u, v) => skin.color.multiplyScalar(0.78 + 0.22 * Math.sin(v * 46 + u * 9)))
    for (const [count, long, back] of [[17, 0.13, 0], [14, 0.09, 0.035]] as const) {
      for (let i = 0; i < count; i++) {
        const t = 0.06 + (0.88 * i) / (count - 1)
        const p = bow.getPointAt(t)
        bow.getTangentAt(t, tangent)
        const inward = v3(-tangent.z, 0, tangent.x).multiplyScalar(Math.sign(-tangent.z * (0.2 - p.x) + tangent.x * -p.z) || 1)
        const reach = long * (0.6 + 0.4 * Math.sin(Math.PI * t))
        const foot = p.clone().addScaledVector(inward, 0.012 + back)
        const tip = foot.clone().add(v3(0, -side * reach, 0)).addScaledVector(inward, reach * 0.3)
        craft.add(sweep({ path: [foot, foot.clone().lerp(tip, 0.55).addScaledVector(inward, -0.008), tip], section: LENS, up: inward, steps: 9, width: k => 0.032 * (1 - k) ** 0.75 + 0.001, height: k => 0.013 * (1 - 0.7 * k) }), PEARL, on(put(0, 0.06, 0)), (skin, _u, v) => skin.color.lerp(new THREE.Color(0x9a5a3a), 1 - ease(0, 0.35, v)))
      }
    }
  }
  for (const z of [-0.26, 0.26]) {
    craft.add(new THREE.SphereGeometry(0.05, 20, 14), IRON, on(put(0.1, 0.19, z)))
    craft.add(new THREE.SphereGeometry(0.024, 14, 10), finish(0x4fd6ff, 0, 0.1, 1.7), on(put(0.1, 0.2, z + Math.sign(z) * 0.04)))
  }
  // A fin crowns the plate.
  craft.add(sheet((u, v, out) => {
    const lean = 0.3 * v * v
    out.set(0.02 + 0.04 * v, 0.33 + v * 0.34 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.15)) ** 0.8, 0.2 - 0.42 * u - lean * (1 - 0.4 * u))
  }, 30, 16, (u, v) => 0.045 * (1 - v) * Math.sin(Math.PI * Math.min(1, u + 0.05)) + 0.006), finish(0x3d6478, 0.1, 0.36), on(put(0, 0, 0)), (skin, u, v) => {
    const rim = ease(0.9, 0.98, v)
    skin.color.multiplyScalar(0.7 + 0.5 * v).lerp(pale, 0.25 * ease(0.3, 0, v)).lerp(cyan, rim)
    skin.glow = rim * 1.2
    void u
  })
  const mesh = craft.mesh('Rahang', material)
  return {
    root: onBody('shoulder', 'Bahu Rahang Hiorg', mesh),
    shoulder: true,
    update({ time }) { material.light.set(0.85 + 0.35 * Math.sin(time * 1.9), time) },
  }
}

// --- Tudung Ubur-Ubur -------------------------------------------------------------

/** A living bell on the helmet; its tentacles drift behind the wearer. */
export function jellyHood(): Piece {
  const sway = createSway(1.5)
  const material = craftMaterial()
  material.ripple.set(0.05, 0, 0.05)
  const glass = glassMaterial(0.3)
  const pink = new THREE.Color(0xff9ad8)
  const violet = new THREE.Color(0x5a2bb4)
  const tilt = new THREE.Matrix4().makeRotationX(-0.2).multiply(put(0, 0.1, -0.02))
  const at = (m: THREE.Matrix4) => tilt.clone().multiply(m)
  /** The bell's outline, from its top to the scalloped hem. */
  const bell = (u: number, v: number, out: THREE.Vector3, lift = 0) => {
    const a = v * rad(70)
    const flare = 0.07 * ease(0.75, 1, v)
    const scallops = 0.035 * Math.cos(u * TAU * 12) * ease(0.8, 1, v)
    const r = HELMET + 0.1 + 0.08 * Math.sin(Math.PI * v) + lift
    out.set(Math.sin(a) * (r + flare) * Math.cos(u * TAU), Math.cos(a) * r * 1.1 + scallops, Math.sin(a) * (r + flare) * Math.sin(u * TAU))
  }
  const dome = new Craft()
  dome.add(sheet((u, v, out) => bell(u, v, out), 96, 26, () => 0.012), finish(0x8a4be0, 0, 0.08), tilt, (skin, u, v) => {
    const vein = line(((u * 12) % 1) - 0.5, 0.07) * ease(0.05, 0.3, v)
    skin.color.lerp(pink, ease(0.55, 1, v) * 0.8 + vein * 0.4)
    skin.glow = 0.2 + 0.5 * ease(0.8, 1, v) + 0.35 * vein
  })
  const shell = dome.mesh('Lonceng', glass)
  shell.castShadow = false
  shell.renderOrder = 4
  const craft = new Craft()
  // Golden ribs, the hem and a crown of leaves.
  for (let i = 0; i < 12; i++) {
    const p = Array.from({ length: 14 }, (_, k) => { const q = v3(0, 0, 0); bell((i + 0.5) / 12, 0.12 + 0.86 * (k / 13), q, 0.012); return q })
    craft.add(sweep({ path: p, width: t => 0.012 + 0.012 * Math.sin(Math.PI * t), steps: 30 }), GOLD, tilt)
    const end = p[13]
    craft.add(new THREE.SphereGeometry(0.034, 14, 10), finish(0xffa6de, 0, 0.1, 1.6), at(put(end.x, end.y - 0.03, end.z)))
  }
  const crown = HELMET * 1.1 + 0.12
  craft.add(lathe([[0.17, -0.03], [0.19, 0], [0.16, 0.035], [0.09, 0.06], [0.05, 0.1]], 48), GOLD, at(put(0, crown, 0)))
  craft.add(gem([[0, -0.02], [0.05, 0.05], [0.062, 0.11], [0.03, 0.2], [0, 0.27]], 8), finish(0xff9ad8, 0, 0.05, 1.7), at(put(0, crown + 0.07, 0)))
  for (let i = 0; i < 6; i++) craft.add(sweep({ path: [v3(0.14, 0, 0), v3(0.24, 0.05, 0), v3(0.25, 0.17, 0), v3(0.19, 0.25, 0)], section: LENS, width: t => 0.045 * Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.001, height: t => 0.014 * (1 - t) + 0.001, up: v3(0, 0, 1), steps: 18 }), GOLD, at(put(0, crown, 0, 0, (i / 6) * TAU, 0)))
  // Tentacles: none in front of the window.
  for (let i = 0; i < 13; i++) {
    const a = rad(-205 + (230 * i) / 12)
    const root = v3(Math.cos(a) * 0.98, 0.4, Math.sin(a) * 0.98 - 0.08)
    const long = 0.75 + 0.45 * Math.abs(Math.sin(i * 2.3)) + 0.3 * Math.max(0, -Math.sin(a))
    const wide = i % 3 === 1
    const out = v3(Math.cos(a), 0, Math.sin(a))
    const path = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8
      return root.clone().addScaledVector(out, 0.1 * Math.sin(t * 5 + i) * t + 0.12 * t).add(v3(0, -long * t, -0.22 * t * t))
    })
    craft.add(
      sweep({ path, up: out, section: wide ? LENS : undefined, steps: 44, width: t => (wide ? 0.05 * (1 + 0.35 * Math.sin(t * 34)) : 0.018) * (1 - 0.75 * t) + 0.002, height: t => (wide ? 0.012 : 0.018) * (1 - 0.75 * t) + 0.002 }),
      finish(0x8b45d8, 0, 0.24), null,
      (skin, _u, v) => { skin.color.lerp(violet, 0.5 * (1 - v)).lerp(pink, ease(0.3, 1, v)); skin.glow = 0.25 + 0.75 * v; skin.flex = v ** 1.4 },
    )
  }
  const mesh = craft.mesh('Tentakel', material)
  return {
    root: onHelmet('Tudung Ubur-Ubur', mesh, shell),
    update(wear) {
      sway.follow(wear, material.bend)
      material.light.set(0.9 + 0.35 * Math.sin(wear.time * 1.7), wear.time)
      glass.light.set(0.9 + 0.4 * Math.sin(wear.time * 1.7), wear.time)
      const pump = Math.max(0, Math.sin(wear.time * 1.7)) ** 3
      shell.scale.set(1 + 0.02 * pump, 1 - 0.015 * pump, 1 + 0.02 * pump)
    },
  }
}

// --- Lentera Kapal Karam --------------------------------------------------------------

/** Four ship's lanterns that sail around the wearer on their own. */
export function wreckLanterns(): Piece {
  const material = craftMaterial()
  const amber = new THREE.Color(0xffb04a)
  const orbit = piece('Orbit')
  const lanterns = [0, 1, 2, 3].map(() => {
    const craft = new Craft()
    craft.add(lathe([[0, -0.21], [0.09, -0.2], [0.115, -0.17], [0.1, -0.135], [0.06, -0.13]], 8), BRASS)
    craft.add(lathe([[0.085, 0.11], [0.125, 0.12], [0.1, 0.17], [0.045, 0.2], [0.04, 0.23], [0, 0.24]], 8), BRASS)
    craft.add(lathe([[0, -0.13], [0.07, -0.13], [0.088, 0], [0.07, 0.12], [0, 0.12]], 24), finish(0xffb257, 0, 0.08, 1.2), null, (skin, _u, _v, p) => { skin.glow = 0.8 + 1.3 * ease(0.12, 0, Math.abs(p.y + 0.02)); skin.color.lerp(new THREE.Color(0xfff0c8), ease(0.1, 0, Math.abs(p.y + 0.02)) * 0.7) })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      const [c, s] = [Math.cos(a), Math.sin(a)]
      craft.add(sweep({ path: [v3(c * 0.09, -0.15, s * 0.09), v3(c * 0.112, 0, s * 0.112), v3(c * 0.09, 0.13, s * 0.09)], width: () => 0.0095, steps: 12 }), BRASS)
    }
    craft.add(hoop(0.112, 0.009, 0.012, 40), BRASS)
    craft.add(new THREE.TorusGeometry(0.05, 0.011, 8, 24), IRON, put(0, 0.285, 0))
    // A rag of sail trails below.
    craft.add(sheet((u, v, out) => out.set((u - 0.5) * 0.12 * (1 - 0.6 * v), -0.2 - 0.28 * v + 0.02 * Math.sin(u * 14) * v, 0.02 * Math.sin(v * 7)), 8, 14, () => 0.004), finish(0x6b3327, 0, 0.8), null, (skin, _u, v) => { skin.flex = v; skin.color.lerp(amber, 0.25 * (1 - v)) })
    const mesh = craft.mesh('Lentera', material)
    orbit.add(mesh)
    return mesh
  })
  const ring = new Craft()
  const circle = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => v3(Math.cos((i / 40) * TAU) * 1.28, 0.33 + 0.035 * Math.cos((i / 40) * TAU * 4), Math.sin((i / 40) * TAU) * 1.28)), true)
  chain(ring, circle, 0.05, 0.0125, BRASS)
  const links = ring.mesh('Rantai', material)
  orbit.add(links)
  orbit.position.set(0, 1.55, 0)
  orbit.rotation.set(rad(9), 0, rad(-5))
  return {
    root: onBody('aura', 'Lentera Kapal Karam', orbit),
    update({ dt, time, ahead, aside }) {
      const turn = time * 0.16
      links.rotation.y = -turn * TAU
      lanterns.forEach((mesh, i) => {
        const a = (turn + i / 4) * TAU
        mesh.position.set(Math.cos(a) * 1.28, 0.03 * Math.sin(time * 1.8 + i * 1.7), Math.sin(a) * 1.28)
        const k = 1 - Math.exp(-6 * Math.min(dt, 0.05))
        mesh.rotation.x += (0.14 * Math.sin(time * 1.5 + i) + THREE.MathUtils.clamp(ahead * 0.06, -0.5, 0.5) - mesh.rotation.x) * k
        mesh.rotation.z += (0.12 * Math.cos(time * 1.3 + i * 2) - THREE.MathUtils.clamp(aside * 0.06, -0.5, 0.5) - mesh.rotation.z) * k
        mesh.rotation.y = time * 0.4 + i
      })
      material.light.set(0.95 + 0.12 * Math.sin(time * 11) * Math.sin(time * 7.3) + 0.1 * Math.sin(time * 2.1), time)
    },
  }
}

// --- Perisai Kerang Ksatria ---------------------------------------------------------------

/** The knight's scallop, worn over two crossed coral lances. */
export function scallopShield(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const coral = new THREE.Color(0xff7a5c)
  const place = put(0, 0.34, -0.52, 0.04, Math.PI, 0)
  const on = (m: THREE.Matrix4) => place.clone().multiply(m)
  craft.add(scallop(1.22, 13), finish(0xf0dcc0, 0.15, 0.24), place, scallopPaint)
  // Rim of gold along the shell's edge, and its hinge.
  craft.add(lathe([[0, 0.06], [0.07, 0.054], [0.105, 0.03], [0.12, 0], [0.12, -0.03]], 40), GOLD, on(put(0, 0.1, 0.12, Math.PI / 2, 0, 0)))
  craft.add(new THREE.SphereGeometry(0.075, 26, 18), finish(0xffe9dc, 0.1, 0.06, 0.55), on(put(0, 0.1, 0.18)))
  craft.add(sweep({ path: [v3(-0.24, 0.02, 0.02), v3(0, -0.04, 0.05), v3(0.24, 0.02, 0.02)], section: PLATE, width: t => 0.05 + 0.03 * Math.sin(Math.PI * t), height: () => 0.05, up: v3(0, 0, 1), steps: 20, lids: true }), GOLD, place)
  const twist: Paint = (skin, u, v) => {
    const band = 0.5 + 0.5 * Math.sin((u + v * 9) * TAU)
    skin.color.lerp(new THREE.Color(0x6a1620), 0.6 * band)
    const hot = ease(0.86, 1, v)
    skin.color.lerp(coral, hot)
    skin.glow = hot * 1.4
  }
  for (const side of [1, -1]) {
    const lance = on(put(side * 0.12, 0.8, 0.02 - 0.06 * side, 0, 0, side * 1.02, 1.15))
    craft.add(sweep({ path: [v3(0, -0.82, 0), v3(0, 0.2, 0), v3(0, 1.12, 0)], width: t => (t < 0.62 ? 0.026 : 0.05 * (1 - (t - 0.62) / 0.38) ** 0.8 + 0.002), steps: 90, up: v3(0, 0, 1) }), finish(0xe24a36, 0.05, 0.32), lance, twist)
    craft.add(lathe([[0.026, -0.05], [0.1, -0.035], [0.115, 0], [0.07, 0.05], [0.04, 0.09]], 32), GOLD, lance.clone().multiply(put(0, 0.36, 0)))
    craft.add(new THREE.SphereGeometry(0.045, 18, 12), GOLD, lance.clone().multiply(put(0, -0.84, 0)))
    // A pennant below each point.
    craft.add(sheet((u, v, out) => out.set(side * (0.03 + 0.3 * v), 0.62 - 0.17 * u * (1 - 0.75 * v) - 0.06 * v, -0.03 + 0.03 * Math.sin(v * 7 + u)), 8, 20, () => 0.005), finish(0xc02a38, 0, 0.6), lance.clone(), (skin, u, v) => { skin.flex = v; if (Math.min(u, 1 - u) < 0.12 || v > 0.93) { skin.color.set(GOLD.color); skin.metal = 0.8 } })
  }
  const mesh = craft.mesh('Perisai', material)
  const sway = createSway(0.8)
  return {
    root: onBody('back', 'Perisai Kerang Ksatria', mesh),
    update(wear) {
      sway.follow(wear, material.bend)
      material.light.set(0.85 + 0.3 * Math.sin(wear.time * 1.5), wear.time)
    },
  }
}

// --- Tanduk Naga Samudra -------------------------------------------------------------------

/** Antlers, a golden diadem and the whiskers of the dragon. */
export function dragonHorns(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  material.ripple.set(0.04, 0.05, 0)
  const sway = createSway(1.4)
  const jade = new THREE.Color(0x46ffd8)
  const bone = finish(0xe9dabb, 0.05, 0.34)
  const horn: Paint = (skin, u, v) => {
    const tip = ease(0.72, 1, v)
    skin.color.multiplyScalar(0.68 + 0.3 * v + 0.1 * Math.sin(v * 70)).lerp(jade, tip)
    skin.glow = tip * 1.3
    void u
  }
  // Main beam and three tines on each side.
  const beam = [v3(0.42, 0.78, 0.12), v3(0.62, 1.06, 0.02), v3(0.86, 1.3, -0.16), v3(0.92, 1.62, -0.36), v3(0.78, 1.92, -0.44)]
  craft.add(sweep({ path: beam, width: t => 0.085 * (1 - t) ** 0.7 + 0.006, steps: 60 }), bone, null, horn, true)
  for (const [path, size] of [
    [[v3(0.6, 1.03, 0.03), v3(0.72, 1.14, 0.2), v3(0.7, 1.34, 0.34)], 0.052],
    [[v3(0.84, 1.28, -0.14), v3(1.04, 1.36, -0.08), v3(1.16, 1.56, -0.04)], 0.048],
    [[v3(0.92, 1.56, -0.32), v3(1.06, 1.7, -0.42), v3(1.08, 1.9, -0.52)], 0.038],
  ] as const) craft.add(sweep({ path: [...path], width: t => size * (1 - t) ** 0.7 + 0.004, steps: 26 }), bone, null, horn, true)
  craft.add(hoop(0.1, 0.024, 0.032, 40), GOLD, put(0.45, 0.81, 0.11, 0.1, 0, -0.62), null, true)
  // Diadem with rising flames of gold.
  const seat = new THREE.Matrix4().makeRotationX(-0.17).multiply(put(0, 0.66, 0))
  craft.add(lathe([[0.62, -0.05], [0.665, -0.055], [0.685, -0.03], [0.685, 0.03], [0.665, 0.055], [0.62, 0.05]], 120), GOLD, seat, (skin, u, v) => {
    if (v > 0.3 && v < 0.7) skin.color.multiplyScalar(0.55 + 0.45 * Math.abs(Math.sin(u * TAU * 18)))
  })
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.27
    const tall = 0.42 - 0.055 * Math.abs(i - 4)
    craft.add(sheet((u, v, out) => {
      const x = u * 2 - 1
      out.set(x * 0.085 * Math.sin(Math.PI * Math.min(1, 0.32 + 0.68 * v)) + 0.02 * Math.sin(v * 5), v * tall, 0.675 - 0.12 * v * v + 0.02 * (1 - x * x))
    }, 12, 18, () => 0.018), GOLD, seat.clone().multiply(new THREE.Matrix4().makeRotationY(a)), (skin, u, v) => {
      const eye = ease(0.2, 0.1, Math.hypot((u - 0.5) * 1.1, (v - 0.36) * 1.3))
      skin.color.multiplyScalar(0.7 + 0.4 * v).lerp(jade, eye)
      skin.glow = eye * 1.3
      skin.metal = 1 - eye
    })
  }
  craft.add(gem([[0, -0.1], [0.06, -0.05], [0.082, 0.01], [0.05, 0.08], [0, 0.12]], 8), finish(0x46ffd8, 0, 0.05, 1.7), seat.clone().multiply(put(0, 0.12, 0.72, 0, 0, 0, 1, 1, 0.6)))
  // Scales and fins run down the back of the helmet.
  for (let i = 0; i < 8; i++) {
    const a = rad(100 + i * 15)
    const size = 0.34 * Math.sin(Math.PI * (0.25 + 0.7 * (i / 8)))
    const foot = v3(0, Math.sin(a) * HELMET, Math.cos(a) * HELMET)
    const out = foot.clone().normalize()
    const back = v3(0, Math.cos(a), -Math.sin(a))
    craft.add(sweep({ path: [foot.clone().addScaledVector(out, -0.03), foot.clone().addScaledVector(out, size * 0.6).addScaledVector(back, size * 0.25), foot.clone().addScaledVector(out, size).addScaledVector(back, size * 0.8)], section: LENS, up: v3(1, 0, 0), turn: () => Math.PI / 2, width: t => size * 0.36 * (1 - t) ** 0.8 + 0.002, height: t => 0.03 * (1 - t) + 0.002, steps: 20 }), finish(0x0f7f7c, 0.15, 0.26), null, (skin, _u, v) => { skin.color.lerp(jade, ease(0.5, 1, v)); skin.glow = ease(0.6, 1, v) * 0.9 })
  }
  // Whiskers.
  craft.add(sweep({
    path: [v3(0.62, -0.36, 0.62), v3(0.95, -0.28, 0.72), v3(1.2, -0.42, 0.5), v3(1.28, -0.68, 0.16), v3(1.14, -0.86, -0.2), v3(1.22, -0.98, -0.5)],
    width: t => 0.03 * (1 - 0.85 * t) + 0.003, steps: 80,
  }), GOLD, null, (skin, _u, v) => { skin.flex = v; skin.color.lerp(jade, ease(0.55, 1, v)); skin.glow = ease(0.6, 1, v) * 0.9; skin.metal = 1 - ease(0.5, 0.8, v) }, true)
  craft.add(new THREE.SphereGeometry(0.05, 18, 12), GOLD, put(0.62, -0.36, 0.62), null, true)
  const mesh = craft.mesh('Tanduk', material)
  return {
    root: onHelmet('Tanduk Naga Samudra', mesh),
    update(wear) {
      sway.follow(wear, material.bend)
      material.light.set(0.9 + 0.3 * Math.sin(wear.time * 1.4), wear.time)
    },
  }
}

// --- Mahkota Penyelam Pertama ----------------------------------------------------------------

/** A small anchor that points away from the origin along +Y. */
function littleAnchor(craft: Craft, place: THREE.Matrix4) {
  const light = new THREE.Color(0xbfd6ff)
  const old: Paint = (skin, u, v) => {
    skin.color.multiplyScalar(0.62 + 0.4 * Math.abs(Math.sin(v * 9 + u * 6)))
    const tip = ease(0.8, 1, Math.abs(v - 0.5) * 2)
    skin.color.lerp(light, tip * 0.7)
    skin.glow = tip * 0.9
  }
  craft.add(sweep({ path: [v3(0, 0, 0), v3(0, 0.17, 0), v3(0, 0.36, 0)], width: t => 0.02 + 0.008 * t, steps: 16, lids: true }), GOLD, place.clone())
  craft.add(new THREE.TorusGeometry(0.03, 0.009, 10, 24).translate(0, -0.03, 0), GOLD, place.clone())
  craft.add(sweep({ path: [v3(-0.085, 0.05, 0), v3(0, 0.05, 0), v3(0.085, 0.05, 0)], width: () => 0.011, steps: 8, lids: true }), GOLD, place.clone())
  craft.add(sweep({ path: [v3(-0.17, 0.23, 0), v3(-0.12, 0.34, 0), v3(0, 0.4, 0), v3(0.12, 0.34, 0), v3(0.17, 0.23, 0)], section: LENS, up: v3(0, 0, 1), width: t => 0.008 + 0.026 * Math.sin(Math.PI * t), height: t => 0.006 + 0.014 * Math.sin(Math.PI * t), steps: 36 }), GOLD, place.clone(), old)
}

/** Half of the first diver's helmet, broken from within, and his anchors that still circle it. */
export function drownedCrown(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const moon = new THREE.Color(0x9fc4ff)
  const green = new THREE.Color(0x3f7d72)
  const copper = finish(0xa8643c, 0.95, 0.34)
  const jag = (u: number) => 0.09 * Math.abs(((u * 7.3) % 1) * 2 - 1) + 0.06 * Math.abs(((u * 17.1 + 0.3) % 1) * 2 - 1)
  // The shell covers crown and nape; its torn edge opens towards the face.
  craft.add(
    sheet((u, v, out) => {
      const round = (u - 0.5) * TAU
      const front = 0.5 + 0.5 * Math.cos(round)
      const reach = (1.72 - 0.86 * front ** 1.5) + jag(u) * (0.7 + 0.6 * front)
      const down = 0.02 + v * reach
      const r = HELMET + 0.055 + 0.05 * v ** 6
      out.set(Math.sin(round) * Math.sin(down) * r, Math.cos(down) * r, Math.cos(round) * Math.sin(down) * r)
    }, 150, 44, () => 0.026),
    copper, null,
    (skin, u, v) => {
      const spots = 0.5 + 0.5 * Math.sin(u * 47 + 3 * Math.sin(v * 9)) * Math.sin(v * 23 + 2 * Math.sin(u * 31))
      const age = ease(0.55, 0.9, spots) * 0.75
      skin.color.multiplyScalar(0.72 + 0.4 * v).lerp(green, age)
      skin.metal *= 1 - 0.6 * age
      skin.rough += 0.3 * age
      const seam = Math.min(Math.abs(((u * 4 + 0.5) % 1) - 0.5) * 6, Math.abs(v - 0.5) * 9)
      if (seam < 0.12) skin.color.multiplyScalar(0.45)
      const torn = ease(0.945, 0.985, v)
      skin.color.lerp(moon, torn)
      skin.metal *= 1 - torn
      skin.glow = torn * 1.7
    },
  )
  for (let i = 0; i < 4; i++) {
    const round = (i / 4) * TAU + Math.PI / 4
    for (let k = 1; k < 5; k++) {
      const down = 0.2 + k * 0.17
      if (Math.cos(round) > 0 && k > 3) continue
      craft.add(new THREE.SphereGeometry(0.028, 12, 8), GOLD, put(Math.sin(round) * Math.sin(down) * 0.985, Math.cos(down) * 0.985, Math.cos(round) * Math.sin(down) * 0.985))
    }
  }
  // The window he looked through, pushed up like a visor.
  const pane = put(0, 0.78, 0.6, -0.92, 0, 0)
  craft.add(lathe([[0.2, -0.05], [0.255, -0.06], [0.285, -0.02], [0.285, 0.03], [0.25, 0.06], [0.215, 0.05], [0.2, 0.02]], 60), GOLD, pane.clone().multiply(put(0, 0, 0, Math.PI / 2, 0, 0)), (skin, u) => skin.color.multiplyScalar(0.68 + 0.4 * Math.abs(Math.sin(u * TAU * 12))))
  for (let i = 0; i < 8; i++) craft.add(new THREE.SphereGeometry(0.022, 10, 8), GOLD, pane.clone().multiply(put(Math.sin((i / 8) * TAU) * 0.25, Math.cos((i / 8) * TAU) * 0.25, 0.055)))
  for (const x of [-0.07, 0.07]) craft.add(sweep({ path: [v3(x, -0.2, 0.02), v3(x, 0, 0.05), v3(x, 0.2, 0.02)], width: () => 0.014, steps: 12 }), IRON, pane)
  craft.add(gem([[0, -0.03], [0.19, -0.02], [0.2, 0], [0.12, 0.03], [0, 0.045]], 14), finish(0x7fa8ff, 0, 0.06, 1.1), pane.clone().multiply(put(0, 0, 0, Math.PI / 2, 0, 0)), (skin, _u, _v, at) => {
    const crackLine = line(Math.sin(at.x * 31 + at.y * 12), 0.16) * 0.8
    skin.color.lerp(new THREE.Color(0xffffff), crackLine)
    skin.glow = 0.9 + crackLine
  })
  const helmet = craft.mesh('Helm pecah', material)

  const ring = new Craft()
  for (let i = 0; i < 9; i++) littleAnchor(ring, new THREE.Matrix4().makeRotationZ((i / 9) * TAU).multiply(put(0, 1.02, 0)))
  ring.add(hoop(1.05, 0.008, 0.012, 140), finish(0xbfd6ff, 0, 0.2, 1.8), put(0, 0, 0, Math.PI / 2, 0, 0))
  const halo = ring.mesh('Lingkaran jangkar', material)
  halo.position.set(0, 0.34, -0.62)
  halo.rotation.x = -0.16
  return {
    root: onHelmet('Mahkota Penyelam Pertama', helmet, halo),
    update(wear) {
      halo.rotation.z = wear.time * 0.16
      halo.position.y = 0.34 + 0.025 * Math.sin(wear.time * 1.3)
      material.light.set(0.95 + 0.3 * Math.sin(wear.time * 1.2), wear.time)
    },
  }
}

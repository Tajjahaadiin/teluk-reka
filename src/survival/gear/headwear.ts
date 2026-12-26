import * as THREE from 'three'
import {
  BRASS, Craft, GOLD, LACQUER, PEARL, PLATE, RIDGED, STEEL, craftMaterial, ease, finish, gem, hoop, lathe, line, lump,
  put, sheet, sweep, v3,
} from './craft.ts'
import { createSway, piece, type Piece } from './piece.ts'

const TAU = Math.PI * 2
const rad = THREE.MathUtils.degToRad

/** The helmet is a ball of this radius; headwear is built around its middle. */
const HELMET = 0.91

function onHead(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const inner = piece(name, ...children)
  // The socket sits near the crown of the helmet.
  inner.position.set(0, -0.86, -0.04)
  return piece(`${name}-socket`, inner)
}

const ORANGE = finish(0xff6a1c, 0, 0.3)
const WHITE = new THREE.Color(0xfff4e6)
const INK = new THREE.Color(0x1b1418)

/** Sirip Pesisir: a clownfish's dorsal fin and two side fins. */
export function clownFin(): Piece {
  const craft = new Craft()
  const sway = createSway()
  const material = craftMaterial()
  const from = rad(64)
  const to = rad(176)
  const rays = 15
  const ray = (u: number) => 0.5 + 0.5 * Math.cos(u * rays * TAU)
  const height = (u: number) =>
    0.56 * ease(0, 0.17, u) * (1 - 0.92 * ease(0.8, 1, u)) * (1 - 0.3 * Math.exp(-(((u - 0.52) / 0.07) ** 2)))
  craft.add(
    sheet(
      (u, v, out) => {
        // Rays lean back; the skin between them is a little shorter.
        const a = from + (to - from) * u + 0.26 * v * v
        const r = HELMET - 0.03 + height(u) * (v - 0.075 * v ** 3 * (1 - ray(u)))
        out.set(0, Math.sin(a) * r, Math.cos(a) * r)
      },
      rays * 10,
      16,
      (u, v) => 0.05 * (1 - v) ** 0.8 + 0.007 + 0.016 * ray(u) ** 4 * (1 - v * 0.75) * ease(0, 0.12, u),
    ),
    ORANGE,
    null,
    (skin, u, v) => {
      const bar = ease(0.33, 0.35, u) * ease(0.5, 0.48, u) + ease(0.78, 0.795, u) * ease(0.87, 0.855, u)
      const rim = Math.max(line(u - 0.335, 0.022), line(u - 0.495, 0.022), line(u - 0.782, 0.018), line(u - 0.868, 0.018), ease(0.86, 0.93, v))
      skin.color.multiplyScalar(0.72 + 0.4 * v).lerp(WHITE, bar).lerp(INK, rim)
      // Sun shines through the skin between the rays.
      skin.glow = 0.22 * (1 - ray(u)) * ease(0.1, 0.6, v) * (1 - rim)
      skin.flex = v
    },
  )
  const saddle = Array.from({ length: 14 }, (_, i) => {
    const a = rad(60) + (rad(178) - rad(60)) * (i / 13)
    return v3(0, Math.sin(a) * (HELMET + 0.012), Math.cos(a) * (HELMET + 0.012))
  })
  craft.add(
    sweep({
      path: saddle, section: PLATE, width: t => 0.1 * ease(0, 0.06, t) * ease(1, 0.94, t) + 0.012, height: () => 0.032, up: v3(1, 0, 0),
      turn: () => Math.PI / 2, steps: 60,
    }),
    GOLD,
  )
  for (let i = 0; i < 6; i++) {
    const a = rad(69 + i * 20)
    const at = v3(0.068, Math.sin(a) * (HELMET + 0.036), Math.cos(a) * (HELMET + 0.036))
    craft.add(new THREE.SphereGeometry(0.026, 14, 10), finish(0x54e6ff, 0, 0.15, 1.5), put(at.x, at.y, at.z), null, true)
  }

  // Side fins behind the ear valves.
  const beats = 9
  const beat = (u: number) => 0.5 + 0.5 * Math.cos(u * beats * TAU)
  craft.add(
    sheet(
      (u, v, out) => {
        const a = rad(-18) + rad(112) * u
        const reach = (0.62 - 0.2 * (u - 0.42) ** 2) * (v - 0.07 * v ** 3 * (1 - beat(u))) + 0.05
        out.set(1.02 + 0.24 * v ** 1.4, 0.12 + Math.sin(a) * reach, -0.18 - Math.cos(a) * reach)
      },
      beats * 8,
      14,
      (u, v) => 0.04 * (1 - v) + 0.007 + 0.013 * beat(u) ** 4 * (1 - v * 0.7),
    ),
    ORANGE,
    null,
    (skin, u, v) => {
      const bar = ease(0.34, 0.38, v) * ease(0.6, 0.56, v)
      const rim = Math.max(line(v - 0.35, 0.035), line(v - 0.59, 0.035), ease(0.86, 0.93, v))
      skin.color.multiplyScalar(0.78 + 0.34 * v).lerp(WHITE, bar).lerp(INK, rim)
      skin.glow = 0.22 * (1 - beat(u)) * ease(0.1, 0.6, v) * (1 - rim)
      skin.flex = v
    },
    true,
  )
  const mesh = craft.mesh('Sirip', material)
  return {
    root: onHead('Sirip Pesisir', mesh),
    update(wear) {
      sway.follow(wear, material.bend)
      material.light.y = wear.time
    },
  }
}

const RUBY = finish(0xff1f3d, 0, 0.08, 0.75)

/** Mahkota Raja Teluk: tentacles of old gold around the helmet. */
export function seaCrown(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  // Worn pushed back a little, clear of the window's frame.
  const seat = new THREE.Matrix4().makeRotationX(-0.17).multiply(put(0, 0.7, 0))
  const place = (m: THREE.Matrix4) => seat.clone().multiply(m)
  craft.add(
    lathe([
      [0.57, -0.075], [0.618, -0.085], [0.642, -0.074], [0.646, -0.058], [0.632, -0.046], [0.622, -0.036], [0.622, 0.036],
      [0.632, 0.046], [0.646, 0.058], [0.642, 0.074], [0.618, 0.085], [0.57, 0.075],
    ], 160),
    GOLD,
    seat,
    (skin, u, v) => {
      // Waves chased into the band.
      const wave = Math.sin(u * TAU * 24 + Math.sin(v * 9) * 1.2)
      if (v > 0.38 && v < 0.62) skin.color.multiplyScalar(wave > 0 ? 0.5 : 0.95)
    },
  )
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    const front = k === 0
    const turn = new THREE.Matrix4().makeRotationY(a)
    const local = (m: THREE.Matrix4) => place(turn.clone().multiply(m))
    if (front) continue
    if (k % 2 === 0) {
      const s = k === 8 ? 1.12 : 1
      const path = [
        v3(0, 0.03, 0.63), v3(0, 0.17 * s, 0.645), v3(0, 0.33 * s, 0.7), v3(0, 0.44 * s, 0.8), v3(0, 0.42 * s, 0.92),
        v3(0, 0.31 * s, 0.945), v3(0, 0.26 * s, 0.875), v3(0, 0.31 * s, 0.835),
      ]
      craft.add(
        sweep({ path, width: t => 0.062 * (1 - t) ** 0.75 + 0.008, steps: 44, up: v3(1, 0, 0) }),
        GOLD,
        local(put(0, 0, 0)),
        (skin, u, v) => {
          // A dark furrow on both flanks.
          skin.color.multiplyScalar(1 - 0.4 * line(((u * 2) % 1) - 0.5, 0.12) * (1 - v))
        },
      )
      const curve = new THREE.CatmullRomCurve3(path)
      for (let i = 0; i < 7; i++) {
        const t = 0.2 + i * 0.1
        const at = curve.getPoint(t)
        const along = curve.getTangent(t)
        const r = 0.062 * (1 - t) ** 0.75 + 0.008
        craft.add(new THREE.SphereGeometry(r * 0.42, 10, 8), PEARL, local(put(0, at.y + along.z * r * 0.9, at.z - along.y * r * 0.9)))
      }
      craft.add(new THREE.SphereGeometry(0.036, 16, 12), RUBY, local(put(0, 0, 0.632, 0, 0, 0, 1, 1.15, 0.7)))
    } else {
      craft.add(
        sweep({ path: [v3(0, 0.05, 0.632), v3(0, 0.15, 0.645), v3(0, 0.255, 0.662)], width: t => 0.04 * (1 - t) + 0.014, steps: 10 }),
        GOLD,
        local(put(0, 0, 0)),
      )
      craft.add(new THREE.SphereGeometry(0.043, 18, 14), PEARL, local(put(0, 0.285, 0.668)))
      craft.add(new THREE.SphereGeometry(0.026, 14, 10), PEARL, local(put(0, 0, 0.63)))
    }
  }
  // The front piece: a great ruby between two coiled arms.
  craft.add(gem([[0, -0.13], [0.062, -0.085], [0.094, 0], [0.066, 0.09], [0, 0.145]], 8), RUBY, place(put(0, 0.2, 0.67, -0.12, 0.2, 0, 1, 1, 0.62)))
  craft.add(hoop(0.112, 0.02, 0.026, 40), GOLD, place(put(0, 0.2, 0.655, Math.PI / 2 - 0.12, 0, 0, 1, 1, 1.32)))
  craft.add(
    sweep({
      path: [v3(0.05, 0.04, 0.645), v3(0.16, 0.12, 0.65), v3(0.215, 0.26, 0.65), v3(0.165, 0.37, 0.66), v3(0.1, 0.345, 0.67), v3(0.115, 0.29, 0.67)],
      width: t => 0.044 * (1 - t) ** 0.7 + 0.008, steps: 30,
    }),
    GOLD, seat, null,
  )
  craft.add(
    sweep({
      path: [v3(-0.05, 0.04, 0.645), v3(-0.16, 0.12, 0.65), v3(-0.215, 0.26, 0.65), v3(-0.165, 0.37, 0.66), v3(-0.1, 0.345, 0.67), v3(-0.115, 0.29, 0.67)],
      width: t => 0.044 * (1 - t) ** 0.7 + 0.008, steps: 30,
    }),
    GOLD, seat, null,
  )
  craft.add(
    sweep({ path: [v3(0, 0.33, 0.655), v3(0, 0.46, 0.665), v3(0, 0.64, 0.7)], section: RIDGED, width: t => 0.06 * Math.sin(Math.PI * (0.22 + 0.78 * t)) + 0.002, height: t => 0.03 * (1 - t) + 0.004, steps: 18, up: v3(0, 0, 1) }),
    GOLD, seat, null,
  )
  const mesh = craft.mesh('Mahkota', material)
  return {
    root: onHead('Mahkota Raja Teluk', mesh),
    update(wear) {
      material.light.set(0.85 + 0.3 * Math.sin(wear.time * 1.9), wear.time)
    },
  }
}

const CRIMSON = finish(0xa3121c, 0, 0.34)
const LACE = finish(0xd8261f, 0, 0.62)
const POLISHED = finish(0xe6ac45, 1, 0.19)

/** Tanduk Kabuto Shogun: ribbed bowl, neck guard, visor and great horns. */
export function kabuto(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const back = new THREE.Matrix4().makeRotationX(-rad(25))
  // Bowl, open where the window's frame begins.
  const bowl: [number, number][] = Array.from({ length: 30 }, (_, i) => {
    const a = rad(17 + (59 - 17) * (i / 29))
    return [Math.sin(a) * (HELMET + 0.03), Math.cos(a) * (HELMET + 0.03)]
  })
  bowl.reverse()
  const ribs = 28
  const cap = lathe([...bowl, [0.24, 0.86]], ribs * 6)
  {
    const position = cap.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i)
      const z = position.getZ(i)
      const rib = Math.max(0, Math.cos(Math.atan2(x, z) * ribs)) ** 6
      const k = 1 + 0.022 * rib
      position.setXYZ(i, x * k, position.getY(i) * k, z * k)
    }
    cap.computeVertexNormals()
  }
  craft.add(cap, LACQUER, back, (skin, u, v) => {
    const rib = Math.max(0, Math.cos(u * TAU * ribs)) ** 8
    skin.color.lerp(new THREE.Color(0xf2b63a), rib * 0.85)
    skin.metal = Math.max(skin.metal, rib)
    skin.rough += 0.06 * rib
    skin.color.multiplyScalar(0.75 + 0.35 * v)
  })
  craft.add(hoop(Math.sin(rad(59)) * (HELMET + 0.035), 0.026, 0.034, 96), POLISHED, back.clone().multiply(put(0, Math.cos(rad(59)) * (HELMET + 0.035), 0)))
  // Petals around the knob.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    craft.add(lump(() => 1, 8), POLISHED, back.clone().multiply(put(Math.sin(a) * 0.315, 0.895, Math.cos(a) * 0.315, 0.32 * Math.cos(a), a, 0, 0.05, 0.028, 0.095)))
  }

  // Visor above the window.
  craft.add(
    sheet(
      (u, v, out) => {
        const a = rad(-64) + rad(128) * u
        const r = 0.8 + 0.1 * v
        const droop = 0.07 * v * v
        out.set(Math.sin(a) * r, Math.cos(a) * (r - 0.02) - droop + 0.02, 0.56 + (0.34 + 0.05 * Math.cos(a)) * v)
      },
      56, 10,
      (u, v) => 0.028 * (ease(0, 0.04, u) * ease(1, 0.96, u)) + 0.006 + 0.022 * ease(0.86, 0.95, v),
    ),
    LACQUER,
    null,
    (skin, u, v) => {
      const trim = Math.max(ease(0.87, 0.92, v), line(v - 0.74, 0.05))
      skin.color.lerp(new THREE.Color(0xf2b63a), trim)
      skin.metal = Math.max(skin.metal, trim)
      skin.color.multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(u * 20)))
    },
  )

  // Neck guard: four laced rows between the ear valves.
  for (let row = 0; row < 4; row++) {
    const top = 0.17 - row * 0.185
    const span = rad(60 - row * 1.5)
    craft.add(
      sheet(
        (u, v, out) => {
          const a = -span + 2 * span * u
          const r = 0.965 + row * 0.052 + 0.1 * v
          const scale = 0.012 * Math.abs(Math.sin(u * Math.PI * 26)) * ease(0.2, 0.9, v)
          out.set(-Math.sin(a) * (r + scale), top - 0.225 * v, -Math.cos(a) * (r + scale))
        },
        156, 8,
        (u, v) => 0.026 * ease(0, 0.02, u) * ease(1, 0.98, u) + 0.004 + 0.01 * v,
      ),
      LACQUER,
      null,
      (skin, u, v) => {
        const laces = ease(0.55, 0.8, Math.abs(Math.cos(u * Math.PI * 26))) * ease(0.06, 0.12, v) * ease(0.72, 0.62, v)
        const trim = Math.max(ease(0.9, 0.96, v), line(v - 0.03, 0.05))
        skin.color.lerp(new THREE.Color(LACE.color), laces).lerp(new THREE.Color(0xf2b63a), trim)
        skin.metal = Math.max(trim, 0.1)
        skin.rough = 0.26 + 0.4 * laces
      },
    )
  }
  // Turned-back wings: the visor's ends curl outwards above the ears.
  craft.add(
    sheet(
      (u, v, out) => {
        const a = -0.35 + 2.2 * u
        const tall = 0.3 * (1 - 0.55 * Math.abs(u - 0.42) ** 1.6)
        const r = 0.17 + 0.05 * u
        out.set(0.81 + (1 - Math.cos(a)) * r, 0.41 + tall * v + 0.06 * u, 0.42 + 0.06 * v - Math.sin(a) * r)
      },
      26, 18,
      (u, v) => 0.026 * ease(0, 0.08, v) * ease(1, 0.92, v) * ease(1, 0.94, u) + 0.006,
    ),
    CRIMSON,
    null,
    (skin, u, v) => {
      const trim = Math.max(ease(0.92, 0.96, u), ease(0.08, 0.04, v), ease(0.92, 0.96, v))
      const seal = Math.hypot((u - 0.56) * 1.35, v - 0.5)
      const gilt = Math.max(trim, line(seal - 0.24, 0.05), ease(0.1, 0.07, seal))
      skin.color.lerp(new THREE.Color(0xe6ac45), gilt)
      skin.metal = gilt
      skin.rough = 0.3 - 0.08 * gilt
    },
    true,
  )

  // Horns: thin ridged blades, wide above and notched below the tip.
  craft.add(
    sweep({
      path: [v3(0.04, 0.93, 0.73), v3(0.19, 1.0, 0.79), v3(0.43, 1.18, 0.79), v3(0.62, 1.47, 0.7), v3(0.68, 1.8, 0.56), v3(0.6, 2.1, 0.4)],
      section: RIDGED,
      width: t => (0.042 + 0.058 * ease(0.05, 0.72, t)) * (1 - ease(0.84, 1, t)) * (1 - 0.42 * line(t - 0.8, 0.03)) + 0.002,
      height: t => 0.022 * (1 - 0.6 * t),
      up: v3(0, 0.25, 1),
      steps: 80,
    }),
    POLISHED,
    null,
    (skin, u, v) => {
      // Lightning lives in the edges of the horns.
      const edge = Math.abs(((u * 2 + 0.5) % 1) - 0.5) * 2
      skin.glow = ease(0.74, 1, edge) * 0.9 * ease(0.1, 0.5, v)
    },
    true,
  )
  craft.add(lathe([[0, 0.052], [0.1, 0.045], [0.142, 0.022], [0.15, 0], [0.142, -0.02], [0, -0.03]], 40), POLISHED, put(0, 0.92, 0.8, Math.PI / 2 - 0.25, 0, 0))
  craft.add(new THREE.SphereGeometry(0.07, 24, 16), finish(0xffb020, 0, 0.12, 1.7), put(0, 0.93, 0.835, 0, 0, 0, 1, 1, 0.6))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16
    craft.add(new THREE.SphereGeometry(0.017, 10, 8), STEEL, put(Math.cos(a) * 0.112, 0.922 + Math.sin(a) * 0.109, 0.838 - Math.sin(a) * 0.03))
  }
  // Chin cord, tied off left and right.
  craft.add(
    sweep({ path: [v3(0.79, 0.4, 0.42), v3(0.9, 0.1, 0.44), v3(0.82, -0.32, 0.5), v3(0.6, -0.66, 0.52)], width: () => 0.024, steps: 24 }),
    LACE, null, (skin, _u, v) => skin.color.multiplyScalar(0.72 + 0.28 * Math.abs(Math.sin(v * 60))), true,
  )
  craft.add(new THREE.SphereGeometry(0.045, 16, 12), BRASS, put(0.8, 0.42, 0.42), null, true)
  const mesh = craft.mesh('Kabuto', material)
  return {
    root: onHead('Kabuto Shogun', mesh),
    update(wear) {
      // Sheet lightning: mostly calm, with a quick flicker now and then.
      const beat = Math.sin(wear.time * 1.7) * Math.sin(wear.time * 2.9)
      const flash = beat > 0.82 ? 1.4 * Math.abs(Math.sin(wear.time * 47)) : 0
      material.light.set(0.75 + flash, wear.time)
    },
  }
}

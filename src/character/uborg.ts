import * as THREE from 'three'
import {
  Craft, GOLD, LENS, PLATE, ROUND, craftMaterial, ease, finish, gem, hoop, lathe, line, put, sheet, sweep, v3, type Paint,
} from '../survival/gear/craft.ts'
import type { BossState } from '../survival/types.ts'
import { FlexBody, Strand, chase, clamp, createDriver, createSparks, glassMaterial, loft, mix, smooth, swell, type DeepRig } from './deep.ts'

const TAU = Math.PI * 2
/** Height of the bell's middle, and the ends of the bell above and below it. */
const FLOAT = 2.35
const TOP = 1.75
const LOW = -1.05
const RIBS = 8

const NIGHT = new THREE.Color(0x1a0d4a)
const VIOLET = new THREE.Color(0x4a1f96)
const ROSE = new THREE.Color(0xff5fb4)
const DEEP = new THREE.Color(0x160a34)
const CREAM = new THREE.Color(0xf7e2ee)
const GILT = new THREE.Color(0xe8b24e)

/** The bell is modelled lying down, its crown towards +Z, so that it can bend along its axis. */
const LIE = new THREE.Matrix4().makeRotationX(Math.PI / 2)
const lying = (shape: THREE.BufferGeometry) => shape.applyMatrix4(LIE)

/** Radius and height of the glass from the crown (0) to the rim (1). */
function dome(v: number, angle: number, grow = 1): [number, number] {
  const bow = v * 1.86
  const lobe = Math.abs(Math.cos(angle * RIBS * 0.5))
  const rim = smooth(0.72, 1, v)
  const r = 1.24 * Math.sin(bow) ** 0.92 * (1 + 0.05 * lobe * v) + rim * 0.07
  return [r * grow, 1.16 * Math.cos(bow) * grow - rim * 0.16 * lobe]
}

function makeGlass(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  const veins: Paint = (paint, u, v) => {
    const a = u * TAU
    paint.color.copy(NIGHT).lerp(VIOLET, smooth(0.2, 0.75, v)).lerp(ROSE, smooth(0.7, 1, v) * 0.6)
    const fork = Math.abs(Math.sin(a * RIBS * 0.5)) + 0.18 * Math.sin(v * 34 + a * 3) * v
    const vein = ease(0.16, 0.02, Math.abs(fork - 0.5 * v)) * ease(0.12, 0.3, v)
    const spots = ease(0.72, 0.95, Math.sin(a * 21 + Math.sin(v * 9) * 2) * Math.sin(v * 38)) * ease(0.95, 0.7, v)
    const hem = ease(0.9, 0.985, v)
    paint.color.lerp(new THREE.Color(0xffb4e2), Math.max(vein * 0.5, spots * 0.8, hem * 0.7))
    paint.color.lerp(ROSE, vein * 0.4)
    paint.glow = 0.05 + vein * 0.5 + spots * 0.55 + hem * 1.1
    paint.rough = 0.12
  }
  // The far wall comes first, so the near one lies over it.
  for (const grow of [0.965, 1]) {
    craft.add(
      lying(sheet((u, v, out) => {
        const a = u * TAU
        const [r, y] = dome(v, a, grow)
        out.set(Math.sin(a) * r, y, Math.cos(a) * r)
      }, 112, 40, () => 0.012)),
      finish(0x5b2a9c, 0, 0.12), null, veins,
    )
  }
  // A frilled skirt below the rim.
  for (const [r0, r1, drop, folds] of [[1.12, 1.3, 0.55, 14], [0.86, 0.98, 0.72, 11]] as const) {
    craft.add(
      lying(sheet((u, v, out) => {
        const a = u * TAU
        const r = mix(r0, r1, v) + 0.1 * v * Math.sin(a * folds) + 0.035 * v * v * Math.sin(a * folds * 3 + 1)
        out.set(Math.sin(a) * r, -0.3 - drop * v - 0.06 * v * Math.cos(a * folds), Math.cos(a) * r)
      }, 260, 10, () => 0.006)),
      finish(0xff7ac0, 0, 0.2), null,
      (paint, u, v) => {
        const thread = 0.5 + 0.5 * Math.cos(u * TAU * folds * 4)
        paint.color.copy(VIOLET).lerp(ROSE, 0.25 + 0.6 * v)
        paint.glow = 0.08 + 0.2 * thread * (1 - v) + ease(0.88, 0.98, v) * 0.9
        paint.flex = v * 0.8
      },
    )
  }
  return craft.mesh('Lonceng Uborg', material)
}

/** Golden ribs with little bells, and the crown that holds them. */
function makeCage(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  const gilt: Paint = (paint, u, v) => {
    paint.color.multiplyScalar(0.82 + 0.2 * Math.abs(Math.sin(u * TAU * 2 + v * 30)))
  }
  for (let i = 0; i < RIBS; i++) {
    const a = ((i + 0.5) / RIBS) * TAU
    const path = Array.from({ length: 16 }, (_, k) => {
      const [r, y] = dome(mix(0.1, 0.94, k / 15), a, 1.025)
      return v3(Math.sin(a) * r, y, Math.cos(a) * r)
    })
    // The end curls outwards and up.
    const [r, y] = dome(0.94, a, 1.025)
    for (const [dr, dy] of [[0.12, -0.13], [0.27, -0.1], [0.32, 0.04], [0.23, 0.09]]) path.push(v3(Math.sin(a) * (r + dr), y + dy, Math.cos(a) * (r + dr)))
    craft.add(
      lying(sweep({ path, section: LENS, steps: 70, up: v3(Math.sin(a), 0.4, Math.cos(a)), width: t => 0.062 * (1 - 0.55 * t) + 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.2)), height: t => 0.034 * (1 - 0.4 * t) })),
      GOLD, null, gilt,
    )
    for (const at of [0.34, 0.6]) {
      const [gr, gy] = dome(at, a, 1.05)
      craft.add(lying(new THREE.SphereGeometry(0.045, 18, 12).applyMatrix4(put(Math.sin(a) * gr, gy, Math.cos(a) * gr))), finish(0xff9ad4, 0, 0.1, 1.5))
      craft.add(lying(hoop(0.056, 0.014, 0.014, 24).applyMatrix4(put(0, 0, 0, Math.PI / 2 - at * 1.86, 0, 0).premultiply(new THREE.Matrix4().makeRotationY(a)).setPosition(Math.sin(a) * gr, gy, Math.cos(a) * gr))), GOLD)
    }
    // A temple bell on every rib.
    const bell = put(Math.sin(a) * (r + 0.27), y - 0.34, Math.cos(a) * (r + 0.27))
    craft.add(lying(lathe([[0.012, 0.22], [0.014, 0.16], [0.05, 0.15], [0.075, 0.1], [0.084, 0.02], [0.112, -0.05], [0.1, -0.06], [0.07, 0]], 30).applyMatrix4(bell)), GOLD, null, gilt)
    craft.add(lying(new THREE.SphereGeometry(0.03, 12, 8).applyMatrix4(bell.clone().multiply(put(0, -0.08, 0)))), finish(0xffd9f0, 0, 0.2, 1.4))
  }
  craft.add(lying(hoop(0.4, 0.045, 0.03, 80).applyMatrix4(put(0, 1.1, 0))), GOLD, null, gilt)
  craft.add(lying(lathe([[0.4, 1.12], [0.3, 1.2], [0.2, 1.21], [0.14, 1.26], [0.2, 1.31], [0.1, 1.36], [0.07, 1.42], [0.03, 1.5]], 56)), GOLD, null, gilt)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    craft.add(
      lying(sweep({ path: [v3(0.36, 1.1, 0), v3(0.5, 1.26, 0), v3(0.46, 1.46, 0), v3(0.56, 1.68, 0)], section: LENS, steps: 20, width: t => 0.075 * Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.002, height: t => 0.02 * (1 - t) + 0.002, up: v3(1, 0.4, 0) }).applyMatrix4(new THREE.Matrix4().makeRotationY(a))),
      GOLD, null, gilt,
    )
  }
  craft.add(lying(gem([[0, 1.78], [0.09, 1.62], [0.11, 1.56], [0, 1.42]], 8)), finish(0xffa6dc, 0, 0.05, 2))
  return craft.mesh('Rusuk Uborg', material)
}

/** A pale mask with a cracked cheek. Whoever wears it looks out through two slits. */
function makeMask(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  const hill = (x: number, y: number, cx: number, cy: number, wx: number, wy: number) => Math.exp(-(((x - cx) / wx) ** 2) - ((y - cy) / wy) ** 2)
  const outline = (y: number) => 0.41 * Math.max(0, 1 - Math.abs(y / 0.585) ** 2.6) ** 0.5 * (y < -0.08 ? 1 - 0.3 * ((-0.08 - y) / 0.5) ** 1.5 : 1)
  const relief = (x: number, y: number) => {
    const ax = Math.abs(x)
    return 0.34 * Math.sqrt(Math.max(0, 1 - (x / 0.42) ** 2 * 0.86 - (y / 0.66) ** 2 * 0.62))
      + 0.1 * hill(x, y, 0, -0.08, 0.045, 0.16) + 0.03 * hill(x, y, 0, -0.16, 0.07, 0.05)
      - 0.06 * hill(ax, y, 0.15, 0.045, 0.09, 0.05) + 0.045 * hill(ax, y, 0.15, 0.15, 0.14, 0.035)
      + 0.035 * hill(ax, y, 0.2, -0.14, 0.09, 0.09)
      + 0.035 * hill(x, y, 0, -0.29, 0.075, 0.028) - 0.018 * hill(x, y, 0, -0.312, 0.08, 0.008) + 0.03 * hill(x, y, 0, -0.46, 0.09, 0.06)
  }
  craft.add(
    sheet((u, v, out) => {
      const y = mix(0.56, -0.58, v)
      const wide = outline(y)
      const x = (u * 2 - 1) * wide
      out.set(x, y, relief(x, y))
    }, 90, 110, () => 0.02),
    finish(0xf3e6dc, 0.05, 0.26), null,
    (paint, _u, _v, at) => {
      const ax = Math.abs(at.x)
      // Slanted slits, painted lids, a red mark between the brows.
      const lid = at.y - 0.045 - (ax - 0.15) * 0.28
      const slit = line(lid + 0.9 * (ax - 0.15) ** 2, 0.022) * ease(0.1, 0.075, Math.abs(ax - 0.155))
      const shade = line(lid, 0.062) * ease(0.17, 0.09, Math.abs(ax - 0.17))
      paint.color.lerp(new THREE.Color(0x7a1f6a), shade * 0.85)
      const lips = line(at.y + 0.295, 0.036) * ease(0.085, 0.05, ax - 0.02)
      paint.color.lerp(new THREE.Color(0xa01648), lips)
      const mark = line(at.x, 0.022 * ease(0.38, 0.2, at.y) + 0.0005) * ease(0.17, 0.2, at.y) * ease(0.4, 0.34, at.y)
      paint.color.lerp(new THREE.Color(0xa01648), mark)
      for (const drop of [0.13, 0.19]) {
        // Golden tears.
        const tear = line(ax - drop - 0.012 * Math.sin(at.y * 30), 0.011) * ease(0.0, -0.03, at.y) * ease(-0.42 + drop, -0.36 + drop, at.y)
        paint.color.lerp(GILT, tear)
        paint.metal = Math.max(paint.metal, tear)
      }
      const crack = line(at.x - 0.2 + 0.05 * Math.sin(at.y * 21) + 0.03 * Math.sin(at.y * 57) + at.y * 0.24, 0.008) * ease(0.02, 0.1, at.y)
      const glow = Math.max(slit, crack)
      paint.color.lerp(new THREE.Color(0xff8fd8), glow)
      paint.glow = slit * 3.4 + crack * 2
    },
  )
  // Its frame: a gilded hood edge with rays.
  const rim = Array.from({ length: 41 }, (_, i) => {
    const y = mix(0.584, -0.584, i / 40)
    const wide = outline(y)
    return v3(wide + 0.015, y, relief(wide, y) + 0.005)
  })
  craft.add(sweep({ path: rim, section: ROUND, steps: 70, width: t => 0.024 + 0.012 * Math.sin(Math.PI * t), up: v3(0, 0, 1) }), GOLD, null, null, true)
  for (let i = 0; i < 5; i++) {
    const p = rim[3 + i * 5]
    craft.add(sweep({ path: [p, v3(p.x + 0.12, p.y + 0.06 - i * 0.02, p.z - 0.04), v3(p.x + 0.26 - i * 0.02, p.y + 0.2 - i * 0.05, p.z - 0.14)], section: LENS, steps: 14, width: t => 0.034 * (1 - t) ** 0.7 + 0.001, height: t => 0.014 * (1 - t) + 0.001 }), GOLD, null, null, true)
  }
  return craft.mesh('Topeng Uborg', material)
}

/** The heart of the storm in its golden rings. */
function makeCore(material: THREE.Material): THREE.Mesh {
  const craft = new Craft()
  craft.add(new THREE.SphereGeometry(0.2, 40, 26), finish(0xffc0ea, 0, 0.2, 2.4), null, (paint, _u, _v, at) => {
    paint.glow = 1.6 + 1.4 * Math.sin(at.x * 23 + at.y * 17) * Math.sin(at.z * 21)
  })
  for (const [r, x, z] of [[0.33, 0.4, 0.1], [0.42, 1.5, 0.7], [0.5, 0.9, -1.1]] as const) {
    craft.add(hoop(r, 0.016, 0.04, 90, PLATE), GOLD, put(0, 0, 0, x, 0, z), (paint, u, v) => {
      const notch = line(((v * 24) % 1) - 0.5, 0.12)
      paint.color.lerp(new THREE.Color(0x4a2a10), notch * 0.8)
      paint.color.multiplyScalar(0.9 + 0.1 * Math.cos(u * TAU))
    })
    craft.add(new THREE.SphereGeometry(0.045, 16, 12), finish(0xffa6dc, 0, 0.1, 2), put(0, 0, 0, x, 0, z).multiply(put(r, 0, 0)))
  }
  return craft.mesh('Jantung Uborg', material)
}

const STINGS = 10
const STING_LINKS = 18
const STING_LINK = 0.19
const ARMS = 5
const ARM_LINKS = 13
const ARM_LINK = 0.16

/** All tentacles in one mesh; each keeps its own range of corners. */
function makeLimbs(material: THREE.Material): { mesh: THREE.Mesh; stings: FlexBody[]; arms: FlexBody[] } {
  const craft = new Craft()
  const ranges: [number, number][] = []
  const mark = (build: () => void) => {
    const first = craft.size
    build()
    ranges.push([first, craft.size])
  }
  const long = -STING_LINKS * STING_LINK
  for (let i = 0; i < STINGS; i++) {
    mark(() => {
      craft.add(
        loft(0, long, 78, 10, (t, a, out) => {
          const bead = 0.4 * Math.max(0, Math.sin(t * 60)) ** 6
          const r = 0.056 * (1 - 0.68 * t) * (1 + bead)
          out.x = Math.cos(a) * r
          out.y = Math.sin(a) * r
        }),
        finish(0x5b2a9c, 0, 0.26), null,
        (paint, u, v) => {
          const bead = Math.max(0, Math.sin(v * 60)) ** 6
          paint.color.copy(DEEP).lerp(VIOLET, 0.35 + 0.35 * Math.sin(u * TAU)).lerp(ROSE, v * v * 0.5)
          const ring = ease(0.55, 0.95, bead)
          paint.color.lerp(ROSE, ring)
          paint.glow = ring * 1.5 + 0.05
        },
      )
      // The sting: a hooked blade.
      craft.add(
        sweep({ path: [v3(0, 0, long + 0.08), v3(0, 0.02, long - 0.1), v3(0, 0.08, long - 0.26), v3(0, 0.2, long - 0.36)], section: LENS, steps: 18, width: t => 0.056 * Math.sin(Math.PI * (0.22 + 0.78 * t)) + 0.002, height: t => 0.024 * (1 - t) + 0.002 }),
        GOLD, null, (paint, _u, v) => { paint.color.lerp(CREAM, ease(0.55, 1, v)); paint.glow = ease(0.7, 1, v) * 0.6 },
      )
      craft.add(new THREE.SphereGeometry(0.044, 14, 10), GOLD, put(0, 0, long + 0.06))
    })
  }
  const reach = -ARM_LINKS * ARM_LINK
  for (let i = 0; i < ARMS; i++) {
    mark(() => {
      // Veils like the sleeves of a robe, gathered along a middle seam.
      for (const turn of [0, 1.15, -1.15]) {
        craft.add(
          sheet((u, v, out) => {
            const x = u * 2 - 1
            const wide = (0.17 + 0.09 * Math.sin(v * 9 + i)) * (1 - 0.82 * v ** 1.8)
            const frill = Math.abs(x) ** 2 * wide * 0.6 * Math.sin(v * 46 + turn * 3 + x * 2)
            out.set(x * wide * Math.cos(turn) - frill * Math.sin(turn), x * wide * Math.sin(turn) + frill * Math.cos(turn), reach * v)
          }, 10, 90, () => 0.012),
          finish(0xff9acb, 0, 0.34), null,
          (paint, u, v) => {
            const x = Math.abs(u * 2 - 1)
            paint.color.copy(DEEP).lerp(VIOLET, x).lerp(ROSE, ease(0.6, 1, x) * 0.75)
            paint.glow = 0.04 + ease(0.84, 1, x) * 0.7
          },
        )
      }
    })
  }
  const mesh = craft.mesh('Tentakel Uborg', material)
  return {
    mesh,
    stings: ranges.slice(0, STINGS).map(range => new FlexBody(mesh, 0, long, 20, range)),
    arms: ranges.slice(STINGS).map(range => new FlexBody(mesh, 0, reach, 16, range)),
  }
}

const root3 = new THREE.Vector3()
const point = new THREE.Vector3()
const inverse = new THREE.Matrix4()

/** Uborg: a hooded ghost under a bell of glass, with a thunderstorm for a heart. */
export function createUborg(): DeepRig {
  const root = new THREE.Group()
  root.name = 'Uborg'
  const float = new THREE.Group()
  float.position.y = FLOAT
  root.add(float)

  const glassy = glassMaterial(0.5)
  glassy.ripple.set(0.05, 0, 0.05)
  glassy.wave.set(5, 3.4)
  const solid = craftMaterial()
  const glass = new FlexBody(makeGlass(glassy), TOP, LOW, 22)
  const cage = new FlexBody(makeCage(solid), TOP, LOW, 22)
  const bell = new THREE.Group()
  bell.rotation.x = -Math.PI / 2
  bell.add(cage.mesh, glass.mesh)
  float.add(bell)
  glass.mesh.renderOrder = 2
  const core = makeCore(solid)
  core.position.y = 0.32
  float.add(core)
  const mask = makeMask(solid)
  const face = new THREE.Group()
  face.add(mask)
  float.add(face)
  const sparks = createSparks(
    Array.from({ length: 9 }, (_, i) => {
      const [r, y] = dome(0.3 + 0.45 * ((i * 0.618) % 1), i * 2.4, 0.95)
      return [v3(0, 0.32, 0), v3(Math.sin(i * 2.4) * r, y, Math.cos(i * 2.4) * r)] as const
    }),
    0xff9ae0, 0.17, 0.028,
  )
  float.add(sparks.mesh)

  const limbs = makeLimbs(solid)
  root.add(limbs.mesh)
  const stings = limbs.stings.map((body, i) => ({ body, angle: ((i + 0.5) / STINGS) * TAU, strand: new Strand(STING_LINKS + 1, STING_LINK), local: Array.from({ length: STING_LINKS + 1 }, () => new THREE.Vector3()) }))
  const arms = limbs.arms.map((body, i) => ({ body, angle: ((i + 0.5) / ARMS) * TAU + Math.PI, strand: new Strand(ARM_LINKS + 1, ARM_LINK), local: Array.from({ length: ARM_LINKS + 1 }, () => new THREE.Vector3()) }))

  const read = createDriver()
  let beat = 0
  let pace = 1
  let lit = 0
  let spread = 0
  let raise = 0
  let puff = 0

  function pose(mode: string, time: number, boss?: BossState) {
    const s = read(mode, time, boss)
    const { dt, act, since, windup, striking } = s
    const calling = act === 'storm_rain'
    const stinging = act === 'sting_ring'
    const bolt = act === 'dash' || act === 'attack'

    // The bell swims: a quick squeeze, a long glide.
    pace = chase(pace, striking && bolt ? 2.6 : 0.62 + clamp(Math.abs(s.ahead) / 6, 0, 0.9) + s.rage * 0.25 - 0.4 * s.stunned, 4, dt)
    beat += dt * pace
    const phase = beat % 1
    const squeeze = swell(phase, 0, 0.18, 0.2, 0.85)
    puff = chase(puff, calling ? 0.16 * windup : act === 'slam' ? (striking ? -0.24 : 0.2 * windup) : stinging ? (striking ? 0.14 : -0.2 * windup) : act === 'barrage' ? 0.1 * windup : -0.12 * s.stunned + 0.2 * s.roar, striking ? 20 : 8, dt)
    const width = (t: number) => {
      const low = smooth(0.35, 0.95, t)
      return 1 - (0.05 + 0.2 * low) * squeeze + puff * (0.3 + low) + 0.012 * Math.sin(time * 3 - t * 9)
    }
    for (const body of [glass, cage]) {
      body.curl(0.25, (t, out) => {
        out.y = 0.012 * Math.sin(time * 1.3 - t * 3) - clamp(s.aside, -6, 6) * 0.004 * t
        out.x = clamp(s.ahead, -8, 10) * 0.004 * t
      })
      body.breathe(width)
      body.update()
    }

    let lean = clamp(s.ahead * 0.045, -0.3, 0.5)
    let height = 0.1 * Math.sin(time * 1.25) + squeeze * 0.12
    if (bolt) {
      lean = striking ? 1.0 : -0.4 * windup
      height += striking ? -0.7 : 0.15 * windup
    } else if (act === 'slam') {
      lean = 0
      height += striking ? -1.0 * (1 - smooth(0.25, 0.7, since)) : 1.1 * windup
    } else if (calling) {
      lean = -0.12 * windup
      height += 0.55 * windup
    } else if (stinging) {
      lean = 0
      height += striking ? 0.3 : -0.35 * windup
    }
    height -= 0.75 * s.stunned + 0.8 * s.dead
    float.position.y = chase(float.position.y, FLOAT + height, striking ? 13 : 6, dt)
    float.rotation.x = chase(float.rotation.x, lean + 0.4 * s.stunned - 0.25 * s.roar, 8, dt)
    float.rotation.z = chase(float.rotation.z, clamp(-s.aside * 0.05 - s.yaw * 0.05, -0.35, 0.35) + 0.12 * Math.sin(time * 7) * s.stunned, 6, dt)

    // The mask looks out from below the hood and never quite follows the body.
    face.position.set(0.02 * Math.sin(time * 0.9), -0.12 + 0.03 * Math.sin(time * 1.25 + 1) - 0.1 * s.stunned, 1.2 * width(0.8))
    face.rotation.set(
      -float.rotation.x * 0.75 + (calling ? -0.45 * windup : 0) + 0.35 * s.stunned - 0.2 * s.roar,
      0.1 * Math.sin(time * 0.6),
      0.13 * Math.sin(time * 0.47) + (stinging && !striking ? 0.5 * windup : 0) + 0.5 * s.stunned,
    )
    const alive = 1 - s.dead
    core.rotation.set(time * 0.7, time * (0.9 + 2 * windup), time * 0.4)
    lit = chase(lit, (calling ? 1.6 * windup : 0.7 * windup) + s.rage * 0.35 + s.roar, 9, dt)
    glassy.light.set((0.8 + lit * 0.9 + squeeze * 0.35) * alive, time)
    solid.light.set((0.9 + lit * 0.8) * (0.2 + 0.8 * alive), time)
    glassy.bend.set(-clamp(s.aside, -6, 6) * 0.03, 0, clamp(-s.ahead, -10, 6) * 0.02)
    sparks.set(clamp(0.22 + lit * 0.7 - 0.2 * s.stunned, 0, 1) * alive, time)

    // Tentacles live in the world: they trail, whip and drag over the sand.
    spread = chase(spread, stinging ? (striking ? 1 : -0.6 * windup) : act === 'barrage' ? 0.55 * windup : bolt && !striking ? 0.3 * windup : s.roar * 0.6, striking ? 26 : 8, dt)
    raise = chase(raise, calling ? windup : act === 'slam' && !striking ? 0.35 * windup : 0, 7, dt)
    root.updateWorldMatrix(true, false)
    float.updateMatrix()
    inverse.copy(root.matrixWorld).invert()
    const ground = root.matrixWorld.elements[13]
    const yaw = Math.atan2(root.matrixWorld.elements[8], root.matrixWorld.elements[10])
    const lash = stinging && striking ? swell(since, 0, 0.07, 0.16, 0.5) + (since > 0.55 ? 0.6 * swell(since, 0.6, 0.67, 0.72, 1) : 0) : 0
    for (const { body, angle, strand, local } of stings) {
      const w = width(0.86)
      root3.set(Math.sin(angle) * 0.98 * w, -0.32, Math.cos(angle) * 0.98 * w).applyMatrix4(float.matrix).applyMatrix4(root.matrixWorld)
      const facing = angle + yaw
      const sx = Math.sin(facing)
      const sz = Math.cos(facing)
      const up = raise * (Math.cos(angle * STINGS * 0.5) > -2 ? 1 : 0)
      strand.link = STING_LINK * (1 + 0.85 * lash)
      strand.update(root3, (t, out) => {
        const drift = Math.sin(time * 1.7 - t * 5 + angle * 3)
        const out0 = (2.2 + 34 * spread + 900 * lash) * (0.4 + t) + (raise > 0.05 ? raise * 12 * Math.cos(t * 3.4) : 0)
        out.set(sx * out0 + sz * drift * 1.6, -7.5 + up * 27 * (0.4 + t) + lash * 60 + spread * 5, sz * out0 - sx * drift * 1.6)
      }, dt, 2.6, ground + 0.07)
      strand.points.forEach((p, i) => local[i].copy(p).applyMatrix4(inverse))
      body.lay(local, (_t, out) => out.set(Math.sin(angle), 0.25, Math.cos(angle)))
      body.update()
    }
    for (const { body, angle, strand, local } of arms) {
      root3.set(Math.sin(angle) * 0.34, -0.42, Math.cos(angle) * 0.34 + 0.05).applyMatrix4(float.matrix).applyMatrix4(root.matrixWorld)
      strand.update(root3, (t, out) => {
        const facing = angle + yaw
        const drift = Math.sin(time * 1.2 - t * 4 + angle)
        const out0 = 1.2 + 9 * Math.max(0, spread) + 14 * raise * t
        out.set(Math.sin(facing) * out0 + drift, -6 + 9 * raise * t, Math.cos(facing) * out0 - drift)
      }, dt, 3.4, ground + 0.1)
      strand.points.forEach((p, i) => local[i].copy(p).applyMatrix4(inverse))
      body.lay(local, (_t, out) => out.copy(point.set(Math.cos(angle + time * 0.2), 0, -Math.sin(angle + time * 0.2))))
      body.update()
    }
  }

  pose('still', 0)
  return { root, lively: true, pose }
}

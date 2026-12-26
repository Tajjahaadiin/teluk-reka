import * as THREE from 'three'
import { fbm3 } from '../stage/shapes.ts'
import type { WeaponSkinId } from '../types.ts'
import {
  Craft, GOLD, LENS, PLATE, STEEL, craftMaterial, ease, finish, gem, hoop, lathe, lightMaterial, line, lump, put, sheet,
  sweep, v3, type Finish, type Paint,
} from './craft.ts'
import { finishHeld, type Held } from './held.ts'
import { piece } from './piece.ts'

const TAU = Math.PI * 2
/** Middle of the glove and the direction the forearm comes from. */
const PALM = v3(0, 0, -0.03)
const WRIST = v3(0.05, -0.07, -0.12)
const FOREARM = v3(-0.5, 0.55, 0.67).normalize()

/** Places shapes made around Y on the wrist, opening towards the elbow. */
function onWrist(slide = 0, scale = 1): THREE.Matrix4 {
  const turn = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), FOREARM)
  return new THREE.Matrix4().compose(WRIST.clone().addScaledVector(FOREARM, slide), turn, new THREE.Vector3(scale, scale, scale))
}

interface GloveLook {
  plate: Finish
  trim: Finish
  /** Colours of the plates themselves; `v` runs from wrist to elbow or over the fingers. */
  paint?: Paint
}

/** Armour shared by all gauntlets: a flared cuff and four jointed fingers. */
function glove(craft: Craft, { plate, trim, paint }: GloveLook) {
  craft.add(
    lathe([[0.172, 0.04], [0.182, 0.03], [0.178, -0.03], [0.19, -0.1], [0.222, -0.17], [0.246, -0.2], [0.25, -0.215], [0.236, -0.218], [0.2, -0.17], [0.17, -0.09], [0.162, 0]], 64),
    plate, onWrist(), paint,
  )
  craft.add(hoop(0.244, 0.013, 0.015, 64), trim, onWrist(-0.212))
  craft.add(hoop(0.186, 0.012, 0.014, 64), trim, onWrist(-0.035))
  for (let f = 0; f < 4; f++) {
    const x = -0.099 + f * 0.066
    const length = [0.94, 1.02, 1, 0.9][f]
    // Three joints per finger, each overlapping the next.
    for (let j = 0; j < 3; j++) {
      const from = 1.95 - j * 0.86
      const to = from - 0.98
      const path = [0, 0.5, 1].map(t => {
        const a = from + (to - from) * t
        const r = (0.172 + 0.006 * (2 - j)) * length
        return v3(x * (0.94 + 0.06 * Math.sin(a)), PALM.y + Math.sin(a) * r, PALM.z + Math.cos(a) * r)
      })
      craft.add(
        sweep({ path, section: PLATE, width: () => 0.029, height: t => 0.014 * (1 - 0.35 * t), steps: 12, lids: true, up: v3(x * 2, 1, 1) }),
        plate, null, paint,
      )
    }
  }
}

/** A hinge of trimmed plates over the back of the hand. */
function backPlate(craft: Craft, plate: Finish, trim: Finish, paint?: Paint) {
  craft.add(
    sheet(
      (u, v, out) => {
        const side = -0.95 + 1.9 * u
        const a = 2.55 - 1.05 * v
        const r = 0.196 * (1 - 0.1 * side * side)
        out.set(Math.sin(side) * 0.135, PALM.y + Math.sin(a) * r, PALM.z + Math.cos(a) * r)
      },
      30, 18,
      (u, v) => 0.024 * ease(0, 0.08, u) * ease(1, 0.92, u) * ease(0, 0.1, v) * ease(1, 0.9, v) + 0.005,
    ),
    plate, null,
    (skin, u, v, at, normal) => {
      paint?.(skin, u, v, at, normal)
      const edge = Math.max(ease(0.09, 0.05, Math.min(u, 1 - u)), ease(0.1, 0.05, Math.min(v, 1 - v)))
      skin.color.lerp(new THREE.Color(trim.color), edge)
      skin.metal = skin.metal + (trim.metal - skin.metal) * edge
    },
  )
}

/** Tinju Energi: brass knuckles charged with sunlight. */
function sunFists(): Held {
  const craft = new Craft()
  const brass = finish(0xd9a047, 1, 0.3)
  const amber = finish(0xffbf3d, 0, 0.12, 1.6)
  glove(craft, { plate: finish(0x33405a, 0.7, 0.34), trim: brass })
  backPlate(craft, brass, finish(0xf4d58d, 1, 0.22))
  // Studs on a bar.
  craft.add(sweep({ path: [v3(-0.145, 0.075, 0.095), v3(-0.07, 0.085, 0.14), v3(0.07, 0.085, 0.14), v3(0.145, 0.075, 0.095)], section: PLATE, width: () => 0.034, height: () => 0.026, steps: 28, lids: true, up: v3(0, 0.6, 1) }), brass)
  for (let i = 0; i < 4; i++) {
    const x = -0.099 + i * 0.066
    craft.add(gem([[0.026, 0], [0.03, 0.02], [0.02, 0.055], [0, 0.105]], 6), amber, put(x, 0.09, 0.15 - 0.014 * Math.abs(i - 1.5), Math.PI / 2 - 0.35, 0, 0))
  }
  craft.add(new THREE.SphereGeometry(0.048, 24, 16), amber, put(0, 0.176, -0.035, 0, 0, 0, 1, 0.6, 1))
  craft.add(hoop(0.06, 0.012, 0.014, 40), finish(0xf4d58d, 1, 0.22), put(0, 0.17, -0.035, 0.05, 0, 0))
  const halo = new Craft().add(hoop(0.222, 0.008, 0.012, 72), amber).add(hoop(0.236, 0.003, 0.02, 72), finish(0xffe7a0, 0, 0.2, 0.9))
  const material = craftMaterial()
  const ring = halo.mesh('Cincin', material)
  ring.applyMatrix4(onWrist(0.075))
  const turn = ring.quaternion.clone()
  const spin = new THREE.Quaternion()
  return finishHeld('Tinju Energi', craft, 0xffb703, {
    objects: [ring],
    update(_dt, time, heat) {
      material.light.set(heat, time)
      ring.quaternion.copy(turn).multiply(spin.setFromEuler(new THREE.Euler(0.1 * Math.sin(time * 1.9), time, 0.1 * Math.cos(time * 1.6))))
      ring.scale.setScalar(1 + 0.05 * (heat - 1))
    },
  })
}

/** Tinju Karang Badut: reef coral grown over the knuckles, striped like a clownfish. */
function coralFists(): Held {
  const craft = new Craft()
  const orange = finish(0xff6f24, 0, 0.32)
  const white = new THREE.Color(0xfff3e4)
  const ink = new THREE.Color(0x1c1518)
  const stripes: Paint = (skin, _u, _v, at) => {
    const d = at.dot(FOREARM)
    const bar = ease(-0.21, -0.195, d) * ease(-0.12, -0.135, d)
    skin.color.lerp(white, bar).lerp(ink, Math.max(line(d + 0.212, 0.014), line(d + 0.118, 0.014)))
  }
  glove(craft, { plate: orange, trim: finish(0xf4eee0, 0.1, 0.3), paint: stripes })
  backPlate(craft, orange, finish(0x1c1518, 0, 0.4))
  // Knobbly coral branches: every knuckle forks once.
  for (let i = 0; i < 4; i++) {
    const x = -0.102 + i * 0.068
    const lean = (i - 1.5) * 0.05
    const root = v3(x, 0.07, 0.11)
    const knob: Paint = (skin, u, v) => {
      skin.color.multiplyScalar(0.8 + 0.3 * v).lerp(white, ease(0.62, 0.95, v))
      skin.glow = 0.12 + 0.16 * Math.max(0, Math.sin(v * 40) * Math.sin(u * 38))
    }
    const thick = (t: number) => 0.034 * (1 - 0.35 * t) * (0.94 + 0.09 * Math.sin(t * 34)) * ease(1.02, 0.86, t) + 0.002
    craft.add(sweep({ path: [root, v3(x + lean, 0.105, 0.2), v3(x + lean * 2.4, 0.13, 0.31)], width: thick, steps: 40 }), orange, null, knob)
    craft.add(sweep({ path: [v3(x + lean * 0.8, 0.095, 0.18), v3(x + lean + 0.03, 0.05, 0.235), v3(x + lean * 1.4 + 0.035, 0.03, 0.29)], width: t => thick(t) * 0.78, steps: 30 }), orange, null, knob)
  }
  craft.add(hoop(0.225, 0.009, 0.014, 72), finish(0x4de8ff, 0, 0.12, 1.7), onWrist(0.06))
  // A small fin on the cuff.
  craft.add(
    sheet(
      (u, v, out) => {
        const at = v3(0, 0.19 + 0.16 * v * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.8)), 0.02 - 0.22 * u - 0.05 * v)
        out.copy(at.applyMatrix4(new THREE.Matrix4().makeRotationX(0.5)))
      },
      40, 10,
      (u, v) => 0.02 * (1 - v) + 0.004 + 0.007 * (0.5 + 0.5 * Math.cos(u * 6 * TAU)),
    ),
    orange, null,
    (skin, u, v) => {
      skin.color.lerp(white, ease(0.36, 0.4, u) * ease(0.62, 0.58, u)).lerp(ink, ease(0.8, 0.92, v))
      skin.flex = v * 0.3
    },
  )
  return finishHeld('Tinju Karang Badut', craft, 0x4de8ff)
}

const CLAW = finish(0xc92c38, 0.15, 0.24)
const TOOTH = finish(0xf6e6d2, 0, 0.3)

/** Sarung Capit Hidrolik: a crab's claw driven by pistons; it opens as the blow is charged. */
function clawFists(): Held {
  const craft = new Craft()
  glove(craft, { plate: finish(0xa8232e, 0.2, 0.28), trim: STEEL })
  craft.add(lump(d => 0.185 + 0.012 * Math.sin(d.x * 12) * Math.sin(d.y * 11), 26), CLAW, put(0, 0.012, 0.03, 0, 0, 0, 1.06, 0.98, 0.94), (skin, _u, _v, at) => {
    skin.color.multiplyScalar(0.8 + 0.3 * ease(-0.1, 0.18, at.y))
  })
  craft.add(hoop(0.19, 0.02, 0.028, 64, PLATE), GOLD, put(0, 0.012, 0.045, Math.PI / 2, 0, 0))
  const material = craftMaterial()
  const jaws = [1, -1].map(side => {
    const jaw = new Craft()
    const big = side > 0 ? 1 : 0.86
    jaw.add(
      sweep({
        path: [v3(0, 0, -0.04), v3(0, side * 0.075, 0.1), v3(0, side * 0.07, 0.25), v3(0, -side * 0.02, 0.37)],
        width: t => 0.098 * big * (1 - t) ** 0.55 + 0.003, height: t => 0.078 * big * (1 - t) ** 0.6 + 0.003, steps: 44, up: v3(0, 1, 0),
      }),
      CLAW, null,
      (skin, _u, v) => {
        skin.color.multiplyScalar(0.82 + 0.3 * v).lerp(new THREE.Color(TOOTH.color), ease(0.68, 0.9, v))
        skin.glow = 0.06
      },
    )
    for (let i = 0; i < 5; i++) {
      const z = 0.1 + i * 0.05
      jaw.add(new THREE.SphereGeometry(0.02 - i * 0.0018, 12, 8), TOOTH, put(0, side * (0.026 - 0.006 * i), z))
    }
    // Piston from the cuff.
    for (const x of [0.13, -0.13]) {
      jaw.add(sweep({ path: [v3(x, side * 0.05, -0.1), v3(x * 0.9, side * 0.075, 0.03)], width: () => 0.021, steps: 3, lids: true }), finish(0x262930, 0.85, 0.36))
      jaw.add(sweep({ path: [v3(x * 0.92, side * 0.072, 0), v3(x * 0.68, side * 0.09, 0.12)], width: () => 0.012, steps: 3, lids: true }), STEEL)
      jaw.add(new THREE.SphereGeometry(0.02, 12, 10), GOLD, put(x * 0.68, side * 0.09, 0.12))
    }
    const mesh = jaw.mesh('Rahang', material)
    mesh.position.set(0, 0.012 + side * 0.035, 0.12)
    return { mesh, side }
  })
  craft.add(new THREE.SphereGeometry(0.036, 18, 14), finish(0xff5263, 0, 0.1, 1.7), put(0, 0.19, 0.0), null)
  let open = 0.12
  return finishHeld('Sarung Capit Hidrolik', craft, 0xff5263, {
    objects: jaws.map(jaw => jaw.mesh),
    update(dt, time, heat) {
      material.light.set(heat, time)
      // Charged: wide open. Struck: snaps shut.
      const goal = heat > 1.9 ? 0.05 : 0.14 + 0.05 * Math.sin(time * 1.7) + 0.34 * Math.max(0, heat - 1)
      open = THREE.MathUtils.damp(open, goal, 16, dt)
      for (const { mesh, side } of jaws) mesh.rotation.x = -side * open
    },
  })
}

const WHIRL = /* glsl */ `
varying vec2 vUv;
uniform vec2 uState; // seconds, heat
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = length(p), a = atan(p.y, p.x);
  if (r > 1.) discard;
  float arms = .5 + .5 * sin(a * 3. + log(r + .06) * 8. + uState.x * 15.);
  float body = smoothstep(1., .5, r) * (.12 + .88 * arms * arms);
  vec3 color = vec3(1.7, .3, .04) * body + vec3(1.7, .95, .4) * exp(-r * r * 11.);
  gl_FragColor = vec4(color * (.55 + .5 * uState.y), 0.);
}`

/** Tinju Turbin Crimson: a jet engine strapped to the fist. */
function turbineFists(): Held {
  const craft = new Craft()
  const dark = finish(0x2a303d, 0.85, 0.32)
  const hot = finish(0xff5a22, 0, 0.12, 1.8)
  const cool = finish(0x3ef2ff, 0, 0.12, 1.5)
  glove(craft, { plate: finish(0x222630, 0.75, 0.3), trim: hot })
  const front = (z: number) => put(0, 0.012, z, Math.PI / 2, 0, 0)
  craft.add(lathe([[0.15, -0.12], [0.185, -0.11], [0.2, -0.05], [0.212, 0.05], [0.206, 0.09], [0.186, 0.1], [0.17, 0.085], [0.16, 0]], 64), dark, front(0.12))
  craft.add(hoop(0.196, 0.011, 0.012, 72), hot, front(0.222))
  craft.add(hoop(0.206, 0.007, 0.012, 72), cool, front(0.1))
  craft.add(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 40), finish(0x140b0c, 0, 0.7), front(0.12))
  // Exhaust fins on the cuff.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const spoke = new THREE.Matrix4().makeRotationY(a)
    craft.add(
      sweep({ path: [v3(0.2, -0.02, 0), v3(0.27, -0.12, 0), v3(0.31, -0.27, 0)], section: LENS, width: t => 0.012 + 0.002 * t, height: t => 0.05 * (1 - t) + 0.004, steps: 16 }),
      dark, onWrist().multiply(spoke),
      (skin, _u, v) => {
        const tip = ease(0.62, 0.95, v)
        skin.color.lerp(new THREE.Color(hot.color), tip)
        skin.glow = tip * 1.5
        skin.metal *= 1 - tip
      },
    )
  }
  const material = craftMaterial()
  const fan = new Craft()
  for (let i = 0; i < 9; i++) {
    fan.add(
      sweep({ path: [v3(0, 0.03, 0), v3(0.012, 0.085, 0.008), v3(0.04, 0.158, 0.004)], section: LENS, width: t => 0.024 + 0.018 * t, height: () => 0.006, turn: () => 0.7, up: v3(0, 0, 1), steps: 12 }),
      STEEL, new THREE.Matrix4().makeRotationZ((i / 9) * TAU),
      (skin, _u, v) => {
        const tip = ease(0.66, 1, v)
        skin.color.lerp(new THREE.Color(hot.color), tip)
        skin.glow = tip * 1.5
        skin.metal *= 1 - tip
      },
    )
  }
  fan.add(lathe([[0, 0.09], [0.018, 0.07], [0.036, 0.03], [0.042, -0.01]], 32), GOLD, put(0, 0, 0, Math.PI / 2, 0, 0))
  const rotor = piece('Poros', fan.mesh('Baling-baling', material))
  rotor.position.set(0, 0.012, 0.18)
  const state = new THREE.Vector2(0, 1)
  const whirl = new THREE.Mesh(new THREE.CircleGeometry(0.168, 40), lightMaterial(WHIRL, { uState: { value: state } }))
  whirl.position.set(0, 0.012, 0.15)
  whirl.renderOrder = 6
  return finishHeld('Tinju Turbin Crimson', craft, 0xff5a26, {
    objects: [rotor, whirl],
    update(dt, time, heat) {
      material.light.set(heat, time)
      state.set(time, heat)
      rotor.rotation.z -= dt * (7 + 16 * Math.max(0, heat - 0.9))
    },
  })
}

/** Tinju Kawah Magma: a fist of cooling lava. */
function magmaFists(): Held {
  const craft = new Craft()
  const lava = new THREE.Color(0xff4212)
  const yellow = new THREE.Color(0xffc24a)
  const crack = (d: THREE.Vector3) => Math.min(
    Math.abs(fbm3(d.x * 2.3 + 3, d.y * 2.3 + 8, d.z * 2.3, 3) - 0.5) * 7,
    Math.abs(fbm3(d.x * 4.6 - 6, d.y * 4.6, d.z * 4.6 + 2, 2) - 0.5) * 9 + 0.22,
  )
  glove(craft, { plate: finish(0x2a1c20, 0.3, 0.55), trim: finish(0xff7a2a, 0, 0.2, 1.3) })
  const middle = v3(0, 0.012, 0.01)
  craft.add(
    lump(d => {
      // Four blunt knuckles pushed out of the rock.
      let knuckle = 0
      for (let i = 0; i < 4; i++) {
        const to = v3(-0.52 + i * 0.35, 0.34, 0.86).normalize()
        knuckle = Math.max(knuckle, Math.exp(-((d.angleTo(to) / 0.2) ** 2)))
      }
      const back = ease(-0.45, -0.75, d.z)
      return (0.196 + 0.05 * knuckle + 0.03 * (fbm3(d.x * 3.2, d.y * 3.2 + 4, d.z * 3.2, 4) - 0.5) - 0.014 * ease(0.3, 0.05, crack(d))) * (1 - 0.3 * back)
    }, 56),
    finish(0x2b1c1f, 0.1, 0.66), put(middle.x, middle.y, middle.z),
    (skin, _u, _v, at, normal) => {
      const d = at.clone().sub(middle).normalize()
      const heat = ease(0.27, 0.07, crack(d)) * ease(-0.7, -0.1, d.z + 0.3)
      skin.color.multiplyScalar(0.8 + 0.4 * Math.max(0, normal.y)).lerp(lava, heat).lerp(yellow, ease(0.12, 0.03, crack(d)) * heat * 0.65)
      skin.glow = heat * 1.8
    },
  )
  for (const [x, y, z, r] of [[0.15, 0.13, -0.05, 0.07], [-0.15, 0.14, -0.06, 0.075], [0, 0.2, -0.07, 0.085]] as const) {
    craft.add(gem([[r * 0.7, 0], [r * 0.62, r * 0.7], [r * 0.2, r * 1.9], [0, r * 2.1]], 5), finish(0x33232a, 0.1, 0.6), put(x, y, z, -0.55, 0, -x * 3), (skin, _u, _v, at) => {
      const tip = ease(0.24, 0.4, at.y + 0.1)
      skin.color.lerp(lava, tip * 0.6)
      skin.glow = tip * 0.9
    })
  }
  return finishHeld('Tinju Kawah Magma', craft, 0xff4a24)
}

export function makeFists(skin: WeaponSkinId | undefined): Held {
  switch (skin) {
    case 'skin_badorg_fists': return coralFists()
    case 'skin_keporg_fists': return clawFists()
    case 'skin_rage_badorg_fists': return turbineFists()
    case 'skin_rage_keporg_fists': return magmaFists()
    default: return sunFists()
  }
}

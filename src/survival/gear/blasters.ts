import * as THREE from 'three'
import type { WeaponSkinId } from '../types.ts'
import {
  Craft, GOLD, LENS, PLATE, STEEL, craftMaterial, ease, finish, gem, hoop, lathe, lightMaterial, line, lump, put, sheet, sweep,
  v3, type Finish, type Paint,
} from './craft.ts'
import { KEEN, finishHeld, litEdge, type Held } from './held.ts'

const TAU = Math.PI * 2
const UP = v3(0, 1, 0)
/** Height of the barrel above the hand. */
const BORE = 0.11
/** Turns shapes made around Y so that they lie along the barrel. */
const along = (z: number, sx = 1, sy = 1) => put(0, BORE, z, Math.PI / 2, 0, 0, sx, 1, sy)

/** Grip, butt cap and trigger guard, shared by every blaster. */
function stock(craft: Craft, grip: Finish, trim: Finish) {
  craft.add(
    sweep({
      path: [v3(0, 0.07, 0.07), v3(0, -0.03, 0.035), v3(0, -0.13, -0.015), v3(0, -0.2, -0.06)],
      section: PLATE, width: t => 0.036 + 0.004 * Math.sin(t * 9), height: t => 0.05 + 0.008 * t, steps: 30, lids: true, up: v3(0, 0, 1),
    }),
    grip, null,
    (skin, _u, v) => skin.color.multiplyScalar(0.7 + 0.4 * Math.abs(Math.sin(v * 30))),
  )
  craft.add(new THREE.SphereGeometry(0.05, 22, 14), trim, put(0, -0.208, -0.064, 0.4, 0, 0, 0.86, 0.42, 1.2))
  craft.add(sweep({ path: [v3(0, 0.05, 0.25), v3(0, -0.045, 0.235), v3(0, -0.08, 0.165), v3(0, -0.055, 0.08)], width: () => 0.012, steps: 24 }), trim)
  craft.add(sweep({ path: [v3(0, 0.04, 0.17), v3(0, -0.005, 0.175), v3(0, -0.035, 0.155)], width: t => 0.011 * (1 - 0.4 * t), steps: 12 }), STEEL)
}

/** Light deep inside the barrel. */
function muzzle(craft: Craft, z: number, radius: number, color: number, power = 2.2) {
  craft.add(new THREE.SphereGeometry(radius, 24, 14), finish(color, 0, 0.1, power), put(0, BORE, z, 0, 0, 0, 1, 1, 0.45))
}

/** Blaster Pulsa: enamel, brass and a glass cell, like the diver's own gear. */
function pulseBlaster(): Held {
  const craft = new Craft()
  const cyan = 0x46dcff
  const enamel = finish(0x17808f, 0.1, 0.2)
  stock(craft, finish(0x1c2434, 0, 0.6), GOLD)
  craft.add(lathe([[0, -0.02], [0.04, -0.018], [0.074, 0.012], [0.094, 0.07], [0.1, 0.15], [0.096, 0.25], [0.08, 0.33], [0.058, 0.38], [0.05, 0.4]], 56), enamel, along(0, 0.86))
  // Rear cap with a valve wheel.
  craft.add(lathe([[0, -0.045], [0.022, -0.045], [0.026, -0.03], [0.05, -0.024], [0.064, -0.01], [0.066, 0.01], [0.058, 0.02]], 48), GOLD, along(0, 0.9))
  for (const z of [0.07, 0.31]) craft.add(hoop(z < 0.2 ? 0.096 : 0.084, 0.008, 0.013, 56), GOLD, along(z, 0.88))
  craft.add(lathe([[0.036, 0.36], [0.036, 0.76]], 32), STEEL, along(0))
  for (let i = 0; i < 4; i++) craft.add(lathe([[0.037, -0.013], [0.062 - i * 0.004, -0.008], [0.064 - i * 0.004, 0], [0.062 - i * 0.004, 0.008], [0.037, 0.013]], 40), GOLD, along(0.45 + i * 0.06))
  craft.add(lathe([[0.04, 0.68], [0.052, 0.7], [0.05, 0.74], [0.066, 0.8], [0.076, 0.845], [0.07, 0.85], [0.052, 0.8], [0.036, 0.75]], 48), GOLD, along(0))
  muzzle(craft, 0.785, 0.045, cyan)
  // Glass cell between two brackets.
  craft.add(new THREE.CapsuleGeometry(0.031, 0.17, 10, 24), finish(cyan, 0, 0.06, 1.7), put(0, BORE + 0.125, 0.19, Math.PI / 2, 0, 0))
  for (const z of [0.09, 0.19, 0.29]) craft.add(hoop(0.034, 0.007, 0.011, 32), GOLD, put(0, BORE + 0.125, z, Math.PI / 2, 0, 0))
  for (const z of [0.09, 0.29]) craft.add(sweep({ path: [v3(0, BORE + 0.09, z), v3(0, BORE + 0.05, z)], width: () => 0.012, steps: 3 }), GOLD)
  // Vents.
  for (let i = 0; i < 3; i++) craft.add(new THREE.CapsuleGeometry(0.0075, 0.05, 6, 10), finish(cyan, 0, 0.1, 1.5), put(0.083, BORE - 0.008, 0.13 + i * 0.045, 0.35, 0, 0), null, true)
  craft.add(sweep({ path: [v3(0, BORE + 0.05, 0.7), v3(0, BORE + 0.085, 0.74), v3(0, BORE + 0.095, 0.79)], section: LENS, width: t => 0.007 * (1 - t) + 0.002, height: t => 0.02 * (1 - t) + 0.003, steps: 10 }), GOLD)
  return finishHeld('Blaster Pulsa', craft, 0x38d9ff)
}

/** Blaster Prisma Bintang: crystals grow along the barrel and bundle the shot. */
function prismBlaster(): Held {
  const craft = new Craft()
  const silver = finish(0xe3c8f5, 1, 0.24)
  const facets: Paint = (skin, _u, _v, _at, normal) => {
    const a = 0.5 + 0.5 * Math.sin(normal.x * 3.3 + normal.y * 2.7)
    skin.color.set(0xa652ff).lerp(new THREE.Color(0x66e8ff), a * 0.6).lerp(new THREE.Color(0xff8ae6), 0.35 * (0.5 + 0.5 * Math.sin(normal.y * 4 - normal.x * 2)))
    skin.glow = 0.75
  }
  stock(craft, finish(0x231536, 0, 0.55), silver)
  craft.add(lathe([[0, -0.03], [0.05, -0.022], [0.084, 0.02], [0.1, 0.1], [0.098, 0.2], [0.08, 0.3], [0.062, 0.34]], 56), finish(0x5a2f9e, 0.15, 0.18), along(0, 0.86))
  for (const z of [0.05, 0.27]) craft.add(hoop(0.092, 0.009, 0.013, 56), silver, along(z, 0.88))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3
    const long = [0.44, 0.36, 0.48, 0.34, 0.42, 0.38][i]
    const tilt = 0.09
    const m = new THREE.Matrix4().makeRotationZ(a)
      .multiply(put(0.05, 0, 0.27, 0, -tilt * 0.4, 0))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
      .premultiply(new THREE.Matrix4().makeTranslation(0, BORE, 0))
    craft.add(gem([[0, -0.03], [0.026, 0.02], [0.03, long * 0.62], [0, long]], 6), finish(0xa652ff, 0.05, 0.06), m, facets)
  }
  craft.add(gem([[0, 0], [0.028, 0.03], [0.03, 0.42], [0, 0.56]], 6), finish(0xf0d4ff, 0, 0.06, 1.7), along(0.3))
  // A star holds the bundle together.
  const rays = 5
  for (let i = 0; i < rays; i++) {
    craft.add(gem([[0, 0], [0.026, 0.045], [0, 0.125]], 4), silver, new THREE.Matrix4().makeRotationZ((i / rays) * TAU).multiply(put(0, 0.07, 0, 0, 0, 0, 1, 1, 0.5)).premultiply(new THREE.Matrix4().makeTranslation(0, BORE, 0.5)))
  }
  craft.add(hoop(0.084, 0.012, 0.018, 56), silver, along(0.5))
  // The star that feeds it hovers over the body.
  const star = new Craft()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    star.add(gem([[0, 0], [0.014, 0.018], [0, i % 2 ? 0.04 : 0.078]], 4), finish(0xd07bff, 0.05, 0.08), new THREE.Matrix4().makeRotationZ(a), facets)
  }
  star.add(new THREE.SphereGeometry(0.022, 18, 12), finish(0xfff0ff, 0, 0.1, 2.2))
  const material = craftMaterial()
  const mesh = star.mesh('Bintang', material)
  return finishHeld('Blaster Prisma Bintang', craft, 0xd07bff, {
    objects: [mesh],
    update(_dt, time, heat) {
      material.light.set(heat, time)
      mesh.position.set(0, BORE + 0.175 + 0.008 * Math.sin(time * 2.4), 0.15)
      mesh.rotation.set(0, time * 1.9, time * 0.8)
    },
  })
}

/** Blaster Sonar Malam: a manta ray in flight, with a sonar dish for a mouth. */
function sonarBlaster(): Held {
  const craft = new Craft()
  const cyan = new THREE.Color(0x4de8ff)
  const night = finish(0x15284a, 0.35, 0.24)
  const rust = finish(0xe86b35, 0.4, 0.3)
  stock(craft, finish(0x0e1728, 0, 0.55), rust)
  craft.add(
    lump(d => 1 / Math.sqrt((d.x / 0.105) ** 2 + (d.y / 0.075) ** 2 + (d.z / 0.31) ** 2), 32), night, put(0, BORE, 0.2),
    (skin, _u, _v, at) => {
      const seam = line(at.y - BORE - 0.002, 0.008) * ease(0.02, 0.05, Math.abs(at.x))
      skin.color.multiplyScalar(0.85 + 0.3 * ease(BORE - 0.05, BORE + 0.07, at.y)).lerp(cyan, seam)
      skin.glow = seam * 1.5
    },
  )
  // Wings swept back along the body.
  craft.add(
    sheet(
      (s, c, out) => {
        const lead = 0.4 - 0.36 * s ** 1.4
        const chord = 0.33 * (1 - s) ** 0.75
        out.set(0.06 + 0.2 * s, BORE + 0.02 + 0.05 * s * s, lead - chord * c)
      },
      26, 18,
      (s, c) => 0.004 + 0.05 * (1 - s) ** 1.3 * Math.sin(Math.PI * Math.min(1, 0.08 + c * 0.88)) ** 0.7,
    ),
    night, null,
    (skin, s, c) => {
      const hem = Math.max(ease(0.9, 0.98, c), ease(0.93, 0.99, s))
      skin.color.lerp(cyan, hem)
      skin.glow = hem * 1.4
    },
    true,
  )
  // Two rails with the pulse between them.
  for (const side of [1, -1]) {
    craft.add(sweep({ path: [v3(0, BORE + side * 0.045, 0.36), v3(0, BORE + side * 0.05, 0.6), v3(0, BORE + side * 0.042, 0.82)], section: PLATE, width: t => 0.036 - 0.01 * t, height: t => 0.014 - 0.005 * t, steps: 24, lids: true, up: UP }), night)
    craft.add(sweep({ path: [v3(0, BORE + side * 0.062, 0.42), v3(0, BORE + side * 0.066, 0.66)], section: PLATE, width: () => 0.012, height: () => 0.005, steps: 6, lids: true, up: UP }), rust)
  }
  craft.add(sweep({ path: [v3(0, BORE, 0.42), v3(0, BORE, 0.62), v3(0, BORE, 0.8)], width: t => 0.011 * (1 - 0.3 * t), steps: 12, up: UP }), finish(0x9df3ff, 0, 0.1, 2.3))
  for (const [z, r] of [[0.5, 0.05], [0.62, 0.046], [0.74, 0.042]] as const) craft.add(hoop(r, 0.008, 0.01, 40), STEEL, along(z))
  // Sonar rings run out of the muzzle.
  const material = craftMaterial()
  const rings = [0, 1, 2].map(() => new Craft().add(hoop(0.075, 0.0045, 0.006, 56), finish(0x4de8ff, 0, 0.1, 2)).mesh('Sonar', material))
  return finishHeld('Blaster Sonar Malam', craft, 0x4de8ff, {
    objects: rings,
    update(_dt, time, heat) {
      material.light.set(heat, time)
      rings.forEach((ring, i) => {
        const t = (time * 0.7 + i / 3) % 1
        ring.position.set(0, BORE, 0.76 + 0.2 * t)
        ring.rotation.x = Math.PI / 2
        ring.scale.setScalar(Math.sin(Math.PI * Math.min(1, t * 1.05)) * (0.6 + 0.75 * t) + 0.001)
      })
    },
  })
}

const VOID = /* glsl */ `
varying vec2 vUv;
uniform vec2 uState; // seconds, heat
float n2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(n2(i), n2(i + vec2(1, 0)), f.x), mix(n2(i + vec2(0, 1)), n2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = length(p), a = atan(p.y, p.x);
  if (r > 1.) discard;
  vec2 c = vec2(cos(a + r * 3. - uState.x * 1.6), sin(a + r * 3. - uState.x * 1.6));
  float ray = noise(c * 4. + uState.x * .4) * .6 + noise(c * 11.) * .4;
  float edge = .4;
  float corona = exp(-max(r - edge, 0.) * mix(14., 4.8, ray)) * smoothstep(edge - .04, edge, r) * smoothstep(1., .72, r);
  float limb = exp(-pow((r - edge) * 34., 2.));
  vec3 color = mix(vec3(.75, .2, 1.7), vec3(.2, 1.2, 1.6), .5 + .5 * sin(a * 3. - uState.x)) * corona + vec3(1.4, 1.2, 1.8) * limb;
  gl_FragColor = vec4(color * (.55 + .5 * uState.y), 0.);
}`

const FACING = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  // Always turned towards the camera.
  vec4 at = modelViewMatrix * vec4(0., 0., 0., 1.);
  float size = length(modelMatrix[0].xyz);
  at.xy += position.xy * size;
  at.z += .06 * size;
  gl_Position = projectionMatrix * at;
}`

/** Meriam Supernova Void: four claws hold a star that has gone dark. */
function voidCannon(): Held {
  const craft = new Craft()
  const violet = 0xb84dff
  const dark = finish(0x24173f, 0.6, 0.24)
  const rim = finish(0x8f7bd0, 1, 0.24)
  stock(craft, finish(0x150d26, 0, 0.55), rim)
  craft.add(lathe([[0, -0.05], [0.06, -0.045], [0.1, 0], [0.122, 0.1], [0.12, 0.24], [0.1, 0.34], [0.11, 0.38], [0.104, 0.42], [0.07, 0.43], [0.04, 0.4]], 56), dark, along(0, 0.92), (skin, u, _v, at) => {
    const vein = line((((at.z * 9 + Math.sin(u * TAU * 3) * 0.25) % 1) + 1) % 1 - 0.5, 0.1) * ease(0.05, 0.12, at.z) * ease(0.33, 0.27, at.z)
    skin.color.lerp(new THREE.Color(violet), vein)
    skin.glow = vein * 1.5
  })
  for (const z of [0.02, 0.36]) craft.add(hoop(z < 0.1 ? 0.108 : 0.112, 0.011, 0.016, 64), rim, along(z, 0.94))
  for (let i = 0; i < 4; i++) {
    const turn = new THREE.Matrix4().makeRotationZ((i / 4) * TAU + Math.PI / 4).premultiply(new THREE.Matrix4().makeTranslation(0, BORE, 0))
    craft.add(
      sweep({
        path: [v3(0.075, 0, 0.36), v3(0.15, 0, 0.47), v3(0.165, 0, 0.64), v3(0.12, 0, 0.8), v3(0.05, 0, 0.9)],
        section: KEEN, width: t => 0.034 * (1 - t) ** 0.6 + 0.002, height: t => 0.024 * (1 - t) ** 0.7 + 0.002, up: UP, steps: 44,
      }),
      dark, turn, litEdge(0x3ef2ff, 1.3, 0.1),
    )
  }
  const core = new Craft()
  core.add(new THREE.SphereGeometry(0.074, 32, 20), finish(0x030208, 0, 0.6))
  const material = craftMaterial()
  const orb = core.mesh('Bintang mati', material)
  orb.position.set(0, BORE, 0.65)
  const ring = new Craft().add(hoop(0.118, 0.005, 0.007, 64), finish(0x3ef2ff, 0, 0.1, 2)).mesh('Cakram', material)
  ring.position.copy(orb.position)
  const state = new THREE.Vector2(0, 1)
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.37), lightMaterial(VOID, { uState: { value: state } }, FACING))
  corona.position.copy(orb.position)
  corona.frustumCulled = false
  corona.renderOrder = 6
  return finishHeld('Meriam Supernova Void', craft, violet, {
    objects: [orb, ring, corona],
    update(_dt, time, heat) {
      material.light.set(heat, time)
      state.set(time, heat)
      ring.rotation.set(1.1 + 0.5 * Math.sin(time * 0.9), 0.5 * Math.cos(time * 1.2), time)
    },
  })
}

/** Blaster Reaktor Emerald: a six-sided shroud over a drum of glowing cells. */
function reactorBlaster(): Held {
  const craft = new Craft()
  const emerald = finish(0x25ff96, 0, 0.1, 1.8)
  const plate = finish(0x24403c, 0.7, 0.3)
  const gold = finish(0xdca846, 1, 0.26)
  stock(craft, finish(0x12201e, 0, 0.55), gold)
  const six = (profile: [number, number][]) => gem(profile, 6).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 6))
  craft.add(six([[0, -0.05], [0.07, -0.04], [0.104, 0.02], [0.112, 0.12], [0.112, 0.24], [0.092, 0.3], [0.06, 0.31]]), plate, along(0, 0.92))
  craft.add(six([[0.056, 0.26], [0.076, 0.28], [0.08, 0.46], [0.08, 0.68], [0.07, 0.72], [0.05, 0.72]]), plate, along(0))
  for (const [z, r] of [[0.02, 0.112], [0.26, 0.112], [0.44, 0.088], [0.68, 0.088]] as const) craft.add(six([[r - 0.02, -0.012], [r, -0.01], [r + 0.004, 0], [r, 0.01], [r - 0.02, 0.012]]), gold, along(z, z < 0.3 ? 0.92 : 1))
  // Windows along the barrel.
  for (let i = 0; i < 6; i++) {
    const turn = new THREE.Matrix4().makeRotationZ((i / 6) * TAU).premultiply(new THREE.Matrix4().makeTranslation(0, BORE, 0))
    craft.add(new THREE.CapsuleGeometry(0.009, 0.13, 6, 12), emerald, turn.clone().multiply(put(0, 0.069, 0.56, Math.PI / 2, 0, 0)))
    craft.add(gem([[0, 0.012], [0.018, 0.008], [0.024, 0]], 6), gold, turn.multiply(put(0, 0.098, 0.14)))
  }
  craft.add(lathe([[0.05, 0.7], [0.066, 0.72], [0.07, 0.78], [0.082, 0.84], [0.076, 0.85], [0.058, 0.8], [0.04, 0.74]], 6), gold, along(0))
  muzzle(craft, 0.78, 0.05, 0x25ff96, 2.3)
  // Hose from the drum to the rear.
  craft.add(sweep({ path: [v3(0.075, BORE - 0.05, 0.28), v3(0.13, BORE - 0.02, 0.18), v3(0.12, BORE + 0.05, 0.03), v3(0.05, BORE + 0.06, -0.03)], width: t => 0.014 + 0.002 * Math.sin(t * 60), steps: 40 }), finish(0x171c31, 0.05, 0.4))
  const drum = new Craft()
  drum.add(lathe([[0, -0.075], [0.046, -0.075], [0.052, -0.06], [0.052, 0.06], [0.046, 0.075], [0, 0.075]], 40), plate)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    drum.add(new THREE.CapsuleGeometry(0.0155, 0.085, 8, 14), emerald, put(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05))
  }
  for (const y of [-0.066, 0.066]) drum.add(hoop(0.056, 0.008, 0.008, 40), gold, put(0, y, 0))
  const material = craftMaterial()
  const cylinder = drum.mesh('Tromol', material)
  cylinder.position.set(0, BORE - 0.125, 0.37)
  let turn = 0
  return finishHeld('Blaster Reaktor Emerald', craft, 0x25ff96, {
    objects: [cylinder],
    update(dt, time, heat) {
      material.light.set(heat, time)
      turn += dt * (0.8 + 14 * Math.max(0, heat - 1))
      cylinder.rotation.set(Math.PI / 2, turn, 0)
    },
  })
}

export function makeBlaster(skin: WeaponSkinId | undefined): Held {
  switch (skin) {
    case 'skin_storg_blaster': return prismBlaster()
    case 'skin_mantorg_blaster': return sonarBlaster()
    case 'skin_rage_storg_blaster': return voidCannon()
    case 'skin_rage_penyorg_blaster': return reactorBlaster()
    default: return pulseBlaster()
  }
}

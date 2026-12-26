import * as THREE from 'three'
import { fbm3 } from '../stage/shapes.ts'
import {
  BRASS, Craft, GOLD, IRON, LEATHER, LENS, PLATE, STEEL, craftMaterial, ease, finish, hoop, lathe, lightMaterial, lump, put,
  sheet, sweep, v3,
} from './craft.ts'
import { onBody, piece, type Piece } from './piece.ts'

const TAU = Math.PI * 2
const rad = THREE.MathUtils.degToRad

// --- Lencana Capit Baja -------------------------------------------------------

const SHELL = finish(0xc3202c, 0.12, 0.24)
const TIP = new THREE.Color(0xf4e2cc)

/** One lame of a shoulder guard: a curved plate over the outside of the arm. */
function lame(radius: number, from: number, to: number, reach: number): THREE.BufferGeometry {
  return sheet(
    (u, v, out) => {
      const round = rad(-reach + 2 * reach * u)
      const a = rad(from + (to - from) * v)
      const r = radius * (1 + 0.05 * v)
      out.set(Math.sin(a) * Math.cos(round) * r, Math.cos(a) * r, Math.sin(round) * Math.sin(a) * r * 1.05 + Math.sin(round) * 0.05)
    },
    40, 14,
    (u, v) => 0.034 * ease(0, 0.05, u) * ease(1, 0.95, u) * ease(0, 0.06, v) + 0.006 + 0.012 * ease(0.86, 0.95, v),
  )
}

/** A crab sits on the shoulder: three armour plates and a claw that keeps snapping. */
export function crabPauldron(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const seat = put(0.27, -0.03, 0.02, 0, 0, -0.12)
  const on = (m: THREE.Matrix4) => seat.clone().multiply(m)
  const paint = (skin: { color: THREE.Color; metal: number; rough: number }, u: number, v: number) => {
    const trim = Math.max(ease(0.915, 0.95, v), ease(0.035, 0.015, u), ease(0.965, 0.985, u))
    skin.color.multiplyScalar(0.72 + 0.42 * Math.sin(Math.PI * u) * (1 - 0.4 * v))
    // The next plate throws its shadow on this one.
    skin.color.multiplyScalar(0.4 + 0.6 * ease(0, 0.3, v)).lerp(new THREE.Color(GOLD.color), trim)
    skin.metal = Math.max(skin.metal, trim)
    skin.rough = 0.24 + 0.08 * trim
  }
  craft.add(lame(0.29, 88, 132, 58), SHELL, on(put(0.02, -0.13, 0)), paint)
  craft.add(lame(0.32, 66, 112, 68), SHELL, on(put(0.01, -0.07, 0)), paint)
  craft.add(lame(0.345, 42, 92, 78), SHELL, on(put(0, -0.015, 0)), paint)
  craft.add(lame(0.365, 3, 70, 88), SHELL, on(put(0, 0.03, 0)), paint)
  // Knobs along the ridge, as on a crab's back.
  for (const [a, b, r] of [[28, -34, 0.03], [28, 0, 0.036], [28, 34, 0.03], [52, -20, 0.026], [52, 20, 0.026]] as const) {
    const at = v3(Math.sin(rad(a)) * Math.cos(rad(b)) * 0.365, Math.cos(rad(a)) * 0.365 + 0.02, Math.sin(rad(b)) * Math.sin(rad(a)) * 0.38)
    craft.add(new THREE.SphereGeometry(r, 16, 12), finish(0xe8493c, 0.05, 0.22), on(put(at.x, at.y, at.z)))
  }
  // Fixed jaw with teeth, reaching up and outwards.
  const jaw = (skin: { color: THREE.Color }, _u: number, v: number) => {
    skin.color.multiplyScalar(0.8 + 0.3 * v).lerp(TIP, ease(0.7, 0.92, v))
  }
  craft.add(lump(d => 0.15 + 0.018 * Math.max(0, d.y) + 0.006 * Math.sin(d.x * 14) * Math.sin(d.z * 12), 24), SHELL, on(put(0.29, 0.3, 0.02, 0, 0, -0.5, 1, 1.18, 0.82)))
  craft.add(hoop(0.1, 0.03, 0.04, 40), GOLD, on(put(0.21, 0.2, 0.02, 0, 0, -0.75)))
  craft.add(
    sweep({
      path: [v3(0.33, 0.36, 0.02), v3(0.48, 0.46, 0.02), v3(0.56, 0.6, 0.02), v3(0.5, 0.74, 0.02)],
      width: t => 0.092 * (1 - t) ** 0.62 + 0.004, height: t => 0.078 * (1 - t) ** 0.62 + 0.004, steps: 34,
    }),
    SHELL, on(put(0, 0, 0)), jaw,
  )
  for (let i = 0; i < 4; i++) {
    craft.add(new THREE.SphereGeometry(0.022 - i * 0.002, 12, 8), finish(0xf4e2cc, 0, 0.3), on(put(0.43 + i * 0.022, 0.5 + i * 0.048, 0.02)))
  }
  const armour = craft.mesh('Pelindung', material)

  const thumb = new Craft()
  thumb.add(
    sweep({
      path: [v3(0, 0, 0), v3(0.03, 0.14, 0), v3(0.12, 0.28, 0), v3(0.22, 0.34, 0)],
      width: t => 0.066 * (1 - t) ** 0.6 + 0.004, height: t => 0.058 * (1 - t) ** 0.6 + 0.004, steps: 30,
    }),
    SHELL, null, jaw,
  )
  thumb.add(new THREE.SphereGeometry(0.052, 18, 14), GOLD, put(0, 0.01, 0))
  const pincer = thumb.mesh('Jepit', material)
  const hinge = piece('Engsel', pincer)
  // Same place as on the armour's own seat.
  hinge.applyMatrix4(on(put(0.27, 0.42, 0.02)))
  let snap = 0
  return {
    root: onBody('shoulder', 'Lencana Capit Baja', armour, hinge),
    shoulder: true,
    update({ dt, time }) {
      // Slowly opens, then snaps twice.
      const beat = time % 3.4
      const goal = beat < 2.5 ? 0.34 * ease(0, 1.9, beat) : 0.34 * Math.abs(Math.cos((beat - 2.5) * 7))
      snap = THREE.MathUtils.damp(snap, goal, 26, dt)
      pincer.rotation.z = snap - 0.3
    },
  }
}

// --- Emblem Pusaran Crimson ---------------------------------------------------

const VORTEX = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = length(p), a = atan(p.y, p.x);
  if (r > 1.) discard;
  float arms = .5 + .5 * sin(a * 4. + log(r + .06) * 7. + uTime * 11.);
  float fine = .5 + .5 * sin(a * 9. + log(r + .06) * 15. + uTime * 17.);
  float body = smoothstep(1., .55, r) * (.14 + .86 * arms * arms) * (.7 + .3 * fine);
  float core = exp(-r * r * 13.);
  vec3 color = vec3(1.7, .2, .02) * body + vec3(1.7, .8, .25) * core;
  gl_FragColor = vec4(color, 0.);
}`

/** A plasma turbine on crossed straps in place of the depth gauge. */
export function turbine(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const centre = put(0, 0.955, 0.44, 0.02, 0, 0)
  const face = (m: THREE.Matrix4) => centre.clone().multiply(m)
  const casing = finish(0x2a3140, 0.85, 0.34)
  const plasma = finish(0xff5a22, 0, 0.12, 1.8)
  // Straps run over both shoulders and meet in a buckle on the back.
  for (const side of [1, -1]) {
    const path = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20
      const a = side * (rad(8) + t * rad(166))
      const y = 0.96 + 0.3 * Math.sin(t * Math.PI) - 0.02 * t
      return v3(Math.sin(a) * 0.525, y, Math.cos(a) * 0.525 * 0.86)
    })
    const normalAt = v3(0, 1, 0)
    craft.add(
      sweep({ path, section: PLATE, width: () => 0.018, height: () => 0.058, up: normalAt, steps: 72 }),
      LEATHER, null,
      (skin, u, v) => {
        const stitch = Math.sin(v * 230) > 0.2 ? 1 : 0
        const edge = Math.abs(Math.abs(((u + 0.25) % 0.5) - 0.25) - 0.18)
        skin.color.multiplyScalar(0.85 + 0.3 * Math.sin(Math.PI * v)).lerp(new THREE.Color(0xe3b98a), stitch * ease(0.03, 0.01, edge) * 0.8)
      },
    )
    craft.add(new THREE.SphereGeometry(0.03, 14, 10), BRASS, put(side * 0.51, 1.24, 0.02))
  }
  craft.add(lathe([[0, 0.03], [0.09, 0.028], [0.12, 0.01], [0.12, -0.02], [0, -0.03]], 6), finish(0xb98a45, 1, 0.3), put(0, 0.95, -0.462, -Math.PI / 2, 0, 0))
  craft.add(new THREE.SphereGeometry(0.045, 20, 14), plasma, put(0, 0.95, -0.49, 0, 0, 0, 1, 1, 0.5))
  // Housing with cooling teeth.
  craft.add(lathe([[0.2, -0.03], [0.262, -0.03], [0.275, 0], [0.272, 0.06], [0.25, 0.092], [0.222, 0.096], [0.208, 0.08], [0.2, 0.02]], 72), casing, face(put(0, 0, 0, Math.PI / 2, 0, 0)))
  craft.add(hoop(0.242, 0.016, 0.014, 72), GOLD, face(put(0, 0, 0.094, Math.PI / 2, 0, 0)))
  craft.add(new THREE.CylinderGeometry(0.21, 0.21, 0.01, 48), finish(0x120a0c, 0, 0.7), face(put(0, 0, 0.018, Math.PI / 2, 0, 0)))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    craft.add(sweep({ path: [v3(0, 0, 0), v3(0, 0.05, 0.012), v3(0, 0.085, 0.045)], section: PLATE, width: () => 0.02, height: () => 0.012, steps: 8, lids: true }), i % 3 ? casing : GOLD, face(put(Math.sin(a) * 0.255, Math.cos(a) * 0.255, 0.02, 0, 0, -a)))
  }
  const housing = craft.mesh('Rumah turbin', material)

  const fan = new Craft()
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU
    fan.add(
      sweep({
        path: [v3(0, 0.03, 0), v3(0.012, 0.1, 0.006), v3(0.045, 0.19, 0.004)], section: LENS,
        width: t => 0.03 + 0.028 * t, height: () => 0.008, turn: t => 0.75 - 0.4 * t, up: v3(0, 0, 1), steps: 16,
      }),
      finish(0x2b3342, 0.9, 0.3), new THREE.Matrix4().makeRotationZ(a),
      (skin, _u, v) => {
        skin.color.lerp(new THREE.Color(plasma.color), ease(0.55, 1, v))
        skin.glow = 1.5 * ease(0.6, 1, v)
        skin.metal *= 1 - ease(0.6, 1, v)
      },
    )
  }
  fan.add(lathe([[0, 0.06], [0.03, 0.05], [0.048, 0.02], [0.05, -0.02]], 32), GOLD, put(0, 0, 0, Math.PI / 2, 0, 0))
  const rotor = piece('Baling', fan.mesh('Baling-baling', material))
  rotor.applyMatrix4(face(put(0, 0, 0.05)))
  const uniforms = { uTime: { value: 0 } }
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(0.205, 40), lightMaterial(VORTEX, uniforms))
  vortex.applyMatrix4(face(put(0, 0, 0.03)))
  vortex.renderOrder = 5
  let turn = 0
  return {
    root: onBody('emblem', 'Emblem Pusaran Crimson', housing, rotor, vortex),
    update({ dt, time, ahead, aside }) {
      const pace = Math.min(1, Math.hypot(ahead, aside) / 7.5)
      turn -= dt * (5 + 13 * pace)
      rotor.children[0].rotation.z = turn
      uniforms.uTime.value = time
      material.light.set(0.85 + 0.2 * Math.sin(time * 3) + 0.5 * pace, time)
    },
  }
}

// --- Bahu Kawah Hidrolik ------------------------------------------------------

/** A smoking crater on the shoulder, held by hydraulic struts. */
export function magmaGuard(): Piece {
  const craft = new Craft()
  const material = craftMaterial()
  const lava = new THREE.Color(0xff4a12)
  const hot = new THREE.Color(0xffc04a)
  const seat = put(0.31, 0.08, 0.02, 0, 0, -0.42)
  const on = (m: THREE.Matrix4) => seat.clone().multiply(m)
  const crack = (d: THREE.Vector3) => {
    // Ridges of a noise field run together like cracks in cooling rock.
    const n = fbm3(d.x * 2.6 + 7, d.y * 2.6, d.z * 2.6 + 3, 3)
    const m = fbm3(d.x * 5.2 - 4, d.y * 5.2 + 9, d.z * 5.2, 2)
    return Math.min(Math.abs(n - 0.5) * 7, Math.abs(m - 0.5) * 9 + 0.2)
  }
  const rock = lump(d => {
    // The top is broken in: a crater with a raised lip.
    const polar = Math.acos(Math.max(-1, Math.min(1, d.y)))
    const lip = 0.05 * Math.exp(-(((polar - 0.52) / 0.13) ** 2))
    const bowl = 0.2 * ease(0.46, 0.14, polar)
    const rough = 0.05 * (fbm3(d.x * 3.4, d.y * 3.4 + 5, d.z * 3.4, 4) - 0.5)
    return 0.34 + lip - bowl + rough - 0.022 * ease(0.3, 0.05, crack(d))
  }, 64)
  craft.add(rock, finish(0x241b20, 0.1, 0.62), on(put(0, 0, 0, 0, 0, 0, 1, 0.94, 1)), (skin, _u, _v, at, normal) => {
    const d = at.clone().sub(v3(0.31, 0.08, 0.02)).applyAxisAngle(v3(0, 0, 1), 0.42).normalize()
    const polar = Math.acos(Math.max(-1, Math.min(1, d.y)))
    const seam = ease(0.26, 0.08, crack(d)) * ease(2.3, 1.2, polar)
    const pool = ease(0.42, 0.3, polar)
    const heat = Math.max(seam, pool)
    skin.color.multiplyScalar(0.75 + 0.5 * Math.max(0, normal.y)).lerp(lava, heat).lerp(hot, Math.max(pool * 0.7, ease(0.12, 0.03, crack(d)) * 0.6 * seam))
    skin.glow = heat * 1.7
  })
  // Steel hoops and struts keep the mountain together.
  craft.add(hoop(0.352, 0.03, 0.045, 80, PLATE), IRON, on(put(0, -0.1, 0)))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    craft.add(new THREE.SphereGeometry(0.024, 12, 8), STEEL, on(put(Math.sin(a) * 0.385, -0.1, Math.cos(a) * 0.385)))
  }
  for (const z of [0.2, -0.2]) {
    craft.add(sweep({ path: [v3(0.37, -0.3, z * 1.2), v3(0.36, -0.02, z * 1.1)], width: () => 0.036, steps: 4, lids: true }), IRON, on(put(0, 0, 0)))
    craft.add(sweep({ path: [v3(0.36, -0.02, z * 1.1), v3(0.33, 0.2, z * 0.9)], width: () => 0.02, steps: 4, lids: true }), STEEL, on(put(0, 0, 0)))
    craft.add(new THREE.SphereGeometry(0.036, 14, 10), GOLD, on(put(0.33, 0.21, z * 0.9)))
    craft.add(new THREE.SphereGeometry(0.044, 14, 10), GOLD, on(put(0.37, -0.31, z * 1.2)))
  }
  const mesh = craft.mesh('Kawah', material)

  // Embers rise from the pool.
  const count = 14
  const seeds = new Float32Array(count * 4)
  const quad = new Float32Array(count * 12)
  const index: number[] = []
  for (let i = 0; i < count; i++) {
    const r = Math.random
    for (let k = 0; k < 4; k++) quad.set([k & 1 ? 1 : -1, k & 2 ? 1 : -1, i], i * 12 + k * 3)
    seeds.set([r(), r(), r(), r()], i * 4)
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(quad, 3))
  geometry.setIndex(index)
  const uniforms = { uTime: { value: 0 }, uSeeds: { value: Array.from({ length: count }, (_, i) => new THREE.Vector4(...seeds.slice(i * 4, i * 4 + 4))) }, uBlow: { value: new THREE.Vector3() } }
  const embers = new THREE.Mesh(
    geometry,
    lightMaterial(
      /* glsl */ `
varying vec3 vSpark;
void main() {
  float r = length(vSpark.xy);
  float body = exp(-r * r * 7.);
  gl_FragColor = vec4(mix(vec3(1.7, .35, .05), vec3(1.8, 1.1, .4), body * vSpark.z) * body * vSpark.z * 1.6, 0.);
}`,
      uniforms,
      /* glsl */ `
uniform float uTime;
uniform vec4 uSeeds[${count}];
uniform vec3 uBlow;
varying vec3 vSpark;
void main() {
  vec4 seed = uSeeds[int(position.z)];
  float t = fract(uTime * (.35 + seed.x * .4) + seed.y);
  float a = seed.z * 6.2832;
  vec3 at = vec3(cos(a) * .13 * seed.w + sin(uTime * 3. + a) * .05 * t, .1 + t * .62, sin(a) * .13 * seed.w + cos(uTime * 2.6 + a) * .05 * t) + uBlow * t * t;
  vSpark = vec3(position.xy, (1. - t) * smoothstep(0., .1, t));
  vec4 eye = modelViewMatrix * vec4(at, 1.);
  eye.xy += position.xy * (.016 + .012 * seed.x) * (1. - t * .6);
  gl_Position = projectionMatrix * eye;
}`,
    ),
  )
  embers.frustumCulled = false
  // Its corners are placed by the shader, so they say nothing about its size.
  embers.userData.loose = true
  embers.renderOrder = 5
  embers.position.set(0.31, 0.08, 0.02)
  return {
    root: onBody('shoulder', 'Bahu Kawah Hidrolik', mesh, embers),
    shoulder: true,
    update({ time, ahead, aside }) {
      uniforms.uTime.value = time
      uniforms.uBlow.value.set(-aside * 0.1, 0, -ahead * 0.1)
      material.light.set(0.85 + 0.25 * Math.sin(time * 2.2) + 0.1 * Math.sin(time * 7.3), time)
    },
  }
}

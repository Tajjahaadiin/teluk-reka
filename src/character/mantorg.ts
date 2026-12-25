import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const FISH_Y = 1.38

export interface MantorgStyle {
  body?: string
  wing?: string
  engine?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.46, metalness = 0.06) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

/** Build a 2D shape from (x, z) world-top points so rotateX(-PI/2) keeps +z forward and +y up. */
function makePlanarShape(pts: Pair[], side = 1) {
  const vecs = pts.map(([x, z]) => new THREE.Vector2(x * side, -z))
  if (THREE.ShapeUtils.isClockWise(vecs)) vecs.reverse()
  const shape = new THREE.Shape(vecs)
  shape.closePath()
  return shape
}

/** Apply graceful manta gull-wing upward sweep to wing-space geometries (planar inner, upturned tip). */
function bendWing(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position
  const span = 2.25
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const u = Math.min(1.15, Math.max(0, Math.abs(x) / span))
    // Linear gentle rise across broad inner wing (zero chord dip), curving upward toward wingtip.
    const inner = 0.08 * u
    const tipCurl = u > 0.42 ? 0.36 * Math.pow((u - 0.42) / 0.58, 1.85) : 0
    pos.setY(i, y + inner + tipCurl)
  }
  return toCreasedNormals(geo, Math.PI / 3, 1e-4)
}

// Mantorg: sleek slate-navy manta-ray mech — sweeping upturned wings with cream tips,
// sea-teal leading armor, coral/gold trailing accents, glowing cyan Y-veins, twin turbo-thrusters,
// clean forward-curving cephalic horn blades, and articulated tail with twin-prong plasma emitter.
export function createMantorg() {
  const root = new THREE.Group()
  root.name = 'Mantorg'
  const fish = new THREE.Group()
  fish.name = 'Ikan Mantorg'
  fish.position.y = FISH_Y
  root.add(fish)

  const navy = finish('Badan Navy', 0x344e60, 0.44, 0.08)
  const navyDeep = finish('Navy Tua', 0x253846, 0.5, 0.12)
  const cream = finish('Panel Krem', 0xebe3cd, 0.48, 0.03)
  const teal = finish('Panel Teal', 0x59aba8, 0.44, 0.06)
  const coral = finish('Panel Koral', 0xe47052, 0.46, 0.04)
  const engine = finish('Mesin Kuning', 0xebb347, 0.42, 0.12)
  const steel = finish('Baja', 0x93a3ad, 0.26, 0.58)
  const dark = finish('Mulut', 0x1a2530, 0.52, 0.05)
  const accent = finish('Cahaya Cyan', 0x5ef2f2, 0.14, 0.06)
  accent.emissive.setHex(0x5ef2f2)
  accent.emissiveIntensity = 0.95
  const glow = finish('Kilau Cyan', 0xc8fff8, 0.14, 0.04)
  glow.emissive.setHex(0x7ff0e8)
  glow.emissiveIntensity = 0.7

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function box(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.24
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  // --- Body: streamlined smooth manta fuselage (nose +Z, tail -Z) ---
  function createBodyGeo() {
    let geo: THREE.BufferGeometry = new THREE.SphereGeometry(1, 32, 24)
    geo.deleteAttribute('uv')
    geo.deleteAttribute('normal')
    geo = mergeVertices(geo, 1e-4)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i)
      let y = pos.getY(i)
      const z = pos.getZ(i)
      const shoulder = 1 + 0.26 * Math.exp(-Math.pow(z - 0.16, 2) * 2.2)
      const rearTaper = z < 0 ? 1 - 0.44 * Math.pow(-z, 1.45) : 1 - 0.14 * Math.pow(z, 1.8)
      x *= 0.78 * shoulder * rearTaper
      y *= 0.44 * (z > 0.35 ? 1 - 0.18 * (z - 0.35) : 1) * (z < -0.25 ? 1 - 0.32 * (-z - 0.25) : 1)
      if (y < 0) y *= 0.8
      if (z > 0.45) y -= (z - 0.45) * 0.12
      pos.setXYZ(i, x, y, z * 1.22)
    }
    geo.computeVertexNormals()
    return geo
  }

  const body = new THREE.Group()
  body.name = 'Badan Mantorg'
  fish.add(body)
  add(body, createBodyGeo(), navy)

  // Warm cream-beige segmented belly underside.
  const bellyGeo = new THREE.SphereGeometry(1, 32, 24)
  bellyGeo.scale(0.54, 0.16, 0.72)
  add(body, bellyGeo, cream, [0, -0.26, 0.26])
  const bellyRearGeo = new THREE.SphereGeometry(1, 32, 24)
  bellyRearGeo.scale(0.38, 0.13, 0.44)
  add(body, bellyRearGeo, cream, [0, -0.21, -0.48])

  // Coral-orange hexagonal forehead plate.
  const noseHex = makePlanarShape([
    [0, 0.17], [0.18, 0.08], [0.16, -0.11], [0, -0.17], [-0.16, -0.11], [-0.18, 0.08],
  ])
  const noseHexGeo = new THREE.ExtrudeGeometry(noseHex, {
    depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 18,
  })
  noseHexGeo.translate(0, 0, -0.025)
  noseHexGeo.rotateX(-Math.PI / 2)
  const nosePlate = add(body, toCreasedNormals(noseHexGeo, Math.PI / 3, 1e-4), coral, [0, 0.37, 0.66])
  nosePlate.rotation.x = 0.24

  // Cream-beige dorsal shoulder armor bands + golden-yellow tabs + glowing cyan shoulder bars.
  for (const side of [-1, 1]) {
    const shoulderShape = makePlanarShape([
      [0.24, 0.5], [0.58, 0.42], [0.84, 0.2], [0.76, -0.14], [0.46, -0.04], [0.22, 0.2],
    ], side)
    const shoulderGeo = new THREE.ExtrudeGeometry(shoulderShape, {
      depth: 0.055, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 3, curveSegments: 18,
    })
    shoulderGeo.translate(0, 0, -0.025)
    shoulderGeo.rotateX(-Math.PI / 2)
    // Curve the outer edge downward to hug the rounded torso flank.
    const pos = shoulderGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const drop = Math.max(0, Math.abs(x) - 0.36)
      pos.setY(i, pos.getY(i) + 0.38 - 0.42 * drop * drop - Math.max(0, z - 0.2) * 0.14)
    }
    add(body, toCreasedNormals(shoulderGeo, Math.PI / 3, 1e-4), cream)

    // Small golden-yellow tab behind the cream shoulder plate.
    box(body, engine, [side * 0.58, 0.33, -0.02], [0.16, 0.05, 0.16], [0.06, side * -0.25, side * -0.22])

    // Glowing cyan seam bar along the rear shoulder carapace edge.
    box(body, accent, [side * 0.46, 0.36, -0.26], [0.26, 0.032, 0.045], [0.08, side * 0.42, side * -0.22])
  }
  // Subtle dorsal spine cyan strip.
  box(body, accent, [0, 0.43, 0.32], [0.045, 0.03, 0.3], [0.18, 0, 0])

  // Compact dark-slate dorsal fin with golden-yellow rear edge strip.
  const finShape = new THREE.Shape()
  const finPts: Pair[] = [[0.24, 0], [0.02, 0.32], [-0.14, 0.38], [-0.22, 0.16], [-0.22, -0.02]]
  finPts.forEach(([z, y], i) => (i === 0 ? finShape.moveTo(z, y) : finShape.lineTo(z, y)))
  finShape.closePath()
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.075, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 18,
  })
  finGeo.translate(0, 0, -0.0375)
  finGeo.rotateY(-Math.PI / 2)
  add(body, toCreasedNormals(finGeo, Math.PI / 3, 1e-4), navyDeep, [0, 0.32, -0.64])
  box(body, engine, [0, 0.49, -0.82], [0.05, 0.18, 0.05], [0.16, 0, 0])

  // Dark-slate tail root socket.
  const socket = add(body, new THREE.CylinderGeometry(0.16, 0.21, 0.22, 24), navyDeep, [0, 0.12, -1.14])
  socket.rotation.x = Math.PI / 2

  // --- Front Head: wide horizontal manta mouth + sleek forward-curving cephalic horn blades ---
  const mouth = new THREE.Group()
  mouth.position.set(0, -0.1, 1.06)
  fish.add(mouth)

  const cavityGeo = new THREE.BoxGeometry(0.56, 0.18, 0.22)
  add(mouth, cavityGeo, dark, [0, 0, 0.02])
  // Cream upper lip arch & lower jaw plate.
  box(mouth, cream, [0, 0.11, 0.08], [0.58, 0.07, 0.18], [-0.22, 0, 0])
  box(mouth, cream, [0, -0.11, 0.07], [0.52, 0.07, 0.18], [0.18, 0, 0])

  // Two clean, sleek forward-curving cream-beige cephalic horn blades (left & right, NO U-loop).
  for (const side of [-1, 1]) {
    // Coral cheek collar at horn root.
    box(mouth, coral, [side * 0.34, -0.05, 0.04], [0.1, 0.15, 0.14], [0.15, side * -0.2, 0])

    const bladeShape = new THREE.Shape()
    bladeShape.moveTo(0, 0.06)
    bladeShape.bezierCurveTo(0.16, 0.05, 0.32, 0.01, 0.44, 0.06)
    bladeShape.lineTo(0.46, 0.02)
    bladeShape.bezierCurveTo(0.32, -0.08, 0.16, -0.09, 0, -0.07)
    bladeShape.closePath()
    const hornGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.08, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 3, curveSegments: 18,
    })
    hornGeo.translate(0, 0, -0.04)
    hornGeo.rotateY(-Math.PI / 2)
    // Curve horn tip gently inward toward the centerline.
    const pos = hornGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      const u = Math.max(0, z / 0.46)
      pos.setX(i, pos.getX(i) - side * 0.12 * u * u)
    }
    add(mouth, toCreasedNormals(hornGeo, Math.PI / 3, 1e-4), cream, [side * 0.36, -0.04, 0.08])
  }

  // --- Eyes: glowing cyan circular orbs seated cleanly in dark bezels on outer brow corners ---
  const eyes: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const eye = new THREE.Group()
    eye.position.set(side * 0.56, 0.09, 0.78)
    eye.rotation.set(-0.08, side * 0.76, 0)
    body.add(eye)
    add(eye, new THREE.CylinderGeometry(0.165, 0.185, 0.1, 24), navyDeep).rotation.x = Math.PI / 2
    add(eye, new THREE.TorusGeometry(0.14, 0.02, 12, 24), steel, [0, 0, 0.05])
    const orb = add(eye, new THREE.SphereGeometry(0.125, 24, 16), accent, [0, 0, 0.03])
    orb.scale.set(1, 1, 0.58)
    const pupil = add(eye, new THREE.SphereGeometry(0.068, 20, 14), glow, [0, 0, 0.06])
    pupil.scale.set(1, 1, 0.55)
    eyes.push(eye)
  }

  // --- Wings: sweeping curved manta wings with upturned cream tips, teal leading plates,
  // coral/gold trailing accents, and glowing cyan Y-veins ---
  interface Wing {
    group: THREE.Group
    rest: THREE.Euler
    side: number
  }
  const wings: Wing[] = []

  function buildWingBlade(side: number) {
    const pts: Pair[] = [
      [0.04, 0.68],
      [0.48, 0.62],
      [0.98, 0.44],
      [1.46, 0.2],
      [1.88, -0.02],
      [2.22, -0.18],
      [2.12, -0.34],
      [1.68, -0.39],
      [1.22, -0.47],
      [0.72, -0.58],
      [0.04, -0.64],
    ]
    const shape = makePlanarShape(pts, side)
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.11, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 3, curveSegments: 18,
    })
    geo.translate(0, 0, -0.055)
    geo.rotateX(-Math.PI / 2)
    return bendWing(geo)
  }

  function buildWingPanel(side: number, pts: Pair[], bottomY = 0.052, height = 0.036) {
    const shape = makePlanarShape(pts, side)
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 18,
    })
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, bottomY, 0)
    return bendWing(geo)
  }

  for (const side of [-1, 1]) {
    const wing = new THREE.Group()
    wing.position.set(side * 0.56, 0.01, 0.04)
    wing.rotation.z = side * 0.06
    body.add(wing)

    // Base dark-slate manta wing blade.
    add(wing, buildWingBlade(side), navy)

    // Upturned cream-beige wingtip cap.
    add(wing, buildWingPanel(side, [
      [1.72, 0.08], [2.02, -0.04], [2.24, -0.18], [2.13, -0.35], [1.78, -0.38], [1.9, -0.17],
    ], 0.046, 0.052), cream)

    // Two segmented sea-teal leading-edge armor plates.
    add(wing, buildWingPanel(side, [
      [0.44, 0.65], [1.04, 0.45], [0.96, 0.27], [0.4, 0.46],
    ], 0.052, 0.042), teal)
    add(wing, buildWingPanel(side, [
      [1.1, 0.42], [1.7, 0.11], [1.6, -0.06], [1.02, 0.24],
    ], 0.052, 0.042), teal)

    // Coral-orange shoulder joint fairing at leading wing root.
    add(wing, buildWingPanel(side, [
      [0.04, 0.7], [0.42, 0.66], [0.38, 0.43], [0.1, 0.42], [0.02, 0.55],
    ], 0.05, 0.056), coral)

    // Coral-orange + golden-yellow trailing-edge accent plates.
    add(wing, buildWingPanel(side, [
      [0.7, -0.6], [1.18, -0.49], [1.14, -0.35], [0.72, -0.45],
    ], 0.052, 0.04), coral)
    add(wing, buildWingPanel(side, [
      [1.22, -0.48], [1.64, -0.41], [1.6, -0.29], [1.2, -0.35],
    ], 0.052, 0.04), engine)

    // Single crisp glowing cyan Y-circuit vein inset on upper wing surface.
    const yVein: Pair[] = [
      [0.24, 0.16],
      [1.02, 0.05],
      [1.58, 0.15],
      [1.6, 0.1],
      [1.07, 0.0],
      [1.62, -0.22],
      [1.58, -0.27],
      [1.0, -0.03],
      [0.22, 0.1],
    ]
    add(wing, buildWingPanel(side, yVein, 0.062, 0.026), accent)

    wings.push({ group: wing, rest: wing.rotation.clone(), side })
  }

  // --- Twin Rear Turbo-Thrusters (yellow barrel, coral front collar, silver nose cone) ---
  for (const side of [-1, 1]) {
    const eng = new THREE.Group()
    eng.position.set(side * 0.42, 0.31, -0.64)
    eng.rotation.set(0.2, side * 0.1, side * -0.14)
    body.add(eng)

    add(eng, new THREE.CylinderGeometry(0.165, 0.17, 0.34, 24), engine).rotation.x = Math.PI / 2
    add(eng, new THREE.CylinderGeometry(0.15, 0.17, 0.1, 24), coral, [0, 0, 0.2]).rotation.x = Math.PI / 2
    add(eng, new THREE.ConeGeometry(0.135, 0.22, 24), steel, [0, 0, 0.35]).rotation.x = Math.PI / 2
    add(eng, new THREE.CylinderGeometry(0.16, 0.125, 0.1, 24), navyDeep, [0, 0, -0.2]).rotation.x = Math.PI / 2
  }

  // --- Articulated Segmented Tail ending in twin-prong emitter + glowing cyan plasma blade ---
  const tail = new THREE.Group()
  tail.position.set(0, 0.12, -1.18)
  tail.rotation.x = -1.96
  fish.add(tail)

  const tailSegs: { group: THREE.Group; rest: THREE.Euler }[] = []
  let parent: THREE.Object3D = tail
  const tailSpec: { len: number; r: number; mat: THREE.Material; bend: number }[] = [
    { len: 0.24, r: 0.135, mat: navy, bend: 0 },
    { len: 0.22, r: 0.12, mat: cream, bend: -0.09 },
    { len: 0.22, r: 0.105, mat: navy, bend: -0.08 },
    { len: 0.2, r: 0.09, mat: cream, bend: 0.1 },
    { len: 0.18, r: 0.078, mat: navy, bend: 0.12 },
    { len: 0.16, r: 0.068, mat: cream, bend: 0.12 },
  ]
  tailSpec.forEach((spec, i) => {
    const seg = new THREE.Group()
    seg.position.y = i === 0 ? 0 : tailSpec[i - 1].len
    seg.rotation.x = spec.bend
    parent.add(seg)
    add(seg, new THREE.CylinderGeometry(spec.r * 0.9, spec.r, spec.len, 20), spec.mat, [0, spec.len / 2, 0])
    if (i > 0) {
      add(seg, new THREE.CylinderGeometry(spec.r * 0.72, spec.r * 0.72, 0.04, 20), accent)
    }
    tailSegs.push({ group: seg, rest: seg.rotation.clone() })
    parent = seg
  })

  // Twin-prong metallic grey pincer emitter + glowing cyan plasma blade.
  const emitter = new THREE.Group()
  emitter.position.y = tailSpec[tailSpec.length - 1].len
  parent.add(emitter)

  const pincerShape = new THREE.Shape()
  pincerShape.moveTo(-0.055, 0)
  pincerShape.lineTo(0.055, 0)
  pincerShape.lineTo(0.11, 0.12)
  pincerShape.lineTo(0.075, 0.27)
  pincerShape.lineTo(0.035, 0.24)
  pincerShape.lineTo(0.055, 0.12)
  pincerShape.lineTo(0.025, 0.07)
  pincerShape.lineTo(-0.025, 0.07)
  pincerShape.lineTo(-0.055, 0.12)
  pincerShape.lineTo(-0.035, 0.24)
  pincerShape.lineTo(-0.075, 0.27)
  pincerShape.lineTo(-0.11, 0.12)
  pincerShape.closePath()
  const pincerGeo = new THREE.ExtrudeGeometry(pincerShape, {
    depth: 0.06, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 18,
  })
  pincerGeo.translate(0, 0, -0.03)
  pincerGeo.rotateY(Math.PI / 2)
  add(emitter, toCreasedNormals(pincerGeo, Math.PI / 3, 1e-4), steel)

  // Glowing cyan plasma core & pointed blade shooting from the pincer throat.
  add(emitter, new THREE.SphereGeometry(0.042, 18, 12), glow, [0, 0.11, 0])
  const blade = add(emitter, new THREE.ConeGeometry(0.042, 0.34, 20), accent, [0, 0.31, 0])
  blade.scale.set(0.65, 1, 1.35)

  const rest = {
    fishY: fish.position.y,
    fishRot: fish.rotation.clone(),
    tail: tail.rotation.clone(),
    wings: wings.map(w => w.rest.clone()),
    eyes: eyes.map(e => e.rotation.clone()),
  }

  function pose(mode: string, time: number) {
    const t = time
    const gliding = mode === 'swim' || mode === 'dash' || mode === 'greet'
    const speed = mode === 'dash' ? 5.6 : mode === 'greet' ? 2.8 : 2.0
    const flapAmp = mode === 'dash' ? 0.24 : mode === 'greet' ? 0.16 : 0.22
    const bob = mode === 'swim' ? Math.sin(t * 1.7) * 0.06
      : mode === 'dash' ? Math.sin(t * 3.6) * 0.04
        : mode === 'greet' ? Math.sin(t * 2.2) * 0.07 : Math.sin(t * 1.1) * 0.02

    fish.position.y = rest.fishY + bob
    fish.rotation.copy(rest.fishRot)
    fish.rotation.x = mode === 'dash' ? -0.08
      : mode === 'greet' ? 0.08 + Math.sin(t * 2.2) * 0.03
        : mode === 'swim' ? Math.sin(t * 1.7 + 0.6) * 0.025 : 0
    fish.rotation.z = mode === 'greet' ? Math.sin(t * 2.2) * 0.06
      : mode === 'swim' ? Math.sin(t * 1.0) * 0.035 : 0
    fish.rotation.y = mode === 'greet' ? Math.sin(t * 1.4) * 0.12 : 0

    wings.forEach(({ group, side }, index) => {
      group.rotation.copy(rest.wings[index])
      const flap = gliding ? Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * flapAmp : 0
      group.rotation.z = rest.wings[index].z + side * flap
      group.rotation.x = rest.wings[index].x + (gliding ? Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * 0.05 : 0)
    })

    tail.rotation.copy(rest.tail)
    tail.rotation.x = rest.tail.x + (gliding ? Math.sin(t * speed * 0.8) * 0.08 : Math.sin(t * 1.2) * 0.02)
    tailSegs.forEach((seg, i) => {
      seg.group.rotation.copy(seg.rest)
      seg.group.rotation.x = seg.rest.x + (gliding ? Math.sin(t * speed * 0.8 - i * 0.5) * 0.09 : Math.sin(t * 1.0 - i * 0.4) * 0.02)
    })
    eyes.forEach((eye, index) => {
      eye.rotation.copy(rest.eyes[index])
      eye.rotation.y += mode === 'greet' ? Math.sin(t * 1.4) * 0.1 : Math.sin(t * 0.6 + index) * 0.05
    })
    accent.emissiveIntensity = 0.85 + Math.sin(t * (mode === 'dash' ? 6 : 2.2)) * 0.25
    glow.emissiveIntensity = 0.65 + Math.sin(t * 2.6) * 0.2
  }

  function style(options: MantorgStyle) {
    navy.color.set(options.body ?? '#344e60')
    navyDeep.color.set(options.body ?? '#344e60').multiplyScalar(0.72)
    cream.color.set(options.wing ?? '#ebe3cd')
    engine.color.set(options.engine ?? '#ebb347')
    const glowHex = options.accent ?? '#5ef2f2'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
    glow.color.set(glowHex).lerp(new THREE.Color(0xffffff), 0.55)
    glow.emissive.set(glowHex)
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) material.wireframe = !!options.wire
      }
    })
  }

  pose('still', 0)
  return { root, pose, style }
}

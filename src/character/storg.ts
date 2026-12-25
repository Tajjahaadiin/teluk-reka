import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const CORE_Y = 1.5

export interface StorgStyle {
  body?: string
  plate?: string
  cannon?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.5, metalness = 0.03) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

// Merge static parts inside an articulated group per material so draw calls stay lean.
function batchJoint(source: THREE.Group) {
  const joint = new THREE.Group()
  joint.name = source.name
  joint.position.copy(source.position)
  joint.rotation.copy(source.rotation)

  source.position.set(0, 0, 0)
  source.rotation.set(0, 0, 0)
  source.updateMatrixWorld(true)

  const buckets = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>()
  source.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return
    let list = buckets.get(obj.material)
    if (!list) {
      list = []
      buckets.set(obj.material, list)
    }
    const g = obj.geometry.clone()
    g.applyMatrix4(obj.matrixWorld)
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr)
    }
    if (!g.index) {
      const count = g.getAttribute('position').count
      g.setIndex(Array.from({ length: count }, (_, i) => i))
    }
    list.push(g)
  })

  for (const [material, parts] of buckets) {
    const merged = mergeGeometries(parts, false)
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    joint.add(mesh)
  }
  return joint
}

// Weld seam vertices and recompute smooth normals for organic vinyl meshes.
function smoothWeld(geo: THREE.BufferGeometry) {
  if (geo.getAttribute('uv')) geo.deleteAttribute('uv')
  if (geo.getAttribute('normal')) geo.deleteAttribute('normal')
  const welded = mergeVertices(geo, 1e-4)
  welded.computeVertexNormals()
  return welded
}

// Arm profile helpers so organic arms, ochre patches, tube-feet, studs, and armor align flush.
function armCenterY(u: number) {
  return -0.10 * u * u
}

function armHalfW(u: number) {
  return 0.46 * Math.pow(Math.max(0.001, 1 - 0.95 * u), 0.68)
}

function armTopH(u: number) {
  return 0.24 * (1 - 0.38 * u)
}

function armBotH(u: number) {
  return 0.18 * (1 - 0.35 * u)
}

function armTopY(u: number) {
  return armCenterY(u) + armTopH(u)
}

function armTopSlope(u: number, length: number) {
  const du = 0.01
  const u0 = Math.max(0, u - du)
  const u1 = Math.min(1, u + du)
  return Math.atan2(armTopY(u1) - armTopY(u0), (u1 - u0) * length)
}

// Smooth tapered trapezoidal armor plate with 3-segment chamfered bevels.
function createArmorPlateGeo(length: number, widthBack: number, widthFront: number, depth: number, bevel = 0.028) {
  const hl = length * 0.5
  const wb = widthBack * 0.5
  const wf = widthFront * 0.5
  const r = Math.min(bevel * 1.4, hl * 0.28, wf * 0.28)
  const shape = new THREE.Shape()
  shape.moveTo(-hl + r, -wb)
  shape.lineTo(hl - r, -wf)
  shape.quadraticCurveTo(hl, -wf, hl, -wf + r)
  shape.lineTo(hl, wf - r)
  shape.quadraticCurveTo(hl, wf, hl - r, wf)
  shape.lineTo(-hl + r, wb)
  shape.quadraticCurveTo(-hl, wb, -hl, wb - r)
  shape.lineTo(-hl, -wb + r)
  shape.quadraticCurveTo(-hl, -wb, -hl + r, -wb)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 12,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
  })
  geo.translate(0, 0, -depth * 0.5)
  geo.rotateX(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

// Storg: coral-red cyborg starfish — 3 smooth vinyl coral arms with ochre patches & gold/cyan studs,
// 2 segmented cream/slate armored arms (one with a brass cannon nozzle), central optical reactor core,
// and rounded tube-feet underneath.
export function createStorg() {
  const root = new THREE.Group()
  root.name = 'Storg'

  const coral = finish('Tubuh Koral', 0xee6a4c, 0.50, 0.03)
  const coralDeep = finish('Koral Tua', 0xd4523a, 0.52, 0.03)
  const plateMat = finish('Perisai Krem', 0xf3e7c9, 0.48, 0.04)
  const creamDark = finish('Krem Tua', 0xe0cfa8, 0.54, 0.04)
  const navy = finish('Navy', 0x2c3a4a, 0.28, 0.36)
  const steel = finish('Baja', 0x9aa7b2, 0.28, 0.58)
  const gold = finish('Kuningan', 0xf0a02a, 0.28, 0.34)
  const goldTip = finish('Ujung Kuningan', 0xffc94b, 0.28, 0.30)
  const yellow = finish('Bintik Kuning', 0xf5c542, 0.50, 0.03)
  const sucker = finish('Pengisap', 0xf6c98a, 0.54, 0.02)
  const accent = finish('Inti Reaktor', 0x4fe0d2, 0.14, 0.08)
  accent.emissive.setHex(0x1fd2c2)
  accent.emissiveIntensity = 0.9
  const glow = finish('Kilau Reaktor', 0xb6fff6, 0.14, 0.05)
  glow.emissive.setHex(0x5ce6d8)
  glow.emissiveIntensity = 0.65

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function box(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.26
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  const rivetGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.05, 14)
  const tubeFootGeo = new THREE.SphereGeometry(0.072, 14, 10)

  // --- Central body & reactor hub (built into bodyStatic, batched to lean draw calls) ---
  const bodyStatic = new THREE.Group()
  bodyStatic.position.y = CORE_Y
  bodyStatic.name = 'Inti Storg'

  function createCoreGeo() {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -0.22),
      new THREE.Vector2(0.55, -0.22),
      new THREE.Vector2(0.84, -0.19),
      new THREE.Vector2(0.93, -0.11),
      new THREE.Vector2(0.96, 0.0),
      new THREE.Vector2(0.92, 0.11),
      new THREE.Vector2(0.83, 0.20),
      new THREE.Vector2(0.62, 0.28),
      new THREE.Vector2(0.32, 0.32),
      new THREE.Vector2(0.0, 0.335),
    ]
    return smoothWeld(new THREE.LatheGeometry(profile, 32))
  }
  add(bodyStatic, createCoreGeo(), coral)

  // Cream central armor ring with 4 chamfered plates, rivets, and glossy cyan reactor core (32 radial).
  const ring = new THREE.Group()
  ring.position.y = 0.29
  bodyStatic.add(ring)
  add(ring, new THREE.TorusGeometry(0.62, 0.125, 16, 32), plateMat, [0, 0, 0]).rotation.x = Math.PI / 2

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    const plate = add(
      ring,
      createArmorPlateGeo(0.30, 0.36, 0.26, 0.09, 0.025),
      plateMat,
      [Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62],
    )
    plate.rotation.y = -a
    add(ring, rivetGeo, steel, [Math.cos(a) * 0.62, 0.095, Math.sin(a) * 0.62])
  }

  // Reactor housing & optical core (32 radial).
  add(ring, new THREE.CylinderGeometry(0.41, 0.45, 0.14, 32), navy, [0, 0.02, 0])
  add(ring, new THREE.CylinderGeometry(0.335, 0.365, 0.12, 32), gold, [0, 0.09, 0])
  add(ring, new THREE.TorusGeometry(0.33, 0.032, 12, 32), gold, [0, 0.145, 0]).rotation.x = Math.PI / 2
  add(ring, new THREE.TorusGeometry(0.295, 0.044, 14, 32), accent, [0, 0.145, 0]).rotation.x = Math.PI / 2
  add(ring, new THREE.CylinderGeometry(0.22, 0.24, 0.14, 32), accent, [0, 0.16, 0])
  add(ring, new THREE.CylinderGeometry(0.135, 0.145, 0.15, 32), glow, [0, 0.19, 0])
  add(ring, new THREE.SphereGeometry(0.12, 24, 16), glow, [0, 0.225, 0])

  // --- Five arms radiating out: 3 organic coral arms (0, 1, 4) + 2 cyborg arms (2, 3) ---
  interface Arm {
    group: THREE.Group
    rest: THREE.Euler
    index: number
  }
  const armAngles = [0, 1.2566, 2.5133, 3.77, 5.0265]
  const armLengths = [1.5, 1.42, 1.38, 1.42, 1.5]
  const organicArms = new Set([0, 1, 4])

  function createArmGeo(length: number) {
    const uSegs = 28
    const rSegs = 28
    const tipSegs = 6
    const uSplit = 0.93
    const positions: number[] = []
    const indices: number[] = []

    const pushRing = (uPos: number, scaleR: number) => {
      const x = uPos * length
      const yc = armCenterY(uPos)
      const w = armHalfW(uPos) * scaleR
      const topH = armTopH(uPos) * scaleR
      const botH = armBotH(uPos) * scaleR
      for (let j = 0; j < rSegs; j++) {
        const theta = (j / rSegs) * Math.PI * 2
        const sinT = Math.sin(theta)
        const z = -Math.cos(theta) * w
        const dy = sinT >= 0 ? Math.pow(sinT, 0.88) * topH : -Math.pow(-sinT, 0.78) * botH
        positions.push(x, yc + dy, z)
      }
    }

    // Main tapered body rings.
    for (let i = 0; i <= uSegs; i++) {
      pushRing((i / uSegs) * uSplit, 1)
    }
    // Rounded hemispherical vinyl tip cap.
    for (let k = 1; k < tipSegs; k++) {
      const alpha = (k / tipSegs) * (Math.PI * 0.5)
      const uPos = uSplit + (1 - uSplit) * Math.sin(alpha)
      pushRing(uPos, Math.cos(alpha))
    }

    const totalRings = uSegs + 1 + (tipSegs - 1)
    for (let i = 0; i < totalRings - 1; i++) {
      const r0 = i * rSegs
      const r1 = (i + 1) * rSegs
      for (let j = 0; j < rSegs; j++) {
        const jNext = (j + 1) % rSegs
        const a = r0 + j
        const b = r1 + j
        const c = r1 + jNext
        const d = r0 + jNext
        indices.push(a, d, c, a, c, b)
      }
    }

    // Root cap (at u = 0) and tip pole (at u = 1).
    const rootCenterIdx = positions.length / 3
    positions.push(0, armCenterY(0), 0)
    const tipCenterIdx = positions.length / 3
    positions.push(length, armCenterY(1), 0)

    for (let j = 0; j < rSegs; j++) {
      const jNext = (j + 1) % rSegs
      indices.push(rootCenterIdx, j, jNext)
      const lastRing = (totalRings - 1) * rSegs
      indices.push(tipCenterIdx, lastRing + jNext, lastRing + j)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(indices)
    return smoothWeld(geo)
  }

  // Curved vinyl ochre saddle patch conforming smoothly to the top of an organic arm.
  function createArmPatchGeo(length: number, u0: number, u1: number) {
    const uSegs = 18
    const vSegs = 16
    const cols = vSegs + 1
    const positions: number[] = []
    const indices: number[] = []

    for (let i = 0; i <= uSegs; i++) {
      const tu = i / uSegs
      const u = THREE.MathUtils.lerp(u0, u1, tu)
      const x = u * length
      const yc = armCenterY(u)
      const w = armHalfW(u)
      const topH = armTopH(u)
      const edgeU = Math.min(tu, 1 - tu) / 0.14
      const endCurve = 1 - 0.18 * Math.pow(tu * 2 - 1, 4)

      for (let j = 0; j <= vSegs; j++) {
        const tv = (j / vSegs) * 2 - 1
        const edgeV = (1 - Math.abs(tv)) / 0.14
        const bevelFactor = THREE.MathUtils.clamp(Math.min(edgeU, edgeV), 0, 1)
        const lift = THREE.MathUtils.lerp(-0.010, 0.012, bevelFactor)
        const theta = Math.PI * 0.5 - tv * 0.72 * endCurve * Math.PI * 0.44
        const sinT = Math.sin(theta)
        const cosT = Math.cos(theta)
        const z = -cosT * (w + lift * 0.4)
        const y = yc + Math.pow(Math.max(0, sinT), 0.88) * topH + lift * sinT
        positions.push(x, y, z)
      }
    }

    for (let i = 0; i < uSegs; i++) {
      for (let j = 0; j < vSegs; j++) {
        const a = i * cols + j
        const b = (i + 1) * cols + j
        const c = (i + 1) * cols + (j + 1)
        const d = i * cols + (j + 1)
        indices.push(a, b, c, a, c, d)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(indices)
    return smoothWeld(geo)
  }

  const armSources = armAngles.map((angle, index) => {
    const group = new THREE.Group()
    group.rotation.y = angle
    const len = armLengths[index]
    add(group, createArmGeo(len), coral)

    // Rounded tube-feet peeking along the cushioned lower edges.
    const footSteps = organicArms.has(index) ? [0.34, 0.50, 0.66, 0.82] : [0.40, 0.62]
    for (const u of footSteps) {
      const fx = u * len
      const fy = armCenterY(u) - armBotH(u) * 0.74
      const fz = armHalfW(u) * 0.68
      for (const side of [-1, 1]) {
        const foot = add(group, tubeFootGeo, sucker, [fx, fy, side * fz])
        foot.scale.set(1, 0.72, 1)
      }
    }
    return group
  })

  // --- Ochre patches + gold/cyan studs on the 3 organic coral arms (0, 1, 4) ---
  createArmPatchGeo && add(armSources[0], createArmPatchGeo(armLengths[0], 0.28, 0.76), yellow)
  add(armSources[1], createArmPatchGeo(armLengths[1], 0.28, 0.72), yellow)
  add(armSources[4], createArmPatchGeo(armLengths[4], 0.28, 0.72), yellow)

  const studs: [number, number, boolean][] = [
    [0, 0.44, true], [0, 0.64, false], [0, 0.86, true],
    [1, 0.46, true], [1, 0.68, false], [1, 0.88, true],
    [4, 0.46, true], [4, 0.68, false], [4, 0.88, true],
  ]
  const studDomeGeo = new THREE.SphereGeometry(0.062, 16, 12)
  const studRingGeo = new THREE.CylinderGeometry(0.082, 0.088, 0.036, 20)
  for (const [index, u, isCyan] of studs) {
    const len = armLengths[index]
    const sx = u * len
    const sy = armTopY(u) + 0.008
    const slope = armTopSlope(u, len)
    const mat = isCyan ? accent : gold
    const stud = add(armSources[index], studDomeGeo, mat, [sx, sy + 0.015, 0])
    stud.scale.set(1, 0.72, 1)
    stud.rotation.z = slope
    const bezel = add(armSources[index], studRingGeo, gold, [sx, sy, 0])
    bezel.rotation.z = slope
  }

  // --- Armored upper-left cyborg arm (index 2): segmented cream beveled plates + slate frame + hinges ---
  {
    const arm2 = armSources[2]
    const len2 = armLengths[2]
    // Slate under-frame & cylindrical steel root hinge joints.
    box(arm2, navy, [len2 * 0.48, 0.02, 0], [len2 * 0.66, 0.24, 0.44], [0, 0, -0.05])
    const hingeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.24, 20)
    for (const hz of [-0.14, 0.14]) {
      const h = add(arm2, hingeGeo, steel, [len2 * 0.19, 0.18, hz])
      h.rotation.x = Math.PI / 2
    }
    // Three segmented beveled cream plates tapering to the rounded tip.
    const p1 = add(arm2, createArmorPlateGeo(0.34, 0.42, 0.34, 0.10, 0.026), plateMat, [len2 * 0.34, 0.18, 0])
    p1.rotation.z = -0.06
    const p2 = add(arm2, createArmorPlateGeo(0.28, 0.33, 0.25, 0.09, 0.024), plateMat, [len2 * 0.58, 0.14, 0])
    p2.rotation.z = -0.09
    const p3 = add(arm2, createArmorPlateGeo(0.22, 0.23, 0.13, 0.08, 0.022), creamDark, [len2 * 0.78, 0.09, 0])
    p3.rotation.z = -0.12
    for (const [rx, rz] of [[0.30, 0.13], [0.30, -0.13], [0.55, 0.10], [0.55, -0.10]] as Pair[]) {
      add(arm2, rivetGeo, steel, [len2 * rx, armTopY(rx) + 0.055, rz])
    }
    // Cyan seam glow strips between armor segments.
    box(arm2, accent, [len2 * 0.21, 0.18, 0], [0.06, 0.05, 0.38], [0, 0, -0.05])
    box(arm2, accent, [len2 * 0.47, 0.16, 0], [0.055, 0.05, 0.32], [0, 0, -0.08])
    box(arm2, accent, [len2 * 0.69, 0.12, 0], [0.045, 0.045, 0.24], [0, 0, -0.10])
  }

  // --- Cannon arm (index 3): cream/slate armored arm with 24-radial brass lens nozzle ---
  {
    const cannon = armSources[3]
    const cannonLen = armLengths[3]
    // Slate mechanical under-rail & steel root hinge cylinders.
    box(cannon, navy, [cannonLen * 0.50, -0.02, 0], [cannonLen * 0.68, 0.24, 0.42], [0, 0, -0.05])
    const hingeGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.24, 20)
    for (const hz of [-0.14, 0.14]) {
      const h = add(cannon, hingeGeo, steel, [cannonLen * 0.19, 0.18, hz])
      h.rotation.x = Math.PI / 2
    }
    // Segmented cream armor plates along the top of the cannon arm.
    const c1 = add(cannon, createArmorPlateGeo(0.36, 0.42, 0.35, 0.11, 0.026), plateMat, [cannonLen * 0.34, 0.18, 0])
    c1.rotation.z = -0.06
    const c2 = add(cannon, createArmorPlateGeo(0.30, 0.34, 0.28, 0.10, 0.024), creamDark, [cannonLen * 0.58, 0.14, 0])
    c2.rotation.z = -0.09
    for (const [rx, rz] of [[0.29, 0.13], [0.29, -0.13], [0.54, 0.10], [0.54, -0.10]] as Pair[]) {
      add(cannon, rivetGeo, steel, [cannonLen * rx, armTopY(rx) + 0.06, rz])
    }
    box(cannon, accent, [cannonLen * 0.21, 0.18, 0], [0.06, 0.05, 0.38], [0, 0, -0.05])
    box(cannon, accent, [cannonLen * 0.46, 0.16, 0], [0.055, 0.05, 0.32], [0, 0, -0.08])

    // Barrel & 24-radial brass lens nozzle.
    const barrel = new THREE.Group()
    barrel.position.set(cannonLen * 0.78, 0.02, 0)
    cannon.add(barrel)
    add(barrel, new THREE.CylinderGeometry(0.19, 0.23, 0.34, 24), navy, [0.18, 0.04, 0]).rotation.z = Math.PI / 2
    add(barrel, new THREE.TorusGeometry(0.215, 0.04, 12, 24), steel, [0.06, 0.04, 0]).rotation.y = Math.PI / 2
    add(barrel, new THREE.TorusGeometry(0.215, 0.04, 12, 24), steel, [0.30, 0.04, 0]).rotation.y = Math.PI / 2
    // Brass flared nozzle + rounded lip.
    add(barrel, new THREE.CylinderGeometry(0.25, 0.19, 0.22, 24), gold, [0.46, 0.04, 0]).rotation.z = Math.PI / 2
    add(barrel, new THREE.TorusGeometry(0.245, 0.034, 12, 24), gold, [0.56, 0.04, 0]).rotation.y = Math.PI / 2
    // Glossy cyan optical lens inside nozzle.
    add(barrel, new THREE.CylinderGeometry(0.20, 0.20, 0.03, 24), accent, [0.56, 0.04, 0]).rotation.z = Math.PI / 2
    add(barrel, new THREE.CylinderGeometry(0.15, 0.15, 0.04, 24), glow, [0.57, 0.04, 0]).rotation.z = Math.PI / 2
    add(barrel, new THREE.SphereGeometry(0.125, 24, 14), glow, [0.57, 0.04, 0]).scale.set(0.45, 1, 1)
    // Side brass & cyan sensor nub.
    add(barrel, new THREE.CylinderGeometry(0.065, 0.075, 0.08, 16), gold, [0.22, 0.02, 0.22]).rotation.x = Math.PI / 2
    add(barrel, new THREE.SphereGeometry(0.048, 14, 10), accent, [0.22, 0.02, 0.26])
  }

  // Batch static geometry per articulated joint so draw calls stay <= 45.
  const body = batchJoint(bodyStatic)
  root.add(body)

  const arms: Arm[] = armSources.map((src, index) => {
    const batched = batchJoint(src)
    body.add(batched)
    return { group: batched, rest: batched.rotation.clone(), index }
  })

  const rest = {
    bodyY: body.position.y,
    bodyRot: body.rotation.clone(),
    arms: arms.map(a => a.rest.clone()),
  }

  function pose(mode: string, time: number) {
    const t = time
    const walking = mode === 'walk'
    const fire = mode === 'fire' || mode === 'greet'
    const bob = walking ? Math.abs(Math.sin(t * 5.4)) * 0.05
      : fire ? Math.abs(Math.sin(t * 4.4)) * 0.04
        : Math.sin(t * 1.5) * 0.025

    body.position.y = rest.bodyY + bob
    body.rotation.copy(rest.bodyRot)
    body.rotation.z = walking ? Math.sin(t * 5.4) * 0.05
      : mode === 'greet' ? Math.sin(t * 2.2) * 0.06
        : Math.sin(t * 1.2) * 0.012
    body.rotation.x = mode === 'fire' ? -0.05 : mode === 'greet' ? 0.04 : 0
    body.rotation.y = mode === 'greet' ? Math.sin(t * 1.4) * 0.12
      : mode === 'fire' ? Math.sin(t * 1.6) * 0.05 : 0

    // Arms: crawl wave; fire aims the cannon arm.
    arms.forEach((arm, i) => {
      arm.group.rotation.copy(arm.rest)
      const phase = i * 1.25
      const wave = walking ? Math.sin(t * 5.4 + phase) * 0.18 : Math.sin(t * 1.6 + phase) * 0.045
      arm.group.rotation.x = arm.rest.x + wave
      if (i === 3 && fire) {
        arm.group.rotation.y = arm.rest.y + Math.sin(t * 3.4) * 0.08
        arm.group.rotation.z = arm.rest.z + 0.12
      }
    })
    accent.emissiveIntensity = 0.85 + Math.sin(t * (fire ? 6 : 2.2)) * 0.25
    glow.emissiveIntensity = 0.55 + Math.sin(t * (fire ? 7 : 2.6)) * 0.2
  }

  function style(options: StorgStyle) {
    coral.color.set(options.body ?? '#ee6a4c')
    coralDeep.color.set(options.body ?? '#ee6a4c').multiplyScalar(0.8)
    plateMat.color.set(options.plate ?? '#f3e7c9')
    creamDark.color.set(options.plate ?? '#f3e7c9').multiplyScalar(0.92)
    navy.color.set(options.cannon ?? '#2c3a4a')
    gold.color.set(options.cannon ?? '#2c3a4a').lerp(new THREE.Color(0xf0a02a), 0.85)
    goldTip.color.set(options.cannon ?? '#2c3a4a').lerp(new THREE.Color(0xffc94b), 0.85)
    const glowHex = options.accent ?? '#4fe0d2'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
    glow.color.set(glowHex).lerp(new THREE.Color(0xffffff), 0.5)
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

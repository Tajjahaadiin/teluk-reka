import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const DECK_Y = 0.38
const DECK_X0 = -2.42
const DECK_X1 = 2.04
const DECK_Z0 = -1.56
const DECK_Z1 = 2.26
const DECK_CX = (DECK_X0 + DECK_X1) / 2
const DECK_CZ = (DECK_Z0 + DECK_Z1) / 2
const DECK_W = DECK_X1 - DECK_X0
const DECK_D = DECK_Z1 - DECK_Z0

const WALL = { x: 3.36, z: 2.54 }
const WALL_H = 1.76
const WALL_Y = DECK_Y + WALL_H / 2
const ROOF_Y = DECK_Y + WALL_H
const ROOF_TOP = ROOF_Y + 0.18

const DOME_X = -0.38
const DOME_Z = -0.04
const DOME_BASE_Y = ROOF_TOP
const DOME_CY = ROOF_TOP + 0.24
const DOME_R = 0.88
const SLIT_HALF_W = 0.23
const SLIT_YAW = 0.68

export interface ObservatoriumStyle {
  wall?: string
  trim?: string
  dome?: string
  glow?: string
  lantern?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.5, metalness = 0.05) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
  material.name = name
  return material
}

// Merge static meshes inside a temporary source group into one mesh per material.
function bakeByMaterial(
  source: THREE.Group,
  target: THREE.Group,
  noShadowMaterials?: Set<THREE.Material>,
) {
  source.updateMatrixWorld(true)
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()

  source.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    geo.applyMatrix4(obj.matrixWorld)
    if (geo.hasAttribute('uv')) geo.deleteAttribute('uv')
    if (geo.hasAttribute('tangent')) geo.deleteAttribute('tangent')
    if (!geo.hasAttribute('normal')) geo.computeVertexNormals()
    let list = buckets.get(obj.material)
    if (!list) {
      list = []
      buckets.set(obj.material, list)
    }
    list.push(geo)
  })

  for (const [material, parts] of buckets) {
    const merged = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    const noShadow = noShadowMaterials?.has(material) ?? false
    mesh.castShadow = !noShadow
    mesh.receiveShadow = !noShadow
    if (noShadow) mesh.renderOrder = 2
    target.add(mesh)
  }
}

// Observatorium Cuaca: teal weather station on a stilted pier deck with coral planked roof,
// faceted cream dome + telescope, wind turbine, coral-rimmed radar, anemometer and weather vane.
export function createObservatorium() {
  const root = new THREE.Group()
  root.name = 'Observatorium Cuaca'
  const station = new THREE.Group()
  station.name = 'Stasiun Cuaca'
  root.add(station)

  // Palette
  const wood = finish('Kayu', 0xc68752, 0.72)
  const woodDark = finish('Kayu Tua', 0x965e34, 0.76)
  const rope = finish('Tali', 0xdcc497, 0.85)
  const wall = finish('Dinding', 0x4db0b0, 0.48, 0.06)
  const wallDark = finish('Dinding Tua', 0x2e7880, 0.55, 0.06)
  const trim = finish('Trim Koral', 0xe26c58, 0.48, 0.04)
  const trimDark = finish('Trim Koral Tua', 0xc05240, 0.54, 0.04)
  const dome = finish('Kubah Krem', 0xf0e6cb, 0.58)
  const cream = finish('Krem Muda', 0xf6eedb, 0.56)
  const dishMat = finish('Piring Radar', 0xebe0c3, 0.55)
  dishMat.side = THREE.DoubleSide
  const yellow = finish('Kuning', 0xf2c444, 0.4, 0.1)
  const steel = finish('Baja', 0x8e9ba6, 0.34, 0.52)
  const tealTube = finish('Teleskop Teal', 0x3496a6, 0.38, 0.18)
  const dark = finish('Gelap', 0x283644, 0.62, 0.18)
  const glass = finish('Kaca', 0xaeeaf0, 0.16, 0.08)
  glass.transparent = true
  glass.opacity = 0.52
  const lensGlow = finish('Lensa Teleskop', 0x7fd4f5, 0.15, 0.1)
  lensGlow.emissive.setHex(0x5bc4eb)
  lensGlow.emissiveIntensity = 0.65
  const glow = finish('Lentera', 0xffe29a, 0.3)
  glow.emissive.setHex(0xffc258)
  glow.emissiveIntensity = 0.95

  const noShadowSet = new Set<THREE.Material>([glass, glow, lensGlow])

  // Geometry builder helpers writing into a parent group before baking.
  const sphereGeo = new THREE.SphereGeometry(1, 12, 8)
  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }
  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point) {
    const mesh = add(parent, sphereGeo, material, at)
    mesh.scale.set(...radii)
    return mesh
  }
  function box(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.12
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 1, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }
  function cyl(parent: THREE.Object3D, material: THREE.Material, at: Point, radiusTop: number, radiusBottom: number, height: number, segments = 14) {
    return add(parent, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material, at)
  }
  function tube(parent: THREE.Object3D, material: THREE.Material, points: Point[], thickness: number, segments = 12) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    return add(parent, new THREE.TubeGeometry(curve, segments, thickness, 6), material)
  }
  function ropeLine(parent: THREE.Object3D, from: Point, to: Point, sag: number, thickness = 0.025) {
    const [x0, y0, z0] = from
    const [x1, y1, z1] = to
    return tube(parent, rope, [
      from,
      [(x0 + x1) / 2, Math.min(y0, y1) - sag, (z0 + z1) / 2],
      to,
    ], thickness, 10)
  }

  // Temporary source group for all static geometry (baked by material at the end).
  const staticSrc = new THREE.Group()

  // ---- 1. Pier deck, posts, rope-wrapped bollards, stairs & crates --------
  const postCoords: Pair[] = [
    [DECK_X0 + 0.16, DECK_Z0 + 0.16],
    [DECK_X0 + 0.16, -0.35],
    [DECK_X0 + 0.16, 0.88],
    [DECK_X0 + 0.16, DECK_Z1 - 0.16],
    [-1.42, DECK_Z1 - 0.16],
    [-0.58, DECK_Z1 - 0.16],
    [0.88, DECK_Z1 - 0.16],
    [DECK_X1 - 0.16, DECK_Z1 - 0.16],
    [DECK_X1 - 0.16, 0.88],
    [DECK_X1 - 0.16, -0.35],
    [DECK_X1 - 0.16, DECK_Z0 + 0.16],
    [-1.1, DECK_Z0 + 0.16],
    [0.0, DECK_Z0 + 0.16],
    [1.1, DECK_Z0 + 0.16],
  ]
  for (const [x, z] of postCoords) {
    box(staticSrc, woodDark, [x, (DECK_Y - 0.06) / 2, z], [0.18, DECK_Y - 0.06, 0.18])
  }

  // Under-deck apron beams
  for (const z of [DECK_Z0 + 0.08, DECK_Z1 - 0.08]) {
    box(staticSrc, woodDark, [DECK_CX, DECK_Y - 0.14, z], [DECK_W - 0.08, 0.12, 0.12])
  }
  for (const x of [DECK_X0 + 0.08, DECK_X1 - 0.08]) {
    box(staticSrc, woodDark, [x, DECK_Y - 0.14, DECK_CZ], [0.12, 0.12, DECK_D - 0.08])
  }

  // Planked deck surface
  const deckPlanks = 14
  const plankW = DECK_W / deckPlanks
  for (let i = 0; i < deckPlanks; i++) {
    box(staticSrc, wood, [DECK_X0 + plankW * (i + 0.5), DECK_Y - 0.055, DECK_CZ], [plankW - 0.025, 0.11, DECK_D])
  }

  // Rope-wrapped bollards & sagging ropes along left and front-left deck edges
  const bollards: Point[] = [
    [DECK_X0 + 0.16, DECK_Y, DECK_Z0 + 0.18],
    [DECK_X0 + 0.16, DECK_Y, 0.36],
    [DECK_X0 + 0.16, DECK_Y, DECK_Z1 - 0.18],
    [-1.44, DECK_Y, DECK_Z1 - 0.18],
    [-0.64, DECK_Y, DECK_Z1 - 0.18],
  ]
  for (const [bx, by, bz] of bollards) {
    cyl(staticSrc, woodDark, [bx, by + 0.27, bz], 0.068, 0.072, 0.54, 10)
    oval(staticSrc, wood, [bx, by + 0.55, bz], [0.074, 0.042, 0.074])
    for (const wy of [0.36, 0.4, 0.44]) {
      const wrap = add(staticSrc, new THREE.TorusGeometry(0.073, 0.019, 6, 12), rope, [bx, by + wy, bz])
      wrap.rotation.x = Math.PI / 2
    }
  }
  for (let i = 0; i < bollards.length - 1; i++) {
    const [ax, ay, az] = bollards[i]
    const [bx, by, bz] = bollards[i + 1]
    ropeLine(staticSrc, [ax, ay + 0.4, az], [bx, by + 0.4, bz], 0.1, 0.024)
  }

  // 3-step wooden staircase centered in front of the coral door (+Z)
  const DOOR_X = 0.14
  for (let i = 0; i < 3; i++) {
    const sz = DECK_Z1 + 0.14 + i * 0.25
    const sy = DECK_Y - 0.06 - i * 0.105
    box(staticSrc, wood, [DOOR_X, sy, sz], [1.02, 0.08, 0.24])
  }
  for (const side of [-1, 1]) {
    box(
      staticSrc,
      woodDark,
      [DOOR_X + side * 0.54, DECK_Y * 0.48, DECK_Z1 + 0.4],
      [0.09, 0.14, 0.88],
      [0.39, 0, 0],
    )
  }

  // 3 stacked wooden crates on the front-right deck corner
  function addCrate(at: Point, size: number, yaw = 0) {
    const crate = new THREE.Group()
    crate.position.set(...at)
    crate.rotation.y = yaw
    staticSrc.add(crate)
    box(crate, woodDark, [0, 0, 0], [size * 0.93, size * 0.93, size * 0.93])
    const t = 0.036
    const h = size / 2
    // Corner pillars + top/bottom edge rails
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(crate, wood, [sx * (h - t * 0.5), 0, sz * (h - t * 0.5)], [t, size, t])
      }
      box(crate, wood, [sx * (h - t * 0.5), h - t * 0.5, 0], [t, t, size])
      box(crate, wood, [sx * (h - t * 0.5), -h + t * 0.5, 0], [t, t, size])
      // Diagonal brace & center plank on +/-X faces
      box(crate, wood, [sx * (h - t * 0.35), 0, 0], [t * 0.7, size * 1.15, t * 1.3], [0.78, 0, 0])
    }
    for (const sz of [-1, 1]) {
      box(crate, wood, [0, h - t * 0.5, sz * (h - t * 0.5)], [size, t, t])
      box(crate, wood, [0, -h + t * 0.5, sz * (h - t * 0.5)], [size, t, t])
      box(crate, wood, [0, 0, sz * (h - t * 0.35)], [t * 1.3, size * 1.15, t * 0.7], [0, 0, 0.78])
    }
    // Top cap planks
    box(crate, wood, [0, h - t * 0.35, -size * 0.16], [size * 0.92, t * 0.7, size * 0.28])
    box(crate, wood, [0, h - t * 0.35, size * 0.16], [size * 0.92, t * 0.7, size * 0.28])
  }
  addCrate([1.14, DECK_Y + 0.22, 1.66], 0.44, 0.05)
  addCrate([1.66, DECK_Y + 0.22, 1.72], 0.44, -0.08)
  addCrate([1.4, DECK_Y + 0.66, 1.56], 0.44, 0.1)

  // ---- 2. Hut walls, corner posts & coral planked roof -------------------
  // Lower dark-teal wainscoting + chair rail
  box(staticSrc, wallDark, [0, DECK_Y + 0.28, 0], [WALL.x, 0.56, WALL.z])
  box(staticSrc, wallDark, [0, DECK_Y + 0.57, 0], [WALL.x + 0.05, 0.06, WALL.z + 0.05])
  for (const sz of [-1, 1]) {
    for (let x = -WALL.x / 2 + 0.22; x <= WALL.x / 2 - 0.22; x += 0.26) {
      box(staticSrc, wallDark, [x, DECK_Y + 0.28, sz * (WALL.z / 2 + 0.012)], [0.12, 0.5, 0.03])
    }
  }
  for (const sx of [-1, 1]) {
    for (let z = -WALL.z / 2 + 0.22; z <= WALL.z / 2 - 0.22; z += 0.26) {
      box(staticSrc, wallDark, [sx * (WALL.x / 2 + 0.012), DECK_Y + 0.28, z], [0.03, 0.5, 0.12])
    }
  }

  // Upper teal wooden wall + horizontal clapboard planks
  box(staticSrc, wall, [0, DECK_Y + 1.18, 0], [WALL.x, 1.2, WALL.z])
  for (let i = 0; i < 5; i++) {
    const py = DECK_Y + 0.72 + i * 0.22
    box(staticSrc, wall, [0, py, 0], [WALL.x + 0.03, 0.18, WALL.z + 0.03])
  }

  // Coral-red vertical corner posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(staticSrc, trim, [sx * (WALL.x / 2 - 0.04), WALL_Y, sz * (WALL.z / 2 - 0.04)], [0.2, WALL_H + 0.02, 0.2])
    }
  }

  // Coral-red fascia cornice rim + planked flat roof deck
  const roofW = WALL.x + 0.28
  const roofD = WALL.z + 0.28
  box(staticSrc, trim, [0, ROOF_Y + 0.07, 0], [roofW, 0.14, roofD])
  box(staticSrc, trimDark, [0, ROOF_Y + 0.14, 0], [roofW - 0.18, 0.04, roofD - 0.18])
  // Raised cornice rim around roof perimeter
  for (const sz of [-1, 1]) {
    box(staticSrc, trim, [0, ROOF_Y + 0.165, sz * (roofD / 2 - 0.065)], [roofW + 0.04, 0.09, 0.13])
  }
  for (const sx of [-1, 1]) {
    box(staticSrc, trim, [sx * (roofW / 2 - 0.065), ROOF_Y + 0.165, 0], [0.13, 0.09, roofD + 0.04])
  }
  // Coral-red roof planks running along X
  const roofPlanks = 9
  const innerD = roofD - 0.26
  const rpDepth = innerD / roofPlanks
  for (let i = 0; i < roofPlanks; i++) {
    const rz = -innerD / 2 + rpDepth * (i + 0.5)
    box(staticSrc, trim, [0, ROOF_Y + 0.155, rz], [roofW - 0.24, 0.05, rpDepth - 0.025])
  }

  // ---- 3. Front, left, back & right wall props -------------------------
  // Coral-red arched door
  const doorG = new THREE.Group()
  doorG.position.set(DOOR_X, DECK_Y, WALL.z / 2 + 0.015)
  staticSrc.add(doorG)
  box(doorG, trim, [0, 0.5, 0], [0.76, 1.0, 0.08])
  const doorArch = add(
    doorG,
    new THREE.CylinderGeometry(0.38, 0.38, 0.08, 18, 1, false, 0, Math.PI),
    trim,
    [0, 1.0, 0],
  )
  doorArch.rotation.set(Math.PI / 2, Math.PI / 2, 0)
  // Door vertical plank grooves
  for (const dx of [-0.18, 0, 0.18]) {
    box(doorG, trimDark, [dx, 0.52, 0.036], [0.022, 0.94, 0.02])
  }
  // Door porthole
  const doorHole = add(doorG, new THREE.TorusGeometry(0.16, 0.036, 8, 20), wallDark, [0, 0.88, 0.045])
  doorHole.scale.z = 0.8
  add(doorG, new THREE.TorusGeometry(0.13, 0.025, 8, 20), wall, [0, 0.88, 0.055])
  cyl(doorG, glass, [0, 0.88, 0.035], 0.125, 0.125, 0.04, 18).rotation.x = Math.PI / 2
  // Grey handle
  box(doorG, steel, [0.24, 0.54, 0.06], [0.045, 0.14, 0.05])
  box(doorG, steel, [0.24, 0.59, 0.045], [0.045, 0.035, 0.04])
  box(doorG, steel, [0.24, 0.49, 0.045], [0.045, 0.035, 0.04])

  // Round teal-rimmed porthole window helper
  function addPorthole(at: Point, rotY: number, radius = 0.21) {
    const pg = new THREE.Group()
    pg.position.set(...at)
    pg.rotation.y = rotY
    staticSrc.add(pg)
    add(pg, new THREE.TorusGeometry(radius, 0.046, 8, 22), wallDark, [0, 0, 0.02])
    add(pg, new THREE.TorusGeometry(radius - 0.035, 0.028, 8, 22), wall, [0, 0, 0.042])
    cyl(pg, glass, [0, 0, 0.012], radius - 0.05, radius - 0.05, 0.04, 20).rotation.x = Math.PI / 2
  }
  // Front-right porthole
  addPorthole([1.1, DECK_Y + 1.06, WALL.z / 2 + 0.02], 0, 0.22)
  // Left wall: two portholes
  addPorthole([-WALL.x / 2 - 0.02, DECK_Y + 1.02, -0.48], -Math.PI / 2, 0.22)
  addPorthole([-WALL.x / 2 - 0.02, DECK_Y + 1.02, 0.48], -Math.PI / 2, 0.22)
  // Back wall: two portholes
  addPorthole([-0.75, DECK_Y + 1.02, -WALL.z / 2 - 0.02], Math.PI, 0.21)
  addPorthole([0.75, DECK_Y + 1.02, -WALL.z / 2 - 0.02], Math.PI, 0.21)

  // Left of door: dual-gauge weather dial panel on two grey stand legs + caged bulkhead light
  const PANEL_X = -0.94
  const PANEL_Z = WALL.z / 2 + 0.14
  for (const dx of [-0.22, 0.22]) {
    cyl(staticSrc, steel, [PANEL_X + dx, DECK_Y + 0.22, PANEL_Z], 0.036, 0.036, 0.44, 10)
    cyl(staticSrc, steel, [PANEL_X + dx, DECK_Y + 0.02, PANEL_Z], 0.06, 0.065, 0.04, 10)
  }
  const panel = new THREE.Group()
  panel.position.set(PANEL_X, DECK_Y + 0.68, PANEL_Z)
  staticSrc.add(panel)
  box(panel, cream, [0, 0, 0], [0.74, 0.56, 0.08])
  box(panel, dome, [0, 0, 0.025], [0.64, 0.46, 0.045])
  for (const [dx, needleRot] of [[-0.155, 0.65], [0.155, -0.55]] as Pair[]) {
    const bezel = add(panel, new THREE.TorusGeometry(0.115, 0.02, 7, 20), dark, [dx, 0.055, 0.052])
    bezel.scale.z = 0.8
    cyl(panel, cream, [dx, 0.055, 0.046], 0.105, 0.105, 0.02, 18).rotation.x = Math.PI / 2
    box(panel, dark, [dx, 0.055, 0.062], [0.015, 0.095, 0.015], [0, 0, needleRot])
    cyl(panel, trim, [dx, 0.055, 0.068], 0.02, 0.02, 0.015, 10).rotation.x = Math.PI / 2
  }
  const btnCols = [yellow, trim, wallDark]
  btnCols.forEach((mat, i) => {
    cyl(panel, mat, [-0.15 + i * 0.15, -0.145, 0.056], 0.032, 0.036, 0.025, 12).rotation.x = Math.PI / 2
  })

  // Caged bulkhead light above dial panel
  const bulkAt: Point = [PANEL_X, DECK_Y + 1.28, WALL.z / 2 + 0.04]
  cyl(staticSrc, dark, bulkAt, 0.14, 0.14, 0.05, 14).rotation.x = Math.PI / 2
  oval(staticSrc, glow, [bulkAt[0], bulkAt[1], bulkAt[2] + 0.04], [0.105, 0.085, 0.09])
  for (const rotZ of [0, Math.PI / 2]) {
    const cageArc = add(
      staticSrc,
      new THREE.TorusGeometry(0.11, 0.014, 6, 14, Math.PI),
      dark,
      [bulkAt[0], bulkAt[1], bulkAt[2] + 0.03],
    )
    cageArc.rotation.y = Math.PI / 2
    cageArc.rotation.x = rotZ
  }
  add(staticSrc, new THREE.TorusGeometry(0.11, 0.014, 6, 16), dark, [bulkAt[0], bulkAt[1], bulkAt[2] + 0.035])

  // Right wall: curved dark wall bracket + hanging warm-glowing brass lantern
  const BRACKET_X = WALL.x / 2
  const BRACKET_Y = ROOF_Y - 0.16
  const BRACKET_Z = 0.24
  box(staticSrc, dark, [BRACKET_X + 0.02, BRACKET_Y - 0.04, BRACKET_Z], [0.04, 0.24, 0.1])
  tube(staticSrc, dark, [
    [BRACKET_X + 0.02, BRACKET_Y + 0.03, BRACKET_Z],
    [BRACKET_X + 0.18, BRACKET_Y + 0.1, BRACKET_Z],
    [BRACKET_X + 0.34, BRACKET_Y + 0.02, BRACKET_Z],
  ], 0.022, 10)
  tube(staticSrc, dark, [
    [BRACKET_X + 0.02, BRACKET_Y - 0.1, BRACKET_Z],
    [BRACKET_X + 0.16, BRACKET_Y - 0.02, BRACKET_Z],
    [BRACKET_X + 0.26, BRACKET_Y + 0.05, BRACKET_Z],
  ], 0.015, 8)

  const lanternSrc = new THREE.Group()
  cyl(lanternSrc, dark, [0, -0.05, 0], 0.016, 0.016, 0.1, 8)
  add(lanternSrc, new THREE.TorusGeometry(0.035, 0.012, 6, 12), dark, [0, -0.01, 0])
  cyl(lanternSrc, dark, [0, -0.13, 0], 0.06, 0.14, 0.08, 6)
  cyl(lanternSrc, glow, [0, -0.26, 0], 0.085, 0.085, 0.18, 6)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    cyl(lanternSrc, dark, [Math.cos(a) * 0.1, -0.26, Math.sin(a) * 0.1], 0.012, 0.012, 0.19, 6)
  }
  cyl(lanternSrc, dark, [0, -0.37, 0], 0.125, 0.08, 0.05, 6)
  const lantern = new THREE.Group()
  lantern.position.set(BRACKET_X + 0.34, BRACKET_Y + 0.01, BRACKET_Z)
  station.add(lantern)
  bakeByMaterial(lanternSrc, lantern, noShadowSet)

  // ---- 4. Cream faceted observatory dome with recessed dark slit -------
  // Stepped cream cylindrical base (baked into staticSrc)
  cyl(staticSrc, cream, [DOME_X, DOME_BASE_Y + 0.06, DOME_Z], 0.98, 1.0, 0.12, 20)
  cyl(staticSrc, dome, [DOME_X, DOME_BASE_Y + 0.18, DOME_Z], 0.9, 0.94, 0.12, 20)
  const domeTrimRing = add(staticSrc, new THREE.TorusGeometry(0.9, 0.032, 7, 20), cream, [DOME_X, DOME_CY, DOME_Z])
  domeTrimRing.rotation.x = Math.PI / 2

  // Faceted dome shell with parallel recessed vertical dark-slate slit facing +Z/+X
  const domeSlit = new THREE.Group()
  domeSlit.position.set(DOME_X, DOME_CY, DOME_Z)
  domeSlit.rotation.y = SLIT_YAW
  staticSrc.add(domeSlit)

  const alpha = Math.acos(SLIT_HALF_W / DOME_R)
  const slitEdgeR = Math.sqrt(DOME_R * DOME_R - SLIT_HALF_W * SLIT_HALF_W)
  const innerR = DOME_R - 0.09

  function spherePart(
    radius: number,
    thetaStart: number,
    thetaLen: number,
    phiStart: number,
    phiLen: number,
    mat: THREE.Material,
    wSeg = 6,
    hSeg = 10,
  ) {
    const g = new THREE.SphereGeometry(radius, wSeg, hSeg, phiStart, phiLen, thetaStart, thetaLen)
    const m = add(domeSlit, g, mat)
    m.rotation.z = -Math.PI / 2
    return m
  }

  // Right and left outer dome caps (|x| >= SLIT_HALF_W)
  spherePart(DOME_R, 0, alpha, -Math.PI / 2, Math.PI, dome, 10, 5)
  spherePart(DOME_R, Math.PI - alpha, alpha, -Math.PI / 2, Math.PI, dome, 10, 5)
  // Back arch bridge between the two caps
  spherePart(DOME_R, alpha, Math.PI - alpha * 2, -Math.PI / 2, Math.PI / 2 - 0.18, dome, 6, 4)
  // Recessed dark-slate interior slit channel
  spherePart(innerR, alpha - 0.02, Math.PI - (alpha - 0.02) * 2, -0.22, Math.PI / 2 + 0.24, dark, 8, 4)

  // Raised cream arch ribs & dark-slate side cheek walls bordering the slit
  for (const sx of [-1, 1]) {
    const rib = add(
      domeSlit,
      new THREE.TorusGeometry(slitEdgeR + 0.01, 0.048, 7, 16, Math.PI * 0.62),
      cream,
      [sx * SLIT_HALF_W, 0, 0],
    )
    rib.rotation.y = -Math.PI / 2
    rib.rotation.z = -0.05

    const cheek = add(
      domeSlit,
      new THREE.RingGeometry(
        innerR - 0.01,
        slitEdgeR + 0.01,
        12,
        1,
        sx > 0 ? -0.04 : Math.PI - Math.PI * 0.54,
        Math.PI * 0.58,
      ),
      dark,
      [sx * (SLIT_HALF_W - 0.005), 0, 0],
    )
    cheek.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2
  }

  // Chunky teal-bodied, golden-yellow-rimmed telescope with glowing light-blue lens
  const telescopeSrc = new THREE.Group()
  cyl(telescopeSrc, steel, [0, 0.04, 0], 0.175, 0.175, 0.08, 16)
  cyl(telescopeSrc, tealTube, [0, 0.3, 0], 0.175, 0.165, 0.48, 16)
  cyl(telescopeSrc, yellow, [0, 0.44, 0], 0.19, 0.19, 0.055, 16)
  cyl(telescopeSrc, tealTube, [0, 0.58, 0], 0.205, 0.185, 0.22, 16)
  cyl(telescopeSrc, yellow, [0, 0.71, 0], 0.225, 0.215, 0.065, 18)
  const rimTorus = add(telescopeSrc, new THREE.TorusGeometry(0.205, 0.035, 8, 18), yellow, [0, 0.74, 0])
  rimTorus.rotation.x = Math.PI / 2
  oval(telescopeSrc, lensGlow, [0, 0.74, 0], [0.18, 0.07, 0.18])

  const telescopePivot = new THREE.Group()
  telescopePivot.position.set(DOME_X, DOME_CY + 0.14, DOME_Z)
  telescopePivot.rotation.y = SLIT_YAW
  station.add(telescopePivot)

  const telescope = new THREE.Group()
  telescope.position.set(0, 0.04, 0.36)
  telescope.rotation.x = 0.88
  telescopePivot.add(telescope)
  bakeByMaterial(telescopeSrc, telescope, noShadowSet)

  // ---- 5. Rooftop weather instruments (well-spaced, zero overlap) -------
  // Back-right: tall bright-yellow 3-blade wind turbine with white tail vane
  const TURB_X = 1.12
  const TURB_Z = -0.78
  cyl(staticSrc, yellow, [TURB_X, ROOF_TOP + 0.04, TURB_Z], 0.11, 0.13, 0.08, 12)
  cyl(staticSrc, yellow, [TURB_X, ROOF_TOP + 0.74, TURB_Z], 0.068, 0.088, 1.4, 12)
  // Yellow nacelle + cream tail vane
  const nacY = ROOF_TOP + 1.46
  oval(staticSrc, yellow, [TURB_X, nacY, TURB_Z - 0.02], [0.12, 0.12, 0.22])
  const tailShape = new THREE.Shape()
  tailShape.moveTo(0, 0)
  tailShape.lineTo(-0.22, 0.04)
  tailShape.lineTo(-0.18, 0.28)
  tailShape.lineTo(-0.04, 0.22)
  tailShape.closePath()
  const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.028, bevelEnabled: false })
  tailGeo.translate(0, 0, -0.014)
  const tailVane = add(staticSrc, tailGeo, cream, [TURB_X, nacY - 0.02, TURB_Z - 0.16])
  tailVane.rotation.y = Math.PI / 2

  const rotorSrc = new THREE.Group()
  oval(rotorSrc, cream, [0, 0, 0.03], [0.105, 0.105, 0.12])
  const bladeShape: Pair[] = [[0, 0.05], [0.3, 0.085], [0.68, 0.045], [0.74, -0.015], [0.28, -0.065], [0, -0.05]]
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group()
    arm.rotation.z = (i / 3) * Math.PI * 2 + Math.PI / 2
    rotorSrc.add(arm)
    const shape = new THREE.Shape()
    bladeShape.forEach(([bx, by], idx) => (idx === 0 ? shape.moveTo(bx, by) : shape.lineTo(bx, by)))
    shape.closePath()
    const bGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.032, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 3,
    })
    bGeo.translate(0, 0, -0.016)
    const blade = add(arm, bGeo, yellow, [0.06, 0, 0])
    blade.rotation.x = 0.16
  }
  const rotor = new THREE.Group()
  rotor.position.set(TURB_X, nacY, TURB_Z + 0.16)
  station.add(rotor)
  bakeByMaterial(rotorSrc, rotor)

  // Front-right of dome: coral-red-rimmed cream radar dish on cream swivel pedestal
  const RADAR_X = 1.18
  const RADAR_Z = 0.62
  box(staticSrc, trim, [RADAR_X, ROOF_TOP + 0.035, RADAR_Z], [0.42, 0.07, 0.42])
  cyl(staticSrc, cream, [RADAR_X, ROOF_TOP + 0.18, RADAR_Z], 0.13, 0.17, 0.24, 14)
  cyl(staticSrc, steel, [RADAR_X, ROOF_TOP + 0.34, RADAR_Z], 0.05, 0.055, 0.14, 10)

  const dishSrc = new THREE.Group()
  const dishLocal = new THREE.Group()
  dishLocal.rotation.set(-0.62, 0.45, 0)
  dishSrc.add(dishLocal)
  const bowlPts: Pair[] = [[0.01, 0], [0.12, -0.04], [0.26, -0.09], [0.38, -0.14], [0.48, -0.18]]
  add(dishLocal, new THREE.LatheGeometry(bowlPts.map(([r, y]) => new THREE.Vector2(r, y)), 22), dishMat, [0, 0.18, 0])
  const dishRim = add(dishLocal, new THREE.TorusGeometry(0.48, 0.042, 8, 24), trim, [0, 0, 0])
  dishRim.rotation.x = Math.PI / 2
  // 3 tripod struts converging at central feed horn
  const feedTip: Point = [0, 0.4, 0]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    tube(dishLocal, dark, [[Math.cos(a) * 0.44, 0.01, Math.sin(a) * 0.44], feedTip], 0.014, 4)
  }
  cyl(dishLocal, steel, [0, 0.26, 0], 0.024, 0.032, 0.24, 8)
  oval(dishLocal, trim, feedTip, [0.05, 0.05, 0.05])

  const dishGroup = new THREE.Group()
  dishGroup.position.set(RADAR_X, ROOF_TOP + 0.44, RADAR_Z)
  station.add(dishGroup)
  bakeByMaterial(dishSrc, dishGroup)

  // Back-left corner: 3-cup anemometer on slim grey pole
  const ANEM_X = -1.44
  const ANEM_Z = -1.04
  cyl(staticSrc, steel, [ANEM_X, ROOF_TOP + 0.025, ANEM_Z], 0.075, 0.085, 0.05, 10)
  cyl(staticSrc, steel, [ANEM_X, ROOF_TOP + 0.36, ANEM_Z], 0.032, 0.035, 0.68, 10)

  const cupsSrc = new THREE.Group()
  oval(cupsSrc, steel, [0, 0, 0], [0.05, 0.045, 0.05])
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group()
    arm.rotation.y = (i / 3) * Math.PI * 2
    cupsSrc.add(arm)
    box(arm, steel, [0.14, 0, 0], [0.24, 0.024, 0.024])
    const cup = cyl(arm, dark, [0.27, 0, 0], 0.068, 0.044, 0.065, 10)
    cup.rotation.x = Math.PI / 2
  }
  const cups = new THREE.Group()
  cups.position.set(ANEM_X, ROOF_TOP + 0.7, ANEM_Z)
  station.add(cups)
  bakeByMaterial(cupsSrc, cups)

  // Front-left corner: yellow weather vane (arrow + N/S/E/W crossbars) on slim pole
  const VANE_X = -1.38
  const VANE_Z = 1.04
  cyl(staticSrc, steel, [VANE_X, ROOF_TOP + 0.025, VANE_Z], 0.07, 0.08, 0.05, 10)
  cyl(staticSrc, steel, [VANE_X, ROOF_TOP + 0.28, VANE_Z], 0.03, 0.032, 0.52, 10)
  // N/S/E/W crossbars
  box(staticSrc, steel, [VANE_X, ROOF_TOP + 0.39, VANE_Z], [0.34, 0.022, 0.022])
  box(staticSrc, steel, [VANE_X, ROOF_TOP + 0.39, VANE_Z], [0.022, 0.022, 0.34])
  for (const [cx, cz] of [[0.18, 0], [-0.18, 0], [0, 0.18], [0, -0.18]]) {
    oval(staticSrc, dark, [VANE_X + cx, ROOF_TOP + 0.39, VANE_Z + cz], [0.026, 0.026, 0.026])
  }

  const vaneSrc = new THREE.Group()
  oval(vaneSrc, yellow, [0, 0, 0], [0.045, 0.045, 0.045])
  box(vaneSrc, yellow, [0, 0, 0], [0.4, 0.036, 0.022])
  const arrowHead = add(vaneSrc, new THREE.ConeGeometry(0.065, 0.14, 4), yellow, [0.22, 0, 0])
  arrowHead.rotation.z = -Math.PI / 2
  const finShape = new THREE.Shape()
  finShape.moveTo(0, 0)
  finShape.lineTo(-0.14, 0.07)
  finShape.lineTo(-0.1, 0)
  finShape.lineTo(-0.14, -0.07)
  finShape.closePath()
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.02, bevelEnabled: false })
  finGeo.translate(0, 0, -0.01)
  add(vaneSrc, finGeo, yellow, [-0.13, 0, 0])

  const vane = new THREE.Group()
  vane.position.set(VANE_X, ROOF_TOP + 0.54, VANE_Z)
  station.add(vane)
  bakeByMaterial(vaneSrc, vane)

  // Bake all static geometry into ~13 meshes by material
  const staticGroup = new THREE.Group()
  staticGroup.name = 'Struktur'
  station.add(staticGroup)
  bakeByMaterial(staticSrc, staticGroup, noShadowSet)

  // ---- Pose & Style ------------------------------------------------------
  const glowMaterials = [glow]

  function pose(mode: string, time: number) {
    const t = time
    const wind = mode === 'angin'
    rotor.rotation.z = wind ? -t * 5.2 : -t * 0.4
    cups.rotation.y = wind ? t * 3.8 : t * 0.35
    dishGroup.rotation.y = mode === 'radar' ? t * 0.85 : Math.sin(t * 0.25) * 0.25
    vane.rotation.y = wind ? Math.sin(t * 1.1) * 0.55 : Math.sin(t * 0.4) * 0.15
    telescopePivot.rotation.y = SLIT_YAW + Math.sin(t * 0.5) * (mode === 'radar' ? 0.12 : 0.04)
    telescope.rotation.x = 0.88 + Math.sin(t * 0.7) * 0.04
    lantern.rotation.z = wind ? Math.sin(t * 2.6) * 0.18 : Math.sin(t * 0.9) * 0.03
    lantern.rotation.x = wind ? Math.sin(t * 2.1 + 0.6) * 0.1 : 0
    const lit = mode === 'lampu'
    glowMaterials.forEach(material => {
      material.emissiveIntensity = lit
        ? 2.1 + Math.sin(t * 6.5) * 0.25 + Math.sin(t * 2.2) * 0.18
        : wind ? 1.15 + Math.sin(t * 1.6) * 0.1 : 0.92
    })
    station.rotation.z = wind ? Math.sin(t * 1.4) * 0.004 : 0
    station.position.y = wind ? Math.sin(t * 1.1) * 0.005 : 0
  }

  function style(options: ObservatoriumStyle) {
    wall.color.set(options.wall ?? '#4db0b0')
    wallDark.color.set(options.wall ?? '#4db0b0').multiplyScalar(0.6)
    trim.color.set(options.trim ?? '#e26c58')
    trimDark.color.set(options.trim ?? '#e26c58').multiplyScalar(0.84)
    dome.color.set(options.dome ?? '#f0e6cb')
    cream.color.set(options.dome ?? '#f0e6cb').lerp(new THREE.Color(0xffffff), 0.35)
    dishMat.color.copy(dome.color)
    const lit = options.glow ?? options.lantern ?? '#ffe29a'
    glow.color.set(lit)
    glow.emissive.set(lit)
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) material.wireframe = !!options.wire
      }
    })
  }

  pose('tenang', 0)
  return { root, pose, style }
}

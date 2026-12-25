import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

const WATER_Y = 0.06
const DECK_Y = 0.48
const HANGAR = { x0: -1.5, x1: 1.5, z0: -2.0, z1: 0.5 }
const RIDGE_X = (HANGAR.x0 + HANGAR.x1) / 2
const HALF_W = (HANGAR.x1 - HANGAR.x0) / 2
const WALL_TOP = DECK_Y + 1.75
const RIDGE_RISE = 1.12
const RIDGE_Y = WALL_TOP + RIDGE_RISE
const ANGLE = Math.atan2(RIDGE_RISE, HALF_W)
const EAVE_OVER = 0.28
const HALF_SPAN = HALF_W + EAVE_OVER
const SLOPE = HALF_SPAN / Math.cos(ANGLE)

export interface HanggarStyle {
  wood?: string
  wall?: string
  roof?: string
  trim?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.52, metalness = 0.06) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
  material.name = name
  return material
}

// Prepares non-indexed geometry with position + normal so mergeGeometries never mismatches attributes.
function bake(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  g.applyMatrix4(matrix)
  return g
}

class MeshBatch {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private mat4 = new THREE.Matrix4()
  private quat = new THREE.Quaternion()
  private euler = new THREE.Euler()
  private pos = new THREE.Vector3()
  private scl = new THREE.Vector3()

  add(material: THREE.Material, geo: THREE.BufferGeometry, at: Point = [0, 0, 0], rot: Point = [0, 0, 0], scale: Point = [1, 1, 1]) {
    this.pos.set(...at)
    this.euler.set(...rot)
    this.quat.setFromEuler(this.euler)
    this.scl.set(...scale)
    this.mat4.compose(this.pos, this.quat, this.scl)
    let list = this.buckets.get(material)
    if (!list) {
      list = []
      this.buckets.set(material, list)
    }
    list.push(bake(geo, this.mat4))
  }

  flush(parent: THREE.Object3D, castShadow = true, receiveShadow = true) {
    for (const [material, geos] of this.buckets) {
      const merged = mergeGeometries(geos, false)
      for (const g of geos) g.dispose()
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, material)
      mesh.castShadow = castShadow
      mesh.receiveShadow = receiveShadow
      parent.add(mesh)
    }
    this.buckets.clear()
  }
}

// Hanggar Kapal: coastal boathouse with pitched teal/slate gable roof, coral trim,
// L-shaped wooden pier, wall-mounted lifebuoy, right-corner crane, and yellow mini-sub.
export function createHanggar() {
  const root = new THREE.Group()
  root.name = 'Hanggar Kapal'

  const wood = finish('Kayu', 0xc08a56, 0.72)
  const woodDark = finish('Kayu Tua', 0x96663a, 0.75)
  const woodLight = finish('Kayu Muda', 0xd6a271, 0.7)
  const wall = finish('Dinding', 0xf0e6cb, 0.66)
  const wallDeep = finish('Dinding Tua', 0xdfd0ad, 0.68)
  const roofTeal = finish('Atap Teal', 0x38a5a8, 0.48, 0.08)
  const roofNavy = finish('Atap Navy', 0x3d5c6e, 0.5, 0.1)
  const trim = finish('Koral', 0xe66c5a, 0.5, 0.06)
  const navy = finish('Navy', 0x3d5c6e, 0.52, 0.16)
  const yellow = finish('Kuning', 0xf3c02e, 0.4, 0.18)
  const yellowDeep = finish('Kuning Tua', 0xd09a1c, 0.44, 0.2)
  const steel = finish('Baja', 0x9aa7b2, 0.34, 0.58)
  const dark = finish('Gelap', 0x1b2b36, 0.55, 0.28)
  const rope = finish('Tali', 0xdcc08a, 0.85)
  const waterMat = finish('Air', 0x3a9aa3, 0.14, 0.22)
  waterMat.transparent = true
  waterMat.opacity = 0.88
  const glass = finish('Kaca', 0x9ad8f0, 0.12, 0.06)
  glass.transparent = true
  glass.opacity = 0.62
  const accent = finish('Cahaya Sian', 0x9ff6ee, 0.2)
  accent.emissive.setHex(0x4be0d5)
  accent.emissiveIntensity = 0.75
  const lamp = finish('Lampu', 0xfff0c0, 0.24)
  lamp.emissive.setHex(0xffcf7a)
  lamp.emissiveIntensity = 0.9

  // Shared unit primitives for batched static geometry and animated meshes.
  const boxUnit = new THREE.BoxGeometry(1, 1, 1)
  const cylUnit = new THREE.CylinderGeometry(1, 1, 1, 12)
  const sphereUnit = new THREE.SphereGeometry(1, 14, 10)
  const torusRim = new THREE.TorusGeometry(1, 0.2, 8, 20)
  const torusThick = new THREE.TorusGeometry(1, 0.34, 8, 20)
  const torusThin = new THREE.TorusGeometry(1, 0.12, 6, 16)

  function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: Point = [0, 0, 0], rot: Point = [0, 0, 0], scale: Point = [1, 1, 1]) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(...at)
    mesh.rotation.set(...rot)
    mesh.scale.set(...scale)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function batchPorthole(batch: MeshBatch, at: Point, rot: Point, radius: number, hasBacking = true) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    )
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot))
    const qx90 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
    const cylRot = new THREE.Euler().setFromQuaternion(q.clone().multiply(qx90))
    const cylRotArr: Point = [cylRot.x, cylRot.y, cylRot.z]

    batch.add(roofTeal, torusRim, at, rot, [radius, radius, radius])
    p.set(0, 0, -0.02).applyMatrix4(m)
    batch.add(glass, cylUnit, [p.x, p.y, p.z], cylRotArr, [radius * 0.9, 0.05, radius * 0.9])
    if (hasBacking) {
      p.set(0, 0, -0.045).applyMatrix4(m)
      batch.add(navy, cylUnit, [p.x, p.y, p.z], cylRotArr, [radius * 0.72, 0.04, radius * 0.72])
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      p.set(Math.cos(a) * radius * 1.05, Math.sin(a) * radius * 1.05, 0.025).applyMatrix4(m)
      batch.add(roofTeal, sphereUnit, [p.x, p.y, p.z], [0, 0, 0], [radius * 0.1, radius * 0.1, radius * 0.1])
    }
  }

  // ---- Water channel inside bay & under submarine nose --------------------
  const water = new THREE.Group()
  water.name = 'Air'
  root.add(water)
  addMesh(water, boxUnit, waterMat, [0, WATER_Y, 0.66], [0, 0, 0], [1.9, 0.05, 2.5])
  addMesh(water, boxUnit, accent, [0, WATER_Y + 0.028, 0.9], [0, 0, 0], [1.55, 0.012, 1.55])
  const ripples: THREE.Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const ring = addMesh(
      water,
      torusThin,
      accent,
      [-0.25 + i * 0.25, WATER_Y + 0.04, 1.05 + (i % 2) * 0.28],
      [Math.PI / 2, 0, 0],
      [0.26 + i * 0.12, 0.26 + i * 0.12, 0.08],
    )
    ring.castShadow = false
    ripples.push(ring)
  }

  // ---- Wooden L-shaped pier + shorter right-side pier ---------------------
  const dock = new THREE.Group()
  dock.name = 'Dermaga'
  root.add(dock)
  const dockBatch = new MeshBatch()

  function deckCrossPlanks(x0: number, x1: number, z0: number, z1: number, stepZ = 0.24) {
    const count = Math.max(1, Math.round((z1 - z0) / stepZ))
    const dz = (z1 - z0) / count
    const w = x1 - x0
    const cx = (x0 + x1) / 2
    for (let i = 0; i < count; i++) {
      const mat = i % 3 === 1 ? woodDark : i % 4 === 2 ? woodLight : wood
      const cz = z0 + dz * (i + 0.5)
      dockBatch.add(mat, boxUnit, [cx, DECK_Y - 0.045, cz], [0, 0, 0], [w, 0.09, dz - 0.025])
    }
  }

  // Left pier side walkway & front-left L extension (leaves center channel open!).
  deckCrossPlanks(-2.38, -1.5, -1.95, 0.5)
  deckCrossPlanks(-2.38, -0.92, 0.5, 2.15)
  // Shorter right-side pier arm.
  deckCrossPlanks(1.5, 2.26, -1.1, 1.35)

  // Under-deck stringers & outer fascia rims.
  dockBatch.add(woodDark, boxUnit, [-2.34, DECK_Y - 0.14, 0.1], [0, 0, 0], [0.12, 0.12, 4.05])
  dockBatch.add(woodDark, boxUnit, [-1.54, DECK_Y - 0.14, -0.72], [0, 0, 0], [0.12, 0.12, 2.4])
  dockBatch.add(woodDark, boxUnit, [-0.98, DECK_Y - 0.14, 1.32], [0, 0, 0], [0.12, 0.12, 1.62])
  dockBatch.add(woodDark, boxUnit, [-1.65, DECK_Y - 0.14, 2.09], [0, 0, 0], [1.44, 0.12, 0.12])
  dockBatch.add(woodDark, boxUnit, [2.2, DECK_Y - 0.14, 0.12], [0, 0, 0], [0.12, 0.12, 2.4])
  dockBatch.add(woodDark, boxUnit, [1.55, DECK_Y - 0.14, 0.12], [0, 0, 0], [0.12, 0.12, 2.4])
  dockBatch.add(woodDark, boxUnit, [1.88, DECK_Y - 0.14, 1.3], [0, 0, 0], [0.74, 0.12, 0.12])

  // Supporting pier pilings (short flush pilings) and tall rope-wrapped mooring bollards.
  const flushPilings: [number, number][] = [
    [-2.24, -0.65], [-2.24, 0.65], [-1.06, 0.62],
    [2.12, -0.95], [2.12, 0.15], [1.62, 1.2],
  ]
  for (const [x, z] of flushPilings) {
    dockBatch.add(woodDark, boxUnit, [x, DECK_Y / 2 - 0.04, z], [0, 0, 0], [0.18, DECK_Y - 0.02, 0.18])
  }

  const bollards: [number, number][] = [
    [-2.24, -1.82],
    [-2.24, 2.0],
    [-1.06, 2.0],
    [2.12, 1.2],
  ]
  for (const [x, z] of bollards) {
    const postH = DECK_Y + 0.34
    dockBatch.add(woodDark, boxUnit, [x, postH / 2 - 0.02, z], [0, 0, 0], [0.19, postH, 0.19])
    dockBatch.add(wood, boxUnit, [x, postH - 0.01, z], [0, 0, 0], [0.21, 0.05, 0.21])
    for (let r = 0; r < 2; r++) {
      dockBatch.add(rope, torusThin, [x, DECK_Y + 0.19 + r * 0.055, z], [Math.PI / 2, 0, 0], [0.115, 0.115, 0.2])
    }
  }
  dockBatch.flush(dock)

  // ---- Boathouse walls, bay doorway, interior & portholes -----------------
  const shell = new THREE.Group()
  shell.name = 'Bangunan'
  root.add(shell)
  const wallBatch = new MeshBatch()

  const WALL_BASE_TOP = DECK_Y + 0.34
  function plankWall(axis: 'x' | 'z', fixed: number, from: number, to: number, y0: number, y1: number) {
    const rows = Math.max(1, Math.round((y1 - y0) / 0.19))
    const rh = (y1 - y0) / rows
    const span = to - from
    const mid = (from + to) / 2
    for (let i = 0; i < rows; i++) {
      const mat = i % 3 === 1 ? wallDeep : wall
      const cy = y0 + rh * (i + 0.5)
      if (axis === 'x') {
        wallBatch.add(mat, boxUnit, [mid, cy, fixed], [0, 0, 0], [span, rh - 0.018, 0.12])
      } else {
        wallBatch.add(mat, boxUnit, [fixed, cy, mid], [0, 0, 0], [0.12, rh - 0.018, span])
      }
    }
  }

  // Exterior walls (back, left, right, front flanking + header).
  plankWall('x', HANGAR.z0, HANGAR.x0, HANGAR.x1, WALL_BASE_TOP, WALL_TOP)
  plankWall('z', HANGAR.x0, HANGAR.z0, HANGAR.z1, WALL_BASE_TOP, WALL_TOP)
  plankWall('z', HANGAR.x1, HANGAR.z0, HANGAR.z1, WALL_BASE_TOP, WALL_TOP)
  plankWall('x', HANGAR.z1, HANGAR.x0, -0.92, WALL_BASE_TOP, WALL_TOP)
  plankWall('x', HANGAR.z1, 0.92, HANGAR.x1, WALL_BASE_TOP, WALL_TOP)
  plankWall('x', HANGAR.z1, -0.92, 0.92, WALL_TOP - 0.22, WALL_TOP)

  // Triangular front & back cream gable plank walls (flush between WALL_TOP and RIDGE_Y).
  const gableRows = 6
  const gableH = RIDGE_RISE / gableRows
  for (let i = 0; i < gableRows; i++) {
    const mat = i % 2 === 1 ? wallDeep : wall
    const yMid = WALL_TOP + gableH * (i + 0.5)
    const frac = 1 - (i + 0.5) / gableRows
    const w = Math.max(0.24, (HANGAR.x1 - HANGAR.x0) * frac)
    wallBatch.add(mat, boxUnit, [RIDGE_X, yMid, HANGAR.z1], [0, 0, 0], [w, gableH - 0.015, 0.12])
    wallBatch.add(mat, boxUnit, [RIDGE_X, yMid, HANGAR.z0], [0, 0, 0], [w, gableH - 0.015, 0.12])
  }

  // Dark-slate lower baseboard.
  const baseH = WALL_BASE_TOP - DECK_Y
  const baseY = DECK_Y + baseH / 2
  wallBatch.add(navy, boxUnit, [RIDGE_X, baseY, HANGAR.z0], [0, 0, 0], [HANGAR.x1 - HANGAR.x0, baseH, 0.15])
  wallBatch.add(navy, boxUnit, [HANGAR.x0, baseY, (HANGAR.z0 + HANGAR.z1) / 2], [0, 0, 0], [0.15, baseH, HANGAR.z1 - HANGAR.z0])
  wallBatch.add(navy, boxUnit, [HANGAR.x1, baseY, (HANGAR.z0 + HANGAR.z1) / 2], [0, 0, 0], [0.15, baseH, HANGAR.z1 - HANGAR.z0])
  wallBatch.add(navy, boxUnit, [-1.21, baseY, HANGAR.z1], [0, 0, 0], [0.58, baseH, 0.15])
  wallBatch.add(navy, boxUnit, [1.21, baseY, HANGAR.z1], [0, 0, 0], [0.58, baseH, 0.15])

  // Coral-red vertical corner posts.
  const postH = WALL_TOP - DECK_Y + 0.04
  const postY = DECK_Y + postH / 2 - 0.02
  for (const x of [HANGAR.x0, HANGAR.x1]) {
    for (const z of [HANGAR.z0, HANGAR.z1]) {
      wallBatch.add(trim, boxUnit, [x, postY, z], [0, 0, 0], [0.22, postH, 0.22])
    }
  }

  // Wide open teal-framed boat bay doorway (+Z).
  const doorTop = WALL_TOP - 0.22
  const doorH = doorTop - DECK_Y + 0.06
  const doorY = DECK_Y + doorH / 2 - 0.06
  wallBatch.add(roofTeal, boxUnit, [-0.9, doorY, HANGAR.z1 + 0.02], [0, 0, 0], [0.18, doorH, 0.22])
  wallBatch.add(roofTeal, boxUnit, [0.9, doorY, HANGAR.z1 + 0.02], [0, 0, 0], [0.18, doorH, 0.22])
  wallBatch.add(roofTeal, boxUnit, [0, doorTop + 0.07, HANGAR.z1 + 0.03], [0, 0, 0], [2.02, 0.18, 0.24])
  wallBatch.add(roofTeal, boxUnit, [0, doorTop + 0.16, HANGAR.z1 + 0.05], [0, 0, 0], [2.1, 0.06, 0.28])

  // Dark wooden interior planks & side wainscoting inside bay.
  const backZ = HANGAR.z0 + 0.11
  for (let i = 0; i < 6; i++) {
    const px = -1.18 + i * 0.47
    wallBatch.add(i % 2 ? wood : woodDark, boxUnit, [px, DECK_Y + 0.88, backZ], [0, 0, 0], [0.43, 1.72, 0.05])
  }
  for (const sx of [HANGAR.x0 + 0.1, HANGAR.x1 - 0.1]) {
    wallBatch.add(woodDark, boxUnit, [sx, DECK_Y + 0.42, -0.75], [0, 0, 0], [0.05, 0.82, 2.3])
  }
  wallBatch.add(dark, boxUnit, [0, WALL_TOP - 0.05, -0.75], [0, 0, 0], [2.75, 0.06, 2.3])

  // Portholes: front gable, left wall, and right wall (visible from outside and through doorway).
  batchPorthole(wallBatch, [RIDGE_X, WALL_TOP + 0.48, HANGAR.z1 + 0.07], [0, 0, 0], 0.24)
  batchPorthole(wallBatch, [HANGAR.x0 - 0.06, DECK_Y + 1.06, -1.25], [0, -Math.PI / 2, 0], 0.27)
  batchPorthole(wallBatch, [HANGAR.x1 + 0.06, DECK_Y + 1.06, -0.35], [0, Math.PI / 2, 0], 0.25, false)

  wallBatch.flush(shell)

  // Subtle interior bay lamp for 'lampu' pose.
  const bayLight = addMesh(shell, sphereUnit, lamp, [0, doorTop - 0.12, -0.25], [0, 0, 0], [0.12, 0.07, 0.12])
  bayLight.castShadow = false

  // ---- Proper pitched A-frame gable roof ----------------------------------
  const roof = new THREE.Group()
  roof.name = 'Atap'
  root.add(roof)
  const roofBatch = new MeshBatch()

  const roofZ0 = HANGAR.z0 - 0.2
  const roofZ1 = HANGAR.z1 + 0.24
  const roofDepth = roofZ1 - roofZ0
  const roofZC = (roofZ0 + roofZ1) / 2
  const roofBands = [roofNavy, roofTeal, roofTeal, roofNavy]
  const bandLen = roofDepth / roofBands.length

  for (const side of [-1, 1] as const) {
    // Positive angle for left (-X) slope, negative angle for right (+X) slope => slopes DOWN outward!
    const slopeRotZ = -side * ANGLE
    const qSlope = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, slopeRotZ))
    const origin = new THREE.Vector3(RIDGE_X, RIDGE_Y, roofZC)
    const p = new THREE.Vector3()

    const placeSlopeBox = (mat: THREE.Material, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number) => {
      p.set(lx, ly, lz).applyQuaternion(qSlope).add(origin)
      roofBatch.add(mat, boxUnit, [p.x, p.y, p.z], [0, 0, slopeRotZ], [sx, sy, sz])
    }

    // 4 alternating bands along Z, 2 staggered shingle courses down the slope.
    const tierLen = SLOPE / 2
    for (let i = 0; i < roofBands.length; i++) {
      const mat = roofBands[i]
      const lz = -roofDepth / 2 + bandLen * (i + 0.5)
      placeSlopeBox(mat, side * (tierLen * 0.5), 0.03, lz, tierLen + 0.04, 0.09, bandLen - 0.02)
      placeSlopeBox(mat, side * (tierLen * 1.5), 0.0, lz, tierLen + 0.04, 0.09, bandLen - 0.02)
    }

    // Coral-red bottom eave trim along outer edge.
    placeSlopeBox(trim, side * (SLOPE - 0.02), 0.01, 0, 0.16, 0.14, roofDepth + 0.08)

    // Coral-red front & back gable rake fascia beams.
    const rakeLen = SLOPE - 0.05
    for (const fz of [roofZ1 - 0.02, roofZ0 + 0.02]) {
      const pRake = new THREE.Vector3(side * (rakeLen / 2 + 0.06), -0.02, fz - roofZC).applyQuaternion(qSlope).add(origin)
      roofBatch.add(trim, boxUnit, [pRake.x, pRake.y, pRake.z], [0, 0, slopeRotZ], [rakeLen, 0.15, 0.14])
    }
  }

  // Central teal ridge beam and raised front/back ridge end caps.
  roofBatch.add(roofTeal, boxUnit, [RIDGE_X, RIDGE_Y + 0.08, roofZC], [0, 0, 0], [0.28, 0.16, roofDepth + 0.06])
  roofBatch.add(roofTeal, boxUnit, [RIDGE_X, RIDGE_Y + 0.11, roofZ1 - 0.08], [0, 0, 0], [0.34, 0.2, 0.24])
  roofBatch.add(roofTeal, boxUnit, [RIDGE_X, RIDGE_Y + 0.11, roofZ0 + 0.08], [0, 0, 0], [0.34, 0.2, 0.24])
  roofBatch.flush(roof)

  // ---- Left-pier props & flush wall lifebuoy ------------------------------
  const props = new THREE.Group()
  props.name = 'Perlengkapan'
  root.add(props)
  const propBatch = new MeshBatch()

  // Banded wooden barrel on left walkway.
  const bx = -1.96
  const bz = -1.18
  propBatch.add(woodDark, cylUnit, [bx, DECK_Y + 0.3, bz], [0, 0, 0], [0.23, 0.6, 0.23])
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    propBatch.add(wood, boxUnit, [bx + Math.cos(a) * 0.22, DECK_Y + 0.3, bz + Math.sin(a) * 0.22], [0, -a, 0], [0.06, 0.56, 0.11])
  }
  for (const ry of [0.15, 0.45]) {
    propBatch.add(navy, torusThin, [bx, DECK_Y + ry, bz], [Math.PI / 2, 0, 0], [0.25, 0.25, 0.18])
  }

  // 2 wooden crates with X-bracing on left walkway.
  const crateSpecs: [number, number, number, number][] = [
    [-1.94, -0.46, 0.42, 0.06],
    [-1.94, 0.06, 0.4, -0.08],
  ]
  for (const [cx, cz, s, yaw] of crateSpecs) {
    const qCrate = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0))
    const center = new THREE.Vector3(cx, DECK_Y + s / 2, cz)
    const addCratePart = (mat: THREE.Material, lx: number, ly: number, lz: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) => {
      const p = new THREE.Vector3(lx, ly, lz).applyQuaternion(qCrate).add(center)
      const qLocal = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))
      const e = new THREE.Euler().setFromQuaternion(qCrate.clone().multiply(qLocal))
      propBatch.add(mat, boxUnit, [p.x, p.y, p.z], [e.x, e.y, e.z], [sx, sy, sz])
    }
    addCratePart(woodDark, 0, 0, 0, 0, 0, 0, s * 0.9, s * 0.9, s * 0.9)
    // Edge rails & diagonal X-braces on left (-X) and front (+Z) faces.
    for (const dir of [-1, 1]) {
      addCratePart(wood, 0, dir * (s * 0.45), 0, 0, 0, 0, s, 0.06, s)
      addCratePart(wood, dir * (s * 0.45), 0, 0, 0, 0, 0, 0.06, s, s)
      addCratePart(wood, 0, 0, dir * (s * 0.45), 0, 0, 0, s, s, 0.06)
    }
    addCratePart(woodLight, -s * 0.47, 0, 0, Math.PI / 4, 0, 0, 0.03, 0.055, s * 1.12)
    addCratePart(woodLight, -s * 0.47, 0, 0, -Math.PI / 4, 0, 0, 0.03, 0.055, s * 1.12)
    addCratePart(woodLight, 0, 0, s * 0.47, 0, 0, Math.PI / 4, s * 1.12, 0.055, 0.03)
    addCratePart(woodLight, 0, 0, s * 0.47, 0, 0, -Math.PI / 4, s * 1.12, 0.055, 0.03)
  }

  // Coiled rope resting flat on front-left pier planks.
  const coilPos: [number, number] = [-1.62, 0.92]
  for (let i = 0; i < 4; i++) {
    propBatch.add(rope, torusThin, [coilPos[0], DECK_Y + 0.03 + i * 0.025, coilPos[1]], [Math.PI / 2, 0, 0], [0.22 - i * 0.032, 0.22 - i * 0.032, 0.26])
  }

  // Red-and-white life ring mounted FLUSH against left wall (-X).
  const buoyX = HANGAR.x0 - 0.1
  const buoyY = DECK_Y + 0.92
  const buoyZ = -0.25
  propBatch.add(wall, torusThick, [buoyX, buoyY, buoyZ], [0, -Math.PI / 2, 0], [0.24, 0.24, 0.24])
  const bandArc = new THREE.TorusGeometry(0.24, 0.086, 8, 8, 0.56)
  for (let i = 0; i < 4; i++) {
    propBatch.add(trim, bandArc, [buoyX, buoyY, buoyZ], [i * (Math.PI / 2) + 0.5, -Math.PI / 2, 0], [1, 1, 1])
  }
  bandArc.dispose()
  propBatch.add(navy, boxUnit, [buoyX + 0.03, buoyY + 0.24, buoyZ], [0, 0, 0], [0.1, 0.06, 0.06])
  propBatch.flush(props)

  // ---- Exterior yellow crane mounted on upper-right corner ----------------
  const crane = new THREE.Group()
  crane.name = 'Derek'
  root.add(crane)
  const craneBatch = new MeshBatch()
  const craneX = HANGAR.x1 + 0.07
  const craneY = WALL_TOP - 0.16
  const craneZ = 0.22

  // Wall plate, horizontal yellow boom, diagonal dark support strut & tip pulley housing.
  craneBatch.add(navy, boxUnit, [craneX, craneY, craneZ], [0, 0, 0], [0.1, 0.34, 0.28])
  craneBatch.add(navy, boxUnit, [craneX, craneY - 0.55, craneZ], [0, 0, 0], [0.1, 0.18, 0.18])
  craneBatch.add(yellow, boxUnit, [craneX + 0.44, craneY + 0.02, craneZ], [0, 0, 0], [0.92, 0.16, 0.16])
  craneBatch.add(yellowDeep, boxUnit, [craneX + 0.88, craneY + 0.02, craneZ], [0, 0, 0], [0.12, 0.2, 0.2])
  craneBatch.add(navy, cylUnit, [craneX + 0.86, craneY + 0.02, craneZ], [Math.PI / 2, 0, 0], [0.06, 0.23, 0.06])
  craneBatch.add(navy, boxUnit, [craneX + 0.26, craneY - 0.28, craneZ], [0, 0, 0.78], [0.74, 0.07, 0.07])
  craneBatch.flush(crane)

  const hookGroup = new THREE.Group()
  hookGroup.position.set(craneX + 0.86, craneY - 0.02, craneZ)
  crane.add(hookGroup)
  addMesh(hookGroup, cylUnit, steel, [0, -0.32, 0], [0, 0, 0], [0.018, 0.64, 0.018])
  addMesh(hookGroup, new RoundedBoxGeometry(0.14, 0.2, 0.1, 2, 0.04), yellow, [0, -0.68, 0])
  addMesh(hookGroup, cylUnit, steel, [0, -0.68, 0], [Math.PI / 2, 0, 0], [0.032, 0.12, 0.032])
  const hookGeo = new THREE.TorusGeometry(0.08, 0.026, 6, 12, Math.PI * 1.45)
  addMesh(hookGroup, hookGeo, steel, [0, -0.86, 0], [0, 0, -0.4])

  // ---- Yellow mini-submarine emerging from the open bay -------------------
  const sub = new THREE.Group()
  sub.position.set(0, 0.6, 0.44)
  sub.name = 'Kapal Selam'
  root.add(sub)

  // Capsule hull.
  addMesh(sub, new THREE.CapsuleGeometry(0.42, 0.88, 6, 18), yellow, [0, 0, 0], [Math.PI / 2, 0, 0])
  addMesh(sub, new THREE.TorusGeometry(0.425, 0.022, 6, 18), yellowDeep, [0, 0, 0.22])

  // Coral nose collar & translucent blue dome.
  addMesh(sub, new THREE.TorusGeometry(0.235, 0.05, 8, 20), trim, [0, 0, 0.66])
  addMesh(sub, sphereUnit, accent, [0, 0, 0.66], [0, 0, 0], [0.2, 0.2, 0.14]).castShadow = false
  addMesh(sub, sphereUnit, glass, [0, 0, 0.68], [0, 0, 0], [0.225, 0.225, 0.17])

  // Coral conning tower with front glass window & grey snorkel periscope.
  const tower = new THREE.Group()
  tower.position.set(0, 0.36, -0.05)
  sub.add(tower)
  addMesh(tower, new RoundedBoxGeometry(0.46, 0.38, 0.56, 2, 0.12), trim, [0, 0.08, 0])
  addMesh(tower, new RoundedBoxGeometry(0.38, 0.1, 0.46, 2, 0.04), trim, [0, 0.26, 0])
  addMesh(tower, sphereUnit, accent, [0, 0.09, 0.26], [0, 0, 0], [0.14, 0.09, 0.05]).castShadow = false
  addMesh(tower, sphereUnit, glass, [0, 0.09, 0.28], [0, 0, 0], [0.15, 0.1, 0.05])
  addMesh(tower, cylUnit, steel, [0, 0.41, -0.04], [0, 0, 0], [0.036, 0.24, 0.036])
  addMesh(tower, new THREE.TorusGeometry(0.065, 0.032, 6, 10, Math.PI / 2), steel, [0, 0.52, 0.025], [0, Math.PI / 2, 0])
  addMesh(tower, cylUnit, steel, [0, 0.585, 0.06], [Math.PI / 2, 0, 0], [0.044, 0.12, 0.044])

  // Side portholes, ballast pods, and rear fins (batched cleanly onto sub).
  const subBatch = new MeshBatch()
  const podCapGeo = new THREE.SphereGeometry(0.11, 10, 8)
  const finGeo = new RoundedBoxGeometry(0.07, 0.36, 0.28, 2, 0.025)
  for (const side of [-1, 1]) {
    for (const pz of [-0.22, 0.16]) {
      subBatch.add(trim, torusRim, [side * 0.41, 0.02, pz], [0, Math.PI / 2, 0], [0.11, 0.11, 0.11])
      subBatch.add(glass, cylUnit, [side * 0.415, 0.02, pz], [0, 0, Math.PI / 2], [0.095, 0.04, 0.095])
    }
    // Lower side ballast pod (yellow body + coral end caps).
    subBatch.add(yellow, cylUnit, [side * 0.43, -0.25, -0.04], [Math.PI / 2, 0, 0], [0.11, 0.46, 0.11])
    subBatch.add(trim, podCapGeo, [side * 0.43, -0.25, 0.19], [0, 0, 0], [1, 1, 0.9])
    subBatch.add(trim, podCapGeo, [side * 0.43, -0.25, -0.27], [0, 0, 0], [1, 1, 0.9])
    // Horizontal side tail fins.
    subBatch.add(yellow, finGeo, [side * 0.26, -0.02, -0.7], [0, 0, Math.PI / 2], [1, 1, 1])
  }
  // Top dorsal tail fin.
  subBatch.add(yellow, finGeo, [0, 0.34, -0.66], [-0.25, 0, 0], [1, 1.15, 1])
  subBatch.flush(sub)
  podCapGeo.dispose()
  finGeo.dispose()

  // Rear propeller.
  const propeller = new THREE.Group()
  propeller.position.set(0, 0, -0.88)
  sub.add(propeller)
  addMesh(propeller, sphereUnit, trim, [0, 0, 0], [0, 0, 0], [0.08, 0.08, 0.1])
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2
    const blade = new THREE.Group()
    blade.rotation.z = angle
    propeller.add(blade)
    addMesh(blade, boxUnit, yellowDeep, [0, 0.13, -0.02], [0.35, 0, 0], [0.07, 0.18, 0.02])
  }

  // Articulated grey gripper claw arm on lower-front nose.
  const arm = new THREE.Group()
  arm.position.set(0.24, -0.22, 0.62)
  sub.add(arm)
  addMesh(arm, sphereUnit, steel, [0, 0, 0], [0, 0, 0], [0.06, 0.06, 0.06])
  addMesh(arm, cylUnit, steel, [0.04, -0.05, 0.12], [1.1, 0, -0.35], [0.036, 0.22, 0.036])
  addMesh(arm, sphereUnit, steel, [0.08, -0.1, 0.22], [0, 0, 0], [0.05, 0.05, 0.05])
  addMesh(arm, cylUnit, steel, [0.09, -0.18, 0.26], [0.4, 0, -0.15], [0.032, 0.16, 0.032])
  addMesh(arm, new THREE.TorusGeometry(0.065, 0.02, 6, 10, Math.PI * 1.45), steel, [0.1, -0.28, 0.3], [0.4, Math.PI / 2, -0.8])

  const rest = { subY: sub.position.y }

  function pose(mode: string, time: number) {
    const t = time
    const wave = mode === 'ombak'
    const lift = mode === 'derek'
    const lightMode = mode === 'lampu'
    const swell = wave ? Math.sin(t * 1.9) : 0

    water.position.y = wave ? swell * 0.035 : 0
    water.rotation.z = wave ? Math.sin(t * 1.4) * 0.012 : 0
    ripples.forEach((ring, index) => {
      const pulse = (Math.sin(t * (wave ? 2.6 : 1.1) - index * 0.8) + 1) / 2
      const s = (0.24 + index * 0.11) * (0.85 + pulse * (wave ? 0.8 : 0.35))
      ring.scale.set(s, s, 0.08)
    })

    sub.position.y =
      rest.subY +
      (wave ? Math.sin(t * 2.2) * 0.055 : Math.sin(t * 1.5) * 0.012) +
      (lift ? 0.12 + Math.sin(t * 1.1) * 0.03 : 0)
    sub.rotation.z = wave ? Math.sin(t * 1.7) * 0.06 : 0
    sub.rotation.x = wave ? Math.cos(t * 1.3) * 0.035 : Math.sin(t * 0.9) * 0.008
    sub.rotation.y = Math.sin(t * 0.6) * 0.02
    arm.rotation.x = Math.sin(t * 1.4) * 0.1
    propeller.rotation.z = t * (wave ? 4.5 : 1.8)

    const swing = lift ? Math.sin(t * 2.1) * 0.32 : Math.sin(t * 0.9) * 0.05
    hookGroup.rotation.z = swing
    hookGroup.rotation.x = Math.sin(t * (lift ? 2.1 : 0.9) + 0.7) * (lift ? 0.18 : 0.04)

    lamp.emissiveIntensity = lightMode ? 0.5 + Math.abs(Math.sin(t * 2.4)) * 1.3 : 0.85 + Math.sin(t * 1.6) * 0.12
    accent.emissiveIntensity = lightMode ? 0.6 + Math.abs(Math.sin(t * 2.4 + 1)) * 0.9 : 0.65 + Math.sin(t * 1.3) * 0.15
  }

  function style(options: HanggarStyle) {
    wood.color.set(options.wood ?? '#c08a56')
    woodDark.color.set(options.wood ?? '#c08a56').multiplyScalar(0.76)
    woodLight.color.set(options.wood ?? '#c08a56').lerp(new THREE.Color(0xffffff), 0.2)
    wall.color.set(options.wall ?? '#f0e6cb')
    wallDeep.color.set(options.wall ?? '#f0e6cb').multiplyScalar(0.9)
    roofTeal.color.set(options.roof ?? '#38a5a8')
    roofNavy.color.set(options.roof ?? '#38a5a8').lerp(new THREE.Color(0x3d5c6e), 0.85)
    trim.color.set(options.trim ?? '#e66c5a')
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

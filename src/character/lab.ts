import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

const DECK_Y = 0.34
const STALL_X = 1.12
const STALL_Z = 1.58
const COUNTER_Y = DECK_Y + 0.88
const DOME_Y = 2.04
const DOME_R = 1.12
const DOME_LEN = 3.16

export interface LabStyle {
  wood?: string
  wall?: string
  trim?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.5, metalness = 0.05) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
  material.name = name
  return material
}

// Merge static meshes inside a temporary source group into one mesh per material.
function bakeByMaterial(source: THREE.Group, target: THREE.Group, noShadowMaterials?: Set<THREE.Material>) {
  source.updateMatrixWorld(true)
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()

  source.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    geo.applyMatrix4(obj.matrixWorld)
    geo.deleteAttribute('uv')
    if (geo.getAttribute('tangent')) geo.deleteAttribute('tangent')
    let list = buckets.get(obj.material)
    if (!list) {
      list = []
      buckets.set(obj.material, list)
    }
    list.push(geo)
  })

  for (const [material, parts] of buckets) {
    const merged = mergeGeometries(parts, false)
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    const noShadow = noShadowMaterials?.has(material) ?? false
    mesh.castShadow = !noShadow
    mesh.receiveShadow = !noShadow
    if (noShadow) mesh.renderOrder = 2
    target.add(mesh)
  }
}

// Lab Terumbu: an open L-shaped corner reef stall on a stilted timber deck,
// topped with a striped scalloped awning and a barrel-vault coral greenhouse.
export function createLab() {
  const root = new THREE.Group()
  root.name = 'Lab Terumbu'

  // Palette matching reference + StudioAsset color bindings
  const wood = finish('Kayu', 0xc08350, 0.7)
  const woodDark = finish('Kayu Tua', 0x945e34, 0.74)
  const wall = finish('Dinding', 0xf2ebd9, 0.62)
  const trim = finish('Teal', 0x38a5a8, 0.44, 0.08)
  const interiorTeal = finish('Interior Teal', 0x1d555e, 0.65, 0.05)
  const navy = finish('Navy', 0x2b485b, 0.52, 0.16)
  const coral = finish('Koral', 0xe26752, 0.5)
  const yellow = finish('Kuning', 0xf2c238, 0.42, 0.12)
  const steel = finish('Baja', 0x9aa7b2, 0.34, 0.55)
  const dark = finish('Gelap', 0x23313b, 0.5, 0.25)
  const panelWhite = finish('Putih', 0xf7f5ee, 0.45, 0.05)
  const ropeMat = finish('Tali', 0xd8be90, 0.78, 0.02)
  const sand = finish('Pasir', 0xefe0b8, 0.82, 0)

  const glass = finish('Kaca', 0xbdeef5, 0.12, 0.05)
  glass.transparent = true
  glass.opacity = 0.34
  glass.depthWrite = false
  glass.side = THREE.DoubleSide

  const coralPink = finish('Karang Merah Muda', 0xeb869b, 0.6)
  const coralPurple = finish('Karang Ungu', 0xa684d4, 0.6)
  const coralOchre = finish('Karang Okra', 0xe8b64c, 0.58)
  const weed = finish('Rumput Laut', 0x56b468, 0.7)

  const accent = finish('Aksen', 0x4fe0d2, 0.22)
  accent.emissive.setHex(0x2fd6c6)
  accent.emissiveIntensity = 0.55

  const lamp = finish('Lampu', 0xfff0c4, 0.25)
  lamp.emissive.setHex(0xffd98a)
  lamp.emissiveIntensity = 1.05

  const noShadowSet = new Set<THREE.Material>([glass])

  // Cached primitive helpers
  const sphereGeo = new THREE.SphereGeometry(1, 14, 10)
  const boxCache = new Map<string, THREE.BufferGeometry>()
  const cylCache = new Map<string, THREE.BufferGeometry>()

  function getBoxGeo(w: number, h: number, d: number, r?: number) {
    const rad = r ?? Math.min(w, h, d) * 0.18
    const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${rad.toFixed(3)}`
    let g = boxCache.get(key)
    if (!g) {
      g = new RoundedBoxGeometry(w, h, d, 2, rad)
      boxCache.set(key, g)
    }
    return g
  }

  function getCylGeo(rt: number, rb: number, h: number, segs = 12) {
    const key = `${rt.toFixed(3)}_${rb.toFixed(3)}_${h.toFixed(3)}_${segs}`
    let g = cylCache.get(key)
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, segs)
      cylCache.set(key, g)
    }
    return g
  }

  function addMesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }

  function box(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0], radius?: number) {
    const mesh = addMesh(parent, getBoxGeo(size[0], size[1], size[2], radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  function cyl(parent: THREE.Object3D, material: THREE.Material, at: Point, radiusTop: number, radiusBottom: number, height: number, segments = 12, rotation: Point = [0, 0, 0]) {
    const mesh = addMesh(parent, getCylGeo(radiusTop, radiusBottom, height, segments), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point) {
    const mesh = addMesh(parent, sphereGeo, material, at)
    mesh.scale.set(...radii)
    return mesh
  }

  function ropeSpan(parent: THREE.Object3D, from: Point, to: Point, sag: number) {
    const [x0, y0, z0] = from
    const [x1, y1, z1] = to
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, y0, z0),
      new THREE.Vector3((x0 + x1) / 2, Math.min(y0, y1) - sag, (z0 + z1) / 2),
      new THREE.Vector3(x1, y1, z1),
    ])
    const mesh = addMesh(parent, new THREE.TubeGeometry(curve, 12, 0.032, 6), ropeMat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  // ---- 1. Stilted timber deck --------------------------------------------
  const deck = new THREE.Group()
  deck.name = 'Dek'
  root.add(deck)
  const deckTmp = new THREE.Group()

  // Deck footprint: extends past -X (for crate), +X (walkway + tanks), +Z (front walkway)
  const xMin = -1.82
  const xMax = 1.92
  const zMin = -1.82
  const zMax = 2.32
  const deckW = xMax - xMin
  const deckD = zMax - zMin
  const deckCX = (xMin + xMax) / 2
  const deckCZ = (zMin + zMax) / 2

  // Pier posts under the rim
  const pierXs = [xMin + 0.2, -0.05, xMax - 0.2]
  const pierZs = [zMin + 0.2, -0.45, 0.9, zMax - 0.2]
  for (const px of pierXs) {
    for (const pz of pierZs) {
      if (px === -0.05 && (pz === -0.45 || pz === 0.9)) continue
      box(deckTmp, woodDark, [px, 0.13, pz], [0.2, 0.26, 0.2], [0, 0, 0], 0.025)
    }
  }
  // Under-deck rim beams
  box(deckTmp, woodDark, [deckCX, DECK_Y - 0.16, zMax - 0.08], [deckW - 0.12, 0.12, 0.1], [0, 0, 0], 0.02)
  box(deckTmp, woodDark, [deckCX, DECK_Y - 0.16, zMin + 0.08], [deckW - 0.12, 0.12, 0.1], [0, 0, 0], 0.02)
  box(deckTmp, woodDark, [xMax - 0.08, DECK_Y - 0.16, deckCZ], [0.1, 0.12, deckD - 0.12], [0, 0, 0], 0.02)
  box(deckTmp, woodDark, [xMin + 0.08, DECK_Y - 0.16, deckCZ], [0.1, 0.12, deckD - 0.12], [0, 0, 0], 0.02)

  // Deck planks running along X, stepped along Z (matching reference plank grain)
  const plankCount = 12
  const plankStep = deckD / plankCount
  for (let i = 0; i < plankCount; i++) {
    const pz = zMin + plankStep * (i + 0.5)
    box(deckTmp, wood, [deckCX, DECK_Y - 0.06, pz], [deckW, 0.12, plankStep - 0.03], [0, 0, 0], 0.025)
  }

  bakeByMaterial(deckTmp, deck)

  // ---- 2. Open L-shaped stall + interior + coral barrel-vault dome -------
  const building = new THREE.Group()
  building.name = 'Bangunan'
  root.add(building)
  const bTmp = new THREE.Group()

  // Stall floor & base slate plinth
  box(bTmp, navy, [0, DECK_Y + 0.06, 0], [STALL_X * 2 + 0.06, 0.12, STALL_Z * 2 + 0.06], [0, 0, 0], 0.02)
  box(bTmp, woodDark, [0, DECK_Y + 0.13, 0], [STALL_X * 2 - 0.16, 0.04, STALL_Z * 2 - 0.16], [0, 0, 0], 0.01)

  // Closed back/left walls (-X and -Z) — cream exterior, dark-teal interior
  box(bTmp, wall, [-STALL_X + 0.04, DECK_Y + 0.88, 0], [0.12, 1.62, STALL_Z * 2 - 0.04], [0, 0, 0], 0.02)
  box(bTmp, wall, [0, DECK_Y + 0.88, -STALL_Z + 0.04], [STALL_X * 2 - 0.04, 1.62, 0.12], [0, 0, 0], 0.02)
  box(bTmp, interiorTeal, [-STALL_X + 0.12, DECK_Y + 0.9, 0], [0.05, 1.54, STALL_Z * 2 - 0.24], [0, 0, 0], 0.01)
  box(bTmp, interiorTeal, [0, DECK_Y + 0.9, -STALL_Z + 0.12], [STALL_X * 2 - 0.24, 1.54, 0.05], [0, 0, 0], 0.01)

  // Interior shelves & colorful reagent bottles inside back room
  for (const sy of [DECK_Y + 0.96, DECK_Y + 1.32]) {
    box(bTmp, wood, [-STALL_X + 0.28, sy, -0.1], [0.24, 0.05, 2.3], [0, 0, 0], 0.01)
    box(bTmp, wood, [-0.1, sy, -STALL_Z + 0.28], [1.65, 0.05, 0.24], [0, 0, 0], 0.01)
  }
  const shelfBottles: [Point, THREE.Material][] = [
    [[-STALL_X + 0.28, DECK_Y + 1.07, -0.8], accent],
    [[-STALL_X + 0.28, DECK_Y + 1.07, -0.52], coral],
    [[-STALL_X + 0.28, DECK_Y + 1.07, 0.25], yellow],
    [[-STALL_X + 0.28, DECK_Y + 1.43, -0.4], coralPurple],
    [[-STALL_X + 0.28, DECK_Y + 1.43, 0.35], trim],
    [[-0.55, DECK_Y + 1.07, -STALL_Z + 0.28], coralPink],
    [[-0.25, DECK_Y + 1.07, -STALL_Z + 0.28], accent],
    [[0.25, DECK_Y + 1.07, -STALL_Z + 0.28], yellow],
    [[-0.4, DECK_Y + 1.43, -STALL_Z + 0.28], trim],
    [[0.1, DECK_Y + 1.43, -STALL_Z + 0.28], coral],
  ]
  for (const [pos, mat] of shelfBottles) {
    cyl(bTmp, mat, pos, 0.055, 0.06, 0.17, 8)
    cyl(bTmp, woodDark, [pos[0], pos[1] + 0.1, pos[2]], 0.03, 0.03, 0.04, 8)
  }

  // Open L-shaped lower wainscoting walls beneath counters (+Z and +X)
  // +Z front-left lower wall
  box(bTmp, wall, [0, DECK_Y + 0.48, STALL_Z - 0.06], [STALL_X * 2 - 0.14, 0.72, 0.12], [0, 0, 0], 0.02)
  for (let x = -0.84; x <= 0.85; x += 0.28) {
    box(bTmp, wall, [x, DECK_Y + 0.48, STALL_Z + 0.01], [0.04, 0.64, 0.02], [0, 0, 0], 0.005)
  }
  // +X right lower wall
  box(bTmp, wall, [STALL_X - 0.06, DECK_Y + 0.48, 0], [0.12, 0.72, STALL_Z * 2 - 0.14], [0, 0, 0], 0.02)
  for (let z = -1.26; z <= 1.27; z += 0.315) {
    box(bTmp, wall, [STALL_X + 0.01, DECK_Y + 0.48, z], [0.02, 0.64, 0.04], [0, 0, 0], 0.005)
  }

  // L-shaped wooden countertop (+Z and +X, cleanly meeting at front-right corner)
  box(bTmp, wood, [-0.04, COUNTER_Y - 0.045, STALL_Z - 0.12], [STALL_X * 2 - 0.04, 0.09, 0.54], [0, 0, 0], 0.02)
  box(bTmp, wood, [STALL_X - 0.12, COUNTER_Y - 0.045, -0.04], [0.54, 0.09, STALL_Z * 2 - 0.04], [0, 0, 0], 0.02)

  // Tall coral-red corner posts (#e26752) + top header beams
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      cyl(bTmp, coral, [sx * STALL_X, DECK_Y + 0.85, sz * STALL_Z], 0.088, 0.088, 1.7, 12)
    }
  }
  box(bTmp, coral, [0, DECK_Y + 1.63, STALL_Z], [STALL_X * 2, 0.1, 0.1], [0, 0, 0], 0.02)
  box(bTmp, coral, [STALL_X, DECK_Y + 1.63, 0], [0.1, 0.1, STALL_Z * 2], [0, 0, 0], 0.02)

  // ---- Countertop props (inside building so they stay on the counter) ----
  // +Z counter: 2 glass specimen jars with tiny colorful corals inside
  const frontJars: [number, number, THREE.Material][] = [
    [-0.58, 0.28, accent],
    [-0.12, 0.25, coralPink],
  ]
  for (const [jx, jh, fillMat] of frontJars) {
    const jz = STALL_Z - 0.04
    cyl(bTmp, glass, [jx, COUNTER_Y + jh / 2, jz], 0.105, 0.105, jh, 12)
    cyl(bTmp, navy, [jx, COUNTER_Y + 0.015, jz], 0.11, 0.11, 0.03, 12)
    cyl(bTmp, woodDark, [jx, COUNTER_Y + jh + 0.02, jz], 0.09, 0.095, 0.05, 12)
    // Tiny coral tuft inside jar
    cyl(bTmp, fillMat, [jx, COUNTER_Y + 0.09, jz], 0.02, 0.03, 0.12, 6, [0.2, 0, 0.25])
    cyl(bTmp, fillMat, [jx + 0.025, COUNTER_Y + 0.1, jz - 0.01], 0.018, 0.025, 0.11, 6, [-0.2, 0, -0.3])
    oval(bTmp, fillMat, [jx - 0.02, COUNTER_Y + 0.14, jz + 0.01], [0.03, 0.03, 0.03])
  }

  // +X counter (front-to-back along Z): specimen jar, 2 flasks, microscope, small flask, test-tube rack
  const rx = STALL_X - 0.04
  // 1) Orange coral specimen jar near front corner
  cyl(bTmp, glass, [rx, COUNTER_Y + 0.14, 1.08], 0.105, 0.105, 0.28, 12)
  cyl(bTmp, navy, [rx, COUNTER_Y + 0.015, 1.08], 0.11, 0.11, 0.03, 12)
  cyl(bTmp, woodDark, [rx, COUNTER_Y + 0.3, 1.08], 0.09, 0.095, 0.05, 12)
  cyl(bTmp, coral, [rx, COUNTER_Y + 0.1, 1.08], 0.02, 0.03, 0.13, 6, [0.25, 0, -0.2])
  cyl(bTmp, coral, [rx - 0.02, COUNTER_Y + 0.11, 1.1], 0.018, 0.024, 0.11, 6, [-0.2, 0, 0.28])

  // 2) Cyan & violet Erlenmeyer flasks
  for (const [fz, fh, fMat] of [[0.68, 0.22, accent], [0.42, 0.17, coralPurple], [-0.42, 0.19, coral]] as [number, number, THREE.Material][]) {
    cyl(bTmp, glass, [rx, COUNTER_Y + fh * 0.36, fz], 0.032, 0.1, fh * 0.72, 10)
    cyl(bTmp, fMat, [rx, COUNTER_Y + fh * 0.22, fz], 0.048, 0.088, fh * 0.4, 10)
    cyl(bTmp, glass, [rx, COUNTER_Y + fh * 0.85, fz], 0.028, 0.03, fh * 0.34, 8)
    cyl(bTmp, glass, [rx, COUNTER_Y + fh + 0.01, fz], 0.038, 0.03, 0.02, 8)
  }

  // 3) Small white-and-dark microscope
  const mx = rx - 0.02
  const mz = 0.02
  box(bTmp, panelWhite, [mx, COUNTER_Y + 0.025, mz], [0.18, 0.05, 0.16], [0, 0.25, 0], 0.01)
  box(bTmp, dark, [mx - 0.05, COUNTER_Y + 0.14, mz - 0.02], [0.05, 0.22, 0.05], [0, 0.25, -0.2], 0.01)
  box(bTmp, dark, [mx + 0.02, COUNTER_Y + 0.09, mz + 0.01], [0.14, 0.028, 0.12], [0, 0.25, 0], 0.008)
  cyl(bTmp, panelWhite, [mx + 0.01, COUNTER_Y + 0.24, mz + 0.01], 0.034, 0.034, 0.18, 10, [0, 0, -0.34])
  cyl(bTmp, dark, [mx + 0.04, COUNTER_Y + 0.33, mz + 0.02], 0.024, 0.028, 0.07, 8, [0, 0, -0.34])
  oval(bTmp, lamp, [mx + 0.04, COUNTER_Y + 0.06, mz + 0.01], [0.03, 0.015, 0.03])

  // 4) Test-tube rack
  const tz = -0.82
  box(bTmp, woodDark, [rx, COUNTER_Y + 0.02, tz], [0.11, 0.04, 0.32], [0, 0, 0], 0.01)
  box(bTmp, wood, [rx, COUNTER_Y + 0.13, tz], [0.1, 0.025, 0.32], [0, 0, 0], 0.008)
  for (const side of [-0.14, 0.14]) {
    cyl(bTmp, woodDark, [rx, COUNTER_Y + 0.08, tz + side], 0.015, 0.015, 0.11, 6)
  }
  const tubeColors = [coralPink, accent, yellow, coralPurple]
  for (let i = 0; i < 4; i++) {
    const zPos = tz - 0.09 + i * 0.06
    cyl(bTmp, glass, [rx, COUNTER_Y + 0.15, zPos], 0.018, 0.018, 0.17, 8)
    cyl(bTmp, tubeColors[i], [rx, COUNTER_Y + 0.11, zPos], 0.014, 0.014, 0.08, 8)
  }

  // ---- 3. Curved glass barrel-vault greenhouse roof ----------------------
  // Dark-slate rectangular base rim
  box(bTmp, navy, [0, DOME_Y - 0.05, 0], [DOME_R * 2 + 0.16, 0.15, DOME_LEN + 0.16], [0, 0, 0], 0.03)

  // Translucent cyan barrel-vault shell (separate non-shadow mesh)
  const vaultGeo = new THREE.CylinderGeometry(DOME_R, DOME_R, DOME_LEN, 28, 1, true, Math.PI / 2, Math.PI)
  vaultGeo.rotateX(Math.PI / 2)
  const vaultMesh = new THREE.Mesh(vaultGeo, glass)
  vaultMesh.position.set(0, DOME_Y, 0)
  vaultMesh.castShadow = false
  vaultMesh.receiveShadow = false
  vaultMesh.renderOrder = 2
  building.add(vaultMesh)

  // End-cap semicircular glass windows (+Z and -Z)
  const capGeo = new THREE.CircleGeometry(DOME_R, 24, 0, Math.PI)
  for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(capGeo, glass)
    cap.position.set(0, DOME_Y, sz * DOME_LEN / 2)
    if (sz < 0) cap.rotation.y = Math.PI
    cap.castShadow = false
    cap.receiveShadow = false
    cap.renderOrder = 2
    building.add(cap)
  }

  // Curved teal structural arch ribs (front, mid-front, mid-back, back)
  for (const rz of [-DOME_LEN / 2, -DOME_LEN / 6, DOME_LEN / 6, DOME_LEN / 2]) {
    const rib = addMesh(bTmp, new THREE.TorusGeometry(DOME_R, 0.055, 8, 28, Math.PI), trim, [0, DOME_Y, rz])
    rib.castShadow = true
  }
  // Longitudinal teal mullions along Z
  for (const angle of [-1.12, -0.56, 0, 0.56, 1.12]) {
    box(bTmp, trim, [DOME_R * Math.sin(angle), DOME_Y + DOME_R * Math.cos(angle), 0], [0.065, 0.065, DOME_LEN + 0.08], [0, 0, -angle], 0.015)
  }
  for (const sx of [-1, 1]) {
    box(bTmp, trim, [sx * DOME_R, DOME_Y + 0.02, 0], [0.08, 0.08, DOME_LEN + 0.08], [0, 0, 0], 0.02)
  }
  // End-cap arch mullions (+Z and -Z)
  for (const sz of [-1, 1]) {
    const ez = sz * DOME_LEN / 2
    box(bTmp, trim, [0, DOME_Y + DOME_R * 0.5, ez], [0.055, DOME_R - 0.04, 0.055], [0, 0, 0], 0.01)
    const barY = DOME_Y + DOME_R * Math.cos(1.12)
    const barW = DOME_R * Math.sin(1.12) * 2
    box(bTmp, trim, [0, barY, ez], [barW, 0.055, 0.055], [0, 0, 0], 0.01)
  }

  // ---- Coral diorama INSIDE the glass vault (strictly bounded inside R) --
  // Sandy floor bed
  box(bTmp, sand, [0, DOME_Y + 0.05, 0], [DOME_R * 1.76, 0.1, DOME_LEN - 0.18], [0, 0, 0], 0.03)

  // Branching coral clusters (bounded within safe radius R_safe = 0.88)
  const coralClusters: [number, number, number, THREE.Material][] = [
    [-0.42, 0.96, 0.88, coralPink],
    [0.05, 0.58, 0.95, coralPurple],
    [-0.36, 0.18, 1.04, coralPink],
    [-0.08, -0.58, 1.05, coralOchre],
    [0.34, -0.92, 0.86, coralPink],
    [0.52, -0.25, 0.78, coral],
    [-0.56, -0.78, 0.76, coralPurple],
  ]
  for (const [cx, cz, scale, mat] of coralClusters) {
    const baseY = DOME_Y + 0.1
    const stems = 4
    for (let i = 0; i < stems; i++) {
      const a = (i / stems) * Math.PI * 2 + cx
      const tilt = 0.22 + (i % 2) * 0.12
      const h = 0.3 * scale
      const dx = Math.sin(a) * Math.sin(tilt) * h * 0.5
      const dz = Math.cos(a) * Math.sin(tilt) * h * 0.5
      const rx = Math.cos(a) * tilt
      const rz = -Math.sin(a) * tilt
      cyl(bTmp, mat, [cx + dx, baseY + h * 0.45, cz + dz], 0.03 * scale, 0.045 * scale, h, 7, [rx, 0, rz])
      oval(bTmp, mat, [cx + dx * 2, baseY + h * 0.9, cz + dz * 2], [0.05 * scale, 0.06 * scale, 0.05 * scale])
    }
  }

  // Tubular / brain coral mounds (front-left pink tubes, front-center yellow-ochre, mid-purple)
  const tubeMounds: [number, number, THREE.Material][] = [
    [-0.52, 1.08, coral],
    [0.02, 1.06, coralOchre],
    [-0.12, 0.68, coralPurple],
  ]
  for (const [mx, mz, mat] of tubeMounds) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const ox = Math.cos(a) * 0.09
      const oz = Math.sin(a) * 0.09
      const h = 0.16 + (i % 2) * 0.06
      cyl(bTmp, mat, [mx + ox, DOME_Y + 0.1 + h / 2, mz + oz], 0.042, 0.048, h, 8)
      oval(bTmp, mat, [mx + ox, DOME_Y + 0.1 + h, mz + oz], [0.042, 0.03, 0.042])
    }
  }

  // Green kelp blades (kept well inside curve height)
  const kelpSpots: [number, number, number][] = [
    [-0.7, 0.88, 0.44],
    [-0.72, -0.25, 0.42],
    [0.7, 0.45, 0.44],
    [0.68, -0.7, 0.46],
    [0.66, 1.05, 0.4],
  ]
  for (const [kx, kz, kh] of kelpSpots) {
    box(bTmp, weed, [kx, DOME_Y + 0.1 + kh / 2, kz], [0.04, kh, 0.09], [0, kx * 1.4, -Math.sign(kx) * 0.16], 0.015)
    box(bTmp, weed, [kx * 0.92, DOME_Y + 0.1 + kh * 0.36, kz + 0.07], [0.035, kh * 0.72, 0.075], [0.1, kx, -Math.sign(kx) * 0.24], 0.012)
  }

  // 2 small starfish on the front-right sand bed
  const starShape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.055 : 0.14
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) starShape.moveTo(px, py)
    else starShape.lineTo(px, py)
  }
  starShape.closePath()
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.035, bevelEnabled: false })
  starGeo.rotateX(-Math.PI / 2)
  addMesh(bTmp, starGeo, coral, [0.46, DOME_Y + 0.1, 0.92]).rotation.y = 0.4
  addMesh(bTmp, starGeo, coralOchre, [0.3, DOME_Y + 0.1, 1.18]).rotation.y = 1.1

  // Small hanging dome lamp
  cyl(bTmp, dark, [0, DOME_Y + DOME_R - 0.14, 0], 0.012, 0.012, 0.26, 6)
  addMesh(bTmp, new THREE.ConeGeometry(0.11, 0.13, 10), trim, [0, DOME_Y + DOME_R - 0.3, 0])
  oval(bTmp, lamp, [0, DOME_Y + DOME_R - 0.38, 0], [0.07, 0.055, 0.07])

  // ---- Rooftop fixtures: 2 tilted solar panels + coral chimney vent ------
  // Yellow solar rack on the left-top slope of the vault
  const rackX = -0.18
  const rackZ = 0.46
  const rackY = DOME_Y + DOME_R
  box(bTmp, yellow, [rackX - 0.22, rackY + 0.06, rackZ], [0.07, 0.06, 1.56], [0, 0, 0], 0.015)
  box(bTmp, yellow, [rackX + 0.22, rackY + 0.06, rackZ], [0.07, 0.06, 1.56], [0, 0, 0], 0.015)
  for (const lz of [rackZ - 0.65, rackZ + 0.65]) {
    cyl(bTmp, yellow, [rackX - 0.22, rackY - 0.06, lz], 0.032, 0.032, 0.22, 8)
    cyl(bTmp, yellow, [rackX + 0.22, rackY - 0.02, lz], 0.032, 0.032, 0.18, 8)
  }

  // 2 tilted dark-blue solar panels with crisp white grid, raised cleanly above glass dome
  for (const pz of [rackZ - 0.4, rackZ + 0.4]) {
    cyl(bTmp, yellow, [rackX - 0.14, rackY + 0.18, pz], 0.035, 0.035, 0.24, 8)
    cyl(bTmp, yellow, [rackX + 0.14, rackY + 0.12, pz], 0.035, 0.035, 0.14, 8)
    const pGroup = new THREE.Group()
    pGroup.position.set(rackX, rackY + 0.25, pz)
    pGroup.rotation.z = -0.45
    bTmp.add(pGroup)
    box(pGroup, panelWhite, [0, 0, 0], [0.76, 0.045, 0.72], [0, 0, 0], 0.012)
    box(pGroup, navy, [0, 0.018, 0], [0.68, 0.02, 0.64], [0, 0, 0], 0.005)
    for (let i = -1; i <= 1; i++) {
      box(pGroup, panelWhite, [i * 0.17, 0.029, 0], [0.014, 0.008, 0.64], [0, 0, 0], 0.002)
      box(pGroup, panelWhite, [0, 0.029, i * 0.16], [0.68, 0.008, 0.014], [0, 0, 0], 0.002)
    }
  }

  // Small coral-red cylindrical chimney vent on the right-top of the vault
  const vx = 0.12
  const vz = -0.82
  const vy = DOME_Y + DOME_R - 0.06
  cyl(bTmp, coral, [vx, vy + 0.18, vz], 0.115, 0.12, 0.36, 14)
  cyl(bTmp, coral, [vx, vy + 0.38, vz], 0.16, 0.14, 0.09, 14)

  bakeByMaterial(bTmp, building, noShadowSet)

  // Rotating vent cap on top of chimney
  const ventCap = cyl(building, navy, [vx, vy + 0.41, vz], 0.11, 0.11, 0.035, 12)
  ventCap.castShadow = true
  ventCap.receiveShadow = true

  // Animated reef fish orbiting strictly inside the vault
  const fish = new THREE.Group()
  fish.name = 'Ikan Kecil'
  building.add(fish)
  const fishTmp = new THREE.Group()
  oval(fishTmp, coral, [0, 0, 0], [0.09, 0.065, 0.045])
  addMesh(fishTmp, new THREE.ConeGeometry(0.055, 0.1, 6), coral, [0, 0, -0.11]).rotation.x = -Math.PI / 2
  oval(fishTmp, dark, [0.04, 0.025, 0.032], [0.016, 0.016, 0.016])
  bakeByMaterial(fishTmp, fish)

  // ---- 4. Striped teal & cream scalloped awning --------------------------
  // Builds sloped striped awnings on +Z and +X with rounded scalloped edges
  // and a clean 45-degree mitered hip corner so there is zero overlap.
  const awnings: { group: THREE.Group; rest: THREE.Euler }[] = []
  const overhang = 0.66
  const slope = 0.38

  function cornerWedgeGeo(side: 'Z' | 'X', len: number, diagSpan: number) {
    const shape = new THREE.Shape()
    if (side === 'Z') {
      shape.moveTo(0, 0)
      shape.lineTo(0, len)
      shape.lineTo(diagSpan, len)
    } else {
      shape.moveTo(0, 0)
      shape.lineTo(len, 0)
      shape.lineTo(len, diagSpan)
    }
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.075, bevelEnabled: false })
    g.rotateX(Math.PI / 2)
    return g
  }

  function buildAwning(side: 'Z' | 'X') {
    const group = new THREE.Group()
    const pivotY = DECK_Y + 1.66
    if (side === 'Z') {
      group.position.set(0, pivotY, STALL_Z)
      group.rotation.set(slope, 0, 0)
    } else {
      group.position.set(STALL_X, pivotY, 0)
      group.rotation.set(0, 0, -slope)
    }
    building.add(group)

    const aTmp = new THREE.Group()
    const span = side === 'Z' ? STALL_X * 2 + 0.04 : STALL_Z * 2 + 0.04
    const count = side === 'Z' ? 5 : 7
    const w = span / count
    const start = side === 'Z' ? -STALL_X - 0.04 : -STALL_Z - 0.04

    for (let i = 0; i < count; i++) {
      const mat = i % 2 === 0 ? trim : wall
      const c = start + w * (i + 0.5)
      if (side === 'Z') {
        box(aTmp, mat, [c, 0, overhang / 2], [w - 0.008, 0.075, overhang], [0, 0, 0], 0.018)
        cyl(aTmp, mat, [c, 0, overhang - 0.02], w * 0.46, w * 0.46, 0.075, 12, [0, 0, 0])
      } else {
        box(aTmp, mat, [overhang / 2, 0, c], [overhang, 0.075, w - 0.008], [0, 0, 0], 0.018)
        cyl(aTmp, mat, [overhang - 0.02, 0, c], w * 0.46, w * 0.46, 0.075, 12, [0, 0, 0])
      }
    }

    // Mitered hip corner wedge + flat corner scallop cap (cream on both sides of corner ridge)
    const diagSpan = overhang * Math.cos(slope)
    const wedge = addMesh(aTmp, cornerWedgeGeo(side, overhang, diagSpan), wall, [0, 0.0375, 0])
    if (side === 'Z') {
      wedge.position.set(STALL_X, 0.0375, 0)
      cyl(aTmp, wall, [STALL_X + diagSpan * 0.38, 0, overhang - 0.02], diagSpan * 0.42, diagSpan * 0.42, 0.075, 12, [0, 0, 0])
    } else {
      wedge.position.set(0, 0.0375, STALL_Z)
      cyl(aTmp, wall, [overhang - 0.02, 0, STALL_Z + diagSpan * 0.38], diagSpan * 0.42, diagSpan * 0.42, 0.075, 12, [0, 0, 0])
    }

    bakeByMaterial(aTmp, group)
    awnings.push({ group, rest: group.rotation.clone() })
  }
  buildAwning('Z')
  buildAwning('X')

  // ---- 5. Deck props & rope railings -------------------------------------
  const props = new THREE.Group()
  props.name = 'Perlengkapan'
  root.add(props)
  const pTmp = new THREE.Group()

  // Left deck corner: wooden crate with red-and-white life ring resting on top
  const crateX = -1.48
  const crateZ = 1.48
  const crateGroup = new THREE.Group()
  crateGroup.position.set(crateX, DECK_Y + 0.21, crateZ)
  crateGroup.rotation.y = 0.22
  pTmp.add(crateGroup)
  box(crateGroup, woodDark, [0, 0, 0], [0.46, 0.42, 0.44], [0, 0, 0], 0.02)
  for (const s of [-1, 1]) {
    box(crateGroup, wood, [s * 0.18, 0, 0.225], [0.09, 0.42, 0.03], [0, 0, 0], 0.008)
    box(crateGroup, wood, [s * 0.235, 0, 0], [0.03, 0.42, 0.09], [0, 0, 0], 0.008)
  }
  box(crateGroup, wood, [0, 0.21, 0], [0.48, 0.04, 0.46], [0, 0, 0], 0.01)

  const buoy = new THREE.Group()
  buoy.position.set(crateX + 0.02, DECK_Y + 0.65, crateZ + 0.02)
  buoy.rotation.set(-0.22, 0.65, 0.08)
  pTmp.add(buoy)
  addMesh(buoy, new THREE.TorusGeometry(0.22, 0.075, 10, 22), wall)
  for (let i = 0; i < 4; i++) {
    const band = addMesh(buoy, new THREE.TorusGeometry(0.22, 0.079, 8, 6, 0.56), coral)
    band.rotation.z = i * (Math.PI / 2) + 0.35
  }

  // Right deck corner: 2 yellow diving tanks with dark-slate bases & valves
  for (const [tx, tz, tilt] of [[1.44, -1.18, 0.02], [1.62, -1.42, -0.02]] as [number, number, number][]) {
    const tank = new THREE.Group()
    tank.position.set(tx, DECK_Y, tz)
    tank.rotation.z = tilt
    pTmp.add(tank)
    cyl(tank, dark, [0, 0.055, 0], 0.115, 0.12, 0.11, 14)
    cyl(tank, yellow, [0, 0.29, 0], 0.105, 0.11, 0.38, 14)
    oval(tank, yellow, [0, 0.48, 0], [0.105, 0.08, 0.105])
    cyl(tank, dark, [0, 0.58, 0], 0.036, 0.042, 0.08, 8)
    cyl(tank, steel, [0.04, 0.62, 0], 0.028, 0.028, 0.025, 8, [0, 0, Math.PI / 2])
  }

  // Rope-wrapped bollards on deck corners
  const posts: [number, number][] = [
    [xMax - 0.12, zMax - 0.12],  // front-closest corner
    [0.72, zMax - 0.12],         // front-left mid-corner bollard
    [xMin + 0.12, zMax - 0.12],  // far-left corner (beside crate)
    [xMin + 0.12, 1.05],         // far-left side behind crate
    [xMax - 0.12, 1.02],         // front-right mid-corner bollard
    [xMax - 0.12, -0.58],        // far-right pre-tank bollard
    [xMax - 0.12, zMin + 0.12],  // far-right corner
    [xMin + 0.12, zMin + 0.12],  // back-left corner
  ]
  for (const [px, pz] of posts) {
    cyl(pTmp, wood, [px, DECK_Y + 0.24, pz], 0.072, 0.078, 0.48, 10)
    oval(pTmp, woodDark, [px, DECK_Y + 0.48, pz], [0.076, 0.055, 0.076])
    // Rope wraps near top of each bollard
    for (const ry of [0.36, 0.4]) {
      const wrap = addMesh(pTmp, new THREE.TorusGeometry(0.076, 0.022, 6, 12), ropeMat, [px, DECK_Y + ry, pz])
      wrap.rotation.x = Math.PI / 2
    }
  }

  bakeByMaterial(pTmp, props)

  // Sagging rope railings along front-left & front-right corners
  const ropePairs: [[number, number], [number, number]][] = [
    [[xMax - 0.12, zMax - 0.12], [0.72, zMax - 0.12]],
    [[xMax - 0.12, zMax - 0.12], [xMax - 0.12, 1.02]],
    [[xMin + 0.12, zMax - 0.12], [xMin + 0.12, 1.05]],
    [[xMax - 0.12, -0.58], [xMax - 0.12, zMin + 0.12]],
  ]
  const ropes: { group: THREE.Group; rest: THREE.Euler }[] = []
  for (const [[x0, z0], [x1, z1]] of ropePairs) {
    const rGroup = new THREE.Group()
    props.add(rGroup)
    ropeSpan(rGroup, [x0, DECK_Y + 0.38, z0], [x1, DECK_Y + 0.38, z1], 0.12)
    ropes.push({ group: rGroup, rest: rGroup.rotation.clone() })
  }

  // ---- 6. Animation & live style contract --------------------------------
  const restBuildingY = building.position.y

  function pose(mode: string, time: number) {
    const windy = mode === 'angin'
    const wave = mode === 'ombak'
    const sway = wave ? Math.sin(time * 2.1) : 0

    building.position.y = restBuildingY + (wave ? Math.abs(Math.sin(time * 2.1)) * 0.025 : 0)
    building.rotation.z = sway * 0.01
    building.rotation.x = wave ? Math.sin(time * 1.6 + 0.7) * 0.007 : 0
    building.rotation.y = 0

    awnings.forEach(({ group, rest }, index) => {
      group.rotation.copy(rest)
      if (!windy) return
      const flutter = Math.sin(time * (5.2 + index * 0.4) + index) * 0.06
      if (index === 0) group.rotation.x = rest.x + flutter
      else group.rotation.z = rest.z + flutter
    })

    ropes.forEach(({ group, rest }, index) => {
      group.rotation.copy(rest)
      group.rotation.z = (windy ? Math.sin(time * 3.4 + index * 0.7) : 0) * 0.05
    })

    const speed = windy ? 2.2 : wave ? 1.5 : 0.7
    const angle = time * speed
    fish.position.set(
      Math.cos(angle) * 0.46,
      DOME_Y + 0.62 + Math.sin(time * 1.5) * 0.06,
      Math.sin(angle) * 0.85,
    )
    fish.rotation.y = Math.atan2(-0.46 * Math.sin(angle), 0.85 * Math.cos(angle))
    fish.rotation.z = Math.sin(time * 2.6) * 0.1

    lamp.emissiveIntensity = mode === 'lampu' ? 0.55 + Math.abs(Math.sin(time * 2.6)) * 1.1 : 1.05
    accent.emissiveIntensity = 0.5 + Math.sin(time * 1.8) * 0.12
    ventCap.rotation.y = time * (windy ? 2.4 : 0.6)
    glass.opacity = 0.34 + Math.sin(time * 0.8) * 0.015
  }

  function style(options: LabStyle) {
    wood.color.set(options.wood ?? '#c08350')
    woodDark.color.set(options.wood ?? '#c08350').multiplyScalar(0.76)
    wall.color.set(options.wall ?? '#f2ebd9')
    trim.color.set(options.trim ?? '#38a5a8')
    const glowHex = options.accent ?? '#4fe0d2'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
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

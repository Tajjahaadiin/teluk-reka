import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const FISH_Y = 1.42
const BODY_X = 0.76

export interface BadorgStyle {
  body?: string
  fin?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.46, metalness = 0.03) {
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

// Badorg: robot clownfish assembled from a revolved body, bands, fins and armor.
export function createBadorg() {
  const root = new THREE.Group()
  root.name = 'Badorg'
  const fish = new THREE.Group()
  fish.name = 'Ikan Badorg'
  fish.position.y = FISH_Y
  root.add(fish)

  const orange = finish('Badan', 0xf5851c, 0.45, 0.03)
  const fin = finish('Sirip', 0xee7a16, 0.48, 0.03)
  const cream = finish('Krem', 0xf8e7c4, 0.46, 0.03)
  const navy = finish('Navy', 0x263a52, 0.44, 0.05)
  const gold = finish('Kuningan', 0xd9a441, 0.30, 0.52)
  const steel = finish('Baja', 0x8d9aa6, 0.30, 0.58)
  const accent = finish('Aksen', 0x35e6d8, 0.18, 0.08)
  accent.emissive.setHex(0x23d8ca)
  accent.emissiveIntensity = 0.9
  const glowSoft = finish('Kilau Aksen', 0xa8fff5, 0.20, 0.05)
  glowSoft.emissive.setHex(0x62e6da)
  glowSoft.emissiveIntensity = 0.6
  const dark = finish('Mulut', 0x3a1f1c, 0.52, 0.02)
  const white = finish('Kilau', 0xffffff, 0.16, 0.02)

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const sphere = new THREE.SphereGeometry(1, 40, 28)
  const rivetSphere = new THREE.SphereGeometry(1, 24, 16)
  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point, geo: THREE.BufferGeometry = sphere) {
    const mesh = add(parent, geo, material, at)
    mesh.scale.set(...radii)
    return mesh
  }
  function plate(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.3
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 5, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  // Body radius as a function of Z: tail at -1.62, nose at +1.62.
  const profile: Pair[] = [
    [-1.62, 0.34], [-1.50, 0.39], [-1.34, 0.49], [-1.14, 0.62], [-0.92, 0.74],
    [-0.66, 0.86], [-0.36, 0.95], [-0.04, 1.0], [0.30, 1.0], [0.62, 0.96],
    [0.90, 0.88], [1.14, 0.77], [1.34, 0.62], [1.48, 0.45], [1.58, 0.26], [1.62, 0],
  ]
  const curve = new THREE.SplineCurve(profile.map(([z, r]) => new THREE.Vector2(z, r)))
  const dense = curve.getPoints(320)
    .map(point => ({ z: point.x, r: Math.max(0, point.y) }))
    .filter(point => point.z >= -1.62 && point.z <= 1.62)
    .sort((a, b) => a.z - b.z)
  function radiusAt(z: number) {
    if (z <= dense[0].z) return dense[0].r
    if (z >= dense[dense.length - 1].z) return dense[dense.length - 1].r
    let lo = 0
    let hi = dense.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (dense[mid].z <= z) lo = mid
      else hi = mid
    }
    const a = dense[lo]
    const b = dense[hi]
    const t = (z - a.z) / (b.z - a.z || 1)
    return a.r + (b.r - a.r) * t
  }
  function lathe(z0: number, z1: number, factor = 1, bevel = false, phiStart = 0, phiLength = Math.PI * 2, segments = 44) {
    const steps = Math.max(8, Math.ceil((z1 - z0) / 0.018))
    const points: THREE.Vector2[] = []
    if (bevel) points.push(new THREE.Vector2(Math.max(0.002, radiusAt(z0) * 0.985), z0))
    const edge = bevel ? Math.min(0.012, (z1 - z0) * 0.22) : 0
    for (let i = 0; i <= steps; i++) {
      const z = (z0 + edge) + ((z1 - edge) - (z0 + edge)) * (i / steps)
      points.push(new THREE.Vector2(Math.max(0.0015, radiusAt(z) * factor), z))
    }
    if (bevel) points.push(new THREE.Vector2(Math.max(0.002, radiusAt(z1) * 0.985), z1))
    const geometry = new THREE.LatheGeometry(points, segments, phiStart, phiLength)
    geometry.rotateX(Math.PI / 2)
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('normal')
    const welded = mergeVertices(geometry, 1e-4)
    welded.computeVertexNormals()
    return welded
  }

  const bodySrc = new THREE.Group()
  bodySrc.name = 'Badan Badorg'
  function band(material: THREE.Material, z0: number, z1: number, factor: number) {
    const mesh = add(bodySrc, lathe(z0, z1, factor, true), material)
    mesh.scale.x = BODY_X
    return mesh
  }
  function surface(z: number, phi: number, factor = 1): Point {
    const r = radiusAt(z) * factor
    return [r * BODY_X * Math.sin(phi), -r * Math.cos(phi), z]
  }

  // Main enamel body.
  const bodyMesh = add(bodySrc, lathe(-1.62, 1.62), orange)
  bodyMesh.scale.x = BODY_X

  // Clownfish bands with navy piping: one behind the eyes, one at the peduncle.
  band(cream, 0.46, 0.82, 1.018)
  band(navy, 0.41, 0.47, 1.03)
  band(navy, 0.81, 0.87, 1.03)
  band(cream, -1.34, -1.08, 1.018)
  band(navy, -1.39, -1.33, 1.03)
  band(navy, -1.09, -1.03, 1.03)

  // Rear mechanical armor shell with glowing seams and brass plates.
  band(navy, -1.02, -0.26, 1.035)
  band(cream, -0.98, -0.30, 1.052)
  band(accent, -0.955, -0.925, 1.066)
  band(accent, -0.365, -0.335, 1.066)
  band(navy, -0.66, -0.635, 1.062)

  // Top-front status disc with lever.
  const disc = new THREE.Group()
  disc.position.set(0, radiusAt(0.66) * 0.99, 0.66)
  disc.rotation.x = -0.04
  bodySrc.add(disc)
  add(disc, new THREE.CylinderGeometry(0.25, 0.27, 0.08, 40), navy)
  add(disc, new THREE.CylinderGeometry(0.22, 0.23, 0.10, 40), cream, [0, 0.02, 0])
  const discRing = add(disc, new THREE.TorusGeometry(0.145, 0.035, 20, 44), accent, [0, 0.075, 0])
  discRing.rotation.x = Math.PI / 2
  add(disc, new THREE.CylinderGeometry(0.105, 0.11, 0.11, 40), navy, [0, 0.045, 0])
  add(disc, new THREE.CylinderGeometry(0.055, 0.06, 0.13, 32), glowSoft, [0, 0.05, 0])
  const lever = new THREE.Group()
  lever.position.set(0, 0.09, -0.04)
  lever.rotation.x = -0.5
  disc.add(lever)
  plate(lever, navy, [0, 0.09, 0], [0.11, 0.20, 0.09])
  plate(lever, steel, [0, 0.10, 0.015], [0.075, 0.16, 0.075])
  oval(lever, gold, [0, 0.20, 0], [0.06, 0.05, 0.06])

  // Side glow ports on the armor.
  for (const side of [-1, 1]) {
    const port = new THREE.Group()
    port.position.set(side * (BODY_X * radiusAt(-0.60) * 1.052 + 0.005), 0.04, -0.60)
    port.rotation.z = -side * Math.PI / 2
    bodySrc.add(port)
    add(port, new THREE.CylinderGeometry(0.21, 0.22, 0.08, 36), navy)
    add(port, new THREE.CylinderGeometry(0.175, 0.18, 0.10, 36), steel, [0, 0.015, 0])
    const portRing = add(port, new THREE.TorusGeometry(0.125, 0.03, 18, 36), accent, [0, 0.075, 0])
    portRing.rotation.x = Math.PI / 2
    add(port, new THREE.CylinderGeometry(0.10, 0.105, 0.11, 36), glowSoft, [0, 0.03, 0])
    add(port, new THREE.CylinderGeometry(0.05, 0.055, 0.12, 32), navy, [0, 0.03, 0])
  }

  // Brass saddle and rivets on the armor.
  const topY = radiusAt(-0.72) * 1.052
  plate(bodySrc, navy, [0, topY - 0.02, -0.72], [0.36, 0.12, 0.46])
  plate(bodySrc, gold, [0, topY + 0.035, -0.72], [0.29, 0.13, 0.38])
  plate(bodySrc, navy, [0, topY - 0.02, -0.44], [0.20, 0.11, 0.16])
  plate(bodySrc, gold, [0, topY + 0.03, -0.44], [0.14, 0.11, 0.10])
  for (const z of [-0.86, -0.55, -0.38]) {
    for (const phi of [Math.PI - 0.78, Math.PI + 0.78]) {
      oval(bodySrc, gold, surface(z, phi, 1.072), [0.034, 0.034, 0.034], rivetSphere)
    }
  }
  for (const side of [-1, 1]) {
    for (const z of [-0.86, -0.62, -0.40]) {
      const phi = side > 0 ? Math.PI / 2 : -Math.PI / 2
      oval(bodySrc, gold, surface(z, phi + side * 0.18, 1.072), [0.032, 0.032, 0.032], rivetSphere)
    }
  }

  // Peduncle housing between armor and tail.
  const housing = add(bodySrc, new THREE.CylinderGeometry(0.36, 0.38, 0.30, 44), cream, [0, 0, -1.68])
  housing.rotation.x = Math.PI / 2
  for (const z of [-1.54, -1.82]) {
    add(bodySrc, new THREE.TorusGeometry(0.375, 0.055, 20, 44), navy, [0, 0, z])
  }
  add(bodySrc, new THREE.TorusGeometry(0.365, 0.05, 20, 44), gold, [0, 0, -1.68])

  // Mouth: open dark cavity framed by thick orange lips.
  const mouth = new THREE.Group()
  mouth.position.set(0, -0.18, 1.42)
  bodySrc.add(mouth)
  oval(mouth, dark, [0, -0.03, 0.07], [0.24, 0.115, 0.08])
  const upperLip = add(mouth, new THREE.TorusGeometry(0.235, 0.052, 24, 48), fin, [0, 0.045, 0.115])
  upperLip.scale.set(1, 0.42, 1)
  upperLip.rotation.x = -0.38
  const lowerLip = add(mouth, new THREE.TorusGeometry(0.20, 0.048, 24, 48), fin, [0, -0.115, 0.085])
  lowerLip.scale.set(1, 0.40, 1)
  lowerLip.rotation.x = 0.55

  fish.add(batchJoint(bodySrc))

  // Big glowing eyes on both sides of the head.
  const eyes: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const eyeSrc = new THREE.Group()
    eyeSrc.name = side < 0 ? 'Mata Kiri' : 'Mata Kanan'
    const z = 0.98
    const y = 0.28
    const r = radiusAt(z)
    eyeSrc.position.set(side * (BODY_X * Math.sqrt(Math.max(0, r * r - y * y)) - 0.01), y, z)
    eyeSrc.rotation.y = side * 1.12
    eyeSrc.rotation.x = -0.05
    const discPart = (radius: number, depth: number, material: THREE.Material, at: number) => {
      const mesh = add(eyeSrc, new THREE.CylinderGeometry(radius, radius, depth, 40), material, [0, 0, at])
      mesh.rotation.x = Math.PI / 2
      return mesh
    }
    add(eyeSrc, new THREE.TorusGeometry(0.33, 0.065, 20, 44), navy, [0, 0, 0.02])
    discPart(0.33, 0.12, navy, -0.01)
    add(eyeSrc, new THREE.TorusGeometry(0.25, 0.048, 18, 40), steel, [0, 0, 0.055])
    discPart(0.23, 0.13, accent, 0.03)
    discPart(0.165, 0.14, glowSoft, 0.04)
    discPart(0.085, 0.15, navy, 0.05)
    oval(eyeSrc, white, [-0.08, 0.095, 0.125], [0.042, 0.042, 0.042])
    const eye = batchJoint(eyeSrc)
    fish.add(eye)
    eyes.push(eye)
  }

  // Extruded fin helper: points are (z, y) in the sagittal plane.
  function finGeometry(points: Pair[], depth: number, scale = 1, smooth = false) {
    const shape = new THREE.Shape()
    if (smooth && points.length > 2) {
      shape.moveTo(points[0][0] * scale, points[0][1] * scale)
      shape.splineThru(points.slice(1).map(([z, y]) => new THREE.Vector2(z * scale, y * scale)))
    } else {
      points.forEach(([z, y], index) => {
        if (index === 0) shape.moveTo(z * scale, y * scale)
        else shape.lineTo(z * scale, y * scale)
      })
    }
    shape.closePath()
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 3, curveSegments: 16,
    })
    geometry.translate(0, 0, -depth / 2)
    geometry.rotateY(-Math.PI / 2)
    return toCreasedNormals(geometry, Math.PI / 4)
  }

  // Tall dorsal fin with cream rim and navy piping.
  const dorsalSrc = new THREE.Group()
  dorsalSrc.name = 'Sirip Punggung'
  dorsalSrc.position.set(0, radiusAt(-0.16) * 0.99, -0.16)
  const dorsalPoints: Pair[] = [
    [0.40, 0], [0.34, 0.36], [0.26, 0.54], [0.12, 0.66], [-0.06, 0.68],
    [-0.24, 0.60], [-0.42, 0.46], [-0.62, 0.30], [-0.82, 0.14], [-0.98, -0.10],
    [-0.72, -0.20], [-0.38, -0.20], [-0.04, -0.12], [0.22, -0.05],
  ]
  add(dorsalSrc, finGeometry(dorsalPoints, 0.08, 1.07), navy)
  add(dorsalSrc, finGeometry(dorsalPoints, 0.14), fin)
  const dorsalRim: Pair[] = [
    [0.32, 0.38], [0.25, 0.54], [0.12, 0.65], [-0.06, 0.67], [-0.24, 0.59],
    [-0.42, 0.45], [-0.62, 0.29], [-0.82, 0.13], [-0.94, -0.04], [-0.88, -0.10],
    [-0.77, 0.06], [-0.57, 0.22], [-0.38, 0.38], [-0.21, 0.50], [-0.05, 0.56],
    [0.11, 0.55], [0.20, 0.46], [0.26, 0.32],
  ]
  add(dorsalSrc, finGeometry(dorsalRim, 0.158), cream)
  plate(dorsalSrc, accent, [0, 0.52, -0.02], [0.168, 0.12, 0.20], [0.42, 0, 0])
  for (const [z, y] of [[0.05, 0.32], [-0.20, 0.28], [-0.45, 0.14], [-0.70, 0.00]] as Pair[]) {
    add(dorsalSrc, finGeometry([[z + 0.07, y - 0.05], [z - 0.03, y + 0.05], [z - 0.09, y + 0.01], [z + 0.01, y - 0.09]], 0.152), fin)
  }
  const dorsal = batchJoint(dorsalSrc)
  fish.add(dorsal)

  const dorsalRearSrc = new THREE.Group()
  dorsalRearSrc.name = 'Sirip Belakang'
  dorsalRearSrc.position.set(0, radiusAt(-1.02) * 0.99, -1.02)
  const dorsalRearPoints: Pair[] = [
    [0.12, 0], [0.04, 0.28], [-0.10, 0.36], [-0.26, 0.28], [-0.40, 0.10],
    [-0.44, -0.06], [-0.30, -0.14], [-0.10, -0.06],
  ]
  add(dorsalRearSrc, finGeometry(dorsalRearPoints, 0.055, 1.07), navy)
  add(dorsalRearSrc, finGeometry(dorsalRearPoints, 0.09), fin)
  const dorsalRearRim: Pair[] = [
    [0.03, 0.27], [-0.10, 0.35], [-0.25, 0.27], [-0.38, 0.10], [-0.42, -0.04],
    [-0.36, -0.06], [-0.33, 0.06], [-0.22, 0.21], [-0.10, 0.28], [0.01, 0.22],
  ]
  add(dorsalRearSrc, finGeometry(dorsalRearRim, 0.105), cream)
  plate(dorsalRearSrc, accent, [0, 0.26, -0.12], [0.112, 0.10, 0.16], [0.35, 0, 0])
  const dorsalRear = batchJoint(dorsalRearSrc)
  fish.add(dorsalRear)

  // Side pectoral fins with cream tips and cyan bolts.
  const pecs: { group: THREE.Group; side: number }[] = []
  for (const side of [-1, 1]) {
    const pecSrc = new THREE.Group()
    pecSrc.name = side < 0 ? 'Sirip Dada Kiri' : 'Sirip Dada Kanan'
    const z = 0.30
    const y = -0.18
    const r = radiusAt(z)
    pecSrc.position.set(side * (BODY_X * Math.sqrt(Math.max(0, r * r - y * y)) + 0.02), y, z)
    pecSrc.rotation.z = side * 0.34
    pecSrc.rotation.y = -side * 0.18
    const points: Pair[] = [
      [0.10, 0.15], [-0.08, 0.21], [-0.28, 0.19], [-0.46, 0.09], [-0.62, -0.06],
      [-0.74, -0.24], [-0.68, -0.34], [-0.54, -0.34], [-0.44, -0.26], [-0.36, -0.33],
      [-0.24, -0.31], [-0.14, -0.23], [-0.04, -0.16], [0.04, -0.05],
    ]
    add(pecSrc, finGeometry(points, 0.055, 1.06), navy)
    add(pecSrc, finGeometry(points, 0.09), fin)
    const tip: Pair[] = [
      [-0.46, 0.11], [-0.62, -0.04], [-0.74, -0.23], [-0.68, -0.34], [-0.54, -0.34],
      [-0.44, -0.26], [-0.36, -0.33], [-0.24, -0.31], [-0.34, -0.20], [-0.42, -0.06], [-0.36, 0.05],
    ]
    add(pecSrc, finGeometry(tip, 0.146), cream)
    plate(pecSrc, accent, [0, -0.26, -0.63], [0.15, 0.11, 0.15], [0.55, 0, 0])
    for (const zz of [0.02, -0.14, -0.30]) {
      oval(pecSrc, accent, [side * 0.08, 0.11 - zz * 0.18, zz], [0.028, 0.028, 0.028], rivetSphere)
    }
    const pec = batchJoint(pecSrc)
    fish.add(pec)
    pecs.push({ group: pec, side })
  }

  // Pelvic fins below the belly.
  const pelvics: { group: THREE.Group; side: number }[] = []
  for (const side of [-1, 1]) {
    const pelvicSrc = new THREE.Group()
    pelvicSrc.name = side < 0 ? 'Sirip Perut Kiri' : 'Sirip Perut Kanan'
    pelvicSrc.position.set(side * 0.24, -0.84, 0.42)
    pelvicSrc.rotation.z = side * 0.34
    const points: Pair[] = [
      [0.10, 0.04], [0.06, -0.16], [-0.08, -0.38], [-0.26, -0.48],
      [-0.42, -0.40], [-0.36, -0.20], [-0.18, -0.02],
    ]
    add(pelvicSrc, finGeometry(points, 0.05, 1.06), navy)
    add(pelvicSrc, finGeometry(points, 0.085), fin)
    const tip: Pair[] = [
      [0.02, -0.22], [-0.08, -0.38], [-0.26, -0.48], [-0.42, -0.40], [-0.36, -0.28],
      [-0.24, -0.34], [-0.12, -0.28], [-0.04, -0.18],
    ]
    add(pelvicSrc, finGeometry(tip, 0.10), cream)
    plate(pelvicSrc, accent, [0, -0.40, -0.28], [0.104, 0.09, 0.15], [-0.35, 0, 0])
    const pelvic = batchJoint(pelvicSrc)
    fish.add(pelvic)
    pelvics.push({ group: pelvic, side })
  }

  // Segmented tail fan with brass hub.
  const tailSrc = new THREE.Group()
  tailSrc.name = 'Ekor'
  tailSrc.position.set(0, 0, -1.92)
  const hub = add(tailSrc, new THREE.CylinderGeometry(0.28, 0.31, 0.24, 44), cream)
  hub.rotation.x = Math.PI / 2
  add(tailSrc, new THREE.TorusGeometry(0.30, 0.05, 20, 44), navy, [0, 0, 0.10])
  add(tailSrc, new THREE.TorusGeometry(0.30, 0.05, 20, 44), navy, [0, 0, -0.10])
  add(tailSrc, new THREE.TorusGeometry(0.20, 0.045, 18, 40), gold, [0, 0, 0.13])
  const tailCap = add(tailSrc, new THREE.CylinderGeometry(0.13, 0.13, 0.30, 36), steel, [0, 0, -0.02])
  tailCap.rotation.x = Math.PI / 2
  const tailCore = add(tailSrc, new THREE.CylinderGeometry(0.075, 0.075, 0.32, 32), accent, [0, 0, -0.02])
  tailCore.rotation.x = Math.PI / 2
  const tailCapBack = add(tailSrc, new THREE.CylinderGeometry(0.14, 0.14, 0.16, 36), gold, [0, 0, -0.13])
  tailCapBack.rotation.x = Math.PI / 2
  const blade: Pair[] = [
    [0.02, -0.11], [-0.42, -0.16], [-0.70, -0.17], [-0.92, -0.10], [-1.02, 0],
    [-0.92, 0.10], [-0.70, 0.17], [-0.42, 0.16], [0.02, 0.11],
  ]
  const bladeCream: Pair[] = [
    [-0.72, -0.17], [-0.90, -0.11], [-0.99, 0], [-0.90, 0.11], [-0.72, 0.17],
  ]
  const bladeTip: Pair[] = [
    [-0.86, -0.115], [-0.96, -0.07], [-1.03, 0], [-0.96, 0.07], [-0.86, 0.115],
  ]
  for (const angle of [-0.84, -0.42, 0, 0.42, 0.84]) {
    const segment = new THREE.Group()
    segment.rotation.x = angle
    tailSrc.add(segment)
    add(segment, finGeometry(blade, 0.07, 1.07, true), navy)
    add(segment, finGeometry(blade, 0.12, 1, true), fin)
    add(segment, finGeometry(bladeCream, 0.14, 1, true), cream)
    add(segment, finGeometry(bladeTip, 0.156, 1, true), accent)
  }
  const tail = batchJoint(tailSrc)
  fish.add(tail)

  const rest = {
    pecs: pecs.map(item => item.group.rotation.clone()),
    pelvics: pelvics.map(item => item.group.rotation.clone()),
  }

  function pose(mode: string, time: number) {
    const t = time
    const moving = mode === 'swim' || mode === 'dash' || mode === 'greet'
    const speed = mode === 'dash' ? 6.5 : mode === 'greet' ? 3.4 : 2.2
    const amp = mode === 'dash' ? 0.52 : mode === 'greet' ? 0.34 : 0.36
    const wave = moving ? Math.sin(t * speed) : 0
    const bob = mode === 'swim' ? Math.sin(t * 1.8) * 0.055
      : mode === 'dash' ? Math.sin(t * 4) * 0.04
        : mode === 'greet' ? Math.sin(t * 2.4) * 0.08 : 0
    fish.position.y = FISH_Y + bob
    fish.rotation.x = mode === 'dash' ? -0.06
      : mode === 'greet' ? 0.08 + Math.sin(t * 2.4) * 0.04
        : mode === 'swim' ? Math.sin(t * 1.8 + 0.6) * 0.025 : 0
    fish.rotation.z = mode === 'greet' ? Math.sin(t * 2.4) * 0.06
      : mode === 'swim' ? Math.sin(t * 1.1) * 0.035 : 0
    fish.rotation.y = mode === 'greet' ? Math.sin(t * 1.7) * 0.08 : 0

    tail.rotation.y = wave * amp
    tail.rotation.z = moving ? Math.sin(t * speed * 0.5) * 0.04 : 0
    dorsal.rotation.z = moving ? Math.sin(t * speed + 0.8) * 0.06 : 0
    dorsalRear.rotation.z = moving ? Math.sin(t * speed + 1.4) * 0.09 : 0
    pecs.forEach(({ group, side }, index) => {
      group.rotation.copy(rest.pecs[index])
      const flap = mode === 'greet' && side > 0
        ? 0.42 + Math.sin(t * 8) * 0.24
        : Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * (mode === 'dash' ? 0.10 : 0.16)
      group.rotation.z += side * flap
      group.rotation.y += Math.sin(t * speed * 0.8 + side) * 0.10
    })
    pelvics.forEach(({ group, side }, index) => {
      group.rotation.copy(rest.pelvics[index])
      group.rotation.z += side * Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * 0.12
    })
    const blinkPhase = t % 6.4
    const distance = Math.min(Math.abs(blinkPhase - 2.1), Math.abs(blinkPhase - 5.4))
    const blink = moving ? 0.1 + 0.9 * THREE.MathUtils.smoothstep(distance, 0.015, 0.11) : 1
    for (const eye of eyes) eye.scale.y = blink
  }

  function style(options: BadorgStyle) {
    orange.color.set(options.body ?? '#f5851c')
    fin.color.set(options.fin ?? '#ee7a16')
    const glow = options.accent ?? '#35e6d8'
    accent.color.set(glow)
    accent.emissive.set(glow)
    glowSoft.color.set(glow).lerp(new THREE.Color(0xffffff), 0.45)
    glowSoft.emissive.set(glow)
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

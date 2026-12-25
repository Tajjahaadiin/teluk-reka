import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const FISH_Y = 1.4
const BODY_X = 0.74

export interface KoiorgStyle {
  body?: string
  patch?: string
  fin?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.48, metalness = 0.03) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

function smooth(geometry: THREE.BufferGeometry) {
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const merged = mergeVertices(geometry, 1e-4)
  merged.computeVertexNormals()
  return merged
}

// Koiorg: koi robot with cream plating, coral patches, fan fins and a cyan energy port.
export function createKoiorg() {
  const root = new THREE.Group()
  root.name = 'Koiorg'
  const fish = new THREE.Group()
  fish.name = 'Ikan Koiorg'
  fish.position.y = FISH_Y
  root.add(fish)

  const cream = finish('Badan Krem', 0xf2e3c8, 0.48, 0.03)
  const patch = finish('Bercak Koral', 0xec6b5a, 0.46, 0.03)
  const fin = finish('Sirip Oranye', 0xef7f5c, 0.50, 0.03)
  const navy = finish('Navy', 0x2d4a5e, 0.46, 0.08)
  const teal = finish('Teal', 0x46c2b4, 0.28, 0.22)
  const steel = finish('Baja', 0x93a3ad, 0.28, 0.55)
  const gold = finish('Kumis', 0xf6d472, 0.34, 0.05)
  gold.emissive.setHex(0x6b5410)
  gold.emissiveIntensity = 0.25
  const accent = finish('Port Energi', 0x6ff0ff, 0.16, 0.05)
  accent.emissive.setHex(0x3fdff5)
  accent.emissiveIntensity = 1.1
  const glowSoft = finish('Kilau Energi', 0xc4fbff, 0.18, 0.05)
  glowSoft.emissive.setHex(0x7ae9ff)
  glowSoft.emissiveIntensity = 0.7
  const dark = finish('Mulut', 0x3a2320, 0.54, 0.02)
  const white = finish('Kilau', 0xffffff, 0.16, 0.02)
  const pupil = finish('Pupil', 0x141b22, 0.15, 0.08)

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const sphere = new THREE.SphereGeometry(1, 28, 22)
  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point) {
    const mesh = add(parent, sphere, material, at)
    mesh.scale.set(...radii)
    return mesh
  }
  function plate(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.3
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 4, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  // Body radius as a function of Z: peduncle at -1.75, blunt koi nose at +1.8.
  const profile: Pair[] = [
    [-1.75, 0.20], [-1.62, 0.27], [-1.46, 0.37], [-1.26, 0.48], [-1.02, 0.60],
    [-0.74, 0.71], [-0.44, 0.80], [-0.12, 0.86], [0.20, 0.88], [0.52, 0.88],
    [0.80, 0.86], [1.06, 0.81], [1.28, 0.73], [1.46, 0.61], [1.62, 0.44],
    [1.74, 0.24], [1.80, 0],
  ]
  const curve = new THREE.SplineCurve(profile.map(([z, r]) => new THREE.Vector2(z, r)))
  const dense = curve.getPoints(320)
    .map(point => ({ z: point.x, r: Math.max(0, point.y) }))
    .filter(point => point.z >= -1.75 && point.z <= 1.8)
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
  function lathe(z0: number, z1: number, factor = 1, phiStart = 0, phiLength = Math.PI * 2, segments = 40) {
    const steps = Math.max(8, Math.ceil((z1 - z0) / 0.03))
    const points: THREE.Vector2[] = []
    for (let i = 0; i <= steps; i++) {
      const z = z0 + (z1 - z0) * (i / steps)
      points.push(new THREE.Vector2(Math.max(0.001, radiusAt(z) * factor), z))
    }
    const geometry = new THREE.LatheGeometry(points, segments, phiStart, phiLength)
    geometry.rotateX(Math.PI / 2)
    return smooth(geometry)
  }
  function shell(material: THREE.Material, z0: number, z1: number, factor: number, phiStart = 0, phiLength = Math.PI * 2) {
    const mesh = add(fish, lathe(z0, z1, factor, phiStart, phiLength), material)
    mesh.scale.x = BODY_X
    return mesh
  }
  function surface(z: number, phi: number, factor = 1): Point {
    const r = radiusAt(z) * factor
    return [r * BODY_X * Math.sin(phi), -r * Math.cos(phi), z]
  }

  // Enamel body.
  const bodyMesh = shell(cream, -1.75, 1.8, 1)
  bodyMesh.name = 'Badan'

  // Coral patches: broad enamel panels that follow the body curvature.
  const patchAreas: { z0: number; z1: number; phi: number; width: number }[] = [
    { z0: 0.98, z1: 1.66, phi: Math.PI, width: 1.9 },
    { z0: 0.12, z1: 0.66, phi: Math.PI - 0.62, width: 1.35 },
    { z0: -1.06, z1: -0.52, phi: Math.PI + 0.36, width: 1.5 },
    { z0: 0.30, z1: 0.80, phi: Math.PI / 2 + 0.52, width: 0.95 },
    { z0: -0.44, z1: -0.04, phi: -Math.PI / 2 - 0.44, width: 0.85 },
    { z0: 1.22, z1: 1.56, phi: -Math.PI / 2 - 0.55, width: 0.7 },
    { z0: -1.50, z1: -1.20, phi: Math.PI - 0.9, width: 0.9 },
  ]
  for (const area of patchAreas) {
    const mesh = shell(patch, area.z0, area.z1, 1.006, area.phi - area.width / 2, area.width)
    mesh.name = 'Bercak Koral'
  }

  // Rear armor: navy seams, cream plate and teal trim rings.
  shell(navy, -1.30, -1.16, 1.022)
  shell(cream, -1.16, -1.02, 1.034)
  shell(teal, -1.05, -0.99, 1.03)
  shell(navy, -0.72, -0.58, 1.022)
  shell(teal, -0.70, -0.64, 1.036)
  shell(navy, -0.26, -0.12, 1.022)
  shell(teal, -0.24, -0.18, 1.036)

  // Peduncle and tail hub.
  const peduncle = add(fish, new THREE.CylinderGeometry(0.24, 0.28, 0.22, 36), cream, [0, 0, -1.82])
  peduncle.rotation.x = Math.PI / 2
  add(fish, new THREE.TorusGeometry(0.255, 0.04, 16, 40), navy, [0, 0, -1.74])
  add(fish, new THREE.TorusGeometry(0.245, 0.038, 16, 40), teal, [0, 0, -1.90])

  // Side energy ports (glowing cyan hexagons).
  for (const side of [-1, 1]) {
    const port = new THREE.Group()
    const z = 0.02
    const r = radiusAt(z) * 1.02
    port.position.set(side * BODY_X * r, 0.04, z)
    port.rotation.z = -side * Math.PI / 2
    fish.add(port)
    add(port, new THREE.CylinderGeometry(0.235, 0.245, 0.06, 6), navy)
    add(port, new THREE.CylinderGeometry(0.19, 0.20, 0.08, 6), steel, [0, 0.02, 0])
    add(port, new THREE.CylinderGeometry(0.15, 0.155, 0.09, 6), accent, [0, 0.03, 0])
    add(port, new THREE.CylinderGeometry(0.075, 0.08, 0.10, 6), glowSoft, [0, 0.035, 0])
    add(port, new THREE.TorusGeometry(0.21, 0.024, 12, 6), teal, [0, 0.05, 0])
  }
  // Small hex bolts along the armor seams.
  for (const z of [-1.24, -0.9, -0.62, -0.3]) {
    for (const phi of [Math.PI - 0.7, Math.PI + 0.7]) {
      const bolt = add(fish, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 6), steel, surface(z, phi, 1.035))
      bolt.rotation.x = Math.PI / 2
      bolt.rotation.z = phi
    }
  }

  // Head panel seams.
  for (const z of [0.66, 1.04]) {
    shell(navy, z - 0.01, z + 0.01, 1.008, Math.PI - 0.62, 1.24)
  }

  // Mouth: small dark opening with cream lips.
  const mouth = new THREE.Group()
  mouth.position.set(0, -0.26, 1.62)
  fish.add(mouth)
  oval(mouth, dark, [0, 0, 0.05], [0.17, 0.08, 0.05])
  const lip = add(mouth, new THREE.TorusGeometry(0.165, 0.038, 16, 40), cream, [0, 0.02, 0.09])
  lip.scale.set(1, 0.55, 1)
  lip.rotation.x = -0.3
  const lipLow = add(mouth, new THREE.TorusGeometry(0.145, 0.034, 16, 40), cream, [0, -0.09, 0.07])
  lipLow.scale.set(1, 0.5, 1)
  lipLow.rotation.x = 0.45

  // Yellow barbels (kumis) hanging beside the mouth.
  const barbels: THREE.Object3D[] = []
  for (const side of [-1, 1]) {
    const curvePoints = [
      new THREE.Vector3(side * 0.19, -0.26, 1.56),
      new THREE.Vector3(side * 0.26, -0.48, 1.58),
      new THREE.Vector3(side * 0.30, -0.70, 1.50),
      new THREE.Vector3(side * 0.33, -0.86, 1.36),
    ]
    const tube = new THREE.CatmullRomCurve3(curvePoints)
    const barbel = add(fish, smooth(new THREE.TubeGeometry(tube, 16, 0.033, 12)), gold)
    barbels.push(barbel)
  }

  // Big round eyes with white sclera.
  const eyes: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const eye = new THREE.Group()
    const z = 0.98
    const y = 0.30
    const r = radiusAt(z)
    eye.position.set(side * (BODY_X * Math.sqrt(Math.max(0, r * r - y * y)) - 0.06), y, z)
    eye.rotation.y = side * 1.05
    eye.rotation.x = -0.03
    fish.add(eye)
    const disc = (radius: number, depth: number, material: THREE.Material, at: number) => {
      const mesh = add(eye, new THREE.CylinderGeometry(radius, radius, depth, 28), material, [0, 0, at])
      mesh.rotation.x = Math.PI / 2
      return mesh
    }
    add(eye, new THREE.TorusGeometry(0.30, 0.035, 16, 36), navy, [0, 0, 0.0])
    disc(0.30, 0.08, navy, -0.03)
    const sclera = oval(eye, white, [0, 0, 0.02], [0.285, 0.285, 0.17])
    sclera.name = 'Sklera'
    const iris = oval(eye, pupil, [0, 0, 0.13], [0.135, 0.135, 0.095])
    iris.name = 'Pupil'
    add(eye, new THREE.SphereGeometry(0.045, 16, 12), white, [-0.055, 0.065, 0.20])
    add(eye, new THREE.SphereGeometry(0.02, 14, 10), white, [0.045, -0.045, 0.215])
    eyes.push(eye)
  }

  // Extruded fin helper: points are (z, y) in the sagittal plane.
  function finGeometry(points: Pair[], depth: number, scale = 1) {
    const shape = new THREE.Shape()
    points.forEach(([z, y], index) => {
      if (index === 0) shape.moveTo(z * scale, y * scale)
      else shape.lineTo(z * scale, y * scale)
    })
    shape.closePath()
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 14,
    })
    geometry.translate(0, 0, -depth / 2)
    geometry.rotateY(-Math.PI / 2)
    return smooth(geometry)
  }

  // Dorsal fin: cream webbing with a coral leading edge and teal tip blocks.
  const dorsal = new THREE.Group()
  dorsal.position.set(0, radiusAt(-0.42) * 0.96, -0.42)
  fish.add(dorsal)
  const dorsalPoints: Pair[] = [
    [0.56, 0], [0.48, 0.24], [0.34, 0.40], [0.14, 0.48], [-0.08, 0.49],
    [-0.30, 0.43], [-0.52, 0.32], [-0.74, 0.18], [-0.90, 0.02], [-0.88, -0.10],
    [-0.52, -0.14], [-0.12, -0.12], [0.30, -0.06],
  ]
  add(dorsal, finGeometry(dorsalPoints, 0.06, 1.05), navy)
  add(dorsal, finGeometry(dorsalPoints, 0.10), cream)
  const dorsalCoral: Pair[] = [
    [0.54, 0.02], [0.47, 0.24], [0.33, 0.40], [0.14, 0.47], [0.02, 0.46],
    [0.10, 0.32], [0.22, 0.16], [0.34, 0.02],
  ]
  add(dorsal, finGeometry(dorsalCoral, 0.115), patch)
  for (const [z, y, angle] of [[-0.16, 0.44, 0.3], [-0.40, 0.36, 0.5], [-0.64, 0.24, 0.72], [-0.84, 0.08, 0.9]] as [number, number, number][]) {
    plate(dorsal, teal, [0, y, z], [0.125, 0.10, 0.19], [angle, 0, 0])
    plate(dorsal, navy, [0, y - 0.05, z], [0.13, 0.035, 0.18], [angle, 0, 0])
  }

  // Pectoral fins: orange with teal tips.
  const pecs: { group: THREE.Group; side: number }[] = []
  for (const side of [-1, 1]) {
    const pec = new THREE.Group()
    const z = 0.34
    const y = -0.30
    const r = radiusAt(z)
    pec.position.set(side * (BODY_X * Math.sqrt(Math.max(0, r * r - y * y)) + 0.01), y, z)
    pec.rotation.z = side * 0.28
    pec.rotation.y = -side * 0.14
    fish.add(pec)
    const points: Pair[] = [
      [0.10, 0.13], [-0.06, 0.18], [-0.24, 0.16], [-0.40, 0.08], [-0.53, -0.05],
      [-0.63, -0.20], [-0.58, -0.28], [-0.45, -0.29], [-0.36, -0.22], [-0.30, -0.28],
      [-0.20, -0.26], [-0.11, -0.19], [-0.03, -0.13], [0.04, -0.03],
    ]
    add(pec, finGeometry(points, 0.045, 1.05), navy)
    add(pec, finGeometry(points, 0.075), fin)
    const tip: Pair[] = [
      [-0.36, 0.10], [-0.51, -0.04], [-0.63, -0.19], [-0.58, -0.28], [-0.45, -0.29],
      [-0.36, -0.22], [-0.30, -0.28], [-0.20, -0.26], [-0.28, -0.16], [-0.34, -0.04], [-0.29, 0.04],
    ]
    add(pec, finGeometry(tip, 0.12), teal)
    add(pec, finGeometry([[0.05, 0.12], [-0.08, 0.16], [-0.21, 0.14], [-0.24, 0.06], [-0.12, 0.03], [-0.02, 0.0]], 0.125), cream)
    pecs.push({ group: pec, side })
  }

  // Pelvic fins under the belly.
  const pelvics: { group: THREE.Group; side: number }[] = []
  for (const side of [-1, 1]) {
    const pelvic = new THREE.Group()
    pelvic.position.set(side * 0.19, -0.70, 0.36)
    pelvic.rotation.z = side * 0.3
    fish.add(pelvic)
    const points: Pair[] = [
      [0.09, 0.03], [0.05, -0.13], [-0.07, -0.30], [-0.23, -0.38],
      [-0.35, -0.31], [-0.30, -0.15], [-0.14, -0.02],
    ]
    add(pelvic, finGeometry(points, 0.04, 1.05), navy)
    add(pelvic, finGeometry(points, 0.07), patch)
    add(pelvic, finGeometry([[0.02, -0.17], [-0.07, -0.30], [-0.23, -0.38], [-0.35, -0.31], [-0.28, -0.23], [-0.18, -0.27], [-0.09, -0.21], [-0.02, -0.13]], 0.082), cream)
    pelvics.push({ group: pelvic, side })
  }

  // Fan tail: five cream blades with teal tip blocks and coral seams.
  const tail = new THREE.Group()
  tail.position.set(0, 0, -1.96)
  fish.add(tail)
  const hub = add(tail, new THREE.CylinderGeometry(0.22, 0.25, 0.20, 36), cream)
  hub.rotation.x = Math.PI / 2
  add(tail, new THREE.TorusGeometry(0.24, 0.04, 16, 36), navy, [0, 0, 0.08])
  add(tail, new THREE.TorusGeometry(0.17, 0.035, 16, 32), teal, [0, 0, -0.08])
  const cap = add(tail, new THREE.CylinderGeometry(0.10, 0.10, 0.26, 28), steel, [0, 0, -0.03])
  cap.rotation.x = Math.PI / 2
  add(tail, new THREE.CylinderGeometry(0.06, 0.06, 0.28, 24), accent, [0, 0, -0.03])

  const blade: Pair[] = [
    [0.02, -0.10], [-0.32, -0.14], [-0.56, -0.15], [-0.74, -0.09], [-0.82, 0],
    [-0.74, 0.09], [-0.56, 0.15], [-0.32, 0.14], [0.02, 0.10],
  ]
  const bladeTeal: Pair[] = [
    [-0.62, -0.135], [-0.70, -0.11], [-0.79, -0.05], [-0.82, 0], [-0.79, 0.05], [-0.70, 0.11], [-0.62, 0.135],
  ]
  const bladeSeam: Pair[] = [[-0.30, -0.135], [-0.36, -0.14], [-0.36, 0.14], [-0.30, 0.135]]
  for (const angle of [-0.72, -0.36, 0, 0.36, 0.72]) {
    const segment = new THREE.Group()
    segment.rotation.x = angle
    tail.add(segment)
    add(segment, finGeometry(blade, 0.05, 1.05), navy)
    add(segment, finGeometry(blade, 0.085), cream)
    add(segment, finGeometry(bladeSeam, 0.10), patch)
    add(segment, finGeometry(bladeTeal, 0.105), teal)
    add(segment, finGeometry([[-0.74, -0.04], [-0.79, 0], [-0.74, 0.04]], 0.112), accent)
  }

  const rest = {
    pecs: pecs.map(item => item.group.rotation.clone()),
    pelvics: pelvics.map(item => item.group.rotation.clone()),
  }

  function pose(mode: string, time: number) {
    const t = time
    const moving = mode === 'swim' || mode === 'dash' || mode === 'greet'
    const speed = mode === 'dash' ? 6.2 : mode === 'greet' ? 3.0 : 2.0
    const amp = mode === 'dash' ? 0.5 : mode === 'greet' ? 0.32 : 0.34
    const wave = moving ? Math.sin(t * speed) : 0
    const bob = mode === 'swim' ? Math.sin(t * 1.7) * 0.05
      : mode === 'dash' ? Math.sin(t * 3.8) * 0.035
        : mode === 'greet' ? Math.sin(t * 2.2) * 0.07 : Math.sin(t * 1.1) * 0.018
    fish.position.y = FISH_Y + bob
    fish.rotation.x = mode === 'dash' ? -0.08
      : mode === 'greet' ? 0.10 + Math.sin(t * 2.2) * 0.03
        : mode === 'swim' ? Math.sin(t * 1.7 + 0.6) * 0.022 : 0
    fish.rotation.z = mode === 'greet' ? Math.sin(t * 2.2) * 0.07
      : mode === 'swim' ? Math.sin(t * 1.0) * 0.03 : 0
    fish.rotation.y = mode === 'greet' ? Math.sin(t * 1.5) * 0.10 : 0

    tail.rotation.y = wave * amp
    tail.rotation.z = moving ? Math.sin(t * speed * 0.5) * 0.035 : 0
    dorsal.rotation.z = moving ? Math.sin(t * speed + 0.8) * 0.05 : 0
    pecs.forEach(({ group, side }, index) => {
      group.rotation.copy(rest.pecs[index])
      const flap = mode === 'greet' && side > 0
        ? 0.5 + Math.sin(t * 7) * 0.28
        : Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * (mode === 'dash' ? 0.09 : 0.15)
      group.rotation.z += side * flap
      group.rotation.y += Math.sin(t * speed * 0.8 + side) * 0.09
    })
    pelvics.forEach(({ group, side }, index) => {
      group.rotation.copy(rest.pelvics[index])
      group.rotation.z += side * Math.sin(t * speed + (side > 0 ? 0 : Math.PI)) * 0.11
    })
    barbels.forEach((barbel, index) => {
      const side = index === 0 ? -1 : 1
      barbel.rotation.x = Math.sin(t * (moving ? speed : 1.4) + side) * 0.10
      barbel.rotation.z = Math.sin(t * 1.6 + index) * 0.06
    })
    const blinkPhase = t % 6.4
    const distance = Math.min(Math.abs(blinkPhase - 2.1), Math.abs(blinkPhase - 5.4))
    const blink = moving ? 0.1 + 0.9 * THREE.MathUtils.smoothstep(distance, 0.015, 0.11) : 1
    for (const eye of eyes) eye.scale.y = blink
  }

  function style(options: KoiorgStyle) {
    cream.color.set(options.body ?? '#f2e3c8')
    patch.color.set(options.patch ?? '#ec6b5a')
    fin.color.set(options.fin ?? '#ef7f5c')
    const glow = options.accent ?? '#6ff0ff'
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

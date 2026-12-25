import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface BatuStyle {
  rock?: string
  rockDark?: string
  coral?: string
  wood?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.66, metalness = 0.02) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function bucket() {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>()
  return {
    add(geo: THREE.BufferGeometry, mat: THREE.Material, at: Point = [0, 0, 0], rot: Point = [0, 0, 0], scale: Point | number = 1) {
      const g = geo.clone()
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr)
      }
      if (!g.index) {
        const count = g.getAttribute('position').count
        g.setIndex(Array.from({ length: count }, (_, i) => i))
      }
      const s: Point = typeof scale === 'number' ? [scale, scale, scale] : scale
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(...s),
      )
      g.applyMatrix4(m)
      const list = groups.get(mat) ?? []
      list.push(g)
      groups.set(mat, list)
    },
    build(parent: THREE.Object3D) {
      for (const [mat, geos] of groups) {
        const merged = mergeGeometries(geos, false)
        if (!merged) continue
        const mesh = new THREE.Mesh(merged, mat)
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        geos.forEach(g => g.dispose())
      }
      groups.clear()
    },
  }
}

function rockGeo(rx: number, ry: number, rz: number, seed: number, detail = 3) {
  const raw = new THREE.IcosahedronGeometry(1, detail)
  raw.deleteAttribute('uv')
  raw.deleteAttribute('normal')
  const g = mergeVertices(raw, 1e-4)
  raw.dispose()

  const p = g.attributes.position as THREE.BufferAttribute
  const floorY = -ry * 0.54
  const knee = ry * 0.14
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const n = 1 + 0.11 * Math.sin(x * 2.7 + seed) * Math.cos(z * 2.4 + seed * 2.3) + 0.06 * Math.sin(y * 3.2 + seed * 1.7)
    const taper = 1 - 0.12 * Math.max(0, y)
    // Smooth river-worn underside fillet so the boulder sits firmly without a sharp crease.
    const pyRaw = y * ry * n
    const py = 0.5 * (pyRaw + floorY + Math.sqrt((pyRaw - floorY) ** 2 + knee * knee))
    p.setXYZ(i, x * rx * n * taper, py, z * rz * n * taper)
  }
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.translate(0, -(g.boundingBox?.min.y ?? 0), 0)
  return g
}

function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 16) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = a.clone().add(b).multiplyScalar(0.5)
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)))
  return geo
}

function capAt(at: THREE.Vector3, dir: THREE.Vector3, radius: number, flatten = 0.48, sides = 18) {
  const geo = new THREE.SphereGeometry(radius, sides, 10)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
  geo.applyMatrix4(new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, flatten, 1)))
  return geo
}

// Batu Karang: smooth vinyl-style coastal boulder pile, branching red/orange corals and weathered driftwood.
export function createBatu() {
  const root = new THREE.Group()
  root.name = 'Batu Karang'

  const rockMat = finish('Batu', 0x7d878d, 0.68)
  const rockDark = finish('Batu Tua', 0x646e74, 0.71)
  const coralMat = finish('Karang Merah', 0xdd6350, 0.50)
  const coralLight = finish('Karang Jingga', 0xee8a5f, 0.48)
  const woodMat = finish('Kayu Apung', 0x9e764b, 0.62)
  const woodDark = finish('Kayu Apung Tua', 0x7b5a39, 0.66)
  const pebble = finish('Kerikil', 0x9ca2a4, 0.65)

  // --- Rocks (static pile) ---
  const rocks = new THREE.Group()
  rocks.name = 'Tumpukan Batu'
  root.add(rocks)
  const rb = bucket()
  // Big central boulder ~2.2 tall.
  rb.add(rockGeo(1.02, 1.16, 0.88, 11, 3), rockMat, [0.05, 0, -0.08], [0, 0.42, 0])
  // Medium boulder to the right.
  rb.add(rockGeo(0.72, 0.75, 0.66, 23, 3), rockMat, [1.14, 0, 0.12], [0, -0.3, 0])
  // Medium boulder on the left.
  rb.add(rockGeo(0.64, 0.53, 0.58, 37, 3), rockDark, [-1.28, 0, 0.2], [0, 0.5, 0])
  // Small boulders in front.
  rb.add(rockGeo(0.24, 0.18, 0.22, 41, 2), rockMat, [-0.95, 0, 0.9], [0, 0.2, 0])
  rb.add(rockGeo(0.34, 0.3, 0.32, 53, 2), rockMat, [1.74, 0, 0.56], [0, 0.8, 0])
  rb.add(rockGeo(0.2, 0.15, 0.19, 61, 2), rockDark, [-0.5, 0, 0.92], [0, -0.4, 0])
  rb.add(rockGeo(0.17, 0.13, 0.16, 67, 2), rockMat, [0.26, 0, 0.25], [0, 0.3, 0])
  rb.build(rocks)

  // --- Driftwood (front) ---
  const wood = new THREE.Group()
  wood.name = 'Kayu Apung'
  root.add(wood)
  const wb = bucket()
  const addDriftStub = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material) => {
    const dir = b.clone().sub(a)
    wb.add(cylBetween(a, b, r0, r1, 18), mat)
    wb.add(capAt(a, dir, r0, 0.45, 18), mat)
    wb.add(capAt(b, dir, r1, 0.52, 18), mat)
  }
  const addBentLog = (pts: [THREE.Vector3, THREE.Vector3, THREE.Vector3], r: [number, number, number], mats: [THREE.Material, THREE.Material]) => {
    wb.add(cylBetween(pts[0], pts[1], r[0], r[1], 18), mats[0])
    wb.add(cylBetween(pts[1], pts[2], r[1], r[2], 18), mats[1])
    wb.add(new THREE.SphereGeometry(r[1], 18, 12), mats[0], [pts[1].x, pts[1].y, pts[1].z])
    wb.add(capAt(pts[0], pts[1].clone().sub(pts[0]), r[0], 0.46, 18), mats[0])
    wb.add(capAt(pts[2], pts[2].clone().sub(pts[1]), r[2], 0.46, 18), mats[1])
  }
  // Long front log, slightly bent.
  addBentLog(
    [
      new THREE.Vector3(-0.28, 0.13, 1.12),
      new THREE.Vector3(0.55, 0.17, 1.0),
      new THREE.Vector3(1.4, 0.14, 0.74),
    ],
    [0.1, 0.095, 0.075],
    [woodMat, woodMat],
  )
  // Second log crossing on top.
  addBentLog(
    [
      new THREE.Vector3(-0.56, 0.11, 0.84),
      new THREE.Vector3(0.18, 0.19, 0.9),
      new THREE.Vector3(0.98, 0.13, 0.62),
    ],
    [0.09, 0.085, 0.07],
    [woodDark, woodMat],
  )
  // Branch stubs / broken forks.
  addDriftStub(new THREE.Vector3(0.42, 0.16, 1.08), new THREE.Vector3(0.06, 0.14, 1.4), 0.06, 0.03, woodMat)
  addDriftStub(new THREE.Vector3(1.16, 0.14, 0.82), new THREE.Vector3(1.34, 0.09, 1.06), 0.055, 0.03, woodDark)
  addDriftStub(new THREE.Vector3(0.12, 0.18, 0.88), new THREE.Vector3(-0.18, 0.3, 1.02), 0.055, 0.03, woodMat)
  addDriftStub(new THREE.Vector3(0.74, 0.14, 0.68), new THREE.Vector3(0.92, 0.07, 0.46), 0.052, 0.028, woodDark)
  addDriftStub(new THREE.Vector3(-0.34, 0.12, 1.12), new THREE.Vector3(-0.66, 0.06, 1.18), 0.065, 0.035, woodDark)
  wb.build(wood)

  // --- Corals (each on its own group so it can sway) ---
  function buildCoral(name: string, height: number, seed: number, mat: THREE.Material, at: Point, rot: Point, scale = 1) {
    const group = new THREE.Group()
    group.name = name
    group.position.set(...at)
    group.rotation.set(...rot)
    root.add(group)
    const b = bucket()
    const rng = seeded(seed)
    const grow = (start: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
      const end = start.clone().addScaledVector(dir, len)
      b.add(cylBetween(start, end, rad, rad * 0.74, 14), mat)
      b.add(new THREE.SphereGeometry(rad * (depth === 0 ? 0.78 : 0.75), 14, 10), mat, [end.x, end.y, end.z])
      if (depth <= 0) return
      const axis = new THREE.Vector3(0, 0, 1).cross(dir)
      if (axis.lengthSq() < 0.01) axis.set(1, 0, 0)
      axis.normalize()
      for (const sign of [1, -1]) {
        const spread = 0.5 + rng() * 0.22
        const d = dir.clone().applyAxisAngle(axis, sign * spread)
        d.applyAxisAngle(new THREE.Vector3(0, 1, 0), (rng() - 0.5) * 0.9).normalize()
        d.y = Math.max(d.y, 0.15)
        d.normalize()
        grow(end, d, len * (0.66 + rng() * 0.14), rad * 0.68, depth - 1)
      }
    }
    grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 1, 0.05).normalize(), height * 0.42, height * 0.1, 2)
    b.build(group)
    group.scale.setScalar(scale)
    return group
  }

  const coralA = buildCoral('Karang Belakang', 1.12, 5, coralMat, [-1.22, 0.46, 0.06], [-0.08, 0.2, 0.16])
  const coralB = buildCoral('Karang Kiri Depan', 0.8, 17, coralMat, [-0.66, 0.12, 0.82], [0.02, -0.3, -0.06])
  const coralC = buildCoral('Karang Jingga', 0.74, 29, coralLight, [0.44, 0.14, 0.88], [0.04, 0.55, 0.05])

  // Rest transforms.
  const restCoral = [coralA, coralB, coralC].map(g => g.rotation.clone())
  const phase = [0, 1.9, 3.4]

  // Extra pebble group that can jitter during the quake pose.
  const chip = new THREE.Group()
  chip.name = 'Kerikil Lepas'
  chip.position.set(-0.95, 0, 0.9)
  root.add(chip)
  const cb = bucket()
  cb.add(rockGeo(0.16, 0.12, 0.15, 71, 2), pebble, [0, 0, 0], [0, 0.4, 0])
  cb.build(chip)

  function pose(mode: string, time: number) {
    const corals = [coralA, coralB, coralC]
    const quake = mode === 'getar'
    const wind = mode === 'angin'
    const amp = quake ? 0.08 : wind ? 0.11 : 0.035
    const speed = quake ? 6.5 : wind ? 2.4 : 1.2
    corals.forEach((coral, i) => {
      coral.rotation.copy(restCoral[i])
      coral.rotation.z += Math.sin(time * speed + phase[i]) * amp
      coral.rotation.x += Math.cos(time * speed * 0.83 + phase[i]) * amp * 0.7
      if (quake) coral.scale.setScalar(1 + Math.sin(time * 9 + i) * 0.015)
      else coral.scale.setScalar(1)
    })
    if (quake) {
      const j = Math.sin(time * 36)
      rocks.position.set(j * 0.012, Math.abs(Math.sin(time * 29)) * 0.01, 0)
      chip.rotation.z = Math.sin(time * 27) * 0.12
      chip.position.x = -0.95 + j * 0.03
      wood.rotation.z = Math.sin(time * 31 + 1) * 0.012
    } else {
      rocks.position.set(0, 0, 0)
      chip.rotation.z = 0
      chip.position.x = -0.95
      wood.rotation.z = 0
    }
  }

  function style(options: BatuStyle) {
    rockMat.color.set(options.rock ?? '#7d878d')
    rockDark.color.set(options.rockDark ?? '#646e74')
    coralMat.color.set(options.coral ?? '#dd6350')
    coralLight.color.set(options.coral ?? '#ee8a5f').lerp(new THREE.Color(0xffffff), 0.16)
    woodMat.color.set(options.wood ?? '#9e764b')
    woodDark.color.set(options.wood ?? '#7b5a39').multiplyScalar(0.86)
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

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface SemakBungaStyle {
  leaf?: string
  leafDark?: string
  flower?: string
  bract?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.58, metalness = 0.02, doubleSide = false) {
  const material = new THREE.MeshStandardMaterial({
    color, roughness, metalness, flatShading: false, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  })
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

// Build a smooth indexed grid geometry over (u in [-1, 1], t in [0, 1]) with shared vertices.
function gridSurface(
  uSegs: number,
  tSegs: number,
  evalPoint: (u: number, t: number) => Point,
  evalUV: (p: Point, u: number, t: number) => [number, number],
) {
  const pos: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  const cols = uSegs + 1

  for (let j = 0; j <= tSegs; j++) {
    const t = j / tSegs
    for (let i = 0; i <= uSegs; i++) {
      const u = (i / uSegs) * 2 - 1
      const p = evalPoint(u, t)
      pos.push(p[0], p[1], p[2])
      const [uu, vv] = evalUV(p, u, t)
      uv.push(uu, vv)
    }
  }

  for (let j = 0; j < tSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c, a, c, d)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Broad, smoothly arched tropical leaf along +Y, width along X, gently rounded mid-crease on +Z.
function leafGeo(width: number, length: number, fold = 0.16, arch = 0.2, lSegs = 10, wSegs = 6) {
  const eps = 0.06
  const creaseNorm = Math.sqrt(1 + eps) - Math.sqrt(eps)
  const wAt = (t: number) => {
    if (t >= 0.999) return 0.004
    const base = 0.05 + 0.95 * Math.sin(Math.PI * Math.pow(Math.max(t, 0.001), 0.72))
    return Math.max(0.004, width * base * (1 - 0.08 * t))
  }
  const archZ = (t: number) => arch * length * (0.28 * Math.sin(Math.PI * t) - 0.75 * t * t)
  const ridgeH = (t: number) => fold * width * (0.35 + 0.75 * Math.sin(Math.PI * Math.pow(t, 0.7)))

  return gridSurface(
    wSegs,
    lSegs,
    (u, t) => {
      const crease = (Math.sqrt(1 + eps) - Math.sqrt(u * u + eps)) / creaseNorm
      const pillow = 1 - u * u
      const cross = 0.55 * crease + 0.45 * pillow
      return [u * wAt(t), t * length, archZ(t) + ridgeH(t) * cross]
    },
    (p, _u, t) => [0.5 + p[0] / (width * 2), t],
  )
}

const hibiscusCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0.0, 0.08, 0.0),
  new THREE.Vector3(0.28, 0.44, 0.07),
  new THREE.Vector3(0.62, 0.62, 0.17),
  new THREE.Vector3(0.88, 0.48, 0.23),
  new THREE.Vector3(1.0, 0.15, 0.22),
])

// Smooth cupped hibiscus petal extending along +Y, curling forward toward +Z.
function hibiscusPetalGeo(width: number, length: number, lSegs = 10, wSegs = 6) {
  const samples = Array.from({ length: lSegs + 1 }, (_, i) => hibiscusCurve.getPoint(i / lSegs))
  return gridSurface(
    wSegs,
    lSegs,
    (u, tNorm) => {
      const pt = samples[Math.round(tNorm * lSegs)]
      const t = Math.max(0, Math.min(1, pt.x))
      const wf = Math.max(0.01, pt.y)
      const zf = pt.z
      const tipDip = 1 - 0.05 * Math.pow(t, 5)
      const yFactor = t * (1 - (1 - tipDip) * (1 - u * u))
      return [u * width * wf, yFactor * length, zf * length + 0.055 * width * (u * u)]
    },
    (p, _u, tNorm) => [0.5 + p[0] / (width * 2), tNorm],
  )
}

// Place a leaf extending along +Y so it points outward at azimuth/elevation with its folded face up.
function placeLeaf(geo: THREE.BufferGeometry, origin: THREE.Vector3, az: number, el: number, roll = 0) {
  const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize()
  const xAxis = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az))
  const zAxis = new THREE.Vector3().crossVectors(xAxis, dir).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, dir, zAxis))
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll))
  geo.applyMatrix4(new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1)))
  return geo
}

function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 5) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = a.clone().add(b).multiplyScalar(0.5)
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)))
  return geo
}

// Semak Bunga: lush hemispherical tropical shrub with coral hibiscus blooms and compact bromeliad cones.
export function createSemakBunga() {
  const root = new THREE.Group()
  root.name = 'Semak Bunga'

  const leafLight = finish('Daun Terang', 0x6cb843, 0.56, 0.02, true)
  const leafMid = finish('Daun', 0x549c3d, 0.59, 0.02, true)
  const leafDark = finish('Daun Tua', 0x3d7d36, 0.62, 0.02, true)
  const stemMat = finish('Tangkai', 0x4b3423, 0.68)
  const petalMat = finish('Bunga', 0xeb5a4e, 0.48, 0.02, true)
  const petalDeep = finish('Bunga Tua', 0xc94137, 0.5, 0.02, true)
  const stamenMat = finish('Putik', 0xf4ca44, 0.46)
  const bractMat = finish('Daun Bunga Merah', 0xd9423a, 0.5, 0.02, true)

  // --- Low woody root/stem base tucked underneath (y = 0..0.24) ---
  const stems = new THREE.Group()
  stems.name = 'Tangkai'
  root.add(stems)
  const stb = bucket()
  stb.add(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 12), stemMat, [0, 0.07, 0])
  const azimuthTau = Math.PI * 2
  for (let i = 0; i < 6; i++) {
    const az = (i / 6) * azimuthTau + 0.25
    stb.add(cylBetween(
      new THREE.Vector3(Math.cos(az) * 0.06, 0.05, Math.sin(az) * 0.06),
      new THREE.Vector3(Math.cos(az) * 0.24, 0.22, Math.sin(az) * 0.24),
      0.055, 0.03, 10,
    ), stemMat)
  }
  stb.build(stems)

  // --- Broad outward-fanning leaves in 3 concentric dome tiers (3 sector groups = 9 meshes) ---
  const sectorCount = 3
  const sectorGroups: THREE.Group[] = []
  const sectorBuckets = Array.from({ length: sectorCount }, () => bucket())
  for (let i = 0; i < sectorCount; i++) {
    const group = new THREE.Group()
    group.name = `Rumpun Daun ${i + 1}`
    root.add(group)
    sectorGroups.push(group)
  }
  const sectorOf = (az: number) => Math.floor(((az % azimuthTau) + azimuthTau) % azimuthTau / azimuthTau * sectorCount) % sectorCount
  const rng = seeded(29)

  // Tier 1: Lower outer skirt (16 leaves), fanning horizontally & arching down toward ground.
  for (let i = 0; i < 16; i++) {
    const az = (i / 16) * azimuthTau + rng() * 0.2
    const el = 0.12 + rng() * 0.18
    const len = 0.72 + rng() * 0.14
    const w = 0.2 + rng() * 0.04
    const geo = leafGeo(w, len, 0.15, 0.2, 10, 6)
    const origin = new THREE.Vector3(Math.cos(az) * 0.2, 0.19 + rng() * 0.08, Math.sin(az) * 0.2)
    placeLeaf(geo, origin, az, el, (rng() - 0.5) * 0.28)
    const mat = i % 3 === 0 ? leafMid : leafDark
    sectorBuckets[sectorOf(az)].add(geo, mat)
  }

  // Tier 2: Middle dome (15 leaves), arching smoothly over the lower skirt.
  for (let i = 0; i < 15; i++) {
    const az = (i / 15) * azimuthTau + 0.2 + rng() * 0.18
    const el = 0.36 + rng() * 0.26
    const len = 0.68 + rng() * 0.14
    const w = 0.19 + rng() * 0.04
    const geo = leafGeo(w, len, 0.16, 0.22, 10, 6)
    const origin = new THREE.Vector3(Math.cos(az) * 0.14, 0.28 + rng() * 0.08, Math.sin(az) * 0.14)
    placeLeaf(geo, origin, az, el, (rng() - 0.5) * 0.34)
    const mat = i % 4 === 0 ? leafDark : i % 2 === 0 ? leafLight : leafMid
    sectorBuckets[sectorOf(az)].add(geo, mat)
  }

  // Tier 3: Upper crown (11 leaves), completing the lush rounded hemisphere.
  for (let i = 0; i < 11; i++) {
    const az = (i / 11) * azimuthTau + 0.35 + rng() * 0.24
    const el = 0.68 + rng() * 0.34
    const len = 0.56 + rng() * 0.12
    const w = 0.17 + rng() * 0.03
    const geo = leafGeo(w, len, 0.16, 0.24, 10, 6)
    const origin = new THREE.Vector3(Math.cos(az) * 0.07, 0.4 + rng() * 0.08, Math.sin(az) * 0.07)
    placeLeaf(geo, origin, az, el, (rng() - 0.5) * 0.4)
    const mat = i % 3 === 0 ? leafMid : leafLight
    sectorBuckets[sectorOf(az)].add(geo, mat)
  }
  sectorGroups.forEach((group, i) => sectorBuckets[i].build(group))

  // --- 5 compact red torch-ginger / bromeliad cone spikes emerging from inside the mound (5 meshes) ---
  const spikes: { group: THREE.Group; rest: THREE.Euler; phase: number }[] = []
  const spikeDefs: { at: Point; height: number; lean: [number, number]; seed: number }[] = [
    { at: [-0.36, 0.56, 0.08], height: 0.54, lean: [0.22, 0.06], seed: 3 },
    { at: [0.38, 0.54, -0.06], height: 0.52, lean: [-0.22, -0.08], seed: 7 },
    { at: [-0.68, 0.42, 0.16], height: 0.48, lean: [0.36, 0.1], seed: 11 },
    { at: [0.7, 0.4, 0.14], height: 0.48, lean: [-0.36, 0.08], seed: 13 },
    { at: [-0.24, 0.34, 0.62], height: 0.45, lean: [0.14, 0.3], seed: 17 },
  ]
  spikeDefs.forEach((def, index) => {
    const group = new THREE.Group()
    group.name = `Bunga Bromeliad ${index + 1}`
    const rest = new THREE.Euler(def.lean[1], 0, def.lean[0])
    group.position.set(...def.at)
    group.rotation.copy(rest)
    root.add(group)
    spikes.push({ group, rest, phase: index * 1.31 })

    const b = bucket()
    const srng = seeded(def.seed)
    const tiers = 6
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / (tiers - 1)
      const y = def.height * (0.06 + 0.68 * t)
      const scale = 1 - t * 0.58
      const count = 5
      for (let i = 0; i < count; i++) {
        const az = (i / count) * azimuthTau + tier * 0.64 + srng() * 0.15
        const bractLen = def.height * 0.32 * scale
        const geo = leafGeo(0.082 * scale, bractLen, 0.28, 0.08, 6, 4)
        const rOff = 0.045 * scale
        placeLeaf(geo, new THREE.Vector3(Math.cos(az) * rOff, y, Math.sin(az) * rOff), az, 0.9 + 0.42 * t, (srng() - 0.5) * 0.22)
        b.add(geo, bractMat)
      }
    }
    b.add(new THREE.ConeGeometry(0.055, def.height * 0.24, 12, 3), bractMat, [0, def.height * 0.88, 0])
    b.build(group)
  })

  // --- 10 coral-red 5-petal hibiscus flowers grouped into 2 sway clusters (6 meshes) ---
  const flowerClusters: { group: THREE.Group; phase: number }[] = []
  const clusterDefs: {
    name: string
    pivot: Point
    phase: number
    flowers: { pos: Point; normal: Point; size: number }[]
  }[] = [
    {
      name: 'Rumpun Bunga Kiri',
      pivot: [-0.55, 0.45, 0.42],
      phase: 0.4,
      flowers: [
        { pos: [-0.28, 0.72, 0.4], normal: [-0.32, 0.45, 1.0], size: 0.28 },
        { pos: [-0.62, 0.44, 0.56], normal: [-0.6, 0.25, 0.85], size: 0.27 },
        { pos: [-0.88, 0.38, 0.36], normal: [-0.9, 0.2, 0.48], size: 0.26 },
        { pos: [-0.76, 0.26, 0.5], normal: [-0.72, 0.12, 0.72], size: 0.25 },
      ],
    },
    {
      name: 'Rumpun Bunga Kanan',
      pivot: [0.22, 0.58, 0.36],
      phase: 2.1,
      flowers: [
        { pos: [-0.06, 0.76, 0.4], normal: [-0.08, 0.55, 1.0], size: 0.29 },
        { pos: [0.02, 0.88, 0.04], normal: [0.02, 0.85, 0.65], size: 0.26 },
        { pos: [0.24, 0.74, 0.36], normal: [0.26, 0.5, 1.0], size: 0.28 },
        { pos: [0.56, 0.48, 0.58], normal: [0.55, 0.28, 0.85], size: 0.27 },
        { pos: [0.52, 0.28, 0.68], normal: [0.5, 0.14, 0.9], size: 0.27 },
        { pos: [0.12, 0.64, -0.62], normal: [0.16, 0.45, -0.9], size: 0.26 },
      ],
    },
  ]

  clusterDefs.forEach(cluster => {
    const group = new THREE.Group()
    group.name = cluster.name
    group.position.set(...cluster.pivot)
    root.add(group)
    flowerClusters.push({ group, phase: cluster.phase })

    const b = bucket()
    const pivotVec = new THREE.Vector3(...cluster.pivot)
    cluster.flowers.forEach((def, fIdx) => {
      const s = def.size * 0.52
      const localPos = new THREE.Vector3(...def.pos).sub(pivotVec)
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(...def.normal).normalize(),
      )
      const flowerMat = new THREE.Matrix4().compose(localPos, q, new THREE.Vector3(1, 1, 1))

      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * azimuthTau + 0.25 + fIdx * 0.2
        const geo = hibiscusPetalGeo(s * 0.62, s * 0.96)
        geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2))
        geo.applyMatrix4(new THREE.Matrix4().makeTranslation(Math.cos(a) * s * 0.05, Math.sin(a) * s * 0.05, 0))
        geo.applyMatrix4(flowerMat)
        b.add(geo, petalMat)
      }

      const throat = new THREE.SphereGeometry(s * 0.2, 12, 8)
      throat.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, s * 0.06))
      throat.applyMatrix4(flowerMat)
      b.add(throat, petalDeep)

      const styleCol = cylBetween(
        new THREE.Vector3(0, 0, s * 0.06),
        new THREE.Vector3(0, 0, s * 0.36),
        s * 0.028,
        s * 0.018,
        10,
      )
      styleCol.applyMatrix4(flowerMat)
      b.add(styleCol, stamenMat)

      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * azimuthTau
        const tip = new THREE.SphereGeometry(s * 0.045, 10, 8)
        tip.applyMatrix4(new THREE.Matrix4().makeTranslation(
          Math.cos(a) * s * 0.06,
          Math.sin(a) * s * 0.06,
          s * 0.35 + (i % 2) * s * 0.03,
        ))
        tip.applyMatrix4(flowerMat)
        b.add(tip, stamenMat)
      }
    })
    b.build(group)
  })

  function pose(mode: string, time: number) {
    const wind = mode === 'angin'
    const bloom = mode === 'mekar'
    const amp = wind ? 0.055 : bloom ? 0.02 : 0.014
    const speed = wind ? 2.6 : bloom ? 1.8 : 1.15

    sectorGroups.forEach((group, i) => {
      const phase = i * 2.09
      const az = (i / sectorCount) * azimuthTau
      const sway = Math.sin(time * speed + phase) * amp
      group.rotation.set(
        Math.sin(az) * sway * (wind ? 1.2 : 0.8),
        0,
        -Math.cos(az) * sway * (wind ? 1.2 : 0.8),
      )
      if (bloom) {
        const open = 0.015 + 0.02 * (0.5 + 0.5 * Math.sin(time * 2.4 + phase))
        group.rotation.x += Math.sin(az) * open
        group.rotation.z -= Math.cos(az) * open
      }
    })

    spikes.forEach(({ group, rest, phase }) => {
      group.rotation.copy(rest)
      const sway = Math.sin(time * speed + phase) * (wind ? 0.11 : bloom ? 0.045 : 0.025)
      group.rotation.z += sway
      group.rotation.x += Math.cos(time * speed * 0.8 + phase) * (wind ? 0.06 : 0.02)
      group.scale.setScalar(bloom ? 1 + 0.04 * Math.sin(time * 2.2 + phase) : 1)
    })

    flowerClusters.forEach(({ group, phase }) => {
      const sway = wind ? 0.05 : bloom ? 0.02 : 0.012
      group.rotation.set(
        Math.sin(time * speed + phase) * sway,
        Math.cos(time * speed * 0.9 + phase) * sway,
        0,
      )
      const s = bloom ? 1.08 + Math.sin(time * 2.6 + phase) * 0.07 : wind ? 1 + Math.sin(time * 3 + phase) * 0.02 : 1
      group.scale.setScalar(s)
    })
  }

  function style(options: SemakBungaStyle) {
    const leaf = new THREE.Color(options.leaf ?? '#6cb843')
    leafLight.color.copy(leaf)
    leafDark.color.set(options.leafDark ?? '#3d7d36')
    leafMid.color.copy(leaf).lerp(leafDark.color, 0.42)
    const flower = new THREE.Color(options.flower ?? '#eb5a4e')
    petalMat.color.copy(flower)
    petalDeep.color.copy(flower).multiplyScalar(0.84)
    bractMat.color.set(options.bract ?? '#d9423a')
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

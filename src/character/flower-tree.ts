import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface FlowerTreeStyle {
  leaf?: string
  leafDark?: string
  trunk?: string
  flower?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.62, metalness = 0.02, doubleSide = false) {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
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
    add(geo: THREE.BufferGeometry, mat: THREE.Material, matrix?: THREE.Matrix4) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone()
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr)
      }
      if (matrix) g.applyMatrix4(matrix)
      const list = groups.get(mat) ?? []
      list.push(g)
      groups.set(mat, list)
    },
    addTRS(geo: THREE.BufferGeometry, mat: THREE.Material, at: Point = [0, 0, 0], rot: Point = [0, 0, 0], scale: Point | number = 1) {
      const s: Point = typeof scale === 'number' ? [scale, scale, scale] : scale
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(...s),
      )
      this.add(geo, mat, m)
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

function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 14) {
  const dir = b.clone().sub(a)
  const len = dir.length()
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = a.clone().add(b).multiplyScalar(0.5)
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)))
  return geo
}

// Smooth tapered tube along a Catmull-Rom spline with rounded tip cap for sculpted vinyl roots.
function smoothTaperedCurve(
  points: THREE.Vector3[],
  radii: number[],
  radialSegs = 14,
  tubularSegs = 16,
  squashY = 0.68,
) {
  const curve = new THREE.CatmullRomCurve3(points)
  const up = new THREE.Vector3(0, 1, 0)
  const rings: THREE.Vector3[][] = []

  const sampleRadius = (t: number) => {
    const scaled = t * (radii.length - 1)
    const idx = Math.min(radii.length - 2, Math.floor(scaled))
    const local = scaled - idx
    return THREE.MathUtils.lerp(radii[idx], radii[idx + 1], local)
  }

  for (let j = 0; j <= tubularSegs; j++) {
    const t = j / tubularSegs
    const center = curve.getPoint(t)
    const tangent = curve.getTangent(t).normalize()
    const side = new THREE.Vector3().crossVectors(tangent, up)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    else side.normalize()
    const orthoUp = new THREE.Vector3().crossVectors(side, tangent).normalize()
    const r = sampleRadius(t)

    const ring: THREE.Vector3[] = []
    for (let i = 0; i < radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2
      const offset = new THREE.Vector3()
        .addScaledVector(side, Math.cos(a) * r)
        .addScaledVector(orthoUp, Math.sin(a) * r * squashY)
      ring.push(center.clone().add(offset))
    }
    rings.push(ring)
  }

  const pos: number[] = []
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }

  for (let j = 0; j < tubularSegs; j++) {
    const lo = rings[j]
    const hi = rings[j + 1]
    for (let i = 0; i < radialSegs; i++) {
      const next = (i + 1) % radialSegs
      pushTri(lo[i], lo[next], hi[next])
      pushTri(lo[i], hi[next], hi[i])
    }
  }

  // Rounded hemispherical tip cap.
  const endCenter = curve.getPoint(1)
  const endTan = curve.getTangent(1).normalize()
  const endR = radii[radii.length - 1]
  const tipPoint = endCenter.clone().addScaledVector(endTan, endR * 0.9)
  const lastRing = rings[rings.length - 1]
  for (let i = 0; i < radialSegs; i++) {
    const next = (i + 1) % radialSegs
    pushTri(lastRing[i], lastRing[next], tipPoint)
  }

  const raw = new THREE.BufferGeometry()
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const smooth = mergeVertices(raw, 1e-4)
  raw.dispose()
  smooth.computeVertexNormals()
  return smooth
}

// Smoothly sculpted fluted trunk with continuous cosine buttress lobes flaring to the base.
function flutedTrunkGeo(
  rings: { y: number; r: number; flute: number; twist: number; ox: number; oz: number }[],
  lobes = 8,
  segs = 24,
) {
  const ringVerts: THREE.Vector3[][] = rings.map(ring => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + ring.twist
      const rad = ring.r + ring.flute * (0.375 + 0.625 * Math.cos(lobes * a))
      pts.push(new THREE.Vector3(ring.ox + Math.cos(a) * rad, ring.y, ring.oz + Math.sin(a) * rad))
    }
    return pts
  })

  const sidePos: number[] = []
  const pushSide = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    sidePos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }

  for (let r = 0; r < ringVerts.length - 1; r++) {
    const lo = ringVerts[r]
    const hi = ringVerts[r + 1]
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs
      pushSide(lo[i], hi[i], hi[next])
      pushSide(lo[i], hi[next], lo[next])
    }
  }

  const rawSide = new THREE.BufferGeometry()
  rawSide.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3))
  const smoothSide = mergeVertices(rawSide, 1e-4)
  rawSide.dispose()
  smoothSide.computeVertexNormals()
  const sideNonIdx = smoothSide.toNonIndexed()
  smoothSide.dispose()

  // Separate flat bottom & top caps so ground/crown rims do not warp smooth side normals.
  const capPos: number[] = []
  const pushCap = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    capPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  const botCenter = new THREE.Vector3(rings[0].ox, rings[0].y, rings[0].oz)
  const topRing = rings[rings.length - 1]
  const topCenter = new THREE.Vector3(topRing.ox, topRing.y, topRing.oz)
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs
    pushCap(botCenter, ringVerts[0][i], ringVerts[0][next])
    pushCap(topCenter, ringVerts[ringVerts.length - 1][next], ringVerts[ringVerts.length - 1][i])
  }
  const caps = new THREE.BufferGeometry()
  caps.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3))
  caps.computeVertexNormals()

  const merged = mergeGeometries([sideNonIdx, caps], false)
  sideNonIdx.dispose()
  caps.dispose()
  return merged
}

// Smooth rounded-teardrop leaf blade along +Y, width along X, plump vinyl camber on +Z.
function smoothLeafGeo(fold = 0.16) {
  const uSegs = 4
  const vSegs = 5
  const grid: THREE.Vector3[][] = []

  for (let j = 0; j < vSegs; j++) {
    const v = j / vSegs
    // Rounded teardrop envelope: soft base, full lower-mid belly, curved tip approaching v = 1.
    const belly = (Math.pow(Math.max(v, 0.001), 0.38) * Math.sqrt(1 - v)) / 0.547
    const halfW = 0.5 * (0.14 * (1 - v) + 0.92 * belly)
    const row: THREE.Vector3[] = []
    for (let i = 0; i <= uSegs; i++) {
      const u = (i / uSegs) * 2 - 1
      const pillow = (1 - u * u) * fold * (0.35 + 0.65 * Math.sin(v * Math.PI * 0.9))
      const drape = 0.05 * Math.sin(v * Math.PI) - 0.11 * v * v
      row.push(new THREE.Vector3(u * halfW, v, pillow + drape))
    }
    grid.push(row)
  }
  const tip = new THREE.Vector3(0, 1, -0.09)

  const pos: number[] = []
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  for (let j = 0; j < vSegs - 1; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]
      pushTri(a, b, c)
      pushTri(a, c, d)
    }
  }
  const last = grid[vSegs - 1]
  for (let i = 0; i < uSegs; i++) {
    pushTri(last[i], last[i + 1], tip)
  }

  const raw = new THREE.BufferGeometry()
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const smooth = mergeVertices(raw, 1e-4)
  raw.dispose()
  smooth.computeVertexNormals()
  return smooth
}

// Broad, silky-smooth hibiscus petal extending along +Y with rounded outer margin and soft cup on +Z.
function hibiscusPetalGeo(r: number) {
  const uSegs = 8
  const vSegs = 8
  const grid: THREE.Vector3[][] = []

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs
    const halfW = r * (0.075 + 0.375 * Math.sin(Math.pow(v, 0.78) * Math.PI * 0.74))
    const cupZ = r * (0.19 * Math.sin(v * Math.PI * 0.65) - 0.03 * v * v)
    const row: THREE.Vector3[] = []
    for (let i = 0; i <= uSegs; i++) {
      const u = (i / uSegs) * 2 - 1
      // Soft rounded outer arc at petal rim, plus gentle central vein trough & upturned margins.
      const rimCurve = 1 - 0.14 * u * u * Math.pow(v, 1.4)
      const vein = r * (-0.028 * Math.exp(-u * u * 5) + 0.022 * u * u) * Math.sin(v * Math.PI)
      row.push(new THREE.Vector3(u * halfW, v * r * rimCurve, cupZ + vein))
    }
    grid.push(row)
  }

  const pos: number[] = []
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }
  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i]
      pushTri(a, b, c)
      pushTri(a, c, d)
    }
  }

  const raw = new THREE.BufferGeometry()
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const smooth = mergeVertices(raw, 1e-4)
  raw.dispose()
  smooth.computeVertexNormals()
  return smooth
}

// Pohon Bunga: silky vinyl sculpted trunk & roots, smooth lush leafy domes, and rounded coral hibiscus blooms.
export function createFlowerTree() {
  const root = new THREE.Group()
  root.name = 'Pohon Bunga'

  const leafLight = finish('Daun Terang', 0x7cc252, 0.58, 0.02, true)
  const leafMid = finish('Daun', 0x559e41, 0.62, 0.02, true)
  const leafDark = finish('Daun Tua', 0x3b6e2c, 0.66, 0.02, true)
  const trunkMat = finish('Batang', 0x8c5e3c, 0.62)
  const trunkDark = finish('Akar Tua', 0x6b4429, 0.66)
  const petalMat = finish('Kelopak', 0xe65c52, 0.48, 0.02, true)
  const petalDeep = finish('Kelopak Tua', 0xc7433c, 0.52, 0.02, true)
  const stamenMat = finish('Putik', 0xf4cd48, 0.46)

  // --- Static Trunk, Flared Surface Roots & Forked Branches ---
  const trunk = new THREE.Group()
  trunk.name = 'Batang dan Akar'
  root.add(trunk)
  const tb = bucket()

  tb.add(flutedTrunkGeo([
    { y: 0.0, r: 0.42, flute: 0.155, twist: 0.0, ox: 0.0, oz: 0.0 },
    { y: 0.09, r: 0.37, flute: 0.135, twist: 0.012, ox: 0.005, oz: 0.0 },
    { y: 0.22, r: 0.32, flute: 0.105, twist: 0.026, ox: 0.014, oz: 0.004 },
    { y: 0.42, r: 0.275, flute: 0.072, twist: 0.042, ox: 0.02, oz: 0.01 },
    { y: 0.7, r: 0.24, flute: 0.04, twist: 0.06, ox: 0.0, oz: 0.0 },
    { y: 1.0, r: 0.22, flute: 0.018, twist: 0.08, ox: -0.01, oz: 0.0 },
    { y: 1.28, r: 0.2, flute: 0.0, twist: 0.1, ox: 0.0, oz: 0.0 },
  ], 8, 24), trunkMat)

  // 8 smooth organic spreading surface roots radiating from the trunk flutes along the ground.
  const rootAngles = [0.18, 0.92, 1.72, 2.48, 3.28, 4.02, 4.82, 5.56]
  rootAngles.forEach((ang, i) => {
    const reach = 1.06 + (i % 3) * 0.1
    const bend = (i % 2 === 0 ? 1 : -1) * 0.16
    const p0 = new THREE.Vector3(Math.cos(ang) * 0.2, 0.34, Math.sin(ang) * 0.2)
    const p1 = new THREE.Vector3(Math.cos(ang + bend * 0.3) * 0.56, 0.13, Math.sin(ang + bend * 0.3) * 0.56)
    const p2 = new THREE.Vector3(Math.cos(ang + bend) * (reach * 0.8), 0.06, Math.sin(ang + bend) * (reach * 0.8))
    const p3 = new THREE.Vector3(Math.cos(ang + bend * 1.15) * reach, 0.02, Math.sin(ang + bend * 1.15) * reach)
    const rootMat = i % 2 === 0 ? trunkMat : trunkDark
    tb.add(smoothTaperedCurve([p0, p1, p2, p3], [0.15, 0.105, 0.06, 0.02], 14, 16, 0.68), rootMat)

    // Secondary root fork/toe on alternating roots for organic ground grip.
    if (i % 2 === 0 || i === 1) {
      const forkAng = ang - bend * 2.2
      const f1 = new THREE.Vector3(Math.cos(forkAng) * 0.82, 0.055, Math.sin(forkAng) * 0.82)
      const f2 = new THREE.Vector3(Math.cos(forkAng - 0.12) * (reach * 0.94), 0.018, Math.sin(forkAng - 0.12) * (reach * 0.94))
      tb.add(smoothTaperedCurve([p1, f1, f2], [0.08, 0.045, 0.016], 12, 12, 0.66), trunkDark)
    }
  })

  // Visible forked spreading branches reaching outward and upward to support each dome.
  const branchSegments: [Point, Point, number, number, boolean?][] = [
    // Left primary bough + forks
    [[0.0, 1.04, 0.0], [-0.46, 1.44, 0.06], 0.16, 0.115],
    [[-0.46, 1.44, 0.06], [-0.82, 2.12, -0.14], 0.11, 0.055],
    [[-0.46, 1.44, 0.06], [-0.94, 1.58, 0.12], 0.10, 0.07],
    [[-0.94, 1.58, 0.12], [-1.24, 1.80, 0.14], 0.07, 0.042, true],
    [[-0.36, 1.36, 0.10], [-0.54, 1.66, 0.46], 0.105, 0.07],
    [[-0.54, 1.66, 0.46], [-0.64, 1.88, 0.58], 0.07, 0.042, true],
    // Right primary bough + forks
    [[0.02, 1.08, 0.0], [0.48, 1.46, 0.06], 0.16, 0.115],
    [[0.48, 1.46, 0.06], [0.80, 2.10, -0.16], 0.11, 0.055],
    [[0.48, 1.46, 0.06], [0.94, 1.56, 0.10], 0.10, 0.07],
    [[0.94, 1.56, 0.10], [1.24, 1.78, 0.12], 0.07, 0.042, true],
    [[0.38, 1.38, 0.10], [0.58, 1.72, 0.44], 0.105, 0.07],
    [[0.58, 1.72, 0.44], [0.66, 1.98, 0.54], 0.07, 0.042, true],
    // Central crown & back bough + forks
    [[0.0, 1.18, -0.02], [0.0, 1.84, -0.04], 0.145, 0.095],
    [[0.0, 1.84, -0.04], [0.0, 2.42, 0.0], 0.095, 0.055],
    [[-0.04, 1.46, -0.10], [-0.48, 1.84, -0.60], 0.095, 0.048, true],
    [[0.04, 1.48, -0.10], [0.50, 1.82, -0.60], 0.095, 0.048, true],
  ]
  const branchJoints = new Map<string, { at: Point; r: number; dark: boolean }>()
  for (const [a, b, r0, r1, dark] of branchSegments) {
    tb.add(cylBetween(new THREE.Vector3(...a), new THREE.Vector3(...b), r0, r1, 14), dark ? trunkDark : trunkMat)
    const key = b.join(',')
    const prev = branchJoints.get(key)
    branchJoints.set(key, { at: b, r: Math.max(prev?.r ?? 0, r1), dark: Boolean(dark && (prev?.dark ?? true)) })
  }
  for (const joint of branchJoints.values()) {
    tb.addTRS(new THREE.SphereGeometry(joint.r, 12, 8), joint.dark ? trunkDark : trunkMat, joint.at)
  }
  tb.build(trunk)

  // --- Canopy Pivot (9 Smooth Lush Foliage Domes + Flush Hibiscus Blossoms) ---
  const canopy = new THREE.Group()
  canopy.name = 'Tajuk'
  canopy.position.set(0, 1.35, 0)
  root.add(canopy)

  const clusters: { group: THREE.Group; phase: number }[] = []
  const clumpDefs: { at: Point; r: number; sy: number; seed: number }[] = [
    { at: [0.0, 2.68, 0.0], r: 0.94, sy: 0.72, seed: 3 },       // 0: big central crown
    { at: [-0.86, 2.34, -0.18], r: 0.64, sy: 0.74, seed: 7 },   // 1: upper-left
    { at: [0.84, 2.32, -0.2], r: 0.65, sy: 0.74, seed: 11 },    // 2: upper-right
    { at: [-0.64, 1.98, 0.62], r: 0.64, sy: 0.74, seed: 17 },   // 3: front-left
    { at: [0.66, 2.12, 0.56], r: 0.66, sy: 0.74, seed: 23 },    // 4: front-right
    { at: [-1.28, 1.88, 0.14], r: 0.54, sy: 0.74, seed: 29 },   // 5: far-left
    { at: [1.28, 1.86, 0.12], r: 0.54, sy: 0.74, seed: 31 },    // 6: far-right
    { at: [-0.54, 1.92, -0.72], r: 0.60, sy: 0.74, seed: 37 },  // 7: back-left
    { at: [0.56, 1.90, -0.72], r: 0.60, sy: 0.74, seed: 41 },   // 8: back-right
  ]

  const unitLeaf = smoothLeafGeo(0.16)
  const domeGeo = new THREE.SphereGeometry(1, 24, 18)

  const placeShingledTile = (
    b: ReturnType<typeof bucket>,
    r: number,
    ry: number,
    lat: number,
    az: number,
    w: number,
    len: number,
    flare: number,
    mat: THREE.Material,
    embed = 0.02,
  ) => {
    const cosL = Math.cos(lat), sinL = Math.sin(lat)
    const cosA = Math.cos(az), sinA = Math.sin(az)
    const pos = new THREE.Vector3(r * cosL * cosA, ry * sinL, r * cosL * sinA)
    const normal = new THREE.Vector3(cosL * cosA / r, sinL / ry, cosL * sinA / r).normalize()
    const tangDown = new THREE.Vector3(sinL * cosA * r, -cosL * ry, sinL * sinA * r).normalize()
    const yAxis = tangDown.clone().multiplyScalar(Math.cos(flare)).addScaledVector(normal, Math.sin(flare)).normalize()
    const xAxis = new THREE.Vector3().crossVectors(normal, yAxis).normalize()
    const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize()
    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)
    basis.scale(new THREE.Vector3(w, len, w))
    basis.setPosition(pos.addScaledVector(normal, -embed))
    b.add(unitLeaf, mat, basis)
  }

  clumpDefs.forEach((def, index) => {
    const group = new THREE.Group()
    group.name = `Rumpun Daun ${index + 1}`
    group.position.set(def.at[0], def.at[1] - 1.35, def.at[2])
    canopy.add(group)
    clusters.push({ group, phase: index * 1.29 + 0.4 })

    const b = bucket()
    const rng = seeded(def.seed)
    const r = def.r
    const ry = r * def.sy

    // Plump smooth inner dome core + slightly lighter upper cap so no gaps appear.
    b.addTRS(domeGeo, leafDark, [0, -ry * 0.08, 0], [rng() * 0.18, rng() * 3, 0], [r * 0.9, ry * 0.86, r * 0.9])
    b.addTRS(domeGeo, leafMid, [0, ry * 0.1, 0], [0, rng() * 3, 0], [r * 0.84, ry * 0.78, r * 0.84])

    // Concentric rings of shingled curved rounded-teardrop leaf blades hugging the dome surface.
    const rings: { lat: number; count: number; w: number; len: number; flare: number; mat: THREE.Material; offset: number }[] = [
      { lat: 1.4, count: 5, w: r * 0.36, len: r * 0.42, flare: 0.14, mat: leafLight, offset: 0.2 },
      { lat: 1.12, count: 7, w: r * 0.44, len: r * 0.48, flare: 0.18, mat: leafLight, offset: 0.0 },
      { lat: 0.78, count: 11, w: r * 0.48, len: r * 0.52, flare: 0.22, mat: leafLight, offset: 0.3 },
      { lat: 0.42, count: 14, w: r * 0.48, len: r * 0.56, flare: 0.27, mat: leafMid, offset: 0.15 },
      { lat: 0.08, count: 16, w: r * 0.48, len: r * 0.54, flare: 0.33, mat: leafMid, offset: 0.4 },
      { lat: -0.2, count: 12, w: r * 0.44, len: r * 0.46, flare: 0.24, mat: leafDark, offset: 0.2 },
    ]
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const az = (i / ring.count) * Math.PI * 2 + ring.offset + (rng() - 0.5) * 0.16
        const lat = ring.lat + (rng() - 0.5) * 0.07
        const useMat = ring.lat > 0.35 && ring.lat < 0.9 && i % 3 === 0 ? leafMid : ring.mat
        placeShingledTile(b, r * 0.92, ry * 0.92, lat, az, ring.w, ring.len, ring.flare, useMat)
      }
    }
    b.build(group)
  })
  unitLeaf.dispose()
  domeGeo.dispose()

  // --- Coral-Red 5-Petal Hibiscus Blossoms (merged across canopy -> 3 meshes) ---
  const flowersGroup = new THREE.Group()
  flowersGroup.name = 'Bunga'
  canopy.add(flowersGroup)
  const fb = bucket()

  const flowerPlacements: { dome: number; dir: Point; size: number; roll: number }[] = [
    { dome: 0, dir: [-0.36, 0.54, 0.8], size: 0.16, roll: 0.2 },
    { dome: 0, dir: [0.38, 0.5, 0.82], size: 0.155, roll: 0.6 },
    { dome: 0, dir: [0.46, 0.85, -0.28], size: 0.145, roll: 0.1 },
    { dome: 1, dir: [-0.52, 0.64, 0.56], size: 0.15, roll: 0.4 },
    { dome: 2, dir: [0.5, 0.68, 0.54], size: 0.145, roll: 0.9 },
    { dome: 3, dir: [-0.28, 0.56, 0.78], size: 0.16, roll: 0.3 },
    { dome: 4, dir: [0.1, 0.62, 0.78], size: 0.155, roll: 0.7 },
    { dome: 4, dir: [0.56, 0.58, 0.6], size: 0.15, roll: 0.1 },
    { dome: 5, dir: [-0.72, 0.62, 0.3], size: 0.14, roll: 0.5 },
    { dome: 6, dir: [0.74, 0.6, 0.28], size: 0.14, roll: 0.8 },
    { dome: 7, dir: [-0.38, 0.56, -0.74], size: 0.145, roll: 0.2 },
    { dome: 8, dir: [0.4, 0.54, -0.74], size: 0.145, roll: 0.6 },
  ]

  const unitPetal = hibiscusPetalGeo(1)
  const unitSphere = new THREE.SphereGeometry(1, 14, 10)

  for (const fl of flowerPlacements) {
    const dome = clumpDefs[fl.dome]
    const ry = dome.r * dome.sy
    const dir = new THREE.Vector3(...fl.dir).normalize()
    const pos = new THREE.Vector3(
      dome.at[0] + dir.x * dome.r * 0.98,
      dome.at[1] - 1.35 + dir.y * ry * 0.98,
      dome.at[2] + dir.z * dome.r * 0.98,
    )
    const normal = new THREE.Vector3(dir.x / dome.r, dir.y / ry, dir.z / dome.r).normalize()
    pos.addScaledVector(normal, 0.02)

    const qFlower = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    qFlower.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), fl.roll))
    const flowerWorld = new THREE.Matrix4().compose(pos, qFlower, new THREE.Vector3(1, 1, 1))

    const s = fl.size
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      const petalLocal = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * s * 0.08, Math.sin(a) * s * 0.08, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a - Math.PI / 2)),
        new THREE.Vector3(s, s, s),
      )
      fb.add(unitPetal, petalMat, flowerWorld.clone().multiply(petalLocal))
    }

    // Smooth center throat & rounded yellow stamen cluster.
    const centerBoss = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0, s * 0.05),
      new THREE.Quaternion(),
      new THREE.Vector3(s * 0.17, s * 0.17, s * 0.1),
    )
    fb.add(unitSphere, petalDeep, flowerWorld.clone().multiply(centerBoss))
    fb.add(cylBetween(new THREE.Vector3(0, 0, s * 0.04), new THREE.Vector3(0, 0, s * 0.36), s * 0.055, s * 0.036, 12), stamenMat, flowerWorld)
    const tipMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0, s * 0.38),
      new THREE.Quaternion(),
      new THREE.Vector3(s * 0.085, s * 0.085, s * 0.085),
    )
    fb.add(unitSphere, stamenMat, flowerWorld.clone().multiply(tipMatrix))
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3
      const pollenM = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * s * 0.11, Math.sin(a) * s * 0.11, s * 0.12),
        new THREE.Quaternion(),
        new THREE.Vector3(s * 0.048, s * 0.048, s * 0.048),
      )
      fb.add(unitSphere, stamenMat, flowerWorld.clone().multiply(pollenM))
    }
  }
  unitPetal.dispose()
  unitSphere.dispose()
  fb.build(flowersGroup)

  function pose(mode: string, time: number) {
    const wind = mode === 'angin'
    const bloom = mode === 'mekar'
    const speed = wind ? 2.4 : bloom ? 1.6 : 1.1
    const sway = wind ? 0.055 : bloom ? 0.018 : 0.01

    trunk.rotation.z = Math.sin(time * speed * 0.5) * (wind ? 0.014 : 0.003)
    trunk.rotation.x = Math.cos(time * speed * 0.4) * (wind ? 0.008 : 0.002)

    canopy.rotation.z = Math.sin(time * speed * 0.5) * sway
    canopy.rotation.x = Math.cos(time * speed * 0.42) * sway * 0.65
    canopy.scale.setScalar(bloom ? 1 + 0.025 + Math.sin(time * 2.1) * 0.018 : 1)

    const micro = wind ? 0.024 : bloom ? 0.012 : 0.008
    clusters.forEach(({ group, phase }) => {
      group.rotation.x = Math.sin(time * speed + phase) * micro
      group.rotation.z = Math.cos(time * speed * 0.85 + phase * 1.3) * micro
    })
  }

  function style(options: FlowerTreeStyle) {
    const light = new THREE.Color(options.leaf ?? '#7cc252')
    const dark = new THREE.Color(options.leafDark ?? '#3b6e2c')
    leafLight.color.copy(light)
    leafMid.color.copy(light).lerp(dark, 0.45)
    leafDark.color.copy(dark)
    trunkMat.color.set(options.trunk ?? '#8c5e3c')
    trunkDark.color.copy(trunkMat.color).multiplyScalar(0.76)
    const flower = new THREE.Color(options.flower ?? '#e65c52')
    petalMat.color.copy(flower)
    petalDeep.color.copy(flower).multiplyScalar(0.82)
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

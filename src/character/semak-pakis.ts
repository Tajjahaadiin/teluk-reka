import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface SemakPakisStyle {
  leaf?: string
  leafDark?: string
  grass?: string
  soil?: string
  flower?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.6, metalness = 0.02, doubleSide = false) {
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

function keepPosNormal(geo: THREE.BufferGeometry) {
  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal') geo.deleteAttribute(attr)
  }
  return geo
}

function smoothSphere(radius: number, seed = 0, deform = 0.08) {
  const raw = new THREE.SphereGeometry(radius, 20, 14)
  raw.deleteAttribute('normal')
  keepPosNormal(raw)
  const geo = mergeVertices(raw, 1e-4)
  raw.dispose()
  if (deform > 0) {
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const n =
        1 +
        deform * Math.sin((x / radius) * 2.3 + seed * 1.1) * Math.cos((z / radius) * 2.1 - seed * 0.7) +
        deform * 0.5 * Math.sin((y / radius) * 2.7 + seed * 0.4)
      pos.setXYZ(i, x * n, y * n, z * n)
    }
  }
  geo.computeVertexNormals()
  return geo
}

function smoothBud(radius: number, height: number, radialSegs = 16) {
  const pts: THREE.Vector2[] = []
  const steps = 10
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const r = t === 0 || t === 1 ? 0 : radius * Math.sin(Math.PI * Math.pow(t, 0.78)) * (1 - 0.32 * t)
    pts.push(new THREE.Vector2(Math.max(0.0005, r), t * height))
  }
  const raw = new THREE.LatheGeometry(pts, radialSegs)
  raw.deleteAttribute('normal')
  keepPosNormal(raw)
  const geo = mergeVertices(raw, 1e-4)
  raw.dispose()
  geo.computeVertexNormals()
  return geo
}

function bucket() {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>()
  return {
    add(
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      at: Point = [0, 0, 0],
      rot: Point = [0, 0, 0],
      scale: Point | number = 1,
    ) {
      const g = keepPosNormal(geo.index ? geo.toNonIndexed() : geo.clone())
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
    build(parent: THREE.Object3D, namePrefix?: string) {
      let idx = 0
      for (const [mat, geos] of groups) {
        const merged = mergeGeometries(geos, false)
        if (!merged) continue
        const mesh = new THREE.Mesh(merged, mat)
        if (namePrefix) mesh.name = `${namePrefix}${groups.size > 1 ? ` ${++idx}` : ''}`
        mesh.castShadow = true
        mesh.receiveShadow = true
        parent.add(mesh)
        geos.forEach(g => g.dispose())
      }
      groups.clear()
    },
  }
}

function cylBetween(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 12) {
  const dir = b.clone().sub(a)
  const len = Math.max(0.001, dir.length())
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  const mid = a.clone().add(b).multiplyScalar(0.5)
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)))
  return keepPosNormal(geo)
}

// Slender smoothly-curved reed blade along +Y with gentle outward bow along +Z.
function reedGeo(width: number, length: number, fold = 0.16, curve = 0.18, segs = 18) {
  const pos: number[] = []
  const indices: number[] = []
  const w = (t: number) => {
    if (t >= 0.999) return 0.0004
    const base = 0.62 + 0.38 * Math.sin(Math.min(1, t / 0.25) * Math.PI * 0.5)
    const taper = Math.pow(1 - t, 0.72)
    return Math.max(0.0004, width * base * (0.28 + 0.72 * taper))
  }
  const bowZ = (t: number) => curve * t * t
  const ridgeZ = (t: number) =>
    bowZ(t) + fold * width * (0.35 + 0.7 * Math.sin(Math.PI * Math.pow(t, 0.65))) * (1 - Math.pow(t, 3))

  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const y = t * length
    const wt = w(t)
    const bz = bowZ(t)
    pos.push(-wt, y, bz)
    pos.push(0, y, ridgeZ(t))
    pos.push(wt, y, bz)
  }

  for (let i = 0; i < segs; i++) {
    const r0 = i * 3
    const r1 = (i + 1) * 3
    const l0 = r0, m0 = r0 + 1, rg0 = r0 + 2
    const l1 = r1, m1 = r1 + 1, rg1 = r1 + 2
    indices.push(l0, m0, m1, l0, m1, l1)
    indices.push(rg0, rg1, m1, rg0, m1, m0)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function placeBlade(geo: THREE.BufferGeometry, origin: THREE.Vector3, az: number, el: number, roll = 0) {
  const dir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize()
  const xAxis = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az))
  const zAxis = new THREE.Vector3().crossVectors(xAxis, dir).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, dir, zAxis))
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll))
  geo.applyMatrix4(new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1)))
  return geo
}

// Smooth arching fern frond along +X with curved petiole, gentle midrib camber, and notched pinnate silhouette.
function frondGeo(len: number, halfWidth: number, elStart: number, bend: number, pinnae = 8) {
  const samples = 64
  const xs = new Float32Array(samples + 1)
  const ys = new Float32Array(samples + 1)
  const nx = new Float32Array(samples + 1)
  const ny = new Float32Array(samples + 1)
  const ds = len / samples
  let cx = 0
  let cy = 0
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const theta = elStart - bend * Math.pow(t, 1.32)
    const ct = Math.cos(theta)
    const st = Math.sin(theta)
    xs[i] = cx
    ys[i] = cy
    nx[i] = -st
    ny[i] = ct
    if (i < samples) {
      cx += ds * ct
      cy += ds * st
    }
  }

  const sampleSpine = (t: number) => {
    const f = Math.min(samples - 0.0001, Math.max(0, t * samples))
    const i = Math.floor(f)
    const a = f - i
    const x = xs[i] + (xs[i + 1] - xs[i]) * a
    const y = ys[i] + (ys[i + 1] - ys[i]) * a
    const upx = nx[i] + (nx[i + 1] - nx[i]) * a
    const upy = ny[i] + (ny[i + 1] - ny[i]) * a
    return { x, y, upx, upy }
  }

  const bladeStart = 0.14
  const bladeEnd = 0.91
  const widthAt = (t: number) => {
    if (t <= bladeStart) return 0.015
    const u = Math.min(1, (t - bladeStart) / (1 - bladeStart))
    return halfWidth * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.72) * (1 - 0.18 * u)
  }

  const spinePt = (t: number, lift = 0.022): Point => {
    const s = sampleSpine(t)
    return [s.x + s.upx * lift, s.y + s.upy * lift, 0]
  }
  const edgePt = (t: number, side: number, scaleW: number, droop = -0.016): Point => {
    const s = sampleSpine(t)
    const w = widthAt(t) * scaleW
    return [s.x + s.upx * droop, s.y + s.upy * droop, side * w]
  }

  // Curved tubular petiole stem along the spine from crown (0) to bladeStart + 0.03.
  const petioleSegs = 6
  const petioleSides = 10
  const petPos: number[] = []
  const petIdx: number[] = []
  for (let i = 0; i <= petioleSegs; i++) {
    const f = i / petioleSegs
    const t = f * (bladeStart + 0.03)
    const s = sampleSpine(t)
    const rad = THREE.MathUtils.lerp(0.024, 0.015, f)
    for (let j = 0; j < petioleSides; j++) {
      const a = (j / petioleSides) * Math.PI * 2
      const ca = Math.cos(a) * rad
      const sa = Math.sin(a) * rad
      petPos.push(s.x + s.upx * ca, s.y + s.upy * ca, sa)
    }
  }
  for (let i = 0; i < petioleSegs; i++) {
    const r0 = i * petioleSides
    const r1 = (i + 1) * petioleSides
    for (let j = 0; j < petioleSides; j++) {
      const jn = (j + 1) % petioleSides
      petIdx.push(r0 + j, r0 + jn, r1 + jn, r0 + j, r1 + jn, r1 + j)
    }
  }
  const petioleGeo = new THREE.BufferGeometry()
  petioleGeo.setAttribute('position', new THREE.Float32BufferAttribute(petPos, 3))
  petioleGeo.setIndex(petIdx)
  petioleGeo.computeVertexNormals()
  const petioleNonIdx = petioleGeo.toNonIndexed()
  petioleGeo.dispose()

  // Sculpted pinnate blade with 3 lengthwise segments per pinna (21–27+ curve steps) and welded normals.
  const bladePos: number[] = []
  const emitTri = (a: Point, b: Point, c: Point) => {
    bladePos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  }

  const dt = (bladeEnd - bladeStart) / pinnae
  for (let k = 0; k < pinnae; k++) {
    const t0 = bladeStart + k * dt
    const ta = t0 + dt * 0.18
    const tb = t0 + dt * 0.56
    const tc = t0 + dt * 0.94
    const t1 = t0 + dt

    const m0 = spinePt(t0)
    const ma = spinePt(ta)
    const mb = spinePt(tb)
    const mc = spinePt(tc)
    const m1 = spinePt(t1)

    for (const side of [1, -1]) {
      const n0 = edgePt(t0, side, 0.54)
      const o0 = edgePt(ta, side, 1.02)
      const oMid = edgePt(tb, side, 0.99)
      const o1 = edgePt(tc, side, 0.95)
      const n1 = edgePt(t1, side, 0.54)

      if (side === 1) {
        emitTri(m0, n0, o0)
        emitTri(m0, o0, ma)
        emitTri(ma, o0, oMid)
        emitTri(ma, oMid, mb)
        emitTri(mb, oMid, o1)
        emitTri(mb, o1, mc)
        emitTri(mc, o1, n1)
        emitTri(mc, n1, m1)
      } else {
        emitTri(m0, o0, n0)
        emitTri(m0, ma, o0)
        emitTri(ma, oMid, o0)
        emitTri(ma, mb, oMid)
        emitTri(mb, o1, oMid)
        emitTri(mb, mc, o1)
        emitTri(mc, n1, o1)
        emitTri(mc, m1, n1)
      }
    }
  }

  // Pointed terminal tip segment.
  const mEnd = spinePt(bladeEnd)
  const mTipMid = spinePt(bladeEnd + (1 - bladeEnd) * 0.45, 0.014)
  const tip = spinePt(1.0, 0.004)
  for (const side of [1, -1]) {
    const nEnd = edgePt(bladeEnd, side, 0.54)
    const shoulder = edgePt(bladeEnd + (1 - bladeEnd) * 0.42, side, 0.72, -0.01)
    if (side === 1) {
      emitTri(mEnd, nEnd, shoulder)
      emitTri(mEnd, shoulder, mTipMid)
      emitTri(mTipMid, shoulder, tip)
    } else {
      emitTri(mEnd, shoulder, nEnd)
      emitTri(mEnd, mTipMid, shoulder)
      emitTri(mTipMid, tip, shoulder)
    }
  }

  const rawBlade = new THREE.BufferGeometry()
  rawBlade.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3))
  const bladeGeo = mergeVertices(rawBlade, 1e-5)
  rawBlade.dispose()
  bladeGeo.computeVertexNormals()
  const bladeNonIdx = bladeGeo.toNonIndexed()
  bladeGeo.dispose()

  const merged = mergeGeometries([petioleNonIdx, bladeNonIdx], false) ?? bladeNonIdx.clone()
  petioleNonIdx.dispose()
  bladeNonIdx.dispose()
  return merged
}

// Semak Pakis: coastal reed & fern cluster on a smooth vinyl sandy islet with pebbles and red flower tufts.
export function createSemakPakis() {
  const root = new THREE.Group()
  root.name = 'Semak Pakis'

  const leafLight = finish('Pakis Terang', 0x7ac34e, 0.54, 0.02, true)
  const leafMid = finish('Pakis', 0x6db843, 0.56, 0.02, true)
  const leafDark = finish('Pakis Tua', 0x4b9135, 0.58, 0.02, true)
  const grassMat = finish('Rumput Kuning', 0xa8a044, 0.58, 0.02, true)
  const grassDark = finish('Rumput Tua', 0x7d7b36, 0.62, 0.02, true)
  const soilTop = finish('Pasir', 0xe6cc9c, 0.72)
  const soilSide = finish('Tanah', 0xd2b480, 0.72)
  const pebbleMat = finish('Kerikil', 0xa6a094, 0.62)
  const rootMat = finish('Akar', 0x4b311d, 0.62)
  const flowerMat = finish('Bunga Merah', 0xd9483b, 0.46, 0.02, true)
  const flowerStem = finish('Tangkai Bunga', 0x4e8c37, 0.58, 0.02, true)

  // --- Solid flat-bottomed organic sandy islet mound with smoothly beveled dome top ---
  const soil = new THREE.Group()
  soil.name = 'Pulau Pasir'
  root.add(soil)

  const sandY = (x: number, z: number) => {
    const r2 = (x / 1.38) ** 2 + (z / 0.88) ** 2
    return Math.max(0.105, 0.185 - 0.058 * r2 + 0.008 * Math.sin(x * 2.9 + z * 2.1))
  }

  const N = 36
  const topFrac = [0.24, 0.50, 0.75, 0.93, 1.0]
  const topDrop = [0.0, 0.0, 0.0, 0.004, 0.022]
  const topRings: Point[][] = topFrac.map(() => [])
  const bevelMid: Point[] = []
  const outerBot: Point[] = []

  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2
    const lobe = 1 + 0.07 * Math.sin(a * 3 + 0.7) + 0.045 * Math.cos(a * 5 - 0.4) + 0.025 * Math.sin(a * 2 - 0.9)
    const ox = Math.cos(a) * lobe * 1.32
    const oz = Math.sin(a) * lobe * 0.84
    for (let r = 0; r < topFrac.length; r++) {
      const f = topFrac[r]
      const px = ox * f
      const pz = oz * f
      const py = sandY(px, pz) - topDrop[r] + (r === 1 ? 0.004 * Math.cos(a * 3) : 0)
      topRings[r].push([px, py, pz])
    }
    const rimTop = topRings[topRings.length - 1][i]
    bevelMid.push([ox * 1.028, rimTop[1] * 0.55, oz * 1.028])
    outerBot.push([ox * 1.045, 0, oz * 1.045])
  }

  const centerTop: Point = [0, sandY(0, 0), 0]
  const centerBot: Point = [0, 0, 0]

  // Indexed smooth dome top with welded normals.
  const topPos: number[] = [centerTop[0], centerTop[1], centerTop[2]]
  const topIdx: number[] = []
  for (let r = 0; r < topRings.length; r++) {
    for (let i = 0; i < N; i++) {
      const p = topRings[r][i]
      topPos.push(p[0], p[1], p[2])
    }
  }
  const topRingIdx = (r: number, i: number) => 1 + r * N + (i % N)
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    topIdx.push(0, topRingIdx(0, j), topRingIdx(0, i))
    for (let r = 0; r < topRings.length - 1; r++) {
      const a0 = topRingIdx(r, i), a1 = topRingIdx(r, j)
      const b0 = topRingIdx(r + 1, i), b1 = topRingIdx(r + 1, j)
      topIdx.push(a0, a1, b0, a1, b1, b0)
    }
  }

  const topGeo = new THREE.BufferGeometry()
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3))
  topGeo.setIndex(topIdx)
  topGeo.computeVertexNormals()
  const topMesh = new THREE.Mesh(topGeo, soilTop)
  topMesh.name = 'Permukaan Pasir'
  topMesh.castShadow = true
  topMesh.receiveShadow = true
  soil.add(topMesh)

  // Smooth beveled side skirt + crisp flat bottom cap.
  const sidePos: number[] = []
  const sideIdx: number[] = []
  const rimOuter = topRings[topRings.length - 1]
  const skirtRings = [rimOuter, bevelMid, outerBot]
  for (let r = 0; r < skirtRings.length; r++) {
    for (let i = 0; i < N; i++) {
      const p = skirtRings[r][i]
      sidePos.push(p[0], p[1], p[2])
    }
  }
  for (let r = 0; r < skirtRings.length - 1; r++) {
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      const a0 = r * N + i, a1 = r * N + j
      const b0 = (r + 1) * N + i, b1 = (r + 1) * N + j
      sideIdx.push(a0, a1, b1, a0, b1, b0)
    }
  }
  const botCenterIdx = sidePos.length / 3
  sidePos.push(centerBot[0], centerBot[1], centerBot[2])
  const botRingStart = sidePos.length / 3
  for (let i = 0; i < N; i++) {
    const p = outerBot[i]
    sidePos.push(p[0], p[1], p[2])
  }
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N
    sideIdx.push(botCenterIdx, botRingStart + i, botRingStart + j)
  }

  const sideGeo = new THREE.BufferGeometry()
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3))
  sideGeo.setIndex(sideIdx)
  sideGeo.computeVertexNormals()
  const sideMesh = new THREE.Mesh(sideGeo, soilSide)
  sideMesh.name = 'Tepi Pasir'
  sideMesh.castShadow = true
  sideMesh.receiveShadow = true
  soil.add(sideMesh)

  // --- Smooth pebbles & woody fern root crown ---
  const ground = new THREE.Group()
  ground.name = 'Kerikil dan Akar'
  root.add(ground)
  const gb = bucket()

  const pebbles: [number, number, number, number][] = [
    [-0.72, 0.34, 0.088, 3],
    [-0.22, 0.44, 0.058, 5],
    [0.08, 0.52, 0.082, 7],
    [0.24, 0.56, 0.048, 11],
    [0.78, 0.32, 0.072, 13],
    [0.64, -0.44, 0.07, 17],
  ]
  for (const [x, z, r, seed] of pebbles) {
    const y = sandY(x, z) + r * 0.18
    gb.add(
      smoothSphere(r, seed, 0.08),
      pebbleMat,
      [x, y, z],
      [seed * 0.25, seed * 0.7, 0.1],
      [1.25, 0.52, 1.05],
    )
  }

  const crownX = 0.35
  const crownZ = 0.05
  const crownY = sandY(crownX, crownZ) + 0.02
  const crownCenter = new THREE.Vector3(crownX, crownY + 0.035, crownZ)
  gb.add(smoothSphere(0.11, 21, 0.07), rootMat, [crownX, crownY + 0.025, crownZ], [0.2, 0.5, 0], [1.2, 0.8, 1.1])

  const rootEnds: [number, number][] = [
    [0.06, 0.32],
    [0.34, 0.40],
    [0.66, 0.30],
    [0.78, -0.08],
    [0.42, -0.34],
    [0.08, -0.14],
  ]
  for (const [ex, ez] of rootEnds) {
    const end = new THREE.Vector3(ex, sandY(ex, ez) - 0.018, ez)
    const mid = crownCenter.clone().lerp(end, 0.48)
    mid.y = Math.max(mid.y, sandY(mid.x, mid.z) + 0.045)
    gb.add(cylBetween(crownCenter, mid, 0.042, 0.03, 12), rootMat)
    gb.add(smoothSphere(0.03, 0, 0), rootMat, [mid.x, mid.y, mid.z])
    gb.add(cylBetween(mid, end, 0.03, 0.012, 12), rootMat)
  }
  gb.build(ground, 'Dasar')

  // --- Tall upright golden-olive coastal reeds on the left ---
  const grassGroups: THREE.Group[] = []
  const reedClusters: {
    name: string
    origin: [number, number]
    blades: { dx: number; dz: number; az: number; el: number; len: number; w: number; curve: number; dark?: boolean }[]
  }[] = [
    {
      name: 'Rumput Tinggi',
      origin: [-0.48, -0.08],
      blades: [
        { dx: -0.04, dz: -0.16, az: 2.35, el: 1.46, len: 2.08, w: 0.088, curve: 0.22 },
        { dx: 0.08, dz: -0.12, az: 1.35, el: 1.43, len: 1.98, w: 0.086, curve: 0.24, dark: true },
        { dx: -0.14, dz: -0.06, az: 2.65, el: 1.39, len: 1.88, w: 0.082, curve: 0.25 },
        { dx: 0.02, dz: 0.04, az: 1.95, el: 1.42, len: 1.78, w: 0.08, curve: 0.2, dark: true },
        { dx: -0.22, dz: -0.18, az: 2.95, el: 1.34, len: 1.66, w: 0.078, curve: 0.26 },
        { dx: 0.16, dz: -0.20, az: -1.10, el: 1.37, len: 1.68, w: 0.076, curve: 0.22, dark: true },
        { dx: -0.10, dz: 0.12, az: 2.15, el: 1.33, len: 1.54, w: 0.074, curve: 0.24 },
        { dx: 0.12, dz: 0.10, az: 1.05, el: 1.35, len: 1.50, w: 0.074, curve: 0.22, dark: true },
        { dx: -0.28, dz: 0.04, az: 2.80, el: 1.28, len: 1.42, w: 0.072, curve: 0.26 },
        { dx: -0.02, dz: -0.26, az: -2.10, el: 1.36, len: 1.56, w: 0.074, curve: 0.22, dark: true },
        { dx: 0.22, dz: -0.04, az: 0.45, el: 1.34, len: 1.46, w: 0.072, curve: 0.2 },
      ],
    },
    {
      name: 'Rumput Depan',
      origin: [-0.74, 0.18],
      blades: [
        { dx: -0.14, dz: -0.06, az: 2.75, el: 1.24, len: 1.12, w: 0.068, curve: 0.22 },
        { dx: -0.04, dz: 0.08, az: 2.25, el: 1.21, len: 0.94, w: 0.064, curve: 0.2, dark: true },
        { dx: 0.12, dz: 0.06, az: 1.65, el: 1.25, len: 0.88, w: 0.062, curve: 0.18 },
        { dx: 0.24, dz: 0.12, az: 1.45, el: 1.23, len: 0.78, w: 0.058, curve: 0.16, dark: true },
        { dx: -0.20, dz: 0.12, az: 2.55, el: 1.18, len: 0.72, w: 0.058, curve: 0.2 },
        { dx: 0.06, dz: -0.10, az: 2.05, el: 1.28, len: 1.04, w: 0.066, curve: 0.18, dark: true },
      ],
    },
  ]

  reedClusters.forEach((cluster, ci) => {
    const group = new THREE.Group()
    group.name = cluster.name
    group.position.set(cluster.origin[0], sandY(cluster.origin[0], cluster.origin[1]) - 0.015, cluster.origin[1])
    root.add(group)
    grassGroups.push(group)
    const b = bucket()
    cluster.blades.forEach((blade, bi) => {
      const geo = reedGeo(blade.w, blade.len, 0.16, blade.curve, 18)
      const localOrigin = new THREE.Vector3(blade.dx, 0, blade.dz)
      placeBlade(geo, localOrigin, blade.az, blade.el, ((ci * 7 + bi) % 3 - 1) * 0.18)
      b.add(geo, blade.dark ? grassDark : grassMat)
    })
    b.build(group, cluster.name)
  })

  // --- Proud arching rosette of 10 broad notched fern fronds ---
  const frondRoot = new THREE.Group()
  frondRoot.name = 'Pakis'
  frondRoot.position.set(crownX, crownY + 0.03, crownZ)
  root.add(frondRoot)

  const fronds: { group: THREE.Group; rest: THREE.Euler; phase: number }[] = []
  const frondDefs: {
    az: number
    len: number
    halfW: number
    elStart: number
    bend: number
    pinnae: number
    mat: THREE.Material
  }[] = [
    // Upper fountain tier (rising +52° to +61° first, arching gracefully outward)
    { az: 2.52, len: 1.24, halfW: 0.175, elStart: 1.06, bend: 1.18, pinnae: 8, mat: leafLight },
    { az: -0.62, len: 1.28, halfW: 0.18, elStart: 1.04, bend: 1.20, pinnae: 9, mat: leafDark },
    { az: 1.92, len: 1.14, halfW: 0.17, elStart: 0.94, bend: 1.14, pinnae: 8, mat: leafMid },
    { az: 0.14, len: 1.20, halfW: 0.175, elStart: 0.90, bend: 1.12, pinnae: 8, mat: leafLight },
    // Lower/outer rosette tier (rising +38° to +45°, tips stopping cleanly above sand)
    { az: 1.46, len: 1.02, halfW: 0.165, elStart: 0.72, bend: 1.00, pinnae: 7, mat: leafMid },
    { az: 0.86, len: 0.96, halfW: 0.16, elStart: 0.70, bend: 0.95, pinnae: 7, mat: leafLight },
    { az: 0.42, len: 1.10, halfW: 0.17, elStart: 0.74, bend: 1.02, pinnae: 8, mat: leafMid },
    { az: -0.22, len: 1.08, halfW: 0.165, elStart: 0.68, bend: 0.94, pinnae: 8, mat: leafDark },
    { az: -1.35, len: 1.04, halfW: 0.16, elStart: 0.78, bend: 1.04, pinnae: 7, mat: leafDark },
    { az: 2.94, len: 1.04, halfW: 0.16, elStart: 0.76, bend: 1.00, pinnae: 7, mat: leafMid },
  ]

  frondDefs.forEach((def, index) => {
    const group = new THREE.Group()
    group.name = `Daun Pakis ${index + 1}`
    const rest = new THREE.Euler(0, -def.az, 0)
    group.rotation.copy(rest)
    frondRoot.add(group)
    fronds.push({ group, rest, phase: index * 0.95 })

    const geo = frondGeo(def.len, def.halfW, def.elStart, def.bend, def.pinnae)
    const mesh = new THREE.Mesh(geo, def.mat)
    mesh.name = `Helai Pakis ${index + 1}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  })

  // --- 3 tiny coastal red flower tufts resting on the sand ---
  const flowerGroups: { group: THREE.Group; phase: number }[] = []
  const flowerDefs: {
    x: number
    z: number
    blades: number
    stems: { h: number; lean: [number, number] }[]
    seed: number
  }[] = [
    { x: -0.14, z: 0.44, blades: 5, stems: [{ h: 0.24, lean: [0.02, 0.03] }, { h: 0.17, lean: [-0.04, 0.04] }], seed: 43 },
    { x: 0.45, z: 0.46, blades: 5, stems: [{ h: 0.21, lean: [-0.02, 0.03] }, { h: 0.15, lean: [0.04, -0.02] }], seed: 47 },
    { x: 0.80, z: -0.02, blades: 4, stems: [{ h: 0.17, lean: [0.02, 0.02] }], seed: 53 },
  ]

  flowerDefs.forEach((def, fi) => {
    const group = new THREE.Group()
    group.name = `Bunga Kecil ${fi + 1}`
    group.position.set(def.x, sandY(def.x, def.z) - 0.008, def.z)
    root.add(group)
    flowerGroups.push({ group, phase: fi * 1.4 })

    const b = bucket()
    const rng = seeded(def.seed)
    for (let k = 0; k < def.blades; k++) {
      const a = (k / def.blades) * Math.PI * 2 + rng() * 0.4
      const blade = reedGeo(0.026, 0.13 + rng() * 0.07, 0.18, 0.03, 16)
      placeBlade(blade, new THREE.Vector3(Math.cos(a) * 0.015, 0, Math.sin(a) * 0.015), a, 0.95 + rng() * 0.32, 0)
      b.add(blade, flowerStem)
    }
    def.stems.forEach((stem, si) => {
      const top = new THREE.Vector3(stem.lean[0], stem.h, stem.lean[1])
      b.add(cylBetween(new THREE.Vector3(0, 0, 0), top, 0.011, 0.007, 10), flowerStem)
      // Smooth sculpted red coastal flower bud cluster
      const r = 0.032 - si * 0.005
      b.add(smoothBud(r, r * 2.2, 16), flowerMat, [top.x, top.y - r * 0.15, top.z], [0.12 * (si ? -1 : 1), rng() * 3, 0.1])
      b.add(smoothSphere(r * 0.68, si + 3, 0), flowerMat, [top.x, top.y + r * 0.2, top.z], [0, rng() * 2, 0], [0.9, 1.12, 0.9])
    })
    b.build(group, `Rumpun Bunga ${fi + 1}`)
  })

  function pose(mode: string, time: number) {
    const wind = mode === 'angin'
    const bloom = mode === 'mekar'
    const amp = wind ? 0.11 : bloom ? 0.03 : 0.032
    const speed = wind ? 2.5 : bloom ? 1.8 : 1.15

    fronds.forEach(({ group, rest, phase }, i) => {
      group.rotation.copy(rest)
      const sway = Math.sin(time * speed + phase) * amp
      group.rotation.y = rest.y + sway * 1.1
      group.rotation.z = Math.sin(time * speed * 0.85 + phase * 1.3) * amp * 0.65 + (bloom ? 0.04 + Math.sin(time * 2.2 + i) * 0.025 : 0)
      group.rotation.x = Math.cos(time * speed * 0.7 + phase) * amp * 0.35
    })

    grassGroups.forEach((group, i) => {
      const phase = i * 1.7
      const sway = Math.sin(time * speed + phase) * (wind ? 0.13 : bloom ? 0.035 : 0.04)
      group.rotation.set(Math.sin(i * 1.3) * sway * 0.45, 0, -Math.cos(i * 1.3) * sway * 1.1)
      group.rotation.x += Math.cos(time * speed * 0.8 + phase) * amp * 0.3
    })

    flowerGroups.forEach(({ group, phase }) => {
      group.rotation.set(0, 0, 0)
      group.rotation.z = Math.sin(time * speed * 1.1 + phase) * (wind ? 0.14 : 0.04)
      group.rotation.x = Math.cos(time * speed * 0.9 + phase) * (wind ? 0.08 : 0.025)
      group.scale.setScalar(bloom ? 1.15 + Math.sin(time * 2.8 + phase) * 0.18 : 1)
    })
  }

  function style(options: SemakPakisStyle) {
    const leaf = new THREE.Color(options.leaf ?? '#6db843')
    leafMid.color.copy(leaf)
    leafLight.color.copy(leaf).lerp(new THREE.Color(0xffffff), 0.14)
    leafDark.color.set(options.leafDark ?? '#4b9135')

    const grass = new THREE.Color(options.grass ?? '#a8a044')
    grassMat.color.copy(grass)
    grassDark.color.copy(grass).multiplyScalar(0.76)

    const soil = new THREE.Color(options.soil ?? '#e6cc9c')
    soilTop.color.copy(soil)
    soilSide.color.copy(soil).multiplyScalar(0.91)

    flowerMat.color.set(options.flower ?? '#d9483b')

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

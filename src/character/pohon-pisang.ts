import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface PohonPisangStyle {
  leaf?: string
  leafDark?: string
  trunk?: string
  banana?: string
  bud?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.56, metalness = 0.02, doubleSide = false) {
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
    add(geo: THREE.BufferGeometry, mat: THREE.Material, at: Point = [0, 0, 0], rot: Point = [0, 0, 0], scale: Point | number = 1) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone()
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

// Smooth continuous tapered tube along a 3D point list with welded seam normals and optional rounded caps.
function taperedTubeGeo(
  points: THREE.Vector3[],
  tubularSegs: number,
  radialSegs: number,
  radiusAt: (t: number) => number,
  capStart = false,
  capEnd = false,
) {
  const curve = new THREE.CatmullRomCurve3(points)
  const frames = curve.computeFrenetFrames(tubularSegs, false)
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const stride = radialSegs + 1

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs
    const p = curve.getPointAt(t)
    const r = Math.max(0.0005, radiusAt(t))
    const N = frames.normals[i]
    const B = frames.binormals[i]
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs
      const ang = u * Math.PI * 2
      const c = Math.cos(ang)
      const s = Math.sin(ang)
      pos.push(
        p.x + r * (N.x * c + B.x * s),
        p.y + r * (N.y * c + B.y * s),
        p.z + r * (N.z * c + B.z * s),
      )
      uv.push(u, t)
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j
      const b = (i + 1) * stride + j
      const c = (i + 1) * stride + j + 1
      const d = i * stride + j + 1
      idx.push(a, d, c, a, c, b)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()

  // Weld seam normals (j = 0 and j = radialSegs) so there is no shading crease.
  const norm = g.getAttribute('normal') as THREE.BufferAttribute
  const n0 = new THREE.Vector3()
  const n1 = new THREE.Vector3()
  for (let i = 0; i <= tubularSegs; i++) {
    const a = i * stride
    const b = i * stride + radialSegs
    n0.fromBufferAttribute(norm, a)
    n1.fromBufferAttribute(norm, b)
    n0.add(n1).normalize()
    norm.setXYZ(a, n0.x, n0.y, n0.z)
    norm.setXYZ(b, n0.x, n0.y, n0.z)
  }

  if (!capStart && !capEnd) return g

  // Add smooth hemispherical dome caps as separate non-interfering parts merged cleanly.
  const parts: THREE.BufferGeometry[] = [g.toNonIndexed()]
  const addDomeCap = (atStart: boolean) => {
    const t = atStart ? 0 : 1
    const p = curve.getPointAt(t)
    const r = Math.max(0.001, radiusAt(t))
    const tang = frames.tangents[atStart ? 0 : tubularSegs].clone()
    if (atStart) tang.negate()
    const dome = new THREE.SphereGeometry(r, radialSegs, 6, 0, Math.PI * 2, 0, Math.PI * 0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tang)
    dome.applyMatrix4(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 0.75, 1)))
    parts.push(dome.toNonIndexed())
    dome.dispose()
  }
  if (capStart) addDomeCap(true)
  if (capEnd) addDomeCap(false)

  const merged = mergeGeometries(parts, false)!
  parts.forEach(p => p.dispose())
  g.dispose()
  return merged
}

// Pointed folded blade along +Y (used for grass blades and banana blossom bracts).
function leafGeo(width: number, length: number, fold = 0.14, segs = 7, arch = 0) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const w = (t: number) => Math.max(0.001, width * Math.sin(Math.PI * Math.pow(Math.min(0.999, Math.max(t, 0.0005)), 0.68)) * (1 - 0.1 * t))
  const r = (t: number) => fold * width * (0.4 + 0.8 * Math.sin(Math.PI * Math.pow(t, 0.7)))

  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const wt = w(t)
    const rt = r(t)
    const y = t * length
    const zArch = -arch * length * t * t
    const row: Point[] = [[-wt, y, zArch], [0, y, rt + zArch], [wt, y, zArch]]
    for (const v of row) {
      pos.push(v[0], v[1], v[2])
      uv.push(0.5 + v[0] / (width * 2), t)
    }
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 3
    const b = (i + 1) * 3
    idx.push(a, a + 1, b + 1, a, b + 1, b)
    idx.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Smoothly sculpted 3D sheath collar wrapping partway around the trunk with a crisp diagonal rim.
function sheathCollarGeo(
  rBottom: number,
  rTop: number,
  y0: number,
  yLow: number,
  yPeak: number,
  azPeak: number,
  arcSpan: number,
  thickness = 0.024,
  sides = 22,
) {
  const vSegs = 3
  const cols = sides + 1
  const outerPts: Point[][] = []
  const innerPts: Point[][] = []

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs
    const rowOut: Point[] = []
    const rowIn: Point[] = []
    for (let i = 0; i <= sides; i++) {
      const u = i / sides
      const ang = azPeak - arcSpan * 0.5 + u * arcSpan
      const dist = Math.abs(u - 0.5) * 2
      const yTop = yPeak - (yPeak - yLow) * Math.pow(dist, 1.15)
      const yBot = y0 + (yLow - y0) * 0.14 * Math.pow(dist, 1.4)
      const y = THREE.MathUtils.lerp(yBot, yTop, v)
      const taper = 1 - Math.min(1, (yTop - y0) / Math.max(0.05, yPeak - y0)) * 0.15
      const rT = rTop * taper + rBottom * (1 - taper)
      const rBase = THREE.MathUtils.lerp(rBottom, rT, v)
      const belly = thickness * 0.1 * Math.sin(Math.PI * v)
      const th = thickness * (1 - 0.55 * Math.pow(dist, 1.8))
      const cx = Math.cos(ang), cz = Math.sin(ang)
      rowOut.push([cx * (rBase + th + belly), y, cz * (rBase + th + belly)])
      rowIn.push([cx * (rBase - 0.011), y, cz * (rBase - 0.011)])
    }
    outerPts.push(rowOut)
    innerPts.push(rowIn)
  }

  const buildShell = (grid: Point[][], flip: boolean) => {
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    for (let j = 0; j <= vSegs; j++) {
      for (let i = 0; i <= sides; i++) {
        const p = grid[j][i]
        pos.push(p[0], p[1], p[2])
        uv.push(i / sides, j / vSegs)
      }
    }
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < sides; i++) {
        const v00 = j * cols + i
        const v10 = j * cols + i + 1
        const v11 = (j + 1) * cols + i + 1
        const v01 = (j + 1) * cols + i
        if (flip) idx.push(v00, v11, v01, v00, v10, v11)
        else idx.push(v00, v01, v11, v00, v11, v10)
      }
    }
    const sg = new THREE.BufferGeometry()
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    sg.setIndex(idx)
    sg.computeVertexNormals()
    const nonIdx = sg.toNonIndexed()
    sg.dispose()
    return nonIdx
  }

  // Rim strips (top, bottom, and vertical end caps) kept crisp without distorting shell normals.
  const rimPos: number[] = []
  const rimUv: number[] = []
  const pushRimQuad = (a: Point, b: Point, c: Point, d: Point) => {
    for (const p of [a, b, c, a, c, d]) {
      rimPos.push(p[0], p[1], p[2])
      rimUv.push(0.5, p[1])
    }
  }
  for (let i = 0; i < sides; i++) {
    // Top rim (outward/upward)
    pushRimQuad(outerPts[vSegs][i], innerPts[vSegs][i], innerPts[vSegs][i + 1], outerPts[vSegs][i + 1])
    // Bottom rim (downward)
    pushRimQuad(innerPts[0][i], outerPts[0][i], outerPts[0][i + 1], innerPts[0][i + 1])
  }
  for (let j = 0; j < vSegs; j++) {
    // Left vertical cap (i = 0)
    pushRimQuad(innerPts[j][0], innerPts[j + 1][0], outerPts[j + 1][0], outerPts[j][0])
    // Right vertical cap (i = sides)
    pushRimQuad(outerPts[j][sides], outerPts[j + 1][sides], innerPts[j + 1][sides], innerPts[j][sides])
  }
  const rimGeo = new THREE.BufferGeometry()
  rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3))
  rimGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rimUv, 2))
  rimGeo.computeVertexNormals()

  const outerGeo = buildShell(outerPts, false)
  const innerGeo = buildShell(innerPts, true)
  const merged = mergeGeometries([outerGeo, innerGeo, rimGeo], false)!
  outerGeo.dispose()
  innerGeo.dispose()
  rimGeo.dispose()
  return merged
}

interface NotchSpec {
  t: number
  side: 'L' | 'R'
  depth: number
}

// Broad sculptural banana frond extending along +X, width along Z, pitched upward and gently arching.
function bananaLeaf(
  len: number,
  width: number,
  pitchDeg: number,
  archDeg: number,
  notches: NotchSpec[],
  seed: number,
) {
  seeded(seed)
  const pitch0 = THREE.MathUtils.degToRad(pitchDeg)
  const arch = THREE.MathUtils.degToRad(archDeg)

  // Sample spine arc via angle integration so leaves fan outward/upward and curve smoothly.
  const steps = 64
  const spine: { x: number; y: number; pitch: number }[] = [{ x: 0, y: 0, pitch: pitch0 }]
  const ds = len / steps
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const bladeT = Math.max(0, (t - 0.16) / 0.84)
    const p = pitch0 - arch * Math.pow(bladeT, 1.35)
    const prev = spine[i - 1]
    spine.push({
      x: prev.x + Math.cos(p) * ds,
      y: prev.y + Math.sin(p) * ds,
      pitch: p,
    })
  }
  const sampleSpine = (t: number) => {
    const f = Math.min(steps - 0.0001, Math.max(0, t * steps))
    const i = Math.floor(f), a = f - i
    const s0 = spine[i], s1 = spine[i + 1]
    return {
      x: s0.x + (s1.x - s0.x) * a,
      y: s0.y + (s1.y - s0.y) * a,
      pitch: s0.pitch + (s1.pitch - s0.pitch) * a,
    }
  }

  // Build ordered t-stations (18 base segments) plus crisp V-notch triplets.
  const baseCount = 18
  const notchMapL = new Map<number, number>()
  const notchMapR = new Map<number, number>()
  const notchTs: number[] = []
  const tSet = new Set<number>()
  for (const n of notches) {
    const dt = 0.02
    const tPrev = Number((n.t - dt).toFixed(4))
    const tMid = Number(n.t.toFixed(4))
    const tNext = Number((n.t + dt).toFixed(4))
    tSet.add(tPrev)
    tSet.add(tMid)
    tSet.add(tNext)
    notchTs.push(tPrev, tMid, tNext)
    if (n.side === 'L') notchMapL.set(tMid, n.depth)
    else notchMapR.set(tMid, n.depth)
  }
  for (let i = 0; i <= baseCount; i++) {
    const t = Number((0.15 + (i / baseCount) * 0.85).toFixed(4))
    // Skip base stations too close to a notch station to avoid sliver triangles.
    if (notchTs.some(nt => Math.abs(nt - t) < 0.012)) continue
    tSet.add(t)
  }
  const tList = Array.from(tSet).sort((a, b) => a - b)

  const widthAt = (t: number) => {
    const u = Math.min(1, Math.max(0, (t - 0.15) / 0.85))
    const body = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.56)), 0.48)
    const tipTaper = 1 - 0.25 * Math.pow(u, 3)
    return 0.018 + width * body * tipTaper
  }

  // 5 columns across the blade so both cross-section and lengthwise arch share smooth normals.
  const sCols = [1, 0.48, 0, -0.48, -1]
  const cols = sCols.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []

  for (let i = 0; i < tList.length; i++) {
    const t = tList[i]
    const sp = sampleSpine(t)
    const w = widthAt(t)
    const pinL = notchMapL.has(t) ? 1 - notchMapL.get(t)! : 1
    const pinR = notchMapR.has(t) ? 1 - notchMapR.get(t)! : 1
    const fold = width * (0.08 + 0.1 * Math.sin(Math.PI * ((t - 0.15) / 0.85)))
    const nx = -Math.sin(sp.pitch)
    const ny = Math.cos(sp.pitch)

    for (let j = 0; j < cols; j++) {
      const s = sCols[j]
      const pin = s > 0 ? pinL : s < 0 ? pinR : 1
      const z = w * pin * s
      const archOff = fold * (0.35 - 1.35 * Math.pow(Math.abs(s), 1.35))
      pos.push(sp.x + nx * archOff, sp.y + ny * archOff, z)
      uv.push((z + width) / (width * 2), t)
    }
  }

  for (let i = 0; i < tList.length - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const v00 = i * cols + j
      const v10 = (i + 1) * cols + j
      const v11 = (i + 1) * cols + j + 1
      const v01 = i * cols + j + 1
      idx.push(v00, v10, v11, v00, v11, v01)
    }
  }

  const blade = new THREE.BufferGeometry()
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  blade.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  blade.setIndex(idx)
  blade.computeVertexNormals()

  // Smooth continuous tapered cylindrical midrib + petiole spine (12 radial segments).
  const ribPts: THREE.Vector3[] = []
  const ribSamples = 14
  for (let i = 0; i <= ribSamples; i++) {
    const s = sampleSpine((i / ribSamples) * 0.95)
    ribPts.push(new THREE.Vector3(s.x, s.y, 0))
  }
  const midrib = taperedTubeGeo(ribPts, 18, 12, t => 0.036 * (1 - t * 0.75), false, true)

  return { blade, midrib }
}

// Smooth curved banana finger (14 radial, 10 tubular) + rounded dark tip.
function addBananaFinger(
  bb: ReturnType<typeof bucket>,
  origin: THREE.Vector3,
  az: number,
  length: number,
  thickness: number,
  outSpread: number,
  mat: THREE.Material,
  tipMat: THREE.Material,
) {
  const cx = Math.cos(az), cz = Math.sin(az)
  const p0 = origin.clone()
  const p1 = origin.clone().add(new THREE.Vector3(cx * outSpread * 0.62, -length * 0.42, cz * outSpread * 0.62))
  const p2 = origin.clone().add(new THREE.Vector3(cx * outSpread * 1.0, -length * 0.78, cz * outSpread * 1.0))
  const p3 = origin.clone().add(new THREE.Vector3(cx * outSpread * 0.78, -length * 1.0, cz * outSpread * 0.78))
  const bananaGeo = taperedTubeGeo(
    [p0, p1, p2, p3],
    10,
    14,
    t => {
      if (t < 0.14) return thickness * THREE.MathUtils.lerp(0.68, 1.0, t / 0.14)
      if (t < 0.72) return thickness * (1.0 - 0.08 * ((t - 0.14) / 0.58))
      return thickness * THREE.MathUtils.lerp(0.92, 0.38, (t - 0.72) / 0.28)
    },
    true,
    true,
  )
  bb.add(bananaGeo, mat)
  bananaGeo.dispose()
  const tipGeo = new THREE.SphereGeometry(thickness * 0.4, 10, 8)
  bb.add(tipGeo, tipMat, [p3.x, p3.y, p3.z])
  tipGeo.dispose()
}

// Pohon Pisang: olive-green banded pseudostem, proud outward-fanning torn leaves, golden banana bunch + burgundy bud.
export function createPohonPisang() {
  const root = new THREE.Group()
  root.name = 'Pohon Pisang'

  const leafLight = finish('Daun Terang', 0x7ec243, 0.52, 0.02, true)
  const leafMid = finish('Daun', 0x67ad3d, 0.55, 0.02, true)
  const leafDark = finish('Daun Tua', 0x4e9637, 0.58, 0.02, true)
  const ribMat = finish('Tulang Daun', 0x99d158, 0.50, 0.02, false)
  const trunkGreen = finish('Batang', 0x8ba34c, 0.58)
  const trunkBrown = finish('Pelepah', 0x9e734c, 0.62)
  const trunkDark = finish('Pelepah Tua', 0x7a5738, 0.64)
  const bananaMat = finish('Pisang', 0xf5cd3d, 0.44)
  const bananaDark = finish('Pisang Tua', 0xdfb128, 0.44)
  const tipDark = finish('Ujung Pisang', 0x5c4228, 0.60)
  const budMat = finish('Jantung Pisang', 0x9e3252, 0.52)
  const budLight = finish('Kelopak Jantung', 0xb84668, 0.52, 0.02, true)

  // --- Olive-green trunk wrapped in overlapping diagonal brown-tan sheaths ---
  const trunk = new THREE.Group()
  trunk.name = 'Batang'
  root.add(trunk)
  const tb = bucket()

  const trunkPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.015, 0.54, 0.005),
    new THREE.Vector3(-0.01, 1.1, -0.01),
    new THREE.Vector3(0.01, 1.64, 0),
    new THREE.Vector3(0.01, 1.72, 0),
  ]
  const trunkGeo = taperedTubeGeo(
    trunkPts,
    22,
    24,
    t => {
      if (t < 0.32) return THREE.MathUtils.lerp(0.31, 0.25, t / 0.32)
      if (t < 0.64) return THREE.MathUtils.lerp(0.25, 0.2, (t - 0.32) / 0.32)
      if (t < 0.94) return THREE.MathUtils.lerp(0.2, 0.168, (t - 0.64) / 0.3)
      return THREE.MathUtils.lerp(0.168, 0.125, (t - 0.94) / 0.06)
    },
    true,
    true,
  )
  tb.add(trunkGeo, trunkGreen)
  trunkGeo.dispose()

  // Overlapping diagonal dried leaf sheaths hugging the olive-green pseudostem
  const sheaths: {
    r0: number; r1: number; y0: number; yLow: number; yPeak: number; az: number; span: number; mat: THREE.Material
  }[] = [
    { r0: 0.33, r1: 0.295, y0: 0.0, yLow: 0.22, yPeak: 0.44, az: 1.35, span: Math.PI * 1.45, mat: trunkDark },
    { r0: 0.325, r1: 0.285, y0: 0.0, yLow: 0.25, yPeak: 0.5, az: -1.6, span: Math.PI * 1.4, mat: trunkBrown },
    { r0: 0.285, r1: 0.245, y0: 0.28, yLow: 0.52, yPeak: 0.78, az: 0.45, span: Math.PI * 1.35, mat: trunkBrown },
    { r0: 0.265, r1: 0.23, y0: 0.48, yLow: 0.72, yPeak: 1.0, az: 2.35, span: Math.PI * 1.3, mat: trunkDark },
    { r0: 0.24, r1: 0.205, y0: 0.74, yLow: 0.96, yPeak: 1.24, az: -0.65, span: Math.PI * 1.28, mat: trunkBrown },
    { r0: 0.215, r1: 0.185, y0: 0.98, yLow: 1.18, yPeak: 1.45, az: 1.2, span: Math.PI * 1.22, mat: trunkBrown },
    { r0: 0.195, r1: 0.175, y0: 1.18, yLow: 1.34, yPeak: 1.54, az: -2.25, span: Math.PI * 1.15, mat: trunkDark },
  ]
  for (const s of sheaths) {
    const sg = sheathCollarGeo(s.r0, s.r1, s.y0, s.yLow, s.yPeak, s.az, s.span, 0.025, 22)
    tb.add(sg, s.mat)
    sg.dispose()
  }
  tb.build(trunk)

  // --- Eight proud outward-fanning broad banana fronds ---
  const leaves: { group: THREE.Group; rest: THREE.Euler; phase: number; flex: number }[] = []
  const leafDefs: {
    theta: number; len: number; width: number; pitchDeg: number; archDeg: number; roll: number
    notches: NotchSpec[]; seed: number; mat: THREE.Material; at: Point
  }[] = [
    // Upper crown V-fan (upright-outward)
    {
      theta: 2.38, len: 1.52, width: 0.35, pitchDeg: 54, archDeg: 24, roll: -0.14, seed: 3, mat: leafLight,
      at: [-0.03, 1.65, 0.02],
      notches: [{ t: 0.42, side: 'L', depth: 0.56 }, { t: 0.62, side: 'R', depth: 0.52 }, { t: 0.78, side: 'L', depth: 0.48 }],
    },
    {
      theta: -0.45, len: 1.5, width: 0.35, pitchDeg: 50, archDeg: 26, roll: 0.14, seed: 7, mat: leafLight,
      at: [0.04, 1.65, -0.02],
      notches: [{ t: 0.38, side: 'R', depth: 0.55 }, { t: 0.58, side: 'L', depth: 0.5 }, { t: 0.76, side: 'R', depth: 0.5 }],
    },
    // Mid-tier broad horizontal-arching fronds
    {
      theta: 3.04, len: 1.58, width: 0.38, pitchDeg: 27, archDeg: 34, roll: -0.18, seed: 11, mat: leafLight,
      at: [-0.05, 1.62, 0.0],
      notches: [{ t: 0.4, side: 'L', depth: 0.58 }, { t: 0.68, side: 'R', depth: 0.54 }],
    },
    {
      theta: 0.02, len: 1.56, width: 0.38, pitchDeg: 25, archDeg: 34, roll: 0.18, seed: 17, mat: leafLight,
      at: [0.05, 1.62, 0.0],
      notches: [{ t: 0.44, side: 'R', depth: 0.58 }, { t: 0.7, side: 'L', depth: 0.52 }],
    },
    {
      theta: 1.46, len: 1.42, width: 0.34, pitchDeg: 32, archDeg: 32, roll: -0.12, seed: 23, mat: leafMid,
      at: [0.01, 1.63, 0.05],
      notches: [{ t: 0.46, side: 'L', depth: 0.54 }, { t: 0.72, side: 'R', depth: 0.5 }],
    },
    {
      theta: -1.7, len: 1.46, width: 0.35, pitchDeg: 32, archDeg: 32, roll: 0.12, seed: 29, mat: leafDark,
      at: [0.0, 1.63, -0.05],
      notches: [{ t: 0.42, side: 'R', depth: 0.56 }, { t: 0.66, side: 'L', depth: 0.5 }],
    },
    // Lower outer framing fronds (gentle outward arch, never drooping vertically)
    {
      theta: 2.06, len: 1.4, width: 0.34, pitchDeg: 10, archDeg: 34, roll: -0.2, seed: 31, mat: leafDark,
      at: [-0.03, 1.58, 0.04],
      notches: [{ t: 0.45, side: 'L', depth: 0.56 }, { t: 0.72, side: 'R', depth: 0.52 }],
    },
    {
      theta: -0.92, len: 1.4, width: 0.34, pitchDeg: 12, archDeg: 32, roll: 0.2, seed: 37, mat: leafDark,
      at: [0.03, 1.58, -0.04],
      notches: [{ t: 0.4, side: 'R', depth: 0.54 }, { t: 0.68, side: 'L', depth: 0.52 }],
    },
  ]

  leafDefs.forEach((def, index) => {
    const group = new THREE.Group()
    group.name = `Daun ${index + 1}`
    group.position.set(...def.at)
    const rest = new THREE.Euler(def.roll, -def.theta, 0)
    group.rotation.copy(rest)
    root.add(group)
    leaves.push({ group, rest, phase: index * 1.15, flex: 0.6 + (90 - def.pitchDeg) / 120 })
    const b = bucket()
    const { blade, midrib } = bananaLeaf(def.len, def.width, def.pitchDeg, def.archDeg, def.notches, def.seed)
    b.add(blade, def.mat)
    b.add(midrib, ribMat)
    blade.dispose()
    midrib.dispose()
    b.build(group)
  })

  // --- Plump hanging golden banana bunch & burgundy banana blossom ---
  const bunch = new THREE.Group()
  bunch.name = 'Tandan Pisang'
  bunch.position.set(0.08, 1.58, 0.03)
  root.add(bunch)
  const bb = bucket()

  // Smoothly curved green fruiting stalk emerging toward right-front (theta ~ 0.26)
  const stalkPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 0.04, 0.05),
    new THREE.Vector3(0.35, -0.05, 0.09),
    new THREE.Vector3(0.44, -0.22, 0.11),
  ]
  const bunchTop = stalkPts[stalkPts.length - 1]
  const rachisEnd = new THREE.Vector3(bunchTop.x + 0.01, bunchTop.y - 0.44, bunchTop.z)
  const stalkGeo = taperedTubeGeo(
    [...stalkPts, rachisEnd],
    22,
    14,
    t => THREE.MathUtils.lerp(0.046, 0.026, t),
    false,
    true,
  )
  bb.add(stalkGeo, trunkGreen)
  stalkGeo.dispose()

  // 3 dense tiered hands of curved golden bananas
  const hands = [
    { yOff: -0.02, count: 8, ringR: 0.05, spread: 0.095, len: 0.21, thick: 0.034, azShift: 0.0 },
    { yOff: -0.15, count: 8, ringR: 0.046, spread: 0.09, len: 0.2, thick: 0.033, azShift: 0.39 },
    { yOff: -0.28, count: 6, ringR: 0.04, spread: 0.08, len: 0.17, thick: 0.03, azShift: 0.2 },
  ]
  for (const hand of hands) {
    for (let i = 0; i < hand.count; i++) {
      const az = (i / hand.count) * Math.PI * 2 + hand.azShift
      const origin = new THREE.Vector3(
        bunchTop.x + Math.cos(az) * hand.ringR,
        bunchTop.y + hand.yOff,
        bunchTop.z + Math.sin(az) * hand.ringR,
      )
      const mat = i % 3 === 1 ? bananaDark : bananaMat
      addBananaFinger(bb, origin, az, hand.len, hand.thick, hand.spread, mat, tipDark)
    }
  }

  // Smooth teardrop burgundy banana blossom (jantung pisang) with 3 curved bracts
  const budTop = new THREE.Vector3(rachisEnd.x, rachisEnd.y - 0.02, rachisEnd.z)
  const budProfile = [
    new THREE.Vector2(0.001, -0.26),
    new THREE.Vector2(0.028, -0.215),
    new THREE.Vector2(0.058, -0.16),
    new THREE.Vector2(0.084, -0.1),
    new THREE.Vector2(0.094, -0.045),
    new THREE.Vector2(0.084, 0.004),
    new THREE.Vector2(0.058, 0.036),
    new THREE.Vector2(0.024, 0.052),
    new THREE.Vector2(0.001, 0.056),
  ]
  const budGeo = new THREE.LatheGeometry(budProfile, 18)
  bb.add(budGeo, budMat, [budTop.x, budTop.y, budTop.z])
  budGeo.dispose()
  for (let i = 0; i < 3; i++) {
    const az = i * ((Math.PI * 2) / 3) + 0.45
    const bract = leafGeo(0.075, 0.19, 0.22, 8, 0.16)
    bract.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI - 0.32))
    bract.applyMatrix4(new THREE.Matrix4().makeRotationY(-az + Math.PI * 0.5))
    bract.applyMatrix4(new THREE.Matrix4().makeTranslation(
      budTop.x + Math.cos(az) * 0.055,
      budTop.y + 0.01,
      budTop.z + Math.sin(az) * 0.055,
    ))
    bb.add(bract, budLight)
    bract.dispose()
  }
  bb.build(bunch)

  // --- Cute baby banana sucker shoot (~35% height) right next to right base ---
  const sucker = new THREE.Group()
  sucker.name = 'Tunas Muda'
  sucker.position.set(0.46, 0, 0.08)
  root.add(sucker)
  const sb = bucket()
  const suckerStem = taperedTubeGeo(
    [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.21, 0), new THREE.Vector3(0.04, 0.39, 0.01)],
    12,
    20,
    t => THREE.MathUtils.lerp(0.095, 0.055, t),
    true,
    true,
  )
  sb.add(suckerStem, trunkGreen)
  suckerStem.dispose()
  const s1 = sheathCollarGeo(0.105, 0.082, 0.0, 0.12, 0.24, 0.6, Math.PI * 1.4, 0.014, 20)
  const s2 = sheathCollarGeo(0.085, 0.068, 0.14, 0.24, 0.33, -1.8, Math.PI * 1.3, 0.012, 20)
  sb.add(s1, trunkBrown)
  sb.add(s2, trunkDark)
  s1.dispose()
  s2.dispose()

  const suckerLeaves: { theta: number; pitch: number; arch: number; len: number; w: number; mat: THREE.Material }[] = [
    { theta: 2.35, pitch: 44, arch: 24, len: 0.44, w: 0.11, mat: leafLight },
    { theta: -0.35, pitch: 36, arch: 26, len: 0.46, w: 0.11, mat: leafLight },
    { theta: -1.9, pitch: 52, arch: 20, len: 0.38, w: 0.095, mat: leafMid },
  ]
  for (const [i, def] of suckerLeaves.entries()) {
    const { blade, midrib } = bananaLeaf(def.len, def.w, def.pitch, def.arch, [], 41 + i)
    const m = new THREE.Matrix4().makeRotationY(-def.theta).setPosition(0.04, 0.38, 0.01)
    blade.applyMatrix4(m)
    midrib.applyMatrix4(m)
    sb.add(blade, def.mat)
    sb.add(midrib, ribMat)
    blade.dispose()
    midrib.dispose()
  }
  sb.build(sucker)

  // --- Tiny grass blades around the trunk base ---
  const grass = new THREE.Group()
  grass.name = 'Rumput'
  root.add(grass)
  const gb = bucket()
  const tufts: Point[] = [[-0.36, 0, 0.12], [-0.18, 0, 0.32], [0.2, 0, 0.34], [0.58, 0, 0.16]]
  tufts.forEach((at, ti) => {
    const rng = seeded(51 + ti * 7)
    for (let i = 0; i < 3; i++) {
      const geo = leafGeo(0.032, 0.16 + rng() * 0.1, 0.18, 6, 0.14)
      geo.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(at[0] + (rng() - 0.5) * 0.08, at[1], at[2] + (rng() - 0.5) * 0.08),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.45, rng() * Math.PI * 2, (rng() - 0.5) * 0.45)),
        new THREE.Vector3(1, 1, 1),
      ))
      gb.add(geo, i % 2 ? leafMid : leafLight)
      geo.dispose()
    }
  })
  gb.build(grass)

  const restBunch = bunch.rotation.clone()
  const grassPhase = 0.7

  function pose(mode: string, time: number) {
    const wind = mode === 'angin'
    const swing = mode === 'goyang'
    const amp = wind ? 0.12 : swing ? 0.06 : 0.035
    const speed = wind ? 2.3 : swing ? 2.8 : 1.1
    leaves.forEach(({ group, rest, phase, flex }) => {
      group.rotation.copy(rest)
      const bend = Math.sin(time * speed + phase) * amp * (0.7 + flex * 0.45)
      group.rotation.y = rest.y + bend * 0.75
      group.rotation.z = Math.sin(time * speed * 0.9 + phase * 1.4) * amp * 0.5
      group.rotation.x = rest.x + Math.cos(time * speed * 0.7 + phase) * amp * 0.35
    })
    trunk.rotation.z = Math.sin(time * speed * 0.5) * (wind ? 0.028 : 0.006)
    trunk.rotation.x = Math.cos(time * speed * 0.42) * (wind ? 0.016 : 0.004)
    bunch.rotation.copy(restBunch)
    const bunchAmp = swing ? 0.22 : wind ? 0.09 : 0.02
    bunch.rotation.z = restBunch.z + Math.sin(time * (swing ? 3.2 : speed * 0.9)) * bunchAmp
    bunch.rotation.x = restBunch.x + Math.cos(time * (swing ? 2.7 : speed * 0.8)) * bunchAmp * 0.6
    grass.rotation.set(0, 0, Math.sin(time * (wind ? 3.4 : 1.6) + grassPhase) * (wind ? 0.14 : 0.035))
    sucker.rotation.z = Math.sin(time * speed * 0.8 + 2.1) * (wind ? 0.065 : 0.018)
  }

  function style(options: PohonPisangStyle) {
    const leaf = new THREE.Color(options.leaf ?? '#7ec243')
    leafLight.color.copy(leaf)
    leafMid.color.copy(leaf).multiplyScalar(0.84)
    leafDark.color.set(options.leafDark ?? '#4e9637')
    ribMat.color.copy(leaf).lerp(new THREE.Color(0xffffff), 0.22)
    trunkGreen.color.set(options.trunk ?? '#8ba34c')
    trunkBrown.color.copy(trunkGreen.color).lerp(new THREE.Color('#a16d4c'), 0.88)
    trunkDark.color.copy(trunkBrown.color).multiplyScalar(0.78)
    bananaMat.color.set(options.banana ?? '#f5cd3d')
    bananaDark.color.copy(bananaMat.color).multiplyScalar(0.86)
    budMat.color.set(options.bud ?? '#9e3252')
    budLight.color.copy(budMat.color).lerp(new THREE.Color(0xffffff), 0.16)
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

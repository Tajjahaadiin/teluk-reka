import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface DroidStyle {
  body?: string
  trim?: string
  accent?: string
  glow?: string
  wire?: boolean
}

const R = 0.78
const BODY_Y = 1.25
const VISOR_Y = 0.02

function finish(name: string, color: number, roughness = 0.56, metalness = 0.03) {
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

// Map [-hw, hw] x [-hh, hh] onto a rounded rectangle in 2D parameter space.
function roundRectMap(uNorm: number, vNorm: number, hw: number, hh: number, cr: number): [number, number] {
  const px = uNorm * hw
  const py = vNorm * hh
  const r = Math.min(cr, hw * 0.95, hh * 0.95)
  const ix = hw - r
  const iy = hh - r
  const ax = Math.abs(px)
  const ay = Math.abs(py)
  if (ax > ix && ay > iy && r > 1e-5) {
    const dx = ax - ix
    const dy = ay - iy
    const m = Math.max(dx, dy)
    const h = Math.hypot(dx, dy)
    if (h > 1e-6) {
      const s = m / h
      return [Math.sign(px) * (ix + dx * s), Math.sign(py) * (iy + dy * s)]
    }
  }
  return [px, py]
}

// Build a smooth beveled spherical panel from a (u, v) -> unit-normal mapping.
function buildSpherePatch(
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  crU: number,
  crV: number,
  uSegs: number,
  vSegs: number,
  height: number,
  bevelPad: number,
  toDir: (u: number, v: number) => THREE.Vector3,
) {
  const uMid = (uMin + uMax) * 0.5
  const vMid = (vMin + vMax) * 0.5
  const hw = (uMax - uMin) * 0.5
  const hh = (vMax - vMin) * 0.5
  const cr = Math.min(crU, crV, hw * 0.95, hh * 0.95)

  const positions: number[] = []
  const indices: number[] = []

  function pushPoint(uNorm: number, vNorm: number, padScale: number, radial: number) {
    const [rx, ry] = roundRectMap(uNorm, vNorm, hw + bevelPad * padScale, hh + bevelPad * padScale, cr + bevelPad * padScale)
    const d = toDir(uMid + rx, vMid + ry)
    positions.push(d.x * radial, d.y * radial, d.z * radial)
  }

  // Top curved plateau grid.
  const cols = uSegs + 1
  for (let j = 0; j <= vSegs; j++) {
    const vNorm = (j / vSegs) * 2 - 1
    for (let i = 0; i <= uSegs; i++) {
      const uNorm = (i / uSegs) * 2 - 1
      pushPoint(uNorm, vNorm, 0, R + height)
    }
  }

  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c, a, c, d)
    }
  }

  // Counter-clockwise perimeter indices around the plateau for the 2-step beveled skirt.
  const perimUV: [number, number][] = []
  for (let i = 0; i < uSegs; i++) perimUV.push([(i / uSegs) * 2 - 1, -1])
  for (let j = 0; j < vSegs; j++) perimUV.push([1, (j / vSegs) * 2 - 1])
  for (let i = uSegs; i > 0; i--) perimUV.push([(i / uSegs) * 2 - 1, 1])
  for (let j = vSegs; j > 0; j--) perimUV.push([-1, (j / vSegs) * 2 - 1])

  const ringCount = perimUV.length
  const ringProfiles: [number, number][] = [
    [0, R + height],
    [0.55, R + height * 0.45],
    [1.0, R - 0.008],
  ]
  const baseStart = positions.length / 3
  for (const [padScale, radial] of ringProfiles) {
    for (const [uNorm, vNorm] of perimUV) {
      pushPoint(uNorm, vNorm, padScale, radial)
    }
  }

  for (let r = 0; r < ringProfiles.length - 1; r++) {
    const r0 = baseStart + r * ringCount
    const r1 = baseStart + (r + 1) * ringCount
    for (let k = 0; k < ringCount; k++) {
      const next = (k + 1) % ringCount
      const a = r0 + k
      const b = r0 + next
      const c = r1 + next
      const d = r1 + k
      indices.push(a, d, c, a, c, b)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Rectangular spherical patch centered on (axis, t1, t2) with t1 x t2 = axis.
function createSphereRectPatch(
  axis: THREE.Vector3,
  t1: THREE.Vector3,
  t2: THREE.Vector3,
  uHalf: number,
  vHalf: number,
  corner: number,
  height = 0.011,
  uSegs = 20,
  vSegs = 20,
) {
  return buildSpherePatch(-uHalf, uHalf, -vHalf, vHalf, corner, corner, uSegs, vSegs, height, 0.012, (u, v) => {
    const ang = Math.hypot(u, v)
    if (ang < 1e-6) return axis.clone()
    const s = Math.sin(ang) / ang
    return new THREE.Vector3()
      .addScaledVector(axis, Math.cos(ang))
      .addScaledVector(t1, u * s)
      .addScaledVector(t2, v * s)
      .normalize()
  })
}

// Polar-ring sector patch wrapping concentrically around an ear-pod axis (t1 x t2 = axis).
function createPolarPatch(
  axis: THREE.Vector3,
  t1: THREE.Vector3,
  t2: THREE.Vector3,
  aMin: number,
  aMax: number,
  bMin: number,
  bMax: number,
  corner = 0.03,
  height = 0.011,
  aSegs = 28,
  bSegs = 10,
) {
  return buildSpherePatch(aMin, aMax, bMin, bMax, corner * 1.8, corner, aSegs, bSegs, height, 0.010, (a, b) => {
    const sb = Math.sin(b)
    return new THREE.Vector3()
      .addScaledVector(axis, Math.cos(b))
      .addScaledVector(t1, Math.sin(a) * sb)
      .addScaledVector(t2, Math.cos(a) * sb)
      .normalize()
  })
}

// Evaluate Z on the smoothly curved front visor surface.
function visorSurfaceZ(x: number, y: number, offset = 0) {
  const r2 = (R + 0.035 + offset) ** 2
  return Math.sqrt(Math.max(0.06, r2 - x * x - y * y * 0.85))
}

// Sample points around a 2D rounded rectangle loop.
function sampleRoundedRectLoop(hw: number, hh: number, cr: number, count: number) {
  const pts: [number, number][] = []
  const ix = hw - cr
  const iy = hh - cr
  const segStraightH = 2 * ix
  const segStraightV = 2 * iy
  const segArc = (Math.PI / 2) * cr
  const total = 2 * segStraightH + 2 * segStraightV + 4 * segArc

  const corners = [
    { cx: ix, cy: iy, a0: 0 },
    { cx: -ix, cy: iy, a0: Math.PI / 2 },
    { cx: -ix, cy: -iy, a0: Math.PI },
    { cx: ix, cy: -iy, a0: Math.PI * 1.5 },
  ]

  for (let i = 0; i < count; i++) {
    let d = (i / count) * total
    if (d < segStraightV * 0.5) {
      pts.push([hw, d])
      continue
    }
    d -= segStraightV * 0.5

    let done = false
    for (let c = 0; c < 4; c++) {
      if (d < segArc) {
        const ang = corners[c].a0 + (d / segArc) * (Math.PI / 2)
        pts.push([corners[c].cx + Math.cos(ang) * cr, corners[c].cy + Math.sin(ang) * cr])
        done = true
        break
      }
      d -= segArc
      const straightLen = c % 2 === 0 ? segStraightH : segStraightV
      if (d < straightLen) {
        const t = d / straightLen
        if (c === 0) pts.push([ix - t * 2 * ix, hh])
        else if (c === 1) pts.push([-hw, iy - t * 2 * iy])
        else if (c === 2) pts.push([-ix + t * 2 * ix, -hh])
        else pts.push([hw, -iy + t * 2 * iy])
        done = true
        break
      }
      d -= straightLen
    }
    if (!done) pts.push([hw, -segStraightV * 0.5 + d])
  }
  return pts
}

// Plump rounded-rectangle bezel frame bent seamlessly around the front of the sphere.
function createCurvedVisorBezel(hw: number, hh: number, cr: number, tubeR: number, tubeZ: number) {
  const pathPts = sampleRoundedRectLoop(hw, hh, cr, 96)
  const nPath = pathPts.length
  const nTube = 20

  const positions: number[] = []
  const indices: number[] = []

  for (let i = 0; i < nPath; i++) {
    const [x, y] = pathPts[i]
    const [xPrev, yPrev] = pathPts[(i - 1 + nPath) % nPath]
    const [xNext, yNext] = pathPts[(i + 1) % nPath]
    const tx = xNext - xPrev
    const ty = yNext - yPrev
    const len = Math.hypot(tx, ty) || 1
    // Outward 2D normal in XY plane for CCW loop.
    const nx = ty / len
    const ny = -tx / len

    for (let j = 0; j < nTube; j++) {
      const phi = (j / nTube) * Math.PI * 2
      const cp = Math.cos(phi)
      const sp = Math.sin(phi)
      const px = x + nx * cp * tubeR
      const py = y + ny * cp * tubeR
      const pz = visorSurfaceZ(px, py, 0) + sp * tubeZ - 0.012
      positions.push(px, py, pz)
    }
  }

  for (let i = 0; i < nPath; i++) {
    const iNext = (i + 1) % nPath
    for (let j = 0; j < nTube; j++) {
      const jNext = (j + 1) % nTube
      const a = i * nTube + j
      const b = iNext * nTube + j
      const c = iNext * nTube + jNext
      const d = i * nTube + jNext
      indices.push(a, b, c, a, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Curved recessed rounded-rectangle visor screen.
function createCurvedVisorScreen(hw: number, hh: number, cr: number) {
  const uSegs = 28
  const vSegs = 20
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []

  for (let j = 0; j <= vSegs; j++) {
    const vNorm = (j / vSegs) * 2 - 1
    for (let i = 0; i <= uSegs; i++) {
      const uNorm = (i / uSegs) * 2 - 1
      const [px, py] = roundRectMap(uNorm, vNorm, hw, hh, cr)
      const pz = visorSurfaceZ(px, py, -0.028)
      positions.push(px, py, pz)
    }
  }

  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c, a, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Tapered rounded-paddle stabilizer arm (cream upper shaft or coral rounded tip).
function createArmPaddle(
  yStart: number,
  yEnd: number,
  xHalfStart: number,
  xHalfEnd: number,
  zHalfStart: number,
  zHalfEnd: number,
  roundTipBottom = false,
) {
  const stacks = 12
  const ringSegs = 24
  const positions: number[] = []
  const indices: number[] = []

  for (let j = 0; j <= stacks; j++) {
    const t = j / stacks
    const y = THREE.MathUtils.lerp(yStart, yEnd, t)
    let scale = 1
    if (roundTipBottom && t > 0.45) {
      const capT = (t - 0.45) / 0.55
      scale = Math.sqrt(Math.max(0.002, 1 - capT * capT))
    }
    const xh = THREE.MathUtils.lerp(xHalfStart, xHalfEnd, t) * scale
    const zh = THREE.MathUtils.lerp(zHalfStart, zHalfEnd, t) * scale
    const cr = Math.min(xh, zh) * 0.72

    for (let i = 0; i < ringSegs; i++) {
      const ang = (i / ringSegs) * Math.PI * 2
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      // Superellipse-like rounded rectangle cross section in XZ.
      const rx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * (xh - cr * 0.1)
      const rz = Math.sign(sa) * Math.pow(Math.abs(sa), 0.72) * (zh - cr * 0.1)
      positions.push(rx, y, rz)
    }
  }

  for (let j = 0; j < stacks; j++) {
    for (let i = 0; i < ringSegs; i++) {
      const iNext = (i + 1) % ringSegs
      const a = j * ringSegs + i
      const b = j * ringSegs + iNext
      const c = (j + 1) * ringSegs + iNext
      const d = (j + 1) * ringSegs + i
      indices.push(a, b, c, a, c, d)
    }
  }

  // Cap top & bottom.
  const topCenter = positions.length / 3
  positions.push(0, yStart, 0)
  const botCenter = positions.length / 3
  positions.push(0, yEnd, 0)
  for (let i = 0; i < ringSegs; i++) {
    const iNext = (i + 1) % ringSegs
    indices.push(topCenter, iNext, i)
    const botStart = stacks * ringSegs
    indices.push(botCenter, botStart + i, botStart + iNext)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Smooth spherical hover-droid matching Droid.png in pastel vinyl style.
export function createDroid() {
  const root = new THREE.Group()
  root.name = 'Droid'

  const body = new THREE.Group()
  body.name = 'Badan'
  body.position.set(0, BODY_Y, 0)
  root.add(body)

  const bodyMat = finish('Badan Krem', 0xf2ebd9, 0.56, 0.02)
  const trimMat = finish('Panel Teal', 0x52b2b0, 0.50, 0.03)
  const accentMat = finish('Aksen Koral', 0xeb7662, 0.50, 0.03)
  const yellowMat = finish('Aksen Kuning', 0xf0b849, 0.48, 0.03)
  const screenMat = finish('Layar', 0x18384a, 0.15, 0.08)
  screenMat.emissive.setHex(0x0a1e2a)
  screenMat.emissiveIntensity = 0.45
  const slateMat = finish('Baja Gelap', 0x4f5b66, 0.46, 0.18)

  const glowMat = finish('Mata Sian', 0x5cf2f2, 0.15, 0.05)
  glowMat.emissive.setHex(0x4ee8eb)
  glowMat.emissiveIntensity = 1.05

  const glowInnerMat = new THREE.MeshStandardMaterial({
    name: 'Kilau Dalam',
    color: 0x7ef8ff,
    emissive: 0x5cf2f2,
    emissiveIntensity: 1.1,
    roughness: 0.2,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    flatShading: false,
  })
  const glowOuterMat = new THREE.MeshStandardMaterial({
    name: 'Kilau Luar',
    color: 0xa0fbff,
    emissive: 0x5cf2f2,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    flatShading: false,
  })

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }

  // --- Static main spherical shell & inlaid panels ---
  const shellSrc = new THREE.Group()
  shellSrc.name = 'Cangkang'

  // Cream main sphere + crisp equator and rear vertical seam grooves.
  add(shellSrc, new THREE.SphereGeometry(R, 64, 48), bodyMat)
  const eqSeam = add(shellSrc, new THREE.TorusGeometry(R, 0.0038, 8, 72), slateMat)
  eqSeam.rotation.x = Math.PI / 2
  const backSeamGeo = new THREE.TorusGeometry(R, 0.0038, 8, 48, Math.PI)
  backSeamGeo.rotateZ(-Math.PI / 2)
  backSeamGeo.rotateY(Math.PI / 2)
  add(shellSrc, backSeamGeo, slateMat)

  // Top teal crown strip running front-to-back over the north pole.
  const topAxis = new THREE.Vector3(0, 1, 0)
  const topT1 = new THREE.Vector3(1, 0, 0)
  const topT2 = new THREE.Vector3(0, 0, -1) // t1 x t2 = +Y
  const crownGeo = createSphereRectPatch(topAxis, topT1, topT2, 0.31, 0.65, 0.09, 0.011, 18, 24)
  const crownMesh = add(shellSrc, crownGeo, trimMat)
  crownMesh.rotation.x = -0.05 // slightly longer down the back than forehead

  // Lower front & back teal chin panels.
  const frontChinAxis = new THREE.Vector3(0, -0.78, 0.62).normalize()
  const frontChinT1 = new THREE.Vector3(1, 0, 0)
  const frontChinT2 = new THREE.Vector3().crossVectors(frontChinAxis, frontChinT1).normalize()
  add(shellSrc, createSphereRectPatch(frontChinAxis, frontChinT1, frontChinT2, 0.27, 0.34, 0.07, 0.011, 16, 16), trimMat)

  // Small golden-yellow pill tab at the top center of the front chin panel.
  const chinTabAxis = new THREE.Vector3(0, -0.50, 0.866).normalize()
  const chinTabT1 = new THREE.Vector3(1, 0, 0)
  const chinTabT2 = new THREE.Vector3().crossVectors(chinTabAxis, chinTabT1).normalize()
  add(shellSrc, createSphereRectPatch(chinTabAxis, chinTabT1, chinTabT2, 0.12, 0.048, 0.028, 0.015, 12, 8), yellowMat)

  const backChinAxis = new THREE.Vector3(0, -0.78, -0.62).normalize()
  const backChinT1 = new THREE.Vector3(-1, 0, 0)
  const backChinT2 = new THREE.Vector3().crossVectors(backChinAxis, backChinT1).normalize()
  add(shellSrc, createSphereRectPatch(backChinAxis, backChinT1, backChinT2, 0.28, 0.36, 0.07, 0.011, 16, 16), trimMat)

  // Side curved panels (upper coral arch, upper yellow eyebrow, lower yellow cheek, small coral cheek tabs).
  for (const side of [-1, 1]) {
    const sideAxis = new THREE.Vector3(side, 0, 0)
    const sideT1 = new THREE.Vector3(0, 1, 0)
    const sideT2 = new THREE.Vector3(0, 0, side) // t1 x t2 = (side, 0, 0)

    // Upper coral-salmon arch above ear-pod.
    add(shellSrc, createPolarPatch(sideAxis, sideT1, sideT2, 0.17, Math.PI - 0.17, 0.33, 0.56, 0.032, 0.011, 28, 10), accentMat)
    // Upper golden-yellow arc above coral arch.
    add(shellSrc, createPolarPatch(sideAxis, sideT1, sideT2, 0.86, Math.PI - 0.86, 0.61, 0.72, 0.024, 0.011, 18, 6), yellowMat)
    // Lower golden-yellow cheek panel below ear-pod.
    add(shellSrc, createPolarPatch(sideAxis, sideT1, sideT2, -Math.PI + 0.68, -0.68, 0.33, 0.90, 0.04, 0.010, 28, 12), yellowMat)
    // Twin small coral-salmon accent tabs on front/back lower flanks of yellow cheek.
    add(shellSrc, createPolarPatch(sideAxis, sideT1, sideT2, -0.82, -0.58, 0.66, 0.80, 0.018, 0.013, 8, 6), accentMat)
    add(shellSrc, createPolarPatch(sideAxis, sideT1, sideT2, -Math.PI + 0.58, -Math.PI + 0.82, 0.66, 0.80, 0.018, 0.013, 8, 6), accentMat)

    // Concentric circular side ear-pod (outer teal ring -> yellow ring -> inner groove -> teal dome).
    const earGroup = new THREE.Group()
    earGroup.position.set(0, 0, 0)
    earGroup.rotation.z = -side * Math.PI / 2
    shellSrc.add(earGroup)

    const outerRingProfile = [
      [0.190, R - 0.02], [0.252, R - 0.02], [0.256, R + 0.012],
      [0.244, R + 0.036], [0.200, R + 0.036], [0.190, R + 0.018],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    add(earGroup, new THREE.LatheGeometry(outerRingProfile, 40), trimMat)

    const yellowRingProfile = [
      [0.132, R + 0.01], [0.198, R + 0.01], [0.200, R + 0.042],
      [0.188, R + 0.060], [0.144, R + 0.060], [0.134, R + 0.042],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    add(earGroup, new THREE.LatheGeometry(yellowRingProfile, 40), yellowMat)

    const earGroove = add(earGroup, new THREE.TorusGeometry(0.132, 0.008, 8, 36), slateMat, [0, R + 0.044, 0])
    earGroove.rotation.x = Math.PI / 2

    const centerDomeProfile = [
      [0.0, R + 0.076], [0.055, R + 0.074], [0.105, R + 0.064],
      [0.128, R + 0.052], [0.130, R + 0.02], [0.0, R + 0.02],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    add(earGroup, new THREE.LatheGeometry(centerDomeProfile, 36), trimMat)

    // Lower-side dark-slate U-shaped hinge bracket cradling each stabilizer arm.
    const bracket = new THREE.Group()
    bracket.position.set(side * 0.625, -0.445, 0)
    bracket.rotation.z = side * 0.74
    shellSrc.add(bracket)

    add(bracket, new THREE.CylinderGeometry(0.088, 0.095, 0.14, 22), slateMat, [0, 0.055, 0])
    for (const zSide of [-1, 1]) {
      add(bracket, new RoundedBoxGeometry(0.145, 0.135, 0.036, 3, 0.015), slateMat, [0, -0.005, zSide * 0.068])
    }
    const pin = add(bracket, new THREE.CylinderGeometry(0.036, 0.036, 0.15, 16), slateMat, [0, -0.01, 0])
    pin.rotation.x = Math.PI / 2
  }

  // Front curved visor bezel + recessed dark navy-teal screen.
  const visorGroup = new THREE.Group()
  visorGroup.position.set(0, VISOR_Y, 0)
  shellSrc.add(visorGroup)
  add(visorGroup, createCurvedVisorBezel(0.445, 0.275, 0.145, 0.044, 0.052), trimMat)
  add(visorGroup, createCurvedVisorScreen(0.422, 0.252, 0.132), screenMat)

  // Rear circular louvered vent grille.
  const ventGroup = new THREE.Group()
  ventGroup.position.set(0, 0, 0)
  shellSrc.add(ventGroup)
  const ventRing = add(ventGroup, new THREE.TorusGeometry(0.205, 0.040, 16, 44), trimMat, [0, 0, -R + 0.016])
  ventRing.scale.z = 0.85
  const ventRecess = add(ventGroup, new THREE.CylinderGeometry(0.185, 0.185, 0.04, 32), screenMat, [0, 0, -R + 0.02])
  ventRecess.rotation.x = Math.PI / 2
  const slatRows: [number, number][] = [
    [0.10, 0.31], [0.05, 0.35], [0, 0.36], [-0.05, 0.35], [-0.10, 0.31],
  ]
  for (const [sy, sw] of slatRows) {
    add(ventGroup, new RoundedBoxGeometry(sw, 0.022, 0.042, 2, 0.008), slateMat, [0, sy, -R + 0.012])
  }

  // Coral-salmon dome base for top antenna.
  const domeGeo = new THREE.SphereGeometry(0.118, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)
  const dome = add(shellSrc, domeGeo, accentMat, [0, R - 0.004, 0])
  dome.scale.set(1, 0.68, 1)

  // Bottom dark-slate hover thruster ring + cyan emitter disc.
  const thrusterProfile = [
    [0.135, -R - 0.04], [0.225, -R - 0.065], [0.255, -R - 0.055],
    [0.265, -R - 0.01], [0.252, -R + 0.035], [0.135, -R + 0.035],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  add(shellSrc, new THREE.LatheGeometry(thrusterProfile, 40), slateMat)
  add(shellSrc, new THREE.CylinderGeometry(0.145, 0.145, 0.024, 28), glowMat, [0, -R - 0.042, 0])

  body.add(batchJoint(shellSrc))

  // --- Glowing cyan ^ ^ arch eyes (kept unbatched for blink/emote animation) ---
  const eyes = new THREE.Group()
  eyes.name = 'Mata'
  eyes.position.set(0, VISOR_Y + 0.035, 0)
  body.add(eyes)

  for (const side of [-1, 1]) {
    const cx = side * 0.178
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const lx = THREE.MathUtils.lerp(-0.088, 0.088, t)
      const ly = -0.042 + Math.sin(t * Math.PI) * 0.092
      const wx = cx + lx
      const wy = VISOR_Y + 0.035 + ly
      const wz = visorSurfaceZ(wx, wy, -0.014)
      pts.push(new THREE.Vector3(wx, ly, wz))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    const eyeTube = new THREE.TubeGeometry(curve, 24, 0.023, 12, false)
    // Add rounded hemisphere caps at both ends of the arch.
    const capGeo = new THREE.SphereGeometry(0.023, 14, 10)
    const capA = new THREE.Mesh(capGeo, glowMat)
    capA.position.copy(pts[0])
    const capB = new THREE.Mesh(capGeo, glowMat)
    capB.position.copy(pts[pts.length - 1])
    const eyeGroup = new THREE.Group()
    eyeGroup.add(new THREE.Mesh(eyeTube, glowMat), capA, capB)
    const mergedEye = batchJoint(eyeGroup)
    mergedEye.traverse(m => {
      if (m instanceof THREE.Mesh) m.castShadow = false
    })
    eyes.add(mergedEye)
  }

  // --- Top antenna joint (tilted slightly backward) ---
  const antennaSrc = new THREE.Group()
  antennaSrc.name = 'Antena'
  antennaSrc.position.set(0, R + 0.045, 0)
  const antennaRestX = -0.17
  antennaSrc.rotation.x = antennaRestX
  add(antennaSrc, new THREE.CylinderGeometry(0.021, 0.031, 0.28, 18), slateMat, [0, 0.14, 0])
  add(antennaSrc, new THREE.SphereGeometry(0.072, 26, 18), yellowMat, [0, 0.305, 0])
  const antenna = batchJoint(antennaSrc)
  body.add(antenna)

  // --- Twin articulated lower-side stabilizer arms ---
  const arms: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const armSrc = new THREE.Group()
    armSrc.name = side > 0 ? 'LenganKiri' : 'LenganKanan'
    armSrc.position.set(side * 0.625, -0.455, 0)
    const rest = new THREE.Euler(0, 0, side * 0.74)
    armSrc.rotation.copy(rest)

    // Rounded hinge knuckle sitting inside the dark-slate U-bracket.
    const knuckle = add(armSrc, new THREE.CylinderGeometry(0.052, 0.052, 0.095, 20), bodyMat)
    knuckle.rotation.x = Math.PI / 2

    // Tapered cream shaft & rounded coral-red tip.
    add(armSrc, createArmPaddle(0, -0.32, 0.054, 0.046, 0.072, 0.076, false), bodyMat)
    add(armSrc, createArmPaddle(-0.315, -0.44, 0.046, 0.040, 0.076, 0.072, true), accentMat)

    const arm = batchJoint(armSrc)
    body.add(arm)
    arms.push({ group: arm, side, rest })
  }

  // --- Soft translucent cyan hover glow halo underneath thruster ---
  const thrusterGlow = new THREE.Group()
  thrusterGlow.name = 'KilauHover'
  thrusterGlow.position.set(0, -R - 0.06, 0)
  body.add(thrusterGlow)

  const innerHalo = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glowInnerMat)
  innerHalo.scale.set(0.165, 0.085, 0.165)
  const outerHalo = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glowOuterMat)
  outerHalo.position.y = -0.02
  outerHalo.scale.set(0.245, 0.125, 0.245)
  thrusterGlow.add(innerHalo, outerHalo)

  // --- Pose animation ---
  function pose(mode: string, time: number) {
    const t = time
    body.position.set(0, BODY_Y, 0)
    body.rotation.set(0, 0, 0)
    antenna.rotation.set(antennaRestX, 0, 0)
    eyes.scale.set(1, 1, 1)
    thrusterGlow.scale.set(1, 1, 1)
    glowMat.emissiveIntensity = 1.05
    glowInnerMat.opacity = 0.58
    glowOuterMat.opacity = 0.26

    for (const { group, rest } of arms) {
      group.rotation.copy(rest)
    }

    // Gentle periodic blink in calm poses.
    const blinkCycle = t % 3.8
    const blink = (mode === 'still' || mode === 'scan') && t > 0.1 && blinkCycle > 3.62
      ? Math.max(0.14, Math.abs(Math.cos(((blinkCycle - 3.62) / 0.18) * Math.PI)))
      : 1

    if (mode === 'still') {
      const bob = Math.sin(t * 2.1)
      body.position.y = BODY_Y + bob * 0.036
      body.rotation.z = Math.sin(t * 1.1) * 0.018
      antenna.rotation.z = Math.sin(t * 2.1 - 0.6) * 0.04
      eyes.scale.y = blink
      thrusterGlow.scale.setScalar(1 + bob * 0.06)
      for (const { group, side, rest } of arms) {
        group.rotation.z = rest.z + side * bob * 0.035
      }
    } else if (mode === 'scan') {
      const look = Math.sin(t * 1.45)
      body.position.y = BODY_Y + Math.sin(t * 2.6) * 0.032
      body.rotation.y = look * 0.34
      body.rotation.z = -look * 0.065
      body.rotation.x = Math.sin(t * 2.9) * 0.055
      antenna.rotation.z = Math.sin(t * 7.2) * 0.15
      antenna.rotation.x = antennaRestX + Math.cos(t * 5.4) * 0.08
      eyes.scale.y = blink
      for (const { group, side, rest } of arms) {
        group.rotation.z = rest.z + side * Math.sin(t * 2.6) * 0.05
        group.rotation.x = side * look * 0.08
      }
    } else if (mode === 'happy') {
      const bounce = Math.abs(Math.sin(t * 5.0))
      const sway = Math.sin(t * 5.0)
      body.position.y = BODY_Y + bounce * 0.105
      body.rotation.z = sway * 0.085
      body.rotation.y = Math.sin(t * 2.5) * 0.12
      antenna.rotation.z = -sway * 0.18
      eyes.scale.set(1.06, 1.08 + bounce * 0.06, 1)
      glowMat.emissiveIntensity = 1.45
      thrusterGlow.scale.setScalar(1.08 + bounce * 0.18)
      for (const { group, side, rest } of arms) {
        group.rotation.z = rest.z + side * (0.28 + Math.sin(t * 10.0 + side * 0.5) * 0.34)
        group.rotation.x = -0.18
      }
    } else if (mode === 'boost') {
      const hum = Math.sin(t * 16)
      body.position.y = BODY_Y + 0.06 + Math.sin(t * 6.5) * 0.025
      body.rotation.x = 0.24 + Math.sin(t * 6.5) * 0.03
      antenna.rotation.x = antennaRestX - 0.18 + hum * 0.03
      thrusterGlow.scale.set(1.38 + hum * 0.08, 1.65 + hum * 0.12, 1.38 + hum * 0.08)
      glowMat.emissiveIntensity = 1.32
      glowInnerMat.opacity = 0.78
      glowOuterMat.opacity = 0.42
      for (const { group, side, rest } of arms) {
        group.rotation.z = rest.z - side * 0.18
        group.rotation.x = -0.34 + hum * 0.025
      }
    }
  }

  function style(options: DroidStyle) {
    bodyMat.color.set(options.body ?? '#f2ebd9')
    trimMat.color.set(options.trim ?? '#52b2b0')
    accentMat.color.set(options.accent ?? '#eb7662')
    const glow = options.glow ?? '#5cf2f2'
    glowMat.color.set(glow)
    glowMat.emissive.set(glow)
    glowInnerMat.color.set(glow)
    glowInnerMat.emissive.set(glow)
    glowOuterMat.color.set(glow)
    glowOuterMat.emissive.set(glow)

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

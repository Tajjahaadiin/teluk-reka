import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

const SHELL = { x: 1.12, y: 0.72, z: 1.4 }
const SHELL_Y = 1.12

export interface PenyorgStyle {
  shell?: string
  plate?: string
  skin?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.5, metalness = 0.04) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

function ellipsoidPoint(rx: number, ry: number, rz: number, theta: number, phi: number, offset: number, flare = 0): THREE.Vector3 {
  const st = Math.sin(theta)
  const ct = Math.cos(theta)
  const cp = Math.cos(phi)
  const sp = Math.sin(phi)
  const nx = st * cp
  const ny = ct
  const nz = st * sp
  const out = new THREE.Vector3(nx / rx, ny / ry, nz / rz).normalize()
  const pos = new THREE.Vector3(nx * rx, ny * ry, nz * rz).addScaledVector(out, offset)
  if (flare !== 0) {
    pos.x += cp * flare
    pos.z += sp * flare
  }
  return pos
}

function pushTri(positions: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hint: THREE.Vector3) {
  const ab = new THREE.Vector3().subVectors(b, a)
  const ac = new THREE.Vector3().subVectors(c, a)
  const n = new THREE.Vector3().crossVectors(ab, ac)
  if (n.dot(hint) >= 0) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  } else {
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z)
  }
}

function pushQuad(positions: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hint: THREE.Vector3) {
  pushTri(positions, a, b, c, hint)
  pushTri(positions, a, c, d, hint)
}

function finalizeGeometry(positions: number[]): THREE.BufferGeometry {
  const raw = new THREE.BufferGeometry()
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const geo = mergeVertices(raw, 1e-4)
  geo.computeVertexNormals()
  return geo
}

function buildShellPlate(
  rx: number,
  ry: number,
  rz: number,
  theta0: number,
  theta1: number,
  phi0: number,
  phi1: number,
  innerOff: number,
  outerOff: number,
  bevelT: number,
  bevelP: number,
  flareBottom = 0,
): THREE.BufferGeometry {
  const positions: number[] = []
  const segT = 10
  const segP = 10
  const tTop0 = theta0 + bevelT
  const tTop1 = theta1 - bevelT
  const pTop0 = phi0 + bevelP
  const pTop1 = phi1 - bevelP
  const tMid0 = theta0 + bevelT * 0.42
  const tMid1 = theta1 - bevelT * 0.42
  const pMid0 = phi0 + bevelP * 0.42
  const pMid1 = phi1 - bevelP * 0.42
  const midOff = innerOff + (outerOff - innerOff) * 0.68

  const topGrid: THREE.Vector3[][] = []
  for (let i = 0; i <= segT; i++) {
    const u = i / segT
    const t = tTop0 + (tTop1 - tTop0) * u
    const flare = flareBottom * u
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= segP; j++) {
      const v = j / segP
      const p = pTop0 + (pTop1 - pTop0) * v
      row.push(ellipsoidPoint(rx, ry, rz, t, p, outerOff, flare))
    }
    topGrid.push(row)
  }

  // Outer top surface
  for (let i = 0; i < segT; i++) {
    for (let j = 0; j < segP; j++) {
      const a = topGrid[i][j]
      const b = topGrid[i + 1][j]
      const c = topGrid[i + 1][j + 1]
      const d = topGrid[i][j + 1]
      const mid = new THREE.Vector3().add(a).add(c).multiplyScalar(0.5)
      pushQuad(positions, a, d, c, b, mid)
    }
  }

  const botGrid: THREE.Vector3[][] = []
  for (let i = 0; i <= segT; i++) {
    const u = i / segT
    const t = theta0 + (theta1 - theta0) * u
    const flare = flareBottom * u
    const row: THREE.Vector3[] = []
    for (let j = 0; j <= segP; j++) {
      const p = phi0 + (phi1 - phi0) * (j / segP)
      row.push(ellipsoidPoint(rx, ry, rz, t, p, innerOff, flare))
    }
    botGrid.push(row)
  }

  const midRow0: THREE.Vector3[] = []
  const midRowN: THREE.Vector3[] = []
  for (let j = 0; j <= segP; j++) {
    const p = pMid0 + (pMid1 - pMid0) * (j / segP)
    midRow0.push(ellipsoidPoint(rx, ry, rz, tMid0, p, midOff, 0))
    midRowN.push(ellipsoidPoint(rx, ry, rz, tMid1, p, midOff, flareBottom))
  }
  const midCol0: THREE.Vector3[] = []
  const midColN: THREE.Vector3[] = []
  for (let i = 0; i <= segT; i++) {
    const u = i / segT
    const t = tMid0 + (tMid1 - tMid0) * u
    const flare = flareBottom * u
    midCol0.push(ellipsoidPoint(rx, ry, rz, t, pMid0, midOff, flare))
    midColN.push(ellipsoidPoint(rx, ry, rz, t, pMid1, midOff, flare))
  }

  const center = ellipsoidPoint(rx, ry, rz, (theta0 + theta1) * 0.5, (phi0 + phi1) * 0.5, innerOff)

  // 2-step beveled walls on all 4 edges for smooth molded-vinyl edge highlights
  for (let j = 0; j < segP; j++) {
    const h0 = new THREE.Vector3().subVectors(botGrid[0][j], center)
    pushQuad(positions, botGrid[0][j], botGrid[0][j + 1], midRow0[j + 1], midRow0[j], h0)
    pushQuad(positions, midRow0[j], midRow0[j + 1], topGrid[0][j + 1], topGrid[0][j], h0)
    const h1 = new THREE.Vector3().subVectors(botGrid[segT][j], center)
    pushQuad(positions, botGrid[segT][j + 1], botGrid[segT][j], midRowN[j], midRowN[j + 1], h1)
    pushQuad(positions, midRowN[j + 1], midRowN[j], topGrid[segT][j], topGrid[segT][j + 1], h1)
  }
  for (let i = 0; i < segT; i++) {
    const h0 = new THREE.Vector3().subVectors(botGrid[i][0], center)
    pushQuad(positions, botGrid[i + 1][0], botGrid[i][0], midCol0[i], midCol0[i + 1], h0)
    pushQuad(positions, midCol0[i + 1], midCol0[i], topGrid[i][0], topGrid[i + 1][0], h0)
    const h1 = new THREE.Vector3().subVectors(botGrid[i][segP], center)
    pushQuad(positions, botGrid[i][segP], botGrid[i + 1][segP], midColN[i + 1], midColN[i], h1)
    pushQuad(positions, midColN[i], midColN[i + 1], topGrid[i + 1][segP], topGrid[i][segP], h1)
  }

  // Subdivided bottom face staying strictly outside inner glowing dome
  for (let i = 0; i < segT; i++) {
    for (let j = 0; j < segP; j++) {
      const a = botGrid[i][j]
      const b = botGrid[i + 1][j]
      const c = botGrid[i + 1][j + 1]
      const d = botGrid[i][j + 1]
      const mid = new THREE.Vector3().add(a).add(c).multiplyScalar(-0.5)
      pushQuad(positions, a, b, c, d, mid)
    }
  }

  return finalizeGeometry(positions)
}

function buildCrownPlate(
  rx: number,
  ry: number,
  rz: number,
  thetaMax: number,
  sides: number,
  innerOff: number,
  outerOff: number,
  bevelT: number,
): THREE.BufferGeometry {
  const positions: number[] = []
  const up = new THREE.Vector3(0, 1, 0)
  const down = new THREE.Vector3(0, -1, 0)
  const apex = ellipsoidPoint(rx, ry, rz, 0, 0, outerOff)
  const botCenter = ellipsoidPoint(rx, ry, rz, 0, 0, innerOff)
  const subPerSide = 4
  const radialSegs = 5
  const ringCount = sides * subPerSide
  const topTheta = thetaMax - bevelT
  const midTheta = thetaMax - bevelT * 0.42
  const midOff = innerOff + (outerOff - innerOff) * 0.68

  const rOct: number[] = []
  const phiArr: number[] = []
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 + Math.PI / sides
    const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / sides
    const x0 = Math.cos(a0), z0 = Math.sin(a0)
    const x1 = Math.cos(a1), z1 = Math.sin(a1)
    for (let s = 0; s < subPerSide; s++) {
      const f = s / subPerSide
      const ux = x0 + (x1 - x0) * f
      const uz = z0 + (z1 - z0) * f
      rOct.push(Math.hypot(ux, uz))
      phiArr.push(Math.atan2(uz, ux))
    }
  }

  const topRings: THREE.Vector3[][] = []
  for (let r = 1; r <= radialSegs; r++) {
    const s = (r / radialSegs) * topTheta
    const ring: THREE.Vector3[] = []
    for (let k = 0; k < ringCount; k++) {
      ring.push(ellipsoidPoint(rx, ry, rz, s * rOct[k], phiArr[k], outerOff))
    }
    topRings.push(ring)
  }

  const midRing: THREE.Vector3[] = []
  const botRing: THREE.Vector3[] = []
  for (let k = 0; k < ringCount; k++) {
    midRing.push(ellipsoidPoint(rx, ry, rz, midTheta * rOct[k], phiArr[k], midOff))
    botRing.push(ellipsoidPoint(rx, ry, rz, thetaMax * rOct[k], phiArr[k], innerOff))
  }

  const topLast = topRings[radialSegs - 1]
  for (let k = 0; k < ringCount; k++) {
    const n = (k + 1) % ringCount
    pushTri(positions, apex, topRings[0][n], topRings[0][k], up)
    for (let r = 1; r < radialSegs; r++) {
      pushQuad(positions, topRings[r - 1][k], topRings[r - 1][n], topRings[r][n], topRings[r][k], up)
    }
    const wallHint = new THREE.Vector3().addVectors(botRing[k], botRing[n]).multiplyScalar(0.5)
    wallHint.y = 0.2
    pushQuad(positions, midRing[k], midRing[n], topLast[n], topLast[k], wallHint)
    pushQuad(positions, botRing[k], botRing[n], midRing[n], midRing[k], wallHint)
    pushTri(positions, botCenter, botRing[k], botRing[n], down)
  }
  return finalizeGeometry(positions)
}

function buildFlipperBlade(side: number, front: boolean): THREE.BufferGeometry {
  const len = front ? 0.96 : 0.62
  const w = front ? 0.34 : 0.29
  const sweep = front ? -0.26 : -0.14
  const shape = new THREE.Shape()
  if (front) {
    shape.moveTo(0, -w * 0.48)
    shape.quadraticCurveTo(len * 0.45, -w * 0.66, len * 0.88, -w * 0.36 + sweep)
    shape.quadraticCurveTo(len * 1.04, -w * 0.08 + sweep, len * 0.95, w * 0.24 + sweep)
    shape.quadraticCurveTo(len * 0.62, w * 0.56 + sweep * 0.5, len * 0.2, w * 0.52)
    shape.lineTo(0, w * 0.46)
    shape.closePath()
  } else {
    shape.moveTo(0, -w * 0.44)
    shape.quadraticCurveTo(len * 0.5, -w * 0.64, len * 0.94, -w * 0.22 + sweep)
    shape.quadraticCurveTo(len * 1.04, w * 0.14 + sweep, len * 0.86, w * 0.48 + sweep)
    shape.quadraticCurveTo(len * 0.44, w * 0.56, 0, w * 0.42)
    shape.closePath()
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: front ? 0.075 : 0.06,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.024,
    bevelSegments: 3,
    curveSegments: 14,
  })
  // Extrude is in XY (+Z depth); rotate so blade lies in XZ with +X outward
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, front ? -0.038 : -0.03, 0)

  if (side < 0) {
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, -pos.getX(i))
    }
    // Reverse triangle winding after X mirror
    const index = geo.index
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        const b = index.getX(i + 1)
        const c = index.getX(i + 2)
        index.setX(i + 1, c)
        index.setX(i + 2, b)
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v1 = (i + 1) * 3 + k
          const v2 = (i + 2) * 3 + k
          const tmp = pos.array[v1]
          ;(pos.array as Float32Array)[v1] = pos.array[v2]
          ;(pos.array as Float32Array)[v2] = tmp
        }
      }
    }
  }
  return toCreasedNormals(geo, Math.PI / 3)
}

function makeRoundedSquareShape(half: number, radius: number): THREE.Shape {
  const s = new THREE.Shape()
  const h = half
  const r = radius
  s.moveTo(-h + r, -h)
  s.lineTo(h - r, -h)
  s.quadraticCurveTo(h, -h, h, -h + r)
  s.lineTo(h, h - r)
  s.quadraticCurveTo(h, h, h - r, h)
  s.lineTo(-h + r, h)
  s.quadraticCurveTo(-h, h, -h, h - r)
  s.lineTo(-h, -h + r)
  s.quadraticCurveTo(-h, -h, -h + r, -h)
  return s
}

function makeGoggleFrameGeo(): THREE.BufferGeometry {
  const outer = makeRoundedSquareShape(0.152, 0.082)
  const hole = makeRoundedSquareShape(0.106, 0.056)
  outer.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 14,
  })
  geo.center()
  return toCreasedNormals(geo, Math.PI / 3)
}

function makeGogglePlateGeo(half: number, radius: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(makeRoundedSquareShape(half, radius), {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 14,
  })
  geo.center()
  return toCreasedNormals(geo, Math.PI / 3)
}

// Penyorg: a robot sea turtle — smooth vinyl armored carapace with glowing cyan seams,
// twin rear brass thrusters, mint smooth head with rounded-square cyan goggles,
// mechanical cream-and-slate shoulder joints and broad sea-teal paddle flippers.
export function createPenyorg() {
  const root = new THREE.Group()
  root.name = 'Penyorg'
  const body = new THREE.Group()
  body.name = 'Badan'
  root.add(body)

  const shellMat = finish('Cangkang', 0x4b9e96, 0.48, 0.04)
  const shellDeep = finish('Cangkang Tua', 0x28585e, 0.50, 0.08)
  const plateMat = finish('Panel Krem', 0xe8dfc5, 0.50, 0.03)
  const plastronMat = finish('Plastron', 0xc49a52, 0.52, 0.04)
  const skin = finish('Kulit', 0x8fd4a4, 0.52, 0.02)
  const skinDeep = finish('Kulit Tua', 0x5aa67b, 0.54, 0.02)
  const brass = finish('Kuningan', 0xc9a048, 0.28, 0.66)
  const brassDeep = finish('Kuningan Tua', 0x8a6b2c, 0.28, 0.7)
  const navy = finish('Navy', 0x24455c, 0.48, 0.12)
  const dark = finish('Gelap', 0x16242c, 0.36, 0.18)
  const white = finish('Kilau', 0xffffff, 0.14, 0.05)
  const accent = finish('Cahaya Sian', 0x5ef2e6, 0.15, 0.08)
  accent.emissive.setHex(0x32e0d4)
  accent.emissiveIntensity = 1.05
  const lens = finish('Lensa', 0x6bf7eb, 0.15, 0.12)
  lens.emissive.setHex(0x2ed8cc)
  lens.emissiveIntensity = 1.2

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const sphere = new THREE.SphereGeometry(1, 32, 22)
  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point) {
    const mesh = add(parent, sphere, material, at)
    mesh.scale.set(...radii)
    return mesh
  }

  // ---- Shell: glowing cyan core dome + smooth beveled vinyl armor plates ----
  const shell = new THREE.Group()
  shell.position.y = SHELL_Y
  shell.name = 'Cangkang'
  body.add(shell)

  // Glowing cyan-turquoise core dome strictly inside the armor plates
  const coreDome = add(shell, new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.51), accent)
  coreDome.scale.set(SHELL.x * 0.962, SHELL.y * 0.962, SHELL.z * 0.962)
  const innerDark = add(shell, new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), dark)
  innerDark.scale.set(SHELL.x * 0.92, SHELL.y * 0.92, SHELL.z * 0.92)

  const shellGeos: THREE.BufferGeometry[] = []
  const plateGeos: THREE.BufferGeometry[] = []
  const deepGeos: THREE.BufferGeometry[] = []
  const rivetGeos: THREE.BufferGeometry[] = []

  const pushPlate = (mat: THREE.Material, geo: THREE.BufferGeometry) => {
    if (mat === plateMat) plateGeos.push(geo)
    else if (mat === shellDeep) deepGeos.push(geo)
    else shellGeos.push(geo)
  }

  const addRivetAt = (theta: number, phi: number, offset: number) => {
    const pos = ellipsoidPoint(SHELL.x, SHELL.y, SHELL.z, theta, phi, offset)
    const out = new THREE.Vector3(
      (Math.sin(theta) * Math.cos(phi)) / SHELL.x,
      Math.cos(theta) / SHELL.y,
      (Math.sin(theta) * Math.sin(phi)) / SHELL.z,
    ).normalize()
    const r = new THREE.CylinderGeometry(0.017, 0.019, 0.014, 10)
    r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out))
    r.translate(pos.x, pos.y, pos.z)
    rivetGeos.push(r)
  }

  // Tier 0: Crown plate (1 octagonal plate)
  pushPlate(plateMat, buildCrownPlate(SHELL.x, SHELL.y, SHELL.z, 0.33, 8, 0.006, 0.064, 0.014))

  // Tier 1: 8 upper plates alternating sea-teal & cream (symmetrical across Z)
  const r1Count = 8
  const r1Step = (Math.PI * 2) / r1Count
  for (let i = 0; i < r1Count; i++) {
    const center = Math.PI / 2 + i * r1Step
    const p0 = center - r1Step * 0.5 + 0.032
    const p1 = center + r1Step * 0.5 - 0.032
    const mat = i % 2 === 0 ? shellMat : plateMat
    pushPlate(mat, buildShellPlate(SHELL.x, SHELL.y, SHELL.z, 0.368, 0.774, p0, p1, 0.006, 0.062, 0.014, 0.015))
    addRivetAt(0.43, p0 + 0.06, 0.062)
    addRivetAt(0.43, p1 - 0.06, 0.062)
  }

  // Tier 2: 8 lower mid-band plates (staggered by half-sector, symmetrical across Z)
  const r2Count = 8
  const r2Step = (Math.PI * 2) / r2Count
  for (let i = 0; i < r2Count; i++) {
    const center = Math.PI / 2 + (i + 0.5) * r2Step
    const p0 = center - r2Step * 0.5 + 0.028
    const p1 = center + r2Step * 0.5 - 0.028
    // Side flanks (i=1, i=6) are cream; front/back/rear-sides are dark slate-teal
    const mat = i === 1 || i === 6 ? plateMat : shellDeep
    pushPlate(mat, buildShellPlate(SHELL.x, SHELL.y, SHELL.z, 0.812, 1.186, p0, p1, 0.006, 0.058, 0.013, 0.013))
    addRivetAt(1.11, p0 + 0.06, 0.058)
    addRivetAt(1.11, p1 - 0.06, 0.058)
  }

  // Tier 3: 16 segmented outer skirt border alternating sea-teal & cream
  const r3Count = 16
  const r3Step = (Math.PI * 2) / r3Count
  for (let i = 0; i < r3Count; i++) {
    const center = Math.PI / 2 + i * r3Step
    const p0 = center - r3Step * 0.5 + 0.02
    const p1 = center + r3Step * 0.5 - 0.02
    const mat = i % 2 === 0 ? shellMat : plateMat
    pushPlate(mat, buildShellPlate(SHELL.x, SHELL.y, SHELL.z, 1.224, 1.49, p0, p1, 0.006, 0.06, 0.011, 0.01, 0.048))
    addRivetAt(1.36, center, 0.082)
  }

  if (shellGeos.length) add(shell, mergeGeometries(shellGeos, false)!, shellMat)
  if (plateGeos.length) add(shell, mergeGeometries(plateGeos, false)!, plateMat)
  if (deepGeos.length) add(shell, mergeGeometries(deepGeos, false)!, shellDeep)
  if (rivetGeos.length) add(shell, mergeGeometries(rivetGeos, false)!, dark)

  // Underside dark rim closing the skirt edge
  const underRim = add(shell, new THREE.TorusGeometry(1, 0.075, 16, 64), shellDeep, [0, -0.02, 0])
  underRim.rotation.x = Math.PI / 2
  underRim.scale.set(SHELL.x * 0.94, SHELL.z * 0.94, 0.85)

  // Warm tan/ochre segmented belly plastron underneath
  const plastronBase = oval(shell, dark, [0, -0.08, 0.02], [SHELL.x * 0.88, 0.24, SHELL.z * 0.89])
  plastronBase.name = 'PlastronDasar'
  const belly = oval(shell, plastronMat, [0, -0.17, 0.02], [SHELL.x * 0.82, 0.22, SHELL.z * 0.84])
  belly.name = 'Plastron'

  // Transverse plastron armor segments + tilted front chest shield
  for (const [z, w, d, y, tilt] of [
    [0.84, 0.92, 0.42, -0.16, -0.34],
    [0.44, 1.32, 0.34, -0.31, -0.06],
    [0.04, 1.44, 0.36, -0.35, 0],
    [-0.36, 1.32, 0.34, -0.32, 0.06],
    [-0.74, 0.98, 0.36, -0.22, 0.24],
  ] as [number, number, number, number, number][]) {
    const seg = add(shell, new RoundedBoxGeometry(w, 0.12, d, 4, 0.045), plastronMat, [0, y, z])
    seg.rotation.x = tilt
  }

  // ---- Rear brass thruster nozzles (hollow LatheGeometry + dark inner core) ----
  const thrusterProfile = [
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.132, 0),
    new THREE.Vector2(0.132, 0.07),
    new THREE.Vector2(0.114, 0.085),
    new THREE.Vector2(0.114, 0.26),
    new THREE.Vector2(0.134, 0.275),
    new THREE.Vector2(0.134, 0.36),
    new THREE.Vector2(0.092, 0.36),
    new THREE.Vector2(0.086, 0.18),
  ]
  const thrusterGeo = new THREE.LatheGeometry(thrusterProfile, 24)

  for (const side of [-1, 1]) {
    const nozzle = new THREE.Group()
    nozzle.position.set(side * 0.32, 0.33, -0.96)
    nozzle.rotation.set(-1.02, 0, side * -0.18)
    shell.add(nozzle)
    add(nozzle, new THREE.CylinderGeometry(0.145, 0.155, 0.08, 24), brassDeep, [0, 0.01, 0])
    add(nozzle, thrusterGeo, brass)
    add(nozzle, new THREE.CylinderGeometry(0.085, 0.085, 0.14, 24), dark, [0, 0.24, 0])
  }

  // ---- Head: soft mint-teal smooth skull, neck rings, goggle band & cyan goggles ----
  const head = new THREE.Group()
  head.position.set(0, 0.98, 1.24)
  head.name = 'Kepala'
  body.add(head)

  // Neck and segmented skin collar folds
  const neck = add(head, new THREE.CylinderGeometry(0.24, 0.29, 0.56, 28), skinDeep, [0, 0.0, -0.26])
  neck.rotation.x = Math.PI / 2
  for (const [z, r] of [[-0.08, 0.255], [-0.20, 0.27], [-0.32, 0.285]] as [number, number][]) {
    add(head, new THREE.TorusGeometry(r, 0.032, 14, 28), skinDeep, [0, 0.0, z])
  }

  // Smooth cranium & tapered snout
  const headSphere = new THREE.SphereGeometry(1, 30, 22)
  const skull = add(head, headSphere, skin, [0, 0.08, 0.05])
  skull.scale.set(0.42, 0.37, 0.48)
  skull.rotation.set(-0.08, 0.22, 0)

  const snout = add(head, headSphere, skin, [0, -0.04, 0.3])
  snout.scale.set(0.27, 0.2, 0.3)

  const jaw = add(head, headSphere, skinDeep, [0, -0.13, 0.26])
  jaw.scale.set(0.28, 0.14, 0.30)

  // Gentle smile & nostril dimples
  const smile = add(head, new THREE.TorusGeometry(0.13, 0.013, 12, 24, Math.PI * 0.62), dark, [0, -0.02, 0.52])
  smile.rotation.set(0.1, 0, Math.PI * 1.19)
  for (const side of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.02, 12, 10), dark, [side * 0.082, 0.0, 0.66])
  }

  // Gold-brass goggle band wrapping over crown & behind head + side ear-hubs
  const crownBand = add(head, new THREE.TorusGeometry(0.42, 0.034, 16, 40, Math.PI * 1.06), brass, [0, 0.09, -0.01])
  crownBand.rotation.set(-0.22, 0, -Math.PI * 0.03)
  const backBand = add(head, new THREE.TorusGeometry(0.42, 0.03, 16, 32, Math.PI), brass, [0, 0.06, -0.02])
  backBand.rotation.set(Math.PI / 2, 0, Math.PI)

  for (const side of [-1, 1]) {
    const hub = new THREE.Group()
    hub.position.set(side * 0.41, 0.06, 0.02)
    head.add(hub)
    const housing = add(hub, new THREE.CylinderGeometry(0.105, 0.115, 0.07, 24), brass)
    housing.rotation.z = Math.PI / 2
    const rim = add(hub, new THREE.CylinderGeometry(0.078, 0.078, 0.082, 24), brassDeep)
    rim.rotation.z = Math.PI / 2
    const dot = add(hub, new THREE.CylinderGeometry(0.052, 0.052, 0.092, 24), accent)
    dot.rotation.z = Math.PI / 2
  }

  // Twin rounded-square gold-rimmed cyan glowing goggles
  const frameGeo = makeGoggleFrameGeo()
  const backPlateGeo = makeGogglePlateGeo(0.136, 0.068, 0.035)
  const lensGeo = makeGogglePlateGeo(0.1, 0.05, 0.028)
  const eyes: THREE.Group[] = []

  for (const side of [-1, 1]) {
    const goggle = new THREE.Group()
    goggle.position.set(side * 0.26, 0.12, 0.4)
    goggle.rotation.set(-0.06, side * 0.34, side * -0.04)
    head.add(goggle)

    add(goggle, frameGeo, brass, [0, 0, 0.02])
    add(goggle, backPlateGeo, dark, [0, 0, 0.004])

    const eyeGlow = new THREE.Group()
    eyeGlow.position.set(0, 0, 0.028)
    goggle.add(eyeGlow)
    const eyeBall = add(eyeGlow, lensGeo, lens)
    eyeBall.name = 'Mata'
    add(eyeGlow, new THREE.SphereGeometry(0.032, 14, 10), white, [side * 0.038, 0.042, 0.022])
    eyes.push(eyeGlow)
  }

  // ---- Broad sculpted flippers --------------------------------------------
  interface Fin {
    group: THREE.Group
    mid: THREE.Group
    rest: THREE.Euler
    midRest: THREE.Euler
    side: number
    back: boolean
  }
  const fins: Fin[] = []

  const frontBladeGeos = [buildFlipperBlade(-1, true), buildFlipperBlade(1, true)]
  const backBladeGeos = [buildFlipperBlade(-1, false), buildFlipperBlade(1, false)]

  for (const back of [false, true]) {
    for (const side of [-1, 1]) {
      const idx = side < 0 ? 0 : 1
      const group = new THREE.Group()
      group.position.set(
        side * (back ? 0.68 : 0.86),
        back ? 0.8 : 0.86,
        back ? -0.78 : 0.44,
      )
      group.rotation.set(
        back ? -0.06 : 0.06,
        side * (back ? 0.72 : -0.22),
        side * (back ? -0.18 : -0.26),
      )
      body.add(group)

      if (!back) {
        // Mechanical cream-and-slate shoulder joint cylinder with hinge disc & rivets
        add(group, new THREE.CylinderGeometry(0.14, 0.16, 0.14, 20), navy).rotation.z = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.135, 0.145, 0.24, 20), plateMat, [side * 0.14, 0, 0]).rotation.z = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.125, 0.125, 0.06, 20), shellDeep, [side * 0.25, 0, 0]).rotation.z = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.085, 0.085, 0.06, 20), plateMat, [side * 0.15, 0.03, 0.11]).rotation.x = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.055, 0.055, 0.072, 20), shellDeep, [side * 0.15, 0.03, 0.11]).rotation.x = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.018, 0.018, 0.04, 10), dark, [side * 0.08, 0.12, 0.06])
        add(group, new THREE.CylinderGeometry(0.018, 0.018, 0.04, 10), dark, [side * 0.2, 0.12, -0.06])
      } else {
        // Brass cuff accent on rear flippers
        add(group, new THREE.CylinderGeometry(0.115, 0.13, 0.16, 20), brass, [side * 0.06, 0, 0]).rotation.z = Math.PI / 2
        add(group, new THREE.CylinderGeometry(0.125, 0.125, 0.05, 20), brassDeep, [side * 0.13, 0, 0]).rotation.z = Math.PI / 2
      }

      const mid = new THREE.Group()
      mid.position.set(side * (back ? 0.15 : 0.28), 0, 0)
      mid.rotation.y = side * -0.1
      group.add(mid)

      add(mid, back ? backBladeGeos[idx] : frontBladeGeos[idx], shellMat)

      if (!back) {
        // Cream leading-edge armor plate + small brass wedge on sea-teal blade
        const cuffPlate = add(mid, new RoundedBoxGeometry(0.32, 0.07, 0.22, 3, 0.02), plateMat, [side * 0.18, 0.036, 0.03])
        cuffPlate.rotation.y = side * -0.1
        add(mid, new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), dark, [side * 0.14, 0.072, 0.06])
        const brassTab = add(mid, new RoundedBoxGeometry(0.14, 0.045, 0.09, 3, 0.012), brass, [side * 0.42, 0.042, 0.06])
        brassTab.rotation.y = side * 0.22
      }

      fins.push({ group, mid, rest: group.rotation.clone(), midRest: mid.rotation.clone(), side, back })
    }
  }

  // Small tail
  const tail = add(body, new THREE.ConeGeometry(0.11, 0.34, 18), skinDeep, [0, 0.9, -1.32])
  tail.rotation.x = -Math.PI / 2 - 0.18

  const rest = {
    shellY: shell.position.y,
    head: head.rotation.clone(),
  }

  function pose(mode: string, time: number) {
    const t = time
    const swim = mode === 'swim'
    const dash = mode === 'dash'
    const greet = mode === 'greet'
    const rate = dash ? 7.2 : swim ? 3.6 : 1.5
    const amp = dash ? 0.56 : swim ? 0.42 : 0.08
    const flap = Math.sin(t * rate)

    body.position.y = Math.sin(t * (dash ? 4.6 : 1.9)) * (dash ? 0.06 : 0.03)
    body.rotation.x = dash ? -0.16 + Math.sin(t * 3) * 0.02 : swim ? Math.sin(t * 1.7) * 0.05 : 0
    body.rotation.z = dash ? Math.sin(t * 3.4) * 0.06 : Math.sin(t * 1.2) * 0.03
    body.rotation.y = greet ? Math.sin(t * 1.3) * 0.1 : 0
    shell.position.y = rest.shellY

    head.rotation.copy(rest.head)
    if (greet) {
      head.rotation.y = Math.sin(t * 1.7) * 0.24
      head.rotation.z = Math.sin(t * 1.7 + 0.6) * 0.12
      head.rotation.x = -0.08
    } else if (dash) {
      head.rotation.x = 0.12
    } else if (swim) {
      head.rotation.y = Math.sin(t * 0.9) * 0.12
    } else {
      head.rotation.x = Math.sin(t * 1.5) * 0.03
    }

    for (const fin of fins) {
      fin.group.rotation.copy(fin.rest)
      fin.mid.rotation.copy(fin.midRest)
      if (fin.back) {
        const swing = Math.sin(t * rate + Math.PI) * amp * 0.7
        fin.group.rotation.x = fin.rest.x + swing
        fin.group.rotation.y = fin.rest.y + (dash ? fin.side * 0.18 : 0)
      } else if (greet && fin.side > 0) {
        fin.group.rotation.z = 0.48 + Math.sin(t * 6.4) * 0.35
        fin.group.rotation.y = fin.rest.y - 0.42
        fin.group.rotation.x = -0.22
        fin.mid.rotation.z = 0.18 + Math.sin(t * 6.4 - 0.4) * 0.2
      } else {
        fin.group.rotation.x = fin.rest.x + flap * amp
        fin.group.rotation.z = fin.rest.z + (dash ? fin.side * -0.12 : Math.sin(t * rate + 0.5) * amp * 0.38)
        fin.mid.rotation.z = fin.midRest.z + Math.sin(t * rate - 0.7) * amp * 0.45
      }
    }
    tail.rotation.z = Math.sin(t * rate * 0.8) * (dash ? 0.28 : 0.12)

    const phase = t % 5.4
    const blink = Math.min(1, Math.min(Math.abs(phase - 1.6), Math.abs(phase - 4.2)) * 9)
    for (const eye of eyes) eye.scale.y = 0.18 + 0.82 * blink
    accent.emissiveIntensity = 0.85 + Math.sin(t * (dash ? 5.5 : 2.1)) * 0.3
    lens.emissiveIntensity = 1.0 + Math.sin(t * 2.6) * 0.25
  }

  function style(options: PenyorgStyle) {
    const shellHex = options.shell ?? '#4b9e96'
    shellMat.color.set(shellHex)
    shellDeep.color.set(shellHex).multiplyScalar(0.56)
    plateMat.color.set(options.plate ?? '#e8dfc5')
    const skinHex = options.skin ?? '#8fd4a4'
    skin.color.set(skinHex)
    skinDeep.color.set(skinHex).multiplyScalar(0.7)
    const glowHex = options.accent ?? '#5ef2e6'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
    lens.color.set(glowHex)
    lens.emissive.set(glowHex)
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

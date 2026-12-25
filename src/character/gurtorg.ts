import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

export interface GurtorgStyle {
  body?: string
  metal?: string
  crystal?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.52, metalness = 0.03) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

function mergeParts(geos: THREE.BufferGeometry[]) {
  const normalized = geos.map(geo => {
    const clean = geo.clone()
    for (const attr of Object.keys(clean.attributes)) {
      if (attr !== 'position' && attr !== 'normal') clean.deleteAttribute(attr)
    }
    if (!clean.getAttribute('normal')) clean.computeVertexNormals()
    if (!clean.index) {
      const count = clean.getAttribute('position').count
      clean.setIndex(Array.from({ length: count }, (_, i) => i))
    }
    return clean
  })
  const merged = mergeGeometries(normalized, false)
  for (const geo of normalized) geo.dispose()
  for (const geo of geos) geo.dispose()
  return merged
}

function makeTransformed(
  geo: THREE.BufferGeometry,
  pos: Point = [0, 0, 0],
  rot: Point = [0, 0, 0],
  scale: Point = [1, 1, 1],
) {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  )
  geo.applyMatrix4(matrix)
  return geo
}

// Gurtorg: coral robot octopus — smooth vinyl coral mantle, compact cream riveted crown plate with a cyan crystal,
// brass steampunk monocle with dual gears & wire, glossy dark-brown eye, 6 coral arms & 2 articulated gold arms.
export function createGurtorg() {
  const root = new THREE.Group()
  root.name = 'Gurtorg'

  const coral = finish('Mantel Koral', 0xe66654, 0.50, 0.03)
  const coralDeep = finish('Koral Tua', 0xb64538, 0.52, 0.03)
  const plateMat = finish('Helm Perak', 0xece4cf, 0.50, 0.03)
  const gold = finish('Kuningan', 0xdca030, 0.28, 0.26)
  const goldTip = finish('Ujung Kuningan', 0xf0b844, 0.28, 0.22)
  const teal = finish('Teal', 0x4aa7a0, 0.28, 0.22)
  const navy = finish('Navy', 0x3b4652, 0.28, 0.28)
  const steel = finish('Baja', 0x9aa7b2, 0.28, 0.56)
  const dark = finish('Mata', 0x24140e, 0.15, 0.06)
  const white = finish('Kilau', 0xffffff, 0.15, 0.02)
  const sucker = finish('Pengisap', 0xeec17a, 0.56, 0.02)
  const lensMat = finish('Lensa', 0x4ae8dc, 0.15, 0.16)
  lensMat.emissive.setHex(0x22bfb2)
  lensMat.emissiveIntensity = 0.55
  const accent = finish('Kristal', 0x4fe0d2, 0.15, 0.10)
  accent.emissive.setHex(0x23d8c8)
  accent.emissiveIntensity = 0.85
  const glow = finish('Kilau Kristal', 0xc2fff8, 0.18, 0.05)
  glow.emissive.setHex(0x70efe2)
  glow.emissiveIntensity = 0.6

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Exact parametric mantle surface so head, crown armor, eyes, and smile align cleanly.
  function deformMantle(x: number, y: number, z: number) {
    const ny = y < 0 ? y * 0.72 : y * 1.04
    const bulge = 1 + 0.065 * Math.exp(-Math.pow(y - 0.25, 2) * 3.6)
    const pinch = -0.075 * Math.exp(-Math.pow(y + 0.45, 2) * 11)
    const skirt = 0.11 * Math.max(0, (-0.52 - y) / 0.48)
    const radial = bulge + pinch + skirt
    return new THREE.Vector3(x * 0.96 * radial, ny * 1.02, z * 0.92 * radial)
  }

  function createMantleGeo() {
    const base = new THREE.SphereGeometry(1, 36, 26)
    base.deleteAttribute('uv')
    base.deleteAttribute('normal')
    const geo = mergeVertices(base, 1e-4)
    base.dispose()
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const p = deformMantle(pos.getX(i), pos.getY(i), pos.getZ(i))
      pos.setXYZ(i, p.x, p.y, p.z)
    }
    geo.computeVertexNormals()
    return geo
  }

  // Build contoured crown armor plate + beveled dark-slate perimeter trim hugging the mantle.
  function buildCrownArmor() {
    const backAngle = -0.52
    const frontAngle = 0.76

    function sampleDir(u: number, v: number) {
      const pitch = backAngle + (frontAngle - backAngle) * ((v + 1) * 0.5)
      const chamfer = Math.max(0, (Math.abs(v) - 0.72) / 0.28) * 0.09
      const halfWidth = 0.54 - 0.08 * Math.max(0, v) - chamfer
      const roll = u * halfWidth
      return new THREE.Vector3(
        Math.sin(roll),
        Math.cos(pitch) * Math.cos(roll),
        Math.sin(pitch) * Math.cos(roll),
      ).normalize()
    }

    function samplePoint(u: number, v: number, offset: number) {
      const dir = sampleDir(u, v)
      return deformMantle(dir.x, dir.y, dir.z).addScaledVector(dir, offset)
    }

    function createPatchShell(uRange: Pair, vRange: Pair, nu: number, nv: number, innerOffset: number, outerOffset: number) {
      const positions: number[] = []
      const indices: number[] = []
      const grid = (nu + 1) * (nv + 1)

      for (const offset of [outerOffset, innerOffset]) {
        for (let iv = 0; iv <= nv; iv++) {
          const v = vRange[0] + (vRange[1] - vRange[0]) * (iv / nv)
          for (let iu = 0; iu <= nu; iu++) {
            const u = uRange[0] + (uRange[1] - uRange[0]) * (iu / nu)
            const p = samplePoint(u, v, offset)
            positions.push(p.x, p.y, p.z)
          }
        }
      }

      const idx = (layer: number, iv: number, iu: number) => layer * grid + iv * (nu + 1) + iu
      for (let iv = 0; iv < nv; iv++) {
        for (let iu = 0; iu < nu; iu++) {
          const a = idx(0, iv, iu), b = idx(0, iv, iu + 1), c = idx(0, iv + 1, iu), d = idx(0, iv + 1, iu + 1)
          indices.push(a, c, b, b, c, d)
          const ia = idx(1, iv, iu), ib = idx(1, iv, iu + 1), ic = idx(1, iv + 1, iu), id = idx(1, iv + 1, iu + 1)
          indices.push(ia, ib, ic, ib, id, ic)
        }
      }
      // Side walls
      for (let iu = 0; iu < nu; iu++) {
        indices.push(idx(0, 0, iu), idx(0, 0, iu + 1), idx(1, 0, iu), idx(0, 0, iu + 1), idx(1, 0, iu + 1), idx(1, 0, iu))
        indices.push(idx(0, nv, iu), idx(1, nv, iu), idx(0, nv, iu + 1), idx(0, nv, iu + 1), idx(1, nv, iu), idx(1, nv, iu + 1))
      }
      for (let iv = 0; iv < nv; iv++) {
        indices.push(idx(0, iv, 0), idx(1, iv, 0), idx(0, iv + 1, 0), idx(0, iv + 1, 0), idx(1, iv, 0), idx(1, iv + 1, 0))
        indices.push(idx(0, iv, nu), idx(0, iv + 1, nu), idx(1, iv, nu), idx(0, iv + 1, nu), idx(1, iv + 1, nu), idx(1, iv, nu))
      }

      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      return geo
    }

    const plateGeo = createPatchShell([-1, 1], [-1, 1], 18, 18, 0.005, 0.048)

    // Perimeter dark-slate trim strips hugging the outer border of the plate
    const trimGeos = [
      createPatchShell([-1.06, 1.06], [0.95, 1.06], 18, 1, 0.004, 0.056),
      createPatchShell([-1.06, 1.06], [-1.06, -0.95], 18, 1, 0.004, 0.056),
      createPatchShell([-1.06, -0.95], [-1.02, 1.02], 1, 18, 0.004, 0.056),
      createPatchShell([0.95, 1.06], [-1.02, 1.02], 1, 18, 0.004, 0.056),
    ]

    // Bezel seat at the top of the crown plate
    const crownDir = sampleDir(0, -0.06)
    const crownOrigin = samplePoint(0, -0.06, 0.05)
    const crownQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), crownDir)
    const crownEuler = new THREE.Euler().setFromQuaternion(crownQuat)

    const bezelBase = makeTransformed(
      new THREE.CylinderGeometry(0.31, 0.35, 0.075, 24),
      [crownOrigin.x, crownOrigin.y, crownOrigin.z],
      [crownEuler.x, crownEuler.y, crownEuler.z],
    )
    const bezelInner = makeTransformed(
      new THREE.CylinderGeometry(0.23, 0.27, 0.055, 24),
      [crownOrigin.x + crownDir.x * 0.045, crownOrigin.y + crownDir.y * 0.045, crownOrigin.z + crownDir.z * 0.045],
      [crownEuler.x, crownEuler.y, crownEuler.z],
    )
    trimGeos.push(bezelBase, bezelInner)

    // Rivets along the cream crown plate
    const rivetGeos: THREE.BufferGeometry[] = []
    for (const [ru, rv] of [[-0.74, 0.74], [0.74, 0.74], [-0.8, 0.05], [0.8, 0.05], [-0.72, -0.74], [0.72, -0.74]] as Pair[]) {
      const rDir = sampleDir(ru, rv)
      const rPos = samplePoint(ru, rv, 0.054)
      const rQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rDir)
      const rEuler = new THREE.Euler().setFromQuaternion(rQuat)
      rivetGeos.push(makeTransformed(
        new THREE.CylinderGeometry(0.026, 0.028, 0.028, 12),
        [rPos.x, rPos.y, rPos.z],
        [rEuler.x, rEuler.y, rEuler.z],
      ))
    }

    // Faceted glowing hexagonal crystal core (crisp gem facets)
    const crystalGroup = new THREE.Group()
    crystalGroup.position.copy(crownOrigin).addScaledVector(crownDir, 0.075)
    crystalGroup.quaternion.copy(crownQuat)

    const crystalBody = makeTransformed(new THREE.CylinderGeometry(0.16, 0.21, 0.19, 6), [0, 0.095, 0], [0, Math.PI / 6, 0]).toNonIndexed()
    const crystalCap = makeTransformed(new THREE.CylinderGeometry(0.055, 0.16, 0.08, 6), [0, 0.23, 0], [0, Math.PI / 6, 0]).toNonIndexed()
    crystalBody.computeVertexNormals()
    crystalCap.computeVertexNormals()
    const crystalGeo = mergeParts([crystalBody, crystalCap])

    const coreBody = makeTransformed(new THREE.CylinderGeometry(0.095, 0.12, 0.17, 6), [0, 0.1, 0], [0, Math.PI / 6, 0]).toNonIndexed()
    coreBody.computeVertexNormals()

    return {
      plateGeo,
      trimGeo: mergeParts(trimGeos),
      rivetGeo: mergeParts(rivetGeos),
      crystalGroup,
      crystalGeo,
      coreGeo: coreBody,
    }
  }

  // --- Mantle ---
  const body = new THREE.Group()
  body.position.y = 1.22
  body.name = 'Mantel Gurtorg'
  root.add(body)
  add(body, createMantleGeo(), coral)

  // Compact riveted crown plate + crystal
  const crown = buildCrownArmor()
  add(body, crown.plateGeo, plateMat)
  add(body, crown.trimGeo, navy)
  add(body, crown.rivetGeo, steel)
  body.add(crown.crystalGroup)
  add(crown.crystalGroup, crown.crystalGeo, accent)
  add(crown.crystalGroup, crown.coreGeo, glow)

  // --- Face ---
  // Right eye (-X, viewer's left): ornate brass steampunk monocular with cyan lens, dual gears, and copper wire.
  const monoDir = new THREE.Vector3(-0.42, 0.02, 0.91).normalize()
  const monoSurface = deformMantle(monoDir.x, monoDir.y, monoDir.z)
  const monoEye = new THREE.Group()
  monoEye.position.copy(monoSurface)
  monoEye.lookAt(monoSurface.clone().add(monoDir))
  body.add(monoEye)

  const monoCoral = makeTransformed(new THREE.CylinderGeometry(0.21, 0.23, 0.07, 28), [0, 0, 0.01], [Math.PI / 2, 0, 0])
  add(monoEye, monoCoral, coralDeep)

  const monoNavyGeos: THREE.BufferGeometry[] = [
    makeTransformed(new THREE.CylinderGeometry(0.18, 0.19, 0.13, 28), [0, 0, 0.06], [Math.PI / 2, 0, 0]),
    makeTransformed(new THREE.TorusGeometry(0.155, 0.018, 12, 28), [0, 0, 0.155]),
    makeTransformed(new THREE.CylinderGeometry(0.042, 0.042, 0.065, 16), [-0.17, 0.21, 0.08], [Math.PI / 2, 0, 0]),
    makeTransformed(new THREE.CylinderGeometry(0.028, 0.028, 0.065, 14), [-0.25, 0.08, 0.07], [Math.PI / 2, 0, 0]),
  ]
  add(monoEye, mergeParts(monoNavyGeos), navy)

  const wireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, -0.19, 0.10),
    new THREE.Vector3(-0.15, -0.25, 0.06),
    new THREE.Vector3(-0.19, -0.18, 0.0),
    new THREE.Vector3(-0.14, -0.12, -0.04),
  ])
  const monoGoldGeos: THREE.BufferGeometry[] = [
    makeTransformed(new THREE.CylinderGeometry(0.21, 0.20, 0.12, 28), [0, 0, 0.085], [Math.PI / 2, 0, 0]),
    makeTransformed(new THREE.CylinderGeometry(0.10, 0.10, 0.05, 24), [-0.17, 0.21, 0.08], [Math.PI / 2, 0, 0]),
    makeTransformed(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 20), [-0.25, 0.08, 0.07], [Math.PI / 2, 0, 0]),
    makeTransformed(new RoundedBoxGeometry(0.09, 0.06, 0.06, 3, 0.015), [0.16, 0.16, 0.09], [0, 0, -0.7]),
    new THREE.TubeGeometry(wireCurve, 20, 0.018, 12, false),
  ]
  add(monoEye, mergeParts(monoGoldGeos), gold)

  const monoTipGeos: THREE.BufferGeometry[] = [
    makeTransformed(new THREE.TorusGeometry(0.195, 0.036, 14, 28), [0, 0, 0.145]),
  ]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    monoTipGeos.push(makeTransformed(
      new RoundedBoxGeometry(0.045, 0.045, 0.048, 2, 0.009),
      [-0.17 + Math.cos(a) * 0.115, 0.21 + Math.sin(a) * 0.115, 0.08],
      [0, 0, a],
    ))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    monoTipGeos.push(makeTransformed(
      new RoundedBoxGeometry(0.036, 0.036, 0.048, 2, 0.008),
      [-0.25 + Math.cos(a) * 0.078, 0.08 + Math.sin(a) * 0.078, 0.07],
      [0, 0, a],
    ))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    monoTipGeos.push(makeTransformed(
      new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10),
      [Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0.175],
      [Math.PI / 2, 0, 0],
    ))
  }
  add(monoEye, mergeParts(monoTipGeos), goldTip)

  add(monoEye, makeTransformed(new THREE.SphereGeometry(0.155, 28, 18), [0, 0, 0.135], [0, 0, 0], [1, 1, 0.42]), lensMat)
  const monoSpec = mergeParts([
    makeTransformed(new THREE.SphereGeometry(0.038, 14, 10), [-0.052, 0.055, 0.192], [0, 0, 0], [1.2, 0.85, 0.5]),
    makeTransformed(new THREE.SphereGeometry(0.018, 12, 8), [0.045, -0.045, 0.19], [0, 0, 0], [1, 1, 0.5]),
  ])
  add(monoEye, monoSpec, white)

  // Left eye (+X, viewer's right): big glossy dark-brown eye with white rim crescent & crisp highlights.
  const orgDir = new THREE.Vector3(0.36, -0.03, 0.93).normalize()
  const orgSurface = deformMantle(orgDir.x, orgDir.y, orgDir.z)
  const organicEye = new THREE.Group()
  organicEye.position.copy(orgSurface).addScaledVector(orgDir, -0.015)
  organicEye.lookAt(orgSurface.clone().add(orgDir))
  body.add(organicEye)

  const orgWhite = mergeParts([
    makeTransformed(new THREE.SphereGeometry(0.205, 28, 20), [0.01, 0, 0.01], [0, 0, 0], [1.0, 1.08, 0.44]),
    makeTransformed(new THREE.SphereGeometry(0.052, 14, 10), [-0.06, 0.065, 0.125], [0, 0, 0], [1, 1, 0.55]),
    makeTransformed(new THREE.SphereGeometry(0.02, 12, 8), [0.05, -0.05, 0.125], [0, 0, 0], [1, 1, 0.55]),
  ])
  add(organicEye, orgWhite, white)
  add(organicEye, makeTransformed(new THREE.SphereGeometry(0.172, 28, 20), [-0.014, 0.005, 0.035], [0, 0, 0], [1.0, 1.06, 0.52]), dark)

  // Cute small curved smile tucked right below/between the eyes.
  const smilePts: THREE.Vector3[] = []
  for (let i = 0; i <= 8; i++) {
    const u = -1 + (2 * i) / 8
    const sd = new THREE.Vector3(0.115 * u, -0.22 - 0.065 * (1 - u * u), 0.96).normalize()
    smilePts.push(deformMantle(sd.x, sd.y, sd.z).addScaledVector(sd, 0.015))
  }
  const smileGeo = mergeParts([
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smilePts), 20, 0.018, 12, false),
    makeTransformed(new THREE.SphereGeometry(0.018, 12, 8), [smilePts[0].x, smilePts[0].y, smilePts[0].z]),
    makeTransformed(new THREE.SphereGeometry(0.018, 12, 8), [smilePts[8].x, smilePts[8].y, smilePts[8].z]),
  ])
  add(body, smileGeo, coralDeep)

  // --- Organic Coral Tentacles (6) with warm cream-ochre suction cups ---
  interface Arm {
    group: THREE.Group
    rest: THREE.Euler
    side: number
    index: number
  }
  const arms: Arm[] = []
  const armAngles = [0.40, 1.75, 2.55, -0.40, -1.75, -2.55]

  armAngles.forEach((angle, index) => {
    const side = angle > 0 ? 1 : -1
    const isFront = Math.abs(angle) < 1
    const group = new THREE.Group()
    group.position.set(Math.sin(angle) * 0.56, 0.795, Math.cos(angle) * 0.52)
    group.rotation.y = angle
    root.add(group)

    const reach = isFront ? 1.0 : 1.06
    const sway = isFront ? side * 0.16 : side * -0.14
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.06, -0.04),
      new THREE.Vector3(sway * 0.2, -0.28, 0.30 * reach),
      new THREE.Vector3(sway * 0.5, -0.58, 0.66 * reach),
      new THREE.Vector3(sway * 0.9, -0.62, 1.02 * reach),
      new THREE.Vector3(sway * 0.85, -0.47, 1.28 * reach),
      new THREE.Vector3(sway * 0.45, -0.26, 1.34 * reach),
    ])

    const segs = 20
    const radial = 16
    const frames = curve.computeFrenetFrames(segs, false)
    const positions: number[] = []
    const indices: number[] = []
    const radiusAtU = (u: number) => 0.21 * (1 - 0.72 * Math.pow(u, 0.9))

    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const p = curve.getPointAt(u)
      const r = radiusAtU(u)
      const N = frames.normals[i]
      const B = frames.binormals[i]
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2
        const cx = Math.cos(a)
        const sy = Math.sin(a)
        positions.push(p.x + r * (cx * N.x + sy * B.x), p.y + r * (cx * N.y + sy * B.y), p.z + r * (cx * N.z + sy * B.z))
      }
    }
    const tipBase = curve.getPointAt(1)
    const tipTan = curve.getTangentAt(1)
    const tipR = radiusAtU(1) * 0.62
    const tipMidPt = tipBase.clone().addScaledVector(tipTan, 0.022)
    const tipN = frames.normals[segs]
    const tipB = frames.binormals[segs]
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2
      const cx = Math.cos(a)
      const sy = Math.sin(a)
      positions.push(
        tipMidPt.x + tipR * (cx * tipN.x + sy * tipB.x),
        tipMidPt.y + tipR * (cx * tipN.y + sy * tipB.y),
        tipMidPt.z + tipR * (cx * tipN.z + sy * tipB.z),
      )
    }
    const endPt = tipBase.clone().addScaledVector(tipTan, 0.038)
    const tipIndex = (segs + 2) * radial
    positions.push(endPt.x, endPt.y, endPt.z)

    for (let i = 0; i <= segs; i++) {
      for (let j = 0; j < radial; j++) {
        const a0 = i * radial + j
        const a1 = i * radial + ((j + 1) % radial)
        const b0 = a0 + radial
        const b1 = a1 + radial
        indices.push(a0, b0, a1, a1, b0, b1)
      }
    }
    for (let j = 0; j < radial; j++) {
      const a0 = (segs + 1) * radial + j
      const a1 = (segs + 1) * radial + ((j + 1) % radial)
      indices.push(a0, tipIndex, a1)
    }

    const armGeo = new THREE.BufferGeometry()
    armGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    armGeo.setIndex(indices)
    armGeo.computeVertexNormals()
    add(group, armGeo, coral)

    // Warm cream-ochre suction cups along the underside & upturned curl.
    const suckerGeos: THREE.BufferGeometry[] = []
    for (let i = 0; i < 7; i++) {
      const u = 0.24 + i * 0.11
      const p = curve.getPointAt(u)
      const tVec = curve.getTangentAt(u)
      const r = radiusAtU(u)
      // Outward underside normal (rotates cleanly up along the curled tip)
      const down = new THREE.Vector3(0, -1, 0)
      const radialOut = down.clone().addScaledVector(tVec, -down.dot(tVec)).normalize()
      const sPos = p.clone().addScaledVector(radialOut, r * 0.88)
      const sQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), radialOut)
      const sEuler = new THREE.Euler().setFromQuaternion(sQuat)
      const sr = 0.068 - i * 0.0055
      suckerGeos.push(makeTransformed(
        new THREE.CylinderGeometry(sr, sr * 0.82, 0.032, 14),
        [sPos.x, sPos.y, sPos.z],
        [sEuler.x, sEuler.y, sEuler.z],
      ))
    }
    add(group, mergeParts(suckerGeos), sucker)
    arms.push({ group, rest: group.rotation.clone(), side, index })
  })

  // --- Articulated Yellow-Gold Mechanical Arms (2, emerging from lower sides) ---
  interface ClampArm {
    shoulder: THREE.Group
    elbow: THREE.Group
    wrist: THREE.Group
    nozzle: THREE.Group
    rest: { shoulder: THREE.Euler; elbow: THREE.Euler; wrist: THREE.Euler; nozzle: THREE.Euler }
    side: number
  }
  const clampArms: ClampArm[] = []

  function makeArmBlock(w: number, h: number, d: number, yCenter: number) {
    const bodyBox = makeTransformed(new RoundedBoxGeometry(w, h, d, 3, w * 0.2), [0, yCenter, 0])
    const plateBox = makeTransformed(new RoundedBoxGeometry(w * 0.62, h * 0.64, d + 0.035, 3, 0.02), [0, yCenter, 0])
    const rivets: THREE.BufferGeometry[] = []
    for (const rx of [-w * 0.28, w * 0.28]) {
      for (const ry of [yCenter - h * 0.34, yCenter + h * 0.34]) {
        for (const rz of [-d * 0.5, d * 0.5]) {
          rivets.push(makeTransformed(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), [rx, ry, rz], [Math.PI / 2, 0, 0]))
        }
      }
    }
    return { bodyBox, plateBox, rivets }
  }

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group()
    shoulder.rotation.order = 'YXZ'
    shoulder.position.set(side * 0.66, 0.74, 0.26)
    shoulder.rotation.set(0.06, side * -0.28, side * -1.88)
    root.add(shoulder)

    const upper = makeArmBlock(0.22, 0.38, 0.22, 0.24)
    add(shoulder, new THREE.SphereGeometry(0.155, 22, 16), navy)
    add(shoulder, upper.bodyBox, gold)
    add(shoulder, upper.plateBox, goldTip)
    add(shoulder, mergeParts(upper.rivets), steel)

    // Lower elbow joint (dark-slate + teal circular hinge)
    const elbow = new THREE.Group()
    elbow.position.y = 0.45
    elbow.rotation.set(0.08, 0, side * 1.56)
    shoulder.add(elbow)

    const forearm = makeArmBlock(0.21, 0.42, 0.21, 0.25)
    add(elbow, makeTransformed(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), navy)
    add(elbow, makeTransformed(new THREE.CylinderGeometry(0.078, 0.078, 0.30, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), teal)
    add(elbow, forearm.bodyBox, gold)
    add(elbow, forearm.plateBox, goldTip)
    add(elbow, mergeParts(forearm.rivets), steel)

    // Upper wrist joint
    const wrist = new THREE.Group()
    wrist.position.y = 0.48
    wrist.rotation.set(0.12, 0, side * -0.46)
    elbow.add(wrist)

    const link = makeArmBlock(0.17, 0.26, 0.17, 0.16)
    add(wrist, makeTransformed(new THREE.CylinderGeometry(0.115, 0.115, 0.24, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), navy)
    add(wrist, makeTransformed(new THREE.CylinderGeometry(0.068, 0.068, 0.26, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), teal)
    add(wrist, link.bodyBox, gold)
    add(wrist, link.plateBox, goldTip)

    // Flared brass suction/nozzle tip
    const nozzle = new THREE.Group()
    nozzle.position.y = 0.31
    nozzle.rotation.set(0.18, 0, side * -0.58)
    wrist.add(nozzle)

    add(nozzle, mergeParts([
      makeTransformed(new THREE.CylinderGeometry(0.095, 0.095, 0.20, 20), [0, 0, 0], [Math.PI / 2, 0, 0]),
      makeTransformed(new THREE.CylinderGeometry(0.125, 0.06, 0.06, 20), [0, 0.215, 0]),
    ]), navy)
    add(nozzle, makeTransformed(new THREE.CylinderGeometry(0.056, 0.056, 0.22, 20), [0, 0, 0], [Math.PI / 2, 0, 0]), teal)
    add(nozzle, mergeParts([
      makeTransformed(new THREE.CylinderGeometry(0.085, 0.075, 0.08, 20), [0, 0.08, 0]),
      makeTransformed(new THREE.CylinderGeometry(0.15, 0.085, 0.14, 20, 1, true), [0, 0.18, 0]),
    ]), gold)
    add(nozzle, makeTransformed(new THREE.TorusGeometry(0.145, 0.028, 12, 24), [0, 0.25, 0], [Math.PI / 2, 0, 0]), goldTip)

    clampArms.push({
      shoulder,
      elbow,
      wrist,
      nozzle,
      rest: {
        shoulder: shoulder.rotation.clone(),
        elbow: elbow.rotation.clone(),
        wrist: wrist.rotation.clone(),
        nozzle: nozzle.rotation.clone(),
      },
      side,
    })
  }

  const rest = {
    bodyY: body.position.y,
    bodyRot: body.rotation.clone(),
    monoEye: monoEye.rotation.clone(),
    organicEye: organicEye.rotation.clone(),
  }

  function pose(mode: string, time: number) {
    const t = time
    const crawling = mode === 'crawl'
    const grab = mode === 'grab' || mode === 'greet'
    const bob = crawling ? Math.abs(Math.sin(t * 5.2)) * 0.045
      : grab ? Math.abs(Math.sin(t * 4.0)) * 0.035
        : Math.sin(t * 1.5) * 0.022

    body.position.y = rest.bodyY + bob
    body.rotation.copy(rest.bodyRot)
    body.rotation.z = crawling ? Math.sin(t * 5.2) * 0.035
      : mode === 'greet' ? Math.sin(t * 2.2) * 0.065
        : Math.sin(t * 1.2) * 0.012
    body.rotation.x = mode === 'grab' ? -0.05 : mode === 'greet' ? 0.05 : 0
    body.rotation.y = mode === 'greet' ? Math.sin(t * 1.4) * 0.12
      : mode === 'grab' ? Math.sin(t * 1.6) * 0.06 : 0

    for (const arm of arms) {
      arm.group.rotation.copy(arm.rest)
      const phase = arm.index * 0.9 + (arm.side > 0 ? Math.PI : 0)
      const wave = crawling ? Math.sin(t * 5.2 + phase) * 0.18 : Math.sin(t * 1.6 + phase) * 0.045
      arm.group.rotation.x = arm.rest.x + wave
      arm.group.rotation.y = arm.rest.y + Math.sin(t * 1.3 + phase) * 0.045
    }

    for (const arm of clampArms) {
      arm.shoulder.rotation.copy(arm.rest.shoulder)
      arm.elbow.rotation.copy(arm.rest.elbow)
      arm.wrist.rotation.copy(arm.rest.wrist)
      arm.nozzle.rotation.copy(arm.rest.nozzle)
      const s = arm.side
      if (mode === 'grab') {
        arm.shoulder.rotation.y = arm.rest.shoulder.y - s * 0.55 + Math.sin(t * 3.2) * 0.12
        arm.elbow.rotation.z = arm.rest.elbow.z - s * 0.35
        arm.nozzle.scale.setScalar(0.95 + Math.abs(Math.sin(t * 4.5)) * 0.18)
      } else if (mode === 'greet' && s > 0) {
        arm.shoulder.rotation.z = arm.rest.shoulder.z + 0.45
        arm.elbow.rotation.z = arm.rest.elbow.z - 0.35 + Math.sin(t * 6.0) * 0.22
        arm.wrist.rotation.z = arm.rest.wrist.z + Math.sin(t * 6.0 + 0.6) * 0.2
        arm.nozzle.scale.setScalar(1)
      } else {
        // Subtle natural asymmetry matching the reference silhouette in still/crawl
        arm.shoulder.rotation.y = arm.rest.shoulder.y + (s > 0 ? -0.14 : 0.04) + Math.sin(t * (crawling ? 5.2 : 1.5) + s) * 0.06
        arm.wrist.rotation.z = arm.rest.wrist.z + (s > 0 ? -0.22 : 0.08)
        arm.nozzle.scale.setScalar(1)
      }
    }

    organicEye.rotation.copy(rest.organicEye)
    monoEye.rotation.copy(rest.monoEye)
    organicEye.rotation.y += mode === 'greet' ? Math.sin(t * 1.4) * 0.14 : Math.sin(t * 0.7) * 0.07
    monoEye.rotation.y += mode === 'greet' ? Math.sin(t * 1.4) * 0.09 : Math.sin(t * 0.7 + 1) * 0.05
    const blinkPhase = t % 5.6
    const blink = Math.min(1, Math.min(Math.abs(blinkPhase - 1.8), Math.abs(blinkPhase - 4.4)) * 9)
    organicEye.scale.y = 0.25 + 0.75 * blink

    accent.emissiveIntensity = 0.75 + Math.sin(t * (mode === 'grab' ? 6 : 2.2)) * 0.25
    lensMat.emissiveIntensity = 0.48 + Math.sin(t * 2.6) * 0.12
  }

  function style(options: GurtorgStyle) {
    coral.color.set(options.body ?? '#e66654')
    coralDeep.color.set(options.body ?? '#e66654').multiplyScalar(0.78)
    plateMat.color.set(options.metal ?? '#ece4cf')
    gold.color.set(options.accent ?? '#dca030')
    goldTip.color.set(options.accent ?? '#f0b844').lerp(new THREE.Color(0xfff0b8), 0.25)
    const glowHex = options.crystal ?? '#4fe0d2'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
    glow.color.set(glowHex).lerp(new THREE.Color(0xffffff), 0.5)
    glow.emissive.set(glowHex)
    lensMat.color.set(glowHex).multiplyScalar(0.85)
    lensMat.emissive.set(glowHex).multiplyScalar(0.45)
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

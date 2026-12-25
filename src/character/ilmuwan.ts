import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface IlmuwanStyle {
  coat?: string
  shirt?: string
  accent?: string
  shoes?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.62, metalness = 0.02) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

// Smooth sculpted tapered hair lock (wide seamless base at y = 0, soft rounded tip at y = 1).
function createCurvedTuft(bend: number, flatZ: number) {
  const segsY = 14
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= segsY; i++) {
    const t = i / segsY
    // Wide base blending into hair cap, gentle belly, smooth tapered tip
    const r = t === 1 ? 0.001 : Math.pow(1 - t, 0.68) * (1 + 0.14 * Math.sin(t * Math.PI))
    profile.push(new THREE.Vector2(Math.max(0.001, r), t))
  }
  const geo = new THREE.LatheGeometry(profile, 14)
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = THREE.MathUtils.clamp(pos.getY(i), 0, 1)
    const z = pos.getZ(i)
    pos.setXYZ(i, x, y, z * flatZ + bend * y * y)
  }
  geo.computeVertexNormals()
  return geo
}

// Solid A-line open lab coat shell with front opening and back hem vent notch.
function createOpenCoatGeometry() {
  const phi0 = 0.36
  const phi1 = Math.PI * 2 - 0.36
  const uSegs = 30
  const profile: [number, number, number][] = [
    [0.50, 0.365, 0.275],
    [0.64, 0.354, 0.268],
    [0.84, 0.338, 0.256],
    [1.04, 0.320, 0.242],
    [1.20, 0.296, 0.224],
    [1.30, 0.264, 0.200],
    [1.34, 0.215, 0.168],
  ]
  const wall = 0.032
  const nRings = profile.length
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []

  for (const isInner of [false, true]) {
    for (let j = 0; j < nRings; j++) {
      const [baseY, baseRx, baseRz] = profile[j]
      const rx = isInner ? baseRx - wall : baseRx
      const rz = isInner ? baseRz - wall : baseRz
      for (let i = 0; i <= uSegs; i++) {
        const phi = THREE.MathUtils.lerp(phi0, phi1, i / uSegs)
        let y = baseY
        if (j === 0) {
          const dBack = Math.abs(phi - Math.PI)
          if (dBack < 0.19) y += 0.11 * (1 - dBack / 0.19)
        }
        positions.push(rx * Math.sin(phi), y, rz * Math.cos(phi))
      }
    }
  }

  const ringStride = cols
  const innerOffset = nRings * ringStride
  const outer = (i: number, j: number) => j * ringStride + i
  const inner = (i: number, j: number) => innerOffset + j * ringStride + i

  for (let j = 0; j < nRings - 1; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = outer(i, j), b = outer(i + 1, j), c = outer(i + 1, j + 1), d = outer(i, j + 1)
      indices.push(a, b, c, a, c, d)
      const ia = inner(i, j), ib = inner(i + 1, j), ic = inner(i + 1, j + 1), id = inner(i, j + 1)
      indices.push(ia, ic, ib, ia, id, ic)
    }
  }

  // Bottom hem cap & top collar cap.
  for (let i = 0; i < uSegs; i++) {
    indices.push(outer(i, 0), inner(i, 0), inner(i + 1, 0), outer(i, 0), inner(i + 1, 0), outer(i + 1, 0))
    const t = nRings - 1
    indices.push(outer(i, t), outer(i + 1, t), inner(i + 1, t), outer(i, t), inner(i + 1, t), inner(i, t))
  }

  // Left and right front opening edges.
  for (let j = 0; j < nRings - 1; j++) {
    indices.push(outer(0, j), outer(0, j + 1), inner(0, j + 1), outer(0, j), inner(0, j + 1), inner(0, j))
    indices.push(outer(uSegs, j), inner(uSegs, j), inner(uSegs, j + 1), outer(uSegs, j), inner(uSegs, j + 1), outer(uSegs, j + 1))
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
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

// Chibi Ilmuwan Laut: large round head (~42%), fluffy spiky dark-brown hair,
// goggles resting snugly on forehead hair, open white A-line lab coat over
// recessed teal shirt, navy shorts, teal socks, and coral-red sneakers.
export function createIlmuwan() {
  const root = new THREE.Group()
  root.name = 'Ilmuwan Laut'
  const rig = new THREE.Group()
  rig.name = 'Rig'
  root.add(rig)

  const coatMat = finish('Jas', 0xf5f2ea, 0.68)
  const shirtMat = finish('Kaus', 0x3ba6a3, 0.66)
  const hairMat = finish('Rambut', 0x4c4340, 0.72)
  const skinMat = finish('Kulit', 0xfdc8a2, 0.66)
  const skinDeepMat = finish('Telinga Dalam', 0xefa980, 0.68)
  const blushMat = finish('Pipi', 0xf4a28b, 0.74)
  const navyMat = finish('Celana', 0x243b5e, 0.68)
  const shoeMat = finish('Sepatu', 0xe86b59, 0.54)
  const strapMat = finish('Tali', 0x7b583a, 0.62)
  const metalMat = finish('Rangka', 0xc8cfd3, 0.28, 0.38)
  const whiteMat = finish('Putih', 0xffffff, 0.22)
  const darkMat = finish('Gelap', 0x2a1e1a, 0.18, 0.04)
  const penMat = finish('Pena', 0xd94b3b, 0.46)
  const accentMat = finish('Lensa', 0x8be9e6, 0.14, 0.06)
  accentMat.emissive.setHex(0x45c8c4)
  accentMat.emissiveIntensity = 0.28

  const ball = new THREE.SphereGeometry(1, 36, 26)
  const roundTuft = createCurvedTuft(0.32, 0.92)
  const flatTuft = createCurvedTuft(0.24, 0.66)

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }
  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point, rotation: Point = [0, 0, 0]) {
    const mesh = add(parent, ball, material, at)
    mesh.scale.set(...radii)
    mesh.rotation.set(...rotation)
    return mesh
  }
  function block(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, radius = 0.04, rotation: Point = [0, 0, 0]) {
    const r = Math.min(radius, Math.min(size[0], size[1], size[2]) * 0.48)
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 3, r), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  // --- Legs and coral-red sneakers ---
  const legs: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const legSrc = new THREE.Group()
    legSrc.name = side > 0 ? 'LegL' : 'LegR'
    legSrc.position.set(side * 0.155, 0.56, 0)

    // Navy shorts leg.
    add(legSrc, new THREE.CylinderGeometry(0.132, 0.144, 0.24, 18), navyMat, [0, -0.11, 0])
    // Short exposed leg above sock.
    add(legSrc, new THREE.CylinderGeometry(0.088, 0.084, 0.11, 16), skinMat, [0, -0.26, 0])
    // Teal sock + ribbed cuff.
    add(legSrc, new THREE.CylinderGeometry(0.094, 0.092, 0.14, 16), shirtMat, [0, -0.35, 0])
    add(legSrc, new THREE.CylinderGeometry(0.103, 0.101, 0.04, 16), shirtMat, [0, -0.295, 0])

    // Coral-red sneaker: teal outsole, rounded coral upper + toe cap, white tongue & laces.
    block(legSrc, shirtMat, [0, -0.535, 0.052], [0.235, 0.05, 0.36], 0.024)
    block(legSrc, shoeMat, [0, -0.455, 0.032], [0.215, 0.125, 0.29], 0.06)
    oval(legSrc, shoeMat, [0, -0.465, 0.14], [0.108, 0.068, 0.105])
    oval(legSrc, whiteMat, [0, -0.405, 0.075], [0.062, 0.032, 0.042], [-0.45, 0, 0])
    block(legSrc, whiteMat, [0, -0.415, 0.122], [0.11, 0.022, 0.026], 0.01, [0.32, 0, 0])
    block(legSrc, whiteMat, [0, -0.435, 0.158], [0.115, 0.022, 0.026], 0.01, [0.36, 0, 0])

    const leg = batchJoint(legSrc)
    rig.add(leg)
    legs.push({ group: leg, side, rest: leg.rotation.clone() })
  }

  // --- Torso: recessed teal shirt, navy waist, open A-line white lab coat ---
  const torsoSrc = new THREE.Group()
  torsoSrc.name = 'Badan'

  // Neck + recessed teal shirt + navy shorts pelvis bridge.
  add(torsoSrc, new THREE.CylinderGeometry(0.125, 0.145, 0.14, 16), skinMat, [0, 1.37, 0])
  const shirtProfile = [
    [0, 0.56], [0.25, 0.56], [0.26, 0.85], [0.25, 1.18], [0.21, 1.30], [0.145, 1.34], [0, 1.34],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const shirt = add(torsoSrc, new THREE.LatheGeometry(shirtProfile, 28), shirtMat)
  shirt.scale.z = 0.78
  block(torsoSrc, navyMat, [0, 0.56, 0.01], [0.46, 0.16, 0.34], 0.075)

  // Tailored open white lab coat with back vent notch.
  add(torsoSrc, createOpenCoatGeometry(), coatMat)

  // Back/side collar wrap.
  const collarArc = new THREE.TorusGeometry(0.20, 0.048, 10, 24, Math.PI * 1.48)
  const collar = add(torsoSrc, collarArc, coatMat, [0, 1.325, -0.01])
  collar.rotation.set(Math.PI / 2 - 0.12, 0, Math.PI * 0.76)

  // Folded front lapels (extruded flat-beveled triangles along upper chest opening).
  for (const side of [-1, 1]) {
    const lapelShape = new THREE.Shape()
    lapelShape.moveTo(0, 0)
    lapelShape.lineTo(side * 0.095, 0.18)
    lapelShape.lineTo(side * 0.01, 0.25)
    lapelShape.lineTo(side * -0.02, 0.09)
    lapelShape.closePath()
    const lapelGeo = new THREE.ExtrudeGeometry(lapelShape, {
      depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2,
    })
    const lapel = add(torsoSrc, lapelGeo, coatMat, [side * 0.105, 1.06, 0.215])
    lapel.rotation.set(-0.22, side * 0.34, side * -0.06)
  }

  // Two lower side patch pockets.
  for (const side of [-1, 1]) {
    block(torsoSrc, coatMat, [side * 0.218, 0.68, 0.225], [0.135, 0.145, 0.04], 0.018, [-0.08, side * 0.44, 0])
  }

  // Left chest pocket (character's left = +X) with red pen and silver clip.
  block(torsoSrc, coatMat, [0.19, 1.04, 0.215], [0.105, 0.125, 0.036], 0.016, [-0.14, 0.42, 0])
  block(torsoSrc, penMat, [0.198, 1.11, 0.22], [0.022, 0.085, 0.022], 0.009, [-0.14, 0.42, 0])
  block(torsoSrc, metalMat, [0.205, 1.125, 0.232], [0.01, 0.05, 0.01], 0.003, [-0.14, 0.42, 0])

  rig.add(batchJoint(torsoSrc))

  // --- Arms with rolled-up sleeve cuffs & cute stubby fingers ---
  const arms: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const armSrc = new THREE.Group()
    armSrc.name = side > 0 ? 'ArmL' : 'ArmR'
    armSrc.position.set(side * 0.285, 1.23, 0)
    const rest = new THREE.Euler(0, 0, side * 0.34)
    armSrc.rotation.copy(rest)

    // Upper sleeve + rolled cuff + hand + thumb + 4 stubby rounded fingers.
    add(armSrc, new THREE.CylinderGeometry(0.095, 0.114, 0.41, 24), coatMat, [0, -0.215, 0])
    oval(armSrc, coatMat, [0, -0.02, 0], [0.096, 0.096, 0.096])
    add(armSrc, new THREE.CylinderGeometry(0.122, 0.120, 0.088, 24), coatMat, [0, -0.425, 0])
    add(armSrc, new THREE.TorusGeometry(0.112, 0.016, 10, 24), coatMat, [0, -0.385, 0]).rotation.x = Math.PI / 2
    add(armSrc, new THREE.CylinderGeometry(0.068, 0.072, 0.075, 18), skinMat, [0, -0.495, 0])
    oval(armSrc, skinMat, [0, -0.555, 0], [0.078, 0.076, 0.062])
    // Thumb on inner side + 3 rounded finger nubs along bottom of palm
    oval(armSrc, skinMat, [-side * 0.068, -0.545, 0.026], [0.026, 0.044, 0.026], [0.15, 0, side * -0.42])
    for (const [fx, fy, fz] of [[-0.036, -0.625, 0.012], [0.0, -0.635, 0.008], [0.036, -0.625, -0.004]] as Point[]) {
      oval(armSrc, skinMat, [side * fx, fy, fz], [0.023, 0.042, 0.023])
    }

    const arm = batchJoint(armSrc)
    rig.add(arm)
    arms.push({ group: arm, side, rest })
  }

  // --- Head, face, fluffy spiky hair & forehead goggles ---
  const headSrc = new THREE.Group()
  headSrc.name = 'Kepala'
  headSrc.position.set(0, 1.80, 0)

  // Large friendly rounded chibi head.
  oval(headSrc, skinMat, [0, 0, 0], [0.50, 0.44, 0.46])

  // Cute rounded ears with soft inner ear shadow.
  for (const side of [-1, 1]) {
    oval(headSrc, skinMat, [side * 0.495, -0.07, -0.02], [0.094, 0.125, 0.078], [0, side * -0.16, 0])
    oval(headSrc, skinDeepMat, [side * 0.505, -0.07, 0.014], [0.044, 0.068, 0.036], [0, side * -0.16, 0])
  }

  // Soft rosy cheek blush.
  for (const side of [-1, 1]) {
    oval(headSrc, blushMat, [side * 0.255, -0.125, 0.378], [0.068, 0.038, 0.018], [0.16, side * 0.52, 0])
  }

  // Glossy dark-brown oval eyes, crisp highlights, soft curved eyebrows.
  for (const side of [-1, 1]) {
    oval(headSrc, darkMat, [side * 0.165, -0.04, 0.434], [0.048, 0.068, 0.03], [0, side * 0.30, 0])
    oval(headSrc, whiteMat, [side * 0.165 - 0.014, -0.014, 0.456], [0.014, 0.018, 0.01], [0, side * 0.30, 0])
    const brow = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.105, 0.078, 0.444),
      new THREE.Vector3(side * 0.172, 0.100, 0.436),
      new THREE.Vector3(side * 0.232, 0.078, 0.408),
    )
    add(headSrc, new THREE.TubeGeometry(brow, 12, 0.013, 10), hairMat)
  }

  // Cute button nose + gentle curved smile.
  oval(headSrc, skinMat, [0, -0.088, 0.466], [0.036, 0.028, 0.034])
  const smile = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.076, -0.15, 0.434),
    new THREE.Vector3(0, -0.20, 0.452),
    new THREE.Vector3(0.076, -0.15, 0.434),
  )
  add(headSrc, new THREE.TubeGeometry(smile, 18, 0.010, 10), darkMat)

  // --- Soft rounded vinyl-style dark-brown hair (full cap + sculpted curved locks) ---
  oval(headSrc, hairMat, [0, 0.08, -0.06], [0.545, 0.48, 0.50])
  oval(headSrc, hairMat, [0, -0.18, -0.20], [0.47, 0.26, 0.32])

  function tuft(geo: THREE.BufferGeometry, at: Point, rotation: Point, scale: Point) {
    const mesh = add(headSrc, geo, hairMat, at)
    mesh.rotation.set(...rotation)
    mesh.scale.set(...scale)
    return mesh
  }

  // Sideburns gently framing the ears.
  for (const side of [-1, 1]) {
    tuft(flatTuft, [side * 0.46, 0.05, 0.07], [2.95, side * 0.32, side * 0.16], [0.08, 0.20, 0.08])
  }

  // Soft layered forehead bangs sweeping cleanly under the goggles.
  tuft(flatTuft, [-0.15, 0.25, 0.32], [2.46, -0.22, 0.34], [0.115, 0.22, 0.085])
  tuft(flatTuft, [0.02, 0.25, 0.33], [2.50, 0.10, -0.24], [0.12, 0.21, 0.085])
  tuft(flatTuft, [0.21, 0.23, 0.30], [2.42, 0.38, -0.42], [0.105, 0.19, 0.08])
  tuft(flatTuft, [-0.30, 0.21, 0.26], [2.38, -0.48, 0.44], [0.095, 0.18, 0.08])

  // Soft curved crown cowlicks (wide seamless base into hair cap).
  tuft(roundTuft, [0.10, 0.40, -0.02], [-0.26, 0.32, -0.30], [0.15, 0.28, 0.15])
  tuft(roundTuft, [-0.14, 0.39, -0.01], [-0.16, -0.36, 0.34], [0.145, 0.25, 0.145])
  tuft(roundTuft, [0.0, 0.39, -0.18], [-0.62, 0.08, 0.05], [0.16, 0.26, 0.16])
  tuft(roundTuft, [-0.26, 0.34, -0.16], [-0.50, -0.45, 0.56], [0.14, 0.25, 0.14])
  tuft(roundTuft, [0.26, 0.34, -0.16], [-0.50, 0.45, -0.56], [0.14, 0.25, 0.14])
  tuft(roundTuft, [0.0, 0.28, -0.36], [-1.12, 0, 0], [0.15, 0.25, 0.15])

  // Soft side temple/ear-back locks.
  for (const side of [-1, 1]) {
    tuft(roundTuft, [side * 0.40, 0.24, 0.02], [0.08, side * 0.2, side * -1.08], [0.135, 0.24, 0.135])
    tuft(roundTuft, [side * 0.41, 0.10, -0.14], [-0.28, side * -0.28, side * -1.28], [0.135, 0.23, 0.135])
    tuft(roundTuft, [side * 0.34, -0.06, -0.30], [-1.22, side * -0.5, side * -0.62], [0.125, 0.22, 0.125])
  }

  // Soft nape locks along the back hairline.
  tuft(flatTuft, [-0.28, -0.23, -0.32], [-2.55, -0.35, 0.32], [0.11, 0.19, 0.10])
  tuft(flatTuft, [-0.11, -0.26, -0.38], [-2.62, -0.14, 0.12], [0.115, 0.20, 0.105])
  tuft(flatTuft, [0.06, -0.27, -0.39], [-2.65, 0.10, -0.08], [0.115, 0.21, 0.105])
  tuft(flatTuft, [0.23, -0.24, -0.35], [-2.58, 0.30, -0.30], [0.11, 0.19, 0.10])

  // --- Chunky smooth silver goggles + thick brown leather strap ---
  const strap = add(headSrc, new THREE.TorusGeometry(1, 0.044, 12, 48), strapMat, [0, 0.135, -0.06])
  strap.scale.set(0.556, 0.502, 1.38)
  strap.rotation.x = Math.PI / 2 - 0.26

  const cupProfile = [
    [0.0, -0.03], [0.160, -0.03], [0.176, 0.0], [0.178, 0.038],
    [0.164, 0.058], [0.140, 0.058], [0.126, 0.038], [0.124, 0.016], [0.0, 0.016],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const cupGeo = new THREE.LatheGeometry(cupProfile, 32)
  cupGeo.rotateX(Math.PI / 2)

  for (const side of [-1, 1]) {
    const goggle = new THREE.Group()
    goggle.position.set(side * 0.192, 0.262, 0.368)
    goggle.rotation.set(-0.22, side * 0.22, 0)
    headSrc.add(goggle)

    add(goggle, cupGeo, metalMat)
    oval(goggle, accentMat, [0, 0, 0.028], [0.132, 0.132, 0.028])
    oval(goggle, whiteMat, [-0.046, 0.044, 0.050], [0.038, 0.018, 0.01], [0, 0, 0.65])
    block(headSrc, strapMat, [side * 0.415, 0.222, 0.24], [0.055, 0.09, 0.075], 0.02, [-0.26, side * 0.85, 0])
  }
  block(headSrc, strapMat, [0, 0.262, 0.412], [0.10, 0.048, 0.044], 0.016, [-0.22, 0, 0])
  block(headSrc, metalMat, [0, 0.262, 0.422], [0.11, 0.028, 0.030], 0.012, [-0.22, 0, 0])

  const head = batchJoint(headSrc)
  rig.add(head)

  // --- Pose ---
  const headRest = head.position.clone()
  function pose(mode: string, time: number) {
    const t = time
    rig.position.set(0, 0, 0)
    rig.rotation.set(0, 0, 0)
    head.position.copy(headRest)
    head.rotation.set(0, 0, 0)

    const moving = mode === 'walk' || mode === 'run'
    const run = mode === 'run'
    const stride = run ? 0.72 : mode === 'walk' ? 0.42 : 0
    const speed = run ? 11 : 7
    const swing = moving ? Math.sin(t * speed) * stride : 0
    const breath = Math.sin(t * 2.2)

    if (moving) {
      rig.position.y = Math.abs(swing) * 0.055
      rig.rotation.x = run ? 0.11 : 0.03
      head.rotation.x = (run ? -0.08 : -0.02) + Math.sin(t * speed * 2) * 0.025
      head.position.y = headRest.y + Math.abs(swing) * 0.012
    } else {
      rig.position.y = breath * 0.012
      head.position.y = headRest.y + breath * 0.006
    }

    if (mode === 'wave') {
      head.rotation.z = -0.1 + Math.sin(t * 2) * 0.03
      head.rotation.y = -0.08
    } else if (mode === 'still') {
      head.rotation.z = Math.sin(t * 1.1) * 0.015
    }

    legs.forEach(({ group, side, rest }) => {
      group.rotation.copy(rest)
      group.rotation.x = moving ? (side > 0 ? swing : -swing) : 0
      if (run) group.rotation.x *= 1.12
    })
    arms.forEach(({ group, side, rest }) => {
      group.rotation.copy(rest)
      group.rotation.x = moving ? (side > 0 ? -swing : swing) * 0.85 : 0
      if (run) {
        group.rotation.x = -0.35 + (side > 0 ? -swing : swing) * 0.9
        group.rotation.z += side * 0.2
      } else if (mode === 'still') {
        group.rotation.z += side * breath * 0.025
      }
      if (mode === 'wave' && side > 0) {
        group.rotation.z += 2.18 + Math.sin(t * 7) * 0.3
        group.rotation.x -= 0.12
        group.rotation.y = -0.25
      }
    })
  }

  function style(options: IlmuwanStyle) {
    coatMat.color.set(options.coat ?? '#f3f1ea')
    shirtMat.color.set(options.shirt ?? '#3aa5a3')
    shoeMat.color.set(options.shoes ?? '#e86a58')
    const glow = options.accent ?? '#8be9e6'
    accentMat.color.set(glow)
    accentMat.emissive.set(glow)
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

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface KaptenStyle {
  coat?: string
  cap?: string
  trim?: string
  boots?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.58, metalness = 0.02) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

// Smooth sculpted tapered hair lock (wide seamless base at y = 0, soft rounded tip at y = 1).
function createCurvedTuft(bend: number, flatZ: number) {
  const segsY = 12
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= segsY; i++) {
    const t = i / segsY
    const r = t === 1 ? 0.001 : Math.pow(1 - t, 0.65) * (1 + 0.14 * Math.sin(t * Math.PI))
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

// Closed A-line yellow raincoat shell with subtle front V-neck dip and tiny center hem arch.
function createClosedCoatGeometry() {
  const uSegs = 36
  const profile: [number, number, number][] = [
    [0.50, 0.368, 0.285],
    [0.64, 0.352, 0.272],
    [0.84, 0.330, 0.254],
    [1.04, 0.306, 0.236],
    [1.20, 0.278, 0.214],
    [1.30, 0.244, 0.188],
    [1.34, 0.195, 0.155],
  ]
  const nRings = profile.length
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []

  const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

  for (let j = 0; j < nRings; j++) {
    const [baseY, rx, rz] = profile[j]
    for (let i = 0; i <= uSegs; i++) {
      const phi = (i / uSegs) * Math.PI * 2
      const frontDist = Math.abs(wrapAngle(phi))
      let y = baseY
      if (j === 0) {
        y += 0.024 * Math.exp(-Math.pow(frontDist / 0.22, 2))
      } else if (j >= nRings - 2) {
        const weight = j === nRings - 1 ? 1.0 : 0.45
        y -= 0.048 * weight * Math.exp(-Math.pow(frontDist / 0.44, 2))
      }
      positions.push(rx * Math.sin(phi), y, rz * Math.cos(phi))
    }
  }

  for (let j = 0; j < nRings - 1; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = (j + 1) * cols + i + 1
      const d = (j + 1) * cols + i
      indices.push(a, b, c, a, c, d)
    }
  }

  // Bottom and top center fan caps to keep shell watertight.
  const botCenter = positions.length / 3
  positions.push(0, 0.50, 0)
  for (let i = 0; i < uSegs; i++) {
    indices.push(botCenter, i + 1, i)
  }

  const topCenter = positions.length / 3
  const topStart = (nRings - 1) * cols
  positions.push(0, 1.30, 0)
  for (let i = 0; i < uSegs; i++) {
    indices.push(topCenter, topStart + i, topStart + i + 1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Smooth rounded coral hem trim wrapping cleanly around the bottom edge of the raincoat.
function createHemTrimGeometry() {
  const uSegs = 36
  const vSegs = 14
  const rx = 0.369
  const rz = 0.286
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []
  const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

  for (let j = 0; j <= vSegs; j++) {
    const theta = (j / vSegs) * Math.PI * 2
    const dr = 0.017 * Math.cos(theta) - 0.002
    const dyBase = 0.028 * Math.sin(theta)
    for (let i = 0; i <= uSegs; i++) {
      const phi = (i / uSegs) * Math.PI * 2
      const frontDist = Math.abs(wrapAngle(phi))
      const notch = 0.024 * Math.exp(-Math.pow(frontDist / 0.22, 2))
      positions.push((rx + dr) * Math.sin(phi), 0.486 + dyBase + notch, (rz + dr) * Math.cos(phi))
    }
  }

  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = (j + 1) * cols + i + 1
      const d = (j + 1) * cols + i
      indices.push(a, c, b, a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Curved front visor brim for the captain's peaked cap.
function createVisorGeometry() {
  const uSegs = 28
  const vSegs = 14
  const phiMax = Math.PI * 0.47
  const rx = 0.518
  const rz = 0.490
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []

  // Cross-section loops around stadium profile in (t in [0..1], height).
  for (let j = 0; j <= vSegs; j++) {
    const alpha = (j / vSegs) * Math.PI * 2
    // Map alpha so t goes 0 -> 1 along top, wraps smooth tip, 1 -> 0 along bottom.
    const t = 0.5 - 0.5 * Math.cos(alpha)
    const thick = (0.021 - 0.008 * t) * Math.sin(alpha)
    for (let i = 0; i <= uSegs; i++) {
      const phi = THREE.MathUtils.lerp(-phiMax, phiMax, i / uSegs)
      const edge = Math.max(0, Math.cos(phi * 1.05))
      const reach = 0.215 * Math.pow(edge, 0.72)
      const ext = THREE.MathUtils.lerp(-0.02, reach, t)
      const slopeY = -0.052 * t * (0.45 + 0.55 * edge)
      positions.push((rx + ext) * Math.sin(phi), -0.036 + slopeY + thick, (rz + ext) * Math.cos(phi))
    }
  }

  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = (j + 1) * cols + i + 1
      const d = (j + 1) * cols + i
      indices.push(a, c, b, a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Sculpted plump half-mustache wing sweeping smoothly from center bridge to curled tip.
function createMustacheHalfGeometry(side: number) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.146, 0.448),
    new THREE.Vector3(side * 0.068, -0.163, 0.446),
    new THREE.Vector3(side * 0.140, -0.164, 0.428),
    new THREE.Vector3(side * 0.194, -0.142, 0.412),
    new THREE.Vector3(side * 0.216, -0.116, 0.404),
  ])

  const radiusAt = (t: number) => {
    if (t < 0.35) return THREE.MathUtils.lerp(0.033, 0.045, Math.sin((t / 0.35) * (Math.PI / 2)))
    return THREE.MathUtils.lerp(0.045, 0.008, Math.pow((t - 0.35) / 0.65, 1.15))
  }

  const steps = 22
  const radialSegs = 14
  const cols = radialSegs + 1
  const positions: number[] = []
  const indices: number[] = []
  const forward = new THREE.Vector3(0, 0, 1)

  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const pt = curve.getPoint(t)
    const tangent = curve.getTangent(t).normalize()
    const binormal = new THREE.Vector3().crossVectors(tangent, forward).normalize()
    const normal = new THREE.Vector3().crossVectors(binormal, tangent).normalize()
    const r = radiusAt(t)

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const offset = binormal.clone().multiplyScalar(ca * r).addScaledVector(normal, sa * r)
      positions.push(pt.x + offset.x, pt.y + offset.y, pt.z + offset.z)
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j
      const b = a + 1
      const c = (i + 1) * cols + j + 1
      const d = (i + 1) * cols + j
      indices.push(a, b, c, a, c, d)
    }
  }

  // Smooth rounded caps at start and tip.
  const startCenter = positions.length / 3
  const p0 = curve.getPoint(0)
  const t0 = curve.getTangent(0).normalize()
  positions.push(p0.x - t0.x * 0.015, p0.y - t0.y * 0.015, p0.z - t0.z * 0.015)
  for (let j = 0; j < radialSegs; j++) indices.push(startCenter, j + 1, j)

  const endCenter = positions.length / 3
  const p1 = curve.getPoint(1)
  const t1 = curve.getTangent(1).normalize()
  positions.push(p1.x + t1.x * 0.010, p1.y + t1.y * 0.010, p1.z + t1.z * 0.010)
  const endStart = steps * cols
  for (let j = 0; j < radialSegs; j++) indices.push(endCenter, endStart + j, endStart + j + 1)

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

// Chibi Kapten Pelabuhan: large round head (~42%), grey-brown hair under tilted navy
// captain's peaked cap with gold shield & chin-cord, plump handlebar mustache & rosy nose,
// yellow A-line raincoat with coral trim, draped back hood, drawstrings, and dark-slate boots.
export function createKapten() {
  const root = new THREE.Group()
  root.name = 'Kapten Pelabuhan'
  const rig = new THREE.Group()
  rig.name = 'Rig'
  root.add(rig)

  const coatMat = finish('Jas Hujan', 0xf5c542, 0.56)
  const trimMat = finish('Lis', 0xeb7562, 0.58)
  const capMat = finish('Topi', 0x3b5a78, 0.58)
  const capDarkMat = finish('Pita Topi', 0x293e54, 0.54)
  const goldMat = finish('Emas', 0xf0c040, 0.34, 0.22)
  const navyMat = finish('Celana', 0x324a68, 0.66)
  const bootsMat = finish('Sepatu Bot', 0x3f4f63, 0.48)
  const soleMat = finish('Sol', 0x6b5344, 0.64)
  const buttonMat = finish('Kancing', 0x3a4656, 0.42, 0.08)
  const cordMat = finish('Tali', 0xf2ead8, 0.66)
  const skinMat = finish('Kulit', 0xfdc8a2, 0.64)
  const skinDeepMat = finish('Telinga Dalam', 0xefa980, 0.68)
  const noseMat = finish('Hidung', 0xf29b82, 0.60)
  const blushMat = finish('Pipi', 0xf4a28b, 0.74)
  const hairMat = finish('Rambut', 0x7e756e, 0.70)
  const mustacheMat = finish('Kumis', 0x4a3730, 0.62)
  const darkMat = finish('Mata', 0x2a1e1a, 0.18, 0.04)
  const whiteMat = finish('Putih', 0xffffff, 0.20)

  const ball = new THREE.SphereGeometry(1, 36, 26)
  const flatTuft = createCurvedTuft(0.20, 0.70)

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

  // --- Legs: navy pants & chunky dark-slate rain boots with brown outsoles ---
  const legs: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const legSrc = new THREE.Group()
    legSrc.name = side > 0 ? 'LegL' : 'LegR'
    legSrc.position.set(side * 0.155, 0.56, 0)

    // Navy pants leg + soft rounded cuff tucking into boot shaft.
    add(legSrc, new THREE.CylinderGeometry(0.130, 0.122, 0.26, 20), navyMat, [0, -0.12, 0])
    add(legSrc, new THREE.TorusGeometry(0.114, 0.018, 10, 22), navyMat, [0, -0.245, 0]).rotation.x = Math.PI / 2

    // Dark-slate boot shaft + rolled top rim + rounded foot upper + toe cap.
    add(legSrc, new THREE.CylinderGeometry(0.112, 0.106, 0.21, 22), bootsMat, [0, -0.355, 0])
    add(legSrc, new THREE.TorusGeometry(0.108, 0.014, 10, 22), bootsMat, [0, -0.255, 0]).rotation.x = Math.PI / 2
    block(legSrc, bootsMat, [0, -0.465, 0.038], [0.218, 0.115, 0.295], 0.056)
    oval(legSrc, bootsMat, [0, -0.472, 0.145], [0.109, 0.068, 0.106])

    // Brown outsole.
    block(legSrc, soleMat, [0, -0.535, 0.054], [0.238, 0.048, 0.365], 0.023)

    const leg = batchJoint(legSrc)
    rig.add(leg)
    legs.push({ group: leg, side, rest: leg.rotation.clone() })
  }

  // --- Torso: closed yellow A-line raincoat, coral trim, hood, pockets, drawstrings, buttons ---
  const torsoSrc = new THREE.Group()
  torsoSrc.name = 'Badan'

  // Neck + navy collar peek at throat.
  add(torsoSrc, new THREE.CylinderGeometry(0.122, 0.142, 0.14, 16), skinMat, [0, 1.37, 0])
  add(torsoSrc, new THREE.CylinderGeometry(0.155, 0.185, 0.10, 20), navyMat, [0, 1.29, 0.015])

  // Closed yellow raincoat shell + coral bottom hem trim.
  add(torsoSrc, createClosedCoatGeometry(), coatMat)
  add(torsoSrc, createHemTrimGeometry(), trimMat)

  // Collar fold & coral inner hood lining peeking around the neckline.
  const collarRing = add(torsoSrc, new THREE.TorusGeometry(0.196, 0.046, 12, 28, Math.PI * 1.56), coatMat, [0, 1.322, -0.01])
  collarRing.rotation.set(Math.PI / 2 - 0.10, 0, Math.PI * 0.72)

  const liningRing = add(torsoSrc, new THREE.TorusGeometry(0.172, 0.032, 10, 24, Math.PI * 1.48), trimMat, [0, 1.330, -0.005])
  liningRing.rotation.set(Math.PI / 2 - 0.12, 0, Math.PI * 0.76)

  // Draped yellow hood folded neatly on the upper back.
  oval(torsoSrc, coatMat, [0, 1.20, -0.225], [0.235, 0.155, 0.135], [0.22, 0, 0])
  const hoodFold = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.215, 1.30, -0.08),
    new THREE.Vector3(0, 1.13, -0.35),
    new THREE.Vector3(0.215, 1.30, -0.08),
  )
  add(torsoSrc, new THREE.TubeGeometry(hoodFold, 22, 0.046, 12), coatMat)

  // Two cream drawstrings with coral aglet tips hanging from the front collar.
  for (const side of [-1, 1]) {
    const cord = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.098, 1.27, 0.160),
      new THREE.Vector3(side * 0.112, 1.17, 0.212),
      new THREE.Vector3(side * 0.114, 1.07, 0.225),
    )
    add(torsoSrc, new THREE.TubeGeometry(cord, 14, 0.011, 10), cordMat)
    add(torsoSrc, new THREE.CapsuleGeometry(0.016, 0.024, 6, 12), trimMat, [side * 0.114, 1.055, 0.226])
  }

  // Three large round dark-slate front buttons down the center.
  for (const [by, bz] of [[1.06, 0.234], [0.86, 0.256], [0.66, 0.274]] as [number, number][]) {
    oval(torsoSrc, buttonMat, [0, by, bz], [0.036, 0.036, 0.020])
  }

  // Two lower front-side patch pockets with coral pocket flaps.
  for (const side of [-1, 1]) {
    block(torsoSrc, coatMat, [side * 0.205, 0.65, 0.222], [0.132, 0.125, 0.040], 0.018, [-0.08, side * 0.44, 0])
    block(torsoSrc, trimMat, [side * 0.210, 0.715, 0.228], [0.140, 0.044, 0.046], 0.016, [-0.08, side * 0.44, 0])
  }

  rig.add(batchJoint(torsoSrc))

  // --- Arms: yellow sleeves, rolled coral cuffs & hands with thumb + 3 stubby fingers ---
  const arms: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const armSrc = new THREE.Group()
    armSrc.name = side > 0 ? 'ArmL' : 'ArmR'
    armSrc.position.set(side * 0.285, 1.23, 0)
    const rest = new THREE.Euler(0, 0, side * 0.34)
    armSrc.rotation.copy(rest)

    // Upper sleeve + shoulder dome + rolled coral cuff.
    add(armSrc, new THREE.CylinderGeometry(0.095, 0.112, 0.40, 24), coatMat, [0, -0.21, 0])
    oval(armSrc, coatMat, [0, -0.02, 0], [0.096, 0.096, 0.096])
    add(armSrc, new THREE.CylinderGeometry(0.122, 0.120, 0.086, 24), trimMat, [0, -0.422, 0])
    add(armSrc, new THREE.TorusGeometry(0.112, 0.016, 10, 24), trimMat, [0, -0.382, 0]).rotation.x = Math.PI / 2

    // Wrist + palm + thumb + 3 rounded fingers.
    add(armSrc, new THREE.CylinderGeometry(0.068, 0.072, 0.075, 18), skinMat, [0, -0.495, 0])
    oval(armSrc, skinMat, [0, -0.555, 0], [0.078, 0.076, 0.062])
    oval(armSrc, skinMat, [-side * 0.068, -0.545, 0.026], [0.026, 0.044, 0.026], [0.15, 0, side * -0.42])
    for (const [fx, fy, fz] of [[-0.036, -0.625, 0.012], [0.0, -0.635, 0.008], [0.036, -0.625, -0.004]] as Point[]) {
      oval(armSrc, skinMat, [side * fx, fy, fz], [0.023, 0.042, 0.023])
    }

    const arm = batchJoint(armSrc)
    rig.add(arm)
    arms.push({ group: arm, side, rest })
  }

  // --- Head, face, handlebar mustache, grey-brown hair & navy captain's peaked cap ---
  const headSrc = new THREE.Group()
  headSrc.name = 'Kepala'
  headSrc.position.set(0, 1.80, 0)

  // Warm friendly rounded chibi head + ears.
  oval(headSrc, skinMat, [0, 0, 0], [0.50, 0.44, 0.46])
  for (const side of [-1, 1]) {
    oval(headSrc, skinMat, [side * 0.495, -0.07, -0.02], [0.094, 0.125, 0.078], [0, side * -0.16, 0])
    oval(headSrc, skinDeepMat, [side * 0.505, -0.07, 0.014], [0.044, 0.068, 0.036], [0, side * -0.16, 0])
  }

  // Rosy cheeks.
  for (const side of [-1, 1]) {
    oval(headSrc, blushMat, [side * 0.255, -0.132, 0.374], [0.068, 0.040, 0.018], [0.16, side * 0.52, 0])
  }

  // Glossy dark-brown oval eyes with white catchlights & thick grey-brown curved eyebrows.
  for (const side of [-1, 1]) {
    oval(headSrc, darkMat, [side * 0.165, -0.038, 0.434], [0.048, 0.068, 0.030], [0, side * 0.30, 0])
    oval(headSrc, whiteMat, [side * 0.165 - 0.014, -0.012, 0.456], [0.015, 0.019, 0.010], [0, side * 0.30, 0])
    const brow = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.098, 0.078, 0.446),
      new THREE.Vector3(side * 0.172, 0.106, 0.436),
      new THREE.Vector3(side * 0.242, 0.080, 0.404),
    )
    add(headSrc, new THREE.TubeGeometry(brow, 14, 0.022, 10), hairMat)
  }

  // Plump rosy button nose + sculpted plump dark-brown handlebar/walrus mustache.
  oval(headSrc, noseMat, [0, -0.094, 0.472], [0.066, 0.048, 0.056])
  for (const side of [-1, 1]) {
    add(headSrc, createMustacheHalfGeometry(side), mustacheMat)
  }

  // Grey-brown back/side hair cap + sideburns + soft rounded nape hair tufts.
  oval(headSrc, hairMat, [0, 0.00, -0.06], [0.534, 0.415, 0.482])
  oval(headSrc, hairMat, [0, -0.15, -0.16], [0.480, 0.265, 0.345])

  function tuft(at: Point, rotation: Point, scale: Point) {
    const mesh = add(headSrc, flatTuft, hairMat, at)
    mesh.rotation.set(...rotation)
    mesh.scale.set(...scale)
    return mesh
  }
  for (const side of [-1, 1]) {
    // Sideburns framing the ears cleanly below the cap rim.
    tuft([side * 0.470, 0.09, 0.09], [2.88, side * 0.36, side * 0.18], [0.076, 0.185, 0.075])
    oval(headSrc, hairMat, [side * 0.455, 0.07, 0.05], [0.068, 0.105, 0.115], [0, side * -0.18, 0])
  }
  // Soft rounded nape hair tufts along the back hairline.
  tuft([-0.28, -0.22, -0.32], [-2.55, -0.35, 0.32], [0.108, 0.18, 0.095])
  tuft([-0.11, -0.25, -0.37], [-2.62, -0.14, 0.12], [0.112, 0.19, 0.100])
  tuft([0.06, -0.26, -0.38], [-2.65, 0.10, -0.08], [0.112, 0.20, 0.100])
  tuft([0.23, -0.23, -0.34], [-2.58, 0.30, -0.30], [0.108, 0.18, 0.095])

  // --- Navy-blue Captain's Peaked Cap (tilted gently back) ---
  const capGroup = new THREE.Group()
  capGroup.position.set(0, 0.14, -0.04)
  capGroup.rotation.set(-0.22, 0, 0)
  headSrc.add(capGroup)

  // Flared rounded crown with subtle front peak lift.
  const crownProfile = [
    [0.512, 0.02],
    [0.556, 0.09],
    [0.600, 0.17],
    [0.608, 0.24],
    [0.562, 0.31],
    [0.420, 0.37],
    [0.215, 0.405],
    [0.001, 0.415],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const crownGeo = new THREE.LatheGeometry(crownProfile, 36)
  const crownPos = crownGeo.getAttribute('position')
  for (let i = 0; i < crownPos.count; i++) {
    const y = crownPos.getY(i)
    const z = crownPos.getZ(i)
    if (y > 0.08) {
      crownPos.setY(i, y + 0.032 * Math.max(0, z / 0.6))
    }
  }
  crownGeo.computeVertexNormals()
  const crown = add(capGroup, crownGeo, capMat)
  crown.scale.set(1.03, 1.0, 0.98)

  // Dark-navy band + curved front visor brim.
  const bandProfile = [
    [0.506, -0.062],
    [0.518, -0.048],
    [0.526, 0.000],
    [0.526, 0.038],
    [0.516, 0.052],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const band = add(capGroup, new THREE.LatheGeometry(bandProfile, 36), capDarkMat)
  band.scale.set(1.03, 1.0, 0.98)
  add(capGroup, createVisorGeometry(), capDarkMat)

  // Golden-yellow chin-cord strap + two round gold side buttons.
  const cordPts: THREE.Vector3[] = []
  for (let i = 0; i <= 16; i++) {
    const phi = THREE.MathUtils.lerp(-Math.PI * 0.46, Math.PI * 0.46, i / 16)
    const yCord = THREE.MathUtils.lerp(-0.022, -0.010, Math.abs(phi) / (Math.PI * 0.46))
    cordPts.push(new THREE.Vector3(0.532 * Math.sin(phi), yCord, 0.508 * Math.cos(phi)))
  }
  add(capGroup, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 24, 0.021, 10), goldMat)
  for (const side of [-1, 1]) {
    oval(capGroup, goldMat, [side * 0.535, -0.010, 0.062], [0.026, 0.038, 0.038])
  }

  // Golden-yellow shield emblem centered on the front crown.
  const shieldShape = new THREE.Shape()
  shieldShape.moveTo(-0.088, 0.065)
  shieldShape.quadraticCurveTo(0, 0.095, 0.088, 0.065)
  shieldShape.quadraticCurveTo(0.096, 0.00, 0.072, -0.058)
  shieldShape.quadraticCurveTo(0.038, -0.095, 0, -0.112)
  shieldShape.quadraticCurveTo(-0.038, -0.095, -0.072, -0.058)
  shieldShape.quadraticCurveTo(-0.096, 0.00, -0.088, 0.065)
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelSize: 0.010,
    bevelThickness: 0.010,
    bevelSegments: 3,
  })
  const shield = add(capGroup, shieldGeo, goldMat, [0, 0.168, 0.548])
  shield.rotation.x = -0.20

  const head = batchJoint(headSrc)
  rig.add(head)

  // --- Pose ---
  const headRest = head.position.clone()
  const armRestPos = arms.map(a => a.group.position.clone())

  function pose(mode: string, time: number) {
    const t = time
    rig.position.set(0, 0, 0)
    rig.rotation.set(0, 0, 0)
    head.position.copy(headRest)
    head.rotation.set(0, 0, 0)

    const moving = mode === 'walk'
    const stride = moving ? 0.42 : 0
    const swing = moving ? Math.sin(t * 7) * stride : 0
    const breath = Math.sin(t * 2.2)

    if (moving) {
      rig.position.y = Math.abs(swing) * 0.055
      rig.rotation.x = 0.03
      head.rotation.x = -0.02 + Math.sin(t * 14) * 0.025
      head.position.y = headRest.y + Math.abs(swing) * 0.012
    } else {
      rig.position.y = breath * 0.012
      head.position.y = headRest.y + breath * 0.006
    }

    if (mode === 'wave') {
      head.rotation.z = -0.08 + Math.sin(t * 2) * 0.03
      head.rotation.y = -0.08
    } else if (mode === 'salute') {
      head.rotation.z = 0.04
      head.rotation.y = -0.06
    } else if (mode === 'still') {
      head.rotation.z = Math.sin(t * 1.1) * 0.015
    }

    legs.forEach(({ group, side, rest }) => {
      group.rotation.copy(rest)
      group.rotation.x = moving ? (side > 0 ? swing : -swing) : 0
    })

    arms.forEach(({ group, side, rest }, idx) => {
      group.position.copy(armRestPos[idx])
      group.rotation.copy(rest)
      group.rotation.x = moving ? (side > 0 ? -swing : swing) * 0.85 : 0
      if (mode === 'still') {
        group.rotation.z += side * breath * 0.025
      } else if (mode === 'wave' && side > 0) {
        group.rotation.z += 2.18 + Math.sin(t * 7) * 0.3
        group.rotation.x -= 0.12
        group.rotation.y = -0.25
      } else if (mode === 'salute' && side < 0) {
        const bob = Math.sin(t * 2.2) * 0.02
        group.position.y += 0.04
        group.rotation.set(0.48 + bob, 0.44, -2.84)
      }
    })
  }

  function style(options: KaptenStyle) {
    coatMat.color.set(options.coat ?? '#f5c542')
    const capHex = options.cap ?? '#3b5a78'
    capMat.color.set(capHex)
    if (options.cap && options.cap.toLowerCase() !== '#3b5a78') {
      capDarkMat.color.set(capHex).lerp(new THREE.Color(0x0c141d), 0.32)
    } else {
      capDarkMat.color.set('#293e54')
    }
    trimMat.color.set(options.trim ?? '#eb7562')
    bootsMat.color.set(options.boots ?? '#3f4f63')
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

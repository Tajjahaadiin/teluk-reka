import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface TeknisiStyle {
  helmet?: string
  overalls?: string
  shirt?: string
  boots?: string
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

// Seamless vinyl hard-hat shell with continuous flared rim and curved front sun brim.
function createHardHatShell() {
  const uSegs = 56
  const rx = 0.562
  const rz = 0.548
  const wall = 0.024

  // Rings from outer rim edge up over dome to apex.
  const nDome = 11
  const rings: { rBase: number; rOff: number; frontMul: number; y: number; yDrop: number }[] = [
    { rBase: 1.0, rOff: 0.048, frontMul: 0.145, y: -0.028, yDrop: -0.020 },
    { rBase: 1.0, rOff: 0.026, frontMul: 0.075, y: -0.012, yDrop: -0.008 },
    { rBase: 1.0, rOff: 0.006, frontMul: 0.015, y: 0.006, yDrop: 0 },
    { rBase: 1.0, rOff: 0, frontMul: 0, y: 0.042, yDrop: 0 },
    { rBase: 0.996, rOff: 0, frontMul: 0, y: 0.095, yDrop: 0 },
  ]
  for (let k = 1; k <= nDome; k++) {
    const theta = (k / nDome) * (Math.PI / 2)
    rings.push({
      rBase: Math.max(0.001, Math.cos(theta) * 0.994),
      rOff: 0,
      frontMul: 0,
      y: 0.095 + Math.sin(theta) * 0.375,
      yDrop: 0,
    })
  }

  const nRings = rings.length
  const cols = uSegs + 1
  const positions: number[] = []
  const indices: number[] = []

  for (const isInner of [false, true]) {
    for (let j = 0; j < nRings; j++) {
      const ring = rings[j]
      for (let i = 0; i <= uSegs; i++) {
        const phi = (i / uSegs) * Math.PI * 2
        const front = Math.pow(Math.max(0, Math.cos(phi)), 1.75)
        const radX = rx * ring.rBase + ring.rOff + ring.frontMul * front * 0.45
        const radZ = rz * ring.rBase + ring.rOff + ring.frontMul * front
        let x = radX * Math.sin(phi)
        let z = radZ * Math.cos(phi)
        let y = ring.y + ring.yDrop * front

        if (isInner) {
          // Offset inward along normal approximation for solid shell thickness.
          const tRim = j <= 2 ? 1 : 0
          const yInset = wall * (0.85 * tRim + (1 - tRim) * Math.sin((j / nRings) * (Math.PI / 2)))
          const rInset = wall * (1 - tRim * 0.72) * (ring.rBase > 0.02 ? 1 : 0)
          x -= rInset * Math.sin(phi)
          z -= rInset * Math.cos(phi)
          y -= yInset
        }
        positions.push(x, y, z)
      }
    }
  }

  const innerOffset = nRings * cols
  const outer = (i: number, j: number) => j * cols + i
  const inner = (i: number, j: number) => innerOffset + j * cols + i

  for (let j = 0; j < nRings - 1; j++) {
    for (let i = 0; i < uSegs; i++) {
      const a = outer(i, j), b = outer(i + 1, j), c = outer(i + 1, j + 1), d = outer(i, j + 1)
      indices.push(a, b, c, a, c, d)
      const ia = inner(i, j), ib = inner(i + 1, j), ic = inner(i + 1, j + 1), id = inner(i, j + 1)
      indices.push(ia, ic, ib, ia, id, ic)
    }
  }

  // Rim outer-to-inner lip cap.
  for (let i = 0; i < uSegs; i++) {
    indices.push(outer(i, 0), inner(i, 0), inner(i + 1, 0), outer(i, 0), inner(i + 1, 0), outer(i + 1, 0))
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Raised central front-to-back crest ridge hugging the hard-hat dome.
function createHardHatRidge() {
  const shape = new THREE.Shape()
  const steps = 28
  const a0 = -1.24
  const a1 = 1.24
  for (let i = 0; i <= steps; i++) {
    const a = THREE.MathUtils.lerp(a0, a1, i / steps)
    const x = 0.548 * Math.sin(a)
    const y = 0.095 + 0.375 * Math.cos(a) + 0.022
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  for (let i = steps; i >= 0; i--) {
    const a = THREE.MathUtils.lerp(a0, a1, i / steps)
    const x = 0.515 * Math.sin(a)
    const y = 0.095 + 0.345 * Math.cos(a)
    shape.lineTo(x, y)
  }
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.105,
    bevelEnabled: true,
    bevelSize: 0.024,
    bevelThickness: 0.024,
    bevelSegments: 5,
    curveSegments: 24,
  })
  geo.translate(0, 0, -0.0525)
  geo.rotateY(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

// Flat-section strap swept cleanly along a 3D curve around the torso/shoulders.
function createStrapGeometry(points: Point[], width: number, thickness: number, segments = 26) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const hw = width * 0.5
  const ht = thickness * 0.5
  const ringProfile: [number, number][] = [
    [-hw, -ht * 0.7], [0, -ht], [hw, -ht * 0.7],
    [hw, ht * 0.7], [0, ht], [-hw, ht * 0.7],
  ]
  const cols = ringProfile.length
  const positions: number[] = []
  const indices: number[] = []

  for (let j = 0; j <= segments; j++) {
    const t = j / segments
    const p = curve.getPoint(t)
    const tan = curve.getTangent(t).normalize()
    // Outward normal points radially away from torso spine.
    const radial = new THREE.Vector3(p.x, Math.max(0, p.y - 1.15) * 0.45, p.z).normalize()
    const binormal = new THREE.Vector3().crossVectors(tan, radial).normalize()
    const normal = new THREE.Vector3().crossVectors(binormal, tan).normalize()

    for (const [u, v] of ringProfile) {
      const vx = p.x + binormal.x * u + normal.x * v
      const vy = p.y + binormal.y * u + normal.y * v
      const vz = p.z + binormal.z * u + normal.z * v
      positions.push(vx, vy, vz)
    }
  }

  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < cols; i++) {
      const next = (i + 1) % cols
      const a = j * cols + i
      const b = j * cols + next
      const c = (j + 1) * cols + next
      const d = (j + 1) * cols + i
      indices.push(a, b, c, a, c, d)
    }
  }

  // Cap start and end of strap.
  const endOff = segments * cols
  for (let i = 1; i < cols - 1; i++) {
    indices.push(0, i + 1, i)
    indices.push(endOff, endOff + i, endOff + i + 1)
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

// Chibi Teknisi Dermaga: glossy yellow hard hat over dark-brown hair, golden-yellow
// short-sleeve work shirt, denim overalls with front bib, X-back straps, coral knee
// patches, brown leather tool belt with hip/utility pouches, work gloves, and boots.
export function createTeknisi() {
  const root = new THREE.Group()
  root.name = 'Teknisi Dermaga'
  const rig = new THREE.Group()
  rig.name = 'Rig'
  root.add(rig)

  const helmetMat = finish('Helm', 0xf5c842, 0.30, 0.04)
  const shirtMat = finish('Kaus', 0xf5c542, 0.62)
  const overallsMat = finish('Terusan', 0x446082, 0.68)
  const cuffMat = finish('Lipatan', 0x6280a1, 0.68)
  const patchMat = finish('Tambalan', 0xd96c5b, 0.64)
  const bootMat = finish('Sepatu', 0x7a5236, 0.56)
  const soleMat = finish('Sol', 0x463124, 0.72)
  const leatherMat = finish('Kulit Sabuk', 0x8a5e3c, 0.58)
  const hairMat = finish('Rambut', 0x52382b, 0.70)
  const skinMat = finish('Kulit', 0xfdc8a2, 0.66)
  const skinDeepMat = finish('Telinga Dalam', 0xefa980, 0.68)
  const blushMat = finish('Pipi', 0xf4a28b, 0.74)
  const metalMat = finish('Logam', 0xc8cfd3, 0.26, 0.42)
  const whiteMat = finish('Putih', 0xffffff, 0.20)
  const darkMat = finish('Gelap', 0x2a1e1a, 0.18, 0.04)

  const ball = new THREE.SphereGeometry(1, 36, 26)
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

  // --- Legs, denim cuffs, coral knee patches & chunky brown work boots ---
  const legs: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const legSrc = new THREE.Group()
    legSrc.name = side > 0 ? 'LegL' : 'LegR'
    legSrc.position.set(side * 0.155, 0.56, 0)

    // Denim overall leg + light-blue rolled pant cuff.
    add(legSrc, new THREE.CylinderGeometry(0.136, 0.128, 0.34, 22), overallsMat, [0, -0.14, 0])
    add(legSrc, new THREE.CylinderGeometry(0.140, 0.143, 0.074, 22), cuffMat, [0, -0.325, 0])
    add(legSrc, new THREE.TorusGeometry(0.131, 0.014, 10, 22), cuffMat, [0, -0.292, 0]).rotation.x = Math.PI / 2

    // Coral-red rounded-square knee patch on front knee.
    block(legSrc, patchMat, [0, -0.205, 0.118], [0.114, 0.114, 0.032], 0.025, [-0.04, side * 0.08, 0])

    // Chunky brown work boot with dark sole & rounded toe cap.
    block(legSrc, soleMat, [0, -0.532, 0.052], [0.244, 0.056, 0.368], 0.022)
    add(legSrc, new THREE.CylinderGeometry(0.112, 0.122, 0.14, 20), bootMat, [0, -0.405, 0.005])
    add(legSrc, new THREE.TorusGeometry(0.110, 0.015, 10, 22), bootMat, [0, -0.355, 0.005]).rotation.x = Math.PI / 2
    block(legSrc, bootMat, [0, -0.458, 0.034], [0.226, 0.116, 0.294], 0.052)
    oval(legSrc, bootMat, [0, -0.464, 0.144], [0.112, 0.068, 0.106])

    const leg = batchJoint(legSrc)
    rig.add(leg)
    legs.push({ group: leg, side, rest: leg.rotation.clone() })
  }

  // --- Torso: golden-yellow work shirt, denim overalls, X-straps, tool belt & pouches ---
  const torsoSrc = new THREE.Group()
  torsoSrc.name = 'Badan'

  // Neck + golden-yellow work t-shirt + crew neck collar.
  add(torsoSrc, new THREE.CylinderGeometry(0.122, 0.142, 0.14, 18), skinMat, [0, 1.37, 0])
  const shirtProfile = [
    [0, 0.84], [0.258, 0.84], [0.252, 1.18], [0.214, 1.30], [0.146, 1.34], [0, 1.34],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const shirt = add(torsoSrc, new THREE.LatheGeometry(shirtProfile, 28), shirtMat)
  shirt.scale.z = 0.78
  const neckCollar = add(torsoSrc, new THREE.TorusGeometry(0.142, 0.024, 10, 24), shirtMat, [0, 1.335, 0.005])
  neckCollar.rotation.x = Math.PI / 2 + 0.06

  // Denim overalls lower torso & pelvis.
  const pantProfile = [
    [0, 0.50], [0.238, 0.50], [0.278, 0.64], [0.272, 0.88], [0.264, 0.92], [0, 0.92],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const overallsBase = add(torsoSrc, new THREE.LatheGeometry(pantProfile, 28), overallsMat)
  overallsBase.scale.z = 0.79
  block(torsoSrc, overallsMat, [0, 0.56, 0.01], [0.46, 0.16, 0.34], 0.075)

  // Front denim bib + chest patch pocket.
  block(torsoSrc, overallsMat, [0, 1.035, 0.186], [0.305, 0.335, 0.068], 0.026, [-0.07, 0, 0])
  block(torsoSrc, overallsMat, [0, 1.015, 0.222], [0.168, 0.138, 0.032], 0.016, [-0.07, 0, 0])

  // Back denim upper panel rising to meet the X-crossover straps.
  block(torsoSrc, overallsMat, [0, 0.97, -0.186], [0.275, 0.20, 0.058], 0.026, [0.06, 0, 0])

  // Twin shoulder straps: front bib corners over shoulders into X-crossover on back.
  for (const side of [-1, 1]) {
    const zCross = side > 0 ? -0.214 : -0.206
    const strapGeo = createStrapGeometry([
      [side * 0.122, 1.175, 0.200],
      [side * 0.132, 1.322, 0.075],
      [side * 0.128, 1.326, -0.055],
      [side * 0.052, 1.165, zCross],
      [0, 1.085, zCross],
      [-side * 0.112, 0.895, -0.214],
    ], 0.064, 0.026, 28)
    add(torsoSrc, strapGeo, overallsMat)

    // Golden-yellow front bib button.
    const btn = add(torsoSrc, new THREE.CylinderGeometry(0.025, 0.025, 0.018, 18), shirtMat, [side * 0.122, 1.172, 0.216])
    btn.rotation.set(Math.PI / 2 - 0.07, 0, 0)

    // Back hip patch pocket.
    block(torsoSrc, overallsMat, [side * 0.118, 0.72, -0.214], [0.132, 0.136, 0.030], 0.016, [0.06, side * -0.24, 0])
  }

  // Brown leather waist belt + rectangular silver front buckle.
  const beltProfile = [
    [0.285, 0.822], [0.288, 0.858], [0.285, 0.894], [0.268, 0.894], [0.268, 0.822], [0.285, 0.822],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const belt = add(torsoSrc, new THREE.LatheGeometry(beltProfile, 32), leatherMat)
  belt.scale.z = 0.79
  block(torsoSrc, metalMat, [0, 0.858, 0.232], [0.106, 0.084, 0.028], 0.014)
  block(torsoSrc, leatherMat, [0, 0.858, 0.236], [0.056, 0.044, 0.024], 0.008)

  // Rounded flap tool pouch on right hip (-X in front view) with silver snap stud.
  const hipPouch = new THREE.Group()
  hipPouch.position.set(-0.278, 0.792, 0.085)
  hipPouch.rotation.set(0, -1.24, 0)
  torsoSrc.add(hipPouch)
  block(hipPouch, leatherMat, [0, -0.012, 0], [0.128, 0.146, 0.076], 0.026)
  block(hipPouch, leatherMat, [0, 0.034, 0.006], [0.134, 0.082, 0.084], 0.024)
  oval(hipPouch, metalMat, [0, 0.014, 0.048], [0.013, 0.013, 0.008])

  // Rear-right utility holder pouch with two small silver tool handles sticking up.
  const utilPouch = new THREE.Group()
  utilPouch.position.set(-0.215, 0.818, -0.175)
  utilPouch.rotation.set(0.04, -0.62, 0)
  torsoSrc.add(utilPouch)
  block(utilPouch, leatherMat, [0, -0.01, 0], [0.082, 0.128, 0.052], 0.018)
  block(utilPouch, leatherMat, [0, 0.044, 0], [0.086, 0.024, 0.056], 0.010)
  // Wrench & screwdriver silver handles sticking up.
  block(utilPouch, metalMat, [-0.018, 0.082, 0], [0.020, 0.095, 0.014], 0.006)
  add(utilPouch, new THREE.CylinderGeometry(0.010, 0.008, 0.095, 12), metalMat, [0.018, 0.082, 0])

  rig.add(batchJoint(torsoSrc))

  // --- Arms: yellow short sleeves with rolled cuffs, bare forearms, brown leather work gloves ---
  const arms: { group: THREE.Group; side: number; rest: THREE.Euler }[] = []
  for (const side of [-1, 1]) {
    const armSrc = new THREE.Group()
    armSrc.name = side > 0 ? 'ArmL' : 'ArmR'
    armSrc.position.set(side * 0.285, 1.22, 0)
    const rest = new THREE.Euler(0, 0, side * 0.34)
    armSrc.rotation.copy(rest)

    // Short yellow sleeve + shoulder round + rolled cuff.
    oval(armSrc, shirtMat, [0, -0.015, 0], [0.102, 0.102, 0.102])
    add(armSrc, new THREE.CylinderGeometry(0.098, 0.116, 0.20, 24), shirtMat, [0, -0.105, 0])
    add(armSrc, new THREE.CylinderGeometry(0.123, 0.121, 0.056, 24), shirtMat, [0, -0.205, 0])
    add(armSrc, new THREE.TorusGeometry(0.114, 0.014, 10, 24), shirtMat, [0, -0.180, 0]).rotation.x = Math.PI / 2

    // Bare forearm.
    add(armSrc, new THREE.CylinderGeometry(0.072, 0.068, 0.19, 20), skinMat, [0, -0.315, 0])

    // Brown leather work glove: cuff rim, flared wrist, chunky palm, thumb & 3 stubby fingers.
    add(armSrc, new THREE.CylinderGeometry(0.088, 0.080, 0.076, 22), leatherMat, [0, -0.415, 0])
    add(armSrc, new THREE.TorusGeometry(0.086, 0.013, 10, 22), leatherMat, [0, -0.382, 0]).rotation.x = Math.PI / 2
    oval(armSrc, leatherMat, [0, -0.495, 0], [0.082, 0.078, 0.065])
    oval(armSrc, leatherMat, [-side * 0.072, -0.486, 0.028], [0.028, 0.048, 0.028], [0.15, 0, side * -0.44])
    for (const [fx, fy, fz] of [[-0.038, -0.568, 0.012], [0.0, -0.578, 0.008], [0.038, -0.568, -0.004]] as Point[]) {
      oval(armSrc, leatherMat, [side * fx, fy, fz], [0.025, 0.045, 0.025])
    }

    const arm = batchJoint(armSrc)
    rig.add(arm)
    arms.push({ group: arm, side, rest })
  }

  // --- Head, face, dark-brown hair & glossy yellow hard hat ---
  const headSrc = new THREE.Group()
  headSrc.name = 'Kepala'
  headSrc.position.set(0, 1.80, 0)

  // Friendly round chibi head.
  oval(headSrc, skinMat, [0, 0, 0], [0.495, 0.44, 0.46])

  // Rounded ears with inner shadow.
  for (const side of [-1, 1]) {
    oval(headSrc, skinMat, [side * 0.488, -0.065, -0.02], [0.092, 0.122, 0.076], [0, side * -0.16, 0])
    oval(headSrc, skinDeepMat, [side * 0.498, -0.065, 0.014], [0.044, 0.066, 0.036], [0, side * -0.16, 0])
  }

  // Rosy cheeks.
  for (const side of [-1, 1]) {
    oval(headSrc, blushMat, [side * 0.255, -0.125, 0.376], [0.068, 0.038, 0.018], [0.16, side * 0.52, 0])
  }

  // Glossy dark-brown oval eyes with white catchlights & subtle curved eyebrows.
  for (const side of [-1, 1]) {
    oval(headSrc, darkMat, [side * 0.162, -0.035, 0.433], [0.050, 0.068, 0.030], [0, side * 0.28, 0])
    oval(headSrc, whiteMat, [side * 0.162 - 0.015, -0.006, 0.456], [0.015, 0.019, 0.010], [0, side * 0.28, 0])
    const brow = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(side * 0.105, 0.080, 0.442),
      new THREE.Vector3(side * 0.168, 0.100, 0.434),
      new THREE.Vector3(side * 0.228, 0.078, 0.406),
    )
    add(headSrc, new THREE.TubeGeometry(brow, 12, 0.016, 10), hairMat)
    oval(headSrc, hairMat, [side * 0.105, 0.080, 0.442], [0.016, 0.016, 0.016])
    oval(headSrc, hairMat, [side * 0.228, 0.078, 0.406], [0.016, 0.016, 0.016])
  }

  // Small nose bump + warm curved smile.
  oval(headSrc, skinMat, [0, -0.082, 0.465], [0.038, 0.029, 0.036])
  const smile = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.078, -0.145, 0.432),
    new THREE.Vector3(0, -0.196, 0.452),
    new THREE.Vector3(0.078, -0.145, 0.432),
  )
  add(headSrc, new THREE.TubeGeometry(smile, 18, 0.0105, 10), darkMat)
  oval(headSrc, darkMat, [-0.078, -0.145, 0.432], [0.0105, 0.0105, 0.0105])
  oval(headSrc, darkMat, [0.078, -0.145, 0.432], [0.0105, 0.0105, 0.0105])

  // Dark-brown hair cap peeking cleanly from under hard hat.
  oval(headSrc, hairMat, [0, 0.06, -0.05], [0.516, 0.44, 0.476])
  oval(headSrc, hairMat, [0, -0.15, -0.18], [0.458, 0.24, 0.305])

  function tuft(at: Point, rotation: Point, scale: Point) {
    const mesh = add(headSrc, flatTuft, hairMat, at)
    mesh.rotation.set(...rotation)
    mesh.scale.set(...scale)
    return mesh
  }

  // Sideburns & temple hair framing the ears.
  for (const side of [-1, 1]) {
    tuft([side * 0.455, 0.05, 0.075], [2.95, side * 0.32, side * 0.14], [0.082, 0.20, 0.08])
    tuft([side * 0.425, 0.03, -0.10], [2.85, side * -0.25, side * -0.10], [0.095, 0.21, 0.09])
  }

  // Soft forehead bangs tucked cleanly under the front hard-hat brim.
  tuft([-0.23, 0.21, 0.30], [2.42, -0.42, 0.40], [0.10, 0.17, 0.078])
  tuft([-0.08, 0.23, 0.35], [2.48, -0.14, 0.34], [0.115, 0.19, 0.082])
  tuft([0.08, 0.23, 0.35], [2.50, 0.16, 0.28], [0.115, 0.18, 0.082])
  tuft([0.23, 0.20, 0.30], [2.42, 0.44, -0.38], [0.095, 0.16, 0.078])

  // Soft tapered nape locks along the back hairline.
  for (const [nx, ny, nz, rx, ry, rz] of [
    [-0.31, -0.21, -0.29, -2.54, -0.42, 0.34],
    [-0.19, -0.24, -0.36, -2.60, -0.24, 0.18],
    [-0.06, -0.26, -0.39, -2.64, -0.06, 0.04],
    [0.07, -0.26, -0.39, -2.64, 0.08, -0.06],
    [0.20, -0.24, -0.36, -2.60, 0.26, -0.20],
    [0.31, -0.21, -0.29, -2.54, 0.42, -0.34],
  ] as [number, number, number, number, number, number][]) {
    tuft([nx, ny, nz], [rx, ry, rz], [0.102, 0.185, 0.092])
  }

  // Glossy yellow hard hat (dome + continuous rim + front sun brim + top crest ridge + side ribs).
  const hat = new THREE.Group()
  hat.position.set(0, 0.165, -0.03)
  hat.rotation.set(-0.04, 0, 0)
  headSrc.add(hat)

  add(hat, createHardHatShell(), helmetMat)
  add(hat, createHardHatRidge(), helmetMat)

  // Subtle side ribs along the lower circumferential band.
  for (const angle of [0.54, 1.56, 2.58, -0.54, -1.56, -2.58]) {
    const ribX = 0.562 * Math.sin(angle)
    const ribZ = 0.548 * Math.cos(angle)
    block(hat, helmetMat, [ribX, 0.056, ribZ], [0.056, 0.078, 0.032], 0.012, [0, angle, 0])
  }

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

    const moving = mode === 'walk'
    const stride = moving ? 0.42 : 0
    const swing = moving ? Math.sin(t * 7) * stride : 0
    const breath = Math.sin(t * 2.2)

    if (moving) {
      rig.position.y = Math.abs(swing) * 0.055
      rig.rotation.x = 0.03
      head.rotation.x = -0.02 + Math.sin(t * 14) * 0.025
      head.position.y = headRest.y + Math.abs(swing) * 0.012
    } else if (mode === 'work') {
      const crank = Math.sin(t * 8)
      rig.position.y = Math.abs(crank) * 0.012
      rig.rotation.x = 0.08
      head.position.y = headRest.y + Math.abs(crank) * 0.006
      head.rotation.x = 0.14 + Math.sin(t * 4) * 0.025
      head.rotation.z = -0.04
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
      if (mode === 'work') {
        group.rotation.x = side < 0 ? -0.08 : 0.06
        group.rotation.z = side * 0.04
      }
    })

    arms.forEach(({ group, side, rest }) => {
      group.rotation.copy(rest)
      group.rotation.x = moving ? (side > 0 ? -swing : swing) * 0.85 : 0
      if (mode === 'still') {
        group.rotation.z += side * breath * 0.025
      } else if (mode === 'work') {
        if (side < 0) {
          // Right arm rhythmic wrenching / tinkering motion.
          group.rotation.x = -0.92 + Math.sin(t * 8) * 0.28
          group.rotation.z = rest.z + 0.18 + Math.cos(t * 8) * 0.09
          group.rotation.y = 0.28
        } else {
          // Left arm stabilizing work piece.
          group.rotation.x = -0.78 + Math.sin(t * 4) * 0.06
          group.rotation.z = rest.z - 0.16
          group.rotation.y = -0.24
        }
      } else if (mode === 'wave' && side > 0) {
        group.rotation.z += 2.18 + Math.sin(t * 7) * 0.3
        group.rotation.x -= 0.12
        group.rotation.y = -0.25
      }
    })
  }

  function style(options: TeknisiStyle) {
    helmetMat.color.set(options.helmet ?? '#f5c842')

    const overallsHex = options.overalls ?? '#446082'
    overallsMat.color.set(overallsHex)
    if (overallsHex.toLowerCase() === '#446082') {
      cuffMat.color.setHex(0x6280a1)
    } else {
      cuffMat.color.copy(overallsMat.color).offsetHSL(0, -0.04, 0.12)
    }

    shirtMat.color.set(options.shirt ?? '#f5c542')

    const bootsHex = options.boots ?? '#7a5236'
    bootMat.color.set(bootsHex)
    if (bootsHex.toLowerCase() === '#7a5236') {
      leatherMat.color.setHex(0x8a5e3c)
      soleMat.color.setHex(0x463124)
    } else {
      leatherMat.color.copy(bootMat.color).offsetHSL(0, -0.02, 0.05)
      soleMat.color.copy(bootMat.color).offsetHSL(0, -0.05, -0.14)
    }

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

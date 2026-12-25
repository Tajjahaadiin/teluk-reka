import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

const BODY_Y = 0.88
const SHELL = { x: 1.24, y: 0.48, z: 0.92 }

export interface KeporgStyle {
  body?: string
  claw?: string
  plate?: string
  accent?: string
  wire?: boolean
}

function finish(name: string, color: number, roughness = 0.48, metalness = 0.04) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false })
  material.name = name
  return material
}

// Weld duplicate seam/bevel vertices so vertex normals shade smoothly across faces.
function smoothGeo(geometry: THREE.BufferGeometry) {
  for (const attr of Object.keys(geometry.attributes)) {
    if (attr !== 'position') geometry.deleteAttribute(attr)
  }
  const welded = mergeVertices(geometry, 1e-4)
  welded.computeVertexNormals()
  return welded
}

// Keporg: asymmetric crab-cyborg — coral carapace, crystal armor, giant mechanical claw & small coral claw.
export function createKeporg() {
  const root = new THREE.Group()
  root.name = 'Keporg'

  const shellMat = finish('Cangkang', 0xe2563c, 0.46, 0.04)
  const shellDeep = finish('Cangkang Tua', 0xc0412c, 0.5, 0.04)
  const plateMat = finish('Perisai', 0xf3e7c9, 0.48, 0.04)
  const clawMat = finish('Capit', 0xf0a02a, 0.44, 0.1)
  const clawTip = finish('Ujung Capit', 0xffc94b, 0.44, 0.12)
  const brassMat = finish('Kuningan', 0xf0a02a, 0.28, 0.36)
  const brassRim = finish('Bingkai Kuningan', 0xffc94b, 0.28, 0.36)
  const steel = finish('Baja', 0x9aa7b2, 0.28, 0.62)
  const navy = finish('Navy', 0x2c3a4a, 0.28, 0.28)
  const dark = finish('Mata', 0x121a20, 0.14, 0.08)
  const white = finish('Kilau', 0xffffff, 0.14, 0.02)
  const lensMat = finish('Lensa', 0x1b6d70, 0.14, 0.2)
  lensMat.emissive.setHex(0x135b5e)
  lensMat.emissiveIntensity = 0.35
  const accent = finish('Kristal', 0x4fe0d2, 0.16, 0.1)
  accent.emissive.setHex(0x1fd2c2)
  accent.emissiveIntensity = 0.85
  const glow = finish('Kilau Kristal', 0xb6fff6, 0.18, 0.06)
  glow.emissive.setHex(0x5ce6d8)
  glow.emissiveIntensity = 0.55

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function box(parent: THREE.Object3D, material: THREE.Material, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const radius = Math.min(size[0], size[1], size[2]) * 0.24
    const mesh = add(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius), material, at)
    mesh.rotation.set(...rotation)
    return mesh
  }

  // Smoothly beveled extrusion centered on Z.
  function extrudeShapeXY(shape: THREE.Shape, depth: number, bevel = 0.015) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 14,
    })
    geometry.translate(0, 0, -depth / 2)
    return smoothGeo(geometry)
  }

  function roundedRectShape(width: number, height: number, radius: number) {
    const hw = width / 2
    const hh = height / 2
    const r = Math.min(radius, hw, hh)
    const shape = new THREE.Shape()
    shape.moveTo(-hw + r, -hh)
    shape.lineTo(hw - r, -hh)
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r)
    shape.lineTo(hw, hh - r)
    shape.quadraticCurveTo(hw, hh, hw - r, hh)
    shape.lineTo(-hw + r, hh)
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r)
    shape.lineTo(-hw, -hh + r)
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh)
    return shape
  }

  // Smooth sculpted crab dome geometry: slightly broader equatorial ridge, flattened underside.
  function createCarapaceGeo() {
    const geo = new THREE.SphereGeometry(1, 32, 22)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      let y = pos.getY(i)
      const z = pos.getZ(i)
      if (y < 0) y *= 0.45
      else y *= 1.0 - 0.06 * Math.abs(x)
      const flare = 1 + 0.05 * Math.exp(-y * y * 10)
      pos.setXYZ(i, x * SHELL.x * flare, y * SHELL.y, z * SHELL.z * flare)
    }
    return smoothGeo(geo)
  }

  // Smooth lathe limb/tip with rounded caps so articulated joints blend cleanly.
  function createLatheLimb(rBottom: number, rTop: number, height: number, tipRounded = false, radialSegs = 20) {
    const half = height / 2
    const capB = Math.min(rBottom * 0.45, height * 0.14)
    const capT = tipRounded ? Math.min(height * 0.25, rBottom * 0.5) : Math.min(rTop * 0.45, height * 0.14)
    const pts: THREE.Vector2[] = []
    const stepsB = 4
    for (let i = 0; i <= stepsB; i++) {
      const a = (i / stepsB) * (Math.PI / 2)
      pts.push(new THREE.Vector2(Math.sin(a) * rBottom, -half + (1 - Math.cos(a)) * capB))
    }
    const bodySteps = 6
    for (let i = 1; i < bodySteps; i++) {
      const t = i / bodySteps
      const y = THREE.MathUtils.lerp(-half + capB, half - capT, t)
      const swell = tipRounded ? Math.sin(t * Math.PI) * rBottom * 0.12 : 0
      pts.push(new THREE.Vector2(THREE.MathUtils.lerp(rBottom, rTop, t) + swell, y))
    }
    const stepsT = 4
    for (let i = 0; i <= stepsT; i++) {
      const a = (i / stepsT) * (Math.PI / 2)
      pts.push(new THREE.Vector2(Math.cos(a) * rTop, half - capT + Math.sin(a) * capT))
    }
    return smoothGeo(new THREE.LatheGeometry(pts, radialSegs))
  }

  const rivetGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.04, 16)
  const smoothSphere = new THREE.SphereGeometry(1, 32, 22)

  // --- Carapace & segmented cream belly plastron ---
  const body = new THREE.Group()
  body.position.y = BODY_Y
  body.name = 'Cangkang Keporg'
  root.add(body)

  add(body, createCarapaceGeo(), shellMat)
  const rim = add(body, new THREE.TorusGeometry(1, 0.065, 14, 40), shellDeep, [0, -0.05, 0])
  rim.rotation.x = Math.PI / 2
  rim.scale.set(SHELL.x * 0.99, SHELL.z * 0.98, 0.85)

  // Belly base + dark seam core + segmented front cream plastron plates.
  const bellyCore = add(body, smoothSphere, navy, [0, -0.1, 0.02])
  bellyCore.scale.set(SHELL.x * 0.87, 0.34, SHELL.z * 0.82)
  const rearBelly = add(body, smoothSphere, plateMat, [0, -0.11, -0.08])
  rearBelly.scale.set(SHELL.x * 0.89, 0.33, SHELL.z * 0.72)

  // Six beveled cream plastron panels separated by narrow dark seam gaps on the front underside.
  const plastronPanels: { at: Point; size: Point; rot: Point }[] = [
    { at: [-0.24, -0.19, 0.6], size: [0.44, 0.17, 0.32], rot: [0.35, -0.34, 0.12] },
    { at: [0.24, -0.19, 0.6], size: [0.44, 0.17, 0.32], rot: [0.35, 0.34, -0.12] },
    { at: [-0.22, -0.32, 0.38], size: [0.42, 0.14, 0.36], rot: [0.76, -0.28, 0.16] },
    { at: [0.22, -0.32, 0.38], size: [0.42, 0.14, 0.36], rot: [0.76, 0.28, -0.16] },
    { at: [-0.66, -0.2, 0.32], size: [0.46, 0.15, 0.34], rot: [0.42, -0.82, 0.25] },
    { at: [0.66, -0.2, 0.32], size: [0.46, 0.15, 0.34], rot: [0.42, 0.82, -0.25] },
  ]
  for (const p of plastronPanels) {
    box(body, plateMat, p.at, p.size, p.rot)
  }

  // --- Prominent cream riveted armor plate + cyan crystal core on upper-left carapace (+X) ---
  const shield = new THREE.Group()
  shield.position.set(0.56, 0.41, -0.04)
  shield.rotation.set(-0.04, -0.18, -0.27)
  body.add(shield)

  box(shield, plateMat, [0, 0, 0], [0.72, 0.09, 0.64])
  box(shield, navy, [0, -0.025, 0], [0.76, 0.06, 0.68])
  // Side armor strap wrapping down the +X flank.
  box(shield, plateMat, [0.4, -0.01, 0.02], [0.24, 0.07, 0.24], [0, 0, -0.62])
  box(shield, navy, [0.49, -0.07, 0.02], [0.14, 0.08, 0.27], [0, 0, -0.72])
  // Corner rivets.
  for (const [rx, rz] of [[-0.27, 0.23], [0.27, 0.23], [-0.27, -0.23], [0.27, -0.23]] as Pair[]) {
    add(shield, rivetGeo, steel, [rx, 0.045, rz])
  }
  // Dark bezel + smooth beveled cyan cushion crystal core.
  box(shield, navy, [0, 0.06, 0], [0.4, 0.07, 0.36])
  const crystal = add(shield, extrudeShapeXY(roundedRectShape(0.22, 0.19, 0.05), 0.04, 0.045), accent, [0, 0.12, 0])
  crystal.rotation.x = -Math.PI / 2
  const crystalCore = add(shield, extrudeShapeXY(roundedRectShape(0.13, 0.11, 0.03), 0.03, 0.035), glow, [0, 0.12, 0])
  crystalCore.rotation.x = -Math.PI / 2

  // --- Smaller cream armor trim strip along upper-right carapace rim (-X / top-center) ---
  const trim = new THREE.Group()
  trim.position.set(-0.18, 0.44, 0.24)
  trim.rotation.set(0.16, 0.34, 0.09)
  body.add(trim)
  box(trim, plateMat, [0, 0, 0], [0.66, 0.08, 0.22])
  box(trim, navy, [0, -0.02, 0], [0.69, 0.05, 0.24])
  for (const rx of [-0.24, 0, 0.24]) {
    add(trim, rivetGeo, steel, [rx, 0.04, 0.01])
  }

  // --- Asymmetric eyes ---
  // Right eye (-X, viewer's left): brass/gold cybernetic monocular lens tube with teal-glass lens + dark rim.
  const monoEye = new THREE.Group()
  monoEye.position.set(-0.36, 0.17, 0.74)
  monoEye.rotation.set(-0.1, -0.22, 0)
  body.add(monoEye)
  const socket = add(monoEye, new THREE.CylinderGeometry(0.105, 0.125, 0.1, 24), shellDeep, [0, 0, 0.02])
  socket.rotation.x = Math.PI / 2
  const tube = add(monoEye, new THREE.CylinderGeometry(0.088, 0.08, 0.22, 24), brassMat, [0, 0, 0.14])
  tube.rotation.x = Math.PI / 2
  const collar = add(monoEye, new THREE.CylinderGeometry(0.102, 0.102, 0.04, 24), plateMat, [0, 0, 0.16])
  collar.rotation.x = Math.PI / 2
  const bezel = add(monoEye, new THREE.CylinderGeometry(0.135, 0.115, 0.09, 24), brassRim, [0, 0, 0.26])
  bezel.rotation.x = Math.PI / 2
  const lensRim = add(monoEye, new THREE.TorusGeometry(0.102, 0.022, 12, 28), navy, [0, 0, 0.305])
  lensRim.rotation.z = 0.2
  const lens = add(monoEye, new THREE.CylinderGeometry(0.095, 0.095, 0.03, 24), lensMat, [0, 0, 0.295])
  lens.rotation.x = Math.PI / 2
  add(monoEye, new THREE.SphereGeometry(0.026, 14, 10), white, [-0.035, 0.035, 0.315])

  // Left eye (+X, viewer's right): glossy dark-black eye on a short coral stalk.
  const organicEye = new THREE.Group()
  organicEye.position.set(0.34, 0.18, 0.72)
  organicEye.rotation.set(0.2, 0.12, -0.1)
  body.add(organicEye)
  add(organicEye, new THREE.CylinderGeometry(0.055, 0.085, 0.2, 20), shellMat, [0, 0.09, 0])
  const eyeball = add(organicEye, new THREE.SphereGeometry(0.135, 24, 18), dark, [0, 0.22, 0.01])
  eyeball.scale.set(0.95, 1.12, 0.95)
  add(organicEye, new THREE.SphereGeometry(0.034, 14, 10), white, [-0.045, 0.27, 0.11])

  // --- Asymmetric walking legs (3 per side) ---
  interface Leg {
    group: THREE.Group
    knee: THREE.Group
    rest: THREE.Euler
    kneeRest: THREE.Euler
    side: number
    phase: number
    mechanical: boolean
  }
  const legs: Leg[] = []

  // Front pair (1 per side): yellow-gold mechanical jointed legs with dark-slate knee joints & flat feet.
  for (const side of [-1, 1]) {
    const group = new THREE.Group()
    group.position.set(side * 0.88, 0.7, 0.28)
    group.rotation.set(-0.14, side * 0.18, side * 1.02)
    root.add(group)

    add(group, new THREE.SphereGeometry(0.12, 20, 14), navy)
    box(group, clawMat, [0, -0.17, 0], [0.17, 0.34, 0.17])

    const knee = new THREE.Group()
    knee.position.y = -0.34
    knee.rotation.z = -side * 0.94
    group.add(knee)

    const kneeJoint = add(knee, new THREE.CylinderGeometry(0.105, 0.105, 0.21, 24), navy)
    kneeJoint.rotation.x = Math.PI / 2
    const kneeCap = add(knee, new THREE.CylinderGeometry(0.055, 0.055, 0.23, 20), steel)
    kneeCap.rotation.x = Math.PI / 2

    box(knee, clawMat, [0, -0.2, 0], [0.145, 0.36, 0.145])
    const ankle = add(knee, new THREE.CylinderGeometry(0.08, 0.08, 0.18, 24), navy, [0, -0.38, 0])
    ankle.rotation.x = Math.PI / 2

    box(knee, clawMat, [0, -0.44, 0.04], [0.22, 0.08, 0.28], [0, 0, -side * 0.08])
    box(knee, navy, [0, -0.495, 0.04], [0.24, 0.05, 0.31], [0, 0, -side * 0.08])

    legs.push({
      group,
      knee,
      rest: group.rotation.clone(),
      kneeRest: knee.rotation.clone(),
      side,
      phase: side > 0 ? Math.PI : 0,
      mechanical: true,
    })
  }

  // Rear 2 pairs (2 per side): coral-red organic smooth curved crab legs tapering to rounded tips.
  const rearFemurGeo = createLatheLimb(0.105, 0.085, 0.38)
  const rearTibiaGeo = createLatheLimb(0.075, 0.095, 0.4)
  const rearDactylGeo = createLatheLimb(0.07, 0.014, 0.38, true)
  const rearZ = [-0.14, -0.52]
  for (const side of [-1, 1]) {
    rearZ.forEach((z, idx) => {
      const group = new THREE.Group()
      group.position.set(side * 0.92, 0.72, z)
      group.rotation.set(0, -side * (idx === 0 ? 0.26 : 0.62), side * 1.58)
      root.add(group)

      const femur = add(group, rearFemurGeo, shellDeep, [0, -0.18, 0])
      femur.scale.set(1, 1, 0.85)

      const knee = new THREE.Group()
      knee.position.y = -0.36
      knee.rotation.z = -side * 1.42
      group.add(knee)

      add(knee, rearTibiaGeo, shellMat, [0, -0.19, 0])
      const dactyl = add(knee, rearDactylGeo, shellDeep, [side * 0.02, -0.54, 0])
      dactyl.rotation.set(0, 0, Math.PI - side * 0.18)

      legs.push({
        group,
        knee,
        rest: group.rotation.clone(),
        kneeRest: knee.rotation.clone(),
        side,
        phase: (idx + 1) * 1.05 + (side > 0 ? Math.PI : 0),
        mechanical: false,
      })
    })
  }

  // --- Asymmetric claws ---
  // Right claw (-X, viewer's left): GIANT raised mechanical yellow-gold claw.
  const bigShoulder = new THREE.Group()
  bigShoulder.position.set(-0.98, 0.84, 0.2)
  bigShoulder.rotation.set(0, 0, -1.18)
  root.add(bigShoulder)

  add(bigShoulder, new THREE.SphereGeometry(0.19, 24, 16), navy)
  box(bigShoulder, clawMat, [0, -0.18, 0], [0.24, 0.36, 0.24])

  const bigElbow = new THREE.Group()
  bigElbow.position.y = -0.36
  bigElbow.rotation.set(0.1, 0.18, 1.28)
  bigShoulder.add(bigElbow)

  // Large circular elbow joint disc.
  const elbowDisc = add(bigElbow, new THREE.CylinderGeometry(0.18, 0.18, 0.26, 28), navy)
  elbowDisc.rotation.x = Math.PI / 2
  const elbowCap = add(bigElbow, new THREE.CylinderGeometry(0.11, 0.11, 0.28, 24), steel)
  elbowCap.rotation.x = Math.PI / 2

  // Broad smoothly sculpted mechanical palm rising upward.
  const palm = add(bigElbow, createLatheLimb(0.21, 0.36, 0.66, false, 24), clawMat, [0, 0.33, 0])
  palm.scale.set(1.02, 1, 0.72)
  box(bigElbow, clawTip, [-0.04, 0.38, 0.18], [0.42, 0.48, 0.12], [-0.08, 0, 0.06])
  // Dark-slate inner hinge plates on the wrist/jaw side (+X).
  box(bigElbow, navy, [0.22, 0.36, 0], [0.22, 0.46, 0.38], [0, 0, -0.14])
  box(bigElbow, navy, [0.06, 0.62, 0], [0.46, 0.16, 0.36], [0, 0, -0.1])
  for (const [rx, ry] of [[-0.18, 0.52], [0.08, 0.52], [-0.16, 0.22], [0.22, 0.46]] as Pair[]) {
    const r = add(bigElbow, rivetGeo, steel, [rx, ry, 0.24])
    r.rotation.x = Math.PI / 2
  }

  // Hydraulic cylinder + bent supply tube on outer forearm (-X).
  const cyl = add(bigElbow, new THREE.CylinderGeometry(0.068, 0.068, 0.28, 20), navy, [-0.34, 0.38, 0.02])
  cyl.rotation.z = 0.08
  add(bigElbow, new THREE.CylinderGeometry(0.032, 0.032, 0.16, 16), steel, [-0.35, 0.55, 0.02])
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, -0.12, 0.02),
    new THREE.Vector3(-0.32, -0.1, 0.02),
    new THREE.Vector3(-0.33, 0.24, 0.02),
  ])
  add(bigElbow, new THREE.TubeGeometry(pipeCurve, 24, 0.026, 16), clawTip)

  // Fixed upper pincer (smooth crescent curve from -X upward and inward toward +X) with serrated teeth.
  const upperPincerShape = new THREE.Shape()
  upperPincerShape.moveTo(-0.24, 0)
  upperPincerShape.splineThru([
    new THREE.Vector2(-0.26, 0.28),
    new THREE.Vector2(-0.14, 0.56),
    new THREE.Vector2(0.12, 0.72),
    new THREE.Vector2(0.34, 0.7),
  ])
  upperPincerShape.lineTo(0.3, 0.54)
  upperPincerShape.splineThru([
    new THREE.Vector2(0.12, 0.48),
    new THREE.Vector2(0.02, 0.3),
    new THREE.Vector2(0.04, 0.02),
  ])
  upperPincerShape.closePath()
  add(bigElbow, extrudeShapeXY(upperPincerShape, 0.22), clawMat, [0.02, 0.66, 0])
  add(bigElbow, extrudeShapeXY(upperPincerShape, 0.16), clawTip, [0.03, 0.68, 0.03]).scale.set(0.92, 0.92, 1)
  // Serrated teeth on upper pincer inner edge.
  for (const [tx, ty, rz] of [[0.06, 0.96, -1.85], [0.18, 1.12, -2.1]] as Point[]) {
    const tooth = add(bigElbow, new THREE.ConeGeometry(0.042, 0.11, 16), clawTip, [tx, ty, 0])
    tooth.rotation.z = rz
  }

  // Movable lower pincer (`bigJaw`) hinged on the dark-slate inner wrist plate.
  const bigJaw = new THREE.Group()
  bigJaw.position.set(0.22, 0.62, 0)
  bigElbow.add(bigJaw)
  const jawPin = add(bigJaw, new THREE.CylinderGeometry(0.06, 0.06, 0.32, 20), steel)
  jawPin.rotation.x = Math.PI / 2
  const lowerPincerShape = new THREE.Shape()
  lowerPincerShape.moveTo(-0.08, -0.04)
  lowerPincerShape.lineTo(0.12, -0.02)
  lowerPincerShape.splineThru([
    new THREE.Vector2(0.22, 0.22),
    new THREE.Vector2(0.18, 0.48),
    new THREE.Vector2(0.06, 0.6),
  ])
  lowerPincerShape.lineTo(-0.04, 0.5)
  lowerPincerShape.splineThru([
    new THREE.Vector2(0.04, 0.28),
    new THREE.Vector2(-0.02, 0.08),
  ])
  lowerPincerShape.closePath()
  add(bigJaw, extrudeShapeXY(lowerPincerShape, 0.2), clawMat)
  for (const [tx, ty, rz] of [[0.01, 0.24, 1.2], [-0.02, 0.4, 1.05]] as Point[]) {
    const tooth = add(bigJaw, new THREE.ConeGeometry(0.038, 0.095, 16), clawTip, [tx, ty, 0])
    tooth.rotation.z = rz
  }

  // Left claw (+X, viewer's right/front): SMALLER coral-red organic smooth claw resting low in front with gold pincer tips.
  const smallShoulder = new THREE.Group()
  smallShoulder.position.set(0.86, 0.7, 0.42)
  smallShoulder.rotation.set(-0.75, 0, 0)
  root.add(smallShoulder)

  const smallArm1 = add(smallShoulder, smoothSphere, shellDeep, [0, -0.15, 0])
  smallArm1.scale.set(0.16, 0.22, 0.16)

  // Cancels shoulder X rotation so forearm/palm offsets stay cleanly world-aligned.
  const smallElbow = new THREE.Group()
  smallElbow.position.set(0, -0.32, 0)
  smallElbow.rotation.set(0.75, 0, 0)
  smallShoulder.add(smallElbow)

  const smallArm2 = add(smallElbow, smoothSphere, shellMat, [-0.18, -0.05, 0.2])
  smallArm2.rotation.set(0.2, 0.75, -0.25)
  smallArm2.scale.set(0.18, 0.17, 0.28)

  // Low organic smooth coral palm + gold pincer tips pointing inward-front (-X, +Z).
  const smallPalm = new THREE.Group()
  smallPalm.position.set(-0.38, -0.11, 0.42)
  smallPalm.rotation.set(0.08, 0.28, 0.05)
  smallElbow.add(smallPalm)

  const palmMesh = add(smallPalm, new THREE.SphereGeometry(0.26, 32, 22), shellMat)
  palmMesh.scale.set(1.25, 0.85, 0.95)

  // Gold pincer tips emerging from the front-inner face of the coral palm.
  const tipGeo = createLatheLimb(0.105, 0.018, 0.32, true, 22)
  const upperTip = add(smallPalm, tipGeo, clawTip, [-0.32, 0.08, 0.02])
  upperTip.rotation.set(0, 0, Math.PI / 2 - 0.14)
  upperTip.scale.set(0.85, 1, 1.08)

  const smallJaw = new THREE.Group()
  smallJaw.position.set(-0.18, -0.05, 0.02)
  smallPalm.add(smallJaw)
  const lowerTip = add(smallJaw, tipGeo, clawMat, [-0.14, -0.02, 0])
  lowerTip.rotation.set(0, 0, Math.PI / 2 + 0.22)
  lowerTip.scale.set(0.72, 0.88, 0.95)

  // --- Rest transforms & animation ---
  const rest = {
    bodyY: body.position.y,
    bigShoulder: bigShoulder.rotation.clone(),
    bigElbow: bigElbow.rotation.clone(),
    bigJaw: bigJaw.rotation.clone(),
    smallShoulder: smallShoulder.rotation.clone(),
    smallElbow: smallElbow.rotation.clone(),
    smallJaw: smallJaw.rotation.clone(),
    organicEye: organicEye.rotation.clone(),
    monoEye: monoEye.rotation.clone(),
  }

  function pose(mode: string, time: number) {
    const t = time
    const walking = mode === 'walk'
    const raised = mode === 'claw' || mode === 'greet'
    const bob = walking ? Math.abs(Math.sin(t * 6.4)) * 0.055
      : mode === 'claw' ? Math.abs(Math.sin(t * 4.2)) * 0.045
        : Math.sin(t * 1.6) * 0.02

    body.position.y = rest.bodyY + bob
    body.rotation.z = walking ? Math.sin(t * 6.4) * 0.04 : mode === 'greet' ? Math.sin(t * 2.2) * 0.06 : 0
    body.rotation.x = mode === 'claw' ? -0.05 : mode === 'greet' ? 0.04 : 0
    body.rotation.y = mode === 'greet' ? Math.sin(t * 1.4) * 0.1 : 0

    legs.forEach((leg, index) => {
      leg.group.rotation.copy(leg.rest)
      leg.knee.rotation.copy(leg.kneeRest)
      const swing = walking ? Math.sin(t * 6.4 + leg.phase) * 0.26 : 0
      leg.group.rotation.x = leg.rest.x + swing
      leg.group.rotation.z = leg.rest.z + leg.side * (walking ? Math.abs(swing) * 0.2 : 0)
      leg.knee.rotation.z = leg.kneeRest.z - leg.side * (walking ? Math.max(0, swing) * 0.35 : 0)
      if (mode === 'still' && t > 0) leg.knee.rotation.z += Math.sin(t * 1.6 + index) * 0.008
    })

    // Giant right mechanical claw animation.
    bigShoulder.rotation.copy(rest.bigShoulder)
    bigElbow.rotation.copy(rest.bigElbow)
    bigJaw.rotation.copy(rest.bigJaw)
    if (raised) {
      bigShoulder.rotation.z = rest.bigShoulder.z + 0.14 + Math.sin(t * 2.4) * 0.05
      bigElbow.rotation.z = rest.bigElbow.z - 0.1
      bigJaw.rotation.z = -0.14 - Math.abs(Math.sin(t * 3.4)) * 0.42
    } else {
      bigShoulder.rotation.z += Math.sin(t * (walking ? 6.4 : 1.6)) * (walking ? 0.08 : 0.025)
      bigJaw.rotation.z = -0.32 - Math.sin(t * 1.3) * 0.05
    }

    // Smaller left organic claw animation.
    smallShoulder.rotation.copy(rest.smallShoulder)
    smallElbow.rotation.copy(rest.smallElbow)
    smallJaw.rotation.copy(rest.smallJaw)
    if (mode === 'greet') {
      smallShoulder.rotation.z = rest.smallShoulder.z + 0.28 + Math.sin(t * 6.5) * 0.2
      smallJaw.rotation.z = 0.08 + Math.abs(Math.sin(t * 6.5)) * 0.2
    } else {
      smallShoulder.rotation.x += Math.sin(t * (walking ? 6.4 : 1.6) + 1) * (walking ? 0.1 : 0.02)
      smallJaw.rotation.z = 0.04 + Math.sin(t * 1.5) * 0.04
    }

    // Eyes: organic eye tracks & blinks; monocular lens stays rigid and scans subtly.
    organicEye.rotation.copy(rest.organicEye)
    monoEye.rotation.copy(rest.monoEye)
    organicEye.rotation.y += mode === 'greet' ? Math.sin(t * 1.4) * 0.16 : Math.sin(t * 0.7) * 0.08
    monoEye.rotation.y += mode === 'greet' ? Math.sin(t * 1.4) * 0.1 : Math.sin(t * 0.7 + 1) * 0.06
    const blinkPhase = t % 5.6
    const blink = Math.min(1, Math.min(Math.abs(blinkPhase - 1.8), Math.abs(blinkPhase - 4.4)) * 9)
    organicEye.scale.y = 0.25 + 0.75 * blink

    accent.emissiveIntensity = 0.75 + Math.sin(t * (mode === 'claw' ? 6 : 2.2)) * 0.25
  }

  function style(options: KeporgStyle) {
    shellMat.color.set(options.body ?? '#e2563c')
    shellDeep.color.set(options.body ?? '#e2563c').multiplyScalar(0.78)
    const clawHex = options.claw ?? '#f0a02a'
    clawMat.color.set(clawHex)
    clawTip.color.set(clawHex).lerp(new THREE.Color(0xfff0b8), 0.42)
    brassMat.color.set(clawHex)
    brassRim.color.copy(clawTip.color)
    plateMat.color.set(options.plate ?? '#f3e7c9')
    const glowHex = options.accent ?? '#4fe0d2'
    accent.color.set(glowHex)
    accent.emissive.set(glowHex)
    glow.color.set(glowHex).lerp(new THREE.Color(0xffffff), 0.5)
    glow.emissive.set(glowHex)
    lensMat.color.set(glowHex).multiplyScalar(0.45)
    lensMat.emissive.set(glowHex).multiplyScalar(0.35)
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

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

export interface StasiunStyle {
  wall?: string
  roof?: string
  trim?: string
  glow?: string
  wire?: boolean
}

const DECK_Y = 0.62
const HUT_X = -0.95
const HUT_Z = -0.68
const HUT_W = 2.84
const HUT_D = 1.94
const EAVE_Y = 1.98
const ROOF_R = 1.03

function finish(name: string, color: number, roughness = 0.56, metalness = 0.04) {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
  })
  material.name = name
  return material
}

// Merge static meshes inside a temporary source group into one mesh per material.
function bakeByMaterial(
  source: THREE.Group,
  target: THREE.Group,
  noShadowMaterials?: Set<THREE.Material>,
) {
  source.updateMatrixWorld(true)
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()

  source.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    geo.applyMatrix4(obj.matrixWorld)
    if (geo.hasAttribute('uv')) geo.deleteAttribute('uv')
    if (geo.hasAttribute('tangent')) geo.deleteAttribute('tangent')
    if (!geo.hasAttribute('normal')) geo.computeVertexNormals()
    let list = buckets.get(obj.material)
    if (!list) {
      list = []
      buckets.set(obj.material, list)
    }
    list.push(geo)
  })

  for (const [material, parts] of buckets) {
    const merged = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    const noShadow = noShadowMaterials?.has(material) ?? false
    mesh.castShadow = !noShadow
    mesh.receiveShadow = !noShadow
    if (noShadow) mesh.renderOrder = 2
    target.add(mesh)
  }
}

function makeMeterScreenTexture() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#0e4957'
    ctx.fillRect(0, 0, 128, 64)
    ctx.strokeStyle = '#38c7d6'
    ctx.lineWidth = 4
    ctx.strokeRect(4, 4, 120, 56)
    ctx.fillStyle = '#9cf8ff'
    ctx.font = 'bold 38px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('80', 64, 34)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Stasiun Perawatan: teal barrel-roof workshop on a wooden pier deck with
// beacon, tilted solar panels, antenna, dish, console, counter window,
// marine batteries, life ring, robotic repair arm, and holographic pad.
export function createStasiun() {
  const root = new THREE.Group()
  root.name = 'Stasiun Perawatan'

  const staticSource = new THREE.Group()

  // Smooth stylized vinyl/clay palette
  const wallMat = finish('Dinding', 0x3f8e8c, 0.58)
  const wallDarkMat = finish('Dinding gelap', 0x2d6f70, 0.62)
  const roofMat = finish('Atap', 0xf0e6cb, 0.55)
  const roofLineMat = finish('Garis atap', 0xd8cdb0, 0.6)
  const trimMat = finish('Rangka kuning', 0xf0c14b, 0.5, 0.08)
  const woodMat = finish('Dek kayu', 0xbc8150, 0.64, 0.02)
  const woodLightMat = finish('Papan terang', 0xc98f5b, 0.62, 0.02)
  const woodDarkMat = finish('Kayu tua', 0x8a5a34, 0.66, 0.02)
  const postMat = finish('Tiang kayu', 0xa06c3f, 0.65, 0.02)
  const ropeMat = finish('Tali', 0xdcc492, 0.72, 0)
  const metalMat = finish('Logam', 0x9aa5a8, 0.45, 0.36)
  const darkMetalMat = finish('Logam gelap', 0x384955, 0.5, 0.34)
  const yellowMetalMat = finish('Logam kuning', 0xefc14c, 0.44, 0.22)
  const navyMat = finish('Navy', 0x263a52, 0.54, 0.12)
  const solarMat = finish('Panel surya', 0x23385c, 0.28, 0.25)
  const glassMat = finish('Kaca', 0x2b6872, 0.22, 0.12)
  const coralMat = finish('Koral', 0xe8674d, 0.52)
  const whiteMat = finish('Putih', 0xf4f1e8, 0.52)
  const redMat = finish('Tombol merah', 0xd9523d, 0.48)
  const yellowBtnMat = finish('Tombol kuning', 0xf0c14b, 0.48)
  const greenBtnMat = finish('Tombol hijau', 0x4fb7a2, 0.48)
  const cyanMat = finish('Sian', 0x35b9c4, 0.52)
  const interiorMat = finish('Interior', 0x1b3f47, 0.76)

  const padGlowMat = finish('Pad menyala', 0x159fbd, 0.26, 0.05)
  padGlowMat.emissive.setHex(0x1fc8e0)
  padGlowMat.emissiveIntensity = 0.78

  const padCoreMat = finish('Pad inti', 0x9af5ff, 0.22, 0.05)
  padCoreMat.emissive.setHex(0x49e0f2)
  padCoreMat.emissiveIntensity = 1.05

  const padHaloMat = finish('Pad halo', 0x5eeeff, 0.2, 0)
  padHaloMat.emissive.setHex(0x49e0f2)
  padHaloMat.emissiveIntensity = 0.9
  padHaloMat.transparent = true
  padHaloMat.opacity = 0.26
  padHaloMat.side = THREE.DoubleSide
  padHaloMat.depthWrite = false

  const lampMat = finish('Lampu sorot', 0x72d8ff, 0.18, 0.04)
  lampMat.emissive.setHex(0x4fc3ff)
  lampMat.emissiveIntensity = 0.95
  lampMat.transparent = true
  lampMat.opacity = 0.78
  lampMat.depthWrite = false

  const lampCoreMat = finish('Inti lampu', 0xe8fbff, 0.18, 0.02)
  lampCoreMat.emissive.setHex(0xb8f0ff)
  lampCoreMat.emissiveIntensity = 1.45

  const warmMat = finish('Lampu hangat', 0xffe6a8, 0.35)
  warmMat.emissive.setHex(0xffd27a)
  warmMat.emissiveIntensity = 0.75

  const screenTex = makeMeterScreenTexture()
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0x4de8f5),
    emissiveIntensity: 0.85,
    roughness: 0.26,
    metalness: 0.05,
  })
  screenMat.name = 'Layar meter'

  const noShadowSet = new Set<THREE.Material>([lampMat, padHaloMat])

  // Cached geometry helpers
  const boxCache = new Map<string, THREE.BufferGeometry>()
  const cylCache = new Map<string, THREE.BufferGeometry>()
  const ballGeo = new THREE.SphereGeometry(1, 18, 12)

  function getBoxGeo(w: number, h: number, d: number, r: number) {
    const rad = Math.min(r, Math.min(w, h, d) * 0.45)
    const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${rad.toFixed(3)}`
    let g = boxCache.get(key)
    if (!g) {
      g = new RoundedBoxGeometry(w, h, d, 2, rad)
      boxCache.set(key, g)
    }
    return g
  }

  function getCylGeo(rt: number, rb: number, h: number, segs = 16) {
    const key = `${rt.toFixed(3)}_${rb.toFixed(3)}_${h.toFixed(3)}_${segs}`
    let g = cylCache.get(key)
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, segs)
      cylCache.set(key, g)
    }
    return g
  }

  function add(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: Point = [0, 0, 0],
    rot: Point = [0, 0, 0],
  ) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.rotation.set(...rot)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  function block(
    parent: THREE.Object3D,
    material: THREE.Material,
    at: Point,
    size: Point,
    radius = 0.025,
    rot: Point = [0, 0, 0],
  ) {
    return add(parent, getBoxGeo(size[0], size[1], size[2], radius), material, at, rot)
  }

  function cyl(
    parent: THREE.Object3D,
    material: THREE.Material,
    at: Point,
    rt: number,
    rb: number,
    h: number,
    segs = 16,
    rot: Point = [0, 0, 0],
  ) {
    return add(parent, getCylGeo(rt, rb, h, segs), material, at, rot)
  }

  function oval(parent: THREE.Object3D, material: THREE.Material, at: Point, radii: Point) {
    const mesh = add(parent, ballGeo, material, at)
    mesh.scale.set(...radii)
    return mesh
  }

  function tube(
    parent: THREE.Object3D,
    material: THREE.Material,
    points: Point[],
    radius: number,
    segments = 20,
    radialSegs = 8,
  ) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
    return add(parent, new THREE.TubeGeometry(curve, segments, radius, radialSegs, false), material)
  }

  function porthole(parent: THREE.Object3D, x: number, y: number, z: number, axis: 'x' | 'z', radius: number) {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    if (axis === 'x') g.rotation.y = Math.PI / 2
    parent.add(g)
    add(g, new THREE.TorusGeometry(radius + 0.042, 0.048, 10, 24), trimMat)
    add(g, new THREE.TorusGeometry(radius + 0.006, 0.022, 8, 24), darkMetalMat, [0, 0, 0.022])
    cyl(g, glassMat, [0, 0, -0.005], radius, radius, 0.06, 22, [Math.PI / 2, 0, 0])
  }

  function louverVent(
    parent: THREE.Object3D,
    at: Point,
    rot: Point,
    w: number,
    h: number,
    d: number,
    slats = 4,
  ) {
    const g = new THREE.Group()
    g.position.set(...at)
    g.rotation.set(...rot)
    parent.add(g)
    block(g, darkMetalMat, [0, 0, 0], [w, h, d], 0.02)
    block(g, metalMat, [0, h * 0.4, 0], [w - 0.06, 0.03, d - 0.06], 0.01)
    for (let i = 0; i < slats; i++) {
      const t = (i / Math.max(1, slats - 1) - 0.5) * (d - 0.1)
      block(g, metalMat, [0, h * 0.48, t], [w - 0.09, 0.028, 0.042], 0.008, [0.35, 0, 0])
    }
  }

  function solarPanelPair(parent: THREE.Object3D, centerX: number, slopeTheta: number) {
    const y = EAVE_Y + (ROOF_R + 0.015) * Math.cos(slopeTheta)
    const z = HUT_Z + (ROOF_R + 0.015) * Math.sin(slopeTheta)
    for (const dx of [-0.32, 0.32]) {
      const u = new THREE.Group()
      u.position.set(centerX + dx, y, z)
      u.rotation.x = slopeTheta
      parent.add(u)
      // Outer metallic/slate frame + dark-blue solar surface
      block(u, darkMetalMat, [0, 0, 0], [0.58, 0.05, 0.68], 0.018)
      block(u, solarMat, [0, 0.01, 0], [0.51, 0.044, 0.61], 0.01)
      // Crisp white cell grid lines
      for (const gx of [-0.125, 0.125]) {
        block(u, whiteMat, [gx, 0.024, 0], [0.014, 0.022, 0.59], 0.004)
      }
      for (const gz of [-0.15, 0, 0.15]) {
        block(u, whiteMat, [0, 0.024, gz], [0.49, 0.022, 0.014], 0.004)
      }
    }
  }

  // ------------------------------------------------------------------ Deck
  block(staticSource, woodDarkMat, [0, DECK_Y - 0.09, 0], [6.34, 0.14, 4.74], 0.025)
  const plankCount = 19
  for (let i = 0; i < plankCount; i++) {
    const z = -2.23 + i * 0.2478
    block(staticSource, i % 2 ? woodMat : woodLightMat, [0, DECK_Y - 0.025, z], [6.24, 0.064, 0.228], 0.016)
  }
  // Sturdy pier support posts under the deck
  for (const x of [-2.95, -1.0, 1.0, 2.95]) {
    for (const z of [-2.14, 2.14]) {
      block(staticSource, woodDarkMat, [x, 0.27, z], [0.22, 0.54, 0.22], 0.025)
    }
  }
  for (const x of [-2.95, 2.95]) {
    block(staticSource, woodDarkMat, [x, 0.27, 0], [0.22, 0.54, 0.22], 0.025)
  }

  // --------------------------------------------------------------- Railing
  const railChains: Point[][] = [
    [[-3.04, 0, -2.26], [-3.04, 0, -0.75], [-3.04, 0, 0.75], [-3.04, 0, 2.26]],
    [[-3.04, 0, 2.26], [-1.9, 0, 2.26], [-0.75, 0, 2.26], [0.35, 0, 2.26]],
    [[1.85, 0, 2.26], [3.04, 0, 2.26]],
    [[3.04, 0, 2.26], [3.04, 0, 0.75], [3.04, 0, -0.75], [3.04, 0, -2.26]],
    [[3.04, 0, -2.26], [1.52, 0, -2.26], [0, 0, -2.26], [-1.52, 0, -2.26], [-3.04, 0, -2.26]],
  ]
  const seenPosts = new Set<string>()
  const ropeY = DECK_Y + 0.45
  for (const chain of railChains) {
    for (let i = 0; i < chain.length; i++) {
      const [x, , z] = chain[i]
      const key = `${x.toFixed(2)},${z.toFixed(2)}`
      if (!seenPosts.has(key)) {
        seenPosts.add(key)
        cyl(staticSource, postMat, [x, DECK_Y + 0.29, z], 0.078, 0.092, 0.58, 14)
        oval(staticSource, woodDarkMat, [x, DECK_Y + 0.59, z], [0.082, 0.032, 0.082])
        add(staticSource, new THREE.TorusGeometry(0.084, 0.02, 8, 16), ropeMat, [x, ropeY, z], [Math.PI / 2, 0, 0])
      }
      if (i < chain.length - 1) {
        const [x1, , z1] = chain[i + 1]
        tube(
          staticSource,
          ropeMat,
          [
            [x, ropeY, z],
            [(x + x1) / 2, ropeY - 0.1, (z + z1) / 2],
            [x1, ropeY, z1],
          ],
          0.026,
          10,
          7,
        )
      }
    }
  }

  // ----------------------------------------------------------------- Stairs (front-right, aligned to pad)
  const stairX = 1.1
  for (let i = 0; i < 3; i++) {
    block(
      staticSource,
      i % 2 ? woodMat : woodLightMat,
      [stairX, DECK_Y - 0.14 - i * 0.16, 2.5 + i * 0.28],
      [1.24, 0.085, 0.3],
      0.02,
    )
  }
  for (const side of [-1, 1]) {
    block(staticSource, postMat, [stairX + side * 0.65, 0.29, 2.79], [0.11, 0.14, 1.15], 0.02, [0.49, 0, 0])
    block(staticSource, woodDarkMat, [stairX + side * 0.65, 0.1, 3.16], [0.11, 0.2, 0.16], 0.015)
  }

  // -------------------------------------------------------------- Building
  const wallLeftX = HUT_X - HUT_W / 2 // -2.37
  const wallRightX = HUT_X + HUT_W / 2 // +0.47
  const wallBackZ = HUT_Z - HUT_D / 2 // -1.65
  const wallFrontZ = HUT_Z + HUT_D / 2 // +0.29
  const wallH = EAVE_Y - DECK_Y // 1.36
  const wallMidY = DECK_Y + wallH / 2 // 1.30

  // Back, left, right walls
  block(staticSource, wallMat, [HUT_X, wallMidY, wallBackZ], [HUT_W, wallH, 0.12], 0.025)
  block(staticSource, wallMat, [wallLeftX, wallMidY, HUT_Z], [0.12, wallH, HUT_D], 0.025)
  block(staticSource, wallMat, [wallRightX, wallMidY, HUT_Z], [0.12, wallH, HUT_D], 0.025)

  // Front wall around serving counter window (opening x in [-1.24, +0.34], y in [1.22, 1.88])
  block(staticSource, wallMat, [HUT_X, 0.92, wallFrontZ], [HUT_W, 0.6, 0.12], 0.025)
  block(staticSource, wallMat, [HUT_X, 1.93, wallFrontZ], [HUT_W, 0.12, 0.12], 0.025)
  block(staticSource, wallMat, [-1.805, wallMidY, wallFrontZ], [1.13, wallH, 0.12], 0.025)
  block(staticSource, wallMat, [0.405, wallMidY, wallFrontZ], [0.15, wallH, 0.12], 0.025)

  // Vertical plank battens
  for (const z of [-1.3, -0.88, -0.46, -0.04]) {
    block(staticSource, wallDarkMat, [wallLeftX - 0.056, wallMidY, z], [0.02, wallH - 0.16, 0.055], 0.008)
    block(staticSource, wallDarkMat, [wallRightX + 0.056, wallMidY, z], [0.02, wallH - 0.16, 0.055], 0.008)
  }
  for (let x = -2.05; x <= 0.25; x += 0.36) {
    block(staticSource, wallDarkMat, [x, wallMidY, wallBackZ - 0.056], [0.055, wallH - 0.16, 0.02], 0.008)
  }
  for (const x of [-2.12, -1.78, -1.44]) {
    block(staticSource, wallDarkMat, [x, wallMidY, wallFrontZ + 0.056], [0.055, wallH - 0.16, 0.02], 0.008)
  }

  // Dark-slate baseboard
  block(staticSource, darkMetalMat, [HUT_X, DECK_Y + 0.08, wallFrontZ + 0.04], [HUT_W - 0.04, 0.16, 0.06], 0.015)
  block(staticSource, darkMetalMat, [HUT_X, DECK_Y + 0.08, wallBackZ - 0.04], [HUT_W - 0.04, 0.16, 0.06], 0.015)
  block(staticSource, darkMetalMat, [wallLeftX - 0.04, DECK_Y + 0.08, HUT_Z], [0.06, 0.16, HUT_D - 0.04], 0.015)
  block(staticSource, darkMetalMat, [wallRightX + 0.04, DECK_Y + 0.08, HUT_Z], [0.06, 0.16, HUT_D - 0.04], 0.015)

  // Yellow corner posts
  for (const x of [wallLeftX - 0.03, wallRightX + 0.03]) {
    for (const z of [wallBackZ - 0.03, wallFrontZ + 0.03]) {
      block(staticSource, trimMat, [x, wallMidY, z], [0.13, wallH + 0.04, 0.13], 0.028)
    }
  }

  // -------------------------------------------------------------- Barrel Roof
  const roofShellShape = new THREE.Shape()
  roofShellShape.absarc(0, 0, ROOF_R + 0.04, 0, Math.PI, false)
  roofShellShape.absarc(0, 0, ROOF_R - 0.04, Math.PI, 0, true)
  roofShellShape.closePath()
  const roofShellGeo = new THREE.ExtrudeGeometry(roofShellShape, {
    depth: HUT_W + 0.24,
    bevelEnabled: false,
    curveSegments: 32,
  })
  roofShellGeo.rotateY(Math.PI / 2)
  add(staticSource, roofShellGeo, roofMat, [wallLeftX - 0.12, EAVE_Y, HUT_Z])

  // Gable arch walls (-X and +X)
  const archShape = new THREE.Shape()
  archShape.moveTo(-(ROOF_R - 0.03), 0)
  archShape.absarc(0, 0, ROOF_R - 0.03, Math.PI, 0, true)
  archShape.closePath()
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.1, bevelEnabled: false, curveSegments: 28 })
  archGeo.rotateY(Math.PI / 2)
  add(staticSource, archGeo, wallMat, [wallLeftX - 0.05, EAVE_Y, HUT_Z])
  add(staticSource, archGeo, wallMat, [wallRightX - 0.05, EAVE_Y, HUT_Z])

  // Roof panel ribs & yellow arch/eave trim
  for (const x of [-2.05, -1.32, -0.58, 0.16]) {
    add(
      staticSource,
      new THREE.TorusGeometry(ROOF_R + 0.038, 0.018, 8, 30, Math.PI),
      roofLineMat,
      [x, EAVE_Y, HUT_Z],
      [0, Math.PI / 2, 0],
    )
  }
  for (const x of [wallLeftX - 0.08, wallRightX + 0.08]) {
    add(
      staticSource,
      new THREE.TorusGeometry(ROOF_R + 0.045, 0.058, 10, 32, Math.PI),
      trimMat,
      [x, EAVE_Y, HUT_Z],
      [0, Math.PI / 2, 0],
    )
  }
  block(staticSource, trimMat, [HUT_X, EAVE_Y + 0.01, wallFrontZ + 0.06], [HUT_W + 0.3, 0.13, 0.13], 0.03)
  block(staticSource, trimMat, [HUT_X, EAVE_Y + 0.01, wallBackZ - 0.06], [HUT_W + 0.3, 0.13, 0.13], 0.03)

  // Gable portholes + Left wall large porthole
  porthole(staticSource, wallLeftX - 0.06, EAVE_Y + 0.42, HUT_Z, 'x', 0.17)
  porthole(staticSource, wallRightX + 0.06, EAVE_Y + 0.42, HUT_Z, 'x', 0.17)
  porthole(staticSource, wallLeftX - 0.055, 1.38, HUT_Z - 0.28, 'x', 0.22)

  // Roof slopes: Front (+Z) vent left + 2 solar panels right; Back (-Z) 2 solar panels left + vent right
  louverVent(staticSource, [-1.62, EAVE_Y + ROOF_R * Math.cos(0.74), HUT_Z + ROOF_R * Math.sin(0.74)], [0.74, 0, 0], 0.46, 0.1, 0.36, 4)
  solarPanelPair(staticSource, -0.22, 0.5)
  solarPanelPair(staticSource, -1.62, -0.5)
  louverVent(staticSource, [-0.22, EAVE_Y + ROOF_R * Math.cos(0.74), HUT_Z - ROOF_R * Math.sin(0.74)], [-0.74, 0, 0], 0.46, 0.1, 0.36, 4)

  // -------------------------------------------------------------- Roof Crest (Beacon, Antenna, Dish)
  const beaconAt: Point = [-1.62, EAVE_Y + ROOF_R + 0.02, HUT_Z]
  cyl(staticSource, darkMetalMat, beaconAt, 0.23, 0.27, 0.12, 22)
  cyl(staticSource, metalMat, [beaconAt[0], beaconAt[1] + 0.08, beaconAt[2]], 0.17, 0.19, 0.06, 20)
  add(staticSource, new THREE.TorusGeometry(0.185, 0.028, 8, 22), metalMat, [beaconAt[0], beaconAt[1] + 0.065, beaconAt[2]], [Math.PI / 2, 0, 0])

  const beaconGlow = new THREE.Group()
  beaconGlow.name = 'Lampu sorot'
  beaconGlow.position.set(beaconAt[0], beaconAt[1] + 0.1, beaconAt[2])
  root.add(beaconGlow)
  const domeMesh = add(
    beaconGlow,
    new THREE.SphereGeometry(0.175, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    lampMat,
    [0, 0.07, 0],
  )
  domeMesh.scale.y = 1.24
  domeMesh.castShadow = false
  domeMesh.renderOrder = 2
  cyl(beaconGlow, lampMat, [0, 0.035, 0], 0.168, 0.168, 0.07, 22).castShadow = false
  oval(beaconGlow, lampCoreMat, [0, 0.12, 0], [0.085, 0.105, 0.085]).castShadow = false

  // Tall grey antenna mast with dipole bars
  const antAt: Point = [-0.56, EAVE_Y + ROOF_R + 0.01, HUT_Z - 0.16]
  block(staticSource, darkMetalMat, antAt, [0.22, 0.1, 0.22], 0.025)
  cyl(staticSource, metalMat, [antAt[0], antAt[1] + 0.6, antAt[2]], 0.024, 0.038, 1.14, 12)
  cyl(staticSource, metalMat, [antAt[0], antAt[1] + 0.9, antAt[2]], 0.016, 0.016, 0.38, 10, [0, 0, Math.PI / 2])
  cyl(staticSource, metalMat, [antAt[0], antAt[1] + 1.02, antAt[2]], 0.016, 0.016, 0.28, 10, [0, 0, Math.PI / 2])
  block(staticSource, darkMetalMat, [antAt[0] + 0.08, antAt[1] + 0.72, antAt[2]], [0.12, 0.16, 0.12], 0.02)
  oval(staticSource, metalMat, [antAt[0], antAt[1] + 1.18, antAt[2]], [0.04, 0.04, 0.04])

  // Satellite dish (animated azimuth scan in lampu pose)
  const dishAt: Point = [-0.02, EAVE_Y + ROOF_R + 0.01, HUT_Z + 0.06]
  cyl(staticSource, darkMetalMat, dishAt, 0.14, 0.18, 0.1, 18)
  const dishPivot = new THREE.Group()
  dishPivot.position.set(dishAt[0], dishAt[1] + 0.06, dishAt[2])
  dishPivot.rotation.y = -0.45
  root.add(dishPivot)

  const dishVisual = new THREE.Group()
  cyl(dishVisual, metalMat, [0, 0.12, 0], 0.035, 0.045, 0.22, 12)
  const bowlGroup = new THREE.Group()
  bowlGroup.position.set(0, 0.3, 0)
  bowlGroup.rotation.x = 0.72
  dishVisual.add(bowlGroup)
  const dishPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.14, 0.03),
    new THREE.Vector2(0.26, 0.1),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.33, 0.21),
    new THREE.Vector2(0.3, 0.21),
    new THREE.Vector2(0.24, 0.12),
    new THREE.Vector2(0.12, 0.05),
    new THREE.Vector2(0.01, 0.025),
  ]
  add(bowlGroup, new THREE.LatheGeometry(dishPts, 24), roofMat)
  add(bowlGroup, new THREE.TorusGeometry(0.315, 0.018, 8, 24), metalMat, [0, 0.2, 0], [Math.PI / 2, 0, 0])
  cyl(bowlGroup, metalMat, [0, 0.22, 0], 0.018, 0.02, 0.38, 10)
  oval(bowlGroup, darkMetalMat, [0, 0.42, 0], [0.05, 0.06, 0.05])
  bakeByMaterial(dishVisual, dishPivot)

  // ---------------------------------------------------- Front Wall (+Z): Bulkhead, Console & Counter Window
  // Warm-glowing caged bulkhead light (front-left)
  const bhX = -1.8
  const bhY = 1.66
  const bhZ = wallFrontZ + 0.065
  cyl(staticSource, darkMetalMat, [bhX, bhY, bhZ], 0.14, 0.15, 0.04, 18, [Math.PI / 2, 0, 0])
  oval(staticSource, warmMat, [bhX, bhY, bhZ + 0.03], [0.095, 0.11, 0.075])
  add(staticSource, new THREE.TorusGeometry(0.11, 0.012, 6, 16, Math.PI), darkMetalMat, [bhX, bhY, bhZ + 0.02], [0, Math.PI / 2, 0])
  add(staticSource, new THREE.TorusGeometry(0.11, 0.012, 6, 16, Math.PI), darkMetalMat, [bhX, bhY, bhZ + 0.02], [Math.PI / 2, 0, 0])

  // Grey control console (front-left)
  const con = new THREE.Group()
  con.position.set(-1.8, DECK_Y, wallFrontZ + 0.27)
  con.rotation.y = 0.08
  staticSource.add(con)
  block(con, metalMat, [0, 0.34, 0], [0.56, 0.68, 0.34], 0.035)
  block(con, darkMetalMat, [0, 0.18, 0.165], [0.42, 0.22, 0.03], 0.015)
  for (const sy of [0.12, 0.18, 0.24]) {
    block(con, metalMat, [0, sy, 0.182], [0.34, 0.024, 0.02], 0.006)
  }
  const slopeHead = new THREE.Group()
  slopeHead.position.set(0, 0.63, 0.02)
  slopeHead.rotation.x = 0.42
  con.add(slopeHead)
  block(slopeHead, darkMetalMat, [0, 0, 0], [0.52, 0.16, 0.34], 0.025)
  // 2 round analog gauges
  for (const gx of [-0.13, 0.11]) {
    cyl(slopeHead, whiteMat, [gx, 0.082, -0.05], 0.082, 0.082, 0.024, 20)
    add(slopeHead, new THREE.TorusGeometry(0.086, 0.014, 8, 20), darkMetalMat, [gx, 0.095, -0.05], [Math.PI / 2, 0, 0])
    block(slopeHead, redMat, [gx + 0.018, 0.1, -0.06], [0.012, 0.01, 0.06], 0.003, [0, -0.45, 0])
  }
  // 4 colored buttons
  ;[redMat, yellowBtnMat, greenBtnMat, cyanMat].forEach((m, i) => {
    block(slopeHead, m, [-0.17 + i * 0.085, 0.085, 0.08], [0.058, 0.032, 0.048], 0.01)
  })
  // Red-tipped lever
  cyl(slopeHead, metalMat, [0.19, 0.13, 0.075], 0.012, 0.012, 0.11, 10, [-0.25, 0, 0])
  oval(slopeHead, redMat, [0.19, 0.185, 0.06], [0.03, 0.03, 0.03])

  // Open recessed workshop counter window (front-right)
  const winX = -0.45
  block(staticSource, interiorMat, [winX, 1.56, wallFrontZ - 0.72], [1.62, 0.74, 0.05], 0.015)
  block(staticSource, interiorMat, [winX - 0.78, 1.56, wallFrontZ - 0.36], [0.05, 0.74, 0.72], 0.015)
  block(staticSource, interiorMat, [winX + 0.78, 1.56, wallFrontZ - 0.36], [0.05, 0.74, 0.72], 0.015)
  block(staticSource, interiorMat, [winX, 1.9, wallFrontZ - 0.36], [1.6, 0.05, 0.72], 0.015)
  // Interior shelf + bottles/cans/toolbox
  block(staticSource, woodMat, [winX, 1.44, wallFrontZ - 0.56], [1.48, 0.055, 0.28], 0.012)
  const shelfBottles: [number, number, THREE.Material][] = [
    [-1.02, 0.18, cyanMat],
    [-0.84, 0.24, yellowBtnMat],
    [-0.66, 0.16, coralMat],
    [-0.48, 0.21, greenBtnMat],
  ]
  for (const [bx, bh, bm] of shelfBottles) {
    cyl(staticSource, bm, [bx, 1.47 + bh / 2, wallFrontZ - 0.56], 0.048, 0.055, bh, 12)
    cyl(staticSource, darkMetalMat, [bx, 1.47 + bh + 0.025, wallFrontZ - 0.56], 0.024, 0.028, 0.05, 10)
  }
  // Toolbox inside shelf
  block(staticSource, navyMat, [-0.1, 1.55, wallFrontZ - 0.55], [0.3, 0.16, 0.18], 0.02)
  block(staticSource, coralMat, [-0.1, 1.63, wallFrontZ - 0.55], [0.31, 0.04, 0.19], 0.012)
  block(staticSource, metalMat, [-0.1, 1.67, wallFrontZ - 0.55], [0.14, 0.03, 0.03], 0.008)
  // Warm interior light
  oval(staticSource, warmMat, [winX, 1.84, wallFrontZ - 0.3], [0.09, 0.045, 0.09])

  // Wooden counter ledge & corbels + items on counter
  block(staticSource, woodMat, [winX, 1.21, wallFrontZ + 0.12], [1.66, 0.08, 0.42], 0.022)
  block(staticSource, woodDarkMat, [winX - 0.68, 1.13, wallFrontZ + 0.11], [0.07, 0.12, 0.2], 0.012)
  block(staticSource, woodDarkMat, [winX + 0.68, 1.13, wallFrontZ + 0.11], [0.07, 0.12, 0.2], 0.012)
  block(staticSource, navyMat, [-0.72, 1.27, wallFrontZ + 0.12], [0.18, 0.045, 0.22], 0.015)
  cyl(staticSource, cyanMat, [-0.22, 1.31, wallFrontZ + 0.14], 0.045, 0.042, 0.14, 12)
  block(staticSource, yellowBtnMat, [-0.02, 1.275, wallFrontZ + 0.15], [0.12, 0.055, 0.14], 0.015)

  // Sloped teal awning visor with yellow brackets & trim
  block(staticSource, wallDarkMat, [winX, 1.91, wallFrontZ + 0.24], [1.7, 0.055, 0.46], 0.02, [0.36, 0, 0])
  block(staticSource, trimMat, [winX, 1.82, wallFrontZ + 0.44], [1.72, 0.04, 0.05], 0.012, [0.36, 0, 0])
  for (const side of [-1, 1]) {
    block(staticSource, trimMat, [winX + side * 0.81, 1.89, wallFrontZ + 0.24], [0.06, 0.065, 0.44], 0.015, [0.36, 0, 0])
  }

  // ---------------------------------------------------- Left Wall (-X) & Left Deck
  // Small vent grille above/beside porthole
  louverVent(staticSource, [wallLeftX - 0.06, 1.66, HUT_Z + 0.18], [0, 0, Math.PI / 2], 0.22, 0.05, 0.28, 3)

  // Grey meter box with glowing "80" screen & cables
  const meterZ = HUT_Z + 0.62
  block(staticSource, metalMat, [wallLeftX - 0.09, 1.34, meterZ], [0.12, 0.44, 0.34], 0.025)
  block(staticSource, darkMetalMat, [wallLeftX - 0.145, 1.4, meterZ], [0.03, 0.2, 0.26], 0.012)
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), screenMat)
  screenMesh.position.set(wallLeftX - 0.162, 1.4, meterZ)
  screenMesh.rotation.y = -Math.PI / 2
  root.add(screenMesh)
  cyl(staticSource, darkMetalMat, [wallLeftX - 0.15, 1.21, meterZ - 0.06], 0.03, 0.03, 0.03, 12, [0, 0, Math.PI / 2])
  cyl(staticSource, coralMat, [wallLeftX - 0.15, 1.21, meterZ + 0.06], 0.026, 0.026, 0.03, 12, [0, 0, Math.PI / 2])

  // Cables from meter box down to batteries and deck
  tube(
    staticSource,
    darkMetalMat,
    [
      [wallLeftX - 0.09, 1.12, meterZ - 0.06],
      [wallLeftX - 0.14, 0.84, meterZ - 0.04],
      [-2.62, DECK_Y + 0.32, 0.42],
    ],
    0.024,
    14,
  )
  tube(
    staticSource,
    yellowBtnMat,
    [
      [wallLeftX - 0.09, 1.12, meterZ + 0.06],
      [wallLeftX - 0.14, 0.78, meterZ + 0.12],
      [-2.42, DECK_Y + 0.04, 0.85],
      [-1.95, DECK_Y + 0.04, 1.22],
      [-1.15, DECK_Y + 0.04, 1.38],
      [-0.25, DECK_Y + 0.04, 1.36],
      [0.42, DECK_Y + 0.06, 1.24],
    ],
    0.028,
    30,
  )

  // 2 dark-slate marine batteries with yellow terminals on left deck
  for (const bz of [0.36, 0.88]) {
    const bat = new THREE.Group()
    bat.position.set(-2.68, DECK_Y, bz)
    staticSource.add(bat)
    block(bat, darkMetalMat, [0, 0.17, 0], [0.42, 0.34, 0.4], 0.028)
    block(bat, navyMat, [0, 0.35, 0], [0.44, 0.06, 0.42], 0.018)
    cyl(bat, trimMat, [-0.11, 0.4, -0.09], 0.036, 0.04, 0.055, 12)
    cyl(bat, trimMat, [0.11, 0.4, 0.09], 0.036, 0.04, 0.055, 12)
  }

  // Orange-and-white life ring mounted on front-left rope railing
  const buoy = new THREE.Group()
  buoy.position.set(-3.09, DECK_Y + 0.33, 1.56)
  buoy.rotation.y = Math.PI / 2
  staticSource.add(buoy)
  add(buoy, new THREE.TorusGeometry(0.25, 0.078, 12, 26), coralMat)
  for (let i = 0; i < 4; i++) {
    add(buoy, new THREE.TorusGeometry(0.25, 0.083, 10, 10, Math.PI / 3), whiteMat, [0, 0, 0], [0, 0, i * (Math.PI / 2) + 0.35])
  }

  // Dark coiled power cable on front deck connecting console/meter to glowing pad
  tube(
    staticSource,
    darkMetalMat,
    [
      [-1.78, DECK_Y + 0.04, 0.92],
      [-1.42, DECK_Y + 0.04, 1.38],
      [-0.85, DECK_Y + 0.04, 1.56],
      [-0.18, DECK_Y + 0.04, 1.52],
      [0.38, DECK_Y + 0.06, 1.32],
    ],
    0.032,
    24,
  )
  for (let i = 0; i < 3; i++) {
    add(
      staticSource,
      new THREE.TorusGeometry(0.25 - i * 0.018, 0.044, 10, 22),
      darkMetalMat,
      [-0.74, DECK_Y + 0.055 + i * 0.032, 1.56],
      [Math.PI / 2, 0, i * 0.35],
    )
  }

  // ---------------------------------------------------- Back Wall (-Z)
  // Upper louvered vent grille + lower metal service hatch door (+X side of back wall)
  louverVent(staticSource, [-0.15, 1.66, wallBackZ - 0.06], [-Math.PI / 2, 0, 0], 0.44, 0.05, 0.28, 4)
  block(staticSource, metalMat, [-0.18, 1.04, wallBackZ - 0.065], [0.56, 0.56, 0.05], 0.02)
  block(staticSource, darkMetalMat, [-0.18, 1.04, wallBackZ - 0.08], [0.44, 0.44, 0.03], 0.015)
  for (const hy of [0.88, 1.2]) {
    block(staticSource, darkMetalMat, [0.06, hy, wallBackZ - 0.095], [0.06, 0.04, 0.025], 0.006)
  }
  block(staticSource, trimMat, [-0.36, 1.04, wallBackZ - 0.1], [0.035, 0.09, 0.03], 0.008)

  // Wall junction box & conduit pipes
  block(staticSource, metalMat, [-1.14, 1.4, wallBackZ - 0.08], [0.3, 0.32, 0.09], 0.02)
  block(staticSource, darkMetalMat, [-1.14, 1.4, wallBackZ - 0.12], [0.22, 0.24, 0.03], 0.012)
  oval(staticSource, cyanMat, [-1.14, 1.44, wallBackZ - 0.14], [0.035, 0.035, 0.02])
  tube(
    staticSource,
    darkMetalMat,
    [
      [-1.14, 1.24, wallBackZ - 0.09],
      [-1.14, 0.9, wallBackZ - 0.09],
      [-0.75, 0.88, wallBackZ - 0.09],
      [-0.5, 0.72, wallBackZ - 0.09],
    ],
    0.026,
    18,
  )
  tube(
    staticSource,
    darkMetalMat,
    [
      [-1.29, 1.42, wallBackZ - 0.09],
      [-1.65, 1.42, wallBackZ - 0.09],
      [-1.95, 1.56, wallBackZ - 0.12],
    ],
    0.028,
    14,
  )

  // Curved dark-slate exhaust pipe rising up the back-left corner and curving outward above the eave
  cyl(staticSource, metalMat, [-1.96, 1.62, wallBackZ - 0.08], 0.11, 0.11, 0.06, 16, [Math.PI / 2, 0, 0])
  tube(
    staticSource,
    darkMetalMat,
    [
      [-1.96, 1.62, wallBackZ - 0.1],
      [-1.96, 1.72, wallBackZ - 0.22],
      [-1.96, 2.28, wallBackZ - 0.22],
      [-2.04, 2.52, wallBackZ - 0.22],
      [-2.24, 2.56, wallBackZ - 0.26],
    ],
    0.072,
    24,
    12,
  )
  cyl(staticSource, metalMat, [-2.26, 2.56, wallBackZ - 0.26], 0.086, 0.086, 0.05, 14, [0, 0, Math.PI / 2])

  // ------------------------------------------------------- Glowing Holographic Pad (front-right)
  const padX = 1.08
  const padZ = 1.18
  // Static dark-slate stepped rim
  cyl(staticSource, darkMetalMat, [padX, DECK_Y + 0.045, padZ], 0.78, 0.84, 0.09, 32)
  cyl(staticSource, metalMat, [padX, DECK_Y + 0.095, padZ], 0.7, 0.74, 0.03, 32)

  const pad = new THREE.Group()
  pad.name = 'Pad perawatan'
  pad.position.set(padX, DECK_Y, padZ)
  root.add(pad)

  // Static glowing base + 4 corner lugs baked into 2 meshes
  const padBaseSrc = new THREE.Group()
  cyl(padBaseSrc, padGlowMat, [0, 0.112, 0], 0.62, 0.63, 0.036, 32)
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4
    block(padBaseSrc, padCoreMat, [Math.cos(a) * 0.73, 0.112, Math.sin(a) * 0.73], [0.22, 0.065, 0.14], 0.02, [0, -a + Math.PI / 2, 0])
  }
  bakeByMaterial(padBaseSrc, pad)

  // Animated concentric rings & spokes
  const padRings = new THREE.Group()
  padRings.position.y = 0.136
  pad.add(padRings)
  const padRingsSrc = new THREE.Group()
  add(padRingsSrc, new THREE.TorusGeometry(0.45, 0.026, 8, 32), padCoreMat, [0, 0, 0], [Math.PI / 2, 0, 0])
  add(padRingsSrc, new THREE.TorusGeometry(0.24, 0.022, 8, 28), padCoreMat, [0, 0.002, 0], [Math.PI / 2, 0, 0])
  cyl(padRingsSrc, padCoreMat, [0, 0.002, 0], 0.085, 0.09, 0.022, 18)
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2)
    block(padRingsSrc, padCoreMat, [Math.cos(a) * 0.345, 0, Math.sin(a) * 0.345], [0.04, 0.016, 0.16], 0.006, [0, -a + Math.PI / 2, 0])
  }
  bakeByMaterial(padRingsSrc, padRings)

  // Subtle translucent rising energy ring
  const padHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.61, 0.24, 32, 1, true),
    padHaloMat,
  )
  padHalo.position.y = 0.24
  padHalo.renderOrder = 2
  pad.add(padHalo)

  // ------------------------------------------------------------ Articulated Yellow Robotic Repair Arm
  const armX = 2.22
  const armZ = 0.34
  // Static pedestal on deck
  cyl(staticSource, darkMetalMat, [armX, DECK_Y + 0.06, armZ], 0.32, 0.36, 0.12, 24)
  cyl(staticSource, metalMat, [armX, DECK_Y + 0.15, armZ], 0.26, 0.29, 0.08, 22)
  add(staticSource, new THREE.TorusGeometry(0.27, 0.028, 8, 24), trimMat, [armX, DECK_Y + 0.19, armZ], [Math.PI / 2, 0, 0])

  const robot = new THREE.Group()
  robot.name = 'Lengan robot'
  robot.position.set(armX, DECK_Y, armZ)
  root.add(robot)

  const armYaw = new THREE.Group()
  armYaw.position.set(0, 0.21, 0)
  robot.add(armYaw)
  const yawSrc = new THREE.Group()
  cyl(yawSrc, darkMetalMat, [0, 0.06, 0], 0.19, 0.22, 0.12, 18)
  block(yawSrc, darkMetalMat, [0, 0.14, 0], [0.24, 0.14, 0.28], 0.04)
  bakeByMaterial(yawSrc, armYaw)

  const arm1 = new THREE.Group()
  arm1.position.set(0, 0.16, 0)
  armYaw.add(arm1)
  const arm1Src = new THREE.Group()
  cyl(arm1Src, darkMetalMat, [0, 0, 0], 0.15, 0.15, 0.3, 18, [Math.PI / 2, 0, 0])
  cyl(arm1Src, metalMat, [0, 0, 0], 0.075, 0.075, 0.33, 14, [Math.PI / 2, 0, 0])
  block(arm1Src, yellowMetalMat, [0, 0.39, 0], [0.23, 0.72, 0.24], 0.065)
  block(arm1Src, darkMetalMat, [0, 0.2, 0], [0.25, 0.07, 0.26], 0.02)
  cyl(arm1Src, darkMetalMat, [0, 0.76, 0], 0.145, 0.145, 0.28, 18, [Math.PI / 2, 0, 0])
  cyl(arm1Src, metalMat, [0, 0.76, 0], 0.075, 0.075, 0.31, 14, [Math.PI / 2, 0, 0])
  // Curved black hydraulic cable along arm1
  tube(
    arm1Src,
    darkMetalMat,
    [
      [0.13, 0.05, 0.08],
      [0.24, 0.28, 0.11],
      [0.22, 0.56, 0.1],
      [0.11, 0.76, 0.09],
    ],
    0.028,
    14,
    8,
  )
  bakeByMaterial(arm1Src, arm1)

  const arm2 = new THREE.Group()
  arm2.position.set(0, 0.76, 0)
  arm1.add(arm2)
  const arm2Src = new THREE.Group()
  block(arm2Src, yellowMetalMat, [0, 0.34, 0], [0.18, 0.64, 0.2], 0.055)
  block(arm2Src, darkMetalMat, [0, 0.15, 0], [0.2, 0.065, 0.22], 0.02)
  cyl(arm2Src, darkMetalMat, [0, 0.68, 0], 0.115, 0.115, 0.24, 16, [Math.PI / 2, 0, 0])
  cyl(arm2Src, metalMat, [0, 0.68, 0], 0.06, 0.06, 0.26, 12, [Math.PI / 2, 0, 0])
  // Curved hydraulic hose loop over elbow
  tube(
    arm2Src,
    darkMetalMat,
    [
      [0.11, -0.02, -0.07],
      [0.22, 0.18, -0.1],
      [0.18, 0.44, -0.08],
      [0.09, 0.62, -0.05],
    ],
    0.024,
    12,
    8,
  )
  bakeByMaterial(arm2Src, arm2)

  const arm3 = new THREE.Group()
  arm3.position.set(0, 0.68, 0)
  arm2.add(arm3)
  const arm3Src = new THREE.Group()
  cyl(arm3Src, darkMetalMat, [0, 0.09, 0], 0.09, 0.11, 0.18, 16)
  add(arm3Src, new THREE.TorusGeometry(0.095, 0.024, 8, 18), trimMat, [0, 0.18, 0], [Math.PI / 2, 0, 0])
  bakeByMaterial(arm3Src, arm3)

  const gripper = new THREE.Group()
  gripper.position.set(0, 0.21, 0)
  arm3.add(gripper)
  block(gripper, darkMetalMat, [0, 0.02, 0], [0.16, 0.1, 0.18], 0.025)

  // Grey 2-prong claw gripper
  const claws: THREE.Group[] = []
  for (const side of [-1, 1]) {
    const claw = new THREE.Group()
    claw.position.set(0, 0.05, side * 0.065)
    claw.rotation.x = side * 0.34
    gripper.add(claw)
    const clawSrc = new THREE.Group()
    block(clawSrc, metalMat, [0, 0.1, 0], [0.048, 0.18, 0.058], 0.015)
    block(clawSrc, metalMat, [0, 0.21, -side * 0.028], [0.042, 0.1, 0.044], 0.012, [-side * 0.48, 0, 0])
    block(clawSrc, darkMetalMat, [0, 0.1, side * 0.018], [0.052, 0.06, 0.03], 0.008)
    bakeByMaterial(clawSrc, claw)
    claws.push(claw)
  }

  // Bake all static geometry by material into root
  bakeByMaterial(staticSource, root, noShadowSet)

  // ----------------------------------------------------------- Pose
  const restArm = { yaw: 0.635, a1: -0.18, a2: 1.48, a3: 1.35 }
  function pose(mode: string, time: number) {
    const t = time
    armYaw.rotation.set(0, restArm.yaw, 0)
    arm1.rotation.set(0, 0, restArm.a1)
    arm2.rotation.set(0, 0, restArm.a2)
    arm3.rotation.set(0, 0, restArm.a3)
    gripper.rotation.set(0, 0, 0)
    for (const [i, claw] of claws.entries()) {
      claw.rotation.x = (i === 0 ? -1 : 1) * 0.34
    }
    robot.position.y = DECK_Y
    pad.scale.setScalar(1)
    padRings.rotation.y = 0
    padHalo.position.y = 0.24
    padHalo.scale.setScalar(1)
    beaconGlow.scale.setScalar(1)
    dishPivot.rotation.y = -0.45

    padGlowMat.emissiveIntensity = 0.8 + Math.sin(t * 1.6) * 0.1
    padCoreMat.emissiveIntensity = 1.05 + Math.sin(t * 2.1) * 0.12
    padHaloMat.opacity = 0.24 + Math.sin(t * 1.8) * 0.05
    lampMat.emissiveIntensity = 0.9 + Math.sin(t * 1.3) * 0.12
    lampCoreMat.emissiveIntensity = 1.4 + Math.sin(t * 1.7) * 0.15
    warmMat.emissiveIntensity = 0.72 + Math.sin(t * 2.4) * 0.08

    if (mode === 'tenang') {
      robot.position.y = DECK_Y + Math.sin(t * 1.1) * 0.004
      padHalo.position.y = 0.24 + Math.sin(t * 1.4) * 0.015
    } else if (mode === 'lengan') {
      armYaw.rotation.y = restArm.yaw + Math.sin(t * 0.9) * 0.45
      arm1.rotation.z = restArm.a1 + Math.sin(t * 1.25) * 0.16
      arm2.rotation.z = restArm.a2 + Math.sin(t * 1.65 + 0.6) * 0.3
      arm3.rotation.z = restArm.a3 + Math.sin(t * 2.2) * 0.26
      gripper.rotation.y = Math.sin(t * 2.1) * 0.35
      for (const [i, claw] of claws.entries()) {
        const side = i === 0 ? -1 : 1
        claw.rotation.x = side * (0.32 + Math.sin(t * 3.4) * 0.16)
      }
      robot.position.y = DECK_Y + Math.sin(t * 1.25) * 0.008
    } else if (mode === 'pad') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4)
      padGlowMat.emissiveIntensity = 0.55 + pulse * 1.15
      padCoreMat.emissiveIntensity = 0.75 + pulse * 1.45
      padHaloMat.opacity = 0.18 + pulse * 0.24
      padHalo.position.y = 0.23 + pulse * 0.09
      padHalo.scale.set(1 + pulse * 0.05, 1 + pulse * 0.25, 1 + pulse * 0.05)
      pad.scale.set(1 + pulse * 0.025, 1, 1 + pulse * 0.025)
      padRings.rotation.y = t * 0.9
    } else if (mode === 'lampu') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.4)
      lampMat.emissiveIntensity = 0.45 + pulse * 1.75
      lampCoreMat.emissiveIntensity = 0.7 + pulse * 2.2
      beaconGlow.scale.setScalar(1 + pulse * 0.06)
      dishPivot.rotation.y = -0.45 + Math.sin(t * 0.7) * 0.35
    }
  }

  function style(options: StasiunStyle) {
    wallMat.color.set(options.wall ?? '#3f8e8c')
    wallDarkMat.color.set(options.wall ?? '#3f8e8c').multiplyScalar(0.76)
    roofMat.color.set(options.roof ?? '#f0e6cb')
    roofLineMat.color.set(options.roof ?? '#f0e6cb').multiplyScalar(0.88)
    trimMat.color.set(options.trim ?? '#f0c14b')
    yellowMetalMat.color.set(options.trim ?? '#f0c14b')

    const glow = options.glow ?? '#7cecf5'
    padGlowMat.color.set(glow).offsetHSL(0, 0.02, -0.24)
    padGlowMat.emissive.set(glow)
    padCoreMat.color.set(glow).lerp(new THREE.Color(0xffffff), 0.25)
    padCoreMat.emissive.set(glow)
    padHaloMat.color.set(glow)
    padHaloMat.emissive.set(glow)
    lampMat.color.set(glow)
    lampMat.emissive.set(glow)
    lampCoreMat.color.set(glow).lerp(new THREE.Color(0xffffff), 0.5)
    lampCoreMat.emissive.set(glow)

    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) material.wireframe = !!options.wire
      }
    })
  }

  pose('tenang', 0)
  return { root, pose, style }
}

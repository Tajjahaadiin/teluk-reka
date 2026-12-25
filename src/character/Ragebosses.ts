import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pair = [number, number]

export type RageBossId =
  | 'rage_badorg'
  | 'rage_koiorg'
  | 'rage_keporg'
  | 'rage_storg'
  | 'rage_penyorg'
  | 'rage_mantorg'
  | 'rage_gurtorg'

export type BossPoseMode =
  | 'still'
  | 'swim'
  | 'dash'
  | 'greet'
  | 'telegraph'
  | 'attack'
  | 'barrage'
  | 'slam'
  | 'staggered'
  | 'recover'
  | 'rage_transform'
  | 'phase2'
  | 'enrage'
  | 'fase2'
  // Revised Map 8-14 Movement Skills (Primary IDs)
  | 'maelstrom_orbit'
  | 'thunder_iaijutsu'
  | 'magma_fissure'
  | 'prism_laser_sweep'
  | 'reactor_ricochet'
  | 'crescent_strafe'
  | 'abyssal_blink_slam'
  // Legacy Skill Aliases (100% Backward Compatible with studio.html / engine.ts)
  | 'tidal_vortex'
  | 'golden_blitz'
  | 'claw_quake'
  | 'starburst_nova'
  | 'aegis_spin'
  | 'phantom_divebomb'
  | 'abyssal_cataclysm'

export interface RageBossStyle {
  body?: string
  armor?: string
  accent?: string
  rageIntensity?: number // 0 = Fase 1, 1 = Fase 2 Overclock / Rage
  wire?: boolean
}

export interface RageBossInstance {
  id: RageBossId
  mapLevel: number
  name: string
  root: THREE.Group
  pose: (mode: BossPoseMode | string, time: number) => void
  style: (options: RageBossStyle) => void
}

export interface RageBossSpec {
  id: RageBossId
  mapLevel: number
  name: string
  species: string
  maxHp: number
  maxStagger: number
  speed: number
  rankSTimeSec: number
  themeHex: string
  uniqueSkill: {
    id: BossPoseMode
    name: string
    damage: number
    radius: number
    telegraphSec: number
  }
  relicReward: {
    name: string
    effect: string
  }
}

export const RAGE_BOSS_SPECS: Record<RageBossId, RageBossSpec> = {
  rage_badorg: {
    id: 'rage_badorg',
    mapLevel: 8,
    name: 'Overlord Badorg',
    species: 'Ikan Badut Cyborg · Rage',
    maxHp: 560,
    maxStagger: 130,
    speed: 4.9,
    rankSTimeSec: 50,
    themeHex: '#ff5a26',
    uniqueSkill: { id: 'maelstrom_orbit', name: 'Maelstrom Orbit & Snap-Lunge', damage: 30, radius: 5.8, telegraphSec: 0.78 },
    relicReward: { name: 'Overclocked Badorg Core', effect: 'Radius & damage Putar 360° +35% + efek tarik ringan' },
  },
  rage_koiorg: {
    id: 'rage_koiorg',
    mapLevel: 9,
    name: 'Shogun Koiorg',
    species: 'Ikan Koi Cyborg · Rage',
    maxHp: 640,
    maxStagger: 145,
    speed: 5.8,
    rankSTimeSec: 56,
    themeHex: '#ffc436',
    uniqueSkill: { id: 'thunder_iaijutsu', name: 'Thunder Iaijutsu Cross-Slash', damage: 28, radius: 3.8, telegraphSec: 0.48 },
    relicReward: { name: 'Shogun Lightning Fin', effect: 'Biaya stamina Dodge -6 & jarak dash +15%' },
  },
  rage_keporg: {
    id: 'rage_keporg',
    mapLevel: 10,
    name: 'Titan Keporg',
    species: 'Kepiting Cyborg · Rage',
    maxHp: 780,
    maxStagger: 180,
    speed: 4.2,
    rankSTimeSec: 68,
    themeHex: '#ff364d',
    uniqueSkill: { id: 'magma_fissure', name: 'Magma Fissure 1-2-BOOM', damage: 36, radius: 6.8, telegraphSec: 0.80 },
    relicReward: { name: 'Titan Crusher Claw', effect: 'Stagger damage semua serangan +40%' },
  },
  rage_storg: {
    id: 'rage_storg',
    mapLevel: 11,
    name: 'Nova Storg',
    species: 'Bintang Laut Cyborg · Rage',
    maxHp: 720,
    maxStagger: 165,
    speed: 4.1,
    rankSTimeSec: 64,
    themeHex: '#b84dff',
    uniqueSkill: { id: 'prism_laser_sweep', name: 'Prism Dual-Beam 360° Sweep', damage: 24, radius: 6.2, telegraphSec: 0.74 },
    relicReward: { name: 'Hyper Storg Prism', effect: 'Blaster Pulsa menembakkan 3 peluru kipas' },
  },
  rage_penyorg: {
    id: 'rage_penyorg',
    mapLevel: 12,
    name: 'Aegis Penyorg',
    species: 'Penyu Cyborg · Rage',
    maxHp: 940,
    maxStagger: 215,
    speed: 3.8,
    rankSTimeSec: 78,
    themeHex: '#25ff96',
    uniqueSkill: { id: 'reactor_ricochet', name: 'Emerald Reactor Wall-Ricochet', damage: 32, radius: 5.2, telegraphSec: 0.70 },
    relicReward: { name: 'Reactor Penyorg Shell', effect: 'Max HP +45 & Shield memantulkan 20% damage' },
  },
  rage_mantorg: {
    id: 'rage_mantorg',
    mapLevel: 13,
    name: 'Eclipse Mantorg',
    species: 'Ikan Pari Cyborg · Rage',
    maxHp: 840,
    maxStagger: 190,
    speed: 6.4,
    rankSTimeSec: 72,
    themeHex: '#2ee6ff',
    uniqueSkill: { id: 'crescent_strafe', name: 'Eclipse Crescent Strafe & Dive', damage: 38, radius: 6.2, telegraphSec: 0.74 },
    relicReward: { name: 'Eclipse Mantorg Wing', effect: 'Regenerasi Stamina +45% & lompat lebih tinggi' },
  },
  rage_gurtorg: {
    id: 'rage_gurtorg',
    mapLevel: 14,
    name: 'Emperor Cyborg Gurtorg',
    species: 'Gurita Cyborg · Overlord Final Boss',
    maxHp: 1280,
    maxStagger: 270,
    speed: 5.0,
    rankSTimeSec: 98,
    themeHex: '#ff224b',
    uniqueSkill: { id: 'abyssal_blink_slam', name: 'Abyssal Blink & Crown Cataclysm', damage: 42, radius: 7.2, telegraphSec: 0.86 },
    relicReward: { name: 'Sovereign Crown of Gurtorg', effect: 'Semua damage +30%, +1 Heal Potion & Crit Execution 3.0×' },
  },
}

// ===========================================================================
// PROCEDURAL PBR TEXTURE ENGINE (CACHED ONCE — ZERO EXTERNAL ASSETS)
// Menghasilkan panel-line armor, micro-rivet, sisik bio-mekanik, & sprite glow
// ===========================================================================

interface ProceduralTextureCache {
  armorBump: THREE.CanvasTexture | null
  armorRough: THREE.CanvasTexture | null
  scaleBump: THREE.CanvasTexture | null
  particleGlow: THREE.CanvasTexture | null
  crackedCrimsonMap: THREE.CanvasTexture | null
  crackedCrimsonBump: THREE.CanvasTexture | null
}

let _texCache: ProceduralTextureCache | null = null

function getProceduralTextures(): ProceduralTextureCache {
  if (_texCache) return _texCache
  if (typeof document === 'undefined') {
    _texCache = { armorBump: null, armorRough: null, scaleBump: null, particleGlow: null, crackedCrimsonMap: null, crackedCrimsonBump: null }
    return _texCache
  }

  // 1. Mecha Armor Panel-Line + Rivet + Brushed Grain Bump & Roughness Map
  const aCanvas = document.createElement('canvas')
  aCanvas.width = 256
  aCanvas.height = 256
  const actx = aCanvas.getContext('2d')!
  actx.fillStyle = '#8a8a8a'
  actx.fillRect(0, 0, 256, 256)

  // Subtle brushed metal streaks
  for (let y = 0; y < 256; y += 2) {
    const v = 132 + Math.floor(Math.sin(y * 0.7) * 8 + ((y * 17) % 11) - 5)
    actx.fillStyle = `rgb(${v},${v},${v})`
    actx.fillRect(0, y, 256, 1)
  }
  // Recessed mecha panel seams
  actx.strokeStyle = '#262626'
  actx.lineWidth = 3
  actx.strokeRect(4, 4, 248, 248)
  actx.beginPath()
  actx.moveTo(0, 128); actx.lineTo(256, 128)
  actx.moveTo(128, 0); actx.lineTo(128, 128)
  actx.moveTo(64, 128); actx.lineTo(96, 168); actx.lineTo(160, 168); actx.lineTo(192, 128)
  actx.stroke()
  // Highlight bevels beside seams
  actx.strokeStyle = '#c8c8c8'
  actx.lineWidth = 1.5
  actx.strokeRect(7, 7, 242, 242)
  // Corner micro-rivets
  const rivets: Pair[] = [
    [16, 16], [116, 16], [140, 16], [240, 16],
    [16, 116], [116, 116], [140, 116], [240, 116],
    [16, 140], [240, 140], [16, 240], [240, 240],
  ]
  for (const [rx, ry] of rivets) {
    actx.fillStyle = '#383838'
    actx.beginPath(); actx.arc(rx, ry, 4.2, 0, Math.PI * 2); actx.fill()
    actx.fillStyle = '#dcdcdc'
    actx.beginPath(); actx.arc(rx - 0.6, ry - 0.6, 2.5, 0, Math.PI * 2); actx.fill()
  }

  const armorBump = new THREE.CanvasTexture(aCanvas)
  armorBump.wrapS = armorBump.wrapT = THREE.RepeatWrapping
  armorBump.repeat.set(2, 2)

  // Roughness map (seams rougher, flat plates sleeker)
  const rCanvas = document.createElement('canvas')
  rCanvas.width = 256
  rCanvas.height = 256
  const rctx = rCanvas.getContext('2d')!
  rctx.fillStyle = '#686868'
  rctx.fillRect(0, 0, 256, 256)
  rctx.strokeStyle = '#d8d8d8'
  rctx.lineWidth = 4
  rctx.strokeRect(4, 4, 248, 248)
  rctx.beginPath()
  rctx.moveTo(0, 128); rctx.lineTo(256, 128)
  rctx.moveTo(128, 0); rctx.lineTo(128, 128)
  rctx.stroke()
  const armorRough = new THREE.CanvasTexture(rCanvas)
  armorRough.wrapS = armorRough.wrapT = THREE.RepeatWrapping
  armorRough.repeat.set(2, 2)

  // 2. Bio-Mechanical Scale / Hex-Skin Bump Map
  const sCanvas = document.createElement('canvas')
  sCanvas.width = 256
  sCanvas.height = 256
  const sctx = sCanvas.getContext('2d')!
  sctx.fillStyle = '#707070'
  sctx.fillRect(0, 0, 256, 256)
  const stepX = 32
  const stepY = 28
  for (let row = -1; row < 11; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5)
      const cy = row * stepY
      const grad = sctx.createRadialGradient(cx, cy - 3, 2, cx, cy, 17)
      grad.addColorStop(0, '#c8c8c8')
      grad.addColorStop(0.7, '#888888')
      grad.addColorStop(1, '#323232')
      sctx.fillStyle = grad
      sctx.beginPath()
      sctx.arc(cx, cy, 16, 0, Math.PI * 2)
      sctx.fill()
    }
  }
  const scaleBump = new THREE.CanvasTexture(sCanvas)
  scaleBump.wrapS = scaleBump.wrapT = THREE.RepeatWrapping
  scaleBump.repeat.set(3, 3)

  // 3. Soft Radial Glow Particle Sprite
  const pCanvas = document.createElement('canvas')
  pCanvas.width = 64
  pCanvas.height = 64
  const pctx = pCanvas.getContext('2d')!
  const pGrad = pctx.createRadialGradient(32, 32, 1, 32, 32, 31)
  pGrad.addColorStop(0, 'rgba(255,255,255,1)')
  pGrad.addColorStop(0.28, 'rgba(255,255,255,0.88)')
  pGrad.addColorStop(0.62, 'rgba(255,255,255,0.28)')
  pGrad.addColorStop(1, 'rgba(255,255,255,0)')
  pctx.fillStyle = pGrad
  pctx.fillRect(0, 0, 64, 64)
  const particleGlow = new THREE.CanvasTexture(pCanvas)

  // 4. Rich Battle-Worn Cracked Crimson Chitin / Faceted Armor Map + Bump (image_a723bb.png palette)
  const cCanvas = document.createElement('canvas')
  cCanvas.width = 256
  cCanvas.height = 256
  const cctx = cCanvas.getContext('2d')!
  const bCanvas = document.createElement('canvas')
  bCanvas.width = 256
  bCanvas.height = 256
  const bctx = bCanvas.getContext('2d')!

  // Deep saturated imperial crimson-burgundy gradient (zero washed-out pink!)
  const baseGrad = cctx.createLinearGradient(0, 0, 0, 256)
  baseGrad.addColorStop(0, '#df485a')
  baseGrad.addColorStop(0.48, '#be3042')
  baseGrad.addColorStop(1, '#8c1e2e')
  cctx.fillStyle = baseGrad
  cctx.fillRect(0, 0, 256, 256)
  bctx.fillStyle = '#888888'
  bctx.fillRect(0, 0, 256, 256)

  // Subtle chiseled tonal mottling & dark battle patina
  for (let i = 0; i < 48; i++) {
    const px = ((i * 73) % 240) + 8
    const py = ((i * 119) % 240) + 8
    const pr = 9 + (i % 16)
    const dark = i % 2 === 0
    cctx.fillStyle = dark ? 'rgba(34, 4, 11, 0.22)' : 'rgba(220, 82, 96, 0.14)'
    cctx.beginPath(); cctx.arc(px, py, pr, 0, Math.PI * 2); cctx.fill()
    bctx.fillStyle = dark ? 'rgba(90, 90, 90, 0.28)' : 'rgba(170, 170, 170, 0.24)'
    bctx.beginPath(); bctx.arc(px, py, pr * 0.8, 0, Math.PI * 2); bctx.fill()
  }

  // Crisp battle-scar fracture cracks + warm rose-gold edge highlight
  const crackPaths: Pair[][] = [
    [[24, 18], [52, 54], [46, 98], [76, 132]],
    [[52, 54], [84, 68], [104, 52]],
    [[148, 12], [136, 56], [164, 92], [154, 142], [186, 178]],
    [[164, 92], [198, 108], [224, 96]],
    [[212, 22], [196, 62], [228, 136], [208, 198]],
    [[34, 158], [68, 184], [58, 232]],
    [[108, 146], [126, 192], [112, 238]],
    [[126, 192], [158, 212]],
  ]
  for (const pts of crackPaths) {
    // Crisp light-catching bevel highlight beside each fracture
    cctx.strokeStyle = 'rgba(255, 162, 168, 0.48)'
    cctx.lineWidth = 2.0
    cctx.beginPath()
    cctx.moveTo(pts[0][0] + 1.5, pts[0][1] + 1.2)
    for (let k = 1; k < pts.length; k++) cctx.lineTo(pts[k][0] + 1.5, pts[k][1] + 1.2)
    cctx.stroke()

    // Deep dark recessed crack core
    cctx.strokeStyle = 'rgba(24, 3, 8, 0.88)'
    cctx.lineWidth = 1.9
    cctx.beginPath()
    cctx.moveTo(pts[0][0], pts[0][1])
    for (let k = 1; k < pts.length; k++) cctx.lineTo(pts[k][0], pts[k][1])
    cctx.stroke()

    // Deep bump groove
    bctx.strokeStyle = '#181818'
    bctx.lineWidth = 2.5
    bctx.beginPath()
    bctx.moveTo(pts[0][0], pts[0][1])
    for (let k = 1; k < pts.length; k++) bctx.lineTo(pts[k][0], pts[k][1])
    bctx.stroke()
  }

  const crackedCrimsonMap = new THREE.CanvasTexture(cCanvas)
  crackedCrimsonMap.wrapS = crackedCrimsonMap.wrapT = THREE.RepeatWrapping
  crackedCrimsonMap.colorSpace = THREE.SRGBColorSpace
  crackedCrimsonMap.repeat.set(2, 2)

  const crackedCrimsonBump = new THREE.CanvasTexture(bCanvas)
  crackedCrimsonBump.wrapS = crackedCrimsonBump.wrapT = THREE.RepeatWrapping
  crackedCrimsonBump.repeat.set(2, 2)

  _texCache = { armorBump, armorRough, scaleBump, particleGlow, crackedCrimsonMap, crackedCrimsonBump }
  return _texCache
}

// ===========================================================================
// MATERIAL FACTORY, BAKED VERTEX-AO & ZERO-LEAK BATCHING ENGINE
// ===========================================================================

type SurfaceKind = 'plain' | 'armor' | 'bio' | 'cracked'

function finish(
  name: string,
  color: number,
  roughness = 0.42,
  metalness = 0.12,
  surface: SurfaceKind = 'plain',
  flatShading = false,
) {
  const tex = getProceduralTextures()
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    vertexColors: true,
    flatShading,
  })
  if (surface === 'armor' && tex.armorBump) {
    mat.bumpMap = tex.armorBump
    mat.bumpScale = 0.018
    if (tex.armorRough) mat.roughnessMap = tex.armorRough
  } else if (surface === 'bio' && tex.scaleBump) {
    mat.bumpMap = tex.scaleBump
    mat.bumpScale = 0.014
  } else if (surface === 'cracked') {
    if (tex.crackedCrimsonMap) mat.map = tex.crackedCrimsonMap
    if (tex.crackedCrimsonBump) {
      mat.bumpMap = tex.crackedCrimsonBump
      mat.bumpScale = 0.028
    }
  }
  mat.name = name
  return mat
}

function emissiveMat(name: string, color: number, intensity = 1.55) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.14,
    metalness: 0.1,
    vertexColors: false,
  })
  mat.name = name
  return mat
}

function fxMeshMat(color: number, opacity = 0.72, wireframe = false) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    wireframe,
  })
}

// Shared lean primitives (tidak di-dispose oleh batchJoint)
const SPHERE_MED = new THREE.SphereGeometry(1, 18, 14)
const SPHERE_LOW = new THREE.SphereGeometry(1, 12, 9)
const CONE_LOW = new THREE.ConeGeometry(1, 1, 10)
const CYL_LOW = new THREE.CylinderGeometry(1, 1, 1, 12)
const OCT_LOW = new THREE.OctahedronGeometry(1, 0)
const SHARED_GEOS = new Set<THREE.BufferGeometry>([SPHERE_MED, SPHERE_LOW, CONE_LOW, CYL_LOW, OCT_LOW])
for (const g of SHARED_GEOS) g.userData.shared = true

function bakeVertexAO(geometry: THREE.BufferGeometry, aoStrength = 0.42) {
  geometry.computeBoundingBox()
  const bb = geometry.boundingBox!
  const yMin = bb.min.y
  const ySpan = Math.max(0.001, bb.max.y - yMin)
  const pos = geometry.getAttribute('position')
  const norm = geometry.getAttribute('normal')
  const colors = new Float32Array(pos.count * 3)

  for (let i = 0; i < pos.count; i++) {
    const yNorm = THREE.MathUtils.clamp((pos.getY(i) - yMin) / ySpan, 0, 1)
    const ny = norm ? norm.getY(i) : 0
    const hemi = 0.5 + 0.5 * ny
    const shade = THREE.MathUtils.clamp((1 - aoStrength) + aoStrength * (0.56 * hemi + 0.44 * yNorm), 0.50, 1.06)
    colors[i * 3] = shade
    colors[i * 3 + 1] = shade
    colors[i * 3 + 2] = shade
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

function ensureUV(geo: THREE.BufferGeometry) {
  if (geo.getAttribute('uv')) return
  const pos = geo.getAttribute('position')
  const uvs = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = pos.getX(i) * 0.65 + pos.getZ(i) * 0.65
    uvs[i * 2 + 1] = pos.getY(i) * 0.65
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
}

function batchJoint(source: THREE.Group, aoStrength = 0.38) {
  const joint = new THREE.Group()
  joint.name = source.name
  joint.position.copy(source.position)
  joint.rotation.copy(source.rotation)

  source.position.set(0, 0, 0)
  source.rotation.set(0, 0, 0)
  source.updateMatrixWorld(true)

  const buckets = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>()
  const toDisposeSource: THREE.BufferGeometry[] = []

  source.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const srcGeo = obj.geometry
    if (!SHARED_GEOS.has(srcGeo)) toDisposeSource.push(srcGeo)

    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone()
    geo.applyMatrix4(obj.matrixWorld)
    if (!geo.getAttribute('normal')) geo.computeVertexNormals()
    ensureUV(geo)

    // Keep position, normal, uv; strip anything mismatched before merge
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        geo.deleteAttribute(key)
      }
    }

    const mat = obj.material as THREE.MeshStandardMaterial
    if (!buckets.has(mat)) buckets.set(mat, [])
    buckets.get(mat)!.push(geo)
  })

  for (const [material, geos] of buckets) {
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (!merged) continue
    if (material.vertexColors) {
      bakeVertexAO(merged, aoStrength)
    }
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    joint.add(mesh)
  }

  for (const g of toDisposeSource) g.dispose()
  return joint
}

// ===========================================================================
// ADVANCED PROCEDURAL SCULPTING HELPERS
// ===========================================================================

interface LoftStation {
  z: number
  y: number
  rx: number
  ry: number
  topPinch?: number    // >0 membuat punggung lebih tajam/aerodinamis
  bottomFlat?: number  // 0..1 memipihkan perut agar kokoh/hidrodinamis
  ridgeH?: number      // tonjolan tulang punggung dorsal
  ridgeW?: number      // lebar tonjolan dorsal (radian)
}

/**
 * Parametric Multi-Station Lofted Hull.
 * Menciptakan siluet anatomis organik/mecha mulus tertutup rapat (watertight) + UV rapi.
 */
function createLoftedHull(stations: LoftStation[], radialSegs = 22): THREE.BufferGeometry {
  const ringCount = stations.length
  const cols = radialSegs + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let i = 0; i < ringCount; i++) {
    const st = stations[i]
    const v = i / Math.max(1, ringCount - 1)
    const topPinch = st.topPinch ?? 0
    const bottomFlat = st.bottomFlat ?? 0
    const ridgeH = st.ridgeH ?? 0
    const ridgeW = st.ridgeW ?? 0.35

    for (let j = 0; j < cols; j++) {
      const u = j / radialSegs
      const theta = u * Math.PI * 2 // 0 = +X, PI/2 = +Y (dorsal), -PI/2 = -Y (ventral)
      const ct = Math.cos(theta)
      const stSin = Math.sin(theta)

      let x = ct * st.rx
      let y = stSin * st.ry

      // Aerodynamic dorsal pinch
      if (stSin > 0 && topPinch > 0) {
        x *= 1 - topPinch * Math.pow(stSin, 1.5)
      }
      // Ventral flattening
      if (stSin < 0 && bottomFlat > 0) {
        y *= 1 - bottomFlat * 0.45 * Math.pow(-stSin, 1.2)
      }
      // Dorsal spine ridge
      if (ridgeH > 0 && stSin > 0.65) {
        const angDiff = Math.abs(theta - Math.PI * 0.5)
        if (angDiff < ridgeW) {
          const factor = Math.cos((angDiff / ridgeW) * Math.PI * 0.5)
          y += ridgeH * factor * factor
        }
      }

      positions.push(x, st.y + y, st.z)
      uvs.push(u * 2, v * 2)
    }
  }

  const flipWinding = ringCount >= 2 && stations[ringCount - 1].z < stations[0].z

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j
      const b = (i + 1) * cols + j
      const c = (i + 1) * cols + j + 1
      const d = i * cols + j + 1
      if (flipWinding) {
        indices.push(a, b, d, b, c, d)
      } else {
        indices.push(a, d, b, b, d, c)
      }
    }
  }

  // Watertight nose & tail end caps
  const firstSt = stations[0]
  const startCapIdx = positions.length / 3
  positions.push(0, firstSt.y, firstSt.z + (flipWinding ? 0.02 : -0.02))
  uvs.push(0.5, 0)
  for (let j = 0; j < radialSegs; j++) {
    if (flipWinding) indices.push(startCapIdx, j, j + 1)
    else indices.push(startCapIdx, j + 1, j)
  }

  const lastSt = stations[ringCount - 1]
  const lastRow = (ringCount - 1) * cols
  const endCapIdx = positions.length / 3
  positions.push(0, lastSt.y, lastSt.z + (flipWinding ? -0.02 : 0.02))
  uvs.push(0.5, 1)
  for (let j = 0; j < radialSegs; j++) {
    if (flipWinding) indices.push(endCapIdx, lastRow + j + 1, lastRow + j)
    else indices.push(endCapIdx, lastRow + j, lastRow + j + 1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  const welded = mergeVertices(geo, 1e-4)
  geo.dispose()
  welded.computeVertexNormals()
  return welded
}

/**
 * Tabung meruncing (tapered) dengan ujung tertutup membulat (hemispherical cap).
 * Nol ujung bolong PVC, UV bersih, dan kontrol penuh radius awal->akhir.
 */
function taperedTubeGeometry(
  points: Point[],
  rStart: number,
  rEnd: number,
  tubularSegs = 14,
  radialSegs = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const frames = curve.computeFrenetFrames(tubularSegs, false)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const ringCount = tubularSegs + 1
  const cols = radialSegs + 1
  const p = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const binormal = new THREE.Vector3()

  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegs
    curve.getPointAt(t, p)
    normal.copy(frames.normals[i])
    binormal.copy(frames.binormals[i])
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85))

    for (let j = 0; j < cols; j++) {
      const u = j / radialSegs
      const angle = u * Math.PI * 2
      const sin = Math.sin(angle)
      const cos = -Math.cos(angle)
      const vx = p.x + r * (cos * normal.x + sin * binormal.x)
      const vy = p.y + r * (cos * normal.y + sin * binormal.y)
      const vz = p.z + r * (cos * normal.z + sin * binormal.z)
      positions.push(vx, vy, vz)
      uvs.push(u, t * 2)
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j
      const b = (i + 1) * cols + j
      const c = (i + 1) * cols + j + 1
      const d = i * cols + j + 1
      indices.push(a, b, d, b, c, d)
    }
  }

  // Hemispherical Start Cap
  const startP = curve.getPointAt(0)
  const startTan = curve.getTangentAt(0)
  const startTipIdx = positions.length / 3
  positions.push(
    startP.x - startTan.x * rStart * 0.65,
    startP.y - startTan.y * rStart * 0.65,
    startP.z - startTan.z * rStart * 0.65,
  )
  uvs.push(0.5, 0)
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startTipIdx, j + 1, j)
  }

  // Hemispherical End Cap
  const endP = curve.getPointAt(1)
  const endTan = curve.getTangentAt(1)
  const endTipIdx = positions.length / 3
  positions.push(
    endP.x + endTan.x * rEnd * 0.9,
    endP.y + endTan.y * rEnd * 0.9,
    endP.z + endTan.z * rEnd * 0.9,
  )
  uvs.push(0.5, 1)
  const lastRow = tubularSegs * cols
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endTipIdx, lastRow + j, lastRow + j + 1)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Pita energi 3D (twisted energy ribbon) untuk vortex tornado, slash katana, & wingtip trail.
 */
function createEnergyRibbon(
  points: Point[],
  wStart: number,
  wEnd: number,
  segs = 28,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const frames = curve.computeFrenetFrames(segs, false)
  const positions: number[] = []
  const indices: number[] = []
  const p = new THREE.Vector3()

  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, p)
    const halfW = THREE.MathUtils.lerp(wStart, wEnd, t) * Math.sin(t * Math.PI)
    const n = frames.normals[i]
    positions.push(p.x - n.x * halfW, p.y - n.y * halfW, p.z - n.z * halfW)
    positions.push(p.x + n.x * halfW, p.y + n.y * halfW, p.z + n.z * halfW)
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    indices.push(a, b, c, b, d, c)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: Point = [0, 0, 0],
  rot: Point = [0, 0, 0],
  scale: Point = [1, 1, 1],
) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(...pos)
  m.rotation.set(...rot)
  m.scale.set(...scale)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function addSphere(parent: THREE.Object3D, mat: THREE.Material, pos: Point, scale: Point, low = false) {
  return addPart(parent, low ? SPHERE_LOW : SPHERE_MED, mat, pos, [0, 0, 0], scale)
}

function addPlate(
  parent: THREE.Object3D,
  mat: THREE.Material,
  size: Point,
  pos: Point,
  rot: Point = [0, 0, 0],
  radius = 0.03,
) {
  return addPart(parent, new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius), mat, pos, rot)
}

function addExtrude(
  parent: THREE.Object3D,
  mat: THREE.Material,
  pts: Pair[],
  depth: number,
  pos: Point = [0, 0, 0],
  rot: Point = [0, 0, 0],
  bevel = 0.025,
  smooth = false,
) {
  const shape = new THREE.Shape()
  if (smooth) {
    const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)))
    const sampled = curve.getPoints(22)
    shape.moveTo(sampled[0].x, sampled[0].y)
    for (let i = 1; i < sampled.length; i++) shape.lineTo(sampled[i].x, sampled[i].y)
  } else {
    shape.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1])
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.translate(0, 0, -depth / 2)
  const welded = mergeVertices(geo, 1e-4)
  geo.dispose()
  const creased = toCreasedNormals(welded, Math.PI / 3.5)
  welded.dispose()
  return addPart(parent, creased, mat, pos, rot)
}

function addLathe(
  parent: THREE.Object3D,
  mat: THREE.Material,
  profile: Pair[],
  pos: Point = [0, 0, 0],
  rot: Point = [0, 0, 0],
  segs = 22,
) {
  const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segs)
  geo.computeVertexNormals()
  return addPart(parent, geo, mat, pos, rot)
}

function addTaperedTube(
  parent: THREE.Object3D,
  mat: THREE.Material,
  points: Point[],
  rStart: number,
  rEnd: number,
  tubularSegs = 12,
  radialSegs = 10,
) {
  const geo = taperedTubeGeometry(points, rStart, rEnd, tubularSegs, radialSegs)
  return addPart(parent, geo, mat)
}

// ===========================================================================
// REUSABLE HIGH-CRAFT CYBORG SUB-ASSEMBLIES
// ===========================================================================

/** Mechanical joint collar + glowing inner gasket ring */
function addJointCollar(
  parent: THREE.Object3D,
  matMetal: THREE.Material,
  matGlow: THREE.Material,
  pos: Point,
  rot: Point,
  radius: number,
  height = 0.08,
) {
  const g = new THREE.Group()
  g.position.set(...pos)
  g.rotation.set(...rot)
  addPart(g, new THREE.CylinderGeometry(radius * 1.08, radius * 1.15, height, 12), matMetal)
  addPart(g, new THREE.TorusGeometry(radius * 1.02, Math.max(0.014, radius * 0.14), 8, 16), matGlow, [0, 0, 0], [Math.PI / 2, 0, 0])
  parent.add(g)
  return g
}

/** Multi-lens tactical cyborg optical visor with recessed glowing eye */
function addOpticalVisor(
  parent: THREE.Object3D,
  matDark: THREE.Material,
  matTrim: THREE.Material,
  matGlow: THREE.Material,
  pos: Point,
  rot: Point = [0, 0, 0],
  scale = 1,
) {
  const g = new THREE.Group()
  g.position.set(...pos)
  g.rotation.set(...rot)
  g.scale.setScalar(scale)
  // Outer armored housing
  addPart(g, new THREE.CylinderGeometry(0.16, 0.19, 0.10, 14), matDark, [0, 0, 0], [Math.PI / 2, 0, 0])
  // Metallic reticle bezel
  addPart(g, new THREE.TorusGeometry(0.145, 0.022, 8, 18), matTrim, [0, 0, 0.045])
  // Glowing optical lens core
  addSphere(g, matGlow, [0, 0, 0.035], [0.115, 0.115, 0.055], true)
  // Inner pupil ring
  addPart(g, new THREE.TorusGeometry(0.062, 0.012, 6, 14), matDark, [0, 0, 0.072])
  parent.add(g)
  return g
}

/** Ducted mecha plasma thruster pod */
function addThrusterPod(
  parent: THREE.Object3D,
  matArmor: THREE.Material,
  matMetal: THREE.Material,
  matGlow: THREE.Material,
  pos: Point,
  rot: Point = [0, 0, 0],
  scale = 1,
) {
  const g = new THREE.Group()
  g.position.set(...pos)
  g.rotation.set(...rot)
  g.scale.setScalar(scale)
  // Cowling barrel
  addPart(g, new THREE.CylinderGeometry(0.13, 0.165, 0.34, 14), matArmor, [0, 0, 0], [Math.PI / 2, 0, 0])
  // Rear nozzle rim
  addPart(g, new THREE.TorusGeometry(0.145, 0.022, 8, 16), matMetal, [0, 0, -0.165])
  // Front intake ring
  addPart(g, new THREE.TorusGeometry(0.125, 0.018, 8, 16), matMetal, [0, 0, 0.16])
  // Glowing plasma exhaust core
  addPart(g, new THREE.ConeGeometry(0.115, 0.22, 12), matGlow, [0, 0, -0.22], [-Math.PI / 2, 0, 0])
  parent.add(g)
  return g
}

/** Slotted cooling vents / glowing plasma gills */
function addVentLouvers(
  parent: THREE.Object3D,
  matMetal: THREE.Material,
  matGlow: THREE.Material,
  pos: Point,
  rot: Point,
  count = 3,
  width = 0.22,
  spacing = 0.065,
) {
  const g = new THREE.Group()
  g.position.set(...pos)
  g.rotation.set(...rot)
  for (let i = 0; i < count; i++) {
    const z = (i - (count - 1) * 0.5) * spacing
    addPlate(g, matMetal, [0.04, width, 0.03], [0, 0, z], [0, 0, 0], 0.008)
    addPlate(g, matGlow, [0.025, width * 0.78, 0.012], [0.016, 0, z], [0, 0, 0], 0.004)
  }
  parent.add(g)
  return g
}

// ===========================================================================
// BESPOKE GPU-FRIENDLY PARTICLE CLOUD ENGINE (1 DRAW CALL PER BOSS)
// ===========================================================================

interface BossParticleCloud {
  points: THREE.Points
  positions: Float32Array
  colors: Float32Array
  seeds: Float32Array
  count: number
  material: THREE.PointsMaterial
  setParticle: (i: number, x: number, y: number, z: number, r: number, g: number, b: number) => void
  commit: () => void
}

function createParticleCloud(count: number, size = 0.16): BossParticleCloud {
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4)

  // Deterministic pseudo-random seeds so particle layouts are rich & reproducible
  let s = 1337 + count * 31
  const rand = () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = rand()
    seeds[i * 4 + 1] = rand()
    seeds[i * 4 + 2] = rand()
    seeds[i * 4 + 3] = rand()
    positions[i * 3 + 1] = 0.5
    colors[i * 3] = 1
    colors[i * 3 + 1] = 1
    colors[i * 3 + 2] = 1
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const tex = getProceduralTextures()
  const material = new THREE.PointsMaterial({
    size,
    map: tex.particleGlow ?? undefined,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })

  const points = new THREE.Points(geo, material)
  points.frustumCulled = false

  return {
    points,
    positions,
    colors,
    seeds,
    count,
    material,
    setParticle(i, x, y, z, r, g, b) {
      positions[i * 3] = x
      positions[i * 3 + 1] = Math.max(0.05, y) // Selalu di atas lantai (anti floor-clipping!)
      positions[i * 3 + 2] = z
      colors[i * 3] = r
      colors[i * 3 + 1] = g
      colors[i * 3 + 2] = b
    },
    commit() {
      ;(geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
      ;(geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true
    },
  }
}

/** Update partikel aura ambient default saat tidak sedang mengeluarkan unique skill */
function updateAmbientParticles(
  cloud: BossParticleCloud,
  t: number,
  centerY: number,
  radius: number,
  c1: THREE.Color,
  c2: THREE.Color,
  intensity: number,
  mode: string,
) {
  const isTelegraph = mode === 'telegraph' || mode === 'rage_transform'
  const isStagger = mode === 'staggered'
  const speed = isTelegraph ? 2.4 : isStagger ? 0.55 : 1.0 + intensity * 0.6
  cloud.material.size = isTelegraph ? 0.22 : 0.14 + intensity * 0.05

  for (let i = 0; i < cloud.count; i++) {
    const s0 = cloud.seeds[i * 4]
    const s1 = cloud.seeds[i * 4 + 1]
    const s2 = cloud.seeds[i * 4 + 2]
    const s3 = cloud.seeds[i * 4 + 3]

    const phase = (t * (0.35 + s1 * 0.55) * speed + s0) % 1
    const angle = s2 * Math.PI * 2 + t * (0.6 + s3 * 0.9) * (s0 > 0.5 ? 1 : -1)
    let r = radius * (0.65 + s3 * 0.55)
    let y = centerY - 0.35 + phase * 1.45

    if (isTelegraph) {
      // Menyedot masuk ke inti saat telegraph
      r = radius * (1.5 - phase * 1.15)
      y = centerY + Math.sin(phase * Math.PI) * 0.65 * (s1 - 0.5)
    } else if (isStagger) {
      // Percikan korsleting jatuh ke bawah
      y = Math.max(0.06, centerY + 0.5 - phase * 1.2)
      r = radius * (0.55 + phase * 0.65)
    }

    const fade = Math.sin(phase * Math.PI) * (0.55 + intensity * 0.45)
    const mix = s3
    cloud.setParticle(
      i,
      Math.cos(angle) * r,
      y,
      Math.sin(angle) * r,
      THREE.MathUtils.lerp(c1.r, c2.r, mix) * fade,
      THREE.MathUtils.lerp(c1.g, c2.g, mix) * fade,
      THREE.MathUtils.lerp(c1.b, c2.b, mix) * fade,
    )
  }
  cloud.commit()
}

/** Mengatur intensitas emissive armor & inti berdasarkan state combat */
function applyCombatEmissive(
  glows: THREE.MeshStandardMaterial[],
  mode: string,
  t: number,
  rageIntensity: number,
) {
  const base = 1.45 + rageIntensity * 0.95
  let mult = 1.0
  if (mode === 'telegraph') mult = 1.65 + Math.abs(Math.sin(t * 18)) * 1.35
  else if (mode === 'rage_transform') mult = 1.9 + Math.abs(Math.sin(t * 14)) * 1.5
  else if (
    mode === 'maelstrom_orbit' ||
    mode === 'thunder_iaijutsu' ||
    mode === 'magma_fissure' ||
    mode === 'prism_laser_sweep' ||
    mode === 'reactor_ricochet' ||
    mode === 'crescent_strafe' ||
    mode === 'abyssal_blink_slam' ||
    mode === 'tidal_vortex' ||
    mode === 'golden_blitz' ||
    mode === 'claw_quake' ||
    mode === 'starburst_nova' ||
    mode === 'aegis_spin' ||
    mode === 'phantom_divebomb' ||
    mode === 'abyssal_cataclysm'
  ) {
    mult = 2.0 + Math.abs(Math.sin(t * 16)) * 1.15
  } else if (mode === 'attack' || mode === 'slam' || mode === 'barrage' || mode === 'dash') {
    mult = 1.45 + Math.abs(Math.sin(t * 12)) * 0.45
  } else if (mode === 'staggered') {
    mult = 0.28 + Math.abs(Math.sin(t * 6)) * 0.2
  }
  for (const m of glows) m.emissiveIntensity = base * mult
}

// ===========================================================================
// 1. MAP 8 — OVERLORD BADORG (Ikan Badut Cyborg · Crimson Maelstrom Vortex)
// GOLD STANDARD HYBRID SCULPT:
// - Smooth Satin-Matte Volcanic-Orange Clownfish Hull + Faceted Conformal Armor Stripes
// - Carved V-Brow Predator Hood + Deep Recessed Sockets + Glowing V-Slit Almond Eyes (Bloom)
// - Wide-Open Upper & Lower Shark-Fanged Jaw + 5 Serrated Dorsal Plasma Blades
// - Calibrated Non-Crushed PBR (vivid gold/orange/gunmetal without HDRI)
// ===========================================================================
export function createRageBadorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_badorg'
  const tex = getProceduralTextures()

  // Calibrated PBR palette (vivid & readable without HDRI)
  const matBody = finish('badorg_body', 0xf25822, 0.48, 0.10, 'bio', false)
  matBody.emissive = new THREE.Color(0x2e0b02)
  matBody.emissiveIntensity = 0.26
  const matStripe = finish('badorg_stripe', 0xf6ebd8, 0.42, 0.14, 'armor', true)
  matStripe.emissive = new THREE.Color(0x1f1810)
  matStripe.emissiveIntensity = 0.18
  const matSocket = finish('badorg_socket', 0x050508, 0.96, 0.02, 'plain', false)
  const matArmor = finish('badorg_armor', 0x2c3242, 0.40, 0.56, 'armor', true)
  const matMetal = finish('badorg_metal', 0x768298, 0.32, 0.64, 'armor', true)
  const matGold = finish('badorg_gold', 0xffcc48, 0.34, 0.44, 'plain', true)
  matGold.emissive = new THREE.Color(0x4a2e00)
  matGold.emissiveIntensity = 0.34

  const matGlowCrimson = emissiveMat('badorg_glow_crimson', 0xff3814, 2.8)
  const matGlowCyan = emissiveMat('badorg_glow_cyan', 0x38f2ff, 2.8)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xfff2e8 })
  const glows = [matGlowCrimson, matGlowCyan]

  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const bodyRig = new THREE.Group()
  bodyRig.position.set(0, 1.05, 0)
  root.add(bodyRig)

  // --- Sculpted Predatory Clownfish Hull (Smooth Satin-Matte Organic Base) ---
  const torsoSrc = new THREE.Group()
  torsoSrc.name = 'torso'
  const hullGeo = createLoftedHull([
    { z: 1.08, y: -0.02, rx: 0.05, ry: 0.06 },
    { z: 0.94, y: 0.02, rx: 0.28, ry: 0.29, topPinch: 0.16 },
    { z: 0.66, y: 0.05, rx: 0.49, ry: 0.55, topPinch: 0.22, bottomFlat: 0.22, ridgeH: 0.06 },
    { z: 0.24, y: 0.08, rx: 0.59, ry: 0.68, topPinch: 0.28, bottomFlat: 0.26, ridgeH: 0.08 },
    { z: -0.22, y: 0.05, rx: 0.54, ry: 0.62, topPinch: 0.30, bottomFlat: 0.25, ridgeH: 0.07 },
    { z: -0.68, y: 0.01, rx: 0.34, ry: 0.40, topPinch: 0.25, ridgeH: 0.04 },
    { z: -1.04, y: 0.00, rx: 0.14, ry: 0.19 },
    { z: -1.16, y: 0.00, rx: 0.03, ry: 0.05 },
  ], 22)
  addPart(torsoSrc, hullGeo, matBody)

  // 3 Conformal Faceted Clownfish Armor Bands (NO puffy torus rings!) + Glowing Lava Seam Cracks
  const makeConformalBand = (z0: number, z1: number, rx0: number, ry0: number, rx1: number, ry1: number, mat: THREE.Material) => {
    const bandGeo = createLoftedHull([
      { z: z0 + 0.02, y: 0.04, rx: rx0 * 0.98, ry: ry0 * 0.98, topPinch: 0.22, bottomFlat: 0.22 },
      { z: z0, y: 0.05, rx: rx0 * 1.045, ry: ry0 * 1.045, topPinch: 0.24, bottomFlat: 0.24 },
      { z: z1, y: 0.05, rx: rx1 * 1.045, ry: ry1 * 1.045, topPinch: 0.26, bottomFlat: 0.24 },
      { z: z1 - 0.02, y: 0.04, rx: rx1 * 0.98, ry: ry1 * 0.98, topPinch: 0.24, bottomFlat: 0.22 },
    ], 14)
    const ni = bandGeo.toNonIndexed()
    bandGeo.dispose()
    ni.computeVertexNormals()
    addPart(torsoSrc, ni, mat)
  }
  // Front Ivory War-Collar + Lava Seam
  makeConformalBand(0.60, 0.42, 0.50, 0.56, 0.56, 0.63, matStripe)
  makeConformalBand(0.43, 0.39, 0.565, 0.635, 0.57, 0.64, matGlowCrimson)
  // Central Heavy Charcoal Battle-Belt + Lava Seam
  makeConformalBand(0.16, -0.10, 0.60, 0.69, 0.57, 0.65, matArmor)
  makeConformalBand(-0.09, -0.13, 0.575, 0.655, 0.56, 0.64, matGlowCrimson)
  // Rear Ivory Tail-Band
  makeConformalBand(-0.40, -0.58, 0.47, 0.54, 0.39, 0.45, matStripe)

  // Swept Faceted Shoulder Pauldrons + Glowing Cyan Gill Vents
  for (const s of [-1, 1]) {
    addExtrude(
      torsoSrc,
      matArmor,
      [
        [-0.24, -0.16], [0.22, -0.14], [0.28, 0.14], [0.04, 0.24], [-0.22, 0.16],
      ],
      0.13,
      [s * 0.56, 0.18, 0.10],
      [0.10, s * (Math.PI / 2 - 0.18), s * -0.22],
      0.016,
    )
    addExtrude(
      torsoSrc,
      matGold,
      [
        [-0.18, 0.12], [0.20, 0.14], [0.16, 0.20], [-0.14, 0.18],
      ],
      0.045,
      [s * 0.62, 0.20, 0.10],
      [0.10, s * (Math.PI / 2 - 0.18), s * -0.22],
      0.008,
    )
    addVentLouvers(torsoSrc, matMetal, matGlowCyan, [s * 0.53, -0.02, 0.50], [0, s * 0.32, 0], 4, 0.24, 0.065)
    // Angular armored cheekbone guard
    addExtrude(
      torsoSrc,
      matArmor,
      [[-0.14, -0.08], [0.16, -0.06], [0.12, 0.08], [-0.12, 0.06]],
      0.09,
      [s * 0.40, -0.08, 0.72],
      [0.06, s * (Math.PI / 2 - 0.42), 0],
      0.012,
    )
  }

  // --- PREDATOR FACE: Sculpted V-Brow Armor Hood + Fierce Almond V-Slit Eyes + Upper Shark Fangs ---
  // Swept angular V-brow hood (replaces boxy forehead rectangle!)
  addExtrude(
    torsoSrc,
    matArmor,
    [
      [0, -0.08], [0.34, 0.06], [0.28, 0.24], [0, 0.32], [-0.28, 0.24], [-0.34, 0.06],
    ],
    0.42,
    [0, 0.34, 0.62],
    [-0.48, 0, 0],
    0.018,
  )
  // Central gold forehead war-crest ridge
  addExtrude(
    torsoSrc,
    matGold,
    [[-0.05, -0.04], [0.05, -0.04], [0.08, 0.18], [0, 0.28], [-0.08, 0.18]],
    0.34,
    [0, 0.42, 0.60],
    [-0.48, 0, 0],
    0.008,
  )

  // Fierce V-Slanted Almond Eyes (Right: Burning Lava-Red; Left: Tactical Cyber-Cyan)
  for (const s of [-1, 1]) {
    const isCyber = s > 0
    const eyeMat = isCyber ? matGlowCyan : matGlowCrimson
    const eyeG = new THREE.Group()
    eyeG.position.set(s * 0.31, 0.18, 0.77)
    eyeG.rotation.set(0.05, s * 0.52, 0)

    // Deep pitch-black socket
    addExtrude(
      eyeG,
      matSocket,
      [[-0.13 * s, -0.048], [0.13 * s, 0.022], [0.12 * s, 0.092], [-0.12 * s, 0.015]],
      0.07,
      [0, 0, -0.02],
      [0, 0, 0],
      0.008,
    )
    // Razor almond V-slit lens
    addExtrude(
      eyeG,
      eyeMat,
      [[-0.11 * s, -0.030], [0.11 * s, 0.028], [0.10 * s, 0.068], [-0.10 * s, 0.002]],
      0.032,
      [0, 0, 0.018],
      [0, 0, 0],
      0.005,
    )
    // Hot unlit core slit
    addExtrude(
      eyeG,
      matHotCore,
      [[-0.075 * s, -0.014], [0.078 * s, 0.026], [0.070 * s, 0.046], [-0.068 * s, 0.004]],
      0.014,
      [0, 0, 0.034],
      [0, 0, 0],
      0.002,
    )
    // Heavy overhanging V-brow blade right above eye
    addExtrude(
      eyeG,
      matArmor,
      [[-0.15 * s, 0.020], [0.16 * s, 0.088], [0.14 * s, 0.148], [-0.14 * s, 0.082]],
      0.10,
      [0, 0.014, 0.032],
      [0.16, 0, 0],
      0.012,
    )
    torsoSrc.add(eyeG)
  }

  // Dark Upper Mouth Cavity + 6 Jagged Upper Shark Fangs + Glowing Magma Throat Core!
  addSphere(torsoSrc, matSocket, [0, -0.10, 0.84], [0.24, 0.14, 0.18], true)
  addSphere(torsoSrc, matGlowCrimson, [0, -0.10, 0.78], [0.14, 0.08, 0.10], true)
  for (let i = 0; i < 6; i++) {
    const ang = -1.05 + i * 0.42
    const fangGeo = new THREE.ConeGeometry(0.028, 0.11, 4)
    addPart(torsoSrc, fangGeo, matStripe, [Math.sin(ang) * 0.21, -0.05, 0.78 + Math.cos(ang) * 0.20], [Math.PI - 0.18, 0, ang * 0.22])
  }

  // Chest Reactor Core Vent
  addJointCollar(torsoSrc, matMetal, matGlowCrimson, [0, -0.34, 0.50], [0.65, 0, 0], 0.18, 0.08)
  addSphere(torsoSrc, matGlowCyan, [0, -0.34, 0.54], [0.12, 0.12, 0.07], true)

  // Swept Dorsal Spine Rail + 5 Razor-Sharp Serrated Plasma Blades
  addTaperedTube(torsoSrc, matArmor, [
    [0, 0.56, 0.52], [0, 0.80, 0.22], [0, 0.74, -0.25], [0, 0.46, -0.72],
  ], 0.082, 0.034, 12, 8)
  addTaperedTube(torsoSrc, matGlowCyan, [
    [0, 0.62, 0.48], [0, 0.86, 0.20], [0, 0.80, -0.24], [0, 0.50, -0.68],
  ], 0.030, 0.015, 12, 8)

  for (let i = 0; i < 5; i++) {
    const z = 0.38 - i * 0.22
    const y = 0.70 - Math.abs(i - 1.5) * 0.06
    const h = 0.44 - i * 0.04
    addExtrude(torsoSrc, matArmor, [
      [0, 0], [0.13, 0.02], [-0.16, h], [-0.24, h * 0.72], [-0.08, 0],
    ], 0.042, [0, y, z], [0, Math.PI / 2, 0], 0.01)
    addExtrude(torsoSrc, matGlowCrimson, [
      [-0.02, 0.05], [0.06, 0.06], [-0.15, h * 0.95], [-0.19, h * 0.78],
    ], 0.020, [0, y + 0.02, z], [0, Math.PI / 2, 0], 0.004)
  }

  // Dual Side Turbine Thruster Pods
  for (const s of [-1, 1]) {
    addThrusterPod(torsoSrc, matArmor, matMetal, matGlowCyan, [s * 0.68, 0.14, -0.28], [0.05, s * 0.12, 0], 1.15)
    addJointCollar(torsoSrc, matMetal, matGlowCrimson, [s * 0.54, 0.14, -0.22], [0, 0, Math.PI / 2], 0.11, 0.14)
  }
  const torso = batchJoint(torsoSrc, 0.30)
  bodyRig.add(torso)

  // Additive Neon Bloom Halos on Badorg's Eyes, Chest Core & Turbines
  const bloomSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: Pair }> = []
  const bEyeR = makeBloomSprite(0xff3814, 0.74, 0.48, 0.30)
  bEyeR.sprite.position.set(-0.34, 0.19, 0.83)
  torso.add(bEyeR.sprite)
  bloomSprites.push({ ...bEyeR, baseOpacity: 0.74, baseScale: [0.48, 0.30] })

  const bEyeL = makeBloomSprite(0x38f2ff, 0.74, 0.48, 0.30)
  bEyeL.sprite.position.set(0.34, 0.19, 0.83)
  torso.add(bEyeL.sprite)
  bloomSprites.push({ ...bEyeL, baseOpacity: 0.74, baseScale: [0.48, 0.30] })

  const bChest = makeBloomSprite(0x38f2ff, 0.52, 0.42, 0.42)
  bChest.sprite.position.set(0, -0.35, 0.60)
  torso.add(bChest.sprite)
  bloomSprites.push({ ...bChest, baseOpacity: 0.52, baseScale: [0.42, 0.42] })

  // Spinning Turbine Impellers
  const impellers: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const impSrc = new THREE.Group()
    impSrc.position.set(s * 0.70, 0.14, -0.10)
    for (let b = 0; b < 4; b++) {
      const a = (b * Math.PI) / 2
      addPlate(impSrc, matGold, [0.025, 0.19, 0.03], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0], [0, 0, a + 0.35], 0.006)
    }
    const imp = batchJoint(impSrc, 0.2)
    torso.add(imp)
    impellers.push(imp)
  }

  // --- Articulated Heavy Armored Lower Jaw with 6 Razor Shark Fangs ---
  const jawSrc = new THREE.Group()
  jawSrc.name = 'jaw'
  jawSrc.position.set(0, -0.20, 0.74)
  // Faceted angular steel-and-gunmetal U-mandible
  addExtrude(
    jawSrc,
    matArmor,
    [
      [-0.26, 0.0], [-0.22, 0.20], [-0.10, 0.28], [0.10, 0.28], [0.22, 0.20], [0.26, 0.0],
      [0.16, 0.0], [0.12, 0.16], [-0.12, 0.16], [-0.16, 0.0],
    ],
    0.09,
    [0, -0.02, 0.02],
    [Math.PI / 2, 0, 0],
    0.014,
  )
  addPlate(jawSrc, matMetal, [0.22, 0.08, 0.14], [0, -0.06, 0.24], [0.18, 0, 0], 0.015)
  addPlate(jawSrc, matGlowCrimson, [0.16, 0.025, 0.04], [0, -0.04, 0.30], [0, 0, 0], 0.004)
  for (let i = 0; i < 6; i++) {
    const ang = -1.05 + i * 0.42
    const fangGeo = new THREE.ConeGeometry(0.030, 0.125, 4)
    addPart(jawSrc, fangGeo, matStripe, [Math.sin(ang) * 0.21, 0.075, 0.04 + Math.cos(ang) * 0.21], [0.22, 0, -ang * 0.24])
  }
  const jaw = batchJoint(jawSrc, 0.28)
  torso.add(jaw)

  // --- Sharp Blade-Edged Articulated Pectoral Fins ---
  const pecFins: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const finSrc = new THREE.Group()
    finSrc.position.set(s * 0.56, -0.14, 0.20)
    addJointCollar(finSrc, matMetal, matGlowCrimson, [0, 0, 0], [0, 0, Math.PI / 2], 0.10, 0.08)
    addExtrude(finSrc, matArmor, [
      [0, 0.02], [0.20, 0.16], [0.68, 0.04], [0.56, -0.18], [0.24, -0.22], [0, -0.12],
    ], 0.042, [s * 0.05, 0, 0], [0, s < 0 ? Math.PI : 0, 0], 0.012)
    addExtrude(finSrc, matGlowCrimson, [
      [0.18, 0.08], [0.64, 0.02], [0.56, -0.08], [0.22, -0.06],
    ], 0.020, [s * 0.07, 0, 0], [0, s < 0 ? Math.PI : 0, 0], 0.004)
    const fin = batchJoint(finSrc, 0.26)
    torso.add(fin)
    pecFins.push(fin)
  }

  // --- 2-Stage Articulated Forked Razor Caudal Tail ---
  const tailBaseSrc = new THREE.Group()
  tailBaseSrc.position.set(0, 0.02, -0.98)
  addJointCollar(tailBaseSrc, matMetal, matGlowCyan, [0, 0, 0], [Math.PI / 2, 0, 0], 0.16, 0.09)
  addPart(tailBaseSrc, new THREE.CylinderGeometry(0.11, 0.18, 0.42, 10), matArmor, [0, 0, -0.20], [Math.PI / 2, 0, 0])
  addPlate(tailBaseSrc, matGold, [0.05, 0.24, 0.32], [0, 0.16, -0.20], [-0.15, 0, 0], 0.015)
  const tailBase = batchJoint(tailBaseSrc, 0.28)
  torso.add(tailBase)

  const tailFinSrc = new THREE.Group()
  tailFinSrc.position.set(0, 0, -0.40)
  addExtrude(tailFinSrc, matBody, [
    [0, 0.12], [0.74, 0.60], [0.80, 0.32], [0.42, 0.0], [0.78, -0.34], [0.70, -0.58], [0, -0.12],
  ], 0.048, [0, 0, 0], [0, Math.PI / 2, 0], 0.014)
  addExtrude(tailFinSrc, matArmor, [
    [0, 0.10], [0.38, 0.34], [0.28, 0], [0.38, -0.32], [0, -0.10],
  ], 0.068, [0, 0, 0], [0, Math.PI / 2, 0], 0.012)
  addExtrude(tailFinSrc, matGlowCyan, [
    [0.24, 0.18], [0.70, 0.48], [0.72, 0.36], [0.34, 0.04],
  ], 0.024, [0, 0, 0], [0, Math.PI / 2, 0], 0.005)
  addExtrude(tailFinSrc, matGlowCrimson, [
    [0.24, -0.18], [0.68, -0.46], [0.70, -0.34], [0.34, -0.04],
  ], 0.024, [0, 0, 0], [0, Math.PI / 2, 0], 0.005)
  const tailFin = batchJoint(tailFinSrc, 0.24)
  tailBase.add(tailFin)

  // --- BESPOKE SKILL FX: 2 Intertwined 3D Helical Maelstrom Tornado Ribbons ---
  const vortexFx = new THREE.Group()
  vortexFx.visible = false
  root.add(vortexFx)
  const helixPts1: Point[] = []
  const helixPts2: Point[] = []
  for (let i = 0; i <= 24; i++) {
    const f = i / 24
    const ang = f * Math.PI * 3.8
    const r = 0.72 + f * 1.15
    const y = 0.12 + f * 2.05
    helixPts1.push([Math.cos(ang) * r, y, Math.sin(ang) * r])
    helixPts2.push([Math.cos(ang + Math.PI) * r, y, Math.sin(ang + Math.PI) * r])
  }
  const matRibbonCrimson = fxMeshMat(0xff4a18, 0.68)
  const matRibbonCyan = fxMeshMat(0x00f2ff, 0.58)
  const ribbon1 = new THREE.Mesh(createEnergyRibbon(helixPts1, 0.18, 0.34, 32), matRibbonCrimson)
  const ribbon2 = new THREE.Mesh(createEnergyRibbon(helixPts2, 0.15, 0.28, 32), matRibbonCyan)
  vortexFx.add(ribbon1, ribbon2)

  const particles = createParticleCloud(130, 0.15)
  root.add(particles.points)
  const colOrange = new THREE.Color(0xff5218)
  const colCyan = new THREE.Color(0x00f2ff)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)
    vortexFx.visible = false

    const isMaelstrom = mode === 'maelstrom_orbit' || mode === 'tidal_vortex'
    const isHot = isMaelstrom || mode === 'telegraph' || mode === 'attack'
    const pulse = (isHot ? 1.18 : 0.96) + Math.sin(t * (isHot ? 12 : 4.2)) * (isHot ? 0.18 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }

    bodyRig.position.set(0, 1.05, 0)
    bodyRig.rotation.set(0, 0, 0)
    jaw.rotation.set(0.14, 0, 0) // Slightly open menacing snarl even at rest!
    const impSpd = isMaelstrom ? 30 : mode === 'dash' ? 18 : 8
    impellers[0].rotation.z = t * impSpd
    impellers[1].rotation.z = -t * impSpd

    if (isMaelstrom) {
      // Revised Map 8 Movement Skill: Spiral Drift Orbit (0..0.62) -> Snap-Lunge (0.62..1.0)
      const cyc = (t * 0.70) % 1
      const isOrbit = cyc < 0.62
      const orbitP = isOrbit ? cyc / 0.62 : 1
      const lungeP = isOrbit ? 0 : (cyc - 0.62) / 0.38

      if (isOrbit) {
        const ang = orbitP * Math.PI * 2.5
        const rad = 0.62 * (1 - orbitP * 0.45)
        bodyRig.position.set(Math.cos(ang) * rad, 1.08 + Math.sin(t * 8) * 0.10, Math.sin(ang) * rad)
        bodyRig.rotation.set(0.10, -ang + Math.PI * 0.5, -0.62) // ~35 deg sharp spiral bank!
        jaw.rotation.x = 0.48 + Math.sin(t * 20) * 0.10
        pecFins[0].rotation.set(0, -0.22, 0.38)
        pecFins[1].rotation.set(0, 0.22, -0.38)
      } else {
        // Sudden level-out & ferocious forward snap-lunge!
        const surge = Math.sin(Math.min(1, lungeP * 1.45) * Math.PI)
        bodyRig.position.set(0, 1.02 + surge * 0.12, -0.32 + surge * 1.48)
        bodyRig.rotation.set(-0.08 * surge, 0, 0)
        jaw.rotation.x = 0.78 * surge + 0.18
        pecFins[0].rotation.set(0, -0.78, 0.12) // Tucked aerodynamic!
        pecFins[1].rotation.set(0, 0.78, -0.12)
      }

      tailBase.rotation.y = Math.sin(t * (isOrbit ? 16 : 26)) * 0.44
      tailFin.rotation.y = Math.sin(t * (isOrbit ? 16 : 26) - 0.9) * 0.56

      // Sleek body-hugging helical ribbons only (arena orbit ring handled by vfx.ts)
      vortexFx.visible = true
      vortexFx.position.set(bodyRig.position.x, 0.04, bodyRig.position.z)
      vortexFx.rotation.y = -t * (isOrbit ? 8.5 : 14.0)
      const sc = isOrbit ? 0.78 + orbitP * 0.22 : 0.62 + (1 - lungeP) * 0.35
      vortexFx.scale.set(sc, isOrbit ? 0.92 : 0.68, sc)
      matRibbonCrimson.opacity = isOrbit ? 0.68 : Math.max(0.14, 0.82 * (1 - lungeP * 0.75))
      matRibbonCyan.opacity = isOrbit ? 0.54 : Math.max(0.12, 0.70 * (1 - lungeP * 0.72))

      particles.material.size = isOrbit ? 0.17 : 0.23
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        if (isOrbit) {
          const p = (t * 1.9 + s0) % 1
          const r = 0.55 + (1 - p) * 1.45
          const ang = s2 * Math.PI * 2 + p * 5.2 - t * 4.5
          const y = 0.35 + s1 * 1.45
          particles.setParticle(
            i,
            bodyRig.position.x + Math.cos(ang) * r,
            y,
            bodyRig.position.z + Math.sin(ang) * r,
            THREE.MathUtils.lerp(colCyan.r, colOrange.r, p),
            THREE.MathUtils.lerp(colCyan.g, colOrange.g, p),
            THREE.MathUtils.lerp(colCyan.b, colOrange.b, p),
          )
        } else {
          // Hydro-thermal wake streaming backward along snap-lunge
          const p = (lungeP * 1.8 + s0) % 1
          const spread = 0.25 + p * 1.15
          const ang = s1 * Math.PI * 2
          const c = i % 2 === 0 ? colOrange : colCyan
          const fade = 1 - p * 0.78
          particles.setParticle(
            i,
            bodyRig.position.x + Math.cos(ang) * spread * 0.65,
            bodyRig.position.y + Math.sin(ang) * spread * 0.55,
            bodyRig.position.z - 0.35 - p * 2.6,
            c.r * fade, c.g * fade, c.b * fade,
          )
        }
      }
      particles.commit()
      return
    }

    if (mode === 'still') {
      bodyRig.position.y = 1.05 + Math.sin(t * 2.2) * 0.05
      jaw.rotation.x = 0.16 + Math.sin(t * 2.2) * 0.04
      tailBase.rotation.y = Math.sin(t * 2.2) * 0.14
      tailFin.rotation.y = Math.sin(t * 2.2 - 0.8) * 0.18
      pecFins[0].rotation.y = Math.sin(t * 2.6) * 0.16
      pecFins[1].rotation.y = -Math.sin(t * 2.6) * 0.16
    } else if (mode === 'swim' || mode === 'dash') {
      const fast = mode === 'dash'
      const spd = fast ? 14 : 6.5
      bodyRig.position.y = 1.05 + Math.sin(t * spd * 0.5) * 0.09
      bodyRig.rotation.y = Math.sin(t * spd * 0.5) * (fast ? 0.14 : 0.24)
      bodyRig.rotation.z = Math.sin(t * spd * 0.5) * (fast ? 0.28 : 0.14)
      bodyRig.rotation.x = fast ? 0.18 : 0.04
      jaw.rotation.x = fast ? 0.38 : 0.14 + Math.max(0, Math.sin(t * 3)) * 0.10
      tailBase.rotation.y = Math.sin(t * spd) * 0.38
      tailFin.rotation.y = Math.sin(t * spd - 0.9) * 0.48
      pecFins[0].rotation.z = fast ? -0.35 : Math.sin(t * spd) * 0.25
      pecFins[1].rotation.z = fast ? 0.35 : -Math.sin(t * spd) * 0.25
    } else if (mode === 'telegraph' || mode === 'rage_transform') {
      bodyRig.position.y = 1.15 + Math.sin(t * 16) * 0.04
      bodyRig.rotation.x = -0.26
      jaw.rotation.x = 0.58 + Math.sin(t * 22) * 0.08
      tailBase.rotation.y = Math.sin(t * 18) * 0.22
      tailFin.rotation.y = Math.sin(t * 18 - 0.8) * 0.28
      pecFins[0].rotation.z = 0.42
      pecFins[1].rotation.z = -0.42
    } else if (mode === 'staggered') {
      bodyRig.position.y = 0.84 + Math.sin(t * 5) * 0.04
      bodyRig.rotation.z = 0.42 + Math.sin(t * 7) * 0.12
      bodyRig.rotation.x = 0.28
      jaw.rotation.x = 0.35
      tailBase.rotation.y = Math.sin(t * 3) * 0.12
      tailFin.rotation.y = Math.sin(t * 3 - 0.6) * 0.14
    } else {
      bodyRig.position.y = 1.08 + Math.sin(t * 8) * 0.12
      bodyRig.rotation.x = Math.sin(t * 8) * 0.22
      jaw.rotation.x = 0.44 + Math.sin(t * 14) * 0.18
      tailBase.rotation.y = Math.sin(t * 11) * 0.42
      tailFin.rotation.y = Math.sin(t * 11 - 0.85) * 0.52
      pecFins[0].rotation.z = Math.sin(t * 10) * 0.35
      pecFins[1].rotation.z = -Math.sin(t * 10) * 0.35
    }

    particles.material.size = mode === 'still' ? 0.09 : 0.14
    updateAmbientParticles(particles, t, 1.05, 1.15, colOrange, colCyan, rageIntensity * (mode === 'still' ? 0.45 : 0.85), mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matBody.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowCrimson.color.set(options.accent)
      matGlowCrimson.emissive.set(options.accent)
      colOrange.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.wireframe = options.wire!
      })
    }
  }

  pose('swim', 0)
  return { id: 'rage_badorg', mapLevel: 8, name: RAGE_BOSS_SPECS.rage_badorg.name, root, pose, style }
}

// ===========================================================================
// 2. MAP 9 — SHOGUN KOIORG (Ikan Koi Cyborg · Shogun Thunder Blitz)
// GOLD STANDARD HYBRID SCULPT:
// - Smooth Satin-Matte Imperial Koi Hull + Faceted Oni-Kabuto Samurai Helmet & Shikoro Guards
// - Sweeping Forged-Gold Crescent Maedate Horns + Slatted Iron Menpo Jaw-Mask
// - Furious Glowing Gold V-Slit Eyes (Bloom) + Overlapping O-Yoroi Flank Scales + Katana Blade-Fins
// ===========================================================================
export function createRageKoiorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_koiorg'
  const tex = getProceduralTextures()

  // Calibrated vivid Shogun palette (non-crushed gold & lacquer)
  const matBody = finish('koiorg_body', 0xf6e6c4, 0.46, 0.10, 'bio', false)
  matBody.emissive = new THREE.Color(0x241a08)
  matBody.emissiveIntensity = 0.22
  const matCrimson = finish('koiorg_crimson', 0xffffff, 0.46, 0.12, 'cracked', true)
  matCrimson.emissive = new THREE.Color(0x28050a)
  matCrimson.emissiveIntensity = 0.26
  const matSocket = finish('koiorg_socket', 0x050508, 0.96, 0.02, 'plain', false)
  const matArmor = finish('koiorg_armor', 0x262c3b, 0.38, 0.58, 'armor', true)
  const matSteel = finish('koiorg_steel', 0x768399, 0.32, 0.64, 'armor', true)
  const matGold = finish('koiorg_gold', 0xffcf4a, 0.32, 0.44, 'plain', true)
  matGold.emissive = new THREE.Color(0x4c3000)
  matGold.emissiveIntensity = 0.36

  const matGlowGold = emissiveMat('koiorg_glow_gold', 0xffd638, 2.9)
  const matGlowBlue = emissiveMat('koiorg_glow_blue', 0x42e8ff, 2.8)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xfffbe2 })
  const glows = [matGlowGold, matGlowBlue]

  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const bodyRig = new THREE.Group()
  bodyRig.position.set(0, 1.05, 0)
  root.add(bodyRig)

  // --- Sleek Imperial Koi Hull (Smooth Satin-Matte Organic Base) ---
  const torsoSrc = new THREE.Group()
  const hullGeo = createLoftedHull([
    { z: 1.24, y: -0.02, rx: 0.05, ry: 0.05 },
    { z: 1.06, y: 0.00, rx: 0.25, ry: 0.24, topPinch: 0.2 },
    { z: 0.70, y: 0.04, rx: 0.43, ry: 0.45, topPinch: 0.28, bottomFlat: 0.3, ridgeH: 0.05 },
    { z: 0.22, y: 0.06, rx: 0.49, ry: 0.51, topPinch: 0.32, bottomFlat: 0.35, ridgeH: 0.07 },
    { z: -0.35, y: 0.04, rx: 0.40, ry: 0.42, topPinch: 0.30, ridgeH: 0.05 },
    { z: -0.82, y: 0.01, rx: 0.24, ry: 0.28 },
    { z: -1.14, y: 0.00, rx: 0.11, ry: 0.14 },
    { z: -1.24, y: 0.00, rx: 0.03, ry: 0.04 },
  ], 22)
  addPart(torsoSrc, hullGeo, matBody)

  // Conformal Faceted Showa Crimson Koi Marking Plates
  const dorsalPatch = createLoftedHull([
    { z: 0.52, y: 0.12, rx: 0.42, ry: 0.38, topPinch: 0.24 },
    { z: 0.22, y: 0.14, rx: 0.48, ry: 0.44, topPinch: 0.28 },
    { z: -0.18, y: 0.11, rx: 0.42, ry: 0.38, topPinch: 0.28 },
  ], 12)
  const dorsalPatchNI = dorsalPatch.toNonIndexed()
  dorsalPatch.dispose()
  dorsalPatchNI.computeVertexNormals()
  addPart(torsoSrc, dorsalPatchNI, matCrimson)

  // --- SCULPTED ONI-KABUTO SAMURAI HELMET + SWEEPING GOLD CRESCENT MAEDATE HORNS ---
  // Curved faceted kabuto dome (replaces boxy forehead rectangle!)
  const kabutoDome = new THREE.SphereGeometry(0.46, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)
  addPart(torsoSrc, kabutoDome, matArmor, [0, 0.22, 0.62], [0.24, 0, 0], [1.06, 0.82, 1.18])
  // Raised Suji-Kabuto gold ribs crowning the helmet
  for (const rx of [-0.18, 0, 0.18]) {
    addExtrude(
      torsoSrc,
      matGold,
      [[-0.022, 0], [0.022, 0], [0.016, 0.24], [-0.016, 0.24]],
      0.48,
      [rx, 0.44, 0.60],
      [0.24, 0, -rx * 1.4],
      0.006,
    )
  }
  // Sweeping angular Kabuto Brow Visor (Mabizashi) casting fierce shadow over eyes
  addExtrude(
    torsoSrc,
    matArmor,
    [
      [0, -0.05], [0.42, 0.06], [0.36, 0.18], [0, 0.14], [-0.36, 0.18], [-0.42, 0.06],
    ],
    0.26,
    [0, 0.30, 0.88],
    [-0.36, 0, 0],
    0.014,
  )
  addExtrude(
    torsoSrc,
    matGold,
    [
      [0, -0.06], [0.44, 0.05], [0.42, 0.085], [0, -0.02], [-0.42, 0.085], [-0.44, 0.05],
    ],
    0.06,
    [0, 0.28, 0.99],
    [-0.36, 0, 0],
    0.006,
  )

  // Layered Curved Shikoro Cheek & Neck-Guard Plates
  for (let i = 0; i < 3; i++) {
    const w = 0.44 + i * 0.07
    addExtrude(
      torsoSrc,
      i % 2 === 0 ? matArmor : matCrimson,
      [[-w, 0], [w, 0], [w * 0.92, 0.12], [-w * 0.92, 0.12]],
      0.16,
      [0, 0.34 - i * 0.10, 0.34 - i * 0.08],
      [0.42, 0, 0],
      0.012,
    )
    addExtrude(
      torsoSrc,
      matGold,
      [[-w * 1.02, -0.01], [w * 1.02, -0.01], [w * 1.0, 0.025], [-w * 1.0, 0.025]],
      0.17,
      [0, 0.31 - i * 0.10, 0.34 - i * 0.08],
      [0.42, 0, 0],
      0.005,
    )
  }

  // Giant Sweeping Forged-Gold Maedate Crescent Horns (faceted sharp blades!)
  addExtrude(
    torsoSrc,
    matGold,
    [
      [0, 0], [0.18, 0.05], [0.64, 0.54], [0.56, 0.62], [0.14, 0.24], [0, 0.18],
      [-0.14, 0.24], [-0.56, 0.62], [-0.64, 0.54], [-0.18, 0.05],
    ],
    0.048,
    [0, 0.46, 0.92],
    [-0.26, 0, 0],
    0.012,
  )
  // Blazing Shogun Crest Diamond Gem
  addPart(torsoSrc, OCT_LOW, matGlowGold, [0, 0.55, 0.96], [0, 0, 0], [0.082, 0.125, 0.056])
  addPart(torsoSrc, OCT_LOW, matHotCore, [0, 0.55, 0.99], [0, 0, 0], [0.042, 0.068, 0.024])

  // Menacing Slatted Iron Menpo Samurai Jaw-Mask wrapping lower snout!
  const menpoG = new THREE.Group()
  menpoG.position.set(0, -0.09, 1.04)
  menpoG.rotation.set(0.24, 0, 0)
  addExtrude(
    menpoG,
    matArmor,
    [[-0.20, -0.08], [0.20, -0.08], [0.24, 0.06], [0, 0.10], [-0.24, 0.06]],
    0.16,
    [0, 0, -0.02],
    [0, 0, 0],
    0.012,
  )
  for (const vx of [-0.09, -0.03, 0.03, 0.09]) {
    addPlate(menpoG, matSteel, [0.022, 0.11, 0.04], [vx, -0.01, 0.08], [0, 0, 0], 0.004)
  }
  torsoSrc.add(menpoG)

  // Furious Glowing Gold V-Slit Samurai Eyes + O-Yoroi Overlapping Lamellar Flank Scales
  for (const s of [-1, 1]) {
    const eyeG = new THREE.Group()
    eyeG.position.set(s * 0.25, 0.13, 0.92)
    eyeG.rotation.set(0.04, s * 0.60, 0)
    addExtrude(
      eyeG,
      matSocket,
      [[-0.12 * s, -0.042], [0.12 * s, 0.022], [0.11 * s, 0.082], [-0.11 * s, 0.012]],
      0.06,
      [0, 0, -0.02],
      [0, 0, 0],
      0.006,
    )
    addExtrude(
      eyeG,
      matGlowGold,
      [[-0.10 * s, -0.026], [0.10 * s, 0.028], [0.09 * s, 0.062], [-0.09 * s, 0.002]],
      0.028,
      [0, 0, 0.016],
      [0, 0, 0],
      0.004,
    )
    addExtrude(
      eyeG,
      matHotCore,
      [[-0.068 * s, -0.012], [0.072 * s, 0.024], [0.064 * s, 0.042], [-0.062 * s, 0.004]],
      0.012,
      [0, 0, 0.030],
      [0, 0, 0],
      0.002,
    )
    torsoSrc.add(eyeG)

    // Swept Overlapping O-Yoroi Flank Armor Scales
    for (let i = 0; i < 4; i++) {
      const z = 0.28 - i * 0.24
      const scH = 0.34 - i * 0.03
      addExtrude(
        torsoSrc,
        matArmor,
        [[-0.12, -scH * 0.5], [0.10, -scH * 0.4], [0.12, scH * 0.45], [-0.10, scH * 0.5]],
        0.07,
        [s * (0.46 - i * 0.04), 0.06, z],
        [0, s * (Math.PI / 2 - 0.22), s * -0.18],
        0.012,
      )
      addPlate(torsoSrc, matGold, [0.032, scH * 0.92, 0.04], [s * (0.50 - i * 0.04), 0.06, z + 0.08], [0, s * 0.18, s * -0.18], 0.006)
    }
    addVentLouvers(torsoSrc, matArmor, matGlowBlue, [s * 0.43, -0.06, 0.54], [0, s * 0.28, 0], 3, 0.20, 0.06)
  }

  // Chest Lightning Reactor Core
  addJointCollar(torsoSrc, matGold, matGlowGold, [0, -0.24, 0.54], [0.58, 0, 0], 0.15, 0.06)
  addSphere(torsoSrc, matGlowBlue, [0, -0.24, 0.58], [0.095, 0.095, 0.05], true)

  // Razor Katana-Shaped Dorsal Plasma Blade Fin
  addExtrude(torsoSrc, matArmor, [
    [0, 0], [0.26, 0.05], [-0.46, 0.62], [-0.66, 0.46], [-0.36, 0.0],
  ], 0.038, [0, 0.48, 0.05], [0, Math.PI / 2, 0], 0.01)
  addExtrude(torsoSrc, matGlowGold, [
    [0.18, 0.08], [-0.45, 0.60], [-0.51, 0.53], [0.04, 0.04],
  ], 0.020, [0, 0.49, 0.05], [0, Math.PI / 2, 0], 0.004)
  addExtrude(torsoSrc, matHotCore, [
    [0.12, 0.08], [-0.44, 0.58], [-0.47, 0.54], [0.06, 0.06],
  ], 0.010, [0, 0.49, 0.05], [0, Math.PI / 2, 0], 0.002)

  const torso = batchJoint(torsoSrc, 0.28)
  bodyRig.add(torso)

  // Additive Golden & Electric Bloom Halos on Shogun Koiorg
  const bloomSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: Pair }> = []
  for (const s of [-1, 1]) {
    const bEye = makeBloomSprite(0xffd638, 0.76, 0.44, 0.28)
    bEye.sprite.position.set(s * 0.28, 0.14, 0.97)
    torso.add(bEye.sprite)
    bloomSprites.push({ ...bEye, baseOpacity: 0.76, baseScale: [0.44, 0.28] })
  }
  const bCrest = makeBloomSprite(0xffd638, 0.62, 0.42, 0.46)
  bCrest.sprite.position.set(0, 0.55, 1.02)
  torso.add(bCrest.sprite)
  bloomSprites.push({ ...bCrest, baseOpacity: 0.62, baseScale: [0.42, 0.46] })

  // --- Articulated Twin Crackling Golden Plasma Barbels ---
  const barbels: Array<{ base: THREE.Group; tip: THREE.Group }> = []
  for (const s of [-1, 1]) {
    const b1Src = new THREE.Group()
    b1Src.position.set(s * 0.16, -0.06, 1.06)
    addTaperedTube(b1Src, matGold, [[0, 0, 0], [s * 0.18, -0.04, 0.10], [s * 0.34, -0.08, -0.04]], 0.032, 0.020, 10, 8)
    const b1 = batchJoint(b1Src, 0.22)
    torso.add(b1)

    const b2Src = new THREE.Group()
    b2Src.position.set(s * 0.34, -0.08, -0.04)
    addTaperedTube(b2Src, matGlowGold, [[0, 0, 0], [s * 0.18, -0.02, -0.16], [s * 0.30, 0.08, -0.34]], 0.020, 0.008, 10, 8)
    const b2 = batchJoint(b2Src, 0.15)
    b1.add(b2)
    barbels.push({ base: b1, tip: b2 })
  }

  // --- Mounted Flank Katana Blade-Fins (Long Razor Curved Blades!) ---
  const pecFins: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const finSrc = new THREE.Group()
    finSrc.position.set(s * 0.45, -0.14, 0.38)
    addJointCollar(finSrc, matGold, matGlowGold, [0, 0, 0], [0, 0, Math.PI / 2], 0.09, 0.07)
    // Curved samurai katana blade profile
    addExtrude(finSrc, matArmor, [
      [0, 0.03], [0.24, 0.10], [0.88, -0.06], [0.74, -0.20], [0.18, -0.12], [0, -0.06],
    ], 0.032, [s * 0.04, 0, 0], [0, s < 0 ? Math.PI : 0, 0], 0.008)
    addExtrude(finSrc, matGlowGold, [
      [0.20, 0.07], [0.88, -0.06], [0.82, -0.12], [0.20, 0.0],
    ], 0.016, [s * 0.05, 0, 0], [0, s < 0 ? Math.PI : 0, 0], 0.003)
    addExtrude(finSrc, matHotCore, [
      [0.24, 0.06], [0.86, -0.06], [0.83, -0.09], [0.24, 0.02],
    ], 0.008, [s * 0.05, 0, 0], [0, s < 0 ? Math.PI : 0, 0], 0.001)
    const fin = batchJoint(finSrc, 0.26)
    torso.add(fin)
    pecFins.push(fin)
  }

  // --- 3-Stage Flowing Cybernetic Koi Tail ---
  const tail1Src = new THREE.Group()
  tail1Src.position.set(0, 0.02, -1.06)
  addJointCollar(tail1Src, matGold, matGlowGold, [0, 0, 0], [Math.PI / 2, 0, 0], 0.14, 0.08)
  addPart(tail1Src, new THREE.CylinderGeometry(0.09, 0.14, 0.38, 10), matArmor, [0, 0, -0.19], [Math.PI / 2, 0, 0])
  const tail1 = batchJoint(tail1Src, 0.26)
  torso.add(tail1)

  const tail2Src = new THREE.Group()
  tail2Src.position.set(0, 0, -0.36)
  addExtrude(tail2Src, matBody, [
    [0, 0.10], [0.58, 0.40], [0.66, 0.14], [0.58, -0.38], [0, -0.10],
  ], 0.034, [0, 0, 0], [0, Math.PI / 2, 0], 0.01)
  addExtrude(tail2Src, matGlowGold, [
    [0.06, 0.06], [0.56, 0.34], [0.58, 0.25], [0.12, 0.0],
  ], 0.018, [0, 0, 0], [0, Math.PI / 2, 0], 0.004)
  const tail2 = batchJoint(tail2Src, 0.24)
  tail1.add(tail2)

  const tail3Src = new THREE.Group()
  tail3Src.position.set(0, 0, -0.56)
  addExtrude(tail3Src, matCrimson, [
    [0, 0.22], [0.68, 0.58], [0.46, 0.06], [0.68, -0.50], [0, -0.20],
  ], 0.026, [0, 0, 0], [0, Math.PI / 2, 0], 0.008)
  addExtrude(tail3Src, matGlowBlue, [
    [0.05, 0.12], [0.60, 0.46], [0.54, 0.35], [0.08, 0.02],
  ], 0.015, [0, 0, 0], [0, Math.PI / 2, 0], 0.003)
  const tail3 = batchJoint(tail3Src, 0.20)
  tail2.add(tail3)

  // --- BESPOKE SKILL FX: Dynamic 3D Lightning Bolts + Golden Katana Slash Arcs ---
  const blitzFx = new THREE.Group()
  blitzFx.visible = false
  root.add(blitzFx)

  const slashPtsL: Point[] = []
  const slashPtsR: Point[] = []
  for (let i = 0; i <= 18; i++) {
    const a = -1.1 + (i / 18) * 2.2
    slashPtsL.push([Math.sin(a) * 1.65 - 0.35, 0.95 + Math.cos(a) * 0.45, Math.cos(a) * 1.35])
    slashPtsR.push([-Math.sin(a) * 1.65 + 0.35, 1.15 - Math.cos(a) * 0.35, Math.cos(a) * 1.35])
  }
  const matSlashGold = fxMeshMat(0xffd23f, 0.78)
  const matSlashBlue = fxMeshMat(0x4de8ff, 0.65)
  const slashL = new THREE.Mesh(createEnergyRibbon(slashPtsL, 0.08, 0.34, 22), matSlashGold)
  const slashR = new THREE.Mesh(createEnergyRibbon(slashPtsR, 0.08, 0.30, 22), matSlashBlue)
  blitzFx.add(slashL, slashR)

  const boltCount = 6
  const segsPerBolt = 7
  const boltPositions = new Float32Array(boltCount * segsPerBolt * 2 * 3)
  const boltGeo = new THREE.BufferGeometry()
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPositions, 3))
  const boltMat = new THREE.LineBasicMaterial({
    color: 0xfff08a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  })
  const lightningLines = new THREE.LineSegments(boltGeo, boltMat)
  blitzFx.add(lightningLines)

  const particles = createParticleCloud(125, 0.15)
  root.add(particles.points)
  const colGold = new THREE.Color(0xffd23f)
  const colBlue = new THREE.Color(0x42e8ff)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)
    blitzFx.visible = false

    const isIaijutsu = mode === 'thunder_iaijutsu' || mode === 'golden_blitz'
    const isHot = isIaijutsu || mode === 'telegraph' || mode === 'attack'
    const pulse = (isHot ? 1.18 : 0.96) + Math.sin(t * (isHot ? 12 : 4.2)) * (isHot ? 0.18 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }

    bodyRig.position.set(0, 1.05, 0)
    bodyRig.rotation.set(0, 0, 0)

    if (isIaijutsu) {
      // Revised Map 9 Movement Skill: Low Iaijutsu Crouch + Side-Blink -> 2x Cross-Slash X
      const cyc = (t * 0.86) % 1
      const isCrouch = cyc < 0.24
      let dashPhase = 0
      let dir = 1
      if (!isCrouch) {
        const dp = (cyc - 0.24) / 0.76
        const step = dp < 0.5 ? 0 : 1
        dashPhase = (dp * 2) % 1
        dir = step === 0 ? 1 : -1
      }

      if (isCrouch) {
        const p = cyc / 0.24
        const blinkSnap = p > 0.72 ? (Math.sin(t * 70) * 0.18 + 0.55) : 0
        bodyRig.position.set(blinkSnap, 0.84 - p * 0.10, -0.38 * p)
        bodyRig.rotation.set(0.20, blinkSnap > 0 ? -0.35 : Math.sin(t * 30) * 0.05, blinkSnap > 0 ? 0.25 : 0)
        pecFins[0].rotation.y = -0.68
        pecFins[1].rotation.y = 0.68
      } else {
        // Crisp 2x alternating X Cross-Slash with +-55 deg (0.96 rad) katana bank
        const snap = Math.sin(dashPhase * Math.PI)
        bodyRig.position.set(dir * (0.85 - dashPhase * 1.70), 1.04 + snap * 0.14, -0.45 + dashPhase * 1.45)
        bodyRig.rotation.set(0.14, -dir * 0.48, dir * 0.96 * snap)
        pecFins[0].rotation.y = -0.35 - snap * 0.48
        pecFins[1].rotation.y = 0.35 + snap * 0.48
      }

      tail1.rotation.y = Math.sin(t * 22) * 0.42
      tail2.rotation.y = Math.sin(t * 22 - 0.8) * 0.55
      tail3.rotation.y = Math.sin(t * 22 - 1.6) * 0.68
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? -1 : 1
        barbels[i].base.rotation.y = s * (0.35 + Math.sin(t * 20) * 0.22)
        barbels[i].tip.rotation.y = s * Math.sin(t * 20 - 0.9) * 0.48
      }

      blitzFx.visible = true
      slashL.visible = !isCrouch && dir >= 0
      slashR.visible = !isCrouch && dir <= 0
      slashL.rotation.y = -0.6 + dashPhase * 1.4
      slashR.rotation.y = 0.6 - dashPhase * 1.4
      matSlashGold.opacity = isCrouch ? 0.2 : Math.sin(dashPhase * Math.PI) * 0.85
      matSlashBlue.opacity = isCrouch ? 0.2 : Math.sin(dashPhase * Math.PI) * 0.72

      let ptr = 0
      for (let b = 0; b < boltCount; b++) {
        const ang = (b / boltCount) * Math.PI * 2 + t * 5.2
        let px = bodyRig.position.x + Math.cos(ang) * 0.28
        let py = bodyRig.position.y + 0.35
        let pz = bodyRig.position.z + Math.sin(ang) * 0.28
        for (let seg = 0; seg < segsPerBolt; seg++) {
          const frac = (seg + 1) / segsPerBolt
          const jx = Math.sin(t * 47 + b * 11 + seg * 7) * 0.32
          const jy = Math.cos(t * 53 + b * 13 + seg * 5) * 0.24
          const jz = Math.sin(t * 41 + b * 17 + seg * 9) * 0.32
          const nx = bodyRig.position.x + Math.cos(ang + frac * 0.6) * (0.4 + frac * 1.65) + jx
          const ny = Math.max(0.10, bodyRig.position.y + 0.35 - frac * 0.7 + jy)
          const nz = bodyRig.position.z + Math.sin(ang + frac * 0.6) * (0.4 + frac * 1.65) + jz
          boltPositions[ptr++] = px; boltPositions[ptr++] = py; boltPositions[ptr++] = pz
          boltPositions[ptr++] = nx; boltPositions[ptr++] = ny; boltPositions[ptr++] = nz
          px = nx; py = ny; pz = nz
        }
      }
      ;(boltGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true

      particles.material.size = 0.21
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        const p = (t * 2.8 + s0) % 1
        const trailX = bodyRig.position.x + (s1 - 0.5) * 1.2 - dir * p * 1.6
        const trailY = Math.max(0.10, bodyRig.position.y + (s2 - 0.5) * 0.85)
        const trailZ = bodyRig.position.z + 0.6 - p * 3.2
        const fade = 1 - p
        const c = i % 3 === 0 ? colBlue : colGold
        particles.setParticle(i, trailX, trailY, trailZ, c.r * fade, c.g * fade, c.b * fade)
      }
      particles.commit()
      return
    }

    const fast = mode === 'dash' || mode === 'attack'
    const spd = fast ? 14 : mode === 'still' ? 2.5 : 7.5
    bodyRig.position.y = mode === 'staggered' ? 0.82 : 1.05 + Math.sin(t * spd * 0.45) * 0.08
    bodyRig.rotation.y = Math.sin(t * spd * 0.5) * (fast ? 0.25 : 0.16)
    bodyRig.rotation.z = mode === 'staggered' ? 0.48 : Math.sin(t * spd * 0.5) * (fast ? 0.34 : 0.16)
    bodyRig.rotation.x = mode === 'telegraph' ? -0.22 : fast ? 0.14 : 0.02
    tail1.rotation.y = Math.sin(t * spd) * 0.32
    tail2.rotation.y = Math.sin(t * spd - 0.85) * 0.42
    tail3.rotation.y = Math.sin(t * spd - 1.7) * 0.52
    pecFins[0].rotation.y = fast ? -0.55 : Math.sin(t * spd * 0.7) * 0.22
    pecFins[1].rotation.y = fast ? 0.55 : -Math.sin(t * spd * 0.7) * 0.22
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1
      barbels[i].base.rotation.y = s * Math.sin(t * spd * 0.7) * 0.18
      barbels[i].tip.rotation.y = s * Math.sin(t * spd * 0.7 - 0.8) * 0.32
    }

    particles.material.size = mode === 'still' ? 0.09 : 0.13
    updateAmbientParticles(particles, t, 1.05, 1.1, colGold, colBlue, rageIntensity * (mode === 'still' ? 0.45 : 0.85), mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matBody.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowGold.color.set(options.accent)
      matGlowGold.emissive.set(options.accent)
      colGold.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.wireframe = options.wire!
      })
    }
  }

  pose('swim', 0)
  return { id: 'rage_koiorg', mapLevel: 9, name: RAGE_BOSS_SPECS.rage_koiorg.name, root, pose, style }
}

// ===========================================================================
// 3. MAP 10 — TITAN KEPORG (Kepiting Cyborg · Magma Hydraulic Cataclysm)
// GOLD STANDARD HYBRID SCULPT:
// - Spiked Faceted Volcanic-Iron Carapace with Cracked Crimson Texture & Magma Fissures
// - Heavy Spiked Brow + Furious Glowing V-Chevron Magma Visor (3-tier Neon Bloom)
// - Asymmetric Weapons: Left Hydraulic Crusher Claw + Right Spinning Molten Circular Buzzsaw!
// - 6 Spiked Articulated Spider-Crab Legs + Calibrated Non-Crushed PBR
// ===========================================================================
export function createRageKeporg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_keporg'
  const tex = getProceduralTextures()

  // Calibrated vivid volcanic PBR palette (non-crushed without HDRI)
  const matShell = finish('keporg_shell', 0xffffff, 0.48, 0.10, 'cracked', true)
  matShell.emissive = new THREE.Color(0x28060a)
  matShell.emissiveIntensity = 0.28
  const matSocket = finish('keporg_socket', 0x050508, 0.96, 0.02, 'plain', false)
  const matArmor = finish('keporg_armor', 0x2e3442, 0.40, 0.56, 'armor', true)
  const matSteel = finish('keporg_steel', 0x7b889e, 0.32, 0.64, 'armor', true)
  const matBrass = finish('keporg_brass', 0xf6b83e, 0.34, 0.46, 'plain', true)
  matBrass.emissive = new THREE.Color(0x3d2400)
  matBrass.emissiveIntensity = 0.30

  const matGlowMagma = emissiveMat('keporg_glow_magma', 0xff3814, 2.9)
  const matGlowAmber = emissiveMat('keporg_glow_amber', 0xffc42e, 2.8)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xfff2d6 })
  const glows = [matGlowMagma, matGlowAmber]

  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const chassis = new THREE.Group()
  chassis.position.set(0, 0.82, 0)
  root.add(chassis)

  // --- Spiked Faceted Volcanic-Iron Juggernaut Carapace ---
  const bodySrc = new THREE.Group()
  const carapaceRaw = createLoftedHull([
    { z: 0.72, y: -0.02, rx: 0.16, ry: 0.10 },
    { z: 0.56, y: 0.04, rx: 0.64, ry: 0.30, bottomFlat: 0.65 },
    { z: 0.18, y: 0.10, rx: 0.98, ry: 0.44, bottomFlat: 0.72, ridgeH: 0.08 },
    { z: -0.26, y: 0.08, rx: 0.90, ry: 0.40, bottomFlat: 0.70, ridgeH: 0.06 },
    { z: -0.62, y: 0.02, rx: 0.56, ry: 0.26, bottomFlat: 0.60 },
    { z: -0.76, y: -0.02, rx: 0.18, ry: 0.10 },
  ], 14)
  const carapaceGeo = carapaceRaw.toNonIndexed()
  carapaceRaw.dispose()
  carapaceGeo.computeVertexNormals()
  addPart(bodySrc, carapaceGeo, matShell)

  // Stepped Hexagonal Obsidian Bastion Dorsal Plates + Glowing Magma Fissures
  addExtrude(
    bodySrc,
    matArmor,
    [[-0.62, -0.34], [0.62, -0.34], [0.76, 0.04], [0.56, 0.40], [-0.56, 0.40], [-0.76, 0.04]],
    0.16,
    [0, 0.42, 0.02],
    [Math.PI / 2 + 0.06, 0, 0],
    0.02,
  )
  // Glowing magma fissure grid peeking between lower & upper dorsal carapace plates
  addPlate(bodySrc, matGlowMagma, [0.96, 0.045, 0.07], [0, 0.48, 0.28], [0, 0, 0], 0.01)
  addPlate(bodySrc, matGlowMagma, [0.92, 0.045, 0.07], [0, 0.48, -0.24], [0, 0, 0], 0.01)
  addPlate(bodySrc, matGlowAmber, [0.06, 0.045, 0.56], [0, 0.49, 0.02], [0, 0, 0], 0.01)
  // Top spiked crimson fortress crown plate
  addExtrude(
    bodySrc,
    matShell,
    [[-0.44, -0.24], [0.44, -0.24], [0.54, 0.04], [0.38, 0.28], [-0.38, 0.28], [-0.54, 0.04]],
    0.12,
    [0, 0.55, -0.02],
    [Math.PI / 2 + 0.04, 0, 0],
    0.018,
  )

  // Dual Faceted Octagonal Magma Exhaust Chimneys + Heavy Shoulder Spikes
  for (const s of [-1, 1]) {
    addPart(bodySrc, new THREE.CylinderGeometry(0.115, 0.155, 0.48, 8), matArmor, [s * 0.42, 0.66, -0.28], [-0.24, 0, s * -0.18])
    addPart(bodySrc, new THREE.CylinderGeometry(0.135, 0.135, 0.055, 8), matBrass, [s * 0.46, 0.86, -0.34], [-0.24, 0, s * -0.18])
    addSphere(bodySrc, matGlowMagma, [s * 0.46, 0.85, -0.34], [0.09, 0.045, 0.09], true)
    // Heavy 4-sided faceted shoulder bumper spikes
    const spk1 = new THREE.ConeGeometry(0.105, 0.38, 4)
    const spk2 = new THREE.ConeGeometry(0.088, 0.30, 4)
    addPart(bodySrc, spk1, matSteel, [s * 0.96, 0.24, 0.22], [0, 0, s * -1.15])
    addPart(bodySrc, spk2, matSteel, [s * 0.90, 0.24, -0.18], [0, 0, s * -1.22])
  }

  // Rear Furnace Reactor Grille
  addPlate(bodySrc, matArmor, [0.58, 0.26, 0.16], [0, 0.18, -0.64], [-0.2, 0, 0], 0.025)
  addVentLouvers(bodySrc, matSteel, matGlowMagma, [0, 0.18, -0.71], [0, Math.PI / 2, 0], 4, 0.20, 0.11)

  // --- FURIOUS V-CHEVRON MAGMA VISOR + SPIKED BROW SHIELD (NO cute stalked eyes!) ---
  // Heavy angular spiked overhanging brow hood
  addExtrude(
    bodySrc,
    matArmor,
    [
      [0, -0.04], [0.42, 0.08], [0.46, 0.20], [0.18, 0.16], [0, 0.24], [-0.18, 0.16], [-0.46, 0.20], [-0.42, 0.08],
    ],
    0.26,
    [0, 0.34, 0.62],
    [-0.22, 0, 0],
    0.016,
  )
  // Twin brow horn spikes
  for (const s of [-1, 1]) {
    addPart(bodySrc, new THREE.ConeGeometry(0.055, 0.22, 4), matSteel, [s * 0.34, 0.50, 0.68], [0.35, 0, s * -0.45])
  }
  // Deep pitch-black recessed visor housing
  addExtrude(
    bodySrc,
    matSocket,
    [[0, -0.07], [0.36, 0.04], [0.34, 0.13], [0, 0.03], [-0.34, 0.13], [-0.36, 0.04]],
    0.12,
    [0, 0.21, 0.64],
    [0.08, 0, 0],
    0.008,
  )
  // Blazing V-Chevron Magma Visor + White-Hot Inner Slit
  addExtrude(
    bodySrc,
    matGlowMagma,
    [[0, -0.05], [0.32, 0.045], [0.30, 0.105], [0, 0.012], [-0.30, 0.105], [-0.32, 0.045]],
    0.04,
    [0, 0.21, 0.695],
    [0.08, 0, 0],
    0.005,
  )
  addExtrude(
    bodySrc,
    matHotCore,
    [[0, -0.03], [0.27, 0.048], [0.26, 0.080], [0, 0.002], [-0.26, 0.080], [-0.27, 0.048]],
    0.016,
    [0, 0.21, 0.715],
    [0.08, 0, 0],
    0.002,
  )

  // Heavy Ventral Mandible Grille + Glowing Furnace Slit
  addPlate(bodySrc, matArmor, [0.46, 0.18, 0.18], [0, -0.02, 0.66], [0.1, 0, 0], 0.025)
  addPlate(bodySrc, matGlowAmber, [0.34, 0.04, 0.05], [0, -0.02, 0.75], [0, 0, 0], 0.008)

  const body = batchJoint(bodySrc, 0.30)
  chassis.add(body)

  // Additive Neon Bloom Halos on Visor & Furnace Chimneys
  const bloomSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: Pair }> = []
  const bVisor = makeBloomSprite(0xff4214, 0.78, 0.88, 0.34)
  bVisor.sprite.position.set(0, 0.24, 0.76)
  body.add(bVisor.sprite)
  bloomSprites.push({ ...bVisor, baseOpacity: 0.78, baseScale: [0.88, 0.34] })

  for (const s of [-1, 1]) {
    const bCh = makeBloomSprite(0xff7a18, 0.50, 0.38, 0.38)
    bCh.sprite.position.set(s * 0.46, 0.88, -0.34)
    body.add(bCh.sprite)
    bloomSprites.push({ ...bCh, baseOpacity: 0.50, baseScale: [0.38, 0.38] })
  }

  // --- ASYMMETRIC WEAPON ARMS: Left Hydraulic Crusher Claw + Right Spinning Molten Buzzsaw! ---
  interface ClawRig {
    arm: THREE.Group
    hand: THREE.Group
    jaw: THREE.Group
  }
  const claws: ClawRig[] = []
  let buzzsawWheel: THREE.Group | null = null

  for (const s of [-1, 1]) {
    const isBuzzsaw = s > 0 // Right arm = Spinning Molten-Edge Circular Buzzsaw!
    const armSrc = new THREE.Group()
    armSrc.position.set(s * 0.88, 0.06, 0.42)
    addJointCollar(armSrc, matSteel, matGlowMagma, [0, 0, 0], [0, 0, Math.PI / 2], 0.18, 0.12)
    addPart(armSrc, new THREE.CylinderGeometry(0.13, 0.16, 0.52, 8), matArmor, [s * 0.18, -0.02, 0.20], [0.95, 0, s * -0.58])
    addPart(armSrc, new THREE.CylinderGeometry(0.042, 0.042, 0.48, 8), matSteel, [s * 0.24, 0.12, 0.18], [0.95, 0, s * -0.58])
    const arm = batchJoint(armSrc, 0.30)
    chassis.add(arm)

    const handSrc = new THREE.Group()
    handSrc.position.set(s * 0.36, -0.04, 0.44)
    addJointCollar(handSrc, matSteel, matGlowAmber, [0, 0, 0], [Math.PI / 2, 0, 0], 0.17, 0.10)

    if (!isBuzzsaw) {
      // LEFT ARM: Massive Volcanic Hydraulic Crusher Claw
      addPlate(handSrc, matShell, [0.48, 0.42, 0.64], [s * 0.06, 0.04, 0.34], [0, s * -0.18, 0], 0.05)
      addPlate(handSrc, matArmor, [0.52, 0.18, 0.50], [s * 0.06, 0.20, 0.30], [0, s * -0.18, 0], 0.03)
      addPlate(handSrc, matGlowMagma, [0.16, 0.20, 0.34], [s * 0.28, 0.04, 0.36], [0, s * -0.18, 0], 0.02)
      addExtrude(handSrc, matShell, [
        [0, 0], [0.20, 0.16], [0.72, 0.05], [0.80, -0.08], [0.48, -0.10], [0.12, -0.04],
      ], 0.14, [s * 0.02, 0.14, 0.62], [0, Math.PI / 2 - s * 0.18, 0], 0.018)
      const hand = batchJoint(handSrc, 0.28)
      arm.add(hand)

      const jawSrc = new THREE.Group()
      jawSrc.position.set(s * 0.02, -0.08, 0.60)
      addExtrude(jawSrc, matSteel, [
        [0, 0], [0.60, -0.06], [0.68, 0.06], [0.38, 0.08], [0, 0.05],
      ], 0.11, [0, 0, 0], [0, Math.PI / 2 - s * 0.18, 0], 0.014)
      addPlate(jawSrc, matGlowMagma, [0.06, 0.03, 0.42], [0, 0.04, 0.32], [0, s * -0.18, 0], 0.008)
      const jaw = batchJoint(jawSrc, 0.26)
      hand.add(jaw)
      claws.push({ arm, hand, jaw })
    } else {
      // RIGHT ARM: Armored Saw-Housing Gauntlet + Spinning Molten Circular Buzzsaw!
      addPlate(handSrc, matArmor, [0.36, 0.34, 0.56], [s * 0.04, 0.04, 0.28], [0, s * -0.12, 0], 0.04)
      addPlate(handSrc, matShell, [0.40, 0.16, 0.46], [s * 0.04, 0.18, 0.26], [0, s * -0.12, 0], 0.03)
      // Twin protective saw-guard shrouds flanking the disc
      addExtrude(handSrc, matSteel, [
        [-0.08, -0.10], [0.36, -0.08], [0.44, 0.16], [0.12, 0.22], [-0.08, 0.12],
      ], 0.18, [s * 0.02, 0.12, 0.52], [0, Math.PI / 2 - s * 0.12, 0], 0.012)
      const hand = batchJoint(handSrc, 0.28)
      arm.add(hand)

      // Animated Spinning 12-Tooth Molten-Edge Circular Buzzsaw Wheel!
      const sawSrc = new THREE.Group()
      sawSrc.position.set(s * 0.02, 0.02, 0.84)
      // Central forged-steel disc & brass hub
      addPart(sawSrc, new THREE.CylinderGeometry(0.42, 0.42, 0.045, 12), matSteel, [0, 0, 0], [0, 0, Math.PI / 2])
      addPart(sawSrc, new THREE.CylinderGeometry(0.16, 0.16, 0.095, 8), matBrass, [0, 0, 0], [0, 0, Math.PI / 2])
      addPart(sawSrc, new THREE.CylinderGeometry(0.08, 0.08, 0.115, 8), matGlowMagma, [0, 0, 0], [0, 0, Math.PI / 2])
      // 12 Jagged Glowing Molten Saw Teeth around perimeter
      const teethCount = 12
      for (let ti = 0; ti < teethCount; ti++) {
        const a = (ti / teethCount) * Math.PI * 2
        const ty = Math.cos(a) * 0.40
        const tz = Math.sin(a) * 0.40
        addExtrude(
          sawSrc,
          ti % 2 === 0 ? matGlowMagma : matGlowAmber,
          [[0, -0.05], [0.16, 0.04], [0.02, 0.11]],
          0.032,
          [0, ty, tz],
          [-a, Math.PI / 2, 0],
          0.004,
        )
      }
      buzzsawWheel = batchJoint(sawSrc, 0.22)
      const bSaw = makeBloomSprite(0xff5218, 0.56, 1.05, 1.05)
      bSaw.sprite.position.set(0, 0, 0)
      buzzsawWheel.add(bSaw.sprite)
      bloomSprites.push({ ...bSaw, baseOpacity: 0.56, baseScale: [1.05, 1.05] })
      hand.add(buzzsawWheel)

      // Dummy jaw group to keep ClawRig API clean
      const jaw = new THREE.Group()
      hand.add(jaw)
      claws.push({ arm, hand, jaw })
    }
  }

  // --- 6 Articulated 2-Stage Spiked Spider-Crab Legs ---
  const legs: Array<{ side: number; idx: number; femur: THREE.Group; tibia: THREE.Group }> = []
  const legZ = [0.22, -0.10, -0.42]
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const fSrc = new THREE.Group()
      fSrc.position.set(s * 0.80, -0.10, legZ[i])
      addJointCollar(fSrc, matSteel, matGlowMagma, [0, 0, 0], [0, 0, Math.PI / 2], 0.10, 0.08)
      addTaperedTube(fSrc, matArmor, [[0, 0, 0], [s * 0.32, 0.16, 0], [s * 0.56, 0.08, 0]], 0.095, 0.072, 8, 6)
      addPlate(fSrc, matShell, [0.34, 0.10, 0.12], [s * 0.32, 0.20, 0], [0, 0, s * -0.2], 0.018)
      const femur = batchJoint(fSrc, 0.30)
      chassis.add(femur)

      const tSrc = new THREE.Group()
      tSrc.position.set(s * 0.56, 0.08, 0)
      addSphere(tSrc, matSteel, [0, 0, 0], [0.095, 0.095, 0.095], true)
      addTaperedTube(tSrc, matArmor, [[0, 0, 0], [s * 0.18, -0.40, 0], [s * 0.10, -0.78, 0]], 0.075, 0.032, 8, 6)
      addPart(tSrc, new THREE.ConeGeometry(0.06, 0.16, 4), matSteel, [s * 0.10, -0.82, 0], [Math.PI, 0, 0])
      const tibia = batchJoint(tSrc, 0.28)
      femur.add(tibia)

      legs.push({ side: s, idx: i, femur, tibia })
    }
  }

  // Floor fissure & eruption pillars are rendered cleanly by vfx.ts (no floor spike clutter here)
  const particles = createParticleCloud(140, 0.17)
  root.add(particles.points)
  const colMagma = new THREE.Color(0xff3814)
  const colAmber = new THREE.Color(0xffb824)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)

    const isFissure = mode === 'magma_fissure' || mode === 'claw_quake'
    const isHot = isFissure || mode === 'telegraph' || mode === 'attack' || mode === 'slam'
    const pulse = (isHot ? 1.18 : 0.96) + Math.sin(t * (isHot ? 12 : 4.2)) * (isHot ? 0.18 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }

    // Spin the molten circular buzzsaw continuously (hyper-spin during magma_fissure!)
    if (buzzsawWheel) {
      buzzsawWheel.rotation.x = t * (isFissure ? 34 : isHot ? 18 : mode === 'still' ? 4.5 : 10)
    }

    chassis.position.set(0, 0.82, 0)
    chassis.rotation.set(0, 0, 0)

    if (isFissure) {
      // Revised Map 10 Movement Skill: Alternating 1-2-BOOM Smash (Left Crusher -> Right Buzzsaw -> Dual Fissure Slam)
      const cyc = (t * 0.64) % 1
      let impact = 0
      let activeSide = 0 // -1 left, +1 right, 0 dual BOOM

      if (cyc < 0.30) {
        // Beat 1: Hoist & slam LEFT hydraulic crusher claw
        const p = cyc / 0.30
        const isHit = p > 0.52
        const hoist = isHit ? 0 : p / 0.52
        impact = isHit ? Math.exp(-(p - 0.52) * 14) : 0
        activeSide = -1
        chassis.position.set(-0.08 * impact, 0.82 + hoist * 0.16 - impact * 0.12, 0.08 * impact)
        chassis.rotation.set(-0.22 * hoist + 0.24 * impact, 0.16 * hoist, 0.22 * (isHit ? impact : hoist))
        claws[0].arm.rotation.set(-1.15 * hoist + 0.62 * impact, -0.18, -0.28 * hoist)
        claws[0].hand.rotation.set(-0.30 * hoist + 0.36 * impact, 0, 0)
        claws[0].jaw.rotation.x = 0.52 * hoist + 0.12
        claws[1].arm.rotation.set(-0.18, 0.12, 0.08)
        claws[1].hand.rotation.set(0, 0, 0)
        claws[1].jaw.rotation.x = 0.10
      } else if (cyc < 0.60) {
        // Beat 2: Hoist & slam RIGHT spinning molten buzzsaw
        const p = (cyc - 0.30) / 0.30
        const isHit = p > 0.52
        const hoist = isHit ? 0 : p / 0.52
        impact = isHit ? Math.exp(-(p - 0.52) * 14) : 0
        activeSide = 1
        chassis.position.set(0.08 * impact, 0.82 + hoist * 0.16 - impact * 0.12, 0.08 * impact)
        chassis.rotation.set(-0.22 * hoist + 0.24 * impact, -0.16 * hoist, -0.22 * (isHit ? impact : hoist))
        claws[1].arm.rotation.set(-1.18 * hoist + 0.66 * impact, 0.18, 0.28 * hoist)
        claws[1].hand.rotation.set(-0.32 * hoist + 0.38 * impact, 0, 0)
        claws[1].jaw.rotation.x = 0.20
        claws[0].arm.rotation.set(-0.18, -0.12, -0.08)
        claws[0].hand.rotation.set(0, 0, 0)
        claws[0].jaw.rotation.x = 0.14
      } else {
        // Beat 3 (BOOM!): High rear-up -> synchronized dual-arm forward fissure slam!
        const p = (cyc - 0.60) / 0.40
        const isHit = p > 0.45
        const hoist = isHit ? 0 : p / 0.45
        impact = isHit ? Math.exp(-(p - 0.45) * 9.5) : 0
        activeSide = 0
        chassis.position.set(0, 0.82 + hoist * 0.32 - impact * 0.18, 0.16 * impact)
        chassis.rotation.set(-0.50 * hoist + 0.34 * impact, 0, 0)
        for (let i = 0; i < 2; i++) {
          const s = i === 0 ? -1 : 1
          claws[i].arm.rotation.set(-1.28 * hoist + 0.72 * impact, s * 0.22 * hoist, s * 0.34 * hoist)
          claws[i].hand.rotation.set(-0.38 * hoist + 0.42 * impact, 0, 0)
          claws[i].jaw.rotation.x = 0.60 * hoist + 0.14
        }
      }

      for (const leg of legs) {
        leg.femur.rotation.set(0, 0, leg.side * (impact > 0.2 ? 0.16 : -0.14))
        leg.tibia.rotation.set(0, 0, leg.side * (impact > 0.2 ? -0.20 : 0.10))
      }

      // Twin dorsal chimney magma plumes + localized claw impact & forward fissure sparks
      particles.material.size = activeSide === 0 && impact > 0.15 ? 0.26 : 0.19
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        if (i < 54) {
          const side = i % 2 === 0 ? -1 : 1
          const p = (t * 2.1 + s0) % 1
          const x = side * 0.46 + (s1 - 0.5) * 0.24 * p
          const y = 1.62 + p * 1.45
          const z = -0.34 - p * 0.45 + (s2 - 0.5) * 0.24 * p
          const fade = 1 - p
          particles.setParticle(i, x, y, z, colMagma.r * fade, colAmber.g * fade * 0.85, 0.12 * fade)
        } else {
          const p = (t * 2.4 + s0) % 1
          const fade = Math.sin(p * Math.PI)
          const c = i % 2 === 0 ? colMagma : colAmber
          if (activeSide === 0) {
            // Forward fissure jet sparks
            const z = 0.85 + p * 2.85
            const x = (s1 - 0.5) * (0.45 + p * 0.75)
            const y = 0.12 + Math.sin(p * Math.PI) * (0.85 + s2 * 0.85)
            particles.setParticle(i, x, y, z, c.r * fade, c.g * fade, c.b * fade)
          } else {
            const ang = s1 * Math.PI * 2
            const r = 0.28 + p * 1.25
            const x = activeSide * 0.95 + Math.cos(ang) * r
            const z = 0.82 + Math.sin(ang) * r
            const y = 0.10 + Math.sin(p * Math.PI) * (0.65 + s2 * 0.55)
            particles.setParticle(i, x, y, z, c.r * fade, c.g * fade, c.b * fade)
          }
        }
      }
      particles.commit()
      return
    }

    const moving = mode === 'swim' || mode === 'dash' || mode === 'attack'
    const gaitSpd = mode === 'dash' ? 14 : mode === 'still' ? 2.0 : 8.5
    chassis.position.y = mode === 'staggered' ? 0.64 : 0.82 + Math.sin(t * gaitSpd) * (moving ? 0.06 : 0.025)
    chassis.rotation.x = mode === 'telegraph' ? -0.32 : mode === 'staggered' ? 0.22 : 0.04

    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1
      const swing = Math.sin(t * gaitSpd * 0.7 + i * Math.PI)
      claws[i].arm.rotation.set(
        mode === 'telegraph' ? -0.78 : mode === 'attack' ? 0.45 * swing : -0.18 + swing * 0.14,
        s * 0.12,
        s * (mode === 'telegraph' ? 0.25 : 0.08),
      )
      claws[i].hand.rotation.set(swing * 0.16, 0, 0)
      claws[i].jaw.rotation.x = mode === 'telegraph' ? 0.52 : 0.14 + Math.max(0, Math.sin(t * 5 + i * 2)) * 0.28
    }

    for (const leg of legs) {
      const tripodPhase = ((leg.idx + (leg.side > 0 ? 1 : 0)) % 2) * Math.PI
      const step = moving ? Math.sin(t * gaitSpd + tripodPhase) : 0
      leg.femur.rotation.y = step * 0.22
      leg.femur.rotation.z = leg.side * Math.max(0, step) * 0.18
      leg.tibia.rotation.z = -leg.side * Math.max(0, step) * 0.24
    }

    particles.material.size = mode === 'still' ? 0.09 : 0.14
    updateAmbientParticles(particles, t, 0.95, 1.35, colMagma, colAmber, rageIntensity * (mode === 'still' ? 0.45 : 0.85), mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matShell.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowMagma.color.set(options.accent)
      matGlowMagma.emissive.set(options.accent)
      colMagma.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.wireframe = options.wire!
      })
    }
  }

  pose('swim', 0)
  return { id: 'rage_keporg', mapLevel: 10, name: RAGE_BOSS_SPECS.rage_keporg.name, root, pose, style }
}

// ===========================================================================
// 4. MAP 11 — NOVA STORG (Bintang Laut Cyborg · Supernova Prism Barrage)
// GOLD STANDARD HYBRID SCULPT:
// - Faceted 10-Sided Cosmic Obsidian Hub + Blazing Cyclops Diamond-Prism Eye (3-tier Bloom)
// - 5 Razor-Sharp Faceted Gunmetal & Imperial-Violet Railgun Star Arms + Blooming Petals
// - 3 Gyroscopic Astrolabe Rings with Orbiting Obsidian Crystal Shards
// ===========================================================================
export function createRageStorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_storg'
  const tex = getProceduralTextures()

  // Calibrated vivid cosmic violet & titanium PBR palette
  const matBody = finish('storg_body', 0x863cd0, 0.42, 0.16, 'armor', true)
  matBody.emissive = new THREE.Color(0x260942)
  matBody.emissiveIntensity = 0.30
  const matSocket = finish('storg_socket', 0x05040a, 0.96, 0.02, 'plain', false)
  const matArmor = finish('storg_armor', 0x282640, 0.38, 0.56, 'armor', true)
  const matSilver = finish('storg_silver', 0xd6e0f5, 0.28, 0.62, 'armor', true)
  matSilver.emissive = new THREE.Color(0x182034)
  matSilver.emissiveIntensity = 0.22

  const matGlowViolet = emissiveMat('storg_glow_violet', 0xd25eff, 2.9)
  const matGlowCyan = emissiveMat('storg_glow_cyan', 0x3ef6ff, 2.9)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xf2fcff })
  const glows = [matGlowViolet, matGlowCyan]

  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const starRig = new THREE.Group()
  starRig.position.set(0, 1.28, 0)
  root.add(starRig)

  // --- Central Faceted Cosmic Core Hub + Blazing Cyclops Diamond-Prism Eye ---
  const coreSrc = new THREE.Group()
  addLathe(coreSrc, matArmor, [
    [0.01, -0.28], [0.36, -0.24], [0.58, -0.06], [0.58, 0.08], [0.38, 0.26], [0.01, 0.30],
  ], [0, 0, 0], [Math.PI / 2, 0, 0], 10)
  // Recessed dark cyclops chamber + sharp faceted titanium octagonal bezel (front & back)
  for (const zDir of [-1, 1]) {
    addPart(coreSrc, new THREE.CylinderGeometry(0.34, 0.38, 0.08, 8), matSilver, [0, 0, zDir * 0.23], [Math.PI / 2, Math.PI / 8, 0])
    addPart(coreSrc, new THREE.CylinderGeometry(0.28, 0.28, 0.09, 8), matSocket, [0, 0, zDir * 0.24], [Math.PI / 2, Math.PI / 8, 0])
    addPart(coreSrc, OCT_LOW, zDir > 0 ? matGlowCyan : matGlowViolet, [0, 0, zDir * 0.28], [0, 0, Math.PI / 4], [0.22, 0.26, 0.14])
    addPart(coreSrc, OCT_LOW, matHotCore, [0, 0, zDir * 0.33], [0, 0, Math.PI / 4], [0.11, 0.14, 0.06])
  }
  const core = batchJoint(coreSrc, 0.28)
  starRig.add(core)

  // Blazing Cyclops Diamond-Prism Additive Bloom Halos
  const bloomSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: Pair }> = []
  const bEyeF = makeBloomSprite(0x3ef6ff, 0.80, 0.88, 0.88)
  bEyeF.sprite.position.set(0, 0, 0.38)
  core.add(bEyeF.sprite)
  bloomSprites.push({ ...bEyeF, baseOpacity: 0.80, baseScale: [0.88, 0.88] })

  const bEyeV = makeBloomSprite(0xd25eff, 0.52, 1.25, 1.25)
  bEyeV.sprite.position.set(0, 0, 0.36)
  core.add(bEyeV.sprite)
  bloomSprites.push({ ...bEyeV, baseOpacity: 0.52, baseScale: [1.25, 1.25] })

  // --- 3 Concentric Orthogonal Gyroscopic Astrolabe Rings + Orbiting Obsidian Shards ---
  const astroRings: THREE.Group[] = []
  const ringConfigs: Array<{ r: number; tube: number; mat: THREE.Material; nodes: number }> = [
    { r: 0.52, tube: 0.022, mat: matGlowCyan, nodes: 4 },
    { r: 0.72, tube: 0.026, mat: matSilver, nodes: 5 },
    { r: 0.92, tube: 0.020, mat: matGlowViolet, nodes: 6 },
  ]
  for (const rc of ringConfigs) {
    const rSrc = new THREE.Group()
    addPart(rSrc, new THREE.TorusGeometry(rc.r, rc.tube, 6, 20), rc.mat)
    for (let n = 0; n < rc.nodes; n++) {
      const a = (n / rc.nodes) * Math.PI * 2
      addPart(rSrc, OCT_LOW, n % 2 === 0 ? matArmor : matGlowCyan, [Math.cos(a) * rc.r, Math.sin(a) * rc.r, 0], [0, 0, a], [0.055, 0.11, 0.055])
    }
    const ring = batchJoint(rSrc, 0.22)
    starRig.add(ring)
    astroRings.push(ring)
  }

  // --- 5 Razor-Sharp Faceted Railgun Star Arms + Blooming Mechanical Petal-Shields ---
  interface ArmRig {
    pivot: THREE.Group
    petalL: THREE.Group
    petalR: THREE.Group
    barrel: THREE.Group
    beam: THREE.Mesh
  }
  const arms: ArmRig[] = []
  const matBeamViolet = fxMeshMat(0xd058ff, 0.78)
  const matBeamCyan = fxMeshMat(0x2ef2ff, 0.72)

  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + Math.PI / 2
    const pivot = new THREE.Group()
    pivot.rotation.z = ang
    starRig.add(pivot)

    // Razor-Sharp Faceted 5-Sided Star Arm Blade (NO smooth round cone!)
    const baseSrc = new THREE.Group()
    addJointCollar(baseSrc, matSilver, matGlowViolet, [0.48, 0, 0], [0, 0, Math.PI / 2], 0.16, 0.09)
    addTaperedTube(baseSrc, matBody, [[0.46, 0, 0], [0.96, 0, 0], [1.46, 0, 0]], 0.21, 0.082, 8, 5)
    // Dorsal glowing violet prism channel running along arm spine
    addExtrude(baseSrc, matGlowViolet, [[0.52, -0.026], [1.32, -0.016], [1.36, 0.016], [0.52, 0.026]], 0.04, [0, 0, 0.14], [0, 0, 0], 0.004)
    for (let k = 0; k < 3; k++) {
      addPart(baseSrc, OCT_LOW, matGlowCyan, [0.68 + k * 0.24, 0, -0.14 + k * 0.02], [0, 0, 0], [0.052, 0.052, 0.036])
    }
    pivot.add(batchJoint(baseSrc, 0.28))

    // Twin Hinged Razor Petal-Shields that physically BLOOM OPEN during skills
    const pLSrc = new THREE.Group()
    pLSrc.position.set(0.58, 0.12, 0.05)
    addExtrude(pLSrc, matArmor, [[0, 0], [0.70, 0.04], [0.82, 0.16], [0.22, 0.20], [0, 0.10]], 0.05, [0, 0, 0], [0, 0, 0], 0.012)
    addPlate(pLSrc, matSilver, [0.60, 0.03, 0.06], [0.38, 0.15, 0.02], [0, 0, -0.06], 0.008)
    const petalL = batchJoint(pLSrc, 0.26)
    pivot.add(petalL)

    const pRSrc = new THREE.Group()
    pRSrc.position.set(0.58, -0.12, 0.05)
    addExtrude(pRSrc, matArmor, [[0, 0], [0.70, -0.04], [0.82, -0.16], [0.22, -0.20], [0, -0.10]], 0.05, [0, 0, 0], [0, 0, 0], 0.012)
    addPlate(pRSrc, matSilver, [0.60, 0.03, 0.06], [0.38, -0.15, 0.02], [0, 0, 0.06], 0.008)
    const petalR = batchJoint(pRSrc, 0.26)
    pivot.add(petalR)

    // Recoiling Faceted Titanium Railgun Barrel + Glowing Muzzle Core
    const bSrc = new THREE.Group()
    bSrc.position.set(1.12, 0, 0)
    addPart(bSrc, new THREE.CylinderGeometry(0.064, 0.088, 0.48, 6), matSilver, [0.16, 0, 0], [0, 0, Math.PI / 2])
    addPart(bSrc, new THREE.CylinderGeometry(0.078, 0.078, 0.045, 6), matGlowViolet, [0.36, 0, 0], [0, 0, Math.PI / 2])
    addPart(bSrc, OCT_LOW, matHotCore, [0.40, 0, 0], [0, 0, 0], [0.052, 0.052, 0.052])
    const barrel = batchJoint(bSrc, 0.24)
    const bMuz = makeBloomSprite(i % 2 === 0 ? 0x3ef6ff : 0xd25eff, 0.44, 0.34, 0.34)
    bMuz.sprite.position.set(0.42, 0, 0)
    barrel.add(bMuz.sprite)
    bloomSprites.push({ ...bMuz, baseOpacity: 0.44, baseScale: [0.34, 0.34] })
    pivot.add(barrel)

    const beamGeo = new THREE.CylinderGeometry(0.025, 0.09, 2.2, 8)
    beamGeo.rotateZ(-Math.PI / 2)
    beamGeo.translate(1.1, 0, 0)
    const beam = new THREE.Mesh(beamGeo, i % 2 === 0 ? matBeamViolet : matBeamCyan)
    beam.position.set(1.48, 0, 0)
    beam.visible = false
    pivot.add(beam)

    arms.push({ pivot, petalL, petalR, barrel, beam })
  }

  const particles = createParticleCloud(140, 0.16)
  root.add(particles.points)
  const colViolet = new THREE.Color(0xd25eff)
  const colCyan = new THREE.Color(0x3ef6ff)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)

    const isPrismSweep = mode === 'prism_laser_sweep' || mode === 'starburst_nova'
    const isHot = isPrismSweep || mode === 'telegraph' || mode === 'barrage'
    const pulse = (isHot ? 1.18 : 0.96) + Math.sin(t * (isHot ? 12 : 4.2)) * (isHot ? 0.18 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }

    starRig.position.set(0, 1.28, 0)
    starRig.rotation.set(0, 0, 0)

    for (const a of arms) {
      a.beam.visible = false
      a.barrel.position.x = 1.12
    }

    if (isPrismSweep) {
      // Revised Map 11 Movement Skill: Retreat Hover -> Continuous Rotating Dual-Beam 360° Sweep
      const cyc = (t * 0.55) % 1
      const isCharge = cyc < 0.22
      const sweepP = isCharge ? 0 : (cyc - 0.22) / 0.78
      const beamFlicker = 0.88 + Math.sin(t * 28) * 0.14

      starRig.position.set(0, 1.58 + Math.sin(t * 5) * 0.07, -0.32 * Math.sin(Math.min(1, cyc * 3) * Math.PI * 0.5))
      // Tilt slightly horizontally and sweep 360 deg around Y while spinning gently
      starRig.rotation.set(
        isCharge ? 0.18 : 0.34,
        isCharge ? Math.sin(t * 6) * 0.12 : sweepP * Math.PI * 2,
        isCharge ? t * 2.2 : 0.25,
      )

      astroRings[0].rotation.set(t * 8.5, t * 4.8, 0)
      astroRings[1].rotation.set(-t * 4.2, t * 9.4, t * 2.8)
      astroRings[2].rotation.set(t * 5.8, -t * 6.5, -t * 4.8)

      const bloom = isCharge ? (cyc / 0.22) * 0.58 : 0.64 + Math.sin(t * 16) * 0.06
      for (let i = 0; i < arms.length; i++) {
        arms[i].petalL.rotation.z = bloom
        arms[i].petalR.rotation.z = -bloom
        arms[i].barrel.position.x = isCharge ? 1.12 + (cyc / 0.22) * 0.16 : 1.24 + Math.sin(t * 24) * 0.03
        // Dual opposing continuous prism beams (arms 0 & 2) sweeping 360°!
        const isDualBeamArm = i === 0 || i === 2
        arms[i].beam.visible = !isCharge && isDualBeamArm
        if (arms[i].beam.visible) {
          arms[i].beam.scale.set(1.35 * beamFlicker, 1.05 * beamFlicker, 1.05 * beamFlicker)
        }
      }
      matBeamViolet.opacity = isCharge ? 0.2 : 0.86 * beamFlicker
      matBeamCyan.opacity = isCharge ? 0.2 : 0.82 * beamFlicker

      particles.material.size = isCharge ? 0.16 : 0.22
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        if (isCharge) {
          const p = (cyc * 3.8 + s0) % 1
          const r = 2.4 * (1 - p * 0.84)
          const ang = s1 * Math.PI * 2 + p * 3.5
          const y = 1.58 + (s2 - 0.5) * 1.2 * (1 - p * 0.6)
          particles.setParticle(i, Math.cos(ang) * r, y, Math.sin(ang) * r, colCyan.r, colCyan.g, colCyan.b)
        } else {
          // Sweeping prism beam scorch-sparks along the two rotating beam paths
          const beamIdx = i % 2
          const baseAng = sweepP * Math.PI * 2 + beamIdx * Math.PI
          const p = (t * 2.2 + s0) % 1
          const r = 0.85 + p * 2.8
          const ang = baseAng + (s1 - 0.5) * 0.22
          const y = 1.58 - p * 0.65 + (s2 - 0.5) * 0.32
          const fade = 1 - p * 0.72
          const c = beamIdx === 0 ? colViolet : colCyan
          particles.setParticle(i, Math.cos(ang) * r, Math.max(0.12, y), Math.sin(ang) * r, c.r * fade, c.g * fade, c.b * fade)
        }
      }
      particles.commit()
      return
    }

    const fast = mode === 'barrage' || mode === 'attack' || mode === 'dash'
    starRig.position.y = mode === 'staggered' ? 0.92 : 1.28 + Math.sin(t * 3.2) * 0.12
    starRig.rotation.set(
      mode === 'staggered' ? 0.65 : 0.22 + Math.sin(t * 2.4) * 0.12,
      Math.sin(t * 1.8) * 0.25,
      t * (fast ? 3.6 : mode === 'still' ? 0.5 : 1.4),
    )
    astroRings[0].rotation.set(t * 2.4, t * 1.6, 0)
    astroRings[1].rotation.set(-t * 1.4, t * 2.8, 0)
    astroRings[2].rotation.set(0, -t * 2.0, t * 1.8)

    const petalOpen = mode === 'telegraph' ? 0.42 : fast ? 0.28 + Math.sin(t * 12) * 0.08 : 0.08
    for (let i = 0; i < arms.length; i++) {
      arms[i].petalL.rotation.z = petalOpen
      arms[i].petalR.rotation.z = -petalOpen
    }

    particles.material.size = mode === 'still' ? 0.09 : 0.14
    updateAmbientParticles(particles, t, 1.32, 1.35, colViolet, colCyan, rageIntensity * (mode === 'still' ? 0.45 : 0.85), mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matBody.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowViolet.color.set(options.accent)
      matGlowViolet.emissive.set(options.accent)
      colViolet.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.wireframe = options.wire!
      })
    }
  }

  pose('swim', 0)
  return { id: 'rage_storg', mapLevel: 11, name: RAGE_BOSS_SPECS.rage_storg.name, root, pose, style }
}

// ===========================================================================
// 5. MAP 12 — AEGIS PENYORG (Penyu Cyborg · Emerald Reactor Wall-Ricochet)
// GOLD STANDARD HYBRID SCULPT:
// - Faceted Hexagonal Obsidian-Emerald War-Carapace + Glowing Reactor Fissures
// - 4 Angled Emerald Crystal Spikes Seated Flush Inside Hexagonal Armored Sockets
// - Sculpted Snapping-Turtle Predator Head (Forged-Steel Hooked Beak + Emerald V-Slit Bloom)
// - 4 Swept Blade-Edged Flippers + 12-Sided Beveled Armored Rim (Zero Rubber-Band Torus)
// - Revised Skill: reactor_ricochet (3x High-Speed Wall-Bounce, Zero Floor/Dome Clutter)
// ===========================================================================
export function createRagePenyorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_penyorg'
  const tex = getProceduralTextures()

  // Calibrated Non-Crushed PBR Palette (No HDRI Environment Map)
  const matBody = finish('penyorg_body', 0x1b6e56, 0.44, 0.14, 'bio', false)
  matBody.emissive = new THREE.Color(0x06241a)
  matBody.emissiveIntensity = 0.28
  const matShell = finish('penyorg_shell', 0x154d3e, 0.36, 0.48, 'armor', true)
  matShell.emissive = new THREE.Color(0x052018)
  matShell.emissiveIntensity = 0.24
  const matArmor = finish('penyorg_armor', 0x2c3644, 0.36, 0.56, 'armor', true)
  const matSteel = finish('penyorg_steel', 0x8696ad, 0.28, 0.60, 'armor', true)
  const matGold = finish('penyorg_gold', 0xdca846, 0.30, 0.46, 'armor', true)
  matGold.emissive = new THREE.Color(0x3a2406)
  matGold.emissiveIntensity = 0.22
  const matSocket = finish('penyorg_socket', 0x050908, 0.96, 0.02, 'plain', false)

  const matGlowEmerald = emissiveMat('penyorg_glow_emerald', 0x28ff9a, 2.9)
  const matGlowCyan = emissiveMat('penyorg_glow_cyan', 0x3ef6ff, 2.7)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xeafff6 })
  const glows = [matGlowEmerald, matGlowCyan]

  const bloomSprites: { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: [number, number] }[] = []
  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const shellRig = new THREE.Group()
  shellRig.position.set(0, 0.78, 0)
  root.add(shellRig)

  // --- 1. Faceted Hexagonal War-Carapace + 12-Sided Beveled Rim + Central Reactor Core ---
  const shellSrc = new THREE.Group()
  // Smooth organic plastron underbelly
  addPart(shellSrc, SPHERE_MED, matBody, [0, -0.09, 0], [0, 0, 0], [0.92, 0.20, 1.08])
  // Faceted hexagonal armored dome base
  addPart(shellSrc, new THREE.CylinderGeometry(0.68, 1.06, 0.44, 6), matShell, [0, 0.14, 0], [0, Math.PI / 6, 0])
  addPart(shellSrc, new THREE.CylinderGeometry(0.42, 0.68, 0.24, 6), matArmor, [0, 0.42, 0], [0, Math.PI / 6, 0])

  // 12-Sided Beveled Armored Rim Segments (Replaces old rubber-band Torus!)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2
    const rx = Math.cos(ang) * 1.04
    const rz = Math.sin(ang) * 1.16
    const rimPlate = new THREE.Group()
    rimPlate.position.set(rx, -0.02, rz)
    rimPlate.rotation.y = -ang + Math.PI / 2
    addPlate(rimPlate, matArmor, [0.46, 0.14, 0.24], [0, 0, 0], [0.18, 0, 0])
    addPlate(rimPlate, i % 2 === 0 ? matGold : matSteel, [0.34, 0.05, 0.12], [0, 0.06, 0.06], [0.22, 0, 0])
    if (i % 2 === 0) {
      addPlate(rimPlate, matGlowEmerald, [0.24, 0.032, 0.035], [0, 0.02, 0.13])
    }
    shellSrc.add(rimPlate)
  }

  // 6 Hexagonal Armored Scute Plates + Glowing Emerald Reactor Seam Fissures
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6
    const sx = Math.cos(ang) * 0.62
    const sz = Math.sin(ang) * 0.70
    const scute = new THREE.Group()
    scute.position.set(sx, 0.25, sz)
    scute.rotation.y = -ang + Math.PI / 2
    addPart(scute, new THREE.CylinderGeometry(0.24, 0.34, 0.14, 6), matShell, [0, 0, 0], [0.38, 0, 0])
    addPlate(scute, matGold, [0.22, 0.04, 0.08], [0, 0.05, -0.10], [0.38, 0, 0])
    // Glowing emerald reactor fissure vein radiating from central core
    addPlate(scute, matGlowEmerald, [0.045, 0.032, 0.44], [0, 0.07, 0.02], [0.38, 0, 0])
    shellSrc.add(scute)
  }

  // Central Recessed Emerald Reactor Core + Hot Core
  addPart(shellSrc, new THREE.CylinderGeometry(0.32, 0.38, 0.12, 6), matArmor, [0, 0.52, 0], [0, Math.PI / 6, 0])
  addPart(shellSrc, new THREE.CylinderGeometry(0.24, 0.24, 0.08, 6), matSocket, [0, 0.56, 0], [0, Math.PI / 6, 0])
  addPart(shellSrc, new THREE.CylinderGeometry(0.18, 0.22, 0.10, 6), matGlowEmerald, [0, 0.59, 0], [0, Math.PI / 6, 0])
  addPart(shellSrc, OCT_LOW, matHotCore, [0, 0.66, 0], [0, Math.PI / 4, 0], [0.11, 0.11, 0.11])

  // Twin Rear Hydro-Reactor Exhaust Thrusters
  for (const s of [-1, 1]) {
    addThrusterPod(shellSrc, matArmor, matSteel, matGlowCyan, [s * 0.42, 0.16, -0.98], [0, 0, 0], 1.15)
  }

  const shellMesh = batchJoint(shellSrc, 0.26)
  shellRig.add(shellMesh)

  // Central Reactor Bloom Halo
  const coreBloom = makeBloomSprite(0x28ff9a, 0.68, 0.85, 0.85)
  coreBloom.sprite.position.set(0, 0.72, 0)
  shellRig.add(coreBloom.sprite)
  bloomSprites.push({ ...coreBloom, baseOpacity: 0.68, baseScale: [0.85, 0.85] })

  // --- 2. Four Angled Emerald Crystal Spikes Seated Flush Inside Hexagonal Armored Sockets ---
  const crystalPivots: THREE.Group[] = []
  const crystalLayout: { pos: Point; rot: Point }[] = [
    { pos: [-0.64, 0.34, 0.48], rot: [0.32, 0.45, 0.44] },
    { pos: [0.64, 0.34, 0.48], rot: [0.32, -0.45, -0.44] },
    { pos: [-0.68, 0.34, -0.46], rot: [-0.34, -0.42, 0.46] },
    { pos: [0.68, 0.34, -0.46], rot: [-0.34, 0.42, -0.46] },
  ]
  for (const cfg of crystalLayout) {
    const piv = new THREE.Group()
    piv.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2])
    piv.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2])

    const cSrc = new THREE.Group()
    // Heavy hexagonal armored socket collar flush with carapace
    addPart(cSrc, new THREE.CylinderGeometry(0.16, 0.22, 0.18, 6), matArmor, [0, 0.02, 0])
    addPart(cSrc, new THREE.CylinderGeometry(0.18, 0.18, 0.05, 6), matGold, [0, 0.09, 0])
    // Faceted emerald crystal spike rising directly from inside socket
    addPart(cSrc, new THREE.ConeGeometry(0.125, 0.56, 6), matGlowEmerald, [0, 0.34, 0])
    addPart(cSrc, new THREE.ConeGeometry(0.068, 0.36, 6), matHotCore, [0, 0.36, 0])
    const cMesh = batchJoint(cSrc, 0.20)
    piv.add(cMesh)

    const cBloom = makeBloomSprite(0x28ff9a, 0.50, 0.48, 0.48)
    cBloom.sprite.position.set(0, 0.50, 0)
    piv.add(cBloom.sprite)
    bloomSprites.push({ ...cBloom, baseOpacity: 0.50, baseScale: [0.48, 0.48] })

    shellRig.add(piv)
    crystalPivots.push(piv)
  }

  // --- 3. Sculpted Snapping-Turtle Predator Head (Hooked Steel Beak + Glowing V-Slit Eyes) ---
  const headRig = new THREE.Group()
  headRig.position.set(0, 0.08, 1.02)
  shellRig.add(headRig)

  const headSrc = new THREE.Group()
  // Muscular armored neck collar seated inside front shell opening
  addPart(headSrc, new THREE.CylinderGeometry(0.24, 0.28, 0.34, 8), matBody, [0, -0.02, -0.06], [Math.PI / 2, 0, 0])
  addPart(headSrc, new THREE.CylinderGeometry(0.27, 0.29, 0.12, 8), matArmor, [0, 0.02, -0.14], [Math.PI / 2, 0, 0])
  // Faceted predator cranium & heavy furrowed V-brow hood (replaces flat box cap!)
  addPart(headSrc, new THREE.DodecahedronGeometry(0.28, 0), matArmor, [0, 0.08, 0.14], [0, Math.PI / 6, 0], [1.05, 0.88, 1.24])
  addExtrude(headSrc, matShell, [
    [-0.24, 0.02], [-0.14, 0.16], [0, 0.22], [0.14, 0.16], [0.24, 0.02], [0, 0.06],
  ], 0.30, [0, 0.10, 0.16], [-0.18, 0, 0], 0.018)
  // Swept temporal horns on head crest
  for (const s of [-1, 1]) {
    addPart(headSrc, new THREE.ConeGeometry(0.065, 0.28, 5), matGold, [s * 0.22, 0.20, 0.02], [-0.62, s * 0.28, -s * 0.36])
  }
  // Forged-steel jagged snapping-turtle hooked upper beak
  addExtrude(headSrc, matSteel, [
    [-0.18, 0.08], [0.18, 0.08], [0.12, -0.08], [0, -0.17], [-0.12, -0.08],
  ], 0.24, [0, -0.02, 0.34], [0.16, 0, 0], 0.015)

  // Deep recessed eye sockets + 3-tier glowing emerald V-slit almond eyes
  for (const s of [-1, 1]) {
    addPart(headSrc, SPHERE_LOW, matSocket, [s * 0.155, 0.075, 0.33], [0, s * 0.36, -s * 0.26], [0.095, 0.062, 0.058])
    addPart(headSrc, SPHERE_LOW, matGlowEmerald, [s * 0.158, 0.075, 0.355], [0, s * 0.36, -s * 0.28], [0.076, 0.036, 0.032])
    addPart(headSrc, SPHERE_LOW, matHotCore, [s * 0.160, 0.075, 0.372], [0, s * 0.36, -s * 0.28], [0.044, 0.018, 0.018])
  }
  const headMesh = batchJoint(headSrc, 0.24)
  headRig.add(headMesh)

  for (const s of [-1, 1]) {
    const eBloom = makeBloomSprite(0x28ff9a, 0.62, 0.28, 0.18)
    eBloom.sprite.position.set(s * 0.165, 0.078, 0.39)
    headRig.add(eBloom.sprite)
    bloomSprites.push({ ...eBloom, baseOpacity: 0.62, baseScale: [0.28, 0.18] })
  }

  // Articulated Lower Armored Jaw
  const jawRig = new THREE.Group()
  jawRig.position.set(0, -0.08, 0.24)
  headRig.add(jawRig)
  const jawSrc = new THREE.Group()
  addExtrude(jawSrc, matArmor, [
    [-0.14, 0.04], [0.14, 0.04], [0.09, -0.07], [-0.09, -0.07],
  ], 0.20, [0, 0, 0.12], [0, 0, 0], 0.012)
  addPart(jawSrc, new THREE.ConeGeometry(0.042, 0.10, 4), matSteel, [0, 0.04, 0.20], [0.22, 0, 0])
  jawRig.add(batchJoint(jawSrc, 0.22))

  // --- 4. Four Swept Blade-Edged Armored Flippers ---
  const flippers: { pivot: THREE.Group; side: number; front: boolean; basePos: Point }[] = []
  const flipperCfgs: { side: number; front: boolean; pos: Point; len: number }[] = [
    { side: -1, front: true, pos: [-0.88, -0.02, 0.56], len: 1.02 },
    { side: 1, front: true, pos: [0.88, -0.02, 0.56], len: 1.02 },
    { side: -1, front: false, pos: [-0.76, -0.04, -0.68], len: 0.72 },
    { side: 1, front: false, pos: [0.76, -0.04, -0.68], len: 0.72 },
  ]
  for (const cfg of flipperCfgs) {
    const piv = new THREE.Group()
    piv.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2])
    const s = cfg.side
    const L = cfg.len

    const fSrc = new THREE.Group()
    // Armored shoulder pauldron
    addPart(fSrc, new THREE.CylinderGeometry(0.16, 0.20, 0.18, 6), matArmor, [s * 0.08, 0.04, 0], [0, 0, s * 0.45])
    // Swept faceted wing-blade flipper
    addExtrude(fSrc, matBody, [
      [0, 0.16], [s * L * 0.55, 0.22], [s * L, -0.08], [s * L * 0.65, -0.24], [0, -0.14],
    ], 0.095, [0, 0, 0], [Math.PI / 2, 0, 0], 0.018)
    // Forged steel leading-edge cutting blade
    addExtrude(fSrc, matSteel, [
      [s * 0.12, 0.17], [s * L * 0.62, 0.26], [s * L * 1.06, -0.04], [s * L * 0.58, 0.14],
    ], 0.045, [0, 0.03, 0], [Math.PI / 2, 0, 0], 0.008)
    // Neon emerald energy vein along flipper
    addPlate(fSrc, matGlowEmerald, [L * 0.62, 0.028, 0.045], [s * L * 0.48, 0.06, 0.06], [0, -s * 0.22, 0])
    piv.add(batchJoint(fSrc, 0.24))

    shellRig.add(piv)
    flippers.push({ pivot: piv, side: s, front: cfg.front, basePos: cfg.pos })
  }

  // --- 5. Tight Centrifugal Reactor Sparks (Zero Opaque Dome / Zero Floor Clutter!) ---
  const particles = createParticleCloud(130, 0.16)
  root.add(particles.points)
  const colEmerald = new THREE.Color(0x28ff9a)
  const colCyan = new THREE.Color(0x3ef6ff)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)

    const isRicochet = mode === 'reactor_ricochet' || mode === 'aegis_spin'
    const isHot = isRicochet || mode === 'telegraph' || mode === 'attack' || mode === 'slam'
    const pulse = (isHot ? 1.22 : 0.96) + Math.sin(t * (isHot ? 14 : 4.0)) * (isHot ? 0.20 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }

    shellRig.position.set(0, 0.78, 0)
    shellRig.rotation.set(0, 0, 0)
    shellRig.scale.set(1, 1, 1)
    headRig.position.set(0, 0.08, 1.02)
    headRig.rotation.set(0, 0, 0)
    jawRig.rotation.set(0.08, 0, 0)
    for (const cp of crystalPivots) cp.scale.set(1, 1, 1)

    if (isRicochet) {
      // Revised Map 12 Movement Skill: Rapid Tuck-In -> High-RPM Spin + 3 Sharp Wall-Bounce Impact Recoils
      const cyc = (t * 0.72) % 1
      const isTuck = cyc < 0.18
      const tuckAmt = isTuck ? cyc / 0.18 : 1.0

      // Retract head & fold all 4 flippers cleanly inside armored shell
      headRig.position.z = THREE.MathUtils.lerp(1.02, 0.42, tuckAmt)
      headRig.position.y = THREE.MathUtils.lerp(0.08, 0.02, tuckAmt)
      for (const f of flippers) {
        f.pivot.position.x = THREE.MathUtils.lerp(f.basePos[0], f.side * 0.42, tuckAmt)
        f.pivot.position.z = THREE.MathUtils.lerp(f.basePos[2], f.basePos[2] * 0.52, tuckAmt)
        f.pivot.rotation.set(0, f.side * (f.front ? -0.95 : 0.85) * tuckAmt, 0)
      }

      // 4 reactor crystal spikes flare overdrive during ricochet!
      const cFlare = 1.0 + tuckAmt * 0.32 + Math.sin(t * 22) * 0.08
      for (const cp of crystalPivots) cp.scale.set(1.08, cFlare, 1.08)

      if (isTuck) {
        shellRig.position.y = 0.78 - tuckAmt * 0.12
        shellRig.rotation.y = tuckAmt * Math.PI * 0.8
      } else {
        const sp = (cyc - 0.18) / 0.82
        const bounceIdx = Math.floor(sp * 3)
        const bp = (sp * 3) % 1
        const recoil = Math.exp(-bp * 9.0)
        // 3 distinct zig-zag wall-bounce vectors
        const bDirs: [number, number][] = [[1, -0.65], [-1, 0.55], [0.2, 1.0]]
        const [dx, dz] = bDirs[bounceIdx % 3]
        const travel = Math.sin(bp * Math.PI)
        shellRig.position.set(dx * 0.72 * travel, 0.74 + Math.sin(bp * Math.PI) * 0.14, dz * 0.62 * travel)
        shellRig.rotation.set(dz * 0.20 * recoil, t * 18.5, -dx * 0.22 * recoil)
        // Crisp squash-and-stretch shell recoil on each wall impact!
        shellRig.scale.set(1 + recoil * 0.12, 1 - recoil * 0.08, 1 + recoil * 0.12)
      }

      // Tight centrifugal emerald reactor sparks
      particles.material.size = 0.21
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        const p = (t * 2.8 + s0) % 1
        const ang = s1 * Math.PI * 2 + t * 9.5
        const r = 1.05 + p * 1.45
        const y = 0.42 + s2 * 0.95 + Math.sin(p * Math.PI) * 0.35
        const fade = 1 - p * 0.78
        const c = i % 3 === 0 ? colCyan : colEmerald
        particles.setParticle(
          i,
          shellRig.position.x + Math.cos(ang) * r,
          y,
          shellRig.position.z + Math.sin(ang) * r,
          c.r * fade, c.g * fade, c.b * fade,
        )
      }
      particles.commit()
      return
    }

    // Standard combat & idle poses
    const isSwim = mode === 'swim' || mode === 'dash'
    const flapSpd = mode === 'dash' ? 9.5 : mode === 'swim' ? 4.4 : 2.2
    shellRig.position.y = mode === 'staggered' ? 0.56 : 0.78 + Math.sin(t * 2.4) * 0.06
    shellRig.rotation.set(
      mode === 'staggered' ? 0.26 : mode === 'telegraph' ? -0.18 : Math.sin(t * 2.0) * 0.04,
      mode === 'greet' ? Math.sin(t * 3.0) * 0.14 : 0,
      mode === 'staggered' ? Math.sin(t * 14) * 0.12 : Math.sin(t * 2.2) * 0.04,
    )
    headRig.rotation.set(
      mode === 'attack' || mode === 'slam' ? -0.14 : Math.sin(t * 2.4) * 0.05,
      Math.sin(t * 1.8) * 0.12,
      0,
    )
    jawRig.rotation.x = mode === 'attack' || mode === 'telegraph' ? 0.38 + Math.sin(t * 18) * 0.08 : 0.08 + Math.sin(t * 2.4) * 0.04

    for (const f of flippers) {
      f.pivot.position.set(f.basePos[0], f.basePos[1], f.basePos[2])
      const phase = f.front ? 0 : 1.1
      const amp = isSwim ? 0.42 : 0.16
      f.pivot.rotation.set(
        Math.sin(t * flapSpd + phase) * amp * 0.45,
        f.side * (f.front ? -0.18 : 0.22) + f.side * Math.sin(t * flapSpd + phase) * amp * 0.6,
        f.side * Math.cos(t * flapSpd + phase) * amp,
      )
    }

    updateAmbientParticles(particles, t, 1.15, 1.35, colEmerald, colCyan, rageIntensity, mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matBody.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowEmerald.color.set(options.accent)
      matGlowEmerald.emissive.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = (o as THREE.Mesh).material
          if (m && 'wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = options.wire!
        }
      })
    }
  }

  pose('still', 0)
  return { id: 'rage_penyorg', mapLevel: 12, name: RAGE_BOSS_SPECS.rage_penyorg.name, root, pose, style }
}

// ===========================================================================
// 6. MAP 13 — ECLIPSE MANTORG (Bio-Mechanical Cyborg Manta · 1:1 Concept Sculpt)
// - 50/50 Living Organic Manta Ray Biology + Bolted-On Faceted Cyborg Armor
// - Procedural Bioluminescent Speckled Manta Skin + Glowing Cyan/Magenta Wing Circuit Map
// - Sculpted 3D Airfoil Crescent Wings + Brushed Titanium Outer Scythe-Blades
// - Organic Curved Cephalic Horns (addTaperedTube) + Bolted Titanium Side Blades & Nodes
// - Faceted Predator V-Brow Cowl + Glowing 3-Tier Cyan V-Slit Eyes + Fanged Organic Mouth
// - 5 Overlapping V-Chevron Dorsal Spine Plates + Twin Recessed Cyan-Intake Jet Turbines
// - 6-Segment Curved Armored Whip Tail + Forked Glowing Magenta Bio-Plasma Crescent Stinger
// - Revised Skill: crescent_strafe (Low Curved Swoop + 3 Bom + Rear Fake-Dive, Zero Floor Ring)
// ===========================================================================
interface MantorgBioTextures {
  skinMap: THREE.CanvasTexture | null
  wingMap: THREE.CanvasTexture | null
  wingEmissive: THREE.CanvasTexture | null
}

let _mantorgTexCache: MantorgBioTextures | null = null

function getMantorgBioTextures(): MantorgBioTextures {
  if (_mantorgTexCache) return _mantorgTexCache
  if (typeof document === 'undefined') {
    _mantorgTexCache = { skinMap: null, wingMap: null, wingEmissive: null }
    return _mantorgTexCache
  }

  // 1. Organic bioluminescent deep-ocean manta skin (indigo -> slate-blue -> pale speckles)
  const sCan = document.createElement('canvas')
  sCan.width = 256
  sCan.height = 256
  const sCtx = sCan.getContext('2d')!
  const sGrad = sCtx.createLinearGradient(0, 0, 0, 256)
  sGrad.addColorStop(0, '#1e3052')
  sGrad.addColorStop(0.55, '#2b4772')
  sGrad.addColorStop(0.85, '#3b4a6e')
  sGrad.addColorStop(1, '#58445c')
  sCtx.fillStyle = sGrad
  sCtx.fillRect(0, 0, 256, 256)
  // Subtle organic mottling & pale cyan bioluminescent speckles
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  for (let i = 0; i < 160; i++) {
    const x = rand() * 256
    const y = rand() * 210
    const r = 1.2 + rand() * 4.2
    sCtx.fillStyle = rand() > 0.35 ? `rgba(116, 206, 255, ${0.14 + rand() * 0.28})` : `rgba(38, 62, 102, ${0.25 + rand() * 0.25})`
    sCtx.beginPath()
    sCtx.arc(x, y, r, 0, Math.PI * 2)
    sCtx.fill()
  }
  const skinMap = new THREE.CanvasTexture(sCan)
  skinMap.colorSpace = THREE.SRGBColorSpace
  skinMap.wrapS = THREE.RepeatWrapping
  skinMap.wrapT = THREE.RepeatWrapping

  // 2. Wing diffuse + glowing cyber-circuit emissive map (u: root->tip, v: trailing->leading)
  const wCan = document.createElement('canvas')
  wCan.width = 512
  wCan.height = 512
  const wCtx = wCan.getContext('2d')!
  const wGrad = wCtx.createLinearGradient(0, 512, 512, 0)
  wGrad.addColorStop(0, '#5a455d')     // organic fleshy inner trailing edge
  wGrad.addColorStop(0.28, '#283d64')  // deep indigo manta skin
  wGrad.addColorStop(0.72, '#1d2d4e')  // midnight stealth ocean
  wGrad.addColorStop(1, '#26344c')     // armored dark slate near tip
  wCtx.fillStyle = wGrad
  wCtx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 240; i++) {
    const x = rand() * 480
    const y = rand() * 460
    const r = 1.5 + rand() * 5.0
    wCtx.fillStyle = `rgba(104, 212, 255, ${0.10 + rand() * 0.24})`
    wCtx.beginPath()
    wCtx.arc(x, y, r, 0, Math.PI * 2)
    wCtx.fill()
  }
  // Subtle dark armor panel seam lines
  wCtx.strokeStyle = 'rgba(10, 14, 26, 0.55)'
  wCtx.lineWidth = 3
  wCtx.beginPath()
  wCtx.moveTo(40, 260); wCtx.lineTo(220, 220); wCtx.lineTo(390, 140)
  wCtx.moveTo(140, 390); wCtx.lineTo(280, 290); wCtx.lineTo(440, 240)
  wCtx.stroke()

  const eCan = document.createElement('canvas')
  eCan.width = 512
  eCan.height = 512
  const eCtx = eCan.getContext('2d')!
  eCtx.fillStyle = '#000000'
  eCtx.fillRect(0, 0, 512, 512)

  // Electric cyan cyber-vein circuit paths embedded cleanly in wing skin
  eCtx.lineCap = 'round'
  eCtx.lineJoin = 'round'
  const drawCircuit = (pts: [number, number][], color: string, width: number, glowBlur: number) => {
    eCtx.save()
    eCtx.strokeStyle = color
    eCtx.shadowColor = color
    eCtx.shadowBlur = glowBlur
    eCtx.lineWidth = width
    eCtx.beginPath()
    eCtx.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < pts.length; i++) eCtx.lineTo(pts[i][0], pts[i][1])
    eCtx.stroke()
    eCtx.restore()
  }
  drawCircuit([[42, 210], [150, 210], [215, 145], [350, 145], [440, 102]], '#2ee6ff', 7, 14)
  drawCircuit([[150, 210], [210, 285], [335, 285], [402, 248]], '#2ee6ff', 6, 12)
  drawCircuit([[70, 330], [168, 330], [220, 285]], '#2ee6ff', 5, 10)
  // Vivid magenta accent vents & secondary neural traces
  drawCircuit([[260, 195], [365, 195]], '#ff38b8', 7, 14)
  drawCircuit([[358, 118], [412, 92]], '#ff38b8', 8, 16)
  drawCircuit([[95, 138], [160, 138]], '#ff38b8', 6, 12)

  // Subtle circuit node dots
  for (const [nx, ny] of [[150, 210], [215, 145], [335, 285], [210, 285]] as [number, number][]) {
    eCtx.fillStyle = '#b8fbff'
    eCtx.beginPath()
    eCtx.arc(nx, ny, 6, 0, Math.PI * 2)
    eCtx.fill()
  }

  const wingMap = new THREE.CanvasTexture(wCan)
  wingMap.colorSpace = THREE.SRGBColorSpace
  const wingEmissive = new THREE.CanvasTexture(eCan)
  wingEmissive.colorSpace = THREE.SRGBColorSpace

  _mantorgTexCache = { skinMap, wingMap, wingEmissive }
  return _mantorgTexCache
}

/**
 * Builds a true 3D curved-camber, tapered-thickness aerodynamic manta crescent wing
 * (spanU in [0, 1] from inner/outer root to tip, chordV in [0, 1] from trailing to leading edge).
 */
function createMantorgWingGeo(side: number, isOuter: boolean): THREE.BufferGeometry {
  const segU = 14
  const segV = 8
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const evalWingPoint = (u: number, v: number, isTop: boolean): [number, number, number] => {
    // Global span fraction g in [0..1]
    const g = isOuter ? 0.44 + u * 0.56 : u * 0.46
    const localSpan = isOuter ? u * 1.48 : u * 1.06
    const x = side * localSpan

    // Sweeping organic crescent leading edge & scalloped manta trailing edge
    const zLead = isOuter
      ? THREE.MathUtils.lerp(0.32, -0.58, Math.pow(u, 1.18)) + Math.sin(u * Math.PI) * 0.14
      : THREE.MathUtils.lerp(0.58, 0.32, u) + Math.sin(u * Math.PI) * 0.10
    const zTrail = isOuter
      ? THREE.MathUtils.lerp(-0.66, -0.74, u) + Math.sin(u * Math.PI) * 0.12
      : THREE.MathUtils.lerp(-0.78, -0.66, u) - Math.sin(u * Math.PI) * 0.08

    // At the very tip of outer wing, pinch leading and trailing edges to a razor crescent point
    const tipPinch = isOuter ? Math.pow(u, 3.0) : 0
    const zLeadFinal = THREE.MathUtils.lerp(zLead, -0.56, tipPinch)
    const zTrailFinal = THREE.MathUtils.lerp(zTrail, -0.56, tipPinch)
    const z = THREE.MathUtils.lerp(zTrailFinal, zLeadFinal, v)

    // Graceful upward crescent wingtip arch (distinctive hovering manta silhouette!)
    const archY = isOuter ? Math.pow(u, 1.65) * 0.36 : Math.sin(u * Math.PI * 0.5) * 0.05

    // Airfoil thickness: thick muscular root tapering smoothly to razor blade edge
    const chordProfile = Math.sin(v * Math.PI) // 0 at leading/trailing edge, 1 mid-chord
    const maxThick = THREE.MathUtils.lerp(0.155, 0.022, Math.pow(g, 0.85))
    const camber = Math.sin(v * Math.PI) * (0.045 * (1 - g * 0.6))
    const halfT = maxThick * (0.18 + 0.82 * Math.pow(chordProfile, 0.72)) * (1 - tipPinch * 0.88)
    const y = archY + camber + (isTop ? halfT : -halfT * 0.62)

    return [x, y, z]
  }

  // Generate top surface (layer 0) and bottom surface (layer 1)
  const stride = segV + 1
  const layerVerts = (segU + 1) * stride
  for (let layer = 0; layer < 2; layer++) {
    const isTop = layer === 0
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU
      const gU = isOuter ? 0.44 + u * 0.56 : u * 0.46
      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV
        const [x, y, z] = evalWingPoint(u, v, isTop)
        positions.push(x, y, z)
        uvs.push(gU, 1 - v)
      }
    }
  }

  // Triangulate top & bottom with consistent outward winding for both sides (side = -1 or +1)
  const flip = side < 0
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv
      const b = (iu + 1) * stride + iv
      const c = (iu + 1) * stride + (iv + 1)
      const d = iu * stride + (iv + 1)

      // Top surface
      if (!flip) {
        indices.push(a, d, c, a, c, b)
      } else {
        indices.push(a, c, d, a, b, c)
      }

      // Bottom surface (reversed winding)
      const ba = layerVerts + a
      const bb = layerVerts + b
      const bc = layerVerts + c
      const bd = layerVerts + d
      if (!flip) {
        indices.push(ba, bc, bd, ba, bb, bc)
      } else {
        indices.push(ba, bd, bc, ba, bc, bb)
      }
    }
  }

  // Stitch root cap (iu=0) so inner/outer joint never looks hollow when flapping
  for (let iv = 0; iv < segV; iv++) {
    const t0 = iv
    const t1 = iv + 1
    const b0 = layerVerts + iv
    const b1 = layerVerts + iv + 1
    if (!flip) {
      indices.push(t0, b0, b1, t0, b1, t1)
    } else {
      indices.push(t0, b1, b0, t0, t1, b1)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function createRageMantorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_mantorg'
  const tex = getProceduralTextures()
  const bioTex = getMantorgBioTextures()

  // Calibrated Bio-Mechanical PBR Palette (Non-Crushed Without HDRI)
  const matBioSkin = finish('mantorg_bio_skin', 0x3b5888, 0.44, 0.14, 'bio', false)
  if (bioTex.skinMap) matBioSkin.map = bioTex.skinMap
  matBioSkin.emissive = new THREE.Color(0x0c1b36)
  matBioSkin.emissiveIntensity = 0.24

  const matWingBio = finish('mantorg_wing_bio', 0xffffff, 0.40, 0.20, 'bio', false)
  if (bioTex.wingMap) matWingBio.map = bioTex.wingMap
  if (bioTex.wingEmissive) {
    matWingBio.emissive = new THREE.Color(0xffffff)
    matWingBio.emissiveMap = bioTex.wingEmissive
    matWingBio.emissiveIntensity = 1.65
  }

  const matFlesh = finish('mantorg_flesh', 0x7a485b, 0.56, 0.08, 'bio', false)
  matFlesh.emissive = new THREE.Color(0x220c16)
  matFlesh.emissiveIntensity = 0.22

  const matArmor = finish('mantorg_armor', 0x384359, 0.34, 0.54, 'armor', true)
  matArmor.emissive = new THREE.Color(0x0d1424)
  matArmor.emissiveIntensity = 0.22

  const matTitanium = finish('mantorg_titanium', 0xbdd0ea, 0.26, 0.58, 'armor', true)
  matTitanium.emissive = new THREE.Color(0x162238)
  matTitanium.emissiveIntensity = 0.22

  const matSocket = finish('mantorg_socket', 0x050812, 0.96, 0.02, 'plain', false)

  const matGlowCyan = emissiveMat('mantorg_glow_cyan', 0x2ee6ff, 2.9)
  const matGlowMagenta = emissiveMat('mantorg_glow_magenta', 0xff42c8, 2.9)
  const matHotCore = new THREE.MeshBasicMaterial({ color: 0xf0fdff })
  const matHotPink = new THREE.MeshBasicMaterial({ color: 0xffe6fa })
  const glows = [matGlowCyan, matGlowMagenta]

  const bloomSprites: { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: [number, number] }[] = []
  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const mantaRig = new THREE.Group()
  mantaRig.position.set(0, 1.18, 0)
  root.add(mantaRig)

  // --- 1. Organic Muscular Manta Torso + Exposed Fanged Snout + Faceted Predator Brow Cowl ---
  const coreSrc = new THREE.Group()
  const hullGeo = createLoftedHull([
    { z: -1.04, rx: 0.22, ry: 0.14, y: 0.04 },
    { z: -0.52, rx: 0.62, ry: 0.25, y: 0.07 },
    { z: 0.06, rx: 0.78, ry: 0.30, y: 0.08 },
    { z: 0.66, rx: 0.56, ry: 0.25, y: 0.04 },
    { z: 1.06, rx: 0.26, ry: 0.14, y: -0.02 },
  ], 22)
  addPart(coreSrc, hullGeo, matBioSkin)

  // Organic fleshy mouth & twin downward-curving fangs beneath the armored brow!
  addPart(coreSrc, SPHERE_LOW, matFlesh, [0, -0.055, 1.01], [0.22, 0, 0], [0.18, 0.095, 0.13])
  addPart(coreSrc, SPHERE_LOW, matSocket, [0, -0.065, 1.08], [0.15, 0, 0], [0.11, 0.055, 0.065])
  for (const s of [-1, 1]) {
    addPart(coreSrc, new THREE.ConeGeometry(0.042, 0.22, 6), matTitanium, [s * 0.14, -0.10, 1.05], [0.42, 0, -s * 0.24])
  }

  // Sculpted Faceted Predator V-Brow Helmet Cowl bolted tightly onto the living manta cranium
  addExtrude(coreSrc, matArmor, [
    [-0.44, 0.02], [-0.26, 0.26], [0, 0.34], [0.26, 0.26], [0.44, 0.02], [0.28, -0.04], [0, 0.08], [-0.28, -0.04],
  ], 0.56, [0, 0.16, 0.68], [0.22, 0, 0], 0.022)
  // Swept V-Brow Horn Crest Ridge (bright brushed titanium edge!)
  for (const s of [-1, 1]) {
    addExtrude(coreSrc, matTitanium, [
      [0, 0.0], [s * 0.42, 0.14], [s * 0.50, 0.24], [s * 0.18, 0.12], [0, 0.08],
    ], 0.075, [0, 0.12, 0.94], [0.30, -s * 0.20, 0], 0.010)
    // Armored cheekbone plates hugging the organic snout
    addPlate(coreSrc, matArmor, [0.16, 0.12, 0.28], [s * 0.28, 0.02, 0.84], [0.12, -s * 0.36, -s * 0.18], 0.02)
  }

  // Deep Recessed Dark Eye Sockets + Blazing 3-Tier Electric Cyan V-Slit Bionic Eyes!
  for (const s of [-1, 1]) {
    addPart(coreSrc, SPHERE_LOW, matSocket, [s * 0.175, 0.075, 0.98], [0.12, s * 0.36, -s * 0.28], [0.125, 0.068, 0.065])
    addPlate(coreSrc, matGlowCyan, [0.21, 0.048, 0.045], [s * 0.17, 0.075, 1.02], [0.18, -s * 0.34, -s * 0.30], 0.014)
    addPlate(coreSrc, matHotCore, [0.15, 0.022, 0.028], [s * 0.17, 0.075, 1.04], [0.18, -s * 0.34, -s * 0.30], 0.006)
  }

  // --- 2. Five Overlapping Faceted V-Chevron Dorsal Carapace Spine Plates ---
  const spinePlates = [
    { z: 0.46, w: 0.52, h: 0.26, d: 0.24, y: 0.22 },
    { z: 0.18, w: 0.58, h: 0.28, d: 0.26, y: 0.24 },
    { z: -0.10, w: 0.52, h: 0.25, d: 0.25, y: 0.22 },
    { z: -0.38, w: 0.44, h: 0.22, d: 0.24, y: 0.19 },
    { z: -0.66, w: 0.34, h: 0.18, d: 0.22, y: 0.15 },
  ]
  for (let i = 0; i < spinePlates.length; i++) {
    const sp = spinePlates[i]
    addExtrude(coreSrc, matArmor, [
      [-sp.w, 0], [-sp.w * 0.58, sp.h * 0.85], [0, sp.h], [sp.w * 0.58, sp.h * 0.85], [sp.w, 0],
      [sp.w * 0.55, 0.04], [0, sp.h * 0.28], [-sp.w * 0.55, 0.04],
    ], sp.d, [0, sp.y, sp.z], [-0.22, 0, 0], 0.018)
    // Subtle glowing cyan seam tucked beneath alternating chevron plates
    if (i > 0 && i < 4) {
      addPlate(coreSrc, matGlowCyan, [sp.w * 0.95, 0.028, 0.032], [0, sp.y + sp.h * 0.48, sp.z + sp.d * 0.46], [0, 0, 0], 0.008)
    }
  }

  // --- 3. Twin Organic Muscular Curved Cephalic Horns + Bolted Titanium Edge-Blades & Cyan Nodes ---
  for (const s of [-1, 1]) {
    const hornPts: Point[] = [
      [s * 0.42, 0.02, 0.56],
      [s * 0.56, -0.02, 0.94],
      [s * 0.58, -0.08, 1.32],
      [s * 0.42, -0.14, 1.66],
    ]
    addTaperedTube(coreSrc, matBioSkin, hornPts, 0.155, 0.028, 14, 10)
    // Bolted circular cyan cyber-node at outer horn shoulder
    addPart(coreSrc, new THREE.CylinderGeometry(0.085, 0.095, 0.06, 10), matArmor, [s * 0.62, -0.01, 0.96], [0, 0, Math.PI / 2])
    addPart(coreSrc, new THREE.CylinderGeometry(0.056, 0.056, 0.068, 10), matGlowCyan, [s * 0.635, -0.01, 0.96], [0, 0, Math.PI / 2])
    // Bolted brushed-titanium cutting edge-blade gripping the outer horn curve
    addExtrude(coreSrc, matTitanium, [
      [0, -0.05], [0.46, -0.03], [0.62, 0.03], [0.34, 0.08], [0, 0.06],
    ], 0.042, [s * 0.63, -0.05, 1.24], [0.12, -Math.PI / 2 + s * 0.24, 0], 0.008)
    addPlate(coreSrc, matGlowCyan, [0.028, 0.026, 0.34], [s * 0.64, -0.05, 1.24], [0.12, s * 0.24, 0], 0.006)
  }

  // --- 4. Twin Compact Recessed Dorsal Jet-Turbine Pods + Cyan Fan Intakes + Angled Winglets ---
  for (const s of [-1, 1]) {
    const pod = new THREE.Group()
    pod.position.set(s * 0.50, 0.26, -0.46)
    pod.rotation.set(0.08, -s * 0.10, -s * 0.14)
    // Sleek armored nacelle casing
    addPart(pod, new THREE.CylinderGeometry(0.16, 0.19, 0.66, 12), matArmor, [0, 0, 0], [Math.PI / 2, 0, 0])
    addPart(pod, new THREE.CylinderGeometry(0.175, 0.175, 0.08, 12), matTitanium, [0, 0, 0.28], [Math.PI / 2, 0, 0])
    // Glowing cyan radial turbine intake face (front) + rear afterburner nozzle
    addPart(pod, new THREE.CylinderGeometry(0.135, 0.135, 0.04, 12), matGlowCyan, [0, 0, 0.31], [Math.PI / 2, 0, 0])
    addPart(pod, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), matArmor, [0, 0, 0.32], [Math.PI / 2, 0, 0])
    addPart(pod, new THREE.CylinderGeometry(0.12, 0.15, 0.12, 12), matSocket, [0, 0, -0.34], [Math.PI / 2, 0, 0])
    addPart(pod, new THREE.ConeGeometry(0.11, 0.36, 10), matGlowCyan, [0, 0, -0.52], [-Math.PI / 2, 0, 0])
    // Subtle magenta side vent on outer nacelle
    addPlate(pod, matGlowMagenta, [0.032, 0.045, 0.18], [s * 0.175, 0.02, -0.06], [0, 0, 0], 0.008)
    // Razor angled titanium stabilizer winglet on outer nacelle
    addExtrude(pod, matTitanium, [
      [0, 0], [s * 0.36, 0.22], [s * 0.28, 0.04], [0, -0.06],
    ], 0.035, [s * 0.12, 0.06, -0.14], [0, -s * 0.22, 0], 0.006)
    coreSrc.add(pod)
  }

  mantaRig.add(batchJoint(coreSrc, 0.22))

  // Additive Neon Bloom Halos (Eyes + Turbine Intakes/Afterburners)
  for (const s of [-1, 1]) {
    const eyeBloom = makeBloomSprite(0x2ee6ff, 0.66, 0.34, 0.20)
    eyeBloom.sprite.position.set(s * 0.17, 0.08, 1.06)
    mantaRig.add(eyeBloom.sprite)
    bloomSprites.push({ ...eyeBloom, baseOpacity: 0.66, baseScale: [0.34, 0.20] })

    const intakeBloom = makeBloomSprite(0x2ee6ff, 0.46, 0.38, 0.38)
    intakeBloom.sprite.position.set(s * 0.50, 0.29, -0.12)
    mantaRig.add(intakeBloom.sprite)
    bloomSprites.push({ ...intakeBloom, baseOpacity: 0.46, baseScale: [0.38, 0.38] })

    const jetBloom = makeBloomSprite(0x2ee6ff, 0.64, 0.52, 0.52)
    jetBloom.sprite.position.set(s * 0.52, 0.23, -0.96)
    mantaRig.add(jetBloom.sprite)
    bloomSprites.push({ ...jetBloom, baseOpacity: 0.64, baseScale: [0.52, 0.52] })
  }

  // --- 5. Sculpted 3D Airfoil Crescent Wings (Organic Bio-Skin + Circuit Veins + Titanium Scythe-Blades) ---
  const wings: { inner: THREE.Group; outer: THREE.Group; side: number }[] = []
  for (const s of [-1, 1]) {
    const inner = new THREE.Group()
    inner.position.set(s * 0.56, 0.06, 0.02)

    const inSrc = new THREE.Group()
    addPart(inSrc, createMantorgWingGeo(s, false), matWingBio)
    // Bolted dark shoulder-to-wing armored gusset plate
    addPlate(inSrc, matArmor, [0.34, 0.08, 0.46], [s * 0.18, 0.11, 0.12], [0.06, -s * 0.18, -s * 0.10], 0.02)
    addPlate(inSrc, matGlowMagenta, [0.16, 0.025, 0.04], [s * 0.22, 0.155, -0.02], [0, -s * 0.18, 0], 0.006)
    inner.add(batchJoint(inSrc, 0.20))

    const outer = new THREE.Group()
    outer.position.set(s * 1.04, 0.05, 0.0)
    const outSrc = new THREE.Group()
    addPart(outSrc, createMantorgWingGeo(s, true), matWingBio)

    // Brushed Titanium Curved Crescent Scythe-Blade bolted flush along outer leading edge!
    const bladePts: Point[] = [
      [s * 0.08, 0.03, 0.34],
      [s * 0.58, 0.09, 0.18],
      [s * 1.08, 0.21, -0.14],
      [s * 1.48, 0.37, -0.56],
    ]
    addTaperedTube(outSrc, matTitanium, bladePts, 0.062, 0.014, 14, 6)
    outer.add(batchJoint(outSrc, 0.18))

    // Subtle cyan wingtip emitter bloom
    const tipBloom = makeBloomSprite(0x2ee6ff, 0.46, 0.38, 0.38)
    tipBloom.sprite.position.set(s * 1.48, 0.38, -0.56)
    outer.add(tipBloom.sprite)
    bloomSprites.push({ ...tipBloom, baseOpacity: 0.46, baseScale: [0.38, 0.38] })

    inner.add(outer)
    mantaRig.add(inner)
    wings.push({ inner, outer, side: s })
  }

  // --- 6. Six-Segment Curved Armored Whip Tail + Forked Glowing Magenta Bio-Plasma Crescent Stinger ---
  const tailSegs: THREE.Group[] = []
  let tailParent: THREE.Object3D = mantaRig
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group()
    seg.position.set(0, i === 0 ? 0.12 : 0.03, i === 0 ? -0.96 : -0.34)
    // Natural graceful scorpion/manta upward curve at rest!
    seg.rotation.x = i === 0 ? 0.22 : 0.20
    const r0 = 0.145 - i * 0.017
    const r1 = 0.125 - i * 0.016
    const tSrc = new THREE.Group()
    // Organic muscular core + bolted gunmetal armor ring
    addPart(tSrc, new THREE.CylinderGeometry(r1 * 0.86, r0 * 0.86, 0.38, 10), matBioSkin, [0, 0, -0.17], [Math.PI / 2, 0, 0])
    addPart(tSrc, new THREE.CylinderGeometry(r1, r0, 0.22, 8), matArmor, [0, 0, -0.17], [Math.PI / 2, 0, 0])
    // Serrated titanium dorsal fin-blade per segment
    addPart(tSrc, new THREE.ConeGeometry(r0 * 0.48, 0.18 - i * 0.014, 4), matTitanium, [0, r0 + 0.04, -0.16], [-0.45, 0, 0])
    if (i % 2 === 1) {
      addPlate(tSrc, matGlowMagenta, [0.04, 0.03, 0.05], [0, r0 + 0.01, -0.28], [0, 0, 0], 0.008)
    }

    if (i === 5) {
      // Armored pincer socket + Forked Glowing Magenta Bio-Plasma Crescent Stinger!
      addPart(tSrc, new THREE.ConeGeometry(0.085, 0.22, 6), matArmor, [0, 0, -0.38], [-Math.PI / 2, 0, 0])
      for (const s of [-1, 1]) {
        const prongPts: Point[] = [
          [s * 0.04, 0, -0.44],
          [s * 0.20, 0.02, -0.60],
          [s * 0.22, 0.04, -0.82],
          [s * 0.07, 0.06, -1.00],
        ]
        addTaperedTube(tSrc, matGlowMagenta, prongPts, 0.046, 0.008, 12, 8)
        addTaperedTube(tSrc, matHotPink, prongPts, 0.022, 0.004, 10, 6)
      }
    }
    seg.add(batchJoint(tSrc, 0.20))

    if (i === 5) {
      const stingBloom = makeBloomSprite(0xff42c8, 0.78, 0.72, 0.72)
      stingBloom.sprite.position.set(0, 0.04, -0.78)
      seg.add(stingBloom.sprite)
      bloomSprites.push({ ...stingBloom, baseOpacity: 0.78, baseScale: [0.72, 0.72] })
    }

    tailParent.add(seg)
    tailSegs.push(seg)
    tailParent = seg
  }

  // --- 7. Wingtip Vapor & Jet Afterburner Particles (Zero Floor Ring / Zero Clutter!) ---
  const particles = createParticleCloud(135, 0.16)
  root.add(particles.points)
  const colCyan = new THREE.Color(0x2ee6ff)
  const colMagenta = new THREE.Color(0xff42c8)

  let rageIntensity = 0.75

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)

    const isStrafe = mode === 'crescent_strafe' || mode === 'phantom_divebomb'
    const isHot = isStrafe || mode === 'telegraph' || mode === 'attack' || mode === 'dash'
    const pulse = (isHot ? 1.20 : 0.96) + Math.sin(t * (isHot ? 13 : 4.2)) * (isHot ? 0.18 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }
    matWingBio.emissiveIntensity = (isHot ? 2.15 : 1.55) + Math.sin(t * 4.5) * 0.22

    mantaRig.position.set(0, 1.18, 0)
    mantaRig.rotation.set(0, 0, 0)

    if (isStrafe) {
      // Revised Map 13 Movement Skill: Low Curved Swoop + 3 Bom (0..0.52) -> Climb & Rear Fake-Dive (0.52..1.0)
      const cyc = (t * 0.66) % 1
      const isSwoop = cyc < 0.52

      if (isSwoop) {
        const p = cyc / 0.52
        const arcAng = (p - 0.5) * Math.PI * 1.05
        const bombPulse = Math.exp(-(((p * 3) % 1) * 10))
        mantaRig.position.set(Math.sin(arcAng) * 1.15, 0.88 + bombPulse * 0.08, Math.cos(arcAng) * 0.58 - 0.35)
        mantaRig.rotation.set(0.14, -arcAng * 0.72, -0.64 * Math.cos(arcAng * 0.8))
        for (const w of wings) {
          w.inner.rotation.z = w.side * (0.12 + bombPulse * 0.10)
          w.outer.rotation.z = w.side * (0.18 + Math.sin(t * 14) * 0.06)
        }
        for (let i = 0; i < tailSegs.length; i++) {
          tailSegs[i].rotation.x = 0.18 + Math.sin(t * 8 - i * 0.6) * 0.08
          tailSegs[i].rotation.y = Math.sin(t * 10 - i * 0.7) * 0.22
        }
      } else {
        const dp = (cyc - 0.52) / 0.48
        if (dp < 0.45) {
          const cp = dp / 0.45
          mantaRig.position.set(0, 0.88 + cp * 0.96, -0.52 * cp)
          mantaRig.rotation.set(-0.62 * (1 - cp * 0.35), Math.sin(cp * Math.PI) * 0.55, cp * Math.PI * 2)
          for (const w of wings) {
            w.inner.rotation.z = w.side * 0.42 * Math.sin(cp * Math.PI)
            w.outer.rotation.z = w.side * 0.28
          }
        } else {
          const lp = (dp - 0.45) / 0.55
          const dive = Math.sin(Math.min(1, lp * 1.35) * Math.PI)
          mantaRig.position.set(0, 1.84 - lp * 1.00, -0.52 + dive * 1.65)
          mantaRig.rotation.set(0.40 * dive, 0, 0)
          for (const w of wings) {
            w.inner.rotation.z = -w.side * 0.34
            w.outer.rotation.z = -w.side * 0.24
          }
          for (let i = 0; i < tailSegs.length; i++) {
            tailSegs[i].rotation.x = 0.28 * dive + Math.sin(lp * 18 - i) * 0.18
            tailSegs[i].rotation.y = Math.sin(lp * 20 - i * 0.8) * 0.28
          }
        }
      }

      particles.material.size = 0.19
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        const p = (t * 2.6 + s0) % 1
        const side = i % 2 === 0 ? -1 : 1
        const isWingtip = i < 70
        const xOff = isWingtip ? side * 2.15 : side * 0.50
        const yOff = isWingtip ? 0.32 : 0.24
        const fade = 1 - p * 0.78
        const c = isWingtip ? colCyan : colMagenta
        particles.setParticle(
          i,
          mantaRig.position.x + xOff + (s1 - 0.5) * 0.25 * p,
          Math.max(0.14, mantaRig.position.y + yOff + (s2 - 0.5) * 0.28 * p),
          mantaRig.position.z - 0.65 - p * 2.5,
          c.r * fade, c.g * fade, c.b * fade,
        )
      }
      particles.commit()
      return
    }

    // Standard hovering, swimming & combat poses
    const fast = mode === 'dash' || mode === 'attack'
    const flapSpd = fast ? 8.2 : mode === 'swim' ? 3.8 : 2.1
    mantaRig.position.y = mode === 'staggered' ? 0.72 : 1.18 + Math.sin(t * flapSpd) * 0.11
    mantaRig.rotation.set(
      mode === 'staggered' ? 0.40 : mode === 'telegraph' ? -0.26 : Math.sin(t * flapSpd) * 0.06,
      Math.sin(t * 1.4) * 0.12,
      mode === 'staggered' ? Math.sin(t * 12) * 0.20 : Math.sin(t * 1.8) * 0.08,
    )
    for (const w of wings) {
      w.inner.rotation.z = w.side * Math.sin(t * flapSpd) * (fast ? 0.34 : 0.20)
      w.outer.rotation.z = w.side * Math.sin(t * flapSpd - 0.85) * (fast ? 0.42 : 0.26)
    }
    for (let i = 0; i < tailSegs.length; i++) {
      const baseCurve = i === 0 ? 0.22 : 0.20
      tailSegs[i].rotation.x = baseCurve + Math.sin(t * flapSpd - i * 0.55) * 0.09
      tailSegs[i].rotation.y = Math.cos(t * flapSpd * 0.7 - i * 0.50) * 0.10
    }

    updateAmbientParticles(particles, t, 1.35, 1.55, colCyan, colMagenta, rageIntensity, mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) matBioSkin.color.set(options.body)
    if (options.armor) matArmor.color.set(options.armor)
    if (options.accent) {
      matGlowCyan.color.set(options.accent)
      matGlowCyan.emissive.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = (o as THREE.Mesh).material
          if (m && 'wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = options.wire!
        }
      })
    }
  }

  pose('still', 0)
  return { id: 'rage_mantorg', mapLevel: 13, name: RAGE_BOSS_SPECS.rage_mantorg.name, root, pose, style }
}

// ===========================================================================
// 7. MAP 14 — EMPEROR CYBORG GURTORG (Gurita Overlord · Sovereign Abyssal Cataclysm)
// 1:1 POLISHED CONCEPT SCULPT (image_a723bb.png):
// - Rich Imperial Crimson Faceted Skull-Cranium with carved V-brow, deep sockets & cracks
// - Pierce-Glowing Almond V-Slit Eyes (3-layer white-hot core + neon crimson + additive bloom halo)
// - Luminous Neon Cyan U-Loop Hoses (bright ice-cyan core + outer additive plasma sheath)
// - High-Contrast War-Gold Crown + Gunmetal Respirator + Neon-Bloomed Plasma Claws
// - 8 Segmented Crimson-Plated Tentacles with Dark Gaps, Ochre-Gold Suckers & Curled Tips
// ===========================================================================

/**
 * Membangun tengkorak/mantel crimson ber-facet menyatu (alis V-menukik, rongga mata cekung,
 * tulang pipi, dan punggung dahi terpahat langsung pada geometri kepala).
 */
function createGurtorgSkullCranium(): THREE.BufferGeometry {
  const yRings = 14
  const rSegs = 16
  const cols = rSegs + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  const profile: Pair[] = [
    [0.02, -0.16],
    [0.36, -0.10],
    [0.44, 0.06],
    [0.46, 0.22],
    [0.50, 0.40],
    [0.58, 0.62],
    [0.64, 0.84],
    [0.57, 1.04],
    [0.38, 1.20],
    [0.02, 1.28],
  ]
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)))
  const sampled = curve.getPoints(yRings)

  for (let i = 0; i <= yRings; i++) {
    const v = i / yRings
    const baseR = sampled[i].x
    const y = sampled[i].y

    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs
      const phi = (u - 0.5) * Math.PI * 2
      const sinP = Math.sin(phi)
      const cosP = Math.cos(phi)

      let x = sinP * baseR * 1.02
      let z = cosP * baseR * 1.04
      let py = y

      if (cosP > 0.15 && i > 0 && i < yRings) {
        const ax = Math.abs(x)
        const frontW = THREE.MathUtils.smoothstep(cosP, 0.15, 0.65)

        // 1. Central forehead vertical chiseled ridge
        if (y > 0.54 && y < 1.14 && ax < 0.18) {
          const ridge = (1 - ax / 0.18) * Math.sin(((y - 0.54) / 0.60) * Math.PI)
          z += 0.058 * ridge * frontW
        }

        // 2. Heavy overhanging V-slanted angry brow ridge (dips fiercely at nose bridge!)
        const browY = 0.43 + ax * 0.36
        const dBrow = Math.abs(y - browY)
        if (ax < 0.45 && dBrow < 0.125) {
          const browFactor = Math.cos((dBrow / 0.125) * Math.PI * 0.5) * (1 - ax / 0.52)
          z += 0.125 * browFactor * frontW
          py -= 0.028 * browFactor * frontW
        }

        // 3. Deeply sunken almond V-slanted eye sockets carved directly below brow
        const eyeCx = 0.22
        const eyeCy = 0.35 + (ax - eyeCx) * 0.32
        const dxEye = (ax - eyeCx) / 0.165
        const dyEye = (y - eyeCy) / 0.095
        const eyeDistSq = dxEye * dxEye + dyEye * dyEye
        if (eyeDistSq < 1.0) {
          const depth = Math.pow(1 - eyeDistSq, 1.30)
          z -= 0.145 * depth * frontW
        }

        // 4. Sculpted angular cheekbones framing lower eye & respirator
        const cheekDx = (ax - 0.30) / 0.18
        const cheekDy = (y - 0.21) / 0.11
        const cheekDistSq = cheekDx * cheekDx + cheekDy * cheekDy
        if (cheekDistSq < 1.0) {
          const puff = 1 - cheekDistSq
          z += 0.078 * puff * frontW
          x += Math.sign(x) * 0.042 * puff * frontW
        }

        // 5. Recessed lower face cradle for Vader respirator
        if (ax < 0.22 && y > 0.02 && y < 0.28) {
          const mouthW = (1 - ax / 0.22) * Math.sin(((y - 0.02) / 0.26) * Math.PI)
          z -= 0.048 * mouthW * frontW
        }
      }

      // Subtle symmetric chiseled facet variation on upper cranium
      if (y > 0.58 && y < 1.18 && i > 0 && i < yRings) {
        const chisel = Math.sin(Math.abs(phi) * 5.0 + y * 9.0) * 0.018
        x += sinP * chisel
        z += cosP * chisel
      }

      positions.push(x, py, z)
      uvs.push(u * 2.0, v * 2.0)
    }
  }

  for (let i = 0; i < yRings; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * cols + j
      const b = (i + 1) * cols + j
      const c = (i + 1) * cols + j + 1
      const d = i * cols + j + 1
      indices.push(a, d, b, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  const nonIndexed = geo.toNonIndexed()
  geo.dispose()
  nonIndexed.computeVertexNormals()
  return nonIndexed
}

export function createRageGurtorg(): RageBossInstance {
  const root = new THREE.Group()
  root.name = 'rage_gurtorg'
  const tex = getProceduralTextures()

  // --- ZONA MATERIAL & KOMPOSISI WARNA 1:1 (image_a723bb.png) ---
  // Pure white multiplier so the deep saturated crackedCrimsonMap drives exact crimson tones
  const matSkullCrimson = finish('gurtorg_skull_crimson', 0xffffff, 0.48, 0.08, 'cracked', true)
  matSkullCrimson.emissive = new THREE.Color(0x28060c)
  matSkullCrimson.emissiveIntensity = 0.30
  const matUnderFlesh = finish('gurtorg_under_flesh', 0x7c1b2d, 0.62, 0.05, 'bio', false)
  const matSocket = finish('gurtorg_socket', 0x050509, 0.96, 0.02, 'plain', false)
  const matGunmetal = finish('gurtorg_gunmetal', 0x343c4d, 0.40, 0.56, 'armor', true)
  const matSteel = finish('gurtorg_steel', 0x7b889e, 0.32, 0.64, 'armor', true)
  const matGold = finish('gurtorg_gold', 0xffcc48, 0.34, 0.44, 'plain', true)
  matGold.emissive = new THREE.Color(0x4a2e00)
  matGold.emissiveIntensity = 0.36
  const matSuckerOchre = finish('gurtorg_sucker_ochre', 0xc48a3a, 0.56, 0.32, 'plain', false)

  // 3-Tier Luminous Neon Materials (Core + Emissive + Additive Bloom Halo!)
  const matGlowCrimson = emissiveMat('gurtorg_glow_crimson', 0xff1c44, 2.9)
  const matGlowHotCore = new THREE.MeshBasicMaterial({ color: 0xfff0f4 }) // Unclamped white-pink hot core
  const matGlowCyan = emissiveMat('gurtorg_glow_cyan', 0x5ef6ff, 2.8)
  const matNeonRedAura = fxMeshMat(0xff2450, 0.36)
  const matNeonCyanAura = fxMeshMat(0x00e8ff, 0.34)
  const glows = [matGlowCrimson, matGlowCyan]

  // Reusable soft additive radial bloom sprite factory (creates real neon glow without post-processing!)
  const makeBloomSprite = (color: number, opacity: number, sx: number, sy: number) => {
    const sm = new THREE.SpriteMaterial({
      map: tex.particleGlow ?? undefined,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const sp = new THREE.Sprite(sm)
    sp.scale.set(sx, sy, 1)
    return { sprite: sp, mat: sm }
  }

  const BASE_Y = 1.08
  const overlordRig = new THREE.Group()
  overlordRig.position.set(0, BASE_Y, 0)
  root.add(overlordRig)

  // --- 1. SCULPTED FACETED CRIMSON SKULL-CRANIUM + PIERCE-GLOWING ALMOND V-SLIT EYES ---
  const headSrc = new THREE.Group()

  const craniumGeo = createGurtorgSkullCranium()
  addPart(headSrc, craniumGeo, matSkullCrimson, [0, 0.06, -0.02], [-0.04, 0, 0])

  // Fierce Almond-Crescent V-Slit Eyes matching image_a723bb.png (needle inner corner -> sweeping outer flare!)
  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group()
    eyeGroup.position.set(s * 0.215, 0.405, 0.445)
    eyeGroup.rotation.set(0.04, s * 0.34, 0)

    // Deep pitch-black socket frame accentuating the angry V-cut
    addExtrude(
      eyeGroup,
      matSocket,
      [
        [-0.145 * s, -0.052],
        [-0.02 * s, -0.048],
        [0.145 * s, 0.022],
        [0.132 * s, 0.095],
        [-0.01 * s, 0.055],
        [-0.135 * s, 0.004],
      ],
      0.068,
      [0, 0, -0.028],
      [0, 0, 0],
      0.008,
    )
    // Vibrant neon crimson curved almond-V lens (sharp needle inner nose point, sweeping outer brow!)
    addExtrude(
      eyeGroup,
      matGlowCrimson,
      [
        [-0.128 * s, -0.036],
        [-0.015 * s, -0.034],
        [0.122 * s, 0.028],
        [0.112 * s, 0.072],
        [-0.01 * s, 0.034],
        [-0.118 * s, -0.008],
      ],
      0.032,
      [0, 0, 0.016],
      [0, 0, 0],
      0.005,
    )
    // Blinding white-pink hot inner pupil-slit (unlit MeshBasicMaterial -> never dims under shadows!)
    addExtrude(
      eyeGroup,
      matGlowHotCore,
      [
        [-0.092 * s, -0.020],
        [-0.01 * s, -0.016],
        [0.088 * s, 0.030],
        [0.080 * s, 0.052],
        [-0.008 * s, 0.018],
      ],
      0.014,
      [0, 0, 0.033],
      [0, 0, 0],
      0.002,
    )
    headSrc.add(eyeGroup)
  }

  // --- 2. CHUNKY FACETED WAR-GOLD CROWN + GLOWING RUBY GEM ---
  const crownGroup = new THREE.Group()
  crownGroup.position.set(0, 1.15, -0.02)
  crownGroup.rotation.set(-0.04, 0, 0)

  addPart(crownGroup, new THREE.CylinderGeometry(0.50, 0.45, 0.22, 10), matGold, [0, 0.08, 0], [0, Math.PI / 10, 0])
  addPart(crownGroup, new THREE.CylinderGeometry(0.52, 0.50, 0.055, 10), matGold, [0, 0.18, 0], [0, Math.PI / 10, 0])
  addPart(crownGroup, new THREE.CylinderGeometry(0.46, 0.44, 0.05, 10), matGold, [0, -0.02, 0], [0, Math.PI / 10, 0])

  const spikeAngles = [0, 0.72, -0.72, 1.48, -1.48, 2.38, -2.38]
  const spikeHeights = [0.46, 0.34, 0.34, 0.30, 0.30, 0.25, 0.25]
  const spikeWidths = [0.115, 0.090, 0.090, 0.082, 0.082, 0.076, 0.076]
  for (let i = 0; i < spikeAngles.length; i++) {
    const a = spikeAngles[i]
    const h = spikeHeights[i]
    const w = spikeWidths[i]
    const spikeGeo = new THREE.ConeGeometry(w, h, 4)
    spikeGeo.rotateY(Math.PI / 4)
    const sx = Math.sin(a) * 0.47
    const sz = Math.cos(a) * 0.47
    addPart(crownGroup, spikeGeo, matGold, [sx, 0.18 + h * 0.46, sz], [-Math.cos(a) * 0.10, a, Math.sin(a) * 0.10])
  }

  // Front V-dip gold bezel + faceted ruby gem
  addExtrude(
    crownGroup,
    matGold,
    [
      [0, -0.15],
      [0.14, -0.04],
      [0.12, 0.12],
      [0, 0.18],
      [-0.12, 0.12],
      [-0.14, -0.04],
    ],
    0.09,
    [0, 0.07, 0.47],
    [-0.08, 0, 0],
    0.014,
  )
  addPart(crownGroup, OCT_LOW, matGlowCrimson, [0, 0.07, 0.53], [-0.08, 0, 0], [0.072, 0.115, 0.048])
  headSrc.add(crownGroup)

  // --- 3. VADER-STYLE SLOTTED GUNMETAL RESPIRATOR + LUMINOUS CYAN U-LOOP HOSES ---
  const respGroup = new THREE.Group()
  respGroup.position.set(0, 0.15, 0.47)
  respGroup.rotation.set(0.10, 0, 0)

  addExtrude(
    respGroup,
    matGunmetal,
    [
      [-0.19, -0.15],
      [0.19, -0.15],
      [0.13, 0.14],
      [0, 0.19],
      [-0.13, 0.14],
    ],
    0.16,
    [0, 0, -0.03],
    [0, 0, 0],
    0.018,
  )
  addExtrude(
    respGroup,
    matSocket,
    [
      [-0.135, -0.115],
      [0.135, -0.115],
      [0.095, 0.095],
      [-0.095, 0.095],
    ],
    0.08,
    [0, -0.01, 0.035],
    [0, 0, 0],
    0.008,
  )
  for (const vx of [-0.078, -0.026, 0.026, 0.078]) {
    const h = 0.21 - Math.abs(vx) * 0.45
    addExtrude(
      respGroup,
      matSteel,
      [
        [-0.014, -h * 0.5],
        [0.014, -h * 0.5],
        [0.011, h * 0.5],
        [-0.011, h * 0.5],
      ],
      0.045,
      [vx, -0.015, 0.075],
      [0, 0, 0],
      0.004,
    )
  }
  headSrc.add(respGroup)

  // Twin Luminous Cyan U-Loop Hoses (core batched in head, outer additive neon sheath attached to head!)
  const cyanHosePoints: Point[][] = []
  for (const s of [-1, 1]) {
    addPart(headSrc, new THREE.CylinderGeometry(0.064, 0.068, 0.065, 10), matSteel, [s * 0.19, 0.10, 0.49], [0.15, s * 0.35, Math.PI / 2])
    addPart(headSrc, new THREE.CylinderGeometry(0.082, 0.090, 0.075, 10), matGold, [s * 0.44, 0.15, 0.25], [0.10, s * 0.95, Math.PI / 2])
    const pts: Point[] = [
      [s * 0.20, 0.10, 0.50],
      [s * 0.30, 0.01, 0.53],
      [s * 0.44, 0.00, 0.44],
      [s * 0.49, 0.07, 0.34],
      [s * 0.44, 0.15, 0.25],
    ]
    cyanHosePoints.push(pts)
    addTaperedTube(headSrc, matGlowCyan, pts, 0.044, 0.044, 14, 10)
  }

  addPart(headSrc, new THREE.CylinderGeometry(0.42, 0.48, 0.14, 10), matUnderFlesh, [0, -0.06, 0], [0, 0, 0])

  const head = batchJoint(headSrc, 0.28)
  overlordRig.add(head)

  // --- ADDITIVE NEON BLOOM OVERLAYS ON HEAD (Eyes + Ruby Gem + Cyan U-Hoses!) ---
  const bloomSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseOpacity: number; baseScale: Pair }> = []

  // Eye Neon Bloom Halos (makes both V-slit eyes radiate menacing crimson light!)
  for (const s of [-1, 1]) {
    const b1 = makeBloomSprite(0xff244c, 0.78, 0.56, 0.34)
    b1.sprite.position.set(s * 0.22, 0.415, 0.52)
    head.add(b1.sprite)
    bloomSprites.push({ ...b1, baseOpacity: 0.78, baseScale: [0.56, 0.34] })

    const b2 = makeBloomSprite(0xffb8c8, 0.55, 0.26, 0.16)
    b2.sprite.position.set(s * 0.22, 0.415, 0.53)
    head.add(b2.sprite)
    bloomSprites.push({ ...b2, baseOpacity: 0.55, baseScale: [0.26, 0.16] })
  }

  // Crown Ruby Gem subtle crimson glint
  const gemBloom = makeBloomSprite(0xff244c, 0.52, 0.34, 0.38)
  gemBloom.sprite.position.set(0, 1.22, 0.56)
  head.add(gemBloom.sprite)
  bloomSprites.push({ ...gemBloom, baseOpacity: 0.52, baseScale: [0.34, 0.38] })

  // Outer Additive Neon Cyan Aura Sheath wrapping both U-loop hoses + soft cyan bend glow
  for (let i = 0; i < cyanHosePoints.length; i++) {
    const s = i === 0 ? -1 : 1
    const sheathGeo = taperedTubeGeometry(cyanHosePoints[i], 0.064, 0.064, 14, 8)
    const sheath = new THREE.Mesh(sheathGeo, matNeonCyanAura)
    head.add(sheath)

    const hGlow = makeBloomSprite(0x28f0ff, 0.46, 0.44, 0.32)
    hGlow.sprite.position.set(s * 0.38, 0.02, 0.50)
    head.add(hGlow.sprite)
    bloomSprites.push({ ...hGlow, baseOpacity: 0.46, baseScale: [0.44, 0.32] })
  }

  // --- 4. COMPACT GUNMETAL SHOULDER BLOCKS + SLIM HYDRAULIC ARMS + NEON PLASMA CLAWS ---
  const battleArms: Array<{ shoulder: THREE.Group; forearm: THREE.Group; side: number }> = []
  for (const s of [-1, 1]) {
    const shSrc = new THREE.Group()
    shSrc.position.set(s * 0.50, 0.12, 0.08)

    addPart(shSrc, new THREE.CylinderGeometry(0.115, 0.125, 0.11, 10), matGold, [0, 0, 0], [0, 0, Math.PI / 2])
    addPlate(shSrc, matGunmetal, [0.22, 0.20, 0.22], [s * 0.14, 0.02, 0.01], [0, 0, s * -0.14], 0.022)
    // Bright diagonal neon crimson LED slash on front of shoulder block
    addPlate(shSrc, matGlowCrimson, [0.105, 0.024, 0.024], [s * 0.14, 0.02, 0.122], [0, 0, s * 0.58], 0.004)
    addPlate(shSrc, matGlowHotCore, [0.082, 0.010, 0.012], [s * 0.14, 0.02, 0.130], [0, 0, s * 0.58], 0.002)

    addPart(shSrc, new THREE.CylinderGeometry(0.065, 0.065, 0.12, 8), matSteel, [s * 0.24, -0.06, 0.02], [0, 0, s * 0.72])
    addTaperedTube(
      shSrc,
      matGunmetal,
      [
        [s * 0.24, -0.06, 0.02],
        [s * 0.36, -0.20, 0.10],
        [s * 0.46, -0.34, 0.18],
      ],
      0.072,
      0.056,
      6,
      6,
    )
    addTaperedTube(
      shSrc,
      matSteel,
      [
        [s * 0.28, -0.02, 0.06],
        [s * 0.48, -0.30, 0.21],
      ],
      0.022,
      0.020,
      4,
      6,
    )
    const shoulder = batchJoint(shSrc, 0.38)
    // Subtle neon LED glow sprite on shoulder slash
    const shBloom = makeBloomSprite(0xff244c, 0.42, 0.24, 0.20)
    shBloom.sprite.position.set(s * 0.14, 0.02, 0.14)
    shoulder.add(shBloom.sprite)
    bloomSprites.push({ ...shBloom, baseOpacity: 0.42, baseScale: [0.24, 0.20] })
    overlordRig.add(shoulder)

    const faSrc = new THREE.Group()
    faSrc.position.set(s * 0.46, -0.34, 0.18)

    addPart(faSrc, new THREE.CylinderGeometry(0.068, 0.068, 0.11, 8), matSteel, [0, 0, 0], [0, 0, Math.PI / 2])
    addTaperedTube(
      faSrc,
      matGunmetal,
      [
        [0, 0, 0],
        [s * 0.12, -0.18, 0.10],
        [s * 0.22, -0.36, 0.20],
      ],
      0.078,
      0.060,
      6,
      6,
    )
    // Glowing neon crimson wrist ring + hot core line
    addPart(faSrc, new THREE.CylinderGeometry(0.067, 0.065, 0.044, 8), matGlowCrimson, [s * 0.22, -0.36, 0.20], [0.42, 0, s * 0.52])
    addPart(faSrc, new THREE.CylinderGeometry(0.070, 0.068, 0.014, 8), matGlowHotCore, [s * 0.22, -0.36, 0.20], [0.42, 0, s * 0.52])
    addPart(faSrc, new THREE.CylinderGeometry(0.072, 0.058, 0.08, 6), matGunmetal, [s * 0.26, -0.43, 0.24], [0.42, 0, s * 0.52])

    const clawOffsets: Array<[number, number, number, number]> = [
      [-0.085, 0.02, 0.04, 0.38],
      [0.0, 0.0, 0.09, 0.02],
      [0.085, 0.02, 0.03, -0.38],
    ]
    for (const [cx, cy, cz, spread] of clawOffsets) {
      const clawG = new THREE.Group()
      clawG.position.set(s * 0.26 + cx, -0.46 + cy, 0.24 + cz)
      clawG.rotation.set(0.32, spread * 0.6, s * 0.42 - spread * 0.55)
      addPart(clawG, new THREE.CylinderGeometry(0.022, 0.018, 0.09, 6), matSteel, [0, -0.04, 0], [0, 0, 0])
      // Glowing crimson plasma blade
      addExtrude(
        clawG,
        matGlowCrimson,
        [
          [-0.024, -0.06],
          [0.026, -0.06],
          [0.046, -0.18],
          [0.004, -0.33],
          [-0.020, -0.19],
        ],
        0.018,
        [0, 0, 0],
        [0, Math.PI * 0.5, 0],
        0.003,
      )
      // White-pink unlit plasma edge core
      addExtrude(
        clawG,
        matGlowHotCore,
        [
          [-0.009, -0.08],
          [0.011, -0.08],
          [0.025, -0.18],
          [0.002, -0.29],
          [-0.008, -0.18],
        ],
        0.008,
        [0, 0, 0],
        [0, Math.PI * 0.5, 0],
        0.001,
      )
      faSrc.add(clawG)
    }

    const forearm = batchJoint(faSrc, 0.34)
    // Additive neon wrist & plasma claw bloom halos!
    const wristBloom = makeBloomSprite(0xff244c, 0.50, 0.34, 0.34)
    wristBloom.sprite.position.set(s * 0.22, -0.36, 0.21)
    forearm.add(wristBloom.sprite)
    bloomSprites.push({ ...wristBloom, baseOpacity: 0.50, baseScale: [0.34, 0.34] })

    const clawBloom = makeBloomSprite(0xff244c, 0.56, 0.54, 0.52)
    clawBloom.sprite.position.set(s * 0.28, -0.60, 0.28)
    forearm.add(clawBloom.sprite)
    bloomSprites.push({ ...clawBloom, baseOpacity: 0.56, baseScale: [0.54, 0.52] })

    shoulder.add(forearm)
    battleArms.push({ shoulder, forearm, side: s })
  }

  // --- 5. EIGHT SEGMENTED CRIMSON-PLATED TENTACLES WITH DARK GAPS, OCHRE SUCKERS & CURLED TIPS ---
  interface TentacleRig {
    ang: number
    base: THREE.Group
    mid: THREE.Group
    tip: THREE.Group
  }
  const tentacles: TentacleRig[] = []
  const tentacleAngles = [
    Math.PI * 0.34,
    Math.PI * 0.66,
    Math.PI * 0.14,
    Math.PI * 0.86,
    -Math.PI * 0.14,
    -Math.PI * 0.86,
    -Math.PI * 0.38,
    -Math.PI * 0.62,
  ]

  for (let i = 0; i < tentacleAngles.length; i++) {
    const ang = tentacleAngles[i]
    const isRear = i >= 6
    const reachScale = isRear ? 0.86 : 1.0
    const bx = Math.cos(ang) * 0.38
    const bz = Math.sin(ang) * 0.38

    const addSegmentedPlates = (
      parent: THREE.Group,
      pts: Point[],
      rStart: number,
      rEnd: number,
      plateCount: number,
    ) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)))
      for (let k = 0; k < plateCount; k++) {
        const f = (k + 0.5) / plateCount
        const p = c.getPointAt(f)
        const tan = c.getTangentAt(f).normalize()
        const r = THREE.MathUtils.lerp(rStart, rEnd, f)
        const segLen = (c.getLength() / plateCount) * 0.82

        const pg = new THREE.Group()
        pg.position.copy(p)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan)
        pg.quaternion.copy(q)

        addExtrude(
          pg,
          matSkullCrimson,
          [
            [-r * 1.15, -r * 0.18],
            [-r * 0.92, r * 0.86],
            [0, r * 1.18],
            [r * 0.92, r * 0.86],
            [r * 1.15, -r * 0.18],
            [r * 0.72, -r * 0.25],
            [0, r * 0.45],
            [-r * 0.72, -r * 0.25],
          ],
          segLen,
          [0, 0, 0],
          [0, 0, 0],
          0.014,
        )
        parent.add(pg)
      }
    }

    const s1Src = new THREE.Group()
    s1Src.position.set(bx, -0.10, bz)
    s1Src.rotation.y = -ang + Math.PI / 2
    const s1Pts: Point[] = [
      [0, 0, 0],
      [0, -0.34, 0.24 * reachScale],
      [0, -0.66, 0.42 * reachScale],
    ]
    addTaperedTube(s1Src, matUnderFlesh, s1Pts, 0.132, 0.098, 8, 10)
    addSegmentedPlates(s1Src, s1Pts, 0.136, 0.102, 3)
    for (let k = 0; k < 2; k++) {
      const f = 0.38 + k * 0.38
      addPart(s1Src, new THREE.CylinderGeometry(0.036, 0.044, 0.032, 8), matSuckerOchre, [0, -0.66 * f - 0.07, 0.42 * reachScale * f - 0.06], [0.75, 0, 0])
    }
    const base = batchJoint(s1Src, 0.28)
    overlordRig.add(base)

    const s2Src = new THREE.Group()
    s2Src.position.set(0, -0.66, 0.42 * reachScale)
    const s2Pts: Point[] = [
      [0, 0, 0],
      [0, -0.22, 0.26 * reachScale],
      [0, -0.24, 0.56 * reachScale],
    ]
    addTaperedTube(s2Src, matUnderFlesh, s2Pts, 0.098, 0.066, 8, 10)
    addSegmentedPlates(s2Src, s2Pts, 0.100, 0.068, 3)
    for (let k = 0; k < 2; k++) {
      addPart(s2Src, new THREE.CylinderGeometry(0.028, 0.035, 0.028, 8), matSuckerOchre, [0, -0.26, (0.20 + k * 0.22) * reachScale], [0.15, 0, 0])
    }
    const mid = batchJoint(s2Src, 0.26)
    base.add(mid)

    const s3Src = new THREE.Group()
    s3Src.position.set(0, -0.24, 0.56 * reachScale)
    const s3Pts: Point[] = [
      [0, 0, 0],
      [0, 0.04, 0.24 * reachScale],
      [0, 0.22, 0.34 * reachScale],
      [0, 0.32, 0.20 * reachScale],
    ]
    addTaperedTube(s3Src, matSkullCrimson, s3Pts, 0.066, 0.018, 10, 8)
    addPart(s3Src, new THREE.CylinderGeometry(0.022, 0.026, 0.022, 8), matSuckerOchre, [0, 0.06, 0.18 * reachScale], [-0.5, 0, 0])
    const tip = batchJoint(s3Src, 0.24)
    mid.add(tip)

    tentacles.push({ ang, base, mid, tip })
  }

  // --- 6. BESPOKE SKILL FX: Crown-to-Tentacle Crimson Lightning Tethers (Floor rings handled by vfx.ts!) ---
  const cataclysmFx = new THREE.Group()
  cataclysmFx.visible = false
  root.add(cataclysmFx)

  const tetherSegs = 8
  const tetherPos = new Float32Array(6 * tetherSegs * 2 * 3)
  const tetherGeo = new THREE.BufferGeometry()
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPos, 3))
  const tetherMat = new THREE.LineBasicMaterial({
    color: 0xff3b64,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  })
  const tetherLines = new THREE.LineSegments(tetherGeo, tetherMat)
  cataclysmFx.add(tetherLines)

  const particles = createParticleCloud(125, 0.14)
  root.add(particles.points)
  const colCrimson = new THREE.Color(0xff2248)
  const colCyan = new THREE.Color(0x28f0ff)

  let rageIntensity = 0.85

  function pose(mode: BossPoseMode | string, time: number) {
    const t = time
    applyCombatEmissive(glows, mode, t, rageIntensity)
    cataclysmFx.visible = false

    const isAbyssal = mode === 'abyssal_blink_slam' || mode === 'abyssal_cataclysm'
    const isSkill = isAbyssal || mode === 'telegraph' || mode === 'attack'
    const pulse = (isSkill ? 1.18 : 0.96) + Math.sin(t * (isSkill ? 12 : 4.2)) * (isSkill ? 0.20 : 0.08)
    for (const b of bloomSprites) {
      b.mat.opacity = THREE.MathUtils.clamp(b.baseOpacity * pulse * (0.75 + rageIntensity * 0.35), 0.15, 0.98)
      b.sprite.scale.set(b.baseScale[0] * (0.94 + pulse * 0.08), b.baseScale[1] * (0.94 + pulse * 0.08), 1)
    }
    matNeonCyanAura.opacity = 0.30 + Math.sin(t * 5.0) * 0.07
    matNeonRedAura.opacity = isSkill ? 0.52 : 0.34

    overlordRig.position.set(0, BASE_Y, 0)
    overlordRig.rotation.set(0, 0, 0)

    if (isAbyssal) {
      // Revised Map 14 Movement Skill:
      // Phase 1 (0..0.25): Void-Blink Behind (glitch recoil + arms crossed tightly)
      // Phase 2 (0.25..0.62): Sovereign Hover + Ring Collapse (tentacles pull inward -> surge outward)
      // Phase 3 (0.62..1.00): Crown Cataclysm (arms fling wide open + Kraken bloom + lightning tethers)
      const cyc = (t * 0.58) % 1
      const isBlink = cyc < 0.25
      const isCollapse = cyc >= 0.25 && cyc < 0.62
      const blastP = cyc >= 0.62 ? (cyc - 0.62) / 0.38 : 0

      if (isBlink) {
        const bp = cyc / 0.25
        const glitchX = Math.sin(t * 78) * 0.18 * (1 - bp * 0.4)
        overlordRig.position.set(glitchX, BASE_Y + bp * 0.18, -0.45 * Math.sin(bp * Math.PI))
        overlordRig.rotation.set(0.18, Math.sin(t * 48) * 0.08, 0)
        for (const arm of battleArms) {
          arm.shoulder.rotation.set(-0.52 * bp, -arm.side * 0.68 * bp, arm.side * 0.22 * bp)
          arm.forearm.rotation.set(-0.62 * bp, -arm.side * 0.48 * bp, 0)
        }
        for (let i = 0; i < tentacles.length; i++) {
          const te = tentacles[i]
          te.base.rotation.x = -0.18 + Math.sin(t * 14 - i) * 0.08
          te.mid.rotation.x = 0.24
          te.tip.rotation.x = 0.22
        }
      } else if (isCollapse) {
        const cp = (cyc - 0.25) / 0.37
        const pullIn = Math.sin(cp * Math.PI)
        overlordRig.position.set(0, BASE_Y + 0.18 + cp * 0.44, 0)
        overlordRig.rotation.set(-0.20 * cp, Math.sin(t * 3.0) * 0.10, 0)
        for (const arm of battleArms) {
          arm.shoulder.rotation.set(-0.48, -arm.side * (0.64 - cp * 0.35), arm.side * 0.28)
          arm.forearm.rotation.set(-0.55 + cp * 0.25, -arm.side * 0.35, 0)
        }
        for (let i = 0; i < tentacles.length; i++) {
          const te = tentacles[i]
          const wave = Math.sin(t * 10 - i * 0.85)
          // Pull tightly inward then begin outward surge
          te.base.rotation.x = -0.22 - (1 - pullIn) * 0.32 + wave * 0.10
          te.mid.rotation.x = 0.32 * pullIn - 0.30 * (1 - pullIn)
          te.tip.rotation.x = Math.sin(t * 12 - i * 0.85) * 0.26
        }
      } else {
        // Phase 3: Imperial Crown Cataclysm!
        const fling = Math.sin(Math.min(1, blastP * 2.2) * Math.PI * 0.5)
        overlordRig.position.set(0, BASE_Y + 0.62 - blastP * 0.16 + Math.sin(blastP * Math.PI) * 0.22, 0)
        overlordRig.rotation.set(-0.18 + blastP * 0.26, Math.sin(t * 2.5) * 0.12, 0)
        for (const arm of battleArms) {
          arm.shoulder.rotation.set(-0.58 * fling, arm.side * 0.78 * fling, arm.side * 0.50 * fling)
          arm.forearm.rotation.set(-0.18, arm.side * 0.24, 0)
        }
        for (let i = 0; i < tentacles.length; i++) {
          const te = tentacles[i]
          const wave = Math.sin(t * 11 - i * 0.85)
          te.base.rotation.x = -0.76 + wave * 0.18
          te.mid.rotation.x = -0.52 + Math.sin(t * 12 - i - 0.8) * 0.22
          te.tip.rotation.x = Math.sin(t * 14 - i * 0.85 - 1.6) * 0.36
        }
      }

      // Crown-to-tentacle crimson lightning tethers active during Collapse & Cataclysm
      cataclysmFx.visible = !isBlink
      let ptr = 0
      const crownY = overlordRig.position.y + 1.56
      for (let i = 0; i < 6; i++) {
        const ang = tentacles[i].ang + t * (isCollapse ? 1.0 : 2.0)
        const targetR = isCollapse ? 1.45 : 2.35
        const targetY = isCollapse ? 0.78 : 0.42
        let px = overlordRig.position.x + Math.cos(ang) * 0.42
        let py = crownY
        let pz = Math.sin(ang) * 0.42
        for (let seg = 0; seg < tetherSegs; seg++) {
          const frac = (seg + 1) / tetherSegs
          const jx = Math.sin(t * 45 + i * 11 + seg * 7) * 0.20 * Math.sin(frac * Math.PI)
          const jy = Math.cos(t * 51 + i * 13 + seg * 5) * 0.16 * Math.sin(frac * Math.PI)
          const jz = Math.sin(t * 39 + i * 17 + seg * 9) * 0.20 * Math.sin(frac * Math.PI)
          const nx = THREE.MathUtils.lerp(overlordRig.position.x + Math.cos(ang) * 0.42, Math.cos(ang) * targetR, frac) + jx
          const ny = Math.max(0.10, THREE.MathUtils.lerp(crownY, targetY, frac) + jy)
          const nz = THREE.MathUtils.lerp(Math.sin(ang) * 0.42, Math.sin(ang) * targetR, frac) + jz
          tetherPos[ptr++] = px; tetherPos[ptr++] = py; tetherPos[ptr++] = pz
          tetherPos[ptr++] = nx; tetherPos[ptr++] = ny; tetherPos[ptr++] = nz
          px = nx; py = ny; pz = nz
        }
      }
      ;(tetherGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true

      particles.material.size = blastP > 0 ? 0.25 : 0.18
      for (let i = 0; i < particles.count; i++) {
        const s0 = particles.seeds[i * 4]
        const s1 = particles.seeds[i * 4 + 1]
        const s2 = particles.seeds[i * 4 + 2]
        if (blastP === 0) {
          const p = (t * 1.6 + s0) % 1
          const r = THREE.MathUtils.lerp(2.4, 0.38, p)
          const ang = s1 * Math.PI * 2 + p * 5.2
          const y = 0.14 + p * (crownY - 0.1)
          const c = i % 3 === 0 ? colCyan : colCrimson
          particles.setParticle(i, Math.cos(ang) * r, y, Math.sin(ang) * r, c.r, c.g, c.b)
        } else {
          const p = (blastP + s0 * 0.25) % 1
          const theta = s1 * Math.PI * 2
          const phi = (s2 - 0.5) * Math.PI * 0.9
          const r = 0.5 + p * 3.1
          const y = Math.max(0.12, overlordRig.position.y + 0.72 + Math.sin(phi) * r * 0.7)
          const fade = 1 - p * 0.78
          const c = i % 2 === 0 ? colCrimson : colCyan
          particles.setParticle(i, Math.cos(theta) * Math.cos(phi) * r, y, Math.sin(theta) * Math.cos(phi) * r, c.r * fade, c.g * fade, c.b * fade)
        }
      }
      particles.commit()
      return
    }

    const fast = mode === 'dash' || mode === 'attack' || mode === 'slam'
    const spd = fast ? 9.2 : mode === 'still' ? 2.0 : 4.6
    overlordRig.position.y = mode === 'staggered' ? BASE_Y - 0.24 : BASE_Y + Math.sin(t * spd * 0.65) * 0.07
    overlordRig.rotation.x = mode === 'telegraph' ? -0.18 : mode === 'staggered' ? 0.24 : fast ? 0.12 : 0.03
    overlordRig.rotation.y = Math.sin(t * spd * 0.45) * 0.09

    for (const arm of battleArms) {
      const sw = Math.sin(t * spd + arm.side)
      arm.shoulder.rotation.set(
        mode === 'telegraph' ? -0.45 : fast ? 0.26 * sw : -0.06 + sw * 0.08,
        arm.side * 0.14,
        arm.side * (0.06 + sw * 0.05),
      )
      arm.forearm.rotation.set(-0.14 + sw * 0.10, -arm.side * 0.08, 0)
    }

    for (let i = 0; i < tentacles.length; i++) {
      const te = tentacles[i]
      const ph = i * 0.85
      te.base.rotation.x = Math.sin(t * spd - ph) * 0.16
      te.mid.rotation.x = Math.sin(t * spd - ph - 0.85) * 0.22
      te.tip.rotation.x = Math.sin(t * spd - ph - 1.7) * 0.34
    }

    particles.material.size = mode === 'still' ? 0.09 : 0.13
    updateAmbientParticles(particles, t, BASE_Y + 0.45, 1.45, colCrimson, colCyan, rageIntensity * (mode === 'still' ? 0.45 : 0.80), mode)
  }

  function style(options: RageBossStyle) {
    if (options.body) {
      matSkullCrimson.color.set(options.body)
      matUnderFlesh.color.set(options.body).multiplyScalar(0.50)
    }
    if (options.armor) matGunmetal.color.set(options.armor)
    if (options.accent) {
      matGlowCrimson.color.set(options.accent)
      matGlowCrimson.emissive.set(options.accent)
      matNeonRedAura.color.set(options.accent)
      colCrimson.set(options.accent)
    }
    if (typeof options.rageIntensity === 'number') rageIntensity = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    if (typeof options.wire === 'boolean') {
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.wireframe = options.wire!
      })
    }
  }

  pose('swim', 0)
  return { id: 'rage_gurtorg', mapLevel: 14, name: RAGE_BOSS_SPECS.rage_gurtorg.name, root, pose, style }
}

// ===========================================================================
// UNIFIED PHASE-2 OVERDRIVE WRAPPER & FACTORY FOR MAP 8–14 BOSSES
// ===========================================================================
function attachPhase2Overdrive(inst: RageBossInstance): RageBossInstance {
  const spec = RAGE_BOSS_SPECS[inst.id]
  const themeColor = new THREE.Color(spec.themeHex)
  const wrapper = new THREE.Group()
  wrapper.name = `${inst.root.name}_phase2_wrapper`
  wrapper.add(inst.root)

  // Cache base emissive of body/armor materials & base sprite scales for clean Phase-1 <-> Phase-2 toggle
  const matCache: { mat: THREE.MeshStandardMaterial; baseEmissive: THREE.Color; baseIntensity: number }[] = []
  const seenMats = new Set<THREE.Material>()
  const spriteCache: { sprite: THREE.Sprite; sx: number; sy: number }[] = []
  inst.root.traverse(o => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && !seenMats.has(o.material)) {
      seenMats.add(o.material)
      if (o.material.emissiveIntensity < 1.2) {
        matCache.push({
          mat: o.material,
          baseEmissive: o.material.emissive.clone(),
          baseIntensity: o.material.emissiveIntensity,
        })
      }
    } else if (o instanceof THREE.Sprite) {
      spriteCache.push({ sprite: o, sx: o.scale.x, sy: o.scale.y })
    }
  })

  // Body-attached Phase-2 Overdrive Aura (zero floor ring — never clashes with vfx.ts!)
  const auraGroup = new THREE.Group()
  auraGroup.name = 'Phase2OverdriveAura'
  auraGroup.visible = false
  const centerY = inst.id === 'rage_gurtorg' ? 1.55 : inst.id === 'rage_penyorg' ? 0.92 : 1.18
  const radius = inst.id === 'rage_gurtorg' ? 1.42 : inst.id === 'rage_mantorg' ? 1.55 : 1.25
  auraGroup.position.y = centerY

  const ringMatA = new THREE.MeshBasicMaterial({
    color: themeColor,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const ringMatB = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.036, 8, 36), ringMatA)
  ringA.rotation.set(Math.PI * 0.36, 0, 0.32)
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.84, 0.026, 8, 32), ringMatB)
  ringB.rotation.set(-Math.PI * 0.34, 0.4, -0.38)
  auraGroup.add(ringA, ringB)

  const shardGroup = new THREE.Group()
  const shardMat = new THREE.MeshBasicMaterial({
    color: themeColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const shards: THREE.Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(OCT_LOW, shardMat)
    m.scale.set(0.09, 0.24, 0.09)
    shardGroup.add(m)
    shards.push(m)
  }
  auraGroup.add(shardGroup)
  wrapper.add(auraGroup)

  let currentRage = 0
  const tmpColor = new THREE.Color()

  function pose(mode: BossPoseMode | string, time: number) {
    inst.pose(mode, time)
    const isTransform =
      mode === 'rage_transform' || mode === 'phase2' || mode === 'enrage' || mode === 'fase2'
    const isPhase2 = isTransform || currentRage >= 0.8

    if (isTransform) {
      const surge = 1.06 + Math.sin(time * 14) * 0.035
      inst.root.position.set(
        Math.sin(time * 28) * 0.025,
        0.26 + Math.sin(time * 9) * 0.07,
        Math.cos(time * 24) * 0.02,
      )
      inst.root.rotation.set(-0.20 + Math.sin(time * 12) * 0.04, Math.sin(time * 4.5) * 0.14, Math.sin(time * 18) * 0.04)
      inst.root.scale.setScalar(surge)
    } else {
      inst.root.position.set(0, 0, 0)
      inst.root.rotation.set(0, 0, 0)
      inst.root.scale.setScalar(1)
    }

    auraGroup.visible = isPhase2
    if (isPhase2) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 10)
      auraGroup.position.y = centerY + (isTransform ? 0.26 : 0)
      ringA.rotation.z = time * (isTransform ? 3.2 : 1.6)
      ringA.rotation.y = time * 1.4
      ringB.rotation.z = -time * (isTransform ? 3.8 : 2.0)
      ringB.rotation.x = -Math.PI * 0.34 + Math.sin(time * 2.5) * 0.18
      ringMatA.opacity = isTransform ? 0.62 + pulse * 0.32 : 0.34 + pulse * 0.20
      ringMatB.opacity = isTransform ? 0.48 + pulse * 0.28 : 0.22 + pulse * 0.14
      shardMat.opacity = isTransform ? 0.72 + pulse * 0.25 : 0.45 + pulse * 0.20
      const orbitR = radius * (isTransform ? 1.12 + pulse * 0.12 : 1.02)
      for (let i = 0; i < shards.length; i++) {
        const a = time * (isTransform ? 3.6 : 1.9) + (i / shards.length) * Math.PI * 2
        shards[i].position.set(Math.cos(a) * orbitR, Math.sin(time * 6 + i * 1.5) * 0.26, Math.sin(a) * orbitR)
        shards[i].rotation.y = -a
      }
    }

    // Armor/body overclock emissive tint (clearly visible even without HDR bloom!)
    const tintAmt = isTransform ? 0.44 + Math.sin(time * 10) * 0.14 : isPhase2 ? 0.22 : 0
    for (const c of matCache) {
      if (tintAmt > 0) {
        tmpColor.copy(c.baseEmissive).lerp(themeColor, isTransform ? 0.85 : 0.55)
        c.mat.emissive.copy(tmpColor)
        c.mat.emissiveIntensity = Math.max(c.baseIntensity, tintAmt)
      } else {
        c.mat.emissive.copy(c.baseEmissive)
        c.mat.emissiveIntensity = c.baseIntensity
      }
    }

    // Expand bloom sprites noticeably in Phase-2
    const spMult = isTransform ? 1.55 + Math.sin(time * 12) * 0.18 : isPhase2 ? 1.22 : 1.0
    for (const s of spriteCache) {
      s.sprite.scale.set(s.sx * spMult, s.sy * spMult, 1)
    }
  }

  function style(options: RageBossStyle) {
    inst.style(options)
    if (options.accent) {
      themeColor.set(options.accent)
      ringMatA.color.copy(themeColor)
      shardMat.color.copy(themeColor)
    }
    if (typeof options.rageIntensity === 'number') {
      currentRage = THREE.MathUtils.clamp(options.rageIntensity, 0, 1)
    }
  }

  return { ...inst, root: wrapper, pose, style }
}

export function createRageBoss(id: RageBossId): RageBossInstance {
  let inst: RageBossInstance
  switch (id) {
    case 'rage_badorg':
      inst = createRageBadorg()
      break
    case 'rage_koiorg':
      inst = createRageKoiorg()
      break
    case 'rage_keporg':
      inst = createRageKeporg()
      break
    case 'rage_storg':
      inst = createRageStorg()
      break
    case 'rage_penyorg':
      inst = createRagePenyorg()
      break
    case 'rage_mantorg':
      inst = createRageMantorg()
      break
    case 'rage_gurtorg':
      inst = createRageGurtorg()
      break
  }
  return attachPhase2Overdrive(inst)
}
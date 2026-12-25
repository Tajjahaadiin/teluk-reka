import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { MapArenaTheme } from './types.ts'

export const MAP_ARENA_THEMES: readonly MapArenaTheme[] = [
  { mapLevel: 1, skyTop: 0x6fd4f2, skyHorizon: 0xcff2f8, fogColor: 0xcff2f8, seaColor: 0x1ca3b8, ringEmissive: 0xff7b42, torchColor: 0xff9248, ambientParticleMode: 'spray' },
  { mapLevel: 2, skyTop: 0xe69868, skyHorizon: 0xf5c89e, fogColor: 0xf5c89e, seaColor: 0x2a8aa0, ringEmissive: 0xffc845, torchColor: 0xffc845, ambientParticleMode: 'gold_petals' },
  { mapLevel: 3, skyTop: 0x6a869e, skyHorizon: 0xb4cadb, fogColor: 0xb4cadb, seaColor: 0x246778, ringEmissive: 0xff5263, torchColor: 0xff5a45, ambientParticleMode: 'steam' },
  { mapLevel: 4, skyTop: 0x4f4482, skyHorizon: 0x8d7db8, fogColor: 0x8d7db8, seaColor: 0x2a3d72, ringEmissive: 0xc06bff, torchColor: 0xd07bff, ambientParticleMode: 'prism_up' },
  { mapLevel: 5, skyTop: 0x2d627a, skyHorizon: 0x6ca2b8, fogColor: 0x6ca2b8, seaColor: 0x177c72, ringEmissive: 0x3ef2a8, torchColor: 0x3ef2a8, ambientParticleMode: 'steam' },
  { mapLevel: 6, skyTop: 0x111c36, skyHorizon: 0x263b5e, fogColor: 0x263b5e, seaColor: 0x102845, ringEmissive: 0x4de8ff, torchColor: 0x4de8ff, ambientParticleMode: 'mist' },
  { mapLevel: 7, skyTop: 0x1e0e26, skyHorizon: 0x3b223e, fogColor: 0x3b223e, seaColor: 0x28122b, ringEmissive: 0xff3b5c, torchColor: 0xff3b5c, ambientParticleMode: 'embers' },
  { mapLevel: 8, skyTop: 0x3a120e, skyHorizon: 0x6b2c20, fogColor: 0x6b2c20, seaColor: 0x4d1d18, ringEmissive: 0xff5a26, torchColor: 0xff5a26, ambientParticleMode: 'ash' },
  { mapLevel: 9, skyTop: 0x2c200b, skyHorizon: 0x5c441c, fogColor: 0x5c441c, seaColor: 0x382c16, ringEmissive: 0xffc436, torchColor: 0xffd24c, ambientParticleMode: 'gold_petals' },
  { mapLevel: 10, skyTop: 0x290c12, skyHorizon: 0x54202b, fogColor: 0x54202b, seaColor: 0x421518, ringEmissive: 0xff364d, torchColor: 0xff4526, ambientParticleMode: 'embers' },
  { mapLevel: 11, skyTop: 0x150a26, skyHorizon: 0x38205c, fogColor: 0x38205c, seaColor: 0x1d123b, ringEmissive: 0xb84dff, torchColor: 0xc06bff, ambientParticleMode: 'prism_up' },
  { mapLevel: 12, skyTop: 0x09211e, skyHorizon: 0x184c45, fogColor: 0x184c45, seaColor: 0x0c3d36, ringEmissive: 0x25ff96, torchColor: 0x25ff96, ambientParticleMode: 'steam' },
  { mapLevel: 13, skyTop: 0x060e1c, skyHorizon: 0x132642, fogColor: 0x132642, seaColor: 0x0a1c34, ringEmissive: 0x2ee6ff, torchColor: 0x2ee6ff, ambientParticleMode: 'mist' },
  { mapLevel: 14, skyTop: 0x14040c, skyHorizon: 0x330d20, fogColor: 0x330d20, seaColor: 0x2b0a18, ringEmissive: 0xff224b, torchColor: 0xff224b, ambientParticleMode: 'embers' },
]

export const ARENA_RADIUS = 21.5
export const ARENA_SHORE_RADIUS = 25.5
export const ARENA_SEA_LEVEL = -0.26

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Organic shoreline radius variation around the single circular island. */
export function arenaShoreRadiusAt(x: number, z: number): number {
  const angle = Math.atan2(z, x)
  return (
    ARENA_RADIUS +
    0.85 * Math.sin(angle * 3 + 0.4) +
    0.55 * Math.cos(angle * 5 - 0.8) +
    0.3 * Math.sin(angle * 7 + 1.2)
  )
}

/** Signed distance inward from the walkable shoreline (> 0 is dry arena land). */
export function arenaShoreDistance(x: number, z: number): number {
  const r = Math.hypot(x, z)
  return arenaShoreRadiusAt(x, z) - r
}

/** Continuous ground height of the clean single-island boss arena. */
export function arenaHeight(x: number, z: number): number {
  const d = arenaShoreDistance(x, z)
  if (d >= 2.6) {
    // Nearly flat combat plateau with very subtle organic undulation (<= 0.06m)
    return 0.03 * Math.sin(x * 0.22) * Math.cos(z * 0.22)
  }
  if (d >= 0) {
    const t = smoothstep(0, 2.6, d)
    return -0.22 * (1 - t) + 0.03 * Math.sin(x * 0.22) * Math.cos(z * 0.22) * t
  }
  return Math.max(-1.65, -0.22 + d * 0.34)
}

/** True when [x, z] is inside the walkable dry island arena. */
export function arenaWalkable(x: number, z: number, margin = 0.55): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false
  return arenaShoreDistance(x, z) >= margin
}

/** Clamps any world coordinate safely inside the walkable island arena. */
export function clampToArena(x: number, z: number, margin = 0.75): [number, number] {
  const fx = Number.isFinite(x) ? x : 0
  const fz = Number.isFinite(z) ? z : 0
  const maxR = Math.max(2, arenaShoreRadiusAt(fx, fz) - margin)
  const r = Math.hypot(fx, fz)
  if (r <= maxR || r < 1e-6) return [fx, fz]
  const s = maxR / r
  return [fx * s, fz * s]
}

export interface ArenaScene {
  root: THREE.Group
  ground: THREE.Mesh
  update: (time: number) => void
  setTheme: (accentHex: number, enraged: boolean, mapLevel?: number) => void
}

const DEFAULT_ACCENT = 0x3ef2d6

function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Normalizes a geometry part, applies an optional transform, and writes per-vertex RGB colors. */
function pushColoredPart(
  parts: THREE.BufferGeometry[],
  shape: THREE.BufferGeometry,
  colorAt: (x: number, y: number, z: number, ny: number, out: THREE.Color) => void,
  matrix?: THREE.Matrix4,
) {
  const g = shape.index ? shape.toNonIndexed() : shape.clone()
  if (matrix) g.applyMatrix4(matrix)
  g.deleteAttribute('uv')
  if (!g.getAttribute('normal')) g.computeVertexNormals()

  const pos = g.getAttribute('position')
  const norm = g.getAttribute('normal')
  const colors = new Float32Array(pos.count * 3)
  const tmp = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    colorAt(pos.getX(i), pos.getY(i), pos.getZ(i), norm.getY(i), tmp)
    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  parts.push(g)
}

function bakeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  if (!merged) throw new Error('Failed to merge arena geometry parts.')
  return merged
}

/** Builds shared stone/brass coastal pedestal + carved pillar geometry (base at y = 0). */
function createPillarGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const stoneDark = new THREE.Color(0x52636e)
  const stoneMid = new THREE.Color(0x7d8b8f)
  const stoneLight = new THREE.Color(0xb8b6a6)
  const brass = new THREE.Color(0xd8a846)
  const m = new THREE.Matrix4()

  const solid = (c: THREE.Color) => (_x: number, _y: number, _z: number, _ny: number, out: THREE.Color) => {
    out.copy(c)
  }

  // Stepped octagonal stone pedestal
  pushColoredPart(parts, new THREE.CylinderGeometry(0.58, 0.66, 0.42, 8), solid(stoneDark), m.makeTranslation(0, 0.21, 0))
  pushColoredPart(parts, new THREE.CylinderGeometry(0.46, 0.56, 0.3, 8), solid(stoneMid), m.makeTranslation(0, 0.57, 0))
  // Brass pedestal collar
  pushColoredPart(parts, new THREE.CylinderGeometry(0.49, 0.49, 0.09, 12), solid(brass), m.makeTranslation(0, 0.75, 0))
  // Tapered carved stone shaft + subtle middle ring
  pushColoredPart(parts, new THREE.CylinderGeometry(0.28, 0.38, 1.55, 8), solid(stoneLight), m.makeTranslation(0, 1.56, 0))
  pushColoredPart(parts, new THREE.TorusGeometry(0.34, 0.045, 6, 12).rotateX(Math.PI / 2), solid(brass), m.makeTranslation(0, 1.6, 0))
  // Flared stone capital & brass lantern crown
  pushColoredPart(parts, new THREE.CylinderGeometry(0.44, 0.3, 0.28, 8), solid(stoneMid), m.makeTranslation(0, 2.46, 0))
  pushColoredPart(parts, new THREE.CylinderGeometry(0.46, 0.46, 0.07, 12), solid(brass), m.makeTranslation(0, 2.63, 0))

  // 4 small brass cradle fins framing the floating crystal
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    m.makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0.28, 2.86, 0))
    pushColoredPart(parts, new THREE.BoxGeometry(0.06, 0.38, 0.06), solid(brass), m)
  }

  return bakeParts(parts)
}

/** Builds distant horizon karst archipelago islands (radius 58..92m) in 1 merged vertex-colored mesh. */
function createKarstIslandsMesh(): THREE.Mesh {
  const rand = seededRandom(202604)
  const parts: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const posVec = new THREE.Vector3()
  const scaleVec = new THREE.Vector3()

  const wetBase = new THREE.Color(0x4b6a75)
  const sandShore = new THREE.Color(0xd9c293)
  const rockLow = new THREE.Color(0x6d7f84)
  const rockHigh = new THREE.Color(0xb8b5a2)
  const foliageDark = new THREE.Color(0x2a7a56)
  const foliageBright = new THREE.Color(0x52b565)

  const islandCount = 12
  for (let i = 0; i < islandCount; i++) {
    const baseAngle = (i / islandCount) * Math.PI * 2 + (rand() - 0.5) * 0.24
    const dist = 60 + rand() * 30 // 60..90m (inside 58..92m horizon band)
    const cx = Math.cos(baseAngle) * dist
    const cz = Math.sin(baseAngle) * dist
    const footprint = 3.2 + rand() * 3.8

    // Sandy/rocky shoal skirt submerged into sea level
    m.compose(
      posVec.set(cx, ARENA_SEA_LEVEL + 0.15, cz),
      q.setFromEuler(euler.set(0, rand() * Math.PI * 2, 0)),
      scaleVec.set(footprint, 1, footprint * (0.75 + rand() * 0.45)),
    )
    pushColoredPart(
      parts,
      new THREE.CylinderGeometry(0.78, 1.15, 1.3, 9),
      (_x, y, _z, ny, out) => {
        out.copy(y < ARENA_SEA_LEVEL + 0.15 ? wetBase : sandShore)
        if (ny > 0.65) out.lerp(sandShore, 0.5)
      },
      m,
    )

    // 2 to 4 craggy karst spires per island
    const spireCount = 2 + Math.floor(rand() * 3)
    for (let s = 0; s < spireCount; s++) {
      const sa = rand() * Math.PI * 2
      const sr = s === 0 ? 0 : footprint * (0.28 + rand() * 0.35)
      const sx = cx + Math.cos(sa) * sr
      const sz = cz + Math.sin(sa) * sr
      const height = (s === 0 ? 8.5 : 4.2) + rand() * 7.5
      const rad = (s === 0 ? 2.1 : 1.2) + rand() * 1.4
      const spireBaseY = ARENA_SEA_LEVEL + 0.2

      m.compose(
        posVec.set(sx, spireBaseY + height * 0.45, sz),
        q.setFromEuler(euler.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14)),
        scaleVec.set(rad, height, rad * (0.78 + rand() * 0.42)),
      )
      pushColoredPart(
        parts,
        new THREE.CylinderGeometry(0.42, 0.96, 1, 7),
        (_x, y, _z, ny, out) => {
          const hNorm = Math.max(0, Math.min(1, (y - spireBaseY) / height))
          out.copy(rockLow).lerp(rockHigh, hNorm * 0.85)
          if (y < ARENA_SEA_LEVEL + 1.0) out.lerp(wetBase, 0.55)
          if (ny > 0.55 && hNorm > 0.72) out.lerp(foliageDark, 0.7)
        },
        m,
      )

      // Lush tropical foliage cap perched on karst peak
      const capY = spireBaseY + height * 0.94
      const capR = rad * (0.65 + rand() * 0.28)
      m.compose(
        posVec.set(sx, capY, sz),
        q.setFromEuler(euler.set(0, rand() * Math.PI * 2, 0)),
        scaleVec.set(capR, capR * 0.65, capR * 0.92),
      )
      pushColoredPart(
        parts,
        new THREE.DodecahedronGeometry(1, 0),
        (_x, _y, _z, ny, out) => {
          out.copy(foliageDark).lerp(foliageBright, Math.max(0, ny * 0.75 + 0.25))
        },
        m,
      )
    }
  }

  const mesh = new THREE.Mesh(
    bakeParts(parts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03 }),
  )
  mesh.name = 'HorizonKarstIslands'
  mesh.userData.noOcclude = true
  return mesh
}

/** Builds distant horizon fluffy clouds (radius 58..92m) in 1 merged vertex-colored mesh. */
function createCloudsMesh(): THREE.Mesh {
  const rand = seededRandom(88421)
  const parts: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const posVec = new THREE.Vector3()
  const scaleVec = new THREE.Vector3()

  const cloudTop = new THREE.Color(0xfffef7)
  const cloudBottom = new THREE.Color(0xcdebf5)

  const clusterCount = 11
  for (let i = 0; i < clusterCount; i++) {
    const angle = (i / clusterCount) * Math.PI * 2 + (rand() - 0.5) * 0.25
    const dist = 62 + rand() * 28 // 62..90m
    const baseY = 14 + rand() * 11
    const cx = Math.cos(angle) * dist
    const cz = Math.sin(angle) * dist
    const tangentX = -Math.sin(angle)
    const tangentZ = Math.cos(angle)

    const puffCount = 4 + Math.floor(rand() * 3)
    for (let p = 0; p < puffCount; p++) {
      const along = (p - (puffCount - 1) * 0.5) * (2.6 + rand() * 1.1)
      const px = cx + tangentX * along + (rand() - 0.5) * 1.4
      const pz = cz + tangentZ * along + (rand() - 0.5) * 1.4
      const py = baseY + (1 - Math.abs(along) * 0.08) * (rand() * 1.4)
      const rx = 2.4 + rand() * 2.1
      const ry = 1.4 + rand() * 1.1

      m.compose(
        posVec.set(px, py, pz),
        q.setFromEuler(euler.set(0, angle, 0)),
        scaleVec.set(rx, ry, rx * 0.85),
      )
      pushColoredPart(
        parts,
        new THREE.SphereGeometry(1, 10, 7),
        (_x, _y, _z, ny, out) => {
          const t = Math.max(0, Math.min(1, ny * 0.5 + 0.55))
          out.copy(cloudBottom).lerp(cloudTop, t)
        },
        m,
      )
    }
  }

  const mesh = new THREE.Mesh(
    bakeParts(parts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 }),
  )
  mesh.name = 'HorizonClouds'
  mesh.userData.noOcclude = true
  return mesh
}

/** Creates a soft radial glow texture for ambient atmospheric particles without DOM dependency. */
function createParticleTexture(): THREE.DataTexture {
  const size = 32
  const data = new Uint8Array(size * size * 4)
  const half = (size - 1) * 0.5
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half
      const dy = (y - half) / half
      const d = Math.min(1, Math.hypot(dx, dy))
      const falloff = (1 - d) * (1 - d)
      const idx = (y * size + x) * 4
      data[idx] = 255
      data[idx + 1] = 255
      data[idx + 2] = 255
      data[idx + 3] = Math.round(falloff * 255)
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.needsUpdate = true
  return tex
}

/** Builds the clean single-island boss arena mesh + animated ocean surround. */
export function createArenaMesh(): ArenaScene {
  const root = new THREE.Group()
  root.name = 'BossArena'

  // 1. Single organic island terrain mesh (vertex-colored sand + subtle stone ring + beach)
  const segments = 96
  const size = 64
  const geo = new THREE.PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)

  const warmSand = new THREE.Color(0xf2ca8b)
  const lightSand = new THREE.Color(0xffe7b8)
  const wetSand = new THREE.Color(0xc58d60)
  const grassEdge = new THREE.Color(0x8bc354)
  const deepFloor = new THREE.Color(0x166d7e)
  const ringStone = new THREE.Color(0xd7c7a8)
  const tmp = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const d = arenaShoreDistance(x, z)
    const y = arenaHeight(x, z)
    pos.setY(i, y)

    const r = Math.hypot(x, z)
    const ripple = 0.5 + 0.5 * Math.sin(x * 0.55 + Math.sin(z * 0.4)) * Math.cos(z * 0.5 - x * 0.25)
    tmp.copy(warmSand).lerp(lightSand, ripple * 0.55)
    // Subtle grassy ring near outer perimeter, clean sand arena inside
    const outerGrass = smoothstep(13.5, 17.5, r) * smoothstep(1.2, 3.8, d)
    tmp.lerp(grassEdge, outerGrass * 0.52)
    // Subtle carved arena center circle for spatial readability
    const centerRing = Math.exp(-Math.pow((r - 12.5) / 0.55, 2))
    tmp.lerp(ringStone, centerRing * 0.45)
    // Wet shore & sea floor
    tmp.lerp(wetSand, 1 - smoothstep(0.1, 2.2, d))
    tmp.lerp(deepFloor, 1 - smoothstep(-2.4, -0.15, d))

    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()

  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.02 }),
  )
  ground.receiveShadow = true
  ground.userData.noOcclude = true
  root.add(ground)

  // 2. Clean animated ocean surface surrounding the arena (32x32 keeps CPU wave update lightweight)
  const seaGeo = new THREE.PlaneGeometry(240, 240, 32, 32)
  seaGeo.rotateX(-Math.PI / 2)
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x1ca3b8,
    roughness: 0.28,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  })
  const seaMesh = new THREE.Mesh(seaGeo, seaMat)
  seaMesh.position.y = ARENA_SEA_LEVEL
  seaMesh.receiveShadow = true
  seaMesh.userData.noOcclude = true
  root.add(seaMesh)

  // Subtle shoreline foam ring following the organic island perimeter
  const foamPoints: THREE.Vector3[] = []
  const foamSegs = 96
  for (let i = 0; i <= foamSegs; i++) {
    const a = (i / foamSegs) * Math.PI * 2
    const rx = Math.cos(a)
    const rz = Math.sin(a)
    const rad = arenaShoreRadiusAt(rx, rz) + 0.55
    foamPoints.push(new THREE.Vector3(rx * rad, ARENA_SEA_LEVEL + 0.05, rz * rad))
  }
  const foamGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(foamPoints, true), 96, 0.24, 5, true)
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xe8fbff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  })
  const foamMesh = new THREE.Mesh(foamGeo, foamMat)
  foamMesh.userData.noOcclude = true
  root.add(foamMesh)

  // 3. 6 Perimeter Coastal Arena Pillars + floating energy crystals (2 instanced draw calls)
  const pillarCount = 6
  const pillarGeo = createPillarGeometry()
  const pillarMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.18 })
  const pillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount)
  pillarMesh.castShadow = true
  pillarMesh.receiveShadow = true
  pillarMesh.userData.noOcclude = true

  const crystalGeo = new THREE.OctahedronGeometry(0.32, 0)
  crystalGeo.scale(0.85, 1.35, 0.85)
  const crystalMat = new THREE.MeshStandardMaterial({
    color: DEFAULT_ACCENT,
    emissive: DEFAULT_ACCENT,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.15,
  })
  const crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, pillarCount)
  crystalMesh.frustumCulled = false
  crystalMesh.userData.noOcclude = true

  const pillarPositions: Array<{ x: number; baseY: number; z: number; angle: number }> = []
  const instMatrix = new THREE.Matrix4()
  const instQuat = new THREE.Quaternion()
  const instEuler = new THREE.Euler()
  const instPos = new THREE.Vector3()
  const instScale = new THREE.Vector3(1, 1, 1)

  for (let i = 0; i < pillarCount; i++) {
    const angle = (i * Math.PI) / 3
    const rx = Math.cos(angle)
    const rz = Math.sin(angle)
    // Stay strictly outside walkable shoreline (>= 22.8m and clear of shore)
    const r = Math.max(22.8, arenaShoreRadiusAt(rx, rz) + 0.85)
    const x = rx * r
    const z = rz * r
    const baseY = Math.min(ARENA_SEA_LEVEL - 0.18, arenaHeight(x, z) - 0.12)
    pillarPositions.push({ x, baseY, z, angle })

    instMatrix.compose(
      instPos.set(x, baseY, z),
      instQuat.setFromEuler(instEuler.set(0, -angle, 0)),
      instScale,
    )
    pillarMesh.setMatrixAt(i, instMatrix)
  }
  pillarMesh.instanceMatrix.needsUpdate = true
  pillarMesh.computeBoundingSphere()
  root.add(pillarMesh, crystalMesh)

  // 4. Glowing Embedded Arena Rune Ring at radius = 12.5m
  const runeRingGeo = new THREE.RingGeometry(12.35, 12.65, 72)
  runeRingGeo.rotateX(-Math.PI / 2)
  const runeRingMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_ACCENT,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat)
  runeRing.position.y = 0.045
  runeRing.userData.noOcclude = true
  root.add(runeRing)

  // 5. Distant Horizon Karst Islands & Fluffy Clouds (2 merged draw calls)
  root.add(createKarstIslandsMesh(), createCloudsMesh())

  // 6. Ambient Atmospheric Particles (1 draw call, 90 drifting sea mist / ember particles)
  const particleCount = 90
  const particlePositions = new Float32Array(particleCount * 3)
  const particleHomeX = new Float32Array(particleCount)
  const particleHomeZ = new Float32Array(particleCount)
  const particlePhase = new Float32Array(particleCount)
  const particleSpeed = new Float32Array(particleCount)
  const pRand = seededRandom(51739)

  for (let i = 0; i < particleCount; i++) {
    const a = pRand() * Math.PI * 2
    const r = 2 + Math.sqrt(pRand()) * 21.5
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    particleHomeX[i] = x
    particleHomeZ[i] = z
    particlePhase[i] = pRand() * Math.PI * 2
    particleSpeed[i] = 0.35 + pRand() * 0.45
    particlePositions[i * 3] = x
    particlePositions[i * 3 + 1] = 0.25 + pRand() * 6.8
    particlePositions[i * 3 + 2] = z
  }
  const particleGeo = new THREE.BufferGeometry()
  const particlePosAttr = new THREE.BufferAttribute(particlePositions, 3)
  particleGeo.setAttribute('position', particlePosAttr)
  const particleMat = new THREE.PointsMaterial({
    color: DEFAULT_ACCENT,
    map: createParticleTexture(),
    size: 0.38,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  })
  const particles = new THREE.Points(particleGeo, particleMat)
  particles.name = 'ArenaAtmosphereParticles'
  particles.frustumCulled = false
  particles.userData.noOcclude = true
  root.add(particles)

  const baseSeaY = seaGeo.getAttribute('position')
  const seaOrigX = new Float32Array(baseSeaY.count)
  const seaOrigZ = new Float32Array(baseSeaY.count)
  for (let i = 0; i < baseSeaY.count; i++) {
    seaOrigX[i] = baseSeaY.getX(i)
    seaOrigZ[i] = baseSeaY.getZ(i)
  }

  let isEnraged = false
  let prevTime = -1
  let particleMode: MapArenaTheme['ambientParticleMode'] = 'spray'
  const themeColor = new THREE.Color(DEFAULT_ACCENT)

  function setTheme(accentHex: number, enraged: boolean, mapLevel?: number) {
    isEnraged = enraged
    const theme = mapLevel ? MAP_ARENA_THEMES[Math.max(0, Math.min(MAP_ARENA_THEMES.length - 1, mapLevel - 1))] : null
    themeColor.setHex(theme ? theme.ringEmissive : accentHex)
    crystalMat.color.setHex(theme ? theme.torchColor : accentHex)
    crystalMat.emissive.setHex(theme ? theme.torchColor : accentHex)
    crystalMat.emissiveIntensity = enraged ? 2.1 : 1.35
    runeRingMat.color.copy(themeColor)
    particleMat.color.copy(themeColor)
    particleMat.opacity = enraged ? 0.82 : 0.62
    particleMat.size = enraged ? 0.46 : 0.38
    if (theme) {
      seaMat.color.setHex(theme.seaColor)
      particleMode = theme.ambientParticleMode
    }
  }

  function update(time: number) {
    const dt = prevTime < 0 ? 0.016 : Math.min(0.1, Math.max(0, time - prevTime))
    prevTime = time

    foamMesh.position.y = Math.sin(time * 2.1) * 0.03
    foamMat.opacity = 0.5 + 0.16 * Math.sin(time * 2.4)
    for (let i = 0; i < baseSeaY.count; i++) {
      const x = seaOrigX[i]
      const z = seaOrigZ[i]
      const wave = Math.sin(x * 0.14 + time * 1.4) * 0.08 + Math.cos(z * 0.16 + time * 1.15) * 0.07
      baseSeaY.setY(i, wave)
    }
    baseSeaY.needsUpdate = true

    // Animate floating pillar crystals
    const crystalBobFreq = isEnraged ? 3.8 : 2.1
    const crystalSpinRate = isEnraged ? 1.8 : 0.85
    for (let i = 0; i < pillarCount; i++) {
      const p = pillarPositions[i]
      const bob = Math.sin(time * crystalBobFreq + i * 1.05) * 0.14
      instMatrix.compose(
        instPos.set(p.x, p.baseY + 3.12 + bob, p.z),
        instQuat.setFromEuler(instEuler.set(0, time * crystalSpinRate + i, 0)),
        instScale,
      )
      crystalMesh.setMatrixAt(i, instMatrix)
    }
    crystalMesh.instanceMatrix.needsUpdate = true

    // Pulse embedded rune ring
    if (isEnraged) {
      runeRingMat.opacity = 0.52 + 0.28 * Math.sin(time * 5.2)
    } else {
      runeRingMat.opacity = 0.32 + 0.08 * Math.sin(time * 1.8)
    }

    // Drift & rise ambient atmospheric particles per map theme
    const riseMult =
      (particleMode === 'prism_up' || particleMode === 'embers' ? 1.55 : particleMode === 'mist' ? 0.35 : 1.0) *
      (isEnraged ? 2.2 : 1.0)
    const swayAmp =
      (particleMode === 'gold_petals' || particleMode === 'ash' ? 1.35 : particleMode === 'mist' ? 1.65 : 0.6) *
      (isEnraged ? 1.35 : 1.0)
    const maxY = particleMode === 'mist' ? 2.6 : 7.2
    for (let i = 0; i < particleCount; i++) {
      const ph = particlePhase[i]
      let py = particlePositions[i * 3 + 1] + particleSpeed[i] * riseMult * dt
      if (py > maxY) py = 0.2 + ((py - 0.2) % (maxY - 0.2))
      particlePositions[i * 3] = particleHomeX[i] + Math.sin(time * 0.65 + ph) * swayAmp
      particlePositions[i * 3 + 1] = py
      particlePositions[i * 3 + 2] = particleHomeZ[i] + Math.cos(time * 0.58 + ph * 1.3) * swayAmp
    }
    particlePosAttr.needsUpdate = true
  }

  return { root, ground, update, setTheme }
}

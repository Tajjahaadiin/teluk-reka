import * as THREE from 'three'
import { arenaHeight, arenaShoreDistance } from '../arena.ts'
import { createLandMaterial, Land, type LandPictures } from './land.ts'
import type { Mood } from './moods.ts'
import { fbm3, seeded, sliceOf } from './shapes.ts'

const BLADES = 8
const TUFTS = 4200
/** The meadow is drawn in slices; those behind the camera are skipped. */
const SLICES = 12

/** One tuft: tapering blades that lean outwards, drawn with a handful of triangles. */
function tuft(): THREE.BufferGeometry {
  const random = seeded(9)
  const positions: number[] = []
  const sway: number[] = []
  const index: number[] = []
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + random() * 0.7
    const out = 0.05 + random() * 0.13
    const height = 0.5 + random() * 0.5
    const lean = 0.16 + random() * 0.34
    const width = 0.017 + random() * 0.012
    const start = positions.length / 3
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    for (let s = 0; s <= 2; s++) {
      const t = s / 2
      const bend = lean * t * t
      const x = dx * (out + bend)
      const z = dz * (out + bend)
      const y = height * t * (1 - 0.18 * t)
      const w = width * (1 - 0.7 * t * t)
      if (s < 2) {
        positions.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w)
        sway.push(t, b / BLADES, t, b / BLADES)
      } else {
        positions.push(x, y, z)
        sway.push(t, b / BLADES)
      }
    }
    index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
    index.push(start + 2, start + 3, start + 4)
  }
  // Blades are seen from both sides.
  index.push(...[...index].reverse())
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(positions.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 2))
  geometry.setIndex(index)
  return geometry
}

export interface Grass {
  root: THREE.Group
  setMood(mood: Mood): void
  /** The hero (0) and the boss (1) press the grass aside. */
  press(slot: 0 | 1, x: number, y: number, z: number, radius: number): void
  setShare(share: number): void
}

export function createGrass(pictures: LandPictures): Grass {
  const uniforms = {
    uPress: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] },
    uGrassRoot: { value: new THREE.Color() },
    uGrassTip: { value: new THREE.Color() },
    uGrassSun: { value: new THREE.Color() },
  }
  const material = createLandMaterial(Land.Grass, pictures, uniforms, { roughness: 0.92 })

  const random = seeded(2024)
  /** Place, direction and size of every tuft. */
  const slices: number[][] = Array.from({ length: SLICES }, () => [])
  let count = 0
  for (let tries = 0; tries < 60_000 && count < TUFTS; tries++) {
    const a = random() * Math.PI * 2
    const r = 12.6 + Math.sqrt(random()) * 8.9
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const shore = arenaShoreDistance(x, z)
    if (shore < 0.75) continue
    const patch = fbm3(x * 0.2 + 5, 0, z * 0.2, 3)
    const inside = THREE.MathUtils.smoothstep(r, 12.8, 16.4)
    const beach = THREE.MathUtils.smoothstep(shore, 0.75, 1.9)
    const chance = THREE.MathUtils.smoothstep(patch + inside * 0.16, 0.5, 0.66) * inside * beach
    if (random() > chance) continue
    const k = (0.5 + 0.5 * random()) * (0.62 + 0.5 * chance)
    slices[sliceOf(x, z, SLICES)].push(x, arenaHeight(x, z) - 0.015, z, random() * Math.PI * 2, k)
    count += 1
  }
  const root = new THREE.Group()
  root.name = 'GoldenGrass'
  const shape = tuft()
  const meadow = slices.filter(tufts => tufts.length > 0).map(tufts => {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.index = shape.index
    for (const name of ['position', 'normal', 'aSway']) geometry.setAttribute(name, shape.getAttribute(name))
    const planted = tufts.length / 5
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(tufts), 5)
    geometry.setAttribute('aTuft', new THREE.InterleavedBufferAttribute(data, 4, 0))
    geometry.setAttribute('aBulk', new THREE.InterleavedBufferAttribute(data, 1, 4))
    geometry.instanceCount = planted
    const spots = Array.from({ length: planted }, (_, i) => new THREE.Vector3().fromArray(tufts, i * 5))
    geometry.boundingSphere = new THREE.Sphere().setFromPoints(spots)
    // Half as much again as the longest blade, for the wind.
    geometry.boundingSphere.radius += 1.8
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'GrassSlice'
    mesh.receiveShadow = true
    mesh.userData.noOcclude = true
    root.add(mesh)
    return { geometry, planted }
  })

  return {
    root,
    setMood(mood) {
      uniforms.uGrassTip.value.setHex(mood.grass).multiplyScalar(1.45)
      uniforms.uGrassRoot.value.setHex(mood.grass).multiplyScalar(0.42)
      uniforms.uGrassSun.value.setHex(mood.sun).multiplyScalar(mood.sunPower * 0.24)
    },
    press(slot, x, y, z, radius) {
      uniforms.uPress.value[slot].set(x, z, Math.max(0, 1 - Math.max(0, y - arenaHeight(x, z)) * 1.2), radius)
    },
    setShare(share) {
      for (const { geometry, planted } of meadow) geometry.instanceCount = Math.round(planted * share)
    },
  }
}

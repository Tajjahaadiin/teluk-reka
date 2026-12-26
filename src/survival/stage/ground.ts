import * as THREE from 'three'
import { arenaHeight, arenaShoreDistance } from '../arena.ts'
import { createLandMaterial, Land, type LandPictures } from './land.ts'

const SPOKES = 176
/** Ring radii: wide steps on the flat plaza, short ones where the beach drops away. */
const RINGS = [
  0, 2, 4, 6, 8, 10, 12, 14, 15.5, 16.8, 17.8, 18.6, 19.3, 19.9, 20.5, 21.1, 21.7, 22.3, 22.9, 23.6, 24.4, 25.4, 27, 30,
]

function buildGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const shore: number[] = []
  const index: number[] = []
  const e = 0.12
  for (const radius of RINGS) {
    for (let s = 0; s <= SPOKES; s++) {
      const a = (s / SPOKES) * Math.PI * 2
      const x = Math.cos(a) * radius
      const z = Math.sin(a) * radius
      positions.push(x, arenaHeight(x, z), z)
      const dx = arenaHeight(x + e, z) - arenaHeight(x - e, z)
      const dz = arenaHeight(x, z + e) - arenaHeight(x, z - e)
      const length = Math.hypot(dx, 2 * e, dz)
      normals.push(-dx / length, (2 * e) / length, -dz / length)
      shore.push(arenaShoreDistance(x, z))
    }
  }
  const row = SPOKES + 1
  for (let r = 0; r < RINGS.length - 1; r++) {
    for (let s = 0; s < SPOKES; s++) {
      const a = r * row + s
      if (r > 0) index.push(a, a + 1, a + row)
      index.push(a + 1, a + row + 1, a + row)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1))
  geometry.setIndex(index)
  return geometry
}

export interface Ground {
  mesh: THREE.Mesh
  setColors(sand: number, stone: number, grass: number): void
  /** Accent colour of the inlay, its brightness and the share of rage. */
  setRing(color: THREE.Color, glow: number, rage: number): void
  /** Puts the soft dark spot under the feet of the hero; size 1 when they touch the ground, 0 for none. */
  stand(x: number, z: number, size: number): void
}

export function createGround(pictures: LandPictures): Ground {
  const uniforms = {
    uSandColor: { value: new THREE.Color() },
    uStoneColor: { value: new THREE.Color() },
    uSoil: { value: new THREE.Color() },
    uAccent: { value: new THREE.Color() },
    uRing: { value: new THREE.Vector2() },
    uFeet: { value: new THREE.Vector3() },
  }
  const material = createLandMaterial(Land.Ground, pictures, uniforms)
  const mesh = new THREE.Mesh(buildGeometry(), material)
  mesh.name = 'ArenaGround'
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.userData.noOcclude = true
  return {
    mesh,
    setColors(sand, stone, grass) {
      uniforms.uSandColor.value.setHex(sand)
      uniforms.uStoneColor.value.setHex(stone)
      uniforms.uSoil.value.setHex(grass).lerp(new THREE.Color(0x3a2c1c), 0.55)
    },
    setRing(color, glow, rage) {
      uniforms.uAccent.value.copy(color)
      uniforms.uRing.value.set(glow, rage)
    },
    stand(x, z, size) {
      uniforms.uFeet.value.set(x, z, size)
    },
  }
}

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Repeatable random numbers, so every visit shows the same coast. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function lattice(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise, 0..1. */
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = x - ix
  const fy = y - iy
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const uz = fz * fz * (3 - 2 * fz)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const row = (dy: number, dz: number) => mix(lattice(ix, iy + dy, iz + dz), lattice(ix + 1, iy + dy, iz + dz), ux)
  return mix(mix(row(0, 0), row(1, 0), uy), mix(row(0, 1), row(1, 1), uy), uz)
}

export function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x, y, z) * amp
    total += amp
    amp *= 0.5
    x = x * 2.03 + 11.3
    y = y * 2.03 + 5.7
    z = z * 2.03 + 3.1
  }
  return sum / total
}

/** Collects shapes with one tint each and merges them into a few meshes. */
export class ShapePile {
  /** Axis (x, z) and half width of the tall thing that the next shapes belong to; sight.ts thins it out as one. */
  home: readonly [number, number, number] | null = null
  private readonly parts: THREE.BufferGeometry[] = []
  private readonly homes: boolean

  constructor({ homes = false } = {}) {
    this.homes = homes
  }

  /** `shade` may darken single corners, for example the foot of a wall. */
  add(
    shape: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    matrix?: THREE.Matrix4,
    shade?: (x: number, y: number, z: number) => number,
  ) {
    const geometry = shape
    if (matrix) geometry.applyMatrix4(matrix)
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    const position = geometry.getAttribute('position')
    // Merging needs an index everywhere; corners that are shared are only worked out once.
    if (!geometry.index) geometry.setIndex(Array.from({ length: position.count }, (_, i) => i))
    const tint = new THREE.Color(color)
    const colors = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      const k = shade ? shade(position.getX(i), position.getY(i), position.getZ(i)) : 1
      colors[i * 3] = tint.r * k
      colors[i * 3 + 1] = tint.g * k
      colors[i * 3 + 2] = tint.b * k
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    if (this.homes) {
      const home = new Float32Array(position.count * 3)
      if (this.home) for (let i = 0; i < home.length; i++) home[i] = this.home[i % 3]
      geometry.setAttribute('aHome', new THREE.BufferAttribute(home, 3))
    }
    this.parts.push(geometry)
  }

  /**
   * One mesh per slice around the middle of the arena, so whatever stands behind
   * the camera is skipped as a whole.
   */
  merge(material: THREE.Material, name: string, slices: number): THREE.Mesh[] {
    const piles: THREE.BufferGeometry[][] = Array.from({ length: slices }, () => [])
    const middle = new THREE.Vector3()
    for (const part of this.parts) {
      part.computeBoundingBox()
      part.boundingBox!.getCenter(middle)
      piles[sliceOf(middle.x, middle.z, slices)].push(part)
    }
    const meshes: THREE.Mesh[] = []
    for (const pile of piles) {
      if (pile.length === 0) continue
      const merged = mergeGeometries(pile, false)
      if (!merged) throw new Error(`Failed to merge ${name}.`)
      const mesh = new THREE.Mesh(merged, material)
      mesh.name = name
      mesh.userData.noOcclude = true
      meshes.push(mesh)
    }
    for (const part of this.parts) part.dispose()
    return meshes
  }
}

/** Which slice around the arena a place belongs to. */
export function sliceOf(x: number, z: number, slices: number): number {
  return Math.min(slices - 1, Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * slices))
}

const matrix = new THREE.Matrix4()
const quaternion = new THREE.Quaternion()
const euler = new THREE.Euler()
const from = new THREE.Vector3()
const size = new THREE.Vector3()

/** Position, rotation (radians, XYZ) and scale in one matrix. */
export function placed(
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  return matrix.compose(from.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz)).clone()
}

/** A block of stone with chipped corners. */
export function block(width: number, height: number, depth: number, seed: number, chip = 0.05): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth, 4, 3, 3)
  const position = geometry.getAttribute('position')
  const smallest = Math.min(width, height, depth)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const n = noise3(x * 1.7 + seed, y * 1.7 + seed * 0.37, z * 1.7 - seed)
    const corner = (Math.abs(x) / (width / 2)) ** 6 + (Math.abs(y) / (height / 2)) ** 6 + (Math.abs(z) / (depth / 2)) ** 6
    const pull = 1 - (chip * smallest * (0.35 + n) * Math.max(0, corner - 0.9)) / Math.max(0.2, Math.hypot(x, y, z))
    position.setXYZ(i, x * pull, y * pull, z * pull)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Fluted shaft; `broken` tears the top off at a slant. */
export function shaft(radius: number, height: number, seed: number, broken: boolean, flutes = 18): THREE.BufferGeometry {
  const sides = flutes * 3
  const steps = Math.max(4, Math.round(height * 1.6))
  const positions: number[] = []
  const index: number[] = []
  const lean = seed * 2.399
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2
      let t = j / steps
      let top = height
      if (broken) {
        const ragged = noise3(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, seed) - 0.5
        top = height * (0.86 + 0.16 * Math.cos(a - lean)) + ragged * radius * 1.5
      }
      const y = t * top
      t = y / height
      // Slight belly, as columns were built.
      let r = radius * (1 - 0.15 * t + 0.035 * Math.sin(Math.PI * t))
      const groove = Math.pow(Math.abs(Math.cos((a * flutes) / 2)), 1.6)
      r *= 0.93 + 0.07 * groove
      // Chips and dents.
      r -= radius * 0.16 * Math.max(0, fbm3(Math.cos(a) * 1.4 + seed, y * 0.8, Math.sin(a) * 1.4, 3) - 0.62)
      // Joints between the drums.
      const joint = Math.abs(((y + seed) % 1.9) - 0.95)
      if (joint > 0.915) r *= 0.965
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r)
    }
  }
  const row = sides + 1
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  }
  // Lid.
  const middle = positions.length / 3
  positions.push(0, broken ? height * 0.8 : height, 0)
  for (let i = 0; i < sides; i++) index.push(steps * row + i, middle, steps * row + i + 1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A smooth body of revolution from [radius, height] pairs. */
export function turned(profile: readonly (readonly [number, number])[], sides = 28): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
}

/** A bent, tapering bone or horn. */
export function horn(points: readonly THREE.Vector3[], from_: number, to: number, sides = 9, steps = 16): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...points])
  const geometry = new THREE.TubeGeometry(curve, steps, 1, sides, false)
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const centre = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (sides + 1)) / steps
    curve.getPointAt(t, centre)
    const r = from_ + (to - from_) * t
    position.setXYZ(i, centre.x + normal.getX(i) * r, centre.y + normal.getY(i) * r, centre.z + normal.getZ(i) * r)
  }
  geometry.computeVertexNormals()
  return geometry
}

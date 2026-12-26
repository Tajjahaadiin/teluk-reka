import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { joinCast } from '../effects/body.ts'

/**
 * Workshop for costumes and weapons: smooth shapes in many finishes that end up
 * in one mesh with one material, so a whole crown or spear costs one draw call.
 */

/** What a surface is made of. */
export interface Finish {
  readonly color: number
  readonly metal: number
  readonly rough: number
  /** Own light as a multiple of the colour; above 1 it starts to bloom. */
  readonly glow: number
}

export const finish = (color: number, metal = 0, rough = 0.4, glow = 0): Finish => ({ color, metal, rough, glow })

export const GOLD = finish(0xe0a53f, 1, 0.3)
export const BRASS = finish(0xf0ad55, 0.6, 0.32)
export const STEEL = finish(0x9aa5b4, 1, 0.34)
export const IRON = finish(0x3a404d, 0.85, 0.42)
export const LACQUER = finish(0x14161e, 0.15, 0.2)
export const LEATHER = finish(0x4b2b1c, 0, 0.72)
export const RUBBER = finish(0x171c31, 0.05, 0.4)
export const PEARL = finish(0xf6ead8, 0.12, 0.16)

/** The finish of one corner while it is being painted. */
export interface Skin {
  color: THREE.Color
  metal: number
  rough: number
  glow: number
  /** How far this corner gives way when the wearer moves: 0 root, 1 tip. */
  flex: number
  /** Place in the material's relief picture; corners that leave it alone stay smooth. */
  grain: THREE.Vector2
}

/** Changes a corner's finish; `u` runs around or across the shape, `v` along it. */
export type Paint = (skin: Skin, u: number, v: number, at: THREE.Vector3, normal: THREE.Vector3) => void

export type Section = readonly (readonly (readonly [number, number])[])[]

const TAU = Math.PI * 2

/** Smooth step between two edges, also for falling edges. */
export function ease(from: number, to: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** 1 on a line, falling to 0 at `width` beside it. */
export function line(distance: number, width: number): number {
  return ease(width, width * 0.35, Math.abs(distance))
}

function arc(from: number, to: number, points: number, sx = 1, sy = 1): [number, number][] {
  return Array.from({ length: points }, (_, i) => {
    const a = from + ((to - from) * i) / (points - 1)
    return [Math.cos(a) * sx, Math.sin(a) * sy]
  })
}

/** Cross-sections of radius 1. Separate runs of points meet in a hard edge. */
export const ROUND: Section = [arc(0, TAU, 17)]
/** Two shallow curves that meet in sharp edges left and right. */
export const LENS: Section = [arc(0, Math.PI, 9).map(([x, y]) => [x, y * (1 - 0.25 * x * x)] as const), arc(Math.PI, TAU, 9).map(([x, y]) => [x, y * (1 - 0.25 * x * x)] as const)]
/** Hollow-ground blade: a ridge in the middle and flat bevels to both edges. */
export const RIDGED: Section = [
  [[1, 0], [0.55, 0.36], [0, 1]],
  [[0, 1], [-0.55, 0.36], [-1, 0]],
  [[-1, 0], [-0.55, -0.36], [0, -1]],
  [[0, -1], [0.55, -0.36], [1, 0]],
]
/** Single edge at x = 1, thick back at x = -1. */
export const SABRE: Section = [
  [[1, 0], [0.45, 0.5], [-0.25, 1]],
  [[-0.25, 1], [-0.82, 0.92], [-1, 0.6]],
  [[-1, 0.6], [-1, -0.6]],
  [[-1, -0.6], [-0.82, -0.92], [-0.25, -1]],
  [[-0.25, -1], [0.45, -0.5], [1, 0]],
]
/** A plate with rounded corners. */
export const PLATE: Section = [
  Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [Math.sign(c) * Math.abs(c) ** 0.42, Math.sign(s) * Math.abs(s) ** 0.42] as const
  }),
]

const tangent = new THREE.Vector3()
const across = new THREE.Vector3()
const normal = new THREE.Vector3()
const point = new THREE.Vector3()

export interface SweepPlan {
  /** Points the body runs through, or a ready curve. */
  path: THREE.Curve<THREE.Vector3> | readonly THREE.Vector3[]
  section?: Section
  /** Half size across and upwards at `t` = 0..1 along the path. */
  width: (t: number) => number
  height?: (t: number) => number
  /** Rotation of the section around the path. */
  turn?: (t: number) => number
  /** Keeps the section's upper side towards this direction. */
  up?: THREE.Vector3
  steps?: number
  /** Closes open ends with a flat lid. */
  lids?: boolean
}

/** A body that follows a path: horns, blades, claws, hoses, tentacles. */
export function sweep(plan: SweepPlan): THREE.BufferGeometry {
  const { section = ROUND, width, height = width, turn, up, steps = 24, lids = false } = plan
  const curve = plan.path instanceof THREE.Curve ? plan.path : new THREE.CatmullRomCurve3([...plan.path], false, 'centripetal')
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const frames: { at: THREE.Vector3; s: THREE.Vector3; n: THREE.Vector3; w: number; h: number }[] = []
  curve.getTangentAt(0, tangent)
  normal.copy(up ?? (Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    curve.getPointAt(t, point)
    curve.getTangentAt(t, tangent)
    if (up) normal.copy(up)
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize()
    across.crossVectors(normal, tangent)
    const frame = { at: point.clone(), s: across.clone(), n: normal.clone(), w: width(t), h: height(t) }
    if (turn) {
      const a = turn(t)
      const c = Math.cos(a)
      const s = Math.sin(a)
      frame.s.copy(across).multiplyScalar(c).addScaledVector(normal, s)
      frame.n.copy(normal).multiplyScalar(c).addScaledVector(across, -s)
    }
    frames.push(frame)
  }
  const total = section.reduce((sum, run) => sum + run.length - 1, 0)
  const seams: [number, number][] = []
  let done = 0
  for (const run of section) {
    const start = positions.length / 3
    const row = run.length
    for (let i = 0; i <= steps; i++) {
      const { at, s, n, w, h } = frames[i]
      for (let j = 0; j < row; j++) {
        const x = run[j][0] * w
        const y = run[j][1] * h
        positions.push(at.x + s.x * x + n.x * y, at.y + s.y * x + n.y * y, at.z + s.z * x + n.z * y)
        uvs.push((done + j) / total, i / steps)
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < row - 1; j++) {
        const a = start + i * row + j
        index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
      }
    }
    const [first, last] = [run[0], run[row - 1]]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) {
      for (let i = 0; i <= steps; i++) seams.push([start + i * row, start + i * row + row - 1])
    }
    done += row - 1
  }
  const geometry = new THREE.BufferGeometry()
  if (lids) {
    for (const end of [0, steps]) {
      const { at, s, n, w, h } = frames[end]
      const centre = positions.length / 3
      positions.push(at.x, at.y, at.z)
      uvs.push(0.5, end / steps)
      for (const run of section) {
        const start = positions.length / 3
        for (const [x, y] of run) {
          positions.push(at.x + s.x * x * w + n.x * y * h, at.y + s.y * x * w + n.y * y * h, at.z + s.z * x * w + n.z * y * h)
          uvs.push(0.5, end / steps)
        }
        for (let j = 0; j < run.length - 1; j++) {
          if (end === 0) index.push(centre, start + j + 1, start + j)
          else index.push(centre, start + j, start + j + 1)
        }
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  smoothSeams(geometry, seams)
  return geometry
}

/** Gives corners that lie on top of each other one common normal. */
function smoothSeams(geometry: THREE.BufferGeometry, seams: readonly [number, number][]) {
  const normals = geometry.getAttribute('normal')
  for (const [a, b] of seams) {
    point.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize()
    normals.setXYZ(a, point.x, point.y, point.z)
    normals.setXYZ(b, point.x, point.y, point.z)
  }
}

/** A body of revolution around Y from [radius, height] pairs. */
export function lathe(profile: readonly (readonly [number, number])[], sides = 48): THREE.BufferGeometry {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y))
  // The outline may be written in either direction; the outside is always lit.
  let climb = 0
  for (let i = 1; i < points.length; i++) climb += (points[i].x + points[i - 1].x) * (points[i].y - points[i - 1].y)
  if (climb < 0) points.reverse()
  return new THREE.LatheGeometry(points, sides)
}

/** A ring around Y with a soft, slightly flattened body. */
export function hoop(radius: number, thickness: number, height = thickness, sides = 72, section: Section = ROUND): THREE.BufferGeometry {
  const curve = new THREE.EllipseCurve(0, 0, radius, radius)
  const path = Array.from({ length: sides + 1 }, (_, i) => {
    const p = curve.getPoint(i / sides)
    return new THREE.Vector3(p.x, 0, p.y)
  })
  const geometry = sweep({
    path: new THREE.CatmullRomCurve3(path.slice(0, -1), true),
    section,
    width: () => thickness,
    height: () => height,
    up: new THREE.Vector3(0, 1, 0),
    steps: sides,
  })
  const seams: [number, number][] = []
  let start = 0
  for (const run of section) {
    for (let j = 0; j < run.length; j++) seams.push([start + j, start + sides * run.length + j])
    start += (sides + 1) * run.length
  }
  smoothSeams(geometry, seams)
  return geometry
}

/** A thin, curved skin with two sides: fins, visors, feathers. */
export function sheet(
  at: (u: number, v: number, out: THREE.Vector3) => void,
  columns: number,
  rows: number,
  thickness: (u: number, v: number) => number,
): THREE.BufferGeometry {
  const row = columns + 1
  const middle: THREE.Vector3[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const p = new THREE.Vector3()
      at(i / columns, j / rows, p)
      middle.push(p)
    }
  }
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const du = new THREE.Vector3()
  const dv = new THREE.Vector3()
  for (const side of [1, -1]) {
    const start = positions.length / 3
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const p = middle[j * row + i]
        du.subVectors(middle[j * row + Math.min(columns, i + 1)], middle[j * row + Math.max(0, i - 1)])
        dv.subVectors(middle[Math.min(rows, j + 1) * row + i], middle[Math.max(0, j - 1) * row + i])
        normal.crossVectors(du, dv)
        if (normal.lengthSq() < 1e-12) normal.set(0, 0, 0)
        else normal.normalize()
        const d = (side * thickness(i / columns, j / rows)) / 2
        positions.push(p.x + normal.x * d, p.y + normal.y * d, p.z + normal.z * d)
        uvs.push(i / columns, j / rows)
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = start + j * row + i
        if (side > 0) index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
        else index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** A ball pushed in and out: `radius` gets a unit direction. */
export function lump(radius: (direction: THREE.Vector3) => number, detail = 40): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, detail * 2, detail)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).normalize()
    const r = radius(point)
    position.setXYZ(i, point.x * r, point.y * r, point.z * r)
  }
  geometry.computeVertexNormals()
  const row = detail * 2 + 1
  const seams: [number, number][] = []
  for (let j = 0; j <= detail; j++) seams.push([j * row, j * row + row - 1])
  smoothSeams(geometry, seams)
  return geometry
}

/** Cut stone: flat facets around Y from [radius, height] pairs. */
export function gem(profile: readonly (readonly [number, number])[], sides = 6): THREE.BufferGeometry {
  const smooth = lathe(profile, sides)
  const cut = smooth.toNonIndexed()
  smooth.dispose()
  cut.computeVertexNormals()
  return cut
}

const matrix = new THREE.Matrix4()
const quaternion = new THREE.Quaternion()
const euler = new THREE.Euler()
const size = new THREE.Vector3()

/** Position, rotation (radians, XYZ) and scale as one matrix. */
export function put(
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx,
): THREE.Matrix4 {
  return matrix.compose(point.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz)).clone()
}

export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Mirror image for the other side of the body. */
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1)

/** Collects shapes and joins them into one mesh. */
export class Craft {
  private readonly parts: THREE.BufferGeometry[] = []

  /** `grained` when the material has a relief picture that some of the shapes use. */
  constructor(private readonly grained = false) {}

  /** Takes over `shape`; with `both` it is also added mirrored left to right. */
  add(shape: THREE.BufferGeometry, base: Finish, place?: THREE.Matrix4 | null, paint?: Paint | null, both = false): this {
    const geometry = shape
    if (place) geometry.applyMatrix4(place)
    const position = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const uv = geometry.getAttribute('uv')
    const count = position.count
    const colors = new Float32Array(count * 3)
    const finishes = new Float32Array(count * 4)
    const grains = this.grained ? new Float32Array(count * 2) : null
    const skin: Skin = { color: new THREE.Color(), metal: 0, rough: 0, glow: 0, flex: 0, grain: new THREE.Vector2() }
    const tint = new THREE.Color(base.color)
    const at = new THREE.Vector3()
    const facing = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      skin.color.copy(tint)
      skin.metal = base.metal
      skin.rough = base.rough
      skin.glow = base.glow
      skin.flex = 0
      skin.grain.set(0, 0)
      if (paint) {
        paint(skin, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, at.fromBufferAttribute(position, i), facing.fromBufferAttribute(normals, i))
      }
      skin.color.toArray(colors, i * 3)
      finishes[i * 4] = skin.metal
      finishes[i * 4 + 1] = skin.rough
      finishes[i * 4 + 2] = skin.glow
      finishes[i * 4 + 3] = skin.flex
      if (grains) skin.grain.toArray(grains, i * 2)
    }
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.setAttribute('finish', new THREE.BufferAttribute(finishes, 4))
    if (grains) geometry.setAttribute('uv', new THREE.BufferAttribute(grains, 2))
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i))
    if (place && place.determinant() < 0) turnInsideOut(geometry)
    geometry.morphAttributes = {}
    this.parts.push(geometry)
    if (both) {
      const twin = geometry.clone().applyMatrix4(MIRROR)
      turnInsideOut(twin)
      this.parts.push(twin)
    }
    return this
  }

  /** Corners collected so far: tells apart the shapes of a mesh whose parts move on their own. */
  get size(): number {
    return this.parts.reduce((sum, part) => sum + part.getAttribute('position').count, 0)
  }

  mesh(name: string, material: THREE.Material): THREE.Mesh {
    const merged = mergeGeometries(this.parts, false)
    for (const part of this.parts) part.dispose()
    this.parts.length = 0
    if (!merged) throw new Error(`Failed to build ${name}.`)
    const mesh = new THREE.Mesh(merged, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

function turnInsideOut(geometry: THREE.BufferGeometry) {
  const index = geometry.index!
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    index.setX(i, index.getX(i + 1))
    index.setX(i + 1, a)
  }
}

export interface CraftMaterial extends THREE.MeshStandardMaterial {
  /** Brightness of all glowing parts, seconds for their slow breathing. */
  readonly light: THREE.Vector2
  /** Where flexible tips are pushed, in the mesh's own space. */
  readonly bend: THREE.Vector3
  /** Direction and height of the ripples that run out to flexible tips. */
  readonly ripple: THREE.Vector3
  /** How many ripples fit on a fin, and their speed. */
  readonly wave: THREE.Vector2
}

/** Reads colour, metal, roughness, glow and flex from the corners of the mesh. */
export function craftMaterial(prepare?: (material: THREE.MeshStandardMaterial) => void, glass = false): CraftMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true })
  const craft = {
    light: new THREE.Vector2(1, 0),
    bend: new THREE.Vector3(),
    ripple: new THREE.Vector3(0.025, 0, 0),
    wave: new THREE.Vector2(4, 3.1),
  }
  prepare?.(material)
  joinCast(material, { craft, glass })
  return Object.assign(material, craft)
}

/** Pure light: adds to the picture and leaves the sky mask in alpha alone. */
export function lightMaterial(
  fragment: string,
  uniforms: Record<string, THREE.IUniform>,
  vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  })
}

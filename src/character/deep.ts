import * as THREE from 'three'
import { craftMaterial, lightMaterial, type CraftMaterial, type Finish, type Paint, Craft, put, sheet } from '../survival/gear/craft.ts'
import type { BossState } from '../survival/types.ts'

/**
 * What the five rulers of the deep share: bodies without joints that bend like
 * living things, and a driver that turns the rules of the duel into calm signals
 * an animal can be moved with.
 */

export interface DeepRig {
  root: THREE.Group
  /** Moves by itself: the arena only places, turns and shakes it. */
  readonly lively: true
  /** Without a boss, as in the studio, `mode` alone decides what it does. */
  pose(mode: string, time: number, boss?: BossState): void
}

const TAU = Math.PI * 2

export const clamp = THREE.MathUtils.clamp
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
/** Falls towards a goal at the same pace at any frame rate. */
export const chase = (now: number, goal: number, rate: number, dt: number) => goal + (now - goal) * Math.exp(-rate * dt)

export function smooth(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

/** 0 to 1 and back to 0 over a span, with separate rise and fall. */
export const swell = (x: number, from: number, top: number, hold: number, to: number) => smooth(from, top, x) * (1 - smooth(hold, to, x))

/** A closed skin around a line along Z; `ring` gives its outline at `t` and angle `a` (0 = right, a quarter turn = up). */
export function loft(from: number, to: number, steps: number, sides: number, ring: (t: number, a: number, out: THREE.Vector3) => void): THREE.BufferGeometry {
  const row = sides + 1
  const positions = new Float32Array(row * (steps + 1) * 3)
  const uvs = new Float32Array(row * (steps + 1) * 2)
  const index: number[] = []
  const p = new THREE.Vector3()
  for (let j = 0; j <= steps; j++) {
    const t = j / steps
    for (let i = 0; i <= sides; i++) {
      p.set(0, 0, mix(from, to, t))
      ring(t, (i / sides) * TAU, p)
      p.toArray(positions, (j * row + i) * 3)
      uvs[(j * row + i) * 2] = i / sides
      uvs[(j * row + i) * 2 + 1] = t
      if (j === steps || i === sides) continue
      const a = j * row + i
      if (to < from) index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
      else index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal')
  for (let j = 0; j <= steps; j++) {
    const a = j * row
    const b = a + sides
    p.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b), normals.getZ(a) + normals.getZ(b)).normalize()
    normals.setXYZ(a, p.x, p.y, p.z)
    normals.setXYZ(b, p.x, p.y, p.z)
  }
  return geometry
}

/** A fin: thick at its root, thin at its rim. `rim` runs from the front of the root over the tip to its back. */
export function fin(root: readonly [THREE.Vector3, THREE.Vector3], rim: readonly THREE.Vector3[], thick: number, bow = 0, columns = 40, rows = 18): THREE.BufferGeometry {
  const edge = new THREE.CatmullRomCurve3([...rim], false, 'centripetal')
  const side = new THREE.Vector3().subVectors(root[1], root[0]).cross(new THREE.Vector3().subVectors(rim[Math.floor(rim.length / 2)], root[0])).normalize()
  const row = columns + 1
  const total = row * (rows + 1)
  const positions = new Float32Array(total * 2 * 3)
  const uvs = new Float32Array(total * 2 * 2)
  const index: number[] = []
  const foot = new THREE.Vector3()
  const tip = new THREE.Vector3()
  for (let j = 0; j <= rows; j++) {
    // Closer rows near the rim, where the fin rounds off.
    const v = 1 - (1 - j / rows) ** 1.6
    for (let i = 0; i <= columns; i++) {
      const u = i / columns
      foot.lerpVectors(root[0], root[1], u)
      edge.getPointAt(u, tip)
      foot.lerp(tip, v)
      // Streamlined in section: round nose, long thin tail.
      const body = thick * Math.sqrt(1 - v) * Math.max(0, Math.sin(Math.PI * Math.min(1, u ** 0.62))) ** 0.75 * 0.5
      const lean = bow * v * v
      for (const face of [0, 1]) {
        const k = face * total + j * row + i
        const d = (face ? -1 : 1) * body + lean
        positions[k * 3] = foot.x + side.x * d
        positions[k * 3 + 1] = foot.y + side.y * d
        positions[k * 3 + 2] = foot.z + side.z * d
        uvs[k * 2] = u
        uvs[k * 2 + 1] = v
        if (j === rows || i === columns) continue
        if (face) index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1)
        else index.push(k, k + 1, k + row, k + 1, k + row + 1, k + row)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * A skin stretched between rays: wings, sails, the fins of old fish. Each ray runs from its
 * root to its tip; `cut` is how deep the edge sinks between two of them.
 */
export function webbed(rays: readonly (readonly [THREE.Vector3, THREE.Vector3])[], { cut = 0.25, thick = 0.03, bow = 0, rows = 16, each = 12 } = {}): THREE.BufferGeometry {
  const roots = new THREE.CatmullRomCurve3(rays.map(ray => ray[0]), false, 'centripetal')
  const tips = new THREE.CatmullRomCurve3(rays.map(ray => ray[1]), false, 'centripetal')
  const spans = rays.length - 1
  const tip = new THREE.Vector3()
  const side = new THREE.Vector3()
  const middle = Math.floor(spans / 2)
  side.subVectors(rays[spans][0], rays[0][0]).cross(new THREE.Vector3().subVectors(rays[middle][1], rays[0][0])).normalize()
  return sheet(
    (u, v, out) => {
      const x = u * spans
      const f = x - Math.floor(Math.min(x, spans - 1e-6))
      roots.getPoint(u, out)
      tips.getPoint(u, tip)
      const sink = 4 * f * (1 - f)
      const reach = v * (1 - cut * sink ** 0.7 * (0.75 + 0.25 * Math.sin(Math.floor(x) * 7.3)))
      out.lerp(tip, reach)
      out.addScaledVector(side, bow * v * v + 0.12 * bow * sink * v)
    },
    spans * each, rows,
    (u, v) => {
      const f = Math.abs(u * spans - Math.round(u * spans))
      return thick * ((1 - 0.75 * v) * Math.exp(-((f * 7) ** 2)) + 0.22 * (1 - 0.6 * v))
    },
  )
}

type Relief = 'hide' | 'scales' | 'shell'

const reliefs = new Map<Relief, THREE.DataTexture>()

/** A tiling picture of heights: pebbled skin, overlapping scales or ribbed shell. */
function relief(kind: Relief): THREE.DataTexture {
  const known = reliefs.get(kind)
  if (known) return known
  const size = 256
  const data = new Uint8Array(size * size)
  const random = (x: number, y: number, salt: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453
    return n - Math.floor(n)
  }
  // Rounded pebbles: distance to the nearest of a tiling set of points.
  const pebbles = (x: number, y: number, cells: number, salt: number) => {
    const px = x * cells
    const py = y * cells
    let near = 9
    let next = 9
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = Math.floor(px) + i
        const cy = Math.floor(py) + j
        const wx = ((cx % cells) + cells) % cells
        const wy = ((cy % cells) + cells) % cells
        const d = Math.hypot(cx + 0.2 + 0.6 * random(wx, wy, salt) - px, cy + 0.2 + 0.6 * random(wx, wy, salt + 1) - py)
        if (d < near) [near, next] = [d, near]
        else if (d < next) next = d
      }
    }
    return smooth(0, 0.34, next - near)
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      let height: number
      if (kind === 'scales') {
        // Four scales wide, eight rows; every scale covers the roots of those behind it.
        height = 0
        const px = u * 4
        const py = v * 8
        for (let row = Math.floor(py) - 2; row <= Math.floor(py); row++) {
          const shift = ((row % 2) + 2) % 2 ? 0.5 : 0
          const dx = px - shift - Math.round(px - shift)
          const dy = py - row
          const inside = 2.1 - dy - 4.6 * dx * dx
          if (dy < 0 || inside < 0) continue
          height = (0.28 + 0.42 * (dy / 2.1) + 0.3 * smooth(0.12, 0.02, Math.abs(dx))) * smooth(0, 0.2, inside)
          break
        }
      } else if (kind === 'shell') {
        const wave = v + 0.012 * Math.sin(u * TAU * 3)
        height = 0.5 + 0.3 * Math.sin(wave * TAU * 9) + 0.2 * pebbles(u, v, 16, 5) * (0.5 + 0.5 * Math.sin(wave * TAU * 9))
      } else {
        height = 0.55 * pebbles(u, v, 22, 1) + 0.3 * pebbles(u, v, 9, 3) + 0.15 * random(x, y, 9)
      }
      data[y * size + x] = clamp(height, 0, 1) * 255
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  reliefs.set(kind, texture)
  return texture
}

/** Craft material whose painted skins can show the relief through `grain`. */
export function skinMaterial(kind: Relief, depth: number): CraftMaterial {
  return craftMaterial(material => {
    material.bumpMap = relief(kind)
    material.bumpScale = depth
  })
}

/** Living glass: jellyfish bells, thin fins. */
export function glassMaterial(opacity: number): CraftMaterial {
  return craftMaterial(material => {
    material.transparent = true
    material.opacity = opacity
    material.depthWrite = false
  }, true)
}

export interface Sparks {
  mesh: THREE.Mesh
  /** Strength 0..1 and seconds. */
  set(power: number, time: number): void
}

/** Lightning between pairs of points; every bolt jumps to a new shape many times a second. */
export function createSparks(pairs: readonly (readonly [THREE.Vector3, THREE.Vector3])[], color: number, wild = 0.16, width = 0.02): Sparks {
  const steps = 14
  const from: number[] = []
  const to: number[] = []
  const data: number[] = []
  const index: number[] = []
  pairs.forEach(([a, b], bolt) => {
    for (let i = 0; i <= steps; i++) {
      for (const side of [-1, 1]) {
        from.push(a.x, a.y, a.z)
        to.push(b.x, b.y, b.z)
        data.push(i / steps, side, bolt)
      }
      if (i < steps) {
        const k = (bolt * (steps + 1) + i) * 2
        index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(from, 3))
  geometry.setAttribute('to', new THREE.Float32BufferAttribute(to, 3))
  geometry.setAttribute('data', new THREE.Float32BufferAttribute(data, 3))
  geometry.setIndex(index)
  const uniforms = {
    uColor: { value: new THREE.Color(color) },
    uState: { value: new THREE.Vector4(0, 0, wild, width) },
  }
  const mesh = new THREE.Mesh(geometry, lightMaterial(
    /* glsl */ `
uniform vec3 uColor;
uniform vec4 uState;
varying float vSide, vOn;
void main() {
  float core = smoothstep(.35, 0., abs(vSide)), halo = pow(1. - abs(vSide), 2.);
  gl_FragColor = vec4((uColor * halo * 1.6 + vec3(1.) * core * 2.2) * vOn, 1.);
}`,
    uniforms,
    /* glsl */ `
attribute vec3 to, data;
uniform vec4 uState; // power, seconds, wildness, width
varying float vSide, vOn;
float dice(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float beat = floor(uState.y * 22. + data.z * 3.7), t = data.x;
  vec3 kink = vec3(dice(beat + data.z * 9. + t * 71.), dice(beat * 1.7 + t * 53.), dice(beat * 2.3 + data.z + t * 37.)) * 2. - 1.;
  vec3 at = mix(position, to, t) + kink * uState.z * sin(3.1416 * t) * distance(position, to);
  vec4 view = modelViewMatrix * vec4(at, 1.);
  vec2 run = normalize((modelViewMatrix * vec4(to - position, 0.)).xy + 1e-4);
  view.xy += vec2(-run.y, run.x) * data.y * uState.w * (1.2 - t * .5);
  vSide = data.y;
  vOn = uState.x * step(1. - uState.x * .85, dice(beat * 3.1 + data.z * 17.));
  gl_Position = projectionMatrix * view;
}`,
  ))
  mesh.name = 'Petir'
  mesh.frustumCulled = false
  return {
    mesh,
    set(power, time) {
      uniforms.uState.value.x = power
      uniforms.uState.value.y = time % 100
      mesh.visible = power > 0.02
    },
  }
}

/** Links of a chain along a line; every second one stands on edge. */
export function chain(craft: Craft, curve: THREE.Curve<THREE.Vector3>, link: number, thick: number, metal: Finish, paint?: Paint) {
  const count = Math.max(2, Math.round(curve.getLength() / (link * 1.42)))
  const frame = new THREE.Matrix4()
  const x = new THREE.Vector3()
  const y = new THREE.Vector3()
  const z = new THREE.Vector3()
  const at = new THREE.Vector3()
  for (let i = 0; i <= count; i++) {
    curve.getPointAt(i / count, at)
    curve.getTangentAt(i / count, y)
    z.set(at.x, at.y, 0)
    z.addScaledVector(y, -z.dot(y)).normalize()
    if (z.lengthSq() < 0.5) z.set(0, 0, 1)
    x.crossVectors(y, z)
    frame.makeBasis(x, y, z).setPosition(at)
    craft.add(new THREE.TorusGeometry(link * 0.58, thick, 8, 18), metal, frame.multiply(put(0, 0, 0, 0, (i % 2) * Math.PI / 2 + 0.3, 0, 0.82, 1.5, 0.95)), paint)
  }
}

/** Barnacles on a skin: `spot` gives place and outward direction for a pair of dice. */
export function barnacles(craft: Craft, count: number, size: number, spot: (a: number, b: number, at: THREE.Vector3, out: THREE.Vector3) => void) {
  const at = new THREE.Vector3()
  const out = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const turnTo = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    const a = (i * 0.754877) % 1
    const b = (i * 0.56984) % 1
    spot(a, b, at, out)
    const s = size * (0.55 + 0.75 * ((i * 0.381966) % 1))
    craft.add(
      new THREE.LatheGeometry([[1, -0.3], [0.94, 0.1], [0.62, 0.72], [0.5, 0.8], [0.4, 0.74], [0.3, 0.3], [0, 0.22]].map(([r, h]) => new THREE.Vector2(r, h)), 12),
      { color: 0x9c9280, metal: 0, rough: 0.82, glow: 0 },
      new THREE.Matrix4().compose(at, turnTo.setFromUnitVectors(up, out.normalize()), scale.setScalar(s)),
      (paint, u, v) => paint.color.multiplyScalar((v > 0.72 ? 0.25 : 0.72) + 0.28 * Math.abs(Math.cos(u * Math.PI * 6))),
    )
  }
}

interface Frame {
  readonly at: THREE.Vector3
  readonly right: THREE.Vector3
  readonly up: THREE.Vector3
  readonly ahead: THREE.Vector3
}

const turn = new THREE.Quaternion()
const step = new THREE.Quaternion()
const bend = new THREE.Euler()
const along = new THREE.Vector3()
const basis = new THREE.Matrix4()

/**
 * A mesh that bends along its own length. It is modelled straight, head at `from`
 * and tail at `to` on the Z axis; every corner remembers its place on that line.
 */
export class FlexBody {
  readonly frames: Frame[]
  private readonly rest: Float32Array
  private readonly restNormals: Float32Array
  private readonly slots: Uint16Array
  private readonly shares: Float32Array
  private readonly first: number

  /** `range` picks the corners [first, end) when several bodies share a mesh. */
  constructor(readonly mesh: THREE.Mesh, readonly from: number, readonly to: number, readonly joints = 28, range?: readonly [number, number]) {
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const normal = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const [first, end] = range ?? [0, position.count]
    this.first = first
    this.rest = Float32Array.from(position.array.subarray(first * 3, end * 3))
    this.restNormals = Float32Array.from(normal.array.subarray(first * 3, end * 3))
    position.setUsage(THREE.DynamicDrawUsage)
    normal.setUsage(THREE.DynamicDrawUsage)
    this.slots = new Uint16Array(end - first)
    this.shares = new Float32Array(end - first)
    for (let i = 0; i < end - first; i++) {
      // Corners in front of the head or behind the tail go with the last joint.
      const t = ((this.rest[i * 3 + 2] - from) / (to - from)) * joints
      const slot = clamp(Math.floor(t), 0, joints - 1)
      this.slots[i] = slot
      this.shares[i] = t - slot
    }
    this.frames = Array.from({ length: joints + 1 }, () => ({ at: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), ahead: new THREE.Vector3(0, 0, 1) }))
    mesh.frustumCulled = false
  }

  /** Bends the spine: `angles` gives yaw and pitch per joint, starting at `anchor` (0 head, 1 tail), which stays put. */
  curl(anchor: number, angles: (t: number, out: THREE.Euler) => void): void {
    const { frames, joints } = this
    const length = (this.to - this.from) / joints
    const root = Math.round(anchor * joints)
    const start = frames[root]
    start.at.set(0, 0, this.from + root * length)
    for (const direction of [1, -1]) {
      turn.identity()
      const { at } = start
      along.copy(at)
      for (let i = root; direction > 0 ? i <= joints : i >= 0; i += direction) {
        const frame = frames[i]
        if (i !== root) {
          bend.set(0, 0, 0)
          angles(i / joints, bend)
          step.setFromEuler(bend)
          turn.multiply(direction > 0 ? step : step.invert())
          along.add(frame.ahead.set(0, 0, length * direction).applyQuaternion(turn))
          frame.at.copy(along)
        }
        frame.right.set(1, 0, 0).applyQuaternion(turn)
        frame.up.set(0, 1, 0).applyQuaternion(turn)
        frame.ahead.set(0, 0, 1).applyQuaternion(turn)
      }
    }
  }

  /** Makes the body thinner or wider along its length, on top of the bend. */
  breathe(width: (t: number) => number): void {
    for (let i = 0; i <= this.joints; i++) {
      const frame = this.frames[i]
      const by = width(i / this.joints)
      frame.right.multiplyScalar(by)
      frame.up.multiplyScalar(by)
    }
  }

  /** Lays the body along points, head first. `up` is where the back should look. */
  lay(points: readonly THREE.Vector3[], up: (t: number, out: THREE.Vector3, ahead: THREE.Vector3) => void): void {
    const { frames, joints } = this
    for (let i = 0; i <= joints; i++) {
      const frame = frames[i]
      const x = (i / joints) * (points.length - 1)
      const k = Math.min(points.length - 2, Math.floor(x))
      const s = x - k
      const a = points[Math.max(0, k - 1)]
      const b = points[k]
      const c = points[k + 1]
      const d = points[Math.min(points.length - 1, k + 2)]
      for (const axis of ['x', 'y', 'z'] as const) {
        const [p, q, r, w] = [a[axis], b[axis], c[axis], d[axis]]
        frame.at[axis] = 0.5 * (2 * q + (r - p) * s + (2 * p - 5 * q + 4 * r - w) * s * s + (3 * q - p - 3 * r + w) * s * s * s)
      }
    }
    for (let i = 0; i <= joints; i++) {
      const frame = frames[i]
      frame.ahead.subVectors(frames[Math.max(0, i - 1)].at, frames[Math.min(joints, i + 1)].at).normalize()
      up(i / joints, frame.up, frame.ahead)
      frame.up.addScaledVector(frame.ahead, -frame.up.dot(frame.ahead)).normalize()
      frame.right.crossVectors(frame.up, frame.ahead)
    }
  }

  /** Writes the bent skin. */
  update(): void {
    const { rest, restNormals, slots, shares, frames, first, from, to, joints } = this
    const position = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const normal = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const out = position.array as Float32Array
    const outNormals = normal.array as Float32Array
    const length = (to - from) / joints
    for (let i = 0; i < slots.length; i++) {
      const a = frames[slots[i]]
      const b = frames[slots[i] + 1]
      const s = shares[i]
      const w = clamp(s, 0, 1)
      const k = i * 3
      const x = rest[k]
      const y = rest[k + 1]
      // What sticks out past the ends stays rigid.
      const z = (s - w) * length
      const o = k + first * 3
      const rx = a.right.x + (b.right.x - a.right.x) * w
      const ry = a.right.y + (b.right.y - a.right.y) * w
      const rz = a.right.z + (b.right.z - a.right.z) * w
      const ux = a.up.x + (b.up.x - a.up.x) * w
      const uy = a.up.y + (b.up.y - a.up.y) * w
      const uz = a.up.z + (b.up.z - a.up.z) * w
      const fx = a.ahead.x + (b.ahead.x - a.ahead.x) * w
      const fy = a.ahead.y + (b.ahead.y - a.ahead.y) * w
      const fz = a.ahead.z + (b.ahead.z - a.ahead.z) * w
      out[o] = a.at.x + (b.at.x - a.at.x) * w + rx * x + ux * y + fx * z
      out[o + 1] = a.at.y + (b.at.y - a.at.y) * w + ry * x + uy * y + fy * z
      out[o + 2] = a.at.z + (b.at.z - a.at.z) * w + rz * x + uz * y + fz * z
      const nx = restNormals[k]
      const ny = restNormals[k + 1]
      const nz = restNormals[k + 2]
      outNormals[o] = rx * nx + ux * ny + fx * nz
      outNormals[o + 1] = ry * nx + uy * ny + fy * nz
      outNormals[o + 2] = rz * nx + uz * ny + fz * nz
    }
    position.needsUpdate = normal.needsUpdate = true
  }

  /** Puts a part on the spine as if it had been modelled in place on the straight body. */
  carry(part: THREE.Object3D, t: number): void {
    const x = clamp(t, 0, 1) * this.joints
    const i = Math.min(this.joints - 1, Math.floor(x))
    const a = this.frames[i]
    const b = this.frames[i + 1]
    basis.makeBasis(a.right, a.up, a.ahead)
    turn.setFromRotationMatrix(basis)
    basis.makeBasis(b.right, b.up, b.ahead)
    step.setFromRotationMatrix(basis)
    part.quaternion.copy(turn).slerp(step, x - i)
    part.position.lerpVectors(a.at, b.at, x - i)
  }
}

/** A hanging rope of points: whiskers, tentacles, a lantern on its chain. World space. */
export class Strand {
  readonly points: THREE.Vector3[]
  private readonly before: THREE.Vector3[]
  private fresh = true

  /** `link` may change: a tentacle that lashes out grows longer. */
  constructor(readonly count: number, public link: number) {
    this.points = Array.from({ length: count }, () => new THREE.Vector3())
    this.before = this.points.map(point => point.clone())
  }

  /** `pull` is its weight and the current together, in m/s². */
  update(root: THREE.Vector3, pull: (t: number, out: THREE.Vector3) => void, dt: number, drag = 2.4, floor = -Infinity): void {
    const { points, before, link, count } = this
    if (this.fresh || points[0].distanceToSquared(root) > 9) {
      this.fresh = false
      points.forEach((point, i) => {
        pull(i / (count - 1), along)
        point.copy(root).addScaledVector(along.normalize(), i * link)
        before[i].copy(point)
      })
    }
    points[0].copy(root)
    if (dt > 0) {
      const keep = Math.exp(-drag * dt)
      for (let i = 1; i < count; i++) {
        const point = points[i]
        pull(i / (count - 1), along)
        const x = point.x + (point.x - before[i].x) * keep + along.x * dt * dt
        const y = point.y + (point.y - before[i].y) * keep + along.y * dt * dt
        const z = point.z + (point.z - before[i].z) * keep + along.z * dt * dt
        before[i].copy(point)
        point.set(x, y, z)
      }
    }
    for (let round = 0; round < 3; round++) {
      for (let i = 1; i < count; i++) {
        const a = points[i - 1]
        const b = points[i]
        const far = a.distanceTo(b) || 1e-6
        // The upper end leads; the lower one gives way.
        const off = (far - link) / far
        const share = i === 1 ? 0 : 0.35
        along.subVectors(b, a).multiplyScalar(off)
        a.addScaledVector(along, share)
        b.addScaledVector(along, share - 1)
        if (b.y < floor) b.y = floor
      }
      points[0].copy(root)
    }
  }

  settle() {
    this.fresh = true
  }
}

/** What the body has to express in this frame. */
export interface Signals {
  dt: number
  time: number
  /** Metres per second, seen from the boss. */
  ahead: number
  aside: number
  /** Turning speed, positive to its left. */
  yaw: number
  /** What it is doing: an attack, or one of the quiet states. */
  act: string
  /** Seconds since that began, and how far the wind-up is. */
  since: number
  windup: number
  /** The blow itself is under way. */
  striking: boolean
  subStep: number
  /** 0 calm, 1 raging; 0 upright, 1 stunned; slowly changing. */
  rage: number
  stunned: number
  dead: number
  roar: number
  lift: number
}

const QUIET = new Set(['intro', 'chase', 'recover', 'staggered', 'dead'])

/** Reads the duel, or a studio pose, as smooth signals. */
export function createDriver() {
  const signals: Signals = {
    dt: 0, time: 0, ahead: 0, aside: 0, yaw: 0, act: 'intro', since: 0, windup: 0, striking: false, subStep: 0, rage: 0, stunned: 0, dead: 0, roar: 0, lift: 0,
  }
  let last = -1
  let key = ''
  let was: { x: number; z: number; yaw: number } | null = null

  return function read(mode: string, time: number, boss?: BossState): Signals {
    const s = signals
    s.dt = last < 0 || time < last ? 0 : Math.min(0.05, time - last)
    last = time
    s.time = time
    const state = boss?.state ?? 'chase'
    const attacking = state === 'telegraph' || state === 'execute'
    s.act = boss ? (attacking ? boss.attackKind : state) : mode
    s.striking = state === 'execute'
    s.windup = state === 'telegraph' ? boss!.telegraphProgress : state === 'execute' ? 1 : 0
    s.subStep = boss?.subStep ?? 0
    s.lift = boss?.airLift ?? 0
    const now = `${state}:${s.act}`
    s.since = now === key ? s.since + s.dt : 0
    key = now
    if (boss) {
      if (was && s.dt > 0 && Math.hypot(boss.x - was.x, boss.z - was.z) < 3) {
        const vx = (boss.x - was.x) / s.dt
        const vz = (boss.z - was.z) / s.dt
        const sin = Math.sin(boss.yaw)
        const cos = Math.cos(boss.yaw)
        s.ahead = chase(s.ahead, vx * sin + vz * cos, 9, s.dt)
        s.aside = chase(s.aside, vx * cos - vz * sin, 9, s.dt)
        const turned = Math.atan2(Math.sin(boss.yaw - was.yaw), Math.cos(boss.yaw - was.yaw))
        s.yaw = chase(s.yaw, clamp(turned / s.dt, -8, 8), 8, s.dt)
      }
      was = { x: boss.x, z: boss.z, yaw: boss.yaw }
    } else {
      s.ahead = chase(s.ahead, mode === 'swim' ? 4 : 0, 4, s.dt)
    }
    s.rage = chase(s.rage, boss ? (boss.phase === 2 ? 1 : 0) : mode === 'enraged' ? 1 : 0, 3, s.dt)
    s.stunned = chase(s.stunned, state === 'staggered' ? 1 : 0, 7, s.dt)
    s.dead = chase(s.dead, state === 'dead' ? 1 : 0, 3, s.dt)
    s.roar = chase(s.roar, state === 'intro' && mode === 'enraged' ? 1 : 0, 9, s.dt)
    if (state === 'dead') s.roar = 0
    return s
  }
}

export const isQuiet = (act: string) => QUIET.has(act)

const DOWN = new THREE.Vector3(0, -1, 0)
const toHand = new THREE.Vector3()
const elbow = new THREE.Vector3()

/** Places an arm of two bones, both modelled hanging down from their joint, so that it ends at `hand`. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, shoulder: THREE.Vector3, hand: THREE.Vector3, a: number, b: number, pole: THREE.Vector3): void {
  toHand.subVectors(hand, shoulder)
  const far = clamp(toHand.length(), 0.05, a + b - 0.002)
  toHand.normalize()
  const foot = (a * a - b * b + far * far) / (2 * far)
  const out = Math.sqrt(Math.max(0, a * a - foot * foot))
  along.copy(pole).addScaledVector(toHand, -pole.dot(toHand)).normalize()
  elbow.copy(shoulder).addScaledVector(toHand, foot).addScaledVector(along, out)
  upper.position.copy(shoulder)
  upper.quaternion.setFromUnitVectors(DOWN, along.subVectors(elbow, shoulder).normalize())
  lower.position.copy(elbow)
  lower.quaternion.setFromUnitVectors(DOWN, along.subVectors(hand, elbow).normalize())
}

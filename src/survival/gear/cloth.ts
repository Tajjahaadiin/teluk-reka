import * as THREE from 'three'

/** A ball inside one of the wearer's joints that cloth slides over. */
export interface Bump {
  readonly node: THREE.Object3D
  readonly at: THREE.Vector3
  /** In world metres. */
  readonly radius: number
}

export interface ClothPlan {
  /** Knots across and down; the first row is sewn on. */
  readonly across: number
  readonly down: number
  /** Cut of the cloth in the joint's space; `u` runs across, `v` downwards. */
  cut(u: number, v: number, out: THREE.Vector3): void
  readonly node: THREE.Object3D
  readonly bumps?: readonly Bump[]
  /** Made by `fabric`; the cloth is cut out where its picture is transparent. */
  readonly material: THREE.MeshStandardMaterial
  readonly name: string
  /** Drawn squares per knot, so folds stay round. */
  readonly smooth?: number
  readonly weight?: number
  /** Share of the speed lost per second in still air. */
  readonly drag?: number
  /** How strongly the wind takes it. */
  readonly sail?: number
  /** Knots skipped by the stiffening threads; 0 leaves it limp. */
  readonly stiff?: number
  /** Share of the wearer's starts and stops the cloth joins without being whipped. */
  readonly ride?: number
}

export interface Cloth {
  readonly mesh: THREE.Mesh
  /** `hug` 1 wraps the cloth round the body, as in a tumble; it lets go slowly. */
  update(dt: number, time: number, hug?: number): void
  /** Hangs straight again, for example after a new start. */
  settle(): void
  dispose(): void
}

const WIND = new THREE.Vector3(0.52, 0.04, 0.3)
const ROUNDS = 5

const at = new THREE.Vector3()
const before = new THREE.Vector3()
const inverse = new THREE.Matrix4()

/** Weights of a uniform cubic B-spline: folds without corners. */
function spline(t: number): [number, number, number, number] {
  const a = 1 - t
  return [(a * a * a) / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, (t * t * t) / 6]
}

/**
 * A small piece of cloth. The knots live in world space, so running, turning and
 * rolling pull it along by themselves; no animation has to know about it.
 */
export function createCloth(plan: ClothPlan): Cloth {
  const { across, down, node, bumps = [], smooth = 3, weight = 13, drag = 1.25, sail = 1, stiff = 2, ride = 0.62 } = plan
  const count = across * down
  const now = new Float32Array(count * 3)
  const old = new Float32Array(count * 3)
  const cut: THREE.Vector3[] = []
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const p = new THREE.Vector3()
      plan.cut(i / (across - 1), j / (down - 1), p)
      cut.push(p)
    }
  }
  /** Where every knot would sit if the cloth were stiff. */
  const shape = new Float32Array(count * 3)
  let hugging = 0
  const pins = new Float32Array(across * 3)
  const pinsBefore = new Float32Array(across * 3)

  // Threads: neighbours, diagonals and a few longer ones against sharp creases.
  const threads: number[] = []
  const lengths: number[] = []
  const scale = new THREE.Vector3()
  const join = (a: number, b: number) => {
    threads.push(a, b)
    lengths.push(cut[a].distanceTo(cut[b]))
  }
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const k = j * across + i
      if (i < across - 1) join(k, k + 1)
      if (j < down - 1) join(k, k + across)
      if (i < across - 1 && j < down - 1) {
        join(k, k + across + 1)
        join(k + 1, k + across)
      }
      if (stiff > 0) {
        if (i + stiff < across) join(k, k + stiff)
        if (j + stiff < down) join(k, k + stiff * across)
      }
    }
  }
  /** Furthest a knot may be from the seam above it. */
  const reach = new Float32Array(count)
  for (let j = 1; j < down; j++) {
    for (let i = 0; i < across; i++) reach[j * across + i] = reach[(j - 1) * across + i] + cut[j * across + i].distanceTo(cut[(j - 1) * across + i])
  }

  // Drawn surface: every corner twice, for the outside and the inside. So cloth needs no
  // two-sided shader of its own and shares the one of the whole cast.
  const columns = (across - 1) * smooth
  const rows = (down - 1) * smooth
  const vertices = (columns + 1) * (rows + 1)
  const position = new THREE.BufferAttribute(new Float32Array(vertices * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const normal = new THREE.BufferAttribute(new Float32Array(vertices * 6), 3).setUsage(THREE.DynamicDrawUsage)
  const inside = new Float32Array(vertices * 8)
  const uv = new Float32Array(vertices * 4)
  const index: number[] = []
  const knots = new Int16Array(vertices * 8)
  const weights = new Float32Array(vertices * 8)
  const clampTo = (value: number, last: number) => Math.max(0, Math.min(last, value))
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const k = j * (columns + 1) + i
      uv[k * 2] = i / columns
      uv[k * 2 + 1] = 1 - j / rows
      const cell = [Math.min(across - 2, Math.floor(i / smooth)), Math.min(down - 2, Math.floor(j / smooth))]
      const wu = spline(i / smooth - cell[0])
      const wv = spline(j / smooth - cell[1])
      for (let n = 0; n < 4; n++) {
        knots[k * 8 + n] = clampTo(cell[0] + n - 1, across - 1)
        knots[k * 8 + 4 + n] = clampTo(cell[1] + n - 1, down - 1)
        weights[k * 8 + n] = wu[n]
        weights[k * 8 + 4 + n] = wv[n]
      }
      if (i < columns && j < rows) {
        const row = columns + 1
        const b = k + vertices
        index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1)
        index.push(b, b + 1, b + row, b + 1, b + row + 1, b + row)
      }
      inside[(k + vertices) * 4] = 1
    }
  }
  uv.copyWithin(vertices * 2, 0, vertices * 2)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('finish', new THREE.BufferAttribute(inside, 4))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, plan.material)
  mesh.customDepthMaterial = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: plan.material.map } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D uMap; void main() { if (texture2D(uMap, vUv).a < .5) discard; gl_FragColor = vec4(1.); }',
  })
  mesh.name = plan.name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false

  let fresh = true
  let lastStep = 1 / 60
  let size = 1
  /** Speed of the seam, and how much of its change each step hands on to the cloth. */
  const speed = new THREE.Vector3()
  const speedBefore = new THREE.Vector3()
  const push = new THREE.Vector3()

  function pin(target: Float32Array) {
    for (let i = 0; i < across; i++) {
      at.copy(cut[i]).applyMatrix4(node.matrixWorld).toArray(target, i * 3)
    }
  }

  function hang() {
    for (let k = 0; k < count; k++) {
      at.copy(cut[k]).applyMatrix4(node.matrixWorld)
      at.toArray(now, k * 3)
      at.toArray(old, k * 3)
    }
    pin(pins)
    pinsBefore.set(pins)
  }

  const balls: { x: number; y: number; z: number; r: number }[] = bumps.map(() => ({ x: 0, y: 0, z: 0, r: 0 }))

  function step(h: number, share: number, time: number) {
    const fade = Math.exp(-drag * h)
    const ratio = h / lastStep
    const fall = -weight * h * h
    // Gusts wander over the cloth instead of pushing it as one piece.
    const gust = 0.55 + 0.45 * Math.sin(time * 1.3) * Math.sin(time * 0.53 + 1.7)
    const pushX = WIND.x * sail * 5 * h * h
    const pushY = WIND.y * sail * 5 * h * h
    const pushZ = WIND.z * sail * 5 * h * h
    const rideX = push.x * h
    const rideY = push.y * h
    const rideZ = push.z * h
    for (let k = across; k < count; k++) {
      const n = k * 3
      const flutter = gust + 0.55 * Math.sin(time * 5.3 + (k % across) * 0.9 - Math.floor(k / across) * 0.8)
      const vx = (now[n] - old[n]) * ratio * fade
      const vy = (now[n + 1] - old[n + 1]) * ratio * fade
      const vz = (now[n + 2] - old[n + 2]) * ratio * fade
      old[n] = now[n]
      old[n + 1] = now[n + 1]
      old[n + 2] = now[n + 2]
      now[n] += vx + rideX + pushX * flutter
      now[n + 1] += vy + rideY + fall + pushY * flutter
      now[n + 2] += vz + rideZ + pushZ * flutter
    }
    for (let i = 0; i < across * 3; i++) now[i] = old[i] = pinsBefore[i] + (pins[i] - pinsBefore[i]) * share
    if (hugging > 0.004) {
      const near = 1 - Math.exp(-46 * hugging * h)
      for (let n = across * 3; n < count * 3; n++) now[n] += (shape[n] - now[n]) * near
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (let c = 0; c < lengths.length; c++) {
        const a = threads[c * 2] * 3
        const b = threads[c * 2 + 1] * 3
        const dx = now[b] - now[a]
        const dy = now[b + 1] - now[a + 1]
        const dz = now[b + 2] - now[a + 2]
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const pinnedA = a < across * 3
        const pinnedB = b < across * 3
        if (pinnedA && pinnedB) continue
        const pull = (length - lengths[c] * size) / length / (pinnedA || pinnedB ? 1 : 2)
        if (!pinnedA) {
          now[a] += dx * pull
          now[a + 1] += dy * pull
          now[a + 2] += dz * pull
        }
        if (!pinnedB) {
          now[b] -= dx * pull
          now[b + 1] -= dy * pull
          now[b + 2] -= dz * pull
        }
      }
      for (const ball of balls) {
        for (let k = across; k < count; k++) {
          const n = k * 3
          const dx = now[n] - ball.x
          const dy = now[n + 1] - ball.y
          const dz = now[n + 2] - ball.z
          const d = dx * dx + dy * dy + dz * dz
          if (d >= ball.r * ball.r) continue
          const out = ball.r / (Math.sqrt(d) || 1e-6)
          now[n] = ball.x + dx * out
          now[n + 1] = ball.y + dy * out
          now[n + 2] = ball.z + dz * out
        }
      }
    }
    // Never longer than it was cut, however fast the wearer leaps away.
    for (let k = across; k < count; k++) {
      const n = k * 3
      const p = (k % across) * 3
      const dx = now[n] - now[p]
      const dy = now[n + 1] - now[p + 1]
      const dz = now[n + 2] - now[p + 2]
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const most = reach[k] * size * 1.04
      if (length <= most) continue
      const back = most / length
      now[n] = now[p] + dx * back
      now[n + 1] = now[p + 1] + dy * back
      now[n + 2] = now[p + 2] + dz * back
    }
    lastStep = h
  }

  function draw() {
    const out = position.array as Float32Array
    const tilt = normal.array as Float32Array
    for (let k = 0; k < vertices; k++) {
      let x = 0
      let y = 0
      let z = 0
      const w = k * 8
      for (let b = 0; b < 4; b++) {
        const rowStart = knots[w + 4 + b] * across
        const wv = weights[w + 4 + b]
        for (let a = 0; a < 4; a++) {
          const f = wv * weights[w + a]
          const n = (rowStart + knots[w + a]) * 3
          x += now[n] * f
          y += now[n + 1] * f
          z += now[n + 2] * f
        }
      }
      out[k * 3] = x
      out[k * 3 + 1] = y
      out[k * 3 + 2] = z
    }
    const row = columns + 1
    for (let j = 0; j <= rows; j++) {
      const up = (j > 0 ? j - 1 : j) * row
      const low = (j < rows ? j + 1 : j) * row
      for (let i = 0; i <= columns; i++) {
        const l = (j * row + (i > 0 ? i - 1 : i)) * 3
        const r = (j * row + (i < columns ? i + 1 : i)) * 3
        const u = (up + i) * 3
        const d = (low + i) * 3
        const ax = out[r] - out[l]
        const ay = out[r + 1] - out[l + 1]
        const az = out[r + 2] - out[l + 2]
        const bx = out[d] - out[u]
        const by = out[d + 1] - out[u + 1]
        const bz = out[d + 2] - out[u + 2]
        let nx = by * az - bz * ay
        let ny = bz * ax - bx * az
        let nz = bx * ay - by * ax
        const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
        nx /= length
        ny /= length
        nz /= length
        const k = (j * row + i) * 3
        tilt[k] = nx
        tilt[k + 1] = ny
        tilt[k + 2] = nz
      }
    }
    out.copyWithin(vertices * 3, 0, vertices * 3)
    for (let i = 0; i < vertices * 3; i++) tilt[vertices * 3 + i] = -tilt[i]
    position.needsUpdate = true
    normal.needsUpdate = true
  }

  return {
    mesh,
    update(dt, time, hug = 0) {
      node.updateWorldMatrix(true, false)
      size = scale.setFromMatrixScale(node.matrixWorld).x
      if (!fresh) {
        // A new start moves the wearer across the arena in one frame.
        before.fromArray(pins, 0)
        at.copy(cut[0]).applyMatrix4(node.matrixWorld)
        if (at.distanceToSquared(before) > 2.2) fresh = true
      }
      bumps.forEach((bump, i) => {
        bump.node.updateWorldMatrix(true, false)
        at.copy(bump.at).applyMatrix4(bump.node.matrixWorld)
        const ball = balls[i]
        ball.x = at.x
        ball.y = at.y
        ball.z = at.z
        ball.r = bump.radius
      })
      if (fresh) {
        hang()
        fresh = false
        speedBefore.set(0, 0, 0)
        push.set(0, 0, 0)
        hugging = 0
        for (let i = 0; i < 40; i++) step(1 / 60, 1, time)
      } else if (dt > 0) {
        pinsBefore.set(pins)
        pin(pins)
        hugging = hug > hugging ? hug : THREE.MathUtils.damp(hugging, hug, 6, dt)
        if (hugging > 0.004) for (let k = across; k < count; k++) at.copy(cut[k]).applyMatrix4(node.matrixWorld).toArray(shape, k * 3)
        const steps = Math.max(1, Math.min(4, Math.ceil(dt * 100)))
        speed.set(0, 0, 0)
        for (let i = 0; i < across; i++) speed.add(at.fromArray(pins, i * 3)).sub(at.fromArray(pinsBefore, i * 3))
        speed.multiplyScalar(1 / (across * dt))
        push.copy(speed).sub(speedBefore).multiplyScalar(ride / steps)
        speedBefore.copy(speed)
        for (let i = 1; i <= steps; i++) step(dt / steps, i / steps, time)
      }
      draw()
      // The knots are already in world space.
      const parent = mesh.parent
      if (parent) {
        parent.updateWorldMatrix(true, false)
        mesh.matrix.copy(inverse.copy(parent.matrixWorld).invert())
        mesh.matrixWorldNeedsUpdate = true
      }
    },
    settle() {
      fresh = true
    },
    dispose() {
      mesh.removeFromParent()
      mesh.customDepthMaterial?.dispose()
      geometry.dispose()
    },
  }
}

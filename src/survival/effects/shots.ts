import * as THREE from 'three'
import { getProjectileShapeGeometries } from '../skillShaders.ts'
import type { Projectile, ProjectileShape } from '../types.ts'

const CAPACITY = 56

const CORE_VERTEX = /* glsl */ `
varying vec3 vTint;
varying float vFacing;
varying vec3 vSpot;
void main() {
  vSpot = position;
  vec4 at = instanceMatrix * vec4(position, 1.);
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vFacing = abs(dot(n, normalize(cameraPosition - at.xyz)));
  vTint = instanceColor;
  gl_Position = projectionMatrix * viewMatrix * at;
}`

const CORE_FRAGMENT = /* glsl */ `
varying vec3 vTint;
varying float vFacing;
varying vec3 vSpot;
uniform sampler2D uNoise;
uniform float uNow;
void main() {
  // Boiling plasma: white-hot in the middle, its own colour towards the edge.
  float n = texture2D(uNoise, vSpot.xy * .34 + vSpot.z * .2 + uNow * .35).r;
  float m = texture2D(uNoise, vSpot.zy * .8 - uNow * .6).a;
  float heart = smoothstep(.42, 1., vFacing + (n - .5) * .7);
  vec3 color = mix(vTint * (.55 + 1.3 * m), vTint * 1.2 + 1.5, heart * heart * .8);
  gl_FragColor = vec4(color, 1.);
}`

const TAIL_VERTEX = /* glsl */ `
attribute vec4 aAt; // x, y, z, radius
attribute vec4 aGo; // direction, reach
attribute vec4 aTint; // colour, seed
uniform float uNow;
varying vec2 vQ;
varying vec4 vTint;
varying float vFloor;
varying float vLong;
void main() {
  vQ = position.xy;
  vTint = aTint;
  vLong = 1.;
  vFloor = position.z;
  vec4 eye;
  if (position.z > .5) {
    // The glow each shot drags across the floor.
    vec3 at = vec3(aAt.x + position.x * (1.3 + aAt.w * 3.2), .05, aAt.z + position.y * (1.3 + aAt.w * 3.2));
    vTint.w = -clamp(1. - aAt.y * .34, 0., 1.);
    eye = viewMatrix * vec4(at, 1.);
  } else {
    eye = viewMatrix * vec4(aAt.xyz, 1.);
    vec3 flow = (viewMatrix * vec4(aGo.xyz, 0.)).xyz;
    float seen = length(flow.xy);
    vec2 along = seen > .02 ? flow.xy / seen : vec2(0., 1.);
    float reach = aAt.w * 2.5 + aGo.w * seen;
    float t = position.y * .5 + .5;
    eye.xy += along * mix(-reach, aAt.w * 2.5, t) + vec2(-along.y, along.x) * position.x * aAt.w * 2.5;
    eye.z += flow.z * mix(-aGo.w, 0., t);
    // Share of the quad taken by the round head.
    vLong = reach / (aAt.w * 2.5);
    vQ.y = mix(-vLong, 1., t);
  }
  gl_Position = projectionMatrix * eye;
}`

const TAIL_FRAGMENT = /* glsl */ `
varying vec2 vQ;
varying vec4 vTint;
varying float vFloor;
varying float vLong;
uniform sampler2D uNoise;
uniform float uNow;
void main() {
  if (vFloor > .5) {
    float d = length(vQ);
    float glow = pow(max(1. - d, 0.), 2.4) * -vTint.w;
    gl_FragColor = vec4(vTint.rgb * glow * .55, 0.);
    return;
  }
  float back = max(-vQ.y, 0.);
  // The tail thins out to a point.
  float left = max(1. - back / vLong, 0.);
  float d = vQ.y > 0. ? length(vQ) : abs(vQ.x) / max(left, .02);
  float n = texture2D(uNoise, vec2(vQ.x * .22 + vTint.w, back * .11 + uNow * 1.3)).a;
  float fade = left * left;
  float body = pow(max(1. - d, 0.), 2.2) * fade * (vQ.y > 0. ? 1. : mix(1., .3 + n * 1.2, min(back, 1.)));
  vec3 color = vTint.rgb * body * 1.25 + vec3(1.) * pow(max(1. - d, 0.), 9.) * fade * fade * .7;
  if (color.r + color.g + color.b < .004) discard;
  gl_FragColor = vec4(color, 0.);
}`

export interface Shots {
  root: THREE.Group
  sync(projectiles: readonly Projectile[], time: number): void
}

/** All projectiles: one draw call per shape in flight, and one for every tail. */
export function createShots(noise: THREE.Texture): Shots {
  const root = new THREE.Group()
  root.name = 'Shots'
  const shapes = getProjectileShapeGeometries()
  const uniforms = { uNoise: { value: noise }, uNow: { value: 0 } }
  const coreMaterial = new THREE.ShaderMaterial({ uniforms, vertexShader: CORE_VERTEX, fragmentShader: CORE_FRAGMENT, fog: false })
  const cores = {} as Record<Exclude<ProjectileShape, 'mine'>, THREE.InstancedMesh>
  const tint = new THREE.Color()
  for (const shape of Object.keys(shapes) as (keyof typeof cores)[]) {
    const mesh = new THREE.InstancedMesh(shapes[shape], coreMaterial, CAPACITY)
    mesh.setColorAt(0, tint)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    cores[shape] = mesh
    root.add(mesh)
  }

  const geometry = new THREE.InstancedBufferGeometry()
  // Two quads per shot: the tail in the air and the glow on the floor (z = 1).
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6])
  const buffer = (name: string) => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4)
    attribute.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return attribute
  }
  const at = buffer('aAt')
  const go = buffer('aGo')
  const color = buffer('aTint')
  const tails = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: TAIL_VERTEX,
      fragmentShader: TAIL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  )
  tails.frustumCulled = false
  tails.renderOrder = 15
  tails.visible = false
  root.add(tails)

  const matrix = new THREE.Matrix4()
  const spot = new THREE.Vector3()
  const size = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  /** Where each shot was first seen: it lights up as it leaves its owner. */
  const starts = new Map<number, { x: number; y: number; z: number; seen: number }>()
  let frame = 0

  return {
    root,
    sync(projectiles, time) {
      uniforms.uNow.value = time
      for (const mesh of Object.values(cores)) mesh.count = 0
      let count = 0
      frame++
      for (const p of projectiles) {
        // Lightning, walls of water and iron have a look of their own.
        if (p.behavior === 'sky_bolt' || p.behavior === 'tide_ring' || p.behavior === 'mine' || p.behavior === 'anchor' || p.shape === 'mine' || count >= CAPACITY) continue
        const i = count++
        const shape = p.shape ?? 'orb'
        const mesh = cores[shape]
        const speed = Math.hypot(p.vx, p.vy, p.vz)
        let start = starts.get(p.id)
        if (!start) starts.set(p.id, (start = { x: p.x, y: p.y, z: p.z, seen: frame }))
        start.seen = frame
        const flown = Math.hypot(p.x - start.x, p.y - start.y, p.z - start.z)
        // Shots that hang in the air, like hail before it falls, are bright at once.
        const lit = speed > 4 ? Math.min(1, 0.1 + flown * 0.75) : 1
        const heading = Math.hypot(p.vx, p.vz) > 0.2 ? Math.atan2(p.vx, p.vz) : 0
        const spin = p.spinSpeed ?? (shape === 'blade' || shape === 'hex' ? 12 : shape === 'rock' || shape === 'crystal' ? 6 : 0)
        if (shape === 'bolt' || shape === 'spear') euler.set(0, heading, time * 8 + i, 'YXZ')
        else euler.set(shape === 'rock' ? time * spin * 0.7 : 0, heading + time * spin + i, 0, 'YXZ')
        matrix.compose(spot.set(p.x, p.y, p.z), turn.setFromEuler(euler), size.setScalar(p.radius * (p.fromPlayer ? 0.82 : 1) * (0.35 + 0.65 * lit)))
        // A stream of fire has no hard core, only its tails that run into each other.
        if (p.behavior !== 'breath') {
          const slot = mesh.count
          mesh.setMatrixAt(slot, matrix)
          mesh.setColorAt(slot, tint.setHex(p.color))
          mesh.count = slot + 1
        }
        at.setXYZW(i, p.x, p.y, p.z, p.radius)
        const reach = speed > 1 ? Math.min(3.4, speed * 0.17, flown) : 0
        if (speed > 0.01) go.setXYZW(i, p.vx / speed, p.vy / speed, p.vz / speed, reach)
        else go.setXYZW(i, 0, 0, 1, 0)
        tint.setHex(p.trailColor ?? p.color).multiplyScalar(lit * lit)
        color.setXYZW(i, tint.r, tint.g, tint.b, (p.id * 0.37) % 1)
      }
      if (starts.size > count) for (const [id, start] of starts) if (start.seen !== frame) starts.delete(id)
      for (const mesh of Object.values(cores)) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate = true
        mesh.instanceColor!.needsUpdate = true
      }
      tails.visible = count > 0
      geometry.instanceCount = count
      if (count > 0) at.needsUpdate = go.needsUpdate = color.needsUpdate = true
    },
  }
}

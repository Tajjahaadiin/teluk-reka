import * as THREE from 'three'

/** Shapes of light that belong to a single blow. */
export type StrikeKind = 'pierce' | 'ring' | 'dome' | 'crescent' | 'pillar'

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vRay;
varying float vHigh;
void main() {
  vUv = uv;
  vec4 at = modelMatrix * vec4(position, 1.);
  vN = normalize(mat3(modelMatrix) * normal);
  vRay = at.xyz - cameraPosition;
  vHigh = at.y;
  gl_Position = projectionMatrix * viewMatrix * at;
}`

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vRay;
varying float vHigh;
uniform float uFloor;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform vec4 uState; // share of life, power, seed, seconds
void main() {
  float t = uState.x, seed = uState.z, age = uState.w;
  float late = 1. - t;
  vec3 hot = mix(uColor, vec3(1.), .6);
  vec3 color = vec3(0.);
  #if KIND == 0
    // A thrust: the air is pushed aside in a long, thinning spike.
    float along = vUv.y;
    float across = abs(vUv.x - .5) * 2.;
    float head = 1. - pow(late, 3.);
    float width = (1. - along) * .62 + .05;
    width *= .35 + .65 * late;
    float n = texture2D(uNoise, vec2(across * .35 + seed, along * .42 - age * 2.6)).a;
    float m = texture2D(uNoise, vec2(across * .8 - seed, along * .2 - age * 3.6)).b;
    float body = smoothstep(width, width * .12, across + (n - .5) * .3 * along) * smoothstep(head + .02, head - .3, along) * smoothstep(0., .18, along);
    float core = exp(-across * across * 90. / (1.05 - along * .8)) * smoothstep(head + .02, head - .06, along);
    float rings = smoothstep(.72, 1., sin((along * 5. - age * 16.) * 3.1416)) * smoothstep(width * 1.25, width * .7, across) * smoothstep(width * .3, width * .8, across);
    color = uColor * (body * (.5 + m) * 1.3 + rings * .9 * late) + hot * core * 2.6;
    color *= late * late * 1.4;
  #elif KIND == 1
    // A full turn: a band of light racing around the hero.
    float around = vUv.x, high = vUv.y;
    float chase = fract(around - age * 2.4 + seed);
    chase *= smoothstep(1., .9, chase);
    float n = texture2D(uNoise, vec2(around * 1.6 - age * 1.8, high * .7 + seed)).a;
    float m = texture2D(uNoise, vec2(around * 3.2 - age * 3., high * 1.4)).b;
    float shape = smoothstep(0., .32, high) * smoothstep(1., .5, high);
    float edge = exp(-pow((high - .42) * 15., 2.));
    float torn = smoothstep(t * .9, t * .9 + .38, n * .7 + m * .4 + .2);
    color = uColor * shape * torn * (.4 + 1.5 * pow(chase, 3.)) + hot * edge * pow(chase, 2.) * 2.2;
    // Seen edge-on the band would end in a hard line.
    color *= late * smoothstep(.03, .5, abs(dot(normalize(vN), normalize(vRay))));
  #elif KIND == 2
    // A bubble of pressure, bright where it is seen from the side.
    float rim = pow(1. - abs(dot(normalize(vN), normalize(vRay))), 3.2);
    float n = texture2D(uNoise, vUv * vec2(3., 1.4) + seed - age * .2).a;
    float torn = smoothstep(t * .9, t * .9 + .45, n + .3);
    color = (uColor * rim * 1.7 + hot * pow(rim, 5.) * 1.1) * (.4 + n) * torn * late * late;
  #elif KIND == 3
    // A crescent that leaves the blade and flies on.
    float around = vUv.x * 2. - 1., across = vUv.y;
    float taper = pow(max(1. - around * around, 0.), .8);
    float n = texture2D(uNoise, vec2(around * .7 + seed, across * .42 - age * 1.7)).a;
    float m = texture2D(uNoise, vec2(around * 1.7 - seed, across * .9 - age * 2.2)).b;
    float inner = 1. - taper;
    float body = smoothstep(inner, 1., across) * smoothstep(1., .93, across);
    float edge = exp(-pow((across - .93) * 22., 2.)) * taper;
    float torn = smoothstep(t * .8, t * .8 + .4, n * .8 + m * .35);
    color = uColor * body * torn * taper * 1.7 + hot * edge * 2.8;
    // Where it dips into the ground it fades instead of being cut off.
    color *= pow(late, 1.3) * smoothstep(uFloor, uFloor + .5, vHigh);
  #else
    // A pillar of light, for blows that decide a duel.
    float across = abs(vUv.x - .5) * 2., up = vUv.y;
    float n = texture2D(uNoise, vec2(vUv.x * .8 + seed, up * .5 - age * 1.3)).a;
    float width = (.16 + .5 * late) * (1. - up * .55);
    float body = smoothstep(width, 0., across) * smoothstep(1., .25, up);
    float core = exp(-across * across * 60. / max(late, .05)) * smoothstep(1., .5, up);
    color = (uColor * body * (.35 + n) * 1.3 + hot * core * 2.2) * smoothstep(0., .1, t) * late;
  #endif
  color *= uState.y;
  if (color.r + color.g + color.b < .004) discard;
  gl_FragColor = vec4(color, 0.);
}`

const KINDS: Record<StrikeKind, number> = { pierce: 0, ring: 1, dome: 2, crescent: 3, pillar: 4 }

function crescentGeometry(): THREE.BufferGeometry {
  // A flat fan in front of the hero (+Z), half a turn wide.
  const across = 5
  const around = 34
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= around; i++) {
    const a = (i / around - 0.5) * Math.PI * 0.95
    for (let j = 0; j <= across; j++) {
      const v = j / across
      const r = 0.35 + 0.65 * v
      positions.push(Math.sin(a) * r, 0, Math.cos(a) * r)
      uvs.push(i / around, v)
    }
  }
  const row = across + 1
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function geometryOf(kind: StrikeKind): THREE.BufferGeometry {
  switch (kind) {
    case 'pierce': {
      // Three crossed blades of light along +Z, so it reads from every side.
      const parts = [0, 1, 2].map(i => {
        const plane = new THREE.PlaneGeometry(1, 1, 1, 12)
        plane.translate(0, 0.5, 0)
        plane.rotateX(Math.PI / 2)
        plane.rotateZ((i * Math.PI) / 3)
        return plane
      })
      const geometry = new THREE.BufferGeometry()
      const positions: number[] = []
      const normals: number[] = []
      const uvs: number[] = []
      const index: number[] = []
      for (const part of parts) {
        const base = positions.length / 3
        positions.push(...part.getAttribute('position').array)
        normals.push(...part.getAttribute('normal').array)
        uvs.push(...part.getAttribute('uv').array)
        for (const i of part.getIndex()!.array) index.push(base + i)
        part.dispose()
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geometry.setIndex(index)
      return geometry
    }
    case 'ring':
      return new THREE.CylinderGeometry(1, 0.86, 0.5, 56, 4, true)
    case 'dome':
      return new THREE.SphereGeometry(1, 40, 20)
    case 'crescent':
      return crescentGeometry()
    case 'pillar': {
      const plane = new THREE.PlaneGeometry(1, 1)
      plane.translate(0, 0.5, 0)
      return plane
    }
  }
}

interface Slot {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  kind: StrikeKind
  age: number
  life: number
  from: number
  to: number
  stretch: number
  vx: number
  vy: number
  vz: number
  power: number
}

export interface StrikeOptions {
  x: number
  y: number
  z: number
  color: number | THREE.Color
  life: number
  /** Size at the start and at the end. */
  from: number
  to: number
  power?: number
  /** Heading as in the rest of the game (0 faces +Z here). */
  yaw?: number
  pitch?: number
  roll?: number
  /** Length for a pierce, height for a pillar or ring. */
  stretch?: number
  /** Height of the ground below it. */
  floor?: number
  vx?: number
  vy?: number
  vz?: number
}

export interface Strikes {
  root: THREE.Group
  add(kind: StrikeKind, options: StrikeOptions): void
  update(dt: number, camera: THREE.Vector3): void
  clear(): void
}

const POOL: Record<StrikeKind, number> = { pierce: 4, ring: 3, dome: 3, crescent: 6, pillar: 3 }

export function createStrikes(noise: THREE.Texture): Strikes {
  const root = new THREE.Group()
  root.name = 'Strikes'
  const slots: Slot[] = []
  for (const kind of Object.keys(POOL) as StrikeKind[]) {
    const geometry = geometryOf(kind)
    for (let i = 0; i < POOL[kind]; i++) {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uNoise: { value: noise },
          uColor: { value: new THREE.Color() },
          uState: { value: new THREE.Vector4() },
          uFloor: { value: -1e3 },
        },
        defines: { KIND: KINDS[kind] },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.renderOrder = 16
      mesh.rotation.order = 'YXZ'
      root.add(mesh)
      slots.push({ mesh, kind, age: 1, life: 1, from: 1, to: 1, stretch: 1, vx: 0, vy: 0, vz: 0, power: 1 })
    }
  }

  function add(kind: StrikeKind, options: StrikeOptions) {
    let slot: Slot | null = null
    for (const other of slots) {
      if (other.kind !== kind) continue
      if (!slot || other.age / other.life > slot.age / slot.life) slot = other
    }
    if (!slot) return
    const { mesh } = slot
    slot.age = 0
    slot.life = options.life
    slot.from = options.from
    slot.to = options.to
    slot.stretch = options.stretch ?? 1
    slot.vx = options.vx ?? 0
    slot.vy = options.vy ?? 0
    slot.vz = options.vz ?? 0
    slot.power = options.power ?? 1
    mesh.position.set(options.x, options.y, options.z)
    mesh.rotation.set(options.pitch ?? 0, options.yaw ?? 0, options.roll ?? 0)
    mesh.material.uniforms.uColor.value.set(options.color)
    mesh.material.uniforms.uFloor.value = options.floor ?? -1e3
    mesh.material.uniforms.uState.value.set(0, slot.power, Math.random(), 0)
    mesh.visible = true
  }

  function update(dt: number, camera: THREE.Vector3) {
    for (const slot of slots) {
      if (!slot.mesh.visible) continue
      slot.age += dt
      const t = slot.age / slot.life
      if (t >= 1) {
        slot.mesh.visible = false
        continue
      }
      const size = slot.from + (slot.to - slot.from) * (1 - Math.pow(1 - t, 2.4))
      const { mesh } = slot
      mesh.position.x += slot.vx * dt
      mesh.position.y += slot.vy * dt
      mesh.position.z += slot.vz * dt
      if (slot.kind === 'pierce') mesh.scale.set(size, size, slot.stretch)
      else if (slot.kind === 'ring') mesh.scale.set(size, slot.stretch, size)
      else if (slot.kind === 'pillar') {
        mesh.scale.set(size, slot.stretch, size)
        mesh.rotation.y = Math.atan2(camera.x - mesh.position.x, camera.z - mesh.position.z)
      } else mesh.scale.setScalar(size)
      const state = mesh.material.uniforms.uState.value as THREE.Vector4
      state.x = t
      state.w = slot.age
    }
  }

  return {
    root,
    add,
    update,
    clear() {
      for (const slot of slots) {
        slot.mesh.visible = false
        slot.age = slot.life
      }
    },
  }
}

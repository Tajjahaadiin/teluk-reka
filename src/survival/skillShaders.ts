import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { ProjectileShape, ShaderKind, TelegraphShape } from './types.ts'

const TELEGRAPH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const TELEGRAPH_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform int uKind; // 0=swirl, 1=beam, 2=fissure, 3=fresnel, 4=hex
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float hexGrid(vec2 p) {
    p *= 5.5;
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(p, r) - h;
    vec2 b = mod(p - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
    return smoothstep(0.42, 0.49, d);
  }

  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    float ang = atan(c.y, c.x);
    float alpha = 0.0;
    vec3 col = mix(uColorA, uColorB, uProgress);

    if (uKind == 0) {
      // Swirl Vortex Shader (Map 1 & 8)
      float spiral = sin(ang * 5.0 + r * 14.0 - uTime * 8.0) * 0.5 + 0.5;
      float ring = smoothstep(0.98, 0.86, r) * smoothstep(0.08, 0.25, r);
      float edge = smoothstep(0.82, 0.96, r) * smoothstep(1.0, 0.96, r);
      float fill = smoothstep(uProgress + 0.05, uProgress - 0.05, r) * 0.42;
      alpha = (spiral * 0.55 * ring + edge * 0.95 + fill) * smoothstep(1.0, 0.94, r);
      col = mix(uColorA, uColorB, spiral * 0.65 + edge * 0.35);
    } else if (uKind == 1) {
      // Scrolling Beam / Lane Shader (Map 2, 9, 11)
      float core = exp(-abs(c.x) * 4.2);
      float chev = sin((vUv.y * 16.0 - uTime * 11.0) + abs(c.x) * 4.0) * 0.5 + 0.5;
      float flicker = 0.82 + 0.18 * sin(uTime * 36.0 + vUv.y * 22.0);
      float edge = smoothstep(0.75, 0.95, abs(c.x)) * 0.85;
      float sweep = smoothstep(uProgress + 0.08, uProgress - 0.04, vUv.y) * 0.35;
      alpha = (core * 0.72 + chev * 0.32 + edge + sweep) * flicker;
      col = mix(uColorA, uColorB, core * 0.7 + chev * 0.3);
    } else if (uKind == 2) {
      // Molten Fissure Crack Shader (Map 3 & 10)
      float crackA = abs(sin(c.x * 12.0 + sin(c.y * 9.0 + uTime * 2.0) * 1.4));
      float crackB = abs(sin((c.x * 0.7 + c.y * 0.7) * 14.0 - uTime * 1.5));
      float cracks = (smoothstep(0.18, 0.0, crackA) + smoothstep(0.16, 0.0, crackB)) * 0.85;
      float heat = smoothstep(1.0, 0.15, r) * (0.28 + 0.45 * uProgress);
      float rim = smoothstep(0.84, 0.96, r) * smoothstep(1.0, 0.96, r);
      alpha = clamp(cracks * smoothstep(1.0, 0.4, r) + heat + rim * 0.9, 0.0, 1.0);
      col = mix(uColorA, uColorB, clamp(cracks + rim * 0.5, 0.0, 1.0));
    } else if (uKind == 4) {
      // Hex-Grid Reactor Shield Shader (Map 5 & 12)
      float grid = hexGrid(c);
      float wave = smoothstep(0.10, 0.0, abs(r - uProgress));
      float rim = smoothstep(0.84, 0.97, r) * smoothstep(1.0, 0.97, r);
      alpha = clamp((grid * 0.52 + 0.16 + wave * 0.85 + rim * 0.95) * smoothstep(1.02, 0.94, r), 0.0, 1.0);
      col = mix(uColorA, uColorB, clamp(grid * 0.6 + wave, 0.0, 1.0));
    } else {
      // Fresnel Impact / Expanding Ring Shader (Map 4, 6, 7, 13, 14)
      float ring = smoothstep(0.09, 0.0, abs(r - uProgress));
      float outer = smoothstep(0.85, 0.97, r) * smoothstep(1.0, 0.97, r);
      float pulse = 0.5 + 0.5 * sin(uTime * 16.0 - r * 10.0);
      float fill = smoothstep(uProgress + 0.04, 0.0, r) * (0.22 + 0.22 * pulse);
      alpha = clamp((ring * 0.95 + outer * 0.95 + fill) * smoothstep(1.02, 0.94, r), 0.0, 1.0);
      col = mix(uColorA, uColorB, clamp(ring + outer * 0.5, 0.0, 1.0));
    }

    alpha *= uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`

export function createTelegraphShaderMaterial(kind: ShaderKind = 'fresnel', colorA = 0xff5a26, colorB = 0xffffff) {
  return new THREE.ShaderMaterial({
    vertexShader: TELEGRAPH_VERT,
    fragmentShader: TELEGRAPH_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 0.85 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uKind: { value: shaderKindToInt(kind) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}

export function shaderKindToInt(kind: ShaderKind, shape?: TelegraphShape): number {
  if (shape === 'hex_zone') return 4
  switch (kind) {
    case 'swirl':
      return 0
    case 'beam':
      return 1
    case 'fissure':
      return 2
    default:
      return 3
  }
}

export interface TelegraphShapeGeometries {
  readonly circle: THREE.BufferGeometry
  readonly donut_ring: THREE.BufferGeometry
  readonly line_lane: THREE.BufferGeometry
  readonly cross_x: THREE.BufferGeometry
  readonly cone_sector: THREE.BufferGeometry
  readonly hex_zone: THREE.BufferGeometry
}

let _telegraphGeos: TelegraphShapeGeometries | null = null

export function getTelegraphShapeGeometries(): TelegraphShapeGeometries {
  if (_telegraphGeos) return _telegraphGeos

  const circle = new THREE.CircleGeometry(1, 36)
  circle.rotateX(-Math.PI / 2)

  const donut_ring = new THREE.RingGeometry(0.54, 1.0, 40)
  donut_ring.rotateX(-Math.PI / 2)

  const line_lane = new THREE.PlaneGeometry(1, 1)
  line_lane.rotateX(-Math.PI / 2)
  line_lane.translate(0, 0, 0.5)

  const armA = new THREE.PlaneGeometry(0.28, 2.0)
  armA.rotateX(-Math.PI / 2)
  armA.rotateY(Math.PI / 4)
  const armB = new THREE.PlaneGeometry(0.28, 2.0)
  armB.rotateX(-Math.PI / 2)
  armB.rotateY(-Math.PI / 4)
  const cross_x = mergeGeometries([armA, armB], false) ?? armA
  armA.dispose()
  armB.dispose()

  const cone_sector = new THREE.CircleGeometry(1, 24, -Math.PI * 0.35, Math.PI * 0.7)
  cone_sector.rotateX(-Math.PI / 2)
  cone_sector.rotateY(-Math.PI / 2)

  const hex_zone = new THREE.CircleGeometry(1, 6)
  hex_zone.rotateX(-Math.PI / 2)

  _telegraphGeos = { circle, donut_ring, line_lane, cross_x, cone_sector, hex_zone }
  return _telegraphGeos
}

export interface ProjectileShapeGeometries {
  readonly orb: THREE.BufferGeometry
  readonly blade: THREE.BufferGeometry
  readonly crystal: THREE.BufferGeometry
  readonly bolt: THREE.BufferGeometry
  readonly rock: THREE.BufferGeometry
  readonly spear: THREE.BufferGeometry
  readonly hex: THREE.BufferGeometry
}

let _projGeos: ProjectileShapeGeometries | null = null

export function getProjectileShapeGeometries(): ProjectileShapeGeometries {
  if (_projGeos) return _projGeos

  const orb = new THREE.IcosahedronGeometry(1, 1)

  const blade = new THREE.CylinderGeometry(1.18, 1.18, 0.16, 14)
  blade.scale(1.0, 1.0, 0.78)

  const crystal = new THREE.OctahedronGeometry(0.95, 0)
  crystal.scale(0.72, 1.35, 0.72)

  const bolt = new THREE.CylinderGeometry(0.14, 0.42, 2.35, 6)
  bolt.rotateX(Math.PI / 2)

  const rock = new THREE.DodecahedronGeometry(1.05, 0)

  const spear = new THREE.ConeGeometry(0.42, 2.45, 8)
  spear.rotateX(Math.PI / 2)

  const hex = new THREE.CylinderGeometry(1.12, 1.12, 0.24, 6)

  _projGeos = { orb, blade, crystal, bolt, rock, spear, hex }
  return _projGeos
}

export interface SpawnTelegraphOptions {
  shape: TelegraphShape
  x: number
  y?: number
  z: number
  rotY?: number
  radius?: number
  length?: number
  width?: number
  duration: number
  color: number
  secondaryColor?: number
  shaderKind?: ShaderKind
}

interface TelegraphSlot {
  active: boolean
  age: number
  duration: number
  mesh: THREE.Mesh
  mat: THREE.ShaderMaterial
}

/** Pooled 16-slot floor telegraph & dual-beam laser sweep controller (zero per-frame allocation). */
export function createSkillTelegraphPool(slotCount = 16) {
  const root = new THREE.Group()
  root.name = 'SkillTelegraphPool'
  const geos = getTelegraphShapeGeometries()

  const slots: TelegraphSlot[] = []
  for (let i = 0; i < slotCount; i++) {
    const mat = createTelegraphShaderMaterial('fresnel', 0xff5a26, 0xffffff)
    const mesh = new THREE.Mesh(geos.circle, mat)
    mesh.visible = false
    mesh.renderOrder = 3
    root.add(mesh)
    slots.push({ active: false, age: 0, duration: 0.6, mesh, mat })
  }

  // Dual-beam 3D sweeping laser (Nova Storg Map 11)
  const beamGroup = new THREE.Group()
  beamGroup.visible = false
  const beamMat = createTelegraphShaderMaterial('beam', 0xb84dff, 0x3ef2ff)
  const beamCoreGeo = new THREE.CylinderGeometry(0.18, 0.22, 1, 10, 1, true)
  beamCoreGeo.rotateX(Math.PI / 2)
  beamCoreGeo.translate(0, 0, 0.5)
  const beamFloorGeo = geos.line_lane
  const beamMeshes: THREE.Mesh[] = []
  const beamFloorMeshes: THREE.Mesh[] = []
  for (let i = 0; i < 2; i++) {
    const bm = new THREE.Mesh(beamCoreGeo, beamMat)
    bm.rotation.y = i * Math.PI
    bm.renderOrder = 5
    const fm = new THREE.Mesh(beamFloorGeo, beamMat)
    fm.rotation.y = i * Math.PI
    fm.renderOrder = 3
    beamGroup.add(bm, fm)
    beamMeshes.push(bm)
    beamFloorMeshes.push(fm)
  }
  root.add(beamGroup)

  let elapsed = 0
  let beamFade = 0

  function spawn(opts: SpawnTelegraphOptions) {
    const slot = slots.find(s => !s.active) ?? slots[0]
    slot.active = true
    slot.age = 0
    slot.duration = Math.max(0.12, opts.duration)

    slot.mesh.geometry = geos[opts.shape]
    slot.mesh.visible = true
    slot.mesh.position.set(opts.x, opts.y ?? 0.055, opts.z)
    slot.mesh.rotation.set(0, opts.rotY ?? 0, 0)

    if (opts.shape === 'line_lane') {
      slot.mesh.scale.set(opts.width ?? 2.2, 1, opts.length ?? 11)
    } else {
      const r = opts.radius ?? 4.5
      slot.mesh.scale.set(r, 1, r)
    }

    const kind = opts.shaderKind ?? (opts.shape === 'line_lane' ? 'beam' : opts.shape === 'hex_zone' ? 'fresnel' : 'fresnel')
    slot.mat.uniforms.uKind.value = shaderKindToInt(kind, opts.shape)
    slot.mat.uniforms.uColorA.value.setHex(opts.color)
    slot.mat.uniforms.uColorB.value.setHex(opts.secondaryColor ?? 0xffffff)
    slot.mat.uniforms.uProgress.value = 0
    slot.mat.uniforms.uOpacity.value = 0.88
  }

  function setBeamSweep(active: boolean, x: number, y: number, z: number, angle: number, length: number, color: number) {
    if (!active) {
      beamFade = 0
      beamGroup.visible = false
      return
    }
    beamFade = 0.16
    beamGroup.visible = true
    beamGroup.position.set(x, y, z)
    beamGroup.rotation.y = angle
    beamMat.uniforms.uColorA.value.setHex(color)
    beamMat.uniforms.uOpacity.value = 0.92
    for (let i = 0; i < 2; i++) {
      beamMeshes[i].scale.set(1, 1, length)
      beamFloorMeshes[i].position.y = -y + 0.06
      beamFloorMeshes[i].scale.set(1.25, 1, length)
    }
  }

  function update(dt: number) {
    elapsed += dt
    for (const slot of slots) {
      if (!slot.active) continue
      slot.age += dt
      const t = Math.min(1, slot.age / slot.duration)
      slot.mat.uniforms.uTime.value = elapsed
      slot.mat.uniforms.uProgress.value = t
      slot.mat.uniforms.uOpacity.value = t < 0.85 ? 0.48 + 0.45 * t : (1 - t) / 0.15 * 0.92
      if (slot.age >= slot.duration) {
        slot.active = false
        slot.mesh.visible = false
      }
    }
    if (beamFade > 0) {
      beamFade = Math.max(0, beamFade - dt)
      beamMat.uniforms.uTime.value = elapsed
      beamMat.uniforms.uProgress.value = (elapsed * 1.4) % 1
      if (beamFade <= 0) beamGroup.visible = false
    }
  }

  function clear() {
    for (const slot of slots) {
      slot.active = false
      slot.mesh.visible = false
    }
    beamFade = 0
    beamGroup.visible = false
  }

  return { root, spawn, setBeamSweep, update, clear }
}

import * as THREE from 'three'

const SAMPLES = 22
/** Points drawn between two recorded frames, so fast swings stay round. */
const STEPS = 6
const ROWS = (SAMPLES - 1) * STEPS + 1

const VERTEX = /* glsl */ `
attribute vec4 aTrail; // age, across, heat, distance
varying vec4 vTrail;
void main() {
  vTrail = aTrail;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
}`

const FRAGMENT = /* glsl */ `
varying vec4 vTrail;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uTime;
void main() {
  float age = vTrail.x, across = vTrail.y, heat = vTrail.z;
  if (age >= 1. || heat < .01) discard;
  // Torn, wind-combed streaks that run along the swing.
  vec4 a = texture2D(uNoise, vec2(vTrail.w * .05 - uTime * .12, across * .62));
  vec4 b = texture2D(uNoise, vec2(vTrail.w * .11, across * 1.7 + .3));
  float streak = a.a * .62 + b.b * .5;
  float young = 1. - age;
  // 0..1 is the blade itself, beyond it only moving air.
  float blade = smoothstep(0., .5, across) * smoothstep(1.02, .97, across);
  float edge = exp(-pow((across - .96) * 13., 2.));
  float wind = smoothstep(.95, 1.02, across) * smoothstep(1.6, 1.04, across) * heat;
  float torn = smoothstep(age * .85, age * .85 + .4, streak + young * .35);
  float body = blade * torn * young * young * .75;
  float line = edge * pow(young, 1.5) * 1.7;
  float air = wind * torn * pow(young, 2.2) * .8 * streak;
  vec3 hot = mix(uColor, vec3(1.), .62);
  vec3 color = uColor * (body * 1.6 + air * 1.5) + hot * line * 1.7 + hot * pow(young, 9.) * blade * 1.5;
  color *= .42 + heat * .85;
  gl_FragColor = vec4(color, 0.);
}`

interface Sample {
  base: THREE.Vector3
  tip: THREE.Vector3
  born: number
  heat: number
  run: number
}

export interface Ribbon {
  mesh: THREE.Mesh
  /** Records where the blade is now; heat 0 leaves no trail. */
  record(base: THREE.Vector3, tip: THREE.Vector3, heat: number, color: THREE.Color): void
  setNoise(noise: THREE.Texture): void
  update(dt: number): void
  clear(): void
}

/** The trail a swinging blade cuts into the air. */
export function createRibbon(life = 0.26): Ribbon {
  const samples: Sample[] = []
  const spare: Sample[] = Array.from({ length: SAMPLES }, () => ({
    base: new THREE.Vector3(),
    tip: new THREE.Vector3(),
    born: 0,
    heat: 0,
    run: 0,
  }))
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(ROWS * 9), 3).setUsage(THREE.DynamicDrawUsage)
  const trail = new THREE.BufferAttribute(new Float32Array(ROWS * 12), 4).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('aTrail', trail)
  const index: number[] = []
  for (let i = 0; i < ROWS - 1; i++) {
    const a = i * 3
    index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4)
  }
  geometry.setIndex(index)
  const uniforms = {
    uNoise: { value: null as THREE.Texture | null },
    uColor: { value: new THREE.Color(1, 1, 1) },
    uTime: { value: 0 },
  }
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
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
    }),
  )
  mesh.name = 'WeaponRibbon'
  mesh.frustumCulled = false
  mesh.renderOrder = 18
  mesh.visible = false
  mesh.matrixAutoUpdate = false

  let now = 0
  const base = new THREE.Vector3()
  const tip = new THREE.Vector3()

  function spline(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number) {
    const t2 = t * t
    const t3 = t2 * t
    const k0 = -0.5 * t3 + t2 - 0.5 * t
    const k1 = 1.5 * t3 - 2.5 * t2 + 1
    const k2 = -1.5 * t3 + 2 * t2 + 0.5 * t
    const k3 = 0.5 * t3 - 0.5 * t2
    out.set(a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3, a.z * k0 + b.z * k1 + c.z * k2 + d.z * k3)
  }

  return {
    mesh,
    setNoise(noise) {
      uniforms.uNoise.value = noise
    },
    record(nextBase, nextTip, heat, color) {
      const last = samples[0]
      if (heat <= 0 && (!last || last.heat <= 0)) return
      uniforms.uColor.value.copy(color)
      const sample = samples.length >= SAMPLES ? samples.pop()! : spare.pop()!
      sample.base.copy(nextBase)
      sample.tip.copy(nextTip)
      sample.born = now
      sample.heat = heat
      sample.run = last ? last.run + last.tip.distanceTo(nextTip) : 0
      samples.unshift(sample)
    },
    update(dt) {
      now += dt
      uniforms.uTime.value = now
      while (samples.length > 0 && now - samples[samples.length - 1].born > life) spare.push(samples.pop()!)
      mesh.visible = samples.length > 1
      if (!mesh.visible) return
      let row = 0
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[Math.max(0, i - 1)]
        const b = samples[i]
        const c = samples[i + 1]
        const d = samples[Math.min(samples.length - 1, i + 2)]
        const steps = i === samples.length - 2 ? STEPS + 1 : STEPS
        for (let s = 0; s < steps; s++) {
          const t = s / STEPS
          spline(base, a.base, b.base, c.base, d.base, t)
          spline(tip, a.tip, b.tip, c.tip, d.tip, t)
          const p = row * 9
          const q = row * 12
          const age = (now - (b.born + (c.born - b.born) * t)) / life
          const heat = b.heat + (c.heat - b.heat) * t
          const run = b.run + (c.run - b.run) * t
          const reach = 0.35 + heat * 0.35
          position.array[p] = base.x
          position.array[p + 1] = base.y
          position.array[p + 2] = base.z
          position.array[p + 3] = tip.x
          position.array[p + 4] = tip.y
          position.array[p + 5] = tip.z
          position.array[p + 6] = tip.x + (tip.x - base.x) * reach
          position.array[p + 7] = tip.y + (tip.y - base.y) * reach
          position.array[p + 8] = tip.z + (tip.z - base.z) * reach
          for (let k = 0; k < 3; k++) {
            trail.array[q + k * 4] = age
            trail.array[q + k * 4 + 1] = k === 2 ? 1.6 : k
            trail.array[q + k * 4 + 2] = heat
            trail.array[q + k * 4 + 3] = run
          }
          row += 1
        }
      }
      geometry.setDrawRange(0, (row - 1) * 12)
      position.clearUpdateRanges()
      trail.clearUpdateRanges()
      position.addUpdateRange(0, row * 9)
      trail.addUpdateRange(0, row * 12)
      position.needsUpdate = true
      trail.needsUpdate = true
    },
    clear() {
      while (samples.length > 0) spare.push(samples.pop()!)
      mesh.visible = false
    },
  }
}

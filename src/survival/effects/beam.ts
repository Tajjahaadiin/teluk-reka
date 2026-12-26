import * as THREE from 'three'

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vFloor;
attribute float aFloor;
void main() {
  vUv = uv;
  vFloor = aFloor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vFloor;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform vec2 uState; // strength, seconds
uniform float uLength;
void main() {
  float across = min(abs(vUv.x - .5) * 2., 1.), along = vUv.y * uLength;
  float time = uState.y;
  float n = texture2D(uNoise, vec2(across * .3, along * .06 - time * 1.4)).a;
  float bolt = texture2D(uNoise, vec2(.2, along * .045 - time * .9)).r - .5;
  vec3 hot = mix(uColor, vec3(1.), .72);
  vec3 color;
  if (vFloor > .5) {
    color = uColor * pow(1. - across, 2.6) * (.5 + n) * .9 + hot * exp(-across * across * 60.) * .9;
  } else {
    float core = exp(-pow((across + bolt * .18) * 4.4, 2.));
    float shell = pow(max(1. - across, 0.), 2.) * (.35 + n * 1.2);
    color = hot * core * 3.4 + uColor * shell * 1.5;
  }
  color *= smoothstep(0., .04, vUv.y) * smoothstep(1., .86, vUv.y) * uState.x * (.9 + .1 * sin(time * 60.));
  gl_FragColor = vec4(color, 0.);
}`

export interface Beam {
  root: THREE.Group
  set(active: boolean, x: number, y: number, z: number, angle: number, length: number, color: number): void
  update(dt: number): void
  clear(): void
}

/** Two opposite rays that sweep around their owner. */
export function createBeam(noise: THREE.Texture): Beam {
  const positions: number[] = []
  const uvs: number[] = []
  const floors: number[] = []
  const index: number[] = []
  for (const back of [1, -1]) {
    for (let plane = 0; plane < 4; plane++) {
      const base = positions.length / 3
      const floor = plane === 3
      const angle = floor ? 0 : (plane * Math.PI) / 3
      const width = floor ? 1.1 : 0.46
      const dx = Math.cos(angle) * width
      const dy = Math.sin(angle) * width
      for (const [side, along] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
        positions.push(side * dx, floor ? -1 : side * dy, along * back)
        uvs.push(side * 0.5 + 0.5, along)
        floors.push(floor ? 1 : 0)
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('aFloor', new THREE.Float32BufferAttribute(floors, 1))
  geometry.setIndex(index)
  const uniforms = {
    uNoise: { value: noise },
    uColor: { value: new THREE.Color() },
    uState: { value: new THREE.Vector2() },
    uLength: { value: 10 },
  }
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      // The floor strip sits one unit below; it is moved to the real floor here.
      vertexShader: VERTEX.replace('vec4(position, 1.)', 'vec4(position.x, aFloor > .5 ? -uDrop : position.y, position.z, 1.)').replace(
        'attribute float aFloor;',
        'attribute float aFloor;\nuniform float uDrop;',
      ),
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
  const drop = { value: 1 }
  Object.assign(mesh.material.uniforms, { uDrop: drop })
  mesh.frustumCulled = false
  mesh.renderOrder = 16
  const root = new THREE.Group()
  root.name = 'SweepingBeam'
  root.visible = false
  root.add(mesh)
  let hold = 0
  return {
    root,
    set(active, x, y, z, angle, length, color) {
      if (!active) {
        hold = 0
        return
      }
      hold = 0.16
      root.position.set(x, y, z)
      root.rotation.y = angle
      root.scale.set(1, 1, length)
      drop.value = y - 0.06
      uniforms.uLength.value = length
      uniforms.uColor.value.setHex(color)
    },
    update(dt) {
      hold = Math.max(0, hold - dt)
      uniforms.uState.value.y += dt
      uniforms.uState.value.x += ((hold > 0 ? 1 : 0) - uniforms.uState.value.x) * Math.min(1, dt * 14)
      root.visible = uniforms.uState.value.x > 0.02
    },
    clear() {
      hold = 0
      uniforms.uState.value.x = 0
      root.visible = false
    },
  }
}

import * as THREE from 'three'

const VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vRay;
varying vec3 vP;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.);
  vP = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vRay = at.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * at;
}`

const FRAGMENT = /* glsl */ `
varying vec3 vN;
varying vec3 vRay;
varying vec3 vP;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform vec4 uState; // shown, blow, parry window, seconds
uniform vec3 uFrom;

float hex(vec2 p) {
  vec2 r = vec2(1., 1.7320508), h = r * .5;
  vec2 a = mod(p, r) - h, b = mod(p - h, r) - h;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  return max(abs(g.x), dot(abs(g), normalize(r)));
}
void main() {
  vec3 p = normalize(vP);
  float rim = pow(1. - abs(dot(normalize(vN), normalize(vRay))), 2.6);
  float cells = smoothstep(.43, .5, hex(vec2(atan(p.x, p.z) * 3.4, p.y * 3.6)));
  float n = texture2D(uNoise, vec2(atan(p.x, p.z) * .3, p.y * .4 - uState.w * .08)).r;
  // Only the side that faces the enemy is dense.
  float side = smoothstep(-.35, .85, dot(p, uFrom));
  // A blow runs through the shell as a ring.
  float away = acos(clamp(dot(p, uFrom), -1., 1.));
  float wave = exp(-pow((away - (1. - uState.y) * 2.6) * 5., 2.)) * uState.y;
  vec3 gold = vec3(1.4, .95, .38);
  vec3 tint = mix(uColor, gold, uState.z);
  vec3 color = tint * (rim * (.5 + .5 * side) + cells * side * (.12 + .5 * uState.z + wave * 1.6) * (.4 + n));
  color += (tint + .25) * wave * (.5 + cells) * 1.7;
  color += tint * uState.z * rim * 1.3;
  color *= uState.x;
  gl_FragColor = vec4(color, 0.);
}`

export interface Shield {
  mesh: THREE.Mesh
  /** `fromX, fromZ` points at whoever it holds off. */
  set(active: boolean, parry: boolean, x: number, y: number, z: number, fromX: number, fromZ: number, radius?: number): void
  strike(): void
  update(dt: number): void
  clear(): void
}

const RADIUS = 1.2

/** A shell of light that hardens on the side it is struck from. */
export function createShield(noise: THREE.Texture, { color = 0x35d8c6, power = 1 } = {}): Shield {
  const uniforms = {
    uNoise: { value: noise },
    uColor: { value: new THREE.Color(color).multiplyScalar(power) },
    uState: { value: new THREE.Vector4() },
    uFrom: { value: new THREE.Vector3(0, 0.2, 1) },
  }
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 40, 26),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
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
  mesh.name = 'Shield'
  mesh.visible = false
  mesh.renderOrder = 17
  let on = false
  let parry = false
  let size = 1
  const state = uniforms.uState.value
  return {
    mesh,
    set(active, parryWindow, x, y, z, fromX, fromZ, radius = RADIUS) {
      on = active
      parry = active && parryWindow
      size = radius / RADIUS
      mesh.position.set(x, y + 0.92, z)
      const length = Math.hypot(fromX, fromZ)
      if (length > 0.01) uniforms.uFrom.value.set(fromX / length, 0.18, fromZ / length).normalize()
    },
    strike() {
      state.y = 1
      state.x = Math.max(state.x, 0.9)
    },
    update(dt) {
      state.w += dt
      state.x += ((on ? 1 : 0) - state.x) * Math.min(1, dt * (on ? 22 : 11))
      state.y = Math.max(0, state.y - dt * 2.8)
      state.z += ((parry ? 1 : 0) - state.z) * Math.min(1, dt * 18)
      mesh.visible = state.x > 0.01
      mesh.scale.setScalar(size * (0.86 + 0.14 * Math.min(1, state.x * 1.1) + state.y * 0.06))
    },
    clear() {
      on = parry = false
      state.set(0, 0, 0, 0)
      mesh.visible = false
    },
  }
}

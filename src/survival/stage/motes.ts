import * as THREE from 'three'
import type { MapArenaTheme } from '../types.ts'
import { airUniform } from './air.ts'
import type { Mood } from './moods.ts'
import { seeded } from './shapes.ts'

const COUNT = 420
const BOX = 34

/** Rise, sway, size, share of soft discs (the rest are sharp glints). */
const MODES: Record<MapArenaTheme['ambientParticleMode'], [number, number, number, number]> = {
  spray: [0.16, 0.7, 0.05, 0.25],
  gold_petals: [-0.24, 1.3, 0.085, 0.75],
  steam: [0.3, 0.9, 0.07, 0.6],
  prism_up: [0.5, 0.45, 0.06, 0.1],
  mist: [0.07, 1.1, 0.06, 0.4],
  embers: [0.85, 0.8, 0.05, 0],
  ash: [-0.3, 1.2, 0.07, 1],
}

const VERTEX = /* glsl */ `
attribute vec3 aHome;
attribute vec3 aDice;
uniform vec4 uAir[4];
uniform vec4 uMode;
uniform float uPixels, uRage;
varying vec2 vLight;
void main() {
  float time = uAir[3].w;
  float rise = uMode.x * (.5 + aDice.x) * (1. + uRage * 1.4);
  vec3 p = aHome * vec3(${BOX}., 8.5, ${BOX}.);
  p.y += time * rise;
  p.x += time * -.32 + sin(time * (.35 + aDice.y * .4) + aDice.z * 40.) * uMode.y;
  p.z += time * .2 + cos(time * (.3 + aDice.x * .4) + aDice.y * 40.) * uMode.y;
  // A box of air that travels with the camera.
  vec3 middle = vec3(cameraPosition.x, 4.1, cameraPosition.z);
  vec3 box = vec3(${BOX}., 8.5, ${BOX}.);
  p = mod(p - middle + box * .5, box) + middle - box * .5;
  vec4 eye = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * eye;
  float far = -eye.z;
  gl_PointSize = clamp(uPixels * uMode.z * (.4 + aDice.z) / max(far, .2), 1., 40.);
  float side = 1. - smoothstep(.36, .5, max(abs(p.x - middle.x), abs(p.z - middle.z)) / ${BOX}.);
  float twinkle = .45 + .55 * sin(time * (1.2 + aDice.x * 2.6) + aDice.y * 60.);
  vLight = vec2(side * smoothstep(.6, 2.2, far) * smoothstep(-.1, .5, p.y) * twinkle, step(aDice.x, uMode.w));
}`

const FRAGMENT = /* glsl */ `
varying vec2 vLight;
uniform vec3 uTint;
uniform float uRage;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float d = dot(q, q);
  if (d > 1. || vLight.x < .01) discard;
  float soft = (1. - d);
  float glint = exp(-d * 7.) * 2.6;
  gl_FragColor = vec4(uTint * mix(glint, soft * .55, vLight.y) * (1. + uRage), vLight.x * soft);
}`

export interface Motes {
  points: THREE.Points
  setMood(mood: Mood, tint: number, mode: MapArenaTheme['ambientParticleMode']): void
  setRage(rage: number): void
  setPixels(height: number): void
}

/** Drifting specks of light, moved entirely by the graphics card. */
export function createMotes(): Motes {
  const random = seeded(51739)
  const home = new Float32Array(COUNT * 3).map(() => random())
  const dice = new Float32Array(COUNT * 3).map(() => random())
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3))
  geometry.setAttribute('aHome', new THREE.BufferAttribute(home, 3))
  geometry.setAttribute('aDice', new THREE.BufferAttribute(dice, 3))
  const uniforms = {
    uAir: airUniform,
    uMode: { value: new THREE.Vector4(...MODES.spray) },
    uTint: { value: new THREE.Color() },
    uPixels: { value: 900 },
    uRage: { value: 0 },
  }
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  )
  points.name = 'DriftingLight'
  points.frustumCulled = false
  points.userData.noOcclude = true
  points.renderOrder = 4
  return {
    points,
    setMood(mood, tint, mode) {
      uniforms.uMode.value.set(...MODES[mode])
      uniforms.uTint.value.setHex(tint).lerp(new THREE.Color(mood.coral), mode === 'spray' || mode === 'gold_petals' ? 0.8 : 0.3)
    },
    setRage(rage) {
      uniforms.uRage.value = rage
    },
    setPixels(height) {
      uniforms.uPixels.value = height
    },
  }
}

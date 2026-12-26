import * as THREE from 'three'
import { ARENA_SEA_LEVEL, arenaHeight, arenaShoreRadiusAt } from '../arena.ts'
import { airUniform } from './air.ts'
import { createSievedTwin, createStoneMaterial, type LandPictures, type StoneOptions } from './land.ts'
import type { Mood } from './moods.ts'
import { block, fbm3, horn, placed, seeded, ShapePile, shaft, turned } from './shapes.ts'
import { SIGHT_GLSL, sightUniforms } from './sight.ts'

const TAU = Math.PI * 2
const PALE = 0xb4a68c
const GREY = 0x958d80
const DARK = 0x6f6b66
const BONE = 0xcfc3a6
/** Half width of a brazier (metres). */
const BOWL = 0.95

/** 0 is straight ahead of the starting position, positive to the right. */
function around(degrees: number, radius: number): [number, number] {
  const a = (degrees * Math.PI) / 180
  return [Math.sin(a) * radius, -Math.cos(a) * radius]
}

const foot = (x: number, z: number) => Math.max(-1.7, arenaHeight(x, z)) - 0.25

/** Darkens stone near the water and under ledges. */
const footShade = (base: number) => (_x: number, y: number) => 0.62 + 0.38 * Math.min(1, Math.max(0, (y - base) / 1.6))

function column(pile: ShapePile, x: number, z: number, height: number, broken: boolean, seed: number, radius = 0.86) {
  const y = foot(x, z)
  const turn = seed * 1.7
  const shade = footShade(y)
  pile.home = [x, z, radius * 1.3]
  pile.add(block(radius * 3.1, 1.1, radius * 3.1, seed, 0.09), GREY, placed(x, y + 0.5, z, 0, turn, 0), shade)
  pile.add(
    turned([[0, 0], [1.38, 0], [1.42, 0.12], [1.34, 0.26], [1.12, 0.32], [1.1, 0.4], [1.2, 0.48], [1.2, 0.6], [1.04, 0.7], [0, 0.7]]),
    PALE,
    placed(x, y + 1.02, z, 0, turn, 0, radius, 1, radius),
    shade,
  )
  pile.add(shaft(radius, height, seed, broken), PALE, placed(x, y + 1.7, z, 0, turn, 0), shade)
  if (!broken) capital(pile, x, y + 1.7 + height, z, radius, turn, seed)
  pile.home = null
}

/** Capital shaped like an opening shell. */
function capital(pile: ShapePile, x: number, y: number, z: number, radius: number, turn: number, seed: number) {
  const shell = turned([[0.8, 0], [0.92, 0.05], [0.9, 0.14], [0.86, 0.2], [0.95, 0.42], [1.2, 0.72], [1.44, 0.9], [1.42, 1], [0, 1]], 40)
  const position = shell.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i)
    const pz = position.getZ(i)
    const py = position.getY(i)
    const a = Math.atan2(pz, px)
    const rib = 1 + 0.075 * Math.abs(Math.cos(a * 10)) * Math.min(1, py * 1.6)
    position.setXYZ(i, px * rib, py, pz * rib)
  }
  shell.computeVertexNormals()
  pile.add(shell, PALE, placed(x, y, z, 0, turn, 0, radius, 1.05, radius))
  pile.add(block(radius * 3, 0.42, radius * 3, seed + 3, 0.12), GREY, placed(x, y + 1.24, z, 0, turn, 0))
}

/** Arch of single wedge stones between two points; `kept` is the share still standing. */
function arch(pile: ShapePile, ax: number, az: number, bx: number, bz: number, y: number, kept: number, seed: number) {
  const span = Math.hypot(bx - ax, bz - az)
  const yaw = Math.atan2(-(bz - az), bx - ax)
  const radius = span / 2 - 0.2
  const random = seeded(seed)
  const stones = 15
  const mx = (ax + bx) / 2
  const mz = (az + bz) / 2
  for (let i = 0; i < stones; i++) {
    const t = (i + 0.5) / stones
    if (t > kept) continue
    const a = Math.PI * (1 - t)
    const deep = i === 7 ? 1.5 : 1.22
    const r = radius + deep / 2
    const wedge = block(((Math.PI * r) / stones) * 1.06, deep, 1.5 + random() * 0.16, seed + i, 0.09)
    const lx = Math.cos(a) * r
    const ly = Math.sin(a) * r
    const place = placed(mx, y, mz, 0, yaw, 0).multiply(placed(lx, ly, (random() - 0.5) * 0.08, 0, 0, a - Math.PI / 2 + (random() - 0.5) * 0.03))
    pile.add(wedge, i % 3 === 0 ? GREY : PALE, place)
  }
}

function brazier(stone: ShapePile, metal: ShapePile, x: number, z: number, seed: number): THREE.Vector3 {
  const y = foot(x, z)
  const shade = footShade(y)
  stone.home = metal.home = [x, z, BOWL]
  stone.add(block(1.5, 0.9, 1.5, seed, 0.1), DARK, placed(x, y + 0.42, z, 0, seed, 0), shade)
  stone.add(block(1.16, 0.6, 1.16, seed + 1, 0.1), GREY, placed(x, y + 1.1, z, 0, seed, 0), shade)
  stone.add(
    turned([[0.5, 0], [0.42, 0.16], [0.34, 0.5], [0.33, 1.1], [0.4, 1.5], [0.56, 1.64], [0.6, 1.76], [0, 1.76]], 20),
    PALE,
    placed(x, y + 1.38, z),
    shade,
  )
  const top = y + 3.14
  metal.add(
    turned([[0, 0], [0.24, 0], [0.5, 0.12], [0.76, 0.36], [0.84, 0.58], [0.92, 0.62], [0.92, 0.7], [0.8, 0.7], [0.7, 0.42], [0, 0.3]], 26),
    0x8a6a3c,
    placed(x, top - 0.05, z),
  )
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4
    metal.add(
      horn(
        [new THREE.Vector3(0.62, 0.2, 0), new THREE.Vector3(0.98, 0.5, 0), new THREE.Vector3(1.02, 0.92, 0), new THREE.Vector3(0.84, 1.22, 0)],
        0.075,
        0.018,
        6,
        9,
      ),
      0x7a5a30,
      placed(x, top - 0.05, z, 0, a, 0),
    )
  }
  stone.home = metal.home = null
  return new THREE.Vector3(x, top + 0.42, z)
}

/** Head of a giant diver, half sunk: a promise of how old this coast is. */
function sunkenDiver(metal: ShapePile, x: number, z: number) {
  const base = placed(x, -0.9, z, -0.2, -0.62, 0.3, 5)
  const put = (shape: THREE.BufferGeometry, color: number, at: THREE.Matrix4) => metal.add(shape, color, base.clone().multiply(at))
  const head = new THREE.SphereGeometry(1, 56, 40)
  const position = head.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i)
    const py = position.getY(i)
    const pz = position.getZ(i)
    const dent = 1 - 0.09 * Math.max(0, fbm3(px * 1.6 + 4, py * 1.6, pz * 1.6, 3) - 0.56) * 4
    position.setXYZ(i, px * dent, py * dent, pz * dent)
  }
  head.computeVertexNormals()
  put(head, 0x8d6137, placed(0, 0.75, 0))
  put(turned([[0.8, 0], [1.02, 0.03], [1.12, 0.12], [1.12, 0.24], [0.96, 0.3], [0.86, 0.34]], 44), 0x6e4a2a, placed(0, -0.22, 0))
  // Three portholes.
  for (const [turn, tilt, scale] of [[0, 0.06, 1], [1.5, 0, 0.72], [-1.5, 0, 0.72]] as const) {
    const at = placed(0, 0.78, 0, 0, turn, 0).multiply(placed(0, 0, 0, -tilt, 0, 0)).multiply(placed(0, 0, 0.93, Math.PI / 2, 0, 0, scale))
    put(turned([[0.3, -0.05], [0.47, -0.04], [0.49, 0.08], [0.43, 0.15], [0.35, 0.13], [0.33, 0.02]], 30), 0xa77a3e, at)
    put(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 26), 0x0d1a1f, at.clone().multiply(placed(0, 0.03, 0)))
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU
      put(new THREE.SphereGeometry(0.032, 7, 5), 0xb98a48, at.clone().multiply(placed(Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45)))
    }
    for (let i = -1; i <= 1; i++) {
      put(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 6), 0x7a5a30, at.clone().multiply(placed(i * 0.14, 0.12, 0, Math.PI / 2, 0, 0)))
    }
  }
  put(turned([[0, 0], [0.2, 0], [0.24, 0.06], [0.16, 0.12], [0.16, 0.2], [0, 0.22]], 20), 0xa77a3e, placed(0.1, 1.72, 0, 0, 0, -0.1))
}

function whale(stone: ShapePile, x: number, z: number) {
  const base = placed(x, -0.75, z, 0, 0.42, 0)
  for (let i = 0; i < 8; i++) {
    const t = i / 7
    const size = 0.55 + 0.45 * Math.sin(Math.PI * (0.18 + t * 0.7))
    for (const side of [-1, 1]) {
      if (i === 5 && side === 1) continue
      const cut = i === 2 && side === -1 ? 0.55 : 1
      const points = [
        new THREE.Vector3(side * 0.5, 0.35, 0),
        new THREE.Vector3(side * 3.1 * size, 1.6 * size, 0.2),
        new THREE.Vector3(side * 3.7 * size, 4.6 * size * cut, 0.5),
        new THREE.Vector3(side * 2.2 * size, 7.2 * size * cut, 0.9),
      ]
      stone.add(horn(points, 0.34 * size, cut < 1 ? 0.24 * size : 0.09, 9, 18), BONE, base.clone().multiply(placed(0, 0, -7 + t * 14)), (_x, y) => 0.55 + 0.45 * Math.min(1, Math.max(0, y / 2)))
    }
    stone.add(block(1.1 * size, 0.8 * size, 1.25, 40 + i, 0.3), BONE, base.clone().multiply(placed(0, 0.3, -7 + t * 14, 0.05 * i, 0, 0)))
  }
}

/** Weapons and anchors left standing on the shore by those who came before. */
function leftBehind(metal: ShapePile, random: () => number) {
  for (let i = 0; i < 26; i++) {
    const degrees = (i / 26) * 360 + (random() - 0.5) * 9
    const [dx, dz] = around(degrees, 1)
    const r = arenaShoreRadiusAt(dx, dz) + 0.35 - random() * 1
    const x = dx * r
    const z = dz * r
    const y = arenaHeight(x, z)
    const tilt = placed(x, y - 0.3, z, (random() - 0.5) * 0.62, random() * TAU, (random() - 0.5) * 0.62)
    const kind = i % 9 === 4 ? 'anchor' : random() < 0.7 ? 'spear' : 'oar'
    metal.home = [x, z, 0.15]
    if (kind === 'anchor') {
      const put = (shape: THREE.BufferGeometry, at: THREE.Matrix4) => metal.add(shape, 0x4b4440, tilt.clone().multiply(at))
      put(new THREE.CylinderGeometry(0.07, 0.1, 2.3, 9), placed(0, 1, 0))
      put(new THREE.TorusGeometry(0.2, 0.045, 7, 18), placed(0, 2.34, 0))
      put(new THREE.CylinderGeometry(0.055, 0.055, 1.25, 8), placed(0, 1.86, 0, 0, 0, Math.PI / 2))
      put(new THREE.TorusGeometry(0.82, 0.095, 8, 22, Math.PI * 0.86), placed(0, 0.72, 0, 0, 0, Math.PI * 1.07))
    } else {
      const long = 1.9 + random() * 1.2
      metal.add(new THREE.CylinderGeometry(0.028, 0.034, long, 7), 0x5b4531, tilt.clone().multiply(placed(0, long / 2, 0)))
      if (kind === 'spear') {
        const tip = new THREE.OctahedronGeometry(0.13)
        metal.add(tip, 0x8b8a86, tilt.clone().multiply(placed(0, long + 0.18, 0, 0, 0, 0, 0.62, 2.3, 0.22)))
        metal.add(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 8), 0x8a6a3c, tilt.clone().multiply(placed(0, long - 0.02, 0)))
      } else {
        metal.add(block(0.2, 0.75, 0.05, i, 0.2), 0x6b5038, tilt.clone().multiply(placed(0, long + 0.3, 0)))
      }
    }
  }
  metal.home = null
}

function islands(material: THREE.Material): THREE.Mesh[] {
  const pile = new ShapePile()
  const random = seeded(77)
  // Azimuth, distance, height, radius. The view to the coral and to the sun stays open.
  const spires: readonly (readonly [number, number, number, number])[] = [
    [-46, 118, 46, 15], [-52, 150, 66, 20], [-38, 175, 38, 17], [6, 210, 44, 20], [14, 168, 30, 12], [21, 240, 74, 27],
    [58, 122, 40, 14], [66, 150, 58, 18], [78, 104, 24, 11], [104, 140, 52, 19], [128, 96, 30, 12], [137, 128, 48, 16],
    [162, 170, 62, 24], [186, 130, 34, 14], [205, 156, 56, 20], [228, 108, 36, 13], [246, 150, 64, 22], [268, 112, 28, 12], [284, 160, 58, 21],
  ]
  for (const [degrees, distance, height, radius] of spires) {
    const [x, z] = around(degrees, distance)
    const seed = random() * 90
    // Haze hides the fine points of what is far away.
    const near = distance < 135
    const geometry = new THREE.CylinderGeometry(0.62, 1, 1, near ? 64 : 48, near ? 34 : 24, false)
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i)
      const pz = position.getZ(i)
      let t = position.getY(i) + 0.5
      const a = Math.atan2(pz, px)
      const r0 = Math.hypot(px, pz) / (1 - 0.38 * t)
      const cx = Math.cos(a)
      const cz = Math.sin(a)
      // Tall ribs, an overhanging waist and a ragged crown.
      const ribs = fbm3(cx * 2.3 + seed, t * 1.2, cz * 2.3 + seed, 4)
      const crags = fbm3(cx * 5 + seed, t * 7, cz * 5, 3)
      // Water has cut upright grooves; hard layers stick out as ledges.
      const groove = 1 - Math.abs(2 * fbm3(cx * 7.5 + seed, t * 1.7, cz * 7.5 + seed, 3) - 1)
      const layer = fbm3(seed, t * 11, cx * 0.8, 2)
      let r = radius * r0 * (0.5 + 0.7 * ribs + 0.26 * (crags - 0.5) - 0.2 * Math.pow(groove, 5) + 0.13 * (layer - 0.5))
      r *= 1 - 0.42 * Math.pow(t, 2.4) + 0.12 * Math.sin(t * 9 + seed)
      r *= 1 + 0.5 * Math.pow(1 - t, 5)
      t *= 0.72 + 0.5 * fbm3(cx * 1.5 + seed * 2, 0.5, cz * 1.5, 3) - 0.16 * r0 * r0
      position.setXYZ(i, cx * r, t * height, cz * r)
    }
    geometry.computeVertexNormals()
    pile.add(geometry, 0x8f8878, placed(x, -2.2, z))
  }
  return pile.merge(material, 'KarstIslands', 8)
}

const FLAME_VERTEX = /* glsl */ `
attribute vec4 aSpot;
varying vec2 vUv;
varying float vSeed;
varying float vKeep;
${SIGHT_GLSL}
void main() {
  vUv = uv;
  vSeed = aSpot.w;
  vKeep = inSight(aSpot.xz, ${BOWL});
  vec3 side = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
  vec3 at = aSpot.xyz + side * position.x * 2.1 + vec3(0., position.y * 2.7, 0.);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`

const FLAME_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying float vSeed;
varying float vKeep;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform float uPower;
uniform vec4 uAir[4];
void main() {
  float time = uAir[3].w + vSeed * 7.;
  vec2 q = vec2(vUv.x - .5, vUv.y);
  vec4 a = texture2D(uNoise, vec2(q.x * .55 + vSeed, q.y * .42 - time * .62));
  vec4 b = texture2D(uNoise, vec2(q.x * 1.2 - vSeed, q.y * .9 - time * 1.15));
  q.x += (a.r - .5) * .55 * q.y + sin(time * 2.3) * .03 * q.y;
  float width = .27 * pow(max(1. - q.y, 0.), .62) * smoothstep(-.06, .16, q.y);
  float body = 1. - smoothstep(width * .25, width + .015, abs(q.x));
  float torn = smoothstep(.15, .95, body * 1.35 - q.y * (.55 + b.b * .55) + (a.g - .5) * .5);
  float heart = smoothstep(.45, 1., torn) * (1. - smoothstep(.1, .62, q.y));
  vec3 color = uColor * uColor * torn * 2.1 + uColor * smoothstep(.35, .8, torn) * 1.5 + (uColor + vec3(.12, .1, .06)) * heart * 1.5;
  gl_FragColor = vec4(color * uPower * vKeep, torn);
}`

const GATE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec2 vPlace;
uniform sampler2D uNoise;
uniform vec3 uColor;
uniform vec4 uAir[4];
${SIGHT_GLSL}
void main() {
  float time = uAir[3].w;
  vec2 q = vUv;
  vec2 bend = texture2D(uNoise, q * .35 + time * .01).rg - .5;
  float slow = texture2D(uNoise, vec2(q.x * .42, q.y * .3 - time * .022) + bend * .16).r;
  float quick = texture2D(uNoise, vec2(q.x * .8, q.y * .42 - time * .05) - bend * .2).r;
  float veil = smoothstep(.22, .8, slow * .62 + quick * .5);
  float folds = pow(smoothstep(.3, .85, quick), 2.);
  float edge = smoothstep(0., .16, q.x) * smoothstep(1., .84, q.x) * smoothstep(1., .55, q.y);
  vec3 tint = mix(uColor, vec3(1., .95, .84), .52);
  gl_FragColor = vec4(tint * (.55 + .7 * folds + .3 * veil), edge * (.16 + .62 * veil) * inSight(vPlace, 0.));
}`

export interface Ruins {
  root: THREE.Group
  /** Where the flames burn. */
  flames: readonly THREE.Vector3[]
  setMood(mood: Mood, torch: number): void
  setRage(rage: number): void
  /** Switches to stone that can thin out where it hides the fight; it costs more to draw. */
  setSieved(on: boolean): void
  /** A piece of that stone, so the graphics card can get to know it. */
  sieve: THREE.Object3D
  /** The veil the challenger came through. Not part of `root`: it stands behind the camera of the title. */
  gate: THREE.Mesh
}

export function createRuins(pictures: LandPictures): Ruins {
  const root = new THREE.Group()
  root.name = 'SunkenRuins'
  const stone = new ShapePile({ homes: true })
  const metal = new ShapePile({ homes: true })
  const random = seeded(1312)

  // An arch on the left frames the great coral; the right side opens to the sun.
  const [ax, az] = around(-58, 27.5)
  const [bx, bz] = around(-43, 27.5)
  column(stone, ax, az, 6.4, false, 1)
  column(stone, bx, bz, 6.4, false, 2)
  arch(stone, ax, az, bx, bz, foot(ax, az) + 9.55, 1, 90)
  const [cx, cz] = around(-73, 27.5)
  column(stone, cx, cz, 6.4, false, 3)
  arch(stone, cx, cz, ax, az, foot(cx, cz) + 9.55, 0.42, 120)

  column(stone, ...around(-9, 28.5), 2.6, true, 4)
  column(stone, ...around(8, 30), 4.4, true, 5)
  column(stone, ...around(22, 28), 7.2, false, 6)
  column(stone, ...around(38, 27.6), 5.2, true, 7)
  column(stone, ...around(54, 28), 7.8, false, 8)
  column(stone, ...around(70, 27.4), 3, true, 9)
  column(stone, ...around(86, 28), 6, true, 10)
  column(stone, ...around(105, 27.5), 7.6, false, 11)
  column(stone, ...around(122, 28), 2.2, true, 12)
  column(stone, ...around(142, 27.6), 7.8, false, 13)
  column(stone, ...around(-96, 31), 5, true, 14)
  column(stone, ...around(-116, 28), 7.4, false, 15)
  column(stone, ...around(-134, 27.5), 3.6, true, 16)
  column(stone, ...around(-150, 28), 7.4, false, 17)

  // The gate the challenger came through.
  column(stone, -3.7, 25, 5.6, false, 18, 0.95)
  column(stone, 3.7, 25, 5.6, false, 19, 0.95)
  arch(stone, -3.7, 25, 3.7, 25, foot(0, 25) + 8.75, 1, 200)

  // Fallen drums, blocks and steps along the beach.
  for (let i = 0; i < 9; i++) {
    const [x, z] = around(i * 40 + 13 + random() * 14, 24.2 + random() * 2.6)
    stone.add(shaft(0.8, 1.7, 30 + i, i % 3 === 0), PALE, placed(x, foot(x, z) + 0.75, z, Math.PI / 2 + (random() - 0.5) * 0.3, random() * TAU, 0))
  }
  for (let i = 0; i < 46; i++) {
    const [dx, dz] = around((i / 46) * 360 + random() * 6, 1)
    const near = i % 2 === 0
    const r = arenaShoreRadiusAt(dx, dz) + (near ? 0.1 + random() * 0.8 : 1.4 + random() * 2.4)
    const x = dx * r
    const z = dz * r
    const w = 0.5 + random() * 0.9
    const h = 0.35 + random() * 0.5
    stone.add(
      block(w * 1.5, h, w, 300 + i, 0.16),
      random() < 0.5 ? GREY : DARK,
      placed(x, arenaHeight(x, z) + h * (near ? 0.12 : 0.3), z, (random() - 0.5) * 0.5, random() * TAU, (random() - 0.5) * 0.5),
    )
  }
  whale(stone, ...around(-104, 35))

  const flames: THREE.Vector3[] = []
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3
    const rx = Math.cos(angle)
    const rz = Math.sin(angle)
    const r = Math.max(22.9, arenaShoreRadiusAt(rx, rz) + 0.95)
    flames.push(brazier(stone, metal, rx * r, rz * r, i * 3 + 1))
  }
  sunkenDiver(metal, 31, -33)
  leftBehind(metal, random)

  const stoneLook: StoneOptions = { moss: 0.5, waterline: ARENA_SEA_LEVEL + 0.45 }
  const metalLook: StoneOptions = { moss: 0.55, mossColor: 0x4f8474, metalness: 0.55, roughness: 0.52, relief: 0.55, waterline: ARENA_SEA_LEVEL + 0.4 }
  const stoneMaterial = createStoneMaterial(pictures, stoneLook)
  const metalMaterial = createStoneMaterial(pictures, metalLook)
  const rockMaterial = createStoneMaterial(pictures, { scale: 0.06, moss: 1, waterline: 1.6, relief: 1.7 })
  const stones = stone.merge(stoneMaterial, 'RuinStone', 8)
  const metals = metal.merge(metalMaterial, 'RuinMetal', 4)
  const stoneSieved = createSievedTwin(pictures, stoneMaterial)
  const metalSieved = createSievedTwin(pictures, metalMaterial)
  const sieve = new THREE.Mesh(stones[0].geometry, stoneSieved)
  const standing = [...stones, ...metals]
  for (const mesh of standing) mesh.castShadow = mesh.receiveShadow = true
  root.add(...standing, ...islands(rockMaterial))

  const flameUniforms = {
    uNoise: pictures.uNoiseMap,
    uColor: { value: new THREE.Color() },
    uPower: { value: 1 },
    uAir: airUniform,
    ...sightUniforms,
  }
  const plane = new THREE.PlaneGeometry(1, 1)
  plane.translate(0, 0.42, 0)
  const flameGeometry = new THREE.InstancedBufferGeometry()
  flameGeometry.index = plane.index
  flameGeometry.setAttribute('position', plane.getAttribute('position'))
  flameGeometry.setAttribute('uv', plane.getAttribute('uv'))
  flameGeometry.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(flames.flatMap((p, i) => [p.x, p.y - 0.2, p.z, i * 1.37])), 4))
  flameGeometry.instanceCount = flames.length
  const flameMesh = new THREE.Mesh(
    flameGeometry,
    new THREE.ShaderMaterial({
      uniforms: flameUniforms,
      vertexShader: FLAME_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
    }),
  )
  flameMesh.name = 'Braziers'
  flameMesh.frustumCulled = false
  flameMesh.userData.noOcclude = true
  root.add(flameMesh)

  const gateColor = { value: new THREE.Color() }
  const gate = new THREE.Mesh(
    new THREE.PlaneGeometry(6.1, 9.6),
    new THREE.ShaderMaterial({
      uniforms: { uNoise: pictures.uNoiseMap, uColor: gateColor, uAir: airUniform, ...sightUniforms },
      vertexShader: `varying vec2 vUv; varying vec2 vPlace; void main() { vUv = uv; vec4 at = modelMatrix * vec4(position, 1.); vPlace = at.xz; gl_Position = projectionMatrix * viewMatrix * at; }`,
      fragmentShader: GATE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    }),
  )
  gate.name = 'MistGate'
  gate.position.set(0, 3.7, 25)
  gate.userData.noOcclude = true

  let torchPower = 1
  return {
    root,
    flames,
    sieve,
    gate,
    setMood(mood, torch) {
      stoneMaterial.color.setHex(mood.stone).multiplyScalar(1.5)
      stoneMaterial.userData.uniforms.uMoss.value.setHex(mood.grass).multiplyScalar(0.62)
      rockMaterial.color.setHex(mood.stone).multiplyScalar(1.15)
      rockMaterial.userData.uniforms.uMoss.value.setHex(mood.grass).lerp(new THREE.Color(0x3d4a26), 0.45)
      flameUniforms.uColor.value.setHex(torch)
      gateColor.value.setHex(mood.coral).multiplyScalar(0.9)
      torchPower = 1
      flameUniforms.uPower.value = torchPower
    },
    setRage(rage) {
      flameUniforms.uPower.value = torchPower * (1 + rage * 0.7)
    },
    setSieved(on) {
      for (const mesh of stones) mesh.material = on ? stoneSieved : stoneMaterial
      for (const mesh of metals) mesh.material = on ? metalSieved : metalMaterial
    },
  }
}

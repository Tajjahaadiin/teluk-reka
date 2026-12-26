import * as THREE from 'three'
import type { createPlayer } from '../character/player.ts'
import { duelActions, GUARD_POSE, HIT_AT, ROLL_KEYS, SHOULDER_POSE, type DuelActionName } from './duelPoses.ts'

type Player = ReturnType<typeof createPlayer>
type Group = THREE.Group

const TAU = Math.PI * 2
const MODEL_SCALE = 1.62 / 3.25
// Whole-body rotation pivots around the middle of the suit, not the boots.
const BODY_CENTER_Y = 1.55 * MODEL_SCALE
/** The suit hangs this far above the floor: no crouch goes deeper, or the boots would leave it. */
const DEEPEST_CROUCH = 0.172
const CHEST_PIVOT = new THREE.Vector3(0, 0.9, 0)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const clamp01 = (v: number) => clamp(v, 0, 1)
const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}
const seg = (u: number, a: number, b: number) => smooth((u - a) / Math.max(1e-5, b - a))
const window = (u: number, a: number, b: number, c: number, d: number) => seg(u, a, b) * (1 - seg(u, c, d))
const damp = (current: number, target: number, rate: number, dt: number) =>
  dt <= 0 ? current : current + (target - current) * (1 - Math.exp(-rate * dt))
const finite = (v: number, fallback = 0) => (Number.isFinite(v) ? v : fallback)

const POSE_KEYS = [
  'rootX', 'rootY', 'rootZ', 'rootRotX', 'rootRotY', 'rootRotZ',
  'scaleX', 'scaleY', 'scaleZ',
  'chestPosX', 'chestPosY', 'chestPosZ', 'chestRotX', 'chestRotY', 'chestRotZ',
  'headPosY', 'headRotX', 'headRotY', 'headRotZ',
  'armLX', 'armLY', 'armLZ', 'armRX', 'armRY', 'armRZ',
  'legLX', 'legLY', 'legLZ', 'legRX', 'legRY', 'legRZ',
  'legOffLX', 'legOffLZ', 'legOffRX', 'legOffRZ', 'legLiftL', 'legLiftR',
  // Shoulder reach and the weapon in the right hand, so both blend with the body.
  'reachLX', 'reachLY', 'reachLZ', 'reachRX', 'reachRY', 'reachRZ',
  'toolX', 'toolY', 'toolZ', 'toolRX', 'toolRY', 'toolRZ',
  // 1 rests the body on whatever hangs lowest, as in a tumble.
  'touch',
] as const
export type PoseKey = typeof POSE_KEYS[number]
export type Pose = Record<PoseKey, number>
const LEG_KEYS: readonly PoseKey[] = [
  'legLX', 'legLY', 'legLZ', 'legRX', 'legRY', 'legRZ',
  'legOffLX', 'legOffLZ', 'legOffRX', 'legOffRZ', 'legLiftL', 'legLiftR',
]

function makePose(): Pose {
  const pose = {} as Pose
  for (const key of POSE_KEYS) pose[key] = key === 'scaleX' || key === 'scaleY' || key === 'scaleZ' ? 1 : 0
  return pose
}
function resetPose(pose: Pose) {
  for (const key of POSE_KEYS) pose[key] = key === 'scaleX' || key === 'scaleY' || key === 'scaleZ' ? 1 : 0
}
function mixPose(out: Pose, from: Pose, to: Pose, weight: number) {
  for (const key of POSE_KEYS) out[key] = from[key] + (to[key] - from[key]) * weight
}
function copyPose(out: Pose, from: Pose) {
  for (const key of POSE_KEYS) out[key] = from[key]
  // A finished somersault stands at a full turn: fade from the same upright pose.
  out.rootRotX = Math.atan2(Math.sin(out.rootRotX), Math.cos(out.rootRotX))
  out.rootRotY = Math.atan2(Math.sin(out.rootRotY), Math.cos(out.rootRotY))
  out.rootRotZ = Math.atan2(Math.sin(out.rootRotZ), Math.cos(out.rootRotZ))
}
const TURNS = ['rootRotX', 'rootRotY', 'rootRotZ'] as const
function reducePose(pose: Pose, amount: number) {
  // A whole turn becomes a bow and back; small angles keep their share.
  for (const key of TURNS) pose[key] = 2 * Math.sin(pose[key] / 2)
  for (const key of POSE_KEYS) {
    if (key === 'scaleX' || key === 'scaleY' || key === 'scaleZ' || key === 'touch') continue
    pose[key] *= amount
  }
}

export const actionNames = [
  'power360', 'alert', 'angry', 'arise', 'attack', 'backflip', 'crawl', 'dive',
  'punch', 'combo', 'rage', 'rageAttack', 'fall', 'roll', 'leftRoll', 'rightRoll', 'hang',
  'fistsUppercut', 'spearSweep', 'spearThrust', 'blasterShoot', 'shieldGuard',
] as const
export type ActionName = typeof actionNames[number] | DuelActionName

type ActionPose = (pose: Pose, u: number, t: number) => void
export type ActionDef = {
  duration: number
  pose: ActionPose
  /** The legs may keep running underneath while the hero moves. */
  runs?: boolean
  /** A long weapon is laid across the body; short ones stay as they are held. */
  stows?: boolean
  /** Seconds to fade in from whatever was showing, and out into running. */
  fadeIn?: number
  fadeOut?: number
}

/** Key poses: a time, the joints that differ from neutral, and how to ease towards them. */
type Ease = 'linear' | 'in' | 'out' | 'both'
export type KeyPose = readonly [at: number, pose: Partial<Pose>, ease?: Ease]
const EASES: Record<Ease, (t: number) => number> = {
  linear: t => t,
  in: t => t * t,
  out: t => 1 - (1 - t) ** 2.4,
  both: t => t * t * (3 - 2 * t),
}
export type KeyedAction = typeof keyed
function keyed(duration: number, keys: readonly KeyPose[], options: Omit<ActionDef, 'duration' | 'pose'> = {}): ActionDef {
  const used = POSE_KEYS.filter(key => keys.some(([, pose]) => pose[key] !== undefined))
  const neutral = (key: PoseKey) => (key === 'scaleX' || key === 'scaleY' || key === 'scaleZ' ? 1 : 0)
  const values = keys.map(([, pose]) => used.map(key => pose[key] ?? neutral(key)))
  return {
    duration,
    ...options,
    pose(p, u) {
      let i = 0
      while (i < keys.length - 2 && u >= keys[i + 1][0]) i++
      const [from] = keys[i]
      const [to, , ease = 'both'] = keys[i + 1]
      const t = EASES[ease](clamp01((u - from) / Math.max(1e-5, to - from)))
      for (let k = 0; k < used.length; k++) {
        p[used[k]] = values[i][k] + (values[i + 1][k] - values[i][k]) * t
      }
    },
  }
}

/**
 * Like `keyed`, but the body moves through the key poses without stopping at any
 * of them (monotone cubic, so it never swings past one either).
 */
function flowing(duration: number, keys: readonly KeyPose[], options: Omit<ActionDef, 'duration' | 'pose'> = {}): ActionDef {
  const used = POSE_KEYS.filter(key => keys.some(([, pose]) => pose[key] !== undefined))
  const last = keys.length - 1
  const values = used.map(key => keys.map(([, pose]) => pose[key] ?? (key === 'scaleX' || key === 'scaleY' || key === 'scaleZ' ? 1 : 0)))
  const slopes = values.map(row => row.map((value, i) => {
    if (i === 0 || i === last) return 0
    const before = keys[i][0] - keys[i - 1][0]
    const after = keys[i + 1][0] - keys[i][0]
    const rise = (value - row[i - 1]) / before
    const next = (row[i + 1] - value) / after
    if (rise * next <= 0) return 0
    const a = 2 * after + before
    const b = after + 2 * before
    return (a + b) / (a / rise + b / next)
  }))
  return {
    duration,
    ...options,
    pose(p, u) {
      let i = 0
      while (i < last - 1 && u >= keys[i + 1][0]) i++
      const span = keys[i + 1][0] - keys[i][0]
      const t = clamp01((u - keys[i][0]) / span)
      const t2 = t * t
      const t3 = t2 * t
      for (let k = 0; k < used.length; k++) {
        const row = values[k]
        p[used[k]] = row[i] * (2 * t3 - 3 * t2 + 1) + row[i + 1] * (3 * t2 - 2 * t3)
          + (slopes[k][i] * (t3 - 2 * t2 + t) + slopes[k][i + 1] * (t3 - t2)) * span
      }
    },
  }
}

const FOOT_BASE_MIN = -0.492
type Box = { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
const FALLBACK_FOOT_BOX: Box = {
  minX: -0.24, maxX: 0.24, minY: FOOT_BASE_MIN, maxY: -0.02, minZ: -0.24, maxZ: 0.43,
}
// Same body envelope used by the original whole-body rotation guard.
const BODY_BOX: Box = {
  minX: -0.45, maxX: 0.45,
  minY: 0.02 - BODY_CENTER_Y, maxY: 1.53 - BODY_CENTER_Y,
  minZ: -0.35, maxZ: 0.35,
}
const scratchMat = new Float64Array(9)

// Three.js Euler 'XYZ' rotation matrix, row-major.
function setEulerXYZ(out: Float64Array, x: number, y: number, z: number) {
  const a = Math.cos(x), b = Math.sin(x)
  const c = Math.cos(y), d = Math.sin(y)
  const e = Math.cos(z), f = Math.sin(z)
  out[0] = c * e; out[1] = -c * f; out[2] = d
  out[3] = a * f + b * e * d; out[4] = a * e - b * f * d; out[5] = -b * c
  out[6] = b * f - a * e * d; out[7] = b * e + a * f * d; out[8] = a * c
}

// Minimum y of a box under a linear row (the y row of its transform).
function boxMinRowY(box: Box, r0: number, r1: number, r2: number) {
  return (r0 >= 0 ? box.minX * r0 : box.maxX * r0)
    + (r1 >= 0 ? box.minY * r1 : box.maxY * r1)
    + (r2 >= 0 ? box.minZ * r2 : box.maxZ * r2)
}

// The same for the round shape inside a box: a helmet has no corners to stand on.
function roundMinRowY(box: Box, r0: number, r1: number, r2: number) {
  const x = (box.maxX - box.minX) * r0
  const y = (box.maxY - box.minY) * r1
  const z = (box.maxZ - box.minZ) * r2
  return ((box.minX + box.maxX) * r0 + (box.minY + box.maxY) * r1 + (box.minZ + box.maxZ) * r2 - Math.sqrt(x * x + y * y + z * z)) / 2
}

// Signed lift that puts the lowest boot point back at its rest floor height.
function legPlant(box: Box, rx: number, ry: number, rz: number) {
  setEulerXYZ(scratchMat, rx, ry, rz)
  return box.minY - boxMinRowY(box, scratchMat[3], scratchMat[4], scratchMat[5])
}

// Lowest point of the body box after a whole-body rotation, relative to its center.
function bodyMinY(rx: number, ry: number, rz: number) {
  setEulerXYZ(scratchMat, rx, ry, rz)
  return boxMinRowY(BODY_BOX, scratchMat[3], scratchMat[4], scratchMat[5])
}
const REST_BODY_MIN_Y = bodyMinY(0, 0, 0)

// Bounds of all meshes under a joint, expressed in a reference joint's space.
function jointBox(node: THREE.Object3D, frame: THREE.Object3D): Box | null {
  const inverse = new THREE.Matrix4().copy(frame.matrixWorld).invert()
  const matrix = new THREE.Matrix4()
  const box = new THREE.Box3()
  const part = new THREE.Box3()
  let has = false
  node.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox()
    const bounds = child.geometry.boundingBox
    if (!bounds) return
    matrix.multiplyMatrices(inverse, child.matrixWorld)
    part.copy(bounds).applyMatrix4(matrix)
    if (has) box.union(part)
    else { box.copy(part); has = true }
  })
  if (!has) return null
  return {
    minX: box.min.x, maxX: box.max.x,
    minY: box.min.y, maxY: box.max.y,
    minZ: box.min.z, maxZ: box.max.z,
  }
}

type GaitSample = { q: number; lift: number }
// Planted sawtooth: stance slides linearly, swing eases forward and lifts.
function gaitAt(theta: number, swingHalf: number, stanceSpan: number, out: GaitSample) {
  let a = theta % TAU
  if (a >= Math.PI) a -= TAU
  else if (a < -Math.PI) a += TAU
  if (a > -swingHalf && a < swingHalf) {
    const p = (a + swingHalf) / (2 * swingHalf)
    out.q = -Math.cos(Math.PI * p)
    const lift = Math.sin(Math.PI * p)
    out.lift = lift * lift
  } else if (a >= swingHalf) {
    out.q = 1 - 2 * (a - swingHalf) / stanceSpan
    out.lift = 0
  } else {
    out.q = -1 + 2 * ((-a) - swingHalf) / stanceSpan
    out.lift = 0
  }
}

function actionPoses(): Record<typeof actionNames[number], ActionDef> {
  return {
    power360: {
      duration: 1.15,
      pose(p, u) {
        const antic = window(u, 0, 0.1, 0.14, 0.24)
        const spin = window(u, 0.18, 0.28, 0.66, 0.88)
        const lift = Math.sin(Math.PI * seg(u, 0.2, 0.74))
        if (u < 0.22) p.rootRotY = -0.35 * seg(u, 0.04, 0.22)
        else if (u < 0.72) p.rootRotY = -0.35 + (TAU + 0.35) * seg(u, 0.22, 0.72)
        else p.rootRotY = 0
        p.rootY += -0.06 * antic + 0.12 * lift * spin
        p.rootRotX += 0.06 * antic
        p.chestRotX += 0.22 * antic + 0.05 * spin
        p.chestRotZ += 0.12 * spin
        p.headRotZ -= 0.1 * spin
        p.headRotX += 0.12 * antic
        p.armLX += 0.45 * antic - 0.2 * spin
        p.armRX += 0.45 * antic - 0.2 * spin
        p.armLZ += -0.18 * antic + 1.25 * spin
        p.armRZ += 0.18 * antic - 1.25 * spin
        p.legLX += -0.28 * spin
        p.legRX += -0.28 * spin
        p.legLiftL += 0.1 * spin
        p.legLiftR += 0.1 * spin
      },
    },
    alert: {
      duration: 1,
      pose(p, u) {
        const startle = window(u, 0, 0.05, 0.08, 0.18)
        const hold = window(u, 0.04, 0.14, 0.68, 0.92)
        const look = hold * Math.sin((u - 0.12) * Math.PI * 4)
        p.rootY += 0.035 * startle - 0.03 * hold
        p.rootRotX += -0.06 * startle - 0.06 * hold
        p.chestRotX += -0.12 * hold
        p.chestRotY += 0.08 * look
        p.headRotX += -0.12 * hold
        p.headRotY += 0.48 * look
        p.armLX += -0.95 * hold
        p.armRX += -0.95 * hold
        p.armLZ += 0.38 * hold
        p.armRZ += -0.38 * hold
        p.armLY += -0.12 * hold
        p.armRY += 0.12 * hold
        p.legLX += -0.12 * hold
        p.legRX += -0.12 * hold
        p.legLiftL += 0.03 * hold
        p.legLiftR += 0.03 * hold
      },
    },
    angry: {
      duration: 1,
      pose(p, u) {
        const hold = window(u, 0.02, 0.14, 0.7, 0.94)
        const shake = Math.sin(u * Math.PI * 18) * hold
        const stomp = Math.sin(u * Math.PI * 10)
        p.rootY += -0.04 * hold + 0.015 * Math.abs(shake)
        p.rootRotX += 0.11 * hold
        p.rootRotZ += 0.02 * shake
        p.chestRotX += 0.15 * hold
        p.chestRotZ += 0.045 * shake
        p.headRotX += 0.06 * hold + 0.025 * shake
        p.headRotY += 0.13 * shake
        p.armLX += 0.38 * hold + 0.06 * shake
        p.armRX += 0.38 * hold - 0.06 * shake
        p.armLZ += 0.26 * hold
        p.armRZ += -0.26 * hold
        p.armLY += 0.1 * hold
        p.armRY += -0.1 * hold
        p.legLX += 0.08 * hold
        p.legRX += 0.08 * hold
        p.legLiftL += 0.1 * hold * Math.max(0, stomp) ** 2
        p.legLiftR += 0.1 * hold * Math.max(0, -stomp) ** 2
      },
    },
    arise: {
      duration: 1.3,
      pose(p, u) {
        const down = 1 - seg(u, 0.18, 0.7)
        const up = window(u, 0.2, 0.5, 0.68, 0.92)
        p.rootY += -0.1 * down + 0.02 * up
        p.rootRotX += 0.14 * down - 0.05 * up
        p.chestRotX += 0.55 * down - 0.14 * up
        p.chestRotY += 0.06 * up
        p.headRotX += 0.35 * down - 0.26 * up
        p.armLX += -0.5 * down - 0.2 * up
        p.armRX += -0.5 * down - 0.2 * up
        p.armLZ += -0.15 * down + 1.65 * up
        p.armRZ += 0.15 * down - 1.65 * up
        p.armLY += 0.12 * up
        p.armRY += -0.12 * up
        p.legLX += -0.32 * down
        p.legRX += -0.32 * down
        p.legLiftL += 0.08 * down
        p.legLiftR += 0.08 * down
      },
    },
    attack: {
      duration: 0.65,
      pose(p, u) {
        const wind = window(u, 0, 0.08, 0.15, 0.28)
        const strike = window(u, 0.15, 0.27, 0.32, 0.54)
        p.rootY += -0.035 * wind - 0.02 * strike
        p.rootRotX += -0.05 * wind + 0.16 * strike
        p.rootZ += 0.08 * strike
        p.chestRotX += -0.08 * wind + 0.1 * strike
        p.chestRotY += -0.42 * wind + 0.5 * strike
        p.headRotY += 0.28 * wind - 0.32 * strike
        p.headRotX += -0.05 * wind + 0.06 * strike
        p.armRX += 0.55 * wind - 1.55 * strike
        p.armRZ += 0.28 * wind - 0.2 * strike
        p.armRY += -0.2 * wind + 0.25 * strike
        p.armLX += -0.35 * wind - 0.55 * strike
        p.armLZ += 0.15 * wind + 0.32 * strike
        p.legLX += -0.28 * strike
        p.legRX += 0.24 * strike
        p.legLiftL += 0.04 * strike
        p.legLiftR += 0.03 * wind
      },
    },
    backflip: {
      duration: 0.9,
      pose(p, u) {
        const antic = window(u, 0, 0.08, 0.14, 0.26)
        const jump = Math.sin(Math.PI * seg(u, 0.16, 0.78))
        const tuck = window(u, 0.14, 0.26, 0.64, 0.82)
        const land = window(u, 0.72, 0.8, 0.84, 1)
        if (u >= 0.16 && u < 0.74) p.rootRotX = -TAU * seg(u, 0.16, 0.74)
        else p.rootRotX = 0
        p.rootY += -0.055 * antic + 0.42 * jump - 0.035 * land
        p.chestRotX += 0.2 * antic + 0.5 * tuck + 0.16 * land
        p.headRotX += 0.16 * antic + 0.25 * tuck
        p.armLX += 0.45 * antic - 1.1 * tuck - 0.1 * land
        p.armRX += 0.45 * antic - 1.1 * tuck - 0.1 * land
        p.armLZ += 0.32 * tuck + 0.55 * land
        p.armRZ += -0.32 * tuck - 0.55 * land
        p.legLX += -0.75 * tuck
        p.legRX += -0.75 * tuck
        p.legLiftL += 0.14 * tuck
        p.legLiftR += 0.14 * tuck
      },
    },
    crawl: {
      duration: 1.6,
      pose(p, u) {
        const hold = window(u, 0, 0.14, 0.82, 1)
        const cyc = u * Math.PI * 4
        const stride = Math.sin(cyc)
        p.rootY += -0.36 * hold
        p.rootRotX += 1.32 * hold
        p.rootRotZ += 0.07 * stride * hold
        p.rootZ += 0.06 * hold
        p.rootX += 0.03 * stride * hold
        p.chestRotX += 0.28 * hold
        p.chestRotY += 0.16 * stride * hold
        p.headRotX += -0.78 * hold
        p.headRotY += -0.1 * stride * hold
        p.armLX += (-1.25 + 0.55 * stride) * hold
        p.armRX += (-1.25 - 0.55 * stride) * hold
        p.armLZ += 0.24 * hold
        p.armRZ += -0.24 * hold
        p.legLX += (0.25 - 0.32 * stride) * hold
        p.legRX += (0.25 + 0.32 * stride) * hold
        p.legLiftL += 0.06 * Math.max(0, stride) * hold
        p.legLiftR += 0.06 * Math.max(0, -stride) * hold
      },
    },
    dive: {
      duration: 1.1,
      pose(p, u) {
        const antic = window(u, 0, 0.1, 0.16, 0.28)
        const dive = window(u, 0.18, 0.38, 0.58, 0.82)
        const arc = Math.sin(Math.PI * seg(u, 0.16, 0.84))
        p.rootY += -0.05 * antic + 0.16 * dive + 0.22 * arc
        p.rootZ += 0.16 * arc
        p.rootRotX += 1.38 * dive
        p.chestRotX += 0.24 * antic - 0.12 * dive
        p.headRotX += 0.12 * antic - 0.62 * dive
        p.armLX += 0.42 * antic - 2.55 * dive
        p.armRX += 0.42 * antic - 2.55 * dive
        p.armLZ += 0.16 * dive
        p.armRZ += -0.16 * dive
        p.legLX += 0.26 * dive
        p.legRX += 0.26 * dive
        p.legLiftL += 0.05 * dive
        p.legLiftR += 0.05 * dive
      },
    },
    punch: {
      duration: 0.5,
      pose(p, u) {
        const wind = window(u, 0, 0.04, 0.09, 0.2)
        const hit = window(u, 0.09, 0.19, 0.24, 0.48)
        p.rootY += -0.015 * wind - 0.02 * hit
        p.rootRotX += -0.04 * wind + 0.1 * hit
        p.rootZ += 0.055 * hit
        p.chestRotY += 0.3 * wind - 0.38 * hit
        p.chestRotX += 0.08 * hit
        p.headRotY += -0.22 * wind + 0.28 * hit
        p.armRX += 0.38 * wind - 1.58 * hit
        p.armRZ += 0.12 * wind - 0.08 * hit
        p.armRY += -0.15 * wind + 0.18 * hit
        p.armLX += -0.42 * hit
        p.armLZ += 0.28 * hit
        p.legLX += -0.16 * hit
        p.legRX += 0.15 * hit
        p.legLiftL += 0.02 * hit
      },
    },
    combo: {
      duration: 1.5,
      pose(p, u) {
        const w1 = window(u, 0, 0.06, 0.17, 0.32)
        const w2 = window(u, 0.26, 0.36, 0.46, 0.62)
        const w3 = window(u, 0.56, 0.68, 0.78, 0.94)
        const spin = Math.sin(Math.PI * seg(u, 0.58, 0.88))
        if (u >= 0.58 && u < 0.88) p.rootRotY = TAU * seg(u, 0.58, 0.88)
        else p.rootRotY = 0
        p.rootY += -0.015 * w1 - 0.025 * w2 + 0.1 * spin * w3
        p.rootRotX += 0.08 * w1 + 0.1 * w2 + 0.05 * w3
        p.rootZ += 0.045 * w1 + 0.07 * w2
        p.rootX += 0.04 * spin * w3
        p.chestRotY += -0.36 * w1 + 0.44 * w2
        p.chestRotX += 0.08 * w1 + 0.1 * w2 + 0.05 * w3
        p.headRotY += 0.26 * w1 - 0.3 * w2
        p.headRotZ += -0.08 * w3
        p.armLX += -1.5 * w1 - 0.45 * w2
        p.armLZ += 0.75 * w3
        p.armRX += -0.45 * w1 - 1.6 * w2
        p.armRZ += -0.75 * w3
        p.armLY += -0.16 * w1
        p.armRY += 0.18 * w2
        p.legLX += -0.16 * w1 + 0.12 * w2
        p.legRX += 0.14 * w1 - 0.16 * w2 - 1.05 * w3
        p.legLiftR += 0.15 * w3
        p.legLiftL += 0.04 * w3
      },
    },
    rage: {
      duration: 1.6,
      pose(p, u) {
        const build = window(u, 0, 0.2, 0.62, 0.84)
        const burst = window(u, 0.6, 0.74, 0.78, 0.95)
        const shake = Math.sin(u * Math.PI * 30) * build
        p.rootY += -0.08 * build + 0.055 * burst
        p.rootRotX += 0.08 * build - 0.1 * burst + 0.02 * shake
        p.rootRotZ += 0.015 * shake
        p.chestRotX += 0.3 * build - 0.25 * burst
        p.chestRotZ += 0.04 * shake
        p.headRotX += 0.2 * build - 0.35 * burst
        p.headRotZ += 0.03 * shake
        p.armLX += 0.5 * build - 0.4 * burst
        p.armRX += 0.5 * build - 0.4 * burst
        p.armLZ += -0.25 * build + 1.75 * burst
        p.armRZ += 0.25 * build - 1.75 * burst
        p.armLY += 0.15 * build
        p.armRY += -0.15 * build
        p.legLX += -0.3 * build
        p.legRX += -0.3 * build
        p.legLiftL += 0.1 * build
        p.legLiftR += 0.1 * build
      },
    },
    rageAttack: {
      duration: 1.2,
      pose(p, u) {
        const wind = window(u, 0, 0.15, 0.35, 0.48)
        const slam = window(u, 0.4, 0.5, 0.58, 0.78)
        const impact = window(u, 0.48, 0.52, 0.58, 0.7)
        const shake = Math.sin(u * Math.PI * 40) * impact
        p.rootY += -0.04 * wind - 0.1 * slam
        p.rootRotX += -0.1 * wind + 0.35 * slam
        p.rootRotZ += 0.02 * shake
        p.rootZ += 0.06 * slam
        p.chestRotX += -0.25 * wind + 0.45 * slam
        p.chestRotZ += 0.035 * shake
        p.headRotX += -0.2 * wind + 0.2 * slam
        p.armLX += -2.6 * wind - 0.7 * slam
        p.armRX += -2.6 * wind - 0.7 * slam
        p.armLZ += 0.2 * wind
        p.armRZ += -0.2 * wind
        p.legLX += -0.12 * wind - 0.35 * slam
        p.legRX += -0.12 * wind - 0.35 * slam
        p.legLiftL += 0.08 * slam
        p.legLiftR += 0.08 * slam
      },
    },
    fall: {
      duration: 0.9,
      pose(p, u) {
        const hold = window(u, 0, 0.1, 0.68, 1)
        const flail = Math.sin(u * Math.PI * 8) * hold
        p.rootY += 0.05 * hold
        p.rootRotX += -0.15 * hold
        p.rootRotZ += 0.08 * flail
        p.chestRotX += -0.15 * hold
        p.chestRotZ += -0.05 * flail
        p.headRotX += -0.2 * hold
        p.headRotZ += -0.06 * flail
        p.armLX += -2.2 * hold + 0.3 * flail
        p.armRX += -2.2 * hold - 0.3 * flail
        p.armLZ += 0.6 * hold
        p.armRZ += -0.6 * hold
        p.legLX += (-0.4 + 0.3 * flail) * hold
        p.legRX += (-0.4 - 0.3 * flail) * hold
        p.legLiftL += 0.12 * hold
        p.legLiftR += 0.12 * hold
      },
    },
    roll: flowing(0.74, ROLL_KEYS, { stows: true, fadeIn: 0.05, fadeOut: 0.14 }),
    leftRoll: {
      duration: 1,
      pose(p, u) {
        const antic = window(u, 0, 0.08, 0.14, 0.26)
        const rollP = seg(u, 0.14, 0.7)
        const arc = Math.sin(Math.PI * rollP)
        const tuck = window(u, 0.1, 0.22, 0.6, 0.78)
        const land = window(u, 0.7, 0.78, 0.84, 1)
        if (u >= 0.14 && u < 0.7) p.rootRotZ = -TAU * rollP
        else p.rootRotZ = 0
        p.rootY += -0.04 * antic + 0.05 * arc - 0.03 * land
        p.rootX += 0.12 * arc
        p.chestRotZ += -0.2 * tuck + 0.08 * land
        p.chestRotX += 0.2 * antic + 0.25 * tuck
        p.headRotZ += -0.15 * tuck
        p.armLZ += 0.25 * antic - 0.5 * tuck
        p.armRZ += -0.25 * antic + 0.5 * tuck
        p.armLX += -0.45 * tuck
        p.armRX += -0.45 * tuck
        p.legLX += -0.5 * tuck
        p.legRX += -0.5 * tuck
        p.legLiftL += 0.12 * tuck
        p.legLiftR += 0.12 * tuck
      },
    },
    rightRoll: {
      duration: 1,
      pose(p, u) {
        const antic = window(u, 0, 0.08, 0.14, 0.26)
        const rollP = seg(u, 0.14, 0.7)
        const arc = Math.sin(Math.PI * rollP)
        const tuck = window(u, 0.1, 0.22, 0.6, 0.78)
        const land = window(u, 0.7, 0.78, 0.84, 1)
        if (u >= 0.14 && u < 0.7) p.rootRotZ = TAU * rollP
        else p.rootRotZ = 0
        p.rootY += -0.04 * antic + 0.05 * arc - 0.03 * land
        p.rootX += -0.12 * arc
        p.chestRotZ += 0.2 * tuck - 0.08 * land
        p.chestRotX += 0.2 * antic + 0.25 * tuck
        p.headRotZ += 0.15 * tuck
        p.armLZ += -0.25 * antic + 0.5 * tuck
        p.armRZ += 0.25 * antic - 0.5 * tuck
        p.armLX += -0.45 * tuck
        p.armRX += -0.45 * tuck
        p.legLX += -0.5 * tuck
        p.legRX += -0.5 * tuck
        p.legLiftL += 0.12 * tuck
        p.legLiftR += 0.12 * tuck
      },
    },
    hang: {
      duration: 1.2,
      pose(p, u) {
        const hold = window(u, 0, 0.12, 0.8, 1)
        const sway = Math.sin(u * Math.PI * 4) * hold
        p.rootY += 0.07 * hold
        p.rootRotX += 0.05 * sway
        p.rootRotZ += 0.06 * sway
        p.chestRotX += -0.1 * hold
        p.chestRotY += 0.04 * sway
        p.headRotX += -0.25 * hold
        p.headRotY += 0.1 * sway
        p.armLX += -2.9 * hold
        p.armRX += -2.9 * hold
        p.armLZ += -0.25 * hold
        p.armRZ += 0.25 * hold
        p.legLX += -0.15 * hold + 0.2 * sway
        p.legRX += -0.15 * hold - 0.2 * sway
        p.legLiftL += 0.03 * hold
        p.legLiftR += 0.03 * hold
      },
    },
    fistsUppercut: {
      duration: 0.44,
      pose(p, u) {
        const dip = window(u, 0, 0.14, 0.22, 0.34)
        const rise = window(u, 0.2, 0.4, 0.62, 0.92)
        p.rootY += -0.08 * dip + 0.22 * rise
        p.rootZ += 0.14 * rise
        p.chestRotX += 0.28 * dip - 0.32 * rise
        p.chestRotY += -0.55 * dip + 0.72 * rise
        p.headRotX += -0.18 * rise
        p.armRX += 0.65 * dip - 2.35 * rise
        p.armRZ += -0.25 * rise
        p.armLX += -0.35 * dip + 0.55 * rise
        p.legLX += 0.25 * dip - 0.35 * rise
        p.legRX += -0.2 * dip + 0.3 * rise
      },
    },
    spearSweep: {
      duration: 0.42,
      pose(p, u) {
        const wind = window(u, 0, 0.15, 0.22, 0.34)
        const sweep = window(u, 0.22, 0.44, 0.68, 0.95)
        p.chestRotY += -0.78 * wind + 0.96 * sweep
        p.chestRotX += 0.12 * sweep
        p.rootZ += 0.1 * sweep
        p.armRX += -0.65 * wind - 1.15 * sweep
        p.armRY += -0.75 * wind + 1.15 * sweep
        p.armRZ += -0.55 * sweep
        p.armLX += 0.45 * sweep
        p.armLZ += 0.28 * sweep
      },
    },
    spearThrust: {
      duration: 0.4,
      pose(p, u) {
        const coil = window(u, 0, 0.14, 0.22, 0.32)
        const lunge = window(u, 0.2, 0.36, 0.64, 0.94)
        p.rootZ += -0.08 * coil + 0.24 * lunge
        p.rootY += -0.06 * lunge
        p.chestRotX += 0.26 * lunge
        p.chestRotY += -0.45 * coil + 0.52 * lunge
        p.armRX += 0.55 * coil - 1.55 * lunge
        p.armLX += 0.75 * lunge
        p.legLX += -0.42 * lunge
        p.legRX += 0.48 * lunge
      },
    },
    blasterShoot: {
      duration: 0.32,
      pose(p, u) {
        const aim = window(u, 0, 0.1, 0.72, 1)
        const kick = window(u, 0.08, 0.18, 0.36, 0.65)
        p.chestRotY += -0.34 * aim
        p.chestRotX += -0.14 * kick
        p.rootZ += -0.07 * kick
        p.headRotY += 0.3 * aim
        p.armRX += -1.48 * aim - 0.38 * kick
        p.armRZ += -0.12 * aim
        p.armLX += -0.82 * aim
        p.armLY += 0.45 * aim
      },
    },
    shieldGuard: {
      duration: 0.35,
      pose(p, u) {
        const brace = window(u, 0, 0.14, 0.72, 1)
        p.rootY += -0.05 * brace
        p.chestRotX += 0.12 * brace
        p.armRX += -1.18 * brace
        p.armRZ += 0.35 * brace
        p.armLX += -1.15 * brace
        p.armLZ += -0.35 * brace
      },
    },
  }
}

const ACTIONS: Record<ActionName, ActionDef> = { ...actionPoses(), ...duelActions(keyed) }

export interface PlayOptions {
  duration?: number
  hit?: number
  hold?: boolean
  fade?: number
}

/** Extra body language from the movement motor, in radians and m/s. */
export interface MotionFeel {
  leanSide?: number
  leanForward?: number
  /** Vertical speed while airborne. */
  rise?: number
  /** 0..1 tremble while a heavy attack is held. */
  strain?: number
}

export function createMotions(player: Player) {
  const root = player.root
  const model = (root.children.find(child => child instanceof THREE.Group) as Group | undefined) ?? root
  const armL = root.getObjectByName('ArmL') as Group | undefined
  const armR = root.getObjectByName('ArmR') as Group | undefined
  const legL = root.getObjectByName('LegL') as Group | undefined
  const legR = root.getObjectByName('LegR') as Group | undefined
  const head = root.getObjectByName('Helm Penyelam') as Group | undefined
  const chest = (armL?.parent as Group | undefined) ?? model
  const bodyNode = root.getObjectByName('Badan') ?? chest

  const baseArmL = armL ? armL.position.clone() : new THREE.Vector3()
  const baseArmR = armR ? armR.position.clone() : new THREE.Vector3()
  const baseLegL = legL ? legL.position.clone() : new THREE.Vector3()
  const baseLegR = legR ? legR.position.clone() : new THREE.Vector3()
  const baseHead = head ? head.position.clone() : new THREE.Vector3()

  // Cache the real joint bounds once instead of walking every mesh each frame.
  root.updateMatrixWorld(true)
  const boxes = {
    body: jointBox(bodyNode, chest),
    head: head ? jointBox(head, head) : null,
    armL: armL ? jointBox(armL, armL) : null,
    armR: armR ? jointBox(armR, armR) : null,
    legL: legL ? jointBox(legL, legL) : null,
    legR: legR ? jointBox(legR, legR) : null,
  }
  const legBoxL = boxes.legL ?? FALLBACK_FOOT_BOX
  const legBoxR = boxes.legR ?? FALLBACK_FOOT_BOX

  const mRoot = new Float64Array(9)
  const mChest = new Float64Array(9)
  const mJoint = new Float64Array(9)
  const mLegL = new Float64Array(9)
  const mLegR = new Float64Array(9)
  const tChest = new Float64Array(3)
  const gaitL: GaitSample = { q: 0, lift: 0 }
  const gaitR: GaitSample = { q: 0, lift: 0 }
  const locoPose = makePose()
  const finalPose = makePose()
  const actionPose = makePose()

  // The pose on screen. A new action fades in from here, so chained moves flow
  // into each other instead of snapping back to neutral first.
  const shownPose = makePose()
  const fadePose = makePose()
  let fadeTime = 0
  let fadeLength = 0

  let time = 0
  let phase = 0
  let beat = 0
  let walkBlend = 0
  let runBlend = 0
  let airBlend = 0
  let guardBlend = 0
  let guardWanted = false
  let carry = 0
  let load = 0
  let loadWanted = 0
  let action: { name: ActionName; time: number; duration: number; hit: number; hold: boolean } | null = null

  function startFade(length: number) {
    copyPose(fadePose, shownPose)
    fadeTime = 0
    fadeLength = length
  }

  /**
   * Plays an action. `hit` is the second a blow lands: key poses keep their shape
   * while both halves stretch around it. With `hold` the last pose stays until
   * something else plays.
   */
  function play(name: string, options: PlayOptions = {}) {
    if (!name) {
      if (action) startFade(0.16)
      action = null
      return
    }
    if (!(name in ACTIONS)) return
    const def = ACTIONS[name as ActionName]
    startFade(options.fade ?? def.fadeIn ?? 0.09)
    action = {
      name: name as ActionName,
      time: 0,
      duration: options.duration ?? def.duration,
      hit: options.hit ?? -1,
      hold: options.hold ?? false,
    }
  }

  function setGuard(active: boolean) {
    guardWanted = active
  }

  /**
   * How steady the right arm stays while running: 1 for a long spear, 0 for bare
   * hands. With `shoulder` the weapon rests on the right shoulder between blows.
   */
  function setCarry(weight: number, shoulder = 0) {
    carry = clamp01(finite(weight))
    loadWanted = clamp01(finite(shoulder))
  }

  function locomotionPose(pose: Pose, dt: number, speed: number, right: number, forward: number, grounded: boolean, reduced: boolean) {
    const motionScale = reduced ? 0.3 : 1
    let f = forward
    let r = right
    if (Math.hypot(f, r) < 0.04 && speed > 0.05) {
      f = 1
      r = 0
    }
    const localMag = Math.hypot(f, r)
    const moving = speed > 0.12 && localMag > 0.01
    const targetWalk = moving && grounded ? clamp(speed / 1.4, 0, 1) : 0
    walkBlend = damp(walkBlend, targetWalk, 12, dt)
    const targetRun = moving && grounded ? smooth((speed - 4.8) / (7.4 - 4.8)) : 0
    runBlend = damp(runBlend, targetRun, 9, dt)
    airBlend = damp(airBlend, grounded ? 0 : 1, 10, dt)

    const walk = walkBlend
    const run = runBlend
    const denom = Math.max(1e-3, Math.abs(f) + Math.abs(r))
    const wF = Math.abs(f) / denom
    const wR = Math.abs(r) / denom
    const dirF = f < -0.02 ? -1 : 1
    const dirR = r < -0.02 ? -1 : 1
    const forwardDominant = Math.abs(f) >= Math.abs(r) * 0.999
    const phaseDir = forwardDominant ? dirF : dirR
    const strideLength = 1.55 + 0.5 * run
    const stepping = moving && grounded
    if (stepping) phase += dt * speed * (TAU / strideLength) * phaseDir
    if (Math.abs(phase) > 1e6) phase %= TAU
    // A boot comes down once every half cycle.
    const nextBeat = Math.floor(phase / Math.PI - 0.5)
    if (nextBeat !== beat) {
      beat = nextBeat
      if (stepping && walkBlend > 0.35) motions.onStep?.(nextBeat % 2 === 0 ? 1 : -1, speed)
    }

    const forwardSign = dirF * phaseDir
    const lateralSign = dirR * phaseDir
    const swingHalf = Math.PI * (0.38 + 0.20 * run)
    const stanceSpan = TAU - 2 * swingHalf
    gaitAt(phase, swingHalf, stanceSpan, gaitL)
    gaitAt(phase + Math.PI, swingHalf, stanceSpan, gaitR)
    const qL = gaitL.q
    const qR = gaitR.q
    const c = Math.cos(phase)

    const motionAmp = walk * motionScale
    const amp = motionAmp * (0.62 + 0.30 * run)
    const legRotAmp = amp
    const legTransAmp = (0.44 + 0.16 * run) * motionAmp
    const sideRotAmp = 0.60 * amp
    const sideTransAmp = (0.07 + 0.04 * run) * motionAmp
    const liftAmp = (0.10 + 0.10 * run) * amp * (wF + 0.7 * wR)
    const fwdL = forwardSign * qL * wF
    const fwdR = forwardSign * qR * wF
    const latL = lateralSign * qL * wR
    const latR = lateralSign * qR * wR

    pose.legLX = -legRotAmp * fwdL
    pose.legRX = -legRotAmp * fwdR
    pose.legLZ = -sideRotAmp * latL
    pose.legRZ = -sideRotAmp * latR
    pose.legOffLZ = legTransAmp * fwdL
    pose.legOffRZ = legTransAmp * fwdR
    pose.legOffLX = -sideTransAmp * latL
    pose.legOffRX = -sideTransAmp * latR

    // applyPose adds the positive lift; add the negative part here so a
    // rotated stance boot stays exactly on the floor instead of floating.
    const plantL = legPlant(legBoxL, pose.legLX, pose.legLY, pose.legLZ)
    const plantR = legPlant(legBoxR, pose.legRX, pose.legRY, pose.legRZ)
    const fade = stepping ? 1 : 1 - walk
    pose.legLiftL = (liftAmp * gaitL.lift + Math.min(0, plantL)) * fade
    pose.legLiftR = (liftAmp * gaitR.lift + Math.min(0, plantR)) * fade

    const armAmp = motionAmp * (0.50 + 0.42 * run)
    const armBase = -0.30 * run * motionAmp
    pose.armLX = armBase + armAmp * 0.65 * fwdL
    // A long weapon rides level at the hip instead of swinging with the stride.
    pose.armRX = armBase * (1 - 0.35 * carry) + armAmp * fwdR * (1 - 0.86 * carry)
    const armOut = motionAmp * (0.07 + 0.10 * run)
    const armLat = r * motionAmp
    pose.armLZ = armOut + 0.24 * armLat
    pose.armRZ = -armOut + 0.16 * armLat
    pose.armLY = 0.04 * fwdL * motionAmp
    pose.armRY = -0.04 * fwdR * motionAmp - 0.3 * carry * motionAmp

    const bob = c * c
    const flight = run * gaitL.lift * gaitR.lift * motionScale
    pose.chestRotX = (0.04 + 0.06 * run) * f * motionAmp
    pose.chestRotY = 0.18 * fwdL * motionAmp
    pose.chestRotZ = (0.05 + 0.03 * run) * r * motionAmp
    pose.chestPosY = 0.018 * bob * motionAmp

    pose.rootY = 0.006 * bob * motionAmp + 0.045 * flight
    pose.rootX = 0.012 * fwdL * motionAmp - 0.015 * r * motionAmp
    pose.rootRotX = (0.04 + 0.06 * run) * f * motionAmp
    pose.rootRotZ = (0.06 + 0.02 * run) * r * motionAmp + 0.018 * fwdL * motionAmp

    pose.headRotX = -pose.chestRotX * 0.55
    pose.headRotY = -pose.chestRotY * 0.7
    pose.headRotZ = -pose.rootRotZ * 0.45
    pose.headPosY = -0.008 * bob * motionAmp

    const idle = (1 - walk) * motionScale
    if (idle > 0.001) {
      const breath = Math.sin(time * 1.9)
      const sway = Math.sin(time * 0.72)
      const glance = Math.sin(time * 0.37 + 0.8) * Math.sin(time * 0.17)
      pose.chestRotX += 0.018 * breath * idle
      pose.chestRotZ += 0.014 * sway * idle
      pose.chestPosY += 0.012 * breath * idle
      pose.rootY += 0.004 * breath * idle
      pose.rootX += 0.012 * sway * idle
      pose.rootRotZ -= 0.012 * sway * idle
      pose.headRotX += (-0.025 * breath + 0.02 * Math.sin(time * 0.29)) * idle
      pose.headRotY += (0.10 * sway + 0.12 * glance) * idle
      pose.headRotZ += 0.035 * sway * idle
      pose.armLX += (0.02 * breath + 0.015 * sway) * idle
      pose.armRX += (-0.015 * breath - 0.01 * sway) * idle
      pose.armLZ += (0.035 + 0.02 * breath) * idle
      pose.armRZ += (-0.025 - 0.015 * breath) * idle
    }

    if (airBlend > 0.001) {
      const a = airBlend * motionScale
      pose.rootRotX += -0.1 * a
      pose.chestRotX += -0.05 * a
      pose.armLX += -0.35 * a
      pose.armRX += -0.35 * a
      pose.armLZ += 0.55 * a
      pose.armRZ += -0.55 * a
      pose.legLX += -0.25 * a
      pose.legRX += -0.25 * a
      pose.legLiftL += 0.1 * a
      pose.legLiftR += 0.1 * a
      pose.headRotX += -0.05 * a
    }
  }

  function applyPose(pose: Pose) {
    // Whole-body rotation pivots around the suit center and never sinks into the floor.
    const rotationLift = Math.max(0, REST_BODY_MIN_Y - bodyMinY(pose.rootRotX, pose.rootRotY, pose.rootRotZ))
    const rootY = pose.rootY < 0 ? Math.max(pose.rootY, -DEEPEST_CROUCH) + rotationLift : Math.max(pose.rootY, rotationLift)
    root.rotation.set(pose.rootRotX, pose.rootRotY, pose.rootRotZ)
    setEulerXYZ(mRoot, pose.rootRotX, pose.rootRotY, pose.rootRotZ)
    root.position.set(
      pose.rootX - BODY_CENTER_Y * mRoot[1],
      BODY_CENTER_Y + rootY - BODY_CENTER_Y * mRoot[4],
      pose.rootZ - BODY_CENTER_Y * mRoot[7],
    )
    root.scale.set(pose.scaleX, pose.scaleY, pose.scaleZ)

    chest.rotation.set(pose.chestRotX, pose.chestRotY, pose.chestRotZ)
    setEulerXYZ(mChest, pose.chestRotX, pose.chestRotY, pose.chestRotZ)
    const pivX = CHEST_PIVOT.x * mChest[0] + CHEST_PIVOT.y * mChest[1] + CHEST_PIVOT.z * mChest[2]
    const pivY = CHEST_PIVOT.x * mChest[3] + CHEST_PIVOT.y * mChest[4] + CHEST_PIVOT.z * mChest[5]
    const pivZ = CHEST_PIVOT.x * mChest[6] + CHEST_PIVOT.y * mChest[7] + CHEST_PIVOT.z * mChest[8]
    tChest[0] = CHEST_PIVOT.x + pose.chestPosX - pivX
    tChest[1] = CHEST_PIVOT.y + pose.chestPosY - pivY
    tChest[2] = CHEST_PIVOT.z + pose.chestPosZ - pivZ
    chest.position.set(tChest[0], tChest[1], tChest[2])

    if (head) {
      head.position.set(baseHead.x, baseHead.y + pose.headPosY, baseHead.z)
      head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ)
    }
    if (armL) {
      armL.position.set(baseArmL.x + pose.reachLX, baseArmL.y + pose.reachLY, baseArmL.z + pose.reachLZ)
      armL.rotation.set(pose.armLX, pose.armLY, pose.armLZ)
    }
    if (armR) {
      armR.position.set(baseArmR.x + pose.reachRX, baseArmR.y + pose.reachRY, baseArmR.z + pose.reachRZ)
      armR.rotation.set(pose.armRX, pose.armRY, pose.armRZ)
    }

    const crouchComp = rootY < 0 ? -rootY / MODEL_SCALE : 0
    let legYL = baseLegL.y
    let legYR = baseLegR.y
    if (legL) {
      legL.rotation.set(pose.legLX, pose.legLY, pose.legLZ)
      setEulerXYZ(mLegL, pose.legLX, pose.legLY, pose.legLZ)
      const required = Math.max(0, legBoxL.minY - boxMinRowY(legBoxL, mLegL[3], mLegL[4], mLegL[5]))
      legYL = baseLegL.y + required + pose.legLiftL + crouchComp
      legL.position.set(baseLegL.x + pose.legOffLX, legYL, baseLegL.z + pose.legOffLZ)
    }
    if (legR) {
      legR.rotation.set(pose.legRX, pose.legRY, pose.legRZ)
      setEulerXYZ(mLegR, pose.legRX, pose.legRY, pose.legRZ)
      const required = Math.max(0, legBoxR.minY - boxMinRowY(legBoxR, mLegR[3], mLegR[4], mLegR[5]))
      legYR = baseLegR.y + required + pose.legLiftR + crouchComp
      legR.position.set(baseLegR.x + pose.legOffRX, legYR, baseLegR.z + pose.legOffRZ)
    }

    // Analytic floor clearance over cached joint boxes (no per-frame mesh walk).
    const cy0 = mRoot[3] * pose.scaleX * MODEL_SCALE
    const cy1 = mRoot[4] * pose.scaleY * MODEL_SCALE
    const cy2 = mRoot[5] * pose.scaleZ * MODEL_SCALE
    const cc0 = cy0 * mChest[0] + cy1 * mChest[3] + cy2 * mChest[6]
    const cc1 = cy0 * mChest[1] + cy1 * mChest[4] + cy2 * mChest[7]
    const cc2 = cy0 * mChest[2] + cy1 * mChest[5] + cy2 * mChest[8]
    const tChestY = cy0 * tChest[0] + cy1 * tChest[1] + cy2 * tChest[2]
    let minY = Infinity
    if (boxes.body) minY = Math.min(minY, roundMinRowY(boxes.body, cc0, cc1, cc2) + tChestY)
    if (head && boxes.head) {
      setEulerXYZ(mJoint, pose.headRotX, pose.headRotY, pose.headRotZ)
      const r0 = cc0 * mJoint[0] + cc1 * mJoint[3] + cc2 * mJoint[6]
      const r1 = cc0 * mJoint[1] + cc1 * mJoint[4] + cc2 * mJoint[7]
      const r2 = cc0 * mJoint[2] + cc1 * mJoint[5] + cc2 * mJoint[8]
      const ty = tChestY + cc0 * baseHead.x + cc1 * (baseHead.y + pose.headPosY) + cc2 * baseHead.z
      minY = Math.min(minY, roundMinRowY(boxes.head, r0, r1, r2) + ty)
    }
    if (armL && boxes.armL) {
      setEulerXYZ(mJoint, pose.armLX, pose.armLY, pose.armLZ)
      const r0 = cc0 * mJoint[0] + cc1 * mJoint[3] + cc2 * mJoint[6]
      const r1 = cc0 * mJoint[1] + cc1 * mJoint[4] + cc2 * mJoint[7]
      const r2 = cc0 * mJoint[2] + cc1 * mJoint[5] + cc2 * mJoint[8]
      const ty = tChestY + cc0 * baseArmL.x + cc1 * baseArmL.y + cc2 * baseArmL.z
      minY = Math.min(minY, roundMinRowY(boxes.armL, r0, r1, r2) + ty)
    }
    if (armR && boxes.armR) {
      setEulerXYZ(mJoint, pose.armRX, pose.armRY, pose.armRZ)
      const r0 = cc0 * mJoint[0] + cc1 * mJoint[3] + cc2 * mJoint[6]
      const r1 = cc0 * mJoint[1] + cc1 * mJoint[4] + cc2 * mJoint[7]
      const r2 = cc0 * mJoint[2] + cc1 * mJoint[5] + cc2 * mJoint[8]
      const ty = tChestY + cc0 * baseArmR.x + cc1 * baseArmR.y + cc2 * baseArmR.z
      minY = Math.min(minY, roundMinRowY(boxes.armR, r0, r1, r2) + ty)
    }
    if (legL) {
      const r0 = cy0 * mLegL[0] + cy1 * mLegL[3] + cy2 * mLegL[6]
      const r1 = cy0 * mLegL[1] + cy1 * mLegL[4] + cy2 * mLegL[7]
      const r2 = cy0 * mLegL[2] + cy1 * mLegL[5] + cy2 * mLegL[8]
      const ty = cy0 * (baseLegL.x + pose.legOffLX) + cy1 * legYL + cy2 * (baseLegL.z + pose.legOffLZ)
      minY = Math.min(minY, boxMinRowY(legBoxL, r0, r1, r2) + ty)
    }
    if (legR) {
      const r0 = cy0 * mLegR[0] + cy1 * mLegR[3] + cy2 * mLegR[6]
      const r1 = cy0 * mLegR[1] + cy1 * mLegR[4] + cy2 * mLegR[7]
      const r2 = cy0 * mLegR[2] + cy1 * mLegR[5] + cy2 * mLegR[8]
      const ty = cy0 * (baseLegR.x + pose.legOffRX) + cy1 * legYR + cy2 * (baseLegR.z + pose.legOffRZ)
      minY = Math.min(minY, boxMinRowY(legBoxR, r0, r1, r2) + ty)
    }
    if (minY < Infinity) {
      const floorMin = root.position.y + minY
      root.position.y -= floorMin < 0 ? floorMin : floorMin * pose.touch
    }
  }

  function update(
    dt: number,
    speed: number,
    right: number,
    forward: number,
    grounded: boolean,
    reduced: boolean,
    feel: MotionFeel = {},
  ) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 10) : 0
    time += step
    // Keep the legacy player's blinking/gaze and neutral baseline alive.
    player.update(time, false)

    const safeSpeed = Math.max(0, finite(speed))
    const safeRight = clamp(finite(right), -1, 1)
    const safeForward = clamp(finite(forward), -1, 1)

    resetPose(locoPose)
    locomotionPose(locoPose, step, safeSpeed, safeRight, safeForward, !!grounded, !!reduced)

    const calm = reduced ? 0.3 : 1
    locoPose.rootRotZ += finite(feel.leanSide ?? 0) * calm
    locoPose.rootRotX += finite(feel.leanForward ?? 0) * calm
    if (airBlend > 0.001) {
      // Knees up on the way up, arms trailing on the way down.
      const rise = clamp(finite(feel.rise ?? 0) / 6, -1, 1) * airBlend * calm
      locoPose.legLX -= 0.35 * Math.max(0, rise)
      locoPose.legLiftL += 0.1 * Math.max(0, rise)
      locoPose.armLX -= 0.5 * Math.max(0, -rise)
      locoPose.armRX -= 0.4 * Math.max(0, -rise)
      locoPose.scaleY += 0.03 * Math.abs(rise)
    }

    load = damp(load, loadWanted, 9, step)
    if (load > 0.001) {
      // Each step makes the weight bounce a little.
      const bounce = 0.05 * Math.sin(phase * 2) * walkBlend * calm
      for (const key in SHOULDER_POSE) locoPose[key as PoseKey] += SHOULDER_POSE[key as PoseKey]! * load
      locoPose.toolRX += bounce * load
      locoPose.armRX += bounce * 0.6 * load
    }

    guardBlend = damp(guardBlend, guardWanted ? 1 : 0, guardWanted ? 24 : 14, step)
    if (guardBlend > 0.001) {
      const legs = 1 - walkBlend * 0.85
      for (const key in GUARD_POSE) {
        const joint = key as PoseKey
        const target = GUARD_POSE[joint] ?? 0
        const weight = guardBlend * (joint.startsWith('leg') ? legs : 1)
        locoPose[joint] += (target - locoPose[joint]) * weight
      }
    }

    if (action) {
      action.time += step
      if (action.time >= action.duration && !action.hold) action = null
    }

    if (action) {
      const def = ACTIONS[action.name]
      const { time: at, duration, hit } = action
      const u = hit >= 0
        ? at < hit
          ? HIT_AT * at / hit
          : HIT_AT + (1 - HIT_AT) * (at - hit) / Math.max(1e-3, duration - hit)
        : at / duration
      resetPose(actionPose)
      def.pose(actionPose, clamp01(u), at)
      if (def.stows) actionPose.toolRY *= carry
      const strain = finite(feel.strain ?? 0) * calm
      if (strain > 0) {
        actionPose.rootX += Math.sin(time * 71) * 0.006 * strain
        actionPose.chestRotZ += Math.sin(time * 57) * 0.014 * strain
        actionPose.armRX += Math.sin(time * 83) * 0.02 * strain
      }
      if (reduced) reducePose(actionPose, 0.55)
      // The same attitude the short way round, so fading out never winds a turn back.
      for (const key of TURNS) if (actionPose[key] > Math.PI) actionPose[key] -= TAU
      const fadeOut = def.fadeOut ?? 0.16
      const weight = action.hold ? 1 : smooth((duration - at) / fadeOut)
      mixPose(finalPose, locoPose, actionPose, weight)
      if (def.runs && walkBlend > 0.01) {
        // The boots keep running under an upper-body move.
        const legs = walkBlend * 0.9
        for (const key of LEG_KEYS) finalPose[key] += (locoPose[key] - finalPose[key]) * legs
        finalPose.rootY += (locoPose.rootY - finalPose.rootY) * legs * 0.5
      }
    } else {
      mixPose(finalPose, locoPose, locoPose, 0)
    }

    if (fadeTime < fadeLength) {
      fadeTime += step
      const weight = smooth(fadeTime / fadeLength)
      mixPose(finalPose, fadePose, finalPose, weight)
    }
    for (const key of POSE_KEYS) shownPose[key] = finalPose[key]
    applyPose(finalPose)
  }

  const motions = {
    play,
    setGuard,
    setCarry,
    update,
    /** Called when a boot touches the ground: side is 1 for left, -1 for right. */
    onStep: null as ((side: 1 | -1, speed: number) => void) | null,
    /** The pose on screen, for anything the hero holds. */
    pose: shownPose as Readonly<Pose>,
    get action(): ActionName | null {
      return action?.name ?? null
    },
  }
  return motions
}

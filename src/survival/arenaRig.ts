import * as THREE from 'three'
import { arenaHeight } from './arena.ts'

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const SENSITIVITY = 0.0024
const MIN_PITCH = -0.38
const MAX_PITCH = 1.15
const DEFAULT_PITCH = 0.42

const FOLLOW_DISTANCE = 7.2
const AIM_DISTANCE = 3.4
const FOLLOW_FOV = 50
const AIM_FOV = 58
const SHOULDER_OFFSET = 0.78
const PIVOT_HEIGHT = 1.38
const MIN_BOOM = 0.7
const GROUND_CLEARANCE = 0.35

const FOLLOW_ALIGN_RATE = 2.6
const FOLLOW_MIN_SPEED = 0.15
const FOLLOW_FACING_LIMIT = Math.PI * 0.24
const MANUAL_LOOK_HOLD = 1.1

const LOCK_YAW_RATE = 7.5
const LOCK_BLEND_RATE = 10
const LOCK_LOOK_BIAS = 0.42

const ZOOM_MIN = 3.6
const ZOOM_MAX = 12
const ZOOM_PER_PIXEL = 0.01
const ZOOM_SMOOTH_RATE = 12

export type RigMode = 'orbit' | 'follow'

export interface RigState {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  grounded: boolean
  dodging: boolean
  aiming: boolean
}

export interface ArenaLockTarget3D {
  x: number
  y: number
  z: number
}

function clearBoom(origin: THREE.Vector3, target: THREE.Vector3): number {
  const dx = target.x - origin.x
  const dy = target.y - origin.y
  const dz = target.z - origin.z
  const length = Math.hypot(dx, dy, dz)
  if (length <= 1e-6) return 0
  const steps = Math.max(2, Math.ceil(length / 0.12))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const d = length * t
    if (d < 0.18) continue
    const x = origin.x + dx * t
    const y = origin.y + dy * t
    const z = origin.z + dz * t
    if (y < arenaHeight(x, z) + GROUND_CLEARANCE) {
      return Math.max(MIN_BOOM, d - 0.16)
    }
  }
  return length
}

/** Creates the boss-arena third-person camera rig with lock-on framing. */
export function createArenaRig() {
  const camera = new THREE.PerspectiveCamera(FOLLOW_FOV, 1, 0.12, 220)
  let pitch = DEFAULT_PITCH
  let shoulderSide = 1
  let aimBlend = 0
  let lockBlend = 0
  let boom = FOLLOW_DISTANCE
  let zoomDistance = FOLLOW_DISTANCE
  let zoomTarget = FOLLOW_DISTANCE
  let aoeZoom = 0
  let ready = false
  let mode: RigMode = 'orbit'
  let manualLook = 0
  const focus = new THREE.Vector3()
  const pivot = new THREE.Vector3()
  const lookAt = new THREE.Vector3()
  const desired = new THREE.Vector3()

  const rig = {
    camera,
    yaw: 0,
    lockOn: false,
    get mode(): RigMode {
      return mode
    },
    toggleMode(): void {
      mode = mode === 'orbit' ? 'follow' : 'orbit'
    },
    toggleLockOn(): void {
      rig.lockOn = !rig.lockOn
    },
    turn(dx: number, dy: number): void {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
      if (!rig.lockOn) {
        rig.yaw = wrap(rig.yaw + dx * SENSITIVITY)
        if (dx !== 0 || dy !== 0) manualLook = MANUAL_LOOK_HOLD
      }
      pitch = clamp(pitch + dy * SENSITIVITY, MIN_PITCH, MAX_PITCH)
    },
    swap(): void {
      shoulderSide = -shoulderSide
    },
    zoom(delta: number): void {
      if (!Number.isFinite(delta)) return
      zoomTarget = clamp(zoomTarget + delta * ZOOM_PER_PIXEL, ZOOM_MIN, ZOOM_MAX)
    },
    reset(): void {
      rig.yaw = 0
      rig.lockOn = false
      pitch = DEFAULT_PITCH
      shoulderSide = 1
      aimBlend = 0
      lockBlend = 0
      boom = FOLLOW_DISTANCE
      zoomDistance = FOLLOW_DISTANCE
      zoomTarget = FOLLOW_DISTANCE
      aoeZoom = 0
      manualLook = 0
      ready = false
      camera.fov = FOLLOW_FOV
      camera.updateProjectionMatrix()
    },
    update(
      dt: number,
      state: RigState,
      lockTarget: ArenaLockTarget3D | null = null,
      extraDistance = 0,
    ): void {
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0
      const snap = !ready || step === 0
      if (manualLook > 0) manualLook = Math.max(0, manualLook - step)

      const hasTarget =
        rig.lockOn &&
        lockTarget != null &&
        Number.isFinite(lockTarget.x) &&
        Number.isFinite(lockTarget.y) &&
        Number.isFinite(lockTarget.z)

      if (hasTarget && lockTarget) {
        const tx = lockTarget.x - state.x
        const tz = lockTarget.z - state.z
        if (Math.hypot(tx, tz) > 0.2) {
          const targetYaw = Math.atan2(tx, -tz)
          if (snap) {
            rig.yaw = targetYaw
          } else {
            const diff = wrap(targetYaw - rig.yaw)
            rig.yaw = wrap(rig.yaw + diff * (1 - Math.exp(-LOCK_YAW_RATE * step)))
          }
        }
      } else if (
        rig.mode === 'follow' &&
        manualLook === 0 &&
        state.speed > FOLLOW_MIN_SPEED &&
        step > 0
      ) {
        const diff = wrap(state.heading - rig.yaw)
        if (Math.abs(diff) < FOLLOW_FACING_LIMIT) {
          rig.yaw = wrap(rig.yaw + diff * (1 - Math.exp(-FOLLOW_ALIGN_RATE * step)))
        }
      }

      const desiredAim = state.aiming ? 1 : 0
      aimBlend = snap
        ? desiredAim
        : aimBlend + (desiredAim - aimBlend) * (1 - Math.exp(-10 * step))
      const aim = clamp(aimBlend, 0, 1)

      const desiredLock = hasTarget ? 1 : 0
      lockBlend = snap
        ? desiredLock
        : lockBlend + (desiredLock - lockBlend) * (1 - Math.exp(-LOCK_BLEND_RATE * step))
      const lockWeight = clamp(lockBlend, 0, 1)

      if (snap) zoomDistance = zoomTarget
      else {
        zoomDistance += (zoomTarget - zoomDistance) * (1 - Math.exp(-ZOOM_SMOOTH_RATE * step))
      }

      const targetAoeZoom = Number.isFinite(extraDistance) ? Math.max(0, extraDistance) : 0
      if (snap) aoeZoom = targetAoeZoom
      else {
        aoeZoom += (targetAoeZoom - aoeZoom) * (1 - Math.exp(-5.5 * step))
      }

      const fx = Math.sin(rig.yaw)
      const fz = -Math.cos(rig.yaw)
      const rx = Math.cos(rig.yaw)
      const rz = Math.sin(rig.yaw)

      const targetFocusX = state.x
      const targetFocusY = state.y + PIVOT_HEIGHT
      const targetFocusZ = state.z
      if (snap) {
        focus.set(targetFocusX, targetFocusY, targetFocusZ)
      } else {
        const k = 1 - Math.exp(-14 * step)
        focus.x += (targetFocusX - focus.x) * k
        focus.y += (targetFocusY - focus.y) * k
        focus.z += (targetFocusZ - focus.z) * k
      }

      pivot.copy(focus)
      pivot.y += 0.18

      const baseDistance = FOLLOW_DISTANCE + (AIM_DISTANCE - FOLLOW_DISTANCE) * aim + aoeZoom
      const distance = baseDistance * (zoomDistance / FOLLOW_DISTANCE)
      const side = shoulderSide * SHOULDER_OFFSET * aim
      const back = distance * Math.cos(pitch)
      const lift = distance * Math.sin(pitch)
      desired.set(
        pivot.x - fx * back + rx * side,
        pivot.y + lift,
        pivot.z - fz * back + rz * side,
      )

      const clear = clearBoom(pivot, desired)
      const desiredBoom =
        Math.hypot(desired.x - pivot.x, desired.y - pivot.y, desired.z - pivot.z) || 1
      const targetBoom = distance * (clear / desiredBoom)
      if (snap) {
        boom = targetBoom
      } else {
        const rate = targetBoom < boom ? 26 : 7
        boom += (targetBoom - boom) * (1 - Math.exp(-rate * step))
      }
      boom = clamp(boom, 0, distance)

      const dirX = desired.x - pivot.x
      const dirY = desired.y - pivot.y
      const dirZ = desired.z - pivot.z
      const dl = Math.hypot(dirX, dirY, dirZ) || 1
      camera.position.set(
        pivot.x + (dirX / dl) * boom,
        pivot.y + (dirY / dl) * boom,
        pivot.z + (dirZ / dl) * boom,
      )

      const minY = arenaHeight(camera.position.x, camera.position.z) + GROUND_CLEARANCE
      if (camera.position.y < minY) camera.position.y = minY

      const fov = FOLLOW_FOV + (AIM_FOV - FOLLOW_FOV) * aim
      if (Math.abs(camera.fov - fov) > 1e-4) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }

      const lookAhead = 1.9
      lookAt.set(
        focus.x + fx * lookAhead + rx * side * 0.45,
        focus.y - 0.1 + aim * 0.05,
        focus.z + fz * lookAhead + rz * side * 0.45,
      )

      if (hasTarget && lockTarget && lockWeight > 1e-4) {
        const bias = LOCK_LOOK_BIAS * lockWeight
        lookAt.x += (lockTarget.x - lookAt.x) * bias
        lookAt.y += (lockTarget.y - lookAt.y) * bias
        lookAt.z += (lockTarget.z - lookAt.z) * bias
      }

      camera.lookAt(lookAt)
      camera.updateMatrixWorld()
      ready = true
    },
  }

  return rig
}

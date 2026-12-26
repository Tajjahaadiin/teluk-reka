import * as THREE from 'three'
import { arenaHeight } from './arena.ts'

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const SENSITIVITY = 0.0024
const MIN_PITCH = -0.32
const MAX_PITCH = 1.15
/** Low enough to keep the horizon, the coral and the boss's head in the picture. */
const DEFAULT_PITCH = 0.2

const FOLLOW_DISTANCE = 6.5
const AIM_DISTANCE = 3.4
const FOLLOW_FOV = 50
const AIM_FOV = 58
const SHOULDER_OFFSET = 1.05
const PIVOT_HEIGHT = 1.38
/** The view sinks a little with a rolling hero. */
const ROLL_DIP = 0.16
const MIN_BOOM = 0.7
const GROUND_CLEARANCE = 0.35
/** The view looks a little higher than the boom points, so the hero stands in the lower third. */
const LOOK_UP = 0.075
/** Lowest place of the hero's feet: share of the way from the middle to the bottom edge. */
const FEET_LOW = 0.68

const FOLLOW_ALIGN_RATE = 2.6
const FOLLOW_MIN_SPEED = 0.15
const FOLLOW_FACING_LIMIT = Math.PI * 0.24
const MANUAL_LOOK_HOLD = 1.1

/** Stiffness of the spring that turns the locked camera towards the boss. */
const LOCK_YAW_SPRING = 8.5
/** Fastest turn of the locked camera, when a boss charges past or blinks away (rad/s). */
const LOCK_TURN_LIMIT = 5
/** The same for skills that carry the boss through the hero or pull the view far back. */
const LOCK_TURN_CALM = 3.3
/** Stiffness of the spring that carries the gaze along with the boss. */
const LOCK_GAZE_SPRING = 18
const LOCK_BLEND_RATE = 5
const LOCK_LOOK_BIAS = 0.5
/** Close to a locked boss the camera steps aside, so the hero does not hide it (radians). */
const LOCK_ORBIT = 0.46
const LOCK_ORBIT_FAR = 0.1
/** Extra height and distance in the same situation. */
const LOCK_RISE = 0.13
const LOCK_ROOM = 0.8

const ZOOM_MIN = 3.4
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
  const camera = new THREE.PerspectiveCamera(FOLLOW_FOV, 1, 0.16, 900)
  let pitch = DEFAULT_PITCH
  let smoothPitch = DEFAULT_PITCH
  let yawVelocity = 0
  let shoulderSide = 1
  let aimBlend = 0
  let lockBlend = 0
  let boom = FOLLOW_DISTANCE
  let zoomDistance = FOLLOW_DISTANCE
  let zoomTarget = FOLLOW_DISTANCE
  let aoeZoom = 0
  /** 1 next to a locked boss, 0 far away. */
  let near = 0
  let ready = false
  let mode: RigMode = 'orbit'
  let manualLook = 0
  const focus = new THREE.Vector3()
  const pivot = new THREE.Vector3()
  const lookAt = new THREE.Vector3()
  const lockSpot = new THREE.Vector3()
  const lockDrift = new THREE.Vector3()
  const lockGap = new THREE.Vector3()
  let watching = false
  const desired = new THREE.Vector3()

  const rig = {
    camera,
    yaw: 0,
    lockOn: false,
    /** Field of view before kicks and sprinting; cameraFx.ts applies it. */
    fov: FOLLOW_FOV,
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
      pitch = smoothPitch = DEFAULT_PITCH
      yawVelocity = 0
      shoulderSide = 1
      aimBlend = 0
      lockBlend = 0
      boom = FOLLOW_DISTANCE
      zoomDistance = FOLLOW_DISTANCE
      zoomTarget = FOLLOW_DISTANCE
      aoeZoom = 0
      near = 0
      manualLook = 0
      ready = false
      rig.fov = FOLLOW_FOV
    },
    update(
      dt: number,
      state: RigState,
      lockTarget: ArenaLockTarget3D | null = null,
      extraDistance = 0,
      calm = false,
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
        const away = Math.hypot(tx, tz)
        if (away > 0.2) {
          const targetYaw = Math.atan2(tx, -tz)
          if (snap) {
            rig.yaw = targetYaw
            yawVelocity = 0
          } else {
            // Critically damped, so the view starts and stops turning gently. Close to
            // the boss it turns more slowly, or a single step would whip it around.
            const k = LOCK_YAW_SPRING * (0.55 + 0.45 * clamp((away - 1.2) / 3, 0, 1))
            let gap = wrap(rig.yaw - targetYaw)
            // Behind the camera both ways round are as long: carry on the way it turns.
            if (Math.abs(gap) > 2.4 && yawVelocity * gap > 0.5) gap -= Math.sign(gap) * Math.PI * 2
            const most = (2 * (calm ? LOCK_TURN_CALM : LOCK_TURN_LIMIT)) / k
            const diff = clamp(gap, -most, most)
            const pull = (yawVelocity + k * diff) * step
            const fade = Math.exp(-k * step)
            yawVelocity = (yawVelocity - k * pull) * fade
            rig.yaw = wrap(rig.yaw - diff + (diff + pull) * fade)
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
      if (!hasTarget) yawVelocity = 0
      smoothPitch = snap ? pitch : smoothPitch + (pitch - smoothPitch) * (1 - Math.exp(-30 * step))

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
      const gap = hasTarget && lockTarget ? Math.hypot(lockTarget.x - state.x, lockTarget.z - state.z) : 99
      const wantNear = hasTarget ? 1 - clamp((gap - 2.6) / 7, 0, 1) : near
      near = snap ? wantNear : near + (wantNear - near) * (1 - Math.exp(-2.4 * step))
      const orbit = shoulderSide * lockWeight * (1 - aim) * (LOCK_ORBIT_FAR + (LOCK_ORBIT - LOCK_ORBIT_FAR) * near)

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
      const targetFocusY = state.y + PIVOT_HEIGHT - (state.dodging ? ROLL_DIP : 0)
      const targetFocusZ = state.z
      if (snap) {
        focus.set(targetFocusX, targetFocusY, targetFocusZ)
      } else {
        // Hops and landings should not rock the picture as much as steps do.
        const k = 1 - Math.exp(-13 * step)
        focus.x += (targetFocusX - focus.x) * k
        focus.y += (targetFocusY - focus.y) * (1 - Math.exp(-7 * step))
        focus.z += (targetFocusZ - focus.z) * k
      }

      pivot.copy(focus)
      pivot.y += 0.18

      const baseDistance = FOLLOW_DISTANCE + (AIM_DISTANCE - FOLLOW_DISTANCE) * aim + aoeZoom + LOCK_ROOM * lockWeight * (1 - aim)
      const distance = baseDistance * (zoomDistance / FOLLOW_DISTANCE)
      const side = shoulderSide * SHOULDER_OFFSET * aim
      const tilt = smoothPitch + LOCK_RISE * lockWeight * near * (1 - aim)
      const back = distance * Math.cos(tilt)
      const lift = distance * Math.sin(tilt)
      desired.set(
        pivot.x - Math.sin(rig.yaw - orbit) * back + rx * side,
        pivot.y + lift,
        pivot.z + Math.cos(rig.yaw - orbit) * back + rz * side,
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

      rig.fov = FOLLOW_FOV + (AIM_FOV - FOLLOW_FOV) * aim

      // Where to look: slightly above the hero, pulled towards a locked boss.
      const ahead = 6 - 2 * aim
      const lookUp = LOOK_UP * (1 - clamp((smoothPitch - 0.35) / 0.5, 0, 1)) * (1 - aim * 0.6)
      const reach = Math.hypot(camera.position.x - focus.x, camera.position.z - focus.z) + ahead
      const drop = Math.atan2(camera.position.y - focus.y, reach - ahead) - lookUp
      lookAt.set(
        focus.x + fx * ahead + rx * side * 0.45,
        camera.position.y - Math.tan(clamp(drop, -1.3, 1.3)) * reach,
        focus.z + fz * ahead + rz * side * 0.45,
      )

      if (hasTarget && lockTarget) {
        lockGap.copy(lockSpot)
        lockSpot.set(lockTarget.x, lockTarget.y + 0.35, lockTarget.z)
        if (snap || !watching) lockDrift.set(0, 0, 0)
        else {
          // The gaze has weight too: a boss that blinks away does not jerk the picture.
          lockGap.sub(lockSpot)
          const fade = Math.exp(-LOCK_GAZE_SPRING * step)
          const pull = lockDrift.addScaledVector(lockGap, LOCK_GAZE_SPRING)
          lockSpot.addScaledVector(lockGap, fade).addScaledVector(pull, step * fade)
          // Velocity after the step, from the same closed form as the turn above.
          lockDrift.multiplyScalar(1 - LOCK_GAZE_SPRING * step).addScaledVector(lockGap, -LOCK_GAZE_SPRING).multiplyScalar(fade)
        }
      }
      watching = hasTarget
      if (lockWeight > 1e-3) {
        const bias = LOCK_LOOK_BIAS * lockWeight
        lookAt.lerp(lockSpot, bias)
      }

      // Never let the hero sink behind the lower edge.
      const reachNow = Math.hypot(lookAt.x - camera.position.x, lookAt.z - camera.position.z)
      const toFeet = Math.atan2(
        camera.position.y - (focus.y - PIVOT_HEIGHT),
        Math.hypot(camera.position.x - focus.x, camera.position.z - focus.z),
      )
      const lowest = toFeet - Math.atan(Math.tan((rig.fov * Math.PI) / 360) * FEET_LOW)
      if (aim < 0.5) lookAt.y = Math.min(lookAt.y, camera.position.y - Math.tan(clamp(lowest, -1.3, 1.3)) * reachNow)

      camera.lookAt(lookAt)
      camera.updateMatrixWorld()
      ready = true
    },
  }

  return rig
}

import * as THREE from 'three'
import { elevationAt, sandHeight } from '../terrain.ts'

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const SENSITIVITY = 0.0024
const MIN_PITCH = -0.38
const MAX_PITCH = 1.15

const FOLLOW_DISTANCE = 7.2
const AIM_DISTANCE = 3.4
const FOLLOW_FOV = 50
const AIM_FOV = 58
const SHOULDER_OFFSET = 0.78
const PIVOT_HEIGHT = 1.38
const MIN_BOOM = 0.7
const CAMERA_RADIUS = 0.3
const GROUND_CLEARANCE = 0.32

const FOLLOW_ALIGN_RATE = 2.6
const FOLLOW_MIN_SPEED = 0.15
// Only align while travel is essentially forward. A diagonal input sits at
// 45 degrees from the camera; aligning it would rotate the camera, which
// rotates the camera-relative move vector and makes the player circle forever.
const FOLLOW_FACING_LIMIT = Math.PI * 0.24
const MANUAL_LOOK_HOLD = 1.1

// Wheel pixels map linearly to orbit distance, bounded and smoothed.
const ZOOM_MIN = 3.6
const ZOOM_MAX = 12
const ZOOM_PER_PIXEL = 0.01
const ZOOM_SMOOTH_RATE = 12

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

interface BuildingCollider {
  x: number
  z: number
  hx: number
  hz: number
  base: number
  height: number
}

// Structures from sceneHarbor/landmarks that the camera boom must not cross.
const buildings: readonly BuildingCollider[] = [
  { x: -20, z: -3, hx: 1.65, hz: 1.45, base: 0, height: 3.2 },
  { x: -4, z: -22, hx: 1.75, hz: 1.55, base: 2.4, height: 5.4 },
  { x: 21, z: -2, hx: 1.65, hz: 1.45, base: 0, height: 4.4 },
  { x: -20, z: -2.23, hx: 1.9, hz: 1.5, base: 0, height: 2.4 },
  { x: -4, z: -21.73, hx: 1.9, hz: 1.5, base: 0, height: 2.4 },
  { x: 21, z: -1.23, hx: 1.9, hz: 1.5, base: 0, height: 2.4 },
]

export function groundHeight(x: number, z: number) {
  return Math.max(elevationAt(x, z), sandHeight(x, z))
}

function hitsBuilding(x: number, y: number, z: number, margin: number) {
  for (const b of buildings) {
    if (Math.abs(x - b.x) <= b.hx + margin && Math.abs(z - b.z) <= b.hz + margin &&
        y >= b.base - margin && y <= b.base + b.height + margin) return true
  }
  return false
}

function blocked(x: number, y: number, z: number) {
  if (y < groundHeight(x, z) + GROUND_CLEARANCE) return true
  return hitsBuilding(x, y, z, CAMERA_RADIUS)
}

// Distance along origin -> target before the boom enters terrain or a building.
function clearBoom(origin: THREE.Vector3, target: THREE.Vector3) {
  const dx = target.x - origin.x, dy = target.y - origin.y, dz = target.z - origin.z
  const length = Math.hypot(dx, dy, dz)
  if (length <= 1e-6) return 0
  const steps = Math.max(2, Math.ceil(length / 0.12))
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const d = length * t
    if (d < 0.18) continue
    if (blocked(origin.x + dx * t, origin.y + dy * t, origin.z + dz * t)) {
      return Math.max(MIN_BOOM, d - 0.16)
    }
  }
  return length
}

export type RigMode = 'orbit' | 'follow'

export function createRig() {
  const camera = new THREE.PerspectiveCamera(FOLLOW_FOV, 1, 0.12, 180)
  let pitch = 0.42
  let shoulderSide = 1
  let aimBlend = 0
  let boom = FOLLOW_DISTANCE
  let zoomDistance = FOLLOW_DISTANCE
  let zoomTarget = FOLLOW_DISTANCE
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
    get mode(): RigMode {
      return mode
    },
    toggleMode() {
      mode = mode === 'orbit' ? 'follow' : 'orbit'
    },
    turn(dx: number, dy: number) {
      rig.yaw = wrap(rig.yaw + dx * SENSITIVITY)
      pitch = clamp(pitch + dy * SENSITIVITY, MIN_PITCH, MAX_PITCH)
      if (dx !== 0 || dy !== 0) manualLook = MANUAL_LOOK_HOLD
    },
    swap() {
      shoulderSide = -shoulderSide
    },
    zoom(delta: number) {
      if (!Number.isFinite(delta)) return
      zoomTarget = clamp(zoomTarget + delta * ZOOM_PER_PIXEL, ZOOM_MIN, ZOOM_MAX)
    },
    update(dt: number, state: RigState) {
      const step = Math.max(0, dt)
      const snap = !ready || step === 0
      if (manualLook > 0) manualLook = Math.max(0, manualLook - step)
      // Follow mode gently swings the camera behind the direction of travel.
      // It only aligns when the player is travelling almost straight forward:
      // diagonal/strafe movement is 45 degrees off camera yaw, and aligning it
      // would rotate the camera-relative move vector into a feedback circle.
      // Backing toward the lens (beyond ~137 degrees) is ignored for the same
      // reason, and orbit mode never aligns at all.
      if (rig.mode === 'follow' && manualLook === 0 && state.speed > FOLLOW_MIN_SPEED && step > 0) {
        const diff = wrap(state.heading - rig.yaw)
        if (Math.abs(diff) < FOLLOW_FACING_LIMIT) {
          rig.yaw = wrap(rig.yaw + diff * (1 - Math.exp(-FOLLOW_ALIGN_RATE * step)))
        }
      }
      const desiredAim = state.aiming ? 1 : 0
      aimBlend = snap ? desiredAim : aimBlend + (desiredAim - aimBlend) * (1 - Math.exp(-10 * step))
      const aim = clamp(aimBlend, 0, 1)

      if (snap) zoomDistance = zoomTarget
      else zoomDistance += (zoomTarget - zoomDistance) * (1 - Math.exp(-ZOOM_SMOOTH_RATE * step))

      // Yaw zero faces -Z; positive yaw turns right toward +X, matching the
      // motor's camera-relative movement convention.
      const fx = Math.sin(rig.yaw), fz = -Math.cos(rig.yaw)
      const rx = Math.cos(rig.yaw), rz = Math.sin(rig.yaw)

      const targetFocusX = state.x
      const targetFocusY = state.y + PIVOT_HEIGHT
      const targetFocusZ = state.z
      if (snap) focus.set(targetFocusX, targetFocusY, targetFocusZ)
      else {
        const k = 1 - Math.exp(-14 * step)
        focus.x += (targetFocusX - focus.x) * k
        focus.y += (targetFocusY - focus.y) * k
        focus.z += (targetFocusZ - focus.z) * k
      }

      pivot.copy(focus)
      pivot.y += 0.18

      const baseDistance = FOLLOW_DISTANCE + (AIM_DISTANCE - FOLLOW_DISTANCE) * aim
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
      const desiredBoom = Math.hypot(desired.x - pivot.x, desired.y - pivot.y, desired.z - pivot.z) || 1
      const targetBoom = distance * (clear / desiredBoom)
      if (snap) boom = targetBoom
      else {
        const rate = targetBoom < boom ? 26 : 7
        boom += (targetBoom - boom) * (1 - Math.exp(-rate * step))
      }
      boom = clamp(boom, 0, distance)

      const dirX = desired.x - pivot.x, dirY = desired.y - pivot.y, dirZ = desired.z - pivot.z
      const dl = Math.hypot(dirX, dirY, dirZ) || 1
      camera.position.set(
        pivot.x + (dirX / dl) * boom,
        pivot.y + (dirY / dl) * boom,
        pivot.z + (dirZ / dl) * boom,
      )
      const minY = groundHeight(camera.position.x, camera.position.z) + GROUND_CLEARANCE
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
      camera.lookAt(lookAt)
      camera.updateMatrixWorld()
      ready = true
    },
  }
  return rig
}

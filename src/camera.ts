import * as THREE from 'three'
import type { Point } from './sceneNavigation'

export const modes = ['follow', 'shoulder', 'fixed', 'orbit'] as const
export type Mode = typeof modes[number]
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

const CAMERA_SPECS: Record<Mode, { fov: number; near: number; far: number }> = {
  fixed: { fov: 39, near: 1.0, far: 160 },
  follow: { fov: 50, near: 0.5, far: 130 },
  orbit: { fov: 48, near: 0.5, far: 140 },
  shoulder: { fov: 58, near: 0.25, far: 110 },
}

// Yaw zero faces down the pier (-Z); positive turns toward screen right.
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.5, 130)
  mode: Mode = 'follow'
  shoulderSide = 1
  yaw = 0
  pitch = .54
  private focus = new THREE.Vector3()
  private projected = new THREE.Vector3()
  private fixedReady = false

  get steering() { return this.mode === 'follow' || this.mode === 'shoulder' }

  select(mode: Mode, heading: number) {
    this.mode = mode
    this.fixedReady = false
    if (this.steering) this.yaw = heading
    this.pitch = mode === 'shoulder' ? .31 : mode === 'follow' ? .54 : .52
    const spec = CAMERA_SPECS[mode]
    this.camera.fov = spec.fov
    this.camera.near = spec.near
    this.camera.far = spec.far
    this.camera.updateProjectionMatrix()
  }

  turn(dx: number, dy: number) {
    if (this.mode === 'fixed') return
    this.yaw = wrap(this.yaw + dx)
    const minPitch = this.mode === 'orbit' ? 0.35 : 0.14 // 20° for orbit
    const maxPitch = this.mode === 'orbit' ? 1.25 : 1.29 // 72° for orbit
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, minPitch, maxPitch)
  }

  drive(right: number, forward: number, dt: number): Point {
    if (this.steering) {
      this.turn(right * 2.35 * dt, 0)
      right = 0
    }
    const scale = dt * 4.6 / Math.max(1, Math.hypot(right, forward))
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    return [(s * forward + c * right) * scale, (s * right - c * forward) * scale]
  }

  update([x, z]: Point, dt: number, reduced: boolean, y = 0) {
    const { camera, focus, projected } = this
    if (this.mode === 'fixed') {
      if (!this.fixedReady) {
        camera.position.set(0, 41, 39)
        focus.set(0, .8, -1.5)
        this.fixedReady = true
        camera.lookAt(focus)
        camera.updateMatrixWorld()
      }
      projected.set(x, y + .8, z).project(camera)
      if (Math.abs(projected.x) > .59 || Math.abs(projected.y) > .54) {
        focus.lerp(projected.set(x, y + .8, z), reduced || !dt ? 1 : 1 - Math.exp(-6 * dt))
        camera.lookAt(focus)
      }
      this.yaw = Math.atan2(focus.x, 39 - focus.z)
    } else {
      const shoulder = this.mode === 'shoulder'
      const distance = shoulder ? 3.9 : this.mode === 'orbit' ? 9.5 : 8.8
      const side = shoulder ? this.shoulderSide * .85 * Math.min(camera.aspect, 1) : 0
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
      const back = distance * Math.cos(this.pitch)
      camera.position.set(x - s * back + c * side, y + .85 + distance * Math.sin(this.pitch), z + c * back + s * side)
      // Aim slightly ahead so the player stays below center without losing their feet.
      camera.rotation.set(-this.pitch + (shoulder ? .112 : .175), -this.yaw + side * .05, 0, 'YXZ')
    }
    camera.updateMatrixWorld()
  }
}

import * as THREE from 'three'

const SPRINT_FOV_BOOST = 4.5
const SPRINT_FOV_RATE = 4.5
const FOV_KICK_DECAY = 8.5
const MAX_FOV_KICK = 18
const MIN_FOV = 25
const MAX_FOV = 115

const TRAUMA_DECAY = 1.6
const MAX_SHAKE_OFFSET = 0.28
const MAX_SHAKE_ROLL = 0.038

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export type ShakeAxisBias = 'radial' | 'vertical' | 'lateral'

/** Creates camera post-effects for directional trauma shake, roll, vertical dip, sprint FOV, and FOV punch. */
export function createCameraFx() {
  let trauma = 0
  let shakeBias: ShakeAxisBias = 'radial'
  let verticalDip = 0
  let fovKick = 0
  let sprintFov = 0
  let elapsed = 0

  function addShake(amount: number, axisBias: ShakeAxisBias = 'radial'): void {
    if (!Number.isFinite(amount) || amount <= 0) return
    trauma = clamp(trauma + amount, 0, 1)
    shakeBias = axisBias
  }

  function addVerticalDip(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return
    verticalDip = clamp(verticalDip + amount, 0, 0.55)
  }

  function addFovKick(deltaFov: number): void {
    if (!Number.isFinite(deltaFov)) return
    fovKick = clamp(fovKick + deltaFov, -MAX_FOV_KICK, MAX_FOV_KICK)
  }

  function reset(): void {
    trauma = 0
    shakeBias = 'radial'
    verticalDip = 0
    fovKick = 0
    sprintFov = 0
    elapsed = 0
  }

  function update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    baseFov: number,
    sprinting: boolean,
    reducedMotion: boolean,
  ): void {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0
    const safeBaseFov = Number.isFinite(baseFov) ? baseFov : camera.fov
    elapsed += step

    const targetSprintFov = sprinting ? SPRINT_FOV_BOOST : 0
    if (step > 0) {
      sprintFov += (targetSprintFov - sprintFov) * (1 - Math.exp(-SPRINT_FOV_RATE * step))
      fovKick *= Math.exp(-FOV_KICK_DECAY * step)
      if (Math.abs(fovKick) < 1e-4) fovKick = 0
      verticalDip *= Math.exp(-10.5 * step)
      if (verticalDip < 1e-4) verticalDip = 0
      trauma = Math.max(0, trauma - TRAUMA_DECAY * step)
    }

    const activeFov = clamp(safeBaseFov + sprintFov + fovKick, MIN_FOV, MAX_FOV)
    if (Math.abs(camera.fov - activeFov) > 1e-4) {
      camera.fov = activeFov
      camera.updateProjectionMatrix()
    }

    if (!reducedMotion && (trauma > 1e-4 || verticalDip > 1e-4)) {
      const shake = trauma * trauma
      const amp = MAX_SHAKE_OFFSET / 1.5
      const xScale = shakeBias === 'lateral' ? 1.5 : shakeBias === 'vertical' ? 0.35 : 1.0
      const yScale = shakeBias === 'vertical' ? 1.65 : shakeBias === 'lateral' ? 0.45 : 1.0
      const ox = (Math.sin(elapsed * 47.3) + 0.5 * Math.cos(elapsed * 79.1)) * amp * shake * xScale
      const oy = (Math.cos(elapsed * 53.7) + 0.5 * Math.sin(elapsed * 89.3)) * amp * shake * yScale - verticalDip
      const roll = Math.sin(elapsed * 41.9 + 0.7) * MAX_SHAKE_ROLL * shake

      camera.translateX(ox)
      camera.translateY(oy)
      camera.rotateZ(roll)
      camera.updateMatrixWorld()
    }
  }

  return {
    addShake,
    addVerticalDip,
    addFovKick,
    update,
    reset,
  }
}

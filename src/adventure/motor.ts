import { blockedByTrunk } from '../island.ts'
import { heightAt, start, walkable } from '../sceneNavigation.ts'

export type Controls = {
  right: number
  forward: number
  sprint: boolean
  jump: boolean
  dodge: boolean
  aim: boolean
}

const WALK_SPEED = 4.4
const SPRINT_SPEED = 7.8
const AIM_SPEED = 2.3
const DODGE_SPEED = 9
const DODGE_DURATION = 0.3
const DODGE_COOLDOWN = 0.9
const DODGE_BUFFER = 0.12
const JUMP_SPEED = 5.8
const GRAVITY = 18
const JUMP_BUFFER = 0.12
const COYOTE_TIME = 0.1
const GROUND_ACCEL = 38
const AIM_ACCEL = 30
const AIR_ACCEL = 18
const BRAKE_ACCEL = 110
const TURN_RATE = 14
const REVERSE_TURN_RATE = 30
const ALIGN_START = 0.75
const ALIGN_FULL = 0.95
const MAX_STEP = 0.48
const AIR_STEP = 0.14
const COLLIDE_STEP = 0.045
const MAX_FRAME = 1 / 120
const TWO_PI = Math.PI * 2

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function finite(value: number, fallback = 0) {
  return Number.isFinite(value) ? value : fallback
}

function wrapAngle(value: number) {
  value %= TWO_PI
  if (value > Math.PI) value -= TWO_PI
  if (value < -Math.PI) value += TWO_PI
  return value
}

function approach(value: number, target: number, maxDelta: number) {
  const delta = target - value
  if (Math.abs(delta) <= maxDelta) return target
  return value + Math.sign(delta) * maxDelta
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function createMotor() {
  const state = {
    x: start[0],
    y: heightAt(start[0], start[1]),
    z: start[1],
    heading: 0,
    speed: 0,
    grounded: true,
    dodging: false,
    aiming: false,
  }

  let vx = 0
  let vz = 0
  let vy = 0
  let grounded = true
  let jumpBuffer = 0
  let dodgeBuffer = 0
  let coyoteTimer = COYOTE_TIME
  let dodgeTimer = 0
  let dodgeCooldown = 0
  let dodgeDirX = 0
  let dodgeDirZ = 1
  let prevJump = false
  let prevDodge = false
  let aimCanceled = false
  let reversing = false
  let safeX = start[0]
  let safeZ = start[1]

  function passable(nx: number, nz: number, groundedNow: boolean) {
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) return false
    if (blockedByTrunk(nx, nz)) return false
    if (!walkable([nx, nz])) return false
    const ground = heightAt(nx, nz)
    if (groundedNow) return ground - state.y <= MAX_STEP
    return ground <= state.y + AIR_STEP
  }

  function moveHorizontal(dx: number, dz: number) {
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) {
      vx = 0
      vz = 0
      return
    }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / COLLIDE_STEP))
    const sx = dx / n
    const sz = dz / n
    for (let i = 0; i < n; i++) {
      if (passable(state.x + sx, state.z + sz, grounded)) {
        state.x += sx
        state.z += sz
        continue
      }
      if (passable(state.x + sx, state.z, grounded)) {
        state.x += sx
      } else {
        vx = 0
      }
      if (passable(state.x, state.z + sz, grounded)) {
        state.z += sz
      } else {
        vz = 0
      }
    }
  }

  // Check the ballistic path and its landing surface before allowing a jump.
  function hasLanding(initialVx: number, initialVz: number) {
    let x = state.x
    let z = state.z
    let y = state.y
    let vertical = JUMP_SPEED
    const dt = 0.012
    for (let i = 0; i < 160; i++) {
      x += initialVx * dt
      z += initialVz * dt
      if (!walkable([x, z])) return false
      vertical -= GRAVITY * dt
      y += vertical * dt
      const ground = heightAt(x, z)
      if (y <= ground) return walkable([x, z])
    }
    return false
  }

  function restoreSafe() {
    state.x = safeX
    state.z = safeZ
    state.y = heightAt(safeX, safeZ)
    vx = 0
    vz = 0
    vy = 0
    grounded = true
    jumpBuffer = 0
    dodgeBuffer = 0
    coyoteTimer = COYOTE_TIME
    dodgeTimer = 0
    state.dodging = false
    state.aiming = false
    state.speed = 0
    reversing = false
  }

  function step(dt: number, input: Controls, yaw: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    yaw = finite(yaw)

    if (
      !Number.isFinite(state.x) || !Number.isFinite(state.z) ||
      !Number.isFinite(state.y) || !Number.isFinite(state.heading) ||
      !walkable([state.x, state.z])
    ) restoreSafe()

    const rawRight = clamp(finite(input.right), -1, 1)
    const rawForward = clamp(finite(input.forward), -1, 1)
    const magnitude = Math.hypot(rawRight, rawForward)
    const inputRight = magnitude > 1 ? rawRight / magnitude : rawRight
    const inputForward = magnitude > 1 ? rawForward / magnitude : rawForward
    const hasInput = magnitude > 0.001
    const inputAim = !!input.aim
    const inputSprint = !!input.sprint

    const jumpPressed = !!input.jump && !prevJump
    const dodgePressed = !!input.dodge && !prevDodge
    prevJump = !!input.jump
    prevDodge = !!input.dodge
    if (jumpPressed) jumpBuffer = JUMP_BUFFER
    if (dodgePressed) dodgeBuffer = DODGE_BUFFER
    if (!inputAim) aimCanceled = false

    const sinYaw = Math.sin(yaw)
    const cosYaw = Math.cos(yaw)
    // Camera yaw zero faces -Z, positive yaw turns right toward +X.
    const moveX = inputForward * sinYaw + inputRight * cosYaw
    const moveZ = -inputForward * cosYaw + inputRight * sinYaw

    const maxSpeed = Math.max(DODGE_SPEED, SPRINT_SPEED, Math.hypot(vx, vz))
    const substeps = Math.min(2000, Math.max(
      1,
      Math.ceil(dt / MAX_FRAME),
      Math.ceil(maxSpeed * dt / COLLIDE_STEP),
    ))
    const sdt = dt / substeps

    for (let i = 0; i < substeps; i++) {
      const aimingNow = inputAim && !aimCanceled && dodgeTimer <= 0
      const canJump = jumpBuffer > 0 && (grounded || coyoteTimer > 0) &&
        dodgeTimer <= 0 && hasLanding(vx, vz)
      if (canJump) {
        grounded = false
        vy = JUMP_SPEED
        jumpBuffer = 0
        coyoteTimer = 0
      }

      if (dodgeBuffer > 0 && dodgeCooldown <= 0 && dodgeTimer <= 0 && grounded) {
        let dx = moveX
        let dz = moveZ
        if (!hasInput) {
          // Back away from the facing direction when there is no movement input.
          dx = -Math.sin(state.heading)
          dz = Math.cos(state.heading)
        }
        const length = Math.hypot(dx, dz) || 1
        dodgeDirX = dx / length
        dodgeDirZ = dz / length
        dodgeTimer = DODGE_DURATION
        dodgeCooldown = DODGE_COOLDOWN
        dodgeBuffer = 0
        if (inputAim) aimCanceled = true
        state.aiming = false
      }

      const aiming = inputAim && !aimCanceled && dodgeTimer <= 0
      state.aiming = aiming
      const dodging = dodgeTimer > 0
      state.dodging = dodging

      let targetHeading = state.heading
      if (aiming) {
        targetHeading = yaw
      } else if (dodging) {
        targetHeading = Math.atan2(dodgeDirX, -dodgeDirZ)
      } else if (hasInput) {
        targetHeading = Math.atan2(moveX, -moveZ)
      }

      const moveLength = Math.hypot(moveX, moveZ)
      const moveDirX = moveLength > 0 ? moveX / moveLength : 0
      const moveDirZ = moveLength > 0 ? moveZ / moveLength : 0
      const facingX = Math.sin(state.heading)
      const facingZ = -Math.cos(state.heading)
      const alignment = facingX * moveDirX + facingZ * moveDirZ
      const currentSpeed = Math.hypot(vx, vz)

      if (reversing) {
        if (!hasInput || aiming || dodging || alignment > 0.8) reversing = false
      } else if (
        hasInput && !aiming && !dodging && currentSpeed > 0.5 &&
        (vx * moveDirX + vz * moveDirZ) < -0.5 * currentSpeed
      ) {
        reversing = true
      }

      const turn = wrapAngle(targetHeading - state.heading)
      const maxTurn = (reversing ? REVERSE_TURN_RATE : TURN_RATE) * sdt
      state.heading = wrapAngle(state.heading + clamp(turn, -maxTurn, maxTurn))

      if (dodging) {
        const progress = clamp(1 - dodgeTimer / DODGE_DURATION, 0, 1)
        const burst = 0.62 + 0.38 * Math.sin(Math.PI * progress)
        const speed = DODGE_SPEED * burst
        vx = dodgeDirX * speed
        vz = dodgeDirZ * speed
      } else {
        const speed = aiming ? AIM_SPEED : inputSprint ? SPRINT_SPEED : WALK_SPEED
        let targetVx = 0
        let targetVz = 0
        if (hasInput) {
          if (aiming) {
            // Aiming keeps camera-relative strafing while facing the camera yaw.
            targetVx = moveX * speed
            targetVz = moveZ * speed
          } else {
            // Move along the current facing once it has turned close enough to the input direction.
            const gate = smoothstep(ALIGN_START, ALIGN_FULL, alignment)
            const facingNowX = Math.sin(state.heading)
            const facingNowZ = -Math.cos(state.heading)
            const targetSpeed = speed * moveLength * gate
            targetVx = facingNowX * targetSpeed
            targetVz = facingNowZ * targetSpeed
          }
        }
        const accel = grounded
          ? (aiming ? AIM_ACCEL : reversing ? BRAKE_ACCEL : GROUND_ACCEL)
          : AIR_ACCEL
        vx = approach(vx, targetVx, accel * sdt)
        vz = approach(vz, targetVz, accel * sdt)
      }

      moveHorizontal(vx * sdt, vz * sdt)

      const ground = heightAt(state.x, state.z)
      if (grounded) {
        if (state.y - ground > 0.35) {
          grounded = false
          vy = 0
        } else {
          state.y = ground
          vy = 0
        }
      } else {
        vy -= GRAVITY * sdt
        state.y += vy * sdt
        if (state.y <= ground) {
          state.y = ground
          vy = 0
          grounded = true
        }
      }

      if (grounded) {
        coyoteTimer = COYOTE_TIME
      } else {
        coyoteTimer = Math.max(0, coyoteTimer - sdt)
      }
      jumpBuffer = Math.max(0, jumpBuffer - sdt)
      dodgeBuffer = Math.max(0, dodgeBuffer - sdt)
      dodgeCooldown = Math.max(0, dodgeCooldown - sdt)
      if (dodgeTimer > 0) {
        dodgeTimer = Math.max(0, dodgeTimer - sdt)
        if (dodgeTimer === 0) {
          const speed = Math.hypot(vx, vz)
          if (speed > WALK_SPEED) {
            vx = vx / speed * WALK_SPEED
            vz = vz / speed * WALK_SPEED
          }
        }
      }
    }

    if (grounded && walkable([state.x, state.z])) {
      safeX = state.x
      safeZ = state.z
    }
    if (!Number.isFinite(vx) || !Number.isFinite(vz) || !Number.isFinite(vy)) {
      vx = 0
      vz = 0
      vy = 0
    }
    state.grounded = grounded
    state.dodging = dodgeTimer > 0
    state.aiming = inputAim && !aimCanceled && dodgeTimer <= 0
    state.speed = Math.hypot(vx, vz)
  }

  return { state, step }
}

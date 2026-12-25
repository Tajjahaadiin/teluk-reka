import { arenaHeight, arenaWalkable, clampToArena } from './arena.ts'

export type Controls = {
  right: number
  forward: number
  sprint: boolean
  jump: boolean
  dodge: boolean
  aim: boolean
}

export interface ArenaMotorState {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  grounded: boolean
  dodging: boolean
  aiming: boolean
}

export interface ArenaLockTarget {
  x: number
  z: number
}

const WALK_SPEED = 4.8
const SPRINT_SPEED = 7.8
const AIM_SPEED = 2.6
const DODGE_SPEED = 10.2
const DODGE_DURATION = 0.32
const DODGE_COOLDOWN = 0.85
const DODGE_BUFFER = 0.12
const JUMP_SPEED = 6.2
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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback
}

function wrapAngle(value: number): number {
  value %= TWO_PI
  if (value > Math.PI) value -= TWO_PI
  if (value < -Math.PI) value += TWO_PI
  return value
}

function approach(value: number, target: number, maxDelta: number): number {
  const delta = target - value
  if (Math.abs(delta) <= maxDelta) return target
  return value + Math.sign(delta) * maxDelta
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Creates the arena-bounded character movement motor. */
export function createArenaMotor(startX = 0, startZ = 12) {
  const [initX, initZ] = clampToArena(startX, startZ)

  const state: ArenaMotorState = {
    x: initX,
    y: arenaHeight(initX, initZ),
    z: initZ,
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
  let dodgeKeepHeading = false
  let prevJump = false
  let prevDodge = false
  let aimCanceled = false
  let reversing = false
  let safeX = initX
  let safeZ = initZ

  function passable(nx: number, nz: number, groundedNow: boolean): boolean {
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) return false
    if (!arenaWalkable(nx, nz)) return false
    const ground = arenaHeight(nx, nz)
    if (groundedNow) return ground - state.y <= MAX_STEP
    return ground <= state.y + AIR_STEP
  }

  function moveHorizontal(dx: number, dz: number): void {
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

  function hasLanding(initialVx: number, initialVz: number): boolean {
    let x = state.x
    let z = state.z
    let y = state.y
    let vertical = JUMP_SPEED
    const dt = 0.012
    for (let i = 0; i < 160; i++) {
      x += initialVx * dt
      z += initialVz * dt
      if (!arenaWalkable(x, z)) return false
      vertical -= GRAVITY * dt
      y += vertical * dt
      const ground = arenaHeight(x, z)
      if (y <= ground) return arenaWalkable(x, z)
    }
    return false
  }

  function restoreSafe(): void {
    const [cx, cz] = clampToArena(safeX, safeZ)
    state.x = cx
    state.z = cz
    state.y = arenaHeight(cx, cz)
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

  function reset(x = startX, z = startZ): void {
    const [cx, cz] = clampToArena(x, z)
    safeX = cx
    safeZ = cz
    state.x = cx
    state.z = cz
    state.y = arenaHeight(cx, cz)
    state.heading = 0
    state.speed = 0
    state.grounded = true
    state.dodging = false
    state.aiming = false
    vx = 0
    vz = 0
    vy = 0
    grounded = true
    jumpBuffer = 0
    dodgeBuffer = 0
    coyoteTimer = COYOTE_TIME
    dodgeTimer = 0
    dodgeCooldown = 0
    dodgeDirX = 0
    dodgeDirZ = 1
    prevJump = false
    prevDodge = false
    aimCanceled = false
    reversing = false
  }

  function step(
    dt: number,
    input: Controls,
    yaw: number,
    lockTarget: ArenaLockTarget | null = null,
    speedMult = 1,
  ): void {
    if (!Number.isFinite(dt) || dt <= 0) return
    yaw = finite(yaw)

    if (
      !Number.isFinite(state.x) ||
      !Number.isFinite(state.z) ||
      !Number.isFinite(state.y) ||
      !Number.isFinite(state.heading) ||
      !arenaWalkable(state.x, state.z)
    ) {
      restoreSafe()
    }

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
    // Camera yaw 0 faces -Z: forward = (sin(yaw), -cos(yaw)), right = (cos(yaw), sin(yaw)).
    const moveX = inputForward * sinYaw + inputRight * cosYaw
    const moveZ = -inputForward * cosYaw + inputRight * sinYaw

    const validLock =
      lockTarget != null &&
      Number.isFinite(lockTarget.x) &&
      Number.isFinite(lockTarget.z)

    const maxSpeed = Math.max(DODGE_SPEED, SPRINT_SPEED, Math.hypot(vx, vz))
    const substeps = Math.min(
      2000,
      Math.max(1, Math.ceil(dt / MAX_FRAME), Math.ceil((maxSpeed * dt) / COLLIDE_STEP)),
    )
    const sdt = dt / substeps

    for (let i = 0; i < substeps; i++) {
      const canJump =
        jumpBuffer > 0 &&
        (grounded || coyoteTimer > 0) &&
        dodgeTimer <= 0 &&
        hasLanding(vx, vz)
      if (canJump) {
        grounded = false
        vy = JUMP_SPEED
        jumpBuffer = 0
        coyoteTimer = 0
      }

      if (dodgeBuffer > 0 && dodgeCooldown <= 0 && dodgeTimer <= 0 && grounded) {
        let dx = moveX
        let dz = moveZ
        const isSideways = Math.abs(inputRight) > 0.25 && Math.abs(inputForward) < 0.25
        const isBackward = inputForward < -0.25 || !hasInput
        dodgeKeepHeading = isSideways || isBackward
        if (!hasInput) {
          dx = -Math.sin(state.heading)
          dz = Math.cos(state.heading)
        }
        const length = Math.hypot(dx, dz) || 1
        dodgeDirX = dx / length
        dodgeDirZ = dz / length
        // Align character to camera yaw on sideways/back dodge so leftRoll/rightRoll/backflip match screen axes
        if (dodgeKeepHeading) {
          state.heading = yaw
        }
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

      let lockHeading: number | null = null
      if (validLock && lockTarget) {
        const lx = lockTarget.x - state.x
        const lz = lockTarget.z - state.z
        if (Math.hypot(lx, lz) > 1e-4) {
          lockHeading = Math.atan2(lx, -lz)
        }
      }

      // Face lockTarget when aiming or locked-on (unless sprinting away freely).
      const lockFacing = lockHeading !== null && (aiming || !inputSprint || !hasInput)
      const strafeMode = aiming || lockFacing

      let targetHeading = state.heading
      if (dodging) {
        targetHeading = dodgeKeepHeading ? state.heading : Math.atan2(dodgeDirX, -dodgeDirZ)
      } else if (lockFacing && lockHeading !== null) {
        targetHeading = lockHeading
      } else if (aiming) {
        targetHeading = yaw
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
        if (!hasInput || strafeMode || dodging || alignment > 0.8) reversing = false
      } else if (
        hasInput &&
        !strafeMode &&
        !dodging &&
        currentSpeed > 0.5 &&
        vx * moveDirX + vz * moveDirZ < -0.5 * currentSpeed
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
        const mult = Number.isFinite(speedMult) && speedMult > 0 ? speedMult : 1
        const speed = (aiming ? AIM_SPEED : inputSprint ? SPRINT_SPEED : WALK_SPEED) * mult
        let targetVx = 0
        let targetVz = 0
        if (hasInput) {
          if (strafeMode) {
            targetVx = moveX * speed
            targetVz = moveZ * speed
          } else {
            const gate = smoothstep(ALIGN_START, ALIGN_FULL, alignment)
            const facingNowX = Math.sin(state.heading)
            const facingNowZ = -Math.cos(state.heading)
            const targetSpeed = speed * moveLength * gate
            targetVx = facingNowX * targetSpeed
            targetVz = facingNowZ * targetSpeed
          }
        }
        const accel = grounded
          ? aiming
            ? AIM_ACCEL
            : reversing
              ? BRAKE_ACCEL
              : GROUND_ACCEL
          : AIR_ACCEL
        vx = approach(vx, targetVx, accel * sdt)
        vz = approach(vz, targetVz, accel * sdt)
      }

      moveHorizontal(vx * sdt, vz * sdt)

      const ground = arenaHeight(state.x, state.z)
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
            vx = (vx / speed) * WALK_SPEED
            vz = (vz / speed) * WALK_SPEED
          }
        }
      }
    }

    if (grounded && arenaWalkable(state.x, state.z)) {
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

  return { state, step, reset }
}

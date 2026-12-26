import { arenaHeight, arenaShoreDistance, arenaWalkable, clampToArena, SHORE_MARGIN } from './arena.ts'

export type DodgeStyle = 'roll' | 'backstep' | 'backflip'

export type Controls = {
  right: number
  forward: number
  sprint: boolean
  jump: boolean
  dodge: boolean
  aim: boolean
  /** 0..1 share of the stick that still moves the hero while an action plays. */
  moveScale?: number
  /** Heading to turn to instead of the movement direction (attacks, guarding). */
  face?: number | null
  /** Seconds the turn towards `face` takes to settle. */
  faceTime?: number
  dodgeStyle?: DodgeStyle
  /** Dive: fall faster during a jump attack. */
  plunge?: boolean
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
  /** World velocity in m/s, impulses included. */
  vx: number
  vy: number
  vz: number
  /** The running part of that velocity, without lunges and knockback. */
  runX: number
  runZ: number
  /** Turn speed in rad/s; positive turns right. */
  turnRate: number
  /** Body lean in radians: into a curve, and forwards or back while changing speed. */
  leanSide: number
  leanForward: number
  dodgeStyle: DodgeStyle
  /** 0..1 through the current dodge, 0 when not dodging. */
  dodgeProgress: number
  /** Downward speed of a landing in this step, otherwise 0. */
  landed: number
}

export interface ArenaLockTarget {
  x: number
  z: number
}

/** Round body the hero slides around instead of walking through. */
export interface ArenaObstacle {
  x: number
  z: number
  radius: number
}

export const WALK_SPEED = 4.8
export const SPRINT_SPEED = 7.8
const AIM_SPEED = 2.6

// A roll covers about 4.4 m, a backstep 2.3 m, a backflip 3.7 m.
const DODGES: Record<DodgeStyle, { duration: number; speed: number; endSpeed: number }> = {
  roll: { duration: 0.62, speed: 8.9, endSpeed: WALK_SPEED },
  backstep: { duration: 0.42, speed: 7.4, endSpeed: 1.4 },
  backflip: { duration: 0.62, speed: 7.8, endSpeed: 1.2 },
}
const DODGE_GAP = 0.08
const DODGE_BUFFER = 0.12

const JUMP_SPEED = 6.4
const GRAVITY_UP = 17
const GRAVITY_DOWN = 23
const GRAVITY_PLUNGE = 52
const JUMP_BUFFER = 0.12
const COYOTE_TIME = 0.1

// Exponential response rates (1/s): higher is crisper.
const START_RATE = 11
const STOP_RATE = 13
const REVERSE_RATE = 16
const AIR_RATE = 3.6

// Seconds a turn takes to settle.
const TURN_TIME = 0.075
const SPRINT_TURN_TIME = 0.115
const LOCK_TURN_TIME = 0.085
const ROLL_TURN_TIME = 0.04

const OBSTACLE_PUSH = 7.5
const MAX_STEP = 0.48
const AIR_STEP = 0.14
const COLLIDE_STEP = 0.045
const MAX_FRAME = 1 / 120
const TWO_PI = Math.PI * 2

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const finite = (value: number, fallback = 0) => (Number.isFinite(value) ? value : fallback)

function wrapAngle(value: number): number {
  value %= TWO_PI
  if (value > Math.PI) value -= TWO_PI
  if (value < -Math.PI) value += TWO_PI
  return value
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
    vx: 0,
    vy: 0,
    vz: 0,
    runX: 0,
    runZ: 0,
    turnRate: 0,
    leanSide: 0,
    leanForward: 0,
    dodgeStyle: 'roll',
    dodgeProgress: 0,
    landed: 0,
  }

  // Steering velocity (player input) is kept apart from scripted impulses, so a
  // lunge or a knockback fades out without disturbing the run underneath.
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
  let safeX = initX
  let safeZ = initZ

  let impulseX = 0
  let impulseZ = 0
  let impulseTime = 0
  let impulseDuration = 0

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
      if (!slideAlongShore(sx, sz)) break
    }
  }

  /** The shore is no circle, so follow its true edge instead of stopping dead against it. */
  function slideAlongShore(sx: number, sz: number): boolean {
    const { x, z } = state
    let nx = arenaShoreDistance(x + 0.05, z) - arenaShoreDistance(x - 0.05, z)
    let nz = arenaShoreDistance(x, z + 0.05) - arenaShoreDistance(x, z - 0.05)
    const length = Math.hypot(nx, nz)
    if (length < 1e-6) return false
    nx /= length
    nz /= length

    // The run itself must not keep pressing against the water either.
    const outward = Math.min(0, vx * nx + vz * nz)
    vx -= nx * outward
    vz -= nz * outward

    const into = Math.min(0, sx * nx + sz * nz)
    let tx = sx - nx * into
    let tz = sz - nz * into
    const missing = SHORE_MARGIN - arenaShoreDistance(x + tx, z + tz)
    if (missing > 0) {
      tx += nx * (missing + 1e-4)
      tz += nz * (missing + 1e-4)
    }
    if (!passable(x + tx, z + tz, grounded)) return false
    state.x += tx
    state.z += tz
    return true
  }

  function pushOut(obstacle: ArenaObstacle, dt: number): void {
    let ox = state.x - obstacle.x
    let oz = state.z - obstacle.z
    let distance = Math.hypot(ox, oz)
    if (distance >= obstacle.radius) return
    if (distance < 1e-4) {
      ox = -Math.sin(state.heading)
      oz = Math.cos(state.heading)
      distance = 1
    }
    const nx = ox / distance
    const nz = oz / distance
    // Cancel the part of the run that goes into the body, then ease out of it.
    const into = vx * nx + vz * nz
    if (into < 0) {
      vx -= nx * into
      vz -= nz * into
    }
    const out = Math.min(OBSTACLE_PUSH * dt, obstacle.radius - distance)
    moveHorizontal(nx * out, nz * out)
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
      vertical -= (vertical > 0 ? GRAVITY_UP : GRAVITY_DOWN) * dt
      y += vertical * dt
      if (y <= arenaHeight(x, z)) return true
    }
    return false
  }

  function settle(x: number, z: number): void {
    const [cx, cz] = clampToArena(x, z)
    state.x = safeX = cx
    state.z = safeZ = cz
    state.y = arenaHeight(cx, cz)
    vx = vz = vy = 0
    impulseTime = impulseDuration = 0
    grounded = true
    jumpBuffer = dodgeBuffer = dodgeTimer = 0
    coyoteTimer = COYOTE_TIME
    state.grounded = true
    state.dodging = false
    state.aiming = false
    state.speed = 0
    state.vx = state.vy = state.vz = 0
    state.runX = state.runZ = 0
    state.turnRate = 0
    state.leanSide = state.leanForward = 0
    state.dodgeProgress = 0
    state.landed = 0
  }

  function reset(x = startX, z = startZ): void {
    settle(x, z)
    state.heading = 0
    dodgeCooldown = 0
    dodgeDirX = 0
    dodgeDirZ = 1
    prevJump = false
    prevDodge = false
    aimCanceled = false
  }

  /**
   * Carries the hero `distance` metres along a direction, fast first and easing
   * out: attack lunges, recoil and knockback. Collision still applies.
   */
  function push(dirX: number, dirZ: number, distance: number, duration: number): void {
    const length = Math.hypot(dirX, dirZ)
    if (!(length > 1e-6) || !(duration > 0) || !Number.isFinite(distance)) return
    const peak = (2 * distance) / duration
    impulseX = (dirX / length) * peak
    impulseZ = (dirZ / length) * peak
    impulseTime = 0
    impulseDuration = duration
  }

  /** Ends the current dodge early (a hit that lands knocks you out of a roll). */
  function cancelDodge(): void {
    dodgeTimer = 0
    dodgeBuffer = 0
    state.dodging = false
    state.dodgeProgress = 0
  }

  /** Critically damped turn: no fixed-rate kinks, and it never overshoots. */
  function turnTowards(target: number, smoothTime: number, dt: number): void {
    const omega = 2 / Math.max(1e-4, smoothTime)
    const x = omega * dt
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
    const change = wrapAngle(state.heading - target)
    const temp = (state.turnRate + omega * change) * dt
    state.turnRate = (state.turnRate - omega * temp) * decay
    state.heading = wrapAngle(target + (change + temp) * decay)
  }

  function step(
    dt: number,
    input: Controls,
    yaw: number,
    lockTarget: ArenaLockTarget | null = null,
    speedMult = 1,
    obstacle: ArenaObstacle | null = null,
  ): void {
    state.landed = 0
    if (!Number.isFinite(dt) || dt <= 0) return
    yaw = finite(yaw)

    if (
      !Number.isFinite(state.x) ||
      !Number.isFinite(state.z) ||
      !Number.isFinite(state.y) ||
      !arenaWalkable(state.x, state.z)
    ) {
      settle(safeX, safeZ)
    }
    if (!Number.isFinite(state.heading) || !Number.isFinite(state.turnRate)) {
      state.heading = 0
      state.turnRate = 0
    }

    const rawRight = clamp(finite(input.right), -1, 1)
    const rawForward = clamp(finite(input.forward), -1, 1)
    const magnitude = Math.hypot(rawRight, rawForward)
    const inputRight = magnitude > 1 ? rawRight / magnitude : rawRight
    const inputForward = magnitude > 1 ? rawForward / magnitude : rawForward
    const hasInput = magnitude > 0.001
    const inputAim = !!input.aim
    const inputSprint = !!input.sprint
    const moveScale = clamp(finite(input.moveScale ?? 1, 1), 0, 1)
    const face = input.face != null && Number.isFinite(input.face) ? input.face : null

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

    const mult = Number.isFinite(speedMult) && speedMult > 0 ? speedMult : 1
    const substeps = Math.min(2000, Math.max(1, Math.ceil(dt / MAX_FRAME)))
    const sdt = dt / substeps
    const speedBefore = Math.hypot(vx, vz)

    for (let i = 0; i < substeps; i++) {
      if (
        jumpBuffer > 0 &&
        (grounded || coyoteTimer > 0) &&
        dodgeTimer <= 0 &&
        moveScale > 0.5 &&
        hasLanding(vx, vz)
      ) {
        grounded = false
        vy = JUMP_SPEED
        jumpBuffer = 0
        coyoteTimer = 0
      }

      if (dodgeBuffer > 0 && dodgeCooldown <= 0 && dodgeTimer <= 0 && grounded) {
        const style = input.dodgeStyle ?? (hasInput ? 'roll' : 'backstep')
        let dx = moveX
        let dz = moveZ
        if (!hasInput || style !== 'roll') {
          dx = -Math.sin(state.heading)
          dz = Math.cos(state.heading)
        }
        const length = Math.hypot(dx, dz) || 1
        dodgeDirX = dx / length
        dodgeDirZ = dz / length
        state.dodgeStyle = style
        dodgeTimer = DODGES[style].duration
        dodgeCooldown = DODGES[style].duration + DODGE_GAP
        dodgeBuffer = 0
        impulseTime = impulseDuration
        if (inputAim) aimCanceled = true
      }

      const dodging = dodgeTimer > 0
      const aiming = inputAim && !aimCanceled && !dodging
      state.aiming = aiming

      let lockHeading: number | null = null
      if (validLock && lockTarget) {
        const lx = lockTarget.x - state.x
        const lz = lockTarget.z - state.z
        if (Math.hypot(lx, lz) > 1e-4) lockHeading = Math.atan2(lx, -lz)
      }

      // Face the locked target while strafing; a sprint runs where the stick points.
      const lockFacing = lockHeading !== null && (aiming || !inputSprint || !hasInput)
      let targetHeading = state.heading
      let turnTime = TURN_TIME
      if (dodging) {
        if (state.dodgeStyle === 'roll') {
          targetHeading = Math.atan2(dodgeDirX, -dodgeDirZ)
          turnTime = ROLL_TURN_TIME
        } else if (lockHeading !== null) {
          targetHeading = lockHeading
        }
      } else if (face !== null) {
        targetHeading = face
        turnTime = Math.max(0.02, finite(input.faceTime ?? 0.06, 0.06))
      } else if (lockFacing && lockHeading !== null) {
        targetHeading = lockHeading
        turnTime = LOCK_TURN_TIME
      } else if (aiming) {
        targetHeading = yaw
      } else if (hasInput && moveScale > 0.05) {
        targetHeading = Math.atan2(moveX, -moveZ)
        turnTime = inputSprint ? SPRINT_TURN_TIME : TURN_TIME / Math.max(0.35, moveScale)
      }
      turnTowards(targetHeading, turnTime, sdt)

      if (dodging) {
        const { duration, speed, endSpeed } = DODGES[state.dodgeStyle]
        const progress = clamp(1 - dodgeTimer / duration, 0, 1)
        const start = 0.7 + 0.3 * smoothstep(0, 0.14, progress)
        const end = hasInput && state.dodgeStyle === 'roll' ? endSpeed : Math.min(endSpeed, 1.6)
        const current = speed * start + (end - speed * start) * smoothstep(0.46, 1, progress)
        vx = dodgeDirX * current
        vz = dodgeDirZ * current
        state.dodgeProgress = progress
      } else {
        const speed = (aiming ? AIM_SPEED : inputSprint ? SPRINT_SPEED : WALK_SPEED) * mult * moveScale
        const targetX = moveX * speed
        const targetZ = moveZ * speed
        const against = hasInput && vx * targetX + vz * targetZ < 0
        const rate = !grounded ? AIR_RATE : !hasInput ? STOP_RATE : against ? REVERSE_RATE : START_RATE
        const k = 1 - Math.exp(-rate * sdt)
        vx += (targetX - vx) * k
        vz += (targetZ - vz) * k
        if (!hasInput && grounded && Math.hypot(vx, vz) < 0.02) vx = vz = 0
        state.dodgeProgress = 0
      }

      let pushX = 0
      let pushZ = 0
      if (impulseTime < impulseDuration) {
        const fade = 1 - (impulseTime + sdt * 0.5) / impulseDuration
        pushX = impulseX * Math.max(0, fade)
        pushZ = impulseZ * Math.max(0, fade)
        impulseTime += sdt
        if (obstacle && !dodging) {
          // A lunge stops at the body it is aimed at.
          const ox = obstacle.x - state.x
          const oz = obstacle.z - state.z
          const distance = Math.hypot(ox, oz) || 1
          const towards = (pushX * ox + pushZ * oz) / distance
          if (towards > 0 && distance < obstacle.radius + 0.12) {
            pushX -= (ox / distance) * towards
            pushZ -= (oz / distance) * towards
          }
        }
      }

      moveHorizontal((vx + pushX) * sdt, (vz + pushZ) * sdt)
      if (obstacle && !dodging && grounded) pushOut(obstacle, sdt)
      state.vx = vx + pushX
      state.vz = vz + pushZ

      const ground = arenaHeight(state.x, state.z)
      if (grounded) {
        if (state.y - ground > 0.35) {
          grounded = false
          vy = 0
        } else {
          // Follow small bumps smoothly, never sinking below them.
          state.y = Math.max(ground, ground + (state.y - ground) * Math.exp(-30 * sdt))
          vy = 0
        }
      } else {
        vy -= (input.plunge ? GRAVITY_PLUNGE : vy > 0 ? GRAVITY_UP : GRAVITY_DOWN) * sdt
        state.y += vy * sdt
        if (state.y <= ground) {
          state.landed = Math.max(state.landed, -vy)
          state.y = ground
          vy = 0
          grounded = true
        }
      }
      state.vy = vy

      coyoteTimer = grounded ? COYOTE_TIME : Math.max(0, coyoteTimer - sdt)
      jumpBuffer = Math.max(0, jumpBuffer - sdt)
      dodgeBuffer = Math.max(0, dodgeBuffer - sdt)
      dodgeCooldown = Math.max(0, dodgeCooldown - sdt)
      dodgeTimer = Math.max(0, dodgeTimer - sdt)
    }

    if (grounded && arenaWalkable(state.x, state.z)) {
      safeX = state.x
      safeZ = state.z
    }
    if (!Number.isFinite(vx) || !Number.isFinite(vz) || !Number.isFinite(vy)) {
      vx = vz = vy = 0
    }
    state.grounded = grounded
    state.dodging = dodgeTimer > 0
    state.aiming = inputAim && !aimCanceled && !state.dodging
    state.speed = Math.hypot(vx, vz)
    state.runX = vx
    state.runZ = vz

    // The body leans into a curve and against a change of speed.
    const acceleration = (state.speed - speedBefore) / dt
    const k = 1 - Math.exp(-9 * dt)
    const side = state.dodging ? 0 : clamp(state.turnRate * state.speed * 0.0062, -0.24, 0.24)
    const forward = state.dodging || !grounded ? 0 : clamp(acceleration * 0.0055, -0.16, 0.16)
    state.leanSide += (side - state.leanSide) * k
    state.leanForward += (forward - state.leanForward) * k
  }

  return { state, step, reset, push, cancelDodge }
}

export type ArenaMotor = ReturnType<typeof createArenaMotor>

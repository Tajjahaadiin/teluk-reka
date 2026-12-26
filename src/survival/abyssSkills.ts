import { arenaHeight } from './arena.ts'
import type { AbyssSkillId, BossConfig, BossState, CombatEvent, Projectile } from './types.ts'

/**
 * What the five rulers of the deep do besides charging, slamming and shooting.
 * Every skill answers to something the hero can do: roll through it, jump over it,
 * walk to the safe side of it or parry it. Pure rules, like the engine that runs them.
 */

/** Half the opening of a cone, as the warning on the ground shows it. */
const CONE_COS = 0.454
/** How deep a boss swims under the sand, and from where it is out of reach. */
export const UNDER_SAND = -2.15
export const OUT_OF_REACH = -1.2
/** The front of a tide ring is this wide; whoever jumps higher clears it. */
export const TIDE_WIDTH = 0.6
export const TIDE_HEIGHT = 0.5
export const TIDE_SPEED = 10.5

export interface SkillStage {
  readonly boss: BossState
  readonly cfg: BossConfig
  readonly events: CombatEvent[]
  /** The hero. */
  readonly px: number
  readonly py: number
  readonly pz: number
  readonly dt: number
  /** Seconds since the attack itself began. */
  readonly time: number
  /** Puts the boss somewhere on the island, `lift` metres above or below its usual height. */
  move(x: number, z: number, lift?: number): void
  hurt(damage: number): void
  shoot(shot: Partial<Projectile> & Pick<Projectile, 'x' | 'y' | 'z' | 'damage' | 'life' | 'radius' | 'color'>): void
  random(): number
}

export interface AbyssSkill {
  /** Seconds of warning, and of the attack itself. */
  windup(boss: BossState): number
  length(boss: BossState): number
  warn(stage: SkillStage): void
  /** Every frame of the wind-up. */
  gather?(stage: SkillStage, progress: number): void
  act(stage: SkillStage): void
}

const ease = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/** True once, in the frame in which beat number `index` falls due. */
function beat({ boss, time }: SkillStage, index: number, at: number): boolean {
  if (boss.subStep !== index || time < at) return false
  boss.subStep += 1
  return true
}

/** Unit direction from the boss to the hero. */
function towards({ boss, px, pz }: SkillStage): [number, number] {
  const x = px - boss.x
  const z = pz - boss.z
  const length = Math.hypot(x, z)
  return length > 1e-6 ? [x / length, z / length] : [Math.sin(boss.yaw), Math.cos(boss.yaw)]
}

const distance = ({ boss, px, pz }: SkillStage) => Math.hypot(px - boss.x, pz - boss.z)
const footing = ({ px, py, pz }: SkillStage) => py - arenaHeight(px, pz)

/** Turns the boss and its blow towards the hero. */
function face(stage: SkillStage) {
  const [x, z] = towards(stage)
  stage.boss.attackDirX = x
  stage.boss.attackDirZ = z
  stage.boss.yaw = Math.atan2(x, z)
}

const heading = ({ boss }: SkillStage) => Math.atan2(boss.attackDirX, boss.attackDirZ)

function step(stage: SkillStage, speed: number) {
  const { boss, dt } = stage
  stage.move(boss.x + boss.attackDirX * speed * dt, boss.z + boss.attackDirZ * speed * dt)
}

function inCone(stage: SkillStage, radius: number): boolean {
  const { boss, cfg } = stage
  const far = distance(stage)
  if (far > radius) return false
  const [x, z] = towards(stage)
  return far <= cfg.radius || x * boss.attackDirX + z * boss.attackDirZ >= CONE_COS
}

type Warning = Extract<CombatEvent, { type: 'telegraph' }>

function warn(stage: SkillStage, shape: Warning['shape'], duration: number, changes: Partial<Warning> = {}) {
  const { boss, cfg, events } = stage
  events.push({ type: 'telegraph', shape, x: boss.x, z: boss.z, rotY: heading(stage), duration, color: cfg.uniqueSkill.color, ...changes })
}

function burst(stage: SkillStage, x: number, z: number, radius: number, color = stage.cfg.uniqueSkill.color) {
  stage.events.push({ type: 'impactBurst', mapLevel: stage.cfg.mapIndex + 1, x, y: arenaHeight(x, z), z, color, radius })
}

const shake = (stage: SkillStage, amount: number, axisBias: 'radial' | 'vertical' | 'lateral' = 'vertical') =>
  stage.events.push({ type: 'cameraFx', fx: { shake: amount, axisBias } })

// --- Hiorg, the hammerhead --------------------------------------------------

const HUNT = 1.62
const LOCK_AT = 0.56
const BREACH_AT = 1.08

/** Height of the shark while it hunts under the sand and breaks out of it. */
function breach(time: number, last: boolean): number {
  if (time < BREACH_AT) return UNDER_SAND
  const t = time - BREACH_AT
  if (t < 0.13) return UNDER_SAND + (2.0 - UNDER_SAND) * ease(t / 0.13)
  if (t < 0.24) return 2.0
  const fall = Math.min(1, (t - 0.24) / 0.3)
  return 2.0 + ((last ? 0 : UNDER_SAND) - 2.0) * fall * fall
}

/** Goes under, hunts by the sound of footsteps and breaks out below the hero. */
const sandAmbush: AbyssSkill = {
  windup: () => 0.78,
  length: boss => HUNT * (boss.phase === 2 ? 3 : 2) + 0.06,
  warn(stage) {
    shake(stage, 0.3)
  },
  gather(stage, progress) {
    const { boss } = stage
    stage.move(boss.x, boss.z, UNDER_SAND * ease((progress - 0.35) / 0.65))
  },
  act(stage) {
    const { boss, cfg, dt, px, pz, time } = stage
    const rounds = boss.phase === 2 ? 3 : 2
    const round = Math.min(rounds - 1, Math.floor(time / HUNT))
    const t = time - round * HUNT
    const radius = 3
    if (t < LOCK_AT) {
      const [x, z] = towards(stage)
      const speed = Math.min(cfg.speed * 2.2, distance(stage) * 5)
      boss.yaw = Math.atan2(x, z)
      boss.vx = x * speed
      boss.vz = z * speed
      stage.move(boss.x + boss.vx * dt, boss.z + boss.vz * dt, UNDER_SAND)
    }
    if (beat(stage, round * 2, round * HUNT + LOCK_AT)) {
      boss.targetX = px
      boss.targetZ = pz
      warn(stage, 'circle', BREACH_AT - LOCK_AT, { x: px, z: pz, radius })
    }
    if (t >= LOCK_AT) {
      const pull = Math.min(1, dt * 9)
      stage.move(boss.x + (boss.targetX - boss.x) * pull, boss.z + (boss.targetZ - boss.z) * pull, breach(t, round === rounds - 1))
    }
    if (beat(stage, round * 2 + 1, round * HUNT + BREACH_AT)) {
      burst(stage, boss.targetX, boss.targetZ, radius + 0.6)
      shake(stage, 0.55)
      if (Math.hypot(px - boss.targetX, pz - boss.targetZ) <= radius) stage.hurt(cfg.uniqueSkill.damage)
    }
  },
}

const BITES = [0.02, 0.5, 1.2] as const

/** Two quick bites and a third that waits for those who roll too soon. */
const jawSnap: AbyssSkill = {
  windup: boss => (boss.phase === 2 ? 0.46 : 0.58),
  length: () => 1.4,
  warn: stage => warn(stage, 'cone_sector', stage.boss.telegraphDuration, { radius: 4.2 }),
  act(stage) {
    const { boss, cfg, time } = stage
    for (let i = 0; i < BITES.length; i++) {
      if (i > 0 && beat(stage, i * 2 - 1, BITES[i] - 0.4)) {
        face(stage)
        warn(stage, 'cone_sector', 0.4, { radius: 4.2 })
      }
      if (beat(stage, i * 2, BITES[i])) {
        shake(stage, 0.26, 'lateral')
        burst(stage, boss.x + boss.attackDirX * 2.4, boss.z + boss.attackDirZ * 2.4, 2)
        if (inCone(stage, 4.2)) stage.hurt(Math.round(cfg.dashDamage * (i === 2 ? 1.15 : 0.8)))
      }
      // It throws itself forward right before the jaws close.
      if (i > 0 && time > BITES[i] - 0.16 && time < BITES[i] && distance(stage) > cfg.radius + 0.8) step(stage, 15)
    }
  },
}

// --- Uborg, the jellyfish ---------------------------------------------------

/** Lightning walks after the hero; standing still is the one wrong answer. */
const stormRain: AbyssSkill = {
  windup: () => 0.9,
  length: boss => (boss.phase === 2 ? 3.3 : 2.9),
  warn: stage => warn(stage, 'circle', 0.9, { radius: stage.cfg.radius + 1.6 }),
  act(stage) {
    const { boss, cfg, px, pz } = stage
    const every = boss.phase === 2 ? 0.27 : 0.34
    if (!beat(stage, boss.subStep, boss.subStep * every)) return
    if (boss.subStep * every > this.length(boss) - 0.4) return
    // Every third bolt falls beside the hero and cuts off the way.
    const aside = boss.subStep % 3 === 0 ? 2.6 + stage.random() * 1.6 : 0
    const angle = stage.random() * Math.PI * 2
    const x = px + Math.cos(angle) * aside
    const z = pz + Math.sin(angle) * aside
    const radius = 2.2
    const { color, damage } = cfg.uniqueSkill
    warn(stage, 'circle', 0.78, { x, z, radius })
    stage.shoot({ x, y: arenaHeight(x, z), z, damage, life: 2, detonateAt: 0.78, radius, color, behavior: 'sky_bolt' })
  },
}

const STING_FAR = 6.8
/** Where the ring on the ground begins. */
const STING_NEAR = STING_FAR * 0.54

/** The tentacles lash out all round: under the bell is the only quiet place, for a moment. */
const stingRing: AbyssSkill = {
  windup: boss => (boss.phase === 2 ? 0.76 : 0.92),
  length: boss => (boss.phase === 2 ? 1.05 : 0.5),
  warn: stage => warn(stage, 'donut_ring', stage.boss.telegraphDuration, { radius: STING_FAR }),
  act(stage) {
    const { boss, cfg, events } = stage
    const { color } = cfg.uniqueSkill
    if (beat(stage, 0, 0.03)) {
      events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: STING_FAR, color })
      shake(stage, 0.32, 'radial')
      const far = distance(stage)
      if (far >= STING_NEAR - 0.2 && far <= STING_FAR) stage.hurt(cfg.slamDamage)
      if (boss.phase === 2) warn(stage, 'circle', 0.62, { radius: STING_NEAR })
    }
    if (boss.phase === 2 && beat(stage, 1, 0.65)) {
      burst(stage, boss.x, boss.z, STING_NEAR)
      shake(stage, 0.4)
      if (distance(stage) <= STING_NEAR) stage.hurt(cfg.slamDamage)
    }
  },
}

// --- Lentorg, the anglerfish ------------------------------------------------

/** Little lanterns that follow the hero home. They can be cut down. */
const lureSwarm: AbyssSkill = {
  windup: () => 0.85,
  length: boss => (boss.phase === 2 ? 1.35 : 1.05),
  warn: stage => warn(stage, 'circle', 0.85, { radius: stage.cfg.radius + 1.4 }),
  act(stage) {
    const { boss, cfg } = stage
    const count = boss.phase === 2 ? 7 : 5
    if (boss.subStep >= count || !beat(stage, boss.subStep, boss.subStep * 0.16)) return
    const { color, damage } = cfg.uniqueSkill
    const angle = heading(stage) + (boss.subStep - (count + 1) / 2) * 0.55
    const x = Math.sin(angle)
    const z = Math.cos(angle)
    stage.shoot({
      x: boss.x + x * 1.6, y: boss.y + 1.5, z: boss.z + z * 1.6, vx: x * 7, vz: z * 7,
      damage, life: 5.6, radius: 0.42, color, shape: 'orb', trailColor: 0xffd890, behavior: 'homing',
    })
  },
}

/** Draws in water, sand and hero, then the gate falls shut. */
const mawDevour: AbyssSkill = {
  windup: boss => (boss.phase === 2 ? 1.05 : 1.25),
  length: () => 0.55,
  warn: stage => warn(stage, 'cone_sector', stage.boss.telegraphDuration, { radius: 5.4 }),
  act(stage) {
    const { boss, cfg, time } = stage
    if (time < 0.14 && distance(stage) > cfg.radius) step(stage, 12)
    if (!beat(stage, 0, 0.12)) return
    burst(stage, boss.x + boss.attackDirX * 2.6, boss.z + boss.attackDirZ * 2.6, 3)
    shake(stage, 0.62)
    if (inCone(stage, 4.6)) stage.hurt(Math.round(cfg.slamDamage * 1.2))
  },
}

// --- Kudorg, the seahorse knight ---------------------------------------------

const SWEEP = 5.2

/** Sweep, sweep, thrust; once angry, a leap with the point of the lance first. */
const lanceWaltz: AbyssSkill = {
  windup: boss => (boss.phase === 2 ? 0.56 : 0.68),
  length: boss => (boss.phase === 2 ? 3.05 : 2.05),
  warn: stage => warn(stage, 'cone_sector', stage.boss.telegraphDuration, { radius: SWEEP }),
  act(stage) {
    const { boss, cfg, events, px, pz, time } = stage
    const { color, damage } = cfg.uniqueSkill
    const sweep = (index: number, at: number) => {
      if (!beat(stage, index, at)) return
      events.push({ type: 'shockwave', x: boss.x + boss.attackDirX * 2.6, y: boss.y, z: boss.z + boss.attackDirZ * 2.6, radius: 2.6, color })
      shake(stage, 0.24, 'lateral')
      if (inCone(stage, SWEEP)) stage.hurt(Math.round(damage * 0.72))
    }
    sweep(0, 0.02)
    if (beat(stage, 1, 0.22)) {
      face(stage)
      warn(stage, 'cone_sector', 0.46, { radius: SWEEP })
    }
    if (time > 0.4 && time < 0.66 && distance(stage) > cfg.radius + 1.2) step(stage, 9)
    sweep(2, 0.68)
    if (beat(stage, 3, 0.95)) {
      face(stage)
      warn(stage, 'line_lane', 0.5, { length: 10, width: 2.6 })
      boss.attackExecuted = false
    }
    if (time > 1.45 && time < 1.72) {
      step(stage, 30)
      if (!boss.attackExecuted && distance(stage) <= cfg.radius + 1.3) {
        boss.attackExecuted = true
        stage.hurt(damage)
      }
    }
    if (beat(stage, 4, 1.46)) shake(stage, 0.4, 'lateral')
    if (boss.phase !== 2) return
    if (beat(stage, 5, 1.95)) {
      boss.targetX = px
      boss.targetZ = pz
      face(stage)
      warn(stage, 'circle', 0.72, { x: px, z: pz, radius: 3.8 })
    }
    if (time > 1.95) {
      const t = Math.min(1, (time - 1.95) / 0.72)
      const pull = t < 0.25 ? 0 : Math.min(1, stage.dt * 8)
      stage.move(boss.x + (boss.targetX - boss.x) * pull, boss.z + (boss.targetZ - boss.z) * pull, 4.6 * Math.sin(Math.PI * Math.min(1, t) ** 0.8))
    }
    if (beat(stage, 6, 2.67)) {
      stage.move(boss.targetX, boss.targetZ)
      burst(stage, boss.x, boss.z, 4.4)
      shake(stage, 0.66)
      if (distance(stage) <= 3.8) stage.hurt(damage)
    }
  },
}

const LANE = 14

function lanes(stage: SkillStage, offset: number, count: number, hit: boolean) {
  const { boss, cfg, events, px, pz } = stage
  const { color, damage } = cfg.uniqueSkill
  let struck = false
  for (let i = 0; i < count; i++) {
    const angle = heading(stage) + offset + (i - (count - 1) / 2) * 0.46
    if (!hit) {
      warn(stage, 'line_lane', 0.7, { rotY: angle, length: LANE, width: 1.9 })
      continue
    }
    events.push({ type: 'spikes', x: boss.x, y: boss.y, z: boss.z, angle, length: LANE, color })
    const dx = px - boss.x
    const dz = pz - boss.z
    const along = dx * Math.sin(angle) + dz * Math.cos(angle)
    const beside = Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle))
    if (along > 0 && along < LANE && beside < 1.15) struck = true
  }
  if (!hit) return
  shake(stage, 0.4)
  if (struck && footing(stage) < 0.9) stage.hurt(Math.round(damage * 0.85))
}

/** Rows of coral break out of the ground, first here, then in between. */
const coralLances: AbyssSkill = {
  windup: () => 0.72,
  length: boss => (boss.phase === 2 ? 1.05 : 0.42),
  warn: stage => lanes(stage, 0, stage.boss.phase === 2 ? 5 : 3, false),
  act(stage) {
    const count = stage.boss.phase === 2 ? 5 : 3
    if (beat(stage, 0, 0.02)) {
      lanes(stage, 0, count, true)
      if (count === 5) lanes(stage, 0.23, 4, false)
    }
    if (count === 5 && beat(stage, 1, 0.74)) lanes(stage, 0.23, 4, true)
  },
}

// --- Nagorg, the dragon of the ocean ------------------------------------------

const TIDES = [0.05, 0.85, 1.65, 2.05] as const

/** It calls the sea: walls of water run outwards, to be jumped or rolled through. */
const tideCall: AbyssSkill = {
  windup: () => 1.05,
  length: boss => (boss.phase === 2 ? 2.45 : 2.0),
  warn: stage => warn(stage, 'circle', 1.05, { radius: 3.6 }),
  act(stage) {
    const { boss, cfg } = stage
    const count = boss.phase === 2 ? 4 : 3
    const { color, damage } = cfg.uniqueSkill
    for (let i = 0; i < count; i++) {
      if (!beat(stage, i, TIDES[i])) continue
      shake(stage, 0.5)
      burst(stage, boss.x, boss.z, 3)
      if (i === 0 && distance(stage) <= 3.2) stage.hurt(damage)
      stage.shoot({ x: boss.x, y: arenaHeight(boss.x, boss.z), z: boss.z, damage: Math.round(damage * 0.85), life: 3.2, radius: 2.4, color, behavior: 'tide_ring' })
    }
  },
}

/** A stream of cold fire that sweeps from one side to the other. */
const dragonBreath: AbyssSkill = {
  windup: () => 0.95,
  length: boss => (boss.phase === 2 ? 2.5 : 1.35),
  warn: stage => warn(stage, 'cone_sector', 0.95, { radius: 9 }),
  act(stage) {
    const { boss, cfg, time } = stage
    const sweep = 1.25
    const back = time > sweep
    if (back && boss.phase !== 2) return
    const share = back ? 1 - (time - sweep) / sweep : time / sweep
    const angle = heading(stage) + (Math.min(1, Math.max(0, share)) - 0.5) * 1.9 * (boss.targetX > 0 ? 1 : -1)
    boss.yaw = angle
    if (!beat(stage, boss.subStep, boss.subStep * 0.06)) return
    const x = Math.sin(angle)
    const z = Math.cos(angle)
    stage.shoot({
      x: boss.x + x * 2.5, y: boss.y + 2.6, z: boss.z + z * 2.5, vx: x * 17, vy: -7, vz: z * 17,
      damage: cfg.barrageDamage, life: 0.8, radius: 0.55, color: cfg.uniqueSkill.color, shape: 'orb', trailColor: cfg.accentColor, behavior: 'breath',
    })
  },
}

export const ABYSS_SKILLS: Record<AbyssSkillId, AbyssSkill> = {
  sand_ambush: sandAmbush,
  jaw_snap: jawSnap,
  storm_rain: stormRain,
  sting_ring: stingRing,
  lure_swarm: lureSwarm,
  maw_devour: mawDevour,
  lance_waltz: lanceWaltz,
  coral_lances: coralLances,
  tide_call: tideCall,
  dragon_breath: dragonBreath,
}

export function abyssSkill(kind: string): AbyssSkill | undefined {
  return ABYSS_SKILLS[kind as AbyssSkillId]
}

import { arenaHeight } from './arena.ts'
import type { BossConfig, BossState, CombatEvent, Projectile } from './types.ts'

/** Building blocks for the skills of the deep: what a skill may see and touch, and the moves they share. */

/** Half the opening of a cone, as the warning on the ground shows it. */
const CONE_COS = 0.454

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
  /** `remote` blows come from water, metal or lightning: a parry stops them, but not the boss. */
  hurt(damage: number, remote?: boolean): void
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

export const ease = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/** True once, in the frame in which beat number `index` falls due. */
export function beat({ boss, time }: SkillStage, index: number, at: number): boolean {
  if (boss.subStep !== index || time < at) return false
  boss.subStep += 1
  return true
}

/** Unit direction from the boss to the hero. */
export function towards({ boss, px, pz }: SkillStage): [number, number] {
  const x = px - boss.x
  const z = pz - boss.z
  const length = Math.hypot(x, z)
  return length > 1e-6 ? [x / length, z / length] : [Math.sin(boss.yaw), Math.cos(boss.yaw)]
}

export const distance = ({ boss, px, pz }: SkillStage) => Math.hypot(px - boss.x, pz - boss.z)
export const footing = ({ px, py, pz }: SkillStage) => py - arenaHeight(px, pz)

/** Turns the boss and its blow towards the hero. */
export function face(stage: SkillStage) {
  const [x, z] = towards(stage)
  stage.boss.attackDirX = x
  stage.boss.attackDirZ = z
  stage.boss.yaw = Math.atan2(x, z)
}

export const heading = ({ boss }: SkillStage) => Math.atan2(boss.attackDirX, boss.attackDirZ)

export function step(stage: SkillStage, speed: number) {
  const { boss, dt } = stage
  stage.move(boss.x + boss.attackDirX * speed * dt, boss.z + boss.attackDirZ * speed * dt)
}

export function inCone(stage: SkillStage, radius: number): boolean {
  const { boss, cfg } = stage
  const far = distance(stage)
  if (far > radius) return false
  const [x, z] = towards(stage)
  return far <= cfg.radius || x * boss.attackDirX + z * boss.attackDirZ >= CONE_COS
}

type Warning = Extract<CombatEvent, { type: 'telegraph' }>

export function warn(stage: SkillStage, shape: Warning['shape'], duration: number, changes: Partial<Warning> = {}) {
  const { boss, cfg, events } = stage
  events.push({ type: 'telegraph', shape, x: boss.x, z: boss.z, rotY: heading(stage), duration, color: cfg.uniqueSkill.color, ...changes })
}

export function burst(stage: SkillStage, x: number, z: number, radius: number, color = stage.cfg.uniqueSkill.color) {
  stage.events.push({ type: 'impactBurst', mapLevel: stage.cfg.mapIndex + 1, x, y: arenaHeight(x, z), z, color, radius })
}

export const shake = (stage: SkillStage, amount: number, axisBias: 'radial' | 'vertical' | 'lateral' = 'vertical') =>
  stage.events.push({ type: 'cameraFx', fx: { shake: amount, axisBias } })

import { arenaHeight, arenaWalkable, clampToArena } from './arena.ts'
import { burst, distance, ease, face, footing, heading, inCone, shake, step, towards, warn, type AbyssSkill, type SkillStage } from './skillKit.ts'
import type { BossAttackKind, BossState, KingSkillId } from './types.ts'

/**
 * Samorg, the first diver: ten skills, a mind that picks and links them, and a
 * second life. Everything here is told by `pattern`, `marks` and the time since the
 * blow began, so that body and effects can show exactly what the rules do.
 */

/** 1 calm, 2 raging, 3 risen from the dead. A skill keeps the fury it was begun with. */
const fury = (boss: BossState): 1 | 2 | 3 => boss.fury

/** He kneels so long after his first death, then his helmet breaks. */
export const CRACK = 1.35

/** Seconds since the running skill of the king began. */
export function kingTime(boss: BossState): number {
  const skill = KING_SKILLS[boss.attackKind as KingSkillId]
  return skill && boss.state === 'execute' ? skill.length(boss) - boss.stateTimer : 0
}

interface Beat {
  readonly at: number
  run(): void
}

/** Runs what has fallen due; the beats may be listed in any order. */
function play({ boss, time }: SkillStage, beats: Beat[]) {
  beats.sort((a, b) => a.at - b.at)
  while (boss.subStep < beats.length && time >= beats[boss.subStep].at) beats[boss.subStep++].run()
}

const between = (x: number, from: number, to: number) => x >= from && x < to

/** How far the hero stands beside the way from one place to another. */
function beside({ px, pz }: SkillStage, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax
  const vz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / Math.max(1e-6, vx * vx + vz * vz)))
  return Math.hypot(px - ax - vx * t, pz - az - vz * t)
}

/** A place on the island, `far` metres from the hero, or as close to that as the shore allows. */
function around({ px, pz }: SkillStage, angle: number, far: number): [number, number] {
  for (let turn = 0; turn < 8; turn++) {
    const a = angle + (turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * 0.7
    const x = px + Math.sin(a) * far
    const z = pz + Math.cos(a) * far
    if (arenaWalkable(x, z, 1.6)) return [x, z]
  }
  return clampToArena(px * 0.4, pz * 0.4, 1.6)
}

// --- The trident in his hands --------------------------------------------------

export type BlowKind = 'right' | 'left' | 'slam' | 'thrust' | 'spin'

export interface Blow {
  readonly kind: BlowKind
  /** When it lands, and how long before that he shows it. */
  readonly at: number
  readonly tell: number
}

const blow = (kind: BlowKind, at: number, tell = 0.42): Blow => ({ kind, at, tell })

/** The first three belong to the first life. No two of them keep the same time. */
export const COMBOS: readonly (readonly Blow[])[] = [
  [blow('right', 0.03), blow('left', 0.55), blow('slam', 1.5, 0.78)],
  [blow('thrust', 0.03), blow('thrust', 0.52), blow('spin', 1.3, 0.62)],
  [blow('left', 0.03), blow('slam', 0.72, 0.52), blow('thrust', 1.66, 0.6)],
  [blow('right', 0.03), blow('left', 0.46), blow('right', 0.9), blow('slam', 1.85, 0.76), blow('spin', 2.5, 0.54)],
  [blow('thrust', 0.03), blow('spin', 0.66, 0.5), blow('slam', 1.62, 0.76), blow('thrust', 2.2, 0.48)],
]

export const SWING = 5.4
const LUNGE = 8.5
const SLAM_AHEAD = 3.2
const SLAM = 3.1
const SPIN = 5

function tell(stage: SkillStage, { kind }: Blow, seconds: number) {
  const { boss } = stage
  if (kind === 'right' || kind === 'left') warn(stage, 'cone_sector', seconds, { radius: SWING })
  else if (kind === 'thrust') warn(stage, 'line_lane', seconds, { length: LUNGE, width: 2.3 })
  else if (kind === 'spin') warn(stage, 'circle', seconds, { radius: SPIN })
  else warn(stage, 'circle', seconds, { x: boss.x + boss.attackDirX * SLAM_AHEAD, z: boss.z + boss.attackDirZ * SLAM_AHEAD, radius: SLAM })
}

function land(stage: SkillStage, { kind }: Blow) {
  const { boss, cfg, events, px, pz } = stage
  const { damage, color } = cfg.uniqueSkill
  const x = boss.x + boss.attackDirX * SLAM_AHEAD
  const z = boss.z + boss.attackDirZ * SLAM_AHEAD
  if (kind === 'slam') {
    burst(stage, x, z, SLAM + 1.2)
    shake(stage, 0.6)
    if (Math.hypot(px - x, pz - z) <= SLAM) stage.hurt(Math.round(damage * 1.1))
    // Once risen, the sea answers every blow against the ground.
    if (boss.risen) stage.shoot({ x, y: arenaHeight(x, z), z, damage: Math.round(damage * 0.6), life: 1.3, radius: 2.4, color, behavior: 'tide_ring' })
    return
  }
  if (kind === 'thrust') {
    shake(stage, 0.34, 'lateral')
    boss.attackExecuted = false
    return
  }
  const wide = kind === 'spin' ? SPIN : SWING
  events.push({ type: 'shockwave', x: boss.x + (kind === 'spin' ? 0 : boss.attackDirX * 2.6), y: boss.y, z: boss.z + (kind === 'spin' ? 0 : boss.attackDirZ * 2.6), radius: kind === 'spin' ? SPIN : 2.6, color })
  shake(stage, kind === 'spin' ? 0.42 : 0.24, kind === 'spin' ? 'radial' : 'lateral')
  if (kind === 'spin' ? distance(stage) <= wide : inCone(stage, wide)) stage.hurt(Math.round(damage * (kind === 'spin' ? 0.85 : 0.72)))
}

const kingCombo: AbyssSkill = {
  windup: boss => [0.68, 0.58, 0.52][fury(boss) - 1],
  length: boss => {
    const combo = COMBOS[boss.pattern] ?? COMBOS[0]
    return combo[combo.length - 1].at + 0.34
  },
  warn(stage) {
    const { boss } = stage
    boss.pattern = Math.min(COMBOS.length - 1, Math.floor(stage.random() * 3) + (boss.risen ? 2 : 0))
    tell(stage, COMBOS[boss.pattern][0], boss.telegraphDuration)
  },
  act(stage) {
    const { boss, cfg, time } = stage
    const combo = COMBOS[boss.pattern] ?? COMBOS[0]
    const beats: Beat[] = []
    combo.forEach((next, i) => {
      if (i > 0) beats.push({ at: next.at - next.tell, run: () => { face(stage); tell(stage, next, next.tell) } })
      beats.push({ at: next.at, run: () => land(stage, next) })
    })
    for (const { kind, at, tell: before } of combo) {
      // He closes in while he draws back, and stops before the blow itself.
      if (kind !== 'thrust' && at > 0.1 && between(time, at - before * 0.7, at - 0.12) && distance(stage) > cfg.radius + 2) step(stage, 11)
      if (kind === 'thrust' && between(time, at, at + 0.2)) {
        step(stage, 27)
        if (!boss.attackExecuted && distance(stage) <= cfg.radius + 1.5) {
          boss.attackExecuted = true
          stage.hurt(Math.round(cfg.uniqueSkill.damage * 0.85))
        }
      }
    }
    play(stage, beats)
  },
}

// --- The trident out of his hands ------------------------------------------------

export const THROWN_AT = 0.04
export const STUCK_AT = 0.34
export const RECALL_AT = 2.42
export const CAUGHT_AT = 2.68
const STORM = 3.7
const STORM_FAR = 6.9

/** Thrown, it calls lightning where it sticks; called back, it cuts through whoever stands in between. */
const tridentStorm: AbyssSkill = {
  windup: boss => [0.8, 0.7, 0.62][fury(boss) - 1],
  length: () => 2.95,
  warn(stage) {
    warn(stage, 'line_lane', stage.boss.telegraphDuration, { length: Math.max(5, Math.min(20, distance(stage) + 1)), width: 1.8 })
  },
  act(stage) {
    const { boss, cfg, events, px, pz, time } = stage
    const { damage, color } = cfg.uniqueSkill
    const { targetX: x, targetZ: z } = boss
    const near = (radius: number) => Math.hypot(px - x, pz - z) <= radius
    play(stage, [
      {
        at: THROWN_AT,
        run() {
          face(stage)
          const far = Math.max(4, distance(stage))
          ;[boss.targetX, boss.targetZ] = clampToArena(boss.x + boss.attackDirX * far, boss.z + boss.attackDirZ * far, 1)
          boss.attackExecuted = false
          shake(stage, 0.2, 'lateral')
        },
      },
      {
        at: STUCK_AT,
        run() {
          burst(stage, x, z, 2.6)
          shake(stage, 0.42)
          if (near(2.1)) stage.hurt(damage, true)
          warn(stage, 'circle', 0.66, { x, z, radius: STORM })
        },
      },
      {
        at: 1,
        run() {
          events.push({ type: 'skyBolt', x, y: arenaHeight(x, z), z, radius: STORM, color })
          shake(stage, 0.5)
          if (near(STORM)) stage.hurt(Math.round(damage * 0.9), true)
          warn(stage, 'donut_ring', 0.66, { x, z, radius: STORM_FAR })
        },
      },
      {
        at: 1.66,
        run() {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + x
            const [bx, bz] = [x + Math.cos(a) * 5.3, z + Math.sin(a) * 5.3]
            if (arenaWalkable(bx, bz, 0)) events.push({ type: 'skyBolt', x: bx, y: arenaHeight(bx, bz), z: bz, radius: 1.7, color })
          }
          shake(stage, 0.5, 'radial')
          if (near(STORM_FAR) && !near(STORM - 0.2)) stage.hurt(Math.round(damage * 0.9), true)
        },
      },
      {
        at: RECALL_AT - 0.62,
        run() {
          warn(stage, 'line_lane', 0.62, { x, z, rotY: Math.atan2(boss.x - x, boss.z - z), length: Math.max(1, Math.hypot(boss.x - x, boss.z - z)), width: 1.9 })
        },
      },
      { at: CAUGHT_AT, run: () => shake(stage, 0.3, 'lateral') },
    ])
    if (between(time, RECALL_AT, CAUGHT_AT) && !boss.attackExecuted) {
      const t = (time - RECALL_AT) / (CAUGHT_AT - RECALL_AT)
      const back = Math.max(0, t - 0.25)
      const at = (share: number): [number, number] => [x + (boss.x - x) * share, z + (boss.z - z) * share]
      if (beside(stage, ...at(back), ...at(t)) <= 1.15) {
        boss.attackExecuted = true
        stage.hurt(damage, true)
      }
    }
  },
}

// --- Light from his helmet ---------------------------------------------------------

export const BEAM = 15.5
const BEAM_FROM = 0.35

/** Where the light points `time` seconds after it broke out: once around, or there and back. */
export function beamAngle(boss: BossState, time: number): number {
  const side = boss.pattern % 2 ? -1 : 1
  const start = Math.atan2(boss.attackDirX, boss.attackDirZ) + side * (Math.PI / 2)
  const t = Math.max(0, time - BEAM_FROM)
  // It gathers way slowly, so that the first pass can be read.
  const run = (s: number, speed: number) => speed * (s - 0.45 * (1 - Math.exp(-s / 0.45)))
  if (!boss.risen) return start - side * run(t, boss.fury === 2 ? 1.85 : 1.5)
  const turn = 2.15
  if (t < turn) return start - side * run(t, 2.05)
  return start - side * (run(turn, 2.05) - run(t - turn, 2.3))
}

const lighthouse: AbyssSkill = {
  windup: () => 1,
  length: boss => [3.6, 3.7, 4.7][fury(boss) - 1],
  warn(stage) {
    const { boss } = stage
    boss.pattern = Math.floor(stage.random() * 2)
    const angle = beamAngle(boss, 0)
    for (const rotY of [angle, angle + Math.PI]) warn(stage, 'line_lane', boss.telegraphDuration + BEAM_FROM, { rotY, length: BEAM, width: 1.5 })
  },
  act(stage) {
    const { boss, cfg, events, px, pz, time } = stage
    const { damage, color } = cfg.uniqueSkill
    const angle = beamAngle(boss, time)
    boss.yaw = angle
    const left = this.length(boss) - time
    if (time < BEAM_FROM || left < 0.25) return
    events.push({ type: 'beamSweep', x: boss.x, y: boss.y + 1, z: boss.z, angle, length: BEAM, color, active: true })
    const [x, z] = [Math.sin(angle) * BEAM, Math.cos(angle) * BEAM]
    if (footing(stage) <= 0.75 && beside(stage, boss.x - x, boss.z - z, boss.x + x, boss.z + z) <= 0.75) stage.hurt(Math.round(damage * 0.8), true)
    if (!boss.risen || time < 0.8 + boss.subStep * 0.95 || left < 1.2) return
    // The risen king does not let anyone wait for the light.
    boss.subStep += 1
    warn(stage, 'circle', 0.82, { x: px, z: pz, radius: 2.1 })
    stage.shoot({ x: px, y: arenaHeight(px, pz), z: pz, damage: Math.round(damage * 0.75), life: 2, detonateAt: 0.82, radius: 2.1, color, behavior: 'sky_bolt' })
  },
}

// --- Iron from the sea bed -----------------------------------------------------------

export const MINE_FLIGHT = 0.72
export const MINE_GRAVITY = 20
export const MINE_RADIUS = 2.2
/** So long before it bursts a mine shows how far it will reach. */
export const MINE_WARNING = 0.72
export const ANCHOR_FALL = 0.86
const ANCHOR = 2.3

/** Mines in a spiral around the hero go off one after another. They can be cut down before. */
const depthCharges: AbyssSkill = {
  windup: () => 0.82,
  length: () => 0.75,
  warn: stage => warn(stage, 'circle', stage.boss.telegraphDuration, { radius: stage.cfg.radius + 1.3 }),
  act(stage) {
    const { boss, cfg, px, pz } = stage
    if (boss.subStep > 0 || stage.time < 0.05) return
    boss.subStep = 1
    shake(stage, 0.3)
    const { damage, color } = cfg.uniqueSkill
    const count = [8, 10, 13][fury(boss) - 1]
    const turn = stage.random() * Math.PI * 2
    for (let i = 0; i < count; i++) {
      const far = i === 0 ? 0 : 1.1 + 1.95 * Math.sqrt(i)
      const x = px + Math.sin(turn + i * 2.4) * far
      const z = pz + Math.cos(turn + i * 2.4) * far
      if (!arenaWalkable(x, z, 0.4)) continue
      const from = boss.y + 2.4
      const rise = (arenaHeight(x, z) + 0.45 - from) / MINE_FLIGHT + (MINE_GRAVITY * MINE_FLIGHT) / 2
      stage.shoot({
        x: boss.x, y: from, z: boss.z, vx: (x - boss.x) / MINE_FLIGHT, vy: rise, vz: (z - boss.z) / MINE_FLIGHT,
        damage: Math.round(damage * 0.8), life: 9, detonateAt: MINE_FLIGHT + 0.95 + i * 0.17, radius: MINE_RADIUS, color, behavior: 'mine',
      })
    }
  },
}

const ANCHOR_EVERY = 0.36
const anchors = (boss: BossState) => [4, 5, 6][fury(boss) - 1]
export const chainsAt = (boss: BossState) => 0.03 + (anchors(boss) - 1) * ANCHOR_EVERY + ANCHOR_FALL + 0.12

/** Anchors fall where the hero runs; then the chains between them are pulled tight. */
const anchorChains: AbyssSkill = {
  windup: () => 0.86,
  length: boss => chainsAt(boss) + 1.2,
  warn(stage) {
    stage.boss.marks = []
    warn(stage, 'circle', stage.boss.telegraphDuration, { radius: stage.cfg.radius + 1.3 })
  },
  act(stage) {
    const { boss, cfg, events, px, pz } = stage
    const { damage, color } = cfg.uniqueSkill
    const count = anchors(boss)
    const { marks } = boss
    /** Every chain runs to the next anchor; the risen king closes the ring. */
    const links = () => marks.slice(boss.risen ? 0 : 1).map((to, i) => [marks[boss.risen ? (i + marks.length - 1) % marks.length : i], to] as const)
    const beats: Beat[] = []
    for (let i = 0; i < count; i++) {
      beats.push({
        at: 0.03 + i * ANCHOR_EVERY,
        run() {
          // Every second one falls ahead of whoever only runs straight on.
          const [x, z] = i % 2 === 0 ? clampToArena(px, pz, 1) : around(stage, stage.random() * Math.PI * 2, 4.4)
          marks.push({ x, z, yaw: 0 })
          warn(stage, 'circle', ANCHOR_FALL, { x, z, radius: ANCHOR })
          stage.shoot({ x, y: arenaHeight(x, z), z, damage: Math.round(damage * 0.9), life: 4, detonateAt: ANCHOR_FALL, radius: ANCHOR, color, behavior: 'anchor' })
        },
      })
    }
    const taut = chainsAt(boss)
    beats.push({
      at: taut,
      run() {
        for (const [a, b] of links()) warn(stage, 'line_lane', 0.8, { x: a.x, z: a.z, rotY: Math.atan2(b.x - a.x, b.z - a.z), length: Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z)), width: 1.7 })
      },
    })
    beats.push({
      at: taut + 0.8,
      run() {
        shake(stage, 0.5, 'lateral')
        let caught = false
        for (const [a, b] of links()) {
          events.push({ type: 'chainSnap', x: a.x, z: a.z, toX: b.x, toZ: b.z, color })
          caught ||= beside(stage, a.x, a.z, b.x, b.z) <= 0.95
        }
        if (caught && footing(stage) <= 0.75) stage.hurt(damage, true)
      },
    })
    play(stage, beats)
  },
}

// --- Water ------------------------------------------------------------------------------

export const SEA_EDGE = 19
const SEA_SPEED = 9.5

/** Seconds at which the sea closes in (-1) or is thrown back (1). */
export const SEAS: readonly (readonly (readonly [number, 1 | -1])[])[] = [
  [[0.05, -1], [2.05, 1]],
  [[0.05, -1], [0.95, -1], [2.75, 1]],
  [[0.05, -1], [1.15, 1], [2, -1], [3.1, 1], [3.6, 1]],
]

/** The sea comes from all sides at once. The only way out is over it. */
const closingSea: AbyssSkill = {
  windup: () => 1.05,
  length: boss => {
    const seas = SEAS[fury(boss) - 1]
    return seas[seas.length - 1][0] + 0.45
  },
  warn: stage => warn(stage, 'circle', stage.boss.telegraphDuration, { radius: 3.2 }),
  act(stage) {
    const { boss, cfg } = stage
    const { damage, color } = cfg.uniqueSkill
    play(stage, SEAS[fury(boss) - 1].map(([at, way]) => ({
      at,
      run() {
        shake(stage, way > 0 ? 0.5 : 0.3, 'radial')
        if (way > 0) burst(stage, boss.x, boss.z, 3)
        stage.shoot({
          x: boss.x, y: arenaHeight(boss.x, boss.z), z: boss.z, damage: Math.round(damage * 0.8), color, behavior: 'tide_ring',
          life: way > 0 ? 2.6 : (SEA_EDGE - 1.2) / SEA_SPEED, radius: way > 0 ? 2.4 : SEA_EDGE, ...(way < 0 ? { speed: -SEA_SPEED } : {}),
        })
      },
    })))
  },
}

export const BUBBLE = 2.4
export const FLOOD_EVERY = 2.25
const FLOODS = 3

/** The sea stands over the island. Only where a breath of air is left can anyone live. */
const noSurface: AbyssSkill = {
  windup: () => 1.35,
  length: () => FLOODS * FLOOD_EVERY + 0.5,
  warn(stage) {
    stage.boss.marks = []
    warn(stage, 'circle', stage.boss.telegraphDuration, { radius: 4 })
  },
  gather(stage, progress) {
    const { boss } = stage
    stage.move(boss.x * (1 - 0.6 * stage.dt), boss.z * (1 - 0.6 * stage.dt), 3.6 * ease(progress))
  },
  act(stage) {
    const { boss, cfg, events, px, pz, time } = stage
    const { damage, color } = cfg.uniqueSkill
    const last = FLOODS * FLOOD_EVERY
    stage.move(boss.x, boss.z, time < last ? 3.6 : 3.6 * (1 - ease((time - last) / 0.4)))
    face(stage)
    const beats: Beat[] = []
    for (let round = 0; round < FLOODS; round++) {
      beats.push({
        at: round * FLOOD_EVERY + 0.02,
        run() {
          // Fewer and fewer: three, two, and then only one.
          const turn = stage.random() * Math.PI * 2
          boss.marks = Array.from({ length: FLOODS - round }, (_, i) => {
            const [x, z] = around(stage, turn + (i * Math.PI * 2) / (FLOODS - round), 5.4 + 1.8 * stage.random())
            return { x, z, yaw: 0 }
          })
          for (const { x, z } of boss.marks) events.push({ type: 'bubble', x, z, radius: BUBBLE, duration: FLOOD_EVERY - 0.02 })
        },
      })
      // The later breaths are not reached in peace.
      if (round > 0) {
        beats.push({
          at: round * FLOOD_EVERY + 0.4,
          run() {
            warn(stage, 'circle', 0.8, { x: px, z: pz, radius: 2 })
            stage.shoot({ x: px, y: arenaHeight(px, pz), z: pz, damage: Math.round(damage * 0.7), life: 2, detonateAt: 0.8, radius: 2, color, behavior: 'sky_bolt' })
          },
        })
      }
      beats.push({
        at: (round + 1) * FLOOD_EVERY,
        run() {
          events.push({ type: 'flood', x: boss.x, z: boss.z, color })
          shake(stage, 0.52)
          if (!boss.marks.some(({ x, z }) => Math.hypot(px - x, pz - z) <= BUBBLE + 0.1)) stage.hurt(Math.round(damage * 1.15), true)
        },
      })
    }
    play(stage, beats)
  },
}

// --- Himself ------------------------------------------------------------------------------

export const STANCE_FOR = 1.75
/** Where the skill goes on once somebody has struck him. */
export const ANSWER_FROM = 1.8
export const ANSWER_AT = 2.24

/** He waits. Whoever strikes now is answered. */
const riposte: AbyssSkill = {
  windup: () => 0.44,
  length: boss => (boss.risen ? 3.15 : 2.6),
  warn: stage => warn(stage, 'hex_zone', stage.boss.telegraphDuration + STANCE_FOR, { radius: stage.cfg.radius + 1.1, color: 0xffd98a }),
  act(stage) {
    const { boss, cfg, events, time } = stage
    const { damage, color } = cfg.uniqueSkill
    if (time < STANCE_FOR) {
      boss.stance = true
      if (distance(stage) > 1) boss.yaw = Math.atan2(...towards(stage))
      return
    }
    if (boss.stance) {
      // Nobody took the bait.
      boss.stance = false
      boss.stateTimer = 0
      return
    }
    if (between(time, ANSWER_AT - 0.2, ANSWER_AT) && distance(stage) > cfg.radius + 2.4) step(stage, 30)
    if (boss.risen && between(time, 2.8, 3)) {
      step(stage, 27)
      if (!boss.attackExecuted && distance(stage) <= cfg.radius + 1.5) {
        boss.attackExecuted = true
        stage.hurt(damage)
      }
    }
    play(stage, [
      { at: ANSWER_FROM, run: () => { face(stage); warn(stage, 'circle', ANSWER_AT - ANSWER_FROM, { radius: SPIN }) } },
      {
        at: ANSWER_AT,
        run() {
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: SPIN, color })
          shake(stage, 0.5, 'radial')
          if (distance(stage) <= SPIN) stage.hurt(Math.round(damage * 1.1))
        },
      },
      { at: 2.36, run: () => { if (boss.risen) { face(stage); boss.attackExecuted = false; warn(stage, 'line_lane', 0.44, { length: LUNGE, width: 2.3 }) } } },
    ])
  },
}

export const SHADE_TELL = 0.66
export const SHADE_RUN = 0.24
export const SHADE_WAY = 14
const shades = (boss: BossState) => (boss.risen ? 5 : 3)
export const shadeEvery = (boss: BossState) => (boss.risen ? 0.46 : 0.6)
/** When he starts to fall himself, after the last of the drowned. */
export const lastFall = (boss: BossState) => shades(boss) * shadeEvery(boss) + 0.3
export const FALL = 0.84

/** He is gone; the drowned who followed him run through the hero, and he comes last. */
const drownedShades: AbyssSkill = {
  windup: () => 0.72,
  length: boss => lastFall(boss) + FALL + 0.4,
  warn(stage) {
    stage.boss.marks = []
    warn(stage, 'circle', stage.boss.telegraphDuration, { radius: stage.cfg.radius + 1 })
  },
  act(stage) {
    const { boss, cfg, px, pz, time } = stage
    const { damage } = cfg.uniqueSkill
    const count = shades(boss)
    const falls = lastFall(boss)
    const beats: Beat[] = []
    for (let i = 0; i < count; i++) {
      beats.push({
        at: 0.02 + i * shadeEvery(boss),
        run() {
          if (i === 0) boss.targetX = stage.random() * Math.PI * 2
          const [x, z] = around(stage, boss.targetX + i * 2.3, 7)
          const yaw = Math.atan2(px - x, pz - z)
          boss.marks.push({ x, z, yaw })
          warn(stage, 'line_lane', SHADE_TELL, { x, z, rotY: yaw, length: SHADE_WAY, width: 2 })
        },
      })
      beats.push({
        at: 0.02 + i * shadeEvery(boss) + SHADE_TELL + SHADE_RUN * 0.4,
        run() {
          const { x, z, yaw } = boss.marks[i]
          shake(stage, 0.24, 'lateral')
          if (beside(stage, x, z, x + Math.sin(yaw) * SHADE_WAY, z + Math.cos(yaw) * SHADE_WAY) <= 1.1) stage.hurt(Math.round(damage * 0.75), true)
        },
      })
    }
    beats.push({
      at: falls,
      run() {
        ;[boss.targetX, boss.targetZ] = [px, pz]
        warn(stage, 'circle', FALL, { x: px, z: pz, radius: 3.5 })
      },
    })
    beats.push({
      at: falls + FALL,
      run() {
        stage.move(boss.targetX, boss.targetZ)
        burst(stage, boss.x, boss.z, 4.6)
        shake(stage, 0.52)
        if (distance(stage) <= 3.5) stage.hurt(Math.round(damage * 1.15))
      },
    })
    play(stage, beats)
    boss.veiled = time < falls + FALL * 0.45
    if (time < falls + FALL && time >= falls) {
      const t = (time - falls) / FALL
      face(stage)
      stage.move(boss.targetX, boss.targetZ, 12 * (1 - ease((t - 0.45) / 0.55) ** 2))
    } else if (time < falls) stage.move(boss.x, boss.z)
  },
}

export const PLUNGE_EVERY = 1.38
export const PLUNGE_LOCK = 0.8
export const PLUNGE_HIT = 1.24
const plunges = (boss: BossState) => fury(boss)

/** Straight up out of sight, and down again where the hero is. */
const skyPlunge: AbyssSkill = {
  windup: () => 0.56,
  length: boss => (plunges(boss) - 1) * PLUNGE_EVERY + PLUNGE_HIT + 0.42,
  warn: stage => warn(stage, 'circle', stage.boss.telegraphDuration, { radius: stage.cfg.radius + 1 }),
  act(stage) {
    const { boss, cfg, dt, px, pz, time } = stage
    const { damage, color } = cfg.uniqueSkill
    const rounds = plunges(boss)
    const beats: Beat[] = []
    for (let i = 0; i < rounds; i++) {
      beats.push({
        at: i * PLUNGE_EVERY + PLUNGE_LOCK,
        run() {
          ;[boss.targetX, boss.targetZ] = clampToArena(px, pz)
          warn(stage, 'circle', PLUNGE_HIT - PLUNGE_LOCK, { x: boss.targetX, z: boss.targetZ, radius: 3.6 })
        },
      })
      beats.push({
        at: i * PLUNGE_EVERY + PLUNGE_HIT,
        run() {
          stage.move(boss.targetX, boss.targetZ)
          burst(stage, boss.x, boss.z, 4.6)
          shake(stage, 0.52)
          if (distance(stage) <= 3.6) stage.hurt(Math.round(damage * 1.1))
          if (i === rounds - 1 && rounds > 1) {
            stage.shoot({ x: boss.x, y: arenaHeight(boss.x, boss.z), z: boss.z, damage: Math.round(damage * 0.7), life: 2.4, radius: 2.6, color, behavior: 'tide_ring' })
          }
        },
      })
    }
    play(stage, beats)
    const round = Math.min(rounds - 1, Math.floor(time / PLUNGE_EVERY))
    const t = time - round * PLUNGE_EVERY
    if (t >= PLUNGE_HIT) return stage.move(boss.x, boss.z)
    const high = 12
    if (t < PLUNGE_LOCK) {
      const pull = t < 0.2 ? 0 : Math.min(1, dt * 7)
      return stage.move(boss.x + (px - boss.x) * pull, boss.z + (pz - boss.z) * pull, high * ease(t / 0.3))
    }
    const pull = Math.min(1, dt * 14)
    const fall = Math.max(0, (t - PLUNGE_LOCK - 0.16) / (PLUNGE_HIT - PLUNGE_LOCK - 0.16))
    stage.move(boss.x + (boss.targetX - boss.x) * pull, boss.z + (boss.targetZ - boss.z) * pull, high * (1 - fall * fall))
  },
}

export const KING_SKILLS: Record<KingSkillId, AbyssSkill> = {
  king_combo: kingCombo,
  trident_storm: tridentStorm,
  lighthouse,
  depth_charges: depthCharges,
  anchor_chains: anchorChains,
  closing_sea: closingSea,
  riposte,
  drowned_shades: drownedShades,
  sky_plunge: skyPlunge,
  no_surface: noSurface,
}

/** Every skill of the king has a name that appears over his bar. */
export const KING_NAMES: Partial<Record<BossAttackKind, string>> = {
  king_combo: 'Rangkaian Trisula',
  trident_storm: 'Trisula Badai',
  lighthouse: 'Mercusuar',
  depth_charges: 'Ranjau Laut Dalam',
  anchor_chains: 'Rantai Karam',
  closing_sea: 'Laut Menutup',
  riposte: 'Sikap Balas',
  drowned_shades: 'Bayangan Tenggelam',
  sky_plunge: 'Jatuh dari Langit',
  no_surface: 'Tanpa Permukaan',
  storm_rain: 'Petir Uborg',
  coral_lances: 'Karang Kudorg',
}

// --- What he does next -----------------------------------------------------------------------

/** How much he likes a skill from close by, and from afar. */
const TASTES: Partial<Record<BossAttackKind, readonly [number, number]>> = {
  king_combo: [5, 1.5],
  trident_storm: [0.8, 3.4],
  lighthouse: [1.2, 1.4],
  depth_charges: [1.5, 2],
  anchor_chains: [1, 2],
  closing_sea: [1.1, 1.2],
  riposte: [1.7, 0.05],
  sky_plunge: [1.2, 2.6],
  drowned_shades: [1.6, 2],
  storm_rain: [0.6, 1.4],
  coral_lances: [1, 1.6],
}

/** What may follow without a pause. */
const LINKS: Partial<Record<BossAttackKind, readonly BossAttackKind[]>> = {
  king_combo: ['sky_plunge', 'riposte', 'depth_charges'],
  trident_storm: ['king_combo', 'sky_plunge'],
  lighthouse: ['trident_storm', 'king_combo'],
  depth_charges: ['king_combo', 'lighthouse', 'trident_storm'],
  anchor_chains: ['king_combo', 'closing_sea'],
  closing_sea: ['sky_plunge', 'king_combo'],
  drowned_shades: ['king_combo', 'closing_sea'],
  sky_plunge: ['king_combo', 'coral_lances'],
  storm_rain: ['trident_storm', 'king_combo'],
  coral_lances: ['king_combo', 'trident_storm'],
}

/** So many other skills lie between two floods. */
const FLOOD_REST = 8
/** He remembers this many skills. */
const MEMORY = 9

/** The next skill out of `pool`: never one of the last two, and rather one that suits the distance. */
export function kingChoice(boss: BossState, pool: readonly BossAttackKind[], far: number, random: () => number): BossAttackKind {
  if (pool.length === 1) return pool[0]
  if (boss.risen && pool.includes('no_surface') && !boss.recent.slice(-FLOOD_REST).includes('no_surface')) return 'no_surface'
  const share = ease((far - 4) / 6)
  const open = pool.filter(kind => TASTES[kind] && !boss.recent.slice(-2).includes(kind))
  const weights = open.map(kind => {
    const [near, away] = TASTES[kind]!
    return near + (away - near) * share
  })
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0)
  return open.find((_, i) => (left -= weights[i]) <= 0) ?? open[0]
}

export function kingRemembers(boss: BossState, kind: BossAttackKind) {
  boss.recent = [...boss.recent.slice(1 - MEMORY), kind]
}

/** Seconds he needs to catch his breath, and what he does right after if he takes none. */
export function kingRest(boss: BossState, pool: readonly BossAttackKind[], random: () => number): { rest: number; next: BossAttackKind | null } {
  const f = fury(boss)
  if (boss.attackKind === 'no_surface') return { rest: 2.4, next: null }
  if (boss.attackKind === 'riposte') return { rest: 1.15, next: null }
  const links = (LINKS[boss.attackKind] ?? []).filter(kind => pool.includes(kind))
  if (links.length > 0 && boss.chain < (f === 1 ? 1 : 2) && random() < [0.3, 0.45, 0.6][f - 1]) {
    return { rest: 0.16, next: links[Math.floor(random() * links.length)] }
  }
  // The longer he went on, the longer he stands open.
  return { rest: [0.95, 0.8, 0.7][f - 1] + boss.chain * 0.4, next: null }
}

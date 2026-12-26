import type { DodgeStyle } from './arenaMotor.ts'
import type { AttackKind, WeaponId } from './types.ts'

/**
 * The hero's action timing: wind-up, the frame the blow lands, recovery, and what
 * may interrupt what. Pure logic without DOM or Three.js, so the rules can be
 * tested; the game plugs animation, movement and the combat engine in as a host.
 */

/** One move, in seconds from the moment it starts. */
export interface Move {
  readonly anim: string
  /** The blow lands. */
  readonly hit: number
  /** The next attack may start. */
  readonly cancel: number
  /** Back in a neutral stance. */
  readonly total: number
  /** Metres carried forward, starting at `lungeAt` and lasting `lungeFor`. */
  readonly lunge: number
  readonly lungeAt: number
  readonly lungeFor: number
  /** Share of the normal walking speed left while it plays. */
  readonly move: number
}

export interface MoveSet {
  readonly light: readonly [Move, Move, Move]
  readonly dash: Move
  readonly heavy: Move
  readonly plunge: Move
  readonly critical: Move
}

const move = (
  anim: string,
  hit: number,
  cancel: number,
  total: number,
  lunge = 0,
  lungeAt = 0,
  lungeFor = 0.2,
  walk = 0.16,
): Move => ({ anim, hit, cancel, total, lunge, lungeAt, lungeFor, move: walk })

export const MOVES: Record<WeaponId, MoveSet> = {
  fists: {
    light: [
      move('jab', 0.12, 0.27, 0.46, 0.55, 0.05, 0.16, 0.24),
      move('buoyBash', 0.14, 0.31, 0.52, 0.65, 0.06, 0.18, 0.2),
      move('uppercut', 0.2, 0.47, 0.76, 0.95, 0.1, 0.2, 0.08),
    ],
    dash: move('dashPunch', 0.22, 0.5, 0.74, 2.3, 0.05, 0.3, 0),
    heavy: move('heavyPunch', 0.15, 0.48, 0.78, 1.5, 0.04, 0.22, 0),
    plunge: move('plungeLand', 0, 0.42, 0.7, 0, 0, 0.1, 0),
    critical: move('riposte', 0.34, 0.8, 1.12, 1.5, 0.12, 0.26, 0),
  },
  pulse_spear: {
    light: [
      move('spearSweepL', 0.18, 0.38, 0.66, 0.75, 0.08, 0.2, 0.18),
      move('spearSweepR', 0.17, 0.38, 0.66, 0.75, 0.06, 0.2, 0.18),
      move('spearSlam', 0.29, 0.62, 0.96, 1.0, 0.1, 0.24, 0.05),
    ],
    dash: move('spearLunge', 0.24, 0.56, 0.84, 2.9, 0.06, 0.32, 0),
    heavy: move('heavyThrust', 0.17, 0.58, 0.9, 1.9, 0.05, 0.24, 0),
    plunge: move('plungeLand', 0, 0.46, 0.76, 0, 0, 0.1, 0),
    critical: move('riposte', 0.36, 0.85, 1.18, 1.6, 0.14, 0.26, 0),
  },
  pulse_blaster: {
    light: [
      move('shoot', 0.06, 0.42, 0.52, -0.16, 0.06, 0.12, 0.62),
      move('shoot', 0.06, 0.42, 0.52, -0.16, 0.06, 0.12, 0.62),
      move('shoot', 0.06, 0.42, 0.52, -0.22, 0.06, 0.12, 0.62),
    ],
    dash: move('shoot', 0.08, 0.42, 0.52, -0.16, 0.08, 0.12, 0.62),
    heavy: move('shootHeavy', 0.07, 0.5, 0.74, -0.9, 0.07, 0.24, 0.1),
    plunge: move('shoot', 0.05, 0.36, 0.48, 0, 0, 0.1, 0.5),
    critical: move('shoot', 0.06, 0.42, 0.52, -0.16, 0.06, 0.12, 0.62),
  },
  // Quick and restless: every cut flows into the next.
  tide_blades: {
    light: [
      move('twinCutR', 0.1, 0.22, 0.44, 0.7, 0.03, 0.14, 0.34),
      move('twinCutL', 0.1, 0.22, 0.44, 0.7, 0.03, 0.14, 0.34),
      move('twinCross', 0.19, 0.42, 0.7, 1.3, 0.07, 0.2, 0.12),
    ],
    dash: move('twinPounce', 0.22, 0.46, 0.72, 3.1, 0.04, 0.32, 0),
    heavy: move('twinWhirl', 0.2, 0.54, 0.84, 1.9, 0.04, 0.32, 0),
    plunge: move('plungeLand', 0, 0.38, 0.66, 0, 0, 0.1, 0),
    critical: move('twinRiposte', 0.36, 0.8, 1.14, 1.5, 0.12, 0.26, 0),
  },
  // Slow to lift, wide when it comes round.
  abyss_sword: {
    light: [
      move('greatSweepL', 0.3, 0.6, 0.94, 0.95, 0.14, 0.24, 0.1),
      move('greatSweepR', 0.28, 0.6, 0.94, 0.95, 0.12, 0.24, 0.1),
      move('greatCleave', 0.4, 0.85, 1.22, 1.2, 0.18, 0.28, 0.03),
    ],
    dash: move('greatRush', 0.32, 0.72, 1.06, 3.0, 0.08, 0.36, 0),
    heavy: move('greatHeavy', 0.24, 0.8, 1.16, 1.6, 0.06, 0.28, 0),
    plunge: move('plungeLand', 0, 0.56, 0.86, 0, 0, 0.1, 0),
    critical: move('riposte', 0.4, 0.95, 1.3, 1.6, 0.16, 0.26, 0),
  },
  // Every blow is a decision.
  anchor_hammer: {
    light: [
      move('hammerSwingL', 0.4, 0.78, 1.12, 0.8, 0.2, 0.26, 0.08),
      move('hammerSwingR', 0.38, 0.8, 1.14, 0.8, 0.18, 0.26, 0.08),
      move('hammerSlam', 0.52, 1.1, 1.46, 1.0, 0.26, 0.28, 0),
    ],
    dash: move('hammerRush', 0.4, 0.9, 1.26, 2.7, 0.1, 0.38, 0),
    heavy: move('hammerQuake', 0.3, 1.0, 1.38, 1.2, 0.08, 0.28, 0),
    plunge: move('plungeLand', 0, 0.66, 0.98, 0, 0, 0.1, 0),
    critical: move('hammerSlam', 0.48, 1.05, 1.42, 1.4, 0.2, 0.28, 0),
  },
}

/** How each weapon is held back while a heavy blow charges. */
const CHARGE_ANIM: Record<WeaponId, string> = {
  fists: 'chargeHold',
  pulse_spear: 'chargeHold',
  pulse_blaster: 'chargeAim',
  tide_blades: 'chargeTwin',
  abyss_sword: 'chargeGreat',
  anchor_hammer: 'chargeHammer',
}

export const SPIN_MOVE = move('spin', 0.2, 0.62, 0.95, 0.5, 0.08, 0.3, 0.12)

/** Shortest hold before a heavy attack is released, and the hold that fills it. */
export const CHARGE_MIN = 0.17
export const CHARGE_FULL = 0.85
/** A full charge fires by itself after this long. */
export const CHARGE_LIMIT = 1.5

export const DRINK_TIME = 1.05
export const DRINK_HEAL_AT = 0.55
export const FLINCH_TIME = 0.44
export const KNOCKDOWN_TIME = 1.3
/** Share of the full health bar in one blow that knocks the hero off their feet. */
export const KNOCKDOWN_SHARE = 0.22

const BUFFER_TIME = 0.32
const DODGE_TIME: Record<DodgeStyle, number> = { roll: 0.62, backstep: 0.42, backflip: 0.62 }

export type HeroPhase =
  | 'free'
  | 'attack'
  | 'charge'
  | 'dive'
  | 'spin'
  | 'dodge'
  | 'drink'
  | 'flinch'
  | 'down'
  | 'ended'

export type HeroCommand = 'light' | 'heavy' | 'spin' | 'drink' | 'dodge'

export interface HeroHost {
  weapon(): WeaponId
  /** Combo step the engine will use for the next light blow. */
  comboStep(): 0 | 1 | 2
  /** Pays for an attack up front; false when there is no stamina or ammo. */
  commit(kind: AttackKind): boolean
  /** The blow lands now. */
  strike(kind: AttackKind, step: 0 | 1 | 2, charge: number, dirX: number, dirZ: number): void
  canSpin(): boolean
  spin(): void
  canDrink(): boolean
  drink(): void
  /** Starts the engine side of a dodge; false when there is no stamina. */
  dodge(style: DodgeStyle): boolean
  /** Unit direction to strike at. */
  aim(): readonly [number, number]
  /** A staggered boss is close enough for a critical blow. */
  criticalReady(): boolean
  push(dirX: number, dirZ: number, distance: number, duration: number): void
  animate(name: string, options: { duration: number; hit?: number; hold?: boolean }): void
  /** Notifies about the start of a swing, for sound and trails. */
  swing?(kind: AttackKind | 'spin', step: 0 | 1 | 2, hitIn: number, charge: number): void
}

export interface HeroContext {
  moving: boolean
  sprinting: boolean
  speed: number
  grounded: boolean
  /** True in the frame the hero touches the ground after a fall. */
  landed: boolean
  attackHeld: boolean
  heavyHeld: boolean
}

export function createHeroActions(host: HeroHost) {
  const state = {
    phase: 'free' as HeroPhase,
    time: 0,
    /** 0..1 while a heavy attack is being held. */
    charge: 0,
    /** Attack being played, if any. */
    kind: null as AttackKind | null,
    move: null as Move | null,
    step: 0 as 0 | 1 | 2,
    struck: false,
  }

  let lunged = false
  let healed = false
  let dodgeLength = 0
  let releaseWanted = false
  let dirX = 0
  let dirZ = -1
  let airTime = 0
  let queued: { command: HeroCommand; style?: DodgeStyle; time: number } | null = null

  function enter(phase: HeroPhase) {
    state.phase = phase
    state.time = 0
    state.struck = false
    state.move = null
    state.kind = null
    state.charge = 0
    lunged = false
    healed = false
  }

  function aim() {
    const [x, z] = host.aim()
    const length = Math.hypot(x, z)
    if (length > 1e-6) {
      dirX = x / length
      dirZ = z / length
    }
  }

  function startMove(kind: AttackKind, step: 0 | 1 | 2, charge = 0) {
    const set = MOVES[host.weapon()]
    const chosen = kind === 'light' ? set.light[step] : set[kind]
    enter('attack')
    state.kind = kind
    state.step = step
    state.move = chosen
    state.charge = charge
    aim()
    host.animate(chosen.anim, { duration: chosen.total, hit: chosen.hit })
    host.swing?.(kind, step, chosen.hit, charge)
  }

  function startLight(context: HeroContext, fromDodge: boolean): boolean {
    if (!context.grounded) {
      if (host.weapon() === 'pulse_blaster') {
        if (!host.commit('plunge')) return false
        startMove('plunge', 0)
        return true
      }
      if (airTime < 0.1 || !host.commit('plunge')) return false
      enter('dive')
      state.kind = 'plunge'
      aim()
      host.animate('plungeFall', { duration: 0.3, hold: true })
      host.swing?.('plunge', 2, 0.18, 0)
      return true
    }
    const kind: AttackKind = host.criticalReady()
      ? 'critical'
      : fromDodge || (context.sprinting && context.moving && context.speed > 5.6)
        ? 'dash'
        : 'light'
    if (!host.commit(kind)) return false
    startMove(kind, kind === 'light' ? host.comboStep() : 2)
    return true
  }

  function startHeavy(): boolean {
    if (!host.commit('heavy')) return false
    enter('charge')
    state.kind = 'heavy'
    releaseWanted = false
    aim()
    host.animate(CHARGE_ANIM[host.weapon()], { duration: 0.34, hold: true })
    return true
  }

  function startDodge(style: DodgeStyle): boolean {
    if (!host.dodge(style)) return false
    enter('dodge')
    dodgeLength = DODGE_TIME[style]
    host.animate(style, { duration: dodgeLength + 0.12 })
    return true
  }

  /** May this command start now? Dodging interrupts more than attacking does. */
  function open(command: HeroCommand): boolean {
    const { phase, time } = state
    switch (phase) {
      case 'free':
        return true
      case 'attack':
      case 'spin': {
        const current = state.move
        if (!current) return true
        if (command === 'dodge') return state.struck && time >= current.hit + 0.06
        return time >= current.cancel
      }
      case 'charge':
        return command === 'dodge'
      case 'dodge':
        return command === 'dodge' ? time >= dodgeLength + 0.08 : time >= dodgeLength * 0.8
      case 'drink':
        return command === 'dodge' || time >= DRINK_TIME * 0.92
      case 'flinch':
        return command === 'dodge' ? time >= 0.2 : time >= FLINCH_TIME * 0.72
      case 'down':
        return command === 'dodge' ? time >= 0.82 : time >= KNOCKDOWN_TIME * 0.94
      case 'dive':
      case 'ended':
        return false
    }
  }

  function start(command: HeroCommand, context: HeroContext, style?: DodgeStyle): boolean {
    switch (command) {
      case 'light':
        return startLight(context, state.phase === 'dodge')
      case 'heavy':
        return context.grounded && startHeavy()
      case 'spin':
        if (!context.grounded || !host.canSpin()) return false
        enter('spin')
        state.move = SPIN_MOVE
        aim()
        host.animate(SPIN_MOVE.anim, { duration: SPIN_MOVE.total, hit: SPIN_MOVE.hit })
        host.swing?.('spin', 2, SPIN_MOVE.hit, 0)
        return true
      case 'drink':
        if (!context.grounded || !host.canDrink()) return false
        enter('drink')
        host.animate('drink', { duration: DRINK_TIME, hit: DRINK_HEAL_AT })
        return true
      case 'dodge':
        return context.grounded && startDodge(style ?? (context.moving ? 'roll' : 'backstep'))
    }
  }

  /** Remembers a press briefly, so a slightly early button still counts. */
  function press(command: HeroCommand, style?: DodgeStyle) {
    if (state.phase === 'ended') return
    queued = { command, style, time: command === 'dodge' ? BUFFER_TIME * 1.25 : BUFFER_TIME }
  }

  /**
   * Reacts to a blow. `share` is the damage as a part of the full health bar and
   * (fromX, fromZ) points from the hero to the attacker.
   */
  function hurt(share: number, fromX: number, fromZ: number): 'steady' | 'flinch' | 'down' {
    if (state.phase === 'ended' || state.phase === 'down') return 'steady'
    const heavy = share >= KNOCKDOWN_SHARE
    // A committed heavy or critical blow is not interrupted by small hits.
    const committed = state.phase === 'attack' && (state.kind === 'heavy' || state.kind === 'critical')
    if (committed && !heavy) return 'steady'
    queued = null
    const length = Math.hypot(fromX, fromZ)
    const awayX = length > 1e-6 ? -fromX / length : -dirX
    const awayZ = length > 1e-6 ? -fromZ / length : -dirZ
    if (length > 1e-6) {
      dirX = -awayX
      dirZ = -awayZ
    }
    if (heavy) {
      enter('down')
      host.animate('knockdown', { duration: KNOCKDOWN_TIME })
      host.push(awayX, awayZ, 3.1, 0.5)
      return 'down'
    }
    enter('flinch')
    host.animate('flinch', { duration: FLINCH_TIME })
    host.push(awayX, awayZ, 0.9, 0.24)
    return 'flinch'
  }

  /** A blocked blow slides the hero back without breaking the guard. */
  function brace(fromX: number, fromZ: number) {
    if (state.phase !== 'free') return
    host.animate('guardHit', { duration: 0.3 })
    host.push(-fromX, -fromZ, 0.75, 0.2)
  }

  function parried() {
    if (state.phase === 'ended') return
    enter('free')
    queued = null
    host.animate('parry', { duration: 0.62 })
  }

  function end(animation: string, duration: number) {
    enter('ended')
    queued = null
    host.animate(animation, { duration, hold: true })
  }

  function reset() {
    enter('free')
    queued = null
    releaseWanted = false
    airTime = 0
  }

  function update(dt: number, context: HeroContext) {
    if (!(dt > 0)) return
    state.time += dt
    airTime = context.grounded ? 0 : airTime + dt

    const current = state.move
    if ((state.phase === 'attack' || state.phase === 'spin') && current) {
      // Keep tracking the target until just before the blow lands.
      if (!state.struck && state.time < current.hit * 0.8) aim()
      if (!lunged && current.lunge !== 0 && state.time >= current.lungeAt) {
        lunged = true
        host.push(dirX * Math.sign(current.lunge), dirZ * Math.sign(current.lunge), Math.abs(current.lunge), current.lungeFor)
      }
      if (!state.struck && state.time >= current.hit) {
        state.struck = true
        if (state.phase === 'spin') host.spin()
        else host.strike(state.kind ?? 'light', state.step, state.charge, dirX, dirZ)
      }
      if (state.phase === 'attack' || state.phase === 'spin') {
        if (state.time >= current.total) enter('free')
      }
    } else if (state.phase === 'charge') {
      aim()
      state.charge = Math.max(0, Math.min(1, (state.time - CHARGE_MIN) / (CHARGE_FULL - CHARGE_MIN)))
      if (!context.heavyHeld) releaseWanted = true
      if ((releaseWanted && state.time >= CHARGE_MIN) || state.time >= CHARGE_LIMIT) {
        startMove('heavy', 2, state.charge)
      }
    } else if (state.phase === 'dive') {
      if (context.grounded) {
        startMove('plunge', 2)
      }
    } else if (state.phase === 'dodge') {
      if (state.time >= dodgeLength + 0.1) enter('free')
    } else if (state.phase === 'drink') {
      if (!healed && state.time >= DRINK_HEAL_AT) {
        healed = true
        host.drink()
      }
      if (state.time >= DRINK_TIME) enter('free')
    } else if (state.phase === 'flinch') {
      if (state.time >= FLINCH_TIME) enter('free')
    } else if (state.phase === 'down') {
      if (state.time >= KNOCKDOWN_TIME) enter('free')
    }

    if (queued) {
      const { command, style } = queued
      if (open(command) && start(command, context, style)) {
        queued = null
      } else {
        queued.time -= dt
        if (queued.time <= 0) queued = null
      }
    } else if (context.attackHeld && open('light')) {
      start('light', context)
    }
  }

  /** How the current action steers the movement motor. */
  function steering(): { moveScale: number; face: number | null; faceTime: number; plunge: boolean } {
    const { phase, time, move: current } = state
    const heading = Math.atan2(dirX, -dirZ)
    if ((phase === 'attack' || phase === 'spin') && current) {
      const recover = Math.max(0, Math.min(1, (time - current.cancel) / Math.max(0.05, current.total - current.cancel)))
      return {
        moveScale: current.move + (1 - current.move) * recover * recover,
        face: phase === 'attack' && time < current.hit + 0.1 ? heading : null,
        faceTime: 0.05,
        plunge: false,
      }
    }
    switch (phase) {
      case 'charge':
        // The blaster is aimed on the move; a heavy blow plants the feet.
        return {
          moveScale: host.weapon() === 'pulse_blaster' ? 0.9 : 0.24,
          face: heading,
          faceTime: 0.08,
          plunge: false,
        }
      case 'dive':
        return { moveScale: 0.15, face: heading, faceTime: 0.08, plunge: time > 0.12 }
      case 'drink':
        return { moveScale: 0.4, face: null, faceTime: 0.1, plunge: false }
      case 'flinch':
        return { moveScale: 0.25 * Math.max(0, time / FLINCH_TIME), face: null, faceTime: 0.1, plunge: false }
      case 'down':
      case 'ended':
        return { moveScale: 0, face: heading, faceTime: 0.12, plunge: false }
      default:
        return { moveScale: 1, face: null, faceTime: 0.1, plunge: false }
    }
  }

  return {
    state,
    press,
    hurt,
    brace,
    parried,
    end,
    reset,
    update,
    steering,
    /** True while the shield may be raised. */
    canGuard: () =>
      state.phase === 'free' ||
      ((state.phase === 'attack' || state.phase === 'spin') && !!state.move && state.time >= state.move.cancel) ||
      (state.phase === 'dodge' && state.time >= dodgeLength * 0.85),
    canJump: () => state.phase === 'free' || (state.phase === 'attack' && !!state.move && state.time >= state.move.cancel),
    /** Drops the rest of a recovery, for example when the shield goes up. */
    settle: () => {
      if (state.phase === 'attack' || state.phase === 'spin' || state.phase === 'dodge') enter('free')
    },
  }
}

export type HeroActions = ReturnType<typeof createHeroActions>

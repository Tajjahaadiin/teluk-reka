import { RISE_TIME } from './engine.ts'
import { COMBOS, CRACK, kingTime } from './kingSkills.ts'
import type { SoundName } from './sound/bank.ts'
import { createMixer, createStore, type Lasting, type Mixer, type Play, type Stock, type Store } from './sound/mixer.ts'
import { createMusic, type Mood } from './sound/music.ts'
import type { AttackKind, BossState, CombatEvent, Projectile, WeaponId } from './types.ts'

/**
 * Decides what is heard. Every sound is synthesised by a worker while the game
 * loads; this file picks the right one for each blow, step and menu, and places
 * it left or right, near or far. Without Web Audio the game simply stays silent.
 */

export type MenuSound = Extract<SoundName, `ui${string}` | 'lockOn' | 'grace'>
export type Ground = 'stone' | 'sand' | 'water'

export type SfxEvent =
  | CombatEvent
  | { type: 'swing'; kind: AttackKind | 'spin'; step: 0 | 1 | 2; weapon: WeaponId; hitIn: number }
  | { type: 'step'; ground: Ground; speed: number }
  | { type: 'leap' }
  | { type: 'land'; ground: Ground; speed: number }
  | { type: 'guard' }
  | { type: 'draw'; weapon: WeaponId }
  | { type: 'drink' }
  | { type: 'ready' }
  | { type: 'roar'; size: number }
  | { type: 'verdict'; scene: 'felled' | 'fallen' }
  | { type: 'menu'; sound: MenuSound }

/** What the sound has to know in every frame. */
export interface SoundFrame {
  mood: Mood
  map: number
  /** The duel goes on: nothing is paused and no menu is open. */
  running: boolean
  weapon: WeaponId
  /** How far the held attack is charged, 0 when there is none. */
  charge: number
  camera: { readonly x: number; readonly z: number }
  yaw: number
  boss: BossState
  /** Height of the boss. */
  size: number
  projectiles: readonly Projectile[]
}

export interface SfxController {
  readonly muted: boolean
  /** Opens the sound card, which can take a sixth of a second; best done behind the loader. */
  prepare(): void
  toggleMute(): boolean
  play(event: SfxEvent): void
  /** Call once per frame, also while menus are open. */
  follow(frame: SoundFrame): void
}

/** What the blows of the seven rulers leave behind; their shadows share it. */
const BLASTS: readonly SoundName[] = ['blastTide', 'blastBolt', 'blastMagma', 'blastPrism', 'blastReactor', 'blastGale', 'blastVoid']
const SHRILL = new Set([1, 3, 5])
/** The territories of the deep begin here; their rulers have sounds of their own. */
const DEEP = 14
const DEEP_BLASTS: readonly SoundName[] = ['blastSand', 'blastSting', 'blastMaw', 'blastCoral', 'blastOcean', 'blastKing']
const DEEP_SHRILL = new Set([15, 17])
const blastOf = (map: number): SoundName => (map >= DEEP ? DEEP_BLASTS[(map - DEEP) % DEEP_BLASTS.length] : BLASTS[map % BLASTS.length])
/** Special attacks in which the boss turns into a grinding wheel. */
const WHEELS = new Set<string>(['shell_spin', 'reactor_ricochet'])

/** A swing: its sound, where in it the air is loudest, and how fast and loud it is played. */
type Swing = readonly [SoundName, number, number, number]
const SWINGS: Record<Exclude<WeaponId, 'pulse_blaster'>, Record<AttackKind, readonly Swing[]>> = {
  fists: {
    light: [['swingFist', 0.118, 1.08, 1], ['swingFist', 0.118, 0.96, 1.1], ['swingFist', 0.118, 0.74, 1.5]],
    dash: [['thrust', 0.285, 1.15, 0.9]],
    heavy: [['swingHeavy', 0.265, 1.25, 0.85]],
    plunge: [['dive', 0.8, 2.2, 0.35]],
    critical: [['thrust', 0.285, 0.92, 1.2]],
  },
  pulse_spear: {
    light: [['swingSpear', 0.182, 1.04, 1], ['swingSpear', 0.182, 0.94, 1.05], ['swingHeavy', 0.265, 1, 1]],
    dash: [['thrust', 0.285, 1.02, 1.05]],
    heavy: [['thrust', 0.285, 0.86, 1.3]],
    plunge: [['dive', 0.8, 2, 0.4]],
    critical: [['thrust', 0.285, 0.82, 1.35]],
  },
  tide_blades: {
    light: [['swingSpear', 0.182, 1.42, 0.8], ['swingSpear', 0.182, 1.3, 0.85], ['swingSpear', 0.182, 1.1, 1.15]],
    dash: [['thrust', 0.285, 1.3, 0.9]],
    heavy: [['swingSpear', 0.182, 0.9, 1.3]],
    plunge: [['dive', 0.8, 2.3, 0.35]],
    critical: [['thrust', 0.285, 1.05, 1.2]],
  },
  abyss_sword: {
    light: [['swingHeavy', 0.265, 0.94, 1.1], ['swingHeavy', 0.265, 0.88, 1.15], ['swingHeavy', 0.265, 0.76, 1.35]],
    dash: [['swingHeavy', 0.265, 0.82, 1.25]],
    heavy: [['swingHeavy', 0.265, 0.7, 1.5]],
    plunge: [['dive', 0.8, 1.7, 0.45]],
    critical: [['thrust', 0.285, 0.74, 1.4]],
  },
  anchor_hammer: {
    light: [['swingHeavy', 0.265, 0.74, 1.2], ['swingHeavy', 0.265, 0.7, 1.25], ['swingHeavy', 0.265, 0.6, 1.5]],
    dash: [['swingHeavy', 0.265, 0.68, 1.35]],
    heavy: [['swingHeavy', 0.265, 0.56, 1.6]],
    plunge: [['dive', 0.8, 1.5, 0.5]],
    critical: [['swingHeavy', 0.265, 0.6, 1.5]],
  },
}
const HITS: Record<WeaponId, SoundName> = {
  fists: 'hitFist', pulse_spear: 'hitSpear', pulse_blaster: 'hitBolt', tide_blades: 'hitSpear', abyss_sword: 'hitCleave', anchor_hammer: 'hitAnchor',
}
const DRAWS: Record<WeaponId, readonly [speed: number, loud: number]> = {
  fists: [1.12, 0.75], pulse_spear: [0.94, 1], pulse_blaster: [1.26, 1], tide_blades: [1.4, 0.95], abyss_sword: [0.78, 1.1], anchor_hammer: [0.64, 1.15],
}
const STEPS: Record<Ground, SoundName> = { stone: 'stepStone', sand: 'stepSand', water: 'stepWater' }

const MUTED_KEY = 'teluk-reka:muted'
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

function remembered(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

function openContext(): AudioContext | null {
  const Context = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return null
  try {
    return new Context({ latencyHint: 'interactive', sampleRate: 44100 })
  } catch {
    try {
      return new Context()
    } catch {
      return null
    }
  }
}

/** Has every sound rendered in the background. */
function openWorkshop(store: Store) {
  try {
    const worker = new Worker(new URL('./sound/foundry.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Stock>) => store.add(data)
  } catch {
    // No worker, no sound; the duel does not need it.
  }
}

/** Turns what happens in the duel into sounds. Works on any mixing desk, so a test can listen in. */
function createConductor(mixer: Mixer) {
  const music = createMusic(mixer)
  let frame: SoundFrame | null = null
  let bossState = 'intro'
  let bossStep = 0
  let bossPhase = 1
  let newest = -1
  let beamLeft = 0
  /** Waves that belong to a sound of their own. */
  let skipWave = false
  let steps = 0
  let ready = false
  let holding: Lasting | null = null
  let grinding: Lasting | null = null
  let beam: Lasting | null = null
  let breath: Lasting | null = null
  /** Several rows of coral break out at once; one sound is enough. */
  let sprouted = false
  /** Blows of the king's string that were heard, and chains that were. */
  let blows = 0
  let snapped = false
  let sea: Lasting | null = null
  let wind: Lasting | null = null
  let storm: Lasting | null = null

  const map = () => frame?.map ?? 0
  const { play } = mixer

  /** The same sound, but from where it happens. */
  function there(name: SoundName, x: number, z: number, options: Play = {}) {
    if (!frame) return play(name, options)
    const dx = x - frame.camera.x
    const dz = z - frame.camera.z
    const distance = Math.hypot(dx, dz)
    const right = dx * Math.cos(frame.yaw) + dz * Math.sin(frame.yaw)
    play(name, {
      ...options,
      loud: (options.loud ?? 1) / (1 + Math.max(0, distance - 5) / 15),
      pan: (options.pan ?? 0) + (0.75 * right) / (distance + 2.5),
      echo: (options.echo ?? 1) * (1 + Math.min(1, distance / 22)),
    })
  }

  function fromBoss(name: SoundName, options: Play = {}) {
    if (frame) there(name, frame.boss.x, frame.boss.z, options)
  }

  /** Big bosses sound lower. */
  const depth = (size = frame?.size ?? 2.6) => clamp(Math.pow(2.5 / Math.max(1.2, size), 0.55), 0.7, 1.25)

  function roar(size: number, loud: number) {
    fromBoss((map() >= DEEP ? DEEP_SHRILL.has(map()) : SHRILL.has(map() % BLASTS.length)) ? 'roarShrill' : 'roarDeep', { loud, speed: depth(size), echo: 1.2 })
  }

  function swing({ kind, step, weapon, hitIn }: Extract<SfxEvent, { type: 'swing' }>) {
    if (kind === 'spin') {
      play('whirl', { loud: weapon === 'pulse_blaster' ? 0.7 : 1 })
      return
    }
    if (weapon === 'pulse_blaster') return
    const moves = SWINGS[weapon][kind]
    const [name, peak, speed, loud] = moves[Math.min(step, moves.length - 1)]
    // The air is loudest in the moment the blow lands.
    const fit = Math.max(speed, hitIn > 0.02 ? peak / hitIn : speed)
    play(name, { at: Math.max(0, hitIn - peak / fit), speed: Math.min(fit, speed * 1.9), loud })
  }

  function hit(event: Extract<CombatEvent, { type: 'hit' }>) {
    const loud = event.heavy ? 1.15 : 1
    there(HITS[frame?.weapon ?? 'fists'], event.x, event.z, { loud, speed: event.heavy ? 0.88 : 1 })
    if (event.execution) {
      there('execution', event.x, event.z)
      mixer.duck(0.75, 1.5)
    } else if (event.heavy) {
      there('weight', event.x, event.z)
    }
    if (event.crit && !event.execution) there('keen', event.x, event.z)
  }

  function wave(radius: number, x: number, z: number) {
    const { boss } = frame!
    const special = boss.attackKind === boss.config.uniqueSkill.id || boss.attackKind === 'sting_ring'
    // The knight's lance cuts the air, it does not strike the ground.
    if (boss.attackKind === 'lance_waltz') {
      there('swingHeavy', x, z, { loud: 1.5, speed: 1.12 })
      there('thrust', x, z, { at: 0.04, loud: 0.9, speed: 1.2 })
      return
    }
    if (boss.config.mind === 'king') {
      const all = radius > 4
      there('swingHeavy', x, z, { loud: all ? 1.7 : 1.4, speed: all ? 0.8 : 0.96 })
      there('thrust', x, z, { at: 0.03, loud: 0.9, speed: all ? 0.86 : 1.05 })
      return
    }
    // The king of the abyss leaves his place before he strikes.
    if (boss.state === 'telegraph') {
      there('warp', x, z)
      return
    }
    const wheel = WHEELS.has(boss.attackKind) && boss.state === 'execute'
    const size = clamp(radius / 5.2, 0.55, 1.2)
    there('slam', x, z, { loud: wheel ? 0.4 : size * (special ? 0.85 : 1), speed: clamp(Math.pow(5 / radius, 0.4), 0.82, 1.3) * depth() ** 0.5 })
    if (special) there(blastOf(map()), x, z, { loud: size * (wheel ? 0.35 : 0.8), speed: depth() ** 0.5 })
  }

  function happen(event: SfxEvent) {
    switch (event.type) {
      case 'swing':
        swing(event)
        break
      case 'hit':
        hit(event)
        break
      case 'muzzle':
        play(event.charged ? 'shotHeavy' : 'shot')
        break
      case 'ammoEmpty':
        play('dry')
        break
      case 'ready':
        play('ready')
        break
      case 'slash':
        if (event.spin) skipWave = true
        if (event.kind === 'plunge') {
          play('weight', { loud: 1.1, speed: 0.92 })
          play('land')
        }
        break

      case 'step': {
        const fast = clamp((event.speed - 2) / 5, 0, 1)
        play(STEPS[event.ground], { loud: 0.6 + 0.6 * fast, speed: 1.05 - 0.09 * fast, pan: steps % 2 ? 0.07 : -0.07 })
        steps += 1
        if (Math.random() < 0.3 + 0.4 * fast) play('gear', { loud: 0.6 + 0.5 * fast })
        break
      }
      case 'leap':
        play('leap')
        break
      case 'land':
        if (event.speed < 2.5) break
        play('land', { loud: clamp(event.speed / 8, 0.45, 1.3), speed: event.speed > 9 ? 0.86 : 1 })
        if (event.ground !== 'stone') play(STEPS[event.ground], { loud: 2 })
        break
      case 'dodgeDust':
        play(event.escape ? 'slip' : 'roll', { speed: event.escape ? 0.9 : 1 })
        if (!event.escape) play('gear', { at: 0.3 })
        break
      case 'perfectDodge':
        play('mercy')
        mixer.duck(0.55, 0.9)
        break
      case 'guard':
        play('guard')
        break
      case 'shieldBlock':
        play('block', { loud: clamp(0.75 + event.blocked / 60, 0.8, 1.2) })
        break
      case 'perfectParry':
        play('parry')
        mixer.duck(0.7, 1.1)
        skipWave = true
        break
      case 'draw':
        play('draw', { speed: DRAWS[event.weapon][0], loud: DRAWS[event.weapon][1] })
        break
      case 'drink':
        play('drink')
        break
      case 'heal':
        play('heal')
        break
      case 'playerHit':
        play('hurt', { loud: clamp(0.8 + event.damage / 60, 0.85, 1.35), speed: event.damage > 25 ? 0.9 : 1 })
        if (event.damage > 25) {
          mixer.daze(620, 1.1)
          mixer.duck(0.5, 1)
        }
        break

      case 'telegraph':
        // The boss draws its breath in `follow`, where the length of it is known.
        break
      case 'bossSkill':
        fromBoss('riser', { speed: 1.37 / Math.max(0.3, frame?.boss.telegraphDuration ?? 0.8), loud: 0.9 })
        break
      case 'shockwave':
        if (skipWave) skipWave = false
        else if (frame) wave(event.radius, event.x, event.z)
        break
      case 'impactBurst': {
        const size = clamp((event.radius ?? 4) / 4.6, 0.4, 1.15)
        there(blastOf(event.mapLevel - 1), event.x, event.z, { loud: size, speed: size > 0.8 ? 0.94 : 1.15 })
        if (size > 0.85) there('slam', event.x, event.z, { loud: 0.8 * size, speed: 0.95 })
        break
      }
      case 'beamSweep':
        if (event.active) beamLeft = 0.12
        break
      case 'skyBolt':
        there('bolt', event.x, event.z, { speed: 0.9 + Math.random() * 0.25 })
        break
      case 'blast':
        there(event.kind, event.x, event.z, { loud: event.kind === 'anchor' ? 1 : 0.85, speed: 0.94 + Math.random() * 0.12 })
        break
      case 'chainSnap':
        if (snapped) break
        snapped = true
        fromBoss('chain', { loud: 1.2 })
        break
      case 'bubble':
        there('breather', event.x, event.z, { loud: 1.1 })
        break
      case 'flood':
        play('blastOcean', { loud: 1.25, speed: 0.94 })
        play('surf', { loud: 1.1, speed: 1.2 })
        mixer.duck(0.45, 1.1)
        break
      case 'riposte':
        there('parry', event.x, event.z, { speed: 0.78, loud: 1.1 })
        there('stance', event.x, event.z, { loud: 0.6, speed: 1.2 })
        mixer.duck(0.6, 0.9)
        break
      case 'bossRise':
        fromBoss('groan', { speed: depth() * 0.8, echo: 1.3 })
        play('weight', { loud: 1.1, speed: 0.8 })
        mixer.duck(0.95, 1.4)
        break
      case 'spikes':
        if (sprouted) break
        sprouted = true
        fromBoss('coral')
        break
      case 'revive':
        play('mercy')
        play('grace', { at: 0.12, loud: 1.2 })
        mixer.daze(620, 0.8)
        mixer.duck(0.85, 1.8)
        break
      case 'staggerBreak':
        there('stance', event.x, event.z)
        fromBoss('groan', { at: 0.12, speed: depth(), loud: 0.9 })
        mixer.duck(0.8, 1.7)
        break
      case 'rangedDeflect':
        there('deflect', event.x, event.z)
        break
      case 'rangedShieldBreak':
        there('shatter', event.x, event.z)
        mixer.duck(0.5, 1)
        skipWave = true
        break
      case 'enrage':
        roar(frame?.size ?? 2.6, 1.15)
        fromBoss('riser', { speed: 1.6, loud: 0.7 })
        break
      case 'roar':
        roar(event.size, 1)
        break
      case 'victory':
        fromBoss('dying', { speed: depth(), echo: 1.2 })
        mixer.duck(0.9, 1.2)
        break
      case 'defeat':
        play('land', { at: 0.7, loud: 1.1, speed: 0.8 })
        break
      case 'verdict':
        play('gong', { speed: event.scene === 'felled' ? 1 : 0.8, loud: event.scene === 'felled' ? 1 : 0.9 })
        break
      case 'menu':
        play(event.sound, {}, true)
        break
      case 'cameraFx':
        break
    }
  }

  /** The first diver has more to say than all the others. */
  function watchKing(boss: BossState, kind: string) {
    if (boss.state !== bossState) {
      blows = 0
      if (boss.state === 'telegraph') {
        const length = Math.max(0.3, boss.telegraphDuration)
        if (kind === 'closing_sea' || kind === 'no_surface') fromBoss('maelstrom', { speed: 1.6 / length, loud: 1.1 })
        if (kind === 'lighthouse') fromBoss('riser', { speed: 1.37 / (length + 0.35) })
        if (kind === 'anchor_chains') fromBoss('chain', { loud: 0.45, speed: 0.7 })
        if (kind === 'riposte') play('guard', { speed: 0.7, loud: 1.2 })
        if (kind === 'sky_plunge') fromBoss('lunge', { at: length * 0.85, speed: 0.8, loud: 1.2 })
      } else if (boss.state === 'execute' && kind === 'drowned_shades') fromBoss('warp', { loud: 0.9 })
      return
    }
    if (boss.state !== 'execute') return
    const now = kingTime(boss)
    if (kind === 'king_combo') {
      const combo = COMBOS[boss.pattern] ?? COMBOS[0]
      while (blows < combo.length && now >= combo[blows].at) {
        if (combo[blows].kind === 'thrust') {
          fromBoss('lunge', { speed: 1.3, loud: 1.1 })
          fromBoss('thrust', { speed: 0.8, loud: 1.3 })
        }
        blows += 1
      }
      return
    }
    if (boss.subStep === bossStep) return
    const step = boss.subStep
    if (kind === 'trident_storm') {
      if (step === 1) fromBoss('launch', { loud: 1.2, speed: 0.7 })
      if (step === 5) there('dive', boss.targetX, boss.targetZ, { at: 0.36, speed: 1.9, loud: 0.8 })
      if (step === 6) fromBoss('deflect', { speed: 0.72, loud: 1.2 })
    }
    if (kind === 'drowned_shades') {
      const mark = boss.marks.at(-1)
      if (mark && now < 3.1) there('lure', mark.x, mark.z, { speed: 0.55, loud: 1.2 })
      fromBoss('lunge', { speed: 1.45, loud: 0.8 })
    }
    if (kind === 'sky_plunge') {
      if (step % 2 === 1) fromBoss('dive', { speed: 1.8 })
      else fromBoss('lunge', { at: 0.12, speed: 0.85, loud: 0.9 })
    }
  }

  /** What the boss does without an event of its own. */
  function watchBoss(now: SoundFrame) {
    const { boss } = now
    const kind = boss.attackKind
    if (boss.config.mind === 'king') watchKing(boss, kind)
    if (boss.state !== bossState) {
      if (boss.state === 'telegraph') {
        // The breath is over exactly when the blow comes.
        const length = Math.max(0.3, boss.telegraphDuration)
        fromBoss('windup', { speed: 0.8 / length, loud: kind === 'barrage' ? 0.8 : 1 })
        if (kind === 'vortex' || kind === 'maelstrom_orbit') fromBoss('maelstrom', { speed: kind === 'vortex' ? 1.35 : 1.05 })
        if (kind === 'maw_devour') fromBoss('maelstrom', { speed: 2.4 / length, loud: 1.2 })
        if (kind === 'sand_ambush') fromBoss('quake', { loud: 0.7, speed: 1.1 })
        if (kind === 'storm_rain') fromBoss('maelstrom', { speed: 1.5, loud: 0.8 })
        if (kind === 'tide_call') fromBoss('surf', { loud: 0.7, speed: 1.15 })
        if (kind === 'divebomb') {
          fromBoss('lunge', { loud: 0.55, speed: 1.2 })
          fromBoss('dive', { at: Math.max(0, length + 0.2 - 0.8) })
        }
      } else if (boss.state === 'execute') {
        if (kind === 'dash' || kind === 'blitz') fromBoss('lunge', { speed: kind === 'blitz' ? 1.3 : 1 })
        if (kind === 'quake' || kind === 'magma_fissure') fromBoss('quake', { loud: 0.85 })
      }
      bossState = boss.state
      bossStep = boss.subStep
    } else if (boss.state === 'execute' && boss.subStep !== bossStep) {
      bossStep = boss.subStep
      if (kind === 'blitz' || kind === 'maelstrom_orbit') fromBoss('lunge', { speed: 1.25, loud: 1.1 })
      if (kind === 'thunder_iaijutsu') {
        fromBoss('lunge', { speed: 1.4 })
        if (bossStep === 2) fromBoss('thunder')
      }
      if (kind === 'crescent_strafe') {
        if (bossStep < 5) fromBoss('swingHeavy', { loud: 1.2, speed: 1.15 })
        else fromBoss('dive', { speed: 1.35 })
      }
      if (kind === 'abyssal_blink_slam' && bossStep === 1) fromBoss('warp')
      // The odd beats of the hunt lock onto the hero; the breach follows half a second later.
      if (kind === 'sand_ambush' && bossStep % 2 === 1) fromBoss('lunge', { at: 0.28, speed: 1.1, loud: 1.1 })
      if (kind === 'jaw_snap' && bossStep % 2 === 1) fromBoss('bite', { loud: bossStep === 5 ? 1.25 : 1, speed: bossStep === 5 ? 0.86 : 1 })
      if (kind === 'maw_devour') fromBoss('bite', { loud: 1.35, speed: 0.72 })
      if (kind === 'lance_waltz') {
        if (bossStep === 5) fromBoss('lunge', { speed: 1.4, loud: 1.2 })
        if (bossStep === 6) fromBoss('dive', { speed: 1.12 })
      }
    }

    let launched = 0
    let lures = 0
    let tides = 0
    for (const shot of now.projectiles) {
      if (shot.fromPlayer || shot.id <= newest) continue
      newest = Math.max(newest, shot.id)
      if (shot.behavior === 'tide_ring') tides += 1
      else if (shot.behavior === 'homing' && kind === 'lure_swarm') lures += 1
      // Bolts are heard when they strike, and the breath is one long sound.
      else if (shot.behavior !== 'sky_bolt' && shot.behavior !== 'breath' && shot.behavior !== 'anchor') launched += 1
    }
    if (tides > 0) fromBoss('surf')
    if (lures > 0) fromBoss('lure')
    if (launched > 0) {
      fromBoss('launch', { loud: clamp(0.6 + launched * 0.07, 0.65, 1.15) })
      if (launched > 2) fromBoss('launch', { at: 0.05, loud: 0.6, speed: 0.86 })
    }
  }

  function keep(current: Lasting | null, name: SoundName, wanted: boolean, loud: number, speed: number, pan = 0): Lasting | null {
    if (wanted) {
      current ??= mixer.last(name)
      current?.set(loud, speed, pan)
      return current
    }
    current?.end(0.22)
    return null
  }

  function follow(now: SoundFrame, dt: number) {
    const first = frame === null
    frame = now
    const { boss, running, charge } = now
    // A new opponent, or the same one from the start.
    if (first || boss.state === 'intro') {
      bossState = boss.state
      newest = now.projectiles.reduce((most, shot) => Math.max(most, shot.id), newest)
    }
    if (running) watchBoss(now)
    skipWave = false
    sprouted = snapped = false

    const fighting = running && now.mood === 'duel'
    holding = keep(holding, 'holding', fighting && charge > 0.02, 0.35 + charge * 0.9, 0.8 + charge * 0.7)
    if (!fighting || charge < 0.05) ready = false
    else if (charge >= 1 && !ready) {
      ready = true
      play('ready')
    }
    grinding = keep(grinding, 'grinding', fighting && boss.state === 'execute' && WHEELS.has(boss.attackKind), 1, 0.9 + 0.2 * depth())
    beamLeft = Math.max(0, beamLeft - dt)
    beam = keep(beam, 'beam', fighting && beamLeft > 0, 1, 1)

    breath = keep(breath, 'breath', fighting && boss.state === 'execute' && boss.attackKind === 'dragon_breath', 1.1, 0.95)

    // The place itself: calm water at first, a storm once the boss rages.
    const wild = now.mood === 'duel' && boss.phase === 2 ? 1 : now.map === DEEP + 1 ? 0.75 : now.map >= 7 ? 0.4 : 0
    const calm = now.mood === 'title' ? 1 : 0.8
    sea ??= mixer.last('sea', true)
    sea?.set(calm * (1 - 0.35 * wild))
    wind ??= mixer.last('wind', true)
    wind?.set(calm * (1 - 0.6 * wild))
    storm ??= wild > 0 ? mixer.last('storm', true) : null
    storm?.set(wild)

    if (now.mood !== 'title') bossPhase = boss.phase
    else bossPhase = 1
    // Between two lives there is only a heartbeat.
    const still = now.mood === 'duel' && boss.state === 'rise' && boss.stateTimer > RISE_TIME - CRACK
    music.follow(still ? 'hush' : now.mood, now.map + (now.mood !== 'title' && boss.risen ? 1 : 0), bossPhase as 1 | 2)
    music.update()
    mixer.veil(!running && (now.mood === 'duel' || now.mood === 'arrival') && boss.state !== 'dead')
  }

  return { play: happen, follow }
}

export function createSfx(): SfxController {
  const store = createStore()
  let muted = remembered()
  let context: AudioContext | null = null
  let mixer: Mixer | null = null
  let conductor: ReturnType<typeof createConductor> | null = null
  let last = 0
  if (typeof Worker !== 'undefined' && typeof AudioBuffer !== 'undefined') openWorkshop(store)

  function prepare() {
    if (muted || context) return
    context = openContext()
    if (!context) return
    mixer = createMixer(context, store)
    conductor = createConductor(mixer)
  }

  /** Browsers only let a page make sound after a key or a click. */
  function wake() {
    if (muted || document.hidden || context?.state === 'running') return
    prepare()
    void context?.resume().catch(() => {})
  }
  for (const gesture of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(gesture, wake, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void context?.suspend().catch(() => {})
    else if (context) wake()
  })

  return {
    get muted() {
      return muted
    },
    prepare,
    toggleMute() {
      muted = !muted
      try {
        localStorage.setItem(MUTED_KEY, muted ? '1' : '0')
      } catch {
        // Private windows forget it; the switch still works.
      }
      if (muted) {
        mixer?.volume(0)
        setTimeout(() => {
          if (muted) void context?.suspend().catch(() => {})
        }, 260)
      } else {
        wake()
        mixer?.volume(1)
      }
      return muted
    },
    play(event) {
      if (!muted && context?.state === 'running') conductor?.play(event)
    },
    follow(frame) {
      const now = performance.now()
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!muted && context?.state === 'running') conductor?.follow(frame, dt)
    },
  }
}

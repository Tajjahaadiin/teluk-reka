export type WeaponId = 'fists' | 'pulse_spear' | 'pulse_blaster'

/** How a weapon is used: combo blow, running blow, held blow, blow from a jump, blow on a staggered boss. */
export type AttackKind = 'light' | 'dash' | 'heavy' | 'plunge' | 'critical'

export type BossId =
  | 'badorg'
  | 'koiorg'
  | 'keporg'
  | 'storg'
  | 'penyorg'
  | 'mantorg'
  | 'gurtorg'
  | 'rage_badorg'
  | 'rage_koiorg'
  | 'rage_keporg'
  | 'rage_storg'
  | 'rage_penyorg'
  | 'rage_mantorg'
  | 'rage_gurtorg'

export type BossUniqueSkillId =
  | 'vortex'
  | 'blitz'
  | 'quake'
  | 'nova'
  | 'shell_spin'
  | 'divebomb'
  | 'cataclysm'
  | 'maelstrom_orbit'
  | 'thunder_iaijutsu'
  | 'magma_fissure'
  | 'prism_laser_sweep'
  | 'reactor_ricochet'
  | 'crescent_strafe'
  | 'abyssal_blink_slam'

export type ProjectileShape = 'orb' | 'blade' | 'crystal' | 'bolt' | 'rock' | 'spear' | 'hex'

export type ProjectileBehavior = 'standard' | 'prism_split_3' | 'hex_ring_burst' | 'delayed_crescent_bomb'

export type TelegraphShape = 'circle' | 'donut_ring' | 'line_lane' | 'cross_x' | 'cone_sector' | 'hex_zone'

export type ShaderKind = 'swirl' | 'beam' | 'fissure' | 'fresnel'

export interface CameraFeedbackEvent {
  readonly shake?: number
  readonly axisBias?: 'radial' | 'vertical' | 'lateral'
  readonly hitStopMs?: number
  readonly fovKick?: number
  readonly verticalDip?: number
  readonly vignetteHex?: number
}

export interface MapArenaTheme {
  readonly mapLevel: number
  readonly skyTop: number
  readonly skyHorizon: number
  readonly fogColor: number
  readonly seaColor: number
  readonly ringEmissive: number
  readonly torchColor: number
  readonly ambientParticleMode: 'spray' | 'gold_petals' | 'ash' | 'prism_up' | 'steam' | 'mist' | 'embers'
}

export type BossAttackKind = 'dash' | 'slam' | 'barrage' | BossUniqueSkillId

export type BossAIState = 'intro' | 'chase' | 'telegraph' | 'execute' | 'recover' | 'staggered' | 'dead'

export type RankGrade = 'S' | 'A' | 'B' | 'C'

export type RelicId =
  | 'badorg_core'
  | 'koiorg_fin'
  | 'keporg_claw'
  | 'storg_prism'
  | 'penyorg_shell'
  | 'mantorg_wing'
  | 'gurtorg_crown'
  | 'rage_badorg_core'
  | 'rage_koiorg_fin'
  | 'rage_keporg_claw'
  | 'rage_storg_prism'
  | 'rage_penyorg_shell'
  | 'rage_mantorg_wing'
  | 'rage_gurtorg_crown'

export type CosmeticSlot = 'head' | 'back' | 'emblem' | 'aura'

export type CosmeticId =
  | 'badorg_crest'
  | 'koiorg_ribbons'
  | 'keporg_pauldron'
  | 'storg_prism_stars'
  | 'penyorg_shell'
  | 'mantorg_night_wings'
  | 'gurtorg_royal_crown'
  | 'rage_badorg_turbine'
  | 'rage_koiorg_kabuto'
  | 'rage_keporg_magma_guard'
  | 'rage_storg_halo'
  | 'rage_penyorg_reactor'
  | 'rage_mantorg_eclipse_wings'
  | 'rage_gurtorg_overlord_set'

export interface CosmeticBuff {
  readonly moveSpeedPct?: number
  readonly meleeDmgPct?: number
  readonly blasterDmgPct?: number
  readonly staggerPct?: number
  readonly maxHpBonus?: number
  readonly staminaRegenPct?: number
  readonly parryWindowSec?: number
  readonly spinCdPct?: number
}

export interface CosmeticItem {
  readonly id: CosmeticId
  readonly mapIndex: number
  readonly slot: CosmeticSlot
  readonly name: string
  readonly tier: 'normal' | 'rage'
  readonly colorHex: string
  readonly buffLabel: string
  readonly buff: CosmeticBuff
}

export type EquippedCosmetics = Partial<Record<CosmeticSlot, CosmeticId>>

export type WeaponSkinId =
  | 'skin_badorg_fists'
  | 'skin_koiorg_spear'
  | 'skin_keporg_fists'
  | 'skin_storg_blaster'
  | 'skin_penyorg_spear'
  | 'skin_mantorg_blaster'
  | 'skin_gurtorg_spear'
  | 'skin_rage_badorg_fists'
  | 'skin_rage_koiorg_spear'
  | 'skin_rage_keporg_fists'
  | 'skin_rage_storg_blaster'
  | 'skin_rage_penyorg_blaster'
  | 'skin_rage_mantorg_spear'
  | 'skin_rage_gurtorg_spear'

export interface WeaponSkinItem {
  readonly id: WeaponSkinId
  readonly mapIndex: number
  readonly weapon: WeaponId
  readonly name: string
  readonly tier: 'normal' | 'rage'
  readonly primaryColor: number
  readonly accentColor: number
  readonly trimColor: number
  readonly colorHex: string
  readonly desc: string
}

export type EquippedWeaponSkins = Partial<Record<WeaponId, WeaponSkinId>>

export interface RelicDef {
  readonly id: RelicId
  readonly name: string
  readonly effect: string
  readonly color: number
}

export interface WeaponDef {
  readonly id: WeaponId
  readonly name: string
  readonly slot: 1 | 2 | 3
  readonly damage: number
  readonly range: number
  readonly cooldown: number
  readonly staminaCost: number
  readonly ranged: boolean
  readonly slashColor: number
  readonly knockback: number
}

export interface BossConfig {
  readonly mapIndex: number // 0..13
  readonly id: BossId
  readonly isRage?: boolean
  readonly name: string
  readonly title: string
  readonly lore: string
  readonly maxHp: number
  readonly maxStagger: number
  readonly turnRate: number
  readonly targetTime: number
  readonly speed: number
  readonly scale: number
  readonly radius: number
  readonly heightOffset: number
  readonly dashDamage: number
  readonly slamDamage: number
  readonly slamRadius: number
  readonly barrageDamage: number
  readonly barrageCount: number
  readonly accentColor: number
  readonly skyColor: number
  readonly fogColor: number
  readonly sunColor: number
  readonly sunIntensity: number
  readonly poses: {
    readonly idle: string
    readonly move: string
    readonly attack: string
    readonly enraged: string
  }
  readonly uniqueSkill: {
    readonly id: BossUniqueSkillId
    readonly name: string
    readonly damage: number
    readonly radius: number
    readonly color: number
  }
  readonly relic: RelicDef
  readonly phase1Attacks: readonly BossAttackKind[]
  readonly phase2Attacks: readonly BossAttackKind[]
}

export interface BossState {
  readonly config: BossConfig
  x: number
  y: number
  z: number
  vx: number
  vz: number
  yaw: number
  hp: number
  readonly maxHp: number
  stagger: number
  readonly maxStagger: number
  staggerDecayDelay: number
  phase: 1 | 2
  state: BossAIState
  stateTimer: number
  attackKind: BossAttackKind
  attackDirX: number
  attackDirZ: number
  telegraphDuration: number
  telegraphProgress: number // 0..1
  attackExecuted: boolean
  subStep: number
  subTimer: number
  targetX: number
  targetZ: number
  airLift: number
  spinSpeed: number
  armored: boolean
  rangedShield: boolean
  hitFlash: number
  enrageFlash: number
}

export interface Projectile {
  readonly id: number
  readonly fromPlayer: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  damage: number
  life: number
  radius: number
  color: number
  shape?: ProjectileShape
  trailColor?: number
  spinSpeed?: number
  behavior?: ProjectileBehavior
  detonateAt?: number
}

export type CombatEvent =
  | { type: 'slash'; x: number; y: number; z: number; yaw: number; comboStep: 0 | 1 | 2; spin?: boolean; color: number; range: number; kind?: AttackKind; charge?: number }
  | { type: 'hit'; x: number; y: number; z: number; damage: number; crit: boolean; execution?: boolean; color: number; dirX?: number; dirZ?: number; heavy?: boolean }
  | { type: 'muzzle'; x: number; y: number; z: number; color: number; charged?: boolean }
  | { type: 'shockwave'; x: number; y: number; z: number; radius: number; color: number }
  | { type: 'staggerBreak'; x: number; y: number; z: number; bossName: string }
  | { type: 'dodgeDust'; x: number; y: number; z: number; escape?: boolean }
  | { type: 'perfectDodge'; x: number; y: number; z: number }
  | { type: 'shieldBlock'; x: number; y: number; z: number; blocked: number }
  | { type: 'perfectParry'; x: number; y: number; z: number }
  | { type: 'rangedDeflect'; x: number; y: number; z: number; damage: number }
  | { type: 'rangedShieldBreak'; x: number; y: number; z: number; bossName: string }
  | { type: 'ammoEmpty'; x: number; y: number; z: number }
  | { type: 'bossSkill'; bossName: string; skillId: BossUniqueSkillId; skillName: string; color: number }
  | {
      type: 'telegraph'
      shape: TelegraphShape
      x: number
      z: number
      rotY?: number
      radius?: number
      innerRadius?: number
      length?: number
      width?: number
      angle?: number
      duration: number
      color: number
      shaderKind?: ShaderKind
    }
  | { type: 'cameraFx'; fx: CameraFeedbackEvent }
  | { type: 'impactBurst'; mapLevel: number; x: number; y: number; z: number; color: number; radius?: number }
  | { type: 'beamSweep'; x: number; y: number; z: number; angle: number; length: number; color: number; active: boolean }
  | { type: 'heal'; x: number; y: number; z: number; amount: number }
  | { type: 'enrage'; x: number; y: number; z: number; bossName: string; color: number }
  | { type: 'playerHit'; x: number; y: number; z: number; damage: number }
  | {
      type: 'victory'
      mapIndex: number
      bossName: string
      clearTime: number
      rank: RankGrade
      relicName: string
      unlockedCosmeticId?: CosmeticId
      droppedWeaponSkinId?: WeaponSkinId | null
    }
  | { type: 'defeat'; mapIndex: number; bossName: string }

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: {
    id: 'fists',
    name: 'Tinju Energi',
    slot: 1,
    damage: 20,
    range: 2.9,
    cooldown: 0.34,
    staminaCost: 7,
    ranged: false,
    slashColor: 0xffd166,
    knockback: 1.4,
  },
  pulse_spear: {
    id: 'pulse_spear',
    name: 'Tombak Pulsa',
    slot: 2,
    damage: 32,
    range: 3.9,
    cooldown: 0.44,
    staminaCost: 11,
    ranged: false,
    slashColor: 0x4de8d0,
    knockback: 2.1,
  },
  pulse_blaster: {
    id: 'pulse_blaster',
    name: 'Blaster Pulsa',
    slot: 3,
    damage: 24,
    range: 24,
    cooldown: 0.42,
    staminaCost: 9,
    ranged: true,
    slashColor: 0x57d6ff,
    knockback: 0.4,
  },
}

export const SPIN_SKILL = {
  name: 'Putar 360°',
  damage: 54,
  range: 4.1,
  cooldown: 4.5,
  staminaCost: 22,
  knockback: 3.6,
  color: 0x3ef2d6,
} as const

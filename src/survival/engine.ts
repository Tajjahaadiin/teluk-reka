import { OUT_OF_REACH, TIDE_HEIGHT, TIDE_SPEED, TIDE_WIDTH, abyssSkill } from './abyssSkills.ts'
import { arenaHeight, arenaWalkable, clampToArena } from './arena.ts'
import { BOSS_ROSTER, furthestMap, getBossConfig, prizeOpen } from './bosses.ts'
import {
  computeCosmeticBuffTotals,
  getCosmeticById,
  getCosmeticByMap,
  getWeaponSkinById,
  getWeaponSkinByMap,
} from './cosmetics.ts'
import { ANSWER_FROM, MINE_GRAVITY, MINE_WARNING, kingChoice, kingRemembers, kingRest } from './kingSkills.ts'
import type { SkillStage } from './skillKit.ts'
import {
  SPIN_SKILL,
  WEAPONS,
  type AttackKind,
  type BossAttackKind,
  type BossConfig,
  type BossId,
  type BossState,
  type CombatEvent,
  type CosmeticBuff,
  type CosmeticId,
  type EquippedCosmetics,
  type EquippedWeaponSkins,
  type Projectile,
  type ProjectileBehavior,
  type ProjectileShape,
  type RankGrade,
  type RelicId,
  type WeaponId,
  type WeaponSkinId,
} from './types.ts'

export const CONQUEST_STORAGE_KEY = 'teluk-reka:conquest:v1'

const PLAYER_MAX_HP = 120
const PLAYER_MAX_STAMINA = 100
const PLAYER_MAX_POTIONS = 3
const HEAL_AMOUNT = 45
const DODGE_STAMINA_COST = 16
const DODGE_INVULN_DURATION = 0.42
const PARRY_WINDOW = 0.24
const SHIELD_DRAIN_PER_SEC = 7
const SHIELD_BLOCK_STAMINA = 14
const SHIELD_MITIGATION = 0.8
const PARRY_COUNTER_DAMAGE = 35
const HURT_INVULN_DURATION = 0.38
const STAMINA_REGEN_PER_SEC = 28
const STAMINA_SPRINT_DRAIN = 13
const COMBO_WINDOW = 0.95
const BLASTER_PROJ_SPEED = 28
const BLASTER_PROJ_LIFE = 1.1
const BLASTER_PROJ_RADIUS = 0.35
const BLASTER_CHARGED_RADIUS = 0.52
const BLASTER_CHARGED_COLOR = 0xffe066
const BARRAGE_PROJ_SPEED = 15.5
const BARRAGE_PROJ_LIFE = 2.0
const BARRAGE_PROJ_RADIUS = 0.4
const PLAYER_HIT_RADIUS = 0.55
// Bosses are heavy: a blow shoves them only part of the weapon's knockback.
const BOSS_KNOCKBACK_SCALE = 0.4
// Stamina comes back slowly for a moment after committing to an attack.
const STAMINA_HOLD = 0.4
const STAMINA_HOLD_REGEN = 0.3
const CHARGED_SHOT_AMMO = 3
/** Seconds a boss with a second life lies still before it stands again, and is out of reach. */
export const RISE_TIME = 3.8
const RISE_FROM = 1.3
const RISE_FLASKS = 2
/** A mine struck at the right moment flies back; one that is shot goes off where it lies. */
const MINE_RETURN = 60
const HEART_HEAL = 25

/** Attack kinds next to the light combo; stamina, damage and reach are relative to the weapon. */
const ATTACK_PROFILES: Record<Exclude<AttackKind, 'light'>, {
  stamina: number
  damage: number
  stagger: number
  reach: number
  hitStop: number
}> = {
  dash: { stamina: 1.25, damage: 1.25, stagger: 15, reach: 0.35, hitStop: 0.045 },
  heavy: { stamina: 1.9, damage: 1.7, stagger: 26, reach: 0.5, hitStop: 0.07 },
  plunge: { stamina: 1.5, damage: 1.5, stagger: 26, reach: 0.1, hitStop: 0.065 },
  critical: { stamina: 1, damage: 1.35, stagger: 0, reach: 0.9, hitStop: 0.09 },
}

export interface AttackOptions {
  kind?: AttackKind
  /** 0..1 hold time of a heavy attack. */
  charge?: number
  /** Combo step shown by the animation; keeps the blow in step with it. */
  step?: 0 | 1 | 2
  /** The caller paid with `commitAttack` and paces the blows itself. */
  committed?: boolean
}

const RANK_ORDER: Record<RankGrade, number> = { S: 4, A: 3, B: 2, C: 1 }

function bossProjectileShape(id: BossId): ProjectileShape {
  switch (id) {
    case 'badorg':
    case 'gurtorg':
      return 'orb'
    case 'koiorg':
    case 'rage_badorg':
    case 'rage_mantorg':
      return 'blade'
    case 'keporg':
    case 'rage_keporg':
      return 'rock'
    case 'storg':
    case 'rage_storg':
      return 'crystal'
    case 'penyorg':
    case 'rage_penyorg':
      return 'hex'
    case 'mantorg':
    case 'rage_gurtorg':
      return 'spear'
    case 'rage_koiorg':
    case 'uborg':
      return 'bolt'
    case 'hiorg':
      return 'blade'
    case 'lentorg':
    case 'nagorg':
      return 'orb'
    case 'kudorg':
    case 'samorg':
      return 'spear'
  }
}

function pointToSegmentDistSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax
  const vz = bz - az
  const lenSq = vx * vx + vz * vz
  if (lenSq < 1e-6) return (px - ax) ** 2 + (pz - az) ** 2
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq))
  const cx = ax + vx * t
  const cz = az + vz * t
  return (px - cx) ** 2 + (pz - cz) ** 2
}

function dampAngle(current: number, target: number, rate: number, dt: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current))
  return current + diff * Math.min(1, rate * dt)
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function getStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) return explicit
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function clampMapIndex(mapIndex: number): number {
  const n = Number.isFinite(mapIndex) ? Math.floor(mapIndex) : 0
  return Math.max(0, Math.min(BOSS_ROSTER.length - 1, n))
}

function makeBossState(mapIndex: number): BossState {
  const config = getBossConfig(mapIndex)
  const x = 0
  const z = -10
  return {
    config,
    x,
    y: arenaHeight(x, z) + config.heightOffset,
    z,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: config.maxHp,
    maxHp: config.maxHp,
    stagger: 0,
    maxStagger: config.maxStagger,
    staggerDecayDelay: 0,
    phase: 1,
    state: 'intro',
    stateTimer: 1.1,
    attackKind: config.phase1Attacks[0] ?? 'dash',
    attackDirX: 0,
    attackDirZ: 1,
    telegraphDuration: 0,
    telegraphProgress: 0,
    attackExecuted: false,
    subStep: 0,
    subTimer: 0,
    targetX: 0,
    targetZ: 0,
    airLift: 0,
    spinSpeed: 0,
    armored: false,
    rangedShield: false,
    hitFlash: 0,
    enrageFlash: 0,
    risen: false,
    fury: 1,
    stance: false,
    veiled: false,
    marks: [],
    pattern: 0,
    chain: 0,
    next: null,
    recent: [],
    parried: 0,
  }
}

/** Ends whatever the boss was doing and puts it back on its feet. */
function settle(boss: BossState): void {
  boss.telegraphProgress = 0
  boss.armored = false
  boss.spinSpeed = 0
  boss.airLift = 0
  boss.stance = false
  boss.veiled = false
  boss.marks = []
  boss.next = null
  boss.y = arenaHeight(boss.x, boss.z) + boss.config.heightOffset
}

export interface DuelStats {
  damageTaken: number
  perfectParries: number
  perfectDodges: number
  staggerBreaks: number
}

export interface CombatState {
  mapIndex: number
  unlockedMaps: number
  clearedMaps: number[]
  unlockedRelics: RelicId[]
  equippedCosmetics: EquippedCosmetics
  unlockedWeaponSkins: WeaponSkinId[]
  equippedWeaponSkins: EquippedWeaponSkins
  mapClears: Record<number, number>
  lastDroppedWeaponSkin: WeaponSkinId | null
  bestTimes: Record<number, number>
  bestRanks: Record<number, RankGrade>
  lastRank: RankGrade | null
  duelStats: DuelStats
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  potions: number
  maxPotions: number
  blasterAmmo: number
  maxBlasterAmmo: number
  equippedWeapon: WeaponId
  attackCooldown: number
  spinCooldown: number
  comboStep: 0 | 1 | 2
  comboTimer: number
  invulnTimer: number
  shielding: boolean
  parryTimer: number
  elapsedTime: number
  status: 'fighting' | 'victory' | 'defeat'
  boss: BossState
  projectiles: Projectile[]
}

export function createCombatEngine(options?: {
  storage?: StorageLike | null
  mapIndex?: number
  rng?: () => number
}) {
  const storage = getStorage(options?.storage)
  const rng = options?.rng ?? Math.random
  const initialMap = clampMapIndex(options?.mapIndex ?? 0)

  let nextProjectileId = 1
  let attackCounter = 0
  let blasterShotCount = 0
  let consecutiveRangedHits = 0
  let kiteTimer = 0
  const chargedProjectileIds = new Set<number>()
  let perfectDodgeUsed = false
  let hurtInvulnTimer = 0
  let staminaHold = 0
  /** The pearl of the dragon brings the hero back once in every duel. */
  let revived = false
  /** For a moment after a drink the king knows that the hero has a hand full. */
  let drank = 0

  const state: CombatState = {
    mapIndex: initialMap,
    unlockedMaps: 1,
    clearedMaps: [],
    unlockedRelics: [],
    equippedCosmetics: {},
    unlockedWeaponSkins: [],
    equippedWeaponSkins: {},
    mapClears: {},
    lastDroppedWeaponSkin: null,
    bestTimes: {},
    bestRanks: {},
    lastRank: null,
    duelStats: { damageTaken: 0, perfectParries: 0, perfectDodges: 0, staggerBreaks: 0 },
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    stamina: PLAYER_MAX_STAMINA,
    maxStamina: PLAYER_MAX_STAMINA,
    potions: PLAYER_MAX_POTIONS,
    maxPotions: PLAYER_MAX_POTIONS,
    blasterAmmo: 6,
    maxBlasterAmmo: 6,
    equippedWeapon: 'pulse_spear',
    attackCooldown: 0,
    spinCooldown: 0,
    comboStep: 0,
    comboTimer: 0,
    invulnTimer: 0,
    shielding: false,
    parryTimer: 0,
    elapsedTime: 0,
    status: 'fighting',
    boss: makeBossState(initialMap),
    projectiles: [],
  }

  function hasRelic(id: RelicId): boolean {
    return state.unlockedRelics.includes(id)
  }

  function getCosmeticBuffs(): Required<CosmeticBuff> {
    return computeCosmeticBuffTotals(state.equippedCosmetics)
  }

  function syncRelics(): void {
    const relics: RelicId[] = []
    for (const cfg of BOSS_ROSTER) {
      if (state.clearedMaps.includes(cfg.mapIndex)) {
        relics.push(cfg.relic.id)
      }
    }
    state.unlockedRelics = relics
    const buffs = getCosmeticBuffs()
    const bonusHp = (hasRelic('penyorg_shell') ? 30 : 0) + (hasRelic('rage_penyorg_shell') ? 45 : 0) + buffs.maxHpBonus
    state.maxHp = PLAYER_MAX_HP + bonusHp
    state.hp = Math.min(state.hp, state.maxHp)
    const bonusPotions = (hasRelic('gurtorg_crown') ? 1 : 0) + (hasRelic('rage_gurtorg_crown') ? 1 : 0)
    state.maxPotions = PLAYER_MAX_POTIONS + bonusPotions
    state.potions = Math.min(state.potions, state.maxPotions)
  }

  function isCosmeticUnlocked(mapIndex: number): boolean {
    return prizeOpen(mapIndex, state.clearedMaps, state.unlockedMaps)
  }

  function equipCosmetic(id: CosmeticId): boolean {
    const item = getCosmeticById(id)
    if (!item || !isCosmeticUnlocked(item.mapIndex)) return false
    if (state.equippedCosmetics[item.slot] === id) {
      delete state.equippedCosmetics[item.slot]
    } else {
      state.equippedCosmetics[item.slot] = id
    }
    syncRelics()
    save()
    return true
  }

  function unequipAllCosmetics(): void {
    state.equippedCosmetics = {}
    syncRelics()
    save()
  }

  function equipWeaponSkin(id: WeaponSkinId): boolean {
    const skin = getWeaponSkinById(id)
    if (!skin || !state.unlockedWeaponSkins.includes(id)) return false
    if (state.equippedWeaponSkins[skin.weapon] === id) {
      delete state.equippedWeaponSkins[skin.weapon]
    } else {
      state.equippedWeaponSkins[skin.weapon] = id
    }
    save()
    return true
  }

  function unequipAllWeaponSkins(): void {
    state.equippedWeaponSkins = {}
    save()
  }

  function save(): void {
    if (!storage) return
    try {
      storage.setItem(
        CONQUEST_STORAGE_KEY,
        JSON.stringify({
          unlockedMaps: state.unlockedMaps,
          clearedMaps: state.clearedMaps,
          bestTimes: state.bestTimes,
          bestRanks: state.bestRanks,
          equippedCosmetics: state.equippedCosmetics,
          unlockedWeaponSkins: state.unlockedWeaponSkins,
          equippedWeaponSkins: state.equippedWeaponSkins,
          mapClears: state.mapClears,
        }),
      )
    } catch {
      // Ignore storage quota or serialization errors
    }
  }

  function load(): boolean {
    if (!storage) return false
    try {
      const raw = storage.getItem(CONQUEST_STORAGE_KEY)
      if (!raw) return false
      const parsed = JSON.parse(raw) as Partial<{
        unlockedMaps: unknown
        clearedMaps: unknown
        bestTimes: unknown
        bestRanks: unknown
        equippedCosmetics: unknown
        unlockedWeaponSkins: unknown
        equippedWeaponSkins: unknown
        mapClears: unknown
      }>
      if (typeof parsed.unlockedMaps === 'number' && Number.isFinite(parsed.unlockedMaps)) {
        state.unlockedMaps = Math.max(1, Math.min(BOSS_ROSTER.length, Math.floor(parsed.unlockedMaps)))
      }
      if (Array.isArray(parsed.clearedMaps)) {
        const valid = parsed.clearedMaps
          .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < BOSS_ROSTER.length)
        state.clearedMaps = Array.from(new Set(valid))
        // Whoever beat the last overlord before the deep was opened may go on.
        state.unlockedMaps = Math.max(state.unlockedMaps, furthestMap(state.clearedMaps))
      }
      if (parsed.bestTimes && typeof parsed.bestTimes === 'object') {
        const times: Record<number, number> = {}
        for (const [k, v] of Object.entries(parsed.bestTimes)) {
          const idx = Number(k)
          if (Number.isInteger(idx) && idx >= 0 && idx < BOSS_ROSTER.length && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            times[idx] = v
          }
        }
        state.bestTimes = times
      }
      if (parsed.bestRanks && typeof parsed.bestRanks === 'object') {
        const ranks: Record<number, RankGrade> = {}
        for (const [k, v] of Object.entries(parsed.bestRanks)) {
          const idx = Number(k)
          if (
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < BOSS_ROSTER.length &&
            (v === 'S' || v === 'A' || v === 'B' || v === 'C')
          ) {
            ranks[idx] = v
          }
        }
        state.bestRanks = ranks
      }
      if (parsed.mapClears && typeof parsed.mapClears === 'object') {
        const clears: Record<number, number> = {}
        for (const [k, v] of Object.entries(parsed.mapClears)) {
          const idx = Number(k)
          if (Number.isInteger(idx) && idx >= 0 && idx < BOSS_ROSTER.length && typeof v === 'number' && v > 0) {
            clears[idx] = Math.floor(v)
          }
        }
        state.mapClears = clears
      }
      if (Array.isArray(parsed.unlockedWeaponSkins)) {
        const validSkins = parsed.unlockedWeaponSkins.filter(
          (id): id is WeaponSkinId => typeof id === 'string' && Boolean(getWeaponSkinById(id as WeaponSkinId)),
        )
        state.unlockedWeaponSkins = Array.from(new Set(validSkins))
      }
      if (parsed.equippedCosmetics && typeof parsed.equippedCosmetics === 'object') {
        const eq: EquippedCosmetics = {}
        for (const [slot, id] of Object.entries(parsed.equippedCosmetics)) {
          if (typeof id !== 'string') continue
          const item = getCosmeticById(id as CosmeticId)
          if (item && item.slot === slot && isCosmeticUnlocked(item.mapIndex)) {
            eq[item.slot] = item.id
          }
        }
        state.equippedCosmetics = eq
      }
      if (parsed.equippedWeaponSkins && typeof parsed.equippedWeaponSkins === 'object') {
        const eqS: EquippedWeaponSkins = {}
        for (const [w, id] of Object.entries(parsed.equippedWeaponSkins)) {
          if (typeof id !== 'string') continue
          const skin = getWeaponSkinById(id as WeaponSkinId)
          if (skin && skin.weapon === w && state.unlockedWeaponSkins.includes(skin.id)) {
            eqS[skin.weapon] = skin.id
          }
        }
        state.equippedWeaponSkins = eqS
      }
      syncRelics()
      return true
    } catch {
      return false
    }
  }

  function selectMap(mapIndex: number): void {
    const idx = clampMapIndex(mapIndex)
    syncRelics()
    state.mapIndex = idx
    state.hp = state.maxHp
    state.stamina = state.maxStamina
    state.potions = state.maxPotions
    state.blasterAmmo = state.maxBlasterAmmo
    state.attackCooldown = 0
    state.spinCooldown = 0
    state.comboStep = 0
    state.comboTimer = 0
    state.invulnTimer = 0
    state.shielding = false
    state.parryTimer = 0
    state.elapsedTime = 0
    state.lastRank = null
    state.lastDroppedWeaponSkin = null
    state.duelStats = { damageTaken: 0, perfectParries: 0, perfectDodges: 0, staggerBreaks: 0 }
    state.status = 'fighting'
    state.boss = makeBossState(idx)
    state.projectiles = []
    chargedProjectileIds.clear()
    blasterShotCount = 0
    consecutiveRangedHits = 0
    kiteTimer = 0
    attackCounter = 0
    perfectDodgeUsed = false
    hurtInvulnTimer = 0
    staminaHold = 0
    revived = false
    drank = 0
  }

  function resetProgress(): void {
    if (storage) {
      try {
        storage.removeItem(CONQUEST_STORAGE_KEY)
      } catch {
        // Ignore storage removal errors
      }
    }
    state.unlockedMaps = 1
    state.clearedMaps = []
    state.equippedCosmetics = {}
    state.unlockedWeaponSkins = []
    state.equippedWeaponSkins = {}
    state.mapClears = {}
    state.lastDroppedWeaponSkin = null
    state.bestTimes = {}
    state.bestRanks = {}
    selectMap(0)
  }

  function equipWeapon(weapon: WeaponId): void {
    if (weapon in WEAPONS) {
      state.equippedWeapon = weapon
    }
  }

  function heal(playerX: number, playerY: number, playerZ: number): CombatEvent[] {
    if (state.status !== 'fighting' || state.potions <= 0 || state.hp >= state.maxHp) {
      return []
    }
    state.potions -= 1
    drank = 1.1
    const prev = state.hp
    state.hp = Math.min(state.maxHp, state.hp + HEAL_AMOUNT + (hasRelic('lentorg_lamp') ? 20 : 0))
    return [{ type: 'heal', x: playerX, y: playerY, z: playerZ, amount: state.hp - prev }]
  }

  function triggerDodge(playerX: number, playerY: number, playerZ: number): { ok: boolean; events: CombatEvent[] } {
    const dodgeCost = Math.max(1, DODGE_STAMINA_COST - (hasRelic('koiorg_fin') ? 4 : 0))
    if (state.status !== 'fighting' || state.stamina < dodgeCost) {
      return { ok: false, events: [] }
    }
    state.stamina = Math.max(0, state.stamina - dodgeCost)
    state.invulnTimer = Math.max(state.invulnTimer, DODGE_INVULN_DURATION)
    perfectDodgeUsed = false
    return {
      ok: true,
      events: [{ type: 'dodgeDust', x: playerX, y: playerY, z: playerZ }],
    }
  }

  function computeRank(clearTime: number, cfg: BossConfig): RankGrade {
    const { damageTaken, perfectParries, perfectDodges } = state.duelStats
    if (
      damageTaken === 0 ||
      (clearTime <= cfg.targetTime && damageTaken <= 30 && perfectParries + perfectDodges >= 2)
    ) {
      return 'S'
    }
    if (damageTaken <= 60 && clearTime <= cfg.targetTime * 1.4) {
      return 'A'
    }
    if (damageTaken <= 100) {
      return 'B'
    }
    return 'C'
  }

  function checkBossTransitions(events: CombatEvent[]): void {
    const boss = state.boss
    if (boss.hp <= 0 && boss.config.secondLife && !boss.risen) {
      settle(boss)
      Object.assign(boss, { hp: 1, maxHp: boss.config.secondLife.maxHp, vx: 0, vz: 0, phase: 2, fury: 3, risen: true, state: 'rise', stateTimer: RISE_TIME, stagger: 0, rangedShield: false, chain: 0, recent: [] })
      state.projectiles = state.projectiles.filter(p => p.fromPlayer)
      // Whoever has come this far gets to draw breath as well.
      state.potions = Math.min(state.maxPotions, state.potions + RISE_FLASKS)
      events.push({ type: 'bossRise', x: boss.x, y: boss.y, z: boss.z, bossName: boss.config.secondLife.name, duration: RISE_TIME, color: boss.config.accentColor })
      return
    }
    if (boss.hp <= 0 && boss.state !== 'dead') {
      boss.hp = 0
      boss.vx = 0
      boss.vz = 0
      boss.state = 'dead'
      boss.stateTimer = 0
      boss.telegraphProgress = 0
      state.status = 'victory'
      state.unlockedMaps = Math.min(BOSS_ROSTER.length, Math.max(state.unlockedMaps, state.mapIndex + 2))
      if (!state.clearedMaps.includes(state.mapIndex)) {
        state.clearedMaps.push(state.mapIndex)
      }
      const clearTime = state.elapsedTime
      const prevBest = state.bestTimes[state.mapIndex]
      if (prevBest === undefined || clearTime < prevBest) {
        state.bestTimes[state.mapIndex] = clearTime
      }
      const rank = computeRank(clearTime, boss.config)
      state.lastRank = rank
      const prevRank = state.bestRanks[state.mapIndex]
      if (!prevRank || RANK_ORDER[rank] > RANK_ORDER[prevRank]) {
        state.bestRanks[state.mapIndex] = rank
      }

      // Increment map clear count & roll random-drop Map Weapon Skin (40% base + 20% Rank S, 100% pity on 3rd clear!)
      const clears = (state.mapClears[state.mapIndex] ?? 0) + 1
      state.mapClears[state.mapIndex] = clears
      const mapSkin = getWeaponSkinByMap(state.mapIndex)
      let droppedWeaponSkinId: WeaponSkinId | null = null
      if (mapSkin && !state.unlockedWeaponSkins.includes(mapSkin.id)) {
        const chance = clears >= 3 ? 1.0 : rank === 'S' ? 0.6 : 0.4
        if (rng() < chance) {
          state.unlockedWeaponSkins.push(mapSkin.id)
          droppedWeaponSkinId = mapSkin.id
        }
      }
      state.lastDroppedWeaponSkin = droppedWeaponSkinId
      const unlockedCosmetic = getCosmeticByMap(state.mapIndex)

      syncRelics()
      events.push({
        type: 'victory',
        mapIndex: state.mapIndex,
        bossName: boss.config.name,
        clearTime,
        rank,
        relicName: boss.config.relic.name,
        unlockedCosmeticId: unlockedCosmetic?.id,
        droppedWeaponSkinId,
      })
      save()
      return
    }

    if (boss.hp > 0 && boss.hp <= boss.maxHp * 0.5 && boss.phase === 1) {
      boss.phase = 2
      boss.enrageFlash = 1.0
      events.push({
        type: 'enrage',
        x: boss.x,
        y: boss.y,
        z: boss.z,
        bossName: boss.config.name,
        color: boss.config.accentColor,
      })
      events.push({
        type: 'shockwave',
        x: boss.x,
        y: boss.y,
        z: boss.z,
        radius: boss.config.slamRadius,
        color: boss.config.accentColor,
      })
    }
  }

  function addBossStagger(amount: number, events: CombatEvent[]): void {
    const boss = state.boss
    if (state.status !== 'fighting' || boss.state === 'dead' || boss.state === 'rise' || boss.state === 'staggered') return
    const mult = (hasRelic('keporg_claw') ? 1.3 : 1) * (1 + getCosmeticBuffs().staggerPct)
    boss.stagger = Math.min(boss.maxStagger, boss.stagger + amount * mult)
    boss.staggerDecayDelay = 3.5
    if (boss.stagger >= boss.maxStagger) {
      boss.state = 'staggered'
      boss.stateTimer = 2.6
      boss.stagger = boss.maxStagger
      settle(boss)
      boss.chain = 0
      state.duelStats.staggerBreaks += 1
      events.push({
        type: 'staggerBreak',
        x: boss.x,
        y: boss.y,
        z: boss.z,
        bossName: boss.config.name,
      })
    }
  }

  function damageBoss(
    damage: number,
    knockback: number,
    dirX: number,
    dirZ: number,
    crit: boolean,
    color: number,
    events: CombatEvent[],
    execution = false,
  ): boolean {
    const boss = state.boss
    if (state.status !== 'fighting' || boss.state === 'dead' || boss.state === 'rise' || boss.veiled || boss.airLift > 2.2 || boss.airLift < OUT_OF_REACH) return false
    if (boss.stance) {
      // The blow glides off, and the answer is already on its way.
      boss.stance = false
      boss.stateTimer = Math.max(0, (abyssSkill(boss.attackKind)?.length(boss) ?? 0) - ANSWER_FROM)
      events.push({ type: 'riposte', x: boss.x - dirX * 0.3, y: boss.y + 1.4, z: boss.z - dirZ * 0.3 })
      return false
    }

    const crownMult = hasRelic('gurtorg_crown') ? 1.2 : 1
    const rawDmg = damage * crownMult
    const dmg = Math.max(1, Math.round(boss.armored ? rawDmg * 0.5 : rawDmg))
    boss.hp = Math.max(0, boss.hp - dmg)
    boss.hitFlash = 0.25

    const kb = knockback * BOSS_KNOCKBACK_SCALE * (boss.armored ? 0.25 : 1)
    const len = Math.hypot(dirX, dirZ)
    const nx = len > 1e-6 ? dirX / len : 0
    const nz = len > 1e-6 ? dirZ / len : -1
    const [cx, cz] = clampToArena(boss.x + nx * kb, boss.z + nz * kb)
    boss.x = cx
    boss.z = cz
    boss.y = arenaHeight(cx, cz) + boss.config.heightOffset + boss.airLift

    events.push({
      type: 'hit',
      x: boss.x,
      y: boss.y + 1.0,
      z: boss.z,
      damage: dmg,
      crit,
      ...(execution ? { execution: true } : {}),
      color,
      dirX: nx,
      dirZ: nz,
      ...(damage >= 48 ? { heavy: true } : {}),
    })

    checkBossTransitions(events)
    return true
  }

  function resolveExecutionOrStagger(
    wasStaggered: boolean,
    staggerAmount: number,
    normalHitStop: number,
    events: CombatEvent[],
  ): number {
    const boss = state.boss
    if (wasStaggered) {
      boss.stagger = 0
      if (boss.state === 'staggered') {
        boss.state = 'recover'
        boss.stateTimer = 0.5
        settle(boss)
      }
      return 0.075
    }
    addBossStagger(staggerAmount, events)
    return normalHitStop
  }

  /** Samorg's heart beats for whoever strikes a boss that has lost its footing. */
  function feedHeart(px: number, py: number, pz: number, events: CombatEvent[]): void {
    if (!hasRelic('samorg_heart') || state.hp >= state.maxHp) return
    const before = state.hp
    state.hp = Math.min(state.maxHp, state.hp + HEART_HEAL)
    events.push({ type: 'heal', x: px, y: py, z: pz, amount: state.hp - before })
  }

  function rechargeBlaster(amount: number): void {
    state.blasterAmmo = Math.min(state.maxBlasterAmmo, state.blasterAmmo + amount)
  }

  function shatterRangedShieldIfActive(events: CombatEvent[]): void {
    consecutiveRangedHits = 0
    const boss = state.boss
    if (!boss.rangedShield) return
    boss.rangedShield = false
    events.push({
      type: 'rangedShieldBreak',
      x: boss.x,
      y: boss.y + 1.0,
      z: boss.z,
      bossName: boss.config.name,
    })
    events.push({
      type: 'shockwave',
      x: boss.x,
      y: boss.y,
      z: boss.z,
      radius: boss.config.radius + 2.4,
      color: 0x4de8d0,
    })
    addBossStagger(25, events)
  }

  function startShield(): void {
    if (state.status !== 'fighting' || state.stamina < 6) return
    state.shielding = true
    state.parryTimer = PARRY_WINDOW + getCosmeticBuffs().parryWindowSec
  }

  function setShielding(active: boolean): void {
    if (!active || state.status !== 'fighting' || state.stamina < 2) {
      state.shielding = false
      return
    }
    state.shielding = true
  }

  /** The last blow, unless the dragon's pearl catches it. */
  function fall(px: number, py: number, pz: number, events: CombatEvent[]): void {
    if (hasRelic('nagorg_pearl') && !revived) {
      revived = true
      state.hp = Math.round(state.maxHp * 0.35)
      hurtInvulnTimer = 1.8
      events.push({ type: 'revive', x: px, y: py, z: pz })
      return
    }
    state.hp = 0
    state.status = 'defeat'
    events.push({ type: 'defeat', mapIndex: state.mapIndex, bossName: state.boss.config.name })
  }

  function damagePlayer(
    damage: number,
    px: number,
    py: number,
    pz: number,
    events: CombatEvent[],
    isProjectile = false,
  ): 'parried' | 'blocked' | 'dodged' | 'hit' | 'ignored' {
    if (state.status !== 'fighting') return 'ignored'
    if (state.invulnTimer > 0) {
      if (!perfectDodgeUsed) {
        perfectDodgeUsed = true
        state.duelStats.perfectDodges += 1
        state.stamina = Math.min(state.maxStamina, state.stamina + 20)
        rechargeBlaster(1)
        if (hasRelic('uborg_bell')) state.hp = Math.min(state.maxHp, state.hp + 6)
        events.push({ type: 'perfectDodge', x: px, y: py, z: pz })
      }
      return 'dodged'
    }
    if (hurtInvulnTimer > 0) return 'ignored'
    if (state.shielding && state.parryTimer > 0) {
      // PERFECT PARRY: 0 damage, +25 stamina, counter shockwave, and boss stagger on melee!
      state.parryTimer = 0
      state.invulnTimer = Math.max(state.invulnTimer, 0.3)
      state.stamina = Math.min(state.maxStamina, state.stamina + 25)
      rechargeBlaster(3)
      state.duelStats.perfectParries += 1
      events.push({ type: 'perfectParry', x: px, y: py, z: pz })
      events.push({ type: 'shockwave', x: px, y: py, z: pz, radius: 3.4, color: 0xffe066 })
      const boss = state.boss
      const bdx = boss.x - px
      const bdz = boss.z - pz
      if (!isProjectile && boss.state !== 'dead' && Math.hypot(bdx, bdz) <= boss.config.radius + 5.2) {
        shatterRangedShieldIfActive(events)
        const hitApplied = damageBoss(PARRY_COUNTER_DAMAGE, 2.4, bdx, bdz, true, 0xffe066, events)
        if (hitApplied) {
          addBossStagger(42, events)
        }
        boss.parried += 1
        // The king's string of blows breaks only when it is parried twice, once he rages.
        if (boss.state === 'execute' && (boss.config.mind !== 'king' || boss.fury === 1 || boss.parried > 1 || boss.stateTimer < 0.5)) {
          boss.state = 'recover'
          boss.stateTimer = boss.config.mind === 'king' ? 1.1 : 0.72
          settle(boss)
        }
      }
      return 'parried'
    }
    if (state.shielding && state.stamina >= 6) {
      // SHIELD BLOCK: blocks 80% (88% with Penyorg Shell) of incoming damage + brief grace i-frames
      state.stamina = Math.max(0, state.stamina - SHIELD_BLOCK_STAMINA)
      if (state.stamina < 2) state.shielding = false
      hurtInvulnTimer = 0.22
      const mitigation = hasRelic('penyorg_shell') ? 0.88 : SHIELD_MITIGATION
      const reduced = Math.max(1, Math.round(damage * (1 - mitigation)))
      const blocked = Math.max(1, Math.round(damage) - reduced)
      state.hp = Math.max(0, state.hp - reduced)
      state.duelStats.damageTaken += reduced
      events.push({ type: 'shieldBlock', x: px, y: py, z: pz, blocked })
      if (state.hp <= 0) fall(px, py, pz, events)
      return 'blocked'
    }
    hurtInvulnTimer = HURT_INVULN_DURATION
    const dmg = Math.max(1, Math.round(damage))
    state.hp = Math.max(0, state.hp - dmg)
    state.duelStats.damageTaken += dmg
    events.push({ type: 'playerHit', x: px, y: py, z: pz, damage: dmg })
    if (state.hp <= 0) fall(px, py, pz, events)
    return 'hit'
  }

  function attackCost(kind: AttackKind): number {
    const cost = WEAPONS[state.equippedWeapon].staminaCost
    return kind === 'light' ? cost : cost * ATTACK_PROFILES[kind].stamina
  }

  /**
   * Pays for an attack when its wind-up starts. The blow itself is resolved later
   * with `performAttack(..., { committed: true })`.
   */
  function commitAttack(kind: AttackKind): 'ok' | 'tired' | 'empty' {
    const weapon = WEAPONS[state.equippedWeapon]
    const cost = attackCost(kind)
    if (state.status !== 'fighting' || state.stamina < Math.min(cost * 0.5, 12)) return 'tired'
    if (weapon.ranged && state.blasterAmmo <= 0) return 'empty'
    state.stamina = Math.max(0, state.stamina - cost)
    staminaHold = STAMINA_HOLD
    return 'ok'
  }

  function performAttack(
    px: number,
    py: number,
    pz: number,
    dirX: number,
    dirZ: number,
    options: AttackOptions = {},
  ): { performed: boolean; anim: 'punch' | 'attack' | 'combo'; hitStop: number; events: CombatEvent[] } {
    const weapon = WEAPONS[state.equippedWeapon]
    const kind = options.kind ?? 'light'
    const charge = Math.max(0, Math.min(1, Number.isFinite(options.charge) ? options.charge! : 0))
    if (
      state.status !== 'fighting' ||
      (!options.committed && (state.attackCooldown > 0 || state.stamina < weapon.staminaCost * 0.5))
    ) {
      return { performed: false, anim: 'attack', hitStop: 0, events: [] }
    }

    const events: CombatEvent[] = []
    if (!options.committed) state.stamina = Math.max(0, state.stamina - attackCost(kind))
    state.attackCooldown = weapon.cooldown

    const len = Math.hypot(dirX, dirZ)
    const nx = len > 1e-6 ? dirX / len : 0
    const nz = len > 1e-6 ? dirZ / len : -1
    const yaw = Math.atan2(nx, nz)

    if (weapon.ranged) {
      if (state.blasterAmmo <= 0) {
        events.push({ type: 'ammoEmpty', x: px, y: py + 1.0, z: pz })
        state.attackCooldown = 0.22
        return { performed: false, anim: 'attack', hitStop: 0, events }
      }
      // A held shot spends up to three charges at once and hits for all of them.
      const spent = kind === 'heavy' ? Math.min(CHARGED_SHOT_AMMO, state.blasterAmmo) : 1
      state.blasterAmmo -= spent
      const charged = kind === 'heavy' || blasterShotCount === 2
      if (kind !== 'heavy') blasterShotCount = (blasterShotCount + 1) % 3
      const blasterMult = 1 + getCosmeticBuffs().blasterDmgPct
      const shotMult = kind === 'heavy' ? spent * (0.9 + 0.55 * charge) : charged ? 1.5 : 1
      const projDamage = weapon.damage * shotMult * blasterMult
      const projRadius = kind === 'heavy' ? 0.7 : charged ? BLASTER_CHARGED_RADIUS : BLASTER_PROJ_RADIUS
      const projColor = charged ? BLASTER_CHARGED_COLOR : weapon.slashColor
      const mx = px + nx * 0.8
      const my = py + 1.0
      const mz = pz + nz * 0.8
      const offsets = hasRelic('storg_prism') && kind !== 'heavy' ? [-0.35, 0.35] : [0]
      const perpX = -nz
      const perpZ = nx
      for (const offset of offsets) {
        const id = nextProjectileId++
        if (charged) chargedProjectileIds.add(id)
        state.projectiles.push({
          id,
          fromPlayer: true,
          x: mx + perpX * offset,
          y: my,
          z: mz + perpZ * offset,
          vx: nx * BLASTER_PROJ_SPEED,
          vy: 0,
          vz: nz * BLASTER_PROJ_SPEED,
          damage: projDamage,
          life: BLASTER_PROJ_LIFE,
          radius: projRadius,
          color: projColor,
        })
      }
      events.push({
        type: 'muzzle',
        x: mx,
        y: my,
        z: mz,
        color: projColor,
        ...(charged ? { charged: true } : {}),
      })
      return { performed: true, anim: 'attack', hitStop: 0, events }
    }

    const stepIdx: 0 | 1 | 2 =
      kind !== 'light' ? 2 : options.step ?? (state.comboTimer > 0 ? state.comboStep : 0)
    const anim: 'punch' | 'attack' | 'combo' =
      stepIdx === 0 ? 'punch' : stepIdx === 1 ? 'attack' : 'combo'
    const profile = kind === 'light' ? null : ATTACK_PROFILES[kind]
    const relicMult =
      (kind === 'dash' || kind === 'plunge') && hasRelic('hiorg_tooth') ? 1.3
      : kind === 'heavy' && hasRelic('kudorg_lance') ? 1.2
      : 1
    const mult = profile
      ? (profile.damage + (kind === 'heavy' ? charge : 0)) * relicMult
      : stepIdx === 0 ? 1.0 : stepIdx === 1 ? 1.1 : 1.35
    const crit = profile ? kind === 'critical' || charge >= 0.98 : stepIdx === 2
    const reach = weapon.range + (profile?.reach ?? 0) + (kind === 'heavy' ? charge * 0.6 : 0)

    if (stepIdx === 2) {
      state.comboStep = 0
      state.comboTimer = 0
    } else {
      state.comboStep = (stepIdx + 1) as 1 | 2
      state.comboTimer = COMBO_WINDOW
    }

    events.push({
      type: 'slash',
      x: px,
      y: py + 0.9,
      z: pz,
      yaw,
      comboStep: stepIdx,
      color: weapon.slashColor,
      range: reach,
      ...(kind === 'light' ? {} : { kind }),
      ...(charge > 0 ? { charge } : {}),
    })

    // Lanterns that follow the hero can be cut out of the air, and mines sent back.
    state.projectiles = state.projectiles.filter(p => {
      if ((p.behavior !== 'homing' && p.behavior !== 'mine') || p.fromPlayer) return true
      const lx = p.x - px
      const lz = p.z - pz
      const away = Math.hypot(lx, lz)
      if (away > reach + 0.5 || (away > 1.2 && (lx * nx + lz * nz) / away < 0.1)) return true
      events.push({ type: 'impactBurst', mapLevel: state.mapIndex + 1, x: p.x, y: p.y, z: p.z, color: p.color, radius: 1.3 })
      if (p.behavior !== 'mine') return false
      const { boss } = state
      const back = Math.hypot(boss.x - p.x, boss.z - p.z) || 1
      Object.assign(p, { vx: ((boss.x - p.x) / back) * 21, vy: 0, vz: ((boss.z - p.z) / back) * 21, y: arenaHeight(p.x, p.z) + 1.2, life: 1.4, damage: MINE_RETURN, radius: 0.6, behavior: undefined, shape: 'mine', fromPlayer: true })
      return true
    })

    const boss = state.boss
    const dx = boss.x - px
    const dz = boss.z - pz
    const dist = Math.hypot(dx, dz)
    const dot = dist > 1e-6 ? (dx / dist) * nx + (dz / dist) * nz : 1

    let hitStop = 0
    if (
      boss.state !== 'dead' &&
      dist <= reach + boss.config.radius &&
      (kind === 'plunge' || dot >= 0.15 || dist <= boss.config.radius + 1.0)
    ) {
      const kbX = dist > 1e-6 ? dx : nx
      const kbZ = dist > 1e-6 ? dz : nz
      const wasStaggered = boss.state === 'staggered'
      const execMult = wasStaggered ? 2.5 : 1.0
      const meleeMult = 1 + getCosmeticBuffs().meleeDmgPct
      const hitApplied = damageBoss(
        // An execution already multiplies the damage, so a held blow adds little on top.
        weapon.damage * (wasStaggered ? Math.min(mult, 1.6) : mult) * execMult * meleeMult,
        weapon.knockback * (kind === 'heavy' ? 1.5 + charge : 1),
        kbX,
        kbZ,
        crit || wasStaggered,
        weapon.slashColor,
        events,
        wasStaggered,
      )
      if (hitApplied) {
        rechargeBlaster(2)
        if (wasStaggered) feedHeart(px, py, pz, events)
        shatterRangedShieldIfActive(events)
        const weight = (weapon.stagger ?? 1) * (kind === 'heavy' ? relicMult : 1)
        const stagger = weight * (profile ? profile.stagger + (kind === 'heavy' ? charge * 24 : 0) : stepIdx === 2 ? 22 : 10)
        const stop = profile ? profile.hitStop + charge * 0.04 : crit ? 0.05 : 0.025
        hitStop = resolveExecutionOrStagger(wasStaggered, stagger, stop, events)
      }
    }

    return { performed: true, anim, hitStop, events }
  }

  function performSpin(px: number, py: number, pz: number): { performed: boolean; hitStop: number; events: CombatEvent[] } {
    if (
      state.status !== 'fighting' ||
      state.spinCooldown > 0 ||
      state.stamina < SPIN_SKILL.staminaCost
    ) {
      return { performed: false, hitStop: 0, events: [] }
    }

    const events: CombatEvent[] = []
    const buffs = getCosmeticBuffs()
    state.stamina = Math.max(0, state.stamina - SPIN_SKILL.staminaCost)
    state.spinCooldown = SPIN_SKILL.cooldown * Math.max(0.6, 1 - buffs.spinCdPct)

    const badorgMult = hasRelic('badorg_core') ? 1.25 : 1
    const spinRange = SPIN_SKILL.range * badorgMult
    const spinDamage = SPIN_SKILL.damage * badorgMult * (1 + buffs.meleeDmgPct)

    events.push({
      type: 'slash',
      x: px,
      y: py + 0.9,
      z: pz,
      yaw: 0,
      comboStep: 2,
      spin: true,
      color: SPIN_SKILL.color,
      range: spinRange,
    })
    events.push({
      type: 'shockwave',
      x: px,
      y: py,
      z: pz,
      radius: spinRange,
      color: SPIN_SKILL.color,
    })

    const boss = state.boss
    const dx = boss.x - px
    const dz = boss.z - pz
    const dist = Math.hypot(dx, dz)
    let hitStop = 0
    if (boss.state !== 'dead' && dist <= spinRange + boss.config.radius) {
      const wasStaggered = boss.state === 'staggered'
      const execMult = wasStaggered ? 2.5 : 1.0
      const hitApplied = damageBoss(
        spinDamage * execMult,
        SPIN_SKILL.knockback,
        dist > 1e-6 ? dx : 0,
        dist > 1e-6 ? dz : -1,
        true,
        SPIN_SKILL.color,
        events,
        wasStaggered,
      )
      if (hitApplied) {
        rechargeBlaster(3)
        if (wasStaggered) feedHeart(px, py, pz, events)
        shatterRangedShieldIfActive(events)
        hitStop = resolveExecutionOrStagger(wasStaggered, 32, 0.055, events)
      }
    }

    return { performed: true, hitStop, events }
  }

  /** What the rulers of the deep may touch while they carry out a skill of their own. */
  function skillStage(events: CombatEvent[], dt: number, px: number, py: number, pz: number, time: number): SkillStage {
    const { boss } = state
    return {
      boss, cfg: boss.config, events, px, py, pz, dt, time,
      random: rng,
      move(x, z, lift = 0) {
        const [cx, cz] = clampToArena(x, z)
        boss.x = cx
        boss.z = cz
        boss.airLift = lift
        boss.y = arenaHeight(cx, cz) + boss.config.heightOffset + lift
      },
      hurt(damage, remote = false) {
        damagePlayer(damage, px, py, pz, events, remote)
      },
      shoot(shot) {
        state.projectiles.push({ id: nextProjectileId++, fromPlayer: false, vx: 0, vy: 0, vz: 0, ...shot })
      },
    }
  }

  function step(
    dtRaw: number,
    px: number,
    py: number,
    pz: number,
    moving: boolean,
    sprinting: boolean,
    dodging: boolean,
  ): CombatEvent[] {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtRaw) ? dtRaw : 0))
    const events: CombatEvent[] = []
    const boss = state.boss
    const cfg = boss.config

    boss.hitFlash = Math.max(0, boss.hitFlash - dt * 4)
    boss.enrageFlash = Math.max(0, boss.enrageFlash - dt * 1.5)

    if (state.status !== 'fighting') {
      return events
    }

    state.elapsedTime += dt
    state.attackCooldown = Math.max(0, state.attackCooldown - dt)
    state.spinCooldown = Math.max(0, state.spinCooldown - dt)
    state.invulnTimer = Math.max(0, state.invulnTimer - dt)
    state.parryTimer = Math.max(0, state.parryTimer - dt)
    hurtInvulnTimer = Math.max(0, hurtInvulnTimer - dt)
    staminaHold = Math.max(0, staminaHold - dt)
    drank = Math.max(0, drank - dt)

    if (state.comboTimer > 0) {
      state.comboTimer -= dt
      if (state.comboTimer <= 0) {
        state.comboTimer = 0
        state.comboStep = 0
      }
    }

    if (state.shielding) {
      state.stamina = Math.max(0, state.stamina - SHIELD_DRAIN_PER_SEC * dt)
      if (state.stamina <= 0) state.shielding = false
    } else if (sprinting && moving && !dodging) {
      state.stamina = Math.max(0, state.stamina - STAMINA_SPRINT_DRAIN * dt)
    } else if (!dodging) {
      const regenRate =
        STAMINA_REGEN_PER_SEC * (hasRelic('mantorg_wing') ? 1.3 : 1) * (1 + getCosmeticBuffs().staminaRegenPct)
      const hold = staminaHold > 0 ? STAMINA_HOLD_REGEN : 1
      state.stamina = Math.min(state.maxStamina, state.stamina + regenRate * hold * dt)
    }

    if (boss.state !== 'staggered' && boss.state !== 'dead') {
      if (boss.staggerDecayDelay > 0) {
        boss.staggerDecayDelay = Math.max(0, boss.staggerDecayDelay - dt)
      } else if (boss.stagger > 0) {
        boss.stagger = Math.max(0, boss.stagger - 5 * dt)
      }
    }

    checkBossTransitions(events)
    if (state.status !== 'fighting') return events

    // Boss AI state machine
    const dx = px - boss.x
    const dz = pz - boss.z
    const dist = Math.hypot(dx, dz)
    const toPlayerX = dist > 1e-6 ? dx / dist : 0
    const toPlayerZ = dist > 1e-6 ? dz / dist : 1

    const king = cfg.mind === 'king'
    const pool = boss.phase === 2 ? cfg.phase2Attacks : cfg.phase1Attacks

    /** Starts the wind-up of an attack. */
    function begin(kind: BossAttackKind): void {
      boss.attackKind = kind
      boss.fury = boss.risen ? 3 : boss.phase
      boss.parried = 0
      boss.marks = []
      boss.attackExecuted = false
      boss.subStep = 0
      boss.subTimer = 0
      boss.armored = false
      boss.spinSpeed = 0
      boss.airLift = 0
      boss.attackDirX = toPlayerX
      boss.attackDirZ = toPlayerZ
      boss.targetX = px
      boss.targetZ = pz
      const isUnique = kind === cfg.uniqueSkill.id
      const abyss = abyssSkill(kind)
      boss.telegraphDuration =
        abyss ? abyss.windup(boss) * (boss.chain > 0 ? 0.82 : 1)
        : kind === 'dash'
          ? (boss.phase === 2 ? 0.52 : 0.68)
          : kind === 'slam'
            ? (boss.phase === 2 ? 0.68 : 0.85)
            : kind === 'barrage'
              ? (boss.phase === 2 ? 0.55 : 0.7)
              : kind === 'blitz' || kind === 'thunder_iaijutsu'
                ? 0.52
                : kind === 'divebomb' || kind === 'cataclysm' || kind === 'abyssal_blink_slam'
                  ? 0.90
                  : kind === 'maelstrom_orbit' || kind === 'magma_fissure' || kind === 'prism_laser_sweep' || kind === 'reactor_ricochet' || kind === 'crescent_strafe'
                    ? 0.74
                    : 0.85
      boss.stateTimer = boss.telegraphDuration
      boss.telegraphProgress = 0
      boss.state = 'telegraph'
      const teleRot = Math.atan2(boss.attackDirX, boss.attackDirZ)
      abyss?.warn(skillStage(events, dt, px, py, pz, 0))
      if (kind === 'vortex' || kind === 'maelstrom_orbit') {
        events.push({ type: 'telegraph', shape: kind === 'maelstrom_orbit' ? 'donut_ring' : 'circle', x: boss.x, z: boss.z, radius: cfg.uniqueSkill.radius, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'swirl' })
      } else if (kind === 'blitz' || kind === 'thunder_iaijutsu') {
        events.push({ type: 'telegraph', shape: kind === 'thunder_iaijutsu' ? 'cross_x' : 'line_lane', x: kind === 'thunder_iaijutsu' ? px : boss.x, z: kind === 'thunder_iaijutsu' ? pz : boss.z, rotY: teleRot, radius: cfg.uniqueSkill.radius, length: 13, width: 2.4, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'beam' })
      } else if (kind === 'quake' || kind === 'magma_fissure') {
        events.push({ type: 'telegraph', shape: kind === 'magma_fissure' ? 'cone_sector' : 'circle', x: boss.x, z: boss.z, rotY: teleRot, radius: cfg.uniqueSkill.radius, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'fissure' })
      } else if (kind === 'nova' || kind === 'prism_laser_sweep') {
        events.push({ type: 'telegraph', shape: kind === 'prism_laser_sweep' ? 'line_lane' : 'cross_x', x: boss.x, z: boss.z, rotY: teleRot, radius: cfg.uniqueSkill.radius, length: 15, width: 1.6, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'beam' })
      } else if (kind === 'shell_spin' || kind === 'reactor_ricochet') {
        events.push({ type: 'telegraph', shape: kind === 'reactor_ricochet' ? 'line_lane' : 'hex_zone', x: boss.x, z: boss.z, rotY: teleRot, radius: cfg.uniqueSkill.radius, length: 14, width: 2.6, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'fresnel' })
      } else if (kind === 'divebomb' || kind === 'crescent_strafe') {
        events.push({ type: 'telegraph', shape: 'circle', x: px, z: pz, radius: cfg.uniqueSkill.radius, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'fresnel' })
      } else if (kind === 'cataclysm' || kind === 'abyssal_blink_slam') {
        events.push({ type: 'telegraph', shape: kind === 'abyssal_blink_slam' ? 'cone_sector' : 'donut_ring', x: boss.x, z: boss.z, rotY: teleRot, radius: cfg.uniqueSkill.radius, duration: boss.telegraphDuration, color: cfg.uniqueSkill.color, shaderKind: 'fresnel' })
      }
      if (king) kingRemembers(boss, kind)
      if (isUnique) {
        events.push({
          type: 'bossSkill',
          bossName: cfg.name,
          skillId: cfg.uniqueSkill.id,
          skillName: cfg.uniqueSkill.name,
          color: cfg.uniqueSkill.color,
        })
      }
    }

    if (boss.state === 'intro') {
      if (dist > 1e-6) boss.yaw = dampAngle(boss.yaw, Math.atan2(dx, dz), cfg.turnRate, dt)
      boss.stateTimer -= dt
      if (boss.stateTimer <= 0) {
        boss.state = 'chase'
        boss.stateTimer = 2.2
      }
    } else if (boss.state === 'chase') {
      if (dist > 1e-6) boss.yaw = dampAngle(boss.yaw, Math.atan2(dx, dz), cfg.turnRate, dt)
      const moveSpeed = cfg.speed * (boss.phase === 2 ? 1.18 : 1.0)
      const stopDist = cfg.radius + 0.7
      const perpX = -toPlayerZ
      const perpZ = toPlayerX

      let desiredVx = 0
      let desiredVz = 0
      if (cfg.id === 'storg') {
        // Kiting artillery: keeps 10..14m distance and orbits sideways
        const radial = dist < 9.5 ? -0.85 : dist > 14 ? 0.85 : 0
        const orbit = Math.sin(state.elapsedTime * 1.4) >= 0 ? 0.75 : -0.75
        desiredVx = (toPlayerX * radial + perpX * orbit) * moveSpeed
        desiredVz = (toPlayerZ * radial + perpZ * orbit) * moveSpeed
      } else if (cfg.id === 'mantorg') {
        // Aerial circler: wide fast sweeping arc overhead
        const radial = dist > 11 ? 0.55 : dist < 5.5 ? -0.35 : 0.1
        desiredVx = (toPlayerX * radial + perpX * 1.05) * moveSpeed
        desiredVz = (toPlayerZ * radial + perpZ * 1.05) * moveSpeed
      } else if (cfg.gait) {
        // Rulers of the deep: circle and dart in, hang back, or pace like a duellist.
        const near = cfg.gait === 'drift' ? 7 : cfg.gait === 'duel' ? 4.6 : stopDist + 0.6
        const radial = dist > near + 1.6 ? 0.95 : dist > near ? 0.4 : cfg.gait === 'prowl' ? 0 : -0.4
        const side = Math.sin(state.elapsedTime * (cfg.gait === 'duel' ? 0.9 : 0.6)) >= 0 ? 1 : -1
        const around = side * (dist > near + 4 ? 0.3 : 0.75)
        desiredVx = (toPlayerX * radial + perpX * around) * moveSpeed
        desiredVz = (toPlayerZ * radial + perpZ * around) * moveSpeed
      } else if (cfg.id === 'badorg' || cfg.id === 'koiorg') {
        // Agile swimmer/flanker: weaves laterally while closing in
        const weave = Math.sin(state.elapsedTime * (cfg.id === 'koiorg' ? 4.8 : 3.2)) * 0.65
        const fwd = dist > stopDist ? 0.9 : 0
        desiredVx = (toPlayerX * fwd + perpX * weave) * moveSpeed
        desiredVz = (toPlayerZ * fwd + perpZ * weave) * moveSpeed
      } else if (dist > stopDist) {
        desiredVx = toPlayerX * moveSpeed
        desiredVz = toPlayerZ * moveSpeed
      }

      const chaseAccel = Math.min(1, 9 * dt)
      boss.vx += (desiredVx - boss.vx) * chaseAccel
      boss.vz += (desiredVz - boss.vz) * chaseAccel
      if (Math.hypot(boss.vx, boss.vz) > 0.01) {
        const [cx, cz] = clampToArena(boss.x + boss.vx * dt, boss.z + boss.vz * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
      }
      boss.stateTimer -= dt
      if (dist > 11.5 && cfg.id !== 'storg') {
        kiteTimer += dt
      } else {
        kiteTimer = Math.max(0, kiteTimer - dt * 1.5)
      }
      const antiKiteTriggered = kiteTimer >= 2.2
      const triggerRange =
        cfg.id === 'storg' || cfg.id === 'mantorg' || cfg.gait === 'drift' || king
          ? 16
          : Math.max(cfg.slamRadius + 1.2, cfg.radius + 3.4)
      const punish = drank > 0 && dist > 5 && pool.includes('trident_storm') && boss.recent.at(-1) !== 'trident_storm'
      const closeEnough = dist <= triggerRange && boss.stateTimer <= 1.55
      if (punish || antiKiteTriggered || closeEnough || boss.stateTimer <= 0) {
        let kind = king ? kingChoice(boss, pool, dist, rng) : pool[attackCounter % pool.length]
        if (punish) {
          drank = 0
          kind = 'trident_storm'
        } else if (antiKiteTriggered) {
          kiteTimer = 0
          kind =
            cfg.pursuit ? cfg.pursuit
            : cfg.id === 'mantorg'
              ? 'divebomb'
              : cfg.id === 'koiorg'
                ? 'blitz'
                : cfg.id === 'penyorg'
                  ? 'shell_spin'
                  : cfg.id === 'gurtorg'
                    ? 'cataclysm'
                    : 'dash'
        } else {
          attackCounter++
        }
        // Raja Gurtorg Phase 2: tactical void blink before Cataclysm
        if (cfg.id === 'gurtorg' && boss.phase === 2 && kind === 'cataclysm') {
          const blinkAngle = Math.atan2(pz - boss.z, px - boss.x) + Math.PI * 0.65
          const [bx, bz] = clampToArena(px + Math.cos(blinkAngle) * 5.2, pz + Math.sin(blinkAngle) * 5.2)
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: 3.2, color: 0xff3b5c })
          boss.x = bx
          boss.z = bz
          boss.y = arenaHeight(bx, bz) + cfg.heightOffset
        }
        begin(kind)
      }
    } else if (boss.state === 'telegraph') {
      boss.stateTimer = Math.max(0, boss.stateTimer - dt)
      boss.telegraphProgress =
        boss.telegraphDuration > 0
          ? Math.min(1, Math.max(0, 1 - boss.stateTimer / boss.telegraphDuration))
          : 1
      const teleDecel = Math.min(1, 10 * dt)
      boss.vx += (0 - boss.vx) * teleDecel
      boss.vz += (0 - boss.vz) * teleDecel
      if (boss.attackKind === 'vortex') {
        boss.spinSpeed = 9 * boss.telegraphProgress
        boss.yaw += boss.spinSpeed * dt
      } else if (boss.attackKind === 'divebomb') {
        boss.airLift = 4.2 * Math.sin(boss.telegraphProgress * Math.PI * 0.5)
        boss.y = arenaHeight(boss.x, boss.z) + cfg.heightOffset + boss.airLift
        // Track player only during the first 60% of telegraph, then LOCK the landing zone so player can evade or parry!
        if (boss.telegraphProgress < 0.6) {
          boss.targetX = px
          boss.targetZ = pz
        }
        const tdx = boss.targetX - boss.x
        const tdz = boss.targetZ - boss.z
        if (Math.hypot(tdx, tdz) > 1e-6) {
          boss.yaw = dampAngle(boss.yaw, Math.atan2(tdx, tdz), cfg.turnRate, dt)
        }
      } else if (boss.attackKind === 'shell_spin') {
        boss.spinSpeed = 12 * boss.telegraphProgress
        boss.yaw += boss.spinSpeed * dt
      } else {
        const abyss = abyssSkill(boss.attackKind)
        abyss?.gather?.(skillStage(events, dt, px, py, pz, 0), boss.telegraphProgress)
        const targetYaw =
          boss.attackKind === 'dash' || abyss
            ? Math.atan2(boss.attackDirX, boss.attackDirZ)
            : dist > 1e-6
              ? Math.atan2(dx, dz)
              : boss.yaw
        boss.yaw = dampAngle(boss.yaw, targetYaw, cfg.turnRate, dt)
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'execute'
        boss.telegraphProgress = 1
        boss.attackExecuted = false
        boss.subStep = 0
        boss.subTimer = 0
        boss.stateTimer =
          abyssSkill(boss.attackKind)?.length(boss) ??
          (boss.attackKind === 'dash'
            ? 0.38
            : boss.attackKind === 'blitz'
              ? 1.22
              : boss.attackKind === 'quake'
                ? 0.92
                : boss.attackKind === 'nova'
                  ? 0.72
                  : boss.attackKind === 'shell_spin'
                    ? 1.75
                    : boss.attackKind === 'divebomb'
                      ? 0.48
                      : boss.attackKind === 'cataclysm'
                        ? 1.15
                        : boss.attackKind === 'maelstrom_orbit'
                          ? 2.0
                          : boss.attackKind === 'thunder_iaijutsu'
                            ? 1.45
                            : boss.attackKind === 'magma_fissure'
                              ? 1.65
                              : boss.attackKind === 'prism_laser_sweep'
                                ? 2.8
                                : boss.attackKind === 'reactor_ricochet'
                                  ? 2.1
                                  : boss.attackKind === 'crescent_strafe'
                                    ? 2.05
                                    : boss.attackKind === 'abyssal_blink_slam'
                                      ? 2.35
                                      : 0.36)
      }
    } else if (boss.state === 'execute') {
      boss.stateTimer -= dt
      const skill = cfg.uniqueSkill
      const mapLevel = cfg.mapIndex + 1
      const projShape = bossProjectileShape(cfg.id)
      const spawnRing = (
        count: number,
        angleOffset: number,
        speed: number,
        dmg: number,
        color: number,
        shape: ProjectileShape = projShape,
        behavior: ProjectileBehavior = 'standard',
      ) => {
        for (let i = 0; i < count; i++) {
          const angle = angleOffset + (i / count) * Math.PI * 2
          const dirX = Math.sin(angle)
          const dirZ = Math.cos(angle)
          state.projectiles.push({
            id: nextProjectileId++,
            fromPlayer: false,
            x: boss.x + dirX * cfg.radius * 0.7,
            y: boss.y + 0.9,
            z: boss.z + dirZ * cfg.radius * 0.7,
            vx: dirX * speed,
            vy: 0,
            vz: dirZ * speed,
            damage: dmg,
            life: 2.1,
            radius: BARRAGE_PROJ_RADIUS,
            color,
            shape,
            trailColor: cfg.accentColor,
            behavior,
          })
        }
      }

      const abyss = abyssSkill(boss.attackKind)
      if (abyss) {
        abyss.act(skillStage(events, dt, px, py, pz, abyss.length(boss) - boss.stateTimer))
      } else if (boss.attackKind === 'dash') {
        const dashSpeed = cfg.speed * 3.1
        const dashLerp = Math.min(1, 14 * dt)
        boss.vx += (boss.attackDirX * dashSpeed - boss.vx) * dashLerp
        boss.vz += (boss.attackDirZ * dashSpeed - boss.vz) * dashLerp
        const [cx, cz] = clampToArena(
          boss.x + boss.vx * dt,
          boss.z + boss.vz * dt,
        )
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
        if (!boss.attackExecuted && Math.hypot(px - boss.x, pz - boss.z) <= cfg.radius + 0.9) {
          boss.attackExecuted = true
          damagePlayer(cfg.dashDamage, px, py, pz, events)
        }
      } else if (boss.attackKind === 'slam') {
        if (!boss.attackExecuted) {
          boss.attackExecuted = true
          events.push({
            type: 'shockwave',
            x: boss.x,
            y: boss.y,
            z: boss.z,
            radius: cfg.slamRadius,
            color: cfg.accentColor,
          })
          if (Math.hypot(px - boss.x, pz - boss.z) <= cfg.slamRadius) {
            damagePlayer(cfg.slamDamage, px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'barrage') {
        if (!boss.attackExecuted) {
          boss.attackExecuted = true
          const count = cfg.barrageCount + (boss.phase === 2 ? 2 : 0)
          const baseAngle = Math.atan2(dx, dz)
          const totalSpread = Math.min(Math.PI * 0.65, Math.max(0, count - 1) * 0.22)
          for (let i = 0; i < count; i++) {
            const offset = count <= 1 ? 0 : -totalSpread * 0.5 + (i / (count - 1)) * totalSpread
            const angle = baseAngle + offset
            const dirX = Math.sin(angle)
            const dirZ = Math.cos(angle)
            state.projectiles.push({
              id: nextProjectileId++,
              fromPlayer: false,
              x: boss.x + dirX * cfg.radius * 0.7,
              y: boss.y + 0.9,
              z: boss.z + dirZ * cfg.radius * 0.7,
              vx: dirX * BARRAGE_PROJ_SPEED,
              vy: 0,
              vz: dirZ * BARRAGE_PROJ_SPEED,
              damage: cfg.barrageDamage,
              life: BARRAGE_PROJ_LIFE,
              radius: BARRAGE_PROJ_RADIUS,
              color: cfg.accentColor,
              shape: projShape,
              trailColor: cfg.uniqueSkill.color,
            })
          }
        }
      } else if (boss.attackKind === 'vortex') {
        boss.yaw += 12 * dt
        if (!boss.attackExecuted) {
          boss.attackExecuted = true
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: skill.radius, color: skill.color })
          spawnRing(8, boss.yaw, 13.5, Math.round(skill.damage * 0.7), skill.color)
          if (Math.hypot(px - boss.x, pz - boss.z) <= skill.radius) {
            damagePlayer(skill.damage, px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'blitz') {
        boss.subTimer += dt
        if ((boss.subStep === 0 && boss.subTimer >= 0.38) || (boss.subStep === 1 && boss.subTimer >= 0.78)) {
          boss.subStep++
          boss.attackExecuted = false
          const sideSign = boss.subStep % 2 === 1 ? 0.32 : -0.32
          const zigX = toPlayerX - toPlayerZ * sideSign
          const zigZ = toPlayerZ + toPlayerX * sideSign
          const zlen = Math.hypot(zigX, zigZ) || 1
          boss.attackDirX = zigX / zlen
          boss.attackDirZ = zigZ / zlen
          boss.yaw = Math.atan2(boss.attackDirX, boss.attackDirZ)
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: skill.radius, color: skill.color })
        }
        const blitzSpeed = cfg.speed * 3.55
        const blitzLerp = Math.min(1, 14 * dt)
        boss.vx += (boss.attackDirX * blitzSpeed - boss.vx) * blitzLerp
        boss.vz += (boss.attackDirZ * blitzSpeed - boss.vz) * blitzLerp
        const [cx, cz] = clampToArena(boss.x + boss.vx * dt, boss.z + boss.vz * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
        if (!boss.attackExecuted && Math.hypot(px - boss.x, pz - boss.z) <= cfg.radius + 0.95) {
          boss.attackExecuted = true
          damagePlayer(skill.damage, px, py, pz, events)
        }
      } else if (boss.attackKind === 'quake') {
        boss.subTimer -= dt
        if (boss.subTimer <= 0 && boss.subStep < 3) {
          const r = skill.radius * (0.65 + boss.subStep * 0.22)
          boss.subStep++
          boss.subTimer = 0.28
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: r, color: skill.color })
          if (py <= arenaHeight(px, pz) + 0.45 && Math.hypot(px - boss.x, pz - boss.z) <= r) {
            damagePlayer(Math.round(skill.damage * 0.75), px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'nova') {
        boss.yaw += 6 * dt
        boss.subTimer -= dt
        if (boss.subTimer <= 0 && boss.subStep < 2) {
          spawnRing(8, boss.subStep * (Math.PI / 8), 14.5, skill.damage, skill.color)
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: 3.4, color: skill.color })
          boss.subStep++
          boss.subTimer = 0.34
        }
      } else if (boss.attackKind === 'shell_spin') {
        boss.armored = true
        boss.spinSpeed = 16
        boss.yaw += boss.spinSpeed * dt
        const spinMove = cfg.speed * 1.95
        const spinLerp = Math.min(1, 10 * dt)
        boss.vx += (toPlayerX * spinMove - boss.vx) * spinLerp
        boss.vz += (toPlayerZ * spinMove - boss.vz) * spinLerp
        const [cx, cz] = clampToArena(boss.x + boss.vx * dt, boss.z + boss.vz * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
        boss.subTimer -= dt
        if (boss.subTimer <= 0) {
          boss.subTimer = 0.45
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: skill.radius * 0.75, color: skill.color })
          if (Math.hypot(px - boss.x, pz - boss.z) <= skill.radius * 0.75) {
            damagePlayer(Math.round(skill.damage * 0.7), px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'divebomb') {
        const t = Math.max(0, Math.min(1, 1 - boss.stateTimer / 0.48))
        const [cx, cz] = clampToArena(boss.x + (boss.targetX - boss.x) * Math.min(1, dt * 11), boss.z + (boss.targetZ - boss.z) * Math.min(1, dt * 11))
        boss.x = cx
        boss.z = cz
        boss.airLift = Math.max(0, 4.2 * (1 - t * 2.2))
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset + boss.airLift
        if (!boss.attackExecuted && boss.airLift <= 0.05) {
          boss.attackExecuted = true
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: skill.radius, color: skill.color })
          spawnRing(6, boss.yaw, 16, Math.round(skill.damage * 0.65), skill.color)
          if (Math.hypot(px - boss.x, pz - boss.z) <= skill.radius) {
            damagePlayer(skill.damage, px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'cataclysm') {
        boss.yaw += 5 * dt
        boss.subTimer -= dt
        if (boss.subTimer <= 0 && boss.subStep < 3) {
          const r = skill.radius * (0.65 + boss.subStep * 0.2)
          events.push({ type: 'shockwave', x: boss.x, y: boss.y, z: boss.z, radius: r, color: boss.subStep % 2 === 0 ? 0xff3b5c : 0x3ef2d6 })
          events.push({ type: 'cameraFx', fx: { shake: 0.45, axisBias: 'vertical' } })
          if (boss.subStep === 1) spawnRing(10, boss.yaw, 15, Math.round(skill.damage * 0.6), 0xff3b5c)
          if (Math.hypot(px - boss.x, pz - boss.z) <= r) {
            damagePlayer(Math.round(skill.damage * 0.72), px, py, pz, events)
          }
          boss.subStep++
          boss.subTimer = 0.34
        }
      } else if (boss.attackKind === 'maelstrom_orbit') {
        // Map 8 Overlord Badorg: Spiral Orbit (0..1.35s) -> Lock Lane -> Snap-Lunge (1.35..2.0s)
        const elapsed = 2.0 - boss.stateTimer
        if (elapsed < 1.35) {
          const orbitAng = state.elapsedTime * 4.4
          const desiredX = px + Math.cos(orbitAng) * 5.2
          const desiredZ = pz + Math.sin(orbitAng) * 5.2
          const [cx, cz] = clampToArena(boss.x + (desiredX - boss.x) * Math.min(1, dt * 6.5), boss.z + (desiredZ - boss.z) * Math.min(1, dt * 6.5))
          boss.x = cx
          boss.z = cz
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset
          boss.yaw = Math.atan2(px - boss.x, pz - boss.z)
          boss.subTimer -= dt
          if (boss.subTimer <= 0) {
            boss.subTimer = 0.42
            events.push({ type: 'telegraph', shape: 'donut_ring', x: boss.x, z: boss.z, radius: skill.radius * 0.85, duration: 0.4, color: skill.color, shaderKind: 'swirl' })
            events.push({ type: 'cameraFx', fx: { shake: 0.24, axisBias: 'radial' } })
          }
        } else {
          if (boss.subStep === 0) {
            boss.subStep = 1
            boss.attackDirX = toPlayerX
            boss.attackDirZ = toPlayerZ
            boss.yaw = Math.atan2(toPlayerX, toPlayerZ)
            events.push({ type: 'telegraph', shape: 'line_lane', x: boss.x, z: boss.z, rotY: boss.yaw, length: 13, width: 2.6, duration: 0.36, color: 0xff5a26, shaderKind: 'beam' })
            spawnRing(4, boss.yaw, 14.5, Math.round(skill.damage * 0.65), 0xff5a26, 'blade')
          }
          const lungeSpd = cfg.speed * 4.1
          const [cx, cz] = clampToArena(boss.x + boss.attackDirX * lungeSpd * dt, boss.z + boss.attackDirZ * lungeSpd * dt)
          boss.x = cx
          boss.z = cz
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset
          if (!boss.attackExecuted && Math.hypot(px - boss.x, pz - boss.z) <= cfg.radius + 1.15) {
            boss.attackExecuted = true
            events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: skill.color, radius: 4.8 })
            events.push({ type: 'cameraFx', fx: { shake: 0.52, axisBias: 'lateral' } })
            damagePlayer(skill.damage, px, py, pz, events)
          }
        }
      } else if (boss.attackKind === 'thunder_iaijutsu') {
        // Map 9 Shogun Koiorg: Side-Blink + Delayed Trail -> 2x Cross Slash
        const elapsed = 1.45 - boss.stateTimer
        if (boss.subStep === 0) {
          boss.subStep = 1
          const flankAng = Math.atan2(pz - boss.z, px - boss.x) + Math.PI * 0.5
          const startX = boss.x
          const startZ = boss.z
          const [bx, bz] = clampToArena(px + Math.cos(flankAng) * 4.2, pz + Math.sin(flankAng) * 4.2)
          boss.targetX = startX
          boss.targetZ = startZ
          const trailYaw = Math.atan2(bx - startX, bz - startZ)
          events.push({ type: 'telegraph', shape: 'line_lane', x: startX, z: startZ, rotY: trailYaw, length: Math.hypot(bx - startX, bz - startZ), width: 2.0, duration: 0.6, color: 0xffc436, shaderKind: 'beam' })
          events.push({ type: 'cameraFx', fx: { hitStopMs: 30, shake: 0.25, axisBias: 'lateral' } })
          boss.x = bx
          boss.z = bz
          boss.y = arenaHeight(bx, bz) + cfg.heightOffset
          boss.attackDirX = (px - bx) / (Math.hypot(px - bx, pz - bz) || 1)
          boss.attackDirZ = (pz - bz) / (Math.hypot(px - bx, pz - bz) || 1)
          boss.yaw = Math.atan2(boss.attackDirX, boss.attackDirZ)
        } else if (boss.subStep === 1 && elapsed >= 0.58) {
          boss.subStep = 2
          boss.attackExecuted = false
          events.push({ type: 'impactBurst', mapLevel, x: (boss.x + boss.targetX) * 0.5, y: boss.y, z: (boss.z + boss.targetZ) * 0.5, color: 0xffc436, radius: 4.2 })
          events.push({ type: 'telegraph', shape: 'cross_x', x: px, z: pz, radius: skill.radius, duration: 0.4, color: 0xffc436, shaderKind: 'beam' })
          events.push({ type: 'cameraFx', fx: { shake: 0.42, axisBias: 'lateral', fovKick: 2.0 } })
          spawnRing(6, boss.yaw, 17, Math.round(skill.damage * 0.65), 0xffc436, 'bolt')
          boss.attackDirX = toPlayerX
          boss.attackDirZ = toPlayerZ
          boss.yaw = Math.atan2(toPlayerX, toPlayerZ)
        }
        const slashSpd = cfg.speed * 3.4
        const [cx, cz] = clampToArena(boss.x + boss.attackDirX * slashSpd * dt, boss.z + boss.attackDirZ * slashSpd * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
        if (!boss.attackExecuted && Math.hypot(px - boss.x, pz - boss.z) <= cfg.radius + 1.05) {
          boss.attackExecuted = true
          damagePlayer(skill.damage, px, py, pz, events)
        }
      } else if (boss.attackKind === 'magma_fissure') {
        // Map 10 Titan Keporg: 1-2-BOOM Alternating Claw Smash + 3-Pillar Fissure Line
        boss.subTimer -= dt
        if (boss.subTimer <= 0 && boss.subStep < 3) {
          const step = boss.subStep
          boss.subStep++
          boss.subTimer = step < 2 ? 0.46 : 0.65
          if (step < 2) {
            const side = step === 0 ? -1 : 1
            const sx = boss.x + (-toPlayerZ * side * 1.4 + toPlayerX * 1.8)
            const sz = boss.z + (toPlayerX * side * 1.4 + toPlayerZ * 1.8)
            events.push({ type: 'telegraph', shape: 'cone_sector', x: sx, z: sz, rotY: Math.atan2(toPlayerX, toPlayerZ), radius: 4.2, duration: 0.38, color: 0xff364d, shaderKind: 'fissure' })
            events.push({ type: 'impactBurst', mapLevel, x: sx, y: boss.y, z: sz, color: 0xff364d, radius: 4.0 })
            events.push({ type: 'cameraFx', fx: { shake: 0.32, axisBias: 'vertical' } })
            if (Math.hypot(px - sx, pz - sz) <= 4.0) damagePlayer(Math.round(skill.damage * 0.7), px, py, pz, events)
          } else {
            const dirYaw = Math.atan2(toPlayerX, toPlayerZ)
            events.push({ type: 'telegraph', shape: 'line_lane', x: boss.x, z: boss.z, rotY: dirYaw, length: 9.5, width: 2.8, duration: 0.45, color: 0xff364d, shaderKind: 'fissure' })
            events.push({ type: 'cameraFx', fx: { shake: 0.65, axisBias: 'vertical', verticalDip: 0.28 } })
            for (let p = 1; p <= 3; p++) {
              const [fx, fz] = clampToArena(boss.x + toPlayerX * p * 2.6, boss.z + toPlayerZ * p * 2.6)
              events.push({ type: 'impactBurst', mapLevel, x: fx, y: arenaHeight(fx, fz), z: fz, color: 0xff4526, radius: 3.1 })
              if (Math.hypot(px - fx, pz - fz) <= 3.0 && py <= arenaHeight(px, pz) + 0.55) {
                damagePlayer(skill.damage, px, py, pz, events)
              }
            }
            spawnRing(5, dirYaw, 13.5, Math.round(skill.damage * 0.6), 0xff4526, 'rock')
          }
        }
      } else if (boss.attackKind === 'prism_laser_sweep') {
        // Map 11 Nova Storg: Retreat -> 360 Dual-Beam Laser Sweep + prism_split_3 crystals
        const elapsed = 2.8 - boss.stateTimer
        if (elapsed < 0.42) {
          const [cx, cz] = clampToArena(boss.x - toPlayerX * cfg.speed * 2.0 * dt, boss.z - toPlayerZ * cfg.speed * 2.0 * dt)
          boss.x = cx
          boss.z = cz
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset
          boss.yaw = Math.atan2(toPlayerX, toPlayerZ)
        } else {
          const sweepAngle = boss.yaw + ((elapsed - 0.42) / 2.38) * Math.PI * 2
          const beamLen = 15.5
          events.push({ type: 'beamSweep', x: boss.x, y: boss.y + 1.1, z: boss.z, angle: sweepAngle, length: beamLen, color: skill.color, active: true })
          const bx1 = boss.x + Math.sin(sweepAngle) * beamLen
          const bz1 = boss.z + Math.cos(sweepAngle) * beamLen
          const bx2 = boss.x - Math.sin(sweepAngle) * beamLen
          const bz2 = boss.z - Math.cos(sweepAngle) * beamLen
          const groundedHit = py <= arenaHeight(px, pz) + 0.75
          if (
            groundedHit &&
            (pointToSegmentDistSq(px, pz, boss.x, boss.z, bx1, bz1) <= 0.85 * 0.85 ||
              pointToSegmentDistSq(px, pz, boss.x, boss.z, bx2, bz2) <= 0.85 * 0.85)
          ) {
            damagePlayer(Math.round(skill.damage * 0.85), px, py, pz, events)
          }
          boss.subTimer -= dt
          if (boss.subTimer <= 0) {
            boss.subTimer = 0.65
            events.push({ type: 'cameraFx', fx: { shake: 0.2, axisBias: 'radial' } })
            spawnRing(4, sweepAngle, 15.5, Math.round(skill.damage * 0.75), skill.color, 'crystal', 'prism_split_3')
          }
        }
      } else if (boss.attackKind === 'reactor_ricochet') {
        // Map 12 Aegis Penyorg: 3x High-Speed Wall-Bounce Ricochet (Parryable for Instant Stagger!)
        boss.armored = true
        boss.spinSpeed = 18
        boss.yaw += boss.spinSpeed * dt
        const ricSpd = cfg.speed * 3.85
        const nextX = boss.x + boss.attackDirX * ricSpd * dt
        const nextZ = boss.z + boss.attackDirZ * ricSpd * dt
        if (!arenaWalkable(nextX, nextZ) && boss.subStep < 3) {
          boss.subStep++
          boss.attackExecuted = false
          events.push({ type: 'telegraph', shape: 'hex_zone', x: boss.x, z: boss.z, radius: 4.4, duration: 0.5, color: 0x25ff96, shaderKind: 'fresnel' })
          events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: 0x25ff96, radius: 4.4 })
          events.push({ type: 'cameraFx', fx: { shake: 0.48, axisBias: 'radial' } })
          spawnRing(4, boss.yaw, 13.5, Math.round(skill.damage * 0.65), 0x25ff96, 'hex', 'hex_ring_burst')
          boss.attackDirX = toPlayerX
          boss.attackDirZ = toPlayerZ
        } else {
          const [cx, cz] = clampToArena(nextX, nextZ)
          boss.x = cx
          boss.z = cz
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset
        }
        if (!boss.attackExecuted && Math.hypot(px - boss.x, pz - boss.z) <= cfg.radius + 1.0) {
          boss.attackExecuted = true
          const outcome = damagePlayer(skill.damage, px, py, pz, events)
          if (outcome === 'parried') {
            boss.armored = false
            boss.stateTimer = 0
            addBossStagger(55, events)
          }
        }
      } else if (boss.attackKind === 'crescent_strafe') {
        // Map 13 Eclipse Mantorg: Curved Low Swoop + 3 Delayed Crescent Bombs -> Rear Fake-Dive
        const elapsed = 2.05 - boss.stateTimer
        if (elapsed < 1.15) {
          if (boss.subStep === 0) {
            boss.subStep = 1
            events.push({ type: 'cameraFx', fx: { fovKick: 3.5 } })
          }
          const swoopSpd = cfg.speed * 2.55
          const curveX = boss.attackDirX * 0.72 - boss.attackDirZ * 0.68
          const curveZ = boss.attackDirZ * 0.72 + boss.attackDirX * 0.68
          const [cx, cz] = clampToArena(boss.x + curveX * swoopSpd * dt, boss.z + curveZ * swoopSpd * dt)
          boss.x = cx
          boss.z = cz
          boss.airLift = 0.85
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset + boss.airLift
          boss.yaw = Math.atan2(curveX, curveZ)
          boss.subTimer -= dt
          if (boss.subTimer <= 0 && boss.subStep <= 3) {
            boss.subStep++
            boss.subTimer = 0.34
            events.push({ type: 'telegraph', shape: 'circle', x: boss.x, z: boss.z, radius: 2.8, duration: 0.85, color: 0x2ee6ff, shaderKind: 'fresnel' })
            state.projectiles.push({
              id: nextProjectileId++,
              fromPlayer: false,
              x: boss.x,
              y: arenaHeight(boss.x, boss.z) + 0.35,
              z: boss.z,
              vx: 0,
              vy: 0,
              vz: 0,
              damage: Math.round(skill.damage * 0.72),
              life: 1.0,
              radius: 0.65,
              color: 0x2ee6ff,
              shape: 'blade',
              trailColor: 0xff38b8,
              spinSpeed: 16,
              behavior: 'delayed_crescent_bomb',
              detonateAt: 0.85,
            })
          }
        } else if (elapsed < 1.55) {
          if (boss.subStep < 5) {
            boss.subStep = 5
            const [rx, rz] = clampToArena(px - toPlayerX * 3.2, pz - toPlayerZ * 3.2)
            boss.targetX = rx
            boss.targetZ = rz
            events.push({ type: 'telegraph', shape: 'circle', x: rx, z: rz, radius: skill.radius * 0.85, duration: 0.45, color: 0x2ee6ff, shaderKind: 'fresnel' })
          }
          boss.airLift = 4.4
          boss.y = arenaHeight(boss.x, boss.z) + cfg.heightOffset + boss.airLift
        } else {
          const diveT = Math.min(1, (elapsed - 1.55) / 0.45)
          const [cx, cz] = clampToArena(boss.x + (boss.targetX - boss.x) * Math.min(1, dt * 12), boss.z + (boss.targetZ - boss.z) * Math.min(1, dt * 12))
          boss.x = cx
          boss.z = cz
          boss.airLift = Math.max(0, 4.4 * (1 - diveT * 2.1))
          boss.y = arenaHeight(cx, cz) + cfg.heightOffset + boss.airLift
          if (!boss.attackExecuted && boss.airLift <= 0.1) {
            boss.attackExecuted = true
            events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: 0x2ee6ff, radius: skill.radius })
            events.push({ type: 'cameraFx', fx: { shake: 0.62, axisBias: 'vertical', verticalDip: 0.22 } })
            if (Math.hypot(px - boss.x, pz - boss.z) <= skill.radius * 0.9) {
              damagePlayer(skill.damage, px, py, pz, events)
            }
          }
        }
      } else if (boss.attackKind === 'abyssal_blink_slam') {
        // Map 14 Emperor Cyborg Gurtorg: (1) Blink Back-Swipe -> (2) Ring Collapse -> (3) Crown Cataclysm Spiral
        boss.subTimer -= dt
        if (boss.subTimer <= 0 && boss.subStep < 3) {
          const step = boss.subStep
          boss.subStep++
          boss.subTimer = 0.76
          if (step === 0) {
            const [bx, bz] = clampToArena(px - toPlayerX * 3.8, pz - toPlayerZ * 3.8)
            events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: 0x35f0ff, radius: 3.0 })
            boss.x = bx
            boss.z = bz
            boss.y = arenaHeight(bx, bz) + cfg.heightOffset
            boss.yaw = Math.atan2(px - bx, pz - bz)
            events.push({ type: 'telegraph', shape: 'cone_sector', x: bx, z: bz, rotY: boss.yaw, radius: 4.8, duration: 0.45, color: 0xff224b, shaderKind: 'fresnel' })
            events.push({ type: 'cameraFx', fx: { shake: 0.35, axisBias: 'lateral' } })
            if (Math.hypot(px - bx, pz - bz) <= 4.4) damagePlayer(Math.round(skill.damage * 0.7), px, py, pz, events)
          } else if (step === 1) {
            events.push({ type: 'telegraph', shape: 'donut_ring', x: boss.x, z: boss.z, radius: skill.radius, duration: 0.62, color: 0x35f0ff, shaderKind: 'fresnel' })
            events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: 0x35f0ff, radius: skill.radius * 0.82 })
            events.push({ type: 'cameraFx', fx: { shake: 0.50, axisBias: 'radial' } })
            const dRing = Math.hypot(px - boss.x, pz - boss.z)
            if (dRing >= 2.8 && dRing <= skill.radius * 0.92) {
              damagePlayer(Math.round(skill.damage * 0.78), px, py, pz, events)
            }
          } else {
            events.push({ type: 'impactBurst', mapLevel, x: boss.x, y: boss.y, z: boss.z, color: 0xff224b, radius: skill.radius })
            events.push({ type: 'cameraFx', fx: { shake: 0.78, axisBias: 'vertical', verticalDip: 0.32, fovKick: -2.8 } })
            spawnRing(12, boss.yaw, 15.8, Math.round(skill.damage * 0.68), 0xff224b, 'spear')
            if (Math.hypot(px - boss.x, pz - boss.z) <= skill.radius * 0.85) {
              damagePlayer(skill.damage, px, py, pz, events)
            }
          }
        }
      }

      if (boss.stateTimer <= 0 && state.status === 'fighting') {
        boss.state = 'recover'
        boss.stateTimer = boss.phase === 2 ? 0.55 : 0.85
        settle(boss)
        if (king) {
          const { rest, next } = kingRest(boss, pool, rng)
          boss.stateTimer = rest
          boss.next = next
        }
      }
    } else if (boss.state === 'recover') {
      const decel = Math.min(1, 6 * dt)
      boss.vx += (0 - boss.vx) * decel
      boss.vz += (0 - boss.vz) * decel
      if (Math.hypot(boss.vx, boss.vz) > 0.01) {
        const [cx, cz] = clampToArena(boss.x + boss.vx * dt, boss.z + boss.vz * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
      }
      boss.stateTimer -= dt
      if (boss.stateTimer <= 0) {
        boss.vx = 0
        boss.vz = 0
        const { next } = boss
        boss.next = null
        boss.chain = next ? boss.chain + 1 : 0
        if (next) {
          begin(next)
        } else {
          boss.state = 'chase'
          boss.stateTimer = king ? 2.25 - 0.15 * boss.fury : 2.2
        }
      }
    } else if (boss.state === 'rise') {
      boss.stateTimer -= dt
      const share = 1 - Math.max(0, boss.stateTimer) / (RISE_TIME - RISE_FROM)
      if (share > 0) boss.hp = Math.max(boss.hp, Math.min(1, share) * boss.maxHp)
      if (boss.stateTimer <= 0) {
        boss.hp = boss.maxHp
        boss.state = 'chase'
        boss.stateTimer = 1.8
      }
    } else if (boss.state === 'staggered') {
      const decel = Math.min(1, 8 * dt)
      boss.vx += (0 - boss.vx) * decel
      boss.vz += (0 - boss.vz) * decel
      if (Math.hypot(boss.vx, boss.vz) > 0.01) {
        const [cx, cz] = clampToArena(boss.x + boss.vx * dt, boss.z + boss.vz * dt)
        boss.x = cx
        boss.z = cz
        boss.y = arenaHeight(cx, cz) + cfg.heightOffset
      }
      boss.stateTimer -= dt
      if (boss.stateTimer <= 0) {
        boss.vx = 0
        boss.vz = 0
        boss.stagger = 0
        boss.state = 'chase'
        boss.stateTimer = 2.0
      }
    }

    // Step projectiles (including 3 special Rage behaviors)
    if (state.projectiles.length > 0 && state.status === 'fighting') {
      const remaining: Projectile[] = []
      const spawnedExtra: Projectile[] = []
      for (const p of state.projectiles) {
        if (p.behavior === 'delayed_crescent_bomb' && p.detonateAt !== undefined) {
          p.detonateAt -= dt
          p.life -= dt
          if (p.detonateAt <= 0 || p.life <= 0) {
            events.push({ type: 'impactBurst', mapLevel: cfg.mapIndex + 1, x: p.x, y: p.y, z: p.z, color: p.color, radius: 2.9 })
            if (Math.hypot(px - p.x, pz - p.z) <= 2.9) {
              damagePlayer(p.damage, px, py, pz, events)
            }
            continue
          }
          remaining.push(p)
          continue
        }

        if (p.behavior === 'sky_bolt') {
          p.detonateAt = (p.detonateAt ?? 0) - dt
          if (p.detonateAt > 0) {
            remaining.push(p)
            continue
          }
          events.push({ type: 'skyBolt', x: p.x, y: p.y, z: p.z, radius: p.radius, color: p.color })
          if (Math.hypot(px - p.x, pz - p.z) <= p.radius) damagePlayer(p.damage, px, py, pz, events)
          continue
        }
        if (p.behavior === 'mine' || p.behavior === 'anchor') {
          const before = p.detonateAt ?? 0
          p.detonateAt = before - dt
          p.life -= dt
          if (p.life <= 0) continue
          if (p.behavior === 'mine') {
            const ground = arenaHeight(p.x, p.z) + 0.45
            if (p.vx !== 0 || p.vz !== 0 || p.y > ground) {
              p.vy -= MINE_GRAVITY * dt
              p.x += p.vx * dt
              p.y += p.vy * dt
              p.z += p.vz * dt
              if (p.vy < 0 && p.y <= ground) Object.assign(p, { y: ground, vx: 0, vy: 0, vz: 0 })
            }
            if (before > MINE_WARNING && p.detonateAt <= MINE_WARNING) {
              events.push({ type: 'telegraph', shape: 'circle', x: p.x, z: p.z, radius: p.radius, duration: MINE_WARNING, color: p.color })
            }
          }
          if (before > 0 && p.detonateAt <= 0) {
            events.push({ type: 'blast', kind: p.behavior, x: p.x, y: arenaHeight(p.x, p.z), z: p.z, radius: p.radius, color: p.color })
            if (Math.hypot(px - p.x, pz - p.z) <= p.radius) damagePlayer(p.damage, px, py, pz, events, true)
          }
          // A mine is gone; an anchor stays where it fell.
          if (p.behavior === 'anchor' || p.detonateAt > 0) remaining.push(p)
          continue
        }
        if (p.behavior === 'tide_ring') {
          p.radius += (p.speed ?? TIDE_SPEED) * dt
          p.life -= dt
          if (p.life <= 0 || p.radius <= 0.3) continue
          const gap = Math.abs(Math.hypot(px - p.x, pz - p.z) - p.radius)
          if (!p.spent && gap <= TIDE_WIDTH && py - arenaHeight(px, pz) <= TIDE_HEIGHT) {
            p.spent = damagePlayer(p.damage, px, py, pz, events, true) !== 'ignored'
          }
          remaining.push(p)
          continue
        }
        if (p.behavior === 'homing' && !p.fromPlayer) {
          // Slow at the turn, so a roll at the last moment shakes it off.
          const speed = Math.max(5.4, Math.hypot(p.vx, p.vz) - 4 * dt)
          const turn = dampAngle(Math.atan2(p.vx, p.vz), Math.atan2(px - p.x, pz - p.z), 2.3, dt)
          p.vx = Math.sin(turn) * speed
          p.vz = Math.cos(turn) * speed
          p.y += (py + 0.95 - p.y) * Math.min(1, 2.5 * dt)
        }

        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        p.life -= dt
        if (p.behavior === 'breath') p.y = Math.max(p.y, arenaHeight(p.x, p.z) + 0.7)

        if (!p.fromPlayer && !arenaWalkable(p.x, p.z)) {
          if (p.behavior === 'prism_split_3') {
            const inward = Math.atan2(-p.x, -p.z)
            for (const off of [-0.6, 0, 0.6]) {
              const a = inward + off
              spawnedExtra.push({
                id: nextProjectileId++,
                fromPlayer: false,
                x: p.x * 0.94,
                y: p.y,
                z: p.z * 0.94,
                vx: Math.sin(a) * 13,
                vy: 0,
                vz: Math.cos(a) * 13,
                damage: Math.round(p.damage * 0.65),
                life: 1.4,
                radius: 0.3,
                color: 0x3ef2ff,
                shape: 'crystal',
                behavior: 'standard',
              })
            }
            events.push({ type: 'impactBurst', mapLevel: cfg.mapIndex + 1, x: p.x, y: p.y, z: p.z, color: p.color, radius: 2.0 })
            continue
          } else if (p.behavior === 'hex_ring_burst') {
            events.push({ type: 'telegraph', shape: 'hex_zone', x: p.x, z: p.z, radius: 2.6, duration: 0.35, color: p.color, shaderKind: 'fresnel' })
            events.push({ type: 'impactBurst', mapLevel: cfg.mapIndex + 1, x: p.x, y: p.y, z: p.z, color: p.color, radius: 2.6 })
            if (Math.hypot(px - p.x, pz - p.z) <= 2.6) damagePlayer(Math.round(p.damage * 0.7), px, py, pz, events)
            continue
          }
        }

        if (p.life <= 0) {
          if (!p.fromPlayer && (p.behavior === 'hex_ring_burst' || p.behavior === 'homing')) {
            events.push({ type: 'impactBurst', mapLevel: cfg.mapIndex + 1, x: p.x, y: p.y, z: p.z, color: p.color, radius: p.behavior === 'homing' ? 1.3 : 2.5 })
          }
          chargedProjectileIds.delete(p.id)
          continue
        }

        if (p.fromPlayer) {
          if (boss.state !== 'dead' && !boss.veiled && boss.airLift > OUT_OF_REACH && Math.hypot(p.x - boss.x, p.z - boss.z) <= p.radius + cfg.radius) {
            const plen = Math.hypot(p.vx, p.vz)
            const isCharged = chargedProjectileIds.delete(p.id)
            if (boss.stance && p.shape !== 'mine') {
              // Shots are thrown back at whoever fired them.
              events.push({ type: 'rangedDeflect', x: boss.x, y: boss.y + 1, z: boss.z, damage: 0 })
              remaining.push({ ...p, id: nextProjectileId++, fromPlayer: false, vx: toPlayerX * 19, vz: toPlayerZ * 19, damage: 16, life: 1.6, color: cfg.uniqueSkill.color })
              continue
            }
            if (boss.rangedShield) {
              const deflectedDmg = Math.max(1, Math.round(p.damage * 0.2))
              boss.hp = Math.max(0, boss.hp - deflectedDmg)
              boss.hitFlash = 0.16
              events.push({
                type: 'rangedDeflect',
                x: boss.x,
                y: boss.y + 1.0,
                z: boss.z,
                damage: deflectedDmg,
              })
              checkBossTransitions(events)
              continue
            }
            const hitApplied = damageBoss(
              p.damage,
              WEAPONS.pulse_blaster.knockback,
              plen > 1e-6 ? p.vx / plen : 0,
              plen > 1e-6 ? p.vz / plen : -1,
              isCharged,
              p.color,
              events,
            )
            if (hitApplied) {
              addBossStagger(p.shape === 'mine' ? 34 : isCharged ? 14 : 7, events)
              consecutiveRangedHits += 1
              if (consecutiveRangedHits >= 3 && state.status === 'fighting' && boss.state !== 'staggered') {
                boss.rangedShield = true
              }
            }
            continue
          }
        } else {
          if (Math.hypot(p.x - px, p.z - pz) <= p.radius + PLAYER_HIT_RADIUS) {
            const outcome = damagePlayer(p.damage, px, py, pz, events, true)
            if (outcome === 'parried') {
              const rdx = boss.x - p.x
              const rdz = boss.z - p.z
              const rlen = Math.hypot(rdx, rdz) || 1
              const spd = Math.max(22, Math.hypot(p.vx, p.vz) * 1.6)
              remaining.push({
                id: nextProjectileId++,
                fromPlayer: true,
                x: p.x,
                y: p.y,
                z: p.z,
                vx: (rdx / rlen) * spd,
                vy: 0,
                vz: (rdz / rlen) * spd,
                damage: Math.round(p.damage * 1.8),
                life: 1.6,
                radius: p.radius + 0.15,
                color: 0xffe066,
              })
            }
            continue
          }
        }
        remaining.push(p)
      }
      if (spawnedExtra.length > 0) remaining.push(...spawnedExtra)
      state.projectiles = remaining
    }

    return events
  }

  /** Seconds during which blows pass over the hero, for example while knocked down. */
  function grantGrace(seconds: number): void {
    if (Number.isFinite(seconds)) hurtInvulnTimer = Math.max(hurtInvulnTimer, seconds)
  }

  function getPlayerPull(px: number, pz: number): [number, number] {
    const boss = state.boss
    if (state.status !== 'fighting' || boss.state !== 'telegraph' || (boss.attackKind !== 'vortex' && boss.attackKind !== 'maw_devour')) {
      return [0, 0]
    }
    const dx = boss.x - px
    const dz = boss.z - pz
    const d = Math.hypot(dx, dz)
    if (d < 1.8 || d > 12.5) return [0, 0]
    // The maw only draws in what is in front of it.
    if (boss.attackKind === 'maw_devour' && (dx * boss.attackDirX + dz * boss.attackDirZ) / d > -0.35) return [0, 0]
    const strength = (boss.attackKind === 'maw_devour' ? 4.6 : 3.2) * (1 - d / 13.5)
    return [(dx / d) * strength, (dz / d) * strength]
  }

  load()

  return {
    state,
    hasRelic,
    selectMap,
    equipWeapon,
    equipCosmetic,
    unequipAllCosmetics,
    getCosmeticBuffs,
    equipWeaponSkin,
    unequipAllWeaponSkins,
    heal,
    triggerDodge,
    startShield,
    setShielding,
    commitAttack,
    performAttack,
    performSpin,
    grantGrace,
    getPlayerPull,
    step,
    save,
    load,
    resetProgress,
  }
}

export type CombatEngine = ReturnType<typeof createCombatEngine>

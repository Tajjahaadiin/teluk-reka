import type * as THREE from 'three'
import { BOSS_ROSTER } from './bosses.ts'
import { SPIN_SKILL, type BossState, type RankGrade, type RelicId, type WeaponId } from './types.ts'

export interface CombatHudActions {
  onEquipWeapon: (weapon: WeaponId) => void
  onTriggerSpin: () => void
  onHeal: () => void
  onToggleLockOn: () => void
  onToggleMute: () => void
  onSelectMap: (mapIndex: number) => void
  onUnlockAllMaps?: () => void
  onRetry: () => void
  onNextMap: () => void
}

export interface CombatHudSnapshot {
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  potions: number
  maxPotions: number
  blasterAmmo?: number
  maxBlasterAmmo?: number
  equippedWeapon: WeaponId
  spinCooldown: number
  spinMaxCooldown: number
  comboStep: 0 | 1 | 2
  comboTimer: number
  status: 'fighting' | 'victory' | 'defeat'
  elapsedTime: number
  mapIndex: number
  unlockedMaps: number
  clearedMaps: readonly number[]
  bestTimes: Readonly<Record<number, number>>
  bestRanks?: Readonly<Record<number, RankGrade>>
  lastRank?: RankGrade | null
  unlockedRelics?: readonly RelicId[]
  duelStats?: {
    readonly damageTaken: number
    readonly perfectParries: number
    readonly perfectDodges: number
    readonly staggerBreaks: number
  }
  boss: BossState
  lockOn: boolean
  muted: boolean
  shielding?: boolean
  parryActive?: boolean
}

export type DamageNumberExtra =
  | string
  | boolean
  | { readonly label?: string; readonly execution?: boolean }

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = Math.floor(safe % 60)
  const tenths = Math.floor((safe % 1) * 10)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}

function formatTargetMinSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function hexCss(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`
}

const ICONS = {
  timer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6"/><path d="M12 2v3"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>`,
  sfxOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5.5a9.5 9.5 0 0 1 0 13"/></svg>`,
  sfxOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`,
  skull: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C7.03 2 3 5.58 3 10c0 2.52 1.24 4.78 3.2 6.26V19a1 1 0 0 0 1 1h1.5v-2h1.5v2h3.6v-2h1.5v2H16.8a1 1 0 0 0 1-1v-2.74C19.76 14.78 21 12.52 21 10c0-4.42-4.03-8-9-8zm-3.5 9.5a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zm7 0a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zm-4.5 3 1-2 1 2h-2z"/></svg>`,
  fists: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 11V7.5a1.5 1.5 0 0 1 3 0V10"/><path d="M10 10V6.5a1.5 1.5 0 0 1 3 0V10"/><path d="M13 10V7a1.5 1.5 0 0 1 3 0v3.5"/><path d="M16 10.5V9a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-2a5.5 5.5 0 0 1-5.5-5.5v-2A1.5 1.5 0 0 1 7 11h1.5"/></svg>`,
  spear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20 15 9"/><path d="m14 6 6-2-2 6-4-4Z" fill="currentColor" fill-opacity="0.28"/><path d="m11.5 10.5 2 2"/></svg>`,
  blaster: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h13l3 2-1.5 3H12l-2 5H6.5L8 15H3z"/><line x1="19" y1="10" x2="21.5" y2="10"/><circle cx="7.5" cy="12.5" r="1" fill="currentColor"/></svg>`,
  spin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3.2-6.9"/><polyline points="21 3 21 9 15 9"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3Z" fill="currentColor" fill-opacity="0.22"/><path d="M12 8v6"/><path d="M9 11h6"/></svg>`,
  heal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v4.2L5.5 15a4 4 0 0 0 3.5 6h6a4 4 0 0 0 3.5-6L14 7.2V3"/><path d="M8 15h8"/></svg>`,
} as const

const RELIC_ICONS: Record<RelicId, string> = {
  badorg_core: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 10c2.5-4 7.5-4 11 0-3.5 4-8.5 4-11 0Z"/><path d="M14 10l3-2.5v5L14 10Z"/></svg>`,
  koiorg_fin: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 15c1-5 5-9 12-10-1 7-5 11-12 10Z"/><path d="M8 12l4-4"/></svg>`,
  keporg_claw: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 15a5 5 0 0 1 0-10c2 0 3 1.5 2 3.5L11 10l-3 1.5c1 2 0 3.5-2 3.5Z"/><path d="M12 13l4 3"/></svg>`,
  storg_prism: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="10 2 12.2 7.4 18 7.8 13.5 11.6 15 17.5 10 14.3 5 17.5 6.5 11.6 2 7.8 7.8 7.4"/></svg>`,
  penyorg_shell: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="10 3 16 6.5 16 13.5 10 17 4 13.5 4 6.5"/><circle cx="10" cy="10" r="2.2"/></svg>`,
  mantorg_wing: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11 10 5l8 6-8 4-8-4Z"/><path d="M10 15v3"/></svg>`,
  gurtorg_crown: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 15 4.5 6l4 4L10 4l1.5 6 4-4L17 15H3Z"/></svg>`,
  rage_badorg_core: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10c2.5-4 7.5-4 11 0-3.5 4-8.5 4-11 0Z"/><path d="M14 10l3-2.5v5L14 10Z"/></svg>`,
  rage_koiorg_fin: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 15c1-5 5-9 12-10-1 7-5 11-12 10Z"/><path d="M8 12l4-4"/></svg>`,
  rage_keporg_claw: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15a5 5 0 0 1 0-10c2 0 3 1.5 2 3.5L11 10l-3 1.5c1 2 0 3.5-2 3.5Z"/><path d="M12 13l4 3"/></svg>`,
  rage_storg_prism: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><polygon points="10 2 12.2 7.4 18 7.8 13.5 11.6 15 17.5 10 14.3 5 17.5 6.5 11.6 2 7.8 7.8 7.4"/></svg>`,
  rage_penyorg_shell: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><polygon points="10 3 16 6.5 16 13.5 10 17 4 13.5 4 6.5"/><circle cx="10" cy="10" r="2.4"/></svg>`,
  rage_mantorg_wing: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11 10 5l8 6-8 4-8-4Z"/><path d="M10 15v3"/></svg>`,
  rage_gurtorg_crown: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 15 4.5 6l4 4L10 4l1.5 6 4-4L17 15H3Z"/></svg>`,
}

const RANK_LABELS: Record<RankGrade, string> = {
  S: 'S · SEMPURNA',
  A: 'A · UNGGUL',
  B: 'B · SOLID',
  C: 'C · SELESAI',
}

export function createCombatHud(actions: CombatHudActions) {
  const root = document.createElement('div')
  root.className = 'combat-hud'

  const relicMedalsHtml = BOSS_ROSTER.map(b => {
    const color = hexCss(b.relic.color)
    return `<span class="relic-medal locked" data-relic="${b.relic.id}" style="--relic-color:${color}" tabindex="0" title="${b.relic.name}: ${b.relic.effect}" aria-label="${b.relic.name}: ${b.relic.effect}">${RELIC_ICONS[b.relic.id]}</span>`
  }).join('')

  const miniRelicsHtml = BOSS_ROSTER.map(b => {
    const color = hexCss(b.relic.color)
    return `<span class="mini-relic locked" data-mini-relic="${b.relic.id}" style="--relic-color:${color}" title="${b.relic.name}: ${b.relic.effect}">${RELIC_ICONS[b.relic.id]}</span>`
  }).join('')

  root.innerHTML = `
    <div class="combat-vignette" id="combat-vignette" aria-hidden="true"></div>
    <div class="combat-dmg-layer" id="combat-dmg-layer" aria-hidden="true"></div>
    <div class="combat-lock-reticle" id="combat-lock-reticle" hidden aria-hidden="true"><span></span><i></i></div>

    <div class="combat-relic-card" id="hud-relic-strip" aria-label="Relic Aktif">
      <div class="relic-card-label" id="hud-relic-label">RELIC AKTIF: 0/${BOSS_ROSTER.length}</div>
      <div class="relic-medals" id="hud-relic-dots">${relicMedalsHtml}</div>
    </div>

    <section class="combat-boss-bar" id="combat-boss-bar" aria-label="Status Boss">
      <span class="boss-wing left" aria-hidden="true"></span>
      <span class="boss-wing right" aria-hidden="true"></span>

      <div class="boss-header-row">
        <div class="boss-id">
          <span class="boss-map-tag" id="boss-map-tag">MAP 1</span>
          <span class="boss-sep">·</span>
          <strong class="boss-name" id="boss-name">KOMANDAN BADORG</strong>
        </div>
        <div class="boss-badges">
          <span class="boss-shield-pill" id="boss-ranged-shield" hidden>${ICONS.shield}<span>Adaptive Shield</span></span>
          <span class="boss-enraged" id="boss-enraged" hidden>PHASE-2</span>
          <span class="boss-stagger-badge" id="boss-stagger-badge" hidden>⚡ STAGGERED · 2.5×</span>
        </div>
      </div>

      <div class="boss-hp-meta">
        <span class="boss-hp-tag">HP</span>
        <span class="boss-hp-text" id="boss-hp-text">400 / 400</span>
      </div>

      <div class="boss-track-wrap">
        <div class="boss-track">
          <div class="boss-fill-trail" id="boss-hp-trail"></div>
          <div class="boss-fill" id="boss-hp-fill"></div>
          <div class="boss-segments" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>
        <div class="boss-skull-crest" id="boss-phase-tick" title="Batas Phase-2 (50% HP)" aria-hidden="true">
          ${ICONS.skull}
        </div>
      </div>

      <div class="boss-stagger-row">
        <span class="boss-stagger-label">STAGGER</span>
        <div class="boss-stagger-track" aria-label="Stagger Boss">
          <div class="boss-stagger-fill" id="boss-stagger-fill"></div>
          <div class="boss-stagger-segs" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>
      </div>
    </section>

    <div class="combat-top-right">
      <div class="timer-card" aria-label="Waktu Duel">
        <span class="timer-icon">${ICONS.timer}</span>
        <div class="timer-meta">
          <strong id="hud-timer">00:00.0</strong>
          <small id="hud-target-time">S ≤ 00:45</small>
        </div>
      </div>
      <div class="utility-bar">
        <button type="button" class="util-btn" id="hud-btn-map">
          <span class="util-ico">${ICONS.map}</span>
          <span class="util-txt"><kbd>[N]</kbd><small id="hud-map-count">PETA (1/${BOSS_ROSTER.length})</small></span>
        </button>
        <button type="button" class="util-btn" id="hud-btn-lock" aria-pressed="false">
          <span class="util-ico">${ICONS.lock}</span>
          <span class="util-txt"><kbd>[T]</kbd><small id="hud-lock-lbl">LOCK</small></span>
        </button>
        <button type="button" class="util-btn" id="hud-btn-mute" aria-pressed="false">
          <span class="util-ico" id="hud-mute-ico">${ICONS.sfxOn}</span>
          <span class="util-txt"><kbd>[M]</kbd><small id="hud-mute-lbl">SFX</small></span>
        </button>
      </div>
    </div>

    <div class="combat-banner" id="combat-banner" data-tone="intro" hidden>
      <div class="banner-title" id="banner-title"></div>
      <div class="banner-sub" id="banner-sub"></div>
    </div>

    <section class="combat-player-stats" id="combat-player-stats" aria-label="Status Pemain">
      <div class="combo-badge" id="hud-combo" hidden>COMBO x2</div>
      <div class="stat-row">
        <span class="stat-label">HP</span>
        <div class="stat-track"><i class="stat-fill hp" id="player-hp-fill"></i></div>
        <b class="stat-val" id="player-hp-val">120 / 120</b>
      </div>
      <div class="stat-row">
        <span class="stat-label">STM</span>
        <div class="stat-track"><i class="stat-fill stm" id="player-stm-fill"></i></div>
        <b class="stat-val" id="player-stm-val">100 / 100</b>
      </div>
      <div class="player-ammo-row" id="player-blaster-row" aria-label="Energi Blaster">
        <span class="ammo-label">⚡ BLASTER</span>
        <div class="ammo-pips" id="player-ammo-pips"></div>
        <span class="ammo-empty-tag" id="player-ammo-empty" hidden>MELEE!</span>
      </div>
      <div class="player-mini-relics" id="player-mini-relics">${miniRelicsHtml}</div>
    </section>

    <nav class="combat-hotbar" aria-label="Senjata dan Aksi">
      <button type="button" class="dock-slot weapon" data-weapon="fists">
        <kbd>1</kbd>
        <span class="dock-icon">${ICONS.fists}</span>
        <span class="dock-name">Tinju Energi</span>
      </button>
      <button type="button" class="dock-slot weapon" data-weapon="pulse_spear">
        <kbd>2</kbd>
        <span class="dock-icon">${ICONS.spear}</span>
        <span class="dock-name">Tombak Pulsa</span>
      </button>
      <button type="button" class="dock-slot weapon" data-weapon="pulse_blaster">
        <kbd>3</kbd>
        <span class="dock-icon">${ICONS.blaster}</span>
        <span class="dock-name">Blaster Pulsa</span>
      </button>
      <button type="button" class="dock-slot skill" id="hud-btn-spin">
        <span class="dock-cd-fill" id="spin-cd-fill"></span>
        <kbd>V</kbd>
        <span class="dock-icon">${ICONS.spin}</span>
        <span class="dock-name">${SPIN_SKILL.name}</span>
        <small class="dock-sub" id="spin-cd-text">Siap</small>
      </button>
      <div class="dock-slot shield" id="hud-slot-shield" aria-label="Energy Shield">
        <kbd>RMB</kbd>
        <span class="dock-icon">${ICONS.shield}</span>
        <span class="dock-name">Shield</span>
        <small class="dock-sub" id="shield-state-text">Siap</small>
      </div>
      <button type="button" class="dock-slot heal" id="hud-btn-heal">
        <kbd>E</kbd>
        <span class="dock-icon">${ICONS.heal}</span>
        <span class="dock-name">Heal</span>
        <small class="dock-sub" id="heal-count-text">x3</small>
      </button>
    </nav>

    <div class="combat-pointer-hint" id="combat-pointer-hint">
      Klik arena untuk Kamera Bebas · [T / Klik Tengah] Lock Boss · [RMB] Shield
    </div>

    <div class="combat-end-overlay" id="combat-end-overlay" hidden>
      <div class="combat-end-card" id="combat-end-card"></div>
    </div>

    <div class="combat-map-modal" id="combat-map-modal" role="dialog" aria-modal="true" aria-labelledby="map-modal-title" hidden>
      <div class="map-modal-panel">
        <div class="map-modal-head">
          <div>
            <strong id="map-modal-title">Peta Wilayah · Cyborg Conquest</strong>
            <small>Map 1–7 Normal · Map 8–14 Rage Overclock hingga Emperor Cyborg Gurtorg</small>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <button type="button" class="map-modal-close" id="map-modal-unlock" style="width:auto;padding:0 12px;font-size:12px;font-weight:700" title="Buka langsung Map 1–14">🔓 Buka 1–14</button>
            <button type="button" class="map-modal-close" id="map-modal-close" aria-label="Tutup peta">✕</button>
          </div>
        </div>
        <div class="map-modal-grid" id="map-modal-grid"></div>
      </div>
    </div>
  `
  document.body.appendChild(root)

  const vignetteEl = root.querySelector('#combat-vignette') as HTMLElement
  const dmgLayerEl = root.querySelector('#combat-dmg-layer') as HTMLElement
  const lockReticleEl = root.querySelector('#combat-lock-reticle') as HTMLElement
  const pointerHintEl = root.querySelector('#combat-pointer-hint') as HTMLElement
  const relicLabelEl = root.querySelector('#hud-relic-label') as HTMLElement
  const relicMedals = Array.from(root.querySelectorAll('.relic-medal')) as HTMLElement[]
  const miniRelics = Array.from(root.querySelectorAll('.mini-relic')) as HTMLElement[]

  const bossBarEl = root.querySelector('#combat-boss-bar') as HTMLElement
  const bossMapTagEl = root.querySelector('#boss-map-tag') as HTMLElement
  const bossNameEl = root.querySelector('#boss-name') as HTMLElement
  const bossRangedShieldEl = root.querySelector('#boss-ranged-shield') as HTMLElement
  const bossEnragedEl = root.querySelector('#boss-enraged') as HTMLElement
  const bossStaggerBadgeEl = root.querySelector('#boss-stagger-badge') as HTMLElement
  const bossHpTextEl = root.querySelector('#boss-hp-text') as HTMLElement
  const bossHpFillEl = root.querySelector('#boss-hp-fill') as HTMLElement
  const bossHpTrailEl = root.querySelector('#boss-hp-trail') as HTMLElement
  const bossStaggerFillEl = root.querySelector('#boss-stagger-fill') as HTMLElement

  const timerEl = root.querySelector('#hud-timer') as HTMLElement
  const targetTimeEl = root.querySelector('#hud-target-time') as HTMLElement
  const btnMapEl = root.querySelector('#hud-btn-map') as HTMLButtonElement
  const mapCountEl = root.querySelector('#hud-map-count') as HTMLElement
  const btnLockEl = root.querySelector('#hud-btn-lock') as HTMLButtonElement
  const lockLblEl = root.querySelector('#hud-lock-lbl') as HTMLElement
  const btnMuteEl = root.querySelector('#hud-btn-mute') as HTMLButtonElement
  const muteIcoEl = root.querySelector('#hud-mute-ico') as HTMLElement
  const muteLblEl = root.querySelector('#hud-mute-lbl') as HTMLElement

  const bannerEl = root.querySelector('#combat-banner') as HTMLElement
  const bannerTitleEl = root.querySelector('#banner-title') as HTMLElement
  const bannerSubEl = root.querySelector('#banner-sub') as HTMLElement

  const playerStatsEl = root.querySelector('#combat-player-stats') as HTMLElement
  const comboEl = root.querySelector('#hud-combo') as HTMLElement
  const playerHpFillEl = root.querySelector('#player-hp-fill') as HTMLElement
  const playerStmFillEl = root.querySelector('#player-stm-fill') as HTMLElement
  const playerHpValEl = root.querySelector('#player-hp-val') as HTMLElement
  const playerStmValEl = root.querySelector('#player-stm-val') as HTMLElement
  const ammoPipsEl = root.querySelector('#player-ammo-pips') as HTMLElement
  const ammoEmptyEl = root.querySelector('#player-ammo-empty') as HTMLElement

  const weaponButtons = Array.from(root.querySelectorAll('.dock-slot.weapon')) as HTMLButtonElement[]
  const spinBtnEl = root.querySelector('#hud-btn-spin') as HTMLButtonElement
  const spinCdFillEl = root.querySelector('#spin-cd-fill') as HTMLElement
  const spinCdTextEl = root.querySelector('#spin-cd-text') as HTMLElement
  const shieldSlotEl = root.querySelector('#hud-slot-shield') as HTMLElement
  const shieldStateTextEl = root.querySelector('#shield-state-text') as HTMLElement
  const healBtnEl = root.querySelector('#hud-btn-heal') as HTMLButtonElement
  const healCountTextEl = root.querySelector('#heal-count-text') as HTMLElement

  const endOverlayEl = root.querySelector('#combat-end-overlay') as HTMLElement
  const endCardEl = root.querySelector('#combat-end-card') as HTMLElement
  const modalEl = root.querySelector('#combat-map-modal') as HTMLElement
  const modalUnlockEl = root.querySelector('#map-modal-unlock') as HTMLButtonElement | null
  const modalCloseEl = root.querySelector('#map-modal-close') as HTMLButtonElement
  const modalGridEl = root.querySelector('#map-modal-grid') as HTMLElement
  const mapGridEl = modalGridEl

  let mapModalOpen = false
  let lastSnap: CombatHudSnapshot | null = null
  let lastModalKey = ''
  let lastEndKey = ''
  let lastAmmoKey = ''
  let lastRelicKey = ''
  let lastMuted: boolean | null = null

  let trailRatio = 1
  let trailHold = 0
  let lastBossHp = -1
  let lastMapIndex = -1

  let bannerTimer = 0
  let vignetteOpacity = 0

  btnMapEl.addEventListener('click', () => setMapModalOpen(!mapModalOpen))
  btnLockEl.addEventListener('click', () => actions.onToggleLockOn())
  btnMuteEl.addEventListener('click', () => actions.onToggleMute())
  spinBtnEl.addEventListener('click', () => actions.onTriggerSpin())
  healBtnEl.addEventListener('click', () => actions.onHeal())
  modalUnlockEl?.addEventListener('click', () => {
    actions.onUnlockAllMaps?.()
    lastModalKey = ''
    renderMapModal()
  })
  modalCloseEl.addEventListener('click', () => setMapModalOpen(false))

  modalEl.addEventListener('click', e => {
    if (e.target === modalEl) setMapModalOpen(false)
  })

  for (const btn of weaponButtons) {
    btn.addEventListener('click', () => {
      const w = btn.dataset.weapon as WeaponId | undefined
      if (w) actions.onEquipWeapon(w)
    })
  }

  endCardEl.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('button[data-end]') as HTMLButtonElement | null
    if (!btn) return
    const action = btn.dataset.end
    if (action === 'retry') actions.onRetry()
    else if (action === 'next') actions.onNextMap()
    else if (action === 'map') setMapModalOpen(true)
  })

  mapGridEl.addEventListener('click', e => {
    const card = (e.target as HTMLElement).closest('button[data-map-index]') as HTMLButtonElement | null
    if (!card || card.disabled) return
    const idx = Number(card.dataset.mapIndex)
    if (Number.isInteger(idx)) {
      setMapModalOpen(false)
      actions.onSelectMap(idx)
    }
  })

  function renderMapModal() {
    if (!lastSnap) return
    const clearedSet = new Set(lastSnap.clearedMaps)
    const bestRanks = lastSnap.bestRanks ?? {}
    const key = [
      lastSnap.mapIndex,
      lastSnap.unlockedMaps,
      lastSnap.clearedMaps.join(','),
      JSON.stringify(lastSnap.bestTimes),
      JSON.stringify(bestRanks),
    ].join('|')
    if (key === lastModalKey) return
    lastModalKey = key

    mapGridEl.innerHTML = BOSS_ROSTER.map(boss => {
      const unlocked = boss.mapIndex < lastSnap!.unlockedMaps
      const cleared = clearedSet.has(boss.mapIndex)
      const active = boss.mapIndex === lastSnap!.mapIndex
      const best = lastSnap!.bestTimes[boss.mapIndex]
      const bestRank = bestRanks[boss.mapIndex]
      const accent = hexCss(boss.accentColor)
      const skillColor = hexCss(boss.uniqueSkill.color)
      const relicColor = hexCss(boss.relic.color)
      const stateLabel = cleared ? '✓ Direbut' : unlocked ? (active ? 'Aktif' : 'Tersedia') : 'Terkunci'
      const bestLabel = best !== undefined ? `Rekor ${formatTime(best)}` : 'Belum ada rekor'
      const rankBadgeHtml =
        cleared && bestRank
          ? `<span class="map-rank-badge rank-${bestRank.toLowerCase()}" title="Rank Terbaik: ${RANK_LABELS[bestRank]}">${bestRank}</span>`
          : ''

      return `
        <button
          type="button"
          class="map-card ${unlocked ? 'unlocked' : 'locked'} ${cleared ? 'cleared' : ''} ${active ? 'current' : ''}"
          data-map-index="${boss.mapIndex}"
          style="--boss-accent:${accent};--skill-accent:${skillColor};--relic-accent:${relicColor}"
          ${unlocked ? '' : 'disabled'}
        >
          <div class="map-card-top">
            <span class="map-card-num">MAP ${boss.mapIndex + 1}</span>
            <div class="map-card-status">
              ${rankBadgeHtml}
              <span class="map-card-badge ${cleared ? 'cleared' : unlocked ? 'open' : 'locked'}">${stateLabel}</span>
            </div>
          </div>
          <div class="map-card-header">
            <strong class="map-card-boss">${boss.name}</strong>
            <span class="map-card-title">${boss.title}</span>
          </div>
          <div class="map-card-skill">⚡ ${boss.uniqueSkill.name}</div>
          <div class="map-card-relic">◆ ${boss.relic.name}: ${boss.relic.effect}</div>
          <p class="map-card-lore">${boss.lore}</p>
          <div class="map-card-foot">
            <span>${boss.maxHp} HP</span>
            <span>${bestLabel}</span>
          </div>
        </button>
      `
    }).join('')
  }

  function renderEndOverlay(snap: CombatHudSnapshot) {
    if (snap.status === 'fighting') {
      if (lastEndKey !== '') {
        lastEndKey = ''
        endOverlayEl.hidden = true
      }
      return
    }

    const best = snap.bestTimes[snap.mapIndex]
    const rank = snap.lastRank ?? snap.bestRanks?.[snap.mapIndex] ?? null
    const stats = snap.duelStats
    const key = [
      snap.status,
      snap.mapIndex,
      Math.floor(snap.elapsedTime * 10),
      best ?? '',
      rank ?? '',
      stats ? `${stats.damageTaken},${stats.perfectParries},${stats.perfectDodges},${stats.staggerBreaks}` : '',
    ].join('|')
    if (key === lastEndKey) return
    lastEndKey = key

    endOverlayEl.hidden = false
    endOverlayEl.dataset.status = snap.status

    if (snap.status === 'victory') {
      const isFinal = snap.mapIndex === BOSS_ROSTER.length - 1
      const headline = isFinal ? 'SELURUH TELUK REKA BEBAS!' : 'Wilayah Direbut!'
      const subtitle = isFinal
        ? `${snap.boss.config.name} tumbang! Semua ${BOSS_ROSTER.length} wilayah cyborg telah dibebaskan.`
        : `${snap.boss.config.name} berhasil ditaklukkan.`
      const bestLine = best !== undefined ? ` · Rekor: ${formatTime(best)}` : ''
      const relic = snap.boss.config.relic
      const relicColor = hexCss(relic.color)

      const rankHtml = rank
        ? `<div class="end-rank-wrap">
            <div class="end-rank-crest rank-${rank.toLowerCase()}" aria-label="Mastery Rank ${rank}">
              <span class="end-rank-letter">${rank}</span>
              <span class="end-rank-caption">RANK</span>
            </div>
            <div class="end-rank-label">${RANK_LABELS[rank]}</div>
          </div>`
        : ''

      const statsHtml = stats
        ? `<div class="end-duel-grid">
            <div class="end-stat-box"><span>Damage Diterima</span><strong>${Math.round(stats.damageTaken)}</strong></div>
            <div class="end-stat-box"><span>Perfect Parry</span><strong>${stats.perfectParries}</strong></div>
            <div class="end-stat-box"><span>Perfect Dodge</span><strong>${stats.perfectDodges}</strong></div>
            <div class="end-stat-box"><span>Stagger Break</span><strong>${stats.staggerBreaks}</strong></div>
          </div>`
        : ''

      endCardEl.innerHTML = `
        <span class="end-badge victory">${snap.boss.config.title}</span>
        <h2>${headline}</h2>
        <p>${subtitle}</p>
        ${rankHtml}
        <div class="end-stats">Waktu Selesai: <strong>${formatTime(snap.elapsedTime)}</strong>${bestLine}</div>
        ${statsHtml}
        <div class="end-relic-callout" style="--relic-color:${relicColor}">
          <strong>★ Relic Aktif: ${relic.name}</strong>
          <span>${relic.effect}</span>
        </div>
        <div class="end-actions">
          ${snap.mapIndex < 6 ? '<button type="button" class="end-btn primary" data-end="next">Lanjut Map Berikutnya</button>' : ''}
          <button type="button" class="end-btn" data-end="retry">Ulangi Duel</button>
          <button type="button" class="end-btn ghost" data-end="map">Pilih Map</button>
        </div>
      `
    } else {
      endCardEl.innerHTML = `
        <span class="end-badge defeat">${snap.boss.config.title}</span>
        <h2>Kamu Tumbang</h2>
        <p>${snap.boss.config.name} masih menguasai arena ini. Bangkit dan kuasai polanya!</p>
        <div class="end-stats">Bertahan: <strong>${formatTime(snap.elapsedTime)}</strong> · Sisa HP Boss: <strong>${Math.ceil(Math.max(0, snap.boss.hp))} / ${snap.boss.maxHp}</strong></div>
        <div class="end-actions">
          <button type="button" class="end-btn primary" data-end="retry">Coba Lagi</button>
          <button type="button" class="end-btn ghost" data-end="map">Pilih Map</button>
        </div>
      `
    }
  }

  function setMapModalOpen(open: boolean) {
    mapModalOpen = open
    modalEl.hidden = !open
    if (open) {
      lastModalKey = ''
      renderMapModal()
    }
  }

  function isMapModalOpen(): boolean {
    return mapModalOpen
  }

  function showBanner(
    title: string,
    subtitle: string,
    tone: 'intro' | 'enrage' | 'victory' | 'defeat' = 'intro',
  ) {
    bannerTitleEl.textContent = title
    bannerSubEl.textContent = subtitle
    bannerEl.dataset.tone = tone
    bannerEl.hidden = false
    bannerEl.classList.remove('animate')
    void bannerEl.offsetWidth
    bannerEl.classList.add('animate')
    bannerTimer = tone === 'enrage' ? 2.6 : 2.3
  }

  function flashPlayerHit() {
    vignetteOpacity = 0.85
    vignetteEl.style.opacity = String(vignetteOpacity)
  }

  function spawnDamageNumber(
    worldPos: THREE.Vector3,
    camera: THREE.Camera,
    amount: number,
    crit: boolean,
    isHeal = false,
    extra?: DamageNumberExtra,
  ) {
    const projected = worldPos.clone().project(camera)
    if (projected.z > 1) return

    const sx = (projected.x * 0.5 + 0.5) * window.innerWidth
    const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight
    if (sx < -40 || sx > window.innerWidth + 40 || sy < -40 || sy > window.innerHeight + 40) return

    const rounded = Math.max(1, Math.round(amount))
    const isExecution =
      extra === true || (typeof extra === 'object' && extra !== null && Boolean(extra.execution))
    const customLabel =
      typeof extra === 'string'
        ? extra
        : typeof extra === 'object' && extra !== null
          ? extra.label
          : undefined

    const pop = document.createElement('span')
    pop.className = `combat-dmg-pop${isHeal ? ' heal' : isExecution ? ' execution' : crit ? ' crit' : ''}`
    pop.textContent = customLabel
      ? customLabel
      : isHeal
        ? `+${rounded} HP`
        : isExecution
          ? `EXECUTION -${rounded}!`
          : crit
            ? `CRIT -${rounded}!`
            : `-${rounded}`
    const jitterX = (Math.random() - 0.5) * 28
    pop.style.left = `${(sx + jitterX).toFixed(1)}px`
    pop.style.top = `${sy.toFixed(1)}px`
    dmgLayerEl.appendChild(pop)

    let removed = false
    const cleanup = () => {
      if (removed) return
      removed = true
      pop.remove()
    }
    pop.addEventListener('animationend', cleanup, { once: true })
    setTimeout(cleanup, isExecution ? 1150 : 950)
  }

  function update(snap: CombatHudSnapshot, dt: number) {
    lastSnap = snap
    const safeDt = Math.max(0, dt)

    // Boss bar
    const boss = snap.boss
    const bossHp = Math.max(0, boss.hp)
    const hpRatio = boss.maxHp > 0 ? clamp01(bossHp / boss.maxHp) : 0

    if (snap.mapIndex !== lastMapIndex || hpRatio > trailRatio) {
      trailRatio = hpRatio
      trailHold = 0
      lastBossHp = bossHp
      lastMapIndex = snap.mapIndex
    } else if (hpRatio < trailRatio) {
      if (bossHp < lastBossHp) trailHold = 0.22
      lastBossHp = bossHp
      if (trailHold > 0) trailHold = Math.max(0, trailHold - safeDt)
      else trailRatio = Math.max(hpRatio, trailRatio - safeDt * 0.45)
    } else {
      lastBossHp = bossHp
    }

    const isStaggered = boss.state === 'staggered'
    const isRangedShield = Boolean(boss.rangedShield)
    const staggerRatio = boss.maxStagger > 0 ? clamp01(boss.stagger / boss.maxStagger) : 0

    bossBarEl.style.setProperty('--boss-accent', hexCss(boss.config.accentColor))
    bossMapTagEl.textContent = `MAP ${boss.config.mapIndex + 1}`
    bossNameEl.textContent = boss.config.name.toUpperCase()
    bossRangedShieldEl.hidden = !isRangedShield
    bossEnragedEl.hidden = boss.phase !== 2 || isStaggered
    bossStaggerBadgeEl.hidden = !isStaggered
    bossBarEl.classList.toggle('enraged', boss.phase === 2)
    bossBarEl.classList.toggle('staggered', isStaggered)
    bossBarEl.classList.toggle('ranged-shield', isRangedShield)
    bossHpFillEl.style.width = `${(hpRatio * 100).toFixed(2)}%`
    bossHpTrailEl.style.width = `${(trailRatio * 100).toFixed(2)}%`
    bossHpTextEl.textContent = `${Math.ceil(bossHp)} / ${boss.maxHp}`
    bossStaggerFillEl.style.width = `${(staggerRatio * 100).toFixed(2)}%`

    // Top-right timer & utility bar
    timerEl.textContent = formatTime(snap.elapsedTime)
    targetTimeEl.textContent = `S ≤ ${formatTargetMinSec(boss.config.targetTime)}`
    mapCountEl.textContent = `PETA (${snap.mapIndex + 1}/${BOSS_ROSTER.length})`
    btnLockEl.classList.toggle('active', snap.lockOn)
    btnLockEl.setAttribute('aria-pressed', String(snap.lockOn))
    lockLblEl.textContent = snap.lockOn ? 'LOCK ON' : 'LOCK'
    btnMuteEl.classList.toggle('muted', snap.muted)
    btnMuteEl.setAttribute('aria-pressed', String(snap.muted))
    if (lastMuted !== snap.muted) {
      lastMuted = snap.muted
      muteIcoEl.innerHTML = snap.muted ? ICONS.sfxOff : ICONS.sfxOn
      muteLblEl.textContent = snap.muted ? 'MATI' : 'SFX'
    }

    // Relics (top-left card + bottom-left mini medallions)
    const unlockedRelics = snap.unlockedRelics ?? []
    const relicKey = unlockedRelics.join(',')
    if (relicKey !== lastRelicKey) {
      lastRelicKey = relicKey
      const unlockedSet = new Set<RelicId>(unlockedRelics)
      relicLabelEl.textContent = `RELIC AKTIF: ${unlockedSet.size}/${BOSS_ROSTER.length}`
      for (const el of relicMedals) {
        const active = unlockedSet.has(el.dataset.relic as RelicId)
        el.classList.toggle('active', active)
        el.classList.toggle('locked', !active)
      }
      for (const el of miniRelics) {
        const active = unlockedSet.has(el.dataset.miniRelic as RelicId)
        el.classList.toggle('active', active)
        el.classList.toggle('locked', !active)
      }
    }

    // Player stats
    const pHpRatio = snap.maxHp > 0 ? clamp01(snap.hp / snap.maxHp) : 0
    const pStmRatio = snap.maxStamina > 0 ? clamp01(snap.stamina / snap.maxStamina) : 0
    playerHpFillEl.style.width = `${(pHpRatio * 100).toFixed(2)}%`
    playerStmFillEl.style.width = `${(pStmRatio * 100).toFixed(2)}%`
    playerHpValEl.textContent = `${Math.max(0, Math.ceil(snap.hp))} / ${snap.maxHp}`
    playerStmValEl.textContent = `${Math.max(0, Math.ceil(snap.stamina))} / ${snap.maxStamina}`
    playerStatsEl.classList.toggle('low-hp', snap.hp > 0 && pHpRatio <= 0.25)

    // Blaster Energy pips
    const maxAmmo = Math.max(1, Math.floor(snap.maxBlasterAmmo ?? 6))
    const ammo = Math.max(0, Math.min(maxAmmo, Math.floor(snap.blasterAmmo ?? maxAmmo)))
    const ammoKey = `${ammo}/${maxAmmo}`
    if (ammoKey !== lastAmmoKey) {
      lastAmmoKey = ammoKey
      ammoPipsEl.innerHTML = Array.from({ length: maxAmmo }, (_, i) =>
        `<i class="ammo-pip ${i < ammo ? 'filled' : 'empty'}"></i>`,
      ).join('')
      ammoEmptyEl.hidden = ammo > 0
      playerStatsEl.classList.toggle('ammo-empty', ammo === 0)
    }

    // Combo badge
    const showCombo = snap.comboTimer > 0 && snap.status === 'fighting'
    comboEl.hidden = !showCombo
    if (showCombo) {
      if (snap.comboStep === 2) {
        comboEl.textContent = 'FINISHER!'
        comboEl.dataset.step = '2'
      } else if (snap.comboStep === 1) {
        comboEl.textContent = 'COMBO x2'
        comboEl.dataset.step = '1'
      } else {
        comboEl.textContent = 'COMBO x1'
        comboEl.dataset.step = '0'
      }
    }

    // Action Dock
    for (const btn of weaponButtons) {
      btn.classList.toggle('active', btn.dataset.weapon === snap.equippedWeapon)
    }

    const cd = Math.max(0, snap.spinCooldown)
    const maxCd = Math.max(0.01, snap.spinMaxCooldown)
    const cdRatio = clamp01(cd / maxCd)
    const onCd = cd > 0.05
    spinBtnEl.classList.toggle('on-cooldown', onCd)
    spinCdFillEl.style.height = `${(cdRatio * 100).toFixed(1)}%`
    spinCdTextEl.textContent = onCd ? `${cd.toFixed(1)}s` : 'Siap'

    const parryActive = Boolean(snap.parryActive)
    const shielding = Boolean(snap.shielding)
    shieldSlotEl.classList.toggle('shielding', shielding && !parryActive)
    shieldSlotEl.classList.toggle('parry', parryActive)
    shieldStateTextEl.textContent = parryActive ? 'PARRY!' : shielding ? 'Aktif' : 'Siap'

    healBtnEl.disabled = snap.potions <= 0 || snap.hp >= snap.maxHp || snap.status !== 'fighting'
    healBtnEl.classList.toggle('empty', snap.potions <= 0)
    healCountTextEl.textContent = `x${snap.potions}`

    if (vignetteOpacity > 0) {
      vignetteOpacity = Math.max(0, vignetteOpacity - safeDt * 2.4)
      vignetteEl.style.opacity = vignetteOpacity > 0.005 ? vignetteOpacity.toFixed(3) : '0'
    }

    if (bannerTimer > 0) {
      bannerTimer = Math.max(0, bannerTimer - safeDt)
      if (bannerTimer <= 0) bannerEl.hidden = true
    }

    renderEndOverlay(snap)
    if (mapModalOpen) renderMapModal()
  }

  function updateLockReticle(worldPos: THREE.Vector3, camera: THREE.Camera, visible: boolean) {
    if (!visible) {
      lockReticleEl.hidden = true
      return
    }
    const projected = worldPos.clone().project(camera)
    if (projected.z > 1) {
      lockReticleEl.hidden = true
      return
    }
    const sx = (projected.x * 0.5 + 0.5) * window.innerWidth
    const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight
    lockReticleEl.hidden = false
    lockReticleEl.style.left = `${sx.toFixed(1)}px`
    lockReticleEl.style.top = `${sy.toFixed(1)}px`
  }

  function setPointerLocked(locked: boolean, fighting: boolean) {
    pointerHintEl.hidden = locked || !fighting
  }

  return {
    update,
    spawnDamageNumber,
    flashPlayerHit,
    showBanner,
    updateLockReticle,
    setPointerLocked,
    setMapModalOpen,
    isMapModalOpen,
  }
}

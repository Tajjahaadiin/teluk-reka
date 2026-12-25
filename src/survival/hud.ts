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

function stripMapPrefix(title: string): string {
  return title.replace(/^Map\s+\d+\s*·\s*/i, '')
}

const ICONS = {
  timer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6"/><path d="M12 2v3"/></svg>`,
  skull: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C7.03 2 3 5.58 3 10c0 2.52 1.24 4.78 3.2 6.26V19a1 1 0 0 0 1 1h1.5v-2h1.5v2h3.6v-2h1.5v2H16.8a1 1 0 0 0 1-1v-2.74C19.76 14.78 21 12.52 21 10c0-4.42-4.03-8-9-8zm-3.5 9.5a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zm7 0a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5zm-4.5 3 1-2 1 2h-2z"/></svg>`,
  fists: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 11V7.5a1.5 1.5 0 0 1 3 0V10"/><path d="M10 10V6.5a1.5 1.5 0 0 1 3 0V10"/><path d="M13 10V7a1.5 1.5 0 0 1 3 0v3.5"/><path d="M16 10.5V9a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-2a5.5 5.5 0 0 1-5.5-5.5v-2A1.5 1.5 0 0 1 7 11h1.5"/></svg>`,
  spear: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20 15 9"/><path d="m14 6 6-2-2 6-4-4Z" fill="currentColor" fill-opacity="0.28"/><path d="m11.5 10.5 2 2"/></svg>`,
  blaster: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h13l3 2-1.5 3H12l-2 5H6.5L8 15H3z"/><line x1="19" y1="10" x2="21.5" y2="10"/><circle cx="7.5" cy="12.5" r="1" fill="currentColor"/></svg>`,
  spin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3.2-6.9"/><polyline points="21 3 21 9 15 9"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3Z" fill="currentColor" fill-opacity="0.22"/><path d="M12 8v6"/><path d="M9 11h6"/></svg>`,
  heal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6"/><path d="M10 3v4.2L5.5 15a4 4 0 0 0 3.5 6h6a4 4 0 0 0 3.5-6L14 7.2V3"/><path d="M8 15h8"/></svg>`,
  bolt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg>`,
  dodge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h11"/><path d="m11 6 6 6-6 6"/><path d="M4 7h4"/><path d="M4 17h4"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4a2 2 0 0 1-2-2V5h4"/><path d="M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M6 4h12v6a6 6 0 0 1-12 0V4Z"/><path d="M12 16v4"/><path d="M8 20h8"/></svg>`,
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

  root.innerHTML = `
    <div class="combat-vignette" id="combat-vignette" aria-hidden="true"></div>
    <div class="combat-dmg-layer" id="combat-dmg-layer" aria-hidden="true"></div>
    <div class="combat-lock-reticle" id="combat-lock-reticle" hidden aria-hidden="true"><span></span><i></i></div>

    <!-- UI 1.1 Compact Top-Left Relic Counter Pill + On-Demand Popover -->
    <div class="combat-relic-pill" id="hud-relic-pill">
      <button type="button" class="relic-pill-btn" id="hud-relic-toggle" aria-expanded="false" aria-controls="hud-relic-popover">
        <span class="relic-star" aria-hidden="true">✦</span>
        <strong id="hud-relic-label">0/${BOSS_ROSTER.length} RELIC</strong>
      </button>
      <div class="relic-popover" id="hud-relic-popover" hidden>
        <div class="relic-popover-head">Relic Aktif</div>
        <div class="relic-medals" id="hud-relic-dots">${relicMedalsHtml}</div>
      </div>
    </div>

    <!-- UI 1.3 Boss Bar + Unique Skill Alert Pill -->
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

    <div class="boss-skill-pill" id="boss-skill-pill" hidden aria-live="polite">
      <span class="skill-dot" aria-hidden="true"></span>
      <strong id="boss-skill-name">TIDAL VORTEX</strong>
      <span class="skill-dot" aria-hidden="true"></span>
    </div>

    <!-- UI 1.2 Unified Single Top-Right Utility Bar -->
    <div class="combat-top-bar" aria-label="Timer dan Utilitas">
      <div class="top-bar-timer" id="hud-timer-wrap" title="Target Rank S ≤ 00:45">
        <span class="timer-icon">${ICONS.timer}</span>
        <strong id="hud-timer">00:00.0</strong>
      </div>
      <span class="top-bar-sep" aria-hidden="true"></span>
      <button type="button" class="top-bar-btn" id="hud-btn-map" title="Buka Peta Wilayah (N)">
        <kbd>[N]</kbd><span>Peta</span>
      </button>
      <button type="button" class="top-bar-btn" id="hud-btn-lock" aria-pressed="false" title="Lock-On Boss (T)">
        <kbd>[T]</kbd><span id="hud-lock-lbl">Lock</span>
      </button>
      <button type="button" class="top-bar-btn" id="hud-btn-mute" aria-pressed="false" title="Audio SFX (M)">
        <kbd>[M]</kbd><span id="hud-mute-lbl">SFX</span>
      </button>
    </div>

    <div class="combat-banner" id="combat-banner" data-tone="intro" hidden>
      <div class="banner-title" id="banner-title"></div>
      <div class="banner-sub" id="banner-sub"></div>
    </div>

    <!-- UI 1.1 Clean Bottom-Left Player Stats (Duplicate mini-relics removed!) -->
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
    </section>

    <!-- UI 1.4 Action Dock with Vertical Divider between Weapons (1-3) and Actions (V, RMB, E) -->
    <nav class="combat-hotbar" aria-label="Senjata dan Aksi">
      <button type="button" class="dock-slot weapon" data-weapon="fists">
        <kbd>1</kbd>
        <span class="dock-icon">${ICONS.fists}</span>
        <span class="dock-name">Tinju</span>
      </button>
      <button type="button" class="dock-slot weapon" data-weapon="pulse_spear">
        <kbd>2</kbd>
        <span class="dock-icon">${ICONS.spear}</span>
        <span class="dock-name">Tombak</span>
      </button>
      <button type="button" class="dock-slot weapon" data-weapon="pulse_blaster">
        <kbd>3</kbd>
        <span class="dock-icon">${ICONS.blaster}</span>
        <span class="dock-name">Blaster</span>
      </button>
      <span class="dock-divider" aria-hidden="true"></span>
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
        <span class="dock-name">Heal <span id="heal-count-text">x3</span></span>
      </button>
    </nav>

    <div class="combat-pointer-hint" id="combat-pointer-hint">
      Klik arena untuk Kamera Bebas · [T / Klik Tengah] Lock Boss · [RMB] Shield
    </div>

    <div class="combat-end-overlay" id="combat-end-overlay" hidden>
      <div class="combat-end-card" id="combat-end-card"></div>
    </div>

    <!-- UI 3 Master-Detail 2-Pane Map Modal -->
    <div class="combat-map-modal" id="combat-map-modal" role="dialog" aria-modal="true" aria-labelledby="map-modal-title" hidden>
      <div class="map-modal-panel">
        <div class="map-modal-head">
          <div class="map-head-left">
            <div class="map-title-row">
              <strong id="map-modal-title">Peta Wilayah · Cyborg Conquest</strong>
              <span class="map-progress-pill" id="map-modal-progress">0/${BOSS_ROSTER.length} Direbut</span>
            </div>
            <div class="map-tier-tabs" role="tablist" aria-label="Filter tier wilayah">
              <button type="button" class="tier-tab active" data-tier="all" role="tab" aria-selected="true">Semua <span class="tab-count">${BOSS_ROSTER.length}</span></button>
              <button type="button" class="tier-tab" data-tier="normal" role="tab" aria-selected="false">Map 1–7 Normal</button>
              <button type="button" class="tier-tab" data-tier="rage" role="tab" aria-selected="false">Map 8–14 Rage</button>
            </div>
          </div>
          <div class="map-head-actions">
            <button type="button" class="map-modal-unlock" id="map-modal-unlock" title="Buka langsung Map 1–14">🔓 Buka 1–14</button>
            <button type="button" class="map-modal-close" id="map-modal-close" aria-label="Tutup peta">✕</button>
          </div>
        </div>

        <div class="map-modal-body">
          <div class="map-list-pane" id="map-modal-grid" role="listbox" aria-label="Daftar wilayah"></div>
          <aside class="map-detail-pane" id="map-detail-pane" aria-live="polite"></aside>
        </div>
      </div>
    </div>
  `
  document.body.appendChild(root)

  const vignetteEl = root.querySelector('#combat-vignette') as HTMLElement
  const dmgLayerEl = root.querySelector('#combat-dmg-layer') as HTMLElement
  const lockReticleEl = root.querySelector('#combat-lock-reticle') as HTMLElement
  const pointerHintEl = root.querySelector('#combat-pointer-hint') as HTMLElement

  const relicPillEl = root.querySelector('#hud-relic-pill') as HTMLElement
  const relicToggleEl = root.querySelector('#hud-relic-toggle') as HTMLButtonElement
  const relicPopoverEl = root.querySelector('#hud-relic-popover') as HTMLElement
  const relicLabelEl = root.querySelector('#hud-relic-label') as HTMLElement
  const relicMedals = Array.from(root.querySelectorAll('.relic-medal')) as HTMLElement[]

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
  const bossSkillPillEl = root.querySelector('#boss-skill-pill') as HTMLElement
  const bossSkillNameEl = root.querySelector('#boss-skill-name') as HTMLElement

  const timerWrapEl = root.querySelector('#hud-timer-wrap') as HTMLElement
  const timerEl = root.querySelector('#hud-timer') as HTMLElement
  const btnMapEl = root.querySelector('#hud-btn-map') as HTMLButtonElement
  const btnLockEl = root.querySelector('#hud-btn-lock') as HTMLButtonElement
  const lockLblEl = root.querySelector('#hud-lock-lbl') as HTMLElement
  const btnMuteEl = root.querySelector('#hud-btn-mute') as HTMLButtonElement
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
  const modalProgressEl = root.querySelector('#map-modal-progress') as HTMLElement
  const modalUnlockEl = root.querySelector('#map-modal-unlock') as HTMLButtonElement | null
  const modalCloseEl = root.querySelector('#map-modal-close') as HTMLButtonElement
  const modalGridEl = root.querySelector('#map-modal-grid') as HTMLElement
  const modalDetailEl = root.querySelector('#map-detail-pane') as HTMLElement
  const tierTabButtons = Array.from(root.querySelectorAll('.tier-tab')) as HTMLButtonElement[]

  let mapModalOpen = false
  let relicPopoverPinned = false
  let activeTierFilter: 'all' | 'normal' | 'rage' = 'all'
  let selectedMapIndex = 0
  let pointerLocked = false
  let lastSnap: CombatHudSnapshot | null = null
  let lastModalKey = ''
  let lastDetailKey = ''
  let lastEndKey = ''
  let lastAmmoKey = ''
  let lastRelicKey = ''
  let lastMuted: boolean | null = null

  // 60 FPS dirty-check text caches (zero redundant DOM writes)
  let lastBossMapStr = ''
  let lastBossNameStr = ''
  let lastBossHpStr = ''
  let lastPlayerHpStr = ''
  let lastPlayerStmStr = ''
  let lastTimerStr = ''
  let lastTimerTitleStr = ''
  let lastLockStr = ''
  let lastSpinStr = ''
  let lastShieldStr = ''
  let lastHealStr = ''

  let trailRatio = 1
  let trailHold = 0
  let lastBossHp = -1
  let lastMapIndex = -1

  let bannerTimer = 0
  let skillPillTimer = 0
  let vignetteOpacity = 0

  function setRelicPopoverOpen(open: boolean) {
    relicPopoverEl.hidden = !open
    relicToggleEl.setAttribute('aria-expanded', String(open))
  }

  relicToggleEl.addEventListener('click', e => {
    e.stopPropagation()
    relicPopoverPinned = !relicPopoverPinned
    setRelicPopoverOpen(relicPopoverPinned)
  })
  relicPillEl.addEventListener('mouseenter', () => {
    if (!pointerLocked) setRelicPopoverOpen(true)
  })
  relicPillEl.addEventListener('mouseleave', () => {
    if (!relicPopoverPinned) setRelicPopoverOpen(false)
  })
  document.addEventListener('click', e => {
    if (relicPopoverPinned && !relicPillEl.contains(e.target as Node)) {
      relicPopoverPinned = false
      setRelicPopoverOpen(false)
    }
  })

  btnMapEl.addEventListener('click', () => setMapModalOpen(!mapModalOpen))
  btnLockEl.addEventListener('click', () => actions.onToggleLockOn())
  btnMuteEl.addEventListener('click', () => actions.onToggleMute())
  spinBtnEl.addEventListener('click', () => actions.onTriggerSpin())
  healBtnEl.addEventListener('click', () => actions.onHeal())
  modalUnlockEl?.addEventListener('click', () => {
    actions.onUnlockAllMaps?.()
    lastModalKey = ''
    lastDetailKey = ''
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

  for (const tab of tierTabButtons) {
    tab.addEventListener('click', () => {
      const tier = (tab.dataset.tier as 'all' | 'normal' | 'rage') || 'all'
      if (tier === activeTierFilter) return
      activeTierFilter = tier
      for (const t of tierTabButtons) {
        const active = t.dataset.tier === tier
        t.classList.toggle('active', active)
        t.setAttribute('aria-selected', String(active))
      }
      // Ensure selectedMapIndex belongs to visible filter
      const visible = getFilteredRoster()
      if (visible.length > 0 && !visible.some(b => b.mapIndex === selectedMapIndex)) {
        selectedMapIndex = visible[0].mapIndex
      }
      lastModalKey = ''
      lastDetailKey = ''
      renderMapModal()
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

  modalGridEl.addEventListener('click', e => {
    const card = (e.target as HTMLElement).closest('button[data-map-index]') as HTMLButtonElement | null
    if (!card) return
    const idx = Number(card.dataset.mapIndex)
    if (Number.isInteger(idx)) {
      selectedMapIndex = idx
      lastModalKey = ''
      lastDetailKey = ''
      renderMapModal()
    }
  })

  modalGridEl.addEventListener('dblclick', e => {
    const card = (e.target as HTMLElement).closest('button[data-map-index]') as HTMLButtonElement | null
    if (!card || !lastSnap) return
    const idx = Number(card.dataset.mapIndex)
    if (Number.isInteger(idx) && idx < lastSnap.unlockedMaps) {
      setMapModalOpen(false)
      actions.onSelectMap(idx)
    }
  })

  modalDetailEl.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('button[data-launch-map]') as HTMLButtonElement | null
    if (!btn || btn.disabled) return
    const idx = Number(btn.dataset.launchMap)
    if (Number.isInteger(idx)) {
      setMapModalOpen(false)
      actions.onSelectMap(idx)
    }
  })

  function getFilteredRoster() {
    if (activeTierFilter === 'normal') return BOSS_ROSTER.filter(b => !b.isRage)
    if (activeTierFilter === 'rage') return BOSS_ROSTER.filter(b => Boolean(b.isRage))
    return BOSS_ROSTER
  }

  function renderMapDetail() {
    if (!lastSnap) return
    const cfg = BOSS_ROSTER[selectedMapIndex] ?? BOSS_ROSTER[0]
    const unlocked = cfg.mapIndex < lastSnap.unlockedMaps
    const best = lastSnap.bestTimes[cfg.mapIndex]
    const key = `${cfg.mapIndex}|${unlocked}|${best ?? ''}`
    if (key === lastDetailKey) return
    lastDetailKey = key

    const skillColor = hexCss(cfg.uniqueSkill.color)
    const relicColor = hexCss(cfg.relic.color)
    const isRage = Boolean(cfg.isRage)
    const tierBadge = isRage ? `MAP ${cfg.mapIndex + 1} · RAGE` : `MAP ${cfg.mapIndex + 1} · NORMAL`
    const recordText = best !== undefined ? `Rekor ${formatTime(best)}` : 'Belum ada rekor'
    const subTitle = stripMapPrefix(cfg.title)

    modalDetailEl.classList.toggle('is-rage', isRage)
    modalDetailEl.innerHTML = `
      <div class="detail-top">
        <span class="detail-tier-badge ${isRage ? 'rage' : 'normal'}">${tierBadge}</span>
        <h3 class="detail-boss-name">${cfg.name}</h3>
        <div class="detail-boss-sub">${subTitle}</div>
        <p class="detail-boss-lore">${cfg.lore}</p>
      </div>

      <div class="detail-cards">
        <div class="detail-info-box skill" style="--box-accent:${skillColor}">
          <span class="detail-box-ico">${ICONS.bolt}</span>
          <div><strong>Skill Unik: ${cfg.uniqueSkill.name}</strong></div>
        </div>
        <div class="detail-info-box relic" style="--box-accent:${relicColor}">
          <span class="detail-box-ico">✦</span>
          <div><strong>Relic: ${cfg.relic.name}</strong> — ${cfg.relic.effect}</div>
        </div>
      </div>

      <div class="detail-meta-row">
        <span>♡ ${cfg.maxHp} HP</span>
        <span>·</span>
        <span>⏱ Target S ≤ ${formatTargetMinSec(cfg.targetTime)}</span>
        <span>·</span>
        <span>${recordText}</span>
      </div>

      <button
        type="button"
        class="map-cta-btn ${isRage ? 'rage' : 'normal'}"
        data-launch-map="${cfg.mapIndex}"
        ${unlocked ? '' : 'disabled'}
      >
        ${unlocked ? `⚔ Mulai Duel — Map ${cfg.mapIndex + 1}` : `🔒 Terkunci — Kalahkan Map ${cfg.mapIndex} Dulu`}
      </button>
    `
  }

  function renderMapModal() {
    if (!lastSnap) return
    const clearedSet = new Set(lastSnap.clearedMaps)
    const bestRanks = lastSnap.bestRanks ?? {}
    const key = [
      activeTierFilter,
      selectedMapIndex,
      lastSnap.mapIndex,
      lastSnap.unlockedMaps,
      lastSnap.clearedMaps.join(','),
      JSON.stringify(lastSnap.bestTimes),
      JSON.stringify(bestRanks),
    ].join('|')
    if (key === lastModalKey) return
    lastModalKey = key

    modalProgressEl.textContent = `✓ ${clearedSet.size}/${BOSS_ROSTER.length} Direbut`
    const roster = getFilteredRoster()

    modalGridEl.innerHTML = roster.map(boss => {
      const unlocked = boss.mapIndex < lastSnap!.unlockedMaps
      const cleared = clearedSet.has(boss.mapIndex)
      const selected = boss.mapIndex === selectedMapIndex
      const isRage = Boolean(boss.isRage)
      const best = lastSnap!.bestTimes[boss.mapIndex]
      const bestRank = bestRanks[boss.mapIndex]
      const recordText = best !== undefined ? formatTime(best) : 'Belum ada rekor'

      const statusPill =
        cleared && bestRank
          ? `<span class="map-status-pill rank-${bestRank.toLowerCase()}">${bestRank} ✓</span>`
          : cleared
            ? `<span class="map-status-pill cleared">✓</span>`
            : unlocked
              ? `<span class="map-status-pill open">Tersedia</span>`
              : `<span class="map-status-pill locked">🔒</span>`

      return `
        <button
          type="button"
          class="map-card ${isRage ? 'is-rage' : 'is-normal'} ${unlocked ? 'unlocked' : 'locked'} ${selected ? 'selected' : ''}"
          data-map-index="${boss.mapIndex}"
          role="option"
          aria-selected="${selected}"
        >
          <div class="map-card-top">
            <span class="map-card-num">MAP ${boss.mapIndex + 1}${isRage ? '<em class="map-rage-tag">RAGE</em>' : ''}</span>
            ${statusPill}
          </div>
          <strong class="map-card-boss">${boss.name}</strong>
          <div class="map-card-foot">${boss.maxHp} HP · ${recordText}</div>
        </button>
      `
    }).join('')

    renderMapDetail()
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
      Math.ceil(Math.max(0, snap.boss.hp)),
      best ?? '',
      rank ?? '',
      stats ? `${stats.damageTaken},${stats.perfectParries},${stats.perfectDodges},${stats.staggerBreaks}` : '',
    ].join('|')
    if (key === lastEndKey) return
    lastEndKey = key

    endOverlayEl.hidden = false
    endOverlayEl.dataset.status = snap.status
    endCardEl.className = `combat-end-card ${snap.status}`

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
            <div class="end-stat-box"><span class="stat-ico">${ICONS.heart}</span><div><span>Damage Diterima</span><strong>${Math.round(stats.damageTaken)}</strong></div></div>
            <div class="end-stat-box"><span class="stat-ico">${ICONS.shield}</span><div><span>Perfect Parry</span><strong>${stats.perfectParries}</strong></div></div>
            <div class="end-stat-box"><span class="stat-ico">${ICONS.dodge}</span><div><span>Perfect Dodge</span><strong>${stats.perfectDodges}</strong></div></div>
            <div class="end-stat-box"><span class="stat-ico">${ICONS.bolt}</span><div><span>Stagger Break</span><strong>${stats.staggerBreaks}</strong></div></div>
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
          <span class="end-relic-ico">${RELIC_ICONS[relic.id]}</span>
          <div>
            <strong>✦ Relic Aktif: ${relic.name}</strong>
            <span>${relic.effect}</span>
          </div>
        </div>
        <div class="end-actions">
          ${snap.mapIndex < BOSS_ROSTER.length - 1 ? '<button type="button" class="end-btn primary" data-end="next">Lanjut Map Berikutnya</button>' : ''}
          <button type="button" class="end-btn" data-end="retry">Ulangi Duel</button>
          <button type="button" class="end-btn ghost" data-end="map">Pilih Map</button>
        </div>
      `
    } else {
      const remHp = Math.ceil(Math.max(0, snap.boss.hp))
      const remPct = snap.boss.maxHp > 0 ? clamp01(remHp / snap.boss.maxHp) * 100 : 0
      const tipText = `Tap Klik Kanan tepat sebelum serangan untuk Perfect Parry, atau hindari ${snap.boss.config.uniqueSkill.name} dengan Dash!`

      endCardEl.innerHTML = `
        <span class="end-badge defeat">${snap.boss.config.title}</span>
        <h2>Kamu Tumbang</h2>
        <p>${snap.boss.config.name} masih menguasai arena ini. Bangkit dan kuasai polanya!</p>
        <div class="defeat-boss-hp">
          <div class="defeat-boss-hp-meta">
            <span>Sisa HP Boss</span>
            <strong>${remHp} / ${snap.boss.maxHp}</strong>
          </div>
          <div class="defeat-boss-hp-track"><i style="transform:scaleX(${(remPct / 100).toFixed(4)})"></i></div>
        </div>
        <div class="end-duel-grid">
          <div class="end-stat-box"><span class="stat-ico">${ICONS.timer}</span><div><span>Bertahan</span><strong>${formatTime(snap.elapsedTime)}</strong></div></div>
          <div class="end-stat-box"><span class="stat-ico">${ICONS.trophy}</span><div><span>Target Rank S</span><strong>≤ ${formatTargetMinSec(snap.boss.config.targetTime)}</strong></div></div>
        </div>
        <div class="defeat-tip-pill">💡 ${tipText}</div>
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
      if (lastSnap) selectedMapIndex = lastSnap.mapIndex
      lastModalKey = ''
      lastDetailKey = ''
      renderMapModal()
    }
  }

  function isMapModalOpen(): boolean {
    return mapModalOpen
  }

  function showBossSkill(skillName: string, color: number) {
    bossSkillNameEl.textContent = skillName.toUpperCase()
    bossSkillPillEl.style.setProperty('--skill-color', hexCss(color))
    bossSkillPillEl.hidden = false
    skillPillTimer = 1.85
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

    // Boss bar (zero-reflow transform: scaleX + dirty-check text)
    const boss = snap.boss
    const bossHp = Math.max(0, boss.hp)
    const hpRatio = boss.maxHp > 0 ? clamp01(bossHp / boss.maxHp) : 0

    if (snap.mapIndex !== lastMapIndex || hpRatio > trailRatio) {
      trailRatio = hpRatio
      trailHold = 0
      lastBossHp = bossHp
      lastMapIndex = snap.mapIndex
      bossBarEl.style.setProperty('--boss-accent', hexCss(boss.config.accentColor))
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

    const mapTagStr = `MAP ${boss.config.mapIndex + 1}`
    if (mapTagStr !== lastBossMapStr) {
      lastBossMapStr = mapTagStr
      bossMapTagEl.textContent = mapTagStr
    }
    const bossNameStr = boss.config.name.toUpperCase()
    if (bossNameStr !== lastBossNameStr) {
      lastBossNameStr = bossNameStr
      bossNameEl.textContent = bossNameStr
    }
    const bossHpStr = `${Math.ceil(bossHp)} / ${boss.maxHp}`
    if (bossHpStr !== lastBossHpStr) {
      lastBossHpStr = bossHpStr
      bossHpTextEl.textContent = bossHpStr
    }

    bossRangedShieldEl.hidden = !isRangedShield
    bossEnragedEl.hidden = boss.phase !== 2 || isStaggered
    bossStaggerBadgeEl.hidden = !isStaggered
    bossBarEl.classList.toggle('is-rage-map', Boolean(boss.config.isRage))
    bossBarEl.classList.toggle('enraged', boss.phase === 2)
    bossBarEl.classList.toggle('staggered', isStaggered)
    bossBarEl.classList.toggle('ranged-shield', isRangedShield)
    bossHpFillEl.style.transform = `scaleX(${hpRatio.toFixed(4)})`
    bossHpTrailEl.style.transform = `scaleX(${trailRatio.toFixed(4)})`
    bossStaggerFillEl.style.transform = `scaleX(${staggerRatio.toFixed(4)})`

    // Boss Unique Skill Pill
    if (boss.state === 'telegraph' && boss.attackKind === boss.config.uniqueSkill.id) {
      showBossSkill(boss.config.uniqueSkill.name, boss.config.uniqueSkill.color)
    } else if (skillPillTimer > 0) {
      skillPillTimer = Math.max(0, skillPillTimer - safeDt)
      if (skillPillTimer <= 0 || boss.state === 'dead' || boss.state === 'recover') {
        skillPillTimer = 0
        bossSkillPillEl.hidden = true
      }
    }

    // Unified top-right bar (dirty-check text)
    const timerStr = formatTime(snap.elapsedTime)
    if (timerStr !== lastTimerStr) {
      lastTimerStr = timerStr
      timerEl.textContent = timerStr
    }
    const timerTitleStr = `Target Rank S ≤ ${formatTargetMinSec(boss.config.targetTime)}`
    if (timerTitleStr !== lastTimerTitleStr) {
      lastTimerTitleStr = timerTitleStr
      timerWrapEl.title = timerTitleStr
    }
    btnLockEl.classList.toggle('active', snap.lockOn)
    btnLockEl.setAttribute('aria-pressed', String(snap.lockOn))
    const lockStr = snap.lockOn ? 'Lock ON' : 'Lock'
    if (lockStr !== lastLockStr) {
      lastLockStr = lockStr
      lockLblEl.textContent = lockStr
    }
    btnMuteEl.classList.toggle('muted', snap.muted)
    btnMuteEl.setAttribute('aria-pressed', String(snap.muted))
    if (lastMuted !== snap.muted) {
      lastMuted = snap.muted
      muteLblEl.textContent = snap.muted ? 'Mati' : 'SFX'
    }

    // Top-left compact Relic pill + popover
    const unlockedRelics = snap.unlockedRelics ?? []
    const relicKey = unlockedRelics.join(',')
    if (relicKey !== lastRelicKey) {
      lastRelicKey = relicKey
      const unlockedSet = new Set<RelicId>(unlockedRelics)
      relicLabelEl.textContent = `${unlockedSet.size}/${BOSS_ROSTER.length} RELIC`
      for (const el of relicMedals) {
        const active = unlockedSet.has(el.dataset.relic as RelicId)
        el.classList.toggle('active', active)
        el.classList.toggle('locked', !active)
      }
    }

    // Player stats (zero-reflow scaleX + dirty-check text)
    const pHpRatio = snap.maxHp > 0 ? clamp01(snap.hp / snap.maxHp) : 0
    const pStmRatio = snap.maxStamina > 0 ? clamp01(snap.stamina / snap.maxStamina) : 0
    playerHpFillEl.style.transform = `scaleX(${pHpRatio.toFixed(4)})`
    playerStmFillEl.style.transform = `scaleX(${pStmRatio.toFixed(4)})`
    const pHpStr = `${Math.max(0, Math.ceil(snap.hp))} / ${snap.maxHp}`
    if (pHpStr !== lastPlayerHpStr) {
      lastPlayerHpStr = pHpStr
      playerHpValEl.textContent = pHpStr
    }
    const pStmStr = `${Math.max(0, Math.ceil(snap.stamina))} / ${snap.maxStamina}`
    if (pStmStr !== lastPlayerStmStr) {
      lastPlayerStmStr = pStmStr
      playerStmValEl.textContent = pStmStr
    }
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
    spinCdFillEl.style.transform = `scaleY(${cdRatio.toFixed(4)})`
    const spinStr = onCd ? `${cd.toFixed(1)}s` : 'Siap'
    if (spinStr !== lastSpinStr) {
      lastSpinStr = spinStr
      spinCdTextEl.textContent = spinStr
    }

    const parryActive = Boolean(snap.parryActive)
    const shielding = Boolean(snap.shielding)
    shieldSlotEl.classList.toggle('shielding', shielding && !parryActive)
    shieldSlotEl.classList.toggle('parry', parryActive)
    const shieldStr = parryActive ? 'PARRY!' : shielding ? 'Aktif' : 'Siap'
    if (shieldStr !== lastShieldStr) {
      lastShieldStr = shieldStr
      shieldStateTextEl.textContent = shieldStr
    }

    healBtnEl.disabled = snap.potions <= 0 || snap.hp >= snap.maxHp || snap.status !== 'fighting'
    healBtnEl.classList.toggle('empty', snap.potions <= 0)
    const healStr = `x${snap.potions}`
    if (healStr !== lastHealStr) {
      lastHealStr = healStr
      healCountTextEl.textContent = healStr
    }

    // Auto-hide pointer hint once duel is underway (>4s) or pointer-locked
    const hideHint = pointerLocked || snap.elapsedTime > 4.0 || snap.status !== 'fighting'
    pointerHintEl.classList.toggle('hidden-hint', hideHint)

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
    lockReticleEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
  }

  function setPointerLocked(locked: boolean, activeFighting: boolean) {
    pointerLocked = locked
    if (locked && relicPopoverPinned) {
      relicPopoverPinned = false
      setRelicPopoverOpen(false)
    }
    pointerHintEl.classList.toggle('hidden-hint', locked || !activeFighting || (lastSnap?.elapsedTime ?? 0) > 4.0)
  }

  return {
    update,
    updateLockReticle,
    setPointerLocked,
    setMapModalOpen,
    isMapModalOpen,
    showBanner,
    showBossSkill,
    flashPlayerHit,
    spawnDamageNumber,
  }
}

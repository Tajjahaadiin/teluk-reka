import type * as THREE from 'three'
import { BOSS_ROSTER, prizeOpen } from './bosses.ts'
import {
  COSMETIC_CATALOG,
  WEAPON_SKIN_CATALOG,
  formatCosmeticBuffSummary,
  getCosmeticByMap,
  getWeaponSkinById,
} from './cosmetics.ts'
import { createDuelHud, type DuelScene, type DuelView, type ToastTone } from './hud/duelHud.ts'
import { ICONS, RELIC_ICONS } from './hud/icons.ts'
import type {
  BossConfig,
  CosmeticBuff,
  CosmeticId,
  CosmeticSlot,
  EquippedCosmetics,
  EquippedWeaponSkins,
  RankGrade,
  WeaponId,
  WeaponSkinId,
} from './types.ts'

/** Part of the hero the wardrobe is about right now. */
export type WardrobeView = CosmeticSlot | WeaponId | 'relics'

export interface CombatHudActions {
  onEquipWeapon: (weapon: WeaponId) => void
  onTriggerSpin: () => void
  onHeal: () => void
  onToggleLockOn: () => void
  onToggleMute: () => void
  onSelectMap: (mapIndex: number) => void
  onUnlockAllMaps?: () => void
  onEquipCosmetic?: (id: CosmeticId) => void
  onUnequipAllCosmetics?: () => void
  onEquipWeaponSkin?: (id: WeaponSkinId) => void
  onUnequipAllWeaponSkins?: () => void
  onWardrobeChange?: (open: boolean) => void
  onWardrobeView?: (view: WardrobeView) => void
  /** The item under the pointer, tried on without being equipped; null puts the outfit back. */
  onTryOn?: (id: CosmeticId | WeaponSkinId | null) => void
  /** Draws the picture of an item on a canvas. */
  onPaintArt?: (canvas: HTMLCanvasElement, id: CosmeticId | WeaponSkinId) => void
  onRetry: () => void
  onNextMap: () => void
}

export interface CombatHudSnapshot extends DuelView {
  mapIndex: number
  unlockedMaps: number
  clearedMaps: readonly number[]
  bestTimes: Readonly<Record<number, number>>
  bestRanks?: Readonly<Record<number, RankGrade>>
  lastRank?: RankGrade | null
  equippedCosmetics?: EquippedCosmetics
  cosmeticBuffs?: Required<CosmeticBuff>
  unlockedWeaponSkins?: readonly WeaponSkinId[]
  equippedWeaponSkins?: EquippedWeaponSkins
  lastDroppedWeaponSkin?: WeaponSkinId | null
  duelStats?: {
    readonly damageTaken: number
    readonly perfectParries: number
    readonly perfectDodges: number
    readonly staggerBreaks: number
  }
}

/** Seconds between the last blow and the result card: the scene comes first. */
const VERDICT_SECONDS = { victory: 5.4, defeat: 3.9 } as const
/** Presses meant for the duel itself do not skip the scene. */
const SKIP_AFTER = 1.4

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

type Tier = 'normal' | 'rage' | 'abyss'
type TierFilter = 'all' | Tier
const TIER_NAMES: Record<Tier, string> = { normal: 'Normal', rage: 'Rage', abyss: 'Palung' }
const tierOf = (boss: BossConfig): Tier => (boss.isAbyss ? 'abyss' : boss.isRage ? 'rage' : 'normal')

const RANK_LABELS: Record<RankGrade, string> = {
  S: 'Sempurna',
  A: 'Unggul',
  B: 'Tangguh',
  C: 'Selesai',
}

export function createCombatHud(actions: CombatHudActions) {
  const root = document.createElement('div')
  root.className = 'combat-hud'

  const duel = createDuelHud({
    onEquipWeapon: weapon => actions.onEquipWeapon(weapon),
    onTriggerSpin: () => actions.onTriggerSpin(),
    onHeal: () => actions.onHeal(),
    onToggleLockOn: () => actions.onToggleLockOn(),
    onToggleMute: () => actions.onToggleMute(),
    onOpenMap: () => setMapModalOpen(!mapModalOpen),
  })

  root.innerHTML = `
    <div class="combat-end-overlay" id="combat-end-overlay" hidden>
      <div class="combat-end-card" id="combat-end-card"></div>
    </div>

    <div class="combat-map-modal" id="combat-map-modal" role="dialog" aria-modal="true" aria-labelledby="map-modal-title" hidden>
      <div class="map-modal-panel">
        <div class="map-modal-head">
          <div class="map-head-left">
            <div class="map-title-row">
              <strong id="map-modal-title">Peta Wilayah</strong>
              <span class="map-progress-pill" id="map-modal-progress"></span>
            </div>
            <div class="map-tier-tabs" role="tablist" aria-label="Filter tier wilayah">
              <button type="button" class="tier-tab active" data-tier="all" role="tab" aria-selected="true">Semua <span class="tab-count">${BOSS_ROSTER.length}</span></button>
              <button type="button" class="tier-tab" data-tier="normal" role="tab" aria-selected="false">Normal <span class="tab-count">1–7</span></button>
              <button type="button" class="tier-tab" data-tier="rage" role="tab" aria-selected="false">Rage <span class="tab-count">8–14</span></button>
              <button type="button" class="tier-tab" data-tier="abyss" role="tab" aria-selected="false">Palung <span class="tab-count">15–19</span></button>
            </div>
          </div>
          <div class="map-head-actions">
            <button type="button" class="map-modal-unlock" id="map-modal-unlock" title="Buka langsung semua wilayah">Buka semua</button>
            <button type="button" class="map-modal-close" id="map-modal-close" aria-label="Tutup peta">×</button>
          </div>
        </div>

        <div class="map-modal-body">
          <div class="map-list-pane" id="map-modal-grid" role="listbox" aria-label="Daftar wilayah"></div>
          <aside class="map-detail-pane" id="map-detail-pane" aria-live="polite"></aside>
        </div>
      </div>
    </div>

    <div class="combat-wardrobe-modal" id="combat-wardrobe-modal" role="dialog" aria-modal="false" aria-labelledby="wardrobe-title" hidden>
      <aside class="wardrobe-panel">
        <div class="wardrobe-head">
          <div>
            <span class="wardrobe-eyebrow">Teluk Reka</span>
            <h2 id="wardrobe-title">Loker dan koleksi</h2>
          </div>
          <button type="button" class="map-modal-close" id="wardrobe-close" aria-label="Tutup loker">×</button>
        </div>

        <div class="wardrobe-tabs" role="tablist" aria-label="Kategori koleksi">
          <button type="button" class="wardrobe-tab active" data-wtab="wearables" role="tab" aria-selected="true">Busana</button>
          <button type="button" class="wardrobe-tab" data-wtab="weapons" role="tab" aria-selected="false">Senjata <span id="wardrobe-skin-count"></span></button>
          <button type="button" class="wardrobe-tab" data-wtab="relics" role="tab" aria-selected="false">Relic <span id="wardrobe-relic-count"></span></button>
        </div>

        <div class="wardrobe-subfilters" id="wardrobe-subfilters"></div>

        <div class="wardrobe-grid" id="wardrobe-grid"></div>

        <div class="wardrobe-buff-bar" id="wardrobe-buff-bar"></div>
      </aside>

      <div class="wardrobe-right-controls">
        <span class="wardrobe-drag-hint">Seret untuk memutar</span>
        <button type="button" class="wardrobe-clear-btn" id="wardrobe-clear-all">Lepas semua</button>
      </div>
    </div>
  `
  root.prepend(duel.root)
  document.body.appendChild(root)

  const endOverlayEl = root.querySelector('#combat-end-overlay') as HTMLElement
  const endCardEl = root.querySelector('#combat-end-card') as HTMLElement
  const modalEl = root.querySelector('#combat-map-modal') as HTMLElement
  const modalProgressEl = root.querySelector('#map-modal-progress') as HTMLElement
  const modalUnlockEl = root.querySelector('#map-modal-unlock') as HTMLButtonElement | null
  const modalCloseEl = root.querySelector('#map-modal-close') as HTMLButtonElement
  const modalGridEl = root.querySelector('#map-modal-grid') as HTMLElement
  const modalDetailEl = root.querySelector('#map-detail-pane') as HTMLElement
  const tierTabButtons = Array.from(root.querySelectorAll('.tier-tab')) as HTMLButtonElement[]

  const wardrobeEl = root.querySelector('#combat-wardrobe-modal') as HTMLElement
  const wardrobeCloseEl = root.querySelector('#wardrobe-close') as HTMLButtonElement
  const wardrobeTabs = Array.from(root.querySelectorAll('.wardrobe-tab')) as HTMLButtonElement[]
  const wardrobeSkinCountEl = root.querySelector('#wardrobe-skin-count') as HTMLElement
  const wardrobeRelicCountEl = root.querySelector('#wardrobe-relic-count') as HTMLElement
  const wardrobeSubfiltersEl = root.querySelector('#wardrobe-subfilters') as HTMLElement
  const wardrobeGridEl = root.querySelector('#wardrobe-grid') as HTMLElement
  const wardrobeBuffBarEl = root.querySelector('#wardrobe-buff-bar') as HTMLElement
  const wardrobeClearBtnEl = root.querySelector('#wardrobe-clear-all') as HTMLButtonElement

  let mapModalOpen = false
  let wardrobeOpen = false
  let activeWardrobeTab: 'wearables' | 'weapons' | 'relics' = 'wearables'
  let activeWearableSlot: CosmeticSlot = 'head'
  let activeWeaponFilter: WeaponId = 'pulse_spear'
  let activeRelicFilter: TierFilter = 'all'
  let lastWardrobeKey = ''
  let triedOn: CosmeticId | WeaponSkinId | null = null
  /** Where the pointer rested at the last click, so new cards under it are not tried on. */
  let restX = -1
  let restY = -1
  let activeTierFilter: TierFilter = 'all'
  let selectedMapIndex = 0
  let lastSnap: CombatHudSnapshot | null = null
  let lastModalKey = ''
  let lastDetailKey = ''
  let lastEndKey = ''
  /** Seconds left before the result card may cover the scene. */
  let endWait = 0
  let endStatus: CombatHudSnapshot['status'] = 'fighting'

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

  for (const tab of tierTabButtons) {
    tab.addEventListener('click', () => {
      const tier = (tab.dataset.tier as TierFilter) || 'all'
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
    const cosmeticBtn = (e.target as HTMLElement).closest('button[data-end-cosmetic]') as HTMLButtonElement | null
    if (cosmeticBtn) {
      const id = cosmeticBtn.dataset.endCosmetic as CosmeticId | undefined
      if (id) {
        actions.onEquipCosmetic?.(id)
        lastEndKey = ''
      }
      return
    }
    const skinBtn = (e.target as HTMLElement).closest('button[data-end-skin]') as HTMLButtonElement | null
    if (skinBtn) {
      const weapon = skinBtn.dataset.endWeapon as WeaponId | undefined
      const id = skinBtn.dataset.endSkin as WeaponSkinId | undefined
      if (weapon && id) {
        actions.onEquipWeaponSkin?.(id)
        actions.onEquipWeapon(weapon)
        lastEndKey = ''
      }
      return
    }
    const btn = (e.target as HTMLElement).closest('button[data-end]') as HTMLButtonElement | null
    if (!btn) return
    const action = btn.dataset.end
    if (action === 'retry') actions.onRetry()
    else if (action === 'next') actions.onNextMap()
    else if (action === 'map') setMapModalOpen(true)
  })

  wardrobeCloseEl.addEventListener('click', () => setWardrobeOpen(false))
  wardrobeClearBtnEl.addEventListener('click', () => {
    if (activeWardrobeTab === 'weapons') {
      actions.onUnequipAllWeaponSkins?.()
    } else {
      actions.onUnequipAllCosmetics?.()
    }
    lastWardrobeKey = ''
    renderWardrobe()
  })

  for (const tab of wardrobeTabs) {
    tab.addEventListener('click', () => {
      const next = (tab.dataset.wtab as 'wearables' | 'weapons' | 'relics') || 'wearables'
      if (next === activeWardrobeTab) return
      activeWardrobeTab = next
      for (const t of wardrobeTabs) {
        const active = t.dataset.wtab === next
        t.classList.toggle('active', active)
        t.setAttribute('aria-selected', String(active))
      }
      if (next === 'weapons') {
        actions.onEquipWeapon(activeWeaponFilter)
      }
      tryOn(null)
      actions.onWardrobeView?.(wardrobeView())
      lastWardrobeKey = ''
      renderWardrobe()
    })
  }

  wardrobeSubfiltersEl.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('button[data-wfilter]') as HTMLButtonElement | null
    if (!btn) return
    const val = btn.dataset.wfilter!
    if (activeWardrobeTab === 'wearables') {
      activeWearableSlot = val as CosmeticSlot
    } else if (activeWardrobeTab === 'weapons') {
      activeWeaponFilter = val as WeaponId
      actions.onEquipWeapon(activeWeaponFilter)
    } else {
      activeRelicFilter = val as TierFilter
    }
    tryOn(null)
    actions.onWardrobeView?.(wardrobeView())
    lastWardrobeKey = ''
    renderWardrobe()
  })

  const itemOf = (target: EventTarget | null) => {
    const card = (target as HTMLElement | null)?.closest<HTMLElement>('button[data-cosmetic-id], button[data-skin-id]')
    return (card?.dataset.cosmeticId ?? card?.dataset.skinId ?? null) as CosmeticId | WeaponSkinId | null
  }
  wardrobeGridEl.addEventListener('pointerover', e => {
    if (e.clientX === restX && e.clientY === restY) return
    restX = restY = -1
    tryOn(itemOf(e.target))
  })
  wardrobeGridEl.addEventListener('pointerleave', () => tryOn(null))
  wardrobeGridEl.addEventListener('focusin', e => {
    if ((e.target as HTMLElement).matches(':focus-visible')) tryOn(itemOf(e.target))
  })
  wardrobeGridEl.addEventListener('focusout', () => tryOn(null))

  wardrobeGridEl.addEventListener('click', e => {
    const card = (e.target as HTMLElement).closest('button[data-cosmetic-id], button[data-skin-id]') as HTMLButtonElement | null
    // A card that is still locked can be tried on, but not worn.
    if (!card || card.getAttribute('aria-disabled') === 'true') return
    restX = e.clientX
    restY = e.clientY
    tryOn(null)
    const cid = card.dataset.cosmeticId as CosmeticId | undefined
    if (cid) {
      actions.onEquipCosmetic?.(cid)
      lastWardrobeKey = ''
      return
    }
    const sid = card.dataset.skinId as WeaponSkinId | undefined
    const sweapon = card.dataset.skinWeapon as WeaponId | undefined
    if (sid && sweapon) {
      actions.onEquipWeaponSkin?.(sid)
      actions.onEquipWeapon(sweapon)
      lastWardrobeKey = ''
    }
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

  function paintArt(within: HTMLElement) {
    for (const canvas of within.querySelectorAll<HTMLCanvasElement>('canvas[data-art]')) {
      actions.onPaintArt?.(canvas, canvas.dataset.art as CosmeticId | WeaponSkinId)
    }
  }

  function wardrobeView(): WardrobeView {
    if (activeWardrobeTab === 'wearables') return activeWearableSlot
    return activeWardrobeTab === 'weapons' ? activeWeaponFilter : 'relics'
  }

  /** Shows an item on the hero and explains it below the cards. */
  function tryOn(id: CosmeticId | WeaponSkinId | null) {
    if (id === triedOn) return
    triedOn = id
    actions.onTryOn?.(id)
    renderWardrobeNote()
  }

  function getFilteredRoster() {
    return BOSS_ROSTER.filter(boss => activeTierFilter === 'all' || tierOf(boss) === activeTierFilter)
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
    const tier = tierOf(cfg)
    const tierBadge = `Wilayah ${cfg.mapIndex + 1}${tier === 'normal' ? '' : `, tingkat ${TIER_NAMES[tier]}`}`
    const recordText = best !== undefined ? formatTime(best) : 'Belum ada'
    const subTitle = stripMapPrefix(cfg.title)

    modalDetailEl.classList.toggle('is-rage', tier === 'rage')
    modalDetailEl.classList.toggle('is-abyss', tier === 'abyss')
    modalDetailEl.innerHTML = `
      <div class="detail-top">
        <span class="detail-tier-badge ${tier}">${tierBadge}</span>
        <h3 class="detail-boss-name">${cfg.name}</h3>
        <div class="detail-boss-sub">${subTitle}</div>
        <p class="detail-boss-lore">${cfg.lore}</p>
      </div>

      <div class="detail-cards">
        <div class="detail-info-box skill" style="--box-accent:${skillColor}">
          <span class="detail-box-ico">${ICONS.bolt}</span>
          <div><strong>${cfg.uniqueSkill.name}</strong>Serangan khas penguasa ini</div>
        </div>
        <div class="detail-info-box relic" style="--box-accent:${relicColor}">
          <span class="detail-box-ico">${RELIC_ICONS[cfg.relic.id]}</span>
          <div><strong>${cfg.relic.name}</strong>${cfg.relic.effect}</div>
        </div>
      </div>

      <div class="detail-meta-row">
        <span>Darah</span><span>Batas peringkat S</span><span>Rekormu</span>
        <strong>${cfg.maxHp}</strong><strong>${formatTargetMinSec(cfg.targetTime)}</strong><strong>${recordText}</strong>
      </div>

      <button
        type="button"
        class="map-cta-btn ${tier}"
        data-launch-map="${cfg.mapIndex}"
        ${unlocked ? '' : 'disabled'}
      >
        ${unlocked ? 'Masuk ke arena' : `Terkunci. Kalahkan penguasa wilayah ${cfg.mapIndex} dulu.`}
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

    modalProgressEl.textContent = `${clearedSet.size} dari ${BOSS_ROSTER.length} wilayah direbut`
    const roster = getFilteredRoster()

    modalGridEl.innerHTML = roster.map(boss => {
      const unlocked = boss.mapIndex < lastSnap!.unlockedMaps
      const cleared = clearedSet.has(boss.mapIndex)
      const selected = boss.mapIndex === selectedMapIndex
      const tier = tierOf(boss)
      const best = lastSnap!.bestTimes[boss.mapIndex]
      const bestRank = bestRanks[boss.mapIndex]
      const recordText = best !== undefined ? formatTime(best) : 'Belum ada rekor'

      const statusPill =
        cleared && bestRank
          ? `<span class="map-status-pill rank-${bestRank.toLowerCase()}">${bestRank}</span>`
          : cleared
            ? `<span class="map-status-pill cleared">Direbut</span>`
            : unlocked
              ? `<span class="map-status-pill open">Tersedia</span>`
              : `<span class="map-status-pill locked">Terkunci</span>`

      return `
        <button
          type="button"
          class="map-card is-${tier} ${unlocked ? 'unlocked' : 'locked'} ${selected ? 'selected' : ''}"
          data-map-index="${boss.mapIndex}"
          role="option"
          aria-selected="${selected}"
        >
          <div class="map-card-top">
            <span class="map-card-num">Wilayah ${boss.mapIndex + 1}${tier === 'normal' ? '' : `<em class="map-tier-tag ${tier}">${TIER_NAMES[tier]}</em>`}</span>
            ${statusPill}
          </div>
          <strong class="map-card-boss">${boss.name}</strong>
          <div class="map-card-foot">${recordText}</div>
        </button>
      `
    }).join('')

    renderMapDetail()
  }

  function renderEndOverlay(snap: CombatHudSnapshot) {
    if (snap.status === 'fighting' || endWait > 0) {
      if (lastEndKey !== '') {
        lastEndKey = ''
        endOverlayEl.hidden = true
      }
      return
    }

    const best = snap.bestTimes[snap.mapIndex]
    const rank = snap.lastRank ?? snap.bestRanks?.[snap.mapIndex] ?? null
    const stats = snap.duelStats
    const mapCosmetic = getCosmeticByMap(snap.mapIndex)
    const cosmeticEquipped = mapCosmetic ? snap.equippedCosmetics?.[mapCosmetic.slot] === mapCosmetic.id : false
    const droppedSkin = snap.lastDroppedWeaponSkin ? getWeaponSkinById(snap.lastDroppedWeaponSkin) : undefined
    const droppedSkinEquipped = droppedSkin ? snap.equippedWeaponSkins?.[droppedSkin.weapon] === droppedSkin.id : false
    const key = [
      snap.status,
      snap.mapIndex,
      Math.floor(snap.elapsedTime * 10),
      Math.ceil(Math.max(0, snap.boss.hp)),
      best ?? '',
      rank ?? '',
      cosmeticEquipped ? '1' : '0',
      snap.lastDroppedWeaponSkin ?? '',
      droppedSkinEquipped ? '1' : '0',
      stats ? `${stats.damageTaken},${stats.perfectParries},${stats.perfectDodges},${stats.staggerBreaks}` : '',
    ].join('|')
    if (key === lastEndKey) return
    lastEndKey = key

    endOverlayEl.hidden = false
    endOverlayEl.dataset.status = snap.status
    endCardEl.className = `combat-end-card ${snap.status}`

    if (snap.status === 'victory') {
      const isFinal = snap.mapIndex === BOSS_ROSTER.length - 1
      // The last shadow falls, and the ground below the bay opens.
      const opensAbyss = !snap.boss.config.isAbyss && Boolean(BOSS_ROSTER[snap.mapIndex + 1]?.isAbyss)
      const headline = isFinal ? 'Seluruh Teluk Reka bebas' : opensAbyss ? 'Palung terbuka' : 'Wilayah direbut'
      const subtitle = isFinal
        ? `${snap.boss.config.name} tumbang. Semua ${BOSS_ROSTER.length} wilayah cyborg telah dibebaskan.`
        : opensAbyss
          ? `${snap.boss.config.name} tumbang, dan dasar laut terbelah. Lima penguasa palung menunggu di bawah.`
          : `${snap.boss.config.name} berhasil ditaklukkan.`
      const bestLine = best !== undefined ? `Rekor ${formatTime(best)}` : 'Kemenangan pertama'
      const relic = snap.boss.config.relic
      const relicColor = hexCss(relic.color)

      const rankHtml = rank
        ? `<div class="end-rank-wrap">
            <div class="end-rank-crest rank-${rank.toLowerCase()}" aria-label="Peringkat ${rank}">
              <span class="end-rank-letter">${rank}</span>
            </div>
            <div class="end-rank-label">${RANK_LABELS[rank]}<small>Waktu ${formatTime(snap.elapsedTime)}<br>${bestLine}</small></div>
          </div>`
        : ''

      const statsHtml = stats
        ? `<div class="end-duel-grid">
            <div class="end-stat-box"><span>Luka diterima</span><strong>${Math.round(stats.damageTaken)}</strong></div>
            <div class="end-stat-box"><span>Tangkisan tepat</span><strong>${stats.perfectParries}</strong></div>
            <div class="end-stat-box"><span>Hindaran tepat</span><strong>${stats.perfectDodges}</strong></div>
            <div class="end-stat-box"><span>Bos goyah</span><strong>${stats.staggerBreaks}</strong></div>
          </div>`
        : ''

      endCardEl.innerHTML = `
        <span class="end-badge">Wilayah ${snap.mapIndex + 1}</span>
        <h2>${headline}</h2>
        <p>${subtitle}</p>
        ${rankHtml}
        ${statsHtml}
        <div class="end-reward-row" style="--reward-accent:${relicColor}">
          <span class="end-reward-ico">${RELIC_ICONS[relic.id]}</span>
          <div class="end-reward-info">
            <strong>${relic.name}</strong>
            <span>${relic.effect}</span>
          </div>
        </div>
        ${mapCosmetic ? `
        <div class="end-reward-row" style="--reward-accent:${mapCosmetic.colorHex}">
          <canvas class="end-reward-art" data-art="${mapCosmetic.id}" aria-hidden="true"></canvas>
          <div class="end-reward-info">
            <strong>${mapCosmetic.name}</strong>
            <span>Busana, ${mapCosmetic.buffLabel}</span>
          </div>
          <button type="button" class="end-quick-btn ${cosmeticEquipped ? 'equipped' : ''}" data-end-cosmetic="${mapCosmetic.id}" data-end-slot="${mapCosmetic.slot}">
            ${cosmeticEquipped ? 'Terpasang' : 'Pasang'}
          </button>
        </div>` : ''}
        ${droppedSkin ? `
        <div class="end-reward-row" style="--reward-accent:${droppedSkin.colorHex}">
          <canvas class="end-reward-art" data-art="${droppedSkin.id}" aria-hidden="true"></canvas>
          <div class="end-reward-info">
            <strong>${droppedSkin.name}</strong>
            <span>Skin senjata, hanya dari wilayah ini</span>
          </div>
          <button type="button" class="end-quick-btn ${droppedSkinEquipped ? 'equipped' : ''}" data-end-skin="${droppedSkin.id}" data-end-weapon="${droppedSkin.weapon}">
            ${droppedSkinEquipped ? 'Terpasang' : 'Pasang'}
          </button>
        </div>` : ''}
        <div class="end-actions">
          ${snap.mapIndex < BOSS_ROSTER.length - 1 ? '<button type="button" class="end-btn primary" data-end="next">Wilayah berikutnya<kbd>Enter</kbd></button>' : ''}
          <button type="button" class="end-btn" data-end="retry">Ulangi duel</button>
          <button type="button" class="end-btn" data-end="map">Pilih wilayah</button>
        </div>
      `
      paintArt(endCardEl)
    } else {
      const remHp = Math.ceil(Math.max(0, snap.boss.hp))
      const remPct = snap.boss.maxHp > 0 ? clamp01(remHp / snap.boss.maxHp) * 100 : 0
      const tipText = `Ketuk klik kanan tepat sebelum serangan mendarat untuk menangkisnya, dan berguling menembus ${snap.boss.config.uniqueSkill.name}.`

      endCardEl.innerHTML = `
        <span class="end-badge defeat">Wilayah ${snap.mapIndex + 1}</span>
        <h2>Kamu tumbang</h2>
        <p>${snap.boss.config.name} masih menguasai arena ini. Bangkit, dan baca lagi gerakannya.</p>
        <div class="defeat-boss-hp">
          <div class="defeat-boss-hp-meta">
            <span>Sisa darah ${snap.boss.config.name}</span>
            <strong>${remHp} / ${snap.boss.maxHp}</strong>
          </div>
          <div class="defeat-boss-hp-track"><i style="transform:scaleX(${(remPct / 100).toFixed(4)})"></i></div>
        </div>
        <div class="end-duel-grid">
          <div class="end-stat-box"><span>Bertahan</span><strong>${formatTime(snap.elapsedTime)}</strong></div>
          <div class="end-stat-box"><span>Batas S</span><strong>${formatTargetMinSec(snap.boss.config.targetTime)}</strong></div>
        </div>
        <div class="defeat-tip-pill">${tipText}</div>
        <div class="end-actions">
          <button type="button" class="end-btn primary" data-end="retry">Bangkit lagi<kbd>Enter</kbd></button>
          <button type="button" class="end-btn" data-end="map">Pilih wilayah</button>
        </div>
      `
    }
  }

  function renderWardrobe() {
    if (!lastSnap) return
    const clearedSet = new Set(lastSnap.clearedMaps)
    const equippedCosmetics = lastSnap.equippedCosmetics ?? {}
    const unlockedSkins = new Set(lastSnap.unlockedWeaponSkins ?? [])
    const equippedSkins = lastSnap.equippedWeaponSkins ?? {}
    const unlockedRelics = new Set(lastSnap.unlockedRelics ?? [])

    const key = [
      activeWardrobeTab,
      activeWearableSlot,
      activeWeaponFilter,
      activeRelicFilter,
      lastSnap.clearedMaps.join(','),
      JSON.stringify(equippedCosmetics),
      Array.from(unlockedSkins).join(','),
      JSON.stringify(equippedSkins),
      Array.from(unlockedRelics).join(','),
    ].join('|')
    if (key === lastWardrobeKey) return
    lastWardrobeKey = key

    wardrobeSkinCountEl.textContent = `${unlockedSkins.size}/${WEAPON_SKIN_CATALOG.length}`
    wardrobeRelicCountEl.textContent = `${unlockedRelics.size}/${BOSS_ROSTER.length}`
    wardrobeClearBtnEl.hidden = activeWardrobeTab === 'relics'
    wardrobeGridEl.classList.toggle('tiles', activeWardrobeTab !== 'relics')

    if (activeWardrobeTab === 'wearables') {
      const slotTabs: { id: CosmeticSlot; label: string }[] = [
        { id: 'head', label: 'Kepala' },
        { id: 'back', label: 'Punggung' },
        { id: 'emblem', label: 'Emblem' },
        { id: 'aura', label: 'Aura' },
      ]
      wardrobeSubfiltersEl.innerHTML = slotTabs.map(s =>
        `<button type="button" class="wardrobe-chip ${activeWearableSlot === s.id ? 'active' : ''}" data-wfilter="${s.id}">${s.label}</button>`,
      ).join('')

      wardrobeGridEl.innerHTML = COSMETIC_CATALOG.filter(c => c.slot === activeWearableSlot).map(item =>
        tile({
          data: `data-cosmetic-id="${item.id}" data-cosmetic-slot="${item.slot}"`,
          id: item.id,
          name: item.name,
          note: item.buffLabel,
          accent: item.colorHex,
          region: item.mapIndex + 1,
          tier: item.tier,
          open: prizeOpen(item.mapIndex, lastSnap!.clearedMaps, lastSnap!.unlockedMaps),
          worn: equippedCosmetics[item.slot] === item.id,
        }),
      ).join('')
      paintArt(wardrobeGridEl)
      renderWardrobeNote()
      return
    }

    if (activeWardrobeTab === 'weapons') {
      const weaponTabs: { id: WeaponId; label: string }[] = [
        { id: 'fists', label: 'Tinju' },
        { id: 'pulse_spear', label: 'Tombak' },
        { id: 'pulse_blaster', label: 'Blaster' },
        { id: 'tide_blades', label: 'Sabit' },
        { id: 'abyss_sword', label: 'Pedang' },
        { id: 'anchor_hammer', label: 'Palu' },
      ]
      wardrobeSubfiltersEl.innerHTML = weaponTabs.map(w =>
        `<button type="button" class="wardrobe-chip ${activeWeaponFilter === w.id ? 'active' : ''}" data-wfilter="${w.id}">${w.label}</button>`,
      ).join('')

      wardrobeGridEl.innerHTML = WEAPON_SKIN_CATALOG.filter(s => s.weapon === activeWeaponFilter).map(skin =>
        tile({
          data: `data-skin-id="${skin.id}" data-skin-weapon="${skin.weapon}"`,
          id: skin.id,
          name: skin.name,
          note: '',
          accent: skin.colorHex,
          region: skin.mapIndex + 1,
          tier: skin.tier,
          open: unlockedSkins.has(skin.id),
          worn: equippedSkins[skin.weapon] === skin.id,
        }),
      ).join('')
      paintArt(wardrobeGridEl)
      renderWardrobeNote()
      return
    }

    // Relics Tab
    const relicTabs: { id: TierFilter; label: string }[] = [
      { id: 'all', label: 'Semua' },
      { id: 'normal', label: 'Normal, 1–7' },
      { id: 'rage', label: 'Rage, 8–14' },
      { id: 'abyss', label: 'Palung, 15–19' },
    ]
    wardrobeSubfiltersEl.innerHTML = relicTabs.map(r =>
      `<button type="button" class="wardrobe-chip ${activeRelicFilter === r.id ? 'active' : ''}" data-wfilter="${r.id}">${r.label}</button>`,
    ).join('')

    const bosses = BOSS_ROSTER.filter(boss => activeRelicFilter === 'all' || tierOf(boss) === activeRelicFilter)
    wardrobeGridEl.innerHTML = bosses.map(boss => {
      const active = unlockedRelics.has(boss.relic.id)
      const color = hexCss(boss.relic.color)
      const mapTag = `Wilayah ${boss.mapIndex + 1}`
      return `
        <div class="wardrobe-card is-${tierOf(boss)} ${active ? 'equipped' : 'locked'}" style="--item-accent:${color}">
          <div class="w-card-relic-ico" style="color:${color}">${RELIC_ICONS[boss.relic.id]}</div>
          <div class="w-card-body">
            <strong class="w-card-name">${boss.relic.name}</strong>
            <span class="w-card-map ${tierOf(boss)}">${mapTag}</span>
            <div class="w-relic-effect">${boss.relic.effect}</div>
          </div>
        </div>
      `
    }).join('')

    renderWardrobeNote()
  }

  /** Picture first, words below; what is still locked shows only its outline. */
  function tile(item: {
    data: string
    id: CosmeticId | WeaponSkinId
    name: string
    note: string
    accent: string
    region: number
    tier: Tier
    open: boolean
    worn: boolean
  }): string {
    const state = item.worn ? 'Terpasang' : item.open ? '' : `Wilayah ${item.region}`
    return `
      <button
        type="button"
        class="wardrobe-tile is-${item.tier} ${item.worn ? 'worn' : ''} ${item.open ? '' : 'locked'}"
        ${item.data}
        aria-pressed="${item.worn}"
        aria-disabled="${!item.open}"
        style="--item-accent:${item.accent}"
      >
        <canvas class="w-tile-art" data-art="${item.id}" aria-hidden="true"></canvas>
        ${state ? `<span class="w-tile-state">${state}</span>` : ''}
        <strong class="w-tile-name">${item.name}</strong>
        ${item.note ? `<span class="w-tile-note">${item.note}</span>` : ''}
      </button>
    `
  }

  /** Line below the cards: the item under the pointer, or what the outfit adds up to. */
  function renderWardrobeNote() {
    if (!lastSnap) return
    let title = ''
    let words = ''
    if (triedOn) {
      const skin = getWeaponSkinById(triedOn as WeaponSkinId)
      const item = skin ?? COSMETIC_CATALOG.find(entry => entry.id === triedOn)
      if (!item) return
      const boss = BOSS_ROSTER[item.mapIndex]
      const open = skin
        ? Boolean(lastSnap.unlockedWeaponSkins?.includes(skin.id))
        : prizeOpen(item.mapIndex, lastSnap.clearedMaps, lastSnap.unlockedMaps)
      title = item.name
      words = skin ? skin.desc : COSMETIC_CATALOG.find(entry => entry.id === triedOn)?.buffLabel ?? ''
      if (!open) words += `${words.endsWith('.') ? '' : '.'} ${skin ? 'Peluang didapat dari' : 'Kalahkan'} ${boss.name}, wilayah ${item.mapIndex + 1}.`
    } else if (activeWardrobeTab === 'wearables') {
      const buffs = lastSnap.cosmeticBuffs ? formatCosmeticBuffSummary(lastSnap.cosmeticBuffs) : []
      title = 'Tambahan dari busana'
      words = buffs.length > 0 ? buffs.join(', ') : 'Belum ada busana yang dipakai'
    } else if (activeWardrobeTab === 'weapons') {
      title = 'Skin hanya mengubah tampilan'
      words = 'Peluang 40% setiap menang, 60% dengan peringkat S, pasti pada kemenangan ketiga'
    } else {
      title = `${lastSnap.unlockedRelics?.length ?? 0} dari ${BOSS_ROSTER.length} relic aktif`
      words = 'Relic yang sudah didapat selalu aktif di setiap duel'
    }
    wardrobeBuffBarEl.innerHTML = `<span class="w-buff-title">${title}</span><div class="w-buff-values">${words}</div>`
  }

  function setWardrobeOpen(open: boolean) {
    if (wardrobeOpen === open) return
    wardrobeOpen = open
    wardrobeEl.hidden = !open
    if (open) {
      if (mapModalOpen) setMapModalOpen(false)
      if (activeWardrobeTab === 'weapons') actions.onEquipWeapon(activeWeaponFilter)
      lastWardrobeKey = ''
      renderWardrobe()
    } else {
      tryOn(null)
    }
    actions.onWardrobeChange?.(open)
    if (open) actions.onWardrobeView?.(wardrobeView())
  }

  function isWardrobeOpen(): boolean {
    return wardrobeOpen
  }

  function setMapModalOpen(open: boolean) {
    mapModalOpen = open
    modalEl.hidden = !open
    if (open) {
      if (wardrobeOpen) setWardrobeOpen(false)
      if (lastSnap) selectedMapIndex = lastSnap.mapIndex
      lastModalKey = ''
      lastDetailKey = ''
      renderMapModal()
    }
  }

  function isMapModalOpen(): boolean {
    return mapModalOpen
  }

  function update(snap: CombatHudSnapshot, dt: number) {
    lastSnap = snap
    const step = Math.max(0, dt)
    if (snap.status !== endStatus) {
      endStatus = snap.status
      endWait = snap.status === 'fighting' ? 0 : VERDICT_SECONDS[snap.status]
    } else if (endWait > 0) {
      endWait = Math.max(0, endWait - step)
    }
    duel.update(snap, step)
    renderEndOverlay(snap)
    if (mapModalOpen) renderMapModal()
    if (wardrobeOpen) renderWardrobe()
  }

  return {
    update,
    setMapModalOpen,
    isMapModalOpen,
    setWardrobeOpen,
    isWardrobeOpen,
    /** True while the closing scene still plays; `skipEnding` goes straight to the result card. */
    isEnding: () => endWait > 0,
    skipEnding() {
      if (endWait <= 0 || endStatus === 'fighting' || VERDICT_SECONDS[endStatus] - endWait < SKIP_AFTER) return
      endWait = 1e-3
      duel.hush()
    },
    setScene: (scene: DuelScene) => duel.setScene(scene),
    lockAt: (at: THREE.Vector3, camera: THREE.Camera, visible: boolean) => duel.lockAt(at, camera, visible),
    setPointerLocked: (locked: boolean) => duel.setPointerLocked(locked),
    toast: (title: string, sub?: string, tone?: ToastTone, seconds?: number) => duel.toast(title, sub, tone, seconds),
    arrive: (overline: string, name: string, sub: string, seconds: number) => duel.arrive(overline, name, sub, seconds),
    verdict(tone: 'felled' | 'fallen', words: string) {
      if (endWait > 0) duel.verdict(tone, words)
    },
    dealt: (amount: number, strong: boolean) => duel.dealt(amount, strong),
    float: (at: THREE.Vector3, camera: THREE.Camera, words: string) => duel.float(at, camera, words),
    announceSkill: (name: string, color: number) => duel.announceSkill(name, color),
    struck: () => duel.struck(),
    tired: () => duel.tired(),
  }
}

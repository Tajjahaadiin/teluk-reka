import type * as THREE from 'three'
import { BOSS_ROSTER } from '../bosses.ts'
import { KING_NAMES } from '../kingSkills.ts'
import { WEAPONS, type BossState, type RelicId, type WeaponId } from '../types.ts'
import { ICONS, ITEM_ICONS, RELIC_ICONS, WEAPON_ICONS } from './icons.ts'

/** Seconds a broken stance lasts (`staggered` in the engine). */
const STAGGER_SECONDS = 2.6
/** Seconds without a hit after which the damage sum at the boss bar disappears. */
const SUM_SECONDS = 2.6

export interface DuelHudActions {
  onEquipWeapon(weapon: WeaponId): void
  onTriggerSpin(): void
  onHeal(): void
  onToggleLockOn(): void
  onToggleMute(): void
  onOpenMap(): void
}

/** What the duel looks like right now; decides which parts are on screen. */
export type DuelScene = 'arrival' | 'duel' | 'felled' | 'fallen'
export type ToastTone = 'gold' | 'plain' | 'blood'

export interface DuelView {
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
  status: 'fighting' | 'victory' | 'defeat'
  elapsedTime: number
  unlockedRelics?: readonly RelicId[]
  boss: BossState
  lockOn: boolean
  muted: boolean
  shielding?: boolean
  parryActive?: boolean
  /** The boss is open for a critical blow and within reach. */
  critical?: boolean
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

function clock(seconds: number): string {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = Math.floor(safe % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

/** Writes a text only when it changed. */
function text(element: HTMLElement) {
  let shown = element.textContent ?? ''
  return (next: string) => {
    if (next === shown) return
    shown = next
    element.textContent = next
  }
}

/** A bar that touches the page only when it moves; its pale part shows what was just lost. */
function gauge(root: HTMLElement, hold = 0.45, fall = 0.6) {
  const fill = root.querySelector('.fill') as HTMLElement
  const lag = root.querySelector('.lag') as HTMLElement | null
  let value = 1
  let trail = 1
  let wait = 0
  let drawnFill = ''
  let drawnLag = ''
  function draw() {
    const next = `scaleX(${value.toFixed(4)})`
    if (next !== drawnFill) fill.style.transform = drawnFill = next
    if (!lag) return
    const behind = `scaleX(${trail.toFixed(4)})`
    if (behind !== drawnLag) lag.style.transform = drawnLag = behind
  }
  return {
    set(next: number, dt: number) {
      if (next < value - 1e-4) wait = hold
      value = next
      if (next >= trail) trail = next
      else if (wait > 0) wait = Math.max(0, wait - dt)
      else trail = Math.max(next, trail - dt * fall)
      draw()
    },
    jump(next: number) {
      value = trail = next
      wait = 0
      draw()
    },
  }
}

/** Restarts a CSS animation. */
function replay(element: HTMLElement, name: string) {
  element.classList.remove(name)
  void element.offsetWidth
  element.classList.add(name)
}

/** Everything on screen while a duel runs. Menus and result cards live in `hud.ts`. */
export function createDuelHud(actions: DuelHudActions) {
  const root = document.createElement('div')
  root.className = 'duel-hud'
  root.dataset.scene = 'duel'

  const medals = BOSS_ROSTER.map(
    ({ relic }) =>
      `<span class="relic-medal" data-relic="${relic.id}" style="--relic-color:${css(relic.color)}" title="${relic.name}: ${relic.effect}">${RELIC_ICONS[relic.id]}</span>`,
  ).join('')
  const weaponKeys = (Object.keys(WEAPONS) as WeaponId[])
    .map(id => `<button type="button" data-weapon="${id}" title="${WEAPONS[id].name}">${WEAPONS[id].slot}</button>`)
    .join('')

  root.innerHTML = `
    <section class="vitals" aria-label="Status pemain">
      <span class="vitals-crest">${ITEM_ICONS.diver}</span>
      <div class="vitals-bars">
        <div class="gauge hp" id="gauge-hp" role="meter" aria-label="Darah" aria-valuemin="0"><span class="track"><i class="lag"></i><i class="fill"></i></span></div>
        <div class="gauge energy" id="gauge-energy" role="meter" aria-label="Energi blaster" aria-valuemin="0"><span class="track"><i class="fill"></i><i class="cells"></i></span></div>
        <div class="gauge stamina" id="gauge-stamina"><span class="track"><i class="fill"></i></span></div>
      </div>
    </section>

    <div class="duel-corner" aria-label="Waktu dan pintasan">
      <strong class="duel-clock" id="duel-clock">00:00</strong>
      <span class="duel-target" id="duel-target"></span>
      <div class="duel-links">
        <button type="button" id="link-map"><kbd>N</kbd>Peta</button>
        <button type="button" id="link-lock" aria-pressed="false"><kbd>T</kbd>Kunci</button>
        <button type="button" id="link-mute" aria-pressed="false"><kbd>M</kbd><span id="link-mute-text">Suara</span></button>
      </div>
    </div>

    <nav class="belt" aria-label="Senjata dan aksi">
      <button type="button" class="slot slot-skill" id="slot-skill" title="Putar 360°"><i class="slot-wait"></i>${ITEM_ICONS.spin}<kbd>V</kbd></button>
      <div class="slot slot-guard" id="slot-guard" title="Tahan untuk perisai, ketuk tepat waktu untuk parry">${ITEM_ICONS.guard}<kbd>${ICONS.mouseRight}</kbd></div>
      <button type="button" class="slot slot-weapon" id="slot-weapon" title="Ganti senjata"><span id="slot-weapon-icon"></span><kbd>${ICONS.mouseLeft}</kbd></button>
      <button type="button" class="slot slot-flask" id="slot-flask" title="Minum ramuan">${ITEM_ICONS.flask}<b id="flask-count">3</b><kbd>E</kbd></button>
      <div class="belt-weapons" role="group" aria-label="Pilih senjata">${weaponKeys}</div>
      <span class="belt-name" id="belt-name"></span>
    </nav>

    <div class="relic-count" id="relic-count">
      <button type="button" class="relic-count-btn" id="relic-toggle" aria-expanded="false" aria-controls="relic-popover"><i class="spark"></i><strong id="relic-number">0</strong><small>Relic</small></button>
      <div class="relic-popover" id="relic-popover" hidden><div class="relic-popover-head">Relic aktif</div><div class="relic-medals">${medals}</div></div>
    </div>

    <section class="foe" id="foe" aria-label="Status bos">
      <div class="foe-head"><strong class="foe-name" id="foe-name"></strong><span class="foe-state" id="foe-state"></span><b class="foe-sum" id="foe-sum"></b><span class="foe-skill" id="foe-skill" aria-live="polite"></span></div>
      <div class="foe-bar" id="foe-bar" role="meter" aria-label="Darah bos" aria-valuemin="0"><i class="lag"></i><i class="fill"></i><span class="foe-half"></span></div>
      <div class="foe-poise" id="foe-poise" aria-label="Keseimbangan bos"><i class="fill"></i></div>
    </section>

    <div class="lock" id="lock" hidden aria-hidden="true"><i></i></div>
    <div class="floats" id="floats" aria-hidden="true"></div>
    <div class="prompt" id="prompt" hidden></div>
    <div class="toast" id="toast" hidden aria-live="polite"><strong></strong><span></span></div>

    <div class="arrival" id="arrival" hidden><small></small><h2></h2><p></p></div>
    <div class="verdict" id="verdict" hidden aria-live="assertive"><h2></h2></div>
  `

  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector(`#${id}`) as T
  const vitals = root.querySelector('.vitals') as HTMLElement
  const hpEl = $('gauge-hp')
  const energyEl = $('gauge-energy')
  const staminaEl = $('gauge-stamina')
  const hp = gauge(hpEl)
  const energy = gauge(energyEl)
  const stamina = gauge(staminaEl)
  const skillSlot = $<HTMLButtonElement>('slot-skill')
  const skillWait = skillSlot.querySelector('.slot-wait') as HTMLElement
  const guardSlot = $('slot-guard')
  const weaponIcon = $('slot-weapon-icon')
  const flaskSlot = $<HTMLButtonElement>('slot-flask')
  const flaskFill = flaskSlot.querySelector('.flask-fill') as SVGElement
  const flaskCount = text($('flask-count'))
  const beltNameEl = $('belt-name')
  const beltName = text(beltNameEl)
  const weaponButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.belt-weapons button'))
  const foe = $('foe')
  const foeName = text($('foe-name'))
  const foeState = text($('foe-state'))
  const foeBarEl = $('foe-bar')
  const foeBar = gauge(foeBarEl, 0.55, 0.42)
  const foePoise = gauge($('foe-poise'))
  const foeSkill = $('foe-skill')
  const sumEl = $('foe-sum')
  const clockText = text($('duel-clock'))
  const targetText = text($('duel-target'))
  const lockLink = $('link-lock')
  const muteLink = $('link-mute')
  const muteText = text($('link-mute-text'))
  const lockEl = $('lock')
  const floats = $('floats')
  const promptEl = $('prompt')
  const toastEl = $('toast')
  const arrivalEl = $('arrival')
  const verdictEl = $('verdict')
  const relicBox = $('relic-count')
  const relicToggle = $<HTMLButtonElement>('relic-toggle')
  const relicPopover = $('relic-popover')
  const relicNumber = text($('relic-number'))
  const relicMedals = Array.from(root.querySelectorAll<HTMLElement>('.relic-medal'))

  let pointerLocked = false
  let weapon: WeaponId | null = null
  let maxHp = 0
  let maxStamina = 0
  let cells = 0
  let shownHp = -1
  let shownFoeHp = -1
  let shownWait = ''
  let shownFlask = -1
  let relicKey = ''
  let foeKey = ''
  let promptKey = ''
  let sum = 0
  let sumTime = 0
  let skillTime = 0
  let toastTime = 0
  let relicPinned = false

  // --- controls that can be clicked while the cursor is free --------------------

  $('link-map').addEventListener('click', () => actions.onOpenMap())
  lockLink.addEventListener('click', () => actions.onToggleLockOn())
  muteLink.addEventListener('click', () => actions.onToggleMute())
  skillSlot.addEventListener('click', () => actions.onTriggerSpin())
  flaskSlot.addEventListener('click', () => actions.onHeal())
  $('slot-weapon').addEventListener('click', () => {
    const order = Object.keys(WEAPONS) as WeaponId[]
    actions.onEquipWeapon(order[(order.indexOf(weapon ?? order[0]) + 1) % order.length])
  })
  for (const button of weaponButtons) {
    button.addEventListener('click', () => actions.onEquipWeapon(button.dataset.weapon as WeaponId))
  }

  function openRelics(open: boolean) {
    relicPopover.hidden = !open
    relicToggle.setAttribute('aria-expanded', String(open))
  }
  relicToggle.addEventListener('click', e => {
    e.stopPropagation()
    relicPinned = !relicPinned
    openRelics(relicPinned)
  })
  relicBox.addEventListener('mouseenter', () => {
    if (!pointerLocked) openRelics(true)
  })
  relicBox.addEventListener('mouseleave', () => {
    if (!relicPinned) openRelics(false)
  })
  document.addEventListener('click', e => {
    if (!relicPinned || relicBox.contains(e.target as Node)) return
    relicPinned = false
    openRelics(false)
  })

  // --- messages ------------------------------------------------------------------

  function setPrompt(key: string, html: string) {
    if (key === promptKey) return
    promptKey = key
    promptEl.hidden = key === ''
    if (key === '') return
    promptEl.innerHTML = html
    promptEl.dataset.kind = key
  }

  /** A short line near the top of the picture. */
  function toast(title: string, sub = '', tone: ToastTone = 'gold', seconds = 1.7) {
    const [head, tail] = toastEl.children as unknown as [HTMLElement, HTMLElement]
    head.textContent = title
    tail.textContent = sub
    toastEl.dataset.tone = tone
    toastEl.hidden = false
    replay(toastEl, 'show')
    toastTime = seconds
  }

  /** Name of the boss while it is being introduced. */
  function arrive(overline: string, name: string, sub: string, seconds: number) {
    const [small, big, line] = arrivalEl.children as unknown as [HTMLElement, HTMLElement, HTMLElement]
    small.textContent = overline
    big.textContent = name
    line.textContent = sub
    arrivalEl.style.setProperty('--time', `${seconds}s`)
    arrivalEl.hidden = false
    replay(arrivalEl, 'show')
  }

  /** The words that end a duel, across the whole picture. */
  function verdict(tone: 'felled' | 'fallen', words: string) {
    const head = verdictEl.firstElementChild as HTMLElement
    head.textContent = words
    head.dataset.text = words
    verdictEl.dataset.tone = tone
    verdictEl.hidden = false
    replay(verdictEl, 'show')
  }

  function hush() {
    verdictEl.hidden = true
  }

  function setScene(scene: DuelScene) {
    if (root.dataset.scene === scene) return
    root.dataset.scene = scene
    if (scene !== 'arrival') arrivalEl.hidden = true
    if (scene === 'duel' || scene === 'arrival') {
      verdictEl.hidden = true
      sumTime = sum = 0
      sumEl.classList.remove('show')
    }
  }

  /** Name of the attack the boss is known for, above its bar. */
  function announceSkill(name: string, color: number) {
    if (skillTime <= 0 || foeSkill.textContent !== name) {
      foeSkill.textContent = name
      foeSkill.style.setProperty('--accent', css(color))
      replay(foeSkill, 'show')
    }
    skillTime = 1.6
  }

  /** Damage adds up beside the boss's bar as long as the blows keep coming. */
  function dealt(amount: number, strong: boolean) {
    sum += Math.max(1, Math.round(amount))
    sumTime = SUM_SECONDS
    sumEl.textContent = String(sum)
    sumEl.classList.toggle('strong', strong)
    replay(sumEl, 'show')
  }

  /** A small note in the world, such as a deflected shot. */
  function float(at: THREE.Vector3, camera: THREE.Camera, words: string) {
    const spot = at.clone().project(camera)
    if (spot.z > 1 || Math.abs(spot.x) > 1.05 || Math.abs(spot.y) > 1.05) return
    const note = document.createElement('span')
    note.textContent = words
    note.style.left = `${((spot.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 24).toFixed(1)}px`
    note.style.top = `${((0.5 - spot.y * 0.5) * window.innerHeight).toFixed(1)}px`
    note.addEventListener('animationend', () => note.remove(), { once: true })
    floats.appendChild(note)
    if (floats.childElementCount > 8) floats.firstElementChild?.remove()
  }

  // --- every frame ----------------------------------------------------------------

  function updateFoe(boss: BossState, dt: number) {
    const { config } = boss
    const { risen } = boss
    const key = `${config.mapIndex}${risen ? '+' : ''}`
    const ratio = boss.maxHp > 0 ? clamp01(boss.hp / boss.maxHp) : 0
    if (key !== foeKey) {
      foeKey = key
      foeName(risen ? config.secondLife!.name : config.name)
      foeBar.jump(ratio)
      foeBarEl.setAttribute('aria-valuemax', String(boss.maxHp))
      sum = sumTime = 0
      sumEl.classList.remove('show')
    }
    foeBar.set(ratio, dt)
    const left = Math.ceil(Math.max(0, boss.hp))
    if (left !== shownFoeHp) {
      shownFoeHp = left
      foeBarEl.setAttribute('aria-valuenow', String(left))
    }

    const broken = boss.state === 'staggered'
    const poise = boss.maxStagger > 0 ? clamp01(boss.stagger / boss.maxStagger) : 0
    foePoise.set(broken ? clamp01(boss.stateTimer / STAGGER_SECONDS) : poise, dt)
    foe.classList.toggle('broken', broken)
    foe.classList.toggle('raging', boss.phase === 2)
    foe.classList.toggle('risen', risen)
    foe.classList.toggle('warded', Boolean(boss.rangedShield))
    foeState(broken ? 'Goyah' : boss.rangedShield ? 'Perisai adaptif, serang dari dekat' : boss.stance ? 'Menunggu pukulanmu' : risen ? 'Kehidupan kedua' : boss.phase === 2 ? 'Fase II' : '')

    const known = boss.attackKind === config.uniqueSkill.id ? config.uniqueSkill.name : config.mind === 'king' ? KING_NAMES[boss.attackKind] : undefined
    if (boss.state === 'telegraph' && known) {
      announceSkill(known, config.uniqueSkill.color)
    } else if (skillTime > 0) {
      skillTime -= dt
      if (skillTime <= 0) foeSkill.classList.remove('show')
    }
    if (sumTime > 0) {
      sumTime -= dt
      if (sumTime <= 0) {
        sum = 0
        sumEl.classList.remove('show')
      }
    }
  }

  function update(view: DuelView, dt: number) {
    if (view.maxHp !== maxHp) {
      maxHp = view.maxHp
      // Like the great souls games: more life is a longer bar, not a fuller one.
      hpEl.style.setProperty('--size', String(maxHp))
      hpEl.setAttribute('aria-valuemax', String(maxHp))
    }
    if (view.maxStamina !== maxStamina) {
      maxStamina = view.maxStamina
      staminaEl.style.setProperty('--size', String(maxStamina))
    }
    const hpRatio = view.maxHp > 0 ? clamp01(view.hp / view.maxHp) : 0
    hp.set(hpRatio, dt)
    const hpNow = Math.ceil(Math.max(0, view.hp))
    if (hpNow !== shownHp) {
      shownHp = hpNow
      hpEl.setAttribute('aria-valuenow', String(hpNow))
    }
    vitals.classList.toggle('low', view.hp > 0 && hpRatio <= 0.28)
    stamina.set(view.maxStamina > 0 ? clamp01(view.stamina / view.maxStamina) : 0, dt)

    const most = Math.max(1, Math.floor(view.maxBlasterAmmo ?? 6))
    const ammo = Math.max(0, Math.min(most, view.blasterAmmo ?? most))
    if (most !== cells) {
      cells = most
      energyEl.style.setProperty('--cells', String(most))
      energyEl.setAttribute('aria-valuemax', String(most))
    }
    energy.set(ammo / most, dt)
    energyEl.classList.toggle('empty', ammo < 1)

    if (view.equippedWeapon !== weapon) {
      weapon = view.equippedWeapon
      weaponIcon.innerHTML = WEAPON_ICONS[weapon]
      replay(weaponIcon, 'show')
      beltName(WEAPONS[weapon].name)
      replay(beltNameEl, 'show')
      for (const button of weaponButtons) button.classList.toggle('active', button.dataset.weapon === weapon)
    }

    const wait = clamp01(view.spinCooldown / Math.max(0.01, view.spinMaxCooldown))
    const nextWait = wait > 0.01 ? `${Math.round(wait * 100) * 3.6}deg` : ''
    if (nextWait !== shownWait) {
      if (nextWait === '') replay(skillSlot, 'ready')
      shownWait = nextWait
      skillWait.style.setProperty('--angle', nextWait || '0deg')
      skillSlot.classList.toggle('waiting', nextWait !== '')
    }
    guardSlot.classList.toggle('held', Boolean(view.shielding) && !view.parryActive)
    guardSlot.classList.toggle('parry', Boolean(view.parryActive))

    if (view.potions !== shownFlask) {
      shownFlask = view.potions
      flaskCount(String(view.potions))
      flaskFill.style.transform = `translateY(${((1 - clamp01(view.potions / Math.max(1, view.maxPotions))) * 27).toFixed(1)}px)`
      flaskSlot.classList.toggle('empty', view.potions <= 0)
    }

    clockText(clock(view.elapsedTime))
    targetText(`Peringkat S di bawah ${clock(view.boss.config.targetTime)}`)
    lockLink.classList.toggle('active', view.lockOn)
    lockLink.setAttribute('aria-pressed', String(view.lockOn))
    muteLink.setAttribute('aria-pressed', String(view.muted))
    muteText(view.muted ? 'Bisu' : 'Suara')

    const relics = view.unlockedRelics ?? []
    const nextRelics = relics.join(',')
    if (nextRelics !== relicKey || relicMedals.length === 0) {
      relicKey = nextRelics
      relicNumber(String(relics.length))
      for (const medal of relicMedals) medal.classList.toggle('active', relics.includes(medal.dataset.relic as RelicId))
    }

    updateFoe(view.boss, dt)

    const fighting = view.status === 'fighting' && root.dataset.scene === 'duel'
    if (fighting && view.critical) setPrompt('critical', '<kbd>F</kbd> Serangan kritis')
    else if (fighting && !pointerLocked && view.elapsedTime < 7) {
      setPrompt('cursor', `<kbd>${ICONS.mouseLeft}</kbd> Klik arena untuk memutar kamera dengan tetikus`)
    } else setPrompt('', '')
    lockEl.classList.toggle('critical', Boolean(view.critical))

    if (toastTime > 0) {
      toastTime -= dt
      if (toastTime <= 0) toastEl.hidden = true
    }
  }

  /** Puts the lock-on light on the boss. */
  function lockAt(at: THREE.Vector3, camera: THREE.Camera, visible: boolean) {
    const spot = visible ? at.clone().project(camera) : null
    if (!spot || spot.z > 1) {
      lockEl.hidden = true
      return
    }
    lockEl.hidden = false
    const x = (spot.x * 0.5 + 0.5) * window.innerWidth
    const y = (0.5 - spot.y * 0.5) * window.innerHeight
    lockEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
  }

  return {
    root,
    update,
    lockAt,
    toast,
    arrive,
    verdict,
    hush,
    setScene,
    dealt,
    float,
    announceSkill,
    /** The hero was hit: the bars jolt. */
    struck: () => replay(vitals, 'struck'),
    /** Not enough stamina for what was asked. */
    tired: () => replay(staminaEl, 'tired'),
    setPointerLocked(locked: boolean) {
      if (locked === pointerLocked) return
      pointerLocked = locked
      root.classList.toggle('locked', locked)
      if (locked) {
        relicPinned = false
        openRelics(false)
      }
    },
  }
}

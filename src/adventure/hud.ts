import { Vector3, type PerspectiveCamera } from 'three'
import './hud.css'

/** Structural copy of the campaign contract so the HUD stays decoupled from simulation. */
type CampaignState = {
  stage: number
  title: string
  objective: string
  target: readonly [number, number]
  prompt: string
  message: string
  hp: number
  tool: string
  cooldown: number
  scan: number
  danger: 'safe' | 'warning' | 'wave' | 'open'
  phase: number
  finished: boolean
  distance: number
  rescues: number
}

type JournalKind = 'stage' | 'note' | 'speech' | 'rescue'
type JournalEntry = { kind: JournalKind; label: string; text: string }

const SVG_NS = 'http://www.w3.org/2000/svg'
const MAP_MIN = -32
const MAP_MAX = 32

const DANGER_COPY: Record<CampaignState['danger'], { title: string; detail: string }> = {
  safe: { title: '', detail: '' },
  warning: { title: 'Peringatan sapuan', detail: 'Cari posisi aman atau siap menangkis' },
  wave: { title: 'Sapuan!', detail: 'Menghindar — atau tangkis dengan pulsa' },
  open: { title: 'Kesempatan!', detail: 'Bidik lalu tembak pengunci' },
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function svg(tag: string, className?: string): SVGElement {
  const node = document.createElementNS(SVG_NS, tag)
  if (className) node.setAttribute('class', className)
  return node
}

function setText(node: HTMLElement, value: string): void {
  if (node.textContent !== value) node.textContent = value
}

function setHidden(node: HTMLElement, hidden: boolean): void {
  if (node.hidden !== hidden) node.hidden = hidden
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function renderPrompt(node: HTMLElement, prompt: string): void {
  node.replaceChildren()
  if (!prompt) return
  for (const part of prompt.split(/(\[[^\]]+\])/)) {
    if (!part) continue
    if (part.startsWith('[') && part.endsWith(']')) {
      node.append(make('kbd', 'adv-kbd', part.slice(1, -1)))
    } else {
      node.append(document.createTextNode(part))
    }
  }
}

/**
 * Compact nautical HUD for the adventure campaign. Builds its own DOM inside the
 * document (appended to `.adventure` when present) and projects a contextual
 * hologram over the active target. Purely presentational; no game input is blocked.
 */
export function createHud() {
  document.querySelectorAll('.adv-hud').forEach(node => node.remove())

  const root = make('div', 'adv-hud')
  root.setAttribute('aria-label', 'HUD petualangan Teluk Reka')

  // ── Sector / objective ────────────────────────────────────────────────
  const sector = make('section', 'adv-sector adv-glass')
  const kicker = make('div', 'adv-kicker')
  const brand = make('span', 'adv-brand', 'Teluk Reka')
  const stageBadge = make('span', 'adv-stage', 'Tahap 01 / 12')
  kicker.append(brand, stageBadge)
  const titleNode = make('strong', 'adv-title')
  const objectiveNode = make('p', 'adv-objective')
  sector.append(kicker, titleNode, objectiveNode)

  // ── Compass + distance + threat timing ────────────────────────────────
  const top = make('div', 'adv-top')
  const compass = make('div', 'adv-compass adv-glass')
  compass.setAttribute('role', 'img')
  const compassBar = make('div', 'adv-compass-bar')
  for (let i = 0; i <= 12; i++) {
    const tick = make('span', `adv-compass-tick${i % 3 === 0 ? ' is-major' : ''}`)
    tick.style.left = `${(i / 12) * 100}%`
    compassBar.append(tick)
  }
  const cardinals: { node: HTMLElement; bearing: number }[] = []
  for (const [label, bearing, main] of [
    ['U', 0, true],
    ['T', Math.PI / 2, false],
    ['S', Math.PI, true],
    ['B', -Math.PI / 2, false],
  ] as const) {
    const node = make('span', `adv-cardinal${main ? ' is-main' : ''}`, label)
    compassBar.append(node)
    cardinals.push({ node, bearing })
  }
  const compassTarget = make('span', 'adv-compass-target', '◈')
  compassBar.append(compassTarget)
  const distancePill = make('div', 'adv-distance')
  distancePill.append(make('span', 'adv-dist-icon', '◈'), make('strong', 'adv-dist-text', '0 m'))
  const distText = distancePill.querySelector('.adv-dist-text') as HTMLElement
  compass.append(compassBar, distancePill)

  const threat = make('div', 'adv-threat adv-glass')
  threat.hidden = true
  const threatHead = make('div', 'adv-threat-head')
  const threatTitle = make('strong', 'adv-threat-title')
  const threatDetail = make('span', 'adv-threat-detail')
  threatHead.append(threatTitle, threatDetail)
  const threatTrack = make('div', 'adv-threat-track')
  const threatFill = make('div', 'adv-threat-fill')
  threatTrack.append(threatFill)
  threat.append(threatHead, threatTrack)

  top.append(compass, threat)

  // ── Toggle buttons + side panels ──────────────────────────────────────
  const toggles = make('div', 'adv-toggles')
  const mapButton = make('button', 'adv-toggle')
  mapButton.type = 'button'
  mapButton.setAttribute('aria-pressed', 'false')
  mapButton.append(make('kbd', 'adv-kbd', 'M'), make('span', '', 'Peta'))
  const journalButton = make('button', 'adv-toggle')
  journalButton.type = 'button'
  journalButton.setAttribute('aria-pressed', 'false')
  journalButton.append(make('kbd', 'adv-kbd', 'J'), make('span', '', 'Jurnal'))
  toggles.append(mapButton, journalButton)

  const side = make('div', 'adv-side')

  const mapPanel = make('section', 'adv-panel adv-map adv-glass')
  mapPanel.hidden = true
  const mapHead = make('div', 'adv-panel-head')
  const mapTitle = make('span', 'adv-panel-title', 'Peta Kecil')
  const mapMeta = make('span', 'adv-panel-meta')
  mapMeta.append(make('span', 'adv-map-meta-icon', '◈'), make('span', '', '0 m'))
  const mapMetaText = mapMeta.lastElementChild as HTMLElement
  mapHead.append(mapTitle, mapMeta)
  const mapSvg = svg('svg', 'adv-map-svg') as SVGSVGElement
  mapSvg.setAttribute('viewBox', '0 0 100 100')
  mapSvg.setAttribute('role', 'img')
  mapSvg.setAttribute('aria-label', 'Peta kecil: posisi pemain dan tujuan')
  for (const at of [20, 40, 60, 80]) {
    const v = svg('line', 'adv-map-grid')
    v.setAttribute('x1', String(at)); v.setAttribute('x2', String(at))
    v.setAttribute('y1', '0'); v.setAttribute('y2', '100')
    mapSvg.append(v)
    const h = svg('line', 'adv-map-grid')
    h.setAttribute('x1', '0'); h.setAttribute('x2', '100')
    h.setAttribute('y1', String(at)); h.setAttribute('y2', String(at))
    mapSvg.append(h)
  }
  const mapNorth = svg('text', 'adv-map-north')
  mapNorth.setAttribute('x', '50'); mapNorth.setAttribute('y', '8')
  mapNorth.textContent = 'U'
  mapSvg.append(mapNorth)
  const mapLine = svg('line', 'adv-map-line')
  const mapGoalRing = svg('circle', 'adv-map-goal-ring')
  mapGoalRing.setAttribute('r', '7')
  const mapGoal = svg('polygon', 'adv-map-goal')
  const mapPlayerRing = svg('circle', 'adv-map-player-ring')
  mapPlayerRing.setAttribute('r', '4.6')
  const mapPlayer = svg('circle', 'adv-map-player')
  mapPlayer.setAttribute('r', '2.4')
  mapSvg.append(mapLine, mapGoalRing, mapGoal, mapPlayerRing, mapPlayer)
  mapPanel.append(mapHead, mapSvg)

  const journalPanel = make('section', 'adv-panel adv-journal adv-glass')
  journalPanel.hidden = true
  const journalHead = make('div', 'adv-panel-head')
  journalHead.append(make('span', 'adv-panel-title', 'Jurnal Perjalanan'))
  const journalList = make('ul', 'adv-journal-list')
  journalPanel.append(journalHead, journalList)

  side.append(mapPanel, journalPanel)

  // ── Status chips: integrity, tool/cooldown, scan, rescues ─────────────
  const status = make('div', 'adv-status')
  const integrity = make('div', 'adv-chip adv-integrity adv-glass')
  integrity.append(make('span', 'adv-chip-label', 'Integritas'))
  const pipsWrap = make('span', 'adv-pips')
  integrity.append(pipsWrap)
  let pips: HTMLElement[] = []

  const toolChip = make('div', 'adv-chip adv-tool adv-glass')
  const ring = make('span', 'adv-ring')
  ring.append(make('span', 'adv-ring-core', '◔'))
  const toolText = make('span', 'adv-tool-text')
  const toolName = make('span', 'adv-tool-name', 'Alat Arus')
  const toolState = make('span', 'adv-tool-state', 'Siap')
  toolText.append(toolName, toolState)
  toolChip.append(ring, toolText)

  const scanChip = make('div', 'adv-chip adv-scan adv-glass')
  scanChip.hidden = true
  scanChip.append(make('span', 'adv-scan-dot'), make('span', 'adv-scan-text', 'Pindai'))
  const scanText = scanChip.querySelector('.adv-scan-text') as HTMLElement

  const rescueChip = make('div', 'adv-chip adv-rescue adv-glass')
  rescueChip.append(make('span', 'adv-rescue-icon', '◈'), make('span', 'adv-rescue-text', 'Langkah 0 / 12'))
  const rescueText = rescueChip.querySelector('.adv-rescue-text') as HTMLElement

  status.append(integrity, toolChip, scanChip, rescueChip)

  // ── Subtitle speech ───────────────────────────────────────────────────
  const subtitle = make('div', 'adv-subtitle adv-glass')
  subtitle.hidden = true
  subtitle.setAttribute('role', 'status')
  subtitle.setAttribute('aria-live', 'polite')
  const subtitleText = make('span', 'adv-sub-text')
  subtitle.append(make('span', 'adv-sub-mark', '◈'), subtitleText)

  // ── Projected contextual hologram over active target ──────────────────
  const holo = make('div', 'adv-holo')
  holo.hidden = true
  const holoCard = make('div', 'adv-holo-card adv-glass')
  const holoHead = make('div', 'adv-holo-head')
  const holoDist = make('strong', 'adv-holo-dist', '0 m')
  holoHead.append(make('span', 'adv-holo-icon', '◈'), holoDist)
  const holoPrompt = make('div', 'adv-holo-prompt')
  holoCard.append(holoHead, holoPrompt)
  const holoStem = make('div', 'adv-holo-stem')
  holo.append(holoCard, holoStem)

  // ── Off-screen edge guidance ──────────────────────────────────────────
  const edge = make('div', 'adv-edge')
  edge.hidden = true
  const edgeArrow = make('span', 'adv-edge-arrow', '➤')
  const edgeCard = make('div', 'adv-edge-card adv-glass')
  const edgeHead = make('div', 'adv-edge-head')
  const edgeDist = make('strong', 'adv-edge-dist', '0 m')
  edgeHead.append(make('span', '', '◈'), edgeDist)
  const edgePrompt = make('div', 'adv-edge-prompt')
  edgeCard.append(edgeHead, edgePrompt)
  edge.append(edgeArrow, edgeCard)

  // ── Opening hint (a compact edge chip that fades once the player moves) ──
  const hint = make('section', 'adv-hint adv-glass')
  hint.hidden = true
  hint.setAttribute('role', 'note')
  hint.append(make('span', 'adv-hint-mark', '◈'))
  const hintText = make('p', 'adv-hint-text')
  hintText.append(
    make('span', 'adv-hint-lead', 'Jalan dengan '),
    make('kbd', 'adv-kbd', 'W'),
    make('kbd', 'adv-kbd', 'A'),
    make('kbd', 'adv-kbd', 'S'),
    make('kbd', 'adv-kbd', 'D'),
    make('span', 'adv-hint-lead', ', '),
    make('kbd', 'adv-kbd', 'E'),
    make('span', 'adv-hint-lead', ' aksi, '),
    make('kbd', 'adv-kbd', 'F'),
    make('span', 'adv-hint-lead', ' pindai, klik tembak.'),
  )
  hint.append(hintText)

  // ── Victory panel ─────────────────────────────────────────────────────
  const victory = make('div', 'adv-victory')
  victory.hidden = true
  const victoryCard = make('div', 'adv-victory-card adv-glass')
  const victoryMark = make('span', 'adv-victory-mark', '◈')
  const victoryTitle = make('h2', '', 'Teluk Reka Pulih')
  const victoryLead = make('p', '', 'Arus kembali tenang. Jalur pulang kapal riset sudah terbuka dan penghuni teluk kembali bekerja.')
  const victoryStats = make('div', 'adv-victory-stats')
  const statSteps = make('div', 'adv-stat')
  const statStepsValue = make('strong', '', '0')
  statSteps.append(statStepsValue, make('small', '', 'Langkah selesai'))
  const statStages = make('div', 'adv-stat')
  statStages.append(make('strong', '', '12'), make('small', '', 'Tahap selesai'))
  victoryStats.append(statSteps, statStages)
  const victoryClose = make('button', 'adv-victory-close', 'Lanjut menjelajah')
  victoryClose.type = 'button'
  const victoryEnter = make('div', 'adv-victory-enter')
  victoryEnter.append(victoryClose, make('span', '', 'atau tekan '), make('kbd', 'adv-kbd', 'Enter'), make('span', '', ' untuk ulangi'))
  victoryCard.append(victoryMark, victoryTitle, victoryLead, victoryStats, victoryEnter)
  victory.append(victoryCard)

  root.append(sector, top, toggles, side, status, subtitle, holo, edge, hint, victory)
  const host = document.querySelector('.adventure') ?? document.body
  host.append(root)

  // ── Interaction state ─────────────────────────────────────────────────
  let mapOpen = false
  let journalOpen = false
  let hintDismissed = false
  let victoryDismissed = false
  let journal: JournalEntry[] = []
  let journalDirty = true
  let maxCooldown = 0

  const renderJournal = () => {
    journalDirty = false
    journalList.replaceChildren()
    if (!journal.length) {
      journalList.append(make('li', 'adv-journal-empty', 'Belum ada catatan perjalanan.'))
      return
    }
    for (const entry of journal) {
      const item = make('li', `adv-journal-item is-${entry.kind}`)
      item.append(make('span', 'adv-journal-label', entry.label), make('span', 'adv-journal-text', entry.text))
      journalList.append(item)
    }
  }

  const pushJournal = (entry: JournalEntry) => {
    journal.unshift(entry)
    if (journal.length > 12) journal.length = 12
    journalDirty = true
    if (journalOpen) renderJournal()
  }

  const setMapOpen = (open: boolean) => {
    mapOpen = open
    mapPanel.hidden = !open
    mapButton.classList.toggle('is-on', open)
    mapButton.setAttribute('aria-pressed', String(open))
  }

  const setJournalOpen = (open: boolean) => {
    journalOpen = open
    journalPanel.hidden = !open
    journalButton.classList.toggle('is-on', open)
    journalButton.setAttribute('aria-pressed', String(open))
    if (open && journalDirty) renderJournal()
  }

  const dismissHint = () => {
    if (hintDismissed) return
    hintDismissed = true
    hint.hidden = true
  }

  const dismissVictory = () => {
    victoryDismissed = true
    victory.hidden = true
  }
  victoryCard.addEventListener('click', event => {
    const target = event.target as HTMLElement | null
    if (target && target.closest('button')) dismissVictory()
  })

  mapButton.addEventListener('click', () => setMapOpen(!mapOpen))
  journalButton.addEventListener('click', () => setJournalOpen(!journalOpen))
  victoryClose.addEventListener('click', dismissVictory)

  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
    if (event.code === 'KeyM') {
      setMapOpen(!mapOpen)
    } else if (event.code === 'KeyJ') {
      setJournalOpen(!journalOpen)
    } else if (!victory.hidden && event.code === 'Escape') {
      dismissVictory()
    } else if (!hint.hidden && (event.code === 'Enter' || event.code === 'Escape' || event.code === 'Space')) {
      dismissHint()
    }
  }, true)

  // ── Update loop ───────────────────────────────────────────────────────
  const worldPos = new Vector3()
  const camSpace = new Vector3()
  const projected = new Vector3()
  const camDir = new Vector3()

  let prevStage = -1
  let prevObjective = ''
  let prevMessage = ''
  let prevSteps = -1
  let prevDanger: CampaignState['danger'] | '' = ''
  let prevX: number | null = null
  let prevZ: number | null = null
  let lastPrompt = '\u0000'

  // Steps completed, not people saved: `rescues` counts finished campaign stages.
  const stepCount = (s: CampaignState, stage: number) =>
    clamp(Math.floor(s.finished || stage >= 12 ? 12 : s.rescues), 0, 12)

  const mapX = (wx: number) => clamp(((wx - MAP_MIN) / (MAP_MAX - MAP_MIN)) * 100, 3, 97)
  const mapY = (wz: number) => clamp(((wz - MAP_MIN) / (MAP_MAX - MAP_MIN)) * 100, 3, 97)

  function update(s: CampaignState, camera: PerspectiveCamera, x: number, z: number): void {
    const stage = Math.max(0, Math.floor(s.stage))
    const finished = s.finished || stage >= 12
    const steps = stepCount(s, stage)

    // Stage transitions + reset detection.
    if (stage !== prevStage) {
      const reset = stage === 0 && prevStage > 0
      if (reset) {
        journal = []
        maxCooldown = 0
        hintDismissed = false
        victoryDismissed = false
        prevMessage = ''
        prevObjective = ''
        prevSteps = 0
      }
      const label = stage >= 12 ? 'Selesai' : `Tahap ${String(stage + 1).padStart(2, '0')}`
      const text = s.title ? `${s.title}${s.objective ? ` — ${s.objective}` : ''}` : s.objective
      pushJournal({ kind: 'stage', label, text })
      prevStage = stage
    }

    if (s.objective && s.objective !== prevObjective) {
      if (prevObjective !== '') pushJournal({ kind: 'note', label: 'Tujuan', text: s.objective })
      prevObjective = s.objective
    } else if (!s.objective) {
      prevObjective = ''
    }

    if (s.message && s.message !== prevMessage) {
      const last = journal[0]
      if (!last || last.kind !== 'speech' || last.text !== s.message) {
        pushJournal({ kind: 'speech', label: 'Suara', text: s.message })
      }
    }
    prevMessage = s.message

    if (prevSteps === -1) prevSteps = steps
    else if (steps > prevSteps) {
      pushJournal({ kind: 'rescue', label: 'Langkah', text: `Langkah ${steps} dari 12 selesai` })
      prevSteps = steps
    } else if (steps < prevSteps) {
      prevSteps = steps
    }

    // Sector text.
    setText(stageBadge, finished ? 'Selesai' : `Tahap ${String(Math.min(stage + 1, 12)).padStart(2, '0')} / 12`)
    setText(titleNode, s.title || 'Teluk Reka')
    setText(objectiveNode, s.objective || '')

    // Opening hint: a compact edge chip that fades away once the player moves.
    if (!hintDismissed && (prevX !== null && prevZ !== null)) {
      if (Math.hypot(x - prevX, z - prevZ) > 0.05) dismissHint()
    }
    prevX = x
    prevZ = z
    setHidden(hint, hintDismissed || finished || stage !== 0)

    // Integrity pips.
    const hp = Math.max(0, s.hp)
    const pipCount = Math.max(3, Math.ceil(hp))
    if (pips.length !== pipCount) {
      pipsWrap.replaceChildren()
      pips = []
      for (let i = 0; i < pipCount; i++) {
        const pip = make('span', 'adv-pip', '◇')
        pipsWrap.append(pip)
        pips.push(pip)
      }
    }
    const filled = Math.min(pipCount, Math.ceil(hp))
    for (let i = 0; i < pips.length; i++) {
      const on = i < filled
      const pip = pips[i]
      if (pip.classList.contains('is-on') !== on) {
        pip.classList.toggle('is-on', on)
        pip.textContent = on ? '◆' : '◇'
      }
    }
    integrity.classList.toggle('is-low', hp <= 1)
    integrity.setAttribute('aria-label', `Integritas ${filled} dari ${pipCount}`)

    // Tool + cooldown gauge.
    setText(toolName, s.tool || 'Alat Arus')
    if (s.cooldown > maxCooldown) maxCooldown = s.cooldown
    const cooling = s.cooldown > 0.05
    const progress = maxCooldown > 0.05 ? (cooling ? 1 - s.cooldown / maxCooldown : 1) : 1
    ring.style.setProperty('--p', `${(clamp(progress, 0, 1) * 360).toFixed(0)}deg`)
    toolChip.classList.toggle('is-cooling', cooling)
    setText(toolState, cooling ? `${s.cooldown.toFixed(1)} dtk` : 'Siap')

    // Scan activity.
    const scanning = s.scan > 0.05
    setHidden(scanChip, !scanning)
    if (scanning) setText(scanText, `Pindai · ${s.scan.toFixed(1)} dtk`)

    setText(rescueText, `Langkah ${steps} / 12`)

    // Compass bearing + distance.
    const dx = s.target[0] - x
    const dz = s.target[1] - z
    const targetBearing = Math.atan2(dx, -dz)
    camera.getWorldDirection(camDir)
    const camBearing = Math.atan2(camDir.x, -camDir.z)
    const relTarget = wrapAngle(targetBearing - camBearing)
    const halfSpan = Math.PI / 2

    for (const cardinal of cardinals) {
      const rel = wrapAngle(cardinal.bearing - camBearing)
      if (Math.abs(rel) <= halfSpan) {
        cardinal.node.style.left = `${clamp(50 + (rel / halfSpan) * 50, 4, 96)}%`
        if (cardinal.node.style.display === 'none') cardinal.node.style.display = ''
      } else if (cardinal.node.style.display !== 'none') {
        cardinal.node.style.display = 'none'
      }
    }
    const clampedRel = clamp(relTarget, -halfSpan, halfSpan)
    compassTarget.style.left = `${clamp(50 + (clampedRel / halfSpan) * 50, 4, 96)}%`
    const dir = relTarget > halfSpan ? 'right' : relTarget < -halfSpan ? 'left' : 'center'
    if (compassTarget.dataset.dir !== dir) compassTarget.dataset.dir = dir

    const dist = Math.max(0, Number.isFinite(s.distance) ? s.distance : Math.hypot(dx, dz))
    const distLabel = `${Math.round(dist)} m`
    setText(distText, distLabel)
    setText(mapMetaText, distLabel)
    setText(holoDist, distLabel)
    setText(edgeDist, distLabel)

    // Threat timing meter.
    const danger = s.danger
    const showThreat = !finished && danger !== 'safe'
    setHidden(threat, !showThreat)
    if (showThreat) {
      if (prevDanger !== danger) {
        const copy = DANGER_COPY[danger]
        setText(threatTitle, copy.title)
        setText(threatDetail, copy.detail)
        threat.dataset.danger = danger
        threat.setAttribute('aria-label', `${copy.title}: ${copy.detail}`)
        prevDanger = danger
      }
      threatFill.style.width = `${(clamp(s.phase, 0, 1) * 100).toFixed(1)}%`
    } else if (prevDanger !== '') {
      prevDanger = ''
      threat.dataset.danger = ''
    }

    // Subtitle speech.
    const showSub = !finished && !!s.message
    setHidden(subtitle, !showSub)
    if (showSub) setText(subtitleText, s.message)

    // Prompt content (shared by hologram and edge marker).
    const prompt = finished ? '' : (s.prompt || '')
    if (prompt !== lastPrompt) {
      lastPrompt = prompt
      renderPrompt(holoPrompt, prompt)
      renderPrompt(edgePrompt, prompt)
      holoPrompt.hidden = !prompt
      edgePrompt.hidden = !prompt
    }

    // Victory panel: dismissible so the restored world stays playable.
    setHidden(victory, !finished || victoryDismissed)
    if (finished) setText(statStepsValue, String(steps))

    // World projection for hologram / edge guidance.
    if (finished) {
      setHidden(holo, true)
      setHidden(edge, true)
    } else {
      camera.updateMatrixWorld()
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
      worldPos.set(s.target[0], 1.45, s.target[1])
      camSpace.copy(worldPos).applyMatrix4(camera.matrixWorldInverse)
      const behind = camSpace.z > -0.05

      const w = window.innerWidth
      const h = window.innerHeight
      let px = 0
      let py = 0
      let onScreen = false
      if (!behind) {
        projected.copy(worldPos).project(camera)
        px = (projected.x * 0.5 + 0.5) * w
        py = (-projected.y * 0.5 + 0.5) * h
        onScreen = projected.x > -0.92 && projected.x < 0.92 && projected.y > -0.86 && projected.y < 0.9
      }

      if (onScreen) {
        setHidden(edge, true)
        setHidden(holo, false)
        holo.style.left = `${clamp(px, 90, Math.max(90, w - 90))}px`
        holo.style.top = `${clamp(py, 126, Math.max(126, h - 112))}px`
      } else {
        setHidden(holo, true)
        setHidden(edge, false)
        let dirX: number
        let dirY: number
        if (behind) {
          dirX = Math.sin(relTarget)
          dirY = -Math.cos(relTarget)
        } else {
          dirX = px - w / 2
          dirY = py - h / 2
        }
        const len = Math.hypot(dirX, dirY)
        if (len < 1e-4) {
          dirX = 0
          dirY = 1
        } else {
          dirX /= len
          dirY /= len
        }
        const cx = w / 2
        const cy = h / 2
        const xmin = Math.min(96, w / 2 - 10)
        const xmax = Math.max(w - 96, w / 2 + 10)
        const ymin = 112
        const ymax = Math.max(ymin + 1, h - 138)
        const tx = dirX > 0 ? (xmax - cx) / dirX : dirX < 0 ? (xmin - cx) / dirX : Infinity
        const ty = dirY > 0 ? (ymax - cy) / dirY : dirY < 0 ? (ymin - cy) / dirY : Infinity
        const t = Math.min(tx, ty)
        edge.style.left = `${cx + dirX * t}px`
        edge.style.top = `${cy + dirY * t}px`
        edgeArrow.style.transform = `rotate(${(Math.atan2(dirY, dirX) * 180) / Math.PI}deg)`
      }
    }

    // Mini-map (only redrawn while open).
    if (mapOpen) {
      const gx = mapX(s.target[0])
      const gy = mapY(s.target[1])
      const pxm = mapX(x)
      const pym = mapY(z)
      mapLine.setAttribute('x1', pxm.toFixed(1)); mapLine.setAttribute('y1', pym.toFixed(1))
      mapLine.setAttribute('x2', gx.toFixed(1)); mapLine.setAttribute('y2', gy.toFixed(1))
      mapGoalRing.setAttribute('cx', gx.toFixed(1)); mapGoalRing.setAttribute('cy', gy.toFixed(1))
      mapGoal.setAttribute('points', `${gx.toFixed(1)},${(gy - 4).toFixed(1)} ${(gx + 4).toFixed(1)},${gy.toFixed(1)} ${gx.toFixed(1)},${(gy + 4).toFixed(1)} ${(gx - 4).toFixed(1)},${gy.toFixed(1)}`)
      mapPlayer.setAttribute('cx', pxm.toFixed(1)); mapPlayer.setAttribute('cy', pym.toFixed(1))
      mapPlayerRing.setAttribute('cx', pxm.toFixed(1)); mapPlayerRing.setAttribute('cy', pym.toFixed(1))
    }
  }

  return { update }
}

export type CampaignDanger = 'safe' | 'warning' | 'wave' | 'open'

export type CampaignState = {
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
  danger: CampaignDanger
  phase: number
  finished: boolean
  distance: number
  rescues: number
}

export type CampaignAction = 'interact' | 'fire' | 'scan'

type StageDef = {
  title: string
  objective: string
  target: readonly [number, number]
  kind: 'talk' | 'wave' | 'prism' | 'anchor'
  npc?: string
  verb?: string
  hint: string
  done: string
}

/** Isolated adventure checkpoint key; never shares the Lab progress record. */
export const STORAGE_KEY = 'teluk-reka:adventure:v1'

const MAX_HP = 3
const REACH = 2.6
/** Radius of the sweep zone. Only players inside it are warned or hit. */
const HAZARD_RADIUS = 4.2
const WARNING = 1.4
const WAVE = 0.6
const OPEN = 3
/**
 * A dodge press stays active through the whole wave lifecycle
 * (warning + wave + open window), so a lenient press before the sweep always saves the player.
 */
const DODGE_GRACE = WARNING + WAVE + OPEN
/** Extra open time granted by countering at the wave peak. */
const COUNTER_BONUS = 1.6
/** The counter pulse travels to the wave front, so it reaches farther than a shot at the lock. */
const COUNTER_REACH = REACH + 12
/** Tolerance around the exact middle of the wave where a fire counts as a peak counter. */
const PEAK_WINDOW = 0.25
const SAFE_GAP = 1.4
const LOAD_GAP = 2.5
const RESPAWN_GAP = 2.5
const FIRE_COOLDOWN = 0.85
const SCAN_TIME = 3
const RECOVERY_TIME = 8
const MAX_SUBSTEP = 1 / 30
const MAX_FRAME = 2

const STAGES: readonly StageDef[] = [
  {
    title: 'Dermaga Reka',
    objective: 'Dekati Kapten di ujung dermaga dan bicara',
    target: [-2, 21],
    kind: 'talk',
    npc: 'Kapten',
    verb: 'Bicara Kapten',
    hint: 'Kapten menahan gulungan tali. Tekan E untuk bicara.',
    done: 'Kapten: Pegang alat Arus. Gelombang pertama akan menyapu dermaga!',
  },
  {
    title: 'Dermaga Reka',
    objective: 'Hindari sapuan, lalu tembak simpul tali saat pengunci terbuka',
    target: [2, 18],
    kind: 'wave',
    hint: 'Baca busa dan panah lantai. Menghindar saat sapuan, lalu tembak saat pengunci terbuka.',
    done: 'Simpul terlepas! Jalur jembatan barat terbuka.',
  },
  {
    title: 'Jembatan Barat',
    objective: 'Temui Ilmuwan di tepian laguna',
    target: [-23, -4],
    kind: 'talk',
    npc: 'Ilmuwan',
    verb: 'Bicara Ilmuwan',
    hint: 'Ilmuwan melambai dari tepian. Tekan E untuk bicara.',
    done: 'Ilmuwan: Lihat busa putih itu? Begitu melewati cincin, tembak!',
  },
  {
    title: 'Laguna Koral',
    objective: 'Stabilkan pelampung utara',
    target: [-26, -3],
    kind: 'wave',
    hint: 'Pelampung utara: tunggu peringatan reda, hindari sapuan, lalu tembak pengunci.',
    done: 'Pelampung utara stabil. Lampu hijau menyala dan ikan kembali.',
  },
  {
    title: 'Laguna Koral',
    objective: 'Stabilkan pelampung selatan',
    target: [-26, 5],
    kind: 'wave',
    hint: 'Pelampung selatan: pola gelombang berulang. Tangkis di puncak atau hindar lalu tembak.',
    done: 'Pelampung selatan stabil. Air laguna reda.',
  },
  {
    title: 'Bukit Suar',
    objective: 'Temui Droid di puncak bukit suar',
    target: [3, -15],
    kind: 'talk',
    npc: 'Droid',
    verb: 'Bicara Droid',
    hint: 'Droid menunggu di posisi pantul. Tekan E untuk bicara.',
    done: 'Droid: Modul prisma siap. Aku akan memproyeksikan arah pantul.',
  },
  {
    title: 'Bukit Suar',
    objective: 'Sejajarkan prisma lalu tembak berkas suar saat terbuka',
    target: [-4, -19.5],
    kind: 'prism',
    verb: 'Putar prisma',
    hint: 'Prisma punya tiga arah. Tekan E sampai berkas sejajar, lalu tembak saat pengunci terbuka.',
    done: 'Berkas suar sejajar! Jalur pandang ke galangan terbuka.',
  },
  {
    title: 'Galangan Timur',
    objective: 'Temui Teknisi di galangan',
    target: [25, 4],
    kind: 'talk',
    npc: 'Teknisi',
    verb: 'Bicara Teknisi',
    hint: 'Teknisi mengamankan area ayunan. Tekan E untuk bicara.',
    done: 'Teknisi: Area ayunan aman. Kaitkan kabel dan pindahkan beban!',
  },
  {
    title: 'Galangan Timur',
    objective: 'Kaitkan kabel, pindahkan beban, lalu tembak tambat saat terbuka',
    target: [21, 1],
    kind: 'anchor',
    verb: 'Kaitkan kabel',
    hint: 'Tekan E untuk mengaitkan kabel, lalu E lagi untuk memindahkan titik beban, lalu tembak.',
    done: 'Derek seimbang! Jalur pelayaran bebas dan kapal memasuki teluk.',
  },
  {
    title: 'Mata Arus',
    objective: 'Pecah ombak dengan Pulsa',
    target: [0, 21],
    kind: 'wave',
    hint: 'Finale: gunakan Pulsa. Hindari sapuan atau tangkis di puncak, lalu tembak saat terbuka.',
    done: 'Ombak pertama pecah. Jalur kapal mulai terlihat.',
  },
  {
    title: 'Mata Arus',
    objective: 'Sejajarkan Prisma dan tembak jalur kapal',
    target: [0, 21],
    kind: 'prism',
    verb: 'Putar prisma',
    hint: 'Finale: putar prisma dengan E sampai sejajar, lalu tembak saat pengunci terbuka.',
    done: 'Berkas prisma membuka jalur pandang kapal.',
  },
  {
    title: 'Mata Arus',
    objective: 'Tambatkan kapal dengan modul Tambat',
    target: [0, 21],
    kind: 'anchor',
    verb: 'Kaitkan kabel',
    hint: 'Finale: kaitkan kabel dengan E, pindahkan beban dengan E, lalu tembak saat terbuka.',
    done: 'Kapal merapat! Teluk Reka pulih.',
  },
  {
    title: 'Teluk Pulih',
    objective: 'Jelajahi teluk yang sudah pulih',
    target: [0, 21],
    kind: 'talk',
    hint: 'Teluk sudah pulih. Semua penghuni kembali bekerja.',
    done: '',
  },
]

const HAZARD_STAGES = new Set([1, 3, 4, 6, 8, 9, 10, 11])

const toolFor = (stage: number): string => {
  if (stage >= 8) return 'Arus + Prisma + Tambat'
  if (stage >= 5) return 'Arus + Prisma'
  return 'Arus'
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const finite = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

function getStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function createCampaign() {
  const state: CampaignState = {
    stage: 0,
    title: STAGES[0].title,
    objective: STAGES[0].objective,
    target: STAGES[0].target,
    prompt: '',
    message: '',
    hp: MAX_HP,
    tool: toolFor(0),
    cooldown: 0,
    scan: 0,
    danger: 'safe',
    phase: 0,
    finished: false,
    distance: 0,
    rescues: 0,
  }

  let x = 0
  let z = 0
  let dodging = false
  let dodgingUntil = 0
  let hazardTimer = SAFE_GAP
  let hitThisWave = false
  let safeTime = 0
  let prism = 0
  let anchor = 0
  let persisted = false

  const storage = getStorage()

  function writeCheckpoint() {
    if (!storage) return
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ stage: state.stage, rescues: state.rescues }))
    } catch {
      /* Storage unavailable or full; campaign keeps running in memory. */
    }
  }

  function clearCheckpoint() {
    if (!storage) return
    try {
      storage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }

  function loadCheckpoint() {
    if (!storage) return
    let raw: string | null = null
    try {
      raw = storage.getItem(STORAGE_KEY)
    } catch {
      return
    }
    if (raw === null) return
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed)) return
      const stage = parsed.stage
      if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 0 || stage > 12) return
      const rescues = parsed.rescues
      if (rescues !== undefined && (typeof rescues !== 'number' || !Number.isInteger(rescues) || rescues < 0)) return
      state.stage = stage
      state.rescues = rescues === undefined ? stage : Math.min(rescues, 12)
      state.finished = stage === 12
      persisted = true
    } catch {
      /* Damaged record: start fresh. */
    }
  }

  /** Distance from the player to the hazard zone centre (the stage target). */
  function distanceToTarget(): number {
    return Math.hypot(x - state.target[0], z - state.target[1])
  }

  /** Whether the player is close enough to the sweep zone to be warned or hit. */
  function inHazardZone(): boolean {
    return state.distance <= HAZARD_RADIUS
  }

  function canCounter(): boolean {
    return state.distance <= COUNTER_REACH
  }

  function refreshPrompt() {
    const def = STAGES[state.stage]
    if (state.finished || state.danger === 'warning' || state.danger === 'wave') {
      state.prompt = ''
      return
    }
    const near = state.distance <= REACH
    if (!near) {
      state.prompt = ''
      return
    }
    if (def.kind === 'talk') {
      state.prompt = def.npc ? `[E] ${def.verb}` : ''
    } else if (def.kind === 'prism') {
      state.prompt = prism >= 2 ? '[Klik] Tembak' : `[E] ${def.verb}`
    } else if (def.kind === 'anchor') {
      state.prompt = anchor >= 2 ? '[Klik] Tembak' : anchor === 0 ? '[E] Kaitkan kabel' : '[E] Pindahkan beban'
    } else {
      state.prompt = state.danger === 'open' ? '[Klik] Tembak' : ''
    }
  }

  function updatePhase() {
    if (state.finished || !HAZARD_STAGES.has(state.stage)) {
      state.phase = state.danger === 'open' ? 1 : 0
      return
    }
    if (state.danger === 'safe' || !inHazardZone()) state.phase = 0
    else if (state.danger === 'warning') state.phase = clamp((1 - hazardTimer / WARNING) * 0.7, 0, 0.7)
    else if (state.danger === 'wave') state.phase = clamp(0.7 + (1 - hazardTimer / WAVE) * 0.3, 0.7, 1)
    else state.phase = 1
  }

  function enterStage(gap: number) {
    const def = STAGES[state.stage]
    state.title = def.title
    state.objective = def.objective
    state.target = def.target
    state.tool = toolFor(state.stage)
    state.finished = state.stage === 12
    state.cooldown = 0
    state.danger = 'safe'
    state.phase = 0
    state.prompt = ''
    hazardTimer = gap
    hitThisWave = false
    safeTime = 0
    prism = 0
    anchor = 0
    dodgingUntil = 0
  }

  function completeStage() {
    const def = STAGES[state.stage]
    state.rescues = Math.min(12, state.rescues + 1)
    state.stage = Math.min(12, state.stage + 1)
    state.message = def.done
    enterStage(SAFE_GAP)
    writeCheckpoint()
  }

  function respawn() {
    state.hp = MAX_HP
    state.cooldown = 0
    state.danger = 'safe'
    state.phase = 0
    hazardTimer = RESPAWN_GAP
    hitThisWave = false
    safeTime = 0
    dodgingUntil = 0
    state.message = 'Kostum rusak! Kembali ke pos aman terakhir; alat dan target tetap tersimpan.'
  }

  function readyForFire(): boolean {
    const def = STAGES[state.stage]
    if (def.kind === 'prism') return prism >= 2
    if (def.kind === 'anchor') return anchor >= 2
    return true
  }

  function fire() {
    if (state.finished) return
    if (state.cooldown > 0) return
    state.cooldown = FIRE_COOLDOWN
    const def = STAGES[state.stage]
    if (!HAZARD_STAGES.has(state.stage)) {
      state.message = 'Belum ada target untuk ditembak. Cari orang yang perlu diajak bicara.'
      return
    }
    if (state.danger === 'safe') {
      state.message = 'Belum ada celah. Tunggu air tertarik dan perhatikan busa.'
      return
    }
    if (state.danger === 'warning') {
      state.message = 'Pelindung menahan pulsa. Tunggu puncak sapuan!'
      return
    }
    if (state.danger === 'wave') {
      if (!canCounter()) {
        state.message = 'Terlalu jauh dari gelombang untuk menangkis. Dekati pengunci.'
        return
      }
      // Peak of the sweep is the middle of the wave; the window is symmetric around it.
      const peak = Math.abs(hazardTimer - WAVE / 2) <= PEAK_WINDOW
      if (peak) {
        state.danger = 'open'
        hazardTimer = OPEN + COUNTER_BONUS
        hitThisWave = true
        state.message = 'Tangkisan! Gelombang pecah dan pengunci terbuka lebih lama.'
        updatePhase()
        refreshPrompt()
      } else {
        state.message = 'Pulsa memantul di luar puncak gelombang.'
      }
      return
    }
    // Open chance.
    if (state.distance > REACH) {
      state.message = 'Terlalu jauh dari target. Dekati pengunci.'
      return
    }
    if (!readyForFire()) {
      state.message = def.kind === 'prism'
        ? 'Berkas prisma belum sejajar. Putar dengan E.'
        : 'Kabel belum terkait atau beban belum seimbang. Gunakan E.'
      return
    }
    completeStage()
  }

  function interact() {
    if (state.finished) return
    const def = STAGES[state.stage]
    // The wave interrupt: do not let E complete work while the threat owns the alert.
    if (state.danger === 'warning' || state.danger === 'wave') {
      state.message = 'Air tertarik! Hindari sapuan atau tangkis di puncaknya dulu.'
      return
    }
    if (state.distance > REACH) {
      state.message = 'Tidak ada yang bisa diakses dari sini. Dekati target.'
      return
    }
    if (def.kind === 'talk') {
      completeStage()
      return
    }
    if (def.kind === 'prism') {
      prism = (prism + 1) % 3
      state.message = prism >= 2
        ? 'Berkas prisma sejajar! Tembak saat pengunci terbuka.'
        : `Prisma diputar (${prism + 1}/3). Cari arah pantul yang sejajar.`
      refreshPrompt()
      return
    }
    if (def.kind === 'anchor') {
      if (anchor === 0) {
        anchor = 1
        state.message = 'Kabel terkait. Tekan E lagi untuk memindahkan titik beban.'
      } else if (anchor === 1) {
        anchor = 2
        state.message = 'Beban seimbang! Tembak tambat saat pengunci terbuka.'
      } else {
        state.message = 'Kabel sudah terkait dan beban seimbang. Tembak saat terbuka.'
      }
      refreshPrompt()
      return
    }
    state.message = 'Tidak ada yang bisa diakses di sini. Tunggu pengunci terbuka lalu tembak.'
  }

  function scan() {
    if (state.finished) return
    state.scan = SCAN_TIME
    state.message = STAGES[state.stage].hint
  }

  function act(action: CampaignAction) {
    if (action === 'interact') interact()
    else if (action === 'fire') fire()
    else if (action === 'scan') scan()
    refreshPrompt()
  }

  function substep(dt: number) {
    if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt)
    if (state.scan > 0) state.scan = Math.max(0, state.scan - dt)
    state.distance = distanceToTarget()
    if (dodging && state.danger !== 'wave') dodging = false

    if (state.finished) {
      state.danger = 'safe'
      state.phase = 0
      refreshPrompt()
      return
    }

    // Recovery while safe.
    if (state.hp < MAX_HP) {
      safeTime += dt
      if (safeTime >= RECOVERY_TIME) {
        safeTime = 0
        state.hp += 1
        state.message = 'Kostum pulih satu segmen.'
      }
    } else {
      safeTime = 0
    }

    if (!HAZARD_STAGES.has(state.stage)) {
      state.danger = 'safe'
      state.phase = 0
      refreshPrompt()
      return
    }

    if (state.danger === 'safe') {
      hazardTimer -= dt
      if (hazardTimer <= 0) {
        if (inHazardZone()) {
          state.danger = 'warning'
          hazardTimer = WARNING
          hitThisWave = false
          state.message = 'Air tertarik! Hindari sapuan atau tangkis di puncaknya.'
        } else {
          hazardTimer = 0
        }
      }
    } else if (state.danger === 'warning') {
      hazardTimer -= dt
      if (hazardTimer <= 0) {
        if (inHazardZone()) {
          state.danger = 'wave'
          hazardTimer = WAVE
          hitThisWave = false
        } else {
          // Left the zone while warned: withdraw quietly and wait again.
          state.danger = 'safe'
          hazardTimer = SAFE_GAP
          state.phase = 0
          refreshPrompt()
          return
        }
      }
    } else if (state.danger === 'wave') {
      hazardTimer -= dt
      if (!hitThisWave && inHazardZone() && !dodging) {
        hitThisWave = true
        state.hp -= 1
        state.message = 'Tersapu! Kostum -1 segmen.'
        if (state.hp <= 0) {
          respawn()
          updatePhase()
          refreshPrompt()
          return
        }
      }
      if (hazardTimer <= 0) {
        state.danger = 'open'
        hazardTimer = OPEN
        state.message = 'Pengunci terbuka! Tembak sekarang.'
      }
    } else {
      hazardTimer -= dt
      if (hazardTimer <= 0) {
        state.danger = 'safe'
        hazardTimer = SAFE_GAP
        state.message = 'Celah menutup. Pola berulang; perhatikan busa dan panah lantai.'
      }
    }
    updatePhase()
    refreshPrompt()
  }

  function step(dt: number, px: number, pz: number, isDodging: boolean) {
    x = finite(px, x)
    z = finite(pz, z)
    // A dodge stays active through the whole wave, so one press near the start is enough.
    if (isDodging) dodgingUntil = DODGE_GRACE
    const total = clamp(finite(dt, 0), 0, MAX_FRAME)
    if (total <= 0) {
      state.distance = distanceToTarget()
      refreshPrompt()
      return
    }
    let remaining = total
    while (remaining > 1e-9) {
      const slice = Math.min(MAX_SUBSTEP, remaining)
      dodging = dodgingUntil > 0
      substep(slice)
      if (dodgingUntil > 0) dodgingUntil = Math.max(0, dodgingUntil - slice)
      remaining -= slice
    }
  }

  function reset() {
    clearCheckpoint()
    state.stage = 0
    state.hp = MAX_HP
    state.tool = toolFor(0)
    state.cooldown = 0
    state.scan = 0
    state.finished = false
    state.rescues = 0
    state.distance = distanceToTarget()
    state.message = 'Kapten menahan gulungan di ujung dermaga. Dekati dan tekan E.'
    enterStage(SAFE_GAP)
    state.message = 'Kapten menahan gulungan di ujung dermaga. Dekati dan tekan E.'
    refreshPrompt()
  }

  // Initialize from checkpoint if present.
  loadCheckpoint()
  enterStage(persisted ? LOAD_GAP : SAFE_GAP)
  if (persisted) {
    state.message = state.finished
      ? 'Teluk sudah pulih. Lanjutkan menjelajah.'
      : 'Melanjutkan dari pos aman terakhir. Arus menunggu sejenak.'
  } else {
    state.message = 'Kapten menahan gulungan di ujung dermaga. Dekati dan tekan E.'
  }
  refreshPrompt()

  return {
    state,
    step,
    act,
    reset,
  }
}

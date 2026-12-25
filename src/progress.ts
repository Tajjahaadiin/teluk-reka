import type { CraneValue, ProgressState, StationId, StationState } from './stations'

export const STORAGE_KEY = 'teluk-reka:progress:v1'
export const LEGACY_TIDE_KEY = 'teluk-reka:tide:v1'

export const PHASE_MIN = 0
export const PHASE_MAX = 360
export const MIRROR_MIN = 0
export const MIRROR_MAX = 165
export const MIRROR_STEP = 15
export const CRANE_MIN = 1
export const CRANE_MAX = 5

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPhase = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= PHASE_MIN && value <= PHASE_MAX

const isMirror = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= MIRROR_MIN &&
  value <= MIRROR_MAX &&
  value % MIRROR_STEP === 0

const isUnit = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= CRANE_MIN && value <= CRANE_MAX

const isCraneValue = (value: unknown): value is CraneValue =>
  isRecord(value) && isUnit(value.mass) && isUnit(value.distance)

const emptyState = (): ProgressState => ({
  A: { value: 0, completed: false, hasResult: false },
  B: { value: 0, completed: false, hasResult: false },
  C: { value: { mass: 1, distance: 1 }, completed: false, hasResult: false },
})

const cloneState = (state: ProgressState): ProgressState => ({
  A: { ...state.A },
  B: { ...state.B },
  C: { ...state.C, value: { ...state.C.value } },
})

function parseStation<T>(
  raw: unknown,
  valid: (value: unknown) => value is T,
  fallback: T,
  clone: (value: T) => T = (value) => value,
): StationState<T> {
  if (!isRecord(raw) || typeof raw.hasResult !== 'boolean' || typeof raw.completed !== 'boolean') {
    return { value: fallback, completed: false, hasResult: false }
  }
  if (!raw.hasResult) {
    return { value: fallback, completed: false, hasResult: false }
  }
  if (!valid(raw.value)) {
    return { value: fallback, completed: false, hasResult: false }
  }
  return { value: clone(raw.value), completed: raw.completed, hasResult: true }
}

function parseState(raw: Record<string, unknown>): ProgressState {
  return {
    A: parseStation(raw.A, isPhase, 0),
    B: parseStation(raw.B, isMirror, 0),
    C: parseStation(raw.C, isCraneValue, { mass: 1, distance: 1 }, (value) => ({
      mass: value.mass,
      distance: value.distance,
    })),
  }
}

function parseLegacyTide(raw: unknown): ProgressState | null {
  if (!isRecord(raw)) return null
  if (!isPhase(raw.phase) || typeof raw.completed !== 'boolean') return null
  const state = emptyState()
  if (raw.hasResult !== false) {
    state.A = { value: raw.phase, completed: raw.completed, hasResult: true }
  }
  return state
}

export function createProgress() {
  let state = emptyState()
  let persistent = true
  let storage: Storage | null = null

  try {
    storage = globalThis.localStorage ?? null
  } catch {
    storage = null
  }

  if (!storage) {
    persistent = false
  } else {
    let rawNew: string | null = null
    let readOk = true
    try {
      rawNew = storage.getItem(STORAGE_KEY)
    } catch {
      persistent = false
      readOk = false
    }

    let loaded = false
    if (readOk && rawNew !== null) {
      try {
        const parsed: unknown = JSON.parse(rawNew)
        if (isRecord(parsed) && ('A' in parsed || 'B' in parsed || 'C' in parsed)) {
          state = parseState(parsed)
          loaded = true
        }
      } catch {
        /* Damaged record; try the legacy tide key. */
      }
    }

    if (readOk && !loaded) {
      let rawOld: string | null = null
      try {
        rawOld = storage.getItem(LEGACY_TIDE_KEY)
      } catch {
        persistent = false
        rawOld = null
      }
      if (rawOld !== null) {
        try {
          const legacy = parseLegacyTide(JSON.parse(rawOld))
          if (legacy) {
            state = legacy
            try {
              storage.setItem(STORAGE_KEY, JSON.stringify(state))
              try {
                storage.removeItem(LEGACY_TIDE_KEY)
              } catch {
                persistent = false
              }
            } catch {
              persistent = false
            }
          }
        } catch {
          /* Ignore damaged legacy records. */
        }
      }
    }
  }

  const write = () => {
    if (!storage) {
      persistent = false
      return
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      persistent = false
    }
  }

  return {
    get persistent() {
      return persistent
    },
    read: (): ProgressState => cloneState(state),
    record(id: StationId, value: number | CraneValue, success: boolean) {
      if (typeof success !== 'boolean') return
      if (id === 'A') {
        if (!isPhase(value)) return
        state = {
          ...state,
          A: { value, completed: state.A.completed || success, hasResult: true },
        }
      } else if (id === 'B') {
        if (!isMirror(value)) return
        state = {
          ...state,
          B: { value, completed: state.B.completed || success, hasResult: true },
        }
      } else if (id === 'C') {
        if (!isCraneValue(value)) return
        state = {
          ...state,
          C: {
            value: { mass: value.mass, distance: value.distance },
            completed: state.C.completed || success,
            hasResult: true,
          },
        }
      } else {
        return
      }
      write()
    },
    reset() {
      state = emptyState()
      if (!storage) {
        persistent = false
        return
      }
      for (const key of [STORAGE_KEY, LEGACY_TIDE_KEY]) {
        try {
          storage.removeItem(key)
        } catch {
          persistent = false
        }
      }
    },
  }
}

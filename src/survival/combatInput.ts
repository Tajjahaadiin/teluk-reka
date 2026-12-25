import type { Controls } from './arenaMotor.ts'

export interface CombatInputCallbacks {
  onTurn: (dx: number, dy: number) => void
  onZoom: (delta: number) => void
  onSwapShoulder: () => void
  onToggleLockOn: () => void
  onAttackPress: (shiftHeld: boolean) => void
  onShieldPress?: () => void
  onDoubleTapDash?: (dir: 'forward' | 'back' | 'left' | 'right' | 'escape') => void
  onPause: (paused: boolean) => void
  onPointerLockChange?: (locked: boolean) => void
  isUiOpen: () => boolean
}

const LOOK_RATE = 900
const ARROW_STEP = 30
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/**
 * Third-person action-combat input controller (Palworld / Elden Ring / Risk of Rain 2 style):
 * - Click canvas once to engage Pointer Lock: move mouse freely with ZERO holding!
 * - Left-click (pointerdown) attacks immediately; holding LMB chains attacks/combos.
 * - Right-click aims over-the-shoulder.
 * - Middle-click toggles Boss Lock-On.
 * - Fallback drag-to-orbit works automatically when Pointer Lock is unavailable.
 * - Esc / UI modals release Pointer Lock cleanly.
 */
export function bindCombatInput(canvas: HTMLCanvasElement, cb: CombatInputCallbacks) {
  const keys = new Set<string>()
  let shieldHeld = false
  let attackHeld = false
  let pendingJump = false
  let pendingDodge = false
  let pendingDodgeRight = 0
  let pendingDodgeForward = 0
  let paused = false
  let locked = false
  let lastRead = now()

  const DOUBLE_TAP_MS = 260
  const lastKeyTap: Record<string, number> = {}

  const doc = canvas.ownerDocument ?? document
  const win = doc.defaultView ?? window

  const clearInput = () => {
    keys.clear()
    shieldHeld = false
    attackHeld = false
    pendingJump = false
    pendingDodge = false
    pendingDodgeRight = 0
    pendingDodgeForward = 0
  }

  const requestLock = () => {
    if (paused || cb.isUiOpen() || doc.pointerLockElement === canvas) return
    try {
      const p = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined
      if (p && typeof p.catch === 'function') p.catch(() => {})
    } catch {
      // Fallback drag remains active if Pointer Lock is unavailable
    }
  }

  const exitLock = () => {
    if (doc.pointerLockElement === canvas) {
      try {
        doc.exitPointerLock?.()
      } catch {
        // ignore
      }
    }
  }

  const setPaused = (value: boolean) => {
    if (paused === value) return
    paused = value
    clearInput()
    if (paused) exitLock()
    cb.onPause(value)
  }

  const onPointerLockChange = () => {
    const wasLocked = locked
    locked = doc.pointerLockElement === canvas
    if (wasLocked && !locked) {
      attackHeld = false
      shieldHeld = false
    }
    cb.onPointerLockChange?.(locked)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const code = e.code
    if (code === 'Escape' || code === 'Esc') {
      if (!paused) setPaused(true)
      return
    }
    if (paused || cb.isUiOpen()) return

    if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown') {
      e.preventDefault()
      keys.add(code)
      if (!e.repeat) {
        const dx = code === 'ArrowLeft' ? -ARROW_STEP : code === 'ArrowRight' ? ARROW_STEP : 0
        const dy = code === 'ArrowUp' ? -ARROW_STEP : code === 'ArrowDown' ? ARROW_STEP : 0
        cb.onTurn(dx, dy)
      }
      return
    }
    if (code === 'Space' || code === ' ') {
      e.preventDefault()
      if (!e.repeat) pendingJump = true
      keys.add('Space')
      return
    }
    if (
      code === 'ShiftLeft' || code === 'ShiftRight' ||
      code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
    ) {
      if (!e.repeat && (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD')) {
        const t = now()
        if (t - (lastKeyTap[code] ?? 0) <= DOUBLE_TAP_MS) {
          lastKeyTap[code] = 0
          pendingDodge = true
          pendingDodgeRight = code === 'KeyD' ? 1 : code === 'KeyA' ? -1 : 0
          pendingDodgeForward = code === 'KeyW' ? 1 : code === 'KeyS' ? -1 : 0
          const dir =
            code === 'KeyW' ? 'forward' : code === 'KeyS' ? 'back' : code === 'KeyA' ? 'left' : 'right'
          cb.onDoubleTapDash?.(dir)
        } else {
          lastKeyTap[code] = t
        }
      }
      keys.add(code)
      return
    }
    if (code === 'ControlLeft' || code === 'ControlRight') {
      if (!e.repeat) pendingDodge = true
      keys.add(code)
      return
    }
    if (code === 'KeyQ' && !e.repeat) {
      cb.onSwapShoulder()
    }
  }

  const onKeyUp = (e: KeyboardEvent) => {
    const code = e.code
    if (code === 'Space' || code === ' ') keys.delete('Space')
    else keys.delete(code)
  }

  const onMouseMove = (e: MouseEvent) => {
    if (paused || cb.isUiOpen()) return
    if (locked) {
      // Clamp occasional browser spike on first lock frame
      const dx = Math.max(-140, Math.min(140, e.movementX || 0))
      const dy = Math.max(-140, Math.min(140, e.movementY || 0))
      if (dx !== 0 || dy !== 0) cb.onTurn(dx, dy)
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.target !== canvas) return
    if (paused) {
      if (e.button === 0) setPaused(false)
      return
    }
    if (cb.isUiOpen()) return

    canvas.focus({ preventScroll: true })

    if (e.button === 0) {
      // Lock cursor on first click AND attack immediately (no dead click!)
      if (!locked) requestLock()
      attackHeld = true
      cb.onAttackPress(e.shiftKey)
      return
    }

    if (e.button === 1) {
      e.preventDefault()
      cb.onToggleLockOn()
      return
    }

    if (e.button === 2) {
      e.preventDefault()
      if (!locked) requestLock()
      if (!shieldHeld) {
        shieldHeld = true
        cb.onShieldPress?.()
      }
      return
    }

    if (e.button === 3 || e.button === 4) {
      e.preventDefault()
      pendingDodge = true
    }
  }

  const onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) attackHeld = false
    if (e.button === 2) shieldHeld = false
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
    cb.onZoom(e.deltaY * unit)
  }

  const onContextMenu = (e: Event) => e.preventDefault()
  const onBlur = () => clearInput()

  doc.addEventListener('pointerlockchange', onPointerLockChange)
  win.addEventListener('keydown', onKeyDown, true)
  win.addEventListener('keyup', onKeyUp, true)
  win.addEventListener('mousemove', onMouseMove)
  canvas.addEventListener('pointerdown', onPointerDown)
  win.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  win.addEventListener('blur', onBlur)
  canvas.addEventListener('contextmenu', onContextMenu)

  const read = (): Controls => {
    const t = now()
    const dt = Math.min(0.1, Math.max(0, (t - lastRead) / 1000))
    lastRead = t

    let ax = 0
    let ay = 0
    if (keys.has('ArrowLeft')) ax -= 1
    if (keys.has('ArrowRight')) ax += 1
    if (keys.has('ArrowUp')) ay -= 1
    if (keys.has('ArrowDown')) ay += 1
    if (ax !== 0 || ay !== 0) cb.onTurn(ax * LOOK_RATE * dt, ay * LOOK_RATE * dt)

    const rawRight = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0)
    const rawForward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0)
    const useCapturedDir = pendingDodge && (pendingDodgeRight !== 0 || pendingDodgeForward !== 0)
    const controls: Controls = {
      right: useCapturedDir ? pendingDodgeRight : rawRight,
      forward: useCapturedDir ? pendingDodgeForward : rawForward,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump: pendingJump,
      dodge: pendingDodge,
      aim: false,
    }
    pendingJump = false
    pendingDodge = false
    pendingDodgeRight = 0
    pendingDodgeForward = 0
    return controls
  }

  const resume = () => {
    clearInput()
    paused = false
    lastRead = now()
  }

  return {
    read,
    resume,
    requestLock,
    exitLock,
    isLocked: () => locked,
    isAttackHeld: () => attackHeld,
    isShieldHeld: () => shieldHeld,
    isShiftHeld: () => keys.has('ShiftLeft') || keys.has('ShiftRight'),
  }
}

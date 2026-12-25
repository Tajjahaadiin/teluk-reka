export interface Controls {
  right: number
  forward: number
  sprint: boolean
  jump: boolean
  dodge: boolean
  aim: boolean
}

type TurnFn = (dx: number, dy: number) => void
type ZoomFn = (delta: number) => void

const LOOK_RATE = 900 // pixels per second while an arrow key is held
const ARROW_STEP = 30 // immediate turn applied on arrow keydown

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/**
 * Binds desktop controls to the canvas: WASD movement, Shift sprint,
 * Space jump, Ctrl / side mouse dodge, RMB aim + drag look, Q shoulder swap,
 * left-drag orbit look, wheel zoom, arrow keys for look, Esc pause and
 * blur-safe cleanup. No pointer lock is requested.
 */
export function bindInput(
  canvas: HTMLCanvasElement,
  turn: TurnFn,
  swap: () => void,
  pause: (v: boolean) => void,
  zoom: ZoomFn,
) {
  const keys = new Set<string>()
  let aimMouse = false
  let pendingJump = false
  let pendingDodge = false
  let paused = false
  let dragging = false
  let dragPointer: number | null = null
  let lastX = 0
  let lastY = 0
  let lastRead = now()

  const doc = canvas.ownerDocument ?? document
  const win = doc.defaultView ?? window

  const clearInput = () => {
    if (dragPointer !== null) release(dragPointer)
    keys.clear()
    aimMouse = false
    pendingJump = false
    pendingDodge = false
    dragging = false
    dragPointer = null
  }

  const setPaused = (value: boolean) => {
    if (paused === value) return
    paused = value
    clearInput()
    pause(value)
  }

  const capture = (pointerId: number) => {
    try { canvas.setPointerCapture(pointerId) } catch { /* ignore */ }
  }

  const release = (pointerId: number) => {
    try {
      if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId)
    } catch { /* ignore */ }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const code = e.code
    if (code === 'Escape' || code === 'Esc') {
      setPaused(true)
      return
    }

    if (paused) return

    if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown') {
      e.preventDefault()
      keys.add(code)
      if (!e.repeat) {
        const dx = code === 'ArrowLeft' ? -ARROW_STEP : code === 'ArrowRight' ? ARROW_STEP : 0
        const dy = code === 'ArrowUp' ? -ARROW_STEP : code === 'ArrowDown' ? ARROW_STEP : 0
        turn(dx, dy)
      }
      return
    }

    if (code === 'Space' || code === ' ') {
      e.preventDefault()
      if (!e.repeat) pendingJump = true
      keys.add('Space')
      return
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyW' || code === 'KeyA' ||
        code === 'KeyS' || code === 'KeyD') {
      keys.add(code)
      return
    }

    if (code === 'ControlLeft' || code === 'ControlRight') {
      if (!e.repeat) pendingDodge = true
      keys.add(code)
      return
    }

    if (code === 'KeyQ') {
      if (!e.repeat) swap()
      return
    }
  }

  const onKeyUp = (e: KeyboardEvent) => {
    const code = e.code
    if (code === 'Space' || code === ' ') keys.delete('Space')
    else keys.delete(code)
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.target !== canvas) return

    if (paused) {
      // Clicking the world clears pause without treating the click as an action.
      if (e.button === 0) setPaused(false)
      return
    }

    if (e.button === 0) {
      dragging = true
      dragPointer = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
      capture(e.pointerId)
      canvas.focus({ preventScroll: true })
      return
    }

    if (e.button === 2) {
      e.preventDefault()
      aimMouse = true
      dragPointer = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
      capture(e.pointerId)
      return
    }

    if (e.button === 3 || e.button === 4) {
      e.preventDefault()
      pendingDodge = true
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging && !aimMouse) return
    if (dragPointer !== null && e.pointerId !== dragPointer) return
    const dx = e.clientX - lastX
    const dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    if (dx !== 0 || dy !== 0) turn(dx, dy)
  }

  const onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) dragging = false
    if (e.button === 2) aimMouse = false
    if (!dragging && !aimMouse) {
      release(e.pointerId)
      dragPointer = null
    }
  }

  const onPointerCancel = (e: PointerEvent) => {
    if (dragPointer !== null && e.pointerId !== dragPointer) return
    dragging = false
    aimMouse = false
    release(e.pointerId)
    dragPointer = null
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
    zoom(e.deltaY * unit)
  }

  const onContextMenu = (e: Event) => {
    e.preventDefault()
  }

  const onBlur = () => {
    clearInput()
  }

  win.addEventListener('keydown', onKeyDown, true)
  win.addEventListener('keyup', onKeyUp, true)
  canvas.addEventListener('pointerdown', onPointerDown)
  win.addEventListener('pointermove', onPointerMove)
  win.addEventListener('pointerup', onPointerUp)
  win.addEventListener('pointercancel', onPointerCancel)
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
    if (ax !== 0 || ay !== 0) turn(ax * LOOK_RATE * dt, ay * LOOK_RATE * dt)

    const controls: Controls = {
      right: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
      forward: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump: pendingJump,
      dodge: pendingDodge,
      aim: aimMouse,
    }
    pendingJump = false
    pendingDodge = false
    return controls
  }

  const resume = () => {
    clearInput()
    paused = false
    lastRead = now()
  }

  return { read, resume }
}

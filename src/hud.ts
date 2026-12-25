const bay = document.querySelector<HTMLElement>('.bay')!
const world = bay.querySelector<HTMLCanvasElement>('#world')!
const toggles = Array.from(bay.querySelectorAll<HTMLButtonElement>('nav button'))

const camera = bay.querySelector<HTMLSelectElement>('#camera-mode')!
const movement = bay.querySelector<HTMLElement>('#movement')!
const aim = bay.querySelector<HTMLElement>('#aim')!

function updateHint() {
  const mode = camera.value
  movement.textContent = mode === 'follow' || mode === 'shoulder'
    ? 'W/S maju–mundur · A/D belok'
    : 'WASD berjalan'
  aim.textContent = mode === 'orbit' ? 'Putar dengan mouse atau stik kanan'
    : mode === 'fixed' ? 'Ketuk jalur' : mode === 'shoulder' ? 'Q · Ganti bahu' : 'Seret untuk melihat'
}
updateHint()
camera.addEventListener('change', updateHint)

function show(active?: HTMLButtonElement) {
  for (const toggle of toggles) {
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
    toggle.setAttribute('aria-expanded', String(active === toggle))
    panel.hidden = active !== toggle
    if (!panel.hidden) {
      panel.scrollTop = 0
      const first = panel.querySelector<HTMLElement>('#quick-A') ?? panel.querySelector<HTMLElement>('.close')!
      first.focus({ preventScroll: true })
    }
  }
}

for (const toggle of toggles) {
  const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
  toggle.addEventListener('click', () => show(panel.hidden ? toggle : undefined))
  panel.querySelector('.close')!.addEventListener('click', () => {
    show()
    toggle.focus()
  })
}

bay.addEventListener('keydown', event => {
  // Let keyup reach the scene to release movement started before a focus change.
  if (event.target !== world) event.stopPropagation()
  if (event.key === 'Escape') {
    show()
    if (!world.hidden) world.focus()
    else toggles[0].focus()
  }
})
world.addEventListener('pointerdown', () => show())
world.addEventListener('focus', () => show())

function checkFallback() {
  if (world.hidden) show(toggles[0])
}
new MutationObserver(checkFallback).observe(world, { attributeFilter: ['hidden'] })
checkFallback()

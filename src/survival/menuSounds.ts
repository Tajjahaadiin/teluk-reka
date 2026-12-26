import type { MenuSound } from './sfx.ts'

/** Screens that answer to the pointer; the display of the duel stays quiet. */
const MENUS = '.title-screen, .combat-map-modal, .combat-wardrobe-modal, .combat-end-card, .pause'
const BACK = '.map-modal-close, #resume, #btn-main-menu'

/** Gives every button of the menus a voice, so none has to be wired one by one. */
export function bindMenuSounds(play: (sound: MenuSound) => void) {
  const buttonOf = (event: Event) => (event.target instanceof Element ? event.target.closest<HTMLElement>('button, [role="button"]') : null)
  const shut = (button: HTMLElement) => button.matches(':disabled, [aria-disabled="true"], .locked')
  let under: HTMLElement | null = null

  addEventListener('pointerover', event => {
    const button = buttonOf(event)
    if (button === under) return
    under = button
    if (button && event.pointerType === 'mouse' && button.closest(MENUS)) play('uiMove')
  }, { passive: true })
  addEventListener('focusin', event => {
    const button = buttonOf(event)
    if (button?.matches(':focus-visible') && button.closest(MENUS)) play('uiMove')
  })
  addEventListener('click', event => {
    const button = buttonOf(event)
    if (button) play(shut(button) ? 'uiDeny' : button.matches(BACK) ? 'uiBack' : 'uiPick')
  }, { capture: true })
}

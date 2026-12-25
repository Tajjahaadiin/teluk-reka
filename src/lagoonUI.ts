import { proximity, scientist, sites, type Site } from './lagoonQuest.ts'
import './lagoonUI.css'

type Point = readonly [number, number]

export interface LagoonUIOptions {
  go: (p: Point) => void
  pause: (v: boolean) => void
  visit: () => void
}

export interface LagoonUIController {
  move: (p: Point) => void
  sync: (solved: boolean) => void
  reset: () => void
  hide: () => void
}

const MESIN_PASANG: Point = [-20, 0]

type Near = Site | 'ilmuwan' | null

const siteCopy: Record<Site, { name: string; short: string; observe: string; calm: string; correct: string; wrong: string; answer: 'strong' | 'gentle' }> = {
  utara: {
    name: 'Pantai Utara',
    short: 'riak kuat',
    observe:
      'Air di sini keruh dan berombak besar. Pelampung merah di dekatmu terangkat tinggi setiap kali riak datang.',
    calm:
      'Air di Pantai Utara kini tenang dan jernih. Pelampung merah hanya bergoyang pelan dengan lampu hijau menyala.',
    correct:
      'Tepat! Pantai utara memang beriak kuat. Arus kuat inilah yang membuat pelampung oleng.',
    wrong:
      'Belum tepat. Lihat lagi: di utara ombaknya besar dan pelampung terangkat tinggi. Amati sekali lagi.',
    answer: 'strong',
  },
  selatan: {
    name: 'Pantai Selatan',
    short: 'riak tenang',
    observe:
      'Air di sini jernih dan riaknya halus. Pelampung merah hanya bergoyang pelan mengikuti ombak kecil.',
    calm:
      'Air di Pantai Selatan tetap tenang dan jernih. Pelampung merah bergoyang pelan dengan lampu hijau menyala.',
    correct:
      'Tepat! Pantai selatan beriak tenang. Arus yang tenang membuat pelampung bergoyang pelan.',
    wrong:
      'Belum tepat. Di selatan airnya tenang dan riaknya halus. Amati sekali lagi.',
    answer: 'gentle',
  },
}

export function mountLagoon(options: LagoonUIOptions): LagoonUIController {
  let near: Near = null
  let solved = false
  let hidden = false
  let observing: Site | null = null
  let opener: HTMLElement | null = null

  const prompt = document.createElement('button')
  prompt.type = 'button'
  prompt.className = 'lagoon-prompt'
  prompt.hidden = true
  prompt.setAttribute('aria-haspopup', 'dialog')

  const dialog = document.createElement('dialog')
  dialog.className = 'lagoon-dialog'
  dialog.setAttribute('aria-labelledby', 'lagoon-title')

  document.body.append(prompt, dialog)

  function renderPrompt() {
    if (hidden || near === null || dialog.open) {
      prompt.hidden = true
      return
    }
    const label =
      near === 'ilmuwan'
        ? solved
          ? 'Bicara dengan Ilmuwan · pelampung stabil'
          : 'Bicara dengan Ilmuwan'
        : `Amati ${siteCopy[near].name.toLowerCase()}`
    prompt.innerHTML = `<kbd aria-hidden="true">E</kbd><span>${label}</span>`
    prompt.setAttribute('aria-label', label)
    prompt.hidden = false
  }

  function rememberFocus() {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }

  function anotherDialogOpen() {
    return Array.from(document.querySelectorAll('dialog[open]')).some(open => open !== dialog)
  }

  function focusWorld() {
    const world = document.getElementById('world')
    if (world instanceof HTMLElement && !world.hidden) world.focus({ preventScroll: true })
    else if (opener && opener.isConnected && !opener.hidden) opener.focus({ preventScroll: true })
  }

  function closeDialog(restoreFocus = true) {
    if (!dialog.open) return
    dialog.close()
    dialog.innerHTML = ''
    observing = null
    if (restoreFocus) focusWorld()
    options.pause(false)
    renderPrompt()
  }

  function goTo(target: Point) {
    closeDialog(true)
    options.go(target)
  }

  function openIlmuwan() {
    rememberFocus()
    observing = null
    dialog.innerHTML = `
      <button type="button" class="lagoon-close" aria-label="Tutup percakapan">×</button>
      <small>LAGUNA KORAL</small>
      <h2 id="lagoon-title">Ilmuwan Laut</h2>
      <p id="lagoon-desc">${
        solved
          ? 'Terima kasih! Setelah gelombang di Mesin Pasang disetel, kedua pelampung kini stabil dan lampunya hijau.'
          : 'Pelampung di laguna terus oleng, padahal biasanya tenang. Aku menduga ada dua arus berbeda di utara dan selatan. Mau mengamati dari pantai mana?'
      }</p>
      ${
        solved
          ? `<div class="lagoon-routes">
        <button type="button" data-site="utara"><b>Pantai Utara</b><span>Lihat pelampung · ${siteCopy.utara.short}</span></button>
        <button type="button" data-site="selatan"><b>Pantai Selatan</b><span>Lihat pelampung · ${siteCopy.selatan.short}</span></button>
      </div>`
          : ''
      }
      <div class="lagoon-actions">
        <button type="button" data-action="visit">Buka Mesin Pasang</button>
        <button type="button" data-action="close">Nanti saja</button>
      </div>`
    bindCommon()
    dialog.querySelectorAll<HTMLButtonElement>('[data-site]').forEach(button => {
      button.onclick = () => goTo(sites[button.dataset.site as Site])
    })
    dialog.querySelector<HTMLButtonElement>('[data-action="visit"]')!.onclick = () => {
      closeDialog(false)
      options.visit()
    }
    dialog.querySelector<HTMLButtonElement>('[data-action="close"]')!.onclick = () => closeDialog(true)
    show()
    dialog.querySelector<HTMLButtonElement>(solved ? '[data-site="utara"]' : '[data-action="visit"]')!.focus()
  }

  function syncPrompt() {
    if (near === null) return
    if (near === 'ilmuwan') openIlmuwan()
    else openObservation(near)
  }

  function openObservation(site: Site) {
    rememberFocus()
    observing = site
    const copy = siteCopy[site]
    if (solved) {
      dialog.innerHTML = `
      <button type="button" class="lagoon-close" aria-label="Tutup pengamatan">×</button>
      <small>PENGAMATAN · ${copy.name.toUpperCase()}</small>
      <h2 id="lagoon-title">${copy.name}</h2>
      <p id="lagoon-desc">${copy.calm}</p>
      <p class="lagoon-solved">Kedua pelampung di laguna kini stabil dengan lampu hijau.</p>
      <div class="lagoon-actions">
        <button type="button" data-action="ilmuwan" data-primary>Temui Ilmuwan →</button>
        <button type="button" data-action="close">Kembali</button>
      </div>`
      bindCommon()
      dialog.querySelector<HTMLButtonElement>('[data-action="ilmuwan"]')!.onclick = () => goTo(scientist)
      dialog.querySelector<HTMLButtonElement>('[data-action="close"]')!.onclick = () => closeDialog(true)
      show()
      dialog.querySelector<HTMLButtonElement>('[data-action="ilmuwan"]')!.focus()
      return
    }
    dialog.innerHTML = `
      <button type="button" class="lagoon-close" aria-label="Tutup pengamatan">×</button>
      <small>PENGAMATAN · ${copy.name.toUpperCase()}</small>
      <h2 id="lagoon-title">${copy.name}</h2>
      <p id="lagoon-desc">${copy.observe}</p>
      <p class="lagoon-question">Apa yang kamu amati di sini?</p>
      <div class="lagoon-choices">
        <button type="button" data-answer="strong">Riak kuat dan tinggi</button>
        <button type="button" data-answer="gentle">Riak tenang dan halus</button>
      </div>
      <p class="lagoon-feedback" role="status" aria-live="polite"></p>
      <div class="lagoon-actions">
        <button type="button" data-action="close">Kembali</button>
      </div>`
    bindCommon()
    const feedback = dialog.querySelector<HTMLElement>('.lagoon-feedback')!
    const actions = dialog.querySelector<HTMLElement>('.lagoon-actions')!
    dialog.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach(button => {
      button.onclick = () => {
        const correct = button.dataset.answer === copy.answer
        feedback.dataset.state = correct ? 'success' : 'retry'
        feedback.textContent = correct ? copy.correct : copy.wrong
        if (!correct) return
        dialog.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach(b => (b.disabled = true))
        actions.innerHTML = `
          ${solved ? '<p class="lagoon-solved">Kedua pelampung kini stabil dengan lampu hijau.</p>' : ''}
          <button type="button" data-action="mesin" data-primary>Berangkat ke Mesin Pasang →</button>
          <button type="button" data-action="close">Kembali</button>`
        actions.querySelector<HTMLButtonElement>('[data-action="mesin"]')!.onclick = () => goTo(MESIN_PASANG)
        actions.querySelector<HTMLButtonElement>('[data-action="close"]')!.onclick = () => closeDialog(true)
        actions.querySelector<HTMLButtonElement>('[data-action="mesin"]')!.focus()
      }
    })
    dialog.querySelector<HTMLButtonElement>('[data-action="close"]')!.onclick = () => closeDialog(true)
    show()
    dialog.querySelector<HTMLButtonElement>('[data-answer="strong"]')!.focus()
  }

  function bindCommon() {
    dialog.setAttribute('aria-describedby', 'lagoon-desc')
    dialog.querySelector<HTMLButtonElement>('.lagoon-close')!.onclick = () => closeDialog(true)
  }

  function show() {
    options.pause(true)
    prompt.hidden = true
    if (!dialog.open) dialog.showModal()
  }

  function openNear() {
    if (near === null || dialog.open || hidden || anotherDialogOpen()) return
    if (near === 'ilmuwan') openIlmuwan()
    else openObservation(near)
  }

  prompt.onclick = openNear

  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    closeDialog(true)
  })
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog(true)
  })

  window.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 'e' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if (dialog.open || near === null || hidden || anotherDialogOpen()) return
    if (
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.matches('input,textarea,select'))
    )
      return
    event.preventDefault()
    openNear()
  })

  function reset() {
    closeDialog(false)
    near = null
    solved = false
    hidden = false
    dialog.innerHTML = ''
    renderPrompt()
  }

  return {
    move(p) {
      const next = proximity(p)
      if (next === near) return
      near = next
      renderPrompt()
    },
    sync(next) {
      solved = next
      if (dialog.open && observing) openObservation(observing)
      else if (dialog.open && near === 'ilmuwan') syncPrompt()
      renderPrompt()
    },
    reset,
    hide() {
      hidden = true
      closeDialog(false)
      prompt.hidden = true
    },
  }
}

import { signals } from './expedition'
import { scientist } from './lagoonQuest'
import './atlas.css'

type Point = readonly [number, number]
const stops: { name: string; target: Point; badge: string }[] = [
  { name: 'Mesin Pasang', target: [-20, 0], badge: 'A' },
  { name: 'Menara Sinyal', target: [-4, -19.5], badge: 'B' },
  { name: 'Derek Muatan', target: [21, 1], badge: 'C' },
  { name: 'Ilmuwan Laguna', target: scientist, badge: '🔬' },
  { name: 'Kembali ke kapten', target: [0, 21], badge: '⚓' },
]

// North is -Z. Ten drawing units per world unit, origin at the centre of the bay.
const position = ([x, z]: Point) => `left:${50 + x * 100 / 76}%;top:${50 + z * 100 / 66}%`

function shore(d: string) {
  return `<g fill="none" stroke-linejoin="round">
    <path d="${d}" stroke="#77efda" stroke-width="43" opacity=".29"/>
    <path d="${d}" stroke="#96f4d8" stroke-width="24" opacity=".6"/>
    <path d="${d}" stroke="#fffde3" stroke-width="6" fill="#f0ad65"/>
    <path d="${d}" fill="url(#atlas-sand)" transform="translate(0 -4)"/>
  </g>`
}

function bridge(x: number, z: number, dx: number, dz: number) {
  const length = Math.hypot(dx, dz)
  return `<g transform="translate(${x} ${z}) rotate(${Math.atan2(dz, dx) * 180 / Math.PI})">
    <rect x="0" y="-18" width="${length}" height="36" rx="3" fill="url(#atlas-wood)" stroke="#8c543b" stroke-width="3"/>
    <path d="M0 -15h${length}M0 15h${length}" stroke="#ffe2a0" stroke-width="3"/>
    <path d="M0 -17h${length}M0 17h${length}" stroke="#774634" stroke-width="6" stroke-dasharray="5 22"/>
  </g>`
}

const chart = `<svg class="atlas-art" viewBox="-380 -330 760 660" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="atlas-sea"><stop stop-color="#197ca2"/><stop offset="1" stop-color="#49c5c7"/></radialGradient>
    <linearGradient id="atlas-sand" x2="0" y2="1"><stop stop-color="#fff4bf"/><stop offset="1" stop-color="#ffcf80"/></linearGradient>
    <linearGradient id="atlas-wood"><stop stop-color="#c37a47"/><stop offset=".5" stop-color="#ffc175"/><stop offset="1" stop-color="#c37a47"/></linearGradient>
    <pattern id="atlas-wave" width="102" height="65" patternUnits="userSpaceOnUse">
      <path d="M12 14q6 5 12 0q6 5 12 0M68 47h13" stroke="#d4fff2" stroke-width="2" stroke-linecap="round" fill="none" opacity=".44"/>
    </pattern>
    <g id="atlas-palm">
      <ellipse rx="16" ry="6" fill="#487e42" opacity=".3"/><path d="M0 0q7-12 1-24" fill="none" stroke="#945932" stroke-width="5"/>
      <path d="M1-24Q-16-33-21-13Q-10-21 0-21Q-10-16-6-5L3-21Q15-13 16-9Q20-22 5-24Q19-29 24-22Q17-39 3-27Q1-41-12-38Z" fill="#18845c"/>
      <path d="M1-24Q-9-32-21-13Q-17-35 1-27Q17-41 24-22Q16-33 1-24" fill="#96d84d"/>
    </g>
    <g id="atlas-house" stroke="#664436" stroke-width="2.5" stroke-linejoin="round">
      <path d="M-19-10h38V12H-19Z" fill="#fff3bb"/><path d="M-24-7l10-16h28L24-7Z" fill="currentColor"/>
      <path d="M-5 12V0h10v12M-15-1h5v5h-5M10-1h5v5h-5" fill="#287184"/>
    </g>
    <g id="atlas-sail"><ellipse rx="23" ry="5" fill="#dbffef"/><path d="M-20-6h40L11 2h-22Z" fill="#9d5535"/><path d="M-3-39V-9H-17ZM0-35L17-9H0Z" fill="#fff4cf"/></g>
  </defs>
  <rect x="-380" y="-330" width="760" height="660" fill="url(#atlas-sea)"/><rect x="-380" y="-330" width="760" height="660" fill="url(#atlas-wave)"/>
  ${shore('M-139-178C-144-208-110-220-100-247S-28-284 4-276S62-284 87-254S145-232 139-184S100-160 92-136S45-95 3-102S-39-95-78-117S-130-133-139-178Z')}
  ${shore('M-337 21C-345-26-316-39-313-69S-268-133-225-128S-190-96-159-85S-116-40-132-19S-115 23-121 51S-163 70-175 98S-245 141-275 117S-289 80-311 73S-330 52-337 21Z')}
  ${shore('M135-50Q134-92 180-94C221-100 212-132 261-114S290-58 309-49S341 16 320 38S319 89 274 101S222 133 185 102S141 93 139 56S125 25 133 5S145-24 135-50Z')}
  ${shore('M-119 194C-119 154-89 157-72 139S-32 132-5 123S38 133 70 135S119 161 118 190S98 221 76 233S36 265 5 256S-57 267-76 243S-115 231-119 194Z')}
  <path d="M-99-210Q-105-263-35-266T69-261Q116-233 92-196T0-172Q-92-164-99-210" fill="#b68055" stroke="#976644" stroke-width="4"/>
  <path d="M-99-223Q-99-275-36-270T68-264Q115-244 93-210T0-188Q-88-175-99-223" fill="#c6df79" stroke="#fff0b6" stroke-width="5"/>
  <path d="M-17-190h34v50h-34Z" fill="#b47045"/><path d="M0-190v50" stroke="#f5ce90" stroke-width="30" stroke-dasharray="6 3"/>
  <circle cx="-260" cy="10" r="30" fill="#3bbcc2" stroke="#fff9d5" stroke-width="6"/><path d="M-282 14q12 26 39 9" stroke="#90f5dd" stroke-width="5" fill="none"/>
  <path d="M-70 160Q0 205 70 160M0 184v60M-70-150Q0-119 70-150M-190-80Q-168 0-190 80M190-80Q172 0 190 80" fill="none" stroke="#dfa667" stroke-width="17" stroke-linecap="round"/>
  ${[-1, 1].map(s => bridge(70*s, 160, 120*s, -80) + bridge(70*s, -150, 120*s, 70)).join('')}
  ${bridge(0, 234, 0, 56)}
  ${[[-301,-22],[-278,85],[-155,19],[-83,-203],[89,-193],[48,-124],[210,-66],[301,62],[246,87],[-86,209],[77,208],[-53,238]].map(([x,y]) => `<use href="#atlas-palm" x="${x}" y="${y}"/>`).join('')}
  <g color="#3eabb0"><use href="#atlas-house" x="-270" y="-70"/><use href="#atlas-house" x="-200" y="-30"/><use href="#atlas-house" x="280" y="10"/></g>
  <g color="#f57a52"><use href="#atlas-house" x="-220" y="60"/><use href="#atlas-house" x="50" y="-220"/></g>
  <path d="M36-242a14 14 0 0 1 28 0Z" fill="#fffaf0" stroke="#45616a" stroke-width="3"/><circle cx="50" cy="-250" r="5" fill="#235467"/>
  <g transform="translate(-40 -220)" stroke="#854835" stroke-width="2"><path d="M-14 6l5-46H9L14 6Z" fill="#fffce5"/><path d="M-12-6l1-11h22l1 11ZM-10-27l1-8H9l1 8ZM-15-46L0-57l15 11Z" fill="#ef624a"/><path d="M-8-46H8v10H-8Z" fill="#ffd04c"/></g>
  <g transform="translate(210 -20)" fill="none" stroke="#8c502f" stroke-width="4"><path d="M-9 14L0-42L10 14M-21-30H27V-9q0 8 6 2"/><path d="M0 11V-37M-18-30H24" stroke="#ffbd28" stroke-width="7"/></g>
  <use href="#atlas-sail" x="-32" y="17"/><use href="#atlas-sail" x="55" y="291"/>
  <g transform="translate(303 -242)" text-anchor="middle" fill="#104866"><circle r="31" fill="none" stroke="#fff8cb" stroke-width="2"/><path d="M0-35L11 0L0 35L-11 0Z" fill="#fffbed"/><path d="M0-35L11 0L0-5L-11 0Z" fill="#ed563a"/><text y="-42" font-size="19">U</text></g>
  <g class="atlas-labels"><text y="-297">Bukit Suar</text><text x="-246" y="163">Laguna Koral</text><text x="246" y="154">Galangan Timur</text><text y="319">Dermaga Reka</text></g>
</svg>`

export function mountAtlas(onGo: (point: Point) => void, onPause: (paused: boolean) => void) {
  const bay = document.querySelector('.bay') ?? document.body
  const launch = document.createElement('button')
  launch.type = 'button'
  launch.className = 'atlas-launch'
  launch.setAttribute('aria-haspopup', 'dialog')
  launch.setAttribute('aria-keyshortcuts', 'M')
  launch.innerHTML = `<svg width="25" height="25" viewBox="0 0 30 30" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path fill="#87e2cf" d="M2 7l9-4 8 4 9-4v20l-9 4-8-4-9 4Z"/><path fill="#ffdc77" d="M11 3l8 4v20l-8-4Z"/></svg>Peta pulau<kbd aria-hidden="true">M</kbd>`
  const dialog = document.createElement('dialog')
  dialog.className = 'atlas'
  dialog.setAttribute('aria-labelledby', 'atlas-title')
  dialog.innerHTML = `
    <div class="atlas-top"><h2 id="atlas-title">Peta pulau</h2><span><i></i>Kamu di sini</span><button type="button" autofocus aria-label="Tutup peta">×</button></div>
    <div class="atlas-body"><div class="atlas-chart">${chart}<div class="atlas-player"></div></div>
      <div class="atlas-key"><strong>Pilih tujuan untuk berjalan</strong><div class="atlas-stops"></div>
      <strong>Sinyal <span aria-live="polite"></span></strong><div class="atlas-signals"></div></div>
    </div>`
  bay.append(launch, dialog)
  const map = dialog.querySelector('.atlas-chart')!
  const player = dialog.querySelector<HTMLElement>('.atlas-player')!
  const counter = dialog.querySelector('[aria-live]')!

  function close() {
    if (!dialog.open) return
    dialog.close()
    onPause(false)
  }
  function toggle() {
    if (dialog.open) return close()
    if (document.querySelector('dialog[open], #world[hidden]')) return
    dialog.showModal()
    onPause(true)
  }
  launch.onclick = toggle
  dialog.querySelector('button')!.onclick = close
  dialog.oncancel = event => { event.preventDefault(); close() }
  dialog.onclick = event => { if (event.target === dialog) close() }
  window.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 'm' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input,textarea,select'))) return
    event.preventDefault()
    toggle()
  }, true)

  function destination(target: Point, label: string, badge: string, signal = false) {
    const pin = document.createElement('button')
    pin.type = 'button'
    pin.className = signal ? 'atlas-signal' : 'atlas-stop'
    pin.innerHTML = `<b aria-hidden="true">${badge}</b>`
    const row = pin.cloneNode(true) as HTMLButtonElement
    row.append(label)
    pin.style.cssText = position(target)
    pin.title = label
    pin.setAttribute('aria-label', label)
    row.onclick = pin.onclick = () => { close(); onGo(target) }
    map.append(pin)
    dialog.querySelector(signal ? '.atlas-signals' : '.atlas-stops')!.append(row)
    return [pin, row]
  }
  stops.forEach(stop => destination(stop.target, stop.name, stop.badge))
  const markers = signals.map(s => destination(s.target, s.name, '✦', true))
  let lastX: number, lastZ: number, previous: number
  function update(x: number, z: number, ids: readonly string[]) {
    if (x !== lastX || z !== lastZ) {
      player.style.cssText = position([x, z])
      lastX = x
      lastZ = z
    }
    const mask = signals.reduce((bits, s, i) => ids.includes(s.id) ? bits | (1 << i) : bits, 0)
    if (mask === previous) return
    previous = mask
    let count = 0
    markers.forEach((pair, i) => {
      const found = !!(mask & (1 << i))
      if (found) count++
      for (const button of pair) {
        button.classList.toggle('atlas-found', found)
        button.querySelector('b')!.textContent = found ? '✓' : '✦'
        button.title = `Sinyal ${signals[i].name} · ${found ? 'terkumpul' : 'belum terkumpul'}`
        button.setAttribute('aria-label', button.title)
      }
    })
    counter.textContent = `${count}/${signals.length} terkumpul`
  }
  update(0, 24, [])
  return { update }
}

import { mountAtlas } from './atlas'
import { mountVoyage } from './voyage'
import { createProgress } from './progress'
import { openPanel } from './panel'
import { openSignal } from './signal'
import { openCrane } from './crane'
import { mountLagoon } from './lagoonUI'

const names = { A: 'Mesin Pasang', B: 'Menara Sinyal', C: 'Derek Muatan' }
type Station = keyof typeof names
const ids = Object.keys(names) as Station[]
const progress = createProgress()
const el = (id: string) => document.getElementById(id)!
const world = el('world') as HTMLCanvasElement
const enter = el('enter')
let scene: ReturnType<typeof import('./scene').mountScene> | undefined
let near: Station | null = null
let inPanel = false
let voyage: ReturnType<typeof mountVoyage> | undefined
let atlas: ReturnType<typeof mountAtlas> | undefined
let lagoon: ReturnType<typeof mountLagoon> | undefined

function render() {
  const state = progress.read()
  const { mass, distance } = state.C.value
  const summaries = {
    A: `Fase ${state.A.value}°`, B: `Cermin ${state.B.value}°`, C: `Massa ${mass} × jarak ${distance}`,
  }
  const count = ids.filter(id => state[id].completed).length
  el('stamp').textContent = `${count}/3 stempel`
  for (const id of ids) {
    const { completed, hasResult } = state[id]
    const row = el(`result-${id}`)
    row.textContent = hasResult ? `${completed ? '✓ ' : ''}${summaries[id]}` : 'Belum dicoba'
    row.dataset.completed = String(completed)
    el(`quick-${id}`).querySelector('.action')!.textContent = completed ? 'Ulangi →' : 'Buka →'
  }
  el('memory').hidden = progress.persistent
  el('reset').hidden = !ids.some(id => state[id].hasResult) && !voyage?.ids.length
  voyage?.sync(count)
  lagoon?.sync(state.A.completed)
  scene?.setLagoonSolved(state.A.completed)
  if(voyage) scene?.setCollected(voyage.ids)
}

function visit(id: Station, trigger: HTMLElement) {
  if (inPanel) return
  inPanel = true
  scene?.pause(true)
  const close = () => {
    inPanel = false
    scene?.pause(false)
    if (trigger.hidden) el(`quick-${id}`).focus()
    else trigger.focus()
  }
  const state = progress.read()
  switch (id) {
    case 'A': return openPanel(state.A.value, (phase, success) => {
      progress.record('A', phase, success)
      render()
    }, close)
    case 'B': return openSignal(state.B.value, (angle, success) => {
      progress.record('B', angle, success)
      render()
    }, close)
    case 'C': return openCrane(state.C.value, (values, success) => {
      progress.record('C', values, success)
      render()
    }, close)
  }
}

render()
for (const id of ids) {
  const button = el(`quick-${id}`)
  button.onclick = () => visit(id, button)
}
enter.onclick = () => { if (near) visit(near, enter) }
world.addEventListener('keydown', event => {
  if (near && event.key === 'Enter' && !event.repeat) visit(near, world)
})
el('reset').onclick = () => {
  if (!confirm('Hapus hasil eksperimen, stempel, kapsul dan jurnal perjalanan?')) return
  progress.reset()
  voyage?.reset()
  lagoon?.reset()
  render()
  el('quick-A').focus()
}

function showStation(id: Station | null) {
  near = id
  enter.hidden = !id
  enter.textContent = id ? `Buka ${names[id]}` : ''
  el('help').textContent = id ? `Stan ${id} · ${names[id]}` : 'Gunakan WASD, tombol panah, atau ketuk jalur menuju stan.'
}
function fallback() {
  scene?.pause(true)
  scene = undefined
  voyage?.hide()
  lagoon?.hide()
  near = null
  world.hidden = enter.hidden = true
  el('help').textContent = 'Dermaga 3D tidak tersedia. Semua eksperimen dapat dibuka dari peta cepat.'
}
world.addEventListener('webglcontextlost', fallback)
import('./scene').then(({ mountScene }) => {
  showStation(null)
  scene = mountScene(world, showStation, p=>{
    lagoon?.move(p)
    voyage?.move(p)
    if(voyage) atlas?.update(p[0],p[1],voyage.ids)
  })
  const pause = (v:boolean)=>scene?.pause(v || inPanel)
  const go = (p:readonly [number,number])=>{ scene?.go(p) }
  voyage = mountVoyage(pause,render,go)
  atlas = mountAtlas(go,pause)
  lagoon = mountLagoon({ go, pause, visit: () => visit('A', el('quick-A')) })
  render()
  if (inPanel) scene.pause(true)
}).catch(error=>{ console.warn('Dunia tidak tersedia',error); fallback() })

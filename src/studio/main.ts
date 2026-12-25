import './style.css'
import { createAquanaut } from '../character/character'
import { createStage } from './stage'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const canvas = el('view') as HTMLCanvasElement
const status = el('status')
const model = createAquanaut()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
let motion = reduced ? 'still' : 'idle'
let elapsed = 0

function init() {
  const { scene, camera, renderer, controls, light, look } = createStage(canvas)
  scene.add(model.root)
  function updateStyle() {
    for (const key of ['head', 'body']) {
      const value = input(key).value + '%'
      document.querySelectorAll(`output[for="${key}"]`).forEach(node => node.textContent = value)
    }
    model.style(+input('head').value / 100, +input('body').value / 100,
      input('helmet').value, input('suit').value, input('wire').checked)
  }
  for (const id of ['head', 'body', 'helmet', 'suit', 'wire']) input(id).oninput = updateStyle
  updateStyle()
  input('outdoor').onchange = () => light(input('outdoor').checked)
  function select(group: 'camera' | 'motion', value: string) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${group}]`).forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset[group] === value))
    })
  }
  for (const group of ['camera','motion'] as const) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${group}]`).forEach(button => {
      button.onclick = () => {
        const value = button.dataset[group]!
        if (group === 'camera') {
          input('spin').checked = false
          model.root.rotation.y = 0
          look(value)
        } else {
          motion = value
          elapsed = 0
        }
        select(group, value)
      }
    })
  }
  controls.addEventListener('start', () => select('camera', ''))
  input('spin').onchange = () => select('camera', '')
  select('motion', motion)
  el('reset').onclick = () => {
    for (const id of ['head', 'body', 'helmet', 'suit']) input(id).value = input(id).defaultValue
    for (const id of ['wire', 'spin', 'outdoor']) input(id).checked = false
    updateStyle()
    light(false)
    document.querySelector<HTMLButtonElement>('[data-camera="hero"]')!.click()
    document.querySelector<HTMLButtonElement>(`[data-motion="${reduced ? 'still' : 'idle'}"]`)!.click()
  }
  let last = performance.now()
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.1, (now - last) / 1000)
    last = now
    elapsed += dt
    model.pose(motion, elapsed)
    if (input('spin').checked) model.root.rotation.y += dt * .62
    controls.update()
    renderer.render(scene, camera)
    const {triangles, calls} = renderer.info.render
    const text = `${triangles.toLocaleString('id-ID')} tris · ${calls} calls`
    if (el('stats').textContent !== text) el('stats').textContent = text
  })
  function download(blob: Blob, ext: string) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `aquanaut.${ext}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    status.textContent = `${ext.toUpperCase()} siap`
  }
  el('png').onclick = () => {
    renderer.render(scene, camera)
    canvas.toBlob(blob => {
      if (blob) download(blob, 'png')
      else status.textContent = 'PNG gagal dibuat'
    })
  }
  const glb = el('glb') as HTMLButtonElement
  glb.title = 'Unduh model 3D dalam pose saat ini, tanpa animasi'
  glb.onclick = async () => {
    glb.disabled = true
    status.textContent = 'Mengekspor…'
    try {
      const snapshot = model.root.clone()
      snapshot.rotation.y = 0
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
      const file = await new GLTFExporter().parseAsync(snapshot, {binary:true})
      download(new Blob([file as ArrayBuffer], {type:'model/gltf-binary'}), 'glb')
    } catch (error) {
      console.error(error)
      status.textContent = 'Ekspor GLB gagal'
    } finally { glb.disabled = false }
  }
}
try { init() } catch (error) {
  status.textContent = 'Studio gagal dimuat. Pastikan WebGL 2 aktif.'
  console.error(error)
}

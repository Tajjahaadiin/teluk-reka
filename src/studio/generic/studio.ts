import './studio.css'
import type { StudioAsset } from './types'
import { createStage } from './stage'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement

export interface StudioBootOptions {
  /** Override the asset for experiments without touching the registry. */
  asset: StudioAsset
  /** Optional query parameter containing an asset id, defaulting to the only asset. */
  assets?: Record<string, StudioAsset>
  queryKey?: string
}

// Renders the inspector markup for one asset and wires the studio controls.
export function mountStudio({ asset, assets, queryKey = 'asset' }: StudioBootOptions) {
  const params = new URLSearchParams(location.search)
  const requested = params.get(queryKey)
  const active = requested && assets?.[requested] ? assets[requested] : asset
  if (!active) throw new Error('Aset studio tidak ditemukan.')

  document.title = `${active.name} — ${active.subtitle} Teluk Reka`
  el('brand-mark').innerHTML = active.mark
  el('brand-subtitle').textContent = active.subtitle
  el('series').innerHTML = `<i></i>${active.series}`
  el('asset-name').innerHTML = `${active.name}<span>.</span>`
  el('canvas').setAttribute('aria-label', `Model 3D ${active.name}`)

  renderAssetPicker(active, assets, queryKey)
  renderMotion(active)
  renderColors(active)
  renderSliders(active)
  renderViews(active)

  const canvas = el('canvas') as HTMLCanvasElement
  const status = el('status')
  const model = active.create()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const requestedPose = params.get('motion')
  const initial = active.initialPose ?? active.poses[0].id
  let motion = requestedPose && active.poses.some(p => p.id === requestedPose)
    ? requestedPose
    : (reduced ? (active.stillPose ?? 'still') : initial)
  let elapsed = 0

  function init() {
    const { scene, camera, renderer, controls, light, look } = createStage(canvas, active)
    scene.add(model.root)

    function updateStyle() {
      const colors: Record<string, string> = {}
      for (const color of active.colors) colors[color.id] = input(`color-${color.id}`).value
      const sliders: Record<string, number> = {}
      for (const slider of active.sliders ?? []) sliders[slider.id] = +input(`slider-${slider.id}`).value / 100
      model.style({ colors, sliders, wire: input('wire').checked })
    }
    for (const color of active.colors) input(`color-${color.id}`).oninput = updateStyle
    for (const slider of active.sliders ?? []) input(`slider-${slider.id}`).oninput = updateStyle
    input('wire').oninput = updateStyle
    updateStyle()
    input('outdoor').onchange = () => light(input('outdoor').checked)

    function select(group: 'camera' | 'motion', value: string) {
      document.querySelectorAll<HTMLButtonElement>(`[data-${group}]`).forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset[group] === value))
      })
    }
    for (const group of ['camera', 'motion'] as const) {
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
      for (const color of active.colors) input(`color-${color.id}`).value = color.default
      for (const slider of active.sliders ?? []) input(`slider-${slider.id}`).value = String(slider.default)
      for (const id of ['wire', 'spin', 'outdoor']) input(id).checked = false
      updateStyle()
      light(false)
      document.querySelector<HTMLButtonElement>(`[data-camera="${active.views[0].id}"]`)!.click()
      document.querySelector<HTMLButtonElement>(
        `[data-motion="${reduced ? (active.stillPose ?? 'still') : initial}"]`,
      )!.click()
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
      const { triangles, calls } = renderer.info.render
      const text = `${triangles.toLocaleString('id-ID')} tris · ${calls} calls`
      if (el('stats').textContent !== text) el('stats').textContent = text
    })

    function download(blob: Blob, ext: string) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${active.filename}.${ext}`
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
        const file = await new GLTFExporter().parseAsync(snapshot, { binary: true })
        download(new Blob([file as ArrayBuffer], { type: 'model/gltf-binary' }), 'glb')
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
}

function renderAssetPicker(active: StudioAsset, assets: Record<string, StudioAsset> | undefined, queryKey: string) {
  const section = document.getElementById('asset-section')
  const select = document.getElementById('asset-select') as HTMLSelectElement | null
  if (!section || !select) return
  const list = Object.values(assets ?? {}).sort((a, b) => a.name.localeCompare(b.name, 'id'))
  section.hidden = list.length <= 1
  if (list.length <= 1) return
  select.replaceChildren(...list.map(item => {
    const opt = document.createElement('option')
    opt.value = item.id
    opt.textContent = item.name
    opt.selected = item.id === active.id
    return opt
  }))
  select.onchange = () => {
    const next = new URLSearchParams()
    next.set(queryKey, select.value)
    location.search = next.toString()
  }
}

function renderMotion(asset: StudioAsset) {
  el('motion-group').innerHTML = asset.poses.map(pose => `
    <button data-motion="${pose.id}" aria-pressed="false">
      <svg viewBox="0 0 24 24" aria-hidden="true">${pose.icon}</svg>${pose.label}
    </button>`).join('')
}

function renderColors(asset: StudioAsset) {
  const section = el('color-section')
  section.hidden = !asset.colors.length
  if (!asset.colors.length) return
  el('colors').innerHTML = asset.colors.map(color => `
    <label><input type="color" id="color-${color.id}" value="${color.default}" />${color.label}</label>`).join('')
}

function renderSliders(asset: StudioAsset) {
  const section = el('slider-section')
  const sliders = asset.sliders ?? []
  section.hidden = !sliders.length
  if (!sliders.length) return
  el('sliders').innerHTML = sliders.map(slider => `
    <label class="slider">${slider.label}
      <input id="slider-${slider.id}" type="range" min="${slider.min}" max="${slider.max}" step="${slider.step ?? 1}" value="${slider.default}" />
    </label>`).join('')
}

function renderViews(asset: StudioAsset) {
  el('views').innerHTML = asset.views.map((view, index) => `
    <button data-camera="${view.id}" aria-pressed="${index === 0}">
      ${view.icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${view.icon}</svg>` : ''}${view.label}
    </button>`).join('')
}

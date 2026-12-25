import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { StudioAsset } from './types'

// A soft radial pool under a hovering model, independent of model materials.
function poolShadow() {
  const mask = document.createElement('canvas')
  mask.width = mask.height = 256
  const ctx = mask.getContext('2d')!
  ctx.translate(128, 128)
  ctx.scale(64, 64)
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  fade.addColorStop(0, 'rgba(16,52,72,0.34)')
  fade.addColorStop(0.55, 'rgba(16,52,72,0.16)')
  fade.addColorStop(1, 'rgba(16,52,72,0)')
  ctx.fillStyle = fade
  ctx.fillRect(-1, -1, 2, 2)
  const map = new THREE.CanvasTexture(mask)
  map.colorSpace = THREE.SRGBColorSpace
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -0.002
  shadow.name = 'Bayangan'
  return shadow
}

// Two tighter sole shadows, used by standing characters.
function feetShadow() {
  const mask = document.createElement('canvas')
  mask.width = mask.height = 256
  const ctx = mask.getContext('2d')!
  ctx.translate(128, 128)
  ctx.scale(64, 64)
  const spot = (x: number, z: number, width: number, depth: number, alpha: number) => {
    ctx.save()
    ctx.translate(x, z)
    ctx.scale(width, depth)
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    fade.addColorStop(0, `rgba(16,52,72,${alpha})`)
    fade.addColorStop(1, 'rgba(16,52,72,0)')
    ctx.fillStyle = fade
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  spot(0.09, -0.1, 1.55, 1.02, 0.24)
  for (const x of [-0.36, 0.36]) spot(x, 0.07, 0.49, 0.66, 0.48)
  const map = new THREE.CanvasTexture(mask)
  map.colorSpace = THREE.SRGBColorSpace
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -0.002
  shadow.name = 'Bayangan'
  return shadow
}

export function createStage(canvas: HTMLCanvasElement, asset: StudioAsset) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.NeutralToneMapping
  canvas.style.backgroundColor = '#dff6f2'

  const scene = new THREE.Scene()
  const room = new RoomEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  pmrem.dispose()

  const key = new THREE.DirectionalLight(0xfff1d9)
  const rim = new THREE.DirectionalLight(0xbafff7)
  const fill = new THREE.HemisphereLight(0xe2f8ff, 0xffe0bd)
  rim.position.set(4, 3, -4)
  scene.add(key, rim, fill, asset.shadow === 'feet' ? feetShadow() : poolShadow())

  function light(outdoor: boolean) {
    key.position.set(-4, outdoor ? 8 : 5, outdoor ? 2 : 5)
    key.color.setHex(outdoor ? 0xffe1ae : 0xfff1d9)
    key.intensity = outdoor ? 3.1 : 1.85
    fill.intensity = outdoor ? 1.15 : 0.56
    rim.intensity = outdoor ? 1.2 : 2.15
    scene.environmentIntensity = outdoor ? 0.4 : 0.65
  }

  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 100)
  camera.position.set(0, 1.9, 8)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(...asset.fit.target)
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI / 2
  controls.minDistance = 2.4
  controls.rotateSpeed = 0.75

  // Preserve the user's orbit and relative zoom as the studio pane changes size.
  let distance = 8
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 2))
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    const span = Math.max(asset.fit.span, asset.fit.aspectSpan / camera.aspect)
    const fit = (span * 1.16) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.position.sub(controls.target).multiplyScalar(fit / distance).add(controls.target)
    distance = fit
    controls.maxDistance = distance * 2
    controls.update()
  }

  function look(viewId: string) {
    const view = asset.views.find(item => item.id === viewId) ?? asset.views[0]
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - view.elevation, view.yaw).add(controls.target)
    controls.update()
  }

  resize()
  new ResizeObserver(resize).observe(canvas)
  light(false)
  look(new URLSearchParams(location.search).get('view') ?? asset.views[0].id)
  controls.saveState()
  return { scene, camera, renderer, controls, light, look }
}

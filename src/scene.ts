import * as THREE from 'three'
import { CameraRig, modes } from './camera'
import { skyDome, stationView } from './cameraView'
import { advance, heightAt, nearby, route, slide, start, stops, type Point, type Station } from './sceneNavigation'
import { createPlayer } from './character/player'
import { createIsland } from './island'
import { createSea } from './sea'
import { createLandmarks } from './landmarks'
import { createWorldExpansion } from './worldExpansion'
import { createLagoonView } from './lagoonView'

function makeTexture(draw: (ctx: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas')
  surface.width = surface.height = 128
  draw(surface.getContext('2d')!)
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function makeContact() {
  const map = makeTexture(ctx => {
    const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    shade.addColorStop(0, 'rgba(14,39,57,0.55)')
    shade.addColorStop(0.5, 'rgba(14,39,57,0.3)')
    shade.addColorStop(1, 'rgba(14,39,57,0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 128, 128)
  })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.15),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
  shadow.rotation.x = -Math.PI / 2
  return shadow
}

export interface SceneController {
  go: (target: Point) => boolean
  setCollected: (ids: readonly string[]) => void
  setLagoonSolved: (solved: boolean) => void
  pause: (paused: boolean) => void
}

export function mountScene(canvas: HTMLCanvasElement, onNear: (id: Station | null) => void, onMove: (point: Point) => void): SceneController {
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) throw new Error('WebGL tidak tersedia.')
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const shadowCenter = new THREE.Vector3(Infinity, 0, Infinity)
  const scene = new THREE.Scene()
  const sky = skyDome()
  scene.add(sky)
  scene.fog = new THREE.Fog(0xd5f3f7, 55, 140)
  const sun = new THREE.DirectionalLight(0xffdfab, 2.85)
  sun.position.set(-14, 18, 10)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -26, right: 24, top: 20, bottom: -20, near: 1, far: 65 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00018
  sun.shadow.normalBias = 0.022
  sun.shadow.radius = 3.5
  const rim = new THREE.DirectionalLight(0xbdfaff, 1.05)
  rim.position.set(4, 5, -8)
  scene.add(sun.target, sun, rim, new THREE.HemisphereLight(0xfff8ee, 0x83cbd4, 1.65))
  const rig = new CameraRig(), camera = rig.camera
  const island = createIsland(), sea = createSea(), landmarks = createLandmarks(), world = createWorldExpansion()
  const lagoon = createLagoonView()
  const player = createPlayer(), robot = player.root
  const stations = stationView(landmarks.root, camera)
  // The moving player has its own contact shadow, never bake its pose into the scenery.
  robot.traverse(node => { node.castShadow = false })
  const contact = makeContact()
  const destination = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.51, 48),
    new THREE.MeshBasicMaterial({ color: 0xff634e, toneMapped: false }))
  destination.rotation.x = -Math.PI / 2
  scene.add(sea.root, island.root, landmarks.root, world.root, lagoon.root, robot, contact, destination, ...stations.markers)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const keys = new Set<string>()
  let position: Point = start
  let path: Point[] = []
  let heading = 0
  let near: Station | null = null
  let paused = false
  let lagoonSolved = false
  robot.rotation.y = Math.PI
  const select = document.querySelector<HTMLSelectElement>('#camera-mode')!
  select.value = rig.mode
  select.addEventListener('change', () => {
    const mode = modes.find(m => m === select.value)
    if (mode) rig.select(mode, heading)
  })

  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }

  function move(dt: number) {
    const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    const dx = held('d', 'arrowright') - held('a', 'arrowleft')
    const dz = held('s', 'arrowdown') - held('w', 'arrowup')
    const [x, z] = position
    if (dx || dz) {
      const [sx, sz] = rig.drive(dx, -dz, dt)
      position = slide(position, sx, sz)
    } else if (path.length) {
      position = advance(position, path, dt * 5.4)
    }
    const [nx, nz] = position
    const moving = x !== nx || z !== nz
    if (rig.steering && (dx || dz || !moving)) heading = rig.yaw
    else if (moving) {
      heading = Math.atan2(nx - x, z - nz)
      if (rig.steering) {
        const delta = heading - rig.yaw
        rig.turn(Math.atan2(Math.sin(delta), Math.cos(delta)) * (reduced.matches ? 1 : 1 - Math.exp(-5 * dt)), 0)
      }
    }
    const turn = Math.PI - heading - robot.rotation.y
    robot.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (reduced.matches ? 1 : 1 - Math.exp(-14 * dt))
    const ny = heightAt(nx, nz)
    robot.position.set(nx, ny, nz)
    contact.position.set(nx, ny + 0.018, nz)
    destination.visible = path.length > 0
    const id = nearby(position)
    if (near !== id) {
      near = id
      onNear(id)
    }
    return moving
  }

  const ray = new THREE.Raycaster()
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  let pointer: number | null = null, px = 0, py = 0, dragged = false
  canvas.style.touchAction = 'pinch-zoom'
  canvas.addEventListener('pointerdown', event => {
    if (paused || event.button !== 0 || !event.isPrimary) return
    canvas.setPointerCapture(event.pointerId)
    pointer = event.pointerId
    px = event.clientX
    py = event.clientY
    dragged = false
  })
  function drag(event: PointerEvent) {
    if (paused || pointer !== event.pointerId) return
    const dx = event.clientX - px, dy = event.clientY - py
    if (!dragged && Math.hypot(dx, dy) < 6) return
    dragged = true
    px = event.clientX
    py = event.clientY
    if (rig.steering) path = []
    rig.turn(dx * .006, dy * .005)
  }
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('pointerup', event => {
    drag(event)
    if (pointer === event.pointerId) pointer = null
  })
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null
  })
  canvas.addEventListener('click', event => {
    if (paused || event.button !== 0 || (dragged && event.detail > 0)) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left, y = event.clientY - rect.top
    const ndc = new THREE.Vector2(x / rect.width * 2 - 1, 1 - y / rect.height * 2)
    ray.setFromCamera(ndc, camera)
    const id = stations.pick(ray, ndc, rect)
    const hit = ray.ray.intersectPlane(floor, new THREE.Vector3())
    const target: Point | undefined = stops.find(stop => stop.id === id)?.target ?? (hit ? [hit.x, hit.z] : undefined)
    if (!target) return
    go(target)
  })

  function go(target: Point) {
    const next = route(position, target)
    if (!next.length) return false
    path = next
    destination.position.set(target[0], heightAt(target[0], target[1]) + 0.04, target[1])
    canvas.focus({ preventScroll: true })
    return true
  }

  window.addEventListener('keydown', event => {
    if (paused || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.target !== document.body && event.target !== canvas && event.target !== window) return
    const key = event.key.toLowerCase()
    if (key === 'q' && rig.mode === 'shoulder' && !event.repeat) {
      rig.shoulderSide *= -1
      return
    }
    if (key === 'c' && !event.repeat) {
      select.value = modes[(modes.indexOf(rig.mode) + 1) % modes.length]
      select.dispatchEvent(new Event('change', { bubbles: true }))
      event.preventDefault()
      return
    }
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) return
    if (document.activeElement === document.body) canvas.focus({ preventScroll: true })
    keys.add(key)
    path = []
    event.preventDefault()
  })
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()))
  canvas.addEventListener('blur', () => keys.clear())
  window.addEventListener('blur', () => keys.clear())

  let gamepadBlocked = false
  function gamepad() {
    if (gamepadBlocked) return
    try {
      return navigator.getGamepads?.().find(p => p?.connected)
    } catch {
      // Embedded pages may deny gamepad access even when the API exists.
      gamepadBlocked = true
    }
  }
  function stick(value = 0) {
    return Math.sign(value) * Math.max(0, Math.abs(value) - .16) / .84
  }
  let last = performance.now(), time = 0, raf = 0
  function frame(now: number) {
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000)
    last = now
    const moving = move(dt)
    if (!reduced.matches) time += dt
    island.update(time)
    sea.update(time)
    landmarks.update(time)
    lagoon.update(time, lagoonSolved)
    // Resolve LOD from the current view, including on spawn and camera switches.
    rig.update(position, dt, reduced.matches, heightAt(position[0], position[1]))
    position = world.update(time, position, camera.position, dt)
    const py = heightAt(position[0], position[1])
    robot.position.set(position[0], py, position[1])
    contact.position.set(position[0], py + 0.018, position[1])
    player.update(time, moving && !reduced.matches)
    if (rig.mode === 'orbit' && document.hasFocus()) {
      const pad = gamepad()
      if (pad) rig.turn(stick(pad.axes[2]) * dt * 3, stick(pad.axes[3]) * dt * 2)
    }
    sky.position.copy(camera.position)
    // Reuse the environment map between cells instead of redrawing the entire archipelago.
    if (shadowCenter.distanceToSquared(robot.position) > 36) {
      shadowCenter.copy(robot.position)
      sun.target.position.copy(shadowCenter)
      sun.position.set(-14,18,10).add(shadowCenter)
      renderer.shadowMap.needsUpdate = true
    }
    onMove(position)
    stations.update(position, near, Math.max(canvas.clientHeight, 1))
    renderer.render(scene, camera)
    const calls = String(renderer.info.render.calls)
    if (canvas.dataset.calls !== calls) canvas.dataset.calls = calls
    const triangles = String(renderer.info.render.triangles)
    if (canvas.dataset.triangles !== triangles) canvas.dataset.triangles = triangles
    raf = requestAnimationFrame(frame)
  }
  resize()
  new ResizeObserver(() => { if (!paused) resize() }).observe(canvas)
  frame(last)
  return {
    go,
    setCollected: world.setCollected,
    setLagoonSolved(solved) { lagoonSolved = solved },
    pause(value) {
      if (paused === value) return
      paused = value
      if (paused) {
        cancelAnimationFrame(raf)
        keys.clear()
        path = []
      } else {
        resize()
        last = performance.now()
        raf = requestAnimationFrame(frame)
      }
    },
  }
}

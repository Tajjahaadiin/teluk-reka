import * as THREE from 'three'
import { skyDome } from '../cameraView.ts'
import { createPlayer } from '../character/player.ts'
import { signals } from '../expedition.ts'
import { createIsland } from '../island.ts'
import { createLagoonView } from '../lagoonView.ts'
import { createLandmarks } from '../landmarks.ts'
import { heightAt } from '../sceneNavigation.ts'
import { createSea } from '../sea.ts'
import { createWorldExpansion } from '../worldExpansion.ts'
import { createCampaign } from './campaign.ts'
import { createEffects } from './effects.ts'
import { createHud } from './hud.ts'
import { bindInput } from './input.ts'
import { createMotor } from './motor.ts'
import { createMotions } from './motions.ts'
import { createOcclusion } from './occlusion.ts'
import { createRig } from './rig.ts'
import { mountTraining } from './training.ts'

const canvas = document.getElementById('world') as HTMLCanvasElement
const pauseDialog = document.getElementById('pause') as HTMLElement
const resumeButton = document.getElementById('resume') as HTMLButtonElement
const resetButton = document.getElementById('reset') as HTMLButtonElement
const reticle = document.getElementById('reticle') as HTMLElement
const cameraModeLabel = document.getElementById('camera-mode')

const context = canvas.getContext('webgl2', { antialias: true })
if (!context) throw new Error('WebGL tidak tersedia.')
const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.08
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.shadowMap.autoUpdate = false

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

const island = createIsland()
const sea = createSea()
const landmarks = createLandmarks()
const world = createWorldExpansion()
const lagoon = createLagoonView()
scene.add(sea.root, island.root, landmarks.root, world.root, lagoon.root)

// Cut away palms and foliage that block the camera-to-player view; ground stays solid.
const groundMesh = island.root.children[0]
const occlusion = createOcclusion(scene, {
  skip: mesh => mesh === groundMesh,
  radius: 1.3,
})

// Adventure has no collection loop: keep all signal capsules hidden.
world.setCollected(signals.map(signal => signal.id))

// Campaign simulation and presentation share one state.
const campaign = createCampaign()
const hud = createHud()
const effects = createEffects()
scene.add(effects.root)

// The world expansion module may expose a stage hook; use it when available.
type StageAware = { setAdventureStage?: (stage: number) => void }
const stageWorld = world as StageAware
const hasStageHook = typeof stageWorld.setAdventureStage === 'function'

const rig = createRig()
const camera = rig.camera

function syncCameraMode() {
  if (cameraModeLabel) cameraModeLabel.textContent = rig.mode === 'follow' ? 'Kamera: Ikuti' : 'Kamera: Orbit'
  canvas.dataset.mode = rig.mode
}

function makeContact() {
  const surface = document.createElement('canvas')
  surface.width = surface.height = 128
  const ctx = surface.getContext('2d')!
  const shade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  shade.addColorStop(0, 'rgba(14,39,57,0.55)')
  shade.addColorStop(0.5, 'rgba(14,39,57,0.3)')
  shade.addColorStop(1, 'rgba(14,39,57,0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 128, 128)
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.15),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  return shadow
}

const player = createPlayer()
const wrapper = new THREE.Group()
wrapper.name = 'AdventurePlayer'
wrapper.add(player.root)
// The moving player has its own contact shadow, never bake its pose into the scenery.
player.root.traverse(node => { node.castShadow = false })
const contact = makeContact()
scene.add(wrapper, contact)
const motions = createMotions(player)

const motor = createMotor()
const state = motor.state
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

const shadowCenter = new THREE.Vector3(Infinity, 0, Infinity)
let paused = false
let time = 0
let last = performance.now()
let raf = 0
let prevJump = false
let prevDodge = false

function playAction(name: string) {
  canvas.dataset.action = name
  if (name) motions.play(name)
}

function setPaused(value: boolean) {
  if (paused === value) return
  paused = value
  pauseDialog.hidden = !paused
  if (paused) {
    resumeButton.focus({ preventScroll: true })
  } else {
    last = performance.now()
    canvas.focus({ preventScroll: true })
  }
}

function restartCampaign() {
  if (!window.confirm('Mulai lagi dari dermaga? Progres Adventure akan dihapus.')) return
  campaign.reset()
  window.location.reload()
}

const input = bindInput(
  canvas,
  (dx, dy) => rig.turn(dx, dy),
  () => rig.swap(),
  value => setPaused(value),
  delta => rig.zoom(delta),
)

resumeButton.addEventListener('click', () => {
  input.resume()
  setPaused(false)
})

resetButton.addEventListener('click', restartCampaign)

mountTraining(name => {
  if (!name) {
    canvas.dataset.action = ''
    return
  }
  playAction(name)
})

const RECENTER_SENSITIVITY = 0.0024
const SPRINT_FOV = 6
// A left click that travels further than this is an orbit drag, not a tool pulse.
const CLICK_DRAG_SLOP = 7
let fovBlend = 0
let pressX = 0
let pressY = 0
let pressDragged = false

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  pressX = event.clientX
  pressY = event.clientY
  pressDragged = false
})
canvas.addEventListener('pointermove', event => {
  if (event.buttons === 0) return
  if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > CLICK_DRAG_SLOP) pressDragged = true
})
canvas.addEventListener('pointerup', event => {
  if (event.button !== 0) return
  const dragged = pressDragged || Math.hypot(event.clientX - pressX, event.clientY - pressY) > CLICK_DRAG_SLOP
  pressDragged = false
  if (dragged || paused) return
  campaign.act('fire')
})

window.addEventListener('keydown', (e: KeyboardEvent) => {
  const typing = e.target instanceof HTMLElement &&
    (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)
  if (!typing && !e.repeat) {
    if (e.code === 'KeyE') {
      if (!paused) campaign.act('interact')
      return
    }
    if (e.code === 'KeyF') {
      if (!paused) campaign.act('scan')
      return
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (paused || e.target instanceof HTMLButtonElement) return
      if (campaign.state.finished) restartCampaign()
      else campaign.act('fire')
      return
    }
  }
  if (e.repeat) return
  if (e.code === 'KeyC') {
    rig.toggleMode()
    syncCameraMode()
  } else if (e.code === 'KeyR') {
    // Recenter the orbit yaw behind the player's facing direction.
    const delta = Math.atan2(Math.sin(state.heading - rig.yaw), Math.cos(state.heading - rig.yaw))
    rig.turn(delta / RECENTER_SENSITIVITY, 0)
  }
}, true)

syncCameraMode()
canvas.dataset.action = ''

function resize() {
  const width = Math.max(1, canvas.clientWidth)
  const height = Math.max(1, canvas.clientHeight)
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}

function updateCanvasState(calls: number) {
  const data = canvas.dataset
  data.x = String(Number(state.x.toFixed(3)))
  data.y = String(Number(state.y.toFixed(3)))
  data.z = String(Number(state.z.toFixed(3)))
  data.aim = String(state.aiming)
  data.dodge = String(state.dodging)
  data.calls = String(calls)
  data.mode = rig.mode
  data.stage = String(campaign.state.stage)
  data.danger = campaign.state.danger
  reticle.hidden = !state.aiming
}

let lastStage = -1
let lastFinished = false

function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, now - last) / 1000)
  last = now

  if (!paused) {
    const controls = input.read()
    const jumpEdge = !!controls.jump && !prevJump
    const dodgeEdge = !!controls.dodge && !prevDodge
    prevJump = !!controls.jump
    prevDodge = !!controls.dodge

    const beforeX = state.x
    const beforeZ = state.z
    const beforeGrounded = state.grounded

    motor.step(dt, controls, rig.yaw)
    time += reduced.matches ? 0 : dt

    // The campaign sees the resolved player position after movement.
    campaign.step(dt, state.x, state.z, state.dodging)
    const stage = campaign.state.stage
    if (stage !== lastStage) {
      lastStage = stage
      if (hasStageHook) stageWorld.setAdventureStage?.(stage)
      if (stage >= 5) lagoon.update(time, true)
      const finished = campaign.state.finished
      if (finished && !lastFinished) {
        playAction('power360')
      }
      lastFinished = finished
    }

    island.update(time)
    sea.update(time)
    landmarks.update(time)
    lagoon.update(time, stage >= 5)
    const [x, z] = world.update(time, [state.x, state.z], camera.position, dt)
    if (x !== state.x || z !== state.z) {
      state.x = x
      state.z = z
    }
    rig.update(dt, state)
    // Smooth sprint FOV kick layered on top of the rig's follow/aim FOV.
    const sprinting = state.grounded && state.speed > 5.2 && !state.aiming && controls.sprint
    fovBlend += ((sprinting ? 1 : 0) - fovBlend) * (1 - Math.exp(-6 * dt))
    if (fovBlend > 1e-4) {
      camera.fov += fovBlend * SPRINT_FOV
      camera.updateProjectionMatrix()
    }

    // Real planar displacement after motor substeps and NPC corrections.
    const dx = state.x - beforeX
    const dz = state.z - beforeZ
    const distance = Math.hypot(dx, dz)
    const heading = state.heading
    const sinHeading = Math.sin(heading)
    const cosHeading = Math.cos(heading)
    const localRightRaw = dx * cosHeading + dz * sinHeading
    const localForwardRaw = dx * sinHeading - dz * cosHeading
    const reference = dt * 4.4
    const scale = dt > 0
      ? (distance > reference ? 1 / Math.max(distance, 1e-6) : 1 / Math.max(reference, 1e-6))
      : 0
    const localRight = THREE.MathUtils.clamp(localRightRaw * scale, -1, 1)
    const localForward = THREE.MathUtils.clamp(localForwardRaw * scale, -1, 1)
    const realSpeed = dt > 0 ? distance / dt : 0

    if (dodgeEdge && state.dodging) {
      playAction(controls.right > 0.15 ? 'rightRoll' : controls.right < -0.15 ? 'leftRoll' : 'roll')
    }
    if (jumpEdge && beforeGrounded && !state.grounded) {
      if (controls.forward < -0.15) playAction('backflip')
      else if (controls.sprint) playAction('power360')
    }

    wrapper.rotation.set(0, Math.PI - heading, 0)
    wrapper.position.set(state.x, state.y, state.z)
    motions.update(dt, realSpeed, localRight, localForward, state.grounded, reduced.matches)
    contact.position.set(state.x, heightAt(state.x, state.z) + 0.018, state.z)
  }

  // Campaign presentation follows the simulation, including while paused.
  const campaignState = campaign.state
  effects.update(campaignState, time, state.x, state.y, state.z)
  hud.update(campaignState, camera, state.x, state.z)

  sky.position.copy(camera.position)
  // Reuse the shadow map between cells instead of redrawing the whole archipelago.
  if (shadowCenter.distanceToSquared(wrapper.position) > 36) {
    shadowCenter.copy(wrapper.position)
    sun.target.position.copy(shadowCenter)
    sun.position.set(-14, 18, 10).add(shadowCenter)
    renderer.shadowMap.needsUpdate = true
  }

  occlusion.update(camera, wrapper.position)
  renderer.render(scene, camera)
  updateCanvasState(renderer.info.render.calls)
  raf = requestAnimationFrame(frame)
}

canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  cancelAnimationFrame(raf)
  reticle.hidden = true
})
canvas.addEventListener('webglcontextrestored', () => {
  last = performance.now()
  raf = requestAnimationFrame(frame)
})

resize()
new ResizeObserver(() => resize()).observe(canvas)
frame(last)

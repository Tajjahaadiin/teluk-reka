import * as THREE from 'three'
import { createMotions } from '../adventure/motions.ts'
import { skyDome } from '../cameraView.ts'
import { createPlayer } from '../character/player.ts'
import { arenaHeight, clampToArena, createArenaMesh } from './arena.ts'
import { createArenaMotor } from './arenaMotor.ts'
import { createArenaRig } from './arenaRig.ts'
import { BOSS_ROSTER } from './bosses.ts'
import { createCameraFx } from './cameraFx.ts'
import { bindCombatInput } from './combatInput.ts'
import { createCombatEngine } from './engine.ts'
import { createHeldWeapon } from './heldWeapon.ts'
import { createCombatHud } from './hud.ts'
import { createSfx } from './sfx.ts'
import { SPIN_SKILL, WEAPONS, type CombatEvent, type WeaponId } from './types.ts'
import { createCombatVfx } from './vfx.ts'
import { createWearableController } from './wearables.ts'
import { createBossWorld } from './world.ts'

const canvas = document.getElementById('world') as HTMLCanvasElement
const pauseDialog = document.getElementById('pause') as HTMLElement
const resumeButton = document.getElementById('resume') as HTMLButtonElement | null
const resetButton = document.getElementById('reset') as HTMLButtonElement | null
const mainMenuPauseBtn = document.getElementById('btn-main-menu') as HTMLButtonElement | null
const bootLoaderEl = document.getElementById('boot-loader') as HTMLElement | null
const bootBarFillEl = document.getElementById('boot-bar-fill') as HTMLElement | null
const bootStatusEl = document.getElementById('boot-status') as HTMLElement | null
const mainMenuEl = document.getElementById('main-menu') as HTMLElement | null
const menuProgressEl = document.getElementById('menu-progress') as HTMLElement | null
const menuProgressFillEl = document.getElementById('menu-progress-fill') as HTMLElement | null
const menuBtnPlay = document.getElementById('menu-btn-play') as HTMLButtonElement | null
const menuBtnMaps = document.getElementById('menu-btn-maps') as HTMLButtonElement | null
const menuBtnWardrobe = document.getElementById('menu-btn-wardrobe') as HTMLButtonElement | null
const menuBtnAudio = document.getElementById('menu-btn-audio') as HTMLButtonElement | null
const reticle = document.getElementById('reticle') as HTMLElement
const cameraModeLabel = document.getElementById('camera-mode')

function setBootProgress(ratio: number, statusText: string) {
  if (bootBarFillEl) bootBarFillEl.style.transform = `scaleX(${Math.max(0.08, Math.min(1, ratio)).toFixed(3)})`
  if (bootStatusEl) bootStatusEl.textContent = statusText
}
setBootProgress(0.28, 'Menginisialisasi WebGL & Arena 3D...')

const context = canvas.getContext('webgl2', { antialias: true })
if (!context) throw new Error('WebGL tidak tersedia.')
const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.08
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const scene = new THREE.Scene()
const sky = skyDome()
scene.add(sky)
const fog = new THREE.Fog(0xcff2f8, 48, 155)
scene.fog = fog

const sun = new THREE.DirectionalLight(0xffe2b0, 2.8)
sun.position.set(-14, 22, 12)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 72 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.0002
sun.shadow.normalBias = 0.02
sun.shadow.radius = 3.0
const rim = new THREE.DirectionalLight(0xbdfaff, 0.9)
rim.position.set(8, 7, -12)
const hemi = new THREE.HemisphereLight(0xfff8ee, 0x67b8c4, 1.55)
scene.add(sun.target, sun, rim, hemi)

const arena = createArenaMesh()
const engine = createCombatEngine()
const world = createBossWorld()
const vfx = createCombatVfx()
const sfx = createSfx()
scene.add(arena.root, world.root, vfx.root)

const rig = createArenaRig()
const camera = rig.camera
const cameraFx = createCameraFx()

function syncCameraMode() {
  if (cameraModeLabel) {
    const modeText = rig.mode === 'follow' ? 'IKUTI' : 'BEBAS'
    cameraModeLabel.textContent = rig.lockOn ? `${modeText} · LOCK` : modeText
  }
  canvas.dataset.mode = rig.mode
}

function makeContactShadow() {
  const surface = document.createElement('canvas')
  surface.width = surface.height = 128
  const ctx = surface.getContext('2d')!
  const shade = ctx.createRadialGradient(64, 64, 6, 64, 64, 62)
  shade.addColorStop(0, 'rgba(12,34,48,0.38)')
  shade.addColorStop(0.55, 'rgba(12,34,48,0.16)')
  shade.addColorStop(1, 'rgba(12,34,48,0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 128, 128)
  const map = new THREE.CanvasTexture(surface)
  map.colorSpace = THREE.SRGBColorSpace
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.96),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  return shadow
}

const player = createPlayer()
const wrapper = new THREE.Group()
wrapper.name = 'CombatPlayer'
wrapper.add(player.root)
player.root.traverse(node => { node.castShadow = false })
const contact = makeContactShadow()
scene.add(wrapper, contact)

const motions = createMotions(player)
const heldWeapon = createHeldWeapon(player.root)
const wearables = createWearableController(player.root)
heldWeapon.setWeapon(engine.state.equippedWeapon)
heldWeapon.setWeaponSkins(engine.state.equippedWeaponSkins)
wearables.sync(engine.state.equippedCosmetics)

const motor = createArenaMotor(0, 12)
const state = motor.state
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

let paused = false
let inMainMenu = Boolean(mainMenuEl)
let wardrobeYaw = -0.28
let wardrobeDragging = false
let wardrobeLastX = 0
let time = 0
let last = performance.now()
let raf = 0
let prevJump = false
let prevDodge = false
let hitStopTimer = 0
let attackBufferTimer = 0
let attackBufferShift = false
let pendingEscapeStyle: 'forward' | 'back' | 'left' | 'right' | 'escape' | null = null
let prevBossState = engine.state.boss.state

const tmpPos = new THREE.Vector3()
const bossLockTarget = { x: 0, y: 1.4, z: -10 }

function loadCurrentMap(showIntro = true) {
  const cfg = engine.state.boss.config
  world.loadBoss(cfg)
  arena.setTheme(cfg.accentColor, engine.state.boss.phase === 2, cfg.mapIndex + 1)
  vfx.clear()
  motor.reset(0, 12)
  rig.reset()
  rig.yaw = 0
  cameraFx.reset()
  hitStopTimer = 0
  attackBufferTimer = 0
  prevBossState = engine.state.boss.state
  heldWeapon.setWeapon(engine.state.equippedWeapon)
  if (showIntro) {
    hud.showBanner(cfg.name.toUpperCase(), cfg.title, 'intro')
  }
  syncCameraMode()
}

function handleEvents(events: readonly CombatEvent[]) {
  for (const ev of events) {
    vfx.emit(ev)
    sfx.play(ev)
    if (ev.type === 'hit') {
      tmpPos.set(ev.x, ev.y + 0.9, ev.z)
      hud.spawnDamageNumber(tmpPos, camera, ev.damage, ev.crit, false, ev.execution ? { execution: true } : undefined)
      cameraFx.addShake(ev.execution ? 0.42 : ev.crit ? 0.28 : 0.14)
      cameraFx.addFovKick(ev.execution ? -3.2 : ev.crit ? -2.2 : -1.0)
    } else if (ev.type === 'muzzle') {
      cameraFx.addShake(ev.charged ? 0.2 : 0.11)
      cameraFx.addFovKick(ev.charged ? 2.2 : 1.4)
    } else if (ev.type === 'staggerBreak') {
      cameraFx.addShake(0.36)
      cameraFx.addFovKick(-2.4)
      hud.showBanner('⚡ STAGGER BREAK!', `${ev.bossName} lumpuh! Hajar untuk EXECUTION 2.5×!`, 'victory')
    } else if (ev.type === 'rangedDeflect') {
      tmpPos.set(ev.x, ev.y + 0.9, ev.z)
      hud.spawnDamageNumber(tmpPos, camera, ev.damage, false, false, { label: `TERTANGKIS -${ev.damage}` })
    } else if (ev.type === 'rangedShieldBreak') {
      cameraFx.addShake(0.3)
      cameraFx.addFovKick(-2.0)
      hud.showBanner('💥 PERISAI PECAH!', `${ev.bossName} terbuka! +25 Stagger!`, 'victory')
    } else if (ev.type === 'shockwave') {
      cameraFx.addShake(0.32)
    } else if (ev.type === 'enrage') {
      cameraFx.addShake(0.46)
      arena.setTheme(engine.state.boss.config.accentColor, true, engine.state.boss.config.mapIndex + 1)
      hud.showBanner('PHASE-2 AKTIF!', `${ev.bossName} memasuki Phase-2!`, 'enrage')
    } else if (ev.type === 'cameraFx') {
      if (ev.fx.shake) cameraFx.addShake(ev.fx.shake, ev.fx.axisBias ?? 'radial')
      if (ev.fx.fovKick) cameraFx.addFovKick(ev.fx.fovKick)
      if (ev.fx.verticalDip) cameraFx.addVerticalDip(ev.fx.verticalDip)
      if (ev.fx.hitStopMs) hitStopTimer = Math.max(hitStopTimer, ev.fx.hitStopMs / 1000)
    } else if (ev.type === 'bossSkill') {
      cameraFx.addShake(0.16)
      hud.showBossSkill(ev.skillName, ev.color)
    } else if (ev.type === 'perfectDodge') {
      cameraFx.addFovKick(2.2)
      hud.showBanner('PERFECT DODGE!', '+20 Stamina', 'intro')
    } else if (ev.type === 'shieldBlock') {
      cameraFx.addShake(0.18)
    } else if (ev.type === 'perfectParry') {
      hitStopTimer = Math.max(hitStopTimer, 0.055)
      cameraFx.addShake(0.32)
      cameraFx.addFovKick(-2.4)
      hud.showBanner('⚡ PERFECT PARRY!', '0 DMG · +25 Stamina · Counter!', 'victory')
    } else if (ev.type === 'playerHit') {
      cameraFx.addShake(0.42)
      hud.flashPlayerHit()
      tmpPos.set(ev.x, ev.y + 1.5, ev.z)
      hud.spawnDamageNumber(tmpPos, camera, ev.damage, false)
    } else if (ev.type === 'heal') {
      tmpPos.set(ev.x, ev.y + 1.5, ev.z)
      hud.spawnDamageNumber(tmpPos, camera, ev.amount, false, true)
    } else if (ev.type === 'victory') {
      input.exitLock()
      motions.play('arise')
      hud.showBanner('WILAYAH DIREBUT!', `${ev.bossName} berhasil ditaklukkan!`, 'victory')
    } else if (ev.type === 'defeat') {
      input.exitLock()
      hud.showBanner('KAMU TUMBANG', 'Bangkit dan coba lagi!', 'defeat')
    }
  }
}

/**
 * Computes attack direction with soft target magnetism:
 * - Locked-on or melee within soft range -> snaps smoothly toward the Boss
 * - Otherwise -> fires/swings along camera yaw so attacks always go where you look!
 */
function resolveAttackDirection(): [number, number] {
  const boss = engine.state.boss
  const weapon = WEAPONS[engine.state.equippedWeapon]
  if (boss.state !== 'dead') {
    const dx = boss.x - state.x
    const dz = boss.z - state.z
    const dist = Math.hypot(dx, dz)
    const softMagnetRange = weapon.ranged ? 0 : weapon.range + boss.config.radius + 2.2
    if (rig.lockOn || (dist > 0.1 && dist <= softMagnetRange)) {
      const len = dist || 1
      return [dx / len, dz / len]
    }
  }
  return [Math.sin(rig.yaw), -Math.cos(rig.yaw)]
}

function executePrimaryAttack(shiftHeld: boolean): boolean {
  if (paused || hud.isMapModalOpen() || hud.isWardrobeOpen() || engine.state.status !== 'fighting') return false
  if (shiftHeld && engine.state.equippedWeapon !== 'pulse_blaster') {
    return triggerSpinSkill()
  }
  const [dirX, dirZ] = resolveAttackDirection()
  const res = engine.performAttack(state.x, state.y, state.z, dirX, dirZ)
  if (!res.performed) {
    if (res.events.length > 0) handleEvents(res.events)
    return false
  }

  // Turn character immediately toward attack direction
  state.heading = Math.atan2(dirX, -dirZ)

  // Crisp melee forward micro-lunge (finisher lunges slightly farther)
  const weapon = WEAPONS[engine.state.equippedWeapon]
  if (!weapon.ranged) {
    const boss = engine.state.boss
    const distToBoss = Math.hypot(boss.x - state.x, boss.z - state.z)
    const minStop = boss.config.radius + 0.95
    const desiredStep = res.anim === 'combo' ? 0.62 : 0.34
    const step = boss.state !== 'dead' ? Math.max(0, Math.min(desiredStep, distToBoss - minStop)) : desiredStep
    if (step > 0.02) {
      const [nx, nz] = clampToArena(state.x + dirX * step, state.z + dirZ * step)
      state.x = nx
      state.z = nz
      state.y = arenaHeight(nx, nz)
    }
  }

  const prevStep = (engine.state.comboStep === 0 ? 2 : engine.state.comboStep - 1) as 0 | 1 | 2
  const weaponId = engine.state.equippedWeapon
  const customAnim =
    weaponId === 'pulse_blaster'
      ? 'blasterShoot'
      : weaponId === 'pulse_spear'
        ? (prevStep === 0 ? 'spearSweep' : prevStep === 1 ? 'spearThrust' : 'spearSlam')
        : (prevStep === 0 ? 'punch' : prevStep === 1 ? 'attack' : 'fistsUppercut')
  motions.play(customAnim)
  heldWeapon.triggerSwing(weaponId, prevStep, false)
  sfx.play({ type: 'swing', comboStep: engine.state.comboStep })
  if (res.hitStop > 0) hitStopTimer = Math.max(hitStopTimer, res.hitStop)
  handleEvents(res.events)
  return true
}

function queuePrimaryAttack(shiftHeld: boolean) {
  if (!executePrimaryAttack(shiftHeld)) {
    attackBufferTimer = 0.18
    attackBufferShift = shiftHeld
  }
}

function triggerSpinSkill(): boolean {
  if (paused || hud.isMapModalOpen() || hud.isWardrobeOpen() || engine.state.status !== 'fighting') return false
  const res = engine.performSpin(state.x, state.y, state.z)
  if (!res.performed) return false
  motions.play('power360')
  heldWeapon.triggerSwing(engine.state.equippedWeapon, 2, true)
  sfx.play({ type: 'spin' })
  cameraFx.addShake(0.24)
  cameraFx.addFovKick(2.4)
  if (res.hitStop > 0) hitStopTimer = Math.max(hitStopTimer, res.hitStop)
  handleEvents(res.events)
  return true
}

const hud = createCombatHud({
  onEquipWeapon: weapon => {
    engine.equipWeapon(weapon)
    heldWeapon.setWeapon(weapon)
  },
  onTriggerSpin: () => triggerSpinSkill(),
  onHeal: () => handleEvents(engine.heal(state.x, state.y, state.z)),
  onToggleLockOn: () => {
    rig.toggleLockOn()
    syncCameraMode()
  },
  onToggleMute: () => {
    sfx.toggleMute()
  },
  onSelectMap: mapIndex => {
    exitMainMenu()
    engine.selectMap(mapIndex)
    hud.setMapModalOpen(false)
    input.resume()
    setPaused(false)
    loadCurrentMap(true)
    canvas.focus({ preventScroll: true })
  },
  onUnlockAllMaps: () => {
    engine.state.unlockedMaps = BOSS_ROSTER.length
    engine.save()
  },
  onEquipCosmetic: id => {
    engine.equipCosmetic(id)
    wearables.sync(engine.state.equippedCosmetics)
  },
  onUnequipAllCosmetics: () => {
    engine.unequipAllCosmetics()
    wearables.sync(engine.state.equippedCosmetics)
  },
  onEquipWeaponSkin: id => {
    engine.equipWeaponSkin(id)
    heldWeapon.setWeaponSkins(engine.state.equippedWeaponSkins)
  },
  onUnequipAllWeaponSkins: () => {
    engine.unequipAllWeaponSkins()
    heldWeapon.setWeaponSkins(engine.state.equippedWeaponSkins)
  },
  onWardrobeChange: open => {
    if (open) {
      input.exitLock()
      wardrobeYaw = -0.28
      if (inMainMenu && mainMenuEl) mainMenuEl.hidden = true
    } else {
      wardrobeDragging = false
      if (inMainMenu && mainMenuEl) mainMenuEl.hidden = false
    }
  },
  onRetry: () => {
    engine.selectMap(engine.state.mapIndex)
    input.resume()
    setPaused(false)
    loadCurrentMap(true)
    canvas.focus({ preventScroll: true })
  },
  onNextMap: () => {
    const nextIdx = Math.min(BOSS_ROSTER.length - 1, engine.state.mapIndex + 1)
    engine.selectMap(nextIdx)
    input.resume()
    setPaused(false)
    loadCurrentMap(true)
    canvas.focus({ preventScroll: true })
  },
})

function syncMainMenuUi() {
  if (!menuProgressEl || !menuBtnPlay) return
  const cleared = engine.state.clearedMaps.length
  const relics = engine.state.unlockedRelics.length
  const nextMap = Math.min(BOSS_ROSTER.length, engine.state.unlockedMaps)
  menuProgressEl.textContent = `✓ ${cleared}/${BOSS_ROSTER.length} Wilayah Direbut · ${relics} Relic Aktif`
  if (menuProgressFillEl) {
    menuProgressFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, cleared / BOSS_ROSTER.length)).toFixed(4)})`
  }
  menuBtnPlay.textContent = cleared > 0 ? `⚔ Lanjutkan — Map ${nextMap}` : '⚔ Mulai Duel — Map 1'
  if (menuBtnAudio) {
    menuBtnAudio.textContent = sfx.muted ? '🔇 Audio: Mati' : '🔊 Audio: Aktif'
  }
}

function enterMainMenu() {
  if (!mainMenuEl) return
  inMainMenu = true
  paused = false
  pauseDialog.hidden = true
  hud.setMapModalOpen(false)
  input.exitLock()
  document.body.classList.add('on-main-menu')
  mainMenuEl.hidden = false
  syncMainMenuUi()
}

function exitMainMenu() {
  if (!inMainMenu) return
  inMainMenu = false
  document.body.classList.remove('on-main-menu')
  if (mainMenuEl) mainMenuEl.hidden = true
  last = performance.now()
}

menuBtnPlay?.addEventListener('click', () => {
  const startIdx = Math.min(BOSS_ROSTER.length - 1, Math.max(0, engine.state.unlockedMaps - 1))
  engine.selectMap(startIdx)
  exitMainMenu()
  input.resume()
  setPaused(false)
  loadCurrentMap(true)
  canvas.focus({ preventScroll: true })
})

menuBtnMaps?.addEventListener('click', () => {
  hud.setMapModalOpen(true)
})

menuBtnWardrobe?.addEventListener('click', () => {
  hud.setWardrobeOpen(true)
})

window.addEventListener('pointerdown', e => {
  if (!hud.isWardrobeOpen()) return
  const target = e.target as HTMLElement | null
  if (target?.closest('.wardrobe-panel, .wardrobe-right-controls')) return
  wardrobeDragging = true
  wardrobeLastX = e.clientX
})

window.addEventListener('pointermove', e => {
  if (!wardrobeDragging || !hud.isWardrobeOpen()) return
  const dx = e.clientX - wardrobeLastX
  wardrobeLastX = e.clientX
  wardrobeYaw += dx * 0.01
})

window.addEventListener('pointerup', () => {
  wardrobeDragging = false
})

menuBtnAudio?.addEventListener('click', () => {
  sfx.toggleMute()
  syncMainMenuUi()
})

mainMenuPauseBtn?.addEventListener('click', () => {
  input.resume()
  setPaused(false)
  enterMainMenu()
})

function setPaused(value: boolean) {
  if (paused === value) return
  paused = value
  pauseDialog.hidden = !paused
  if (paused) {
    hud.setMapModalOpen(false)
    hud.setWardrobeOpen(false)
    input.exitLock()
    resumeButton?.focus({ preventScroll: true })
  } else {
    last = performance.now()
    canvas.focus({ preventScroll: true })
  }
}

const input = bindCombatInput(canvas, {
  onTurn: (dx, dy) => rig.turn(dx, dy),
  onZoom: delta => rig.zoom(delta),
  onSwapShoulder: () => rig.swap(),
  onToggleLockOn: () => {
    rig.toggleLockOn()
    syncCameraMode()
  },
  onAttackPress: shiftHeld => queuePrimaryAttack(shiftHeld),
  onShieldPress: () => {
    if (!paused && !hud.isMapModalOpen() && !hud.isWardrobeOpen() && engine.state.status === 'fighting') {
      engine.startShield()
      motions.play('shieldGuard')
    }
  },
  onDoubleTapDash: dir => {
    pendingEscapeStyle = dir
  },
  onPause: value => {
    if (value && hud.isWardrobeOpen()) {
      hud.setWardrobeOpen(false)
      input.resume()
      return
    }
    if (value && hud.isMapModalOpen()) {
      hud.setMapModalOpen(false)
      input.resume()
      return
    }
    if (value && (inMainMenu || engine.state.status !== 'fighting')) {
      input.resume()
      return
    }
    setPaused(value)
  },
  onPointerLockChange: locked => {
    hud.setPointerLocked(locked, !inMainMenu && engine.state.status === 'fighting' && !paused && !hud.isMapModalOpen() && !hud.isWardrobeOpen())
  },
  isUiOpen: () => inMainMenu || hud.isMapModalOpen() || hud.isWardrobeOpen() || engine.state.status !== 'fighting',
})

resumeButton?.addEventListener('click', () => {
  input.resume()
  setPaused(false)
})

resetButton?.addEventListener('click', () => {
  engine.resetProgress()
  wearables.sync(engine.state.equippedCosmetics)
  heldWeapon.setWeaponSkins(engine.state.equippedWeaponSkins)
  loadCurrentMap(true)
  input.resume()
  setPaused(false)
})

const weaponByDigit: Record<string, WeaponId> = {
  Digit1: 'fists',
  Digit2: 'pulse_spear',
  Digit3: 'pulse_blaster',
}

window.addEventListener('keydown', e => {
  if (e.repeat || paused) return

  if (inMainMenu) {
    if (e.code === 'KeyN') {
      e.preventDefault()
      hud.setMapModalOpen(!hud.isMapModalOpen())
    } else if (e.code === 'KeyL') {
      e.preventDefault()
      hud.setWardrobeOpen(!hud.isWardrobeOpen())
    }
    return
  }

  if (e.code === 'KeyL') {
    e.preventDefault()
    const next = !hud.isWardrobeOpen()
    if (next) input.exitLock()
    hud.setWardrobeOpen(next)
    return
  }

  if (e.code === 'KeyN') {
    e.preventDefault()
    const next = !hud.isMapModalOpen()
    if (next) input.exitLock()
    hud.setMapModalOpen(next)
    return
  }

  if (hud.isMapModalOpen() || hud.isWardrobeOpen()) return

  if (e.code === 'KeyC') {
    rig.toggleMode()
    syncCameraMode()
    return
  }
  if (e.code === 'KeyT') {
    rig.toggleLockOn()
    syncCameraMode()
    return
  }
  if (e.code === 'KeyM') {
    sfx.toggleMute()
    return
  }
  if (e.code === 'KeyE') {
    handleEvents(engine.heal(state.x, state.y, state.z))
    return
  }
  if (e.code === 'KeyV') {
    triggerSpinSkill()
    return
  }
  if (e.code === 'KeyF') {
    queuePrimaryAttack(e.shiftKey)
    return
  }
  if (e.code in weaponByDigit) {
    const w = weaponByDigit[e.code]
    engine.equipWeapon(w)
    heldWeapon.setWeapon(w)
    return
  }
  if (e.code === 'Enter' && engine.state.status !== 'fighting') {
    if (engine.state.status === 'victory' && engine.state.mapIndex < BOSS_ROSTER.length - 1) {
      engine.selectMap(engine.state.mapIndex + 1)
    } else {
      engine.selectMap(engine.state.mapIndex)
    }
    loadCurrentMap(true)
  }
})

function resize() {
  const width = innerWidth
  const height = innerHeight
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, false)
}
addEventListener('resize', resize)
resize()
setBootProgress(0.68, 'Menyiapkan 14 Bos Cyborg & Shader...')
const requestedMap = Number(new URLSearchParams(location.search).get('map'))
const hasDirectMap = Number.isInteger(requestedMap) && requestedMap >= 1 && requestedMap <= BOSS_ROSTER.length
if (hasDirectMap) {
  engine.state.unlockedMaps = Math.max(engine.state.unlockedMaps, requestedMap)
  engine.selectMap(requestedMap - 1)
  exitMainMenu()
}
loadCurrentMap(hasDirectMap)
syncMainMenuUi()
setBootProgress(1.0, 'Siap bertarung!')
if (bootLoaderEl) {
  setTimeout(() => {
    bootLoaderEl.classList.add('done')
    if (inMainMenu && mainMenuEl) mainMenuEl.hidden = false
  }, 380)
} else if (inMainMenu && mainMenuEl) {
  mainMenuEl.hidden = false
}

function buildHudSnapshot(shielding: boolean, parryActive: boolean) {
  return {
    hp: engine.state.hp,
    maxHp: engine.state.maxHp,
    stamina: engine.state.stamina,
    maxStamina: engine.state.maxStamina,
    potions: engine.state.potions,
    maxPotions: engine.state.maxPotions,
    blasterAmmo: engine.state.blasterAmmo,
    maxBlasterAmmo: engine.state.maxBlasterAmmo,
    equippedWeapon: engine.state.equippedWeapon,
    spinCooldown: engine.state.spinCooldown,
    spinMaxCooldown: SPIN_SKILL.cooldown,
    comboStep: engine.state.comboStep,
    comboTimer: engine.state.comboTimer,
    status: engine.state.status,
    elapsedTime: engine.state.elapsedTime,
    mapIndex: engine.state.mapIndex,
    unlockedMaps: engine.state.unlockedMaps,
    clearedMaps: engine.state.clearedMaps,
    bestTimes: engine.state.bestTimes,
    boss: engine.state.boss,
    lockOn: rig.lockOn,
    muted: sfx.muted,
    shielding,
    parryActive,
    bestRanks: engine.state.bestRanks,
    lastRank: engine.state.lastRank,
    unlockedRelics: engine.state.unlockedRelics,
    equippedCosmetics: engine.state.equippedCosmetics,
    cosmeticBuffs: engine.getCosmeticBuffs(),
    unlockedWeaponSkins: engine.state.unlockedWeaponSkins,
    equippedWeaponSkins: engine.state.equippedWeaponSkins,
    lastDroppedWeaponSkin: engine.state.lastDroppedWeaponSkin,
    duelStats: engine.state.duelStats,
  }
}

function frame(now: number) {
  raf = requestAnimationFrame(frame)
  const rawDt = paused ? 0 : Math.min((now - last) / 1000, 0.05)
  last = now

  if (hud.isWardrobeOpen()) {
    time += rawDt

    const playerX = 2.4
    const playerZ = 6.2
    const playerY = arenaHeight(playerX, playerZ)
    wrapper.position.set(playerX, playerY, playerZ)
    wrapper.rotation.set(0, wardrobeYaw, 0)
    contact.position.set(playerX, playerY + 0.012, playerZ)
    contact.scale.setScalar(1)
    contact.visible = true
    motions.update(rawDt, 0, 0, 0, true, reduced.matches)
    wearables.update(time)
    heldWeapon.setGlow(1.45)
    heldWeapon.update(rawDt)

    // Zoomed-in close-up framing player cleanly on right 54% of screen
    camera.fov = 42
    camera.updateProjectionMatrix()
    camera.position.set(1.35, 1.52, 10.95)
    camera.lookAt(1.05, 0.92, 6.2)
    arena.update(time)
    sky.position.copy(camera.position)
    world.sync(engine.state.boss, [], time, sun, hemi, fog)
    hud.update(buildHudSnapshot(false, false), rawDt)
    reticle.hidden = true
    renderer.render(scene, camera)
    return
  }

  if (inMainMenu) {
    time += rawDt

    // Heroic 3/4 live diorama framed cleanly in the right 62% of viewport (free of left scrim!)
    const playerX = 2.4
    const playerZ = 6.2
    const playerY = arenaHeight(playerX, playerZ)
    wrapper.position.set(playerX, playerY, playerZ)
    wrapper.rotation.set(0, Math.PI * 0.86, 0)
    contact.position.set(playerX, playerY + 0.012, playerZ)
    contact.scale.setScalar(1)
    contact.visible = true
    motions.update(rawDt, 0, 0, 0, true, reduced.matches)
    wearables.update(time)
    heldWeapon.setGlow(1.35)
    heldWeapon.update(rawDt)

    const boss = engine.state.boss
    boss.x = 0.6
    boss.z = -1.6
    boss.y = arenaHeight(boss.x, boss.z) + boss.config.heightOffset
    boss.yaw = 0.24

    const sway = Math.sin(time * 0.45) * 0.65
    camera.fov = 50
    camera.updateProjectionMatrix()
    camera.position.set(4.8 + sway, 4.1 + Math.sin(time * 0.7) * 0.18, 12.6)
    camera.lookAt(-1.6, 1.55, 1.2)
    arena.update(time)
    sky.position.copy(camera.position)
    world.sync(boss, [], time, sun, hemi, fog)
    hud.update(buildHudSnapshot(false, false), rawDt)
    reticle.hidden = true
    renderer.render(scene, camera)
    return
  }

  const frozenByUi = paused || hud.isMapModalOpen() || hud.isWardrobeOpen() || engine.state.status !== 'fighting'
  const controls = frozenByUi
    ? { right: 0, forward: 0, sprint: false, jump: false, dodge: false, aim: false }
    : input.read()

  if (engine.state.stamina < 4) controls.sprint = false

  // Sync RMB Energy Shield state (slows movement gently while guarding)
  const wantShield = !frozenByUi && input.isShieldHeld() && !state.dodging
  engine.setShielding(wantShield)
  if (engine.state.shielding) {
    controls.sprint = false
    controls.aim = true // gives crisp defensive strafe speed while holding shield
  }

  const inHitStop = hitStopTimer > 0
  if (inHitStop && !paused) hitStopTimer = Math.max(0, hitStopTimer - rawDt)
  const simDt = inHitStop ? rawDt * 0.08 : rawDt

  if (!paused) {
    time += simDt

    // Drain attack input buffer OR hold-LMB continuous combo/fire
    if (!frozenByUi) {
      if (attackBufferTimer > 0) {
        attackBufferTimer = Math.max(0, attackBufferTimer - rawDt)
        if (executePrimaryAttack(attackBufferShift)) attackBufferTimer = 0
      } else if (input.isAttackHeld() && engine.state.attackCooldown <= 0) {
        executePrimaryAttack(false)
      }
    }

    const prevX = state.x
    const prevZ = state.z
    const beforeGrounded = state.grounded
    const jumpEdge = controls.jump && !prevJump
    const dodgeEdge = controls.dodge && !prevDodge
    prevJump = controls.jump
    prevDodge = controls.dodge

    const bossAlive = engine.state.boss.state !== 'dead'
    const lock2D = rig.lockOn && bossAlive ? { x: engine.state.boss.x, z: engine.state.boss.z } : null

    if (dodgeEdge && !state.dodging) {
      const dodgeRes = engine.triggerDodge(state.x, state.y, state.z)
      if (!dodgeRes.ok) {
        controls.dodge = false
        pendingEscapeStyle = null
      } else {
        const isEsc = pendingEscapeStyle === 'escape' || pendingEscapeStyle === 'back'
        if (isEsc && dodgeRes.events[0]?.type === 'dodgeDust') {
          dodgeRes.events[0].escape = true
          cameraFx.addFovKick(2.6)
        }
        handleEvents(dodgeRes.events)
      }
    }

    motor.step(simDt, controls, rig.yaw, lock2D, 1 + engine.getCosmeticBuffs().moveSpeedPct)

    // Apply Badorg's Tidal Vortex inward pull when player is not dodging
    if (!state.dodging) {
      const [pullX, pullZ] = engine.getPlayerPull(state.x, state.z)
      if (pullX !== 0 || pullZ !== 0) {
        const [nx, nz] = clampToArena(state.x + pullX * simDt, state.z + pullZ * simDt)
        state.x = nx
        state.z = nz
        if (state.grounded) state.y = arenaHeight(nx, nz)
      }
    }

    if (dodgeEdge && state.dodging) {
      const style = pendingEscapeStyle
      pendingEscapeStyle = null
      if (style === 'escape' || style === 'back') motions.play('backflip')
      else if (style === 'left') motions.play('leftRoll')
      else if (style === 'right') motions.play('rightRoll')
      else motions.play(controls.right > 0.15 ? 'rightRoll' : controls.right < -0.15 ? 'leftRoll' : 'roll')
    }
    if (jumpEdge && beforeGrounded && !state.grounded) {
      if (controls.forward < -0.15) motions.play('backflip')
      else if (controls.sprint) motions.play('power360')
    }

    const moving = controls.right !== 0 || controls.forward !== 0
    const stepEvents = engine.step(simDt, state.x, state.y, state.z, moving, controls.sprint, state.dodging)
    handleEvents(stepEvents)

    if (engine.state.boss.state === 'telegraph' && prevBossState !== 'telegraph') {
      sfx.play({ type: 'telegraph' })
    }
    prevBossState = engine.state.boss.state

    bossLockTarget.x = engine.state.boss.x
    bossLockTarget.y = engine.state.boss.y + 1.15
    bossLockTarget.z = engine.state.boss.z
    const b = engine.state.boss
    const isBigAoE =
      (b.state === 'telegraph' || b.state === 'execute') &&
      (b.attackKind === 'slam' ||
        b.attackKind === 'vortex' ||
        b.attackKind === 'quake' ||
        b.attackKind === 'divebomb' ||
        b.attackKind === 'cataclysm')
    const aoePullBack = isBigAoE ? 2.1 : 0
    rig.update(rawDt, state, bossAlive ? bossLockTarget : null, aoePullBack)
    const sprinting = state.grounded && state.speed > 5.4 && !state.aiming && controls.sprint
    const baseFov = state.aiming ? 58 : 50
    cameraFx.update(rawDt, camera, baseFov, sprinting, reduced.matches)
    sfx.updateMusic(rawDt, !frozenByUi, engine.state.boss.phase)

    const dx = state.x - prevX
    const dz = state.z - prevZ
    const distance = Math.hypot(dx, dz)
    const sinH = Math.sin(state.heading)
    const cosH = Math.cos(state.heading)
    const localRightRaw = dx * cosH + dz * sinH
    const localForwardRaw = dx * sinH - dz * cosH
    const ref = simDt * 4.4
    const scale = simDt > 0 ? (distance > ref ? 1 / Math.max(distance, 1e-6) : 1 / Math.max(ref, 1e-6)) : 0
    const localRight = THREE.MathUtils.clamp(localRightRaw * scale, -1, 1)
    const localForward = THREE.MathUtils.clamp(localForwardRaw * scale, -1, 1)
    const realSpeed = simDt > 0 ? distance / simDt : 0

    wrapper.rotation.set(0, Math.PI - state.heading, 0)
    wrapper.position.set(state.x, state.y, state.z)
    motions.update(simDt, realSpeed, localRight, localForward, state.grounded, reduced.matches)
    wearables.update(time)
    heldWeapon.setGlow(engine.state.comboStep === 2 ? 1.8 : 1.0)
    heldWeapon.update(rawDt)

    arena.update(time)
    sky.position.copy(camera.position)
    world.sync(engine.state.boss, engine.state.projectiles, time, sun, hemi, fog)
    vfx.update(rawDt, engine.state.boss)
    vfx.setShield(engine.state.shielding, engine.state.parryTimer > 0, state.x, state.y, state.z, rawDt)

    tmpPos.set(bossLockTarget.x, bossLockTarget.y, bossLockTarget.z)
    hud.updateLockReticle(tmpPos, camera, rig.lockOn && bossAlive && !frozenByUi)
    hud.setPointerLocked(input.isLocked(), !frozenByUi)

    hud.update(buildHudSnapshot(engine.state.shielding, engine.state.parryTimer > 0), rawDt)
  }

  const groundY = arenaHeight(state.x, state.z)
  const lift = Math.max(0, state.y - groundY)
  contact.position.set(state.x, groundY + 0.012, state.z)
  contact.scale.setScalar(Math.max(0.35, 1 - lift * 0.22))
  contact.visible = lift < 3.0

  reticle.hidden = !(state.aiming && !paused && !hud.isMapModalOpen())

  renderer.render(scene, camera)
}

raf = requestAnimationFrame(frame)
addEventListener('beforeunload', () => {
  engine.save()
  cancelAnimationFrame(raf)
})

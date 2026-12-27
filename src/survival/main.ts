import * as THREE from 'three'
import { createMotions } from '../adventure/motions.ts'
import { createPlayer } from '../character/player.ts'
import { arenaHeight, arenaShoreDistance, clampToArena } from './arena.ts'
import { createArenaMotor, WALK_SPEED, type Controls, type DodgeStyle } from './arenaMotor.ts'
import { createArenaRig } from './arenaRig.ts'
import { OUT_OF_REACH } from './abyssSkills.ts'
import { BOSS_ROSTER } from './bosses.ts'
import { createCameraFx } from './cameraFx.ts'
import { bindCombatInput, type SpaceKey } from './combatInput.ts'
import { createBodyLook } from './effects/body.ts'
import { createCombatEngine, RISE_TIME } from './engine.ts'
import { getCosmeticById, getWeaponSkinById } from './cosmetics.ts'
import { createPortraits } from './gear/portraits.ts'
import { createHeldWeapon } from './heldWeapon.ts'
import { createHeroActions } from './heroActions.ts'
import { CRACK } from './kingSkills.ts'
import { createCombatHud, type CombatHudSnapshot, type WardrobeView } from './hud.ts'
import { createScenes } from './scenes.ts'
import { bindMenuSounds } from './menuSounds.ts'
import { createSfx, type Ground, type SoundFrame } from './sfx.ts'
import { createArenaScene } from './stage/arenaScene.ts'
import { createStage, type Quality } from './stage/stage.ts'
import { SPIN_SKILL, WEAPONS, type AttackKind, type CombatEvent, type CosmeticId, type WeaponId, type WeaponSkinId } from './types.ts'
import { createCombatVfx } from './vfx.ts'
import { createWearableController } from './wearables.ts'
import { createBossWorld } from './world.ts'

const canvas = document.getElementById('world') as HTMLCanvasElement
const pauseDialog = document.getElementById('pause') as HTMLElement
const resumeButton = document.getElementById('resume') as HTMLButtonElement | null
const resetButton = document.getElementById('reset') as HTMLButtonElement | null
const qualityButton = document.getElementById('quality') as HTMLButtonElement | null
const spaceButton = document.getElementById('space-key') as HTMLButtonElement | null
const mainMenuPauseBtn = document.getElementById('btn-main-menu') as HTMLButtonElement | null
const bootLoaderEl = document.getElementById('boot-loader') as HTMLElement | null
const bootBarFillEl = document.getElementById('boot-bar-fill') as HTMLElement | null
const mainMenuEl = document.getElementById('main-menu') as HTMLElement | null
const menuProgressEl = document.getElementById('menu-progress') as HTMLElement | null
const menuProgressFillEl = document.getElementById('menu-progress-fill') as HTMLElement | null
const menuBtnPlay = document.getElementById('menu-btn-play') as HTMLButtonElement | null
const menuBtnMaps = document.getElementById('menu-btn-maps') as HTMLButtonElement | null
const menuBtnWardrobe = document.getElementById('menu-btn-wardrobe') as HTMLButtonElement | null
const menuBtnAudio = document.getElementById('menu-btn-audio') as HTMLButtonElement | null
const reticle = document.getElementById('reticle') as HTMLElement

/**
 * Only the bar moves, which costs nothing. New words would have to be painted by the
 * graphics card, and it would get to them after all the shaders of the arena.
 */
function setBootProgress(ratio: number) {
  if (bootBarFillEl) bootBarFillEl.style.transform = `scaleX(${ratio})`
}
setBootProgress(0.3)
// For the same reason the loader has to be on the screen before anything else begins.
await new Promise<void>(resolve => {
  requestAnimationFrame(() => setTimeout(resolve))
  // A tab in the background is not painted at all.
  setTimeout(resolve, 150)
})

const QUALITY_KEY = 'teluk-reka:quality'
const SPACE_KEY = 'teluk-reka:space'
const QUALITIES: readonly { id: Quality; label: string }[] = [
  { id: 'high', label: 'Gambar: tinggi' },
  { id: 'medium', label: 'Gambar: sedang' },
  { id: 'low', label: 'Gambar: ringan' },
]
let quality = storedQuality()

function storedQuality(): number {
  try {
    const stored = localStorage.getItem(QUALITY_KEY)
    return Math.max(0, QUALITIES.findIndex(option => option.id === stored))
  } catch {
    return 0
  }
}

const stage = createStage(canvas)
const { scene } = stage
// The smoothing of edges is part of what the graphics card prepares for.
stage.setQuality(QUALITIES[quality].id)
stage.resize(innerWidth, innerHeight)

const engine = createCombatEngine()
const world = createBossWorld()
const vfx = createCombatVfx(stage)
const sfx = createSfx()

const rig = createArenaRig()
const camera = rig.camera
const cameraFx = createCameraFx()

const scenes = createScenes(stage.fx, {
  roar() {
    const { boss } = engine.state
    world.roar()
    vfx.roar(boss.x, boss.z, boss.config.accentColor)
    sfx.play({ type: 'roar', size: world.size.top })
    cameraFx.addShake(0.55)
    cameraFx.addFovKick(3)
  },
  begin: () => hud.setScene('duel'),
  verdict(scene) {
    sfx.play({ type: 'verdict', scene })
    if (scene === 'fallen') hud.verdict('fallen', 'Kamu tumbang')
    else hud.verdict('felled', engine.state.mapIndex === BOSS_ROSTER.length - 1 ? 'Teluk Reka bebas' : 'Wilayah direbut')
  },
})

function syncCameraMode() {
  canvas.dataset.mode = rig.mode
}

function toggleLockOn() {
  rig.toggleLockOn()
  syncCameraMode()
  if (rig.lockOn) sfx.play({ type: 'menu', sound: 'lockOn' })
}

function changeCameraMode() {
  rig.toggleMode()
  syncCameraMode()
  hud.toast(rig.mode === 'follow' ? 'Kamera mengikuti arah lari' : 'Kamera bebas', '', 'plain', 1.1)
}

const player = createPlayer()
const wrapper = new THREE.Group()
wrapper.name = 'CombatPlayer'
wrapper.add(player.root)
scene.add(wrapper, world.root, vfx.root)

const motions = createMotions(player)
// Light that lies over the whole hero, clothes and weapon included.
const heroLook = createBodyLook({ flash: 0xff5a3c, detail: 1.9 })
heroLook.patch(player.root)
const heldWeapon = createHeldWeapon(player.root, heroLook.patch)
const wearables = createWearableController(player.root, heroLook.patch)
heldWeapon.setWeapon(engine.state.equippedWeapon)
heldWeapon.setWeaponSkins(engine.state.equippedWeaponSkins)
wearables.sync(engine.state.equippedCosmetics)
stage.begin(wrapper)
// Takes longest to make, so its shaders are built after those of the hero.
const arena = createArenaScene(stage)
scene.add(arena.root)
const portraits = createPortraits(stage)

/** Puts on what is equipped, or one more item just to look at it. */
function dress(tryOn: CosmeticId | WeaponSkinId | null = null) {
  const { equippedCosmetics, equippedWeaponSkins } = engine.state
  const item = tryOn ? getCosmeticById(tryOn as CosmeticId) : undefined
  const skin = tryOn ? getWeaponSkinById(tryOn as WeaponSkinId) : undefined
  wearables.sync(item ? { ...equippedCosmetics, [item.slot]: item.id } : equippedCosmetics)
  heldWeapon.setWeaponSkins(skin ? { ...equippedWeaponSkins, [skin.weapon]: skin.id } : equippedWeaponSkins)
}

const motor = createArenaMotor(0, 12)
const state = motor.state
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

let paused = false
let inMainMenu = Boolean(mainMenuEl)
let wardrobeDragging = false
let wardrobeLastX = 0
let time = 0
let last = performance.now()
/** The boss has broken out of its first death, and the sky with it. */
let eclipsed = false
/** Territory whose boss was introduced last; a retry goes straight into the duel. */
let introduced = -1

const tmpPos = new THREE.Vector3()
const bladeBase = new THREE.Vector3()
const bladeTip = new THREE.Vector3()
const twinBase = new THREE.Vector3()
const twinTip = new THREE.Vector3()
const bossLockTarget = { x: 0, y: 1.4, z: -10 }
const heroInSight = { x: 0, z: 0, radius: 0.8 }
const foeInSight = { x: 0, z: 0, radius: 1 }

// Hit stop freezes the blow for a few frames; slow motion follows a perfect parry.
const tempo = { stop: 0, slow: 0, slowLength: 0, slowScale: 1 }

function hitStop(seconds: number) {
  tempo.stop = Math.max(tempo.stop, seconds)
}

function slowMotion(seconds: number, scale: number) {
  if (seconds < tempo.slow) return
  tempo.slow = tempo.slowLength = seconds
  tempo.slowScale = scale
}

/** Share of real time the duel advances this frame. */
function tempoScale(dt: number): number {
  if (tempo.stop > 0) {
    tempo.stop = Math.max(0, tempo.stop - dt)
    return 0.05
  }
  if (tempo.slow > 0) {
    tempo.slow = Math.max(0, tempo.slow - dt)
    const out = THREE.MathUtils.smoothstep(tempo.slow, 0, tempo.slowLength * 0.45)
    return 1 + (tempo.slowScale - 1) * out
  }
  return 1
}

/** Afterglow of what just happened to the hero, and the seconds since they fell. */
const shine = { hurt: 0, gold: 0, teal: 0, fallen: 0 }
const FADE_AT = 2.1
const FADE_FOR = 2
const GOLD_LIGHT = new THREE.Color(0xffc24a)
const TEAL_LIGHT = new THREE.Color(0x35d8c6)
/** Lights the hero wears; they cannot dissolve and go out instead. */
let heroGlows: THREE.Object3D[] = []

/** The hero without any afterglow, as the title and the wardrobe show them. */
function plainHero() {
  heroLook.rim = heroLook.flash = heroLook.fade = 0
  heroLook.apply(time)
  player.root.visible = true
  for (const glow of heroGlows) glow.visible = true
  heroGlows = []
}

/** Blows flash, draughts and parries leave a golden outline, and a beaten hero turns to dust. */
function showHeroLook(dt: number) {
  const { phase, time: at, charge } = hero.state
  shine.hurt = Math.max(0, shine.hurt - dt * 3.6)
  shine.gold = THREE.MathUtils.damp(shine.gold, 0, 2.4, dt)
  shine.teal = THREE.MathUtils.damp(shine.teal, 0, 3.2, dt)
  heroLook.flash = shine.hurt * shine.hurt
  heroLook.origin.set(state.x, state.y, state.z)

  const sip = phase === 'drink' ? THREE.MathUtils.smoothstep(at, 0.1, 0.55) * 0.7 : 0
  const full = charge >= 0.98
  const power = phase === 'charge' ? charge * (full ? 1.3 + 0.3 * Math.sin(time * 22) : 0.8) : 0
  heroLook.rimColor.setScalar(0)
  addLight(GOLD_LIGHT, shine.gold + sip + (full ? power : 0))
  addLight(TEAL_LIGHT, shine.teal)
  if (!full) addLight(heldWeapon.color, power)
  heroLook.rim = 1

  if (engine.state.status === 'defeat') {
    shine.fallen += dt
    const gone = THREE.MathUtils.clamp((shine.fallen - FADE_AT) / FADE_FOR, 0, 1)
    heroLook.fade = gone
    if (gone > 0) vfx.rest(dt, state.x, state.y, state.z, gone)
    if (gone > 0.2 && heroGlows.length === 0) {
      player.root.traverse(node => {
        const lit = node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial
        if (node.visible && !lit && (node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.Sprite)) heroGlows.push(node)
      })
      for (const glow of heroGlows) glow.visible = false
    }
    player.root.visible = gone < 1
  }
  heroLook.apply(time)
}

function addLight(color: THREE.Color, strength: number) {
  const { rimColor } = heroLook
  rimColor.setRGB(rimColor.r + color.r * strength, rimColor.g + color.g * strength, rimColor.b + color.b * strength)
}

const IDLE_CONTROLS: Controls = { right: 0, forward: 0, sprint: false, jump: false, dodge: false, aim: false }
/** This frame's stick, for actions that start towards it. */
const stick = { right: 0, forward: 0 }
/** Direction of a double tap, kept while the dodge waits for its turn. */
const dodgeStick = { right: 0, forward: 0, time: 0 }
let dodgeStyle: DodgeStyle = 'roll'
let dodgeStarted = false
/** Share of a roll at which first the helmet and then the boots come down. */
const ROLL_BEATS = [0.21, 0.76]
let rollBeat = 0
let guardPress = 0
let refusedAt = -1
let wantedWeapon: WeaponId | null = null
const swing = { in: -1, kind: 'light' as AttackKind | 'spin', step: 0 as 0 | 1 | 2 }

function loadCurrentMap() {
  const cfg = engine.state.boss.config
  world.loadBoss(cfg)
  stage.setMood(cfg.mapIndex)
  stage.setStorm(engine.state.boss.phase === 2)
  arena.setTheme(stage.mood, cfg.mapIndex + 1, engine.state.boss.phase === 2)
  eclipsed = false
  vfx.clear()
  vfx.setMood(stage.mood)
  vfx.setBody(world.size.middle, world.size.top)
  motor.reset(0, 12)
  hero.reset()
  shine.hurt = shine.gold = shine.teal = shine.fallen = 0
  plainHero()
  motions.play('')
  motions.setGuard(false)
  rig.reset()
  rig.yaw = 0
  cameraFx.reset()
  tempo.stop = tempo.slow = 0
  dodgeStick.time = guardPress = 0
  dodgeStarted = false
  swing.in = -1
  wantedWeapon = null
  showWeapon(engine.state.equippedWeapon)
  scenes.cut()
  hud.setScene('duel')
  syncCameraMode()
}

/** Opens the arena; the boss introduces itself the first time it is met. */
function enterDuel() {
  loadCurrentMap()
  const { config } = engine.state.boss
  if (introduced === config.mapIndex) {
    scenes.fadeIn(0.55, 0.06)
    return
  }
  introduced = config.mapIndex
  scenes.fadeIn(0.95, 0.12)
  scenes.arrive()
  hud.setScene('arrival')
  hud.arrive(`Wilayah ${config.mapIndex + 1}`, config.name, config.title.replace(/^Map \d+\s*·\s*(Rage\s*·\s*)?/i, ''), 3.4)
}

/** The moment in which a beaten boss begins its second life: sky, light and music change at one blow. */
function eclipse() {
  const { boss, mapIndex } = engine.state
  eclipsed = true
  stage.setMood(mapIndex + 1)
  stage.setStorm(true)
  arena.setTheme(stage.mood, mapIndex + 2, true)
  vfx.setMood(stage.mood)
  vfx.roar(boss.x, boss.z, boss.config.accentColor)
  sfx.play({ type: 'roar', size: world.size.top })
  cameraFx.addShake(0.7)
  cameraFx.addFovKick(4)
  const { name, title } = boss.config.secondLife!
  hud.arrive('Bangkit lagi', name, title.replace(/^Map \d+\s*·\s*/, ''), 2.5)
}

function handleEvents(events: readonly CombatEvent[]) {
  for (const ev of events) {
    vfx.emit(ev)
    sfx.play(ev)
    if (ev.type === 'hit') {
      hud.dealt(ev.damage, ev.crit || Boolean(ev.execution))
      cameraFx.addShake(ev.execution ? 0.42 : ev.crit ? 0.28 : 0.14)
      cameraFx.addFovKick(ev.execution ? -3.2 : ev.crit ? -2.2 : -1.0)
    } else if (ev.type === 'muzzle') {
      cameraFx.addShake(ev.charged ? 0.2 : 0.11)
      cameraFx.addFovKick(ev.charged ? 2.2 : 1.4)
    } else if (ev.type === 'staggerBreak') {
      cameraFx.addShake(0.36)
      cameraFx.addFovKick(-2.4)
      hud.toast(`${ev.bossName} goyah`, WEAPONS[engine.state.equippedWeapon].ranged ? 'Tembak selagi terbuka' : 'Dekati untuk serangan kritis', 'gold', 1.9)
    } else if (ev.type === 'rangedDeflect') {
      tmpPos.set(ev.x, ev.y + 0.9, ev.z)
      hud.float(tmpPos, camera, ev.damage > 0 ? `Tertangkis ${ev.damage}` : 'Dipantulkan')
    } else if (ev.type === 'rangedShieldBreak') {
      cameraFx.addShake(0.3)
      cameraFx.addFovKick(-2.0)
      hud.toast('Perisai pecah', `${ev.bossName} terbuka`, 'gold', 1.6)
    } else if (ev.type === 'shockwave') {
      cameraFx.addShake(0.32)
    } else if (ev.type === 'enrage') {
      cameraFx.addShake(0.46)
      arena.setRage(true)
      stage.setStorm(true)
      hud.toast('Fase kedua', `${ev.bossName} mengamuk`, 'blood', 2.4)
    } else if (ev.type === 'riposte') {
      hitStop(0.08)
      slowMotion(0.35, 0.4)
      cameraFx.addShake(0.3)
      cameraFx.addFovKick(-2)
      hud.toast('Pukulanmu ditangkis', 'Berguling sebelum ia membalas', 'blood', 1.5)
    } else if (ev.type === 'blast') {
      const near = 1 - Math.min(1, Math.hypot(ev.x - state.x, ev.z - state.z) / 11)
      cameraFx.addShake((ev.kind === 'anchor' ? 0.42 : 0.24) * near)
    } else if (ev.type === 'chainSnap') {
      cameraFx.addShake(0.12, 'lateral')
    } else if (ev.type === 'flood') {
      cameraFx.addVerticalDip(0.2)
      cameraFx.addFovKick(3)
    } else if (ev.type === 'bossRise') {
      hitStop(0.12)
      slowMotion(0.8, 0.3)
      cameraFx.addShake(0.4)
      hero.reset()
      motions.play('')
      motor.cancelDodge()
      scenes.rise()
      hud.setScene('arrival')
    } else if (ev.type === 'cameraFx') {
      if (ev.fx.shake) cameraFx.addShake(ev.fx.shake, ev.fx.axisBias ?? 'radial')
      if (ev.fx.fovKick) cameraFx.addFovKick(ev.fx.fovKick)
      if (ev.fx.verticalDip) cameraFx.addVerticalDip(ev.fx.verticalDip)
      if (ev.fx.hitStopMs) hitStop(ev.fx.hitStopMs / 1000)
    } else if (ev.type === 'bossSkill') {
      cameraFx.addShake(0.16)
      hud.announceSkill(ev.skillName, ev.color)
    } else if (ev.type === 'heal') {
      shine.gold = 1.5
    } else if (ev.type === 'revive') {
      shine.gold = 2.6
      hitStop(0.09)
      slowMotion(0.9, 0.28)
      cameraFx.addShake(0.4)
      cameraFx.addFovKick(-3)
      hud.toast('Bangkit lagi', 'Mutiara Nagorg menahan pukulan terakhir', 'gold', 2.4)
    } else if (ev.type === 'perfectDodge') {
      shine.teal = 1.8
      cameraFx.addFovKick(2.2)
      hud.toast('Hindaran sempurna', 'Stamina pulih', 'plain', 1.2)
    } else if (ev.type === 'shieldBlock') {
      cameraFx.addShake(0.18)
      hero.brace(engine.state.boss.x - state.x, engine.state.boss.z - state.z)
    } else if (ev.type === 'perfectParry') {
      hitStop(0.07)
      slowMotion(0.42, 0.3)
      hero.parried()
      shine.gold = 1.9
      cameraFx.addShake(0.32)
      cameraFx.addFovKick(-2.4)
      hud.toast('Tangkisan sempurna', 'Balas sekarang', 'gold', 1.4)
    } else if (ev.type === 'playerHit') {
      shine.hurt = 1
      cameraFx.addShake(0.42)
      hud.struck()
      motor.cancelDodge()
      const reaction = hero.hurt(ev.damage / engine.state.maxHp, engine.state.boss.x - state.x, engine.state.boss.z - state.z)
      if (reaction === 'down') {
        hitStop(0.06)
        engine.grantGrace(1)
      }
    } else if (ev.type === 'victory') {
      input.exitLock()
      hero.end('victory', 1.3)
      slowMotion(1.1, 0.25)
      scenes.felled()
      hud.setScene('felled')
    } else if (ev.type === 'defeat') {
      input.exitLock()
      hero.end('defeat', 2.3)
      slowMotion(0.7, 0.35)
      scenes.fallen()
      hud.setScene('fallen')
    }
  }
}

/**
 * Where a blow goes:
 * - locked on, or a melee weapon close to the boss -> at the boss
 * - melee on the run -> where the hero is running
 * - otherwise -> along the camera, so attacks go where you look
 */
function resolveAttackDirection(): readonly [number, number] {
  const boss = engine.state.boss
  const weapon = WEAPONS[engine.state.equippedWeapon]
  if (boss.state !== 'dead') {
    const dx = boss.x - state.x
    const dz = boss.z - state.z
    const distance = Math.hypot(dx, dz)
    const magnet = weapon.ranged ? 0 : weapon.range + boss.config.radius + 2.6
    if (distance > 0.1 && (rig.lockOn || distance <= magnet)) return [dx / distance, dz / distance]
  }
  const sin = Math.sin(rig.yaw)
  const cos = Math.cos(rig.yaw)
  if (!weapon.ranged && (stick.right !== 0 || stick.forward !== 0)) {
    return [stick.forward * sin + stick.right * cos, stick.right * sin - stick.forward * cos]
  }
  return [sin, -cos]
}

/** A staggered boss within reach takes a critical blow. */
function criticalReady(): boolean {
  const boss = engine.state.boss
  const weapon = WEAPONS[engine.state.equippedWeapon]
  if (weapon.ranged || boss.state !== 'staggered') return false
  return Math.hypot(boss.x - state.x, boss.z - state.z) <= weapon.range + boss.config.radius + 1.2
}

/** Shows why an action did not happen, at most a few times per second. */
function refuse(reason: 'tired' | 'empty') {
  if (time - refusedAt < 0.4) return
  refusedAt = time
  if (reason === 'tired') hud.tired()
  else handleEvents([{ type: 'ammoEmpty', x: state.x, y: state.y + 1, z: state.z }])
}

const hero = createHeroActions({
  weapon: () => engine.state.equippedWeapon,
  comboStep: () => (engine.state.comboTimer > 0 ? engine.state.comboStep : 0),
  commit(kind) {
    const result = engine.commitAttack(kind)
    if (result !== 'ok') refuse(result)
    return result === 'ok'
  },
  strike(kind, step, charge, dirX, dirZ) {
    const result = engine.performAttack(state.x, state.y, state.z, dirX, dirZ, { kind, step, charge, committed: true })
    hitStop(result.hitStop)
    handleEvents(result.events)
  },
  canSpin() {
    if (engine.state.spinCooldown > 0) return false
    if (engine.state.stamina >= SPIN_SKILL.staminaCost) return true
    refuse('tired')
    return false
  },
  spin() {
    const result = engine.performSpin(state.x, state.y, state.z)
    if (!result.performed) return
    cameraFx.addShake(0.24)
    cameraFx.addFovKick(2.4)
    hitStop(result.hitStop)
    handleEvents(result.events)
  },
  canDrink: () => engine.state.potions > 0 && engine.state.hp < engine.state.maxHp,
  drink: () => handleEvents(engine.heal(state.x, state.y, state.z)),
  dodge(style) {
    const result = engine.triggerDodge(state.x, state.y, state.z)
    if (!result.ok) {
      refuse('tired')
      return false
    }
    dodgeStyle = style
    dodgeStarted = true
    const [first] = result.events
    if (style === 'backflip' && first?.type === 'dodgeDust') {
      first.escape = true
      cameraFx.addFovKick(2.6)
    }
    handleEvents(result.events)
    return true
  },
  aim: resolveAttackDirection,
  criticalReady,
  push: (dirX, dirZ, distance, duration) => motor.push(dirX, dirZ, distance, duration),
  animate(name, options) {
    motions.play(name, options)
    if (name === 'drink') sfx.play({ type: 'drink' })
  },
  swing(kind, step, hitIn) {
    sfx.play({ type: 'swing', kind, step, weapon: engine.state.equippedWeapon, hitIn })
    swing.kind = kind
    swing.step = step
    swing.in = Math.max(0, hitIn - 0.09)
  },
})

/** Heat of the weapon's trail: it lights up just before the blow and dies soon after. */
function bladeHeat(): number {
  const { phase, move, time: at, kind, step, charge } = hero.state
  if (engine.state.equippedWeapon === 'pulse_blaster') return 0
  if (phase === 'dive') return 0.9
  if (!move || (phase !== 'attack' && phase !== 'spin')) return 0
  const lead = phase === 'spin' ? 0.17 : 0.12
  const tail = phase === 'spin' ? 0.34 : kind === 'plunge' ? 0.05 : 0.11
  const rise = THREE.MathUtils.smoothstep(at, move.hit - lead, move.hit - lead * 0.3)
  const fall = 1 - THREE.MathUtils.smoothstep(at, move.hit + tail * 0.4, move.hit + tail)
  return rise * fall * (kind === 'light' && step < 2 ? 0.8 : 1 + charge * 0.4)
}

/** What is under the hero's boots. */
function groundUnder(): Ground {
  if (arenaShoreDistance(state.x, state.z) <= 1.9) return 'water'
  return Math.hypot(state.x, state.z) < 15.6 ? 'stone' : 'sand'
}

motions.onStep = (side, speed) => {
  if (!state.grounded) return
  if (speed > 1) sfx.play({ type: 'step', ground: groundUnder(), speed })
  const cos = Math.cos(state.heading)
  const sin = Math.sin(state.heading)
  const pace = Math.max(1e-3, Math.hypot(state.runX, state.runZ))
  vfx.footstep(state.x + cos * side * 0.13, state.y, state.z + sin * side * 0.13, speed, state.runX / pace, state.runZ / pace)
}

function duelRunning(): boolean {
  return (
    !paused &&
    !inMainMenu &&
    !scenes.locks &&
    !hud.isMapModalOpen() &&
    !hud.isWardrobeOpen() &&
    engine.state.status === 'fighting'
  )
}

/** How each weapon travels: how still the arm stays, and whether the shoulder bears it. */
const CARRY: Record<WeaponId, readonly [steady: number, shoulder: number]> = {
  fists: [0, 0],
  pulse_spear: [1, 0],
  pulse_blaster: [0.45, 0],
  tide_blades: [0.3, 0],
  abyss_sword: [1, 1],
  anchor_hammer: [1, 1],
}

function showWeapon(weapon: WeaponId) {
  heldWeapon.setWeapon(weapon)
  motions.setCarry(...CARRY[weapon])
}

/** Changes weapons at once, or as soon as the current move allows it. */
function equipWeapon(weapon: WeaponId) {
  if (duelRunning() && hero.state.phase !== 'free' && hero.state.phase !== 'dodge') {
    wantedWeapon = weapon
    return
  }
  wantedWeapon = null
  if (weapon !== engine.state.equippedWeapon) {
    heldWeapon.pulse(1.6)
    sfx.play({ type: 'draw', weapon })
  }
  engine.equipWeapon(weapon)
  showWeapon(weapon)
}

/**
 * Where the wardrobe looks: height and distance of the camera, the side the hero
 * shows, and how far right of the cards the hero stands (0 centre, 1 edge).
 */
const MIRROR_VIEWS: Record<WardrobeView, { y: number; away: number; yaw: number; x: number }> = {
  head: { y: 1.16, away: 3.5, yaw: -0.3, x: 0.46 },
  back: { y: 0.86, away: 4.1, yaw: Math.PI - 0.52, x: 0.46 },
  emblem: { y: 0.8, away: 3.1, yaw: 0.36, x: 0.46 },
  aura: { y: 1.1, away: 4.7, yaw: -0.24, x: 0.46 },
  fists: { y: 0.7, away: 3.1, yaw: 0.44, x: 0.5 },
  pulse_spear: { y: 0.78, away: 4.9, yaw: 1.06, x: 0.2 },
  pulse_blaster: { y: 0.72, away: 3.1, yaw: 1.0, x: 0.36 },
  tide_blades: { y: 0.66, away: 3.6, yaw: 0.2, x: 0.46 },
  abyss_sword: { y: 1.02, away: 4.5, yaw: 0.5, x: 0.5 },
  anchor_hammer: { y: 1.02, away: 4.5, yaw: 0.5, x: 0.5 },
  relics: { y: 0.92, away: 4.9, yaw: -0.28, x: 0.46 },
}
const mirror = { view: 'head' as WardrobeView, fresh: true, turn: 0, y: 0, away: 0, yaw: 0, x: 0 }

function turnMirror(view: WardrobeView) {
  mirror.view = view
  mirror.turn = 0
}

/** The hero in front of the camera, turned to the part that is being dressed. */
function showMirror(dt: number, x: number, y: number, z: number) {
  const goal = MIRROR_VIEWS[mirror.view]
  const ease = mirror.fresh || reduced.matches ? 1 : 1 - Math.exp(-5.5 * dt)
  mirror.fresh = false
  // The short way round.
  const turn = goal.yaw + mirror.turn - mirror.yaw
  mirror.yaw += (turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2) * ease
  mirror.y += (goal.y - mirror.y) * ease
  mirror.away += (goal.away - mirror.away) * ease
  mirror.x += (goal.x - mirror.x) * ease
  wrapper.rotation.set(0, mirror.yaw, 0)

  camera.fov = 38
  camera.updateProjectionMatrix()
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * mirror.away
  // Narrow windows show the cards below the hero instead of beside them.
  const stacked = innerWidth <= 900
  const aside = stacked ? 0 : half * camera.aspect * mirror.x
  const drop = stacked ? half * 0.52 : 0
  camera.position.set(x - aside, y + mirror.y + 0.34 - drop, z + mirror.away)
  camera.lookAt(x - aside, y + mirror.y - drop, z)
}

const hud = createCombatHud({
  onEquipWeapon: equipWeapon,
  onTriggerSpin: () => {
    if (duelRunning()) hero.press('spin')
  },
  onHeal: () => {
    if (duelRunning()) hero.press('drink')
  },
  onToggleLockOn: toggleLockOn,
  onToggleMute: () => {
    sfx.toggleMute()
  },
  onSelectMap: mapIndex => {
    exitMainMenu()
    engine.selectMap(mapIndex)
    hud.setMapModalOpen(false)
    input.resume()
    setPaused(false)
    enterDuel()
    canvas.focus({ preventScroll: true })
  },
  onUnlockAllMaps: () => {
    engine.state.unlockedMaps = BOSS_ROSTER.length
    engine.save()
  },
  onEquipCosmetic: id => {
    engine.equipCosmetic(id)
    dress()
  },
  onUnequipAllCosmetics: () => {
    engine.unequipAllCosmetics()
    dress()
  },
  onEquipWeaponSkin: id => {
    engine.equipWeaponSkin(id)
    dress()
  },
  onUnequipAllWeaponSkins: () => {
    engine.unequipAllWeaponSkins()
    dress()
  },
  onTryOn: dress,
  onPaintArt: portraits.paint,
  onWardrobeView: turnMirror,
  onWardrobeChange: open => {
    if (open) {
      input.exitLock()
      mirror.fresh = true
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
    enterDuel()
    canvas.focus({ preventScroll: true })
  },
  onNextMap: () => {
    const nextIdx = Math.min(BOSS_ROSTER.length - 1, engine.state.mapIndex + 1)
    engine.selectMap(nextIdx)
    input.resume()
    setPaused(false)
    enterDuel()
    canvas.focus({ preventScroll: true })
  },
})

/** The furthest territory that is open. */
function nextMapIndex(): number {
  return Math.min(BOSS_ROSTER.length - 1, Math.max(0, engine.state.unlockedMaps - 1))
}

function syncMainMenuUi() {
  if (!menuProgressEl || !menuBtnPlay) return
  const cleared = engine.state.clearedMaps.length
  const relics = engine.state.unlockedRelics.length
  const nextMap = Math.min(BOSS_ROSTER.length, engine.state.unlockedMaps)
  menuProgressEl.textContent = `${cleared} dari ${BOSS_ROSTER.length} wilayah direbut, ${relics} relic aktif`
  if (menuProgressFillEl) {
    menuProgressFillEl.style.transform = `scaleX(${Math.max(0, Math.min(1, cleared / BOSS_ROSTER.length)).toFixed(4)})`
  }
  menuBtnPlay.textContent = cleared > 0 ? `Lanjutkan, wilayah ${nextMap}` : 'Mulai duel'
  if (menuBtnAudio) menuBtnAudio.textContent = sfx.muted ? 'Suara mati' : 'Suara menyala'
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
  showNextBoss()
  scenes.fadeIn(0.6, 0)
  syncMainMenuUi()
}

/** The title shows whoever has to be beaten next. */
function showNextBoss() {
  engine.selectMap(nextMapIndex())
  loadCurrentMap()
}

function exitMainMenu() {
  if (!inMainMenu) return
  inMainMenu = false
  document.body.classList.remove('on-main-menu')
  if (mainMenuEl) mainMenuEl.hidden = true
  last = performance.now()
}

menuBtnPlay?.addEventListener('click', () => {
  engine.selectMap(nextMapIndex())
  exitMainMenu()
  input.resume()
  setPaused(false)
  enterDuel()
  canvas.focus({ preventScroll: true })
})

menuBtnMaps?.addEventListener('click', () => {
  hud.setMapModalOpen(true)
})

menuBtnWardrobe?.addEventListener('click', () => {
  hud.setWardrobeOpen(true)
})

window.addEventListener('pointerdown', e => {
  if (hud.isEnding() && !paused) hud.skipEnding()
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
  mirror.turn += dx * 0.01
})

window.addEventListener('pointerup', () => {
  wardrobeDragging = false
})

bindMenuSounds(sound => sfx.play({ type: 'menu', sound }))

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
    armReset(false)
    resumeButton?.focus({ preventScroll: true })
  } else {
    last = performance.now()
    canvas.focus({ preventScroll: true })
  }
}

function setQuality(index: number, remember = true) {
  quality = index % QUALITIES.length
  const { id, label } = QUALITIES[quality]
  stage.setQuality(id)
  arena.setDetail(id === 'high' ? 1 : id === 'medium' ? 0.7 : 0.35)
  if (qualityButton) qualityButton.textContent = label
  if (!remember) return
  try {
    localStorage.setItem(QUALITY_KEY, id)
  } catch {
    // Private windows may refuse storage; the choice then lasts for this visit.
  }
}

qualityButton?.addEventListener('click', () => setQuality(quality + 1))

/** The space bar rolls, as in the games this one looks up to; whoever is used to jumping with it keeps that. */
let spaceKey: SpaceKey = 'roll'
function setSpaceKey(value: SpaceKey, remember = true) {
  spaceKey = value
  input.setSpaceKey(value)
  document.documentElement.dataset.spaceKey = value
  if (spaceButton) spaceButton.textContent = value === 'roll' ? 'Spasi: berguling' : 'Spasi: melompat'
  if (!remember) return
  try {
    localStorage.setItem(SPACE_KEY, value)
  } catch {
    // As above: remembered for this visit only.
  }
}

function storedSpaceKey(): SpaceKey {
  try {
    return localStorage.getItem(SPACE_KEY) === 'jump' ? 'jump' : 'roll'
  } catch {
    return 'roll'
  }
}

spaceButton?.addEventListener('click', () => setSpaceKey(spaceKey === 'roll' ? 'jump' : 'roll'))

const input = bindCombatInput(canvas, {
  onTurn: (dx, dy) => rig.turn(dx, dy),
  onZoom: delta => rig.zoom(delta),
  onSwapShoulder: () => rig.swap(),
  onToggleLockOn: toggleLockOn,
  onAttackPress: () => {
    if (scenes.locks) scenes.skip()
    else if (duelRunning()) hero.press('light')
  },
  onHeavyPress: () => {
    if (duelRunning()) hero.press('heavy')
  },
  onShieldPress: () => {
    // Remembered briefly, so a parry pressed at the end of a swing still counts.
    guardPress = 0.2
  },
  onDoubleTapDash: dir => {
    dodgeStick.right = dir === 'right' ? 1 : dir === 'left' ? -1 : 0
    dodgeStick.forward = dir === 'forward' ? 1 : dir === 'back' || dir === 'escape' ? -1 : 0
    dodgeStick.time = 0.4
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
  onPointerLockChange: locked => hud.setPointerLocked(locked),
  isUiOpen: () => inMainMenu || hud.isMapModalOpen() || hud.isWardrobeOpen() || engine.state.status !== 'fighting',
})

setSpaceKey(storedSpaceKey(), false)

resumeButton?.addEventListener('click', () => {
  input.resume()
  setPaused(false)
})

/** Progress is only erased by a second click within a few seconds. */
let resetArmed = 0
function armReset(on: boolean) {
  clearTimeout(resetArmed)
  resetArmed = on ? window.setTimeout(() => armReset(false), 4000) : 0
  resetButton?.classList.toggle('sure', on)
  if (resetButton) resetButton.textContent = on ? 'Klik lagi untuk menghapus' : 'Hapus progres'
}

resetButton?.addEventListener('click', () => {
  if (!resetArmed) {
    armReset(true)
    return
  }
  armReset(false)
  engine.resetProgress()
  dress()
  introduced = -1
  input.resume()
  setPaused(false)
  enterDuel()
})

const weaponByDigit: Record<string, WeaponId> = {
  Digit1: 'fists',
  Digit2: 'pulse_spear',
  Digit3: 'pulse_blaster',
  Digit4: 'tide_blades',
  Digit5: 'abyss_sword',
  Digit6: 'anchor_hammer',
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

  if (e.code === 'KeyK') {
    changeCameraMode()
    return
  }
  if (e.code === 'KeyT') {
    toggleLockOn()
    return
  }
  if (e.code === 'KeyM') {
    sfx.toggleMute()
    return
  }
  if (e.code === 'KeyE') {
    if (duelRunning()) hero.press('drink')
    return
  }
  if (e.code === 'KeyV') {
    if (duelRunning()) hero.press('spin')
    return
  }
  if (e.code in weaponByDigit) {
    equipWeapon(weaponByDigit[e.code])
    return
  }
  if (scenes.locks) {
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyF' || e.code === 'KeyE') scenes.skip()
    return
  }
  if (hud.isEnding()) {
    if (e.code === 'Enter' || e.code === 'Space') hud.skipEnding()
    return
  }
  if (e.code === 'Enter' && engine.state.status !== 'fighting') {
    // A focused button would otherwise be pressed as well.
    e.preventDefault()
    if (engine.state.status === 'victory' && engine.state.mapIndex < BOSS_ROSTER.length - 1) {
      engine.selectMap(engine.state.mapIndex + 1)
    } else {
      engine.selectMap(engine.state.mapIndex)
    }
    enterDuel()
  }
})

function resize() {
  const width = innerWidth
  const height = innerHeight
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  stage.resize(width, height)
  arena.setPixels(stage.renderer.domElement.height)
}
addEventListener('resize', resize)
resize()
setQuality(quality, false)
const requestedMap = Number(new URLSearchParams(location.search).get('map'))
const hasDirectMap = Number.isInteger(requestedMap) && requestedMap >= 1 && requestedMap <= BOSS_ROSTER.length
if (hasDirectMap) {
  engine.state.unlockedMaps = Math.max(engine.state.unlockedMaps, requestedMap)
  engine.selectMap(requestedMap - 1)
  exitMainMenu()
  loadCurrentMap()
} else {
  showNextBoss()
}
stage.begin(world.root)
syncMainMenuUi()
setBootProgress(0.8)

/** Shows the arena once behind the loader, so the title does not stutter into view. */
async function rehearse() {
  camera.position.set(0, state.y + 1.9, 16.4)
  camera.lookAt(0, state.y + 1, 0)
  wrapper.position.set(state.x, state.y, state.z)
  await stage.painter.finish()
  arena.update(0, time)
  stage.update(0, time, 0, 0)
  world.sync(engine.state.boss, time)
  vfx.root.visible = false
  stage.render(camera, time)
  await stage.settle()
}

/**
 * Gets ready what only a duel shows, while the title or the arrival of the boss is on.
 * Otherwise the first blow would freeze until the graphics card knows its effects.
 */
async function prepareDuel() {
  await arena.complete(stage.warm)
  await stage.warm(vfx.root)
  for (const id of Object.keys(WEAPONS) as WeaponId[]) await stage.warm(heldWeapon.build(id))
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function boot() {
  await rehearse()
  setBootProgress(1)
  openGame()
  last = performance.now()
  requestAnimationFrame(frame)
  // Opening the sound card halts the page for a moment. Nobody sees that while the loader fades.
  await wait(60)
  sfx.prepare()
  // The words of the title are painted first, then come the shaders of the duel.
  await wait(500)
  await prepareDuel()
}
void boot()

function openGame() {
  bootLoaderEl?.classList.add('done')
  if (inMainMenu && mainMenuEl) {
    mainMenuEl.hidden = false
    scenes.fadeIn(1.1, 0.1)
  } else if (hasDirectMap) {
    enterDuel()
  }
}

/** Reused every frame, so the display costs no garbage collection. */
const view: CombatHudSnapshot = {
  hp: 0,
  maxHp: 1,
  stamina: 0,
  maxStamina: 1,
  potions: 0,
  maxPotions: 1,
  equippedWeapon: engine.state.equippedWeapon,
  spinCooldown: 0,
  spinMaxCooldown: SPIN_SKILL.cooldown,
  status: 'fighting',
  elapsedTime: 0,
  mapIndex: 0,
  unlockedMaps: 1,
  clearedMaps: [],
  bestTimes: {},
  boss: engine.state.boss,
  lockOn: false,
  muted: false,
}

function showHud(dt: number) {
  const duel = engine.state
  view.hp = duel.hp
  view.maxHp = duel.maxHp
  view.stamina = duel.stamina
  view.maxStamina = duel.maxStamina
  view.potions = duel.potions
  view.maxPotions = duel.maxPotions
  view.blasterAmmo = duel.blasterAmmo
  view.maxBlasterAmmo = duel.maxBlasterAmmo
  view.equippedWeapon = duel.equippedWeapon
  view.spinCooldown = duel.spinCooldown
  view.status = duel.status
  view.elapsedTime = duel.elapsedTime
  view.mapIndex = duel.mapIndex
  view.unlockedMaps = duel.unlockedMaps
  view.clearedMaps = duel.clearedMaps
  view.bestTimes = duel.bestTimes
  view.bestRanks = duel.bestRanks
  view.lastRank = duel.lastRank
  view.boss = duel.boss
  view.lockOn = rig.lockOn
  view.muted = sfx.muted
  view.shielding = duel.shielding
  view.parryActive = duel.parryTimer > 0
  view.critical = duelRunning() && criticalReady()
  view.unlockedRelics = duel.unlockedRelics
  view.equippedCosmetics = duel.equippedCosmetics
  view.cosmeticBuffs = engine.getCosmeticBuffs()
  view.unlockedWeaponSkins = duel.unlockedWeaponSkins
  view.equippedWeaponSkins = duel.equippedWeaponSkins
  view.lastDroppedWeaponSkin = duel.lastDroppedWeaponSkin
  view.duelStats = duel.duelStats
  hud.update(view, dt)
}

function readControls(dt: number, running: boolean): Controls {
  if (!running) {
    input.forget()
    stick.right = stick.forward = dodgeStick.time = 0
    return { ...IDLE_CONTROLS }
  }
  const controls = input.read()
  const { right, forward } = controls
  stick.right = right
  stick.forward = forward

  if (controls.dodge) {
    const back = dodgeStick.time > 0 && dodgeStick.forward < 0
    hero.press('dodge', back ? 'backflip' : right !== 0 || forward !== 0 ? 'roll' : 'backstep')
    controls.dodge = false
  }
  // A double tap keeps its direction until the dodge gets its turn.
  if (dodgeStick.time > 0) {
    dodgeStick.time = Math.max(0, dodgeStick.time - dt)
    if (right === 0 && forward === 0) {
      stick.right = dodgeStick.right
      stick.forward = dodgeStick.forward
    }
  }
  if (engine.state.stamina < 4) controls.sprint = false
  return controls
}

/** Shield: raised as soon as the current move allows it; a fresh press opens the parry window. */
function stepGuard(dt: number, running: boolean) {
  guardPress = Math.max(0, guardPress - dt)
  const held = running && input.isShieldHeld() && state.grounded && !state.dodging && hero.canGuard()
  if (held && !engine.state.shielding) {
    hero.settle()
    sfx.play({ type: 'guard' })
    if (guardPress > 0) engine.startShield()
    guardPress = 0
  }
  engine.setShielding(held)
  motions.setGuard(engine.state.shielding)
}

/** Who the scenes look at. */
const cast = { hero: state, boss: engine.state.boss, size: world.size }

function stepDuel(rawDt: number) {
  const running = duelRunning()
  const boss = engine.state.boss
  const bossAlive = boss.state !== 'dead'
  const buffs = engine.getCosmeticBuffs()
  // The arena waits while the map is open.
  const scale = hud.isMapModalOpen() ? 0 : tempoScale(rawDt)
  const simDt = rawDt * scale
  time += simDt

  const controls = readControls(rawDt, running)
  stepGuard(simDt, running)
  if (wantedWeapon && hero.state.phase === 'free') equipWeapon(wantedWeapon)

  const moving = stick.right !== 0 || stick.forward !== 0
  const guarding = engine.state.shielding
  hero.update(simDt, {
    moving,
    sprinting: controls.sprint,
    speed: state.speed,
    grounded: state.grounded,
    landed: state.landed > 0,
    attackHeld: running && !guarding && input.isAttackHeld(),
    heavyHeld: running && input.isHeavyHeld(),
  })

  const steer = hero.steering()
  const { phase } = hero.state
  controls.moveScale = steer.moveScale
  controls.face = steer.face
  controls.faceTime = steer.faceTime
  controls.plunge = steer.plunge
  controls.aim = phase === 'charge' && engine.state.equippedWeapon === 'pulse_blaster'
  controls.dodge = dodgeStarted
  if (dodgeStarted) {
    controls.dodgeStyle = dodgeStyle
    controls.right = stick.right
    controls.forward = stick.forward
    dodgeStick.time = 0
    dodgeStarted = false
  }
  if (!hero.canJump()) controls.jump = false
  if (guarding) {
    const [dirX, dirZ] = resolveAttackDirection()
    controls.sprint = false
    controls.moveScale = Math.min(steer.moveScale, 0.55)
    controls.face ??= Math.atan2(dirX, -dirZ)
  }

  const prevX = state.x
  const prevZ = state.z
  const wasGrounded = state.grounded
  // Below the sand it can be anywhere: the hero runs freely until it comes up again.
  const hidden = boss.airLift < OUT_OF_REACH || boss.veiled || (boss.attackKind === 'sky_plunge' && boss.airLift > 5)
  const target = rig.lockOn && bossAlive && !hidden ? boss : null
  const body = bossAlive && Math.abs(boss.airLift) < 0.8
    ? { x: boss.x, z: boss.z, radius: boss.config.radius * 0.8 + 0.45 }
    : null
  motor.step(simDt, controls, rig.yaw, target, 1 + buffs.moveSpeedPct, body)

  // The tidal vortex drags everyone in who is not dodging.
  if (!state.dodging && simDt > 0) {
    const [pullX, pullZ] = engine.getPlayerPull(state.x, state.z)
    if (pullX !== 0 || pullZ !== 0) {
      const [nx, nz] = clampToArena(state.x + pullX * simDt, state.z + pullZ * simDt)
      state.x = nx
      state.z = nz
      if (state.grounded) state.y = arenaHeight(nx, nz)
    }
  }

  if (swing.in >= 0) {
    swing.in -= simDt
    if (swing.in < 0) heldWeapon.pulse(swing.kind === 'light' && swing.step < 2 ? 0.7 : 1.4)
  }

  if (simDt > 0 && !scenes.holds) {
    handleEvents(engine.step(simDt, state.x, state.y, state.z, moving, controls.sprint, state.dodging))
  }

  if (!eclipsed && boss.state === 'rise' && boss.stateTimer <= RISE_TIME - CRACK) eclipse()

  bossLockTarget.x = boss.x
  bossLockTarget.y = Math.min(boss.y, arenaHeight(boss.x, boss.z) + 3.6) + world.size.middle
  bossLockTarget.z = boss.z
  if (hidden && Math.hypot(boss.x - state.x, boss.z - state.z) < 6) {
    // Right under the hero it would whip the view around, so the eyes stay ahead.
    bossLockTarget.x = state.x + Math.sin(rig.yaw) * 6
    bossLockTarget.y = state.y + 0.6
    bossLockTarget.z = state.z - Math.cos(rig.yaw) * 6
  }
  const king = boss.config.mind === 'king'
  const wideAttack =
    (boss.state === 'telegraph' || boss.state === 'execute') &&
    ((king && boss.attackKind !== 'king_combo' && boss.attackKind !== 'riposte') ||
      boss.attackKind === 'slam' ||
      boss.attackKind === 'vortex' ||
      boss.attackKind === 'quake' ||
      boss.attackKind === 'divebomb' ||
      boss.attackKind === 'cataclysm' ||
      boss.attackKind === 'storm_rain' ||
      boss.attackKind === 'coral_lances' ||
      boss.attackKind === 'tide_call' ||
      boss.attackKind === 'dragon_breath')
  const passing =
    (boss.state === 'execute' || boss.state === 'recover') &&
    (king ||
      boss.attackKind === 'lance_waltz' ||
      boss.attackKind === 'coral_lances' ||
      boss.attackKind === 'tide_call' ||
      boss.attackKind === 'dragon_breath')
  rig.update(rawDt, state, bossAlive ? bossLockTarget : null, wideAttack ? 2.1 : 0, passing)
  const sprinting = state.grounded && state.speed > 5.4 && controls.sprint
  cast.boss = boss
  const fov = scenes.direct(camera, cast, rig.fov, reduced.matches)
  cameraFx.update(rawDt, camera, fov, sprinting, reduced.matches)

  // The legs follow the run itself, not lunges or knockback, and stop at a wall.
  const moved = simDt > 1e-5 ? Math.hypot(state.x - prevX, state.z - prevZ) / simDt : 0
  const speed = Math.min(state.speed, moved)
  const share = speed / Math.max(1e-3, state.speed) / Math.max(speed, WALK_SPEED * 0.92)
  const sinH = Math.sin(state.heading)
  const cosH = Math.cos(state.heading)
  const localRight = (state.runX * cosH + state.runZ * sinH) * share
  const localForward = (state.runX * sinH - state.runZ * cosH) * share

  if (state.landed > 5 && hero.state.phase === 'free') motions.play('land')
  if (state.landed > 2.5) {
    vfx.landing(state.x, state.y, state.z, state.landed)
    sfx.play({ type: 'land', ground: groundUnder(), speed: state.landed })
  }
  if (!state.grounded && wasGrounded && state.vy > 2 && !state.dodging) sfx.play({ type: 'leap' })
  if (!state.dodging || state.dodgeStyle !== 'roll') rollBeat = 0
  else if (rollBeat < ROLL_BEATS.length && state.dodgeProgress > ROLL_BEATS[rollBeat]) {
    const pace = Math.max(1e-3, Math.hypot(state.runX, state.runZ))
    vfx.tumble(state.x, state.y, state.z, state.runX / pace, state.runZ / pace, rollBeat === 0 ? 1 : 0.7)
    if (rollBeat === 1) sfx.play({ type: 'land', ground: groundUnder(), speed: 3.4 })
    rollBeat += 1
  }
  if (!state.grounded && wasGrounded && hero.state.phase === 'attack') motions.play('')

  wrapper.rotation.set(0, Math.PI - state.heading, 0)
  wrapper.position.set(state.x, state.y, state.z)
  motions.update(simDt, speed, localRight, localForward, state.grounded, reduced.matches, {
    leanSide: state.leanSide,
    leanForward: state.leanForward,
    rise: state.vy,
    strain: phase === 'charge' ? hero.state.charge : 0,
  })
  wearables.update(simDt, time, motions.pose.touch)
  heldWeapon.setFlask(phase === 'drink')
  heldWeapon.setGlow(phase === 'charge' ? 1.2 + hero.state.charge * 2.2 : engine.state.comboStep === 2 ? 1.6 : 1)
  heldWeapon.update(rawDt, motions.pose)

  showHeroLook(simDt)

  arena.press(0, state.x, state.y, state.z, 0.95)
  arena.press(1, boss.x, boss.y, boss.z, boss.config.radius + 0.7)
  if (scenes.locks) arena.see(rawDt)
  else {
    heroInSight.x = state.x
    heroInSight.z = state.z
    foeInSight.x = boss.x
    foeInSight.z = boss.z
    foeInSight.radius = Math.max(1, boss.config.radius)
    arena.see(rawDt, camera, heroInSight, bossAlive ? foeInSight : null)
  }
  arena.update(simDt, time)
  stage.update(simDt, time, state.x, state.z)
  world.sync(boss, time)
  heldWeapon.edge(bladeBase, bladeTip)
  vfx.root.visible = true
  const heat = bladeHeat()
  if (heldWeapon.twinEdge(twinBase, twinTip)) vfx.twin(twinBase, twinTip, heat, heldWeapon.color)
  vfx.blade(bladeBase, bladeTip, heat, heldWeapon.color)
  vfx.charge(simDt, bladeTip, phase === 'charge' ? Math.max(0.05, hero.state.charge) : 0)
  vfx.setShield(engine.state.shielding, engine.state.parryTimer > 0, state.x, state.y, state.z, boss.x - state.x, boss.z - state.z)
  vfx.shots(engine.state.projectiles, time)
  vfx.update(rawDt * Math.max(scale, 0.25), boss, state, camera.position)

  tmpPos.set(world.place.x, world.place.y + world.size.middle, world.place.z)
  hud.lockAt(tmpPos, camera, rig.lockOn && bossAlive && !hidden && running)
  hud.setPointerLocked(input.isLocked())
  showHud(rawDt)
}

/**
 * The title: the hero stands before the boss that is next, under the golden
 * coral. Both are placed by their share of the picture, so large and small
 * bosses fill it alike.
 */
const TITLE_SPEAR = -1.35
const TITLE_CAMERA = { x: 2.4, y: 0.92, z: 11.6, aheadX: -0.326, aheadZ: -0.945, rise: 0.112, fov: 42 }

function showTitle(dt: number) {
  const { x, y, z, aheadX, aheadZ, rise, fov } = TITLE_CAMERA
  const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1.35, camera.aspect)
  const place = (depth: number, share: number): readonly [number, number] => {
    const side = depth * half * share
    return [x + aheadX * depth - aheadZ * side, z + aheadZ * depth + aheadX * side]
  }
  // Narrow windows put the words below the scene, so both move to the middle.
  const narrow = innerWidth <= 900
  const boss = engine.state.boss
  const [bossX, bossZ] = place(THREE.MathUtils.clamp(Math.max(world.size.top * 3.1, boss.config.radius * 4.4), 6.6, 15), narrow ? -0.22 : 0.17)
  const [heroX, heroZ] = place(4.7, narrow ? 0.42 : 0.6)

  boss.x = bossX
  boss.z = bossZ
  boss.y = arenaHeight(bossX, bossZ) + boss.config.heightOffset
  boss.yaw = Math.atan2(heroX - bossX, heroZ - bossZ) - 0.2
  const heroY = arenaHeight(heroX, heroZ)
  wrapper.position.set(heroX, heroY, heroZ)
  // Turned a little away, so the weapon shows beside the body.
  wrapper.rotation.set(0, Math.atan2(bossX - heroX, bossZ - heroZ) - 0.62, 0)
  arena.stand(heroX, heroZ, 1)
  motions.update(dt, 0, 0, 0, true, reduced.matches)
  wearables.update(dt, time)
  heldWeapon.setGlow(1.35)
  // The spear stands upright on the ground.
  const upright = engine.state.equippedWeapon === 'pulse_spear' ? TITLE_SPEAR : 0
  heldWeapon.update(dt, { ...motions.pose, toolRX: motions.pose.toolRX + upright, toolRZ: motions.pose.toolRZ + upright * 0.1 })

  const drift = reduced.matches ? 0 : Math.sin(time * 0.21)
  camera.fov = fov
  camera.updateProjectionMatrix()
  camera.position.set(x + drift * 0.24, y + Math.sin(time * 0.33) * 0.05, z - drift * 0.1)
  camera.lookAt(x + aheadX * 10, y + rise * 10 - (narrow ? 1.6 : 0), z + aheadZ * 10)
  arena.press(0, heroX, heroY, heroZ, 0.95)
  arena.press(1, bossX, boss.y, bossZ, boss.config.radius + 0.7)
  arena.update(dt, time)
  stage.update(dt, time, 0, 0)
  world.sync(boss, time)
  vfx.root.visible = false
  showHud(dt)
  reticle.hidden = true
  stage.render(camera, time)
}

function frame(now: number) {
  requestAnimationFrame(frame)
  const rawDt = paused ? 0 : Math.min((now - last) / 1000, 0.05)
  last = now
  scenes.tick(rawDt)
  show(rawDt)
  hear()
}

/** Reused every frame, like the display. */
const heard: SoundFrame = {
  mood: 'title',
  map: 0,
  running: false,
  weapon: engine.state.equippedWeapon,
  charge: 0,
  camera: camera.position,
  yaw: 0,
  boss: engine.state.boss,
  size: 0,
  projectiles: engine.state.projectiles,
}
const wasOpen = { menu: false, gift: false }

function hear() {
  const { boss, status, mapIndex, equippedWeapon, projectiles } = engine.state
  heard.mood = inMainMenu ? 'title'
    : status === 'victory' ? 'felled'
    : status === 'defeat' ? 'fallen'
    : scenes.holds ? 'arrival' : 'duel'
  heard.map = mapIndex
  heard.running = duelRunning() || (scenes.locks && !paused)
  heard.weapon = equippedWeapon
  heard.charge = hero.state.phase === 'charge' ? Math.max(0.03, hero.state.charge) : 0
  heard.yaw = rig.yaw
  heard.boss = boss
  heard.size = world.size.top
  heard.projectiles = projectiles
  sfx.follow(heard)

  const menu = paused || hud.isMapModalOpen() || hud.isWardrobeOpen()
  if (menu !== wasOpen.menu) sfx.play({ type: 'menu', sound: menu ? 'uiOpen' : 'uiBack' })
  wasOpen.menu = menu
  // The card with the relic comes up after the great words.
  const gift = status === 'victory' && !inMainMenu && !hud.isEnding()
  if (gift && !wasOpen.gift) sfx.play({ type: 'menu', sound: 'grace' })
  wasOpen.gift = gift
}

function show(rawDt: number) {
  // The wardrobe shows the hero alone.
  world.root.visible = !hud.isWardrobeOpen()
  if (hud.isWardrobeOpen() || inMainMenu) arena.see(rawDt)
  if (hud.isWardrobeOpen() || engine.state.status !== 'fighting') portraits.step()

  if (hud.isWardrobeOpen()) {
    time += rawDt
    plainHero()

    const playerX = 2.4
    const playerZ = 6.2
    const playerY = arenaHeight(playerX, playerZ)
    wrapper.position.set(playerX, playerY, playerZ)
    showMirror(rawDt, playerX, playerY, playerZ)
    arena.stand(playerX, playerZ, 1)
    motions.update(rawDt, 0, 0, 0, true, reduced.matches)
    wearables.update(rawDt, time)
    heldWeapon.setGlow(1.45)
    heldWeapon.update(rawDt, motions.pose)

    arena.update(rawDt, time)
    stage.update(rawDt, time, 0, 0)
    world.sync(engine.state.boss, time)
    vfx.root.visible = false
    showHud(rawDt)
    reticle.hidden = true
    stage.render(camera, time)
    return
  }

  if (inMainMenu) {
    time += rawDt
    showTitle(rawDt)
    return
  }

  if (!paused) stepDuel(rawDt)

  const groundY = arenaHeight(state.x, state.z)
  const lift = Math.max(0, state.y - groundY)
  arena.stand(state.x, state.z, lift < 3 && heroLook.fade < 0.5 ? Math.max(0.35, 1 - lift * 0.22) : 0)

  reticle.hidden = !(state.aiming && duelRunning())

  stage.render(camera, time)
}

let leaving = false
addEventListener('beforeunload', event => {
  engine.save()
  // Ctrl dodges and W runs, but together they close the tab in most browsers.
  if (duelRunning() && !leaving) event.preventDefault()
})
// A lost graphics context takes the baked textures with it; only a fresh start brings them back.
canvas.addEventListener('webglcontextrestored', () => {
  leaving = true
  location.reload()
})

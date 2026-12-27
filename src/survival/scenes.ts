import * as THREE from 'three'
import { arenaHeight, clampToArena } from './arena.ts'

/**
 * Directs the camera around a duel: a boss that shows itself, one that falls in
 * golden dust, and a beaten hero. While no scene plays, the game camera is left
 * alone. Scenes run on real time, so slow motion does not stretch them.
 */

export type SceneName = 'duel' | 'arrival' | 'rising' | 'felled' | 'fallen'

export interface Cast {
  readonly hero: { readonly x: number; readonly y: number; readonly z: number; readonly heading: number }
  readonly boss: { readonly x: number; readonly y: number; readonly z: number }
  /** Middle and top of the boss above its position. */
  readonly size: { readonly middle: number; readonly top: number }
}

export interface SceneCues {
  /** The boss shows its strength. */
  roar(): void
  /** The introduction is over and the duel may start. */
  begin(): void
  /** Time for the big words. */
  verdict(scene: 'felled' | 'fallen'): void
}

/** The parts of the picture a scene may fade. */
export interface SceneFades {
  grey: number
  black: number
}

const ROAR_AT = 1.05
/** The boss is shown until here, then the camera flies back behind the hero. */
const ARRIVAL_HOLD = 2.5
const ARRIVAL_FLIGHT = 1.35
const SKIPPED_FLIGHT = 0.55
/** A second life is watched for so long; the rules of the duel go on meanwhile. */
const RISING_HOLD = 3.3
const RISING_FLIGHT = 1.05
const WORDS_AT = { felled: 1.5, fallen: 1.05 } as const

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
/** Starts and ends without any jerk. */
const ease = (value: number) => {
  const t = clamp01(value)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const mix = (from: number, to: number, share: number) => from + (to - from) * share

export function createScenes(fades: SceneFades, cues: SceneCues) {
  let name: SceneName = 'duel'
  let time = 0
  let flight = ARRIVAL_FLIGHT
  let holdUntil = ARRIVAL_HOLD
  let roared = false
  let spoken = false
  /** Side of the hero the camera stands on, kept for a whole scene. */
  let side = 0
  let black = 0
  let blackHold = 0
  let blackTime = 1

  const eye = new THREE.Vector3()
  const look = new THREE.Vector3()
  const eye2 = new THREE.Vector3()
  const look2 = new THREE.Vector3()
  const ahead = new THREE.Vector3()

  function start(next: SceneName) {
    name = next
    time = 0
    side = 0
    roared = spoken = false
    if (next !== 'fallen') fades.grey = 0
  }

  /** The whole boss from close to the ground, first its feet, then its face. */
  function bossPortrait(cast: Cast, at: number) {
    const { boss, hero, size } = cast
    const front = Math.atan2(hero.x - boss.x, hero.z - boss.z)
    const turn = front + mix(0.98, 0.42, ease(at / (ARRIVAL_HOLD + 0.6)))
    const distance = 1.1 + size.top * 1.62 - 0.5 * ease(at / ARRIVAL_HOLD)
    const rise = ease((at - 0.15) / 1.5)
    eye.set(boss.x + Math.sin(turn) * distance, 0, boss.z + Math.cos(turn) * distance)
    eye.y = arenaHeight(eye.x, eye.z) + mix(0.34, 0.62 + size.top * 0.12, rise)
    look.set(boss.x, boss.y + mix(size.middle * 0.42, size.middle * 1.1, rise), boss.z)
    return 37
  }

  /** From the bowed helmet up to the whole figure, which grows out of the picture. */
  function risingView(cast: Cast, at: number) {
    const { boss, hero, size } = cast
    const front = Math.atan2(hero.x - boss.x, hero.z - boss.z)
    const up = ease((at - 1.3) / 1.7)
    const turn = front + side * mix(0.62, 0.86, ease(at / 3.4))
    const distance = mix(1.5 + size.top * 0.62, 2.2 + size.top * 1.75, up)
    eye.set(boss.x + Math.sin(turn) * distance, 0, boss.z + Math.cos(turn) * distance)
    ;[eye.x, eye.z] = clampToArena(eye.x, eye.z, -0.4)
    eye.y = arenaHeight(eye.x, eye.z) + mix(0.95, 0.5, up)
    look.set(boss.x, boss.y + mix(size.middle * 0.85, size.middle * 0.72, up), boss.z)
  }

  /** Hero and dissolving boss together, seen from the side. */
  function felledView(cast: Cast, at: number) {
    const { boss, hero, size } = cast
    const toHero = Math.atan2(hero.x - boss.x, hero.z - boss.z)
    const turn = toHero + side * (0.74 + 0.05 * at)
    const distance = 3 + size.top * 1.2
    eye.set(boss.x + Math.sin(turn) * distance, 0, boss.z + Math.cos(turn) * distance)
    ;[eye.x, eye.z] = clampToArena(eye.x, eye.z, 0.4)
    eye.y = arenaHeight(eye.x, eye.z) + 0.95 + size.top * 0.14
    look.set(mix(boss.x, hero.x, 0.2), boss.y + size.middle * 0.96, mix(boss.z, hero.z, 0.2))
  }

  /** The hero from the front, left of the middle, where the result card leaves room. */
  function heroView(cast: Cast, at: number, wide: boolean) {
    const { hero } = cast
    const turn = Math.PI - hero.heading + side * (0.46 - 0.035 * at)
    eye2.set(hero.x + Math.sin(turn) * 3.5, 0, hero.z + Math.cos(turn) * 3.5)
    ;[eye2.x, eye2.z] = clampToArena(eye2.x, eye2.z, 0.2)
    eye2.y = Math.max(arenaHeight(eye2.x, eye2.z) + 0.4, hero.y + 0.95)
    aside(eye2, look2.set(hero.x, hero.y + 0.98, hero.z), wide ? 0.95 : 0)
  }

  /** Moves a look-at point to the right as seen from the camera. */
  function aside(from: THREE.Vector3, target: THREE.Vector3, metres: number) {
    const dx = target.x - from.x
    const dz = target.z - from.z
    const length = Math.hypot(dx, dz) || 1
    target.x -= (dz / length) * metres
    target.z += (dx / length) * metres
  }

  /** Blends the game camera into the scene's view; keeps the subject in the picture on the way. */
  function blend(camera: THREE.PerspectiveCamera, share: number, lift: number, sideways: number) {
    if (share <= 0) return
    camera.getWorldDirection(ahead)
    const reach = Math.max(2, camera.position.distanceTo(look))
    ahead.multiplyScalar(reach).add(camera.position)
    camera.position.lerp(eye, share)
    const arc = Math.sin(Math.PI * share)
    camera.position.y += arc * lift
    if (sideways !== 0) camera.position.x += arc * sideways
    const floor = arenaHeight(camera.position.x, camera.position.z) + 0.3
    if (camera.position.y < floor) camera.position.y = floor
    camera.lookAt(ahead.lerp(look, share))
    camera.updateMatrixWorld()
  }

  return {
    get name(): SceneName {
      return name
    },
    /** The duel itself waits while the boss is being introduced. */
    get holds(): boolean {
      return name === 'arrival'
    },
    /** Nobody steers while the boss is introduced or stands up again. */
    get locks(): boolean {
      return name === 'arrival' || name === 'rising'
    },
    /** Introduces the boss. */
    arrive() {
      start('arrival')
      flight = ARRIVAL_FLIGHT
      holdUntil = ARRIVAL_HOLD
    },
    /** A beaten boss stands up again. */
    rise() {
      start('rising')
      flight = RISING_FLIGHT
      holdUntil = RISING_HOLD
    },
    felled: () => start('felled'),
    fallen: () => start('fallen'),
    /** Back to the game camera at once. */
    cut: () => start('duel'),
    /** Leaves the introduction early, with a shorter flight. */
    skip() {
      if ((name !== 'arrival' && name !== 'rising') || time < 0.25 || time >= holdUntil) return
      holdUntil = time
      flight = SKIPPED_FLIGHT
    },
    /** Opens the picture from black. */
    fadeIn(seconds = 0.8, hold = 0.12) {
      black = 1
      blackHold = hold
      blackTime = Math.max(0.01, seconds)
      fades.black = 1
    },
    /** Moves the clock on; call once per frame, also while menus are open. */
    tick(dt: number) {
      if (black > 0) {
        if (blackHold > 0) blackHold -= dt
        else black = Math.max(0, black - dt / blackTime)
        fades.black = black * black * (3 - 2 * black)
      }
      if (name === 'duel') return
      time += dt
      if (name === 'arrival') {
        if (!roared && time >= ROAR_AT && time < holdUntil) {
          roared = true
          cues.roar()
        }
        if (time >= holdUntil + flight) {
          start('duel')
          cues.begin()
        }
        return
      }
      if (name === 'rising') {
        if (time < holdUntil + flight) return
        start('duel')
        cues.begin()
        return
      }
      if (name === 'fallen') fades.grey = 0.88 * ease((time - 0.2) / 1.9)
      if (!spoken && time >= WORDS_AT[name]) {
        spoken = true
        cues.verdict(name)
      }
    },
    /** Places the camera after the game camera was updated. Returns the field of view to use. */
    direct(camera: THREE.PerspectiveCamera, cast: Cast, fov: number, calm = false): number {
      if (name === 'duel') return fov
      const wide = camera.aspect > 1.15
      if (name === 'arrival') {
        const close = bossPortrait(cast, time)
        const left = 1 - ease((time - holdUntil) / flight)
        // People who prefer less motion get a cut instead of a flight.
        const share = calm ? (left > 0.5 ? 1 : 0) : left
        blend(camera, share, calm ? 0 : 1.5, calm ? 0 : 2.4)
        return mix(fov, close, share)
      }

      if (side === 0) {
        // Stay on the side the player was already looking from.
        const { boss, hero } = cast
        const toHero = Math.atan2(hero.x - boss.x, hero.z - boss.z)
        const toCamera = Math.atan2(camera.position.x - boss.x, camera.position.z - boss.z)
        side = wrap(toCamera - toHero) < 0 ? -1 : 1
      }
      if (name === 'rising') {
        risingView(cast, time)
        const back = ease((time - holdUntil) / flight)
        const share = calm ? (back < 0.5 && time > 0.3 ? 1 : 0) : ease((time - 0.12) / 0.9) * (1 - back)
        blend(camera, share, calm ? 0 : 0.6 * back, 0)
        return mix(fov, 40, share)
      }
      if (name === 'felled') {
        felledView(cast, time)
        heroView(cast, Math.max(0, time - 3.4), wide)
        const portrait = calm ? (time > 4 ? 1 : 0) : ease((time - 3.3) / 1.8)
        eye.lerp(eye2, portrait)
        eye.y += Math.sin(Math.PI * portrait) * 0.5
        look.lerp(look2, portrait)
        const share = calm ? (time > 0.8 ? 1 : 0) : ease((time - 0.25) / 1.5)
        blend(camera, share, 0, 0)
        return mix(fov, mix(44, 40, portrait), share)
      }

      // Beaten: the camera leaves the hero behind.
      const { hero } = cast
      const turn = Math.atan2(camera.position.x - hero.x, camera.position.z - hero.z) + side * 0.05 * time
      const rise = ease(time / 5)
      eye.set(hero.x + Math.sin(turn) * mix(3, 3.7, rise), 0, hero.z + Math.cos(turn) * mix(3, 3.7, rise))
      ;[eye.x, eye.z] = clampToArena(eye.x, eye.z, -0.6)
      eye.y = hero.y + mix(1.5, 3.9, rise)
      aside(eye, look.set(hero.x, hero.y + 0.3, hero.z), wide ? 0.95 * ease((time - 2.2) / 2) : 0)
      const share = calm ? 0 : ease(time / 2.2)
      blend(camera, share, 0, 0)
      return mix(fov, 46, share)
    },
  }
}

export type Scenes = ReturnType<typeof createScenes>

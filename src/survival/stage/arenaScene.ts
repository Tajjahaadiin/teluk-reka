import * as THREE from 'three'
import { MAP_ARENA_THEMES } from '../arena.ts'
import { CORAL_AT, createCoral } from './coral.ts'
import { createGrass } from './grass.ts'
import { createGround } from './ground.ts'
import { landPictures } from './land.ts'
import type { Mood } from './moods.ts'
import { createMotes } from './motes.ts'
import { createRuins } from './ruins.ts'
import { createSea } from './sea.ts'
import { followSight, type Fighter } from './sight.ts'
import type { Stage } from './stage.ts'

export interface ArenaScene {
  root: THREE.Group
  /** Flames of the braziers, for sounds and sparks. */
  flames: readonly THREE.Vector3[]
  setTheme(mood: Mood, mapLevel: number, enraged: boolean): void
  setRage(on: boolean): void
  press(slot: 0 | 1, x: number, y: number, z: number, radius: number): void
  /** Where the hero stands, for the soft dark spot under the feet. */
  stand(x: number, z: number, size: number): void
  /** Less grass on slow machines, 0..1. */
  setDetail(share: number): void
  setPixels(height: number): void
  /** Call after the camera moved. Ruins that hide the fighters thin out; without them everything stays whole. */
  see(dt: number, camera?: THREE.Camera, hero?: Fighter, foe?: Fighter | null): void
  /** Adds what the title does not show, once the graphics card knows it. */
  complete(warm: Stage['warm']): Promise<void>
  update(dt: number, time: number): void
}

/** The island and everything around it, dressed for one territory at a time. */
export function createArenaScene({ renderer, painter, textures, plaza, begin }: Pick<Stage, 'renderer' | 'painter' | 'textures' | 'plaza' | 'begin'>): ArenaScene {
  const root = new THREE.Group()
  root.name = 'BossArena'
  /** Puts a part into the arena; its shaders are built while the next part is made. */
  function add<T extends THREE.Object3D>(part: T) {
    root.add(part)
    begin(part)
  }
  const pictures = landPictures(textures, plaza)
  const ground = createGround(pictures)
  add(ground.mesh)
  const sea = createSea(textures)
  add(sea.mesh)
  const motes = createMotes()
  add(motes.points)
  const grass = createGrass(pictures)
  add(grass.root)
  const ruins = createRuins(pictures)
  add(ruins.root)
  const coral = createCoral(renderer, painter)
  add(coral.root)
  // Nothing in here moves by itself; skip the matrix work.
  root.traverse(node => {
    node.updateMatrix()
    node.matrixAutoUpdate = false
  })

  const accent = new THREE.Color()
  let rage = 0
  let rageGoal = 0

  return {
    root,
    flames: ruins.flames,
    setTheme(mood, mapLevel, enraged) {
      const theme = MAP_ARENA_THEMES[Math.max(0, Math.min(MAP_ARENA_THEMES.length - 1, mapLevel - 1))]
      accent.setHex(theme.ringEmissive)
      ground.setColors(mood.sand, mood.stone, mood.grass)
      sea.setMood(mood, CORAL_AT)
      ruins.setMood(mood, theme.torchColor)
      coral.setMood(mood)
      grass.setMood(mood)
      motes.setMood(mood, theme.ringEmissive, theme.ambientParticleMode)
      rage = rageGoal = enraged ? 1 : 0
    },
    setRage(on) {
      rageGoal = on ? 1 : 0
    },
    press: grass.press,
    stand: ground.stand,
    setDetail: grass.setShare,
    setPixels(height) {
      motes.setPixels(height)
    },
    see(dt, camera, hero, foe) {
      ruins.setSieved(followSight(dt, camera ?? null, hero, foe))
    },
    async complete(warm) {
      await warm(ruins.gate)
      ruins.gate.updateMatrix()
      ruins.gate.matrixAutoUpdate = false
      root.add(ruins.gate)
      await warm(ruins.sieve)
    },
    update(dt, time) {
      coral.update()
      rage += (rageGoal - rage) * Math.min(1, dt * 2)
      const pulse = 0.5 + 0.5 * Math.sin(time * (1.4 + rage * 3.6))
      ground.setRing(accent, 0.55 + 0.25 * pulse + rage * (1.6 + 1.1 * pulse), rage)
      ruins.setRage(rage)
      motes.setRage(rage)
    },
  }
}

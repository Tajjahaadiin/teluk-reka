import * as THREE from 'three'
import { createBadorg } from '../character/badorg.ts'
import { createGurtorg } from '../character/gurtorg.ts'
import { createKeporg } from '../character/keporg.ts'
import { createHiorg } from '../character/hiorg.ts'
import { createKoiorg } from '../character/koiorg.ts'
import { createKudorg } from '../character/kudorg.ts'
import { createLentorg } from '../character/lentorg.ts'
import { createMantorg } from '../character/mantorg.ts'
import { createNagorg } from '../character/nagorg.ts'
import { createSamorg } from '../character/samorg.ts'
import { createPenyorg } from '../character/penyorg.ts'
import { createRageBoss } from '../character/Ragebosses.ts'
import { createStorg } from '../character/storg.ts'
import { createUborg } from '../character/uborg.ts'
import { createBodyLook } from './effects/body.ts'
import { RISE_TIME } from './engine.ts'
import type { BossConfig, BossId, BossState } from './types.ts'

export interface BossWorld {
  root: THREE.Group
  /** Height of the middle and the top of the current boss above its position. */
  readonly size: { middle: number; top: number }
  /** Where the body is drawn; it trails the rules when they move it in leaps. */
  readonly place: { readonly x: number; readonly y: number; readonly z: number }
  loadBoss(config: BossConfig): void
  /** The boss rears up and shows its strength for a second. */
  roar(): void
  sync(boss: BossState, time: number): void
}

interface BossRig {
  root: THREE.Group
  /** Bodies from the deep read the duel themselves. */
  pose(mode: string, time: number, boss?: BossState): void
  /** Bends, leans and rears by itself: only placed, turned and shaken from here. */
  readonly lively?: boolean
  setRageIntensity?(intensity: number): void
}

function wrapRageBoss(id: Parameters<typeof createRageBoss>[0]): BossRig {
  const b = createRageBoss(id)
  return {
    root: b.root,
    pose: b.pose,
    setRageIntensity: intensity => b.style({ rageIntensity: intensity }),
  }
}

const ROAR_SECONDS = 1.05
/** A body never moves faster than this; what the rules skip is made up at `LAG_RATE` (m/s, 1/s). */
const SWOOP_SPEED = 26
const LEAP_SPEED = 20
const LAG_RATE = 18

const BOSS_FACTORIES: Record<BossId, () => BossRig> = {
  badorg: createBadorg,
  koiorg: createKoiorg,
  keporg: createKeporg,
  storg: createStorg,
  penyorg: createPenyorg,
  mantorg: createMantorg,
  gurtorg: createGurtorg,
  rage_badorg: () => wrapRageBoss('rage_badorg'),
  rage_koiorg: () => wrapRageBoss('rage_koiorg'),
  rage_keporg: () => wrapRageBoss('rage_keporg'),
  rage_storg: () => wrapRageBoss('rage_storg'),
  rage_penyorg: () => wrapRageBoss('rage_penyorg'),
  rage_mantorg: () => wrapRageBoss('rage_mantorg'),
  rage_gurtorg: () => wrapRageBoss('rage_gurtorg'),
  hiorg: createHiorg,
  uborg: createUborg,
  lentorg: createLentorg,
  kudorg: createKudorg,
  nagorg: createNagorg,
  samorg: createSamorg,
}

function disposeObjectTree(node: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  node.traverse(obj => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      if (obj.geometry && !obj.geometry.userData?.shared) {
        geometries.add(obj.geometry)
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of mats) {
        if (m && !m.userData?.shared) materials.add(m)
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material && !obj.material.userData?.shared) {
        materials.add(obj.material)
      }
    }
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) m.dispose()
}

export function createBossWorld(): BossWorld {
  const root = new THREE.Group()
  root.name = 'BossWorld'

  const bossPivot = new THREE.Group()
  bossPivot.name = 'BossPivot'
  root.add(bossPivot)

  // Flash, glowing outline and dissolve of the whole body.
  const look = createBodyLook()
  /** Overlays that cannot dissolve and simply go out, and whether they shine on a living boss. */
  let glows: { object: THREE.Object3D; shines: boolean }[] = []
  /** Blows and dives move the boss at once; the body follows over a few frames. */
  const lag = new THREE.Vector3()
  const place = new THREE.Vector3()
  const size = { middle: 1.2, top: 2.2 }

  let activeRig: BossRig | null = null
  let activeConfig: BossConfig | null = null
  let deathTime = 0
  let arrive = 0
  /** Seconds left of a roar, and its strength right now. */
  let roarTime = 0
  let roaring = 0
  let prevFlash = 0
  let lastSyncTime = 0
  let smoothPitch = 0
  let smoothRoll = 0
  let smoothBob = 0
  let smoothScaleX = 1
  let smoothScaleY = 1
  let smoothScaleZ = 1
  let prevBossX = 0
  let prevBossY = 0
  let prevBossZ = 0
  let prevBossYaw = 0
  let hasPrevPose = false

  function build(config: BossConfig) {
    if (activeRig) {
      bossPivot.remove(activeRig.root)
      disposeObjectTree(activeRig.root)
      activeRig = null
    }
    const rig = BOSS_FACTORIES[config.id]()
    rig.root.scale.setScalar(config.scale)
    glows = []
    rig.root.traverse(obj => {
      const lit = obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial
      if (lit) {
        // Panes of light throw no shadow.
        obj.castShadow = !obj.material.transparent
        obj.receiveShadow = true
      } else if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        glows.push({ object: obj, shines: obj.visible })
      }
    })
    look.patch(rig.root)
    bossPivot.rotation.set(0, 0, 0)
    bossPivot.position.set(0, 0, 0)
    bossPivot.add(rig.root)
    rig.pose(config.poses.idle, 0)
    bossPivot.updateMatrixWorld(true)
    const box = new THREE.Box3()
    const part = new THREE.Box3()
    rig.root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return
      obj.geometry.computeBoundingBox()
      box.union(part.copy(obj.geometry.boundingBox!).applyMatrix4(obj.matrixWorld))
    })
    size.top = box.max.y
    size.middle = (Math.max(0, box.min.y) + box.max.y) / 2

    activeRig = rig
    activeConfig = config
  }

  function loadBoss(config: BossConfig) {
    // Whoever stands there already only gets up again; a new body takes several frames to build.
    if (activeConfig?.id !== config.id) build(config)
    for (const { object, shines } of glows) object.visible = shines
    deathTime = 0
    arrive = 0
    roarTime = roaring = 0
    lag.set(0, 0, 0)
    look.rimColor.setHex(config.accentColor)
    smoothPitch = 0
    smoothRoll = 0
    smoothBob = 0
    smoothScaleX = 1
    smoothScaleY = 1
    smoothScaleZ = 1
    hasPrevPose = false
  }

  /** Glow of the outline: gathering power, rage, or a stunned body. */
  function outline(boss: BossState, time: number): number {
    const { config } = boss
    const basic = boss.attackKind === 'dash' || boss.attackKind === 'slam' || boss.attackKind === 'barrage'
    if (boss.state === 'staggered') {
      look.rimColor.setHex(0xffc24a)
      return 1.1 + 0.5 * Math.sin(time * 9)
    }
    if (boss.state === 'telegraph') {
      const p = boss.telegraphProgress
      // Turns gold in the moment to parry or dodge.
      look.rimColor.setHex(p >= 0.8 ? 0xffe2a0 : basic ? config.accentColor : config.uniqueSkill.color)
      return p >= 0.8 ? 2.6 : p * p * 2.2 + (boss.phase === 2 ? 0.7 : 0)
    }
    if (boss.stance) {
      // Gold as well: whoever strikes now is the one who is parried.
      look.rimColor.setHex(0xffd98a)
      return 1.5 + 0.5 * Math.sin(time * 14)
    }
    look.rimColor.setHex(config.accentColor)
    if (boss.state === 'rise') {
      const left = boss.stateTimer / RISE_TIME
      return 0.12 + 0.75 * Math.sin(Math.PI * left) ** 4
    }
    if (roaring > 0) return roaring * 2.4
    if (boss.enrageFlash > 0) return 1 + boss.enrageFlash * 3
    if (boss.armored) return 1.4
    if (boss.state === 'execute') return basic ? 0.9 : 1.6
    return boss.phase === 2 ? 0.7 : 0
  }

  function resolvePoseMode(boss: BossState): string {
    const { poses, isRage } = boss.config
    if (roaring > 0.05 && boss.state === 'intro') return isRage ? 'rage_transform' : poses.enraged
    if (isRage) {
      if (boss.enrageFlash > 0.05) return 'rage_transform'
      switch (boss.state) {
        case 'chase':
          return poses.move
        case 'execute':
          return boss.attackKind === 'dash' || boss.attackKind === 'slam' || boss.attackKind === 'barrage'
            ? boss.attackKind
            : poses.attack
        case 'telegraph':
          return 'telegraph'
        case 'staggered':
          return 'staggered'
        case 'dead':
          return poses.idle
        case 'intro':
        case 'rise':
        case 'recover':
          return poses.idle
      }
    }
    switch (boss.state) {
      case 'chase':
        return poses.move
      case 'execute':
        return poses.attack
      case 'telegraph':
        return boss.phase === 2 ? poses.enraged : poses.attack
      case 'dead':
      case 'rise':
      case 'staggered':
        return poses.idle
      case 'intro':
      case 'recover':
        return boss.phase === 2 ? poses.enraged : poses.idle
    }
  }

  function sync(boss: BossState, time: number) {
    if (!activeRig || !activeConfig || activeConfig.id !== boss.config.id) {
      loadBoss(boss.config)
    }
    const dt = lastSyncTime > 0 ? Math.min(0.05, Math.max(0, time - lastSyncTime)) : 0
    lastSyncTime = time
    roarTime = Math.max(0, roarTime - dt)
    roaring = Math.min(1, roarTime / 0.35, (ROAR_SECONDS - roarTime) / 0.12)

    if (activeRig) {
      activeRig.setRageIntensity?.(boss.phase === 2 ? 1.0 : 0.35)
      const mode = resolvePoseMode(boss)
      activeRig.pose(mode, time, boss)

      const hitPop = boss.hitFlash > 0 ? 1 + Math.min(0.05, boss.hitFlash * 0.24) : 1
      const enragePop = boss.enrageFlash > 0 ? 1 + Math.sin(boss.enrageFlash * Math.PI * 4) * 0.06 : 1

      const jumpX = boss.x - prevBossX
      const jumpY = boss.y - prevBossY
      const jumpZ = boss.z - prevBossZ
      const jump = Math.hypot(jumpX, jumpZ)
      if (hasPrevPose && dt > 0) {
        const struck = boss.hitFlash > prevFlash && jump < 3
        if (jump > 3.2 && boss.airLift <= 0 && !boss.config.isAbyss) {
          // It vanished and comes back in another place.
          arrive = 1
          lag.set(0, 0, 0)
        } else {
          const late = struck ? 1 : Math.max(0, 1 - (SWOOP_SPEED * dt) / Math.max(1e-4, jump))
          const leap = THREE.MathUtils.clamp(jumpY, -LEAP_SPEED * dt, LEAP_SPEED * dt)
          lag.set(lag.x - jumpX * late, lag.y - jumpY + leap, lag.z - jumpZ * late)
        }
      }
      prevBossX = boss.x
      prevBossY = boss.y
      prevBossZ = boss.z
      prevFlash = boss.hitFlash
      lag.multiplyScalar(Math.exp(-LAG_RATE * dt))
      place.set(boss.x, boss.y, boss.z).add(lag)
      arrive = Math.max(0, arrive - dt * 3.4)

      look.origin.set(boss.x, boss.y, boss.z)
      look.flash = Math.min(1, boss.hitFlash * 4) ** 3 * 0.6
      look.fade = arrive

      if (boss.state === 'dead') {
        // It sinks to its knees, then breaks up into golden dust.
        deathTime += dt
        const fall = 1 - (1 - Math.min(1, deathTime / 0.9)) ** 3
        const gone = THREE.MathUtils.clamp((deathTime - 0.3) / 2, 0, 1)
        look.fade = gone
        look.rim = 1.2 * (1 - gone)
        look.rimColor.setHex(0xffc24a)
        look.flash = Math.max(look.flash, Math.max(0, 1 - deathTime * 2.4))
        bossPivot.position.set(place.x, place.y + smoothBob * (1 - fall) - fall * 0.4, place.z)
        if (activeRig.lively) bossPivot.rotation.set(0, boss.yaw, 0)
        else bossPivot.rotation.set(smoothPitch + (0.42 - smoothPitch) * fall, boss.yaw, smoothRoll + (0.2 - smoothRoll) * fall)
        activeRig.root.scale.setScalar(boss.config.scale)
        bossPivot.visible = gone < 1
        for (const { object } of glows) object.visible = false
      } else {
        deathTime = 0
        bossPivot.visible = true
        look.rim = outline(boss, time)
        const safeStep = dt > 0 ? dt : 0.016
        let yawVel = 0
        let lateralVel = 0
        if (hasPrevPose && dt > 0) {
          if (jump < 4) {
            const vx = jumpX / dt
            const vz = jumpZ / dt
            lateralVel = vx * Math.cos(boss.yaw) - vz * Math.sin(boss.yaw)
          }
          let dYaw = boss.yaw - prevBossYaw
          while (dYaw > Math.PI) dYaw -= Math.PI * 2
          while (dYaw < -Math.PI) dYaw += Math.PI * 2
          yawVel = THREE.MathUtils.clamp(dYaw / dt, -8, 8)
        }
        prevBossYaw = boss.yaw
        hasPrevPose = true

        let targetPitch = 0
        let targetRoll = 0
        let targetSX = 1
        let targetSY = 1
        let targetSZ = 1
        let hoverBob = 0

        const id = boss.config.id.replace(/^rage_/, '')
        const isIdle = boss.state === 'intro' || boss.state === 'recover'
        const isAttack = boss.state === 'telegraph' || boss.state === 'execute'

        // Baseline per-boss idle & chase physical body motion
        if (id === 'badorg') {
          if (isIdle) {
            targetRoll = Math.sin(time * 3.2) * 0.08
            hoverBob = Math.sin(time * 2.8) * 0.06
            targetPitch = Math.sin(time * 2.8) * 0.04
          } else if (boss.state === 'chase') {
            targetRoll = Math.sin(time * 7.6) * 0.16
            hoverBob = Math.abs(Math.sin(time * 6.5)) * 0.09
            targetPitch = 0.1 + Math.sin(time * 6.5) * 0.07
          }
        } else if (id === 'koiorg') {
          if (isIdle) {
            targetRoll = Math.sin(time * 3.6) * 0.06
            hoverBob = Math.sin(time * 3.2) * 0.05
          } else if (boss.state === 'chase') {
            targetRoll = THREE.MathUtils.clamp(-yawVel * 0.16, -0.38, 0.38) + Math.sin(time * 8.4) * 0.09
            targetPitch = 0.14 + Math.sin(time * 8.4) * 0.06
            hoverBob = Math.sin(time * 5.8) * 0.07
          }
        } else if (id === 'keporg') {
          if (isIdle) {
            targetSX = 1.03
            targetSZ = 1.03
            targetSY = 0.97 + Math.sin(time * 2.2) * 0.02
            targetRoll = Math.sin(time * 2.2) * 0.03
          } else if (boss.state === 'chase') {
            targetRoll = Math.sin(time * 5.4) * 0.12
            hoverBob = Math.abs(Math.sin(time * 5.4)) * 0.05
            targetPitch = Math.sin(time * 10.8) * 0.04
          }
        } else if (id === 'storg') {
          targetPitch = Math.sin(time * 2.3) * 0.14
          targetRoll = Math.cos(time * 1.9) * 0.16
          hoverBob = 0.08 + Math.sin(time * 2.8) * 0.1
        } else if (id === 'penyorg') {
          targetSX = 1.05
          targetSZ = 1.05
          targetSY = 0.96
          if (isIdle) {
            targetRoll = Math.sin(time * 2.0) * 0.025
          } else if (boss.state === 'chase') {
            targetRoll = Math.sin(time * 3.6) * 0.04
            hoverBob = Math.abs(Math.sin(time * 3.8)) * 0.025
          }
        } else if (id === 'mantorg') {
          if (isIdle) {
            hoverBob = Math.sin(time * 2.4) * 0.12
            targetPitch = Math.sin(time * 2.4) * 0.05
            targetRoll = Math.sin(time * 1.8) * 0.08
          } else if (boss.state === 'chase') {
            targetRoll =
              THREE.MathUtils.clamp(-lateralVel * 0.08 - yawVel * 0.14, -0.45, 0.45) +
              Math.sin(time * 3.2) * 0.12
            targetPitch = 0.08 + Math.sin(time * 3.2) * 0.07
            hoverBob = Math.sin(time * 3.2) * 0.14
          }
        } else if (id === 'gurtorg') {
          hoverBob = 0.12 + Math.sin(time * 2.1) * 0.14
          targetPitch = -0.04 + Math.sin(time * 1.7) * 0.05
          targetRoll = Math.cos(time * 1.5) * 0.05
          targetSX = 1.03
          targetSY = 1.03
          targetSZ = 1.03
        }

        // Attack overrides (unique skills + boss-specific basic dash / slam / barrage)
        if (boss.attackKind === 'divebomb') {
          if (boss.state === 'telegraph') {
            targetPitch = -0.52
            targetSY = 1.12
            targetSX = 0.94
          } else if (boss.state === 'execute') {
            targetPitch = boss.airLift > 0.2 ? 0.62 : 0.08
            targetSY = boss.airLift > 0.2 ? 1.18 : 0.78
            targetSX = boss.airLift > 0.2 ? 0.88 : 1.24
            targetSZ = boss.airLift > 0.2 ? 1.12 : 1.24
          }
        } else if (boss.attackKind === 'quake' || boss.attackKind === 'cataclysm') {
          if (boss.state === 'telegraph') {
            targetPitch = -0.34 * boss.telegraphProgress
            targetSY = 1 + 0.16 * boss.telegraphProgress
            targetSX = 1 - 0.08 * boss.telegraphProgress
          } else if (boss.state === 'execute') {
            targetPitch = 0.22 * Math.sin(time * 20)
            targetSY = 0.84 + 0.16 * Math.abs(Math.sin(time * 16))
            targetSX = 1.14
            targetSZ = 1.14
          }
        } else if (boss.attackKind === 'blitz' || boss.attackKind === 'dash') {
          if (boss.state === 'telegraph') {
            if (id === 'keporg') {
              targetPitch = -0.36 * (0.4 + 0.6 * boss.telegraphProgress)
              targetSY = 1.12
              targetSX = 1.08
              targetSZ = 0.9
            } else {
              targetPitch = -0.18
              targetSZ = 0.86
              targetSX = 1.1
              if (id === 'koiorg') targetRoll = THREE.MathUtils.clamp(-yawVel * 0.2, -0.4, 0.4)
            }
          } else if (boss.state === 'execute') {
            targetPitch = 0.22
            targetSZ = 1.22
            targetSX = 0.88
            if (id === 'badorg') targetRoll = Math.sin(time * 20) * 0.22
            else if (id === 'koiorg') targetRoll = THREE.MathUtils.clamp(-yawVel * 0.22, -0.42, 0.42) + Math.sin(time * 18) * 0.12
            else if (id === 'mantorg') targetRoll = THREE.MathUtils.clamp(-lateralVel * 0.1, -0.48, 0.48) + Math.sin(time * 8) * 0.14
            else targetRoll = Math.sin(time * 18) * 0.16
          }
        } else if (boss.attackKind === 'slam') {
          if (boss.state === 'telegraph') {
            if (id === 'penyorg') {
              // Armored fortress crouch before slam
              targetSY = 0.76
              targetSX = 1.16
              targetSZ = 1.16
              hoverBob = -0.06
              targetPitch = 0.08
            } else if (id === 'keporg') {
              // Intimidating rear-back before slam
              targetPitch = -0.38 * (0.35 + 0.65 * boss.telegraphProgress)
              targetSY = 1.16
              targetSX = 1.06
              hoverBob = 0.08 * boss.telegraphProgress
            } else {
              targetPitch = -0.26 * boss.telegraphProgress
              targetSY = 1 + 0.12 * boss.telegraphProgress
              hoverBob = 0.12 * boss.telegraphProgress
            }
          } else if (boss.state === 'execute') {
            targetPitch = 0.24
            targetSY = 0.8
            targetSX = 1.18
            targetSZ = 1.18
          }
        } else if (boss.attackKind === 'shell_spin') {
          if (boss.state === 'telegraph') {
            targetSY = 0.78
            targetSX = 1.14
            targetSZ = 1.14
          } else if (boss.state === 'execute') {
            targetSY = 0.82
            targetSX = 1.16
            targetSZ = 1.16
          }
        } else if (boss.attackKind === 'vortex' || boss.attackKind === 'nova' || boss.attackKind === 'barrage') {
          if (isAttack) {
            if (id === 'storg') {
              // Eerie floating gyroscopic star-tilt & pulsing scale while charging barrage/nova
              targetPitch = Math.sin(time * 6.5) * 0.22
              targetRoll = Math.cos(time * 5.5) * 0.26
              const chargePulse = 1 + Math.sin(time * 15) * (boss.state === 'telegraph' ? 0.12 : 0.08)
              targetSX = chargePulse
              targetSY = 1 + (1 - chargePulse) * 0.65
              targetSZ = chargePulse
              hoverBob = 0.14 + Math.sin(time * 8) * 0.12
            } else if (boss.attackKind === 'vortex' || boss.attackKind === 'nova') {
              targetRoll = Math.sin(time * 14) * 0.2
              hoverBob = Math.sin(time * 9) * 0.16
            } else if (id === 'mantorg') {
              targetRoll = THREE.MathUtils.clamp(-lateralVel * 0.08 - yawVel * 0.16, -0.42, 0.42) + Math.sin(time * 6) * 0.12
              targetPitch = boss.state === 'telegraph' ? -0.14 : 0.12
              hoverBob = 0.12 + Math.sin(time * 5.5) * 0.12
            } else if (id === 'koiorg') {
              targetRoll = THREE.MathUtils.clamp(-yawVel * 0.18, -0.36, 0.36) + Math.sin(time * 10) * 0.1
              targetPitch = boss.state === 'telegraph' ? -0.12 : 0.14
            } else if (id === 'gurtorg') {
              hoverBob = 0.28 + Math.sin(time * 4.5) * 0.14
              targetPitch = boss.state === 'telegraph' ? -0.16 : 0.12
              targetRoll = Math.cos(time * 4) * 0.08
            }
          }
        }

        if (id === 'gurtorg' && isAttack) {
          hoverBob = Math.max(hoverBob, 0.26 + Math.sin(time * 4.5) * 0.12)
        }

        if (boss.state === 'staggered') {
          targetPitch = 0.32
          targetRoll = Math.sin(time * 18) * 0.22
          targetSY = 0.88
          targetSX = 1.1
          targetSZ = 1.1
        } else if (roaring > 0) {
          targetPitch = -0.3 * roaring
          targetSY = 1 + (0.12 + Math.sin(time * 46) * 0.02) * roaring
          targetSX = targetSZ = 1 + 0.07 * roaring
          hoverBob = 0.14 * roaring
        } else if (boss.state === 'recover') {
          targetPitch = 0.18
          targetSY = 1 + Math.sin(time * 7) * 0.06
          targetSX = 1 - Math.sin(time * 7) * 0.04
          targetSZ = 1 - Math.sin(time * 7) * 0.04
        }

        if (activeRig.lively) {
          targetPitch = targetRoll = hoverBob = 0
          targetSX = targetSY = targetSZ = 1
        }

        smoothPitch = THREE.MathUtils.damp(smoothPitch, targetPitch, 12, safeStep)
        smoothRoll = THREE.MathUtils.damp(smoothRoll, targetRoll, 12, safeStep)
        smoothBob = THREE.MathUtils.damp(smoothBob, hoverBob, 10, safeStep)
        smoothScaleX = THREE.MathUtils.damp(smoothScaleX, targetSX, 14, safeStep)
        smoothScaleY = THREE.MathUtils.damp(smoothScaleY, targetSY, 14, safeStep)
        smoothScaleZ = THREE.MathUtils.damp(smoothScaleZ, targetSZ, 14, safeStep)

        const baseScale = boss.config.scale * hitPop * enragePop
        bossPivot.position.set(place.x, place.y + smoothBob, place.z)
        bossPivot.rotation.set(smoothPitch, boss.yaw, smoothRoll)
        activeRig.root.scale.set(baseScale * smoothScaleX, baseScale * smoothScaleY, baseScale * smoothScaleZ)
      }
      look.apply(time)
    }
  }

  return {
    root,
    size,
    place,
    loadBoss,
    roar() {
      roarTime = ROAR_SECONDS
    },
    sync,
  }
}

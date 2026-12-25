import * as THREE from 'three'
import { createBadorg } from '../character/badorg.ts'
import { createGurtorg } from '../character/gurtorg.ts'
import { createKeporg } from '../character/keporg.ts'
import { createKoiorg } from '../character/koiorg.ts'
import { createMantorg } from '../character/mantorg.ts'
import { createPenyorg } from '../character/penyorg.ts'
import { createRageBoss } from '../character/Ragebosses.ts'
import { createStorg } from '../character/storg.ts'
import { arenaHeight } from './arena.ts'
import { getProjectileShapeGeometries } from './skillShaders.ts'
import type { BossConfig, BossId, BossState, Projectile } from './types.ts'

export interface BossWorld {
  root: THREE.Group
  loadBoss(config: BossConfig): void
  sync(
    boss: BossState,
    projectiles: readonly Projectile[],
    time: number,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    fog: THREE.Fog,
  ): void
}

interface BossRig {
  root: THREE.Group
  pose(mode: string, time: number): void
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
}

interface ProjectileMeshSlot {
  group: THREE.Group
  coreMesh: THREE.Mesh
  coreMat: THREE.MeshBasicMaterial
  haloMat: THREE.MeshBasicMaterial
  trailMesh: THREE.Mesh
  trailMat: THREE.MeshBasicMaterial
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

  // Tilted torso-height Phase-2 / Stagger energy rings (keeps floor 100% clean for telegraphs!)
  const auraGroup = new THREE.Group()
  auraGroup.name = 'BossEnrageAura'
  auraGroup.visible = false
  const auraOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff7b42,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const auraInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const auraOuter = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.045, 10, 40), auraOuterMat)
  auraOuter.rotation.set(Math.PI * 0.38, 0, 0.25)
  const auraInner = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.025, 8, 36), auraInnerMat)
  auraInner.rotation.set(-Math.PI * 0.36, 0.3, -0.28)
  auraGroup.add(auraOuter, auraInner)
  root.add(auraGroup)

  // 3D Boss Ranged Deflect Barrier (visible when boss.rangedShield is active)
  const rangedShieldGroup = new THREE.Group()
  rangedShieldGroup.name = 'BossRangedDeflectBarrier'
  rangedShieldGroup.visible = false
  const rangedShieldGeo = new THREE.IcosahedronGeometry(1, 1)
  const rangedShieldShellMat = new THREE.MeshBasicMaterial({
    color: 0x4de8ff,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const rangedShieldWireMat = new THREE.MeshBasicMaterial({
    color: 0xa864ff,
    wireframe: true,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const rangedShieldShell = new THREE.Mesh(rangedShieldGeo, rangedShieldShellMat)
  const rangedShieldWire = new THREE.Mesh(rangedShieldGeo, rangedShieldWireMat)
  rangedShieldWire.scale.setScalar(1.02)
  rangedShieldGroup.add(rangedShieldShell, rangedShieldWire)
  rangedShieldGroup.renderOrder = 6
  root.add(rangedShieldGroup)

  // Pooled glowing 3D projectile meshes (7 distinct shapes + additive streak trail)
  const projGeos = getProjectileShapeGeometries()
  const projHaloGeo = new THREE.SphereGeometry(1.48, 10, 8)
  const projTrailGeo = new THREE.PlaneGeometry(0.68, 3.2)
  projTrailGeo.rotateX(-Math.PI / 2)
  projTrailGeo.translate(0, 0, -1.6)
  const projectilePool: ProjectileMeshSlot[] = []
  for (let i = 0; i < 48; i++) {
    const group = new THREE.Group()
    group.visible = false
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const coreMesh = new THREE.Mesh(projGeos.orb, coreMat)
    const trailMesh = new THREE.Mesh(projTrailGeo, trailMat)
    group.add(coreMesh, new THREE.Mesh(projHaloGeo, haloMat), trailMesh)
    root.add(group)
    projectilePool.push({ group, coreMesh, coreMat, haloMat, trailMesh, trailMat })
  }

  let activeRig: BossRig | null = null
  let activeConfig: BossConfig | null = null
  let appliedThemeMapIndex = -1
  let deathProgress = 0
  let lastSyncTime = 0
  let smoothPitch = 0
  let smoothRoll = 0
  let smoothBob = 0
  let smoothScaleX = 1
  let smoothScaleY = 1
  let smoothScaleZ = 1
  let prevBossX = 0
  let prevBossZ = 0
  let prevBossYaw = 0
  let hasPrevPose = false
  let phaseDarken = 0
  const skyBlendTarget = new THREE.Color(0xffffff)
  const duskTarget = new THREE.Color(0x263547)
  const stormTarget = new THREE.Color(0x120816)
  const baseFogColor = new THREE.Color(0xcff2f8)
  const baseHemiColor = new THREE.Color(0xfff8ee)

  function loadBoss(config: BossConfig) {
    if (activeRig) {
      bossPivot.remove(activeRig.root)
      disposeObjectTree(activeRig.root)
      activeRig = null
    }
    const rig = BOSS_FACTORIES[config.id]()
    rig.root.scale.setScalar(config.scale)
    rig.root.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true
        obj.receiveShadow = true
      }
    })
    bossPivot.rotation.set(0, 0, 0)
    bossPivot.position.set(0, 0, 0)
    bossPivot.add(rig.root)

    activeRig = rig
    activeConfig = config
    appliedThemeMapIndex = -1
    phaseDarken = 0
    deathProgress = 0
    smoothPitch = 0
    smoothRoll = 0
    smoothBob = 0
    smoothScaleX = 1
    smoothScaleY = 1
    smoothScaleZ = 1
    hasPrevPose = false
    auraOuterMat.color.setHex(config.accentColor)
    auraInnerMat.color.setHex(0x3ef2d6)
    auraGroup.visible = false
    rangedShieldGroup.visible = false
  }

  function applyTheme(config: BossConfig, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, fog: THREE.Fog) {
    sun.color.setHex(config.sunColor)
    sun.intensity = config.sunIntensity
    baseFogColor.setHex(config.fogColor)
    fog.color.copy(baseFogColor)
    baseHemiColor.setHex(config.skyColor).lerp(skyBlendTarget, 0.35)
    hemi.color.copy(baseHemiColor)
    hemi.groundColor.setHex(config.fogColor)
    hemi.intensity = Math.max(0.85, config.sunIntensity * 0.56)
    appliedThemeMapIndex = config.mapIndex
  }

  function resolvePoseMode(boss: BossState): string {
    const { poses, isRage } = boss.config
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
      case 'staggered':
        return poses.idle
      case 'intro':
      case 'recover':
        return boss.phase === 2 ? poses.enraged : poses.idle
    }
  }

  function sync(
    boss: BossState,
    projectiles: readonly Projectile[],
    time: number,
    sun: THREE.DirectionalLight,
    hemi: THREE.HemisphereLight,
    fog: THREE.Fog,
  ) {
    if (!activeRig || !activeConfig || activeConfig.id !== boss.config.id) {
      loadBoss(boss.config)
    }
    if (appliedThemeMapIndex !== boss.config.mapIndex) {
      applyTheme(boss.config, sun, hemi, fog)
    }

    const dt = lastSyncTime > 0 ? Math.min(0.05, Math.max(0, time - lastSyncTime)) : 0
    lastSyncTime = time

    // Smooth Phase-2 atmosphere darkening (Map 1-7 warm dusk, Map 8-14 storm darken)
    const targetDark = boss.phase === 2 && boss.state !== 'dead' ? 1 : 0
    phaseDarken += (targetDark - phaseDarken) * Math.min(1, dt * 2.2)
    if (phaseDarken > 0.002) {
      const isRageMap = Boolean(boss.config.isRage)
      sun.intensity = boss.config.sunIntensity * (1 - phaseDarken * (isRageMap ? 0.25 : 0.18))
      fog.color.copy(baseFogColor).lerp(isRageMap ? stormTarget : duskTarget, phaseDarken * (isRageMap ? 0.32 : 0.22))
      hemi.color.copy(baseHemiColor).lerp(isRageMap ? stormTarget : duskTarget, phaseDarken * 0.22)
    } else if (appliedThemeMapIndex === boss.config.mapIndex) {
      sun.intensity = boss.config.sunIntensity
      fog.color.copy(baseFogColor)
      hemi.color.copy(baseHemiColor)
    }

    if (activeRig) {
      activeRig.setRageIntensity?.(boss.phase === 2 ? 1.0 : 0.35)
      const mode = resolvePoseMode(boss)
      activeRig.pose(mode, time)

      const hitPop = boss.hitFlash > 0 ? 1 + Math.min(0.12, boss.hitFlash * 0.6) : 1
      const enragePop = boss.enrageFlash > 0 ? 1 + Math.sin(boss.enrageFlash * Math.PI * 4) * 0.06 : 1

      if (boss.state === 'dead') {
        deathProgress = Math.min(1, deathProgress + dt * 1.15)
        const sink = deathProgress * 0.45
        bossPivot.position.set(boss.x, boss.y - sink, boss.z)
        bossPivot.rotation.set(deathProgress * 0.85, boss.yaw, deathProgress * 0.42)
        activeRig.root.scale.setScalar(boss.config.scale * Math.max(0.04, 1 - deathProgress * 0.9))
      } else {
        deathProgress = 0
        const safeStep = dt > 0 ? dt : 0.016
        let yawVel = 0
        let lateralVel = 0
        if (hasPrevPose && dt > 0) {
          const dx = boss.x - prevBossX
          const dz = boss.z - prevBossZ
          if (Math.hypot(dx, dz) < 4) {
            const vx = dx / dt
            const vz = dz / dt
            lateralVel = vx * Math.cos(boss.yaw) - vz * Math.sin(boss.yaw)
          }
          let dYaw = boss.yaw - prevBossYaw
          while (dYaw > Math.PI) dYaw -= Math.PI * 2
          while (dYaw < -Math.PI) dYaw += Math.PI * 2
          yawVel = THREE.MathUtils.clamp(dYaw / dt, -8, 8)
        }
        prevBossX = boss.x
        prevBossZ = boss.z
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
        } else if (boss.state === 'recover') {
          targetPitch = 0.18
          targetSY = 1 + Math.sin(time * 7) * 0.06
          targetSX = 1 - Math.sin(time * 7) * 0.04
          targetSZ = 1 - Math.sin(time * 7) * 0.04
        }

        smoothPitch = THREE.MathUtils.damp(smoothPitch, targetPitch, 12, safeStep)
        smoothRoll = THREE.MathUtils.damp(smoothRoll, targetRoll, 12, safeStep)
        smoothBob = THREE.MathUtils.damp(smoothBob, hoverBob, 10, safeStep)
        smoothScaleX = THREE.MathUtils.damp(smoothScaleX, targetSX, 14, safeStep)
        smoothScaleY = THREE.MathUtils.damp(smoothScaleY, targetSY, 14, safeStep)
        smoothScaleZ = THREE.MathUtils.damp(smoothScaleZ, targetSZ, 14, safeStep)

        const baseScale = boss.config.scale * hitPop * enragePop
        bossPivot.position.set(boss.x, boss.y + smoothBob, boss.z)
        bossPivot.rotation.set(smoothPitch, boss.yaw, smoothRoll)
        activeRig.root.scale.set(baseScale * smoothScaleX, baseScale * smoothScaleY, baseScale * smoothScaleZ)
      }
    }

    // Torso-height tilted Phase-2 aura (Map 1-7 Normal) & Gold Stagger ring (all Maps 1-14)
    // Map 8-14 Rage Bosses already have attachPhase2Overdrive() torso rings, so hide auraGroup except on Stagger!
    const isStaggered = boss.state === 'staggered'
    const isRageMap = Boolean(boss.config.isRage)
    const showAura =
      boss.state !== 'dead' &&
      (isStaggered || (!isRageMap && (boss.phase === 2 || boss.armored)))
    auraGroup.visible = showAura
    if (showAura) {
      const pulse = 1 + 0.09 * Math.sin(time * 7.5)
      const baseRadius = boss.config.radius * (isStaggered ? 1.18 : 1.05)
      auraGroup.position.set(boss.x, boss.y + boss.config.radius * 0.55, boss.z)
      auraGroup.scale.setScalar(baseRadius * pulse)
      auraOuter.rotation.z = time * (isStaggered ? 3.2 : 2.1)
      auraOuter.rotation.y = time * 1.4
      auraInner.rotation.z = -time * (isStaggered ? 3.6 : 2.5)
      if (isStaggered) {
        auraOuterMat.color.setHex(0xffe066)
        auraInnerMat.color.setHex(0xfff4a8)
        auraOuterMat.opacity = 0.72 + 0.24 * Math.sin(time * 12)
        auraInnerMat.opacity = 0.52 + 0.24 * Math.cos(time * 10)
      } else {
        auraOuterMat.color.setHex(boss.config.accentColor)
        auraInnerMat.color.setHex(0xffe066)
        auraOuterMat.opacity = 0.66 + 0.26 * Math.sin(time * 8.5)
        auraInnerMat.opacity = 0.44 + 0.22 * Math.cos(time * 7.0)
      }
    }

    const showRangedShield = boss.rangedShield && boss.state !== 'dead'
    rangedShieldGroup.visible = showRangedShield
    if (showRangedShield) {
      rangedShieldGroup.position.set(boss.x, boss.y + 0.9, boss.z)
      rangedShieldGroup.scale.setScalar(boss.config.radius * 1.15)
      rangedShieldGroup.rotation.y = -time * 1.6
      rangedShieldGroup.rotation.x = Math.sin(time * 2) * 0.15
      rangedShieldShellMat.opacity = 0.2 + 0.06 * Math.sin(time * 6)
      rangedShieldWireMat.opacity = 0.48 + 0.14 * Math.cos(time * 5)
    }

    // Pooled projectiles (7 shapes + directional streak trail)
    const count = Math.min(projectiles.length, projectilePool.length)
    for (let i = 0; i < count; i++) {
      const p = projectiles[i]
      const slot = projectilePool[i]
      const shape = p.shape ?? 'orb'
      slot.group.visible = true
      slot.group.position.set(p.x, p.y, p.z)
      slot.group.scale.setScalar(p.radius)
      const speed = Math.hypot(p.vx, p.vz)
      const heading = speed > 0.2 ? Math.atan2(p.vx, p.vz) : 0
      slot.group.rotation.set(0, heading, 0)
      if (slot.coreMesh.geometry !== projGeos[shape]) {
        slot.coreMesh.geometry = projGeos[shape]
      }
      const spin = p.spinSpeed ?? (shape === 'blade' || shape === 'hex' ? 12 : shape === 'rock' || shape === 'crystal' ? 6 : 0)
      if (shape === 'bolt' || shape === 'spear') {
        slot.coreMesh.rotation.set(0, 0, time * 8 + i)
      } else {
        slot.coreMesh.rotation.set(shape === 'rock' ? time * spin * 0.7 : 0, time * spin + i, 0)
      }
      slot.trailMesh.visible = speed > 1.0
      slot.coreMat.color.setHex(p.color)
      slot.haloMat.color.setHex(p.color)
      slot.trailMat.color.setHex(p.trailColor ?? p.color)
    }
    for (let i = count; i < projectilePool.length; i++) {
      projectilePool[i].group.visible = false
    }
  }

  return { root, loadBoss, sync }
}

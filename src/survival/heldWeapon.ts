import * as THREE from 'three'
import { getWeaponSkinById } from './cosmetics.ts'
import type { EquippedWeaponSkins, WeaponId } from './types.ts'

export interface HeldWeaponController {
  setWeapon(id: WeaponId): void
  setWeaponSkins(equipped: EquippedWeaponSkins): void
  setGlow(intensity: number): void
  triggerSwing(weapon: WeaponId, comboStep: 0 | 1 | 2, spin?: boolean): void
  update(dt: number): void
}

interface GlowEntry {
  material: THREE.MeshStandardMaterial
  baseIntensity: number
}

/**
 * Builds and attaches the 3 procedural combat weapons onto the player's right hand (`ArmR`).
 * Note: `createPlayer()` scales the character rig by `~0.498`, so local weapon dimensions are
 * authored in character-rig space to appear properly proportioned in world meters.
 */
export function createHeldWeapon(playerRoot: THREE.Group): HeldWeaponController {
  const armR = playerRoot.getObjectByName('ArmR')
  const mount = new THREE.Group()
  mount.name = 'HeldWeaponMount'

  // `body.ts` bends ArmR forward-outward with the glove around (-0.44, 0.095, 0.41) in ArmR local space.
  // Attach directly in ArmR local coordinates (player.ts scales the parent model by ~0.498, so world Box3
  // would halve those values).
  if (armR) {
    mount.position.set(-0.44, 0.095, 0.44)
    mount.rotation.set(0.08, -0.06, 0)
    mount.scale.setScalar(1.24)
    armR.add(mount)
  } else {
    mount.position.set(-0.22, 0.62, 0.22)
    playerRoot.add(mount)
  }

  const restPos = mount.position.clone()
  const restRot = { x: mount.rotation.x, y: mount.rotation.y, z: mount.rotation.z }

  const glowEntries: GlowEntry[] = []
  const trackGlow = (mat: THREE.MeshStandardMaterial, baseIntensity: number) => {
    glowEntries.push({ material: mat, baseIntensity })
    return mat
  }

  // Per-weapon materials so equipping a skin on one weapon never tints the others
  const fistsBodyMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, metalness: 0.72, roughness: 0.28 })
  const spearShaftMat = new THREE.MeshStandardMaterial({ color: 0x263445, metalness: 0.78, roughness: 0.26 })
  const spearTrimMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, metalness: 0.72, roughness: 0.28 })
  const spearFinMat = new THREE.MeshStandardMaterial({ color: 0x1e8b9c, metalness: 0.45, roughness: 0.32 })
  const blasterGripMat = new THREE.MeshStandardMaterial({ color: 0x263445, metalness: 0.78, roughness: 0.26 })
  const blasterBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e8b9c, metalness: 0.45, roughness: 0.32 })
  const blasterTrimMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, metalness: 0.72, roughness: 0.28 })

  // 1. Fists: glowing golden energy knuckle gauntlet around hand
  const fistsGroup = new THREE.Group()
  fistsGroup.name = 'WeaponFists'
  const goldGlow = trackGlow(
    new THREE.MeshStandardMaterial({
      color: 0xffe082,
      emissive: 0xffb703,
      emissiveIntensity: 1.5,
      metalness: 0.35,
      roughness: 0.2,
    }),
    1.5,
  )
  const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.26), fistsBodyMat)
  knuckleBar.position.set(0, 0.02, 0.14)
  fistsGroup.add(knuckleBar)

  const energyBand = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 10, 24), goldGlow)
  energyBand.position.set(0, 0, 0.04)
  fistsGroup.add(energyBand)

  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 6), goldGlow)
    spike.rotation.x = Math.PI / 2
    spike.position.set(-0.105 + i * 0.07, 0.03, 0.28)
    fistsGroup.add(spike)
  }
  mount.add(fistsGroup)

  // 2. Pulse Spear: sleek sci-fi metallic shaft + glowing cyan plasma spearhead blade
  const spearGroup = new THREE.Group()
  spearGroup.name = 'WeaponPulseSpear'
  const cyanPlasma = trackGlow(
    new THREE.MeshStandardMaterial({
      color: 0xa8fff6,
      emissive: 0x2ef2d8,
      emissiveIntensity: 1.8,
      metalness: 0.2,
      roughness: 0.15,
    }),
    1.8,
  )

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 2.35, 12), spearShaftMat)
  shaft.rotation.x = Math.PI / 2
  shaft.position.set(0, 0, 0.55)
  spearGroup.add(shaft)

  const pommel = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), spearTrimMat)
  pommel.rotation.x = -Math.PI / 2
  pommel.position.set(0, 0, -0.68)
  spearGroup.add(pommel)

  for (const zOff of [-0.08, 0.32, 1.32]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.1, 12), spearTrimMat)
    collar.rotation.x = Math.PI / 2
    collar.position.set(0, 0, zOff)
    spearGroup.add(collar)
  }

  const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 18), cyanPlasma)
  guardRing.position.set(0, 0, 1.44)
  spearGroup.add(guardRing)

  const bladeCore = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.72, 4), cyanPlasma)
  bladeCore.rotation.x = Math.PI / 2
  bladeCore.rotation.z = Math.PI / 4
  bladeCore.scale.set(1.25, 1, 0.48)
  bladeCore.position.set(0, 0, 1.9)
  spearGroup.add(bladeCore)

  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.18, 0.36), spearFinMat)
    fin.position.set(side * 0.09, 0, 1.56)
    fin.rotation.y = side * 0.22
    spearGroup.add(fin)
  }
  mount.add(spearGroup)

  // 3. Pulse Blaster: compact futuristic brass/teal plasma pistol with glowing cyan barrel tip
  const blasterGroup = new THREE.Group()
  blasterGroup.name = 'WeaponPulseBlaster'
  const blasterCyan = trackGlow(
    new THREE.MeshStandardMaterial({
      color: 0xb0f4ff,
      emissive: 0x38d9ff,
      emissiveIntensity: 1.9,
      metalness: 0.2,
      roughness: 0.15,
    }),
    1.9,
  )

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.15), blasterGripMat)
  grip.position.set(0, -0.08, 0.02)
  grip.rotation.x = -0.22
  blasterGroup.add(grip)

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.19, 0.56), blasterBodyMat)
  receiver.position.set(0, 0.1, 0.24)
  blasterGroup.add(receiver)

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.48), blasterTrimMat)
  topRail.position.set(0, 0.21, 0.26)
  blasterGroup.add(topRail)

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.3, 12), blasterGripMat)
  barrel.rotation.x = Math.PI / 2
  barrel.position.set(0, 0.11, 0.62)
  blasterGroup.add(barrel)

  const muzzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.12, 12), blasterCyan)
  muzzleTip.rotation.x = Math.PI / 2
  muzzleTip.position.set(0, 0.11, 0.79)
  blasterGroup.add(muzzleTip)

  const muzzleHalo = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 8, 18), blasterCyan)
  muzzleHalo.position.set(0, 0.11, 0.74)
  blasterGroup.add(muzzleHalo)
  mount.add(blasterGroup)

  const weapons: Record<WeaponId, THREE.Group> = {
    fists: fistsGroup,
    pulse_spear: spearGroup,
    pulse_blaster: blasterGroup,
  }

  let baseGlowScale = 1
  let glowBoost = 0
  let offX = 0
  let offY = 0
  let offZ = 0
  let rotX = 0
  let rotY = 0
  let rotZ = 0
  let recoverRate = 13

  function applyGlow() {
    const scale = Math.max(0.15, baseGlowScale + glowBoost)
    for (const entry of glowEntries) {
      entry.material.emissiveIntensity = entry.baseIntensity * scale
    }
  }

  function setWeapon(id: WeaponId) {
    for (const [key, group] of Object.entries(weapons) as [WeaponId, THREE.Group][]) {
      group.visible = key === id
    }
  }

  function setWeaponSkins(equipped: EquippedWeaponSkins) {
    // Fists
    const fistsSkin = equipped.fists ? getWeaponSkinById(equipped.fists) : undefined
    fistsBodyMat.color.setHex(fistsSkin ? fistsSkin.primaryColor : 0xd9a13b)
    goldGlow.color.setHex(fistsSkin ? fistsSkin.trimColor : 0xffe082)
    goldGlow.emissive.setHex(fistsSkin ? fistsSkin.accentColor : 0xffb703)

    // Pulse Spear
    const spearSkin = equipped.pulse_spear ? getWeaponSkinById(equipped.pulse_spear) : undefined
    spearShaftMat.color.setHex(spearSkin ? spearSkin.primaryColor : 0x263445)
    spearTrimMat.color.setHex(spearSkin ? spearSkin.trimColor : 0xd9a13b)
    spearFinMat.color.setHex(spearSkin ? spearSkin.trimColor : 0x1e8b9c)
    cyanPlasma.color.setHex(spearSkin ? spearSkin.accentColor : 0xa8fff6)
    cyanPlasma.emissive.setHex(spearSkin ? spearSkin.accentColor : 0x2ef2d8)

    // Pulse Blaster
    const blasterSkin = equipped.pulse_blaster ? getWeaponSkinById(equipped.pulse_blaster) : undefined
    blasterBodyMat.color.setHex(blasterSkin ? blasterSkin.primaryColor : 0x1e8b9c)
    blasterTrimMat.color.setHex(blasterSkin ? blasterSkin.trimColor : 0xd9a13b)
    blasterGripMat.color.setHex(blasterSkin ? 0x1c222e : 0x263445)
    blasterCyan.color.setHex(blasterSkin ? blasterSkin.accentColor : 0xb0f4ff)
    blasterCyan.emissive.setHex(blasterSkin ? blasterSkin.accentColor : 0x38d9ff)
  }

  function setGlow(intensity: number) {
    baseGlowScale = Math.max(0.15, intensity)
    applyGlow()
  }

  function triggerSwing(weapon: WeaponId, comboStep: 0 | 1 | 2, spin = false) {
    if (weapon === 'fists') {
      recoverRate = 16
      if (spin) {
        offX = 0.22
        offY = 0.06
        offZ = 0.34
        rotX = -0.14
        rotY = Math.PI * 0.85
        rotZ = 0.3
        glowBoost = 2.6
      } else {
        offX = comboStep === 1 ? 0.14 : -0.1
        offY = comboStep === 2 ? 0.12 : 0.04
        offZ = comboStep === 2 ? 0.48 : 0.42
        rotX = -0.18
        rotY = comboStep === 1 ? -0.16 : 0.16
        rotZ = comboStep === 1 ? -0.32 : 0.28
        glowBoost = comboStep === 2 ? 2.8 : 2.2
      }
      return
    }

    if (weapon === 'pulse_spear') {
      recoverRate = spin ? 10 : 12
      if (spin) {
        offX = 0.28
        offY = 0.05
        offZ = 0.42
        rotX = 0.06
        rotY = -Math.PI * 1.35
        rotZ = Math.PI / 2 - 0.12
        glowBoost = 2.1
      } else if (comboStep === 0) {
        // Horizontal sweep arc
        offX = -0.24
        offY = 0.02
        offZ = 0.22
        rotX = 0.08
        rotY = 1.35
        rotZ = 1.25
        glowBoost = 1.2
      } else if (comboStep === 1) {
        // Forward lance thrust (+0.55 Z lunge)
        offX = 0.04
        offY = 0.02
        offZ = 0.55
        rotX = 0.05
        rotY = 0.04
        rotZ = 0
        glowBoost = 1.5
      } else {
        // Overhead slam tilt
        offX = 0.06
        offY = -0.18
        offZ = 0.32
        rotX = 1.05
        rotY = -0.12
        rotZ = 0.18
        glowBoost = 2.2
      }
      return
    }

    // pulse_blaster: sharp upward muzzle recoil kick that recovers smoothly
    recoverRate = 14
    offX = 0
    offY = 0.04
    offZ = -0.16
    rotX = -0.35
    rotY = 0
    rotZ = comboStep === 1 ? -0.04 : 0.04
    glowBoost = 1.8
  }

  function update(dt: number) {
    const safeDt = Math.min(0.05, Math.max(0, dt))
    if (safeDt <= 0) return

    offX = THREE.MathUtils.damp(offX, 0, recoverRate, safeDt)
    offY = THREE.MathUtils.damp(offY, 0, recoverRate, safeDt)
    offZ = THREE.MathUtils.damp(offZ, 0, recoverRate, safeDt)
    rotX = THREE.MathUtils.damp(rotX, 0, recoverRate, safeDt)
    rotY = THREE.MathUtils.damp(rotY, 0, recoverRate, safeDt)
    rotZ = THREE.MathUtils.damp(rotZ, 0, recoverRate, safeDt)

    mount.position.set(restPos.x + offX, restPos.y + offY, restPos.z + offZ)
    mount.rotation.set(restRot.x + rotX, restRot.y + rotY, restRot.z + rotZ)

    if (glowBoost > 0.001) {
      glowBoost = THREE.MathUtils.damp(glowBoost, 0, 11, safeDt)
      if (glowBoost < 0.001) glowBoost = 0
      applyGlow()
    }
  }

  setWeapon('fists')

  return { setWeapon, setWeaponSkins, setGlow, triggerSwing, update }
}

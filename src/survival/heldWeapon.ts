import * as THREE from 'three'
import { makeBlaster } from './gear/blasters.ts'
import { Craft, GOLD, craftMaterial, finish, hoop, lathe, put } from './gear/craft.ts'
import { makeFists } from './gear/fists.ts'
import type { Held } from './gear/held.ts'
import { makeSpear } from './gear/spears.ts'
import type { EquippedWeaponSkins, WeaponId, WeaponSkinId } from './types.ts'

/** Weapon joints of the hero's pose, relative to the grip. */
export interface ToolPose {
  readonly toolX: number
  readonly toolY: number
  readonly toolZ: number
  readonly toolRX: number
  readonly toolRY: number
  readonly toolRZ: number
}

export interface HeldWeaponController {
  setWeapon(id: WeaponId): void
  setWeaponSkins(equipped: EquippedWeaponSkins): void
  setGlow(intensity: number): void
  /** Short burst of extra glow, for example when a swing starts. */
  pulse(strength: number): void
  /** Swaps the weapon for the healing flask while drinking. */
  setFlask(visible: boolean): void
  /** World positions of the striking edge, from its base to its tip. */
  edge(base: THREE.Vector3, tip: THREE.Vector3): void
  readonly color: THREE.Color
  /** Builds a weapon ahead of time, so nobody waits when it is drawn. */
  build(id: WeaponId): THREE.Object3D
  update(dt: number, pose: ToolPose): void
}

// Striking edge along each weapon's own +Z axis: from, to, height.
const EDGES: Record<WeaponId, readonly [from: number, to: number, y: number]> = {
  fists: [0.02, 0.36, 0.03],
  pulse_spear: [1.2, 2.24, 0],
  pulse_blaster: [0.5, 0.84, 0.11],
}

/** Builds one weapon on its own, for the hand or for a picture of it. */
export function makeWeapon(id: WeaponId, skin?: WeaponSkinId): Held {
  if (id === 'fists') return makeFists(skin)
  return id === 'pulse_spear' ? makeSpear(skin) : makeBlaster(skin)
}

/** A stoppered bottle with a warm, glowing draught. */
function makeFlask(): THREE.Mesh {
  const craft = new Craft()
  craft.add(
    lathe([[0, -0.17], [0.1, -0.165], [0.135, -0.1], [0.13, 0], [0.07, 0.09], [0.045, 0.13], [0.045, 0.2]], 40),
    finish(0xffa24a, 0, 0.08), null,
    (skin, _u, _v, at) => {
      // Filled to the shoulder.
      skin.glow = at.y < 0.03 ? 1.5 : 0.35
    },
  )
  craft.add(hoop(0.058, 0.016, 0.018, 40), GOLD, put(0, 0.13, 0))
  craft.add(lathe([[0, -0.195], [0.112, -0.19], [0.118, -0.17], [0.1, -0.15], [0, -0.15]], 40), GOLD)
  craft.add(lathe([[0, 0.18], [0.034, 0.185], [0.05, 0.22], [0.04, 0.26], [0, 0.27]], 32), finish(0x6b4226, 0, 0.7))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    craft.add(hoop(0.137, 0.006, 0.01, 40), GOLD, put(0, -0.035, 0, Math.PI / 2, a / 2, 0, 1, 1, 0.98))
  }
  return craft.mesh('Botol', craftMaterial())
}

/**
 * Hangs the chosen weapon on the player's right hand (`ArmR`). Weapons are built
 * when they are first needed and thrown away when their skin changes.
 */
export function createHeldWeapon(playerRoot: THREE.Group, prepare?: (node: THREE.Object3D) => void): HeldWeaponController {
  const armR = playerRoot.getObjectByName('ArmR')
  const mount = new THREE.Group()
  mount.name = 'HeldWeaponMount'

  // `body.ts` bends ArmR forward and outward; the glove sits around (-0.44, 0.095, 0.41) in the arm's own space.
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

  const skins: Partial<Record<WeaponId, WeaponSkinId>> = {}
  const built: Partial<Record<WeaponId, { skin: WeaponSkinId | undefined; held: Held }>> = {}
  const flask = makeFlask()
  flask.position.set(0, 0.06, 0.12)
  flask.rotation.x = 0.5
  flask.visible = false
  mount.add(flask)
  prepare?.(flask)

  let current: WeaponId = 'fists'
  let drinking = false
  let heat = 1
  let boost = 0
  let clock = 0
  const color = new THREE.Color()

  function weapon(id = current): Held {
    const ready = built[id]
    if (ready && ready.skin === skins[id]) return ready.held
    if (ready) {
      ready.held.root.removeFromParent()
      ready.held.root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return
        node.geometry.dispose()
        ;(node.material as THREE.Material).dispose()
      })
    }
    const held = makeWeapon(id, skins[id])
    built[id] = { skin: skins[id], held }
    mount.add(held.root)
    prepare?.(held.root)
    return held
  }

  function show() {
    const held = weapon()
    for (const entry of Object.values(built)) entry.held.root.visible = !drinking && entry.held === held
    flask.visible = drinking
    color.copy(held.color)
  }

  function setWeapon(id: WeaponId) {
    current = id
    show()
  }

  function build(id: WeaponId) {
    const { root } = weapon(id)
    show()
    return root
  }

  function setFlask(visible: boolean) {
    if (visible === drinking) return
    drinking = visible
    show()
  }

  function setWeaponSkins(equipped: EquippedWeaponSkins) {
    for (const id of ['fists', 'pulse_spear', 'pulse_blaster'] as const) skins[id] = equipped[id]
    show()
  }

  function setGlow(intensity: number) {
    heat = Math.max(0.15, intensity)
  }

  function pulse(strength: number) {
    boost = Math.max(boost, strength)
  }

  function edge(base: THREE.Vector3, tip: THREE.Vector3) {
    const [from, to, y] = EDGES[current]
    mount.updateWorldMatrix(true, false)
    base.set(0, y, from).applyMatrix4(mount.matrixWorld)
    tip.set(0, y, to).applyMatrix4(mount.matrixWorld)
  }

  function update(dt: number, pose: ToolPose) {
    // Only the spear can slide through the glove; the others are worn or gripped.
    const slide = current === 'pulse_spear' && !drinking ? 1 : 0
    mount.position.set(restPos.x + pose.toolX, restPos.y + pose.toolY, restPos.z + pose.toolZ * slide)
    mount.rotation.set(restRot.x + pose.toolRX * (drinking ? 0 : 1), restRot.y + pose.toolRY, restRot.z + pose.toolRZ)
    const step = Math.min(0.05, Math.max(0, dt))
    clock += step
    boost = boost < 0.001 ? 0 : THREE.MathUtils.damp(boost, 0, 6, step)
    weapon().update(step, clock, heat + boost)
  }

  show()

  return { setWeapon, setWeaponSkins, setGlow, pulse, setFlask, edge, color, build, update }
}

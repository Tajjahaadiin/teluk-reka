import * as THREE from 'three'
import { dragonHorns, drownedCrown, jellyHood, scallopShield, sharkPauldron, wreckLanterns } from './gear/abysswear.ts'
import { abyssRings, prismStars, supernovaHalo } from './gear/auras.ts'
import { eclipseWings, koiRibbons, mantaWings, reactorPack, turtleShell } from './gear/backwear.ts'
import { cape } from './gear/cape.ts'
import { crabPauldron, magmaGuard, turbine } from './gear/emblems.ts'
import { clownFin, kabuto, seaCrown } from './gear/headwear.ts'
import type { Piece, Rig, Wear } from './gear/piece.ts'
import type { CosmeticId, CosmeticSlot, EquippedCosmetics } from './types.ts'

export interface WearableController {
  sync(equipped: EquippedCosmetics): void
  update(dt: number, time: number, tumble?: number): void
  dispose(): void
}

type Maker = (rig: Rig) => Piece

/** Worn when the back slot is empty. */
const PLAIN = 'cape'
type PieceId = CosmeticId | typeof PLAIN

const MAKERS: Record<PieceId, Maker> = {
  cape,
  badorg_crest: clownFin,
  gurtorg_royal_crown: seaCrown,
  rage_koiorg_kabuto: kabuto,
  koiorg_ribbons: koiRibbons,
  penyorg_shell: turtleShell,
  mantorg_night_wings: mantaWings,
  rage_penyorg_reactor: reactorPack,
  rage_mantorg_eclipse_wings: eclipseWings,
  keporg_pauldron: crabPauldron,
  rage_badorg_turbine: turbine,
  rage_keporg_magma_guard: magmaGuard,
  storg_prism_stars: prismStars,
  rage_storg_halo: supernovaHalo,
  rage_gurtorg_overlord_set: abyssRings,
  hiorg_jaw_guard: sharkPauldron,
  uborg_hood: jellyHood,
  lentorg_lanterns: wreckLanterns,
  kudorg_shell_shield: scallopShield,
  nagorg_horns: dragonHorns,
  samorg_crown: drownedCrown,
}

/** Builds one costume part on its own, for the hero or for a picture of it. */
export function makePiece(id: PieceId, rig: Rig): Piece {
  return MAKERS[id](rig)
}

function throwAway(node: THREE.Object3D) {
  node.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose()
  })
}

const SOCKETS: Record<CosmeticSlot, string> = {
  head: 'SocketHead', back: 'SocketBack', emblem: 'SocketEmblem', aura: 'SocketAura',
}
const SLOTS = Object.keys(SOCKETS) as CosmeticSlot[]

/**
 * Dresses the hero. `prepare` sees every new part before it is first drawn, so
 * the hero's own light effects cover the costume too.
 */
export function createWearableController(playerRoot: THREE.Group, prepare?: (node: THREE.Object3D) => void): WearableController {
  const joint = (name: string) => playerRoot.getObjectByName(name) ?? playerRoot
  const head = joint('SocketHead').parent ?? playerRoot
  const chest = joint('SocketBack').parent ?? playerRoot
  const rig: Rig = { chest, head }
  const worn = new Map<CosmeticSlot, { id: PieceId; piece: Piece }>()

  function takeOff(slot: CosmeticSlot) {
    const part = worn.get(slot)
    if (!part) return
    part.piece.dispose?.()
    part.piece.root.removeFromParent()
    throwAway(part.piece.root)
    worn.delete(slot)
  }

  function sync(equipped: EquippedCosmetics) {
    for (const slot of SLOTS) {
      const id: PieceId | undefined = equipped[slot] ?? (slot === 'back' ? PLAIN : undefined)
      if (worn.get(slot)?.id === id) continue
      takeOff(slot)
      if (!id) continue
      const part = makePiece(id, rig)
      joint(part.shoulder ? 'SocketShoulderL' : SOCKETS[slot]).add(part.root)
      prepare?.(part.root)
      worn.set(slot, { id, piece: part })
    }
  }

  const wear: Wear = { dt: 0, time: 0, ahead: 0, aside: 0, rise: 0, tumble: 0 }
  const here = new THREE.Vector3()
  const last = new THREE.Vector3()
  const heading = new THREE.Quaternion()
  let known = false

  function update(dt: number, time: number, tumble = 0) {
    const body = playerRoot.parent ?? playerRoot
    body.updateWorldMatrix(true, true)
    here.setFromMatrixPosition(body.matrixWorld)
    wear.dt = dt
    wear.time = time
    wear.tumble = tumble
    if (dt > 0) {
      last.subVectors(here, last).divideScalar(dt)
      if (!known || last.length() > 30) last.setScalar(0)
      last.applyQuaternion(body.getWorldQuaternion(heading).invert())
      wear.ahead = THREE.MathUtils.damp(wear.ahead, last.z, 14, dt)
      wear.aside = THREE.MathUtils.damp(wear.aside, last.x, 14, dt)
      wear.rise = THREE.MathUtils.damp(wear.rise, last.y, 14, dt)
      last.copy(here)
      known = true
    }
    for (const { piece } of worn.values()) piece.update?.(wear)
  }

  function dispose() {
    for (const slot of SLOTS) takeOff(slot)
  }

  return { sync, update, dispose }
}

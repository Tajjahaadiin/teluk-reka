import * as THREE from 'three'
import type { Point } from './terrain'
import { createWorldStructures } from './worldStructures'

import { createLab } from './character/lab'
import { createStasiun } from './character/stasiun'
import { createObservatorium } from './character/observatorium'
import { createHanggar } from './character/hanggar'

import { createKapten } from './character/kapten'
import { createDroid } from './character/droid'
import { createIlmuwan } from './character/ilmuwan'
import { createTeknisi } from './character/teknisi'

import { createBadorg } from './character/badorg'
import { createKoiorg } from './character/koiorg'
import { createKeporg } from './character/keporg'
import { createStorg } from './character/storg'
import { createPenyorg } from './character/penyorg'
import { createMantorg } from './character/mantorg'
import { createGurtorg } from './character/gurtorg'

import { createBatu } from './character/batu'
import { createFlowerTree } from './character/flower-tree'
import { createPohonPisang } from './character/pohon-pisang'
import { createSemakBunga } from './character/semak-bunga'
import { createSemakPakis } from './character/semak-pakis'
import { plant } from './plant'
import { actorLod } from './actorLod'
import { createCollectibles } from './worldCollectibles'
import { resolvePlayerNpcCollisions, type NpcCollider } from './worldNpcCollision'

interface Actor {
  root: THREE.Group
  pose: (mode: string, time: number) => void
}

export function createWorldExpansion() {
  const root = new THREE.Group()
  root.name = 'WorldExpansion'
  root.add(createWorldStructures().root)
  function sector(name: string) {
    const group = new THREE.Group()
    group.name = name
    root.add(group)
    return group
  }
  const south = sector('SectorSouth'), west = sector('SectorWest')
  const north = sector('SectorNorth'), east = sector('SectorEast'), bay = sector('Bay')
  const collectibles = createCollectibles(root)

  function place(parent: THREE.Group, actor: Actor, x: number, z: number, scale: number, y = 0, yaw = 0) {
    actor.root.position.set(x, y, z)
    actor.root.rotation.y = yaw
    actor.root.scale.setScalar(scale)
    parent.add(actor.root)
    return actor
  }
  // Adventure stage: -1 preserves the default Lab view, 0..11 is the active
  // quest, 12 is the restored bay where every resident is back at work.
  let adventureStage = -1
  const buildings: [Actor, string][] = [
    [place(west, createLab(), -27, -7, .96), 'ombak'],
    [place(west, createStasiun(), -22, 6, .71), 'lengan'],
    [place(north, createObservatorium(), 5, -22, .77, 2.4), 'angin'],
    [place(east, createHanggar(), 28, 1, .94), 'ombak'],
  ]
  const npcs = [
    { id: 'kapten', actor: place(south, createKapten(), -2, 21, .67, 0, .55), greet: 'salute', idle: 'still' },
    { id: 'ilmuwan', actor: place(west, createIlmuwan(), -23, -4, .66, 0, .3), greet: 'wave', idle: 'still' },
    { id: 'droid', actor: place(north, createDroid(), 3, -15, .33, .62, -.65), greet: 'happy', idle: 'still' },
    { id: 'teknisi', actor: place(east, createTeknisi(), 25, 4, .65, 0, -1.2), greet: 'wave', idle: 'work' },
  ]
  const colliders: NpcCollider[] = npcs.map(({ id, actor: { root: mesh } }) => ({
    id, mesh, isDrone: id === 'droid', radius: .42, baseY: mesh.position.y,
  }))

  // Flowering welcome grove, lagoon rainforest, high garden and rocky shipyard.
  plant(root, createFlowerTree, [
    [-7.4, 21, .4, 1.35], [-30.6, 3, 1.1, 1.25], [1, -25, -.6, 1.04],
  ], true)
  plant(root, createPohonPisang, [
    [-5.6, 22.9, .7, .93], [7.6, 20, 2.2, 1.05], [-30.3, -2.4, .3, 1.2],
    [-26.8, 7, 1.1, 1.05], [-7.6, -21.2, -.5, .88], [28, -6.6, .8, 1.15], [30, -5.1, 2, .8],
  ], true)
  plant(root, createSemakBunga, [
    [-6, 20.8, .5, .64], [6.9, 21, 1, .68], [-29.7, 4.3, 1.2, .64],
    [-6.9, -20, -.8, .58], [7.7, -20.6, 2, .58], [-8.7, -16.9, .6, .66],
  ])
  plant(root, createSemakPakis, [
    [-8.8, 20, .8, .46], [-30, .9, 1.6, .53], [-27.6, 6, -.9, .5],
    [-29.7, -5.1, .3, .52], [28.8, -5.5, .4, .42], [8.8, -17, .7, .48],
  ])
  plant(root, createBatu, [
    [-8, 22.6, .6, .58], [-31, 1.4, -.9, .52], [-9.8, -22, 1.4, .66],
    [9.9, -23, -.2, .8], [29, 6.2, 1.4, .74], [28, 7, -.9, .47], [30.6, -3, .5, .68],
  ])

  function marine(parent: THREE.Group, actor: Actor, scale: number, x = 0, z = 0, y = 0, yaw = 0) {
    actor.root.traverse(o => { o.castShadow = false })
    return place(parent, actor, x, z, scale, y, yaw)
  }
  const badorg = marine(west, createBadorg(), .15)
  const koiorg = marine(west, createKoiorg(), .15)
  const penyorg = marine(bay, createPenyorg(), .32)
  const mantorg = marine(bay, createMantorg(), .32)
  const keporg = marine(west, createKeporg(), .21, -28.3, 3.2, -.06, 1.1)
  const storg = marine(west, createStorg(), .22, -26.8, -1.4, -.53, .4)
  const gurtorg = marine(east, createGurtorg(), .34, 12.3, 2.8, -.59, -1.1)

  const levels = new Map<Actor, ReturnType<typeof actorLod>>()
  for (const [actor] of buildings) levels.set(actor, actorLod(actor.root, 21))
  for (const { actor } of npcs) levels.set(actor, actorLod(actor.root, 11, true))
  for (const actor of [badorg, koiorg, penyorg, mantorg, keporg, storg, gurtorg]) {
    levels.set(actor, actorLod(actor.root, 12))
  }

  function update(t: number, playerPos: Point, camPos?: THREE.Vector3, dt = .016): [number, number] {
    const { position } = resolvePlayerNpcCollisions([...playerPos], colliders, dt)
    const [px, pz] = position
    // Keep architecture visible in overview; cull entire articulated rigs at distance.
    function animate(actor: Actor, mode: string, range: number) {
      const distance = camPos ? camPos.distanceToSquared(actor.root.position) : 0
      actor.root.visible = distance <= range * range
      if (actor.root.visible && levels.get(actor)!(distance)) actor.pose(mode, t)
    }
    for (const [actor, mode] of buildings) animate(actor, mode, Infinity)
    for (const { id, actor, idle, greet } of npcs) {
      const { x, z } = actor.root.position
      animate(actor, Math.hypot(px - x, pz - z) < 3.2 ? greet : contextualPose(id, idle), 38)
    }
    collectibles.update(t)

    function swim(actor: Actor, cx: number, cz: number, rx: number, rz: number, y: number, speed: number, phase: number) {
      const a = t * speed + phase
      actor.root.position.set(cx + Math.cos(a) * rx, y + Math.sin(t * 2.1 + phase) * .03, cz + Math.sin(a) * rz)
      actor.root.rotation.y = Math.atan2(-Math.sin(a) * rx * speed, Math.cos(a) * rz * speed)
      animate(actor, 'swim', 29)
    }
    swim(badorg, -26, 1, 1.9, 1.7, -.46, .42, 0)
    swim(koiorg, -26, 1, 1.1, .85, -.44, -.54, 2.2)
    swim(penyorg, -5, 2, 4.4, 5.6, -.58, .24, .8)
    swim(mantorg, 4, -.4, 5.7, 7.6, -.63, -.26, 1.5)
    const restored = adventureStage >= 12
    animate(keporg, restored ? 'greet' : 'still', 23)
    animate(storg, restored ? 'swim' : 'scan', 23)
    animate(gurtorg, 'greet', 27)
    return position
  }

  // Animate contextual NPC poses while the adventure is active or restored.
  function contextualPose(id: string, idle: string) {
    if (adventureStage < 0) return idle
    const restored = adventureStage >= 12
    switch (id) {
      case 'kapten': return restored ? 'salute' : 'still'
      case 'ilmuwan': return restored ? 'wave' : 'still'
      case 'droid': return restored ? 'happy' : 'still'
      case 'teknisi': return restored ? 'wave' : 'work'
      default: return idle
    }
  }
  function setAdventureStage(stage: number) {
    adventureStage = Number.isFinite(stage) ? Math.max(-1, Math.min(12, Math.floor(stage))) : -1
  }

  update(0, [0, 24])
  return { root, update, setCollected: collectibles.setCollected, setAdventureStage }
}

import * as THREE from 'three'
import { joinCast } from '../effects/body.ts'
import { createCloth, type Bump } from './cloth.ts'
import { Craft, GOLD, LEATHER, ROUND, craftMaterial, finish, hoop, put, sweep, v3 } from './craft.ts'
import { capeTexture } from './patterns.ts'
import { onBody, type Piece, type Rig } from './piece.ts'

const rad = THREE.MathUtils.degToRad

/** Printed cloth with another colour on the inside. */
export function fabric(map: THREE.Texture, lining: number, rough = 0.84): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0 })
  joinCast(material, { lining: new THREE.Color(lining) })
  material.addEventListener('dispose', () => map.dispose())
  return material
}

/** What cloth slides over: belly, hips, boots and helmet. */
export function bodyBumps(rig: Rig): Bump[] {
  return [
    { node: rig.chest, at: v3(0, 1.0, 0), radius: 0.292 },
    { node: rig.chest, at: v3(0, 0.62, 0), radius: 0.3 },
    { node: rig.chest, at: v3(0, 0.3, 0.02), radius: 0.262 },
    { node: rig.head, at: v3(0, 0, 0), radius: 0.475 },
  ]
}

/** A traveller's cape, sewn to the back of the brass collar. */
export function cape(rig: Rig): Piece {
  // The air hose leaves the helmet on the left, so the cape stops short there.
  const left = rad(46)
  const right = rad(-64)
  const material = fabric(capeTexture(), 0x6d1a22)
  const pleats = 5
  const cloth = createCloth({
    name: 'Jubah',
    node: rig.chest,
    across: 16,
    down: 11,
    material,
    cut(u, v, out) {
      const a = left + (right - left) * u + (u - 0.5) * -0.22 * v
      // Gathered at the seam, so it falls in folds that open towards the hem.
      const fold = Math.cos(u * pleats * Math.PI * 2)
      const r = 0.785 + 0.2 * v + (0.018 + 0.075 * v) * fold
      out.set(Math.sin(a) * r, 1.385 - 1.1 * v, -Math.cos(a) * r)
    },
    bumps: bodyBumps(rig),
  })

  // Rolled seam with two brooches and a chain across the chest.
  const craft = new Craft()
  const metal = craftMaterial()
  const seam = Array.from({ length: 13 }, (_, i) => {
    const a = left + (right - left) * (i / 12)
    return v3(Math.sin(a) * 0.782, 1.39, -Math.cos(a) * 0.782)
  })
  craft.add(
    sweep({ path: seam, section: ROUND, width: t => 0.034 + 0.008 * Math.sin(t * 40), height: t => 0.05 + 0.008 * Math.sin(t * 31 + 1), steps: 60, lids: true }),
    finish(0x232a55, 0, 0.85), null,
    (skin, u, v) => skin.color.multiplyScalar(0.7 + 0.4 * Math.abs(Math.sin(v * 46 + u * 6))),
  )
  for (const a of [left, right]) {
    const spot = put(Math.sin(a) * 0.8, 1.39, -Math.cos(a) * 0.8, 0, Math.PI - a, 0)
    const on = (m: THREE.Matrix4) => spot.clone().multiply(m)
    craft.add(new THREE.SphereGeometry(0.082, 28, 18), GOLD, on(put(0, 0, 0, 0, 0, 0, 1, 1, 0.42)))
    craft.add(hoop(0.086, 0.016, 0.018, 36), GOLD, on(put(0, 0, 0.004, Math.PI / 2, 0, 0)))
    craft.add(new THREE.SphereGeometry(0.036, 18, 14), finish(0xffb52e, 0, 0.12, 1.1), on(put(0, 0, 0.03, 0, 0, 0, 1, 1, 0.6)))
  }
  craft.add(new THREE.SphereGeometry(0.02, 8, 6), LEATHER, put(0, 1.39, -0.77))
  const brooches = craft.mesh('Bros jubah', metal)

  const root = onBody('back', 'Jubah pengelana', brooches, cloth.mesh)
  return {
    root,
    update(wear) {
      metal.light.y = wear.time
      cloth.update(wear.dt, wear.time, wear.tumble)
    },
    dispose: () => cloth.dispose(),
  }
}

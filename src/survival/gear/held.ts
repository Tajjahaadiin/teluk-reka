import * as THREE from 'three'
import { craftMaterial, ease, type Craft, type CraftMaterial, type Paint, type Section } from './craft.ts'
import { piece } from './piece.ts'

/** One weapon in the hand; forward is +Z, the grip sits on the origin. */
export interface Held {
  readonly root: THREE.Group
  /** What belongs in the other hand. */
  readonly other?: THREE.Group
  /** Colour of the light it leaves behind. */
  readonly color: THREE.Color
  /** `heat` is 1 at rest and climbs while a blow is charged or struck. */
  update(dt: number, time: number, heat: number): void
}

/** A thin, sharp blade: narrow bright edges, long bevels, a ridge. */
export const KEEN: Section = [
  [[1, 0], [0.84, 0.13], [0.46, 0.4], [0, 1]],
  [[0, 1], [-0.46, 0.4], [-0.84, 0.13], [-1, 0]],
  [[-1, 0], [-0.84, -0.13], [-0.46, -0.4], [0, -1]],
  [[0, -1], [0.46, -0.4], [0.84, -0.13], [1, 0]],
]

/** 1 on both cutting edges of a KEEN or RIDGED section, 0 on the ridge. */
const edgeOf = (u: number) => ease(0.11, 0.01, Math.min(u, 1 - u, Math.abs(u - 0.5)))

/** Lights the cutting edges in one colour. */
export function litEdge(color: number, power = 1.6, from = 0.02): Paint {
  const tint = new THREE.Color(color)
  return (skin, u, v) => {
    const edge = edgeOf(u) * ease(from - 0.02, from + 0.08, v)
    skin.color.lerp(tint, edge)
    skin.glow = edge * power
    skin.metal *= 1 - edge
  }
}

interface Extra {
  objects?: THREE.Object3D[]
  update?(dt: number, time: number, heat: number): void
}

/** Turns the collected shapes into a weapon with a glow of its own. */
export function finishHeld(name: string, craft: Craft, color: number, extra: Extra = {}, material: CraftMaterial = craftMaterial()): Held {
  const root = piece(name, craft.mesh(name, material), ...(extra.objects ?? []))
  return {
    root,
    color: new THREE.Color(color),
    update(dt, time, heat) {
      material.light.set(heat, time)
      extra.update?.(dt, time, heat)
    },
  }
}

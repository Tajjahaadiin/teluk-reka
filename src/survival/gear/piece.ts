import * as THREE from 'three'

/** How the wearer moves this frame, in their own directions and m/s. */
export interface Wear {
  dt: number
  time: number
  ahead: number
  aside: number
  rise: number
  /** 0..1 while the wearer tumbles head over heels. */
  tumble: number
}

/** The joints a costume can hold on to. */
export interface Rig {
  readonly chest: THREE.Object3D
  readonly head: THREE.Object3D
}

/** One finished costume part. */
export interface Piece {
  /** Hangs on the socket of its slot. */
  readonly root: THREE.Group
  /** Sits on the left shoulder instead of the slot's own socket. */
  readonly shoulder?: boolean
  update?(wear: Wear): void
  dispose?(): void
}

export function piece(name: string, ...children: THREE.Object3D[]): THREE.Group {
  const root = new THREE.Group()
  root.name = name
  if (children.length) root.add(...children)
  return root
}

/** Shifts a part from its socket back to the coordinates of the body itself. */
const SOCKET_AT = { back: [0, 1.05, -0.52], emblem: [0, 1.08, 0.48], aura: [0, 2.35, -0.18], shoulder: [0.26, 0.14, 0.06] } as const

export function onBody(slot: keyof typeof SOCKET_AT, name: string, ...children: THREE.Object3D[]): THREE.Group {
  const inner = piece(name, ...children)
  const [x, y, z] = SOCKET_AT[slot]
  inner.position.set(-x, -y, -z)
  return piece(`${name}-socket`, inner)
}

/** Fins, plumes and tassels lag behind the wearer and swing out again. */
export function createSway(strength = 1) {
  const at = new THREE.Vector3()
  const speed = new THREE.Vector3()
  return {
    /** Writes where flexible tips are pushed, in the wearer's directions (z ahead). */
    follow({ dt, time, ahead, aside, rise }: Wear, out: THREE.Vector3): void {
      const h = Math.min(dt, 1 / 30)
      const goalX = -aside * 0.045 + Math.sin(time * 1.7) * 0.03
      const goalY = -rise * 0.03
      const goalZ = -ahead * 0.04 + Math.sin(time * 1.25 + 0.8) * 0.02
      speed.x += ((goalX * strength - at.x) * 90 - speed.x * 9) * h
      speed.y += ((goalY * strength - at.y) * 90 - speed.y * 9) * h
      speed.z += ((goalZ * strength - at.z) * 90 - speed.z * 9) * h
      at.addScaledVector(speed, h).clampLength(0, 0.42 * strength)
      out.copy(at)
    },
  }
}

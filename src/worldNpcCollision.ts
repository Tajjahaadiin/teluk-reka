import * as THREE from 'three'

export interface NpcCollider {
  id: string
  mesh: THREE.Object3D
  radius: number
  isDrone?: boolean
  talkRadius?: number
  baseY?: number
}

const PLAYER_RADIUS = 0.42

/**
 * Resolusi collision silinder bidang XZ:
 * - NPC manusia: solid push-out & slide (hanya pemain yang terdorong)
 * - Drone: soft dodge (drone naik sedikit agar tidak menghalangi kamera/jalan)
 */
export function resolvePlayerNpcCollisions(
  playerPos: [number, number],
  npcs: NpcCollider[],
  dt: number,
): { position: [number, number]; activeNpcId: string | null } {
  let px = playerPos[0]
  let pz = playerPos[1]
  let activeNpcId: string | null = null
  let nearestTalkDistSq = Infinity

  for (const npc of npcs) {
    const nx = npc.mesh.position.x
    const nz = npc.mesh.position.z
    const dx = px - nx
    const dz = pz - nz
    const distSq = dx * dx + dz * dz

    const talkR = npc.talkRadius ?? 2.8
    if (distSq < talkR * talkR && distSq < nearestTalkDistSq) {
      nearestTalkDistSq = distSq
      activeNpcId = npc.id
    }

    // Smooth look-at toward player when within talkRadius
    if (distSq < talkR * talkR && distSq > 0.01) {
      const targetAngle = Math.atan2(dx, dz)
      let diff = targetAngle - npc.mesh.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      npc.mesh.rotation.y += diff * Math.min(1, dt * 4.0)
    }

    const minDist = PLAYER_RADIUS + npc.radius
    if (distSq >= minDist * minDist) {
      if (npc.isDrone && npc.baseY !== undefined) {
        npc.mesh.position.y += (npc.baseY - npc.mesh.position.y) * Math.min(1, dt * 3.0)
      }
      continue
    }

    if (npc.isDrone) {
      const targetY = (npc.baseY ?? npc.mesh.position.y) + 0.35
      npc.mesh.position.y += (targetY - npc.mesh.position.y) * Math.min(1, dt * 5.0)
      continue
    }

    const dist = Math.sqrt(distSq)
    const nxNorm = dist > 0.0001 ? dx / dist : 1
    const nzNorm = dist > 0.0001 ? dz / dist : 0
    const overlap = minDist - dist

    px += nxNorm * overlap
    pz += nzNorm * overlap
  }

  return { position: [px, pz], activeNpcId }
}
